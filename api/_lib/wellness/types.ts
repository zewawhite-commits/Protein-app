/** The Wellness Library's full text. It lives on the server: only members can open a guide. The app carries just the titles. */
export type Basis = 'research' | 'traditional' | 'general';
export type Kind = 'guide' | 'routine' | 'ingredient';
export type Cat = 'hair' | 'skin' | 'nails' | 'natural' | 'habits' | 'body' | 'food';
export interface Guide {
  id: string; cat: Cat; /** Subcategory shown as a filter. */ sub: string; kind: Kind; title: string; sum: string;
  /** Concerns and other words people search for. */ tags: string[];
  body: [heading: string, basis: Basis, text: string | string[]][];
  /** Routines: what to do, in order. */ steps?: [title: string, text: string][];
  safety: string[]; /** When to see someone. */ help?: string;
  /** Nutrients in the app this is about. */ nutrients?: string[];
  src: string[]; next: string[];
}
const aad = 'https://www.aad.org/public/', ods = 'https://ods.od.nih.gov/factsheets/', ncc = 'https://www.nccih.nih.gov/health/', pm = 'https://pubmed.ncbi.nlm.nih.gov/', pmc = 'https://pmc.ncbi.nlm.nih.gov/articles/';
/** Where each guide's facts come from. */
export const SOURCES: Record<string, [name: string, url: string]> = {
  hairstyles: ['American Academy of Dermatology: hairstyles that pull', `${aad}diseases/hair-loss/causes/hairstyles`],
  hairtips: ['American Academy of Dermatology: healthy hair tips', `${aad}everyday-care/hair-scalp-care/hair/healthy-hair-tips`],
  curly: ['American Academy of Dermatology: curly hair care', `${aad}everyday-care/hair-scalp-care/hair/curly-hair-care`],
  blackhair: ['American Academy of Dermatology: Black hair, everyday care', `${aad}everyday-care/hair-scalp-care/hair/care-african-american`],
  styling: ['American Academy of Dermatology: styling without damage', 'https://www.aad.org/styling-without-damage'],
  weave: ['American Academy of Dermatology: weaves and extensions', `${aad}diseases/hair-loss/insider/stop-damage/prevent-hair-damage-weave-extensions`],
  hairloss: ['American Academy of Dermatology: causes of hair loss', `${aad}diseases/hair-loss/causes/18-causes`],
  losstips: ['American Academy of Dermatology: managing hair loss', `${aad}diseases/hair-loss/treatment/tips`],
  dandruff: ['American Academy of Dermatology: dandruff', `${aad}diseases/hair-and-scalp-problems/dandruff-how-to-treat`],
  rosemary: ['Rosemary oil and minoxidil 2% trial, 2015', `${pm}25842469/`],
  coconut: ['Mineral, sunflower and coconut oil on hair, 2003', `${pm}12715094/`],
  pumpkin: ['Pumpkin seed oil trial in men, 2014', `${pm}24864154/`],
  acne: ['American Academy of Dermatology: acne tips', `${aad}diseases/acne/skin-care/tips`],
  spots: ['American Academy of Dermatology: fading dark spots', `${aad}everyday-care/skin-care-secrets/routine/fade-dark-spots`],
  skintips: ['American Academy of Dermatology: skin care dermatologists use', `${aad}everyday-care/skin-care-basics/care/skin-care-tips-dermatologists-use`],
  sunscreen: ['American Academy of Dermatology: sunscreen facts', 'https://www.aad.org/media/stats-sunscreen'],
  oily: ['American Academy of Dermatology: oily skin', `${aad}everyday-care/skin-care-basics/dry/oily-skin`],
  dry: ['American Academy of Dermatology: dry skin', `${aad}everyday-care/skin-care-basics/dry/dermatologists-tips-relieve-dry-skin`],
  drydark: ['American Academy of Dermatology: dry skin, darker skin tones', `${aad}darker-skin/secrets/dry-skin/dry-skin-remedies-darker-skin`],
  patch: ['American Academy of Dermatology: testing a new product', `${aad}everyday-care/skin-care-secrets/prevent-skin-problems/test-skin-care-products`],
  kp: ['American Academy of Dermatology: keratosis pilaris', `${aad}diseases/a-z/keratosis-pilaris-self-care`],
  razor: ['American Academy of Dermatology: razor bumps', `${aad}everyday-care/skin-care-basics/hair/razor-bump-prevention`],
  lighten: ['NHS: skin lightening', 'https://www.nhs.uk/conditions/cosmetic-procedures/skin-lightening/'],
  mercury: ['US FDA: creams with mercury or hydroquinone', 'https://www.fda.gov/consumers/health-fraud-scams/fda-warns-consumers-skin-products-containing-mercury-andor-hydroquinone'],
  waterskin: ['Review: drinking water and skin, 2018', `${pm}29392767/`],
  nails: ['American Academy of Dermatology: healthy nails', `${aad}everyday-care/nail-care-secrets/basics/healthy-nail-tips`],
  nailsee: ['American Academy of Dermatology: nail changes to get checked', `${aad}everyday-care/nail-care-secrets/basics/nail-changes-dermatologist-should-examine`],
  nailnhs: ['NHS Berkshire: fingernail care', 'https://www.berkshirehealthcare.nhs.uk/advice/fingernail-care'],
  aloe: ['US NCCIH: aloe vera', `${ncc}aloe-vera`], turmeric: ['US NCCIH: turmeric', `${ncc}turmeric`], ginger: ['US NCCIH: ginger', `${ncc}ginger`], teatree: ['US NCCIH: tea tree oil', `${ncc}tea-tree-oil`],
  nccskin: ['US NCCIH: natural products for skin', `${ncc}providers/digest/skin-conditions-and-complementary-health-approaches-science`],
  teatreeallergy: ['Tea tree oil contact allergy review, 2016', `${pm}27173437/`],
  honey: ['Cochrane: honey for wounds', 'https://www.cochrane.org/evidence/CD005083_honey-topical-treatment-wounds'],
  honeybaby: ['CDC: foods to avoid for babies', 'https://www.cdc.gov/infant-toddler-nutrition/foods-and-drinks/foods-and-drinks-to-avoid-or-limit.html'],
  olive: ['Olive and sunflower oil on adult skin, 2013', 'https://research.lstmed.ac.uk/en/publications/effect-of-olive-and-sunflower-seed-oil-on-the-adult-skin-barrier--2/'],
  babyoil: ['University of Manchester: oils on baby skin', 'https://www.manchester.ac.uk/about/news/olive-and-sunflower-oil-on-baby-skin-weakens-natural-defences/'],
  oils: ['Review: plant oils and the skin barrier', `${pmc}PMC5796020/`], jojoba: ['Review: jojoba oil', `${pmc}PMC8197201/`],
  lemon: ['DermNet: plant and sunlight burns', 'https://dermnetnz.org/dermatitis/phytophotodermatitis.html'],
  oats: ['Colloidal oatmeal and dry, itchy skin, 2015', `${pm}25607907/`], vinegar: ['Apple cider vinegar soaks trial, 2019', `${pm}31328306/`],
  henna: ['US FDA: henna and “black henna”', 'https://www.fda.gov/cosmetics/cosmetic-products/temporary-tattoos-hennamehndi-and-black-henna-fact-sheet'],
  sleep: ['CDC: about sleep', 'https://www.cdc.gov/sleep/about/index.html'], sleepnhs: ['NHS Highland: improve your sleep', 'https://www.nhshighland.scot.nhs.uk/media/ncwfvamn/improve-your-sleep.pdf'],
  water: ['NHS: water, drinks and hydration', 'https://www.nhs.uk/live-well/eat-well/food-guidelines-and-food-labels/water-drinks-nutrition/'],
  breathing: ['NHS: breathing exercises for stress', 'https://www.nhs.uk/mental-health/self-help/guides-tools-and-activities/breathing-exercises-for-stress/'],
  odour: ['NHS: body odour', 'https://www.nhs.uk/symptoms/body-odour-bo/'],
  habit: ['Review: how long a habit takes, 2024', `${pmc}PMC11641623/`], habit21: ['University College London: the 21-day myth', 'https://blogs.ucl.ac.uk/bsh/2012/06/29/busting-the-21-days-habit-formation-myth/'],
  back: ['NHS Dorset: low back pain', 'https://mskdorset.nhs.uk/back-pain_1/back-pain-low-back-pain/'],
  flex: ['NHS: flexibility exercises', 'https://www.nhs.uk/live-well/exercise/flexibility-exercises/'], sitting: ['NHS: sitting exercises', 'https://www.nhs.uk/live-well/exercise/sitting-exercises/'],
  injury: ['NHS inform: avoiding exercise injuries', 'https://www.nhsinform.scot/illnesses-and-conditions/muscle-bone-and-joints/pain-and-injuries-after-exercise/'],
  sore: ['NHS Leicestershire: muscle and joint questions', 'https://www.leicspart.nhs.uk/msk-physiotherapy-resources-getting-started/msk-physiotherapy-resources-faqs/'],
  biotin: ['US NIH: biotin', `${ods}Biotin-Consumer/`], biotinlab: ['US FDA: biotin and lab tests', 'https://www.fda.gov/medical-devices/in-vitro-diagnostics/biotin-interference-troponin-lab-tests-assays-subject-biotin-interference'],
  iron: ['US NIH: iron', `${ods}Iron-HealthProfessional/`], zinc: ['US NIH: zinc', `${ods}Zinc-Consumer/`], vitc: ['US NIH: vitamin C', `${ods}VitaminC/Consumer/`], vitd: ['US NIH: vitamin D', `${ods}VitaminD-Consumer/`],
  vita: ['US NIH: vitamin A', `${ods}VitaminA-Consumer/`], selenium: ['US NIH: selenium', `${ods}Selenium-Consumer/`], omega: ['US NIH: omega-3', `${ods}Omega3FattyAcids-HealthProfessional/`],
  collagen: ['Review: collagen studies and who paid for them', `${pmc}PMC13618891/`], collagen2: ['Review: 25 collagen trials', `${pm}42342959/`],
};
