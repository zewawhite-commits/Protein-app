import { beforeEach, describe, expect, it } from 'vitest';
import { activeOf, askedDay, fileWorkout, inUse, keepVersion, planDayOn, statusOf, withStatus, workoutDates, type Shelved } from './planShelf';
import { mergeSnapshots } from './sync';
import { matches, savedAsk, savedItems } from './savedItems';
import { buildReview, reviewText } from './review';
import { routineItems } from './planReminders';
import { daysList, drinks, isDay } from './wellnessPlan';
import { computeNudges } from './nudges';
import { archiveChat, findChats, pastChats, removeChat, renameChat } from './chats';
import { wantsPlanEdit } from './plan';
import { lastDone } from './liveWorkout';
import { useStore } from '@/store/useStore';

const s = () => useStore.getState();
const meal = (title: string, m = 'lunch') => ({ meal: m as 'lunch', title, items: [{ name: title, localName: '', searchQueries: [title], grams: 200 }] });
const day = (t: string) => ({ title: `${t} day`, meals: [meal(`${t} breakfast`, 'breakfast'), meal(`${t} lunch`)], tips: [] });
const wday = (name: string, weekday?: string) => ({ name, weekday, minutes: 40, focus: '', warmup: '', exercises: [{ name: 'Squat', sets: 3, reps: '8-10', restSeconds: 90, how: '' }] });
const wplan = (title = 'Strong') => ({ title, daysPerWeek: 2, days: [wday('Legs', 'Monday'), wday('Push', 'Thursday')], tips: [] }) as never;
const shelf = (id: string, x: Partial<Shelved> = {}): Shelved => ({ id, title: id, createdAt: 1, ...x });

describe('which plan is in use', () => {
  it('saving is not starting; starting one puts the other back to saved', () => {
    const list = withStatus([shelf('a', { status: 'active', statusAt: 1 }), shelf('b')], 'b', 'active', { startDate: '2027-01-02', endDate: '2027-01-08' }, 5);
    expect(list.map((x) => statusOf(x, list, '2027-01-03'))).toEqual(['saved', 'active']);
  });
  it('two phones each start one: the later start wins, and only one shows as in use', () => {
    const list = [shelf('a', { status: 'active', statusAt: 10 }), shelf('b', { status: 'active', statusAt: 20 })];
    expect(activeOf(list)!.id).toBe('b'); expect(statusOf(list[0], list, '2027-01-03')).toBe('saved');
  });
  it('a plan that has run out is finished, not gone', () => {
    const list = [shelf('a', { status: 'active', statusAt: 1, startDate: '2027-01-01', endDate: '2027-01-03' })];
    expect(statusOf(list[0], list, '2027-01-03')).toBe('active'); expect(statusOf(list[0], list, '2027-01-04')).toBe('completed');
  });
  it('days repeat, and the day asked for is found', () => {
    const p = { ...shelf('a', { status: 'active', startDate: '2027-01-02', endDate: '2027-01-07' }), plan: day('A'), days: [day('A'), day('B'), day('C')] };
    expect(['2027-01-01', '2027-01-02', '2027-01-04', '2027-01-05', '2027-01-08'].map((d) => planDayOn(p, d))).toEqual([null, 0, 2, 0, null]);
    expect(askedDay('swap lunch in my plan', p, '2027-01-03')).toBe(1);
    expect(askedDay('change day 3 of my plan', p, '2027-01-03')).toBe(2);
    expect(askedDay('swap tomorrow’s lunch in my plan', p, '2027-01-03')).toBe(2);
    expect(askedDay('swap Monday lunch in my plan', p, '2027-01-02')).toBe(2);
  });
  it('a weekly programme lands on its weekdays, every week', () => {
    expect(workoutDates(wplan(), '2027-01-02', 2)).toEqual([{ date: '2027-01-04', day: 0 }, { date: '2027-01-07', day: 1 }, { date: '2027-01-11', day: 0 }, { date: '2027-01-14', day: 1 }]);
  });
  it('the old single workout guide is filed once, in use, and a deleted one stays deleted', () => {
    const old = { plan: wplan(), createdAt: 7 }, one = fileWorkout([], old);
    expect(one).toHaveLength(1); expect(inUse(one)!.id).toBe('wp-7'); expect(fileWorkout(one, old)).toHaveLength(1); expect(fileWorkout([], old, { 'wp-7': 9 })).toHaveLength(0);
  });
});

