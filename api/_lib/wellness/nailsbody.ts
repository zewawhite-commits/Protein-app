import { a, G, I, L, S } from './make.js';
import type { Guide } from './types.js';

const CARE = 'Nail care', PROB = 'Nail problems', HANDS = 'Hands', SKIN = 'Body skin', FRESH = 'Freshness', FEET = 'Feet', CALM = 'Relaxing';

export const NAILBODY: Guide[] = [
  a('nail-growth', 'nails', CARE, 'guide', 'How nails grow', 'About 3 mm a month, and why that matters.', 'nail growth, grow nails, long nails, toenails, speed', [
    ['The pace', S, 'In a study of healthy young adults, fingernails grew about 3.5 mm a month and toenails about 1.6 mm. A whole fingernail takes around six months to replace. A big toenail can take a year or more.'],
    ['What slows it', S, 'Getting older, illness, poor circulation and some medicines. A deep groove across a nail marks a time when growth paused.'],
    ['What speeds it up', I, 'Nothing you paint on has been shown to make healthy nails grow much faster. Long nails come from not breaking them: keep them shorter, file, moisturise and wear gloves for wet work.'],
  ], { easy: true, src: ['nailrate', 'nailolder', 'nailmed'], next: ['strong-nails', 'nail-protection', 'nail-ridges'] }),
  a('nail-ridges', 'nails', PROB, 'concern', 'Ridges and splits', 'Mostly harmless. A few patterns need a look.', 'ridges, vertical lines, splitting nails, peeling, beau’s lines, groove', [
    ['Lines from cuticle to tip', S, 'Very common, and more so with age. They’re usually harmless.'],
    ['Lines or dents across', S, 'Often follow a knock, an illness or a hard habit of pushing back the cuticle. They grow out.'],
    ['Nails that split or peel', S, 'Usually from wetting and drying, nail varnish remover and using nails as tools. Skin conditions such as psoriasis and fungal infection can also cause it.'],
    ['What to do', G, ['Buff very lightly, if at all. Filing ridges flat thins the nail', 'Cream or oil after every wash', 'Leave the cuticles alone, above all on your thumbs']],
  ], { help: 'See a doctor if one nail splits in the same place again and again, or a dark line, pain or swelling comes with it.', src: ['nailmed', 'nailsee', 'nails'], next: ['brittle-nails', 'nail-changes', 'nail-growth'] }),
  a('nail-colour', 'nails', PROB, 'concern', 'When nails change colour', 'White, yellow, green or dark: what each can mean.', 'yellow nails, white spots, green nail, black line, discolouration, fungus, melanoma', [
    ['White spots', S, 'Nearly always small knocks from days or weeks ago. They’re not a sign that you lack calcium.'],
    ['Yellow', S, 'Dark varnish can stain. If nails are also thick and crumbly, fungus is likely. Yellow nails that stop growing can point to a health problem.'],
    ['Green or black', S, 'Green can be bacteria under a lifted or false nail. A dark patch after a knock is usually blood, and it moves out as the nail grows.'],
    ['A dark stripe', S, 'Stripes are common and often harmless on darker skin. A new one, one that’s widening, or colour spreading onto the skin needs a quick check, because it can be melanoma.'],
  ], { safety: ['Take varnish off all your nails now and then, so you can see them.'], help: 'See a dermatologist soon about a new or changing dark stripe.', src: ['nailsee', 'whitenail', 'nailmed', 'nailfungus'], next: ['nail-changes', 'nail-hygiene', 'nail-protection'] }),
  a('nail-hygiene', 'nails', CARE, 'guide', 'Clean nails', 'Small habits that keep germs out.', 'nail hygiene, dirty nails, nail brush, infection, salon, tools', [
    ['At home', S, ['Keep nails short and dry', 'Scrub underneath with soap and a soft brush', 'Use your own clippers and file', 'Clean tools with soap and water, then let them dry', 'Don’t cut your cuticles. They seal out germs']],
    ['At the salon', S, ['Ask how tools are cleaned between people', 'Bring your own if you like', 'Don’t shave your legs just before a pedicure', 'Say no to cuticle cutting']],
    ['With food and babies', G, 'Short, clean nails carry fewer germs. Wash your hands before cooking, feeding a baby or putting in contact lenses.'],
  ], { easy: true, help: 'Get help for a red, hot, swollen or oozing nail fold, sooner if you have diabetes.', src: ['nails', 'nailtips'], next: ['cuticle-care', 'hand-routine', 'nail-routine'] }),
  a('nail-routine', 'nails', CARE, 'routine', 'Weekly nail routine', 'Ten minutes, once a week.', 'manicure at home, nail care routine, file, trim, sunday', [
    ['Why weekly', G, 'Small snags get caught before they tear. Trim straight after a shower, when nails are soft.'],
  ], { easy: true, when: 'weekly', steps: ['Take off old varnish with an acetone-free remover', 'Trim straight across, then round the corners a little', 'File in one direction', 'Smooth hangnails with clean clippers. Don’t pull', 'Rub oil or cream into nails and cuticles', 'Look at each nail for any new change'], safety: ['Cut toenails straight across, to avoid ingrown nails.'], src: ['nails', 'nailtips'], next: ['strong-nails', 'nail-hygiene', 'hand-routine'] }),
  a('nail-protection', 'nails', CARE, 'guide', 'Gels, tips and everyday wear', 'Enjoy them, and give your nails a fair chance.', 'gel nails, acrylic, dip powder, shellac, uv lamp, acetone, gloves, nail protection', [
    ['Daily wear', S, 'Wear gloves for washing up, cleaning and gardening. Use a tool, not a nail, to open things.'],
    ['Gel, dip and acrylic', S, ['Removal is the hard part. Long acetone soaks dry and thin the nail', 'Never peel or scrape it off. Layers of nail come with it', 'Take breaks between sets', 'Skip them if you have nail psoriasis, because they can lift the nail']],
    ['Lamps', G, 'Curing lamps give off UVA. Put broad-spectrum sunscreen on your hands first, or wear gloves with the tips cut off.'],
    ['Allergy', S, 'Itchy, sore fingertips or eyelids after gels can mean an allergy to acrylates. Stop, because the allergy can last and can affect dental and medical materials later.'],
  ], { help: 'See a doctor if a nail lifts, turns green or hurts.', src: ['dipnails', 'nailtips', 'nailpso'], next: ['nail-colour', 'brittle-nails', 'nail-hygiene'] }),
  a('nail-biting', 'nails', PROB, 'concern', 'How to stop biting your nails', 'Six things that dermatologists suggest.', 'nail biting, onychophagia, habit, picking, anxiety, bitter polish', [
    ['What helps', S, ['Keep nails short, so there’s less to bite', 'Use a bitter-tasting nail polish', 'Book manicures, or wear gloves or tape', 'Swap it: a stress ball or putty', 'Notice your triggers, such as hangnails, boredom or stress', 'Go one nail at a time. Start with your thumbs']],
    ['Why stop', S, 'Biting can make skin sore, let in infection and damage the part that grows the nail.'],
    ['If you slip', G, 'You haven’t failed. Note what was happening, and carry on with the next finger.'],
  ], { easy: true, help: 'See a doctor if the skin is infected, or if you can’t stop and it upsets you. Therapy for habits works well.', src: ['nailbite'], next: ['habits-that-stick', 'stress-everyday', 'cuticle-care'] }),
  a('dry-hands', 'nails', HANDS, 'concern', 'Dry, cracked hands', 'Cream after every wash is the whole secret.', 'dry hands, hand cream, hand eczema, cracked, washing, gloves, chapped', [
    ['Why hands dry out', S, 'Soap, hot water, sanitiser and cold air strip oils faster than skin can replace them.'],
    ['Washing', S, ['Lukewarm water and a mild soap for 20 seconds', 'Pat dry, leaving them slightly damp', 'Cream straight away, every time, after sanitiser too']],
    ['What to look for', S, 'A thick cream or ointment with glycerin, ceramides, mineral oil or petrolatum, and no fragrance.'],
    ['Overnight repair', G, 'A thick layer of petroleum jelly under cotton gloves.'],
  ], { easy: true, help: 'If cream all day doesn’t help, or your hands are itchy, blistered or bleeding, it may be hand eczema. That needs proper treatment.', src: ['handtips', 'handeczema', 'dry'], next: ['hand-routine', 'skin-barrier', 'ceramides'] }),
  a('underarm-care', 'body', FRESH, 'guide', 'Underarm care', 'Smooth, calm and fresh, without lemon or baking soda.', 'underarms, dark underarms, armpit, deodorant rash, shaving', [
    ['Darker skin there', S, 'Rubbing, shaving and reactions to deodorant can all darken underarms. So can a condition called acanthosis nigricans, where skin turns thick and velvety.'],
    ['Be gentle', S, ['Shave with gel, in the direction the hair grows, or trim instead', 'Wait until skin is calm before you put on deodorant', 'Choose fragrance-free, without baking soda, if you get sore', 'Put it on fully dry skin, and use less often if it stings']],
    ['Fading marks', L, 'Stop the rubbing first. A cream with niacinamide or azelaic acid may help slowly. Lemon, baking soda and bleach creams do more harm than good.'],
  ], { easy: true, help: 'See a doctor if skin is thick and velvety, or if you get painful lumps that keep coming back.', src: ['acanthosis', 'wholebodydeo', 'hyperself', 'lemon'], next: ['body-freshness', 'dark-spots', 'sweat'] }),
  a('foot-care', 'body', FEET, 'routine', 'Foot care routine', 'Five minutes in the evening keeps feet soft and healthy.', 'feet, athlete’s foot, smelly feet, callus, pedicure, toenails, foot cream', [
    ['Every day', S, 'Wash, and dry well between the toes, where fungus likes to grow. Wear clean socks, and give shoes a day to dry out.'],
    ['Smelly feet', S, 'Change socks daily, swap shoes, and try a foot powder or an antiperspirant made for feet.'],
    ['Hard skin', G, 'Use a pumice stone gently on damp skin once or twice a week, then cream. Never cut it off with a blade.'],
  ], { easy: true, when: 'evening', steps: ['Wash your feet with mild soap and lukewarm water', 'Dry them, and between each toe', 'Look for cuts, blisters, cracks or colour changes', 'Smooth cream on heels and soles, not between toes', 'Once a week, trim nails straight across'], safety: ['Have diabetes or numb feet? Check them every day, never go barefoot, test water with your elbow, and don’t treat corns or hard skin yourself.'], help: 'Get help quickly for a wound that isn’t healing, or spreading redness.', src: ['cdcfeet', 'dryheels', 'smellyfeet'], next: ['heel-care', 'nail-routine', 'sweat'] }),
  a('heel-care', 'body', FEET, 'concern', 'Cracked heels', 'Softer in a couple of weeks, with the right cream.', 'cracked heels, dry heels, urea cream, foot cream, petroleum jelly', [
    ['Why they crack', S, 'Skin on the heel is thick and has no oil glands. Dry air, open-backed shoes and long standing make it split.'],
    ['What works', S, ['Short, lukewarm showers of five to ten minutes', 'Cream within five minutes of drying', 'Look for 10 to 25% urea, lactic acid or salicylic acid', 'Petroleum jelly at bedtime, with cotton socks on top', 'A liquid bandage on deep cracks, to stop the sting']],
    ['While they heal', G, 'Wear shoes that hold your heel. Don’t pull off loose skin.'],
  ], { easy: true, safety: ['Acid and urea creams sting on open cracks. Use plain petroleum jelly there first.'], help: 'See a doctor for cracks that bleed, look infected or don’t improve in two weeks. Go straight away if you have diabetes.', src: ['dryheels'], next: ['foot-care', 'dry-skin', 'body-moisturising'] }),
  a('elbows-knees', 'body', SKIN, 'concern', 'Elbows and knees', 'Thicker skin that needs richer cream, not harder scrubbing.', 'dark elbows, dry knees, rough skin, dark knees, psoriasis', [
    ['Why they’re different', S, 'The skin is thick, bends all day and gets leaned on. Rubbing makes it thicker and darker.'],
    ['A simple plan', G, ['Cream morning and night, thickest after a shower', 'Lactic acid or urea lotion a few nights a week for roughness', 'Stop leaning on hard desks. Use a cushion for kneeling', 'Sunscreen when they’re uncovered']],
    ['What to skip', S, 'Lemon, sugar scrubs every day, and bleaching creams.'],
  ], { easy: true, help: 'Thick, scaly, sharply edged patches could be psoriasis. It can look silvery, purple or dark brown. A doctor can help.', src: ['dry', 'aha', 'lemon'], next: ['body-exfoliation', 'body-moisturising', 'lactic-acid'] }),
  a('sweat', 'body', FRESH, 'guide', 'Managing sweat', 'Sweat is healthy. Here’s how to live with a lot of it.', 'sweating, hyperhidrosis, antiperspirant, deodorant, sweaty hands, sweat patches', [
    ['Deodorant or antiperspirant?', S, 'Deodorant covers smell. Antiperspirant reduces sweat. Some do both.'],
    ['Getting more from it', S, ['Put antiperspirant on at night, on completely dry skin', 'Ask a pharmacist for a stronger one with aluminium chloride', 'Loose, breathable clothes, and sweat pads under shirts', 'Notice triggers such as spicy food, caffeine and stress']],
    ['Is aluminium safe?', L, 'Studies haven’t shown a clear link between antiperspirants and breast cancer. If you have severe kidney disease, ask your doctor first.'],
    ['When it’s a lot', S, 'If sweat drips or stops you from doing things, it may be hyperhidrosis. Treatments include prescription products, tablets, a mild electric current through water, and injections.'],
  ], { help: 'See a doctor if heavy sweating lasts six months, happens at night, runs in the family, or comes with weight loss, fever or a racing heart.', src: ['nhssweat', 'hyperself', 'hypertreat', 'nhsodour'], next: ['body-freshness', 'underarm-care', 'foot-care'] }),
  a('massage-relax', 'body', CALM, 'guide', 'Massage', 'Good for relaxing and for some aches, for a while.', 'massage, self massage, relaxation, back pain, deep tissue, foam roller, lymphatic', [
    ['What studies show', L, 'Massage may ease back, neck and knee pain for a short time. The studies are weak, so nobody can promise more.'],
    ['What it doesn’t do', I, 'It doesn’t flush out toxins, melt fat or remove cellulite. Swelling can go down for a few hours.'],
    ['Try it yourself', G, ['Warm a little oil in your hands', 'Shoulders: slow squeezes, two minutes', 'Hands: thumb circles across the palm', 'Feet: roll a ball under the arch', 'Breathe out as you press. It should feel good, not sharp']],
  ], { easy: true, safety: ['Skip deep massage if you take blood thinners, have a bleeding problem, weak bones, or a possible blood clot.', 'Don’t massage wounds, burns, infected skin or varicose veins.', 'In pregnancy, see someone trained for it.'], src: ['massagenccih', 'massagesci'], next: ['relaxation-techniques', 'recovery', 'mobility-10'] }),
];
