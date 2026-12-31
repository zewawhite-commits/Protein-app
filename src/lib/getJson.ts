/** Reads JSON from the app's own services. A dropped connection or a busy service is asked once more after a
 *  moment by itself, so one bad second doesn't show as an error. A clear "no" (not found, sign in) isn't repeated. */
export async function getJson<T>(url: string, headers?: () => Promise<Record<string, string>>, wait = 900): Promise<T> {
  for (let again = true; ; again = false) {
    let status = 0;
    try {
      const r = await fetch(url, headers ? { headers: await headers() } : undefined);
      if (r.ok) return await (r.json() as Promise<T>);
      status = r.status;
    } catch (e) { if (!again) throw e; }
    if (!again || (status && status < 500)) throw new Error(String(status));
    await new Promise((f) => setTimeout(f, wait));
  }
}

/** The rows of a list answer that can really be shown. Not a list at all counts as a failed answer, so the screen offers "Try again". */
export function rowsOf<T extends { id: unknown; name: string }>(x: unknown): T[] {
  if (!Array.isArray(x)) throw new Error('Not a list');
  return x.filter((r): r is T => !!r && typeof r === 'object' && (r as T).id != null && !!(r as T).name);
}
