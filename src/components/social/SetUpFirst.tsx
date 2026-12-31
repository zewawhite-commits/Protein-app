import { useMe } from '@/lib/me';
import { ProfileEditor } from './ProfileEditor';

/** A name and @username come first, so people know who they're talking to. */
export function SetUpFirst() {
  const { me, error, reload } = useMe();
  if (error) return <div className="py-12 text-center"><p className="text-silver">The community couldn’t load. Check your connection.</p><button onClick={() => void reload()} className="btn-ghost mt-4">Try again</button></div>;
  return <><p className="mb-4 text-[17px] font-bold">Set up your profile first</p><ProfileEditor initial={me ?? null} onSaved={() => void reload()} /></>;
}
