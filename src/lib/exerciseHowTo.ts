/**
 * A full written "How to" for every exercise: starting position, steps, breathing, how many reps or how
 * long, common mistakes and beginner tips. Our own written guides are used as they are; for the other
 * exercises (Free Exercise DB steps) the start position is taken from their steps, and breathing,
 * mistakes and tips come from the movement pattern (press, row, squat, hinge, curl, stretch, …).
 */
import { suggested, type Exercise } from './exerciseDb';

export interface HowTo { start: string; steps: string[]; breathing: string; dose: string; mistakes: string[]; tips: string[] }

type Pattern = 'push' | 'overhead' | 'pull' | 'vertical_pull' | 'squat' | 'lunge' | 'hinge' | 'bridge' | 'curl' | 'triceps' | 'raise' | 'fly' | 'shrug' | 'calf'
  | 'leg_machine' | 'crunch' | 'plank' | 'rotation' | 'carry' | 'jump' | 'olympic' | 'cardio' | 'stretch' | 'mobility' | 'general';

const RULES: [RegExp, Pattern][] = [
  [/stretch|child'?s pose|pigeon|butterfly|toe touch|hug|smr|foam roll|lacrosse|\bcat\b|cobra|downward dog/i, 'stretch'],
  [/clean|snatch|jerk|high pull|muscle up/i, 'olympic'],
  [/tricep/i, 'triceps'],
  [/jump|\bhops?\b|bound|plyo|skater|burpee|box jump/i, 'jump'],
  [/treadmill|jog|\brun|bicycling|cycling|rowing, stationary|elliptical|stair|walking, |rope jumping|step mill|trail/i, 'cardio'],
  [/carry|farmer|walk(?!ing lunge)|sled|yoke|stone/i, 'carry'],
  [/plank|hollow|bridge hold|l-sit|wall sit|hold/i, 'plank'],
  [/twist|rotation|woodchop|wood chop|russian|windmill|landmine 180|oblique/i, 'rotation'],
  [/crunch|sit-?up|leg raise|knee raise|v-up|jackknife|ab roll|rollout|toes to bar|flutter|dead bug|bicycle|scissor|tuck/i, 'crunch'],
  [/calf|calves|heel raise/i, 'calf'],
  [/hip thrust|glute bridge|bridge|butt lift|kickback|donkey|fire hydrant|clamshell|abduct|adduct/i, 'bridge'],
  [/deadlift|good morning|rdl|romanian|swing|hyperextension|back extension|pull through|rack pull/i, 'hinge'],
  [/lunge|split squat|step ?up|bulgarian|step-up/i, 'lunge'],
  [/squat|leg press|hack|sissy|pistol/i, 'squat'],
  [/leg extension|leg curl|hamstring curl|glute ham/i, 'leg_machine'],
  [/pull-?up|chin-?up|pulldown|pullups|chinups/i, 'vertical_pull'],
  [/\brows?\b|rowing|face pull|pull apart|reverse fly|rear delt/i, 'pull'],
  [/shrug/i, 'shrug'],
  [/curl/i, 'curl'],
  [/tricep|skull|pushdown|kickback|dip|french press|close-grip|extension/i, 'triceps'],
  [/fly|flye|crossover|pec deck/i, 'fly'],
  [/lateral raise|front raise|side raise|raise|upright/i, 'raise'],
  [/shoulder press|military|overhead press|arnold|push press|handstand|pike/i, 'overhead'],
  [/press|push-?up|pushup|bench|dip/i, 'push'],
  [/circle|swing|rotation|mobility|roll|rock/i, 'mobility'],
];

const BREATH: Record<Pattern, string> = {
  push: 'Breathe in as you lower; breathe out as you press away. Keep your stomach braced.',
  overhead: 'Breathe in and brace before each press; breathe out as you push overhead.',
  pull: 'Breathe out as you pull in; breathe in as you let the weight go back.',
  vertical_pull: 'Breathe out as you pull up; breathe in on the way down.',
  squat: 'Take a breath in and brace before you go down; breathe out as you stand up.',
  lunge: 'Breathe in as you lower; breathe out as you push back up.',
  hinge: 'Breathe in and brace your stomach before each rep; breathe out at the top.',
  bridge: 'Breathe out as you lift and squeeze; breathe in as you lower.',
  curl: 'Breathe out as you curl up; breathe in as you lower slowly.',
  triceps: 'Breathe out as you straighten your arms; breathe in as you bend them.',
  raise: 'Breathe out as you lift; breathe in as you lower slowly.',
  fly: 'Breathe in as your arms open; breathe out as you bring them together.',
  shrug: 'Breathe out as you lift your shoulders; breathe in as you lower them.',
  calf: 'Breathe out as you rise onto your toes; breathe in as you lower.',
  leg_machine: 'Breathe out as you move the pad; breathe in as you return slowly.',
  crunch: 'Breathe out as you curl or lift; breathe in as you return. Never hold your breath.',
  plank: 'Keep breathing slowly and steadily the whole time. Don’t hold your breath.',
  rotation: 'Breathe out as you turn; breathe in as you come back to the middle.',
  carry: 'Take short, steady breaths while keeping your stomach braced.',
  jump: 'Breathe out as you jump; breathe in as you land and reset.',
  olympic: 'Breathe in and brace before you lift; breathe out once the bar is secured.',
  cardio: 'Breathe rhythmically. If you can’t say a short sentence, slow down a little.',
  stretch: 'Breathe slowly and deeply. Let each breath out help you relax a little further.',
  mobility: 'Breathe naturally and move slowly with your breath.',
  general: 'Breathe out during the hardest part of the move; breathe in as you return. Don’t hold your breath.',
};

const MISTAKES: Record<Pattern, string[]> = {
  push: ['Letting the elbows flare straight out to the sides', 'Bouncing or dropping into the bottom', 'Arching the lower back or lifting the hips'],
  overhead: ['Leaning back and arching the lower back', 'Pressing the weight forward instead of straight up', 'Shrugging the shoulders up to the ears'],
  pull: ['Jerking the weight with your body', 'Rounding the back', 'Pulling with the arms only instead of squeezing the shoulder blades'],
  vertical_pull: ['Swinging or kicking to get up', 'Only going halfway down', 'Shrugging the shoulders instead of pulling them down'],
  squat: ['Knees caving inward', 'Heels lifting off the floor', 'Rounding the back or leaning far forward'],
  lunge: ['Front knee caving inward', 'Steps that are too short', 'Leaning the body forward over the front knee'],
  hinge: ['Rounding the lower back', 'Letting the weight drift away from the legs', 'Bending the knees into a squat instead of pushing the hips back'],
  bridge: ['Arching the lower back at the top instead of squeezing the glutes', 'Pushing through the toes instead of the heels', 'Rushing the reps'],
  curl: ['Swinging the body to lift the weight', 'Letting the elbows drift forward', 'Dropping the weight quickly on the way down'],
  triceps: ['Letting the elbows flare out or move around', 'Using too much weight and swinging', 'Not straightening the arm fully'],
  raise: ['Swinging the weight up', 'Lifting above shoulder height with a shrug', 'Using a weight that is too heavy'],
  fly: ['Bending and straightening the elbows (turning it into a press)', 'Lowering too far and straining the shoulder', 'Going too heavy'],
  shrug: ['Rolling the shoulders in circles', 'Bending the elbows to pull', 'Using a weight too heavy to hold at the top'],
  calf: ['Bouncing at the bottom', 'Not rising all the way onto the toes', 'Rushing the reps'],
  leg_machine: ['Swinging the weight with momentum', 'Lifting the hips off the seat', 'Letting the weight slam down'],
  crunch: ['Pulling on the neck with the hands', 'Using momentum instead of the stomach muscles', 'Arching the lower back off the floor'],
  plank: ['Hips sagging toward the floor', 'Hips pushed too high', 'Holding the breath'],
  rotation: ['Twisting from the lower back instead of the upper body', 'Moving too fast', 'Letting the hips swing'],
  carry: ['Leaning to one side', 'Shrugging the shoulders', 'Taking short, rushed steps'],
  jump: ['Landing with straight, stiff legs', 'Knees caving in on landing', 'Doing too many when tired'],
  olympic: ['Pulling with the arms too early', 'Bar drifting away from the body', 'Trying it heavy without coaching'],
  cardio: ['Starting much too fast', 'Skipping the warm-up and cool-down', 'Long, heavy strides'],
  stretch: ['Bouncing', 'Forcing the stretch into pain', 'Holding the breath'],
  mobility: ['Rushing the movement', 'Forcing the end of the range'],
  general: ['Rushing the reps', 'Using a weight you can’t control', 'Losing good posture as you tire'],
};

const TIPS: Record<Pattern, string[]> = {
  push: ['Start with an easier version (incline or knees down) until you can do 10 good reps.', 'Lower for about 2 seconds every rep.'],
  overhead: ['Start light: the shoulders tire quickly.', 'Squeeze your glutes and stomach to keep your back from arching.'],
  pull: ['Think “elbows back” and squeeze your shoulder blades together.', 'Pause for a second at the end of each pull.'],
  vertical_pull: ['Use a band or the assisted machine until you can do several full reps.', 'Start each rep by pulling your shoulders down.'],
  squat: ['Squat to a chair or box first to learn the depth.', 'Keep your weight over the middle of your feet.'],
  lunge: ['Hold a wall or chair for balance at first.', 'Go only as low as you can with good control.'],
  hinge: ['Practise the movement with a broomstick or very light weight first.', 'Imagine closing a door behind you with your hips.'],
  bridge: ['Hold the top for 2 seconds and really squeeze.', 'Keep your ribs down so the glutes do the work.'],
  curl: ['Pick a weight you can lift 12 times without swinging.', 'Keep your elbows pinned to your sides.'],
  triceps: ['Keep your upper arm still; only the forearm moves.', 'Start light: elbows don’t like heavy jerks.'],
  raise: ['Use light weights: 1–5 kg is normal here.', 'Lead with your elbows and stop at shoulder height.'],
  fly: ['Keep a soft, fixed bend in the elbows the whole time.', 'Go light and feel the chest stretch.'],
  shrug: ['Lift straight up toward your ears and pause.', 'Keep your arms straight.'],
  calf: ['Pause one second at the top and one at the bottom.', 'Hold a wall for balance.'],
  leg_machine: ['Set the seat so the joint lines up with the machine’s pivot.', 'Start with a light weight to learn the range.'],
  crunch: ['Small, slow movements work better than big fast ones.', 'Press your lower back gently into the floor.'],
  plank: ['Start with short holds (10–20 seconds) and add time each week.', 'Squeeze your glutes to keep a straight line.'],
  rotation: ['Start without weight and move slowly.', 'Keep your hips still and turn your chest.'],
  carry: ['Walk slowly and stand tall.', 'Start with a weight you can hold for 30 seconds.'],
  jump: ['Start with small jumps and soft landings.', 'Rest fully between sets so every jump is good.'],
  olympic: ['Learn this lift with a qualified coach.', 'Practise with an empty bar or a broomstick first.'],
  cardio: ['Start with 10–15 minutes and build up.', 'Walk–run intervals are a great start for beginners.'],
  stretch: ['Hold for 20–30 seconds, then switch sides.', 'Stretch after a warm-up or at the end of a workout.'],
  mobility: ['Do 5–10 slow reps as a warm-up.', 'Make the movement a little bigger each rep.'],
  general: ['Start light and learn the movement first.', 'Stop a couple of reps before failure.'],
};

export function patternOf(name: string): Pattern {
  return RULES.find(([re]) => re.test(name))?.[1] ?? 'general';
}

/** Splits the database steps into a starting position and the movement steps. */
function splitStart(steps: string[]): { start: string; steps: string[] } {
  const clean = steps.map((s) => s.trim()).filter(Boolean);
  const i = clean.findIndex((s) => /starting position|start position|begin/i.test(s));
  if (i >= 0 && i < clean.length - 1) {
    const start = clean.slice(0, i + 1).join(' ').replace(/\s*This will be your starting position\.?/i, '').trim();
    return { start: start || clean[0], steps: clean.slice(i + 1) };
  }
  if (clean.length > 1) return { start: clean[0], steps: clean.slice(1) };
  return { start: 'Set up in a comfortable, stable position with good posture.', steps: clean };
}

/** Steps that just say "repeat" become a clearer final step. */
const tidy = (steps: string[]) => steps.map((s) => (/^repeat( for)? the recommended/i.test(s) ? 'Repeat for the suggested number of reps (below).' : s));

export function howTo(e: Exercise): HowTo {
  const g = e.guide;
  const p = patternOf(e.name);
  if (g) {
    return { start: g.start, steps: g.steps, breathing: g.breathing, dose: suggested(e), mistakes: g.mistakes.length ? g.mistakes : MISTAKES[p], tips: [g.easier && `Easier version: ${g.easier.replace(/\.$/, '')}.`, ...TIPS[p]].filter(Boolean).slice(0, 3) as string[] };
  }
  const kindPattern: Pattern = e.kind === 'cardio' ? 'cardio' : e.category === 'flexibility' ? 'stretch' : p;
  const s = splitStart(e.steps);
  const tips = [...TIPS[kindPattern]];
  if (e.level === 3) tips.unshift('This is an advanced exercise: master an easier version first.');
  return { start: s.start, steps: tidy(s.steps), breathing: BREATH[kindPattern], dose: suggested(e), mistakes: MISTAKES[kindPattern], tips };
}
