import { a, G, I, L, S } from './make.js';
import type { Guide } from './types.js';

const SLEEP = 'Better sleep', REST = 'Rest and energy', DAY = 'Daily routines', HABIT = 'Building habits', TIME = 'Time and space', STRESS = 'Stress & calm', FEEL = 'Feelings', PEOPLE = 'People and balance';
const CRISIS = 'If you think about harming yourself, call emergency services or a crisis line now. You deserve help today.';

/** Sleep, daily habits and mental wellbeing. */
export const CALM: Guide[] = [
  a('sleep-schedule', 'sleep', SLEEP, 'routine', 'Build a sleep schedule', 'Fix your wake-up time first. Bedtime follows.', 'bedtime, wake time, sleep routine, weekend lie-in, fix sleep', [
    ['Why it works', S, 'Your body clock likes a pattern. The US heart, lung and blood institute advises keeping the same times every day, with weekends no more than about an hour different.'],
    ['Changing your times', G, 'Shift by 15 to 20 minutes every two or three days. Meals, light and exercise should move with it.'],
    ['How much sleep?', S, 'Most adults need seven hours or more.'],
  ], { easy: true, when: 'any', steps: ['Choose a wake-up time you can keep every day', 'Count back eight hours. That’s lights out', 'Set an alarm one hour before it, to start winding down', 'Get up at your time, even after a bad night', 'Nap for 20 minutes at most, before mid-afternoon'], help: 'See a doctor if you still can’t sleep three nights a week after a month.', src: ['sleephabits', 'cdcsleep'], next: ['morning-light', 'sleep-better', 'body-clock'] }),
  a('morning-light', 'sleep', SLEEP, 'routine', 'Morning light', 'Daylight early helps you sleep that night.', 'morning sunlight, daylight, circadian, wake up, light', [
    ['Why', S, 'Light is the strongest signal to your body clock. Bright light in the morning pulls it earlier. Bright light at night pushes it later.'],
    ['How long?', L, 'Nobody has proved a perfect number. Aim for about 30 minutes of daylight a day, and take some of it in the morning. Cloudy days still count.'],
  ], { easy: true, when: 'morning', steps: ['Open the curtains as soon as you get up', 'Go outside within an hour or two, for 10 to 30 minutes', 'Walk, or have your drink out there', 'Work near a window if you can'], safety: ['Never look at the sun.', 'Use sunscreen if the UV index is 3 or more.', 'Ask a doctor before using a light lamp if you have bipolar disorder or an eye condition.'], src: ['sleephabits', 'nhlbihandout', 'circadian'], next: ['body-clock', 'morning-routine', 'walking'] }),
  a('sleep-environment', 'sleep', SLEEP, 'guide', 'A bedroom that helps you sleep', 'Cool, dark, quiet, and no clock-watching.', 'bedroom, temperature, blackout, noise, mattress, pillow, sleep environment', [
    ['The basics', S, ['Cool: many people sleep best at about 16 to 19°C', 'Dark: thick curtains or an eye mask', 'Quiet: earplugs, or a fan for steady sound', 'Phone out of reach, clock turned away']],
    ['Bed for sleep', S, 'Work, scroll and watch TV somewhere else if you can, so your mind links bed with sleep.'],
    ['Small comforts', G, 'Breathable sheets, a pillow that keeps your neck level, and bedding washed every week or two. An expensive mattress isn’t a must.'],
  ], { easy: true, src: ['sleephabits', 'hulsleep'], next: ['sleep-schedule', 'screens-before-bed', 'evening-wind-down'] }),
  a('bedtime-relaxation', 'sleep', SLEEP, 'routine', 'Relax before bed', 'Ten minutes for a busy mind.', 'racing thoughts, can’t sleep, bedtime, body scan, worry list', [
    ['What studies say', L, 'Relaxation and mindfulness help some people sleep a little better. They’re safe to try alongside good habits.'],
    ['If you can’t drop off', S, 'After about 20 minutes, get up. Do something quiet in low light, and go back when you’re sleepy.'],
  ], { easy: true, when: 'evening', steps: ['Write down tomorrow’s tasks and any worries', 'Dim the lights', 'Lie down, breathe in for 4 and out for 6, ten times', 'Tense your feet for 5 seconds, then let go', 'Move up: legs, tummy, hands, shoulders, face'], safety: ['Skip tensing any part that hurts.'], src: ['sleepmindbody', 'relaxpdf', 'sleephabits'], next: ['evening-wind-down', 'relaxation-techniques', 'sleep-better'] }),
  a('screens-before-bed', 'sleep', SLEEP, 'guide', 'Screens and sleep', 'The scrolling matters as much as the light.', 'blue light, phone in bed, night mode, scrolling, tv', [
    ['Two problems', S, 'Bright light in the evening can push your body clock later. And videos, messages and news keep your mind awake and eat into your sleep time.'],
    ['What to do', S, ['Put screens away an hour before bed', 'Charge your phone outside the bedroom', 'Use a simple alarm clock', 'If you must use it, dim it and keep it dull']],
    ['Night mode', L, 'Warmer colours cut blue light, but studies haven’t shown much better sleep from that alone.'],
  ], { easy: true, src: ['sleephabits', 'aaobluelight'], next: ['digital-wellbeing', 'bedtime-relaxation', 'sleep-environment'] }),
  a('sleep-skin', 'sleep', SLEEP, 'guide', 'Sleep and your skin', '“Beauty sleep” has a little science behind it.', 'beauty sleep, skin repair, dull skin, wrinkles, pillowcase', [
    ['What studies found', L, 'In a study of 60 women, good sleepers’ skin recovered its barrier about 30% better after three days than poor sleepers’. Another study of a short spell of lost sleep found no clear change to the barrier. These studies show a link, not proof.'],
    ['Silk pillowcases', I, 'They’re smooth and cut friction on hair. Claims about wrinkles aren’t proven.'],
    ['At night', G, ['Cleanse and moisturise before you’re too tired', 'Clean pillowcase every week', 'Tie hair back if you get spots at the hairline']],
  ], { easy: true, src: ['sleepskin', 'sleepbarrier'], next: ['evening-skincare', 'sleep-better', 'skin-barrier'] }),
  a('sleep-exercise', 'sleep', REST, 'guide', 'Sleep, training and recovery', 'The cheapest recovery tool there is.', 'athlete sleep, muscle recovery, performance, late workout, soreness', [
    ['What studies show', L, 'Reviews of athletes found that sleeping 45 minutes to two hours longer helped performance. Most studies were small and short.'],
    ['After a bad night', G, 'Keep the session, but make it easier. Reaction time and effort suffer, so skip your heaviest lifts.'],
    ['Evening workouts', L, 'Exercise helps sleep overall. Hard sessions right before bed keep some people awake. If that’s you, finish a few hours earlier.'],
    ['Food for the night', G, 'Eat protein and carbs after late training. Don’t go to bed hungry or very full.'],
  ], { src: ['sleepathletes', 'sleepathletes2', 'sleephabits'], next: ['rest-days', 'recovery', 'sleep-schedule'] }),
  a('rest-days', 'sleep', REST, 'guide', 'Rest days', 'You get stronger between sessions, not during them.', 'rest day, overtraining, active recovery, burnout, sore muscles', [
    ['How many?', G, 'One or two easy days a week suit most people. Leave about 48 hours before you train the same muscles hard again.'],
    ['What to do on one', G, 'Walk, stretch, swim gently, or nothing at all. All of them count.'],
    ['Signs of too much', S, ['You’re getting slower or weaker', 'You need longer to recover', 'Poor sleep, low mood, no drive', 'A higher resting heart rate', 'More colds and niggles', 'Missed periods']],
  ], { easy: true, help: 'See a doctor if you still feel worn out after one or two weeks of rest, or your periods stop.', src: ['medlineover', 'overtraining'], next: ['recovery', 'sleep-exercise', 'exercise-consistency'] }),
  a('tiredness', 'sleep', REST, 'concern', 'Why am I so tired?', 'Common causes, and when to ask for a check.', 'fatigue, exhaustion, no energy, always tired, low energy, tatt', [
    ['Everyday causes', S, ['Too little or broken sleep', 'Stress, worry or low mood', 'Skipping meals or eating too little', 'Very little movement', 'Too much caffeine', 'Some medicines']],
    ['Health causes', S, ['Pale and breathless: low iron', 'Loud snoring and gasping: sleep apnoea', 'Very thirsty and weeing a lot: diabetes', 'Feeling cold, constipated, gaining weight: thyroid', 'Pregnancy, and infections such as glandular fever or COVID-19']],
    ['Two weeks to try', G, ['Same wake-up time daily', 'A 10-minute walk in daylight', 'Three regular meals with protein', 'No caffeine after lunch', 'One thing off your to-do list']],
  ], { easy: true, help: 'See a doctor if you’ve been tired for a few weeks and don’t know why. Get urgent help with chest pain, breathlessness, or thoughts of harming yourself.', src: ['nhstired', 'iron', 'hypothyroid'], next: ['sleep-better', 'deficiency-signs', 'rest-and-relaxation'] }),
  a('body-clock', 'sleep', SLEEP, 'guide', 'Your body clock', 'The 24-hour rhythm behind sleep, hunger and mood.', 'circadian rhythm, jet lag, shift work, melatonin, night owl, lark', [
    ['What it is', S, 'A small area in your brain keeps time for the whole body, using light as its main cue. It sets when you feel sleepy, warm, hungry and alert.'],
    ['Larks and owls', S, 'Your natural timing is partly in your genes. Teenagers run later, and most people shift earlier with age.'],
    ['Shift work and jet lag', G, ['Keep your sleep block as regular as your shifts allow', 'Bright light when you need to be awake, dark glasses on the way home', 'For jet lag, move to local meal and light times straight away']],
    ['Melatonin', L, 'May help with jet lag and some clock problems. In some countries it’s prescription only, and amounts on labels are often wrong.'],
  ], { safety: ['Don’t drive when you’re fighting sleep after a night shift.'], src: ['circadian', 'sleephabits'], next: ['morning-light', 'sleep-schedule', 'tiredness'] }),

  a('daily-hygiene', 'habits', DAY, 'guide', 'Daily hygiene basics', 'The short list that prevents most trouble.', 'hygiene, wash hands, cleanliness, towels, bedding, deodorant', [
    ['Every day', S, ['Wash hands with soap for 20 seconds: before food, after the toilet, after coughing', 'Brush teeth twice', 'Wash face, underarms, groin and feet', 'Clean underwear and socks']],
    ['Every week', G, ['Change towels every three or four uses', 'Change bed sheets weekly, or every two weeks', 'Trim nails', 'Wipe your phone']],
    ['Germs hide here', G, 'Phones, kitchen sponges, taps, door handles and make-up brushes. Clean brushes weekly, and swap sponges often.'],
    ['You can overdo it', S, 'Long hot showers and strong soap dry skin out. Clean isn’t the same as squeaky.'],
  ], { easy: true, src: ['cdchands', 'nhsodour', 'dry'], next: ['shower-routine', 'body-freshness', 'oral-routine'] }),
  a('shower-routine', 'habits', DAY, 'routine', 'A better shower', 'Short, warm, and cream within three minutes.', 'shower, bath, body wash, everything shower, cold shower', [
    ['Why warm, not hot', S, 'Hot water strips oils and leaves skin dry and itchy. Five to ten minutes is enough.'],
    ['Cold showers', L, 'They can wake you up, and one large trial linked a cold finish with fewer sick days. Skip them if you have heart trouble.'],
  ], { easy: true, when: 'any', steps: ['Set the water to warm', 'Shampoo first, if it’s hair day', 'Use mild wash on underarms, groin, feet and sweaty areas', 'Rinse hair and body well. Conditioner left on your back can cause spots', 'Pat dry', 'Put cream on damp skin within three minutes'], src: ['dry', 'coldshower'], next: ['body-moisturising', 'body-exfoliation', 'daily-hygiene'] }),
  a('digital-wellbeing', 'habits', TIME, 'guide', 'A healthier time with your phone', 'You don’t need to quit. Change the defaults.', 'phone addiction, screen time, social media, notifications, doomscrolling, detox, digital wellbeing', [
    ['What studies show', L, 'Pooled trials found that cutting down on social media lowered low mood a little. Some single trials found no change. It seems to help most if scrolling makes you feel bad.'],
    ['Settings that help', G, ['Turn off all alerts except for people', 'Move social apps off your first screen', 'Set a daily limit', 'Grey screen in the evening', 'Unfollow anything that makes you feel worse about your body']],
    ['Phone-free spots', G, 'Meals, the bedroom, and the first 30 minutes of your day.'],
  ], { easy: true, help: 'Talk to someone you trust if being online is hurting your sleep, work or mood, or if someone is bullying you.', src: ['socialmeta', 'socialrct'], next: ['screens-before-bed', 'social-connection', 'screen-breaks'] }),
  a('getting-organised', 'habits', TIME, 'routine', 'The weekly reset', 'Thirty minutes that calm the whole week.', 'organisation, tidy, planning, sunday reset, declutter, calendar', [
    ['Why it helps', G, 'Tasks kept in your head keep nagging you. Writing them in one place frees your attention.'],
    ['Keep it light', G, 'Stop after 30 minutes, even if it isn’t finished. The aim is an easier Monday, not a perfect home.'],
  ], { easy: true, when: 'weekly', steps: ['Clear one surface: table, desk or bag', 'Write every open task in one list', 'Look at the calendar for the next seven days', 'Choose three things that matter most', 'Plan a few meals and check the kitchen', 'Lay out what you need for tomorrow'], src: ['nhsstress', 'nwlstress'], next: ['time-management', 'self-care-week', 'overwhelm'] }),
  a('consistency', 'habits', HABIT, 'guide', 'Staying consistent', 'Never miss twice, and make it smaller.', 'consistency, motivation, streak, keep going, routine, falling off', [
    ['How long a habit takes', S, 'In one study it took 66 days on average to feel automatic, and anywhere from 18 to 254. Missing one day made no real difference.'],
    ['Make it easier to repeat', S, ['Same time, same place', 'Link it to something you already do', 'Have a tiny version for bad days: one stretch, one glass, one minute', 'Put what you need where you’ll see it']],
    ['After a break', G, 'Start with the tiny version today. Don’t make up for lost days.'],
  ], { easy: true, src: ['habit', 'habit21'], next: ['habits-that-stick', 'sustainable-routines', 'self-discipline'] }),
  a('self-discipline', 'habits', HABIT, 'guide', 'Self-discipline without the struggle', 'Change your surroundings, not your character.', 'willpower, discipline, procrastination, temptation, self control', [
    ['What the research points to', L, 'People who seem disciplined often face fewer temptations, because they set things up that way. They don’t just resist harder.'],
    ['Set yourself up', G, ['Put the thing you want to do in plain sight', 'Put the thing you don’t want two steps away', 'Decide in advance: “When it’s 7, I put my shoes on”', 'Start for five minutes. You can stop after that', 'Tell one person']],
    ['Be kind about it', G, 'Shame makes people hide and quit. Talk to yourself as you would to a friend.'],
  ], { easy: true, src: ['selfcontrol', 'habit'], next: ['consistency', 'habits-that-stick', 'time-management'] }),
  a('rest-and-relaxation', 'habits', DAY, 'guide', 'Real rest', 'Scrolling isn’t always rest. Find what refills you.', 'rest, relax, burnout, downtime, hobbies, leisure, switch off', [
    ['Different kinds of tired', G, ['Body tired: lie down, stretch, sleep', 'Mind tired: a walk, music, something with your hands', 'People tired: time alone', 'Lonely tired: time with someone easy']],
    ['Small and often', G, 'A few short breaks in the day work better than waiting for a holiday. Put them in your calendar like a meeting.'],
    ['Rest without guilt', G, 'You don’t have to earn it. Rest is part of doing anything well.'],
  ], { easy: true, help: 'If rest doesn’t help and you feel empty or hopeless for two weeks or more, talk to a doctor.', src: ['nhsfive', 'nimhcare'], next: ['relaxation-techniques', 'work-life-balance', 'tiredness'] }),
  a('time-management', 'habits', TIME, 'guide', 'Managing your time', 'Fewer things, done on purpose.', 'time management, productivity, prioritise, to-do list, time blocking, busy', [
    ['Choose', S, 'The NHS suggests picking what matters most, splitting big tasks into small steps, and not trying to do it all at once.'],
    ['Try this', G, ['Write three priorities for the day, no more', 'Do the hardest one when you have the most energy', 'Work for 25 minutes, rest for 5', 'Put similar small jobs together', 'Leave gaps. Things take longer than you think']],
    ['Say no kindly', G, '“I can’t take that on this week.” You don’t have to explain.'],
  ], { easy: true, src: ['nhsstress', 'nwlstress'], next: ['getting-organised', 'healthy-boundaries', 'overwhelm'] }),
  a('sustainable-routines', 'habits', HABIT, 'guide', 'Routines that last', 'Build it for your worst week, not your best.', 'sustainable, routine, lifestyle change, realistic goals, long term', [
    ['Start with one', G, 'Choose one change that would help most. Add the next only when the first feels easy.'],
    ['Make two versions', G, ['Full: what you do on a normal day', 'Short: what you do when life is hard. Two minutes is fine']],
    ['Fit it to you', S, 'Habits stick when they’re simple, and tied to a place, a time or something you already do.'],
    ['Look again every month', G, 'Keep what works, drop what doesn’t. In this app, save a routine and mark it done. Your last seven days show on your library page.'],
  ], { easy: true, src: ['habit', 'habit21'], next: ['consistency', 'self-care-week', 'habits-that-stick'] }),

  a('stress-everyday', 'mind', STRESS, 'guide', 'Everyday stress', 'What it does, and what to do in the next ten minutes.', 'stress, stressed, tension, cortisol, overwhelmed, pressure', [
    ['How it shows', S, 'Headaches, tight muscles, a fast heart, poor sleep, upset stomach, snapping at people and trouble focusing.'],
    ['Right now', S, ['Breathe out slowly for longer than you breathe in, for two minutes', 'Walk around the block', 'Name what’s bothering you, in one sentence', 'Choose one small next step']],
    ['Over the week', S, ['Move most days', 'Talk to someone', 'Plan for the busy days', 'Split big tasks into small ones', 'Keep sleep and meals regular']],
    ['“Lowering your cortisol”', I, 'Cortisol is normal, and you need it. Special drinks and “cortisol face” tips aren’t backed by good evidence.'],
  ], { easy: true, help: 'See a doctor if stress lasts for weeks or stops you from living normally. Chest pain is an emergency. ' + CRISIS, src: ['nhsstress', 'nccihstress', 'nimhstress'], next: ['breathing-reset', 'relaxation-techniques', 'overwhelm'] }),
  a('mindfulness', 'mind', STRESS, 'guide', 'Mindfulness in plain words', 'Noticing what’s happening now, without judging it.', 'mindfulness, present, awareness, mbsr, calm', [
    ['What it is', S, 'Paying attention on purpose to your breath, body, senses or thoughts, and coming back when your mind wanders. Wandering is normal. Coming back is the exercise.'],
    ['What studies show', L, 'It may ease anxiety and low mood. In one trial, an eight-week course worked about as well as a common medicine for anxiety.'],
    ['Everyday ways', G, ['Drink your tea and do nothing else', 'Feel your feet as you walk', 'Name five things you can see', 'Listen to one song with your eyes closed']],
  ], { easy: true, safety: ['For some people with trauma, anxiety or psychosis, it can make things worse. Stop if it does, and ask for support.'], src: ['nccihstress', 'meditationpdf', 'nhsfive'], next: ['meditation', 'journaling', 'stress-everyday'] }),
  a('meditation', 'mind', STRESS, 'routine', 'Five-minute meditation', 'No app, no cushion, no empty mind.', 'meditate, meditation for beginners, breath, sitting, calm', [
    ['When to do it', G, 'Any time you won’t be interrupted. After waking or before bed works for many people. Two minutes is a good start.'],
    ['What to expect', L, 'You’ll get distracted. That isn’t failing. Studies suggest small benefits for stress and worry, more with regular practice.'],
  ], { easy: true, when: 'any', steps: ['Sit comfortably and set a timer for five minutes', 'Close your eyes or look down', 'Feel your breath at your nose or tummy', 'When your mind wanders, notice it and come back', 'At the end, look around and move slowly'], safety: ['Keep your eyes open, or stop, if it makes you more upset.'], src: ['meditationpdf', 'nccihstress'], next: ['mindfulness', 'breathing-reset', 'relaxation-techniques'] }),
  a('emotional-wellbeing', 'mind', FEEL, 'guide', 'Looking after how you feel', 'Five things that lift wellbeing, and how to begin.', 'emotions, wellbeing, mood, happiness, mental health, feelings', [
    ['The NHS five steps', S, ['Connect with people', 'Be active', 'Learn something new', 'Give to others', 'Pay attention to the present']],
    ['Naming feelings', L, '“I’m disappointed and tired” is easier to handle than “I feel awful”. Finding the right word can take some of the heat out.'],
    ['All feelings are allowed', G, 'You don’t have to be positive all the time. Feelings are information. Actions are choices.'],
  ], { easy: true, help: CRISIS, src: ['nhsfive', 'labelling'], next: ['positive-habits', 'journaling', 'mental-health-help'] }),
  a('relaxation-techniques', 'mind', STRESS, 'routine', 'Muscle relaxation', 'Tense, then let go, from feet to face.', 'progressive muscle relaxation, pmr, tension, body, relax', [
    ['What studies show', L, 'This method may help with worry and low back pain. Results on headaches are mixed.'],
    ['Other methods', G, 'Slow breathing, picturing a calm place, gentle yoga and listening to music. Choose the one you enjoy.'],
  ], { easy: true, when: 'any', steps: ['Lie down or sit with your back supported', 'Tighten your feet for 5 seconds, then let go for 10', 'Do your calves, thighs and bottom', 'Then tummy, hands, arms and shoulders', 'Then your jaw, eyes and forehead', 'Rest for a minute and breathe slowly'], safety: ['Ask a doctor first if you have heart disease.', 'Relaxation makes some people more anxious. Stop if that’s you.'], src: ['relaxpdf', 'nccihstress'], next: ['bedtime-relaxation', 'breathing-reset', 'massage-relax'] }),
  a('journaling', 'mind', FEEL, 'routine', 'Journaling', 'Ten minutes on paper. Nobody else has to read it.', 'journal, diary, writing, gratitude, prompts, expressive writing', [
    ['What studies show', L, 'Pooled trials found small drops in low mood, anxiety and stress, often some weeks later. Writing what you’re grateful for lifts wellbeing a little.'],
    ['Prompts', G, ['What’s on my mind, and what can I control?', 'What went well today, and why?', 'What would I tell a friend in my place?', 'What do I need more of this week?']],
  ], { easy: true, when: 'evening', steps: ['Set a timer for ten minutes', 'Write without fixing spelling', 'End with one good thing from today', 'Close it. You don’t have to read it back'], safety: ['Writing about trauma can bring up strong feelings. Stop if it’s too much, and think about doing it with a therapist.'], src: ['journalmeta', 'writingmeta', 'gratitude'], next: ['mindfulness', 'emotional-wellbeing', 'bedtime-relaxation'] }),
  a('work-life-balance', 'mind', PEOPLE, 'guide', 'Work and the rest of your life', 'An ending to the working day.', 'work life balance, burnout, remote work, overtime, switch off', [
    ['Make an ending', G, ['Write tomorrow’s first task', 'Close every work tab', 'Say “done for today” and leave the room', 'Take work mail off your phone, or mute it after hours']],
    ['Signs you’re running too hot', S, ['Always tired, even after days off', 'Feeling distant from work or people', 'Getting less done in more time', 'Headaches, poor sleep, more colds']],
    ['Talk about it', G, 'Bring your manager a list of tasks and ask which to drop. It’s easier to discuss a list than a feeling.'],
  ], { easy: true, help: 'See a doctor if you can’t face work, can’t sleep or feel hopeless. ' + CRISIS, src: ['nwlstress', 'nhsstress'], next: ['healthy-boundaries', 'rest-and-relaxation', 'time-management'] }),
  a('self-esteem', 'mind', FEEL, 'guide', 'Kinder self-esteem', 'Notice the inner critic, and answer it.', 'self esteem, confidence, self worth, body image, comparison, inner critic', [
    ['Where it comes from', G, 'Things people said, hard times, and comparing your ordinary day with someone else’s best photo.'],
    ['Try', G, ['Write down one harsh thought. Then write what’s true', 'List five things you’ve handled', 'Spend time with people who are good to you', 'Say yes to one small challenge a week', 'Practise saying no']],
    ['Your body', G, 'Thank it for what it does. Unfollow accounts that make you feel small. This app is here to help you feel well, not to judge how you look.'],
  ], { easy: true, help: 'Get help if thoughts about food, weight or looks take over your day. Eating problems can be treated at any size.', src: ['nhsfive', 'cntwstress'], next: ['positive-habits', 'healthy-boundaries', 'mental-health-help'] }),
  a('positive-habits', 'mind', FEEL, 'guide', 'Small habits that lift mood', 'Five minutes each. Pick one.', 'positive habits, happiness, gratitude, kindness, mood boost', [
    ['Worth trying', L, ['Write down three good things. Across 28 countries, gratitude lifted wellbeing a little', 'Do something kind', 'Step outside', 'Move to a song you love', 'Message someone you miss']],
    ['Why small works', S, 'A habit you repeat in the same spot each day becomes automatic. A big plan usually doesn’t last.'],
    ['Keep it going', G, 'Tie it to something you already do, such as brushing your teeth or making tea. Write it where you’ll see it. Try it for two weeks before you judge it.'],
    ['If it feels fake', G, 'Try a different one. These are tools, not a duty to be cheerful.'],
  ], { easy: true, src: ['gratitude', 'nhsfive', 'habit'], next: ['journaling', 'habits-that-stick', 'social-connection'] }),
  a('overwhelm', 'mind', STRESS, 'guide', 'When it’s all too much', 'Stop, empty your head, pick one.', 'overwhelmed, too much, panic, burnout, can’t cope, priorities', [
    ['First, settle', G, ['Put both feet on the floor', 'Breathe out slowly, five times', 'Drink some water', 'Step away from the screen']],
    ['Then, sort', S, ['Write everything down', 'Cross out what can wait or doesn’t matter', 'Share or delay one thing', 'Pick one task you can finish in ten minutes']],
    ['Ask for help', G, 'Be specific: “Could you collect the children on Tuesday?” People find it easier to say yes to that.'],
  ], { easy: true, help: 'If you can’t cope, tell someone today: a friend, a doctor or a helpline. ' + CRISIS, src: ['nhsstress', 'cntwstress', 'nwlstress'], next: ['stress-everyday', 'time-management', 'mental-health-help'] }),
  a('social-connection', 'mind', PEOPLE, 'guide', 'Staying connected', 'Good relationships protect health.', 'loneliness, lonely, friends, community, connection, social', [
    ['Why it matters', S, 'The CDC links strong social ties to a longer, healthier life, with less heart disease, stroke, dementia and depression.'],
    ['Small steps', G, ['Send one message today, with a real question in it', 'Walk or eat with someone once a week', 'Join something that meets regularly: a class, a faith group, a club', 'Help a neighbour']],
    ['Online counts, up to a point', G, 'A video call with someone you love is real connection. Scrolling past strangers usually isn’t.'],
    ['Feeling lonely', G, 'It’s very common, and it isn’t a flaw. Seeing the same faces often is how friendships begin.'],
  ], { easy: true, src: ['cdcsocial', 'nhsfive'], next: ['emotional-wellbeing', 'healthy-boundaries', 'positive-habits'] }),
  a('healthy-boundaries', 'mind', PEOPLE, 'guide', 'Healthy boundaries', 'Clear and kind can go together.', 'boundaries, saying no, people pleasing, limits, relationships', [
    ['What a boundary is', G, 'What you will do to look after yourself. It isn’t a rule for someone else.'],
    ['Words to borrow', G, ['“I can’t do that, but thank you for asking.”', '“I need to think about it. I’ll tell you tomorrow.”', '“I don’t talk about my weight.”', '“If you shout, I’m going to leave the room.”']],
    ['Expect some discomfort', G, 'People who are used to your yes may be surprised. Stay calm and repeat it once.'],
  ], { easy: true, help: 'If someone controls, threatens or hurts you, that isn’t a boundary problem. Contact a domestic abuse helpline, or emergency services if you’re in danger.', src: ['nwlstress', 'cntwstress'], next: ['work-life-balance', 'self-esteem', 'social-connection'] }),
  a('mental-health-help', 'mind', FEEL, 'guide', 'When to get support', 'You don’t have to wait until it’s unbearable.', 'therapy, depression, anxiety, counselling, crisis, help, suicidal', [
    ['Talk to someone if, for two weeks or more', S, ['You sleep badly or far too much', 'Your appetite or weight changes', 'It’s hard to get up or to focus', 'You’ve lost interest in things you enjoy', 'You can’t do your usual tasks', 'You feel irritable, restless, numb or hopeless']],
    ['Who to ask', S, 'A family doctor is a good start. They can check for physical causes and point you to talking therapy, medicine or both. Both work well for many people.'],
    ['What to say', G, '“I haven’t been myself for a few weeks, and it’s affecting my sleep and work.” That’s enough.'],
    ['Supporting someone', G, 'Ask plainly, listen more than you talk, and offer to go with them.'],
  ], { easy: true, help: 'Thinking about suicide or hurting yourself? Call emergency services or a crisis line now. In the US and Canada, call or text 988. In the UAE, call 999 in an emergency. In the UK, call 999, or 111 and choose mental health.', src: ['nimhcare', 'nimhneed'], next: ['emotional-wellbeing', 'stress-everyday', 'tiredness'] }),
];
