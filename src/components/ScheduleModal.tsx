import React, { useEffect, useState } from 'react';
import { X, Calendar, Clock, MapPin, ArrowRight, Radio, Users, Film } from 'lucide-react';
import { educationService } from '../services/educationService';
import { LiveLectureSession } from '../types';
import { useAuth } from '../context/AuthContext';
import { LiveLectureClassroomModal } from './live/LiveLectureClassroomModal';
import { formatCountdownUntil, formatScheduledDateTime } from '../utils/streamEmbed';

interface ScheduleModalProps {
  isOpen: boolean;
  onClose: () => void;
  setCurrentView: (view: string) => void;
  openAuthModal?: () => void;
}

export const ScheduleModal: React.FC<ScheduleModalProps> = ({
  isOpen,
  onClose,
  setCurrentView,
  openAuthModal,
}) => {
  const { user, profile, isAdmin, isEducator } = useAuth();
  const [liveSessions, setLiveSessions] = useState<LiveLectureSession[]>([]);
  const [activeLiveSession, setActiveLiveSession] = useState<LiveLectureSession | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const unsub = educationService.subscribeLiveLectureSessions((list) => {
      setLiveSessions(list.filter((s) => s.status !== 'cancelled'));
    });
    return () => unsub();
  }, [isOpen]);

  if (!isOpen) return null;

  const events: Array<{
    id: string;
    title: string;
    date: string;
    time: string;
    location: string;
    category: string;
    badgeClass: string;
    description: string;
  }> = [];

  const handleJoinClick = (session: LiveLectureSession) => {
    if (!user) {
      onClose();
      if (openAuthModal) openAuthModal();
      return;
    }
    setActiveLiveSession(session);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in">
      <div className="bg-white border border-slate-200 rounded-2xl sm:rounded-3xl max-w-2xl w-full shadow-2xl overflow-hidden flex flex-col max-h-[calc(100dvh-1.25rem)] sm:max-h-[90dvh]">
        {/* Header */}
        <div className="p-4 sm:p-6 border-b border-slate-100 flex items-center justify-between gap-2 bg-slate-50">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-xs shrink-0">
              <Calendar className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold text-slate-900 font-['Space_Grotesk'] leading-snug">
                Sportech Academic Schedule &amp; Live Lectures
              </h3>
              <p className="text-xs text-slate-500">
                Real-time scheduled live lectures, intakes, masterclasses, and assessment windows.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded-xl transition-colors cursor-pointer shrink-0"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-6">
          {/* Scheduled & Live Streaming Lectures */}
          {liveSessions.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-red-600 flex items-center gap-1.5">
                  <Radio className="w-4 h-4" />
                  <span>Scheduled &amp; Live Streaming Lectures ({liveSessions.length})</span>
                </h4>
              </div>

              <div className="space-y-2.5">
                {liveSessions.map((session) => (
                  <div
                    key={session.id}
                    className={`p-3.5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      session.status === 'live' ? 'bg-red-50/70 border-red-300' : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        {session.status === 'live' ? (
                          <span className="px-2 py-0.5 rounded bg-red-600 text-white text-[10px] font-black uppercase tracking-wider flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping" />
                            <span>LIVE NOW</span>
                          </span>
                        ) : session.status === 'scheduled' && session.autoStartOnYouTubeLive ? (
                          <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-black uppercase flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-red-600 animate-ping" />
                            <span>STARTING SOON</span>
                          </span>
                        ) : session.status === 'scheduled' ? (
                          <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-800 text-[10px] font-bold uppercase">
                            {formatCountdownUntil(session.scheduledStart)}
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded bg-slate-200 text-slate-700 text-[10px] font-bold uppercase">
                            Ended
                          </span>
                        )}
                        <span className="text-[11px] font-semibold text-blue-700 truncate">
                          {session.courseTitle}
                          {session.lessonTitle ? ` • ${session.lessonTitle}` : ''}
                          {session.topicTitle ? ` • ${session.topicTitle}` : ''}
                        </span>
                      </div>
                      <div className="text-sm font-bold text-slate-900 font-['Space_Grotesk'] truncate">
                        {session.title}
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                        <span className="flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          <span>{formatScheduledDateTime(session.scheduledStart)}</span>
                        </span>
                        <span className="flex items-center gap-1">
                          <Users className="w-3 h-3" />
                          <span>{session.instructorName}</span>
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleJoinClick(session)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 shrink-0 cursor-pointer ${
                        session.status === 'live'
                          ? 'bg-red-600 hover:bg-red-700 text-white'
                          : 'bg-blue-600 hover:bg-blue-700 text-white'
                      }`}
                    >
                      {session.status === 'ended' ? (
                        <Film className="w-3.5 h-3.5" />
                      ) : (
                        <Radio className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {!user
                          ? 'Sign In to Join'
                          : session.status === 'live'
                          ? 'Join Live'
                          : session.status === 'scheduled'
                          ? 'Classroom'
                          : 'Replay'}
                      </span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Institutional Academic Calendar Events */}
          {events.length > 0 ? (
            <div className="space-y-4 divide-y divide-slate-100">
              {events.map((ev) => (
                <div key={ev.id} className="pt-4 first:pt-0 space-y-2">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <span className={`px-2.5 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider border ${ev.badgeClass}`}>
                      {ev.category}
                    </span>
                    <span className="text-[11px] font-semibold text-slate-600 flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                      <span>{ev.date}</span>
                    </span>
                  </div>

                  <h4 className="text-sm font-bold text-slate-900 font-['Space_Grotesk']">
                    {ev.title}
                  </h4>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {ev.description}
                  </p>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500 pt-1">
                    <span className="flex items-center gap-1">
                      <Clock className="w-3 h-3 text-slate-400 shrink-0" />
                      <span>{ev.time}</span>
                    </span>
                    <span className="flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                      <span>{ev.location}</span>
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ) : liveSessions.length === 0 ? (
            <div className="p-8 rounded-2xl bg-slate-50 border border-dashed border-slate-200 text-center space-y-2">
              <Calendar className="w-7 h-7 text-slate-400 mx-auto" />
              <p className="text-sm font-bold text-slate-800">No Live Lectures Scheduled Yet</p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Scheduled live lectures and broadcasts created by Educators or Administrators will appear here automatically.
              </p>
            </div>
          ) : null}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-100 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-slate-500">Live Academic Schedule</span>
          <button
            onClick={() => {
              onClose();
              setCurrentView('courses');
            }}
            className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
          >
            <span>Browse Courses</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* In-App Live Classroom Modal launched directly from Schedule */}
      <LiveLectureClassroomModal
        isOpen={Boolean(activeLiveSession)}
        session={activeLiveSession}
        currentUser={
          user
            ? {
                uid: user.uid,
                displayName: profile?.displayName || user.displayName || user.email?.split('@')[0] || 'Sportech Member',
                email: user.email || undefined,
                role: isAdmin ? 'admin' : isEducator ? 'educator' : 'learner',
              }
            : null
        }
        onClose={() => setActiveLiveSession(null)}
      />
    </div>
  );
};
