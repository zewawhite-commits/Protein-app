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
