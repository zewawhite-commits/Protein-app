import { useEffect, useState } from 'react';

/** Amount box that accepts decimals while typing ("0." on the way to 0.5). Empty when there's no amount. */
export function Amount({ qty, label, onChange, className = 'field !h-10 !w-16 !px-2 !py-0 text-center text-[14px]', testId, placeholder }: { qty: number; label: string; onChange: (n: number) => void; className?: string; testId?: string; placeholder?: string }) {
  const show = (n: number) => (n > 0 ? String(Math.round(n * 100) / 100) : placeholder ? '' : '0');
  const [text, setText] = useState(show(qty));
  useEffect(() => { setText((t) => (Math.abs((Number(t) || 0) - qty) < 0.006 ? t : show(qty))); }, [qty]); // eslint-disable-line react-hooks/exhaustive-deps
  return <input inputMode="decimal" value={text} placeholder={placeholder} onFocus={(e) => e.target.select()} onBlur={() => setText(show(qty))}
    onChange={(e) => { const t = e.target.value.replace(',', '.').replace(/[^\d.]/g, '').replace(/(\..*)\./g, '$1').slice(0, 8); setText(t); onChange(Number(t) || 0); }}
    className={className} aria-label={label} data-testid={testId} />;
}
