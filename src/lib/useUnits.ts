import { useStore } from '@/store/useStore';

/** Workouts are stored in kg and km; people who chose pounds see and type pounds and miles. */
export const LB_KG = 0.45359237, MILE_KM = 1.609344;
const r = (v: number, d: number) => Math.round(v * 10 ** d) / 10 ** d;
export const loadOut = (kg: number, lb: boolean) => (lb ? r(kg / LB_KG, 1) : r(kg, 2));
export const loadIn = (v: number, lb: boolean) => (lb ? r(v * LB_KG, 3) : v);
export const distOut = (km: number, lb: boolean) => (lb ? r(km / MILE_KM, 2) : r(km, 2));
export const distIn = (v: number, lb: boolean) => (lb ? r(v * MILE_KM, 3) : v);

export function useUnits() {
  const lb = useStore((s) => s.settings.bodyUnit === 'lb');
  const opt = (f: (v: number, lb: boolean) => number) => (v?: number | null) => (v == null ? undefined : f(v, lb));
  return { lb, w: lb ? 'lb' : 'kg', d: lb ? 'mi' : 'km', load: opt(loadOut), toKg: opt(loadIn), dist: opt(distOut), toKm: opt(distIn) };
}
