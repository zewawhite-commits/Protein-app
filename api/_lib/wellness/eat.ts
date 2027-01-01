import { a, G, I, L, S } from './make.js';
import type { Guide } from './types.js';

const BEAUTY = 'Hair, skin & nails', VIT = 'Vitamins', MIN = 'Minerals', MORE = 'Protein, fats & more';

/** Nutrition for beauty: the nutrients not already covered in living.ts. */
export const EAT: Guide[] = [
  a('food-for-skin', 'food', BEAUTY, 'guide', 'Eating for your skin', 'No single superfood. A pattern that helps.', 'skin diet, glow, food for skin, acne diet, clear skin', [
    ['What has support', L, ['Fruit and vegetables for vitamin C, which builds collagen', 'Enough protein to repair skin', 'Oily fish, walnuts and seeds for healthy fats', 'Whole grains and beans in place of sugary food. Diets that raise blood sugar less helped acne in some trials']],
    ['What doesn’t', I, '“Cleansing” teas, “glow” shots and cutting out food groups for no reason. Greasy food on its own hasn’t been shown to cause spots.'],
    ['The bigger wins', S, 'Sunscreen and not smoking protect skin from ageing more than any food.'],
  ], { easy: true, help: 'If a food seems to cause a rash or swelling, ask about allergy testing. Don’t cut out lots of foods on your own.', nutrients: ['vitC', 'protein', 'omega3', 'zinc'], src: ['vitc', 'acnetips', 'omega', 'fruitreview'], next: ['beauty-plate', 'vitamin-c-skin', 'acne'] }),
  a('food-for-nails', 'food', BEAUTY, 'guide', 'Eating for your nails', 'Protein and iron first. Pills rarely needed.', 'nail food, brittle nails diet, keratin, biotin, nails vitamins', [
    ['What nails are made of', S, 'Keratin, a protein. So eating too little protein or too few calories can slow and weaken nails.'],
    ['Iron', S, 'Low iron can cause thin, spoon-shaped nails. A blood test shows whether you’re low.'],
    ['Biotin', L, 'A few small studies suggest biotin may help brittle nails. Most people already get enough, and it can upset lab tests.'],
    ['White spots', S, 'They come from small knocks, not from too little calcium or zinc.'],
  ], { easy: true, safety: ['Too much selenium makes nails brittle and hair fall. Check your supplements.'], nutrients: ['protein', 'iron', 'biotin', 'zinc'], src: ['nails', 'iron', 'biotin', 'whitenail'], next: ['strong-nails', 'biotin', 'protein-beauty'] }),
  a('deficiency-signs', 'food', BEAUTY, 'guide', 'Could I be short of something?', 'Signs worth knowing, and why only a test can tell.', 'deficiency, vitamin deficiency signs, tired, hair loss, blood test, cracked lips', [
    ['Signs doctors look for', S, ['Iron: tiredness, pale skin, breathlessness, hair shedding', 'Vitamin B12: tiredness, pins and needles, sore red tongue, mouth ulcers', 'Folate: tiredness, sore tongue', 'Vitamin D: bone pain and weak muscles', 'Vitamin C: bleeding gums, slow healing, easy bruising', 'Vitamin A: poor sight in the dark', 'Iodine: swelling in the neck']],
    ['Why signs aren’t enough', S, 'Each one has many other causes. Guessing can hide the real problem, and some supplements are harmful if you don’t need them.'],
    ['Who is more at risk', S, ['People with heavy periods or who are pregnant', 'Vegans, for B12', 'People over 50, for B12', 'People with coeliac disease, Crohn’s or weight-loss surgery', 'People with darker skin or who cover up, for vitamin D']],
    ['Use your food log', G, 'Your Nutrients page shows which foods bring each nutrient. Low numbers there can also mean a food’s record is incomplete, so treat it as a clue.'],
  ], { easy: true, help: 'Ask for a blood test if you have these signs for more than a few weeks. Get seen quickly for numbness, trouble walking or memory changes.', src: ['iron', 'nhsb12', 'vitd', 'vitc', 'vita'], next: ['deficiency-tests', 'iron-hair', 'vitamin-b12'] }),
  a('selenium', 'food', MIN, 'ingredient', 'Selenium', 'You need a tiny amount. Too much harms hair and nails.', 'selenium, brazil nuts, thyroid, hair loss, antioxidant', [
    ['What it does', S, 'Helps your thyroid work and protects cells from damage.'],
    ['Where it’s found', S, 'Fish, seafood, meat, eggs, dairy, grains, beans and nuts. Most people get enough.'],
    ['For hair and nails', S, 'More isn’t better. Hair loss, brittle or lost nails and garlic breath are signs of too much.'],
    ['Brazil nuts', S, 'One nut can hold 68 to 91 micrograms. The adult upper limit is 400 micrograms a day from everything, so a handful every day is too many. One or two is plenty.'],
  ], { safety: ['Check hair and nail products for selenium, and don’t stack them.'], nutrients: ['selenium'], src: ['selenium'], next: ['copper', 'food-for-nails', 'too-much'] }),
  a('copper', 'food', MIN, 'ingredient', 'Copper', 'Helps make energy, collagen and hair colour.', 'copper, grey hair, zinc, collagen, liver, nuts', [
    ['What it does', S, 'Helps your body make energy, blood vessels and connective tissue. It’s also part of how pigment is made.'],
    ['Where it’s found', S, 'Shellfish, liver, nuts, seeds, whole grains, chocolate, potatoes, mushrooms, avocado, chickpeas and tofu. Most people get enough.'],
    ['Zinc can push it down', S, 'High-dose zinc for a long time blocks copper. That can cause anaemia and nerve problems.'],
    ['Grey hair', I, 'Age and genes cause nearly all greying. Copper pills haven’t been shown to bring colour back.'],
  ], { safety: ['People with Wilson’s disease must avoid extra copper.'], nutrients: ['copper'], src: ['copper'], next: ['selenium', 'zinc-supplements', 'zinc-skin'] }),
  a('vitamin-a', 'food', VIT, 'ingredient', 'Vitamin A', 'For sight, skin and defence. Easy to overdo in pills.', 'vitamin A, retinol, beta-carotene, carrots, liver, night vision', [
    ['What it does', S, 'Helps you see in dim light, and keeps skin and the lining of your mouth and gut healthy.'],
    ['Two kinds', S, 'Retinol comes from liver, eggs, dairy and fish. Carotenoids, such as beta-carotene, come from orange and dark green plants, and your body turns them into vitamin A as needed.'],
    ['Eating it', S, 'Carrots, sweet potato, mango, pumpkin, spinach and kale. A little oil helps you absorb it.'],
    ['Too much', S, 'Too much retinol, usually from supplements, can cause headaches, peeling skin, hair loss and liver damage. Lots of carrots can only tint your skin orange.'],
  ], { safety: ['Pregnant or trying? Avoid liver and retinol supplements. Too much can harm the baby.', 'Smokers should avoid high-dose beta-carotene.'], nutrients: ['vitA', 'betaCarotene'], src: ['vita', 'hypera', 'nhspregvit'], next: ['retinol', 'eye-food', 'vitamin-e'] }),
  a('vitamin-e', 'food', VIT, 'ingredient', 'Vitamin E', 'Great in nuts and seeds. Poor as a scar cream.', 'vitamin e, tocopherol, scars, sunflower seeds, almonds, vitamin e oil', [
    ['What it does', S, 'Protects fats in your cells from damage and supports your immune system.'],
    ['Where it’s found', S, 'Sunflower seeds, almonds, hazelnuts, peanuts, vegetable oils, spinach and avocado. Being truly short is rare.'],
    ['On skin', L, 'It moisturises, and sunscreens use it alongside vitamin C. On scars, studies haven’t shown that it helps, and it can cause a rash.'],
    ['In capsules', S, 'High doses can raise the risk of bleeding. They haven’t been shown to prevent cancer.'],
  ], { safety: ['Ask before taking capsules if you use blood thinners or have surgery coming up.'], nutrients: ['vitE'], src: ['vite', 'antioxnccih', 'immuneods'], next: ['antioxidants', 'scars', 'argan-oil'] }),
  a('vitamin-b12', 'food', VIT, 'ingredient', 'Vitamin B12', 'For nerves and blood. Vegans need a plan.', 'b12, cobalamin, vegan, vegetarian, pins and needles, anaemia, metformin', [
    ['What it does', S, 'Helps make red blood cells and keeps nerves healthy.'],
    ['Where it’s found', S, 'Meat, fish, eggs and dairy. Plants don’t have a reliable supply. Look for fortified plant milk, cereal, yeast extract and nutritional yeast.'],
    ['Signs of low B12', S, 'Tiredness, pins and needles, a sore red tongue, mouth ulcers, poor memory and low mood. Stores last years, so it creeps up slowly.'],
    ['Who should check', S, 'Vegans and vegetarians, people over 50, people who take metformin or acid-lowering medicine, and anyone who’s had stomach surgery.'],
  ], { safety: ['High-dose folic acid can hide low B12 while nerves are still being harmed.'], help: 'See a doctor soon for numbness, tingling or balance trouble. Nerve damage can become permanent.', nutrients: ['vitB12'], src: ['nhsb12', 'odsfaq', 'b12pro'], next: ['folate', 'deficiency-tests', 'deficiency-signs'] }),
  a('folate', 'food', VIT, 'ingredient', 'Folate', 'For new cells, and vital before and early in pregnancy.', 'folate, folic acid, b9, pregnancy, leafy greens, neural tube', [
    ['What it does', S, 'Helps your body make DNA and new cells. Folic acid is the kind used in supplements and fortified food.'],
    ['Where it’s found', S, 'Leafy greens, beans, lentils, peas, oranges, avocado, and fortified bread and cereal. Long boiling destroys it, so steam or microwave.'],
    ['Before and during pregnancy', S, 'Folic acid lowers the risk of problems in a baby’s brain and spine, which form in the first weeks. Take 400 micrograms a day from when you start trying until week 12. Some people need more, on prescription.'],
  ], { safety: ['If you take medicine for epilepsy or methotrexate, ask your doctor first.'], nutrients: ['folate'], src: ['folateods', 'nhspregvit', 'nhsb12'], next: ['pregnancy-food', 'vitamin-b12', 'deficiency-signs'] }),
  a('antioxidants', 'food', MORE, 'guide', 'Antioxidants', 'Excellent in food. Disappointing in pills.', 'antioxidant, free radicals, berries, polyphenols, vitamin C, superfood', [
    ['What they are', S, 'Substances that limit damage from unstable molecules called free radicals. Vitamins C and E, selenium, carotenoids and many plant colours act this way.'],
    ['Food', S, 'People who eat plenty of fruit and vegetables have less heart disease and some cancers. It may be the whole food and the whole way of life, not one ingredient.'],
    ['Pills', S, 'Big trials found that antioxidant supplements mostly don’t prevent disease. High-dose beta-carotene raised lung cancer risk in smokers.'],
    ['Easy ways in', G, ['Berries, fresh or frozen', 'Beans and lentils', 'Tomatoes and peppers', 'Dark leafy greens', 'Herbs, spices, tea']],
  ], { easy: true, safety: ['Having cancer treatment? Ask your team before taking antioxidant supplements.'], nutrients: ['vitC', 'vitE', 'selenium', 'lycopene', 'betaCarotene'], src: ['antioxnccih'], next: ['vitamin-c-skin', 'vitamin-e', 'green-tea'] }),
  a('collagen', 'food', MORE, 'guide', 'Collagen and your body', 'What it is, and how to help your body make it.', 'collagen, wrinkles, bone broth, gelatin, elastin, firm skin', [
    ['What it is', S, 'The main building protein in skin, bones and joints. You make your own from amino acids, with the help of vitamin C. You make less as you age.'],
    ['What breaks it down', S, 'Sun and smoking, above everything else.'],
    ['Helping your body', S, ['Sunscreen every day', 'Enough protein', 'Vitamin C from fruit and vegetables', 'Don’t smoke', 'A retinoid cream, if it suits your skin']],
    ['Eating collagen', L, 'Broth and gelatin are digested into amino acids like any other protein. They don’t travel to your face whole.'],
  ], { easy: true, nutrients: ['protein', 'vitC'], src: ['vitc', 'collagen', 'retinoidsguide'], next: ['collagen-supplements', 'retinol', 'amino-acids'] }),
  a('amino-acids', 'food', MORE, 'guide', 'Amino acids', 'The building blocks of protein, in plain words.', 'amino acids, essential amino acids, bcaa, lysine, complete protein, keratin', [
    ['What they are', S, 'Protein is made of 20 amino acids. Your body can’t make nine of them, so they have to come from food.'],
    ['Animal and plant protein', S, 'Meat, fish, eggs, dairy and soya have all nine in good amounts. Beans are low in one and grains in another, so eating both over a day covers you. You don’t need them on the same plate.'],
    ['Hair and skin', L, 'They’re built from amino acids, so eat enough protein. Extra lysine or cysteine pills haven’t been proven to grow hair in people who eat well.'],
    ['BCAA drinks', L, 'If you get enough protein, they add little or nothing.'],
  ], { easy: true, nutrients: ['protein'], src: ['aminomed', 'proteinmeta'], next: ['protein-beauty', 'protein-powder', 'collagen'] }),
];
