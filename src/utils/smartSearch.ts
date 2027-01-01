/**
 * The search of the whole application: courses, Shop, Podcast, news, jobs, Fitness and the admin lists.
 * It works on the device with the list that is already loaded, so an answer comes while the person types.
 *
 * It adapts by itself. The index is made from the list, so a course, product or story that is added, changed or taken
 * away is found (or not found) at once: its words, the other forms of them, its first letters (HRM), words written
 * together or apart, and the spelling that a typing mistake is compared with. Nothing has to be set up for it.
 *
 * 1. Every item is cut into words, and each word remembers in which field it stands.
 * 2. A word of the query may be exact, another form (networks, networking), the beginning of a word, or a word with the
 *    same meaning (car, motor vehicle). Only when no item has it, a typing mistake or a part of a word is accepted.
 * 3. An item must have all the words. With `closest`, the items with most of them are shown when there is none.
 * 4. The best item is first: a word in the title counts more than one in the description, and a rare word more than a
 *    common one.
 */

/** Words that say nothing about the subject. They are left out, unless nothing else is typed. */
const EMPTY_WORDS = new Set(
  'a an and are about at be become by can do does for from get how i in into is like looking me my of on or please that the to want what when where which who with would you your'.split(' ')
);

/** Words with the same meaning for a person who searches. Each line is one group. This is only an extra help: a new course,
 * product or story is found by its own words without any change here. */
const SAME_MEANING: string[][] = [
  ['ict', 'it', 'information technology', 'information and communication technology', 'tehama'],
  ['programming', 'coding', 'code', 'programmer', 'coder', 'software development', 'software engineering', 'developer'],
  ['oop', 'object oriented programming'],
  ['website', 'web design', 'web development', 'html', 'websites'],
  ['app', 'apps', 'mobile app', 'mobile apps', 'application development'],
  ['ai', 'artificial intelligence', 'machine learning', 'data science', 'data analysis', 'data analytics', 'analytics', 'statistics', 'big data'],
  ['cyber security', 'hacking', 'ethical hacking', 'information security', 'computer security', 'digital forensics', 'hacker'],
  ['networking', 'networks', 'cisco', 'ccna', 'network engineering'],
  ['repair', 'fix', 'fixing', 'maintenance', 'maintain', 'servicing'],
  ['hardware', 'computer repair', 'computer maintenance', 'laptop repair', 'fix computers'],
  ['graphics', 'graphic design', 'photoshop', 'photo editing', 'multimedia', 'designer', 'multimedia design'],
  ['video', 'video editing', 'film', 'animation', 'motion graphics', 'motion design', 'filming'],
  ['car', 'cars', 'motor vehicle', 'automotive', 'vehicle', 'auto', 'garage', 'mechanic', 'driving repair', 'car repair'],
  ['electrician', 'electrical installation', 'wiring', 'electricity', 'electrical'],
  ['electronics', 'circuits', 'phone repair', 'radio repair'],
  ['plumber', 'plumbing', 'pipes', 'water systems'],
  ['welder', 'welding', 'metalwork', 'metal fabrication', 'fabrication'],
  ['robotics', 'robots', 'automation', 'mechatronics'],
  ['medical equipment', 'biomedical', 'hospital equipment'],
  ['accounting', 'accounts', 'accountant', 'bookkeeping', 'book keeping', 'finance'],
  ['maths', 'math', 'mathematics'],
  ['hr', 'human resource', 'human resources', 'personnel', 'staffing'],
  ['secretary', 'secretarial', 'office work', 'typing', 'receptionist'],
  ['procurement', 'purchasing', 'logistics', 'supply chain', 'buying', 'stores', 'warehouse'],
  ['records', 'filing', 'archives', 'records management', 'library'],
  ['public administration', 'government', 'civil service', 'local government'],
  ['business', 'entrepreneurship', 'entrepreneur', 'startup', 'small business', 'commerce'],
  ['marketing', 'sales', 'advertising', 'selling', 'branding'],
  ['journalism', 'journalist', 'news', 'media', 'reporter', 'mass communication', 'broadcasting', 'radio'],
  ['weather', 'meteorology', 'climate', 'forecast'],
  ['nutrition', 'diet', 'dietetics', 'nutritionist', 'healthy eating', 'food science'],
  ['counselling', 'counseling', 'counsellor', 'guidance', 'mental health'],
  ['social work', 'social worker', 'community work', 'social administration'],
  ['children', 'child care', 'childcare', 'youth', 'kids'],
  ['coach', 'coaching', 'coaches'],
  ['referee', 'refereeing', 'referees', 'umpire', 'officiating', 'match official', 'laws of the game', 'var'],
  ['football', 'soccer'],
  ['swahili', 'kiswahili'],
  [
    'sql', 'mysql',
    'database', 'databases',
  ],
  ['ms office', 'microsoft office', 'word processing', 'excel', 'spreadsheets', 'basic computer', 'computer literacy', 'computer basics'],
  ['shoes', 'boots', 'footwear', 'sneakers', 'trainers', 'cleats'],
  ['jersey', 'shirt', 'kit', 'uniform', 't shirt'],
  ['bag', 'backpack'],
  ['weight loss', 'lose weight', 'fat loss', 'slimming'],
  ['strength', 'muscle', 'muscles', 'bodybuilding'],
  ['stomach', 'abs', 'core', 'belly'],
  ['stretching', 'flexibility', 'mobility'],
  ['running', 'jogging', 'cardio', 'endurance'],
  ['lecturer', 'teacher', 'tutor', 'instructor', 'educator'],
  ['cert', 'certificate'],
  ['dip', 'diploma'],
];

