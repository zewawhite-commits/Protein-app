/** What to show when something fails: the message we wrote for people, never the browser's own technical wording. */
export function plainError(e: unknown, otherwise: string): string {
  if (e instanceof TypeError || e instanceof SyntaxError || e instanceof RangeError || e instanceof ReferenceError || e instanceof DOMException) return otherwise;
  return (e as Error | null)?.message || otherwise;
}
