/** Post types, topics and the small text rules shared by the Feed, Create Post and profiles. */
import type { Post } from './social';

export type PostKind = 'journey' | 'meal' | 'workout' | 'tip' | 'question' | 'general';
export const POST_KINDS: { id: PostKind; label: string; short: string; sub: string }[] = [
  { id: 'journey', label: 'Journey / Progress', short: 'Journey', sub: 'Share your routine, results or milestones' },
  { id: 'meal', label: 'Meal', short: 'Meal', sub: 'Show what you’re eating' },
  { id: 'workout', label: 'Workout', short: 'Workout', sub: 'Share your workout or movement' },
  { id: 'tip', label: 'Tip / Advice', short: 'Tip', sub: 'A helpful insight for the community' },
  { id: 'question', label: 'Question', short: 'Question', sub: 'Ask for support or recommendations' },
  { id: 'general', label: 'General', short: 'General', sub: 'Anything else wellness related' },
];
/** What to call a post. Posts from before types existed count as meals when they carry one. */
export const kindOf = (p: Pick<Post, 'kind' | 'meal' | 'kcal'>): PostKind | null => p.kind ?? (p.meal || p.kcal != null ? 'meal' : null);
export const kindLabel = (k: PostKind | null) => POST_KINDS.find((x) => x.id === k)?.short ?? '';

export const TOPICS = ['Nutrition', 'Fitness', 'Wellness', 'High protein', 'Meal prep', 'Healthy recipes', 'Strength', 'Running', 'Walking', 'Yoga', 'Plant-based', 'Muscle gain', 'Weight loss', 'Mindfulness', 'Sleep'] as const;
export const MAX_INTERESTS = 6, MAX_TAGS = 5, MAX_TEXT = 2000, MAX_TITLE = 120;

/** A post always has a first line. With no title, the first line (or sentence) of the text becomes it and nothing is said twice. */
export function splitPost(title: string, text: string, fallback = 'New post'): { title: string; caption: string } {
  const t = title.trim(), body = text.trim();
  if (t) return { title: t.slice(0, MAX_TITLE), caption: body.slice(0, MAX_TEXT) };
  if (!body) return { title: fallback.slice(0, MAX_TITLE), caption: '' };
  const [line, ...rest] = body.split('\n');
  if (line.trim().length <= MAX_TITLE) return { title: line.trim(), caption: rest.join('\n').trim().slice(0, MAX_TEXT) };
  const sentence = line.match(/^.{8,119}?[.!?](?=\s)/)?.[0];
  if (sentence) return { title: sentence.trim(), caption: body.slice(sentence.length).trim().slice(0, MAX_TEXT) };
  const cut = line.slice(0, MAX_TITLE - 1).replace(/\s+\S*$/, '');
  return { title: `${cut}…`, caption: body.slice(0, MAX_TEXT) };
}

/** For You: newest first, with posts from people you follow and topics you like moved up a little, and your own new post on top. */
export function rankForYou(posts: Post[], o: { me?: string; follows: Set<string>; interests: string[]; now?: number }): Post[] {
  const now = o.now ?? Date.now();
  const score = (p: Post) => {
    const age = (now - new Date(p.created_at).getTime()) / 3600e3;
    if (p.user_id === o.me && age < 1) return age - 1000;
    return age - (o.follows.has(p.user_id) ? 12 : 0) - ((p.tags ?? []).some((t) => o.interests.includes(t)) ? 6 : 0);
  };
  return [...posts].sort((a, b) => score(a) - score(b));
}

/** "0:28" */
export const clock = (s?: number | null) => (s == null || !Number.isFinite(s) ? '' : `${Math.floor(Math.round(s) / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}`);
/** "2 days ago", then a date. */
export function posted(iso: string, now = Date.now()): string {
  const t = new Date(iso).getTime(), m = Math.max(0, Math.floor((now - t) / 60000));
  if (m < 1) return 'Just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} hour${h === 1 ? '' : 's'} ago`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d} day${d === 1 ? '' : 's'} ago`;
  return new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', ...(new Date(t).getFullYear() !== new Date(now).getFullYear() && { year: 'numeric' }) });
}
/** The streak to show for someone else: one that ended (nothing logged since the day before yesterday) isn't still running. */
export function liveStreak(p: { streak: number; last_active?: string | null }, today = new Date().toISOString().slice(0, 10)): number {
  if (!p.last_active) return p.streak;
  return (Date.parse(today) - Date.parse(p.last_active)) / 86400e3 <= 2 ? p.streak : 0;
}
