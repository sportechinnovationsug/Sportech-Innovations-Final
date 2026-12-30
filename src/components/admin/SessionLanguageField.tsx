import React from 'react';
import { SESSION_LANGUAGES, needsCaptions, type SessionLanguage } from '../../services/fitness/fitnessLanguages';
import { fieldLabel, fieldSelect } from './fitnessAdminUi';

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
      <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-blue-200 bg-blue-50 p-3">
        <input type="checkbox" checked={captions} onChange={(e) => onChange({ englishCaptions: e.target.checked })} className="mt-0.5 h-4 w-4 shrink-0 accent-blue-600" />
        <span><span className="block text-xs font-semibold text-slate-900">This video has English captions</span><span className="block text-xs text-slate-500">Add them in YouTube Studio, under Subtitles. The app switches them on by itself.</span></span>
      </label>
    )}
  </div>
);
