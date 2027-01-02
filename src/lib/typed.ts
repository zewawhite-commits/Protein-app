/** A number as people type it: "3,5" and "3.5" are both 3.5 (many phones only show a comma), one decimal point, nothing else. */
export const typed = (text: string): string => text.replace(/,/g, '.').replace(/[^\d.]/g, '').replace(/(\..*)\./g, '$1');
/** The number in a box, or undefined when it's empty or not a number yet. */
export const typedNumber = (text: string): number | undefined => { const t = typed(text), n = Number(t); return t === '' || t === '.' || !Number.isFinite(n) ? undefined : n; };
