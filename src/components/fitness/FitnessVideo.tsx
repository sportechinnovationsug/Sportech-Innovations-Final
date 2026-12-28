import React, { useEffect, useState } from 'react';
import { Play } from 'lucide-react';
import { useFitnessLanguage } from './FitnessLanguage';

export const exercisePicture = (picture: string | null, youtubeId: string | null) =>
  picture || (youtubeId ? `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg` : '');

/** An exercise video. Shows the picture first; YouTube loads only after pressing play (saves data). */
export const FitnessVideo: React.FC<{ youtubeId: string; picture?: string | null; name: string }> = ({ youtubeId, picture = null, name }) => {
  const [playing, setPlaying] = useState(false);
  const { lang, say } = useFitnessLanguage();
  // With Luganda or Swahili, the English captions of the video are switched on, when it has them.
  const captions = lang === 'en' ? '' : '&cc_load_policy=1&cc_lang_pref=en';
  useEffect(() => setPlaying(false), [youtubeId]);
  return (
    <div className="relative aspect-video w-full overflow-hidden rounded-[14px] bg-black">
      {playing ? (
        <iframe
          src={`https://www.youtube-nocookie.com/embed/${youtubeId}?autoplay=1&playsinline=1&rel=0${captions}`}
          title={say('Video: {name}', { name })}
          allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
          className="absolute inset-0 h-full w-full border-0"
        />
      ) : (
        <button type="button" onClick={() => setPlaying(true)} aria-label={say('Play video: {name}', { name })} className="group absolute inset-0 cursor-pointer focus-visible:outline-3 focus-visible:outline-offset-[-3px] focus-visible:outline-[#245BFF]">
          <img src={exercisePicture(picture, youtubeId)} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-full w-full object-cover" />
          <span className="absolute inset-0 m-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#245BFF] text-white shadow-lg transition-transform group-hover:scale-105"><Play className="ml-1 h-7 w-7" aria-hidden="true" /></span>
        </button>
      )}
    </div>
  );
};
