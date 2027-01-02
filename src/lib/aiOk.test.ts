import { beforeEach, expect, it } from 'vitest';
import { aiAllowed, AiOffError, onAsk } from './aiOk';
import { useStore } from '@/store/useStore';

beforeEach(() => useStore.setState((s) => ({ settings: { ...s.settings, aiOkAt: undefined } })));

it('nothing goes to the AI before a yes', async () => {
  await expect(aiAllowed()).rejects.toBeInstanceOf(AiOffError); // no screen to ask on: that's a no
});

it('asks once for several requests, remembers a yes, and a no is asked again next time', async () => {
  let asked = 0, say = false;
  const off = onAsk((answer) => { asked++; setTimeout(() => answer(say), 5); });
  const two = await Promise.allSettled([aiAllowed(), aiAllowed('Posting needs your OK.')]);
  expect(asked).toBe(1); expect(two.every((r) => r.status === 'rejected')).toBe(true);
  expect(useStore.getState().settings.aiOkAt).toBeUndefined();
  say = true; await Promise.all([aiAllowed(), aiAllowed()]);
  expect(asked).toBe(2); expect(useStore.getState().settings.aiOkAt).toBeGreaterThan(0);
  await aiAllowed(); expect(asked).toBe(2);
  off();
});
