import { useSearchCount } from '../../utils/useCounter';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle, ArrowLeft, BookOpen, Briefcase, ChevronRight, Dumbbell, GraduationCap, LifeBuoy, MessageCircleQuestion, Mic, Search,
  ShieldCheck, ShoppingBag, UserRound, Users, Wallet, X,
} from 'lucide-react';
import { useDialogA11y } from '../../hooks/useDialogA11y';
import { shopSiteContentService } from '../../services/shop/shopSiteContent';
import { ShopReturnsText, ShopWarrantyText } from '../shop/ShopPolicyTexts';
import {
  FIRST_TOPIC, HELP_ARTICLES, HELP_TOPICS, POPULAR, findArticle, findTopic, mayRead, readArticle,
  type HelpAction, type HelpArticle, type HelpBlock, type HelpService, type HelpTopicId,
} from '../../help/helpContent';
import { faqGroups } from '../../help/helpFaqs';
import { searchHelp, type ShopFaq } from '../../help/helpSearch';
import { WRITE_BACK_PAGE } from '../../services/helpCaseService';
import { HelpContactForm } from './HelpContactForm';
import { WriteBackForm } from './WriteBackForm';

const TOPIC_ICONS: Record<HelpTopicId, React.ComponentType<{ className?: string }>> = {
  account: UserRound, learning: GraduationCap, shop: ShoppingBag, payments: Wallet, podcast: Mic,
  family: Users, problems: AlertTriangle, safety: ShieldCheck, work: Briefcase, fitness: Dumbbell,
};

const focus = 'focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[#245BFF]';
const card = 'rounded-[20px] border border-[#E2E2DC] bg-white';

/** **Words between stars** are shown bold. */
const Rich: React.FC<{ text: string }> = ({ text }) => (
  <>{text.split('**').map((part, i) => (i % 2 ? <strong key={i} className="font-semibold text-black">{part}</strong> : part))}</>
);

