import { webOrigin } from './web';
import { toast } from '@/components/fx';

/** Share a page of the app with the phone's share sheet, or copy its link. */
export async function shareLink(path: string, title: string, copied: string) {
  const url = `${webOrigin()}${path}`;
  if (navigator.share) { try { await navigator.share({ title, url }); return; } catch (e) { if ((e as Error).name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(url); toast(copied); } catch { toast(url); }
}
export const shareProfile = (name: string, username: string) => shareLink(`/u/${username}`, `${name} on Nutivili AI`, 'Profile link copied');
