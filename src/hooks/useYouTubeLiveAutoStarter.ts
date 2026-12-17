import { useEffect, useRef, useState } from 'react';
import { LiveLectureSession, SportechTalk } from '../types';
import { educationService } from '../services/educationService';
import { sportechTalksService } from '../services/sportechTalksService';
import {
  checkYouTubeLiveStatus,
  emitYouTubeProbeUpdate,
} from '../services/youtubeLiveService';

interface UseYouTubeLiveAutoStarterOptions {
  enabled: boolean;
  userId?: string;
  isAdmin: boolean;
  onAutoStarted?: (session: LiveLectureSession) => void;
  onTalkAutoStarted?: (talk: SportechTalk) => void;
}

/**
 * Background listener that stays active across the entire app while an Admin or Educator
 * is signed in. Whenever a scheduled YouTube lecture OR Sportech Talk has `autoStartOnYouTubeLive` enabled,
 * it polls YouTube (and re-checks immediately on tab return/focus) and flips the session/talk
 * to LIVE inside Sportech the instant YouTube Studio starts broadcasting.
 */
export function useYouTubeLiveAutoStarter({
  enabled,
  userId,
  isAdmin,
  onAutoStarted,
  onTalkAutoStarted,
}: UseYouTubeLiveAutoStarterOptions): LiveLectureSession[] {
  const [listeningSessions, setListeningSessions] = useState<LiveLectureSession[]>([]);
  const [listeningTalks, setListeningTalks] = useState<SportechTalk[]>([]);

  const sessionsRef = useRef<LiveLectureSession[]>([]);
  const talksRef = useRef<SportechTalk[]>([]);
  const inFlightRef = useRef<Set<string>>(new Set());
  const transitionedRef = useRef<Set<string>>(new Set());

  const onAutoStartedRef = useRef(onAutoStarted);
  onAutoStartedRef.current = onAutoStarted;

  const onTalkAutoStartedRef = useRef(onTalkAutoStarted);
  onTalkAutoStartedRef.current = onTalkAutoStarted;

  useEffect(() => {
    if (!enabled || !userId) {
      sessionsRef.current = [];
      talksRef.current = [];
      setListeningSessions([]);
      setListeningTalks([]);
      return;
    }

    const unsubLectures = educationService.subscribeLiveLectureSessions((list) => {
      const armed = list.filter((s) => {
        if (s.status !== 'scheduled' || !s.autoStartOnYouTubeLive) return false;
        if (isAdmin) return true;
        return s.createdBy === userId || s.instructorId === userId;
      });
      const armedIds = new Set(armed.map((s) => s.id));
      for (const id of transitionedRef.current) {
        if (!id.startsWith('talk_') && !armedIds.has(id)) {
          transitionedRef.current.delete(id);
        }
      }
      sessionsRef.current = armed;
      setListeningSessions(armed);
    });

    const unsubTalks = sportechTalksService.subscribeSportechTalks(
      (list) => {
        const armedTalks = list.filter((t) => {
          if (t.status !== 'scheduled' || !t.autoStartOnYouTubeLive) return false;
          if (isAdmin) return true;
          return t.createdBy === userId;
        });
        const armedIds = new Set(armedTalks.map((t) => t.id));
        for (const id of transitionedRef.current) {
          if (id.startsWith('talk_') && !armedIds.has(id)) {
            transitionedRef.current.delete(id);
          }
        }
        talksRef.current = armedTalks;
        setListeningTalks(armedTalks);
      },
      { includeDrafts: true }
    );

    return () => {
      unsubLectures();
      unsubTalks();
    };
  }, [enabled, userId, isAdmin]);

  useEffect(() => {
    if (!enabled || !userId) return;

    const runCheckForSession = async (session: LiveLectureSession) => {
      if (transitionedRef.current.has(session.id) || inFlightRef.current.has(session.id)) {
        return;
      }

      const targetUrl = (session.youtubeChannelUrl || session.streamUrl || '').trim();
      if (!targetUrl) return;

      inFlightRef.current.add(session.id);
      try {
        const result = await checkYouTubeLiveStatus(targetUrl);
        emitYouTubeProbeUpdate(session.id, result);

        if (result.isLiveNow && result.videoId) {
          transitionedRef.current.add(session.id);
          const nowIso = new Date().toISOString();
          const liveUrl = result.liveWatchUrl || `https://youtube.com/live/${result.videoId}`;
          await educationService.updateLiveLectureStatus(session.id, 'live', {
            streamUrl: liveUrl,
            startedAt: nowIso,
            autoStartOnYouTubeLive: false,
            youtubeDetectedVideoId: result.videoId,
          });
          onAutoStartedRef.current?.({
            ...session,
            status: 'live',
            streamUrl: liveUrl,
            startedAt: nowIso,
            autoStartOnYouTubeLive: false,
            youtubeDetectedVideoId: result.videoId,
          });
          return;
        }

        if (
          result.isUpcoming &&
          result.videoId &&
          session.youtubeDetectedVideoId !== result.videoId
        ) {
          const liveUrl = result.liveWatchUrl || `https://youtube.com/live/${result.videoId}`;
          await educationService.updateLiveLectureStatus(session.id, 'scheduled', {
            streamUrl: liveUrl,
            youtubeDetectedVideoId: result.videoId,
          });
        }
      } catch (err) {
        console.warn('YouTube Studio lecture listener check warning:', err);
      } finally {
        inFlightRef.current.delete(session.id);
      }
    };

    const runCheckForTalk = async (talk: SportechTalk) => {
      if (transitionedRef.current.has(talk.id) || inFlightRef.current.has(talk.id)) {
        return;
      }

      const targetUrl = (talk.youtubeChannelUrl || talk.streamUrl || '').trim();
      if (!targetUrl) return;

      inFlightRef.current.add(talk.id);
      try {
        const result = await checkYouTubeLiveStatus(targetUrl);
        emitYouTubeProbeUpdate(talk.id, result);

        if (result.isLiveNow && result.videoId) {
          transitionedRef.current.add(talk.id);
          const nowIso = new Date().toISOString();
          const liveUrl = result.liveWatchUrl || `https://youtube.com/live/${result.videoId}`;
          await sportechTalksService.updateSportechTalkStatus(talk.id, 'live', {
            streamUrl: liveUrl,
            startedAt: nowIso,
            autoStartOnYouTubeLive: false,
            youtubeDetectedVideoId: result.videoId,
            publicationStatus: 'published',
          });
          onTalkAutoStartedRef.current?.({
            ...talk,
            status: 'live',
            streamUrl: liveUrl,
            startedAt: nowIso,
            autoStartOnYouTubeLive: false,
            youtubeDetectedVideoId: result.videoId,
            publicationStatus: 'published',
          });
          return;
        }

        if (
          result.isUpcoming &&
          result.videoId &&
          talk.youtubeDetectedVideoId !== result.videoId
        ) {
          const liveUrl = result.liveWatchUrl || `https://youtube.com/live/${result.videoId}`;
          await sportechTalksService.updateSportechTalkStatus(talk.id, 'scheduled', {
            streamUrl: liveUrl,
            youtubeDetectedVideoId: result.videoId,
          });
        }
      } catch (err) {
        console.warn('YouTube Studio Sportech Talk listener check warning:', err);
      } finally {
        inFlightRef.current.delete(talk.id);
      }
    };

    const pollAll = (targetSessionId?: string) => {
      sessionsRef.current.forEach((session) => {
        if (!targetSessionId || session.id === targetSessionId) {
          void runCheckForSession(session);
        }
      });
      talksRef.current.forEach((talk) => {
        if (!targetSessionId || talk.id === targetSessionId) {
          void runCheckForTalk(talk);
        }
      });
    };

    pollAll();
    const intervalId = window.setInterval(() => pollAll(), 6000);

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        pollAll();
      }
    };

    const handleCustomCheck = (ev: Event) => {
      const customEv = ev as CustomEvent<{ sessionId?: string }>;
      pollAll(customEv.detail?.sessionId);
    };

    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('sportech_yt_check_now', handleCustomCheck);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('sportech_yt_check_now', handleCustomCheck);
    };
  }, [enabled, userId, listeningSessions.length, listeningTalks.length]);

  return listeningSessions;
}
