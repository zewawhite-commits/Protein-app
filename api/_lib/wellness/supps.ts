import { a, G, I, L, S } from './make.js';
import type { Basis, Guide } from './types.js';

const READ = 'Read this first', POP = 'Popular supplements';
type Line = string | string[];
/** One supplement: the same questions for each, and never a dose to take. */
const supp = (id: string, title: string, sum: string, tags: string, h: { is: string; shows: [Basis, Line]; food: string; who: Line; side: Line }, rest: { safety: string[]; help?: string; nutrients?: string[]; src: string[]; next: string[] }): Guide => a(id, 'supplements', POP, 'ingredient', title, sum, tags, [
  ['What it is', G, h.is], ['What studies show', ...h.shows], ['Can food do it?', G, h.food], ['Who might need it', S, h.who], ['Side effects', S, h.side],
], rest);

export const SUPPS: Guide[] = [
  supp('multivitamins', 'Multivitamins', 'Unlikely to hurt. Unlikely to change much.', 'multivitamin, one a day, vitamins, insurance', {
    is: 'A mix of many vitamins and minerals, usually near the daily amounts. Calcium and magnesium are often low, because they take up space.',
    shows: [S, 'Large trials found that they didn’t lower the risk of any chronic disease. They do help people who eat very little or can’t absorb well reach daily amounts.'],
    food: 'Nearly always. Food also brings fibre, protein and plant compounds.', who: ['People with very restricted diets', 'Some older adults', 'People with absorption problems, on medical advice', 'People who are pregnant need a pregnancy one, without retinol'],
    side: 'Few at basic strength. Problems come from adding fortified foods and other pills on top.' },
  { safety: ['Smokers: avoid ones with a lot of beta-carotene or vitamin A.', 'Ones with iron can poison a child. Lock them away.'], src: ['mvm', 'mvmpro'], next: ['supplement-labels', 'too-much', 'supplement-safety'] }),
  supp('protein-powder', 'Protein powders', 'Handy food, not magic.', 'protein powder, whey, casein, pea protein, shake, muscle', {
    is: 'Protein taken from milk, soya, peas, rice or eggs, dried into powder.',
    shows: [S, 'With strength training, extra protein adds a little muscle and strength. In pooled trials, benefits levelled off at around 1.6 g of protein per kilo of body weight a day from all food.'],
    food: 'Yes, for most people. Chicken, fish, eggs, yoghurt, tofu and beans do the same job.', who: ['People who struggle to eat enough', 'Busy people who train hard', 'Some older adults, on advice'],
    side: ['Wind and bloating, often from lactose or sweeteners', 'Some tests found traces of lead and cadmium, more in plant and chocolate powders. Choose one that’s tested'] },
  { safety: ['Kidney disease? Ask your doctor before adding protein.', 'Check for milk, soya and nut allergens.'], nutrients: ['protein'], src: ['proteinmeta', 'proteinmetals', 'proteinmetals2'], next: ['protein-beauty', 'muscle-health', 'supplement-quality'] }),
  supp('creatine', 'Creatine', 'One of the best-studied sports supplements.', 'creatine monohydrate, gym, strength, muscle, water weight, kidneys', {
    is: 'A natural substance stored in muscle, used for short, hard efforts. Your body makes some, and meat and fish bring more.',
    shows: [S, 'With training, it improves strength and power in short, repeated efforts and adds a little muscle. It does less for endurance.'],
    food: 'Partly. Red meat and fish contain it, but less than studies used. Vegetarians have lower stores.', who: 'Nobody needs it. Some people who lift or sprint choose it.',
    side: ['Weight goes up at first, mostly water in the muscle', 'Upset stomach from big amounts', 'It raises creatinine in a blood test without harming healthy kidneys. Tell your doctor you take it', 'The hair loss story comes from one small study. It hasn’t been confirmed'] },
  { safety: ['Ask a doctor first if you have kidney disease, are pregnant or take medicine that affects the kidneys.', 'Under 18? Talk to a doctor first.'], src: ['creatinekidney', 'creatineissn', 'creatinemyths'], next: ['strength-basics', 'protein-powder', 'supplement-quality'] }),
  supp('collagen-supplements', 'Collagen supplements', 'Some trials look good. Many were paid for by makers.', 'collagen powder, collagen peptides, marine collagen, wrinkles, joints', {
    is: 'Collagen from cow, pig or fish, broken into small pieces.',
    shows: [L, 'Several trials found slightly better skin moisture and stretch after eight to twelve weeks. A 2025 review found that trials not paid for by makers showed no clear benefit.'],
    food: 'It’s a protein, and not a complete one. Ordinary protein with vitamin C gives your body the same building blocks.', who: 'Nobody needs it.',
    side: 'Mild: fullness, an aftertaste. Fish collagen isn’t safe if you have a fish allergy.' },
  { safety: ['It isn’t vegetarian. “Vegan collagen” is a mix of vitamins and amino acids.'], src: ['collagen', 'collagen2'], next: ['collagen', 'supplement-claims', 'sun-protection'] }),
  supp('omega-3-supplements', 'Omega-3 supplements', 'Fish does more than fish oil.', 'fish oil, cod liver oil, algae oil, EPA, DHA, heart', {
    is: 'EPA and DHA from fish or algae. Flaxseed oil has ALA, which the body turns into very little EPA and DHA.',
    shows: [L, 'They lower high triglycerides. They may slightly cut heart risk in people who already have heart disease. In healthy people the effect is small or none.'],
    food: 'Yes: oily fish such as sardines, mackerel, salmon or trout once or twice a week.', who: ['People with high triglycerides, on prescription', 'Some people who don’t eat fish. Algae oil is the plant choice'],
    side: 'Fishy burps, heartburn and loose stools. High doses can raise the risk of an irregular heartbeat.' },
  { safety: ['Ask first if you take blood thinners.', 'Cod liver oil holds a lot of vitamin A, so avoid it in pregnancy.', 'Check for a fish or shellfish allergy.'], nutrients: ['omega3', 'epa', 'dha'], src: ['omeganccih', 'omega'], next: ['omega-3-skin', 'heart-health', 'supplement-interactions'] }),
  supp('iron-supplements', 'Iron supplements', 'Very useful when you’re low. Harmful when you’re not.', 'iron tablets, ferrous sulfate, anaemia, constipation, ferritin', {
    is: 'Iron salts such as ferrous sulfate, as tablets or liquid.',
    shows: [S, 'They treat iron deficiency well. They don’t help tiredness or hair loss that has another cause.'],
    food: 'It prevents shortage, but it often can’t refill empty stores on its own.', who: 'People whose blood test shows low iron. Many people in pregnancy. A clinician should choose the amount and say when to stop.',
    side: ['Constipation, sickness and black stools are common', 'Taking it every other day can be easier on the stomach. Ask', 'Take it away from tea, coffee, calcium and thyroid tablets'] },
  { safety: ['An iron overdose can kill a small child. Lock it away and call poison control at once if it happens.', 'People with haemochromatosis must not take iron.'], help: 'Ask why you’re low. Blood loss from the gut needs checking, above all in men and after menopause.', nutrients: ['iron'], src: ['iron', 'ferritin'], next: ['iron-hair', 'iron-periods', 'deficiency-tests'] }),
  supp('magnesium-supplements', 'Magnesium supplements', 'Popular for sleep and cramps. Proof is thin.', 'magnesium glycinate, citrate, oxide, sleep, cramps, anxiety', {
    is: 'Magnesium joined to something else, such as citrate, glycinate or oxide. Your body absorbs some kinds better than others.',
    shows: [L, 'They lower blood pressure a tiny bit, and may help prevent migraine. Evidence for sleep, worry and night cramps is weak.'],
    food: 'Yes: nuts, seeds, beans, whole grains, spinach and soya.', who: ['People with gut disease or type 2 diabetes, on advice', 'People who take water tablets or acid-lowering medicine for a long time, on advice'],
    side: 'Loose stools, sickness and cramps, above all from oxide and citrate. The upper limit for adults from supplements is 350 mg a day, unless a doctor says more.' },
  { safety: ['Kidney disease? Don’t take it without your doctor. It can build up to dangerous levels.', 'Keep it apart from antibiotics and bone medicine.'], nutrients: ['magnesium'], src: ['magnesium'], next: ['sleep-better', 'supplement-interactions', 'period-food'] }),
  supp('vitamin-d-supplements', 'Vitamin D supplements', 'The one that many people do need in winter.', 'vitamin D3, D2, sun, winter, bones, IU', {
    is: 'D3, from lanolin or lichen, or D2, from fungi. Both raise your level. D3 usually raises it more.',
    shows: [S, 'They treat and prevent shortage, which protects bones. In people who aren’t short, large trials found little effect on broken bones, heart disease or cancer.'],
    food: 'Hard. Oily fish, egg yolk and fortified food bring a little. Skin makes it in sunlight.', who: ['The NHS suggests that everyone thinks about 10 micrograms a day in autumn and winter', 'All year for people who cover up, stay indoors or have darker skin', 'Babies and people who are pregnant, as advised'],
    side: 'Rare at normal amounts. Too much raises calcium, which causes sickness, thirst and kidney stones.' },
  { safety: ['Check the unit: 10 micrograms is 400 IU.', 'Don’t go over 100 micrograms (4,000 IU) a day, unless your doctor says so.', 'Ask first if you have kidney disease, sarcoidosis or high calcium.'], nutrients: ['vitD'], src: ['vitd', 'nhspregvit', 'nhsosteo'], next: ['vitamin-d', 'bone-health', 'deficiency-tests'] }),
  supp('zinc-supplements', 'Zinc supplements', 'Short spells only, unless you’re low.', 'zinc, colds, lozenges, acne, hair, copper', {
    is: 'Zinc salts such as gluconate, citrate or picolinate.',
    shows: [L, 'Lozenges may shorten a cold a little. Zinc tablets helped acne in some small trials, but less than standard medicine. It helps hair only if you’re short.'],
    food: 'Yes: meat, shellfish, beans, nuts, seeds and dairy.', who: 'People who test low, and some with gut disease or a very limited diet.',
    side: 'Sickness, a metal taste and stomach ache. High doses for a long time block copper.' },
  { safety: ['The adult upper limit is 40 mg a day from everything, unless a doctor says more.', 'Never put zinc up your nose. It can take away your sense of smell.', 'Keep it apart from antibiotics.'], nutrients: ['zinc', 'copper'], src: ['zinc', 'copper'], next: ['zinc-skin', 'copper', 'too-much'] }),
  supp('electrolytes', 'Electrolytes', 'For long, sweaty or sick days. Not for a desk.', 'electrolyte, rehydration, sports drink, sodium, potassium, salts, hydration sachet', {
    is: 'Minerals such as sodium, potassium and chloride, which control fluid in your body. Drinks and sachets add them to water, often with sugar.',
    shows: [S, 'Rehydration salts from a pharmacy save lives in bad diarrhoea. After hard exercise, drinks with sodium help you hold on to a little more fluid than water alone.'],
    food: 'Yes, on most days. Meals bring plenty of salt, and fruit, potatoes and yoghurt bring potassium.', who: ['People with diarrhoea or vomiting', 'People who exercise for over an hour, or in heat', 'Very heavy sweaters'],
    side: 'Extra salt, and sometimes as much sugar as a soft drink.' },
  { safety: ['Ask first if you have high blood pressure, or heart or kidney disease.'], help: 'Get help for confusion, fainting, a racing heart, or no wee for eight hours.', nutrients: ['sodium', 'potassium'], src: ['electropanel', 'dehydration', 'cocowater'], next: ['hydration-habit', 'coconut', 'warm-up'] }),
  supp('probiotics', 'Probiotics', 'The type of germ matters more than the number.', 'probiotic, good bacteria, lactobacillus, gut, kefir, yogurt', {
    is: 'Live bacteria or yeasts taken for health. Each strain does different things.',
    shows: [L, 'Some help with diarrhoea caused by antibiotics and with sudden tummy bugs. For irritable bowel, the evidence isn’t conclusive. For general “gut health” in healthy people, it’s thin.'],
    food: 'Live yoghurt, kefir, kimchi and sauerkraut bring live bacteria, though not always tested strains.', who: 'Nobody needs them every day. If you try one, choose a strain that was tested for your problem, for four weeks, then decide.',
    side: 'Wind and bloating at first.' },
  { safety: ['Don’t use them if you’re seriously ill, have a weak immune system or a central line, unless your doctor agrees.', 'Never give them to a premature baby without the hospital team. Deadly infections have happened.'], src: ['probiotics', 'probiotics5'], next: ['prebiotics', 'gut-microbiome', 'gut-health'] }),
  supp('prebiotics', 'Prebiotics', 'Food for your gut bacteria. Mostly just fibre.', 'prebiotic, inulin, fos, fibre, gut bacteria, chicory', {
    is: 'Kinds of fibre that you can’t digest but helpful gut bacteria can, such as inulin.',
    shows: [L, 'They feed some helpful bacteria and can make stools softer. They haven’t shown clear benefits for irritable bowel.'],
    food: 'Yes, easily: onions, garlic, leeks, bananas, oats, beans, asparagus and cold cooked potatoes.', who: 'Nobody needs a powder if they eat a range of plants.',
    side: 'Wind, bloating and cramps, above all from more than 20 g a day.' },
  { safety: ['If you have irritable bowel, these foods can make symptoms worse. Go slowly, or ask a dietitian.'], nutrients: ['fiber'], src: ['ibsnccih', 'fibrereview'], next: ['fibre', 'probiotics', 'gut-microbiome'] }),
  a('supplement-claims', 'supplements', READ, 'guide', 'Seeing through the claims', 'Seven warning signs on a label or an advert.', 'claims, marketing, influencer, detox, miracle, scam, clinically proven', [
    ['Be wary of', S, ['“Cures”, “melts”, “detoxes” or “works overnight”', '“Doctors don’t want you to know”', 'Before and after photos as the only proof', '“Clinically proven” with no study named', 'One pill for many unrelated problems', '“Natural, so it’s safe”', 'A secret or “proprietary” blend']],
    ['Questions to ask', G, ['Was it tested in people, or in mice or a dish?', 'How many people, and for how long?', 'Compared with what?', 'Who paid?', 'Was it this product, at this amount?']],
    ['What the rules mean', S, 'In the US, supplements don’t need approval before sale. The line “not evaluated by the FDA” means nobody official has checked the claim.'],
  ], { easy: true, src: ['fdasupp', 'fdainform', 'wyntk'], next: ['supplement-quality', 'supplement-labels', 'collagen-supplements'] }),
  a('supplement-labels', 'supplements', READ, 'guide', 'Reading a supplement label', 'Serving size first. Everything else depends on it.', 'label, supplement facts, serving size, daily value, IU, ingredients', [
    ['In this order', S, ['Serving size. It may be three capsules, not one', 'Amount of each nutrient in a serving', 'The unit: g, mg, micrograms (mcg or µg) or IU', '% of daily value. 100% is a day’s worth', 'Other ingredients: allergens, gelatin, sweeteners', 'Warnings and the use-by date']],
    ['Units that trip people up', S, '1 mg is 1,000 micrograms. Mixing them up is a thousand-fold mistake.'],
    ['Blends', S, 'A proprietary blend can hide how much of each ingredient you get. Choose products that list every amount.'],
  ], { easy: true, src: ['fdasuppqa', 'wyntk'], next: ['dosages', 'supplement-quality', 'supplement-claims'] }),
  a('supplement-quality', 'supplements', READ, 'guide', 'Choosing a good-quality product', 'Independent testing is the best sign you can look for.', 'third party tested, USP, NSF, informed sport, contamination, quality', [
    ['Why it matters', S, 'Supplements aren’t tested by regulators before they go on sale. Some contain more or less than they say. Products for weight loss, muscle and sex have been found with hidden medicines.'],
    ['Look for', G, ['A seal from an independent tester, such as USP, NSF or Informed Sport', 'A batch number and a real address', 'Single ingredients, with clear amounts', 'A normal amount, not “mega”']],
    ['What a seal means', G, 'It says that what’s on the label is in the bottle. It doesn’t say that it works or that you need it. Check the tester’s own website, because seals can be copied.'],
  ], { easy: true, safety: ['Athletes: use only products tested for banned substances.'], src: ['fdasupp', 'fdafraud', 'dsbackground'], next: ['supplement-labels', 'supplement-claims', 'supplement-safety'] }),
  a('dosages', 'supplements', READ, 'guide', 'Amounts and limits explained', 'What RDA and upper limit mean.', 'dosage, RDA, daily value, upper limit, UL, how much, IU', [
    ['The recommended amount', S, 'RDA, RNI or daily value: enough for nearly all healthy people. It counts food as well as pills, and changes with age, sex and pregnancy.'],
    ['The upper limit', S, 'The most you can have every day without likely harm. It isn’t a target. Some limits count everything (vitamin D, zinc, selenium). Magnesium’s counts only supplements and medicine.'],
    ['Study doses and your dose', S, 'Trials sometimes use high amounts under medical care. That doesn’t make them right for you.'],
    ['Why we don’t give you a dose', G, 'The right amount depends on your blood tests, health, medicines and diet. A doctor, pharmacist or dietitian can work that out with you.'],
  ], { src: ['wyntk', 'magnesium', 'zinc', 'selenium'], next: ['too-much', 'supplement-labels', 'deficiency-tests'] }),
  a('supplement-interactions', 'supplements', READ, 'guide', 'Supplements and medicines', 'Common clashes. Ask a pharmacist, it’s free.', 'interaction, warfarin, st john’s wort, thyroid, antibiotics, contraception, medicine', [
    ['Well-known clashes', S, ['St John’s wort: weakens many medicines, including the pill, blood thinners and some antidepressants', 'Vitamin K: works against warfarin. Keep your intake steady', 'Iron and calcium: block thyroid tablets', 'Calcium and iron: get in each other’s way', 'Fish oil, garlic, ginkgo and turmeric: may add to blood thinners', 'Green tea extract: can interfere with some heart medicines']],
    ['Timing helps', S, 'Taking iron, calcium or zinc several hours apart from a medicine solves some clashes. Ask for the exact gap.'],
    ['Make a list', G, 'Write down everything you take, teas and powders too. Show it at every appointment, and before any operation.'],
  ], { easy: true, safety: ['Never stop a prescribed medicine to take a supplement.'], help: 'Get help for unusual bleeding, a racing heart, confusion or a severe rash after mixing products.', src: ['herbdrug', 'suppdecrease', 'stjohn', 'iron'], next: ['supplement-safety', 'iron-supplements', 'natural-remedies-safely'] }),
  a('deficiency-tests', 'supplements', READ, 'guide', 'Tests for low vitamins and minerals', 'Which ones are useful, and which to skip.', 'blood test, ferritin, vitamin D test, hair analysis, home test, b12 test, deficiency testing', [
    ['Useful blood tests', S, ['Iron: a full blood count and ferritin', 'Vitamin B12 and folate', 'Vitamin D, if you have symptoms or a risk', 'Thyroid (TSH), because it copies many “vitamin” signs']],
    ['Good to know', S, 'Ferritin can look normal when you’re ill, even if iron is low. Magnesium in blood says little about your stores. Biotin pills can upset several lab tests, so say if you take them.'],
    ['Not worth your money', I, 'Hair analysis, muscle testing and most “full-body vitamin” quizzes. They aren’t reliable for telling what you’re short of.'],
    ['Ask your doctor', G, '“Could my symptoms come from a shortage? Which test would change what we do?”'],
  ], { easy: true, help: 'Have any result from a home kit checked by a clinician before you act on it.', src: ['ferritin', 'nhsb12', 'vitd', 'biotinlab', 'magnesium'], next: ['deficiency-signs', 'iron-supplements', 'vitamin-d-supplements'] }),
  a('too-much', 'supplements', READ, 'guide', 'When more is too much', 'Real harm from ordinary-looking pills.', 'overdose, toxicity, megadose, hypervitaminosis, vitamin poisoning, liver, excessive supplementation, risks of supplements', [
    ['What too much can do', S, ['Vitamin A: headaches, hair loss, liver damage, harm in pregnancy', 'Vitamin D: high calcium, kidney damage', 'Vitamin B6: nerve damage, with numb hands and feet', 'Iron: sickness, and poisoning in children', 'Selenium: hair loss and brittle nails', 'Zinc: low copper and anaemia', 'Niacin: flushing and liver damage']],
    ['How it happens', S, 'Stacking. A multivitamin, a hair gummy, a greens powder and fortified cereal can all contain the same thing.'],
    ['Check yourself', G, 'Put every pack on the table and add up each nutrient. Compare with the upper limit. Drop anything that repeats.'],
  ], { easy: true, help: 'If you or a child has taken too many, call poison control or emergency services now. Don’t wait for symptoms.', src: ['hypera', 'vitd', 'selenium', 'zinc', 'iron', 'wyntk'], next: ['dosages', 'supplement-labels', 'supplement-safety'] }),
];
