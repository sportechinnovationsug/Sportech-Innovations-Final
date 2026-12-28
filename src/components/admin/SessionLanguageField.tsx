import React from 'react';
import { SESSION_LANGUAGES, needsCaptions, type SessionLanguage } from '../../services/fitness/fitnessLanguages';
import { fieldLabel, fieldSelect } from '../common/formStyles';

/** The language of a video, and for Luganda and Swahili the confirmation that it has English captions. */
export const SessionLanguageField: React.FC<{ id: string; language: SessionLanguage; captions?: boolean; onChange: (part: { language?: SessionLanguage; englishCaptions?: boolean }) => void }> = ({ id, language, captions, onChange }) => (
  <div className="space-y-3">
    <div>
      <label htmlFor={id} className={fieldLabel}>{captions === undefined ? 'Language of the session' : 'Language in the video'}</label>
      <select id={id} value={language} onChange={(e) => onChange({ language: e.target.value as SessionLanguage })} className={fieldSelect()}>
        {Object.entries(SESSION_LANGUAGES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      </select>
    </div>
    {captions !== undefined && needsCaptions(language) && (
      <label className="flex min-h-[44px] cursor-pointer items-start gap-3 rounded-[12px] bg-[#EEF2FF] p-3">
        <input type="checkbox" checked={captions} onChange={(e) => onChange({ englishCaptions: e.target.checked })} className="mt-0.5 h-5 w-5 shrink-0 accent-[#245BFF]" />
        <span><span className="block text-[15px] font-semibold text-black">This video has English captions</span><span className="block text-[14px] text-[#5E6168]">Add them in YouTube Studio, under Subtitles. The app switches them on by itself.</span></span>
      </label>
    )}
  </div>
);
