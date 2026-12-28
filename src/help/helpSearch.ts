import { faqGroups } from './helpFaqs';
import { HELP_ARTICLES, findTopic, mayRead, type HelpArticle, type HelpBlock } from './helpContent';

/** A short question and answer: from helpFaqs.ts, or written by the Shop administrator in the admin pages. */
export interface ShopFaq { id: string; question: string; answer: string; more?: string }

const SMALL_WORDS = new Set('a an and are at be been but can cannot cant could did do does doesnt dont for from get got had has have how i if in into is it its me my no not of on or our please so that the their them then there they this to too us want was we what when where which who why will with wont would you your'.split(' '));

export const plain = (s: string) =>
  s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

/** Joins forms of one word: orders/order, delivered/deliver, paying/pay. */
const stem = (w: string) => {
  if (w.length > 5 && w.endsWith('ing')) return w.slice(0, -3);
  if (w.length > 4 && w.endsWith('ied')) return `${w.slice(0, -3)}y`;
  if (w.length > 4 && w.endsWith('ies')) return `${w.slice(0, -3)}y`;
  if (w.length > 4 && w.endsWith('ed')) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1);
  return w;
};

/** True when the words differ by at most one letter (added, missing, changed or two swapped). */
export function nearly(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  if (a.length === b.length) {
    return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
  }
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
}

const blockText = (b: HelpBlock): string => {
  if ('p' in b) return b.p;
  if ('h' in b) return b.h;
  if ('note' in b) return b.note;
  if ('steps' in b) return b.steps.join(' ');
  if ('list' in b) return b.list.join(' ');
  if ('table' in b) return [b.table.head, ...b.table.rows].flat().join(' ');
  return '';
};

const words = (s: string) => plain(s).split(' ').filter(Boolean).map(stem);

const index = HELP_ARTICLES.map((article) => ({
  article,
  strong: words(article.title),
  extra: words(`${article.words || ''} ${article.summary} ${findTopic(article.topic)?.title || ''}`),
  body: words(article.body.map(blockText).join(' ')),
}));

const match = (query: string, list: string[]) => {
  if (list.includes(query)) return 1;
  if (query.length >= 3 && list.some((w) => w.startsWith(query))) return 0.8;
  if (query.length >= 5 && list.some((w) => w.length >= 4 && nearly(query, w))) return 0.6;
  return 0;
};

/** Best answers first. Understands small typing mistakes and forgets words such as “how” and “my”. */
export function searchHelp(query: string, faqs: ShopFaq[] = [], showFitness = false): { articles: HelpArticle[]; faqs: ShopFaq[] } {
  const all = plain(query).split(' ').filter(Boolean);
  const useful = all.filter((w) => !SMALL_WORDS.has(w));
  const asked = (useful.length ? useful : all).map(stem);
  if (!asked.length) return { articles: [], faqs: [] };

  const found = index
    .filter(({ article }) => mayRead(article.topic, showFitness))
    .map(({ article, strong, extra, body }) => {
      let score = 0;
      let hits = 0;
      for (const w of asked) {
        const s = Math.max(match(w, strong) * 6, match(w, extra) * 4, match(w, body));
        if (s > 0) hits++;
        score += s;
      }
      return { article, score: score * (hits / asked.length) };
    })
    .filter((r) => r.score >= 1)
    .sort((a, b) => b.score - a.score);
  const best = found[0]?.score || 0;

  return {
    articles: found.filter((r) => r.score >= best * 0.45).slice(0, 8).map((r) => r.article),
    faqs: [...faqs, ...faqGroups(showFitness).flatMap((g) => g.faqs)]
      .map((faq) => {
        const [q, a] = [words(faq.question), words(faq.answer)];
        const scores = asked.map((w) => Math.max(match(w, q) * 3, match(w, a)));
        return { faq, score: scores.every(Boolean) ? scores.reduce((x, y) => x + y, 0) : 0 };
      })
      .filter((r) => r.score > 0)
      .sort((x, y) => y.score - x.score)
      .slice(0, 5)
      .map((r) => r.faq),
  };
}
