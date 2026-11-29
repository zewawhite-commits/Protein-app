import { describe, expect, it } from 'vitest';
import { wantsToLog } from './CoachLog';

describe('coach: knows when you want to log', () => {
  it.each(['I ate two boiled eggs and toast', 'I just had jollof rice and chicken for lunch', 'log 200 g rice for dinner', 'add a banana to my breakfast', 'We had pizza'])('"%s" → log', (t) => expect(wantsToLog(t)).toBe(true));
  it.each(['What should I eat for dinner?', 'How much protein have I had today?', 'Should I eat eggs?', 'Give me a high-protein dinner'])('"%s" → just a question', (t) => expect(wantsToLog(t)).toBe(false));
});