const plain = (s: string) =>
  s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

/** Small letters without accents; C++, C# and .NET keep their meaning. */
const clean = (s: string) =>
  plain(s.replace(/c\s?\+\+/gi, ' cplusplus ').replace(/\bc#/gi, ' csharp ').replace(/\.net\b/gi, ' dotnet ').replace(/&/g, ' and '));
const split = (s: string) => clean(s).split(' ').filter(Boolean);

/** One form for the forms of a word: networks, networking and network; programme, programming and program. */
const stem = (word: string): string => {
  let w = word;
  if (w.length > 4 && w.endsWith('ies')) w = `${w.slice(0, -3)}y`;
  else if (w.length > 5 && /(ches|shes|xes|sses)$/.test(w)) w = w.slice(0, -2);
  else if (w.length > 3 && w.endsWith('s') && !/(ss|us|is)$/.test(w)) w = w.slice(0, -1);
  if (w.length > 5 && w.endsWith('ing')) w = w.slice(0, -3);
  else if (w.length > 4 && w.endsWith('ed')) w = w.slice(0, -2);
  if (w.length > 4 && w.endsWith('e')) w = w.slice(0, -1);
  return w.length > 3 && /([b-df-hj-np-tv-z])\1$/.test(w) ? w.slice(0, -1) : w;
};

/** How many letters must be added, left out, changed or swapped. Stops when it is more than `most`. */
export function letterDistance(a: string, b: string, most = 3): number {
  if (Math.abs(a.length - b.length) > most) return most + 1;
  let before: number[] = [];
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    let least = i;
    for (let j = 1; j <= b.length; j++) {
      let n = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) n = Math.min(n, before[j - 2] + 1);
      next.push(n);
      least = Math.min(least, n);
    }
    if (least > most) return most + 1;
    before = row;
    row = next;
  }
  return row[b.length];
}

const mistakesAllowed = (length: number) => (length < 4 ? 0 : length < 6 ? 1 : length < 10 ? 2 : 3);

/* ---------- The index ---------- */

export interface SearchField<T> {
  text: (item: T) => unknown;
  weight: number;
  /** Also its first letters, and two words written as one. */
  name?: boolean;
}

/** `[weight, text]`, the title first. Declare it once outside the component: the index is kept for it. */
export const searchFields = <T>(...fields: [number, (item: T) => unknown, 'name'?][]): SearchField<T>[] =>
  fields.map(([weight, text, name], i) => ({ weight, text, name: i === 0 || name === 'name' }));

interface Term {
  word: string;
  stem: string;
  /** Item number → the best field of this word in it. */
  places: Map<number, number>;
  /** A word that is really written somewhere, not one that was joined or made from first letters. */
  real: boolean;
}

export interface SearchIndex<T = unknown> {
  items: readonly T[];
  weights: number[];
  names: boolean[];
  titles: string[];
  /** The whole text in small letters, for a part of a number or an address. */
  texts: string[];
  terms: Map<string, Term>;
  empty: Set<string>;
}

const flat = (value: unknown): string[] =>
  Array.isArray(value) ? value.flatMap(flat) : value === null || value === undefined || typeof value === 'object' ? [] : [String(value)];

