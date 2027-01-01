import { a, G, I, L, S } from './make.js';
import type { Guide } from './types.js';

const MOVE = 'Moving more', BUILD = 'Strength and fitness', STRETCH = 'Stretch & posture', EATING = 'Eating well', BODY = 'How your body works', PREVENT = 'Prevention';
const STOP = 'Stop and get help for chest pain, fainting, or breathlessness that isn’t normal for you.';

/** Fitness, and healthy lifestyle and prevention. */
export const MOVING: Guide[] = [
  a('walking', 'fitness', MOVE, 'guide', 'Walking', 'The easiest exercise, and it counts for a lot.', 'walking, steps, 10000 steps, 7000 steps, brisk walk', [
    ['How many steps?', S, 'In a 2025 review, people who took about 7,000 steps a day had a 47% lower risk of dying early than people who took 2,000. These studies show a link, not proof. 10,000 is fine, but it began as a slogan.'],
    ['Any increase helps', S, 'Going from 2,000 to 4,000 matters more than going from 9,000 to 11,000.'],
    ['Brisk means', S, 'You can talk, but not sing.'],
    ['Fit it in', G, ['Ten minutes after a meal', 'Get off one stop early', 'Take calls on your feet', 'Meet a friend for a walk']],
  ], { easy: true, help: STOP, src: ['stepsreview', 'stepsmeta', 'cdcadults'], next: ['daily-movement', 'cardio-health', 'blood-sugar'] }),
  a('daily-movement', 'fitness', MOVE, 'guide', 'Moving through the day', 'Little and often beats one workout and a day in a chair.', 'sitting, sedentary, active, neat, desk job, movement habits, daily movement', [
    ['The weekly goal', S, '150 minutes of moderate activity, such as brisk walking, and two days of strength work. You can split it any way you like. Some is always better than none.'],
    ['Break up sitting', L, 'Stand or walk for a few minutes every half hour or so. Short breaks lower blood sugar after meals a little.'],
    ['Hidden exercise', G, ['Stairs instead of the lift', 'Squats while the kettle boils', 'Carry shopping in two bags', 'Dance while you clean', 'Play on the floor with children']],
  ], { easy: true, src: ['cdcadults', 'sitting', 'nhsactive'], next: ['walking', 'desk-stretches', 'strength-basics'] }),
  a('flexibility', 'fitness', STRETCH, 'routine', 'Full-body stretch', 'Eight minutes, held gently, never bounced.', 'stretching, flexibility, hamstrings, hip flexor, tight muscles, splits', [
    ['What stretching does', S, 'Done regularly, it helps you move further. It does little to prevent sore muscles or overall injuries.'],
    ['When', S, 'Stretch when you’re warm: after a walk, a workout or a shower. Two or three days a week is enough to improve.'],
  ], { easy: true, when: 'any', steps: ['Chest: hands behind your back, lift gently, 30 seconds', 'Hamstrings: heel forward, hinge at the hips, 30 seconds each side', 'Front of hip: kneel on one knee, tuck your bottom under, 30 seconds each side', 'Calves: hands on a wall, back heel down, 30 seconds each side', 'Upper back: hug yourself and round forward, 30 seconds', 'Breathe slowly the whole time'], safety: ['You should feel a pull, not pain.', 'Very bendy joints? Build strength instead of stretching further.'], src: ['flex', 'stretch', 'stretchwarm'], next: ['mobility-10', 'warm-up', 'posture'] }),
  a('strength-basics', 'fitness', BUILD, 'guide', 'Strength training for beginners', 'Two short sessions a week change a lot.', 'weights, strength, resistance, muscle, gym, beginner, dumbbell', [
    ['Why', S, 'It builds muscle and bone, helps control blood sugar and keeps you steady as you age. You won’t get bulky by accident.'],
    ['What to do', S, ['Push: wall or floor press-up', 'Pull: row with a band or dumbbell', 'Squat: sit to a chair and stand', 'Hinge: hip bridge or deadlift', 'Carry: walk with a weight in each hand']],
    ['How much', S, 'Two days a week, covering all the main muscles. Try 8 to 12 repeats, stopping when you could do only two or three more. Do one to three rounds.'],
    ['Getting stronger', S, 'When it feels easy, add a little weight or a repeat. Form comes first.'],
  ], { easy: true, safety: ['Breathe out as you lift. Don’t hold your breath.', 'Muscles can be sore for a day or two. Sharp pain in a joint means stop.'], help: 'Ask a doctor first if you have heart disease, very high blood pressure, or a recent injury or operation.', src: ['cdcadults', 'cdccounts', 'pag'], next: ['warm-up', 'muscle-health', 'protein-beauty'] }),
  a('cardio-health', 'fitness', BUILD, 'guide', 'Heart and lung fitness', 'Get a bit out of breath, most days.', 'cardio, aerobic, zone 2, running, cycling, heart rate, vo2, cardiovascular', [
    ['The targets', S, 'Each week: 150 minutes at a pace where you can talk but not sing, or 75 minutes where you can only say a few words, or a mix.'],
    ['Good choices', G, 'Walking uphill, cycling, swimming, dancing, skipping, football. The best one is the one you’ll do again.'],
    ['Starting from nothing', G, ['Week 1: 10 minutes, three days', 'Week 2: 15 minutes, three days', 'Week 3: 20 minutes, four days', 'Then add five minutes at a time']],
    ['What it does', S, 'Lowers blood pressure and blood sugar, lifts mood, helps sleep, and cuts the risk of heart disease and stroke.'],
  ], { easy: true, safety: ['Increase slowly to spare your knees and shins.'], help: STOP, src: ['cdcadults', 'pag', 'cdcheart'], next: ['walking', 'heart-health', 'warm-up'] }),
  a('balance-training', 'fitness', STRETCH, 'routine', 'Balance practice', 'Three minutes at the kitchen counter.', 'balance, falls, stability, one leg, tai chi, older adults', [
    ['Why', S, 'In a large review of older people, exercise that trains balance cut falls by about a quarter. It pays to start before you need it.'],
    ['Making it harder', G, 'Use one finger, then no hands. Then turn your head, or stand on a folded towel.'],
  ], { easy: true, when: 'any', steps: ['Stand near a counter you can grab', 'Stand on one leg for 10 to 30 seconds, then swap', 'Stand heel to toe for 30 seconds, then swap feet', 'Walk heel to toe for 10 steps', 'Rise onto your toes 10 times, slowly'], safety: ['Keep a solid support within reach. Clear the floor.'], help: 'See a doctor if you’ve had a fall, feel dizzy or are losing your balance.', src: ['fallscochrane', 'cdcolder'], next: ['strength-basics', 'healthy-ageing', 'mobility-10'] }),
  a('exercise-consistency', 'fitness', MOVE, 'guide', 'Making exercise stick', 'Enjoyable, short and booked in.', 'motivation, workout routine, consistency, gym habit, exercise plan', [
    ['What helps', G, ['Choose something you like', 'Same days, same time', 'Shoes and clothes ready the night before', 'Make a 10-minute version for bad days', 'Go with someone']],
    ['Look at the right things', G, 'How you sleep, your mood, the stairs, the weight you can lift. The scales are the slowest to show change.'],
    ['How much is enough to start?', S, 'Ten minutes, three times a week. Every bit adds to the 150 minutes a week, and the biggest health gain is in going from nothing to something.'],
    ['After time off', G, 'Start at about half of what you did before, and build up over two or three weeks.'],
  ], { easy: true, src: ['habit', 'cdcadding'], next: ['consistency', 'rest-days', 'daily-movement'] }),
  a('warm-up', 'fitness', BUILD, 'routine', 'Warm up and cool down', 'Five minutes before, a few minutes after.', 'warm up, cool down, dynamic stretching, injury prevention', [
    ['Warming up', S, 'In a review of 32 studies, warming up improved performance in 79% of the things they measured. Moving stretches work better than long, still ones before sport.'],
    ['Does it prevent injury?', L, 'Warm-ups that mix strength, balance and movement seem to lower leg injuries. Still stretching alone doesn’t.'],
    ['Cooling down', L, 'Slowing down gently helps you avoid feeling dizzy. It hasn’t been shown to stop soreness.'],
  ], { easy: true, when: 'any', steps: ['Walk or march for two minutes', '10 arm circles each way', '10 leg swings each side, holding a wall', '10 slow squats', '5 walking lunges each side', 'Do your first set light', 'Afterwards, walk slowly for three to five minutes'], src: ['warmupmeta', 'stretchwarm', 'warmupinjury', 'stretchafter'], next: ['strength-basics', 'flexibility', 'recovery'] }),

  a('balanced-eating', 'lifestyle', EATING, 'guide', 'Balanced eating', 'A plate you can picture, with any cuisine.', 'balanced diet, healthy plate, portions, food groups, eatwell', [
    ['The plate', S, ['Half: vegetables and fruit', 'A quarter: beans, fish, eggs, chicken, tofu or lean meat', 'A quarter: rice, potatoes, pasta, yam, bread or other starch, whole grain when you can', 'A little healthy oil, and water to drink']],
    ['It works everywhere', G, 'Dal, rice and greens. Tacos with beans and salsa. Salmon, potatoes and salad. Jollof with chicken and a big salad. Ramen with egg and vegetables.'],
    ['Have less of', S, 'Salt, added sugar, and saturated fat from butter, ghee, fatty meat, palm and coconut oil.'],
    ['No food is banned', G, 'What you eat most days matters. One meal doesn’t.'],
  ], { easy: true, help: 'If rules about food are taking over, or you binge, starve or make yourself sick, please talk to a doctor.', src: ['eatwell', 'cdcnutrition', 'satfat'], next: ['fibre', 'beauty-plate', 'blood-sugar'] }),
  a('fibre', 'lifestyle', EATING, 'guide', 'Fibre', 'Most of us get about half of what we need.', 'fibre, fiber, constipation, wholegrain, beans, 30g', [
    ['How much', S, 'The UK goal for adults is 30 g a day. The average is about 18 g.'],
    ['What it does', S, 'Keeps you regular and full, feeds gut bacteria, and is linked to less heart disease, type 2 diabetes and bowel cancer.'],
    ['Easy swaps', S, ['Porridge or wholegrain cereal: 4 to 6 g', 'Beans or lentils, half a tin: 7 to 9 g', 'Wholemeal bread instead of white', 'Keep the skin on potatoes and fruit', 'A tablespoon of chia or flax: 3 to 5 g']],
    ['Go slowly', S, 'Add a little every few days, and drink more. Too much at once causes wind and cramps.'],
  ], { easy: true, safety: ['Had a narrowing in your gut, or a flare of bowel disease? Ask for your own advice first.'], nutrients: ['fiber', 'solubleFiber', 'insolubleFiber'], src: ['fibrelondon', 'fibrereview', 'fibreworcs'], next: ['gut-health', 'gut-microbiome', 'heart-health'] }),
  a('gut-health', 'lifestyle', BODY, 'guide', 'Happy digestion', 'Simple help for bloating, wind and constipation.', 'digestion, bloating, constipation, gas, ibs, heartburn, gut', [
    ['Everyday help', S, ['Fibre, built up slowly', 'Water through the day', 'Regular meals, eaten slowly', 'A walk after eating', 'Go when you need to. Put your feet on a low stool']],
    ['Common triggers', L, 'Large fatty meals, fizzy drinks, sugar-free sweets, and a lot of onion, beans or dairy for some people. Keep a short diary before you cut anything out.'],
    ['“Cleanses”', I, 'Your liver, kidneys and gut already clear waste. Teas and colon cleanses can cause cramps and upset your salts.'],
  ], { easy: true, help: 'See a doctor for blood in your stool, black stools, a change in habit for three weeks or more, weight loss you can’t explain, trouble swallowing, or bloating that doesn’t go.', nutrients: ['fiber'], src: ['fibreworcs', 'ibsnccih', 'fibrelondon'], next: ['fibre', 'gut-microbiome', 'peppermint'] }),
  a('gut-microbiome', 'lifestyle', BODY, 'guide', 'Your gut microbiome', 'Trillions of helpers, and how to feed them.', 'microbiome, gut bacteria, fermented food, kefir, diversity, kimchi', [
    ['What it is', S, 'The bacteria and other tiny life in your gut. They break down fibre, make some vitamins and help train your immune system.'],
    ['What seems to help', L, ['A wide range of plants', 'Enough fibre', 'Fermented food such as live yoghurt, kefir and kimchi. In a small 2021 trial with 36 people, it raised the variety of bacteria', 'Antibiotics only when you truly need them']],
    ['Home microbiome tests', I, 'They’re interesting, but nobody can yet say what a “perfect” result looks like or build you a reliable diet from it.'],
  ], { easy: true, nutrients: ['fiber'], src: ['fermented', 'fibrereview', 'probiotics'], next: ['prebiotics', 'probiotics', 'fibre'] }),
  a('blood-sugar', 'lifestyle', BODY, 'guide', 'Blood sugar, explained', 'Ups and downs are normal. A few habits smooth them.', 'glucose, blood sugar spike, insulin, prediabetes, diabetes, cgm, hba1c', [
    ['What happens when you eat', S, 'Carbs turn into glucose, and insulin moves it into cells. A rise after a meal is healthy and comes down by itself.'],
    ['What smooths it out', L, ['Eat vegetables and protein before the starch. Small trials found lower peaks', 'Walk for 10 to 30 minutes soon after eating', 'Choose whole grains and beans', 'Eat fruit whole instead of juice']],
    ['Long-term', S, 'Regular activity, good sleep, and losing some weight if you carry extra, lower the risk of type 2 diabetes.'],
    ['Do I need a glucose monitor?', I, 'If you don’t have diabetes, there isn’t good evidence that wearing one improves health.'],
  ], { easy: true, safety: ['Taking insulin or diabetes tablets? Changes to food and exercise can cause low blood sugar. Plan them with your care team.'], help: 'Ask for a test if you’re very thirsty, wee a lot, lose weight without trying or have dark, velvety skin on your neck. Prediabetes usually has no signs, so ask if it runs in your family or you’re over 45.', nutrients: ['carbs', 'sugar', 'fiber'], src: ['foodorder', 'vegfirst', 'walkafter', 'cdcpredm'], next: ['walking', 'fibre', 'balanced-eating'] }),
  a('heart-health', 'lifestyle', BODY, 'guide', 'Looking after your heart', 'Most heart disease can be prevented or delayed.', 'heart, blood pressure, cholesterol, stroke, salt, sodium', [
    ['What matters most', S, ['Don’t smoke', 'Know your blood pressure, cholesterol and blood sugar', 'Move for 150 minutes a week', 'Keep a healthy weight', 'Sleep seven hours or more']],
    ['On your plate', S, ['More vegetables, fruit, beans, whole grains, nuts and fish', 'Olive, rapeseed or sunflower oil instead of butter, ghee or coconut oil', 'Less salt. Most of it is already in bread, sauces, snacks and ready meals', 'Fewer processed meats']],
    ['High blood pressure', S, 'It has no symptoms. The only way to know is to measure it.'],
  ], { easy: true, safety: ['Salt substitutes contain potassium. Ask first if you have kidney disease or take blood pressure medicine.'], help: 'Call emergency services for chest pressure, pain in your arm or jaw, sudden breathlessness, a drooping face, a weak arm or slurred speech.', nutrients: ['sodium', 'satFat', 'potassium', 'fiber'], src: ['cdcheart', 'cdcbp', 'satfat'], next: ['cardio-health', 'health-screenings', 'olive-sunflower-oil'] }),
  a('bone-health', 'lifestyle', BODY, 'guide', 'Strong bones', 'Load them, feed them, and don’t smoke.', 'bones, osteoporosis, calcium, vitamin d, fracture, density', [
    ['How bones change', S, 'They’re strongest at around 30, then thin slowly. Loss speeds up after menopause.'],
    ['Exercise that counts', S, 'Bones need weight and impact: brisk walking, stairs, dancing, jogging, lifting. Swimming and cycling are great, but they don’t build bone.'],
    ['Food', S, ['Calcium: dairy, fortified plant milk, tofu set with calcium, tinned fish with bones, leafy greens. The UK goal is 700 mg a day, and the US goal is 1,000 to 1,200 mg', 'Vitamin D, so you can absorb it', 'Enough protein', 'Less salt']],
  ], { easy: true, help: 'Ask about a bone scan if you’ve broken a bone from a small fall, had menopause before 45, take steroids for a long time, or a parent broke a hip.', nutrients: ['calcium', 'vitD', 'vitK', 'protein'], src: ['nhsosteo', 'medosteo'], next: ['strength-basics', 'vitamin-d-supplements', 'menopause'] }),
  a('muscle-health', 'lifestyle', BODY, 'guide', 'Keeping your muscle', 'Use it and feed it, at every age.', 'muscle, sarcopenia, ageing, protein, strength, muscle loss', [
    ['Why it matters', S, 'Muscle moves you, holds sugar after meals, protects joints and keeps you independent. Without training, adults slowly lose it from middle age.'],
    ['What keeps it', S, ['Strength work twice a week', 'Protein at each meal', 'Enough food overall. Fast weight loss takes muscle with it', 'Sleep']],
    ['It’s never too late', S, 'People in their 80s and 90s gain strength with training.'],
  ], { easy: true, help: 'See a doctor for weakness that comes on quickly, or if it’s hard to get out of a chair.', nutrients: ['protein'], src: ['proteinmeta2', 'cdcolder', 'proteinmeta'], next: ['strength-basics', 'protein-beauty', 'healthy-ageing'] }),
  a('immune-system', 'lifestyle', BODY, 'guide', 'Your immune system', 'You can’t “boost” it, but you can support it.', 'immunity, immune boost, cold, flu, vitamin c, vaccines', [
    ['How it works', S, 'Skin and mucus keep germs out. White blood cells fight what gets in, and remember it for next time.'],
    ['What supports it', S, ['Sleep: at least seven hours. Losing a few hours weakens defences', 'Food with plenty of plants and enough protein', 'Regular activity', 'Vaccines, which train it against specific germs', 'Clean hands', 'Not smoking']],
    ['“Boosters”', L, 'Vitamin C taken daily may shorten a cold slightly. It doesn’t stop most people from catching one. Elderberry and mushroom mixes lack good evidence.'],
  ], { easy: true, help: 'See a doctor if you keep getting serious infections, or a fever lasts longer than three days.', nutrients: ['vitC', 'vitD', 'zinc', 'protein'], src: ['cdcimmune', 'cdcimmunehabits', 'immuneods'], next: ['sleep-better', 'preventive-care', 'zinc-supplements'] }),
  a('healthy-ageing', 'lifestyle', PREVENT, 'guide', 'Ageing well', 'What you can change matters, at any age.', 'ageing, aging, longevity, anti-ageing, older, healthspan', [
    ['What the US National Institute on Aging highlights', S, ['Move: aerobic, strength and balance', 'Eat well, and enough', 'Sleep seven to nine hours', 'Stay in touch with people', 'Keep learning', 'Look after mood and hearing', 'See your doctor regularly']],
    ['Keep your independence', S, 'Strong legs and good balance are what let you climb stairs, carry shopping and get up from the floor. Practise those things now.'],
    ['Skin', S, 'Sunscreen and not smoking do more than any anti-ageing cream.'],
    ['Longevity pills', I, 'NMN, resveratrol and similar are widely sold. None has been shown to help people live longer.'],
  ], { easy: true, src: ['niaaging', 'niatips', 'sunscreen'], next: ['balance-training', 'muscle-health', 'social-connection'] }),
  a('preventive-care', 'lifestyle', PREVENT, 'guide', 'Small things that prevent big ones', 'A yearly list for looking after yourself.', 'prevention, check up, vaccines, smoking, sun, self care', [
    ['Every day', S, ['Don’t smoke or vape', 'Move, eat plants, sleep', 'Sunscreen on uncovered skin', 'Seat belt and helmet', 'Brush twice']],
    ['Know your family story', G, 'Ask relatives about heart disease, diabetes, breast, ovarian and bowel cancer, and the age they were found. It can change when your own checks should start.'],
    ['Every month', G, ['Look at your skin for new or changing marks', 'Look at and feel your breasts or testicles']],
    ['Every year', G, ['Check blood pressure', 'See a dentist, as often as they suggest', 'Ask if your vaccines are up to date', 'Go through your medicines and supplements', 'Update your family health history']],
  ], { easy: true, src: ['medprevent', 'cdcchronic'], next: ['health-screenings', 'feel-well-basics', 'sun-protection'] }),
  a('health-screenings', 'lifestyle', PREVENT, 'guide', 'Health checks and screening', 'Finding problems early, before you feel anything.', 'screening, mammogram, smear, colonoscopy, cholesterol test, check-up', [
    ['Common checks for adults', S, ['Blood pressure', 'Cholesterol and blood sugar', 'Cervical screening', 'Breast screening, usually from 40 or 50', 'Bowel screening, usually from 45 or 50', 'Bone density, for some', 'Skin, eyes, teeth and hearing']],
    ['Your list will differ', S, 'It depends on your age, sex, family, health and country. Ask your doctor: “Which checks am I due for?”'],
    ['Good and bad sides', S, 'Screening saves lives, but no test is perfect. Some find things that would never have harmed you. Ask about both.'],
    ['Full-body scans', I, 'Scans sold to healthy people often find harmless things that lead to more tests. Most health bodies don’t advise them.'],
  ], { easy: true, help: 'Screening is for people without symptoms. If you have a symptom, see a doctor now.', src: ['medcheckup', 'medwomen', 'medmen', 'cervical'], next: ['preventive-care', 'breast-awareness', 'dental-checkups'] }),
];
