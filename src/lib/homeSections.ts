import type { Settings } from './types.js';

/** Parts of Home the person can hide. Food logging and calories always show. */
export const HOME_SECTIONS = [
  { id: 'shortcuts', label: 'Shortcuts', sub: 'Diary, recipes, grocery, exercises' },
  { id: 'library', label: 'Wellness Library', sub: 'Comes with Plus' },
  { id: 'nutrition', label: 'Nutrition overview', sub: 'Protein, carbs, fat and more' },
  { id: 'suggestions', label: 'Suggestions', sub: 'What to eat next' },
  { id: 'exercise', label: 'Exercise list', sub: 'What you logged that day' },
  { id: 'water', label: 'Water', sub: '' },
  { id: 'sleep', label: 'Sleep', sub: '' },
  { id: 'movement', label: 'Steps and movement', sub: '' },
] as const;
export type HomeSection = (typeof HOME_SECTIONS)[number]['id'];

type S = Pick<Settings, 'homeHidden' | 'quietAi'>;
/** Suggestions keep their own older switch, so people who had already turned them off stay off. */
export const homeShows = (s: S, id: HomeSection): boolean => (id === 'suggestions' ? !s.quietAi : !(s.homeHidden ?? []).includes(id));
export function setHomeShows(s: S, id: HomeSection, on: boolean): Partial<S> {
  if (id === 'suggestions') return { quietAi: !on };
  const rest = (s.homeHidden ?? []).filter((x) => x !== id);
  return { homeHidden: on ? rest : [...rest, id] };
}
