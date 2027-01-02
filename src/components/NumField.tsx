import { useEffect, useState, type InputHTMLAttributes } from 'react';
import { typed, typedNumber } from '@/lib/typed';

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> & { value?: number | null; onValue: (v: number | undefined) => void; max?: number };

/**
 * A box for a number. It keeps what's being typed, so the point in "22.5" is never lost on the way
 * (a box that shows the saved number back after every key turns 22.5 into 225).
 */
export function NumField({ value, onValue, max = 7, ...rest }: Props) {
  const show = (v?: number | null) => (v == null || !Number.isFinite(v) ? '' : String(Math.round(v * 1000) / 1000));
  const [text, setText] = useState(show(value));
  useEffect(() => { setText((t) => { const n = typedNumber(t); return n === (value ?? undefined) || (n != null && value != null && Math.abs(n - value) < 0.006) || (n === 0 && value == null) ? t : show(value); }); }, [value]);
  return <input inputMode="decimal" {...rest} value={text} onChange={(e) => { const t = typed(e.target.value).slice(0, max); setText(t); onValue(typedNumber(t)); }} />;
}
