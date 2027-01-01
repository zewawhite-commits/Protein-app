import type { Guide } from './types.js';

/** Natural ingredients and remedies: what people use them for, what studies found, how to prepare them, and when not to. */
export const NATURAL: Guide[] = [
  { id: 'natural-remedies-safely', cat: 'natural', sub: 'Using them safely', kind: 'guide', easy: true, title: 'Using natural remedies safely', sum: 'Natural doesn’t always mean gentle. Five rules to follow.', tags: ['natural', 'remedies', 'herbs', 'diy', 'homemade', 'safety'],
    body: [
      ['How to read our labels', 'general', ['Strong evidence: good studies, or agreed by health bodies', 'Limited evidence: some studies, but small or mixed', 'Insufficient evidence: nobody can say yet', 'Traditional use: families have used it for a long time. That isn’t proof', 'Everyday advice: simple good sense']],
      ['Five rules', 'general', ['Test a small patch first', 'Make small batches, keep them in the fridge and throw them away after a few days', 'Dilute essential oils and never swallow them', 'Keep home mixes away from eyes, broken skin and babies', 'Don’t swap a prescribed medicine for a remedy']],
      ['Herbs and medicines', 'strong', 'Herbs can change how medicines work. Ginger and turmeric supplements, for example, may not suit people who take blood thinners.'],
    ],
    safety: ['Pregnant, breastfeeding or taking medicine? Ask a pharmacist before taking any herb in more than food amounts.'], help: 'Stop and get help for a rash that spreads, swelling, trouble breathing, yellow skin or dark urine.', src: ['patch', 'nccskin', 'ginger', 'turmeric'], next: ['patch-test', 'aloe-vera', 'honey', 'lemon-skin'] },
  { id: 'fruit-veg-skin', cat: 'natural', sub: 'Using them safely', kind: 'guide', easy: true, title: 'Fruit and vegetables: eat them or wear them?', sum: 'Where papaya, cucumber and avocado do the most good.', tags: ['fruit', 'vegetables', 'papaya', 'cucumber', 'avocado', 'tomato', 'face mask'],
    body: [
      ['Eat them', 'strong', 'Fruit and vegetables bring vitamin C, which your body needs to build collagen, and carotenoids such as lycopene and beta-carotene.'],
      ['Wear them', 'traditional', 'Cucumber slices, mashed avocado and papaya masks are old favourites. They feel cool and soft, and the effect is short.'],
      ['A safe way to enjoy a mask', 'general', ['Fresh, washed fruit, used straight away', 'Ten minutes at most', 'Keep away from citrus and unripe papaya, which can irritate']],
    ],
    safety: ['Skip any fruit you’re allergic to. People with a latex allergy can also react to avocado, banana and papaya.'], nutrients: ['vitC', 'lycopene', 'betaCarotene'], src: ['vitc', 'lemon'], next: ['vitamin-c-skin', 'lemon-skin', 'beauty-plate'] },
];
