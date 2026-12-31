/** Start of the phone app: phone features first, then the same app as the website. */
import { patch } from './patch';

void (async () => {
  try { await patch(); } catch (e) { console.warn('phone features', e); }
  await import('../main');
  try { (await import('./health')).giveHealth(); (await import('./after')).after(); } catch (e) { console.warn('phone features', e); }
})();
