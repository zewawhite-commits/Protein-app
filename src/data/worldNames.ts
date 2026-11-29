/**
 * Other names people type for dishes the app already has: spellings from other languages and regions,
 * found by checking Wikipedia's lists of national dishes, street foods and breakfast foods against search.
 * Keys are lower case without accents; each value is a search that finds the dish.
 */
export const WORLD_NAMES: Record<string, string> = {
  'moamba de galinha': 'muamba de galinha', 'poulet moambe': 'moambe chicken', harisa: 'harees', trachanas: 'trahana', tarhana: 'trahana',
  tumpeng: 'nasi kuning', 'parmigiano reggiano': 'parmesan cheese', parmigiano: 'parmesan cheese', laap: 'larb', laab: 'larb', 'larb/laap': 'larb',
  'pastel de belem': 'pastel de nata', 'pasteis de belem': 'pastel de nata', 'karadordeva steak': 'karadjordje schnitzel', 'karadjordjeva steak': 'karadjordje schnitzel',
  cremeschnitte: 'kremsnita', kremsnita: 'kremsnita', 'tom yum kung': 'tom yum goong', 'tom yam kung': 'tom yum goong', bric: 'brik', 'brik/bric': 'brik',
  'melton mowbray pork pie': 'pork pie', 'cornish pasties': 'cornish pasty', pasties: 'cornish pasty', funji: 'fungee', fungi: 'fungee',
  bhelpuri: 'bhel puri', 'chee cheong fun': 'cheung fun', 'chee chong fun': 'cheung fun', gyeranppang: 'gyeran-ppang', 'gyeran ppang': 'gyeran-ppang',
  'jianbing guozi': 'jianbing', panipuri: 'pani puri', golgappe: 'pani puri', pizzetta: 'margherita pizza', shaokao: 'lamb skewers xinjiang', chuan: 'lamb skewers xinjiang', chuanr: 'lamb skewers xinjiang',
  tangbao: 'xiaolongbao', 'tang bao': 'xiaolongbao', 'chipped beef on toast': 'creamed chipped or dried beef', 'creamed chipped beef': 'creamed chipped or dried beef',
  'halwa poori': 'halwa puri', 'reindeer meat': 'caribou', reindeer: 'caribou', 'kabuli palaw': 'kabuli pulao', 'qabili palau': 'kabuli pulao',
  molokhiya: 'molokhia', mulukhiyah: 'molokhia', zigini: 'zigni', atcheke: 'attieke', attieke: 'attieke', 'pad gaprao': 'pad kra pao', 'pad kaprao': 'pad kra pao',
  'ewa aganyin': 'ewa agoyin', sopapillas: 'sopaipillas', sabaayad: 'sabayad', falafal: 'falafel', omelette: 'omelet', omelettes: 'omelet', donut: 'doughnut', donuts: 'doughnut',
  'tuwon shinkafa': 'tuwo shinkafa', 'carniolan sausage': 'kranjska klobasa', 'pa amb tomaquet': 'pan con tomate', kushari: 'koshari', abgoosht: 'dizi',
  'meorav yerushalmi': 'jerusalem mixed grill', ptitim: 'israeli couscous', 'pearl couscous': 'israeli couscous', 'stuffat tal-fenek': 'rabbit stew maltese', flia: 'flija',
  'bosnian pot': 'bosanski lonac', frites: 'french fries', khaman: 'dhokla', 'stamp and go': 'saltfish fritters', 'dim sum': 'har gow',
};

/** Lower case, accents removed (đ → d), spaces tidied: how keys above are written. */
export const plainName = (s: string) => s.toLowerCase().replace(/đ/g, 'd').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
