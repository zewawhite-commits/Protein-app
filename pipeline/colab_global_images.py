"""
Nutivili food pictures, at $0 — run in Google Colab on the free T4 GPU.

For the most-used picture tags that have no picture yet ("boiled egg", "jollof rice", ...):
  1. Look for a REAL photo that is free of copyright: Openverse (CC0 / public domain) and Wikimedia Commons
     (CC0 / public domain). A photo is only used if its title or tags name the food AND an image-matching
     model (CLIP) agrees it shows that food, not a person, a shop, a menu or a drawing.
  2. If no real photo passes, make one with FLUX.1-schnell (Apache 2.0): overhead studio shot on a plain white
     plate, no text, logos, watermarks or hands. These are stored as image_license = 'open_ai_free' so the app
     can label them, and --no-ai turns this step off completely (real photos only).
  3. Square-crop to 400 x 400 WebP (about 30 KB), upload to Cloudflare R2, and update every food with that tag.
  4. With --fallbacks: one general picture per food_form + meal_type, used only for foods whose tag still
     has no picture (marked image_is_fallback = TRUE so the app can choose not to show them).

Never uses Google Images, Open Food Facts photos, recipe-blog photos or paid image services.
Safe to stop and run again: it carries on with the tags that still have no picture.

--- Colab cells -------------------------------------------------------------------------------------------
# 1. Runtime > Change runtime type > T4 GPU.
# 2. Add these in Colab's Secrets panel (the key icon), never in the notebook:
#      DATABASE_URL         (Supabase: use the "Session pooler" connection string; Colab has no IPv6)
#      R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_PUBLIC_BASE (e.g. https://pub-xxxx.r2.dev)
#      optional: R2_BUCKET (default nutrivli-foods), OPENVERSE_CLIENT_ID / OPENVERSE_CLIENT_SECRET (free, higher limits),
#                IMAGES_CONTACT (a web page or email for the User-Agent that Wikimedia asks for)
# 3. !pip install -q "psycopg[binary]" boto3 pillow httpx "diffusers>=0.32" transformers accelerate bitsandbytes sentencepiece protobuf
# 4. Upload common.py and colab_global_images.py (or clone the repo), then:
#      !python colab_global_images.py --top 2500             # real photos first, AI where none
#      !python colab_global_images.py --top 2500 --no-ai     # real photos only
#      !python colab_global_images.py --fallbacks            # general pictures for the rest
#      !python colab_global_images.py --tags "jollof rice,boiled egg" --dry-run   # try a few, upload nothing
-----------------------------------------------------------------------------------------------------------
"""
from __future__ import annotations

import argparse
import csv
import io
import os
import re
import sys
import time
from dataclasses import dataclass

import httpx
from PIL import Image, ImageOps

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import normalize, singular  # noqa: E402


def secret(name: str, default: str | None = None) -> str | None:
    """Colab Secrets first, then environment variables."""
    try:
        from google.colab import userdata  # type: ignore
        v = userdata.get(name)
        if v:
            return v
    except Exception:
        pass
    return os.getenv(name, default)


CONTACT = secret('IMAGES_CONTACT', 'https://www.nutivili.com')
UA = f'NutiviliFoodImages/1.0 ({CONTACT})'
SIZE = 400
NEGATIVE = 'text, letters, words, labels, logo, brand, watermark, signature, hands, fingers, people, person, cutlery in hand, packaging'
DISTRACTORS = ['a photo of a person or people', 'a photo of a market stall or shop', 'a photo of a restaurant or kitchen room',
               'a photo of text, a menu, a sign or a label', 'a drawing, painting or illustration', 'a photo of a plant or tree growing outdoors',
               'a photo of a live animal', 'a photo of a product package with a logo', 'a photo of an empty plate or table']


@dataclass
class Pic:
    image: Image.Image
    license: str          # cc0, pdm, open_ai_free
    source_page: str | None
    creator: str | None
    is_ai: bool
    score: float | None = None


# ============================================================ checks

