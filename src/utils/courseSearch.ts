import type { Course, CourseCategory, CourseModule, Sport } from '../types';
import { sportDisplayName } from './catalogueView';
import { placementLines } from './educationLevels';

/**
 * The search of all course search bars. It works on the device with the courses that are already loaded, so an answer
 * comes while the person types, also on a slow connection.
 *
 * 1. Every course is cut into words, and each word remembers where it stands: title, category, module, description…
 * 2. A word of the query may be exact, another form (networks, networking), the beginning of a word, or a word with the
 *    same meaning (car, motor vehicle). Only when no course has it, a typing mistake or a part of a word is accepted.
 * 3. A course must have all the words. When there is none, the courses with most of them are shown as "closest".
 * 4. The best course is first: a word in the title counts more than one in the description, and a rare word more than a
 *    common one.
 */

export type MatchPlace = 'title' | 'category' | 'module' | 'sport' | 'educator' | 'description' | 'facts';

const WEIGHT: Record<MatchPlace, number> = { title: 10, category: 5, sport: 5, module: 4, educator: 4, description: 2.5, facts: 2 };

/** Words that say nothing about the subject. They are left out, unless nothing else is typed. */
const EMPTY_WORDS = new Set(
  'a an and are about academy at become best by can class classes course courses do for from get good how i in into is learn like looking learning lesson lessons level levels me my need of please on online or programme programmes sportech study studying teach that the to training uganda want what where which with would you your'.split(' ')
);

/** Words with the same meaning for a person who looks for a course. Each line is one group. */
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

interface Term {
  word: string;
  stem: string;
  /** Course number → the best place of this word in it. */
  places: Map<number, MatchPlace>;
  /** A word that is really written somewhere, not one that was joined or made from first letters. */
  real: boolean;
}

interface Entry {
  course: Course;
  title: string;
  titleWords: number;
  modules: { title: string; words: string[] }[];
}

export interface CourseIndex {
  entries: Entry[];
  terms: Map<string, Term>;
}

export function buildCourseIndex(courses: Course[], sports: Sport[] = []): CourseIndex {
  const terms = new Map<string, Term>();
  const add = (course: number, place: MatchPlace, text: string | undefined, extras = false) => {
    const words = split(text || '');
    const put = (word: string, real: boolean) => {
      let term = terms.get(word);
      if (!term) terms.set(word, (term = { word, stem: stem(word), places: new Map(), real }));
      if (real) term.real = true;
      const old = term.places.get(course);
      if (!old || WEIGHT[old] < WEIGHT[place]) term.places.set(course, place);
    };
    // The small word "it" is not the subject IT.
    words.forEach((w) => w !== 'it' && put(w, true));
    if (!extras) return;
    // "multi media" and "multimedia", "cybersecurity" and "cyber security".
    words.forEach((w, i) => {
      if (i && !EMPTY_WORDS.has(w) && !EMPTY_WORDS.has(words[i - 1])) put(words[i - 1] + w, false);
    });
    // First letters: HRM for Human Resource Management.
    const first = split((text || '').split(':')[0]).filter((w) => w !== 'and' && w !== 'of');
    if (first.length >= 3) put(first.map((w) => w[0]).join(''), false);
  };

  const entries = courses.map((course, n): Entry => {
    const modules = (course.modules || []).filter((m: CourseModule) => m?.title);
    add(n, 'title', course.title, true);
    add(n, 'category', [course.category, course.subcategory, ...placementLines(course)].filter(Boolean).join(' '));
    modules.forEach((m) => add(n, 'module', `${m.title} ${m.code || ''}`, true));
    add(n, 'sport', sportDisplayName(course.sportId, sports));
    add(n, 'educator', course.instructorName);
    add(n, 'description', [course.description, ...(course.learningObjectives || [])].filter(Boolean).join(' '));
    add(n, 'facts', [ACADEMY_WORDS[course.serviceId], course.level, course.duration, course.isFree ? 'free' : 'paid'].filter(Boolean).join(' '));
    return { course, title: clean(course.title || ''), titleWords: split(course.title || '').length, modules: modules.map((m) => ({ title: m.title, words: split(m.title) })) };
  });
  return { entries, terms };
}

const ACADEMY_WORDS: Record<string, string> = {
  'code-academy': 'code academy',
  'athlete-education': 'athlete academy',
  'coach-education': 'coaches academy coaching',
  'referees-academy': 'referees academy refereeing',
};

/* ---------- The query ---------- */

/** Where one idea of the query was found: course number → how well (0 to 1) and where. */
type Found = Map<number, { quality: number; place: MatchPlace }>;
interface Idea { words: string[]; found: Found; corrected?: string; right?: string[] }

const keep = (found: Found, course: number, quality: number, place: MatchPlace) => {
  const old = found.get(course);
  if (!old || old.quality * WEIGHT[old.place] < quality * WEIGHT[place]) found.set(course, { quality, place });
};

