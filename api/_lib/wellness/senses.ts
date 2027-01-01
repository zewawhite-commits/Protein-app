import { a, G, I, L, S } from './make.js';
import type { Guide } from './types.js';

const TEETH = 'Everyday care', MOUTH = 'Mouth problems', EYES = 'Everyday eye care', EPROB = 'Eye comfort';

/** Oral health and eye health. */
export const SENSES: Guide[] = [
  a('brushing', 'oral', TEETH, 'guide', 'How to brush properly', 'Two minutes, twice a day, and don’t rinse.', 'brushing teeth, toothbrush, toothpaste, fluoride, electric toothbrush, enamel', [
    ['The rules that matter', S, ['Brush last thing at night and one other time', 'Two minutes', 'Fluoride toothpaste. The NHS says at least 1,350 ppm for adults', 'Soft or medium bristles with a small head', 'Spit, but don’t rinse. Water washes the fluoride away']],
    ['Technique', S, 'Tilt the brush towards the gum line and make small circles. Do the outsides, the insides and the chewing surfaces. Press lightly. Scrubbing wears enamel and gums.'],
    ['Manual or electric?', S, 'Both clean well if you use them well.'],
    ['Timing', S, 'After acidic food or drink, such as citrus or fizzy drinks, wait about an hour. Enamel is softer until saliva has done its job.'],
  ], { easy: true, safety: ['Charcoal and baking soda pastes can be rough on enamel, and many have no fluoride.'], src: ['nhsteeth', 'dietacid'], next: ['flossing', 'oral-routine', 'cavities'] }),
  a('flossing', 'oral', TEETH, 'guide', 'Cleaning between your teeth', 'Floss or tiny brushes, once a day.', 'floss, interdental brush, water flosser, tepe, gums bleeding', [
    ['Why', S, 'A toothbrush can’t reach between teeth, where plaque and gum trouble often start.'],
    ['Which tool', S, 'Small interdental brushes suit gaps. Floss suits tight teeth. Water flossers help with braces or stiff hands. Use what you’ll keep doing.'],
    ['How to floss', G, ['Use about 45 cm, wound around two fingers', 'Slide it gently down. Don’t snap it', 'Curve it around one tooth in a C and move it up and down', 'Do the same on the neighbour, with a clean bit for each gap']],
    ['If it bleeds', S, 'That usually means the gum is inflamed, not that you’ve done harm. Keep going gently. It should ease within about two weeks.'],
  ], { easy: true, help: 'See a dentist if bleeding lasts longer than two weeks.', src: ['nhsteeth', 'nidcrgum', 'leedsgum'], next: ['gum-health', 'brushing', 'oral-routine'] }),
  a('tongue-cleaning', 'oral', TEETH, 'guide', 'Cleaning your tongue', 'It may freshen your breath for a while. Experts disagree on more.', 'tongue scraper, tongue coating, white tongue, breath', [
    ['What experts say', L, 'The NHS suggests gently cleaning your tongue once a day for bad breath. The American Dental Association says there’s no proof that it prevents it. It’s low-risk, so it’s your choice.'],
    ['How', G, ['Put the tongue out and start at the back', 'Pull a scraper or soft brush forwards, two or three times', 'Rinse the tool each time', 'Be gentle. It shouldn’t hurt']],
    ['What’s normal', G, 'A thin, pale coat is common, more so in the morning. Coffee, tea and some foods stain it.'],
  ], { easy: true, help: 'See a dentist or doctor about a sore, lump, or white or red patch that lasts longer than three weeks.', src: ['nhsbreath', 'adatongue'], next: ['bad-breath', 'dry-mouth', 'oral-routine'] }),
  a('gum-health', 'oral', MOUTH, 'concern', 'Healthy gums', 'Early gum disease can be turned around.', 'gum disease, gingivitis, bleeding gums, receding gums, periodontitis', [
    ['Healthy gums', S, 'Firm, and they don’t bleed when you brush. Colour runs from pink to brown.'],
    ['Early signs of trouble', S, 'Red or darker, swollen, sore gums that bleed when you brush, floss or bite an apple. It can also be silent.'],
    ['What helps', S, ['Brush along the gum line twice a day', 'Clean between teeth daily', 'Have hard plaque (tartar) removed by a dentist. You can’t brush it off', 'Don’t smoke. Smoking hides the bleeding and makes the disease worse']],
    ['Who needs extra care', S, 'People with diabetes, people who smoke, and people who are pregnant.'],
  ], { safety: ['Don’t scrape tartar off yourself.'], help: 'See a dentist for bleeding that carries on, gums pulling away, bad taste or loose teeth. Get urgent help for a swollen face, or trouble swallowing or breathing.', src: ['nhsgum', 'nidcrgum', 'leedsgum'], next: ['flossing', 'dental-checkups', 'brushing'] }),
  a('tooth-sensitivity', 'oral', MOUTH, 'concern', 'Sensitive teeth', 'Why cold hurts, and how to calm it down.', 'sensitive teeth, cold, ice cream, enamel, exposed root, desensitising toothpaste', [
    ['Why it happens', S, 'Under the enamel, teeth have tiny tubes that lead to the nerve. Worn enamel, shrinking gums, decay, cracks or old fillings let cold, heat and acid in.'],
    ['What to try', S, ['A toothpaste for sensitive teeth, for several weeks', 'A soft brush and a light hand', 'Fewer acidic drinks. Use a straw, and have them with meals', 'A night guard if you grind your teeth']],
    ['At the dentist', S, 'Fluoride gel, a coating or a repair can help. Exposed roots decay more easily, so they’re worth a look.'],
  ], { easy: true, help: 'See a dentist soon for pain in one tooth, pain that lingers after hot or cold, or pain when you bite.', src: ['adasensitive', 'dietacid'], next: ['brushing', 'gum-health', 'dental-checkups'] }),
  a('bad-breath', 'oral', MOUTH, 'concern', 'Bad breath', 'Most causes are in the mouth, and most can be fixed.', 'bad breath, halitosis, morning breath, garlic, smell', [
    ['Common causes', S, ['Food and plaque between teeth', 'Gum disease or a hole in a tooth', 'A dry mouth, overnight too', 'Strong food such as garlic and onion', 'Smoking', 'Very low-carb diets and fasting', 'Tonsil trouble or acid reflux']],
    ['What to do', S, ['Brush twice a day, and clean between teeth daily', 'Clean your tongue gently', 'Drink water through the day', 'Sugar-free gum or mints after meals', 'Clean dentures or retainers every day']],
    ['Mouthwash', L, 'It covers smell for a short time. Use it at a different time from brushing.'],
  ], { easy: true, help: 'See a dentist if it’s still there after a few weeks of good care, or you have sore, bleeding gums.', src: ['nhsbreath', 'adabreath'], next: ['tongue-cleaning', 'gum-health', 'dry-mouth'] }),
  a('cavities', 'oral', MOUTH, 'guide', 'Preventing holes in teeth', 'How often you have sugar matters as much as how much.', 'cavity, tooth decay, caries, sugar, fluoride, filling', [
    ['How a hole starts', S, 'Bacteria in plaque turn sugar and starch into acid. Acid takes minerals out of enamel. Saliva and fluoride put them back. Too many attacks in a day and the tooth loses.'],
    ['What protects teeth', S, ['Fluoride toothpaste twice a day', 'Sweet food and drinks with meals, not in between', 'Water or plain milk between meals', 'Fruit juice: one small glass (150 ml) a day, with food', 'Nothing but water after your night-time brush']],
    ['Early signs', S, 'A chalky white spot can still heal with fluoride. A hole can’t, and needs a filling.'],
    ['Oil pulling', I, 'There isn’t good evidence that swishing oil prevents decay. It doesn’t replace brushing.'],
  ], { easy: true, help: 'See a dentist for toothache, a visible hole or a dark spot. Get urgent help if your face swells or you have a fever.', src: ['nidcrdecay', 'nhssugar', 'adadiet'], next: ['brushing', 'dental-checkups', 'tooth-sensitivity'] }),
  a('oral-routine', 'oral', TEETH, 'routine', 'Evening mouth routine', 'The most important clean of the day.', 'oral hygiene routine, night routine, teeth cleaning steps', [
    ['Why at night', S, 'You make less saliva while you sleep, so teeth have less protection. Food left between them has hours to feed the germs.'],
    ['If you’re very tired', G, 'Do the brushing, even for one minute. A short clean every night beats a perfect one twice a week.'],
  ], { easy: true, when: 'evening', steps: ['Clean between your teeth with floss or small brushes', 'Clean your tongue gently, if you like', 'Brush for two minutes with fluoride toothpaste', 'Spit. Don’t rinse', 'Only water from now until morning'], src: ['nhsteeth', 'nidcrdecay'], next: ['brushing', 'flossing', 'evening-wind-down'] }),
  a('dental-checkups', 'oral', TEETH, 'guide', 'Dental check-ups', 'Every 3 to 24 months, depending on you.', 'dentist, check-up, scale and polish, x-ray, dental anxiety', [
    ['How often', S, 'UK guidance sets a gap between 3 months and 2 years for adults, based on your risk. Children go at least once a year. Ask your dentist for your number.'],
    ['What they do', G, 'Look at teeth, gums, tongue and cheeks, ask about habits and health, and sometimes take X-rays.'],
    ['If you’re nervous', G, ['Say so when you book', 'Ask for a morning slot', 'Agree a hand signal to stop', 'Bring music or a friend']],
  ], { easy: true, help: 'Don’t wait for a check-up if you have pain, swelling, or a mouth sore that hasn’t healed in three weeks.', src: ['dentalrecall', 'dentalleaflet'], next: ['health-screenings', 'gum-health', 'oral-routine'] }),
  a('dry-mouth', 'oral', MOUTH, 'concern', 'Water, saliva and a dry mouth', 'Saliva protects your teeth. Here’s how to keep it flowing.', 'dry mouth, saliva, xerostomia, dehydration, water, thirsty, oral hydration, hydration and oral health', [
    ['What saliva does', S, 'It washes food away, calms acid, and controls germs. Without enough, decay and infections come faster.'],
    ['Why it dries up', S, 'Hundreds of medicines can do it. So can not drinking enough, breathing through your mouth, and some illnesses.'],
    ['What helps', S, ['Sip water often, and with meals', 'Chew sugar-free gum', 'Less caffeine', 'No tobacco', 'A humidifier at night', 'A mouthwash made for dry mouth, not a strong one that stings']],
  ], { easy: true, help: 'Tell your dentist or doctor if your mouth is dry most days. Don’t stop a medicine on your own.', src: ['nidcrdry', 'adadry'], next: ['hydration-habit', 'bad-breath', 'cavities'] }),

  a('eye-hygiene', 'eyes', EYES, 'guide', 'Clean, comfortable eyes', 'Hands, lids and make-up.', 'eye hygiene, blepharitis, mascara, eyelids, crusty eyes, stye, eye makeup', [
    ['Daily habits', S, ['Wash your hands before touching your eyes', 'Take off all eye make-up before bed', 'Don’t share make-up or towels', 'Replace mascara every few months, and after any eye infection']],
    ['Sore, crusty lids', S, 'This is often blepharitis, and it’s very common. Put a warm, clean cloth on closed lids for five to ten minutes, massage gently towards the lashes, then wipe the lid edge with a clean pad and cooled, boiled water. Do it twice a day, then once a day when it settles.'],
    ['What to skip', G, 'Breast milk, tea, honey, lemon and home-made drops. They aren’t sterile.'],
  ], { easy: true, help: 'Get help the same day for eye pain, sudden blurred sight, light that hurts, or a very red eye, above all with contact lenses.', src: ['nhsbleph', 'moorbleph'], next: ['contact-lenses', 'dry-eyes', 'eye-exams'] }),
  a('screen-breaks', 'eyes', EPROB, 'routine', 'Screen break: 20-20-20', 'Twenty seconds that rest your eyes.', '20-20-20, screen break, computer, office, phone', [
    ['Why it helps', L, 'You blink much less at a screen, and your focus stays locked at one distance. Looking far away and blinking gives both a rest. Eye doctors recommend it. Trials on the exact numbers are few.'],
  ], { easy: true, when: 'any', steps: ['Every 20 minutes, look up', 'Find something about 6 metres (20 feet) away', 'Look at it for 20 seconds', 'Blink slowly 10 times', 'Every two hours, leave the desk for a while'], src: ['aaobluelight', 'eyewiki', 'neikeep'], next: ['eye-strain', 'desk-stretches', 'digital-wellbeing'] }),
  a('eye-strain', 'eyes', EPROB, 'concern', 'Tired eyes from screens', 'Uncomfortable, but not damaging.', 'digital eye strain, computer vision syndrome, blue light glasses, headache, blurry', [
    ['What it feels like', S, 'Dry, gritty or watery eyes, blur, headache and a stiff neck after long screen time. It eases with rest.'],
    ['Set up your screen', S, ['About an arm’s length away (60 cm)', 'Top of the screen a little below eye level', 'Match brightness to the room, and cut glare', 'Bigger text', 'The right glasses for that distance']],
    ['Blue light glasses', S, 'The American Academy of Ophthalmology doesn’t recommend them. Trials found that they don’t ease eye strain, and light from screens hasn’t been shown to harm eyes.'],
  ], { easy: true, help: 'Book an eye test if it happens often, or if sight stays blurred after rest.', src: ['aaobluelight', 'aaoglasses', 'aaostrain'], next: ['screen-breaks', 'dry-eyes', 'posture'] }),
  a('sleep-eyes', 'eyes', EPROB, 'guide', 'Sleep and your eyes', 'Puffy, twitchy and dry: what a short night does.', 'puffy eyes, dark circles, eye bags, eye twitch, tired eyes', [
    ['While you sleep', G, 'Closed lids keep the surface wet and let it recover from the day. After a short night, eyes often feel dry, gritty and sensitive to light.'],
    ['Puffiness', G, 'Fluid settles while you lie flat. A cool cloth and standing up help within an hour or so. Salt and crying add to it.'],
    ['Dark circles', I, 'Genes, thin skin, allergies and shadows matter as well as sleep. Creams change little. Sunscreen and not rubbing help most.'],
    ['A twitching lid', G, 'Usually harmless, and linked to tiredness, stress and caffeine. It passes in days or weeks.'],
  ], { easy: true, safety: ['Never sleep in contact lenses, unless they’re made and prescribed for it.'], help: 'See a doctor if a twitch lasts more than a few weeks, closes your eye or spreads, or if puffiness is new and doesn’t go.', src: ['aaostrain', 'cdclens', 'sleephabits'], next: ['sleep-better', 'dry-eyes', 'contact-lenses'] }),
  a('eye-protection', 'eyes', EYES, 'guide', 'Protecting your eyes', 'Sunglasses outside, goggles for messy jobs.', 'sunglasses, uv400, safety glasses, goggles, sports eyewear, cataract', [
    ['In the sun', S, ['Choose lenses that block 99 to 100% of UVA and UVB, or say UV400', 'Dark doesn’t mean protective, and a high price doesn’t either', 'Wear them on cloudy days too', 'Add a wide-brimmed hat', 'Never look straight at the sun, even in an eclipse']],
    ['At home and work', S, 'Wear safety glasses for drilling, mowing, strimming and strong cleaners. Everyday glasses aren’t enough.'],
    ['In sport', S, 'For racket and ball sports, use goggles with polycarbonate lenses.'],
  ], { easy: true, help: 'Chemical in your eye? Rinse with clean running water for at least 20 minutes and get emergency help. Don’t pull out anything stuck in an eye.', src: ['neiuv', 'neikeep', 'neigoggles'], next: ['sun-protection', 'eye-exams', 'eye-food'] }),
  a('eye-food', 'eyes', EYES, 'guide', 'Eating for your eyes', 'Greens, fish and colour. Pills only for some.', 'lutein, zeaxanthin, carrots, vitamin A, eye vitamins, areds, macular, eye nutrition, nutrition and eye health', [
    ['On your plate', L, ['Spinach, kale, broccoli and eggs for lutein and zeaxanthin', 'Oily fish for omega-3', 'Carrots, sweet potato and mango for vitamin A', 'Citrus and peppers for vitamin C', 'Nuts and seeds for vitamin E and zinc']],
    ['Do carrots fix eyesight?', S, 'Only if you’re short of vitamin A, which can cause night blindness. They won’t replace glasses.'],
    ['Eye vitamins', S, 'A special mix (AREDS2) slows one eye disease, macular degeneration, in people who already have its middle stage. It hasn’t been shown to prevent it or help healthy eyes.'],
  ], { easy: true, safety: ['Smokers and ex-smokers should avoid high-dose beta-carotene. It raised lung cancer risk.'], nutrients: ['vitA', 'vitC', 'vitE', 'zinc', 'omega3'], src: ['areds', 'neikeep', 'antioxnccih', 'vita'], next: ['vitamin-a', 'antioxidants', 'eye-exams'] }),
  a('dry-eyes', 'eyes', EPROB, 'concern', 'Dry eyes', 'Gritty, burning, even watery. Mostly easy to ease.', 'dry eye, gritty, burning, watery eyes, artificial tears, eye drops', [
    ['Why', S, 'Less blinking at screens, dry or blown air, contact lenses, getting older, menopause and some medicines. Eyes can water because they’re dry.'],
    ['What helps', S, ['Lubricating drops, also called artificial tears. Choose preservative-free if you use them often', 'Point fans and car vents away from your face', 'Blink fully and take screen breaks', 'Warm compresses for the lids', 'Glasses instead of lenses on bad days']],
    ['Food and pills', I, 'Omega-3 capsules are popular. Results from trials are mixed.'],
  ], { easy: true, safety: ['Drops that “take the red out” can make redness come back worse. They aren’t for dry eye.'], help: 'See an eye specialist if drops don’t help in a few weeks, or you have pain or changes in sight.', src: ['aaobluelight', 'eyewiki'], next: ['eye-strain', 'eye-hygiene', 'contact-lenses'] }),
  a('contact-lenses', 'eyes', EYES, 'guide', 'Safe contact lenses', 'Keep water and sleep away from them.', 'contact lens, solution, infection, lens case, swimming', [
    ['The rules', S, ['Wash and fully dry your hands first', 'No tap water on lenses or case, ever', 'Take them out to shower, swim and sleep', 'Fresh solution each time. Never top up', 'Rub and rinse reusable lenses', 'New case at least every three months', 'Throw lenses away on schedule']],
    ['Why it matters', S, 'Germs in water and on hands can cause serious infections that harm your sight.'],
    ['Keep a backup', G, 'Have glasses you can wear when your eyes are sore or you’re ill.'],
  ], { easy: true, help: 'Red, painful, blurry or light-sensitive eye? Take the lens out, keep it, and get help the same day.', src: ['cdclens', 'neilens'], next: ['eye-hygiene', 'dry-eyes', 'eye-exams'] }),
  a('eye-exams', 'eyes', EYES, 'guide', 'When to have your eyes tested', 'Some eye diseases have no early signs.', 'eye test, optician, glaucoma, glasses, retinal, diabetes eye, eye examination', [
    ['How often', S, 'Advice differs by country. Every two years is common in the UK. US eye doctors suggest every five to ten years under 40 if your eyes are healthy, then a full check at 40, and more often after that.'],
    ['Go more often if', S, ['You have diabetes: every year', 'You wear contact lenses: every year', 'Glaucoma or macular disease runs in your family', 'You’re over 60']],
    ['What it finds', S, 'Sight changes, glaucoma, cataract, macular disease, and signs of diabetes and high blood pressure.'],
  ], { easy: true, help: 'Get emergency help for sudden loss of sight, a curtain or shadow, new flashes or many new floaters, double vision, or eye pain with a headache and sickness.', src: ['neikeep', 'aaoyoung', 'neilens'], next: ['health-screenings', 'eye-protection', 'eye-strain'] }),
];