export function buildIndex<T>(items: readonly T[], fields: SearchField<T>[], emptyWords?: Set<string>): SearchIndex<T> {
  const terms = new Map<string, Term>();
  const empty = emptyWords ? new Set([...EMPTY_WORDS, ...emptyWords]) : EMPTY_WORDS;
  const put = (item: number, field: number, word: string, real: boolean) => {
    let term = terms.get(word);
    if (!term) terms.set(word, (term = { word, stem: stem(word), places: new Map(), real }));
    if (real) term.real = true;
    const old = term.places.get(item);
    if (old === undefined || fields[old].weight < fields[field].weight) term.places.set(item, field);
  };
  const titles: string[] = [];
  const texts: string[] = [];
  items.forEach((item, n) => {
    const all: string[] = [];
    fields.forEach((field, f) => {
      const pieces = flat(field.text(item));
      all.push(...pieces);
      if (f === 0) titles.push(clean(pieces.join(' ')));
      pieces.forEach((text) => {
        const words = split(text);
        // The small word "it" is not the subject IT.
        words.forEach((w) => w !== 'it' && put(n, f, w, true));
        if (!field.name) return;
        // "multi media" and "multimedia", "cybersecurity" and "cyber security".
        words.forEach((w, i) => {
          if (i && !empty.has(w) && !empty.has(words[i - 1])) put(n, f, words[i - 1] + w, false);
        });
        // First letters: HRM for Human Resource Management.
        const first = split(text.split(':')[0]).filter((w) => w !== 'and' && w !== 'of');
        if (first.length >= 3) put(n, f, first.map((w) => w[0]).join(''), false);
      });
    });
    texts.push(all.join('\n').toLowerCase());
  });
  return { items, weights: fields.map((f) => f.weight), names: fields.map((f) => Boolean(f.name)), titles, texts, terms, empty };
}

/* ---------- The query ---------- */

/** Where one idea of the query was found: item number → how well (0 to 1) and in which field. */
type Found = Map<number, { quality: number; place: number }>;
export interface Idea { words: string[]; found: Found; corrected?: string; right?: string[] }

const keep = (index: SearchIndex, found: Found, item: number, quality: number, place: number) => {
  const old = found.get(item);
  if (!old || old.quality * index.weights[old.place] < quality * index.weights[place]) found.set(item, { quality, place });
};

/** One word: exact, another form of it, or (when `begins`) the beginning of a word. */
const findWord = (index: SearchIndex, word: string, begins: boolean): Found => {
  const found: Found = new Map();
  const root = stem(word);
  for (const term of index.terms.values()) {
    let quality = 0;
    if (term.word === word) quality = 1;
    else if (term.stem === root) quality = 0.92;
    else if (begins && !/^\d+$/.test(word) && term.word.startsWith(word) && (term.real || word.length > 3)) quality = 0.55 + 0.35 * (word.length / term.word.length);
    // One or two letters begin too many words: only those of a title or a module.
    const few = quality > 0 && quality < 0.92 && word.length < 3;
    if (quality) term.places.forEach((place, item) => (!few || index.names[place]) && keep(index, found, item, quality, place));
  }
  return found;
};

/** All the words of a phrase in one item. */
const both = (index: SearchIndex, all: Found[]): Found => {
  const found: Found = new Map();
  all[0]?.forEach((first, item) => {
    const rest = all.map((f) => f.get(item));
    if (rest.some((r) => !r)) return;
    const worst = rest.reduce((a, b) => (index.weights[a!.place] * a!.quality < index.weights[b!.place] * b!.quality ? a : b), first)!;
    found.set(item, worst);
  });
  return found;
};

const GROUPS = SAME_MEANING.map((group) => group.map((phrase) => split(phrase).filter((w) => w !== 'and')));
const GROUP_OF = new Map<string, number[]>();
GROUPS.forEach((group, g) => group.forEach((words) => {
  const key = words.map(stem).join(' ');
  GROUP_OF.set(key, [...(GROUP_OF.get(key) || []), g]);
}));
const LONGEST_PHRASE = Math.max(...GROUPS.flat().map((w) => w.length));

/** Words of the groups above, so that "plumer" is understood as "plumber" although no item has that word. */
const MEANING_WORDS = [...new Set(GROUPS.flat().filter((w) => w.length === 1).map((w) => w[0]))];

/** Everything that a word or phrase stands for: itself, and the phrases with the same meaning. */
const meaning = (index: SearchIndex, words: string[], lastIsWhole: boolean): { found: Found } => {
  const groups = GROUP_OF.get(words.map(stem).join(' '));
  const found = both(index, words.map((w, n) => {
    // "car" is a word of its own, not the beginning of "care".
    const typing = !lastIsWhole && n === words.length - 1 && !(groups && words[0].length <= 3);
    return findWord(index, w, typing || w.length >= 4);
  }));
  groups?.forEach((g) => GROUPS[g].forEach((other) => {
    if (other.join(' ') === words.join(' ')) return;
    both(index, other.map((w) => findWord(index, w, false))).forEach((hit, item) => keep(index, found, item, hit.quality * 0.6, hit.place));
  }));
  return { found };
};

