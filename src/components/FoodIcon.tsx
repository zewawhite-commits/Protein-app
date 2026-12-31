import { usePhotoUrl } from '@/lib/hooks';
import { useState, useSyncExternalStore } from 'react';
import { Package, Utensils } from 'lucide-react';
import { usePackPhoto } from '@/lib/packPhotos';
import { recipeLook } from '@/lib/recipeLook';
import { dishKey, photoFor, photoKeyFor, sizedPhoto, subscribePhoto } from '@/data/foodPhotos';
import { cx } from './ui';

/**
 * Rounded-square food picture: the user's own meal photo if there is one, otherwise a real food
 * photograph (Unsplash, photographer credited). No cartoons: while a photo loads, or if none
 * exists, it shows a plain tile.
 */
export function FoodVisual({ name, category, photoId, image, barcode, size = 52, className, dish, recipe }: { name: string; category?: string; photoId?: string; /** a photo of the product's own pack */ image?: string; /** a packaged product's barcode (lib/packPhotos packCode): shows its own pack */ barcode?: string; fdcId?: number; size?: number; className?: string; /** a recipe dish: use its own matched photo */ dish?: boolean; /** one of our written recipes: a checked photo of that kind of dish */ recipe?: boolean }) {
  const [noPack, setNoPack] = useState<string | null>(null);
  const found = usePackPhoto(image || photoId ? undefined : barcode);
  const wanted = image ?? found;
  const pack = wanted && noPack !== wanted ? wanted : undefined;
  const own = usePhotoUrl(photoId);
  const { key, photo } = usePhoto(own ? undefined : recipe ? recipePhotoKey(name) : photoKeyFor(name, category) ?? (dish ? dishKey(name) : undefined), recipe && !own ? dishKey(name) : undefined);
  // A photo that fails to load shows the plain tile, never a broken image.
  const [failed, setFailed] = useState<string | null>(null);
  const showPhoto = photo && failed !== photo.url;
  const Blank = barcode ? Package : Utensils;
  return (
    <div className={cx('relative grid shrink-0 place-items-center overflow-hidden bg-raised', photo === undefined && key && 'animate-pulse', className)} style={{ width: size, height: size, borderRadius: size * 0.3 }}>
      {pack ? <img src={pack} alt="" loading="lazy" onError={() => setNoPack(pack)} className="h-full w-full bg-white object-contain" />
        : own ? <img src={own} alt="" className="h-full w-full object-cover" />
        : showPhoto ? <img src={sizedPhoto(photo.url, Math.round(size * 2))} onError={() => setFailed(photo.url)} alt="" title={photo.author ? `Photo by ${photo.author} on ${photo.url.includes('pexels') ? 'Pexels' : photo.url.includes('pixabay') ? 'Pixabay' : photo.url.includes('wikimedia') ? 'Wikimedia Commons' : photo.url.includes('flickr') ? 'Flickr' : 'Unsplash'}` : undefined} width={size} height={size} loading="lazy" decoding="async" draggable={false} className="h-full w-full select-none object-cover" style={{ backgroundColor: photo.color ?? undefined }} />
        : photo === null || !key || failed ? <Blank size={Math.max(12, Math.round(size * 0.36))} className="text-dim" strokeWidth={1.75} aria-hidden /> : null}
    </div>
  );
}

/**
 * A recipe's photo, only when a real photo of that dish exists. No placeholder box or icon otherwise:
 * a missing picture takes no space (or shows `fallback`).
 */
export function DishPhoto({ name, category, className, width = 320, fallback = null }: { name: string; category?: string; className?: string; width?: number; fallback?: React.ReactNode }) {
  const key = photoKeyFor(name, category) ?? dishKey(name);
  const photo = useSyncExternalStore((f) => subscribePhoto(key, f), () => photoFor(key));
  const [failed, setFailed] = useState(false);
  if (!photo || failed) return <>{fallback}</>;
  return (
    <div className={cx('overflow-hidden bg-raised', className)}>
      <img src={sizedPhoto(photo.url, width)} onError={() => setFailed(true)} alt="" className="h-full w-full object-cover" loading="lazy" />
    </div>
  );
}

/** Which photo one of our written recipes uses: its kind of dish, else its own name. */
/** The photo for a key; when there is none, the one for the second key (a recipe's own photo, if one was found before). */
function usePhoto(first?: string, second?: string) {
  const a = useSyncExternalStore((f) => (first ? subscribePhoto(first, f) : () => undefined), () => photoFor(first));
  const next = a === null && second !== first ? second : undefined;
  const b = useSyncExternalStore((f) => (next ? subscribePhoto(next, f) : () => undefined), () => photoFor(next));
  return next ? { key: next, photo: b } : { key: first, photo: a };
}

export const recipePhotoKey = (name: string) => { const look = recipeLook(name); return look ? `look:${look}` : dishKey(name); };

const HOST: [RegExp, string][] = [[/pexels/, 'Pexels'], [/pixabay/, 'Pixabay'], [/wikimedia/, 'Wikimedia Commons'], [/flickr/, 'Flickr'], [/unsplash/, 'Unsplash']];
/** The photo at the top of a recipe, saying honestly that it shows a similar dish. Nothing when there's no photo. */
export function RecipePhoto({ name }: { name: string }) {
  const { photo } = usePhoto(recipePhotoKey(name), dishKey(name));
  const [failed, setFailed] = useState(false);
  if (!photo || failed) return null;
  const host = HOST.find(([re]) => re.test(photo.url))?.[1];
  return (
    <figure className="-mx-1 mb-3">
      <img src={sizedPhoto(photo.url, 720)} onError={() => setFailed(true)} alt="" className="h-52 w-full rounded-2xl bg-raised object-cover" />
      <figcaption className="mt-1 text-[12px] text-dim">Photo of a similar dish{photo.author ? <>, by {photo.page ? <a href={photo.page} target="_blank" rel="noreferrer" className="underline">{photo.author}</a> : photo.author}{host ? ` on ${host}` : ''}{photo.licence ? ` · ${photo.licence}` : ''}</> : ''}</figcaption>
    </figure>
  );
}
