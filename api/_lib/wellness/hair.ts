import { a, G, I, L, S, T } from './make.js';
import type { Guide } from './types.js';

const SEE = 'See a doctor if hair comes out suddenly, in clumps or in patches, or if your scalp burns, itches badly or is sore.';
export const HAIR: Guide[] = [
  a('hair-growth-cycle', 'hair', 'Hair growth', 'guide', 'The hair growth cycle', 'Why every hair falls out one day, and why that’s fine.', 'hair growth cycle, growth phases, anagen, catagen, telogen, shedding, hair fall, hair shedding', [
    ['Three phases', S, ['Growing (anagen): two to six years. Most of your scalp hair is here right now', 'Changing (catagen): two to three weeks, when the root shrinks', 'Resting (telogen): two to three months, then the hair falls and a new one grows underneath']],
    ['What’s normal to lose', S, 'Around 50 to 100 hairs a day, and some people lose more. You’ll see more on wash day if you wash less often, because loose hairs have been waiting.'],
    ['Why length differs', S, 'A longer growing phase means longer hair. If yours lasts two years, hair stops at a shorter length than in someone whose phase lasts six.'],
    ['When many hairs rest at once', S, 'Childbirth, illness, surgery, high fever, stress or fast weight loss can push extra hairs into the resting phase. The shedding shows up two to three months later and usually settles by itself.'],
  ], { easy: true, help: SEE, src: ['cycle', 'effluvium', 'hairloss'], next: ['hair-growth-basics', 'hair-loss-checks', 'hair-growth-myths'] }),
  a('hair-density-genetics', 'hair', 'Hair growth', 'guide', 'Density, thickness and your genes', 'How much hair you have and how thick each strand is are two different things.', 'hair density, hair thickness, genetics, fine hair, thin hair, family hair loss, receding hairline', [
    ['Density', G, 'How many hairs grow on each bit of scalp. Part your hair in daylight: if you see a lot of scalp, density is low. That isn’t a fault.'],
    ['Strand thickness', G, 'Roll one hair between your fingers. If you can barely feel it, it’s fine. You can have fine strands and lots of them.'],
    ['What genes decide', S, 'Texture, colour, strand thickness and how long hairs keep growing. Hereditary thinning can come from either side of the family. Men often see it at the temples and crown, women as a wider parting.'],
    ['What you can change', G, 'Breakage, tight styles, scalp care and low iron or protein. No product adds new follicles.'],
  ], { easy: true, help: 'Hereditary thinning responds best to early treatment. Ask a doctor if your parting or hairline is changing.', src: ['hairloss', 'losstips', 'cycle'], next: ['thicker-hair', 'hair-growth-cycle', 'hair-type-guide'] }),
  a('hair-growth-myths', 'hair', 'Hair growth', 'guide', 'Hair growth myths', 'Seven things people say, checked.', 'hair growth myths, trimming, trim, brushing, greasing scalp, hair gummies, rice water, onion juice', [
    ['Not true', S, ['“Trimming makes it grow faster.” Hair grows from the root. Trims only remove frayed ends', '“100 brush strokes a day.” It can cause split ends', '“Shaving makes it grow back thicker.” The blunt tip just feels coarser', '“Hats cause baldness.” Only styles that pull do']],
    ['Not proven', I, ['Rice water: lots of tradition, no good trials on growth', 'Hair gummies: biotin helps only if you’re short of it, and most people aren’t', 'Any oil that promises inches in weeks']],
    ['What does matter', S, 'Gentle handling, loose styles, a healthy scalp, enough iron and protein, and getting sudden loss checked early.'],
  ], { easy: true, src: ['damagehabits', 'vitreview', 'hairloss'], next: ['hair-growth-basics', 'biotin', 'hair-oils'] }),
  a('hair-nutrition', 'hair', 'Hair growth', 'guide', 'Feed your hair', 'The nutrients hair needs, and when extra does nothing.', 'nutrition and hair, hair food, protein, iron, zinc, vitamin d, hair vitamins', [
    ['Shortages that can cause shedding', S, ['Protein: crash diets are a common cause', 'Iron: above all with heavy periods', 'Zinc: less common']],
    ['Vitamin D', L, 'Low vitamin D is linked with some kinds of hair loss, such as patchy hair loss. It isn’t clear that low vitamin D causes it. Fixing a real shortage is sensible either way.'],
    ['If you already get enough', S, 'More doesn’t mean more hair. Too much vitamin A, vitamin E or selenium can make hair fall out.'],
    ['An easy plate', G, ['A palm of fish, eggs, meat, beans or tofu', 'Lentils, leafy greens or fortified cereal for iron', 'Peppers or citrus beside them, to absorb it', 'A few nuts or seeds']],
  ], { easy: true, safety: ['Get a blood test before taking iron, zinc or vitamin A for hair.'], help: SEE, nutrients: ['iron', 'zinc', 'vitD', 'protein'], src: ['vitreview', 'dietreview', 'iron'], next: ['iron-hair', 'protein-beauty', 'zinc-skin', 'vitamin-d'] }),
  a('hair-loss-checks', 'hair', 'Hair growth', 'concern', 'When hair loss needs a doctor', 'The signs not to wait on, and what happens at the visit.', 'hair loss, alopecia, bald patch, bald spot, medical assessment, falling out, clumps, dermatologist', [
    ['Book soon if', S, ['Hair comes out suddenly or in clumps', 'You find a smooth bald patch', 'Your scalp burns, itches, hurts, scales or has pus', 'You lose eyebrows, lashes or body hair too', 'A tight style hurts, or the hairline is moving back', 'A child is losing hair']],
    ['Why early matters', S, 'Some kinds of hair loss scar the scalp. Hair doesn’t return where there’s a scar, so treatment aims to stop it spreading.'],
    ['What they may do', S, 'Look closely at your scalp, gently pull a few hairs, take blood tests for iron or thyroid, and sometimes take a tiny skin sample.'],
    ['Bring with you', G, ['Photos showing the change', 'When it started, and anything that happened two to three months before', 'Medicines and supplements you take', 'How you style your hair']],
  ], { easy: true, src: ['lossmed', 'alopeciasigns', 'ccca', 'hairloss'], next: ['hair-growth-cycle', 'protective-styles', 'iron-hair'] }),
  a('dry-scalp', 'hair', 'Scalp health', 'concern', 'Dry, tight scalp', 'Small dry flakes and tightness, and how to tell them from dandruff.', 'dry scalp, tight scalp, flaky scalp, flakes, winter scalp', [
    ['Dry scalp or dandruff?', G, ['Dry scalp: small, white, dry flakes. Skin elsewhere is often dry too', 'Dandruff: bigger, oily, white or yellow flakes, often with an itch']],
    ['Common causes', S, ['Washing too often, or with harsh shampoo', 'Very hot water', 'Cold, dry weather', 'A reaction to a product']],
    ['What helps', G, ['Wash a little less often, in lukewarm water', 'Use a mild, fragrance-free shampoo and rinse for longer', 'Put a light, fragrance-free moisturiser or a few drops of plain oil on dry spots', 'Stop new products for two weeks and see if it settles']],
  ], { easy: true, help: 'If it lasts more than a month, or your scalp is red, thick or cracked, see a doctor. Eczema and psoriasis can look like dry scalp.', src: ['dryscalp', 'scalpitch', 'dandruff'], next: ['dandruff', 'itchy-scalp', 'scalp-health'] }),
  a('oily-scalp', 'hair', 'Scalp health', 'concern', 'Oily scalp', 'Greasy by evening? Wash for your scalp, not by the calendar.', 'oily scalp, greasy hair, oily hair, greasy roots, grease', [
    ['Why it happens', S, 'Oil glands sit beside every hair root. Hormones and family decide how busy they are, and straight hair shows oil sooner because it slides down easily.'],
    ['What helps', S, ['Wash as often as you need. Once a day is fine for an oily scalp', 'Shampoo the scalp, condition only the ends', 'Rinse until the water runs clear']],
    ['A common myth', I, 'People say washing makes the scalp produce more oil. There’s no good evidence for that.'],
    ['Dry shampoo', S, 'Useful for a day or two. It soaks up oil but doesn’t clean, and build-up can clog pores and make the scalp itch.'],
  ], { easy: true, help: 'Greasy yellow scales with itching may be seborrhoeic dermatitis. A pharmacist or doctor can help.', src: ['hairtips', 'dryshampoo', 'seb'], next: ['wash-straight', 'dandruff', 'scalp-buildup'] }),
  a('scalp-buildup', 'hair', 'Scalp health', 'routine', 'Clear scalp build-up', 'A gentle reset when roots feel waxy, dull or itchy.', 'scalp buildup, build up, buildup, product residue, clarifying shampoo, waxy hair, scalp scrub', [
    ['What it is', G, 'Layers of oil, dead skin, dry shampoo, gel and heavy butters that ordinary washing left behind.'],
    ['How often', G, 'Once or twice a month is enough for most people. More can leave hair dry, above all curly, coily or coloured hair.'],
  ], { easy: true, when: 'weekly', steps: [['Loosen', 'Detangle, then wet your hair well for a full minute.'], ['Shampoo the scalp', 'Use a clarifying shampoo. Massage with fingertips, not nails, for a minute.'], ['Rinse for longer than feels needed', 'Left-over shampoo can cause flakes and itching too.'], ['Repeat only if it still feels waxy', 'Once is often enough.'], ['Condition the lengths', 'Leave it for a few minutes, then rinse.']],
    safety: ['Skip gritty scrubs on a sore, broken or flaky scalp. They scratch.'], help: 'If flakes or itching come back within days, treat it as dandruff or ask a pharmacist.', src: ['scalpitch', 'dryshampoo', 'hairtips'], next: ['oily-scalp', 'dandruff', 'conditioning'] }),
  a('itchy-scalp', 'hair', 'Scalp health', 'concern', 'Itchy scalp', 'Find the cause first. The fix depends on it.', 'itchy scalp, scalp itch, lice, scalp irritation, hair dye allergy, ringworm', [
    ['Likely causes', S, ['Dandruff: the most common', 'Shampoo not rinsed out', 'A product you react to. Hair dye with PPD is a well-known one', 'Dry skin', 'Head lice, above all if children at home itch', 'Ringworm, psoriasis or eczema']],
    ['Try this first', G, ['Rinse for longer and stop anything new', 'Use a dandruff shampoo for four weeks', 'Check for lice with a fine comb on wet hair', 'Keep nails short and press instead of scratching']],
  ], { easy: true, safety: ['A swollen face or trouble breathing after hair dye is an emergency.'], help: 'See a doctor if four weeks of dandruff shampoo doesn’t help, if you can’t stop scratching, or if you have sores, pus or hair loss.', src: ['scalpitch', 'dandruffnhs'], next: ['dandruff', 'sensitive-scalp', 'scalp-conditions'] }),
  a('sensitive-scalp', 'hair', 'Scalp health', 'concern', 'Sensitive or irritated scalp', 'Stinging, burning or redness after products.', 'sensitive scalp, scalp sensitivity, scalp irritation, burning scalp, stinging, redness, reaction', [
    ['Calm it down', G, ['Go back to one mild, fragrance-free shampoo and conditioner', 'Lukewarm water, no dryer heat on the scalp', 'Leave out oils, scrubs, dyes and tight styles for two to four weeks', 'Add things back one at a time, a week apart']],
    ['Common triggers', S, ['Fragrance and some preservatives', 'PPD in dark hair dye', 'Relaxers and bleach left on too long', 'Strong anti-dandruff products used daily']],
    ['Before you colour', S, 'Do the skin test on the packet every time, even with a brand you know. An allergy can start after years of use.'],
  ], { easy: true, safety: ['Wash off a dye or relaxer at once if it burns.'], help: 'Blisters, weeping skin or swelling around the eyes need a doctor the same day.', src: ['scalpitch', 'contact', 'patch'], next: ['itchy-scalp', 'patch-test', 'chemical-damage'] }),
  a('scalp-massage', 'hair', 'Scalp health', 'routine', 'Four-minute scalp massage', 'Relaxing, free, and with one small study behind it.', 'scalp massage, massage, hair growth massage, tension, inversion', [
    ['What the research says', L, 'In a 2016 study, nine men massaged their scalp for four minutes a day for 24 weeks and their hairs grew slightly thicker. Nine people and no comparison group is a very small start, not proof.'],
    ['Good to know', G, 'Seeing a few loose hairs is normal. They were already on their way out.'],
  ], { easy: true, when: 'evening', steps: [['Settle', 'Sit down and drop your shoulders.'], ['Press and circle', 'With the pads of your fingers, press lightly and move the skin in small circles. Don’t rub the hair.'], ['Work upwards', 'Sides for a minute, back for a minute, top for a minute.'], ['Finish at the temples', 'Slow circles for the last minute.']],
    safety: ['Don’t massage a scalp that’s sore, broken, infected or freshly relaxed.'], src: ['massage'], next: ['scalp-health', 'hair-oils', 'evening-wind-down'] }),
  a('scalp-conditions', 'hair', 'Scalp health', 'guide', 'Know your scalp conditions', 'What each one tends to look like, so you know who to ask.', 'scalp conditions, psoriasis, eczema, seborrheic dermatitis, ringworm, folliculitis, scalp bumps', [
    ['What they can look like', S, ['Seborrhoeic dermatitis: greasy scales with an itch, sometimes on eyebrows and beside the nose', 'Psoriasis: thick, raised patches with silvery or grey scale, often past the hairline', 'Eczema: dry, very itchy, sometimes weeping', 'Ringworm: scaly round patches with broken hairs. It spreads, and needs tablets', 'Folliculitis: small sore bumps around hairs', 'Scarring hair loss: smooth, shiny patches, often starting at the crown']],
    ['On brown and black skin', S, 'Redness can look purple, grey or dark brown, and patches may heal lighter or darker than your skin for a while.'],
    ['Why not guess', G, 'The treatments differ. A cream for eczema can make ringworm worse.'],
  ], { help: 'See a doctor for any patch that’s spreading, painful, oozing or losing hair. Ringworm in a child should be treated soon.', src: ['dryscalp', 'seb', 'ccca', 'scalpmed'], next: ['dandruff', 'itchy-scalp', 'hair-loss-checks'] }),
  a('natural-hair-start', 'hair', 'Hair care', 'guide', 'Natural hair: where to start', 'Caring for hair without relaxers, in five habits.', 'natural hair, going natural, transitioning, big chop, afro hair, 4c, type 4', [
    ['Five habits', G, ['Wash every one to two weeks, and condition every time', 'Detangle only when it’s wet and slippery with conditioner', 'Seal water in with a leave-in, then a little oil or butter', 'Handle it less. Styles that last a few days save your ends', 'Cover it at night']],
    ['If you’re growing out a relaxer', S, 'The line where new growth meets relaxed hair is weak and snaps easily. Go gently there, skip high heat, and trim the relaxed ends as you go, or all at once.'],
    ['Shrinkage is healthy', G, 'Coily hair can look less than half its real length when dry. It means the curl springs back well.'],
  ], { easy: true, src: ['blackhair', 'curly', 'damagehabits'], next: ['coily-hair', 'wash-day-curly', 'protective-styles', 'night-hair'] }),
  a('hair-type-guide', 'hair', 'Hair types', 'guide', 'Hair care for your texture', 'Straight, wavy, curly and coily hair need different things.', 'hair texture, hair type, straight hair, 2a, 3a, 4a, curl pattern, hair types', [
    ['Why texture changes care', S, 'Scalp oil slides down straight hair but struggles along bends. So curly and coily hair dries out sooner, and each bend is a place where it can break.'],
    ['Straight', G, 'Gets oily fastest. Wash often, condition the ends, use light products.'],
    ['Wavy', G, 'Goes flat with heavy products and frizzy without any. Light conditioner, light gel, scrunch.'],
    ['Curly', G, 'Likes moisture and little brushing. Detangle wet, style wet, then leave it alone.'],
    ['Coily', G, 'The driest and most fragile. Richer conditioner, sections, low tension, covered at night.'],
    ['Mixed is normal', G, 'Many heads have two or three textures. Treat each part as it needs.'],
  ], { easy: true, src: ['curly', 'hairtips', 'blackhair'], next: ['wash-straight', 'wavy-hair', 'curly-hair', 'coily-hair'] }),
  a('curly-hair', 'hair', 'Hair types', 'guide', 'Curly hair care', 'Less brushing, more water, and hands off while it dries.', 'curly hair, curls, frizz, type 3, 3b, 3c, curl definition, curly girl', [
    ['Wash and detangle', S, ['Wash when your scalp needs it, not every day', 'Comb only in the shower, with conditioner in, using fingers or a wide-tooth comb', 'Start at the ends and work up']],
    ['Style while it’s wet', G, ['Put leave-in and gel on soaking hair', 'Scrunch upwards with a soft T-shirt, not a rough towel', 'Air-dry or use a diffuser on low', 'Once dry, scrunch out the crunch']],
    ['Frizz', G, 'Frizz is usually dryness, touching it while it dries, or damp air. More conditioner and less touching fix the first two.'],
    ['Silicones', L, 'They aren’t bad for curls. Some add slip and cut frizz. If hair starts to feel coated, use a clarifying shampoo.'],
  ], { easy: true, src: ['curly', 'silicones', 'hairtips'], next: ['wash-day-curly', 'detangle-routine', 'hair-type-guide'] }),
  a('coily-hair', 'hair', 'Hair types', 'guide', 'Coily hair care', 'Soft, stretchy and strong: moisture, sections and low tension.', 'coily hair, kinky hair, 4a, 4b, 4c, type 4 hair, afro, breakage', [
    ['The basics', S, ['Wash once a week or every other week', 'Use conditioner every time and coat the ends, the oldest part', 'Keep heat to once a week at most, with a protectant', 'Put hot oil treatments or masks in twice a month if hair feels dry']],
    ['Work in sections', G, 'Four to eight sections, clipped away. You pull less, miss less and finish faster.'],
    ['Keep it stretched', G, 'Loose twists or threading stretch hair without heat and stop single-strand knots.'],
    ['Relaxed hair', S, 'Leave at least eight to ten weeks between touch-ups, and put relaxer only on new growth.'],
  ], { src: ['blackhair', 'curly', 'damagehabits'], next: ['natural-hair-start', 'deep-condition', 'moisture-hair', 'protective-styles'] }),
  a('wavy-hair', 'hair', 'Hair types', 'guide', 'Wavy hair care', 'How to keep the wave without the flatness or the frizz.', 'wavy hair, waves, 2a, 2b, 2c, flat hair, beach waves', [
    ['Keep it light', G, ['Shampoo every two to three days, scalp only', 'Condition from the ears down and rinse well', 'Swap butters and heavy oils for a light foam or gel']],
    ['Bring out the wave', G, ['Flip your head over and scrunch gel into wet hair', 'Don’t comb once it starts to dry', 'For lift, clip the roots while it dries']],
    ['If it’s suddenly straighter', G, 'Usually build-up or too much weight. Wash once with a clarifying shampoo. Heat damage also pulls waves straight, and that only grows out.'],
  ], { easy: true, src: ['hairtips', 'curly'], next: ['hair-type-guide', 'scalp-buildup', 'heat-damage'] }),
  a('split-ends', 'hair', 'Damage & styling', 'concern', 'Split ends', 'You can’t glue them back, but you can stop more.', 'split ends, frayed ends, trims, dead ends, dusting', [
    ['The truth about repair', S, 'Hair isn’t living tissue, so a split can’t heal. Serums smooth it over until the next wash. Scissors are the only real fix.'],
    ['What causes them', S, ['Hot tools', 'Bleach, colour and relaxers', 'Brushing too much or too roughly', 'Rubbing with towels']],
    ['Stop more', S, ['Use conditioner after every wash, and a leave-in', 'Heat on low or medium, not every day', 'Tie with soft, covered bands']],
    ['How often to trim', G, 'When you see splits or knots at the ends. For many people that’s every two to four months.'],
  ], { easy: true, src: ['damagehabits', 'styling', 'hairtips'], next: ['breakage', 'heat-damage', 'conditioning'] }),
  a('heat-damage', 'hair', 'Damage & styling', 'concern', 'Heat damage', 'Limp curls, rough ends, a burnt smell. Here’s how to style safely.', 'heat damage, flat iron, straightener, blow dry, blow dryer, silk press, curling iron, heat protectant', [
    ['Signs', G, ['Curls that won’t spring back when wet', 'Dry, rough, straight bits', 'White dots on the strand, and snapping']],
    ['Safer heat', S, ['Flat irons only on dry hair, on a low or medium setting', 'Every other day at the very most. Once a week or less is better', 'Heat protectant every time', 'One slow pass beats five quick ones', 'Let hair air-dry most of the way first']],
    ['Can it recover?', S, 'No. Damaged lengths stay damaged. Conditioner makes them easier to live with while you grow and trim them out.'],
  ], { easy: true, safety: ['Keep hot tools off the scalp, ears and neck, and never use them on wet hair.'], src: ['styling', 'damagehabits'], next: ['split-ends', 'breakage', 'deep-condition'] }),
  a('chemical-damage', 'hair', 'Damage & styling', 'concern', 'Colour, bleach and relaxer damage', 'How to space treatments and protect your scalp.', 'chemical damage, bleach, hair colour, hair dye, relaxer, perm, keratin treatment, bleached hair', [
    ['Space it out', S, ['One chemical service at a time', 'If you want both, relax or perm first and colour at least two weeks later', 'Eight to ten weeks or more between touch-ups', 'Treat only new growth, never hair that’s already done']],
    ['Look after treated hair', S, ['Shampoo and conditioner made for coloured hair', 'Little or no heat', 'A hat or a product with sun protection outdoors']],
    ['Smoothing treatments', S, 'Some keratin and smoothing treatments release formaldehyde gas when heated. It irritates eyes and lungs, and long exposure is linked with cancer. Ask the salon what’s in it.'],
  ], { safety: ['Never put relaxer or bleach on a scratched or sore scalp. Don’t scratch in the days before.', 'Rinse at once if it burns. Don’t wait for the timer.', 'Do the skin test on the packet every time.'], help: 'Scalp burns, blisters or sudden hair loss after a treatment need a doctor.', src: ['damagehabits', 'relaxers', 'formaldehyde'], next: ['sensitive-scalp', 'breakage', 'deep-condition'] }),
  a('conditioning', 'hair', 'Hair care', 'guide', 'Conditioner: why and how', 'The cheapest way to cut breakage.', 'conditioner, conditioning, leave in, leave-in, detangler, silicone, co-wash', [
    ['What it does', S, 'It leaves a thin film that flattens the outer scales of each hair. Strands slide instead of catching, so they tangle and snap less.'],
    ['How to use it', S, ['Use it after every shampoo', 'Fine or straight hair: ends only', 'Dry or curly hair: all the lengths', 'Leave for one to three minutes, comb through, rinse']],
    ['Leave-in', S, 'A light leave-in on damp hair helps against breakage, split ends and frizz.'],
    ['Washing with conditioner only', L, 'Gentle on very dry hair, but it cleans less. Shampoo now and then, or residue builds up.'],
  ], { easy: true, src: ['cosmetics', 'cowash', 'hairtips'], next: ['deep-condition', 'detangle-routine', 'scalp-buildup'] }),
  a('deep-condition', 'hair', 'Hair care', 'routine', 'Deep conditioning at home', 'Twenty minutes for dry, coloured or coily hair.', 'deep conditioning, deep conditioner, hot oil treatment, dry hair, treatment', [
    ['Who needs it', G, 'Dry, curly, coily, coloured or heat-styled hair: every one to two weeks. Fine or oily hair: once a month, if at all.'],
    ['Longer isn’t better', G, 'Most of the benefit comes in the first 10 to 30 minutes. Overnight masks can leave hair limp and the scalp itchy.'],
  ], { easy: true, when: 'weekly', steps: [['Wash first', 'Shampoo and squeeze out the water, so the conditioner isn’t diluted.'], ['Section', 'Four parts, or more for thick hair.'], ['Coat the lengths', 'Ends first, then upwards. Keep it off an oily scalp.'], ['Cover and wait', 'A shower cap and a warm towel for 10 to 30 minutes.'], ['Rinse cool and add leave-in', 'Then style as usual.']],
    safety: ['Warm, not hot. Never heat oil in a microwave without stirring and testing it on your wrist.'], src: ['blackhair', 'cosmetics'], next: ['hair-masks', 'moisture-hair', 'conditioning'] }),
  a('hair-masks', 'hair', 'Hair care', 'guide', 'Hair masks: shop or kitchen?', 'What works, what’s just messy.', 'hair mask, egg mask, avocado mask, yoghurt mask, mayonnaise, protein treatment, diy hair mask', [
    ['Shop masks', S, 'They use ingredients small or sticky enough to cling to hair, so they smooth better than food can.'],
    ['Kitchen masks', T, 'Egg, avocado, banana, yoghurt and mayonnaise are old favourites around the world. They can coat hair and feel nice. Egg and milk protein is too big to get inside a hair, so they don’t rebuild it.'],
    ['Protein treatments', L, 'Broken-down (hydrolysed) protein can patch damaged hair for a few washes. Too often, and some hair feels stiff. Once a month is a fair start.'],
    ['If you try a kitchen mask', G, ['Blend it smooth, or you’ll be picking bits out', 'Leave 15 minutes, no longer', 'Rinse with cool water so egg doesn’t cook', 'Make it fresh and throw the rest away']],
  ], { safety: ['Don’t use any food you’re allergic to, and keep it out of your eyes.'], src: ['cosmetics', 'haircarechem'], next: ['deep-condition', 'hair-oils', 'avocado'] }),
  a('detangle-routine', 'hair', 'Hair care', 'routine', 'Detangle without breakage', 'Slow, slippery and from the ends up.', 'detangling, detangle, tangles, knots, matted hair, comb, brush', [
    ['Wet or dry?', S, 'Curly and coily hair: when damp, with conditioner in. Straight hair: let it dry a little first, because wet straight hair stretches and snaps.'],
  ], { easy: true, when: 'any', steps: [['Add slip', 'Conditioner or detangler, plus a little water.'], ['Section', 'Clip away what you’re not working on.'], ['Fingers first', 'Pull big knots apart sideways.'], ['Comb the last two inches', 'Use a wide-tooth comb. When it glides, move up a little.'], ['Hold above the knot', 'So the pull doesn’t reach your scalp.'], ['Twist it out of the way', 'Then start the next section.']],
    safety: ['If hair is badly matted, see a hairdresser before you cut or soak it.'], src: ['curly', 'hairtips', 'damagehabits'], next: ['breakage', 'curly-hair', 'night-hair'] }),
  a('hair-porosity', 'hair', 'Hair care', 'guide', 'Hair porosity, simply', 'How easily water gets in, and why the glass test doesn’t tell you.', 'hair porosity, low porosity, high porosity, float test', [
    ['What it means', S, 'The outer scales of a hair can lie flat or be lifted. Flat scales let water in slowly. Lifted or chipped scales let it in and out fast. Bleach, relaxers and wear lift them.'],
    ['The float test', I, 'Dropping a hair in water isn’t reliable. Oil, conditioner and air bubbles change the result. How your hair behaves tells you more.'],
    ['If water beads up and hair dries slowly', G, 'Use light products on warm, wet hair, and clarify now and then.'],
    ['If hair soaks up water and dries fast', G, 'Use richer conditioner, a leave-in and a little oil over the top. Go easy on heat and bleach.'],
  ], { src: ['cosmetics', 'porosity'], next: ['moisture-hair', 'conditioning', 'chemical-damage'] }),
  a('moisture-hair', 'hair', 'Hair care', 'guide', 'Moisture that lasts', 'Water first, then something to hold it in.', 'moisturise hair, moisturizing hair, dry hair, LOC method, LCO, sealing, brittle hair', [
    ['The order', G, ['Water, or a watery leave-in', 'A cream, if your hair is thick or coily', 'A few drops of oil or butter to slow drying']],
    ['Oil alone isn’t moisture', S, 'Oil coats hair and slows water loss. It doesn’t add water. On dry hair it just makes dry hair shiny.'],
    ['Refresh between washes', G, ['Mist with water, or water and a little leave-in', 'Smooth it over the ends, not the scalp', 'Every two to three days, or when hair feels rough']],
    ['Still dry?', G, 'Look at the cause: hot water, strong shampoo, heat tools, bleach or cotton pillowcases.'],
  ], { easy: true, src: ['cosmetics', 'coconut', 'blackhair'], next: ['hair-oils', 'night-hair', 'deep-condition'] }),
  a('night-hair', 'hair', 'Hair care', 'routine', 'Night-time hair care', 'Five minutes that save your ends.', 'night hair, sleep hair, bonnet, silk pillowcase, satin, pineapple, overnight', [
    ['Why bother', G, 'Hair rubs on the pillow for hours. Smooth fabric rubs less than cotton and takes up less of your hair product.'],
    ['Silk or satin?', G, 'Both work. Satin costs less.'],
  ], { easy: true, when: 'evening', steps: [['Check it’s dry', 'Sleeping on wet hair stretches and tangles it.'], ['Smooth the ends', 'A drop of oil or leave-in.'], ['Gather loosely', 'A loose plait, twists, or a high “pineapple” for curls. Nothing tight at the hairline.'], ['Cover', 'A satin bonnet or scarf, or a satin pillowcase.'], ['In the morning', 'Undo, shake, mist if needed.']],
    safety: ['A tight scarf or elastic at the hairline every night can thin your edges. Loosen it.'], src: ['weave', 'hairstyles', 'damagehabits'], next: ['moisture-hair', 'protective-styles', 'evening-wind-down'] }),
];
