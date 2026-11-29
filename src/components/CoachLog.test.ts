import { describe, expect, it } from 'vitest';
import { wantsToLog } from './CoachLog';

describe('coach: knows when you want to log', () => {
  it.each(['I ate two boiled eggs and toast', 'I just had jollof rice and chicken for lunch', 'log 200 g rice for dinner', 'add a banana to my breakfast', 'We had pizza'])('"%s" → log', (t) => expect(wantsToLog(t)).toBe(true));
  it.each(['What should I eat for dinner?', 'How much protein have I had today?', 'Should I eat eggs?', 'Give me a high-protein dinner'])('"%s" → just a question', (t) => expect(wantsToLog(t)).toBe(false));
});

import { remainingAnswer, saysCooked } from './CoachLog';
describe('coach: answers from the real diary', () => {
  const c = { targets: { kcal: 1500, protein: 144, carbs: 150, fat: 50 }, today: { kcal: 900, protein: 60, carbs: 80, fat: 30 } };
  it('protein left', () => expect(remainingAnswer('How much protein do I have left?', c)).toContain('Protein: 60 g of 144 g, 84 g left'));
  it('calories left', () => expect(remainingAnswer('how many calories have I got left', c)).toContain('Calories: 900 kcal of 1500 kcal, 600 kcal left'));
  it('not for other questions', () => expect(remainingAnswer('What should I eat for dinner?', c)).toBeNull());
  it('"I cooked" is recognised separately from eating', () => { expect(saysCooked('I cooked the jollof rice you suggested')).toBe(true); expect(saysCooked('What should I cook?')).toBe(false); });
});
