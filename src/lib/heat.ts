/**
 * Stove heat as exact settings. Dial numbers are for the common 1–9 hob dial (electric, ceramic and most induction
 * hobs); pan temperatures are the usual surface temperature at that setting, a guide for hobs that show °C.
 */
export interface HeatLevel { level: number; name: string; dial: string; panC: number }

export const HEAT: Record<string, HeatLevel> = {
  low: { level: 1, name: 'Low heat', dial: '2–3', panC: 120 },
  'medium-low': { level: 2, name: 'Medium-low heat', dial: '4', panC: 150 },
  medium: { level: 3, name: 'Medium heat', dial: '5–6', panC: 175 },
  'medium-high': { level: 4, name: 'Medium-high heat', dial: '7', panC: 200 },
  high: { level: 5, name: 'High heat', dial: '8–9', panC: 230 },
};

/** "Medium heat · dial 5–6 of 9 · pan about 175°C" */
export const heatText = (h: HeatLevel) => `${h.name} · dial ${h.dial} of 9 · pan about ${h.panC}°C`;