def words(text: str) -> set[str]:
    return {singular(w) for w in normalize(text).split()}


def names_the_food(tag: str, text: str) -> bool:
    need = {singular(w) for w in tag.split()}
    have = words(text)
    return need <= have


_clip = None


def clip_score(img: Image.Image, tag: str) -> float | None:
    """Probability that the picture is '{tag}' rather than a distractor; None if CLIP isn't available."""
    global _clip
    try:
        import torch
        from transformers import CLIPModel, CLIPProcessor
    except ImportError:
        return None
    if _clip is None:
        dev = 'cuda' if torch.cuda.is_available() else 'cpu'
        name = 'openai/clip-vit-base-patch32'  # MIT licence
        _clip = (CLIPModel.from_pretrained(name).to(dev).eval(), CLIPProcessor.from_pretrained(name), dev)
    model, proc, dev = _clip
    texts = [f'a photo of {tag}, a food or drink'] + DISTRACTORS
    with torch.no_grad():
        inp = proc(text=texts, images=img, return_tensors='pt', padding=True).to(dev)
        probs = model(**inp).logits_per_image.softmax(dim=-1)[0].tolist()
    return probs[0] if probs[0] >= max(probs[1:]) else 0.0


def good_size(img: Image.Image) -> bool:
    w, h = img.size
    return min(w, h) >= 300 and 0.4 <= w / h <= 2.5


def fetch_image(client: httpx.Client, url: str) -> Image.Image | None:
    try:
        r = client.get(url, headers={'User-Agent': UA}, timeout=20)
        if r.status_code != 200 or len(r.content) > 15_000_000 or not r.headers.get('content-type', '').startswith('image/'):
            return None
        img = Image.open(io.BytesIO(r.content))
        img.load()
        return ImageOps.exif_transpose(img).convert('RGB')
    except Exception:
        return None


# ============================================================ real photos

class Openverse:
    API = 'https://api.openverse.org/v1'

    def __init__(self, client: httpx.Client):
        self.c = client
        self.token = None
        cid, csec = secret('OPENVERSE_CLIENT_ID'), secret('OPENVERSE_CLIENT_SECRET')
        if cid and csec:
            r = client.post(f'{self.API}/auth_tokens/token/', data={'grant_type': 'client_credentials', 'client_id': cid, 'client_secret': csec})
            if r.status_code == 200:
                self.token = r.json().get('access_token')
        self.pause = 1.0 if self.token else 4.0  # anonymous use has a low rate limit

    def search(self, tag: str) -> list[dict]:
        h = {'User-Agent': UA, **({'Authorization': f'Bearer {self.token}'} if self.token else {})}
        for attempt in range(3):
            r = self.c.get(f'{self.API}/images/', params={'q': tag, 'license': 'cc0,pdm', 'page_size': 20, 'mature': 'false',
                                                           'category': 'photograph'}, headers=h, timeout=20)
            time.sleep(self.pause)
            if r.status_code == 429:
                time.sleep(30 * (attempt + 1))
                continue
            if r.status_code != 200:
                return []
            out = []
            for x in r.json().get('results', []):
                text = ' '.join([x.get('title') or ''] + [t.get('name', '') for t in x.get('tags') or []])
                lic = (x.get('license') or '').lower()
                if lic in ('cc0', 'pdm') and x.get('url'):
                    out.append({'url': x['url'], 'text': text, 'license': lic, 'page': x.get('foreign_landing_url'), 'creator': x.get('creator')})
            return out
        return []