describe('earlier versions', () => {
  it('small edits in one sitting are one version, AI edits always get their own, and the first is never lost', () => {
    let v = keepVersion<{ at: number; n: number }>(undefined, { at: 0, n: 0 });
    v = keepVersion(v, { at: 1000, n: 1 }); expect(v).toHaveLength(1);
    v = keepVersion(v, { at: 2000, n: 2 }, true); expect(v).toHaveLength(2);
    for (let i = 3; i < 12; i++) v = keepVersion(v, { at: i * 1e6, n: i }, true);
    expect(v).toHaveLength(5); expect(v[4].n).toBe(0); expect(v[0].n).toBe(11);
  });
});

describe('the store', () => {
  beforeEach(() => s().resetAll());
  it('a plan for several days is one plan; changing one day leaves the rest and keeps the version before', () => {
    const p = s().savePlan({ title: 'Week', plan: day('A'), days: [day('A'), day('B')], status: 'draft' });
    s().updateSavedPlan(p.id, { ...day('B'), meals: [meal('New lunch')] }, { day: 1, ai: true });
    const now = s().savedPlans[0];
    expect(now.days![0]).toEqual(day('A')); expect(now.days![1].meals[0].title).toBe('New lunch'); expect(now.versions![0].days![1]).toEqual(day('B')); expect(now.status).toBe('draft');
  });
  it('a new workout plan never replaces the old one, and finished workouts survive edits and deletion', () => {
    const a = s().saveWorkoutPlan(wplan('One'), { status: 'active' }); const b = s().saveWorkoutPlan(wplan('Two'), { status: 'draft' });
    expect(s().workoutPlans).toHaveLength(2); expect(s().workoutPlan!.id).toBe(a.id);
    useStore.setState({ workoutLogs: [{ id: 'l', date: '2027-01-02', startedAt: 1, name: 'Legs', minutes: 30, planId: a.id, planDay: 0, exercises: [{ name: 'Squat', sets: [{ reps: 10, weightKg: 20, done: true }] }] }] as never });
    s().updateWorkoutPlan(a.id, wplan('One changed')); s().removeWorkoutPlan(a.id);
    expect(s().workoutLogs).toHaveLength(1); expect(s().workoutPlans.map((x) => x.id)).toEqual([b.id]); expect(s().workoutPlan).toBeNull();
  });
  it('planner: refreshing swaps uneaten meals only; pausing takes them off', () => {
    const food = { id: 'f', name: 'Rice', category: '', per100: { kcal: 130, protein: 2.7 }, source: 'test' } as never, d = '2099-01-01';
    s().placePlanMeals('p', [{ date: d, meal: 'lunch', food, grams: 100 }, { date: d, meal: 'dinner', food, grams: 100 }]);
    const lunch = s().entries.find((e) => e.meal === 'lunch')!; s().updateEntry(lunch.id, { planned: false });
    expect(s().placePlanMeals('p', [{ date: d, meal: 'lunch', food, grams: 300 }, { date: d, meal: 'dinner', food, grams: 300 }])).toBe(1);
    expect(s().entries.map((e) => [e.meal, e.grams]).sort()).toEqual([['dinner', 300], ['lunch', 100]]);
    s().placePlanMeals('p', []); expect(s().entries.map((e) => e.meal)).toEqual(['lunch']);
  });
  it('programme workouts go in the planner once, and a finished one is not repeated', () => {
    const p = s().saveWorkoutPlan(wplan()); const rows = [{ date: '2099-01-05', day: 0 }, { date: '2099-01-08', day: 1 }];
    expect(s().placePlanWorkouts(p, rows)).toBe(2); expect(s().placePlanWorkouts(p, rows)).toBe(2); expect(s().scheduledWorkouts).toHaveLength(2);
    expect(s().scheduledWorkouts.find((w) => w.planDay === 0)!.exercises![0]).toMatchObject({ name: 'Squat', sets: 3, reps: 8, rest: 90 });
    useStore.setState((x) => ({ scheduledWorkouts: x.scheduledWorkouts.map((w) => (w.planDay === 0 ? { ...w, doneLogId: 'z' } : w)) }));
    s().placePlanWorkouts(p, rows); expect(s().scheduledWorkouts).toHaveLength(2);
  });
  it('deleting a chat keeps saved plans, and deleting a plan keeps the chat; a renamed chat keeps its name', () => {
    const p = s().savePlan({ title: 'From chat', plan: day('A') });
    archiveChat([{ role: 'user', content: 'Make me a plan' }, { role: 'assistant', content: 'Done, with salmon' }], 'c1'); renameChat('c1', 'My salmon plan');
    archiveChat([{ role: 'user', content: 'Make me a plan' }, { role: 'assistant', content: 'Done, with salmon' }, { role: 'user', content: 'Thanks' }], 'c1');
    expect(pastChats()[0].title).toBe('My salmon plan'); expect(findChats(pastChats<{ content: string }>(), 'salmon thanks')).toHaveLength(1); expect(findChats(pastChats<{ content: string }>(), 'beef')).toHaveLength(0);
    removeChat('c1'); expect(s().savedPlans.map((x) => x.id)).toEqual([p.id]);
    archiveChat([{ role: 'user', content: 'Hi there' }], 'c2'); s().removeSavedPlan(p.id); expect(pastChats()).toHaveLength(1);
  });
});

