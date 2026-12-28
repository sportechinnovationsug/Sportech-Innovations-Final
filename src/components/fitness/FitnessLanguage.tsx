import React, { createContext, useContext, useMemo, useState } from 'react';
import { Languages } from 'lucide-react';
import { FITNESS_LANGUAGES, keepLanguage, keptLanguage, sayEnglish, sayIn, type FitnessLang, type Say, type Vars } from '../../services/fitness/fitnessTexts';

interface LanguageValue {
  lang: FitnessLang;
  setLang: (lang: FitnessLang) => void;
  /** The text in the chosen language, for labels and places where only plain text fits. */
  say: Say;
}
const Language = createContext<LanguageValue>({ lang: 'en', setLang: () => undefined, say: sayEnglish });
export const useFitnessLanguage = () => useContext(Language);

/** Sportech Fitness, piece F13a. Outside it (in the admin panel) everything stays English. */
export const FitnessLanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLang] = useState(keptLanguage);
  const value = useMemo<LanguageValue>(() => ({ lang, setLang: (l) => { keepLanguage(l); setLang(l); }, say: sayIn(lang) }), [lang]);
  return <Language.Provider value={value}>{children}</Language.Provider>;
};

type TextProps = { k: string; v?: Vars; of?: never } | { k?: never; v?: never; of: (say: Say) => string };

/** A text in the chosen language, with the English in small letters under it. `of` builds a text from parts. */
export const T: React.FC<TextProps> = (props) => {
  const { lang, say } = useFitnessLanguage();
  const make = (s: Say) => (props.of ? props.of(s) : s(props.k, props.v));
  const english = make(sayEnglish);
  if (lang === 'en') return <>{english}</>;
  const own = make(say);
  if (own === english) return <span lang="en">{english}</span>;
  return (
    <span lang={lang} className="inline-block min-w-0 max-w-full">
      {own}
      <span lang="en" className="block text-[clamp(11px,0.7em,15px)] font-medium normal-case leading-snug">{english}</span>
    </span>
  );
};

/** For the choices of a list, which can hold only one line. */
export const useTwo = () => {
  const { say } = useFitnessLanguage();
  return (english: string, vars?: Vars) => {
    const own = say(english, vars);
    const plain = sayEnglish(english, vars);
    return own === plain ? plain : `${own} (${plain})`;
  };
};

/** The choice between English, Luganda and Swahili. */
export const FitnessLanguageChoice: React.FC = () => {
  const { lang, setLang, say } = useFitnessLanguage();
  return (
    <div className="flex items-center gap-2.5">
      <Languages className="h-5 w-5 shrink-0 text-[#245BFF]" aria-hidden="true" />
      <div role="group" aria-label={say('Language')} className="flex min-w-0 flex-1 gap-1 rounded-full border border-[#C9CAC4] bg-white p-1 sm:flex-none">
        {(Object.keys(FITNESS_LANGUAGES) as FitnessLang[]).map((l) => (
          <button key={l} type="button" lang={l} aria-pressed={lang === l} onClick={() => setLang(l)} className={`min-h-[44px] flex-1 cursor-pointer rounded-full px-3 text-[14px] font-semibold focus-visible:outline-3 focus-visible:outline-[#245BFF] sm:px-6 ${lang === l ? 'bg-black text-white' : 'text-black hover:bg-[#EEF2FF]'}`}>{FITNESS_LANGUAGES[l]}</button>
        ))}
      </div>
    </div>
  );
};

/** What is needed, for example "Simple equipment: rope". */
export const NeedsText: React.FC<{ equipment: string; note: string }> = ({ equipment, note }) => <T of={(say) => `${say(equipment)}${note ? `: ${note}` : ''}`} />;

/** For example "4 weeks, 12 training days". */
export const sizeText = (weeks: number, days: number) => (
  <T of={(say) => `${say(weeks === 1 ? '{n} week' : '{n} weeks', { n: weeks })}, ${say(days === 1 ? '{n} training day' : '{n} training days', { n: days }).toLowerCase()}`} />
);
