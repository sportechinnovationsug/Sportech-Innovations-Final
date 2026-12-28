/** Sportech Fitness, piece F13: the language a session is made in. The screens themselves are in English. */
export const SESSION_LANGUAGES = { en: 'English', lg: 'Luganda', sw: 'Swahili' } as const;
export type SessionLanguage = keyof typeof SESSION_LANGUAGES;

export const toLanguage = (value: unknown): SessionLanguage => (value === 'lg' || value === 'sw' ? value : 'en');

/** Videos in Luganda and Swahili have English captions; without them they cannot be shown. */
export const needsCaptions = (language: SessionLanguage) => language !== 'en';
export const captionsProblem = (e: { language: SessionLanguage; englishCaptions: boolean; isShown: boolean }) =>
  e.isShown && needsCaptions(e.language) && !e.englishCaptions
    ? `A video in ${SESSION_LANGUAGES[e.language]} needs English captions before it can be shown. Add them on YouTube, then tick the box. You can also save it as hidden.`
    : '';

/** For a person: "Luganda, English captions". */
export const languageText = (language: SessionLanguage) => `${SESSION_LANGUAGES[language]}${needsCaptions(language) ? ', English captions' : ''}`;