const Block: React.FC<{ block: HelpBlock }> = ({ block }) => {
  if ('h' in block) return <h2 className="pt-2 text-[18px] font-bold text-black">{block.h}</h2>;
  if ('p' in block) return <p><Rich text={block.p} /></p>;
  if ('note' in block) return <p className="rounded-[14px] border-l-4 border-[#245BFF] bg-[#EEF2FF] px-4 py-3 text-black"><Rich text={block.note} /></p>;
  if ('list' in block) return <ul className="list-disc space-y-2 pl-5 marker:text-[#245BFF]">{block.list.map((t) => <li key={t}><Rich text={t} /></li>)}</ul>;
  if ('steps' in block) {
    return (
      <ol className="space-y-3">
        {block.steps.map((t, i) => (
          <li key={t} className="flex gap-3">
            <span aria-hidden="true" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#245BFF] text-[13px] font-bold text-white">{i + 1}</span>
            <span className="pt-0.5"><Rich text={t} /></span>
          </li>
        ))}
      </ol>
    );
  }
  if ('table' in block) {
    return (
      <div className="overflow-x-auto rounded-[14px] border border-[#E2E2DC]">
        <table className="w-full text-left text-[14px]">
          <thead className="bg-[#F7F7F2] text-black"><tr>{block.table.head.map((h) => <th key={h} scope="col" className="px-3.5 py-2.5 font-bold">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-[#EDEDE8]">
            {block.table.rows.map((r) => <tr key={r[0]}>{r.map((c, i) => <td key={i} className={`px-3.5 py-2.5 align-top ${i === 0 ? 'font-semibold text-black' : ''}`}>{c}</td>)}</tr>)}
          </tbody>
        </table>
      </div>
    );
  }
  // A text written in the admin pages replaces the standard Shop rules.
  const own = shopSiteContentService.getSiteContent().help;
  const text = (block.policy === 'returns' ? own.returnsPolicySummary : own.warrantySummary)?.trim();
  if (text) return <p className="whitespace-pre-line">{text}</p>;
  return block.policy === 'returns' ? <ShopReturnsText /> : <ShopWarrantyText />;
};

interface Props {
  /** home, topic-…, faq, faq-…, contact, contact-…, write-back, or the id of an answer. */
  page: string;
  service: HelpService;
  /** False until Fitness opens: its answers do not exist for visitors. */
  showFitness: boolean;
  onGo: (page: string) => void;
  onBack: () => void;
  onClose: () => void;
  onAction: (action: HelpAction) => void;
}

export const HelpCentre: React.FC<Props> = ({ page, service, showFitness, onGo, onBack, onClose, onAction }) => {
  const box = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [query, setQuery] = useState('');
  const [answered, setAnswered] = useState(false);
  const [faqs, setFaqs] = useState<ShopFaq[]>([]);
  useDialogA11y(box, { active: true, onClose });

  useEffect(() => {
    const read = () => setFaqs((shopSiteContentService.getSiteContent().help?.faqs || []).filter((f) => f.isActive !== false && f.question && f.answer));
    read();
    window.addEventListener('sportech_shop_site_content_updated', read);
    shopSiteContentService.syncFromFirestore().then(read).catch(() => {});
    return () => window.removeEventListener('sportech_shop_site_content_updated', read);
  }, []);

  // The page behind stays where it was.
  useEffect(() => {
    const before = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = before; };
  }, []);

  const first = useRef(true);
  useEffect(() => {
    setQuery('');
    setAnswered(false);
    box.current?.scrollTo({ top: 0 });
    if (!first.current) heading.current?.focus({ preventScroll: true });
    first.current = false;
  }, [page]);

  const results = useMemo(() => searchHelp(query, faqs, showFitness), [query, faqs, showFitness]);
  const searching = query.trim().length > 1;
  useSearchCount('help', query, results.articles.length + results.faqs.length);
  const isContact = page === 'contact' || page.startsWith('contact-');
  const groups = faqGroups(showFitness);
  const allowed = <T,>(found: T | undefined, about: HelpTopicId | undefined) => (about && mayRead(about, showFitness) ? found : undefined);
  const foundArticle = isContact ? undefined : findArticle(page);
  const article = allowed(foundArticle && readArticle(foundArticle, showFitness), foundArticle?.topic);
  const foundTopic = page.startsWith('topic-') ? findTopic(page.slice(6)) : undefined;
  const topic = allowed(foundTopic, foundTopic?.id);
  const faqGroup = page === 'faq' ? groups[0] : page.startsWith('faq-') ? groups.find((g) => g.id === page.slice(4)) : undefined;
  const isWriteBack = page === WRITE_BACK_PAGE;
  const isHome = !isContact && !isWriteBack && !article && !topic && !faqGroup;
  const topics = HELP_TOPICS.filter((t) => mayRead(t.id, showFitness)).sort((a, b) => Number(b.id === FIRST_TOPIC[service]) - Number(a.id === FIRST_TOPIC[service]));

  const row = (raw: HelpArticle) => {
    const a = readArticle(raw, showFitness);
    return (
    <li key={a.id}>
      <button type="button" onClick={() => onGo(a.id)} className={`flex min-h-[60px] w-full cursor-pointer items-center gap-3 rounded-[14px] px-3 py-2.5 text-left transition-colors hover:bg-[#F5F5F0] ${focus}`}>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-semibold leading-snug text-black">{a.title}</span>
          <span className="mt-0.5 block text-[13px] leading-snug text-[#5E6168]">{a.summary}</span>
        </span>
        <ChevronRight className="h-[18px] w-[18px] shrink-0 text-[#245BFF]" aria-hidden="true" />
      </button>
    </li>
    );
  };
  const faqList = (list: ShopFaq[]) => list.map((f) => (
    <li key={f.id}>
      <details className="group rounded-[14px] px-3 py-1 hover:bg-[#F5F5F0]">
        <summary className={`flex min-h-[52px] cursor-pointer list-none items-center justify-between gap-3 rounded-[10px] text-[15px] font-semibold text-black ${focus}`}>
          {f.question}<ChevronRight className="h-[18px] w-[18px] shrink-0 text-[#245BFF] transition-transform group-open:rotate-90" aria-hidden="true" />
        </summary>
        <p className="whitespace-pre-line pb-2 text-[15px] leading-relaxed text-[#3A3B40]">{f.answer}</p>
        {f.more && <button type="button" onClick={() => onGo(f.more!)} className={`mb-2 inline-flex min-h-[40px] cursor-pointer items-center gap-1 text-[14px] font-semibold text-[#245BFF] hover:underline ${focus}`}>Read more<ChevronRight className="h-4 w-4" aria-hidden="true" /></button>}
      </details>
    </li>
  ));
  const contactCard = (
    <section className={`${card} flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6`}>
      <div>
        <h2 className="text-[17px] font-bold text-black">Did you not find your answer?</h2>
        <p className="mt-1 text-[14px] text-[#5E6168]">Write to our team. We answer by email.</p>
      </div>
      <button type="button" onClick={() => onGo(article ? `contact-${article.id}` : topic ? `contact-topic-${topic.id}` : faqGroup ? `contact-topic-${faqGroup.topic}` : 'contact')} className="btn-primary min-h-[48px] shrink-0 px-6 text-[15px]">Contact us</button>
    </section>
  );

  const contactAbout = isContact ? page.slice(8) : '';
  const contactTopic = findTopic(contactAbout.replace(/^topic-/, ''))?.id || FIRST_TOPIC[service];
  const title = isContact ? 'Contact us' : isWriteBack ? 'Write back to our team' : article?.title || topic?.title || (faqGroup ? 'Frequently asked questions' : '') || 'How can we help?';

  return (
    <div ref={box} role="dialog" aria-modal="true" aria-label="Help Centre" className="fixed inset-0 z-[100] overflow-y-auto overscroll-contain bg-[#F7F7F2] text-black">
      <header className="sticky top-0 z-10 bg-black text-white">
        <div className="mx-auto flex min-h-[60px] max-w-[980px] items-center gap-2 px-3 pt-[env(safe-area-inset-top)] sm:px-6">
          {!isHome && (
            <button type="button" onClick={onBack} aria-label="Back" className={`flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full hover:bg-[#1C1C1F] ${focus}`}><ArrowLeft className="h-5 w-5" /></button>
          )}
          <button type="button" onClick={() => onGo('home')} className={`flex min-h-[44px] min-w-0 flex-1 cursor-pointer items-center gap-2.5 rounded-[10px] px-1.5 text-left ${focus}`}>
            <LifeBuoy className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span className="font-scoreboard min-w-0 wrap-break-word text-[17px]">Help Centre</span>
          </button>
          <button type="button" onClick={onClose} className={`inline-flex min-h-[44px] shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3.5 text-[14px] font-semibold shadow-[inset_0_0_0_1.5px_#3A3B40] hover:bg-[#1C1C1F] ${focus}`}><X className="h-[18px] w-[18px]" aria-hidden="true" />Close</button>
        </div>
      </header>

      <div className={isHome ? 'bg-black text-white' : ''}>
        <div className={`mx-auto max-w-[980px] px-4 sm:px-6 ${isHome ? 'pb-9 pt-5 sm:pb-12 sm:pt-8' : 'pt-6 sm:pt-8'}`}>
          {!isHome && !searching && article && (
            <button type="button" onClick={() => onGo(`topic-${article.topic}`)} className={`mb-2 inline-flex min-h-[32px] cursor-pointer items-center text-[14px] font-semibold text-[#245BFF] hover:underline ${focus}`}>{findTopic(article.topic)?.title}</button>
          )}
          <h1 ref={heading} tabIndex={-1} data-autofocus className={`outline-none ${isHome ? 'scoreboard-section !text-white' : 'text-[24px] font-bold leading-tight sm:text-[30px]'}`}>{title}</h1>
          {isHome && <p className="mt-2.5 text-[15px] text-[#C9CAC4]">Answers for Education, Podcast, Shop{showFitness ? ', Fitness' : ''} and your account.</p>}
          {!isContact && !isWriteBack && (
            <div className="relative mt-5" role="search">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[#5E6168]" aria-hidden="true" />
              <input type="text" inputMode="search" enterKeyHint="search" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search the Help Centre" placeholder="Search, for example: cancel order" className="block h-[52px] w-full rounded-[14px] border border-[#C9CAC4] bg-white pl-12 pr-12 text-[16px] text-black placeholder:text-[#6B6E75] focus:border-[#245BFF] focus:outline-none focus:ring-[3px] focus:ring-[#245BFF]/40" />
              {query && <button type="button" onClick={() => setQuery('')} aria-label="Clear the search" className={`absolute right-1 top-1 flex h-11 w-11 cursor-pointer items-center justify-center rounded-[10px] text-[#5E6168] hover:text-black ${focus}`}><X className="h-5 w-5" /></button>}
            </div>
          )}
        </div>
      </div>

      <div className="mx-auto max-w-[980px] space-y-5 px-4 pb-[max(3rem,env(safe-area-inset-bottom))] pt-5 sm:space-y-6 sm:px-6 sm:pt-6">
        {searching && !isContact ? (
          <>
            <section className={`${card} p-3 sm:p-4`}>
              <h2 role="status" className="px-3 pb-1 pt-2 text-[14px] font-semibold text-[#5E6168]">
                {results.articles.length + results.faqs.length ? 'Answers that fit your words' : `We found nothing for “${query.trim()}”. Try other words, or write to us.`}
              </h2>
              <ul>{results.articles.map(row)}{faqList(results.faqs)}</ul>
            </section>
            {contactCard}
          </>
        ) : isContact ? (
          <HelpContactForm key={page} showFitness={showFitness} topic={contactTopic} aboutId={contactAbout} />
        ) : isWriteBack ? (
          <WriteBackForm onContact={() => onGo('contact')} />
        ) : article ? (
          <>
            <article className={`${card} space-y-4 p-5 text-[16px] leading-relaxed text-[#3A3B40] sm:p-8`}>
              {article.body.map((b, i) => <Block key={i} block={b} />)}
              {article.actions && (
                <div className="flex flex-col gap-2.5 pt-2 sm:flex-row sm:flex-wrap">
                  {article.actions.map((a, i) => <button key={a.do} type="button" onClick={() => onAction(a.do)} className={`${i === 0 ? 'btn-primary' : 'btn-secondary'} min-h-[48px] px-6 text-[15px]`}>{a.label}</button>)}
                </div>
              )}
            </article>
            <section className={`${card} grid grid-cols-2 items-center gap-3 p-5 sm:flex sm:p-6`} aria-live="polite">
              {answered ? <p className="col-span-2 text-[15px] font-semibold text-black">Good to hear. Thank you.</p> : (
                <>
                  <h2 className="col-span-2 mr-auto text-[16px] font-bold text-black">Did this answer your question?</h2>
                  <button type="button" onClick={() => setAnswered(true)} className="btn-secondary min-h-[44px] px-5 text-[14px]">Yes</button>
                  <button type="button" onClick={() => onGo(`contact-${article.id}`)} className="btn-secondary min-h-[44px] px-5 text-[14px]">No, contact us</button>
                </>
              )}
            </section>
            {Boolean(article.related?.length) && (
              <section className={`${card} p-3 sm:p-4`}>
                <h2 className="px-3 pb-1 pt-2 text-[16px] font-bold">Related answers</h2>
                <ul>{article.related!.map(findArticle).filter((a): a is HelpArticle => Boolean(a)).map(row)}</ul>
              </section>
            )}
          </>
        ) : faqGroup ? (
          <>
            <nav aria-label="Questions by app" className="flex flex-wrap gap-2">
              {groups.map((g) => (
                <button key={g.id} type="button" onClick={() => onGo(`faq-${g.id}`)} aria-current={g.id === faqGroup.id ? 'page' : undefined} className={`min-h-[44px] cursor-pointer rounded-full border px-4 text-[14px] font-semibold transition-colors ${focus} ${g.id === faqGroup.id ? 'border-[#245BFF] bg-[#245BFF] text-white' : 'border-[#C9CAC4] bg-white text-black hover:border-[#245BFF]'}`}>{g.title}</button>
              ))}
            </nav>
            <section className={`${card} p-3 sm:p-4`}>
              <h2 className="px-3 pb-1 pt-2 text-[16px] font-bold">{faqGroup.title}</h2>
              <ul key={faqGroup.id} className="divide-y divide-[#EDEDE8]">{faqList(faqGroup.id === 'shop' ? [...faqs, ...faqGroup.faqs] : faqGroup.faqs)}</ul>
            </section>
            {contactCard}
          </>
        ) : topic ? (
          <>
            <section className={`${card} p-3 sm:p-4`}><ul>{HELP_ARTICLES.filter((a) => a.topic === topic.id).map(row)}</ul></section>
            {topic.id === 'shop' && faqs.length > 0 && (
              <section className={`${card} p-3 sm:p-4`}><h2 className="px-3 pb-1 pt-2 text-[16px] font-bold">More questions about the Shop</h2><ul>{faqList(faqs)}</ul></section>
            )}
            {contactCard}
          </>
        ) : (
          <>
            <section className={`${card} p-3 sm:p-4`}>
              <h2 className="flex items-center gap-2 px-3 pb-1 pt-2 text-[16px] font-bold"><BookOpen className="h-[18px] w-[18px] text-[#245BFF]" aria-hidden="true" />Popular answers</h2>
              <ul className="sm:grid sm:grid-cols-2 sm:gap-x-3">{POPULAR[service].map(findArticle).filter((a): a is HelpArticle => Boolean(a)).map(row)}</ul>
            </section>
            <section className={`${card} p-5 sm:p-6`}>
              <h2 className="flex items-center gap-2 text-[16px] font-bold"><MessageCircleQuestion className="h-[18px] w-[18px] text-[#245BFF]" aria-hidden="true" />Frequently asked questions</h2>
              <p className="mt-1 text-[14px] text-[#5E6168]">Short answers for each app and for the whole platform.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {[...groups].sort((a, b) => Number(b.id === service) - Number(a.id === service)).map((g) => (
                  <button key={g.id} type="button" onClick={() => onGo(`faq-${g.id}`)} className={`min-h-[44px] cursor-pointer rounded-full border border-[#C9CAC4] bg-white px-4 text-[14px] font-semibold text-black transition-colors hover:border-[#245BFF] ${focus}`}>{g.title}</button>
                ))}
              </div>
            </section>
            <section>
              <h2 className="mb-3 text-[18px] font-bold">All topics</h2>
              <ul className="grid grid-cols-1 gap-2.5 min-[420px]:grid-cols-2 sm:gap-3 lg:grid-cols-3">
                {topics.map((t) => {
                  const Icon = TOPIC_ICONS[t.id];
                  return (
                    <li key={t.id}>
                      <button type="button" onClick={() => onGo(`topic-${t.id}`)} className={`${card} flex h-full min-h-[76px] w-full cursor-pointer items-center gap-3 p-4 text-left transition-colors hover:border-[#245BFF] ${focus}`}>
                        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] bg-[#EEF2FF] text-[#245BFF]"><Icon className="h-5 w-5" /></span>
                        <span className="min-w-0"><span className="block text-[15px] font-bold leading-snug">{t.title}</span><span className="mt-0.5 block text-[13px] leading-snug text-[#5E6168]">{t.hint}</span></span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
            {contactCard}
          </>
        )}
      </div>
    </div>
  );
};

export default HelpCentre;