describe('two phones', () => {
  it('plans, programmes, routines, advice and reviews from both are kept; deleted ones stay gone', () => {
    const x = (id: string, updatedAt = 5) => ({ id, title: id, createdAt: 1, updatedAt });
    const a = { savedPlans: [x('p1')], workoutPlans: [x('w1')], wellnessPlans: [x('h1')], settings: { coachSaved: [{ ...x('s1'), text: 'a' }], coachCreations: { p1: { archived: true, at: 9 } } }, deleted: { gone: 50 } } as never;
    const b = { savedPlans: [x('p2')], workoutPlans: [x('w2'), x('gone')], wellnessPlans: [x('h2')], settings: { coachSaved: [{ ...x('s2'), text: 'b' }], coachCreations: { p1: { archived: false, at: 3 } } } } as never;
    const m = mergeSnapshots(a, b, 1, 2, 100) as unknown as Record<string, { id: string }[]> & { settings: { coachSaved: { id: string }[]; coachCreations: Record<string, { archived: boolean }> } };
    const ids = (l: { id: string }[]) => l.map((i) => i.id).sort();
    expect([ids(m.savedPlans), ids(m.workoutPlans), ids(m.wellnessPlans), ids(m.settings.coachSaved)]).toEqual([['p1', 'p2'], ['w1', 'w2'], ['h1', 'h2'], ['s1', 's2']]);
    expect(m.settings.coachCreations.p1.archived).toBe(true);
  });
});

describe('finding saved things from chat', () => {
  beforeEach(() => s().resetAll());
  const ask = (q: string) => savedAsk(q, savedItems(s(), '2027-01-02'));
  it('opens what was asked for', () => {
    const a = s().savePlan({ title: 'High protein week', plan: day('A') }); s().savePlan({ title: 'Light week', plan: day('B') }); s().setPlanStatus(a.id, 'active', { startDate: '2027-01-01', endDate: '2027-01-07' });
    s().saveWorkoutPlan(wplan('Strong'));
    useStore.setState({ savedMeals: [{ id: 'boil', name: 'Seafood boil', createdAt: 1, items: [{ foodId: 'x', grams: 200, food: { name: 'Shrimp, cooked' } }] }] as never });
    expect(ask('Open my current meal plan.')!.items.map((i) => i.title)).toEqual(['High protein week']);
    expect(ask('Show my saved workouts.')!.items.map((i) => i.title)).toEqual(['Strong']);
    expect(ask('Bring back the seafood boil I saved.')!.items.map((i) => i.to)).toEqual(['/meal?saved=boil']);
    expect(ask('can you find the shrimp meal I saved')!.items.map((i) => i.id)).toEqual(['boil']);
    expect(ask('show my saved lasagne')!.items).toEqual([]);
  });
  it('leaves ordinary questions alone', () => {
    for (const q of ['Show me how much protein I had today', 'What should I eat?', 'How do I save money on food?', 'Show me a high protein recipe', 'What are good workouts for my back?', 'open']) expect(ask(q), q).toBeNull();
    for (const q of ['Open my current meal plan.', 'Show my saved meal plans', 'Bring back the meal plan I saved']) expect(wantsPlanEdit(q), q).toBe(false);
  });
  it('search looks inside too', () => {
    s().savePlan({ title: 'Week', plan: day('Salmon') }); const i = savedItems(s())[0];
    expect(matches(i, 'salmon lunch')).toBe(true); expect(matches(i, 'meal plan')).toBe(true); expect(matches(i, 'beef')).toBe(false);
  });
});