class Wikimedia:
    API = 'https://commons.wikimedia.org/w/api.php'

    def __init__(self, client: httpx.Client):
        self.c = client

    def search(self, tag: str) -> list[dict]:
        for attempt in range(3):
            r = self.c.get(self.API, params={
                'action': 'query', 'format': 'json', 'generator': 'search', 'gsrsearch': f'{tag} filetype:bitmap', 'gsrnamespace': 6,
                'gsrlimit': 15, 'prop': 'imageinfo', 'iiprop': 'url|extmetadata|size', 'iiurlwidth': 800}, headers={'User-Agent': UA}, timeout=20)
            time.sleep(1.0)
            if r.status_code == 429:
                time.sleep(30 * (attempt + 1))
                continue
            if r.status_code != 200:
                return []
            out = []
            for p in (r.json().get('query') or {}).get('pages', {}).values():
                info = (p.get('imageinfo') or [{}])[0]
                meta = info.get('extmetadata') or {}
                v = lambda k: re.sub(r'<[^>]+>', ' ', str((meta.get(k) or {}).get('value', '')))
                lic = v('LicenseShortName').strip().lower()
                if (meta.get('Restrictions') or {}).get('value'):
                    continue  # trademark, personality rights, etc.
                kind = 'cc0' if lic.startswith('cc0') else 'pdm' if lic.startswith(('public domain', 'pd')) else None
                if kind and info.get('thumburl'):
                    text = ' '.join([p.get('title', '').removeprefix('File:').rsplit('.', 1)[0], v('ObjectName'), v('ImageDescription'), v('Categories')])
                    out.append({'url': info['thumburl'], 'text': text, 'license': kind, 'page': info.get('descriptionurl'), 'creator': v('Artist').strip()[:200] or None})
            return out
        return []


def find_real(tag: str, client: httpx.Client, sources: list, min_clip: float) -> Pic | None:
    for src in sources:
        for cand in src.search(tag):
            if not names_the_food(tag, cand['text']):
                continue
            img = fetch_image(client, cand['url'])
            if img is None or not good_size(img):
                continue
            score = clip_score(img, tag)
            if score is not None and score < min_clip:
                continue
            return Pic(img, cand['license'], cand['page'], cand['creator'], False, score)
    return None


# ============================================================ FLUX.1-schnell on a T4

_flux = None


def load_flux(repo: str):
    """FLUX.1-schnell in 4-bit (NF4) so it fits a free 16 GB T4, with CPU offload. T4 has no bf16, so fp16 is used."""
    import torch
    from diffusers import BitsAndBytesConfig as DiffusersBnb, FluxPipeline, FluxTransformer2DModel
    from transformers import BitsAndBytesConfig as TransformersBnb, T5EncoderModel
    dtype = torch.float16
    q4 = dict(load_in_4bit=True, bnb_4bit_quant_type='nf4', bnb_4bit_compute_dtype=dtype)
    transformer = FluxTransformer2DModel.from_pretrained(repo, subfolder='transformer', quantization_config=DiffusersBnb(**q4), torch_dtype=dtype)
    text_encoder_2 = T5EncoderModel.from_pretrained(repo, subfolder='text_encoder_2', quantization_config=TransformersBnb(**q4), torch_dtype=dtype)
    pipe = FluxPipeline.from_pretrained(repo, transformer=transformer, text_encoder_2=text_encoder_2, torch_dtype=dtype)
    pipe.enable_model_cpu_offload()
    pipe.set_progress_bar_config(disable=True)
    return pipe


def prompt_for(tag: str, form: str | None, meal: str | None) -> str:
    if form == 'drink' or meal == 'drink':
        serve = f'a glass of {tag} on a plain white surface'
    elif form == 'raw_ingredient':
        serve = f'fresh {tag} on a plain white plate'
    else:
        serve = f'{tag} served on a plain white plate'
    return (f'Overhead studio food photograph of {serve}, light neutral background, soft natural daylight, realistic, appetizing, '
            f'sharp focus, true-to-life colours. No text, no letters, no logos, no watermark, no hands, no people.')


def make_ai(tag: str, form: str | None, meal: str | None, repo: str, min_clip: float) -> Pic | None:
    global _flux
    import torch
    if _flux is None:
        _flux = load_flux(repo)
    for seed in (7, 1234, 98765):
        img = _flux(prompt_for(tag, form, meal), guidance_scale=0.0, num_inference_steps=4, max_sequence_length=256,
                    height=512, width=512, generator=torch.Generator('cpu').manual_seed(seed)).images[0]
        lo, hi = img.convert('L').getextrema()
        if hi - lo < 20:
            continue  # blank or black frame (fp16 overflow) — try another seed
        score = clip_score(img, tag)
        if score is not None and score < min_clip * 0.8:
            continue
        return Pic(img.convert('RGB'), 'open_ai_free', None, 'FLUX.1-schnell (Apache 2.0)', True, score)
    return None


