/**
 * Everyday food words in other languages → English, so "arroz" or "poulet" opens the same foods as "rice" or
 * "chicken". Only whole searches are translated, never one word inside a dish name ("arroz con pollo" is a dish),
 * and words that mean something else in an English food search ("pain", "latte", "raisin", "chai") are left out.
 */
const LISTS: Record<string, string> = {
  rice: 'arroz, riz, reis, riso, pirinç, pirinc, рис, أرز, ارز, رز, चावल, 米饭, 米飯, ご飯, 밥, chawal',
  chicken: 'pollo, poulet, frango, hähnchen, hahnchen, huhn, tavuk, курица, دجاج, मुर्गी, 鸡肉, 鶏肉, 닭고기, ayam, manok, murgh',
  beef: 'carne de res, bœuf, boeuf, rindfleisch, manzo, carne bovina, dana eti, говядина, لحم بقري, 牛肉, 소고기, daging sapi',
  fish: 'pescado, poisson, fisch, pesce, peixe, balık, balik, рыба, سمك, मछली, 鱼, 魚, 생선, ikan, isda',
  egg: 'huevo, huevos, œuf, oeuf, oeufs, œufs, eier, uovo, uova, ovo, ovos, yumurta, яйцо, яйца, بيض, अंडा, 鸡蛋, 卵, たまご, 계란, telur, itlog',
  milk: 'leche, lait, milch, leite, süt, молоко, حليب, दूध, 牛奶, 牛乳, 우유, susu, gatas',
  bread: 'brot, pão, ekmek, хлеб, خبز, 面包, パン, 빵, tinapay',
  cheese: 'queso, fromage, käse, kase, formaggio, queijo, peynir, сыр, جبن, جبنة, 奶酪, チーズ, 치즈, keju, keso',
  apple: 'manzana, pomme, apfel, mela, maçã, maca, elma, яблоко, تفاح, सेब, 苹果, りんご, 사과, mansanas',
  banana: 'plátano, banane, muz, банан, موز, केला, 香蕉, バナナ, 바나나, pisang, saging',
  orange: 'naranja, arancia, laranja, portakal, апельсин, برتقال, संतरा, 橙子, オレンジ, 오렌지, jeruk',
  potato: 'patata, patatas, papas, pomme de terre, pommes de terre, kartoffel, kartoffeln, batata, patates, картофель, картошка, بطاطس, आलू, 土豆, じゃがいも, 감자, kentang, aloo',
  tomato: 'tomate, tomates, pomodoro, domates, помидор, طماطم, टमाटर, 西红柿, トマト, 토마토, tomat, kamatis',
  onion: 'cebolla, oignon, zwiebel, cipolla, cebola, soğan, sogan, лук, بصل, प्याज, 洋葱, 玉ねぎ, 양파, bawang merah, sibuyas',
  carrots: 'zanahoria, zanahorias, carotte, carottes, karotten, möhren, carote, cenoura, havuç, havuc, морковь, جزر, गाजर, 胡萝卜, にんじん, 당근, wortel',
  beans: 'frijoles, judías, judias, habichuelas, haricots, bohnen, fagioli, feijão, feijao, fasulye, фасоль, فاصوليا, राजमा, 豆, 콩',
  lentils: 'lentejas, lentilles, linsen, lenticchie, lentilhas, mercimek, чечевица, عدس, 扁豆, 렌틸콩',
  yogurt: 'yogur, yaourt, joghurt, iogurte, yoğurt, йогурт, زبادي, दही, 酸奶, ヨーグルト, 요거트, dahi',
  butter: 'mantequilla, beurre, burro, manteiga, tereyağı, tereyagi, زبدة, मक्खन, 黄油, バター, 버터, mentega',
  honey: 'miel, honig, miele, мёд, мед, عسل, शहद, 蜂蜜, はちみつ, 꿀, madu',
  sugar: 'azúcar, azucar, sucre, zucker, zucchero, açúcar, acucar, şeker, seker, сахар, سكر, चीनी, 糖, 砂糖, 설탕, asukal',
  water: 'agua, eau, wasser, acqua, água, вода, ماء, पानी, 水, 물, tubig',
  coffee: 'café, kaffee, caffè, caffe, kahve, кофе, قهوة, कॉफ़ी, 咖啡, コーヒー, 커피, kopi, kape',
  tea: 'thé, çay, чай, شاي, चाय, 茶, お茶, 차',
  pork: 'cerdo, schweinefleisch, maiale, porco, свинина, 猪肉, 豚肉, 돼지고기, baboy',
  lamb: 'cordero, agneau, lammfleisch, agnello, cordeiro, kuzu, баранина, لحم غنم, لحم الضأن, 羊肉, 양고기',
  shrimp: 'camarones, gambas, crevettes, garnelen, gamberi, camarão, camarao, karides, креветки, روبيان, جمبري, झींगा, 虾, エビ, 새우, udang, hipon',
  salmon: 'salmón, saumon, lachs, salmone, salmão, salmao, somon, лосось, سلمون, 三文鱼, サーモン, 연어',
  soup: 'sopa, soupe, suppe, zuppa, çorba, corba, суп, شوربة, सूप, 汤, スープ, 국',
  salad: 'ensalada, salade, salat, insalata, салат, سلطة, सलाद, 沙拉, サラダ, 샐러드, selada',
  oats: 'avena, avoine, haferflocken, aveia, yulaf, овсянка, شوفان, 燕麦, オートミール, 귀리',
  'ice cream': 'helado, sorvete, dondurma, мороженое, آيس كريم, 冰淇淋, アイスクリーム, 아이스크림, es krim',
  grapes: 'uvas, weintrauben, üzüm, виноград, عنب, अंगूर, 葡萄, ぶどう, 포도, anggur, ubas',
  strawberries: 'fresas, fraises, erdbeeren, fragole, morangos, çilek, клубника, فراولة, 草莓, いちご, 딸기, stroberi',
};
const WORDS = new Map(Object.entries(LISTS).flatMap(([en, list]) => list.split(', ').map((w) => [w.normalize('NFC'), en] as const)));

/** Letters without their accents, for Latin words typed on a plain keyboard ("jamon", "epinards"). */
const bare = (w: string) => (/^[\u0000-\u024f\u1e00-\u1eff]+$/.test(w) ? w.normalize('NFKD').replace(/\p{M}/gu, '') : w);
const MORE = new Map<string, string>();
/** The bigger list (public/data/food-languages.json), loaded beside the food database. */
export function addFoodWords(words: Record<string, string>): void {
  const all = Object.entries(words).flatMap(([en, list]) => list.split(', ').map((w) => [w.normalize('NFC'), en] as const));
  for (const [w, en] of all) if (!WORDS.has(w)) MORE.set(w, en);
  // Without accents too, unless that spells another food's word.
  for (const [w, en] of all) { const b = bare(w); if (b !== w && b.length > 2 && !WORDS.has(b) && !MORE.has(b)) MORE.set(b, en); }
}

/** The English word when the whole search is a known food word in another language, else the search as typed. */
export const inEnglish = (q: string): string => { const w = q.trim().toLowerCase().normalize('NFC').replace(/\s+/g, ' '); return WORDS.get(w) ?? MORE.get(w) ?? q; };
