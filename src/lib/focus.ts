/**
 * What the person is working towards: one main focus, any number of secondary ones, and a goal
 * in their own words. Each focus has a few optional follow-up questions (all skippable, editable
 * later). Diet, allergies, cuisines and exercise preferences live elsewhere — not here.
 */
import type { FitnessGoal, Profile } from './types.js';

export interface FocusQ { id: string; q: string; options?: string[] }
export const FOCUS: { id: string; label: string; goal?: FitnessGoal; questions: FocusQ[] }[] = [
  { id: 'fatloss', label: 'Lose fat', goal: 'fatloss', questions: [
    { id: 'fatloss.pace', q: 'What pace suits you?', options: ['Slow and steady', 'Moderate', 'As fast as is safe'] },
    { id: 'fatloss.hard', q: 'What makes it hardest?', options: ['Cravings', 'Eating out', 'Late-night snacking', 'Portion sizes', 'Busy schedule'] },
  ] },
  { id: 'muscle', label: 'Build muscle', goal: 'muscle', questions: [
    { id: 'muscle.days', q: 'How many days a week do you train?', options: ['1–2', '3–4', '5 or more'] },
    { id: 'muscle.level', q: 'Training experience?', options: ['New', 'Some experience', 'Experienced'] },
  ] },
  { id: 'gain', label: 'Gain weight', questions: [
    { id: 'gain.hard', q: 'What makes it hard?', options: ['Small appetite', 'Forget to eat', 'Get full fast', 'Busy schedule'] },
  ] },
  { id: 'maintain', label: 'Maintain my weight', goal: 'maintain', questions: [
    { id: 'maintain.why', q: 'What matters most?', options: ['Stable weight', 'More energy', 'Better habits'] },
  ] },
  { id: 'performance', label: 'Sport or performance', goal: 'performance', questions: [
    { id: 'performance.sport', q: 'Which sport or activity?' },
    { id: 'performance.when', q: 'Any event coming up? (what and when)' },
  ] },
  { id: 'health', label: 'Eat healthier', goal: 'health', questions: [
    { id: 'health.area', q: 'Anything you want to focus on?', options: ['More fruit and veg', 'More fibre', 'Less sugar', 'Less salt', 'Iron', 'Steady energy'] },
  ] },
  { id: 'energy', label: 'More energy', questions: [
    { id: 'energy.when', q: 'When do you feel low?', options: ['Mornings', 'After lunch', 'Evenings', 'Training days'] },
  ] },
];
export const focusLabel = (id: string) => FOCUS.find((f) => f.id === id)?.label ?? id;

/** Lines for the coach, so advice fits every goal they chose. */
export function focusForCoach(p: Profile | null | undefined): string[] {
  const f = p?.focus;
  if (!f || !(f.primary || f.secondary?.length || f.custom)) return [];
  const out: string[] = [];
  const all = [f.primary, ...(f.secondary ?? [])].filter(Boolean) as string[];
  if (all.length) out.push(`Their goals (all of them matter, balance advice across them): ${all.map(focusLabel).join(', ')}.`);
  if (f.custom) out.push(`Their goal in their own words: “${f.custom.slice(0, 200)}”.`);
  const qs = FOCUS.flatMap((x) => x.questions);
  const answers = Object.entries(f.answers ?? {}).filter(([, v]) => v).map(([k, v]) => `${qs.find((q) => q.id === k)?.q ?? k} ${v}`);
  if (answers.length) out.push(`Focus details: ${answers.join('; ').slice(0, 380)}`);
  return out;
}