# ============================================================ output

def to_webp(img: Image.Image) -> bytes:
    sq = ImageOps.fit(img, (SIZE, SIZE), method=Image.Resampling.LANCZOS, centering=(0.5, 0.5))
    for q in (78, 70, 62, 55, 48):
        buf = io.BytesIO()
        sq.save(buf, 'WEBP', quality=q, method=6)
        if buf.tell() <= 34_000:
            break
    return buf.getvalue()


def slug(tag: str) -> str:
    return re.sub(r'[^a-z0-9]+', '-', normalize(tag)).strip('-')[:80] or 'food'


class Store:
    def __init__(self, dry: bool):
        self.dry = dry
        self.bucket = secret('R2_BUCKET', 'nutrivli-foods')
        self.base = (secret('R2_PUBLIC_BASE') or '').rstrip('/')
        if dry:
            return
        import boto3
        self.s3 = boto3.client('s3', endpoint_url=f"https://{secret('R2_ACCOUNT_ID')}.r2.cloudflarestorage.com",
                               aws_access_key_id=secret('R2_ACCESS_KEY_ID'), aws_secret_access_key=secret('R2_SECRET_ACCESS_KEY'),
                               region_name='auto')
        if not self.base:
            raise SystemExit('Set R2_PUBLIC_BASE (the bucket\'s public URL, e.g. https://pub-xxxx.r2.dev or your own domain).')

    def put(self, key: str, data: bytes) -> str:
        if not self.dry:
            self.s3.put_object(Bucket=self.bucket, Key=key, Body=data, ContentType='image/webp',
                               CacheControl='public, max-age=31536000, immutable')
        return f'{self.base}/{key}' if self.base else key


