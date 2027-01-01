/**
 * GET /api/usage → this month's AI usage and limits for the signed-in user.
 * The Wellness Library shares this function, because the hosting plan allows twelve:
 *   GET  ?library=1      what changed since the app was built (names only)
 *   GET  ?guide=<id>     one guide, for members only
 *   GET  ?manage=1|<id>  the owner's list, or one guide to edit
 *   POST {do, id, guide} the owner saves, publishes or takes down a guide
 */
import { json } from './_lib/premium.js';
import { accountsConfigured } from './_lib/accounts.js';
import { creditBalance, isAdmin, usage, whoIs } from './_lib/quota.js';
import { change, changes, manageList, manageOne, open } from './_lib/wellness/serve.js';

const closed = () => json({ error: 'The Wellness Library isn’t available right now.' }, 503);
const gone = () => json({ error: 'That guide isn’t here any more.' }, 404);

export { OPTIONS } from './_lib/phoneApp.js';
export async function GET(request: Request): Promise<Response> {
  const q = new URL(request.url).searchParams, id = q.get('guide'), manage = q.get('manage');
  if (id != null) return wellness(request, id);
  if (q.has('library')) { try { return json(accountsConfigured() ? await changes() : { hidden: [], items: [] }); } catch { return closed(); } }
  if (manage != null) return owner(request, async () => { if (manage === '1') return json({ items: await manageList() }); const g = await manageOne(manage); return g ? json(g) : gone(); });
  const u = await usage(request);
  if (!u) return json({ error: 'Sign in first.', signIn: true }, 401);
  // Paid plans: their AI credit balance (shown in Profile).
  const credits = await creditBalance(request).catch(() => null);
  return json({ ...u, ...(credits && { credits }) });
}

export async function POST(request: Request): Promise<Response> {
  return owner(request, async (by) => {
    const text = await request.text();
    if (text.length > 60_000) return json({ error: 'That guide is too long.' }, 413);
    let body: { do?: unknown; id?: unknown; guide?: unknown };
    try { body = JSON.parse(text) ?? {}; } catch { return json({ error: 'That didn’t arrive in one piece. Try again.' }, 400); }
    const r = await change(body.do, body, by);
    return json(r, 'ok' in r ? 200 : 400);
  });
}

/** Only the owner's own account gets past this. Everyone else is told it doesn't exist. */
async function owner(request: Request, run: (userId: string) => Promise<Response>): Promise<Response> {
  if (!accountsConfigured()) return closed();
  const { user } = await whoIs(request);
  if (!user || !isAdmin(user.email)) return json({ error: 'Not found.' }, 404);
  try { return await run(user.id); } catch { return closed(); }
}

async function wellness(request: Request, id: string): Promise<Response> {
  if (!accountsConfigured()) return closed();
  const { user, tier } = await whoIs(request);
  if (!user) return json({ error: 'Sign in to open this guide.', signIn: true }, 401);
  if (tier === 'free' && !isAdmin(user.email)) return json({ error: 'The Wellness Library comes with Plus.', premium: true }, 402);
  try { const g = await open(id); return g ? json(g) : gone(); } catch { return closed(); }
}
