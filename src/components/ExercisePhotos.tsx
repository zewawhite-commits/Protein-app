import { useState } from 'react';
import { PHOTOS, photoOf } from '@/data/exercisePhotos';

/** A real photo of this exact movement, with its photographer and licence. Shown only where there is one we may use; otherwise nothing. */
export function ExercisePhoto({ name }: { name: string }) {
  const k = photoOf(name), [bad, setBad] = useState('');
  if (!k || bad === k) return null;
  const p = PHOTOS[k];
  return (
    <figure data-testid="exercise-photo">
      <img src={`${import.meta.env.BASE_URL}${p.file}`} alt={name} loading="lazy" onError={() => setBad(k)} className="aspect-[3/2] w-full rounded-3xl bg-raised object-cover" />
      <figcaption className="mt-1 text-[12px] text-dim">Photo: <a href={p.page} target="_blank" rel="noreferrer" className="underline">{p.by}</a>, {p.licUrl ? <a href={p.licUrl} target="_blank" rel="noreferrer" className="underline">{p.lic}</a> : p.lic}</figcaption>
    </figure>
  );
}
