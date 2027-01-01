import { CAT_PHOTO, GUIDE_PHOTO, SUB_PHOTO } from '@/data/wellnessPhotos';
import type { Cat, GuideInfo } from './wellness';

const file = (id: number, small?: boolean) => `${import.meta.env.BASE_URL}wellness/${id}${small ? '-s' : ''}.webp`;
export const photoId = (g: Pick<GuideInfo, 'id' | 'cat' | 'sub'>) => GUIDE_PHOTO[g.id] ?? SUB_PHOTO[g.cat]?.[g.sub] ?? CAT_PHOTO[g.cat];
/** The picture for a guide: its own, else its topic's, else its category's. Small is for lists. */
export const guidePhoto = (g: Pick<GuideInfo, 'id' | 'cat' | 'sub'>, small?: boolean) => file(photoId(g), small);
export const catPhoto = (c: Cat, small?: boolean) => file(CAT_PHOTO[c], small);
/** The front page: one tall, two beside it. */
export const COVER = [1580226, 8101674, 8055485].map((id) => file(id));