def main(argv: list[str] | None = None):
    ap = argparse.ArgumentParser(description='Find or make food pictures and attach them to foods.')
    ap.add_argument('--top', type=int, default=2500, help='how many of the most-used tags without a picture to do')
    ap.add_argument('--tags', help='comma-separated tags to do instead (for a test run)')
    ap.add_argument('--no-ai', action='store_true', help='real photos only; never generate')
    ap.add_argument('--fallbacks', action='store_true', help='make the general food_form + meal_type pictures and fill the remaining foods')
    ap.add_argument('--min-clip', type=float, default=0.45, help='how sure CLIP must be that a photo shows the food (0-1)')
    ap.add_argument('--flux-repo', default='black-forest-labs/FLUX.1-schnell')
    ap.add_argument('--dry-run', action='store_true', help='find and make pictures, save them to ./pictures, upload and update nothing')
    ap.add_argument('--log', default='image_log.csv')
    a = ap.parse_args(argv)

    import psycopg
    db = None if a.dry_run and a.tags else psycopg.connect(secret('DATABASE_URL'), autocommit=True)
    store = Store(a.dry_run)
    client = httpx.Client(follow_redirects=True)
    sources = [Openverse(client), Wikimedia(client)]
    os.makedirs('pictures', exist_ok=True)
    logf = open(a.log, 'a', newline='')
    log = csv.writer(logf)

    def save(tag: str, pic: Pic, key: str) -> str:
        data = to_webp(pic.image)
        if a.dry_run:
            open(os.path.join('pictures', key.replace('/', '_')), 'wb').write(data)
        url = store.put(key, data)
        log.writerow([time.strftime('%Y-%m-%d %H:%M'), tag, 'ai' if pic.is_ai else 'photo', pic.license, pic.source_page or '',
                      pic.creator or '', '' if pic.score is None else round(pic.score, 3), len(data)])
        logf.flush()
        return url

    if a.fallbacks:
        rows = db.execute('SELECT food_form::text, meal_type::text, count(*) FROM foods WHERE image_url IS NULL GROUP BY 1, 2 ORDER BY 3 DESC').fetchall()
        for form, meal, n in rows:
            tag = {'raw_ingredient': 'fresh ingredients', 'single_cooked': 'cooked food', 'regional_dish': f'{meal} dish' if meal != 'any' else 'home cooked dish',
                   'mixed_dish': f'{meal} meal' if meal != 'any' else 'home cooked meal', 'restaurant': 'restaurant meal',
                   'packaged': 'snack food' if meal == 'snack' else 'grocery food', 'drink': 'drink'}[form]
            pic = find_real(tag, client, sources, a.min_clip) or (None if a.no_ai else make_ai(tag, form, meal, a.flux_repo, a.min_clip))
            if not pic:
                print(f'  no picture for {form}/{meal}')
                continue
            url = save(tag, pic, f'foods/fallback/{form}-{meal}.webp')
            if not a.dry_run:
                db.execute('INSERT INTO fallback_images (food_form, meal_type, image_url, image_license, is_ai) VALUES (%s, %s, %s, %s, %s) '
                           'ON CONFLICT (food_form, meal_type) DO UPDATE SET image_url = EXCLUDED.image_url, image_license = EXCLUDED.image_license, is_ai = EXCLUDED.is_ai',
                           (form, meal, url, pic.license, pic.is_ai))
                cur = db.execute('UPDATE foods SET image_url = %s, image_license = %s, image_is_fallback = TRUE '
                                 'WHERE image_url IS NULL AND food_form = %s AND meal_type = %s', (url, pic.license, form, meal))
                print(f'  {form}/{meal}: {cur.rowcount:,} foods')
        return

    if a.tags:
        todo = [(t.strip(), None, None, 0) for t in a.tags.split(',') if t.strip()]
    else:
        todo = db.execute("""
            SELECT visual_tag, mode() WITHIN GROUP (ORDER BY food_form)::text, mode() WITHIN GROUP (ORDER BY meal_type)::text, count(*)
            FROM foods WHERE image_url IS NULL AND coalesce(visual_tag, '') <> ''
              AND visual_tag NOT IN (SELECT visual_tag FROM food_images)
            GROUP BY visual_tag ORDER BY count(*) DESC LIMIT %s""", (a.top,)).fetchall()
    print(f'{len(todo):,} tags to do')
    done = ai = 0
    for i, (tag, form, meal, n) in enumerate(todo, 1):
        pic = find_real(tag, client, sources, a.min_clip)
        if not pic and not a.no_ai:
            pic = make_ai(tag, form, meal, a.flux_repo, a.min_clip)
        if not pic:
            print(f'[{i}] {tag}: nothing suitable')
            continue
        url = save(tag, pic, f'foods/{slug(tag)}.webp')
        done += 1
        ai += pic.is_ai
        if db is not None and not a.dry_run:
            db.execute('INSERT INTO food_images (visual_tag, image_url, image_license, source_page, creator, is_ai) VALUES (%s, %s, %s, %s, %s, %s) '
                       'ON CONFLICT (visual_tag) DO UPDATE SET image_url = EXCLUDED.image_url, image_license = EXCLUDED.image_license, '
                       'source_page = EXCLUDED.source_page, creator = EXCLUDED.creator, is_ai = EXCLUDED.is_ai',
                       (tag, url, pic.license, pic.source_page, pic.creator, pic.is_ai))
            db.execute('UPDATE foods SET image_url = %s, image_license = %s, image_is_fallback = FALSE '
                       'WHERE visual_tag = %s AND (image_url IS NULL OR image_is_fallback)', (url, pic.license, tag))
        print(f"[{i}] {tag}: {'AI picture' if pic.is_ai else 'photo ' + pic.license} ({n:,} foods)")
    print(f'Done: {done:,} pictures ({done - ai:,} real photos, {ai:,} AI). Log: {a.log}')


if __name__ == '__main__':
    main()