/** A word that no item has: the nearest words, or words that hold it. */
const findNear = (index: SearchIndex, word: string): { found: Found; corrected?: string } => {
  // A number is right or wrong: an order, a phone number or a certificate is never guessed.
  const most = /\d/.test(word) ? 0 : mistakesAllowed(word.length);
  let best = most + 1;
  let right = '';
  let size = 0;
  const compare = (other: string, many: number) => {
    if (other.length < 4) return;
    let d = letterDistance(word, other, most);
    // The person may still be typing: "netwrok" for "networking".
    if (d > 0 && word.length >= 5 && other.length > word.length) d = Math.min(d, letterDistance(word, other.slice(0, word.length), most) + 0.5);
    if (d > most) return;
    // People seldom miss the first letter.
    if (other[0] !== word[0]) d += 1.25;
    if (d < best || (d === best && many > size)) [best, right, size] = [d, other, many];
  };
  for (const term of index.terms.values()) if (term.real) compare(term.word, term.places.size);
  MEANING_WORDS.forEach((w) => compare(w, 0));
  const found: Found = new Map();
  if (right) {
    meaning(index, [right], true).found.forEach((hit, item) => found.set(item, { ...hit, quality: hit.quality * Math.max(0.4, 0.85 - 0.15 * best) }));
    if (found.size) return { found, corrected: right };
  }
  if (word.length >= 4) {
    for (const t of index.terms.values()) if (t.real && t.word.includes(word)) t.places.forEach((place, item) => keep(index, found, item, 0.3, place));
  }
  return { found };
};

/** Cuts the query into ideas: a phrase with a known meaning is one idea, every other word is its own. */
const readQuery = (index: SearchIndex, query: string, all = split(query).filter((w) => w !== 'and')): Idea[] => {
  const typing = !/\s$/.test(query);
  const ideas: Idea[] = [];
  for (let i = 0; i < all.length; ) {
    let size = Math.min(LONGEST_PHRASE, all.length - i);
    while (size > 1 && !GROUP_OF.has(all.slice(i, i + size).map(stem).join(' '))) size--;
    const words = all.slice(i, i + size);
    i += size;
    if (index.empty.has(words[0]) && size === 1 && !GROUP_OF.has(stem(words[0]))) continue;
    const { found } = meaning(index, words, !(typing && i >= all.length));
    ideas.push({ words, found });
  }

  // "multi media": two words that the items write as one.
  for (let i = 0; i + 1 < ideas.length; i++) {
    const [a, b] = [ideas[i], ideas[i + 1]];
    if (a.found.size && b.found.size) continue;
    const joined = findWord(index, [...a.words, ...b.words].join(''), true);
    if (joined.size) ideas.splice(i, 2, { words: [...a.words, ...b.words], found: joined });
  }
  for (const idea of ideas) {
    if (idea.found.size) continue;
    const near = idea.words.map((w) => {
      const exact = findWord(index, w, true);
      return exact.size ? { found: exact, corrected: undefined } : findNear(index, w);
    });
    idea.found = both(index, near.map((n) => n.found));
    if (near.some((n) => n.corrected)) {
      idea.right = idea.words.map((w, n) => near[n].corrected || w);
      idea.corrected = idea.right.join(' ');
    }
  }
  return ideas;
};

/* ---------- The answer ---------- */

export interface SearchHit<T> {
  item: T;
  /** Its place in the list. */
  n: number;
  score: number;
}

export interface SearchAnswer<T> {
  hits: SearchHit<T>[];
  /** No item has all the words; these have most of them. */
  closest: boolean;
  /** The words as they should be, when the query has a typing mistake. */
  corrected?: string;
  ideas: Idea[];
}

