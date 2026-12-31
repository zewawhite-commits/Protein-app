/**
 * How hard each exercise really is, and the kit it really needs.
 *
 * The exercise collection rates some hard moves too low (pull-ups and dips "beginner", muscle-ups and
 * snatches "intermediate") and lists moves that hang from a bar as "body only". These lists correct it.
 * A workout is as hard as its hardest exercise, and needs every piece of kit its exercises need.
 * The rule used: Beginner is safe to learn alone with a light load or no load; Intermediate needs real strength,
 * balance, a loaded barbell technique or hard landings; Advanced is a move most trained people have to build
 * up to (lifting your whole body with the arms, one-limb versions, the Olympic lifts).
 *
 * Keys are the exercise's slug (its name in lower case with dashes). Every version of a move (wide grip,
 * paused, slow tempo…) shares its key, so it is corrected too.
 */
export const moveSlug = (name: string) => name.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const list = (s: string) => s.trim().split(/\s+/);

/** Intermediate: rated Beginner in the collection. */
const INTERMEDIATE = list(`
  chin-up inverted-row dips-triceps-version bench-dips parallel-bar-dip knee-hip-raise-on-parallel-bars
  decline-push-up push-ups-with-feet-elevated plyo-push-up suspended-push-up suspended-reverse-crunch push-up-to-side-plank isometric-wipers
  jackknife-sit-up janda-sit-up otis-up exercise-ball-pull-in decline-oblique-crunch
  single-leg-high-box-squat single-leg-push-off smith-single-leg-split-squat platform-hamstring-slides
  barbell-bench-press-medium-grip barbell-incline-bench-press-medium-grip decline-barbell-bench-press close-grip-barbell-bench-press jm-press
  barbell-squat barbell-side-split-squat barbell-walking-lunge bent-over-barbell-row stiff-leg-barbell-good-morning
  standing-military-press bradford-rocky-presses standing-bradford-press anti-gravity-press clean-deadlift clean-shrug
  one-arm-dumbbell-bench-press extended-range-one-arm-kettlebell-floor-press kettlebell-pirate-ships landmine-180s crucifix sandbag-load bear-crawl-sled-drags prowler-sprint
  cable-iron-cross cable-judo-flip front-raise-and-pullover
  alternate-leg-diagonal-bound box-jump-multiple-response box-skip front-box-jump front-cone-hops-or-hurdle-hops hurdle-hops knee-tuck-jump
  lateral-bound lateral-box-jump lateral-cone-hops quick-leap rocket-jump scissors-jump split-jump
  side-hop-sprint stride-jump-crossover
  single-leg-hop-progression single-leg-lateral-hop single-leg-stride-jump
`);

/** Advanced: rated Beginner or Intermediate in the collection. */
const EXPERT = list(`
  pullups v-bar-pullup wide-grip-rear-pull-up weighted-pull-ups gironda-sternum-chins side-to-side-chins gorilla-chin-crunch rocky-pull-ups-pulldowns
  muscle-up kipping-muscle-up ring-dips rope-climb london-bridges
  single-arm-push-up clock-push-up drop-push incline-push-up-depth-jump depth-jump-leap linear-depth-jump
  natural-glute-ham-raise floor-glute-ham-raise barbell-ab-rollout smith-machine-pistol-squat
  clean clean-and-press clean-from-blocks power-clean power-clean-from-blocks split-clean hang-clean hang-clean-below-the-knees
  snatch muscle-snatch power-snatch-from-blocks snatch-balance heaving-snatch-balance split-jerk jerk-balance rack-delivery
  one-arm-kettlebell-clean-and-jerk one-arm-kettlebell-jerk one-arm-kettlebell-split-jerk two-arm-kettlebell-jerk double-kettlebell-jerk
  kettlebell-turkish-get-up-lunge-style kettlebell-turkish-get-up-squat-style advanced-kettlebell-windmill double-kettlebell-windmill
  bottoms-up-clean-from-the-hang-position double-kettlebell-alternating-hang-clean
  log-lift tire-flip atlas-stone-trainer
`);

/** What a move really needs, where the collection says nothing (or "body only"). */
const KIT: Record<string, string[]> = {
  'pull-up bar': list(`pullups chin-up v-bar-pullup wide-grip-rear-pull-up gironda-sternum-chins side-to-side-chins gorilla-chin-crunch mixed-grip-chin one-arm-chin-up
    rocky-pull-ups-pulldowns scapular-pull-up inverted-row hanging-leg-raise hanging-pike muscle-up kipping-muscle-up one-handed-hang`),
  'dip bars': list('dips-triceps-version dips-chest-version parallel-bar-dip knee-hip-raise-on-parallel-bars'),
  'gym rings': list('ring-dips'),
  'climbing rope': list('rope-climb london-bridges'),
  'decline bench': list('decline-crunch decline-oblique-crunch decline-reverse-crunch'),
  'exercise ball': list('crunch-legs-on-exercise-ball push-ups-with-feet-on-an-exercise-ball'),
  dumbbell: list('close-grip-push-up-off-of-a-dumbbell'),
};

export type MoveLevel = 'beginner' | 'intermediate' | 'expert';
const RANK: MoveLevel[] = ['beginner', 'intermediate', 'expert'];
const RAISED = new Map<string, MoveLevel>([...INTERMEDIATE.map((s) => [s, 'intermediate'] as const), ...EXPERT.map((s) => [s, 'expert'] as const)]);
const NEEDS = new Map(Object.entries(KIT).flatMap(([kit, moves]) => moves.map((m) => [m, kit] as const)));

/** The corrected level: never lower than the collection's own. */
export function moveLevel(slug: string, level: string): MoveLevel {
  const own = Math.max(0, RANK.indexOf(level as MoveLevel));
  return RANK[Math.max(own, RANK.indexOf(RAISED.get(slug) ?? 'beginner'))];
}
/** The kit a move needs: the collection's own answer, unless it says nothing and the move plainly needs some. */
export const moveKit = (slug: string, equipment: string | null): string | null =>
  !equipment || equipment === 'body only' ? NEEDS.get(slug) ?? equipment : equipment;

/** The hardest of a few levels. */
export const hardest = (levels: string[]): MoveLevel => RANK[Math.max(0, ...levels.map((l) => RANK.indexOf(l as MoveLevel)))];

/** For the database: the moves to raise to at least this level, and the moves that need kit. */
export const RAISED_TO = { intermediate: INTERMEDIATE, expert: EXPERT };
export const NEEDS_KIT: [move: string, kit: string][] = [...NEEDS];
