/** Everything a person has kept, in one list. Each item opens where it already lives; nothing is copied. */
import { useMemo } from 'react';
import { useStore } from '@/store/useStore';
import { addDays, todayKey } from './dates';
import { info } from './wellness';
import { daysOf, statusOf, type PlanStatus } from './planShelf';
import { daysList } from './wellnessPlan';

export type SavedKind = 'plan' | 'workout' | 'session' | 'meal' | 'recipe' | 'grocery' | 'wellness' | 'review' | 'advice';
export const KIND_NAME: Record<SavedKind, [string, string]> = {
  plan: ['Meal plan', 'Meal plans'], workout: ['Workout plan', 'Workout plans'], session: ['Workout', 'Workouts'], meal: ['Saved meal', 'Meals'], recipe: ['Recipe', 'Recipes'],
  grocery: ['Grocery list', 'Grocery lists'], wellness: ['Wellness routine', 'Wellness'], review: ['Review', 'Reviews'], advice: ['Coach advice', 'Advice'],
};
export interface SavedItem { id: string; kind: SavedKind; title: string; sub: string; status: PlanStatus; date: number; to: string; archived: boolean; /** A library routine rather than one made with Coach. */ guide?: boolean; words?: string; startDate?: string; endDate?: string }

type S = ReturnType<typeof useStore.getState>;
const n = (x: number, one: string, many = `${one}s`) => `${x} ${x === 1 ? one : many}`;

export function savedItems(s: Pick<S, 'savedPlans' | 'workoutPlans' | 'routines' | 'savedMeals' | 'savedRecipes' | 'groceryLists' | 'wellnessPlans' | 'savedGuides' | 'routineDays' | 'settings'>, today = todayKey()): SavedItem[] {
  const m = s.settings.coachCreations ?? {}, name = (id: string, t: string) => m[id]?.name || t, arch = (id: string) => !!m[id]?.archived;
  const recent = new Set((s.routineDays ?? []).filter((x) => x.id.slice(-10) > addDays(today, -14)).map((x) => x.id.slice(0, -11)));
  const list: SavedItem[] = [
    ...s.savedPlans.map((p): SavedItem => ({ id: p.id, kind: 'plan', title: name(p.id, p.title || 'Meal plan'), sub: n(daysOf(p).length, 'day'), status: statusOf(p, s.savedPlans, today), date: p.updatedAt ?? p.createdAt, to: `/coach?view=plan&sub=ai&open=${p.id}`, archived: arch(p.id), startDate: p.startDate, endDate: p.endDate, words: daysOf(p).flatMap((d) => d.meals.map((x) => x.title)).join(' ') })),
    ...s.workoutPlans.map((p): SavedItem => ({ id: p.id, kind: 'workout', title: name(p.id, p.title), sub: `${n(p.plan.days.length, 'day')} a week`, status: statusOf(p, s.workoutPlans, today), date: p.updatedAt ?? p.createdAt, to: `/coach?view=workouts&open=${p.id}`, archived: arch(p.id), startDate: p.startDate, endDate: p.endDate, words: p.plan.days.map((d) => d.name).join(' ') })),
    ...s.wellnessPlans.map((p): SavedItem => ({ id: p.id, kind: 'wellness', title: name(p.id, p.title), sub: daysList(p.weekdays), status: p.status ?? 'saved', date: p.updatedAt ?? p.createdAt, to: `/my-plans?open=${p.id}`, archived: arch(p.id), words: p.steps.join(' ') })),
    ...(s.savedGuides ?? []).flatMap((g): SavedItem[] => { const i = info(g.id); return i?.kind === 'routine' ? [{ id: g.id, kind: 'wellness', guide: true, title: i.title, sub: 'From the Wellness Library', status: recent.has(g.id) || s.settings.routineTimes?.[g.id] ? 'active' : 'saved', date: g.createdAt, to: `/library/${g.id}`, archived: arch(g.id) }] : []; }),
    ...s.savedMeals.map((x): SavedItem => ({ id: x.id, kind: 'meal', title: name(x.id, x.name), sub: n(x.items.length, 'food'), status: 'saved', date: x.updatedAt ?? x.createdAt, to: `/meal?saved=${x.id}`, archived: arch(x.id), words: x.items.map((i) => i.food.name).join(' ') })),
    ...s.savedRecipes.map((r): SavedItem => ({ id: r.id, kind: 'recipe', title: name(r.id, r.recipe.title), sub: '', status: 'saved', date: r.createdAt, to: `/recipes?tab=ai&open=${r.id}`, archived: arch(r.id) })),
    ...s.routines.map((r): SavedItem => ({ id: r.id, kind: 'session', title: name(r.id, r.name), sub: n(r.exercises.length, 'exercise'), status: 'saved', date: r.updatedAt ?? r.createdAt, to: `/workout?routine=${r.id}`, archived: arch(r.id), words: r.exercises.map((e) => e.name).join(' ') })),
    ...s.groceryLists.map((l): SavedItem => ({ id: l.id, kind: 'grocery', title: l.name, sub: n(l.items.length, 'item'), status: l.status === 'completed' ? 'completed' : 'active', date: l.updatedAt, to: `/grocery?list=${l.id}`, archived: l.status === 'archived' })),
    ...(s.settings.coachSaved ?? []).map((r): SavedItem => ({ id: r.id, kind: r.kind === 'review' ? 'review' : 'advice', title: name(r.id, r.title), sub: '', status: 'saved', date: r.updatedAt ?? r.createdAt, to: `/my-plans?open=${r.id}`, archived: arch(r.id), words: r.text })),
  ];
  return list.sort((a, b) => b.date - a.date);
}
export function useSavedItems(): SavedItem[] {
  const s = useStore();
  return useMemo(() => savedItems(s), [s.savedPlans, s.workoutPlans, s.routines, s.savedMeals, s.savedRecipes, s.groceryLists, s.wellnessPlans, s.savedGuides, s.routineDays, s.settings]); // eslint-disable-line react-hooks/exhaustive-deps
}

