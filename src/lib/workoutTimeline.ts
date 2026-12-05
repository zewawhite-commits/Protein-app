/**
 * The workout timer, second by second — the same rules as pipeline/etl_workouts_40k.py `timeline()`, so the
 * app's countdown always matches the stored `exact_seconds`.
 *
 * Rows that share a group number are done together (a superset or circuit): one set of each in turn, then
 * the group's rest (the last row's rest_seconds), for as many rounds as the most sets in the group.
 */
export interface TimelineRow {
  position: number; group_no: number; exercise_id: number; sets: number; reps: number | null;
  work_seconds: number; rest_seconds: number; transition_seconds: number;
}
export type StepType = 'work' | 'set_rest' | 'transition_rest';
export interface Step { type: StepType; position: number; seconds: number; starts_at: number; exercise_id?: number; set_no?: number; reps?: number | null }

export function timeline(input: TimelineRow[]): Step[] {
  const rows = [...input].sort((a, b) => a.position - b.position);
  const groups: TimelineRow[][] = [];
  for (const r of rows) {
    const last = groups.at(-1);
    if (last && last[0].group_no === r.group_no) last.push(r); else groups.push([r]);
  }
  const out: Omit<Step, 'starts_at'>[] = [];
  groups.forEach((g, gi) => {
    const rounds = Math.max(...g.map((r) => r.sets));
    for (let rnd = 1; rnd <= rounds; rnd++) {
      const doing = g.filter((r) => r.sets >= rnd);
      doing.forEach((r, i) => {
        out.push({ type: 'work', position: r.position, exercise_id: r.exercise_id, set_no: rnd, reps: r.reps, seconds: r.work_seconds });
        if (i < doing.length - 1 && r.transition_seconds) out.push({ type: 'transition_rest', position: r.position, seconds: r.transition_seconds });
      });
      const last = g[g.length - 1];
      if (rnd < rounds && last.rest_seconds) out.push({ type: 'set_rest', position: last.position, seconds: last.rest_seconds });
    }
    const last = g[g.length - 1];
    if (gi < groups.length - 1 && last.transition_seconds) out.push({ type: 'transition_rest', position: last.position, seconds: last.transition_seconds });
  });
  let t = 0;
  return out.map((s) => { const step = { ...s, starts_at: t }; t += s.seconds; return step; });
}

export const totalSeconds = (rows: TimelineRow[]) => timeline(rows).reduce((a, s) => a + s.seconds, 0);

/** ACSM: kcal per minute = MET × 3.5 × body weight (kg) / 200. */
export const metKcal = (met: number, kg: number, activeMinutes: number) => (met * 3.5 * kg / 200) * activeMinutes;

/** Seconds per rep: the tempo's four numbers added up, else about 3 s for a controlled rep. */
export const repSeconds = (tempo: string | null | undefined) => (tempo && /^\d-\d-\d-\d$/.test(tempo) ? tempo.split('-').reduce((a, x) => a + Number(x), 0) : 3);