describe('reviews come only from the diary', () => {
  const e = (date: string, per100: object, grams = 100, name = 'Chicken') => ({ id: date + name, date, meal: 'lunch', loggedAt: 1, foodId: 'x', grams, food: { name, per100 } }) as never;
  const base = { today: '2027-01-02', profile: null, targets: { kcal: 2000, protein: 100, fiber: 28 }, workoutDates: ['2027-01-01'], weights: [] };
  it('an empty week says so and counts nothing as zero', () => { const r = buildReview('week', { ...base, entries: [] }); expect(r.days).toBe(0); expect(r.facts).toHaveLength(1); expect(r.next[0]).toMatch(/not counted as zero/); });
  it('protein: averages logged days only', () => {
    const r = buildReview('protein', { ...base, entries: [e('2027-01-01', { kcal: 165, protein: 30 }, 200), e('2027-01-02', { kcal: 165, protein: 30 }, 400)] });
    expect(Object.fromEntries(r.facts)).toMatchObject({ Protein: '90 of 100 g a day', 'Target met': '1 of 2 days' }); expect(r.next.join(' ')).toMatch(/Only 2 days logged/); expect(reviewText(r)).toMatch(/Chicken: 180 g/);
  });
  it('fibre: a missing figure is never called low', () => expect(buildReview('fiber', { ...base, entries: [e('2027-01-02', { kcal: 100, protein: 5 })] }).facts[1][1]).toMatch(/no fibre figure/));
});

describe('wellness routines and notices', () => {
  it('drinks add up to the goal exactly', () => { for (const n of [4, 5, 6, 7, 8]) { const d = drinks(2500, n); expect(d).toHaveLength(n); expect(new Set(d.map((x) => x.split(':')[0])).size).toBe(n); expect(d.reduce((a, x) => a + Number(/(\d+) ml/.exec(x)![1]), 0)).toBe(2500); } });
  it('reminders only on its days', () => {
    const t = { h: { time: '08:00', days: [6], title: 'Walk', link: '/my-plans?open=h' } };
    expect(routineItems(['2027-01-02', '2027-01-03'], t, []).map((x) => [x.date, x.link])).toEqual([['2027-01-02', '/my-plans?open=h']]);
    expect(daysList([1, 0])).toBe('Mon, Sun'); expect(daysList()).toBe('Every day'); expect(isDay({ weekdays: [6] }, '2027-01-02')).toBe(true);
  });
  const n = (now: Date, times = {}) => computeNudges({ date: '2027-01-04', now, entries: [], totals: { protein: 0, kcal: 0, sodium: 0, fiber: 0 } as never, proteinGoal: 0, targets: null, streak: 0, times, loggedWeek: 5, drafts: [{ id: 'd', title: 'Week', link: '/x' }], ending: [{ id: 'e', title: 'Old', link: '/y', last: 'today' }] }).map((x) => x.id);
  it('plan and review notices come when due and can be switched off', () => {
    const mon = new Date('2027-01-04T09:00:00'), tue = new Date('2027-01-05T09:00:00');
    expect(n(mon)).toEqual(expect.arrayContaining(['draft:d', 'ending:e:2027-01-04', '2027-01-04:review'])); expect(n(tue)).not.toContain('2027-01-04:review');
    expect(n(mon, { planNewsOn: false, reviewOn: false }).filter((x) => /draft|ending|review/.test(x))).toEqual([]);
  });
});

it('last time shows the newest finished workout with that exercise', () => {
  const log = (startedAt: number, reps: number[], kg?: number) => ({ id: String(startedAt), date: '', startedAt, name: '', minutes: 1, exercises: [{ name: 'Squat', sets: reps.map((r) => ({ reps: r, weightKg: kg, done: true })) }] }) as never;
  expect(lastDone([log(1e12, [5, 5], 50), log(2e12, [10, 10, 10], 20)], 'squat', (k) => `${k} kg`)).toMatch(/^3 × 10 at 20 kg/); expect(lastDone([], 'squat', String)).toBeNull();
});
