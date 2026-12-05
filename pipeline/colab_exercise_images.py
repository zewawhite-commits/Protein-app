"""
Nutivili exercise pictures, at $0: run in Google Colab on the free T4 GPU.

One picture per movement (visual_tag): every variation of an exercise (tempo, grip, stance, intervals...) shares its
original's picture, so about 900 pictures cover all 5,000 exercises.
  1. Make the picture with FLUX.1-schnell (Apache 2.0, free for commercial use): one adult doing the exercise with the
     right equipment, in a plain bright studio, whole body in view. No text, logos, watermarks or brand names.
  2. Skip blank frames and try another seed; square-crop to 400 x 400 WebP (about 30 KB).
  3. Upload to Cloudflare R2 (bucket nutrivli-foods, folder exercises/), save it in exercise_images and set
     image_url on every exercise with that visual_tag. image_license = 'open_ai_free' so the app can label them.
The real free-exercise-db photos stay in exercises.photo_urls; nothing here removes them.
Safe to stop and run again: it carries on with the movements that still have no picture.

--- Colab cells -------------------------------------------------------------------------------------------
# 1. Runtime > Change runtime type > T4 GPU.
# 2. In Colab's Secrets panel (the key icon), never in the notebook:
#      DATABASE_URL, R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_PUBLIC_BASE (e.g. https://pub-xxxx.r2.dev)
#      optional: R2_BUCKET (default nutrivli-foods)
# 3. !pip install -q "psycopg[binary]" boto3 pillow httpx "diffusers>=0.32" transformers accelerate bitsandbytes sentencepiece protobuf
# 4. Clone the repo (or upload common.py, colab_global_images.py and this file), then:
#      !python colab_exercise_images.py --limit 50 --dry-run     # make 50, upload nothing, save them in ./exercise_previews
#      !python colab_exercise_images.py                          # every movement still without a picture
#      !python colab_exercise_images.py --tags "barbell-squat,push-ups" --replace
-----------------------------------------------------------------------------------------------------------
"""
from __future__ import annotations

import argparse
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from colab_global_images import Store, load_flux, secret, to_webp  # noqa: E402

PREFIX = 'exercises/'
EQUIPMENT_WORDS = {
    'barbell': 'a plain barbell with plates', 'dumbbell': 'plain dumbbells', 'kettlebells': 'a plain kettlebell', 'cable': 'a cable machine',
    'machine': 'a plain gym machine', 'bands': 'a resistance band', 'medicine ball': 'a medicine ball', 'exercise ball': 'an exercise ball',
    'foam roll': 'a foam roller', 'e-z curl bar': 'an EZ curl bar', 'other': 'simple gym equipment',
}


def prompt_for(name: str, category: str, equipment: str | None, muscles: list[str]) -> str:
    gear = EQUIPMENT_WORDS.get(equipment or '', '')
    doing = f'performing the exercise "{name}"' + (f' with {gear}' if gear else '')
    if category == 'stretching':
        doing = f'holding the stretch "{name}"'
    elif category == 'cardio':
        doing = f'doing "{name}"'
    focus = f', working the {", ".join(muscles[:2])}' if muscles else ''
    return (f'Fitness photograph of one athletic adult in plain dark sportswear {doing}{focus}, correct form, whole body in view, '
            f'side view, bright plain light-grey studio background, soft even light, realistic, sharp focus. '
            f'No text, no letters, no logos, no brand names, no watermark, no mirrors, no other people.')


def todo(conn, tags: list[str] | None, replace: bool, limit: int | None) -> list[dict]:
    """One row per movement: the original exercise for that visual_tag (its name, category, equipment, muscles)."""
    from psycopg.rows import dict_row
    cur = conn.cursor(row_factory=dict_row)
    where = ['e.variation IS NULL']
    args: list = []
    if tags:
        where.append('e.visual_tag = ANY(%s)')
        args.append(tags)
    if not replace:
        where.append('NOT EXISTS (SELECT 1 FROM exercise_images i WHERE i.visual_tag = e.visual_tag)')
    # Most-used movements first: the ones that appear in the most workouts.
    sql = (f"SELECT DISTINCT ON (e.visual_tag) e.visual_tag, e.name, e.category, e.equipment, e.primary_muscles, "
           f"(SELECT count(*) FROM workout_exercises we JOIN exercises x ON x.id = we.exercise_id WHERE x.visual_tag = e.visual_tag) AS uses "
           f"FROM exercises e WHERE {' AND '.join(where)} ORDER BY e.visual_tag, e.id")
    rows = sorted(cur.execute(sql, args).fetchall(), key=lambda r: -r['uses'])
    return rows[:limit] if limit else rows


def make(pipe, prompt: str):
    import torch
    for seed in (11, 2024, 77777):
        img = pipe(prompt, guidance_scale=0.0, num_inference_steps=4, max_sequence_length=256, height=512, width=512,
                   generator=torch.Generator('cpu').manual_seed(seed)).images[0]
        lo, hi = img.convert('L').getextrema()
        if hi - lo >= 20:  # not a blank or black frame
            return img.convert('RGB')
    return None


def main(argv: list[str] | None = None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--limit', type=int, help='at most this many movements')
    ap.add_argument('--tags', help='comma-separated visual tags, e.g. "barbell-squat,push-ups"')
    ap.add_argument('--replace', action='store_true', help='make a new picture even if the movement has one')
    ap.add_argument('--dry-run', action='store_true', help='make pictures and save them in ./exercise_previews; upload and change nothing')
    ap.add_argument('--flux-repo', default='black-forest-labs/FLUX.1-schnell')
    a = ap.parse_args(argv)
    import psycopg
    dsn = secret('DATABASE_URL')
    if not dsn:
        raise SystemExit('Add DATABASE_URL in Colab Secrets.')
    store = Store(a.dry_run)
    with psycopg.connect(dsn) as conn:
        rows = todo(conn, [t.strip() for t in a.tags.split(',')] if a.tags else None, a.replace, a.limit)
        print(f'{len(rows):,} movements to picture', flush=True)
        if not rows:
            return
        pipe = load_flux(a.flux_repo)
        if a.dry_run:
            os.makedirs('exercise_previews', exist_ok=True)
        done = failed = 0
        t0 = time.time()
        for r in rows:
            prompt = prompt_for(r['name'], r['category'], r['equipment'], r['primary_muscles'] or [])
            img = make(pipe, prompt)
            if img is None:
                failed += 1
                continue
            data = to_webp(img)
            key = f"{PREFIX}{r['visual_tag']}.webp"
            if a.dry_run:
                open(os.path.join('exercise_previews', f"{r['visual_tag']}.webp"), 'wb').write(data)
            else:
                url = store.put(key, data)
                conn.execute('INSERT INTO exercise_images (visual_tag, image_url, image_license, prompt) VALUES (%s, %s, %s, %s) '
                             'ON CONFLICT (visual_tag) DO UPDATE SET image_url = EXCLUDED.image_url, image_license = EXCLUDED.image_license, '
                             'prompt = EXCLUDED.prompt, created_at = now()', (r['visual_tag'], url, 'open_ai_free', prompt))
                conn.execute("UPDATE exercises SET image_url = %s, image_license = 'open_ai_free', updated_at = now() WHERE visual_tag = %s",
                             (url, r['visual_tag']))
                conn.commit()
            done += 1
            if done % 25 == 0:
                print(f'  {done:,} done, {failed} failed, {(time.time() - t0) / done:.1f} s each', flush=True)
        print(f'Finished: {done:,} pictures, {failed} could not be made.', flush=True)


if __name__ == '__main__':
    main()
