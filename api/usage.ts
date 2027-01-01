/**
 * GET /api/usage → this month's AI usage and limits for the signed-in user.
 * GET /api/usage?guide=<id> → one Wellness Library guide, for members only (it shares this
 * function because the hosting plan allows twelve).
 */
import { json } from './_lib/premium.js';
import { accountsConfigured } from './_lib/accounts.js';
import { creditBalance, isAdmin, usage, whoIs } from './_lib/quota.js';
import { guide } from './_lib/wellness/index.js';

export async function GET(request: Request): Promise<Response> {
  const id = new URL(request.url).searchParams.get('guide');
  if (id != null) return wellness(request, id);
  const u = await usage(request);
  if (!u) return json({ error: 'Sign in first.', signIn: true }, 401);
  // Paid plans: their AI credit balance (shown in Profile).
  const credits = await creditBalance(request).catch(() => null);
  return json({ ...u, ...(credits && { credits }) });
}

async function wellness(request: Request, id: string): Promise<Response> {
  if (!accountsConfigured()) return json({ error: 'The Wellness Library isn’t available right now.' }, 503);
  const { user, tier } = await whoIs(request);
  if (!user) return json({ error: 'Sign in to open this guide.', signIn: true }, 401);
  if (tier === 'free' && !isAdmin(user.email)) return json({ error: 'The Wellness Library comes with Plus.', premium: true }, 402);
  const g = guide(id);
  return g ? json(g) : json({ error: 'That guide isn’t here any more.' }, 404);
}