export function searchIndex<T>(index: SearchIndex<T>, query: string, { closest = false }: { closest?: boolean } = {}): SearchAnswer<T> {
  const everything = (): SearchAnswer<T> => ({ hits: index.items.map((item, n) => ({ item, n, score: 0 })), closest: false, ideas: [] });
  const literal = query.trim().toLowerCase();
  if (!literal) return everything();
  const ideas = clean(query) ? readQuery(index as SearchIndex, query) : [];
  // Only words such as "courses": show them all.
  if (!ideas.length && clean(query)) return everything();

  const rare = ideas.map((i) => Math.log(1 + index.items.length / Math.max(1, i.found.size)));
  const total = rare.reduce((a, b) => a + b, 0);
  const asked = split(query).join(' ');

  const scored = index.items.map((item, n) => {
    let score = 0;
    let has = 0;
    ideas.forEach((idea, k) => {
      const hit = idea.found.get(n);
      if (!hit) return;
      score += hit.quality * index.weights[hit.place] * rare[k];
      has += rare[k];
    });
    const title = index.titles[n];
    if (score) {
      if (title === asked) score += 60;
      else if (title.startsWith(asked)) score += 20;
      else if (` ${title}`.includes(` ${asked}`)) score += 12;
      // "Marketing" before a long title that also has the word.
      if (ideas.some((i) => i.found.get(n)?.place === 0)) score += 4 / Math.max(1, title.split(' ').length);
    }
    const whole = ideas.length > 0 && ideas.every((i) => i.found.has(n));
    return { item, n, score, share: total ? has / total : 0, whole };
  });
  const order = (a: (typeof scored)[number], b: (typeof scored)[number]) => b.score - a.score || a.n - b.n;

  const fits = scored.some((s) => s.whole);
  // Exactly these letters, also in the middle of a number, an address or a name. They come last.
  const letters = !fits || (!closest && (literal.length >= 4 || /\d/.test(literal)));
  const whole = scored.filter((s) => s.whole || (letters && index.texts[s.n].includes(literal))).sort((a, b) => Number(b.whole) - Number(a.whole) || order(a, b));
  const shown = whole.length || !closest ? whole : scored.filter((s) => s.share >= 0.34).sort(order).slice(0, 12);
  const right = new Map(ideas.flatMap((i) => (i.right || []).map((w, n): [string, string] => [i.words[n], w])));
  return {
    hits: shown.map(({ item, n, score }) => ({ item, n, score })),
    closest: !whole.length && shown.length > 0,
    corrected: right.size && shown.length ? split(query).map((w) => right.get(w) || w).join(' ') : undefined,
    ideas,
  };
}

const kept = new WeakMap<object, { fields: unknown; size: number; index: unknown }[]>();
/** The index of a list. It is made once, and again when the list changes. */
export function indexFor<T>(items: readonly T[], fields: SearchField<T>[]): SearchIndex<T> {
  const list = (kept.get(items) || []).filter((k) => k.size === items.length);
  const old = list.find((k) => k.fields === fields);
  if (old) return old.index as SearchIndex<T>;
  const index = buildIndex(items, fields);
  kept.set(items, [...list, { fields, size: items.length, index }]);
  return index;
}

/** The items that fit, the best first. Without a query: the list as it is. */
export function smartFilter<T>(items: readonly T[], query: string, fields: SearchField<T>[]): T[] {
  if (!query.trim()) return [...items];
  return searchIndex(indexFor(items, fields), query).hits.map((h) => h.item);
}

/** Categories and other short lists of names: every word begins a word of the name. */
export function namesThatFit<T>(items: readonly T[], name: (item: T) => string | undefined, query: string): T[] {
  const asked = split(query).filter((w) => !EMPTY_WORDS.has(w));
  if (!asked.length) return [];
  return items.filter((c) => {
    const words = split(name(c) || '');
    return asked.every((q) => words.some((w) => w.startsWith(q) || stem(w) === stem(q)));
  });
}

/** The groups of words with the same meaning that this idea belongs to, as stems. */
export const sameMeaning = (idea: Idea): string[] =>
  (GROUP_OF.get((idea.right || idea.words).map(stem).join(' ')) || []).flatMap((g) => GROUPS[g].flat()).map(stem);
export const stems = (text: string): string[] => split(text).map(stem);

/** Cuts a text into pieces; the pieces that the person looked for are marked. */
export function markWords(text: string, query: string): { text: string; marked: boolean }[] {
  const asked = split(query).filter((w) => !EMPTY_WORDS.has(w));
  if (!asked.length) return [{ text, marked: false }];
  return (text.match(/[\p{L}\p{N}+#'’]+|[^\p{L}\p{N}+#'’]+/gu) || [text]).map((piece) => {
    const word = clean(piece);
    const marked = Boolean(word) && asked.some((q) => word === q || stem(word) === stem(q) || (q.length >= 2 && word.startsWith(q)));
    return { text: piece, marked };
  });
}
