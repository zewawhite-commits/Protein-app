import { webOrigin } from './web';
import { toast } from '@/components/fx';

/** Share a link to a profile with the phone's share sheet, or copy it. */
export async function shareProfile(name: string, username: string) {
  const url = `${webOrigin()}/u/${username}`;
  if (navigator.share) { try { await navigator.share({ title: `${name} on Nutivili AI`, url }); return; } catch (e) { if ((e as Error).name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(url); toast('Profile link copied'); } catch { toast(url); }
}