const plain = (t: string) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
/** Every word typed is somewhere in the name, its kind or what's in it. */
export const matches = (i: SavedItem, q: string) => { const hay = plain(`${i.title} ${KIND_NAME[i.kind].join(' ')} ${i.words ?? ''}`); return plain(q).split(' ').every((w) => hay.includes(w)); };

const NOUN: [RegExp, SavedKind[]][] = [
  [/\bmeal ?plans?\b|\beating plans?\b/, ['plan']], [/\b(workout|training|gym|exercise) (plans?|programmes?|programs?)\b/, ['workout']], [/\bworkouts?\b/, ['workout', 'session']],
  [/\b(grocery|shopping) lists?\b/, ['grocery']], [/\brecipes?\b/, ['recipe']], [/\b(habits?|routines?|hydration plan|mobility)\b/, ['wellness', 'session']], [/\breviews?\b/, ['review']], [/\b(advice|tips?|recommendations?|replies|reply)\b/, ['advice']], [/\bmeals?\b/, ['meal']], [/\bplans?\b/, ['plan', 'workout', 'wellness']],
];
const SKIP = new Set('open show bring back pull up find get me my the a an i we you saved save kept made created created from last week yesterday earlier before please can could would that which one ones current active all see view reopen load again to want have had with for of in is are was it this plan plans meal meals workout workouts recipe recipes list lists routine routines'.split(' '));

/**
 * "Open my current meal plan", "Show my saved workouts", "Bring back the seafood boil I saved": what
 * they're after, or null when it isn't a request for something they kept.
 */
export function savedAsk(q: string, items: SavedItem[]): { items: SavedItem[]; what: string } | null {
  const t = plain(q);
  if (t.length > 120 || !/^(please |can you |could you |hey |coach )*(open|show|bring|pull|find|reopen|load|see|view|where|get|what|list)\b/.test(t)) return null;
  const mine = /\b(my|mine|our)\b/.test(t), kept = /\b(saved?|kept|i made|you made|created)\b/.test(t), now = /\b(current|active|in use)\b/.test(t);
  if (!kept && !(mine && /^(please |can you |could you |hey |coach )*(open|bring|pull|reopen|load|show|find|where|see|view|get)\b/.test(t))) return null;
  const noun = NOUN.find(([re]) => re.test(t));
  if (!noun && !kept) return null;
  const words = t.split(' ').filter((w) => w.length > 2 && !SKIP.has(w));
  // "Show my protein today" and the like are questions about the diary.
  if (!kept && !now && words.length > 2) return null;
  const live = items.filter((i) => !i.archived && (!noun || noun[1].includes(i.kind)));
  let hit = now ? live.filter((i) => i.status === 'active') : live;
  if (words.length) { const named = (kept && noun ? items.filter((i) => !i.archived) : hit).filter((i) => matches(i, words.join(' '))); hit = named; }
  const what = noun ? KIND_NAME[noun[1][0]][1].toLowerCase() : words.join(' ');
  return { items: hit.sort((a, b) => Number(b.status === 'active') - Number(a.status === 'active') || b.date - a.date).slice(0, 6), what };
}