/** One word: exact, another form of it, or (when `begins`) the beginning of a word. */
const findWord = (index: CourseIndex, word: string, begins: boolean): Found => {
  const found: Found = new Map();
  const root = stem(word);
  for (const term of index.terms.values()) {
    let quality = 0;
    if (term.word === word) quality = 1;
    else if (term.stem === root) quality = 0.92;
    else if (begins && !/^\d+$/.test(word) && term.word.startsWith(word) && (term.real || word.length > 3)) quality = 0.55 + 0.35 * (word.length / term.word.length);
    // One or two letters begin too many words: only those of a title or a module.
    const few = quality > 0 && quality < 0.92 && word.length < 3;
    if (quality) term.places.forEach((place, course) => (!few || place === 'title' || place === 'module') && keep(found, course, quality, place));
  }
  return found;
};

/** All the words of a phrase in one course. */
const both = (all: Found[]): Found => {
  const found: Found = new Map();
  all[0]?.forEach((first, course) => {
    const rest = all.map((f) => f.get(course));
    if (rest.some((r) => !r)) return;
    const worst = rest.reduce((a, b) => (WEIGHT[a!.place] * a!.quality < WEIGHT[b!.place] * b!.quality ? a : b), first)!;
    found.set(course, worst);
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

/** Words of the groups above, so that "plumer" is understood as "plumber" although no course has that word. */
const MEANING_WORDS = [...new Set(GROUPS.flat().filter((w) => w.length === 1).map((w) => w[0]))];

/** Everything that a word or phrase stands for: itself, and the phrases with the same meaning. */
const meaning = (index: CourseIndex, words: string[], lastIsWhole: boolean): { found: Found } => {
  const groups = GROUP_OF.get(words.map(stem).join(' '));
  const found = both(words.map((w, n) => {
    // "car" is a word of its own, not the beginning of "care".
    const typing = !lastIsWhole && n === words.length - 1 && !(groups && words[0].length <= 3);
    return findWord(index, w, typing || w.length >= 4);
  }));
  groups?.forEach((g) => GROUPS[g].forEach((other) => {
    if (other.join(' ') === words.join(' ')) return;
    both(other.map((w) => findWord(index, w, false))).forEach((hit, course) => keep(found, course, hit.quality * 0.6, hit.place));
  }));
  return { found };
};

/** A word that no course has: the nearest words, or words that hold it. */
const findNear = (index: CourseIndex, word: string): { found: Found; corrected?: string } => {
  const most = mistakesAllowed(word.length);
  let best = most + 1;
  let right = '';
  let courses = 0;
  const compare = (other: string, size: number) => {
    if (other.length < 4) return;
    let d = letterDistance(word, other, most);
    // The person may still be typing: "netwrok" for "networking".
    if (d > 0 && word.length >= 5 && other.length > word.length) d = Math.min(d, letterDistance(word, other.slice(0, word.length), most) + 0.5);
    if (d > most) return;
    // People seldom miss the first letter.
    if (other[0] !== word[0]) d += 1.25;
    if (d < best || (d === best && size > courses)) [best, right, courses] = [d, other, size];
  };
  for (const term of index.terms.values()) if (term.real) compare(term.word, term.places.size);
  MEANING_WORDS.forEach((w) => compare(w, 0));
  const found: Found = new Map();
  if (right) {
    meaning(index, [right], true).found.forEach((hit, course) => found.set(course, { ...hit, quality: hit.quality * Math.max(0.4, 0.85 - 0.15 * best) }));
    if (found.size) return { found, corrected: right };
  }
  if (word.length >= 4) {
    for (const t of index.terms.values()) if (t.real && t.word.includes(word)) t.places.forEach((place, course) => keep(found, course, 0.3, place));
  }
  return { found };
};

/** Cuts the query into ideas: a phrase with a known meaning is one idea, every other word is its own. */
const readQuery = (index: CourseIndex, query: string): Idea[] => {
  const typing = !/\s$/.test(query);
  const all = split(query).filter((w) => w !== 'and');
  const ideas: Idea[] = [];
  for (let i = 0; i < all.length; ) {
    let size = Math.min(LONGEST_PHRASE, all.length - i);
    while (size > 1 && !GROUP_OF.has(all.slice(i, i + size).map(stem).join(' '))) size--;
    const words = all.slice(i, i + size);
    i += size;
    if (EMPTY_WORDS.has(words[0]) && size === 1 && !GROUP_OF.has(stem(words[0]))) continue;
    const { found } = meaning(index, words, !(typing && i >= all.length));
    ideas.push({ words, found });
  }

  // "multi media": two words that the courses write as one.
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
    idea.found = both(near.map((n) => n.found));
    if (near.some((n) => n.corrected)) {
      idea.right = idea.words.map((w, n) => near[n].corrected || w);
      idea.corrected = idea.right.join(' ');
    }
  }
  return ideas;
};

/* ---------- The answer ---------- */

export interface CourseHit {
  course: Course;
  score: number;
  /** Why this course is here, when its title does not show it. */
  reason?: string;
}

export interface CourseSearchResult {
  hits: CourseHit[];
  /** No course has all the words; these have most of them. */
  closest: boolean;
  /** The words as they should be, when the query has a typing mistake. */
  corrected?: string;
}

/** A paid course does not show what it teaches before a person enrols, so its module is not named. */
const reasonFor = (entry: Entry, ideas: Idea[], n: number): string | undefined => {
  const places = ideas.map((i) => i.found.get(n)?.place);
  if (places.includes('module')) {
    if (!entry.course.isFree) return 'Taught in this course';
    const asked = ideas.filter((i) => i.found.get(n)?.place === 'module').flatMap((i) => (i.corrected ? split(i.corrected) : i.words)).map(stem);
    const same = ideas.flatMap((i) => GROUP_OF.get((i.corrected ? split(i.corrected) : i.words).map(stem).join(' ')) || []).flatMap((g) => GROUPS[g].flat()).map(stem);
    const count = (list: string[], m: Entry['modules'][number]) => m.words.map(stem).filter((w) => list.some((q) => w === q || (q.length >= 3 && w.startsWith(q)))).length;
    const best = [...entry.modules].sort((a, b) => count(asked, b) * 10 + count(same, b) - (count(asked, a) * 10 + count(same, a)))[0];
    return best && count(asked, best) + count(same, best) > 0 ? `Module: ${best.title}` : undefined;
  }
  if (places.includes('educator')) return `Taught by ${entry.course.instructorName}`;
  return undefined;
};

export function searchCourses(index: CourseIndex, query: string): CourseSearchResult {
  const everything = () => index.entries.map((e) => ({ course: e.course, score: 0 }));
  if (!clean(query)) return { hits: everything(), closest: false };
  const ideas = readQuery(index, query);
  // Only words such as "courses": show them all.
  if (!ideas.length) return { hits: everything(), closest: false };

  const size = index.entries.length;
  const rare = ideas.map((i) => Math.log(1 + size / Math.max(1, i.found.size)));
  const total = rare.reduce((a, b) => a + b, 0);
  const asked = split(query).join(' ');

  const scored = index.entries.map((entry, n) => {
    let score = 0;
    let has = 0;
    ideas.forEach((idea, k) => {
      const hit = idea.found.get(n);
      if (!hit) return;
      score += hit.quality * WEIGHT[hit.place] * rare[k];
      has += rare[k];
    });
    if (score) {
      if (entry.title === asked) score += 60;
      else if (entry.title.startsWith(asked)) score += 20;
      else if (` ${entry.title}`.includes(` ${asked}`)) score += 12;
      // "Marketing" before a long title that also has the word.
      if (ideas.some((i) => i.found.get(n)?.place === 'title')) score += 4 / Math.max(1, entry.titleWords);
    }
    return { entry, n, score, share: has / total, whole: ideas.every((i) => i.found.has(n)) };
  });
  const order = (a: (typeof scored)[number], b: (typeof scored)[number]) => b.score - a.score || (a.entry.title < b.entry.title ? -1 : 1);

  const whole = scored.filter((s) => s.whole).sort(order);
  const closest = whole.length === 0;
  const shown = closest
    ? scored.filter((s) => s.share >= 0.34).sort(order).slice(0, 12)
    : whole;
  const right = new Map(ideas.flatMap((i) => (i.right || []).map((w, n): [string, string] => [i.words[n], w])));
  const corrected = right.size ? split(query).map((w) => right.get(w) || w).join(' ') : undefined;
  return {
    hits: shown.map((s) => ({ course: s.entry.course, score: s.score, reason: reasonFor(s.entry, ideas, s.n) })),
    closest: closest && shown.length > 0,
    corrected: shown.length ? corrected : undefined,
  };
}

/** Categories whose name begins with a word of the query. */
export function searchCategories(categories: CourseCategory[], query: string): CourseCategory[] {
  const asked = split(query).filter((w) => !EMPTY_WORDS.has(w));
  if (!asked.length) return [];
  return categories.filter((c) => {
    const words = split(c.name || '');
    return asked.every((q) => words.some((w) => w.startsWith(q) || stem(w) === stem(q)));
  });
}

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

let latest: { courses: Course[]; sports: Sport[]; index: CourseIndex } | null = null;
/** The index of these lists. All search bars on a page use the same one. */
export function courseIndexFor(courses: Course[], sports: Sport[] = NO_SPORTS): CourseIndex {
  if (!latest || latest.courses !== courses || latest.sports !== sports) latest = { courses, sports, index: buildCourseIndex(courses, sports) };
  return latest.index;
}
const NO_SPORTS: Sport[] = [];
