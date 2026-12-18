import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Mic,
  Play,
  Clock,
  Film,
  UserCheck,
  Building2,
  Plus,
  Calendar,
  Youtube,
  Image as ImageIcon,
  ArrowUpRight,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Trash2,
  ExternalLink,
  ArrowRight,
  ArrowLeft,
  GraduationCap,
  LayoutGrid,
  LogOut,
  Lock,
  Mail,
  MailCheck,
  MapPin,
  RefreshCw,
  ShieldCheck,
  UserPlus,
  CheckCircle2,
  Radio,
  Headphones,
  Smartphone,
  Compass,
  ChevronDown,
  HelpCircle,
  Trophy,
  Cpu,
  Globe,
  Home,
  Layers,
  LifeBuoy,
  ShoppingBag,
  X,
} from 'lucide-react';
import {
  PodcastCategory,
  PodcastFormatType,
  PodcastLanguage,
  ServiceId,
  ShowcaseActionButton,
  SportechPodcastPageContent,
  SportechTalk,
  SportechTalkShowcaseItem,
  TalkTopicDomain,
} from '../types';
import { sportechTalksService } from '../services/sportechTalksService';
import { educationService } from '../services/educationService';
import { useAuth } from '../context/AuthContext';
import { sanitizeMailtoHref, sanitizeSafeHref } from '../utils/safeHelpers';
import {
  DEFAULT_PODCAST_PAGE_CONTENT,
  getCachedSiteContent,
  mergePodcastContent,
  resolveInnovationsImage,
  subscribeToSiteContentChanges,
} from '../utils/siteContent';
import { PageHeroBanner } from '../components/common/PageHeroBanner';
import {
  ALL_PODCAST_FORMAT_OPTIONS,
  PODCAST_AUDIO_FORMAT_OPTIONS,
  PODCAST_CATEGORY_OPTIONS,
  PODCAST_LANGUAGES,
  PODCAST_SPORT_OPTIONS,
  PODCAST_TECH_TOPIC_OPTIONS,
  PODCAST_VIDEO_FORMAT_OPTIONS,
  formatEpisodeNumberTag,
  getPodcastCategoryLabel,
  getPodcastFormatLabel,
  getShowcaseContentFormatLabel,
  getTalkDomainFullLabel,
  getTalkDomainLabel,
  getTalkStatusLabel,
  getTalkTargetAppLabel,
  inferShowcaseContentFormat,
  inferShowcaseMediaKind,
  inferTalkCategory,
  inferTalkFormat,
  inferTalkLanguage,
  inferTalkMediaKind,
  inferTalkSportTopic,
  isVerticalPodcastFormat,
  resolveTalkVisualImage,
} from '../utils/talkHelpers';
import {
  formatCountdownUntil,
  formatScheduledDateTime,
  resolveExternalStreamSource,
} from '../utils/streamEmbed';
import { SportechTalkPlayerModal } from '../components/talks/SportechTalkPlayerModal';
import { TalkShowcaseLightboxModal } from '../components/talks/TalkShowcaseLightboxModal';
import {
  TalkShowcaseOverlayEditorModal,
  getShowcaseButtonClassName,
} from '../components/talks/TalkShowcaseOverlayEditorModal';
import { ConfirmDialogModal } from '../components/ConfirmDialogModal';
import { SportechPodcastLogo } from '../components/SportechPodcastLogo';
import { SportechInnovationsLogo } from '../components/SportechInnovationsLogo';
import { ShareButton } from '../components/common/ShareButton';
import {
  buildPodcastClipSharePayload,
  buildPodcastEpisodeSharePayload,
  buildPodcastPortalSharePayload,
  buildPodcastPortalShareUrl,
  SharePayload,
} from '../utils/shareHelpers';
import { SocialLinks } from '../components/SocialLinks';
import { FooterNewsletterSignup, FooterLegalBar } from '../components/common/FooterPrimitives';
import { LegalPolicyModal, LegalPolicyTab } from '../components/modals/LegalPolicyModal';

interface SportechTalksPageProps {
  activePlatform?: ServiceId | null;
  onBackToInnovations?: () => void;
  onEnterEducation?: () => void;
  onEnterShop?: () => void;
  onOpenTalkStudio?: () => void;
  onOpenAdminConsole?: () => void;
  onOpenAuthModal?: (mode?: 'signin' | 'signup', role?: 'learner' | 'educator' | 'admin') => void;
  onOpenDashboard?: () => void;
  onOpenEnquiryModal?: () => void;
  onOpenDocsModal?: () => void;
  initialTalkId?: string | null;
  initialShowcaseId?: string | null;
}

export const SportechTalksPage: React.FC<SportechTalksPageProps> = ({
  onBackToInnovations,
  onEnterEducation,
  onEnterShop,
  onOpenTalkStudio,
  onOpenAdminConsole,
  onOpenAuthModal,
  onOpenDashboard,
  onOpenEnquiryModal,
  onOpenDocsModal,
  initialTalkId,
  initialShowcaseId,
}) => {
  const {
    user,
    profile,
    isAdmin,
    isSuperAdmin,
    isEducator,
    requiresEmailVerification,
    isRegisteredForApp,
    registerForApp,
    checkEmailVerification,
    resendVerificationEmail,
    logout,
  } = useAuth();
  const isStaff = isAdmin || isEducator;
  const hasPodcastRegistration =
    isStaff || (Boolean(user) && isRegisteredForApp('code-academy', 'sportech-podcast'));
  const hasPodcastAccess =
    isStaff || (Boolean(user) && !requiresEmailVerification && hasPodcastRegistration);
  const isRegisteredForEducation = Boolean(
    user &&
      !requiresEmailVerification &&
      (isSuperAdmin ||
        (isAdmin &&
          (!profile?.assignedPlatforms?.length ||
            profile.assignedPlatforms.includes('all') ||
            profile.assignedPlatforms.includes('sportech-education'))) ||
        (['code-academy', 'athlete-education', 'coach-education', 'referees-academy'] as ServiceId[]).some(
          (sid) => isRegisteredForApp(sid, 'sportech-education')
        ))
  );
  const canJumpToEducation = Boolean(hasPodcastAccess && isRegisteredForEducation);

  const [checkingVerify, setCheckingVerify] = useState(false);
  const [resendingVerify, setResendingVerify] = useState(false);
  const [activatingPodcast, setActivatingPodcast] = useState(false);
  const [gateFeedback, setGateFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const [content, setContent] = useState<SportechPodcastPageContent>(
    () => getCachedSiteContent().podcast || DEFAULT_PODCAST_PAGE_CONTENT
  );
  const [talks, setTalks] = useState<SportechTalk[]>([]);
  const [showcaseItems, setShowcaseItems] = useState<SportechTalkShowcaseItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [streamMode, setStreamMode] = useState<'all' | 'video' | 'audio'>('all');
  const [podcastFormatFilter, setPodcastFormatFilter] = useState<'all' | PodcastFormatType>('all');
  const [selectedLanguage, setSelectedLanguage] = useState<'all' | PodcastLanguage>('all');
  const [selectedCategory, setSelectedCategory] = useState<'all' | PodcastCategory>('all');
  const [selectedSportTopic, setSelectedSportTopic] = useState<string>('all');
  const [groupBy, setGroupBy] = useState<'category' | 'language' | 'sport' | 'none'>('category');
  const [registeredSportNames, setRegisteredSportNames] = useState<string[]>(PODCAST_SPORT_OPTIONS);

  const [activeTalk, setActiveTalk] = useState<SportechTalk | null>(null);
  const [activeShowcase, setActiveShowcase] = useState<SportechTalkShowcaseItem | null>(null);
  const [editingOverlayItem, setEditingOverlayItem] = useState<SportechTalkShowcaseItem | null>(null);
  const [deleteShowcaseTarget, setDeleteShowcaseTarget] = useState<SportechTalkShowcaseItem | null>(null);
  const [deletingShowcase, setDeletingShowcase] = useState(false);

  // Hero 3-second auto-advancing showcase slider state
  const [heroSlideIndex, setHeroSlideIndex] = useState(0);

  // Sportech Education-style Top Header Navigation State
  type PodcastExploreHeadingKey =
    | 'categories'
    | 'languages'
    | 'topics'
    | 'formats'
    | 'platform'
    | 'studio';

  const [exploreOpen, setExploreOpen] = useState(false);
  const [activeExploreHeading, setActiveExploreHeading] =
    useState<PodcastExploreHeadingKey | null>(null);
  const [activeExploreHeadingTop, setActiveExploreHeadingTop] = useState<number>(0);
  const [mobileExpandedHeading, setMobileExpandedHeading] =
    useState<PodcastExploreHeadingKey | null>(null);
  const [helpDropdownOpen, setHelpDropdownOpen] = useState(false);
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [legalModalOpen, setLegalModalOpen] = useState(false);
  const [legalTab, setLegalTab] = useState<LegalPolicyTab>('privacy');
  const openPolicy = (tab: LegalPolicyTab) => {
    setLegalTab(tab);
    setLegalModalOpen(true);
  };

  const exploreTriggerRef = useRef<HTMLButtonElement>(null);
  const exploreDesktopPanelRef = useRef<HTMLDivElement>(null);
  const exploreMobilePanelRef = useRef<HTMLDivElement>(null);
  const helpMenuRef = useRef<HTMLDivElement>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);

  const closeAllHeaderMenus = () => {
    setExploreOpen(false);
    setActiveExploreHeading(null);
    setActiveExploreHeadingTop(0);
    setMobileExpandedHeading(null);
    setHelpDropdownOpen(false);
    setUserDropdownOpen(false);
  };

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (helpMenuRef.current && !helpMenuRef.current.contains(target)) {
        setHelpDropdownOpen(false);
      }
      if (userMenuRef.current && !userMenuRef.current.contains(target)) {
        setUserDropdownOpen(false);
      }
      const inExploreTrigger = exploreTriggerRef.current?.contains(target);
      const inExploreDesktop = exploreDesktopPanelRef.current?.contains(target);
      const inExploreMobile = exploreMobilePanelRef.current?.contains(target);
      if (!inExploreTrigger && !inExploreDesktop && !inExploreMobile) {
        setExploreOpen(false);
        setActiveExploreHeading(null);
        setMobileExpandedHeading(null);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeAllHeaderMenus();
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const navigatePodcastDirectoryFromMenu = (applyFilter: () => void) => {
    applyFilter();
    closeAllHeaderMenus();
    if (!hasPodcastAccess) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setTimeout(() => {
      const el = document.getElementById('sportech-talks-directory');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 60);
  };

  const handleSelectStreamMode = (mode: 'all' | 'video' | 'audio') => {
    setStreamMode(mode);
    if (
      podcastFormatFilter !== 'all' &&
      mode !== 'all' &&
      ((mode === 'video' && podcastFormatFilter.startsWith('audio_')) ||
        (mode === 'audio' && !podcastFormatFilter.startsWith('audio_')))
    ) {
      setPodcastFormatFilter('all');
    }
  };

  useEffect(() => {
    void educationService.getSports().then((remoteSports) => {
      const merged = Array.from(
        new Set([...PODCAST_SPORT_OPTIONS, ...remoteSports.map((s) => s.name.trim()).filter(Boolean)])
      );
      setRegisteredSportNames(merged);
    });
    const unsubLocal = subscribeToSiteContentChanges((all) => {
      if (all.podcast) setContent(mergePodcastContent(all.podcast));
    });
    const unsubCloud = educationService.subscribeAllSitePagesContent((all) => {
      if (all.podcast) setContent(mergePodcastContent(all.podcast));
    });
    return () => {
      unsubLocal();
      unsubCloud();
    };
  }, []);

  useEffect(() => {
    setGateFeedback(null);
    if (!hasPodcastAccess) {
      setTalks([]);
      setShowcaseItems([]);
      setActiveTalk(null);
      setActiveShowcase(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    const unsubTalks = sportechTalksService.subscribeSportechTalks(
      (list) => {
        setTalks(list);
        setLoading(false);
      },
      { includeDrafts: isStaff }
    );
    const unsubShowcase = sportechTalksService.subscribeTalkShowcaseItems(
      (items) => {
        setShowcaseItems(items);
      },
      { includeDrafts: isStaff }
    );
    return () => {
      unsubTalks();
      unsubShowcase();
    };
  }, [hasPodcastAccess, isStaff]);

  const consumedDeepLinkRef = useRef<string | null>(null);
  useEffect(() => {
    if (!hasPodcastAccess) return;
    const key = initialTalkId
      ? `talk:${initialTalkId}`
      : initialShowcaseId
      ? `showcase:${initialShowcaseId}`
      : null;
    if (!key || consumedDeepLinkRef.current === key) return;

    if (initialTalkId && talks.length > 0) {
      const matched = talks.find((t) => t.id === initialTalkId);
      if (matched) {
        consumedDeepLinkRef.current = key;
        setActiveTalk(matched);
      }
    } else if (initialShowcaseId && showcaseItems.length > 0) {
      const matched = showcaseItems.find((s) => s.id === initialShowcaseId);
      if (matched) {
        consumedDeepLinkRef.current = key;
        setActiveShowcase(matched);
      }
    }
  }, [hasPodcastAccess, initialTalkId, initialShowcaseId, talks, showcaseItems]);

  const { sportFilterList, techFilterList } = useMemo(() => {
    const sportsSet = new Set<string>(registeredSportNames);
    const techSet = new Set<string>(PODCAST_TECH_TOPIC_OPTIONS);
    const ingest = (cat: PodcastCategory, topic?: string) => {
      const clean = (topic || '').trim();
      if (!clean) return;
      if (cat === 'tech') techSet.add(clean);
      else sportsSet.add(clean);
    };
    talks.forEach((t) => ingest(inferTalkCategory(t), t.sportTopic));
    showcaseItems.forEach((s) => ingest(inferTalkCategory(s), s.sportTopic));
    return {
      sportFilterList: Array.from(sportsSet),
      techFilterList: Array.from(techSet),
    };
  }, [talks, showcaseItems, registeredSportNames]);

  const matchesClassification = (item: {
    language?: PodcastLanguage;
    podcastCategory?: PodcastCategory;
    sportTopic?: string;
    domain?: TalkTopicDomain;
  }): boolean => {
    if (selectedLanguage !== 'all' && inferTalkLanguage(item) !== selectedLanguage) return false;
    if (selectedCategory !== 'all' && inferTalkCategory(item) !== selectedCategory) return false;
    if (selectedSportTopic !== 'all') {
      const itemTopic = inferTalkSportTopic(item).toLowerCase();
      if (itemTopic !== selectedSportTopic.toLowerCase()) return false;
    }
    return true;
  };

  const handleCategoryDropdownChange = (nextCat: 'all' | PodcastCategory) => {
    setSelectedCategory(nextCat);
    if (nextCat === 'tech' && selectedSportTopic !== 'all' && !techFilterList.includes(selectedSportTopic)) {
      setSelectedSportTopic('all');
    } else if (
      (nextCat === 'sports' || nextCat === 'sports_tech') &&
      selectedSportTopic !== 'all' &&
      !sportFilterList.includes(selectedSportTopic)
    ) {
      setSelectedSportTopic('all');
    }
  };

  const baseFilteredTalks = useMemo(() => {
    return talks.filter((talk) => {
      if (!isStaff && talk.publicationStatus !== 'published') return false;
      if (!matchesClassification(talk)) return false;
      return true;
    });
  }, [talks, isStaff, selectedLanguage, selectedCategory, selectedSportTopic]);

  const directoryVideoCount = useMemo(
    () => baseFilteredTalks.filter((t) => inferTalkMediaKind(t) === 'video').length,
    [baseFilteredTalks]
  );

  const directoryAudioCount = useMemo(
    () => baseFilteredTalks.filter((t) => inferTalkMediaKind(t) === 'audio').length,
    [baseFilteredTalks]
  );

  const visibleTalks = useMemo(() => {
    return baseFilteredTalks.filter((talk) => {
      const kind = inferTalkMediaKind(talk);
      if (streamMode !== 'all' && kind !== streamMode) return false;
      if (podcastFormatFilter !== 'all' && inferTalkFormat(talk) !== podcastFormatFilter) return false;
      return true;
    });
  }, [baseFilteredTalks, streamMode, podcastFormatFilter]);

  const groupedTalkSections = useMemo<
    Array<{
      key: string;
      title: string;
      description: string;
      categoryId?: PodcastCategory;
      items: SportechTalk[];
    }>
  >(() => {
    if (groupBy === 'none' || visibleTalks.length === 0) return [];

    if (groupBy === 'language') {
      return PODCAST_LANGUAGES.map((lang) => {
        const items = visibleTalks.filter((t) => inferTalkLanguage(t) === lang);
        return {
          key: `lang_${lang}`,
          title: `${lang} Podcasts`,
          description: `Studio video and audio episodes recorded or presented in ${lang}.`,
          items,
        };
      }).filter((sec) => sec.items.length > 0);
    }

    if (groupBy === 'sport') {
      const bucket = new Map<string, SportechTalk[]>();
      visibleTalks.forEach((t) => {
        const topic = inferTalkSportTopic(t) || 'General Sportech Sessions';
        const existing = bucket.get(topic) || [];
        existing.push(t);
        bucket.set(topic, existing);
      });
      return Array.from(bucket.entries())
        .sort(([a], [b]) => {
          if (a === 'General Sportech Sessions') return 1;
          if (b === 'General Sportech Sessions') return -1;
          return a.localeCompare(b);
        })
        .map(([topic, items]) => ({
          key: `sport_${topic}`,
          title: topic,
          description: `${items.length} ${items.length === 1 ? 'session' : 'sessions'} focused on ${topic}.`,
          items,
        }));
    }

    // Default: Group by Category ('tech' | 'sports' | 'sports_tech')
    return PODCAST_CATEGORY_OPTIONS.map((cat) => {
      const items = visibleTalks.filter((t) => inferTalkCategory(t) === cat.id);
      return {
        key: `cat_${cat.id}`,
        title: cat.label,
        description: cat.description,
        categoryId: cat.id,
        items,
      };
    }).filter((sec) => sec.items.length > 0);
  }, [visibleTalks, groupBy]);

  const videoTalksPool = useMemo(
    () =>
      talks.filter((talk) => {
        if (!isStaff && talk.publicationStatus !== 'published') return false;
        if (!matchesClassification(talk)) return false;
        return inferTalkMediaKind(talk) === 'video';
      }),
    [talks, isStaff, selectedLanguage, selectedCategory, selectedSportTopic]
  );

  const audioTalksPool = useMemo(
    () =>
      talks.filter((talk) => {
        if (!isStaff && talk.publicationStatus !== 'published') return false;
        if (!matchesClassification(talk)) return false;
        return inferTalkMediaKind(talk) === 'audio';
      }),
    [talks, isStaff, selectedLanguage, selectedCategory, selectedSportTopic]
  );

  // Combined Showcase Media: Widescreen Highlights, Vertical Shorts/Reels, and Audio Soundbites
  const allHighlightItems = useMemo(() => {
    const uploaded = showcaseItems.filter((item) => {
      if (item.kind !== 'video_highlight') return false;
      if (!isStaff && item.publicationStatus !== 'published') return false;
      if (!matchesClassification(item)) return false;
      return true;
    });

    const talkAttachedHighlights: SportechTalkShowcaseItem[] = talks
      .filter((talk) => {
        if (!talk.highlightVideoUrl?.trim()) return false;
        if (!isStaff && talk.publicationStatus !== 'published') return false;
        if (!matchesClassification(talk)) return false;
        return !uploaded.some((u) => u.linkedTalkId === talk.id);
      })
      .map((talk) => {
        const isShortUrl = /youtube\.com\/shorts\//i.test(talk.highlightVideoUrl || '');
        return {
          id: `talk_hl_${talk.id}`,
          kind: 'video_highlight',
          mediaKind: 'video',
          contentFormat: isShortUrl ? 'short' : 'highlight',
          title: talk.title,
          caption: talk.topicTheme,
          domain: talk.domain,
          language: talk.language,
          podcastCategory: talk.podcastCategory,
          sportTopic: talk.sportTopic,
          targetApps: talk.targetApps,
          speakerName: talk.speakerName,
          speakerRole: talk.speakerRole,
          imageUrl: talk.thumbnailUrl,
          videoUrl: talk.highlightVideoUrl,
          durationLabel: talk.durationMinutes ? `${talk.durationMinutes} min talk` : 'Highlight',
          aspectOrientation: isShortUrl ? 'portrait' : 'landscape',
          linkedTalkId: talk.id,
          featured: Boolean(talk.featured),
          displayOrder: 500,
          publicationStatus: talk.publicationStatus,
          createdBy: talk.createdBy,
          createdAt: talk.createdAt,
        };
      });

    return [...uploaded, ...talkAttachedHighlights];
  }, [
    showcaseItems,
    talks,
    isStaff,
    selectedLanguage,
    selectedCategory,
    selectedSportTopic,
  ]);

  const verticalShortsAndReels = useMemo(() => {
    const showcaseShorts = allHighlightItems.filter((item) => {
      if (inferShowcaseMediaKind(item) !== 'video') return false;
      const fmt = inferShowcaseContentFormat(item);
      return isVerticalPodcastFormat(fmt, item.aspectOrientation, item.videoUrl);
    });

    const talkShorts: SportechTalkShowcaseItem[] = videoTalksPool
      .filter((talk) => {
        const fmt = inferTalkFormat(talk);
        if (fmt !== 'short' && fmt !== 'reel') return false;
        return !showcaseShorts.some((s) => s.linkedTalkId === talk.id);
      })
      .map((talk) => {
        const fmt = inferTalkFormat(talk);
        const contentFmt = fmt === 'reel' ? 'reel' : 'short';
        return {
          id: `talk_short_${talk.id}`,
          kind: 'video_highlight',
          mediaKind: 'video',
          contentFormat: contentFmt,
          title: talk.title,
          caption: talk.description || talk.topicTheme,
          badgeText: contentFmt === 'reel' ? 'REEL' : '9:16 SHORT',
          showBadge: true,
          domain: talk.domain,
          language: talk.language,
          podcastCategory: talk.podcastCategory,
          sportTopic: talk.sportTopic,
          targetApps: talk.targetApps,
          speakerName: talk.speakerName,
          speakerRole: talk.speakerRole,
          imageUrl: talk.thumbnailUrl,
          videoUrl: talk.recordingUrl || talk.streamUrl || talk.highlightVideoUrl,
          durationLabel: talk.durationMinutes ? `${talk.durationMinutes} min` : contentFmt === 'reel' ? 'Reel' : 'Short',
          aspectOrientation: 'portrait',
          linkedTalkId: talk.id,
          featured: Boolean(talk.featured),
          displayOrder: 400,
          publicationStatus: talk.publicationStatus,
          createdBy: talk.createdBy,
          createdAt: talk.createdAt,
        };
      });

    return [...showcaseShorts, ...talkShorts];
  }, [allHighlightItems, videoTalksPool]);

  const videoHighlights = useMemo(
    () =>
      allHighlightItems.filter((item) => {
        if (inferShowcaseMediaKind(item) !== 'video') return false;
        const fmt = inferShowcaseContentFormat(item);
        return !isVerticalPodcastFormat(fmt, item.aspectOrientation, item.videoUrl);
      }),
    [allHighlightItems]
  );

  const audioSoundbites = useMemo(
    () => allHighlightItems.filter((item) => inferShowcaseMediaKind(item) === 'audio'),
    [allHighlightItems]
  );

  // Fallback playable previews if no dedicated highlights are uploaded yet, so the visual reel stays alive
  const fallbackPlayableTalks = useMemo(() => {
    if (videoHighlights.length > 0 || verticalShortsAndReels.length > 0) return [];
    return videoTalksPool
      .filter((t) => Boolean((t.recordingUrl || t.streamUrl || '').trim()))
      .slice(0, 3);
  }, [videoHighlights.length, verticalShortsAndReels.length, videoTalksPool]);

  // Upcoming Talk Posters uploaded in Admin + Scheduled Live Talks
  const upcomingPosters = useMemo(() => {
    return showcaseItems.filter((item) => {
      if (item.kind !== 'upcoming_poster') return false;
      if (!isStaff && item.publicationStatus !== 'published') return false;
      if (!matchesClassification(item)) return false;
      return true;
    });
  }, [showcaseItems, isStaff, selectedLanguage, selectedCategory, selectedSportTopic]);

  const scheduledTalks = useMemo(
    () =>
      talks.filter((t) => {
        if (t.status !== 'scheduled') return false;
        if (!isStaff && t.publicationStatus !== 'published') return false;
        if (!matchesClassification(t)) return false;
        if (streamMode !== 'all' && inferTalkMediaKind(t) !== streamMode) return false;
        return true;
      }),
    [
      talks,
      isStaff,
      selectedLanguage,
      selectedCategory,
      selectedSportTopic,
      streamMode,
    ]
  );

  interface HeroSlide {
    id: string;
    slideKind: 'live_talk' | 'video_highlight' | 'audio_episode' | 'upcoming_poster' | 'scheduled_talk' | 'studio_default';
    badgeText: string;
    showBadge: boolean;
    isLive?: boolean;
    isAutoLive?: boolean;
    isAudio?: boolean;
    isPosterFit: boolean;
    metaLine: string;
    title: string;
    subtitle: string;
    showOverlayText: boolean;
    actionButtons: ShowcaseActionButton[];
    imageUrl: string;
    inlineVideoSrc?: string;
    talkRef?: SportechTalk;
    showcaseRef?: SportechTalkShowcaseItem;
  }

  const heroSlides = useMemo<HeroSlide[]>(() => {
    const slides: HeroSlide[] = [];
    const seenIds = new Set<string>();

    // 1. Live & Auto-Live Video Broadcasts
    if (streamMode !== 'audio') {
      talks
        .filter(
          (t) =>
            t.publicationStatus === 'published' &&
            inferTalkMediaKind(t) === 'video' &&
            (t.status === 'live' || (t.status === 'scheduled' && t.autoStartOnYouTubeLive))
        )
        .forEach((talk) => {
          const key = `talk_${talk.id}`;
          if (seenIds.has(key)) return;
          seenIds.add(key);
          slides.push({
            id: key,
            slideKind: 'live_talk',
            badgeText: talk.status === 'live' ? 'LIVE ON YOUTUBE' : 'AUTO-LIVE STAGE READY',
            showBadge: true,
            isLive: talk.status === 'live',
            isAutoLive: Boolean(talk.autoStartOnYouTubeLive && talk.status !== 'live'),
            isPosterFit: false,
            metaLine: `${getTalkDomainFullLabel(talk.domain)} · ${getPodcastFormatLabel(inferTalkFormat(talk), true)} · ${talk.speakerName}`,
            title: talk.title,
            subtitle: talk.topicTheme || talk.description || 'Join the live broadcast stage.',
            showOverlayText: true,
            actionButtons: [],
            imageUrl: resolveTalkVisualImage(
              talk.thumbnailUrl,
              talk.streamUrl || talk.recordingUrl,
              talk.domain
            ),
            talkRef: talk,
          });
        });

      // 2. Video Highlights, Shorts & Reels
      [...videoHighlights, ...verticalShortsAndReels].slice(0, 6).forEach((item) => {
        const key = `hl_${item.id}`;
        if (seenIds.has(key)) return;
        seenIds.add(key);
        const fmt = inferShowcaseContentFormat(item);
        const parts = [
          getShowcaseContentFormatLabel(fmt),
          getTalkDomainFullLabel(item.domain),
          item.durationLabel,
          item.speakerName,
        ].filter(Boolean);
        const resolvedVid = item.videoUrl
          ? resolveExternalStreamSource(item.videoUrl, { autoplay: false, muted: true })
          : null;
        slides.push({
          id: key,
          slideKind: 'video_highlight',
          badgeText: item.badgeText?.trim() || getShowcaseContentFormatLabel(fmt).toUpperCase(),
          showBadge: item.showBadge !== false,
          isPosterFit: item.aspectOrientation === 'portrait' || item.aspectOrientation === 'square' || fmt === 'short' || fmt === 'reel',
          metaLine: item.eyebrowText?.trim() || parts.join(' · '),
          title: item.title,
          subtitle: item.caption || '',
          showOverlayText: item.showOverlayText !== false,
          actionButtons: Array.isArray(item.actionButtons) ? item.actionButtons : [],
          imageUrl: resolveTalkVisualImage(item.imageUrl, item.videoUrl, item.domain),
          inlineVideoSrc: resolvedVid?.kind === 'video' ? resolvedVid.src : undefined,
          showcaseRef: item,
        });
      });
    }

    // 3. Featured Audio Podcasts & Audio Soundbites
    if (streamMode !== 'video') {
      audioSoundbites.slice(0, 3).forEach((bite) => {
        const key = `audio_bite_${bite.id}`;
        if (seenIds.has(key)) return;
        seenIds.add(key);
        const parts = [
          'Audio Soundbite',
          getTalkDomainFullLabel(bite.domain),
          bite.durationLabel,
          bite.speakerName,
        ].filter(Boolean);
        slides.push({
          id: key,
          slideKind: 'audio_episode',
          badgeText: bite.badgeText?.trim() || 'AUDIO SOUNDBITE',
          showBadge: bite.showBadge !== false,
          isAudio: true,
          isPosterFit: true,
          metaLine: bite.eyebrowText?.trim() || parts.join(' · '),
          title: bite.title,
          subtitle: bite.caption || '',
          showOverlayText: bite.showOverlayText !== false,
          actionButtons: Array.isArray(bite.actionButtons) ? bite.actionButtons : [],
          imageUrl: resolveTalkVisualImage(bite.imageUrl, undefined, bite.domain),
          showcaseRef: bite,
        });
      });

      audioTalksPool.slice(0, 4).forEach((talk) => {
        const key = `audio_talk_${talk.id}`;
        if (seenIds.has(key)) return;
        seenIds.add(key);
        const epTag = formatEpisodeNumberTag(talk);
        slides.push({
          id: key,
          slideKind: 'audio_episode',
          badgeText: `${getPodcastFormatLabel(inferTalkFormat(talk), true).toUpperCase()}`,
          showBadge: true,
          isAudio: true,
          isPosterFit: false,
          metaLine: [epTag, getTalkDomainFullLabel(talk.domain), talk.speakerName].filter(Boolean).join(' · '),
          title: talk.title,
          subtitle: talk.topicTheme || talk.description || 'Stream full studio audio podcast.',
          showOverlayText: true,
          actionButtons: [],
          imageUrl: resolveTalkVisualImage(talk.thumbnailUrl, undefined, talk.domain),
          talkRef: talk,
        });
      });
    }

    // 4. All Uploaded Upcoming Talk Posters & Flyers
    if (streamMode !== 'audio') {
      upcomingPosters.forEach((poster) => {
        const key = `poster_${poster.id}`;
        if (seenIds.has(key)) return;
        seenIds.add(key);
        const parts = [getTalkDomainFullLabel(poster.domain), poster.eventDateLabel, poster.speakerName].filter(
          Boolean
        );
        slides.push({
          id: key,
          slideKind: 'upcoming_poster',
          badgeText: poster.badgeText?.trim() || 'UPCOMING EPISODE POSTER',
          showBadge: poster.showBadge !== false,
          isPosterFit: true,
          metaLine: poster.eyebrowText?.trim() || parts.join(' · '),
          title: poster.title,
          subtitle: poster.caption || '',
          showOverlayText: poster.showOverlayText !== false,
          actionButtons: Array.isArray(poster.actionButtons) ? poster.actionButtons : [],
          imageUrl: resolveTalkVisualImage(poster.imageUrl, undefined, poster.domain),
          showcaseRef: poster,
        });
      });
    }

    // 5. Upcoming Scheduled Talks (without redundant linked poster)
    scheduledTalks.forEach((talk) => {
      if (upcomingPosters.some((p) => p.linkedTalkId === talk.id)) return;
      const key = `sched_${talk.id}`;
      if (seenIds.has(key)) return;
      seenIds.add(key);
      const isAudio = inferTalkMediaKind(talk) === 'audio';
      slides.push({
        id: key,
        slideKind: 'scheduled_talk',
        badgeText: isAudio ? 'UPCOMING AUDIO PREMIERE' : 'UPCOMING LIVE TALK',
        showBadge: true,
        isAudio,
        isPosterFit: false,
        metaLine: `${getTalkDomainFullLabel(talk.domain)}${
          talk.scheduledStart ? ` · ${formatScheduledDateTime(talk.scheduledStart)}` : ''
        } · ${talk.speakerName}`,
        title: talk.title,
        subtitle: talk.topicTheme || talk.description || 'Reserve your seat in the waiting stage.',
        showOverlayText: true,
        actionButtons: [],
        imageUrl: resolveTalkVisualImage(talk.thumbnailUrl, talk.streamUrl, talk.domain),
        talkRef: talk,
      });
    });

    // 6. Fallback Studio Frame when empty
    if (slides.length === 0) {
      const firstPlayable = visibleTalks[0];
      slides.push({
        id: 'studio_default',
        slideKind: firstPlayable ? 'scheduled_talk' : 'studio_default',
        badgeText: streamMode === 'audio' ? 'SPORTECH AUDIO STUDIO' : 'SPORTECH STUDIO STAGE',
        showBadge: true,
        isAudio: streamMode === 'audio',
        isPosterFit: false,
        metaLine: firstPlayable
          ? `${getTalkDomainFullLabel(firstPlayable.domain)} · ${firstPlayable.speakerName}`
          : 'Video Podcasts · Shorts & Reels · Audio Podcasts',
        title:
          firstPlayable?.title ||
          (streamMode === 'audio'
            ? 'Studio Audio Podcasts & Soundbites Across Sportech'
            : 'Video Podcasts, 9:16 Shorts & Audio Briefings Across Sportech'),
        subtitle:
          firstPlayable?.topicTheme ||
          'Choose Video Podcasts for visual broadcasts and reels, or Audio Podcasts for studio listening.',
        showOverlayText: true,
        actionButtons: [],
        imageUrl: firstPlayable
          ? resolveTalkVisualImage(
              firstPlayable.thumbnailUrl,
              firstPlayable.recordingUrl || firstPlayable.streamUrl,
              firstPlayable.domain
            )
          : '',
        talkRef: firstPlayable,
      });
    }

    return slides;
  }, [
    talks,
    streamMode,
    videoHighlights,
    verticalShortsAndReels,
    audioSoundbites,
    audioTalksPool,
    upcomingPosters,
    scheduledTalks,
    visibleTalks,
  ]);

  // Keep slide index strictly in bounds when filter updates
  useEffect(() => {
    if (heroSlideIndex >= heroSlides.length) {
      setHeroSlideIndex(0);
    }
  }, [heroSlideIndex, heroSlides.length]);

  // Auto-advance highlight & poster slides every 3 seconds
  useEffect(() => {
    if (
      heroSlides.length <= 1 ||
      Boolean(activeTalk) ||
      Boolean(activeShowcase) ||
      Boolean(editingOverlayItem) ||
      Boolean(deleteShowcaseTarget)
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      setHeroSlideIndex((prev) => (prev + 1) % heroSlides.length);
    }, 3000);
    return () => window.clearInterval(timer);
  }, [
    heroSlides.length,
    activeTalk,
    activeShowcase,
    editingOverlayItem,
    deleteShowcaseTarget,
  ]);

  const safeSlideIndex = heroSlideIndex % Math.max(1, heroSlides.length);
  const currentHeroSlide = heroSlides[safeSlideIndex] || heroSlides[0];

  const liveCount = talks.filter((t) => t.publicationStatus === 'published' && t.status === 'live').length;
  const videoCount = talks.filter(
    (t) => t.publicationStatus === 'published' && inferTalkMediaKind(t) === 'video'
  ).length;
  const audioCount = talks.filter(
    (t) => t.publicationStatus === 'published' && inferTalkMediaKind(t) === 'audio'
  ).length;
  const recordedCount = talks.filter(
    (t) => t.publicationStatus === 'published' && (t.status === 'recorded' || t.status === 'ended')
  ).length;

  const openGuardedTalk = (talk: SportechTalk) => {
    if (!hasPodcastAccess) {
      onOpenAuthModal?.(user ? 'signin' : 'signup');
      return;
    }
    setActiveTalk(talk);
  };

  const openGuardedShowcase = (item: SportechTalkShowcaseItem) => {
    if (!hasPodcastAccess) {
      onOpenAuthModal?.(user ? 'signin' : 'signup');
      return;
    }
    setActiveShowcase(item);
  };

  const handleOpenSlide = (slide?: HeroSlide) => {
    if (!hasPodcastAccess) {
      onOpenAuthModal?.(user ? 'signin' : 'signup');
      return;
    }
    const target = slide || currentHeroSlide;
    if (!target) return;
    if (target.showcaseRef) {
      openGuardedShowcase(target.showcaseRef);
      return;
    }
    if (target.talkRef) {
      openGuardedTalk(target.talkRef);
      return;
    }
    if (visibleTalks[0]) {
      openGuardedTalk(visibleTalks[0]);
    }
  };

  const handlePrevHeroSlide = (e: React.MouseEvent) => {
    e.stopPropagation();
    setHeroSlideIndex((prev) => (prev - 1 + heroSlides.length) % heroSlides.length);
  };

  const handleNextHeroSlide = (e: React.MouseEvent) => {
    e.stopPropagation();
    setHeroSlideIndex((prev) => (prev + 1) % heroSlides.length);
  };

  const scrollToCatalogue = () => {
    const el = document.getElementById('sportech-talks-directory');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleConfirmDeleteShowcase = async () => {
    if (!deleteShowcaseTarget) return;
    setDeletingShowcase(true);
    try {
      await sportechTalksService.deleteTalkShowcaseItem(deleteShowcaseTarget.id);
      if (activeShowcase?.id === deleteShowcaseTarget.id) setActiveShowcase(null);
      if (editingOverlayItem?.id === deleteShowcaseTarget.id) setEditingOverlayItem(null);
      setDeleteShowcaseTarget(null);
    } catch (err) {
      console.error('Failed to delete showcase item:', err);
    } finally {
      setDeletingShowcase(false);
    }
  };

  const buildShowcaseSharePayload = (item: SportechTalkShowcaseItem): SharePayload => {
    const linked = item.linkedTalkId ? talks.find((t) => t.id === item.linkedTalkId) : undefined;
    if (linked) {
      return buildPodcastEpisodeSharePayload(linked);
    }
    const fmt = inferShowcaseContentFormat(item);
    const kindLabel = getShowcaseContentFormatLabel(fmt);
    const isRealShowcase = !item.id.startsWith('talk_hl_') && !item.id.startsWith('talk_short_');
    return buildPodcastClipSharePayload({
      id: item.id,
      title: item.title,
      kindLabel,
      speakerName: item.speakerName,
      domainLabel: getTalkDomainLabel(item.domain),
      description: item.caption || item.eyebrowText,
      imageUrl: resolveTalkVisualImage(item.imageUrl, item.videoUrl, item.domain),
      url: isRealShowcase
        ? buildPodcastPortalShareUrl(undefined, item.id)
        : buildPodcastPortalShareUrl(),
    });
  };

  const portalSharePayload: SharePayload = buildPodcastPortalSharePayload({
    subtitle: content.subtitle,
    imageUrl: talks[0]?.thumbnailUrl,
  });

  const renderShowcaseActionButton = (
    btn: ShowcaseActionButton,
    showcaseItem?: SportechTalkShowcaseItem
  ) => {
    const cls = `${getShowcaseButtonClassName(
      btn.variant
    )} px-3 py-1.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0`;

    if (btn.actionType === 'external_link' && sanitizeSafeHref(btn.url)) {
      return (
        <a
          key={btn.id}
          href={sanitizeSafeHref(btn.url)}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          className={cls}
        >
          <span>{btn.label}</span>
          <ExternalLink className="w-3 h-3" />
        </a>
      );
    }

    return (
      <button
        key={btn.id}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          if (btn.actionType === 'open_linked_talk') {
            const linked =
              showcaseItem?.linkedTalkId
                ? talks.find((t) => t.id === showcaseItem.linkedTalkId)
                : undefined;
            if (linked) {
              setActiveTalk(linked);
            } else if (showcaseItem) {
              setActiveShowcase(showcaseItem);
            }
          } else if (btn.actionType === 'scroll_directory') {
            scrollToCatalogue();
          } else if (showcaseItem) {
            setActiveShowcase(showcaseItem);
          }
        }}
        className={cls}
      >
        <span>{btn.label}</span>
        <ArrowRight className="w-3 h-3" />
      </button>
    );
  };

  return (
    <div className="min-h-screen bg-[#faf8f5] text-slate-900 flex flex-col justify-between overflow-x-clip">
      {/* FLOATING MILKY-WHITE ROUNDED NAV BAR — INSET FROM EDGES OVER HERO */}
      <div className="sticky top-0 z-50 h-0 w-full max-w-full overflow-visible pointer-events-none">
        <div className="w-full px-2 min-[380px]:px-3 sm:px-5 lg:px-10 pt-2 sm:pt-3 lg:pt-3.5">
          <header className="pointer-events-auto relative z-50 mx-auto max-w-[1440px] rounded-full bg-[#faf8f5]/92 backdrop-blur-xl border border-white/85 shadow-[0_12px_32px_-10px_rgba(15,23,42,0.24)] px-2.5 min-[380px]:px-3.5 sm:px-5 lg:px-7">
            <div className="h-[46px] sm:h-[54px] lg:h-[58px] 3xl:h-[62px] flex items-center justify-between gap-1 min-[390px]:gap-1.5 sm:gap-2.5 lg:gap-4 2xl:gap-6 3xl:gap-8 min-w-0">
            {/* Left Zone: Top-Left Sportech Innovations Logo + Vertical Divider + Explore Menu Trigger */}
            <div className="flex items-center gap-2.5 min-[390px]:gap-3 sm:gap-4 lg:gap-5 shrink min-w-0">
              <div className="shrink-0 flex items-center">
                <SportechInnovationsLogo
                  variant="light"
                  size="nav"
                  format="rectangular"
                  showBorder={false}
                  onClick={() => {
                    closeAllHeaderMenus();
                    if (onBackToInnovations) {
                      onBackToInnovations();
                    } else {
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }
                  }}
                  ariaLabel="Sportech Innovations Home"
                />
              </div>

              <span className="hidden xl:inline-block h-5 sm:h-6 w-px bg-stone-200 shrink-0" aria-hidden="true" />

              {/* Organized Top Explore Mega-Menu Trigger */}
              <button
                ref={exploreTriggerRef}
                type="button"
                onClick={() => {
                  setHelpDropdownOpen(false);
                  setUserDropdownOpen(false);
                  setExploreOpen((prev) => {
                    const next = !prev;
                    setActiveExploreHeading(null);
                    setMobileExpandedHeading(null);
                    return next;
                  });
                }}
                aria-expanded={exploreOpen}
                aria-haspopup="true"
                aria-label="Explore"
                className={`ml-0.5 sm:ml-1.5 lg:ml-2 w-7 h-7 min-[390px]:w-7.5 min-[390px]:h-7.5 justify-center sm:w-auto sm:h-auto sm:justify-start sm:px-4.5 lg:px-5 sm:py-1.5 lg:py-2 rounded-full text-[11px] min-[390px]:text-xs sm:text-[13px] font-bold flex items-center gap-1 min-[390px]:gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  exploreOpen
                    ? 'bg-[#245BFF] text-white shadow-sm'
                    : 'bg-[#EEF2FF] hover:bg-[#245BFF] text-[#245BFF] hover:text-white border border-blue-200/80'
                }`}
              >
                <Compass className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                {/* Phones show the compass only, so the top bar fits without overlapping */}
                <span className="hidden sm:inline">Explore</span>
                <ChevronDown
                  className={`hidden sm:block w-3 h-3 sm:w-3.5 sm:h-3.5 transition-transform duration-200 shrink-0 ${
                    exploreOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>
            </div>

            {/* Right Zone: Share + Quick Utilities + Help Desk + Auth/Account (Matches Sportech Education) */}
            <div className="flex items-center gap-1 min-[390px]:gap-1.5 sm:gap-2 lg:gap-2.5 shrink-0">
              <ShareButton
                payload={portalSharePayload}
                variant="outline"
                size="sm"
                pillOnMobile
                className="sm:rounded-full"
                title="Share Sportech Podcast"
              />

              {onOpenEnquiryModal && (
                <button
                  type="button"
                  onClick={() => {
                    closeAllHeaderMenus();
                    onOpenEnquiryModal();
                  }}
                  className="hidden md:inline-flex items-center gap-1.5 px-3 lg:px-3.5 py-1.5 lg:py-2 rounded-full text-xs lg:text-[13px] font-semibold text-slate-700 hover:text-[#245BFF] hover:bg-blue-50 border border-stone-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  title="Send Podcast Guest, Host or Studio Enquiry"
                >
                  <Mail className="w-3.5 h-3.5 text-slate-500" />
                  <span className="hidden lg:inline">Enquire</span>
                </button>
              )}

              {/* Podcast Help & Portal Switch Dropdown (Matches Sportech Education Help Desk) */}
              <div ref={helpMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setExploreOpen(false);
                    setUserDropdownOpen(false);
                    setHelpDropdownOpen((prev) => !prev);
                  }}
                  aria-expanded={helpDropdownOpen}
                  className="w-7 h-7 min-[390px]:w-7.5 min-[390px]:h-7.5 sm:w-auto sm:h-auto sm:px-3 lg:px-3.5 sm:py-1.5 lg:py-2 rounded-full border border-stone-200 text-slate-700 hover:border-blue-300 hover:bg-blue-50/50 text-xs lg:text-[13px] font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <HelpCircle className="w-3.5 h-3.5 text-[#245BFF]" />
                  <span className="hidden lg:inline">Help Desk</span>
                  <ChevronDown
                    className={`hidden sm:block w-3.5 h-3.5 text-slate-400 transition-transform ${
                      helpDropdownOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {helpDropdownOpen && (
                  <div className="absolute right-0 mt-2 w-[min(92vw,19rem)] max-h-[75dvh] overflow-y-auto bg-white border border-stone-200 rounded-2xl shadow-2xl p-2.5 z-50 text-slate-800 space-y-1">
                    <div className="px-3 py-2 border-b border-stone-100 flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <LifeBuoy className="w-4 h-4 text-[#245BFF]" />
                        <span className="text-xs font-bold text-slate-900 font-['Space_Grotesk']">
                          Podcast Studio Desk
                        </span>
                      </div>
                      <span className="text-[11px] font-semibold text-violet-700">
                        Listener &amp; Host Support
                      </span>
                    </div>

                    <div className="pt-1 space-y-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          closeAllHeaderMenus();
                          scrollToCatalogue();
                        }}
                        className="w-full text-left px-3 py-2 text-xs font-medium text-slate-700 hover:bg-blue-50 hover:text-[#245BFF] rounded-xl flex items-center gap-2.5 cursor-pointer transition-colors"
                      >
                        <Mic className="w-4 h-4 text-[#245BFF] shrink-0" />
                        <div>
                          <div className="font-semibold leading-tight">Browse Podcast Directory</div>
                          <div className="text-[10px] text-slate-500">
                            Filter by Language, Track &amp; Sport
                          </div>
                        </div>
                      </button>

                      {onOpenEnquiryModal && (
                        <button
                          type="button"
                          onClick={() => {
                            closeAllHeaderMenus();
                            onOpenEnquiryModal();
                          }}
                          className="w-full text-left px-3 py-2 text-xs font-medium text-slate-700 hover:bg-blue-50 hover:text-[#245BFF] rounded-xl flex items-center gap-2.5 cursor-pointer transition-colors"
                        >
                          <Mail className="w-4 h-4 text-purple-600 shrink-0" />
                          <div>
                            <div className="font-semibold leading-tight">Guest &amp; Studio Enquiry</div>
                            <div className="text-[10px] text-slate-500">
                              Pitch an episode or contact our hosts
                            </div>
                          </div>
                        </button>
                      )}

                      {onOpenDocsModal && (
                        <button
                          type="button"
                          onClick={() => {
                            closeAllHeaderMenus();
                            onOpenDocsModal();
                          }}
                          className="w-full text-left px-3 py-2 text-xs font-medium text-slate-700 hover:bg-blue-50 hover:text-[#245BFF] rounded-xl flex items-center gap-2.5 cursor-pointer transition-colors"
                        >
                          <Layers className="w-4 h-4 text-[#245BFF] shrink-0" />
                          <div>
                            <div className="font-semibold leading-tight">Platform Documentation</div>
                            <div className="text-[10px] text-slate-500">
                              Streaming, formats &amp; portal guide
                            </div>
                          </div>
                        </button>
                      )}

                      {((canJumpToEducation && onEnterEducation) || onEnterShop || onBackToInnovations) && (
                        <div className="pt-1.5 border-t border-stone-100 space-y-0.5">
                          {canJumpToEducation && onEnterEducation && (
                            <button
                              type="button"
                              onClick={() => {
                                closeAllHeaderMenus();
                                onEnterEducation();
                              }}
                              className="w-full text-left px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-[#245BFF] rounded-xl flex items-center gap-2 cursor-pointer transition-colors"
                            >
                              <GraduationCap className="w-3.5 h-3.5 text-[#245BFF]" />
                              <span>Sportech Education Gateway</span>
                            </button>
                          )}
                          {onEnterShop && (
                            <button
                              type="button"
                              onClick={() => {
                                closeAllHeaderMenus();
                                onEnterShop();
                              }}
                              className="w-full text-left px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-[#245BFF] rounded-xl flex items-center gap-2 cursor-pointer transition-colors"
                            >
                              <ShoppingBag className="w-3.5 h-3.5 text-[#245BFF]" />
                              <span>Sportech Shop</span>
                            </button>
                          )}
                          {onBackToInnovations && (
                            <button
                              type="button"
                              onClick={() => {
                                closeAllHeaderMenus();
                                onBackToInnovations();
                              }}
                              className="w-full text-left px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-[#245BFF] rounded-xl flex items-center gap-2 cursor-pointer transition-colors"
                            >
                              <Building2 className="w-3.5 h-3.5 text-slate-600" />
                              <span>Sportech Innovations</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {isStaff && onOpenTalkStudio && (
                <button
                  type="button"
                  onClick={() => {
                    closeAllHeaderMenus();
                    onOpenTalkStudio();
                  }}
                  className="hidden md:inline-flex items-center gap-1.5 px-3 lg:px-3.5 py-1.5 lg:py-2 rounded-full bg-violet-600 hover:bg-violet-700 text-white text-xs lg:text-[13px] font-bold shadow-xs transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Mic className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden xl:inline">Podcast Studio</span>
                  <span className="xl:hidden">Studio</span>
                </button>
              )}

              {/* Get started OR Authenticated Account Dropdown (Matches Sportech Education) */}
              {!user ? (
                onOpenAuthModal && (
                  <button
                    type="button"
                    onClick={() => {
                      closeAllHeaderMenus();
                      onOpenAuthModal('signup');
                    }}
                    className="px-2.5 min-[390px]:px-3 sm:px-3.5 lg:px-4 py-1.5 lg:py-2 rounded-full bg-slate-950 hover:bg-[#245BFF] text-white font-bold text-[11px] min-[390px]:text-xs sm:text-[13px] flex items-center gap-1 sm:gap-1.5 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                  >
                    <UserPlus className="hidden sm:block w-3.5 h-3.5 shrink-0" />
                    {/* Short label on phones so the top bar fits */}
                    <span className="hidden sm:inline">Get started</span>
                    <span className="sm:hidden">Join</span>
                  </button>
                )
              ) : (
                <div ref={userMenuRef} className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      setExploreOpen(false);
                      setHelpDropdownOpen(false);
                      setUserDropdownOpen((prev) => !prev);
                    }}
                    aria-expanded={userDropdownOpen}
                    className="flex items-center gap-1.5 sm:gap-2 p-0.5 sm:px-2 lg:px-2.5 sm:py-1 rounded-full border border-stone-200 hover:border-blue-300 hover:bg-blue-50/40 transition-colors cursor-pointer shrink-0"
                  >
                    <div className="w-7 h-7 sm:w-7.5 sm:h-7.5 lg:w-8 lg:h-8 rounded-full bg-[#245BFF] flex items-center justify-center text-[11px] font-bold text-white shadow-2xs overflow-hidden shrink-0">
                      {profile?.photoURL || user.photoURL ? (
                        <img
                          src={profile?.photoURL || user.photoURL || ''}
                          alt={profile?.displayName || user.displayName || 'Profile'}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        profile?.displayName?.charAt(0).toUpperCase() ||
                        user.email?.charAt(0).toUpperCase() ||
                        'U'
                      )}
                    </div>
                    <span className="text-xs lg:text-[13px] font-semibold text-slate-800 max-w-[96px] xl:max-w-[130px] truncate hidden xl:inline">
                      {profile?.displayName?.split(' ')[0] ||
                        user.displayName?.split(' ')[0] ||
                        user.email?.split('@')[0]}
                    </span>
                    <ChevronDown
                      className={`hidden xl:block w-3.5 h-3.5 text-slate-400 transition-transform ${
                        userDropdownOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {userDropdownOpen && (
                    <div className="absolute right-0 mt-2 w-[min(92vw,16.5rem)] max-h-[75dvh] overflow-y-auto bg-white border border-stone-200 rounded-2xl shadow-xl p-2 z-50 text-slate-800">
                      <div className="px-3 py-2.5 border-b border-stone-100 mb-1 flex items-center gap-3">
                        <div className="w-9 h-9 rounded-full bg-slate-100 flex items-center justify-center overflow-hidden shrink-0 border border-stone-200">
                          {profile?.photoURL || user.photoURL ? (
                            <img
                              src={profile?.photoURL || user.photoURL || ''}
                              alt={profile?.displayName || user.displayName || 'Profile'}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <span className="text-xs font-bold text-slate-700">
                              {profile?.displayName?.charAt(0).toUpperCase() ||
                                user.email?.charAt(0).toUpperCase() ||
                                'U'}
                            </span>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-bold text-slate-900 truncate">
                            {profile?.displayName || user.displayName || user.email?.split('@')[0]}
                          </p>
                          <p className="text-[11px] text-slate-500 truncate">{user.email}</p>
                          <span className="text-[10px] font-bold uppercase tracking-wider text-[#245BFF]">
                            {isSuperAdmin
                              ? 'Super Admin'
                              : isAdmin
                              ? 'Administrator'
                              : isEducator
                              ? 'Host'
                              : 'Member'}
                          </span>
                        </div>
                      </div>

                      {onOpenDashboard && !isStaff && canJumpToEducation && (
                        <button
                          type="button"
                          onClick={() => {
                            closeAllHeaderMenus();
                            onOpenDashboard();
                          }}
                          className="w-full text-left px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-blue-50 hover:text-[#245BFF] rounded-xl flex items-center gap-2 cursor-pointer"
                        >
                          <LayoutGrid className="w-4 h-4 text-[#245BFF]" />
                          <span>My Account</span>
                        </button>
                      )}

                      {isStaff && onOpenTalkStudio && (
                        <button
                          type="button"
                          onClick={() => {
                            closeAllHeaderMenus();
                            onOpenTalkStudio();
                          }}
                          className="w-full text-left px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-blue-50 hover:text-[#245BFF] rounded-xl flex items-center gap-2 cursor-pointer"
                        >
                          <ShieldCheck className="w-4 h-4 text-[#245BFF] shrink-0" />
                          <span className="truncate">
                            {isSuperAdmin || isAdmin ? 'Podcast Studio Admin' : 'Host Workspace'}
                          </span>
                        </button>
                      )}

                      {canJumpToEducation && onEnterEducation && (
                        <button
                          type="button"
                          onClick={() => {
                            closeAllHeaderMenus();
                            onEnterEducation();
                          }}
                          className="w-full text-left px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-blue-50 hover:text-[#245BFF] rounded-xl flex items-center gap-2 cursor-pointer"
                        >
                          <GraduationCap className="w-4 h-4 text-[#245BFF]" />
                          <span>Sportech Education</span>
                        </button>
                      )}

                      {onEnterShop && (
                        <button
                          type="button"
                          onClick={() => {
                            closeAllHeaderMenus();
                            onEnterShop();
                          }}
                          className="w-full text-left px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-blue-50 hover:text-[#245BFF] rounded-xl flex items-center gap-2 cursor-pointer"
                        >
                          <ShoppingBag className="w-4 h-4 text-[#245BFF]" />
                          <span>Sportech Shop</span>
                        </button>
                      )}

                      {onBackToInnovations && (
                        <button
                          type="button"
                          onClick={() => {
                            closeAllHeaderMenus();
                            onBackToInnovations();
                          }}
                          className="w-full text-left px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-blue-50 hover:text-[#245BFF] rounded-xl flex items-center gap-2 cursor-pointer"
                        >
                          <Building2 className="w-4 h-4 text-slate-500" />
                          <span>Sportech Innovations</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          closeAllHeaderMenus();
                          void logout();
                        }}
                        className="w-full text-left px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 rounded-xl flex items-center gap-2 mt-1 border-t border-stone-100 pt-2 cursor-pointer"
                      >
                        <LogOut className="w-4 h-4" />
                        <span>Sign Out</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
          </header>
        </div>

        {/* ORGANIZED HEADING-BASED "EXPLORE" MENU (Matches Sportech Education) */}
        {exploreOpen && (() => {
          const exploreHeadings: {
            key: PodcastExploreHeadingKey;
            label: string;
            subtitle: string;
            countLabel: string;
            icon: React.ComponentType<{ className?: string }>;
            group: 'Main Directory' | 'Role Workspace';
          }[] = [
            {
              key: 'categories',
              label: 'Podcast Categories',
              subtitle: 'Tech, Sports & Sports Tech tracks',
              countLabel: `${PODCAST_CATEGORY_OPTIONS.length} tracks`,
              icon: Layers,
              group: 'Main Directory',
            },
            {
              key: 'languages',
              label: 'Podcast Languages',
              subtitle: 'English, Luganda & Swahili sessions',
              countLabel: `${PODCAST_LANGUAGES.length} languages`,
              icon: Globe,
              group: 'Main Directory',
            },
            {
              key: 'topics',
              label: 'Sports & Tech Focus',
              subtitle: 'Browse by sport discipline or tech topic',
              countLabel: `${sportFilterList.length + techFilterList.length} topics`,
              icon: Trophy,
              group: 'Main Directory',
            },
            {
              key: 'formats',
              label: 'Streams & Formats',
              subtitle: 'Video episodes, 9:16 shorts, reels & audio',
              countLabel: '6 options',
              icon: Film,
              group: 'Main Directory',
            },
            {
              key: 'platform',
              label: 'Platform Navigation',
              subtitle: canJumpToEducation
                ? 'Innovations, Education, enquiry & docs'
                : 'Back to Sportech Innovations, enquiry & docs',
              countLabel: canJumpToEducation ? '4 links' : '3 links',
              icon: Compass,
              group: 'Main Directory',
            },
          ];

          if (isStaff && onOpenTalkStudio) {
            exploreHeadings.push({
              key: 'studio',
              label: isAdmin ? 'Podcast Studio Admin' : 'Host Workspace',
              subtitle: 'Create episodes, shorts, reels & soundbites',
              countLabel: 'Studio',
              icon: Mic,
              group: 'Role Workspace',
            });
          }

          const renderHeadingItems = (headingKey: PodcastExploreHeadingKey) => {
            switch (headingKey) {
              case 'categories':
                return (
                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={() =>
                        navigatePodcastDirectoryFromMenu(() => {
                          handleCategoryDropdownChange('all');
                          setGroupBy('category');
                        })
                      }
                      className={`w-full text-left px-3.5 py-2.5 rounded-xl text-xs font-bold flex items-center justify-between cursor-pointer ${
                        selectedCategory === 'all'
                          ? 'bg-[#EEF2FF] text-[#245BFF] border border-blue-200/80'
                          : 'bg-[#faf8f5] hover:bg-blue-50 text-slate-800 border border-stone-200/70'
                      }`}
                    >
                      <span>All Podcast Categories (Tech · Sports · Sports Tech)</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                    <div className="grid grid-cols-1 gap-2">
                      {PODCAST_CATEGORY_OPTIONS.map((cat) => (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() =>
                            navigatePodcastDirectoryFromMenu(() =>
                              handleCategoryDropdownChange(cat.id)
                            )
                          }
                          className={`w-full text-left px-3.5 py-2.5 rounded-xl border transition-colors cursor-pointer ${
                            selectedCategory === cat.id
                              ? 'bg-[#245BFF] text-white border-[#245BFF]'
                              : 'bg-[#faf8f5] hover:bg-blue-50 text-slate-800 border-stone-200/70'
                          }`}
                        >
                          <div className="text-xs font-bold">{cat.label}</div>
                          <div
                            className={`text-[11px] mt-0.5 ${
                              selectedCategory === cat.id ? 'text-blue-100' : 'text-slate-500'
                            }`}
                          >
                            {cat.description}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                );

              case 'languages':
                return (
                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={() =>
                        navigatePodcastDirectoryFromMenu(() => {
                          setSelectedLanguage('all');
                          setGroupBy('language');
                        })
                      }
                      className={`w-full text-left px-3.5 py-2.5 rounded-xl text-xs font-bold flex items-center justify-between cursor-pointer ${
                        selectedLanguage === 'all'
                          ? 'bg-[#EEF2FF] text-[#245BFF] border border-blue-200/80'
                          : 'bg-[#faf8f5] hover:bg-blue-50 text-slate-800 border border-stone-200/70'
                      }`}
                    >
                      <span>All Languages (Group by Language)</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {PODCAST_LANGUAGES.map((lang) => (
                        <button
                          key={lang}
                          type="button"
                          onClick={() =>
                            navigatePodcastDirectoryFromMenu(() => setSelectedLanguage(lang))
                          }
                          className={`px-3.5 py-3 rounded-xl text-xs font-bold text-left border transition-colors cursor-pointer flex items-center justify-between ${
                            selectedLanguage === lang
                              ? 'bg-[#245BFF] text-white border-[#245BFF]'
                              : 'bg-[#faf8f5] hover:bg-blue-50 text-slate-800 border-stone-200/70'
                          }`}
                        >
                          <span>{lang}</span>
                          <Globe className="w-3.5 h-3.5 opacity-70" />
                        </button>
                      ))}
                    </div>
                  </div>
                );

              case 'topics':
                return (
                  <div className="space-y-3 max-h-[52vh] overflow-y-auto pr-1">
                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                        Sports (Sports &amp; Sports Tech Podcasts)
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {sportFilterList.map((sport) => (
                          <button
                            key={sport}
                            type="button"
                            onClick={() =>
                              navigatePodcastDirectoryFromMenu(() => {
                                setSelectedSportTopic(sport);
                                if (selectedCategory === 'tech') {
                                  setSelectedCategory('all');
                                }
                              })
                            }
                            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                              selectedSportTopic === sport
                                ? 'bg-[#245BFF] text-white border-[#245BFF]'
                                : 'bg-[#faf8f5] hover:bg-blue-50 text-slate-700 border-stone-200/80'
                            }`}
                          >
                            {sport}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="pt-2 border-t border-stone-100">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5 flex items-center gap-1">
                        <Cpu className="w-3 h-3" />
                        <span>Tech Topics (Tech Podcasts)</span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {techFilterList.map((topic) => (
                          <button
                            key={topic}
                            type="button"
                            onClick={() =>
                              navigatePodcastDirectoryFromMenu(() => {
                                setSelectedSportTopic(topic);
                                if (selectedCategory === 'sports') {
                                  setSelectedCategory('all');
                                }
                              })
                            }
                            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                              selectedSportTopic === topic
                                ? 'bg-[#245BFF] text-white border-[#245BFF]'
                                : 'bg-[#faf8f5] hover:bg-blue-50 text-slate-700 border-stone-200/80'
                            }`}
                          >
                            {topic}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                );

              case 'formats':
                return (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        navigatePodcastDirectoryFromMenu(() => {
                          handleSelectStreamMode('all');
                          setPodcastFormatFilter('all');
                        })
                      }
                      className={`text-left px-3.5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2.5 border cursor-pointer ${
                        streamMode === 'all' && podcastFormatFilter === 'all'
                          ? 'bg-[#245BFF] text-white border-[#245BFF]'
                          : 'bg-[#faf8f5] hover:bg-blue-50 text-slate-800 border-stone-200/70'
                      }`}
                    >
                      <Sparkles className="w-4 h-4 shrink-0" />
                      <span>All Studio Formats</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        navigatePodcastDirectoryFromMenu(() => {
                          handleSelectStreamMode('video');
                          setPodcastFormatFilter('all');
                        })
                      }
                      className={`text-left px-3.5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2.5 border cursor-pointer ${
                        streamMode === 'video' && podcastFormatFilter === 'all'
                          ? 'bg-[#245BFF] text-white border-[#245BFF]'
                          : 'bg-[#faf8f5] hover:bg-blue-50 text-slate-800 border-stone-200/70'
                      }`}
                    >
                      <Film className="w-4 h-4 shrink-0" />
                      <span>Video Podcasts</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        navigatePodcastDirectoryFromMenu(() => {
                          handleSelectStreamMode('audio');
                          setPodcastFormatFilter('all');
                        })
                      }
                      className={`text-left px-3.5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2.5 border cursor-pointer ${
                        streamMode === 'audio' && podcastFormatFilter === 'all'
                          ? 'bg-violet-600 text-white border-violet-600'
                          : 'bg-[#faf8f5] hover:bg-blue-50 text-slate-800 border-stone-200/70'
                      }`}
                    >
                      <Headphones className="w-4 h-4 shrink-0" />
                      <span>Audio Podcasts</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        navigatePodcastDirectoryFromMenu(() => {
                          handleSelectStreamMode('video');
                          setPodcastFormatFilter('short');
                        })
                      }
                      className={`text-left px-3.5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2.5 border cursor-pointer ${
                        podcastFormatFilter === 'short'
                          ? 'bg-[#245BFF] text-white border-[#245BFF]'
                          : 'bg-[#faf8f5] hover:bg-blue-50 text-slate-800 border-stone-200/70'
                      }`}
                    >
                      <Smartphone className="w-4 h-4 shrink-0" />
                      <span>9:16 Video Shorts</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        navigatePodcastDirectoryFromMenu(() => {
                          handleSelectStreamMode('video');
                          setPodcastFormatFilter('reel');
                        })
                      }
                      className={`text-left px-3.5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2.5 border cursor-pointer ${
                        podcastFormatFilter === 'reel'
                          ? 'bg-[#245BFF] text-white border-[#245BFF]'
                          : 'bg-[#faf8f5] hover:bg-blue-50 text-slate-800 border-stone-200/70'
                      }`}
                    >
                      <Film className="w-4 h-4 shrink-0" />
                      <span>Creator Reels</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        navigatePodcastDirectoryFromMenu(() => {
                          handleSelectStreamMode('audio');
                          setPodcastFormatFilter('audio_bite');
                        })
                      }
                      className={`text-left px-3.5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2.5 border cursor-pointer ${
                        podcastFormatFilter === 'audio_bite'
                          ? 'bg-violet-600 text-white border-violet-600'
                          : 'bg-[#faf8f5] hover:bg-blue-50 text-slate-800 border-stone-200/70'
                      }`}
                    >
                      <Headphones className="w-4 h-4 shrink-0" />
                      <span>Audio Soundbites</span>
                    </button>
                  </div>
                );

              case 'platform':
                return (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        closeAllHeaderMenus();
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="text-left px-3.5 py-2.5 rounded-xl text-xs font-semibold bg-[#faf8f5] hover:bg-blue-50 text-slate-800 border border-stone-200/70 flex items-center gap-2.5 cursor-pointer"
                    >
                      <Home className="w-4 h-4 text-[#245BFF] shrink-0" />
                      <span>Podcast Home</span>
                    </button>
                    {canJumpToEducation && onEnterEducation && (
                      <button
                        type="button"
                        onClick={() => {
                          closeAllHeaderMenus();
                          onEnterEducation();
                        }}
                        className="text-left px-3.5 py-2.5 rounded-xl text-xs font-semibold bg-[#faf8f5] hover:bg-blue-50 text-slate-800 border border-stone-200/70 flex items-center gap-2.5 cursor-pointer"
                      >
                        <GraduationCap className="w-4 h-4 text-[#245BFF] shrink-0" />
                        <span>Sportech Education</span>
                      </button>
                    )}
                    {onEnterShop && (
                      <button
                        type="button"
                        onClick={() => {
                          closeAllHeaderMenus();
                          onEnterShop();
                        }}
                        className="text-left px-3.5 py-2.5 rounded-xl text-xs font-semibold bg-[#faf8f5] hover:bg-blue-50 text-slate-800 border border-stone-200/70 flex items-center gap-2.5 cursor-pointer"
                      >
                        <ShoppingBag className="w-4 h-4 text-[#245BFF] shrink-0" />
                        <span>Sportech Shop</span>
                      </button>
                    )}
                    {onBackToInnovations && (
                      <button
                        type="button"
                        onClick={() => {
                          closeAllHeaderMenus();
                          onBackToInnovations();
                        }}
                        className="text-left px-3.5 py-2.5 rounded-xl text-xs font-semibold bg-[#faf8f5] hover:bg-blue-50 text-slate-800 border border-stone-200/70 flex items-center gap-2.5 cursor-pointer"
                      >
                        <Building2 className="w-4 h-4 text-slate-600 shrink-0" />
                        <span>Sportech Innovations</span>
                      </button>
                    )}
                    {onOpenEnquiryModal && (
                      <button
                        type="button"
                        onClick={() => {
                          closeAllHeaderMenus();
                          onOpenEnquiryModal();
                        }}
                        className="text-left px-3.5 py-2.5 rounded-xl text-xs font-semibold bg-[#faf8f5] hover:bg-blue-50 text-slate-800 border border-stone-200/70 flex items-center gap-2.5 cursor-pointer"
                      >
                        <Mail className="w-4 h-4 text-purple-600 shrink-0" />
                        <span>Send Enquiry</span>
                      </button>
                    )}
                    {onOpenDocsModal && (
                      <button
                        type="button"
                        onClick={() => {
                          closeAllHeaderMenus();
                          onOpenDocsModal();
                        }}
                        className="text-left px-3.5 py-2.5 rounded-xl text-xs font-semibold bg-[#faf8f5] hover:bg-blue-50 text-slate-800 border border-stone-200/70 flex items-center gap-2.5 cursor-pointer"
                      >
                        <Layers className="w-4 h-4 text-[#245BFF] shrink-0" />
                        <span>Architecture Docs</span>
                      </button>
                    )}
                  </div>
                );

              case 'studio':
                return (
                  <div className="space-y-2.5">
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Publish live YouTube episodes, upload video shorts &amp; reels, or record audio podcasts and soundbites.
                    </p>
                    {onOpenTalkStudio && (
                      <button
                        type="button"
                        onClick={() => {
                          closeAllHeaderMenus();
                          onOpenTalkStudio();
                        }}
                        className="w-full px-4 py-3 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <Mic className="w-4 h-4" />
                        <span>Open Podcast Studio</span>
                      </button>
                    )}
                  </div>
                );
            }
          };

          const mainHeadings = exploreHeadings.filter((h) => h.group === 'Main Directory');
          const roleHeadings = exploreHeadings.filter((h) => h.group === 'Role Workspace');
          const activeHeadingObj =
            exploreHeadings.find((h) => h.key === activeExploreHeading) || null;

          return (
            <>
              <div
                onClick={closeAllHeaderMenus}
                className="fixed inset-0 z-40 bg-slate-950/15 pointer-events-auto"
                aria-hidden="true"
              />

              <div className="fixed inset-x-0 top-[62px] sm:top-[76px] lg:top-[82px] 3xl:top-[88px] z-50 px-2 min-[380px]:px-3 sm:px-5 lg:px-10 pointer-events-none">
                <div className="max-w-[1440px] mx-auto">
                  {/* DESKTOP HOVER-FLYOUT HEADINGS MENU (md+) */}
                  <div
                    ref={exploreDesktopPanelRef}
                    role="dialog"
                    aria-label="Explore Sportech Podcast Menu"
                    onMouseLeave={() => setActiveExploreHeading(null)}
                    className="hidden md:block relative pointer-events-auto md:w-52 lg:w-64 bg-white border border-stone-200 rounded-2xl shadow-[0_24px_60px_-14px_rgba(15,23,42,0.22)] overflow-visible"
                  >
                    <div
                      onMouseEnter={() => setActiveExploreHeading(null)}
                      className="px-4 py-2 bg-[#faf8f5] border-b border-stone-200 rounded-t-2xl flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0 flex items-center gap-1.5 text-xs">
                        <span className="font-extrabold text-slate-950 truncate">Explore</span>
                        <span className="text-stone-300" aria-hidden="true">·</span>
                        <span className="font-semibold text-[#245BFF] truncate">Sportech Podcast</span>
                      </div>
                      <button
                        type="button"
                        onClick={closeAllHeaderMenus}
                        aria-label="Close explore menu"
                        className="p-1 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-stone-200/70 transition-colors cursor-pointer shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="p-2 space-y-0.5">
                      <div className="px-3 pt-0.5 pb-0.5 text-[10px] font-bold tracking-wider uppercase text-slate-400">
                        Hover a heading
                      </div>
                      {mainHeadings.map((heading) => {
                        const Icon = heading.icon;
                        const isHovered = activeExploreHeading === heading.key;
                        return (
                          <button
                            key={heading.key}
                            type="button"
                            onMouseEnter={(e) => {
                              setActiveExploreHeading(heading.key);
                              setActiveExploreHeadingTop(e.currentTarget.offsetTop);
                            }}
                            onFocus={(e) => {
                              setActiveExploreHeading(heading.key);
                              setActiveExploreHeadingTop(e.currentTarget.offsetTop);
                            }}
                            onClick={(e) => {
                              setActiveExploreHeading(heading.key);
                              setActiveExploreHeadingTop(e.currentTarget.offsetTop);
                            }}
                            aria-expanded={isHovered}
                            aria-haspopup="true"
                            className={`w-full text-left px-3 py-2 rounded-xl flex items-center justify-between gap-2.5 transition-colors cursor-pointer ${
                              isHovered
                                ? 'bg-[#EEF2FF] text-[#245BFF]'
                                : 'text-slate-800 hover:bg-slate-50'
                            }`}
                          >
                            <span className="flex items-center gap-2.5 min-w-0">
                              <Icon
                                className={`w-4 h-4 shrink-0 ${
                                  isHovered ? 'text-[#245BFF]' : 'text-slate-500'
                                }`}
                              />
                              <span className="min-w-0">
                                <span className="block text-xs font-bold truncate">{heading.label}</span>
                                <span className="block text-[11px] text-slate-500 truncate">
                                  {heading.countLabel}
                                </span>
                              </span>
                            </span>
                            <ChevronRight
                              className={`w-4 h-4 shrink-0 transition-transform duration-150 ${
                                isHovered
                                  ? 'text-[#245BFF] translate-x-0.5'
                                  : 'text-slate-300'
                              }`}
                            />
                          </button>
                        );
                      })}

                      {roleHeadings.length > 0 && (
                        <div className="pt-1.5 mt-1 border-t border-stone-100 space-y-0.5">
                          <div className="px-3 pt-0.5 pb-0.5 text-[10px] font-bold tracking-wider uppercase text-blue-700">
                            {isAdmin ? 'Admin Studio' : 'Host Studio'}
                          </div>
                          {roleHeadings.map((heading) => {
                            const Icon = heading.icon;
                            const isHovered = activeExploreHeading === heading.key;
                            return (
                              <button
                                key={heading.key}
                                type="button"
                                onMouseEnter={(e) => {
                                  setActiveExploreHeading(heading.key);
                                  setActiveExploreHeadingTop(e.currentTarget.offsetTop);
                                }}
                                onFocus={(e) => {
                                  setActiveExploreHeading(heading.key);
                                  setActiveExploreHeadingTop(e.currentTarget.offsetTop);
                                }}
                                onClick={(e) => {
                                  setActiveExploreHeading(heading.key);
                                  setActiveExploreHeadingTop(e.currentTarget.offsetTop);
                                }}
                                className={`w-full text-left px-3 py-2 rounded-xl flex items-center justify-between gap-2.5 transition-colors cursor-pointer ${
                                  isHovered
                                    ? 'bg-[#EEF2FF] text-[#245BFF]'
                                    : 'text-slate-800 hover:bg-slate-50'
                                }`}
                              >
                                <span className="flex items-center gap-2.5 min-w-0">
                                  <Icon
                                    className={`w-4 h-4 shrink-0 ${
                                      isHovered ? 'text-[#245BFF]' : 'text-slate-500'
                                    }`}
                                  />
                                  <span className="min-w-0">
                                    <span className="block text-xs font-bold truncate">{heading.label}</span>
                                    <span className="block text-[11px] text-slate-500 truncate">
                                      {heading.countLabel}
                                    </span>
                                  </span>
                                </span>
                                <ChevronRight
                                  className={`w-4 h-4 shrink-0 ${
                                    isHovered ? 'text-[#245BFF] translate-x-0.5' : 'text-slate-300'
                                  }`}
                                />
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {activeHeadingObj && (
                      <div
                        style={{ top: `${Math.max(0, activeExploreHeadingTop - 48)}px` }}
                        className="absolute left-full pl-2 z-50"
                      >
                        <div className="relative md:w-[390px] lg:w-[460px] bg-white border border-stone-200 rounded-2xl shadow-[0_24px_60px_-14px_rgba(15,23,42,0.22)] p-4 space-y-3">
                          <div className="px-1.5 pb-2 border-b border-stone-100 flex items-center justify-between gap-3">
                            <div className="min-w-0">
                              <h3 className="text-sm font-extrabold text-slate-950 truncate">
                                {activeHeadingObj.label}
                              </h3>
                              <p className="text-[11px] text-slate-500 truncate mt-0.5">
                                {activeHeadingObj.subtitle}
                              </p>
                            </div>
                            <span className="text-[11px] font-semibold text-slate-500 tabular-nums whitespace-nowrap shrink-0">
                              {activeHeadingObj.countLabel}
                            </span>
                          </div>
                          {renderHeadingItems(activeHeadingObj.key)}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* MOBILE ACCORDION EXPLORE DRAWER (<md) */}
                  <div
                    ref={exploreMobilePanelRef}
                    role="dialog"
                    aria-label="Mobile Explore Menu"
                    className="md:hidden pointer-events-auto bg-white border border-stone-200 rounded-2xl shadow-2xl max-h-[75dvh] overflow-y-auto p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between px-2 pb-2 border-b border-stone-100">
                      <span className="text-xs font-extrabold text-slate-950">
                        Explore Sportech Podcast
                      </span>
                      <button
                        type="button"
                        onClick={closeAllHeaderMenus}
                        aria-label="Close explore menu"
                        className="p-1 rounded-lg text-slate-400 hover:text-slate-900 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    {exploreHeadings.map((heading) => {
                      const Icon = heading.icon;
                      const isOpen = mobileExpandedHeading === heading.key;
                      return (
                        <div
                          key={heading.key}
                          className="border border-stone-200/80 rounded-xl overflow-hidden bg-white"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setMobileExpandedHeading((prev) =>
                                prev === heading.key ? null : heading.key
                              )
                            }
                            className={`w-full px-3 py-2.5 flex items-center justify-between gap-2 text-left cursor-pointer ${
                              isOpen ? 'bg-[#EEF2FF] text-[#245BFF]' : 'text-slate-900'
                            }`}
                          >
                            <span className="flex items-center gap-2.5 min-w-0">
                              <Icon className="w-4 h-4 shrink-0" />
                              <span className="text-xs font-bold truncate">{heading.label}</span>
                            </span>
                            <ChevronDown
                              className={`w-4 h-4 shrink-0 transition-transform ${
                                isOpen ? 'rotate-180' : ''
                              }`}
                            />
                          </button>
                          {isOpen && (
                            <div className="p-2.5 border-t border-stone-100 bg-white">
                              {renderHeadingItems(heading.key)}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </>
          );
        })()}
      </div>

      {/* OPENING SINGLE-IMAGE CENTERED HERO BANNER (Bleeds behind floating nav, zero buttons) */}
      <PageHeroBanner
        variant="podcast"
        imageUrl={resolveInnovationsImage(content.heroBackdropUrl, 'events')}
        imageAlt={content.headline || 'Sportech Podcast'}
        serviceLogo={
          <SportechPodcastLogo
            variant="dark"
            size="md"
            showBorder={false}
            className="drop-shadow-[0_4px_16px_rgba(12,20,39,0.75)]"
          />
        }
        eyebrow={content.eyebrow}
        title={content.headline || 'Sportech Podcast'}
        subtitle={content.subtitle}
      />

      <main className="flex-1 max-w-[1680px] 3xl:max-w-[1920px] w-full mx-auto px-3 sm:px-6 lg:px-8 2xl:px-12 pt-8 sm:pt-12 pb-16 space-y-10 sm:space-y-12">
        {!hasPodcastAccess ? (
          <section className="grid grid-cols-1 lg:grid-cols-12 items-stretch gap-6 lg:gap-10 py-2 sm:py-6">
            {/* Editorial Pitch */}
            <div className="lg:col-span-6 flex flex-col justify-center space-y-5">
              <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.12em] text-violet-700 font-['Space_Grotesk']">
                <Mic className="w-3.5 h-3.5 shrink-0" />
                <span>{content.eyebrow}</span>
              </div>

              <h2 className="text-[clamp(1.35rem,2.8vw,2.35rem)] font-extrabold font-['Azonix'] tracking-[0.02em] leading-[1.16] line-clamp-2 text-slate-950">
                {content.headline}
              </h2>

              <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-xl">
                {content.subtitle}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                <div className="p-3.5 rounded-2xl bg-white border border-stone-200/90 shadow-2xs space-y-1">
                  <Radio className="w-4 h-4 text-red-600" />
                  <div className="text-xs font-bold text-slate-900">Live Broadcasts</div>
                  <p className="text-[11px] text-slate-500 leading-snug">
                    Watch YouTube Studio stages and ask speakers live questions.
                  </p>
                </div>
                <div className="p-3.5 rounded-2xl bg-white border border-stone-200/90 shadow-2xs space-y-1">
                  <Film className="w-4 h-4 text-[#245BFF]" />
                  <div className="text-xs font-bold text-slate-900">Video Highlights</div>
                  <p className="text-[11px] text-slate-500 leading-snug">
                    Curated key clips across sports tech, coaching &amp; youth education.
                  </p>
                </div>
                <div className="p-3.5 rounded-2xl bg-white border border-stone-200/90 shadow-2xs space-y-1">
                  <Calendar className="w-4 h-4 text-violet-600" />
                  <div className="text-xs font-bold text-slate-900">Full Replays</div>
                  <p className="text-[11px] text-slate-500 leading-snug">
                    Explore upcoming episode posters and on-demand recordings.
                  </p>
                </div>
              </div>
            </div>

            {/* Branded Sign Up / Sign In / Activation Gate Card */}
            <div className="lg:col-span-6 p-[3px] rounded-[26px] bg-linear-to-br from-[#245BFF] via-white to-[#7c3aed] shadow-[0_20px_48px_-18px_rgba(36,91,255,0.32)]">
              <div className="h-full rounded-[23px] bg-white p-6 sm:p-9 flex flex-col justify-center space-y-6">
                {!user ? (
                  <>
                    <div className="space-y-3">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-violet-700">
                        {initialTalkId || initialShowcaseId
                          ? 'Shared Broadcast Ready · Free Member Access'
                          : 'Members-Only Content'}
                      </div>
                      <h2 className="text-2xl sm:text-3xl font-extrabold font-['Azonix'] text-slate-950 tracking-tight leading-tight">
                        {initialTalkId || initialShowcaseId
                          ? 'Sign In or Sign Up to Open This Shared Episode'
                          : 'Get Started to Watch & Listen'}
                      </h2>
                      <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                        {initialTalkId || initialShowcaseId
                          ? 'You clicked a shared Sportech Podcast link. Sign up free or sign in below to jump straight into this video, reel, or audio episode.'
                          : 'Sign up for a free Sportech Podcast account or sign in with your existing credentials to unlock all live episodes, highlight reels, upcoming posters, and the full podcast archive.'}
                      </p>
                    </div>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                      <button
                        type="button"
                        onClick={() => onOpenAuthModal?.('signup')}
                        className="flex-1 py-3.5 px-6 rounded-xl bg-slate-950 hover:bg-[#245BFF] text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <UserPlus className="w-4 h-4 shrink-0" />
                        <span>Get started</span>
                      </button>
                    </div>

                    <div className="pt-4 border-t border-stone-200 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                      <span className="flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>Free access with Email or Google Sign-In</span>
                      </span>
                      {onBackToInnovations && (
                        <button
                          type="button"
                          onClick={onBackToInnovations}
                          className="text-slate-700 hover:text-[#245BFF] font-semibold cursor-pointer"
                        >
                          &larr; Back to Sportech Innovations
                        </button>
                      )}
                    </div>
                  </>
                ) : requiresEmailVerification ? (
                  <>
                    <div className="space-y-3">
                      <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold uppercase tracking-wider">
                        <MailCheck className="w-3.5 h-3.5" />
                        <span>Email Verification Required</span>
                      </div>
                      <h2 className="text-2xl sm:text-3xl font-extrabold font-['Azonix'] text-slate-950 tracking-tight leading-tight">
                        Verify Your Email to Unlock Content
                      </h2>
                      <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                        A confirmation link was sent to <strong className="text-slate-900">{user.email}</strong>. Open your inbox, click the verification link, and then press continue below.
                      </p>
                    </div>

                    {gateFeedback && (
                      <div
                        className={`p-3 rounded-xl text-xs font-medium border ${
                          gateFeedback.type === 'success'
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                            : 'bg-amber-50 border-amber-200 text-amber-900'
                        }`}
                      >
                        {gateFeedback.text}
                      </div>
                    )}

                    <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2.5">
                      <button
                        type="button"
                        disabled={checkingVerify}
                        onClick={async () => {
                          setGateFeedback(null);
                          setCheckingVerify(true);
                          try {
                            const ok = await checkEmailVerification();
                            if (ok) {
                              setGateFeedback({
                                type: 'success',
                                text: 'Email verified! Unlocking Sportech Podcast...',
                              });
                            } else {
                              setGateFeedback({
                                type: 'error',
                                text: 'Your email is not verified yet. Please click the verification link in your inbox (or spam folder) and try again.',
                              });
                            }
                          } catch {
                            setGateFeedback({
                              type: 'error',
                              text: 'Unable to check verification right now. Please try again.',
                            });
                          } finally {
                            setCheckingVerify(false);
                          }
                        }}
                        className="flex-1 py-3 px-4 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                      >
                        <RefreshCw className={`w-4 h-4 shrink-0 ${checkingVerify ? 'animate-spin' : ''}`} />
                        <span>{checkingVerify ? 'Checking...' : "I've Verified — Unlock Content"}</span>
                      </button>
                      <button
                        type="button"
                        disabled={resendingVerify}
                        onClick={async () => {
                          setGateFeedback(null);
                          setResendingVerify(true);
                          try {
                            const already = await resendVerificationEmail();
                            setGateFeedback({
                              type: 'success',
                              text: already
                                ? 'Email is already verified! Loading content...'
                                : `Verification email sent to ${user.email}.`,
                            });
                          } catch {
                            setGateFeedback({
                              type: 'error',
                              text: 'Could not resend verification email right now. Please wait a moment and try again.',
                            });
                          } finally {
                            setResendingVerify(false);
                          }
                        }}
                        className="py-3 px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                      >
                        <Mail className="w-3.5 h-3.5 text-[#245BFF]" />
                        <span>{resendingVerify ? 'Sending...' : 'Resend Email'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void logout()}
                        className="py-3 px-4 rounded-xl border border-stone-200 hover:bg-stone-100 text-slate-600 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>Sign Out</span>
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="space-y-3">
                      <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-blue-50 border border-blue-200 text-[#1A46D6] text-[11px] font-bold uppercase tracking-wider">
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>1-Click Free Activation</span>
                      </div>
                      <h2 className="text-2xl sm:text-3xl font-extrabold font-['Azonix'] text-slate-950 tracking-tight leading-tight">
                        Activate Sportech Podcast Access
                      </h2>
                      <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                        You are signed in as <strong className="text-slate-900">{user.email}</strong>. Click below to unlock Sportech Podcast broadcasts, video highlights, and full episode replays on your account.
                      </p>
                    </div>

                    {gateFeedback && (
                      <div
                        className={`p-3 rounded-xl text-xs font-medium border ${
                          gateFeedback.type === 'success'
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                            : 'bg-amber-50 border-amber-200 text-amber-900'
                        }`}
                      >
                        {gateFeedback.text}
                      </div>
                    )}

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                      <button
                        type="button"
                        disabled={activatingPodcast}
                        onClick={async () => {
                          setGateFeedback(null);
                          setActivatingPodcast(true);
                          try {
                            await registerForApp('code-academy', 'Sportech Podcast Member', 'sportech-podcast');
                            setGateFeedback({
                              type: 'success',
                              text: 'Sportech Podcast unlocked on your account!',
                            });
                          } catch (err: any) {
                            setGateFeedback({
                              type: 'error',
                              text: err?.message || 'Could not activate Sportech Podcast right now. Please try again.',
                            });
                          } finally {
                            setActivatingPodcast(false);
                          }
                        }}
                        className="flex-1 py-3.5 px-5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                      >
                        <ArrowRight className="w-4 h-4 shrink-0" />
                        <span>
                          {activatingPodcast ? 'Activating Access...' : 'Get Started — Unlock Sportech Podcast'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void logout()}
                        className="py-3.5 px-4 rounded-xl border border-stone-200 hover:bg-stone-100 text-slate-700 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>Sign Out</span>
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          </section>
        ) : (
        <>
        {/* ====================================================== */}
        {/* 0. STREAM PICKER: ALL STUDIO | VIDEO PODCASTS | AUDIO   */}
        {/* ====================================================== */}
        <section
          aria-label="Podcast Stream Picker"
          className="p-2.5 sm:p-3 rounded-2xl bg-white border border-stone-200 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2 overflow-x-auto pb-0.5 md:pb-0">
            <button
              type="button"
              onClick={() => handleSelectStreamMode('all')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                streamMode === 'all'
                  ? 'bg-slate-950 text-white shadow-xs'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>All Studio</span>
              <span className="opacity-70 tabular-nums">({videoCount + audioCount})</span>
            </button>
            <button
              type="button"
              onClick={() => handleSelectStreamMode('video')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                streamMode === 'video'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-blue-50/70 hover:bg-blue-100 text-blue-800 border border-blue-200/70'
              }`}
            >
              <Film className="w-3.5 h-3.5" />
              <span>Video Podcasts</span>
              <span className="opacity-80 tabular-nums">
                ({videoTalksPool.length + verticalShortsAndReels.length})
              </span>
            </button>
            <button
              type="button"
              onClick={() => handleSelectStreamMode('audio')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                streamMode === 'audio'
                  ? 'bg-violet-600 text-white shadow-xs'
                  : 'bg-violet-50/70 hover:bg-violet-100 text-violet-800 border border-violet-200/70'
              }`}
            >
              <Headphones className="w-3.5 h-3.5" />
              <span>Audio Podcasts</span>
              <span className="opacity-80 tabular-nums">
                ({audioTalksPool.length + audioSoundbites.length})
              </span>
            </button>
          </div>

          <div className="flex items-center justify-between md:justify-end gap-3 text-[11px] text-slate-500 px-1">
            <span className="truncate">
              {streamMode === 'audio'
                ? 'Focused studio audio episodes, soundbites & serialized briefings'
                : streamMode === 'video'
                ? 'Full 16:9 broadcasts, 9:16 Shorts, creator reels & interviews'
                : 'Choose Video Podcasts, 9:16 Shorts & Reels, or Audio Podcasts'}
            </span>
            <button
              type="button"
              onClick={scrollToCatalogue}
              className="text-blue-700 hover:text-blue-800 font-bold whitespace-nowrap cursor-pointer shrink-0"
            >
              Browse All &darr;
            </button>
          </div>
        </section>

        {/* ====================================================== */}
        {/* 1. ASYMMETRIC VISUAL HERO SPLIT                         */}
        {/* ====================================================== */}
        <section className="grid grid-cols-1 lg:grid-cols-12 items-stretch gap-6 lg:gap-8">
          {/* Editorial Left Column */}
          <div className="lg:col-span-6 flex flex-col justify-between gap-6 py-2">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2.5 text-[11px] font-bold uppercase tracking-[0.12em] text-violet-700 font-['Space_Grotesk']">
                <Mic className="w-3.5 h-3.5 shrink-0" />
                <span>{content.eyebrow}</span>
                {liveCount > 0 && (
                  <span className="inline-flex items-center gap-1.5 text-red-600">
                    <span className="w-2 h-2 rounded-full bg-red-600" />
                    <span className="tabular-nums">{liveCount} Live Now</span>
                  </span>
                )}
              </div>

              <h2 className="text-[clamp(1.4rem,2.9vw,2.4rem)] font-extrabold font-['Azonix'] tracking-[0.02em] leading-[1.16] line-clamp-2 text-slate-950">
                {content.headline}
              </h2>

              <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-xl">
                {content.subtitle}
              </p>
            </div>

            <div className="space-y-5">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={
                    currentHeroSlide && (currentHeroSlide.talkRef || currentHeroSlide.showcaseRef)
                      ? () => handleOpenSlide(currentHeroSlide)
                      : scrollToCatalogue
                  }
                  className={`px-5 py-3 rounded-xl text-white text-xs sm:text-sm font-bold flex items-center gap-2 shadow-sm transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    currentHeroSlide?.isAudio
                      ? 'bg-violet-600 hover:bg-violet-700'
                      : 'bg-slate-950 hover:bg-violet-700'
                  }`}
                >
                  {currentHeroSlide?.isAudio ? (
                    <Headphones className="w-4 h-4" />
                  ) : (
                    <Play className="w-4 h-4 fill-current" />
                  )}
                  <span>
                    {currentHeroSlide?.isLive
                      ? 'Watch Live Broadcast'
                      : currentHeroSlide?.isAudio
                      ? 'Listen to Featured Audio'
                      : currentHeroSlide?.slideKind === 'video_highlight'
                      ? 'Play Featured Highlight'
                      : currentHeroSlide?.slideKind === 'upcoming_poster'
                      ? 'View Upcoming Episode'
                      : content.primaryCtaLabel || 'Explore Sportech Podcast'}
                  </span>
                </button>

                {isStaff && onOpenTalkStudio && (
                  <button
                    type="button"
                    onClick={onOpenTalkStudio}
                    className="px-4 py-3 rounded-xl bg-violet-50 hover:bg-violet-100 text-violet-800 border border-violet-200 text-xs sm:text-sm font-bold flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Manage Studio</span>
                  </button>
                )}

                <ShareButton
                  variant="light"
                  size="md"
                  label="Share"
                  title="Share featured podcast or portal"
                  payload={
                    currentHeroSlide?.talkRef
                      ? buildPodcastEpisodeSharePayload(currentHeroSlide.talkRef)
                      : currentHeroSlide?.showcaseRef
                      ? buildShowcaseSharePayload(currentHeroSlide.showcaseRef)
                      : portalSharePayload
                  }
                />
              </div>

              {/* Below-Headline Editorial Metric Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-stone-200">
                <div>
                  <div className="text-xl sm:text-2xl font-extrabold text-slate-950 font-['Space_Grotesk'] tabular-nums">
                    {videoCount}
                  </div>
                  <div className="text-[11px] font-medium text-slate-500">Video Podcasts</div>
                </div>
                <div>
                  <div className="text-xl sm:text-2xl font-extrabold text-slate-950 font-['Space_Grotesk'] tabular-nums">
                    {videoHighlights.length + verticalShortsAndReels.length}
                  </div>
                  <div className="text-[11px] font-medium text-slate-500">Shorts, Reels &amp; Clips</div>
                </div>
                <div>
                  <div className="text-xl sm:text-2xl font-extrabold text-slate-950 font-['Space_Grotesk'] tabular-nums">
                    {audioCount + audioSoundbites.length}
                  </div>
                  <div className="text-[11px] font-medium text-slate-500">Audio Podcasts</div>
                </div>
                <div>
                  <div className="text-xl sm:text-2xl font-extrabold text-slate-950 font-['Space_Grotesk'] tabular-nums">
                    {liveCount > 0 ? liveCount : recordedCount}
                  </div>
                  <div className="text-[11px] font-medium text-slate-500">
                    {liveCount > 0 ? 'Live Broadcasts' : 'Recorded Archive'}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right Fixed-Height 3s Auto-Sliding Highlights & Posters Stage (White Surface + Vivid Blue & White Gradient Border) */}
          <div
            onClick={() => handleOpenSlide(currentHeroSlide)}
            className="lg:col-span-6 h-full p-[3px] rounded-[26px] bg-linear-to-br from-[#245BFF] via-white to-[#00A3FF] shadow-[0_20px_48px_-18px_rgba(36,91,255,0.38)] group cursor-pointer select-none"
          >
            <div className="relative h-full min-h-[360px] sm:min-h-[420px] lg:min-h-[455px] w-full rounded-[23px] overflow-hidden bg-white flex flex-col">
              {/* Media Viewport (Fixed Flex-1 Area on White Canvas) */}
              <div className="relative flex-1 min-h-0 w-full bg-white overflow-hidden">
                {heroSlides.map((slide, idx) => {
                  const isActive = idx === safeSlideIndex;
                  return (
                    <div
                      key={slide.id}
                      aria-hidden={!isActive}
                      className={`absolute inset-0 bg-white transition-all duration-500 ease-out ${
                        isActive
                          ? 'opacity-100 translate-x-0 scale-100 z-[2]'
                          : 'opacity-0 translate-x-4 scale-[0.985] pointer-events-none z-0'
                      }`}
                    >
                      {slide.inlineVideoSrc && isActive ? (
                        <video
                          src={slide.inlineVideoSrc}
                          poster={slide.imageUrl}
                          autoPlay
                          muted
                          loop
                          playsInline
                          className={`w-full h-full ${
                            slide.isPosterFit
                              ? 'object-contain px-3 sm:px-5 pt-12 pb-2'
                              : 'object-cover object-center'
                          }`}
                        />
                      ) : slide.imageUrl ? (
                        slide.isPosterFit ? (
                          <img
                            src={slide.imageUrl}
                            alt={slide.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-contain px-3 sm:px-5 pt-12 pb-2 transition-transform duration-500 group-hover:scale-[1.02]"
                          />
                        ) : (
                          <img
                            src={slide.imageUrl}
                            alt={slide.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover object-center transition-transform duration-500 group-hover:scale-[1.03]"
                          />
                        )
                      ) : (
                        <div className="w-full h-full bg-gradient-to-br from-slate-900 via-slate-800 to-violet-950 flex items-center justify-center">
                          <Mic className="w-12 h-12 text-violet-300/60" />
                        </div>
                      )}
                    </div>
                  );
                })}

                {/* Subtle Top Controls Bar */}
                <div className="absolute top-3 left-3.5 right-3.5 z-[4] flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    {currentHeroSlide?.showBadge !== false &&
                      (currentHeroSlide?.isLive ? (
                        <span className="px-3 py-1 rounded-lg bg-red-600 text-white font-black uppercase tracking-wider inline-flex items-center gap-1.5 shadow-sm">
                          <span className="w-2 h-2 rounded-full bg-white" />
                          <span>{currentHeroSlide.badgeText}</span>
                        </span>
                      ) : currentHeroSlide?.isAutoLive ? (
                        <span className="px-3 py-1 rounded-lg bg-amber-400 text-slate-950 font-extrabold uppercase tracking-wider inline-flex items-center gap-1.5 shadow-sm">
                          <Youtube className="w-3.5 h-3.5 text-red-600" />
                          <span>{currentHeroSlide.badgeText}</span>
                        </span>
                      ) : currentHeroSlide?.isAudio ? (
                        <span className="px-3 py-1 rounded-lg bg-violet-600 text-white font-bold uppercase tracking-wider inline-flex items-center gap-1.5 shadow-sm">
                          <Headphones className="w-3.5 h-3.5" />
                          <span>{currentHeroSlide.badgeText}</span>
                        </span>
                      ) : currentHeroSlide?.slideKind === 'video_highlight' ? (
                        <span className="px-3 py-1 rounded-lg bg-white/95 text-slate-900 font-bold uppercase tracking-wider inline-flex items-center gap-1.5 backdrop-blur-xs border border-blue-200/80 shadow-xs">
                          <Film className="w-3.5 h-3.5 text-[#245BFF]" />
                          <span>{currentHeroSlide.badgeText}</span>
                        </span>
                      ) : (
                        <span className="px-3 py-1 rounded-lg bg-white/95 text-slate-900 font-bold uppercase tracking-wider inline-flex items-center gap-1.5 backdrop-blur-xs border border-blue-200/80 shadow-xs">
                          <ImageIcon className="w-3.5 h-3.5 text-[#245BFF]" />
                          <span>{currentHeroSlide?.badgeText || 'SPORTECH STUDIO STAGE'}</span>
                        </span>
                      ))}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <ShareButton
                      variant="icon"
                      size="xs"
                      title="Share this highlight"
                      payload={
                        currentHeroSlide?.talkRef
                          ? buildPodcastEpisodeSharePayload(currentHeroSlide.talkRef)
                          : currentHeroSlide?.showcaseRef
                          ? buildShowcaseSharePayload(currentHeroSlide.showcaseRef)
                          : portalSharePayload
                      }
                    />
                    {isStaff && currentHeroSlide?.showcaseRef && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="flex items-center gap-1 bg-white/95 border border-blue-200/80 rounded-xl p-1 backdrop-blur-xs shadow-xs"
                      >
                        <button
                          type="button"
                          onClick={() => setEditingOverlayItem(currentHeroSlide.showcaseRef!)}
                          title="Edit badge, text & buttons on this image"
                          className="px-2 py-1 rounded-lg hover:bg-blue-50 text-slate-800 hover:text-[#245BFF] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
                        >
                          <Edit3 className="w-3 h-3" />
                          <span className="hidden sm:inline">Text &amp; Buttons</span>
                        </button>
                        {!currentHeroSlide.showcaseRef.id.startsWith('talk_hl_') &&
                          !currentHeroSlide.showcaseRef.id.startsWith('talk_short_') && (
                          <button
                            type="button"
                            onClick={() => setDeleteShowcaseTarget(currentHeroSlide.showcaseRef!)}
                            title="Delete uploaded slide"
                            aria-label="Delete uploaded slide"
                            className="p-1 rounded-lg hover:bg-red-50 text-slate-600 hover:text-red-600 cursor-pointer transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}

                    {heroSlides.length > 1 && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="flex items-center gap-1 bg-white/95 border border-blue-200/80 rounded-xl px-1.5 py-1 backdrop-blur-xs shadow-xs"
                      >
                        <button
                          type="button"
                          onClick={handlePrevHeroSlide}
                          aria-label="Previous highlight"
                          className="p-1 rounded-lg hover:bg-blue-50 text-slate-800 hover:text-[#245BFF] cursor-pointer transition-colors"
                        >
                          <ChevronLeft className="w-3.5 h-3.5" />
                        </button>
                        <span className="text-[11px] font-bold text-slate-800 px-1 tabular-nums">
                          {String(safeSlideIndex + 1).padStart(2, '0')}/
                          {String(heroSlides.length).padStart(2, '0')}
                        </span>
                        <button
                          type="button"
                          onClick={handleNextHeroSlide}
                          aria-label="Next highlight"
                          className="p-1 rounded-lg hover:bg-blue-50 text-slate-800 hover:text-[#245BFF] cursor-pointer transition-colors"
                        >
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}

                    {(currentHeroSlide?.slideKind === 'video_highlight' ||
                      currentHeroSlide?.slideKind === 'live_talk' ||
                      currentHeroSlide?.slideKind === 'audio_episode' ||
                      currentHeroSlide?.talkRef) && (
                      <span
                        className={`w-9 h-9 rounded-full text-white flex items-center justify-center shadow-md group-hover:scale-110 transition-transform ${
                          currentHeroSlide?.isAudio ? 'bg-violet-600' : 'bg-[#245BFF]'
                        }`}
                      >
                        {currentHeroSlide?.isAudio ? (
                          <Headphones className="w-4 h-4" />
                        ) : (
                          <Play className="w-4 h-4 fill-current ml-0.5" />
                        )}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Clean White Footer Caption & Action Buttons Bar */}
              {(currentHeroSlide?.showOverlayText !== false ||
                (currentHeroSlide?.actionButtons && currentHeroSlide.actionButtons.length > 0)) && (
                <div className="shrink-0 bg-white border-t border-blue-100 px-4 sm:px-5 py-3 space-y-2">
                  {currentHeroSlide?.showOverlayText !== false && (
                    <div className="space-y-0.5">
                      {currentHeroSlide?.metaLine && (
                        <div className="text-[11px] font-bold uppercase tracking-wider text-[#245BFF] truncate tabular-nums">
                          {currentHeroSlide.metaLine}
                        </div>
                      )}
                      <h2 className="text-base sm:text-xl font-extrabold font-['Azonix'] leading-snug line-clamp-1 text-slate-950">
                        {currentHeroSlide?.title}
                      </h2>
                      {currentHeroSlide?.subtitle && (
                        <p className="text-xs text-slate-600 line-clamp-1">
                          {currentHeroSlide.subtitle}
                        </p>
                      )}
                    </div>
                  )}

                  {currentHeroSlide?.actionButtons && currentHeroSlide.actionButtons.length > 0 && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="flex flex-wrap items-center gap-2 pt-0.5"
                    >
                      {currentHeroSlide.actionButtons.map((btn) =>
                        renderShowcaseActionButton(btn, currentHeroSlide.showcaseRef)
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* ====================================================== */}
        {/* 2. VIDEO HIGHLIGHTS VISUAL BENTO SHOWREEL              */}
        {/* ====================================================== */}
        {streamMode !== 'audio' && (videoHighlights.length > 0 || fallbackPlayableTalks.length > 0 || (isStaff && verticalShortsAndReels.length === 0)) && (
          <section className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-stone-200 pb-4">
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.12em] text-violet-700 font-['Space_Grotesk']">
                  <Film className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {videoHighlights.length > 0 ? content.highlightsBadge : 'Featured Video Previews'}
                  </span>
                </div>
                <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-950 font-['Azonix'] tracking-tight">
                  {content.highlightsTitle}
                </h2>
              </div>

              {isStaff && onOpenTalkStudio && (
                <button
                  type="button"
                  onClick={onOpenTalkStudio}
                  className="px-4 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-900 border border-stone-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Video Highlight</span>
                </button>
              )}
            </div>

            {videoHighlights.length > 0 ? (
              <div className="space-y-5">
                {/* Lead Asymmetric Bento Grid (1 Large Left + up to 2 Right) */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
                  {(() => {
                    const lead = videoHighlights[0];
                    const leadThumb = resolveTalkVisualImage(lead.imageUrl, lead.videoUrl, lead.domain);
                    const sideItems = videoHighlights.slice(1, 3);
                    return (
                      <>
                        <article
                          onClick={() => setActiveShowcase(lead)}
                          className={`${
                            sideItems.length > 0 ? 'lg:col-span-7' : 'lg:col-span-12'
                          } relative min-h-[260px] sm:min-h-[340px] lg:min-h-[400px] rounded-3xl overflow-hidden bg-slate-900 group cursor-pointer shadow-sm`}
                        >
                          {leadThumb ? (
                            <img
                              src={leadThumb}
                              alt={lead.title}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                            />
                          ) : (
                            <div className="w-full h-full bg-gradient-to-br from-slate-900 via-slate-800 to-violet-950" />
                          )}
                          <div className="absolute inset-0 bg-linear-to-t from-slate-950/92 via-slate-950/35 to-transparent" />
                          <div className="absolute top-4 left-4 right-4 z-[3] flex items-center justify-between gap-2">
                            <div>
                              {lead.showBadge !== false && lead.badgeText?.trim() && (
                                <span className="px-2.5 py-1 rounded-lg bg-white/95 text-slate-900 text-[10px] font-bold uppercase tracking-wider">
                                  {lead.badgeText.trim()}
                                </span>
                              )}
                            </div>
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className="flex items-center gap-1.5"
                            >
                              <ShareButton
                                variant="icon"
                                size="xs"
                                title={`Share ${lead.title}`}
                                payload={buildShowcaseSharePayload(lead)}
                              />
                              {isStaff && (
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => setEditingOverlayItem(lead)}
                                    className="px-2.5 py-1 rounded-lg bg-white/95 hover:bg-blue-600 text-slate-900 hover:text-white text-[11px] font-bold inline-flex items-center gap-1 shadow-xs cursor-pointer transition-colors"
                                  >
                                    <Edit3 className="w-3 h-3" />
                                    <span>Edit Text &amp; Buttons</span>
                                  </button>
                                  {!lead.id.startsWith('talk_hl_') && (
                                    <button
                                      type="button"
                                      onClick={() => setDeleteShowcaseTarget(lead)}
                                      aria-label="Delete highlight"
                                      className="p-1.5 rounded-lg bg-white/95 hover:bg-red-600 text-slate-700 hover:text-white shadow-xs cursor-pointer transition-colors"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                          <div className="absolute inset-0 flex items-center justify-center">
                            <span className="w-14 h-14 rounded-full bg-white/95 text-slate-950 flex items-center justify-center shadow-xl group-hover:scale-110 transition-transform">
                              <Play className="w-6 h-6 fill-current ml-0.5" />
                            </span>
                          </div>
                          {(lead.showOverlayText !== false || (lead.actionButtons && lead.actionButtons.length > 0)) && (
                            <div className="absolute bottom-5 left-5 right-5 text-white space-y-2 z-[3]">
                              {lead.showOverlayText !== false && (
                                <div className="space-y-1.5">
                                  <div className="text-[11px] font-semibold text-blue-300 uppercase tracking-wider flex flex-wrap items-center gap-2 tabular-nums">
                                    {lead.eyebrowText?.trim() ? (
                                      <span>{lead.eyebrowText.trim()}</span>
                                    ) : (
                                      <>
                                        <span>{getTalkDomainLabel(lead.domain)}</span>
                                        {lead.durationLabel && (
                                          <>
                                            <span className="opacity-50">·</span>
                                            <span>{lead.durationLabel}</span>
                                          </>
                                        )}
                                        {lead.speakerName && (
                                          <>
                                            <span className="opacity-50">·</span>
                                            <span>{lead.speakerName}</span>
                                          </>
                                        )}
                                      </>
                                    )}
                                  </div>
                                  <h3 className="text-xl sm:text-2xl font-extrabold font-['Azonix'] leading-tight line-clamp-2 text-white">
                                    {lead.title}
                                  </h3>
                                  {lead.caption && (
                                    <p className="text-xs text-slate-300 line-clamp-2 max-w-2xl">
                                      {lead.caption}
                                    </p>
                                  )}
                                </div>
                              )}
                              {lead.actionButtons && lead.actionButtons.length > 0 && (
                                <div
                                  onClick={(e) => e.stopPropagation()}
                                  className="flex flex-wrap items-center gap-2 pt-0.5"
                                >
                                  {lead.actionButtons.map((btn) => renderShowcaseActionButton(btn, lead))}
                                </div>
                              )}
                            </div>
                          )}
                        </article>

                        {sideItems.length > 0 && (
                          <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-5">
                            {sideItems.map((item) => {
                              const thumb = resolveTalkVisualImage(
                                item.imageUrl,
                                item.videoUrl,
                                item.domain
                              );
                              return (
                                <article
                                  key={item.id}
                                  onClick={() => setActiveShowcase(item)}
                                  className="relative min-h-[190px] rounded-2xl overflow-hidden bg-slate-900 group cursor-pointer shadow-sm"
                                >
                                  {thumb ? (
                                    <img
                                      src={thumb}
                                      alt={item.title}
                                      referrerPolicy="no-referrer"
                                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                                    />
                                  ) : (
                                    <div className="w-full h-full bg-gradient-to-br from-slate-900 via-slate-800 to-violet-950" />
                                  )}
                                  <div className="absolute inset-0 bg-linear-to-t from-slate-950/92 via-slate-950/35 to-transparent" />
                                  <div className="absolute top-3.5 left-3.5 right-3.5 z-[3] flex items-center justify-between gap-2">
                                    <div>
                                      {item.showBadge !== false && item.badgeText?.trim() && (
                                        <span className="px-2 py-0.5 rounded-lg bg-white/95 text-slate-900 text-[10px] font-bold uppercase tracking-wider">
                                          {item.badgeText.trim()}
                                        </span>
                                      )}
                                    </div>
                                    <div className="flex items-center gap-1.5">
                                      <ShareButton
                                        variant="icon"
                                        size="xs"
                                        title={`Share ${item.title}`}
                                        payload={buildShowcaseSharePayload(item)}
                                      />
                                      {isStaff && (
                                        <div
                                          onClick={(e) => e.stopPropagation()}
                                          className="flex items-center gap-1"
                                        >
                                          <button
                                            type="button"
                                            onClick={() => setEditingOverlayItem(item)}
                                            title="Edit text & buttons"
                                            className="p-1.5 rounded-lg bg-white/95 hover:bg-blue-600 text-slate-900 hover:text-white shadow-xs cursor-pointer transition-colors"
                                          >
                                            <Edit3 className="w-3.5 h-3.5" />
                                          </button>
                                          {!item.id.startsWith('talk_hl_') && (
                                            <button
                                              type="button"
                                              onClick={() => setDeleteShowcaseTarget(item)}
                                              title="Delete highlight"
                                              className="p-1.5 rounded-lg bg-white/95 hover:bg-red-600 text-slate-700 hover:text-white shadow-xs cursor-pointer transition-colors"
                                            >
                                              <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                          )}
                                        </div>
                                      )}
                                      <span className="w-10 h-10 rounded-full bg-white/95 text-slate-950 flex items-center justify-center shadow-md group-hover:scale-110 transition-transform">
                                        <Play className="w-4 h-4 fill-current ml-0.5" />
                                      </span>
                                    </div>
                                  </div>
                                  {(item.showOverlayText !== false || (item.actionButtons && item.actionButtons.length > 0)) && (
                                    <div className="absolute bottom-4 left-4 right-4 text-white space-y-1.5 z-[3]">
                                      {item.showOverlayText !== false && (
                                        <div className="space-y-1">
                                          <div className="text-[11px] font-semibold text-blue-300 truncate tabular-nums">
                                            {item.eyebrowText?.trim() ||
                                              `${getTalkDomainLabel(item.domain)}${
                                                item.durationLabel ? ` · ${item.durationLabel}` : ''
                                              }${item.speakerName ? ` · ${item.speakerName}` : ''}`}
                                          </div>
                                          <h3 className="text-base sm:text-lg font-bold font-['Azonix'] line-clamp-2 leading-snug text-white">
                                            {item.title}
                                          </h3>
                                        </div>
                                      )}
                                      {item.actionButtons && item.actionButtons.length > 0 && (
                                        <div
                                          onClick={(e) => e.stopPropagation()}
                                          className="flex flex-wrap items-center gap-1.5"
                                        >
                                          {item.actionButtons.map((btn) => renderShowcaseActionButton(btn, item))}
                                        </div>
                                      )}
                                    </div>
                                  )}
                                </article>
                              );
                            })}
                          </div>
                        )}
                      </>
                    );
                  })()}
                </div>

                {/* Additional Highlights Grid (Item 4+) */}
                {videoHighlights.length > 3 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                    {videoHighlights.slice(3).map((item) => {
                      const thumb = resolveTalkVisualImage(item.imageUrl, item.videoUrl, item.domain);
                      return (
                        <article
                          key={item.id}
                          onClick={() => setActiveShowcase(item)}
                          className="relative aspect-video rounded-2xl overflow-hidden bg-slate-900 group cursor-pointer shadow-xs"
                        >
                          {thumb ? (
                            <img
                              src={thumb}
                              alt={item.title}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                            />
                          ) : (
                            <div className="w-full h-full bg-gradient-to-br from-slate-900 via-slate-800 to-violet-950" />
                          )}
                          <div className="absolute inset-0 bg-linear-to-t from-slate-950/90 via-slate-950/30 to-transparent" />
                          <div className="absolute top-3 left-3 right-3 z-[3] flex items-center justify-between gap-2">
                            <div>
                              {item.showBadge !== false && item.badgeText?.trim() && (
                                <span className="px-2 py-0.5 rounded-lg bg-white/95 text-slate-900 text-[10px] font-bold uppercase tracking-wider">
                                  {item.badgeText.trim()}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5">
                              <ShareButton
                                variant="icon"
                                size="xs"
                                title={`Share ${item.title}`}
                                payload={buildShowcaseSharePayload(item)}
                              />
                              {isStaff && (
                                <div
                                  onClick={(e) => e.stopPropagation()}
                                  className="flex items-center gap-1"
                                >
                                  <button
                                    type="button"
                                    onClick={() => setEditingOverlayItem(item)}
                                    title="Edit text & buttons"
                                    className="p-1.5 rounded-lg bg-white/95 hover:bg-blue-600 text-slate-900 hover:text-white shadow-xs cursor-pointer transition-colors"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                  </button>
                                  {!item.id.startsWith('talk_hl_') && (
                                    <button
                                      type="button"
                                      onClick={() => setDeleteShowcaseTarget(item)}
                                      title="Delete highlight"
                                      className="p-1.5 rounded-lg bg-white/95 hover:bg-red-600 text-slate-700 hover:text-white shadow-xs cursor-pointer transition-colors"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              )}
                              <span className="w-9 h-9 rounded-full bg-white/95 text-slate-950 flex items-center justify-center shadow-md group-hover:scale-110 transition-transform">
                                <Play className="w-4 h-4 fill-current ml-0.5" />
                              </span>
                            </div>
                          </div>
                          {(item.showOverlayText !== false || (item.actionButtons && item.actionButtons.length > 0)) && (
                            <div className="absolute bottom-3.5 left-4 right-4 text-white space-y-1.5 z-[3]">
                              {item.showOverlayText !== false && (
                                <div className="space-y-1">
                                  <div className="text-[11px] font-medium text-blue-200 truncate tabular-nums">
                                    {item.eyebrowText?.trim() ||
                                      `${getTalkDomainLabel(item.domain)}${
                                        item.durationLabel ? ` · ${item.durationLabel}` : ''
                                      }${item.speakerName ? ` · ${item.speakerName}` : ''}`}
                                  </div>
                                  <h3 className="text-sm sm:text-base font-bold font-['Azonix'] line-clamp-2 text-white">
                                    {item.title}
                                  </h3>
                                </div>
                              )}
                              {item.actionButtons && item.actionButtons.length > 0 && (
                                <div
                                  onClick={(e) => e.stopPropagation()}
                                  className="flex flex-wrap items-center gap-1.5"
                                >
                                  {item.actionButtons.map((btn) => renderShowcaseActionButton(btn, item))}
                                </div>
                              )}
                            </div>
                          )}
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : fallbackPlayableTalks.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {fallbackPlayableTalks.map((talk) => {
                  const thumb = resolveTalkVisualImage(
                    talk.thumbnailUrl,
                    talk.recordingUrl || talk.streamUrl,
                    talk.domain
                  );
                  return (
                    <article
                      key={talk.id}
                      onClick={() => setActiveTalk(talk)}
                      className="relative aspect-video rounded-2xl overflow-hidden bg-slate-900 group cursor-pointer shadow-sm"
                    >
                      {thumb ? (
                        <img
                          src={thumb}
                          alt={talk.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        />
                      ) : (
                        <div className="w-full h-full bg-gradient-to-br from-slate-900 via-slate-800 to-violet-950" />
                      )}
                      <div className="absolute inset-0 bg-linear-to-t from-slate-950/92 via-slate-950/35 to-transparent" />
                      <div className="absolute top-3 right-3 flex items-center gap-1.5 z-[3]">
                        <ShareButton
                          variant="icon"
                          size="xs"
                          title={`Share ${talk.title}`}
                          payload={buildPodcastEpisodeSharePayload(talk)}
                        />
                        <span className="w-10 h-10 rounded-full bg-white/95 text-slate-950 flex items-center justify-center shadow-md group-hover:scale-110 transition-transform">
                          <Play className="w-4 h-4 fill-current ml-0.5" />
                        </span>
                      </div>
                      <div className="absolute bottom-4 left-4 right-4 text-white space-y-1">
                        <div className="text-[11px] font-semibold text-blue-200 truncate">
                          {getTalkDomainLabel(talk.domain)} · {talk.speakerName}
                        </div>
                        <h3 className="text-base font-bold font-['Azonix'] line-clamp-2 text-white">
                          {talk.title}
                        </h3>
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              isStaff &&
              onOpenTalkStudio && (
                <div className="p-6 sm:p-8 rounded-2xl bg-white border border-dashed border-stone-300 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <h3 className="text-base font-bold text-slate-900 font-['Azonix']">
                      Upload Video Highlights for Visitors
                    </h3>
                    <p className="text-xs text-slate-600 max-w-xl">
                      Use the Video Highlights Uploader inside Sportech Podcast Studio to add YouTube/Shorts clips, Vimeo/Drive highlights, or short MP4 reels here.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenTalkStudio}
                    className="px-4 py-2.5 rounded-xl bg-slate-950 hover:bg-violet-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Upload Highlight Now</span>
                  </button>
                </div>
              )
            )}
          </section>
        )}

        {/* ====================================================== */}
        {/* 2B. SHORTS & REELS (9:16 VERTICAL CREATOR SHELF)       */}
        {/* ====================================================== */}
        {streamMode !== 'audio' && verticalShortsAndReels.length > 0 && (
          <section className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-stone-200 pb-4">
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.12em] text-blue-700 font-['Space_Grotesk']">
                  <Smartphone className="w-3.5 h-3.5 shrink-0" />
                  <span>Vertical Studio Feed · 9:16 Portrait</span>
                </div>
                <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-950 font-['Azonix'] tracking-tight">
                  Shorts &amp; Creator Reels
                </h2>
              </div>
              <div className="text-xs font-medium text-slate-500 tabular-nums">
                {verticalShortsAndReels.length} vertical {verticalShortsAndReels.length === 1 ? 'clip' : 'clips'}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 sm:gap-5">
              {verticalShortsAndReels.map((item) => {
                const thumb = resolveTalkVisualImage(item.imageUrl, item.videoUrl, item.domain);
                const fmt = inferShowcaseContentFormat(item);
                const isTalkShort = item.id.startsWith('talk_short_');
                const linkedTalk = isTalkShort && item.linkedTalkId ? talks.find((t) => t.id === item.linkedTalkId) : undefined;
                return (
                  <article
                    key={item.id}
                    onClick={() => {
                      if (linkedTalk) {
                        openGuardedTalk(linkedTalk);
                      } else {
                        openGuardedShowcase(item);
                      }
                    }}
                    className="relative aspect-[9/16] rounded-2xl overflow-hidden bg-slate-950 group cursor-pointer shadow-xs hover:shadow-xl transition-all border border-stone-200"
                  >
                    {thumb ? (
                      <img
                        src={thumb}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-slate-900 via-slate-800 to-violet-950" />
                    )}
                    <div className="absolute inset-0 bg-linear-to-t from-slate-950/95 via-slate-950/25 to-slate-950/15" />

                    <div className="absolute top-2.5 left-2.5 right-2.5 z-[3] flex items-center justify-between gap-1.5">
                      <span className="px-2 py-0.5 rounded-lg bg-slate-950/85 text-white text-[10px] font-bold uppercase tracking-wider backdrop-blur-xs">
                        {getShowcaseContentFormatLabel(fmt)}
                      </span>
                      <div className="flex items-center gap-1">
                        <ShareButton
                          variant="icon"
                          size="xs"
                          title={`Share ${item.title}`}
                          payload={
                            linkedTalk
                              ? buildPodcastEpisodeSharePayload(linkedTalk)
                              : buildShowcaseSharePayload(item)
                          }
                        />
                        {isStaff && !isTalkShort && !item.id.startsWith('talk_hl_') && (
                          <div onClick={(e) => e.stopPropagation()} className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setEditingOverlayItem(item)}
                              title="Edit overlay"
                              className="p-1.5 rounded-lg bg-white/90 hover:bg-blue-600 text-slate-900 hover:text-white cursor-pointer"
                            >
                              <Edit3 className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteShowcaseTarget(item)}
                              title="Delete clip"
                              className="p-1.5 rounded-lg bg-white/90 hover:bg-red-600 text-slate-700 hover:text-white cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                      <span className="w-12 h-12 rounded-full bg-white/95 text-slate-950 flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform">
                        <Play className="w-5 h-5 fill-current ml-0.5" />
                      </span>
                    </div>

                    <div className="absolute bottom-3 left-3 right-3 z-[3] text-white space-y-1">
                      <div className="text-[10px] font-semibold text-blue-200 truncate tabular-nums">
                        {getTalkDomainLabel(item.domain)}
                        {item.durationLabel ? ` · ${item.durationLabel}` : ''}
                      </div>
                      <h3 className="text-xs sm:text-sm font-bold font-['Azonix'] line-clamp-2 leading-snug">
                        {item.title}
                      </h3>
                      {item.speakerName && (
                        <div className="text-[10px] text-slate-300 truncate">{item.speakerName}</div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {/* ====================================================== */}
        {/* 2C. AUDIO PODCASTS & SOUNDBITES STUDIO SHELF           */}
        {/* ====================================================== */}
        {streamMode !== 'video' && (audioTalksPool.length > 0 || audioSoundbites.length > 0 || (isStaff && streamMode === 'audio')) && (
          <section className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-stone-200 pb-4">
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.12em] text-violet-700 font-['Space_Grotesk']">
                  <Headphones className="w-3.5 h-3.5 shrink-0" />
                  <span>Pure Studio Listening · Episodes &amp; Soundbites</span>
                </div>
                <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-950 font-['Azonix'] tracking-tight">
                  Audio Podcasts
                </h2>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {streamMode !== 'audio' && (
                  <button
                    type="button"
                    onClick={() => handleSelectStreamMode('audio')}
                    className="px-3.5 py-2 rounded-xl bg-violet-50 hover:bg-violet-100 text-violet-800 border border-violet-200 text-xs font-bold cursor-pointer whitespace-nowrap"
                  >
                    Filter Audio Only
                  </button>
                )}
                {isStaff && onOpenTalkStudio && (
                  <button
                    type="button"
                    onClick={onOpenTalkStudio}
                    className="px-3.5 py-2 rounded-xl bg-slate-950 hover:bg-violet-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Audio Episode</span>
                  </button>
                )}
              </div>
            </div>

            {audioTalksPool.length === 0 && audioSoundbites.length === 0 ? (
              isStaff &&
              onOpenTalkStudio && (
                <div className="p-6 sm:p-8 rounded-2xl bg-white border border-dashed border-violet-300 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <h3 className="text-base font-bold text-slate-900 font-['Azonix']">
                      Publish Your First Audio Podcast or Soundbite
                    </h3>
                    <p className="text-xs text-slate-600 max-w-xl">
                      Record directly with your microphone in Sportech Podcast Studio, upload MP3/WAV soundbites, or paste Spotify, SoundCloud &amp; Apple Podcasts episode links.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenTalkStudio}
                    className="px-4 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
                  >
                    <Headphones className="w-4 h-4" />
                    <span>Open Audio Studio</span>
                  </button>
                </div>
              )
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
                {audioSoundbites.map((bite) => {
                  const thumb = resolveTalkVisualImage(bite.imageUrl, undefined, bite.domain);
                  return (
                    <article
                      key={`audio_bite_card_${bite.id}`}
                      onClick={() => openGuardedShowcase(bite)}
                      className="group cursor-pointer p-4 rounded-2xl bg-white border border-violet-200/80 hover:border-violet-400 shadow-2xs hover:shadow-md transition-all flex items-center gap-4"
                    >
                      <div className="relative w-20 h-20 sm:w-24 sm:h-24 rounded-xl overflow-hidden bg-slate-950 shrink-0">
                        {thumb ? (
                          <img
                            src={thumb}
                            alt={bite.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                          />
                        ) : (
                          <div className="w-full h-full bg-gradient-to-br from-slate-900 via-slate-800 to-violet-950" />
                        )}
                        <div className="absolute inset-0 bg-slate-950/30 flex items-center justify-center">
                          <span className="w-9 h-9 rounded-full bg-violet-600 text-white flex items-center justify-center shadow-md group-hover:scale-110 transition-transform">
                            <Headphones className="w-4 h-4" />
                          </span>
                        </div>
                      </div>

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="text-[11px] font-semibold text-violet-700 truncate tabular-nums">
                          Audio Soundbite · {getTalkDomainLabel(bite.domain)}
                          {bite.durationLabel ? ` · ${bite.durationLabel}` : ''}
                        </div>
                        <h3 className="text-sm font-bold text-slate-950 group-hover:text-violet-700 transition-colors line-clamp-2 font-['Azonix']">
                          {bite.title}
                        </h3>
                        {bite.speakerName && (
                          <div className="text-[11px] text-slate-500 truncate">{bite.speakerName}</div>
                        )}
                      </div>

                      <div className="flex flex-col items-end gap-1.5 shrink-0">
                        <div onClick={(e) => e.stopPropagation()} className="flex items-center gap-1">
                          <ShareButton
                            variant="outline"
                            size="xs"
                            title={`Share ${bite.title}`}
                            payload={buildShowcaseSharePayload(bite)}
                          />
                          {isStaff && !bite.id.startsWith('talk_hl_') && (
                            <>
                              <button
                                type="button"
                                onClick={() => setEditingOverlayItem(bite)}
                                title="Edit text & buttons"
                                className="p-1 rounded-lg bg-slate-100 hover:bg-blue-600 text-slate-600 hover:text-white cursor-pointer"
                              >
                                <Edit3 className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteShowcaseTarget(bite)}
                                title="Delete soundbite"
                                className="p-1 rounded-lg bg-slate-100 hover:bg-red-600 text-slate-600 hover:text-white cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </>
                          )}
                        </div>
                        <span className="px-2.5 py-1.5 rounded-xl bg-violet-600 group-hover:bg-violet-700 text-white text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap">
                          <Headphones className="w-3 h-3" />
                          <span>Listen</span>
                        </span>
                      </div>
                    </article>
                  );
                })}

                {audioTalksPool.map((talk) => {
                  const cover = resolveTalkVisualImage(talk.thumbnailUrl, undefined, talk.domain);
                  const epTag = formatEpisodeNumberTag(talk);
                  const fmtLabel = getPodcastFormatLabel(inferTalkFormat(talk), true);
                  return (
                    <article
                      key={`audio_ep_${talk.id}`}
                      onClick={() => openGuardedTalk(talk)}
                      className="group cursor-pointer p-4 rounded-2xl bg-white border border-stone-200 hover:border-violet-400 shadow-2xs hover:shadow-md transition-all flex items-center gap-4"
                    >
                      <div className="relative w-20 h-20 sm:w-24 sm:h-24 rounded-xl overflow-hidden bg-slate-950 shrink-0">
                        {cover ? (
                          <img
                            src={cover}
                            alt={talk.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                          />
                        ) : (
                          <div className="w-full h-full bg-gradient-to-br from-slate-900 via-slate-800 to-violet-950" />
                        )}
                        <div className="absolute inset-0 bg-slate-950/30 flex items-center justify-center">
                          <span className="w-9 h-9 rounded-full bg-violet-600 text-white flex items-center justify-center shadow-md group-hover:scale-110 transition-transform">
                            <Headphones className="w-4 h-4" />
                          </span>
                        </div>
                      </div>

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="text-[11px] font-semibold text-violet-700 truncate tabular-nums">
                          {fmtLabel}
                          {epTag ? ` · ${epTag}` : ''}
                          {talk.durationMinutes ? ` · ${talk.durationMinutes} min` : ''}
                        </div>
                        <h3 className="text-sm font-bold text-slate-950 group-hover:text-violet-700 transition-colors line-clamp-2 font-['Azonix']">
                          {talk.title}
                        </h3>
                        <div className="text-[11px] text-slate-500 truncate">
                          {talk.speakerName} · {inferTalkLanguage(talk)} ·{' '}
                          {getPodcastCategoryLabel(inferTalkCategory(talk), true)}
                          {talk.sportTopic ? ` · ${talk.sportTopic}` : ''}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <ShareButton
                          variant="outline"
                          size="xs"
                          title={`Share ${talk.title}`}
                          payload={buildPodcastEpisodeSharePayload(talk)}
                        />
                        <span className="px-3 py-1.5 rounded-xl bg-slate-950 group-hover:bg-violet-600 text-white text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap transition-colors">
                          <Headphones className="w-3.5 h-3.5" />
                          <span>Listen</span>
                        </span>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* ====================================================== */}
        {/* 3. UPCOMING EPISODES VISUAL POSTERS & EVENT FLYERS     */}
        {/* ====================================================== */}
        {((streamMode !== 'audio' && upcomingPosters.length > 0) || scheduledTalks.length > 0 || (isStaff && streamMode !== 'audio')) && (
          <section className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-stone-200 pb-4">
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.12em] text-amber-700 font-['Space_Grotesk']">
                  <ImageIcon className="w-3.5 h-3.5 shrink-0" />
                  <span>{content.upcomingBadge}</span>
                </div>
                <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-950 font-['Azonix'] tracking-tight">
                  {content.upcomingTitle}
                </h2>
              </div>

              {isStaff && onOpenTalkStudio && (
                <button
                  type="button"
                  onClick={onOpenTalkStudio}
                  className="px-4 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-900 border border-stone-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Upload Episode Poster</span>
                </button>
              )}
            </div>

            {upcomingPosters.length === 0 && scheduledTalks.length === 0 ? (
              isStaff &&
              onOpenTalkStudio && (
                <div className="p-6 sm:p-8 rounded-2xl bg-white border border-dashed border-stone-300 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <h3 className="text-base font-bold text-slate-900 font-['Azonix']">
                      Showcase Upcoming Episodes with Event Posters &amp; Flyers
                    </h3>
                    <p className="text-xs text-slate-600 max-w-xl">
                      Upload promotional graphics, guest speaker announcements, and schedules in Sportech Podcast Studio &rarr; Upcoming Posters.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenTalkStudio}
                    className="px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
                  >
                    <ImageIcon className="w-4 h-4" />
                    <span>Upload Episode Poster</span>
                  </button>
                </div>
              )
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {/* Admin-Uploaded Upcoming Posters — uniform 4:3 card framing so every poster fits cleanly */}
                {upcomingPosters.map((poster) => {
                  const posterImg = resolveTalkVisualImage(poster.imageUrl, undefined, poster.domain);
                  const customButtons = Array.isArray(poster.actionButtons) ? poster.actionButtons : [];
                  return (
                    <article
                      key={poster.id}
                      onClick={() => setActiveShowcase(poster)}
                      className="group cursor-pointer rounded-2xl bg-white border border-stone-200 overflow-hidden shadow-xs hover:shadow-lg transition-all flex flex-col justify-between"
                    >
                      <div className="relative w-full aspect-[4/3] bg-slate-950 overflow-hidden">
                        {posterImg ? (
                          <>
                            <img
                              src={posterImg}
                              alt=""
                              aria-hidden="true"
                              referrerPolicy="no-referrer"
                              className="absolute inset-0 w-full h-full object-cover scale-110 blur-2xl opacity-50 brightness-50"
                            />
                            <img
                              src={posterImg}
                              alt={poster.title}
                              referrerPolicy="no-referrer"
                              className={`relative z-[1] w-full h-full object-contain px-2 pt-2 ${
                                poster.showOverlayText !== false ? 'pb-16' : 'pb-2'
                              } group-hover:scale-[1.03] transition-transform duration-500`}
                            />
                          </>
                        ) : (
                          <div className="w-full h-full bg-gradient-to-br from-slate-900 via-slate-800 to-violet-950 flex items-center justify-center">
                            <ImageIcon className="w-9 h-9 text-violet-300/60" />
                          </div>
                        )}
                        {poster.showOverlayText !== false && (
                          <div className="absolute inset-x-0 bottom-0 h-32 bg-linear-to-t from-slate-950 via-slate-950/80 to-transparent z-[2]" />
                        )}

                        <div className="absolute top-3 left-3 right-3 z-[3] flex items-center justify-between gap-2">
                          <div>
                            {poster.showBadge !== false && poster.badgeText?.trim() && (
                              <span className="px-2.5 py-1 rounded-lg bg-white/95 text-slate-900 text-[10px] font-bold uppercase tracking-wider shadow-xs">
                                {poster.badgeText.trim()}
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5">
                            <ShareButton
                              variant="icon"
                              size="xs"
                              title={`Share ${poster.title}`}
                              payload={buildShowcaseSharePayload(poster)}
                            />
                            {isStaff && (
                              <div
                                onClick={(e) => e.stopPropagation()}
                                className="flex items-center gap-1"
                              >
                                <button
                                  type="button"
                                  onClick={() => setEditingOverlayItem(poster)}
                                  title="Edit text & buttons on poster"
                                  className="px-2.5 py-1.5 rounded-xl bg-white/95 hover:bg-blue-600 text-slate-900 hover:text-white text-[11px] font-bold inline-flex items-center gap-1 shadow-xs cursor-pointer transition-colors"
                                >
                                  <Edit3 className="w-3 h-3" />
                                  <span>Edit Text &amp; Buttons</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteShowcaseTarget(poster)}
                                  title="Delete poster"
                                  aria-label="Delete poster"
                                  className="p-1.5 rounded-xl bg-white/95 hover:bg-red-600 text-slate-700 hover:text-white shadow-xs cursor-pointer transition-colors"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}

                            <span className="p-2 rounded-xl bg-slate-950/80 text-white inline-flex items-center justify-center backdrop-blur-xs opacity-90 group-hover:opacity-100">
                              <ArrowUpRight className="w-4 h-4" />
                            </span>
                          </div>
                        </div>

                        {poster.showOverlayText !== false && (
                          <div className="absolute bottom-3.5 left-4 right-4 z-[3] text-white space-y-1">
                            {poster.eventDateLabel && (
                              <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5 tabular-nums">
                                <Calendar className="w-3.5 h-3.5 shrink-0" />
                                <span>{poster.eventDateLabel}</span>
                              </div>
                            )}
                            <h3 className="text-base sm:text-lg font-extrabold font-['Azonix'] line-clamp-2 leading-snug text-white">
                              {poster.title}
                            </h3>
                          </div>
                        )}
                      </div>

                      {(poster.showOverlayText !== false || customButtons.length > 0) && (
                        <div className="p-4 space-y-2.5">
                          {poster.showOverlayText !== false && (
                            <div className="space-y-1.5">
                              <div className="text-[11px] font-medium text-slate-500 truncate">
                                {poster.eyebrowText?.trim() ||
                                  `${getTalkDomainLabel(poster.domain)} · ${(
                                    poster.targetApps || ['all']
                                  )
                                    .map(getTalkTargetAppLabel)
                                    .join(' · ')}`}
                              </div>
                              {poster.speakerName && (
                                <div className="text-xs font-bold text-slate-900 truncate">
                                  {poster.speakerName}
                                  {poster.speakerRole ? (
                                    <span className="font-normal text-slate-600">
                                      {' '}
                                      · {poster.speakerRole}
                                    </span>
                                  ) : null}
                                </div>
                              )}
                              {poster.caption && (
                                <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                                  {poster.caption}
                                </p>
                              )}
                            </div>
                          )}

                          {customButtons.length > 0 && (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className="flex flex-wrap items-center gap-2 pt-0.5"
                            >
                              {customButtons.map((btn) => renderShowcaseActionButton(btn, poster))}
                            </div>
                          )}
                        </div>
                      )}
                    </article>
                  );
                })}

                {/* Scheduled Upcoming Live Talks */}
                {scheduledTalks.map((talk) => {
                  const thumb = resolveTalkVisualImage(
                    talk.thumbnailUrl,
                    talk.streamUrl,
                    talk.domain
                  );
                  return (
                    <article
                      key={`upcoming_talk_${talk.id}`}
                      onClick={() => setActiveTalk(talk)}
                      className="group cursor-pointer rounded-2xl bg-white border border-stone-200 overflow-hidden shadow-xs hover:shadow-lg transition-all flex flex-col justify-between"
                    >
                      <div className="relative w-full aspect-[4/3] bg-slate-950 overflow-hidden">
                        {thumb ? (
                          <img
                            src={thumb}
                            alt={talk.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                          />
                        ) : (
                          <div className="w-full h-full bg-gradient-to-br from-slate-900 via-slate-800 to-violet-950" />
                        )}
                        <div className="absolute inset-0 bg-linear-to-t from-slate-950/92 via-slate-950/30 to-transparent" />
                        <div className="absolute top-3 right-3 z-[3]">
                          <ShareButton
                            variant="icon"
                            size="xs"
                            title={`Share ${talk.title}`}
                            payload={buildPodcastEpisodeSharePayload(talk)}
                          />
                        </div>
                        <div className="absolute bottom-4 left-4 right-4 text-white space-y-1">
                          <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5 tabular-nums">
                            <Calendar className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              {talk.autoStartOnYouTubeLive
                                ? 'YouTube Studio Auto-Live Ready'
                                : talk.scheduledStart
                                ? `${formatScheduledDateTime(talk.scheduledStart)} · ${formatCountdownUntil(
                                    talk.scheduledStart
                                  )}`
                                : 'Upcoming Live Session'}
                            </span>
                          </div>
                          <h3 className="text-base sm:text-lg font-extrabold font-['Azonix'] line-clamp-2 leading-snug text-white">
                            {talk.title}
                          </h3>
                        </div>
                      </div>

                      <div className="p-4 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 truncate">
                            {talk.speakerName}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {talk.speakerRole} · {getTalkDomainLabel(talk.domain)}
                          </div>
                        </div>
                        <span className="px-3 py-1.5 rounded-xl bg-slate-900 group-hover:bg-blue-600 text-white text-xs font-bold shrink-0 whitespace-nowrap transition-colors">
                          Enter Stage
                        </span>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* ====================================================== */}
        {/* 4. FILTERABLE ALL SPORTECH TALKS DIRECTORY             */}
        {/* ====================================================== */}
        <section id="sportech-talks-directory" className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-stone-200 pb-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.12em] text-slate-600 font-['Space_Grotesk']">
                <Sparkles className="w-3.5 h-3.5 text-violet-600 shrink-0" />
                <span>{content.directoryBadge}</span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-950 font-['Azonix'] tracking-tight">
                {streamMode === 'video'
                  ? 'Video Podcasts & Reels Directory'
                  : streamMode === 'audio'
                  ? 'Audio Podcasts & Soundbites Directory'
                  : content.directoryTitle}
              </h2>
            </div>
            <div className="text-xs font-medium text-slate-500 tabular-nums">
              Showing {visibleTalks.length} {visibleTalks.length === 1 ? 'episode' : 'episodes'}
            </div>
          </div>

          {/* Interactive Filters Toolbar */}
          <div className="p-4 sm:p-5 rounded-2xl bg-white border border-stone-200 shadow-xs space-y-4">
            {/* Stream Kind & Domain Filter Row */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-stone-100 pb-3.5">
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => handleSelectStreamMode('all')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer whitespace-nowrap transition-colors ${
                    streamMode === 'all'
                      ? 'bg-slate-950 text-white'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                  }`}
                >
                  All Streams ({directoryVideoCount + directoryAudioCount})
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectStreamMode('video')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                    streamMode === 'video'
                      ? 'bg-blue-600 text-white'
                      : 'bg-blue-50 hover:bg-blue-100 text-blue-800'
                  }`}
                >
                  <Film className="w-3.5 h-3.5" />
                  <span>Video Podcasts ({directoryVideoCount})</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectStreamMode('audio')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                    streamMode === 'audio'
                      ? 'bg-violet-600 text-white'
                      : 'bg-violet-50 hover:bg-violet-100 text-violet-800'
                  }`}
                >
                  <Headphones className="w-3.5 h-3.5" />
                  <span>Audio Podcasts ({directoryAudioCount})</span>
                </button>
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                <button
                  type="button"
                  onClick={() => setPodcastFormatFilter('all')}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                    podcastFormatFilter === 'all'
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
                  }`}
                >
                  All Formats
                </button>
                {(streamMode === 'video'
                  ? PODCAST_VIDEO_FORMAT_OPTIONS
                  : streamMode === 'audio'
                  ? PODCAST_AUDIO_FORMAT_OPTIONS
                  : ALL_PODCAST_FORMAT_OPTIONS
                ).map((fmt) => (
                  <button
                    key={fmt.id}
                    type="button"
                    onClick={() => setPodcastFormatFilter(fmt.id)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                      podcastFormatFilter === fmt.id
                        ? fmt.mediaKind === 'audio'
                          ? 'bg-violet-600 text-white'
                          : 'bg-blue-600 text-white'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
                    }`}
                  >
                    {fmt.shortLabel}
                  </button>
                ))}
              </div>
            </div>

            {/* Primary Dropdown Arrangement Bar: Language, Podcast Track, Sport / Tech Focus & Group By */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-0.5">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Language
                </label>
                <select
                  value={selectedLanguage}
                  onChange={(e) => setSelectedLanguage(e.target.value as 'all' | PodcastLanguage)}
                  aria-label="Filter podcasts by language"
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-900 focus:outline-none focus:border-blue-600 focus:bg-white"
                >
                  <option value="all">All Languages (English · Luganda · Swahili)</option>
                  {PODCAST_LANGUAGES.map((lang) => (
                    <option key={lang} value={lang}>
                      {lang}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Podcast Category
                </label>
                <select
                  value={selectedCategory}
                  onChange={(e) => handleCategoryDropdownChange(e.target.value as 'all' | PodcastCategory)}
                  aria-label="Filter podcasts by category"
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-900 focus:outline-none focus:border-blue-600 focus:bg-white"
                >
                  <option value="all">All Categories (Tech · Sports · Sports Tech)</option>
                  {PODCAST_CATEGORY_OPTIONS.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  {selectedCategory === 'tech'
                    ? 'Tech Focus / Custom Topic'
                    : selectedCategory === 'sports' || selectedCategory === 'sports_tech'
                    ? 'Sport Discipline'
                    : 'Sport / Tech Focus'}
                </label>
                <select
                  value={selectedSportTopic}
                  onChange={(e) => setSelectedSportTopic(e.target.value)}
                  aria-label="Filter podcasts by sport or focus topic"
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-900 focus:outline-none focus:border-blue-600 focus:bg-white"
                >
                  <option value="all">
                    {selectedCategory === 'tech'
                      ? 'All Tech Topics'
                      : selectedCategory === 'sports' || selectedCategory === 'sports_tech'
                      ? 'All Sports'
                      : 'All Sports & Tech Topics'}
                  </option>
                  {selectedCategory === 'tech' ? (
                    techFilterList.map((topic) => (
                      <option key={topic} value={topic}>
                        {topic}
                      </option>
                    ))
                  ) : selectedCategory === 'sports' || selectedCategory === 'sports_tech' ? (
                    sportFilterList.map((sport) => (
                      <option key={sport} value={sport}>
                        {sport}
                      </option>
                    ))
                  ) : (
                    <>
                      <optgroup label="Sports (Sports & Sports Tech Podcasts)">
                        {sportFilterList.map((sport) => (
                          <option key={`sp_${sport}`} value={sport}>
                            {sport}
                          </option>
                        ))}
                      </optgroup>
                      <optgroup label="Tech Topics (Tech Podcasts)">
                        {techFilterList.map((topic) => (
                          <option key={`tc_${topic}`} value={topic}>
                            {topic}
                          </option>
                        ))}
                      </optgroup>
                    </>
                  )}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Group Sessions By
                </label>
                <select
                  value={groupBy}
                  onChange={(e) =>
                    setGroupBy(e.target.value as 'category' | 'language' | 'sport' | 'none')
                  }
                  aria-label="Group podcast sessions"
                  className="w-full px-3 py-2 rounded-xl bg-blue-50/70 border border-blue-200 text-xs font-bold text-slate-900 focus:outline-none focus:border-blue-600 focus:bg-white"
                >
                  <option value="category">Track (Tech · Sports · Sports Tech)</option>
                  <option value="language">Language (English · Luganda · Swahili)</option>
                  <option value="sport">Sport / Focus Topic</option>
                  <option value="none">All Episodes (Single Grid)</option>
                </select>
              </div>
            </div>
          </div>

          {/* Talks Grid (Grouped or Flat) */}
          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {[1, 2, 3, 4, 5, 6].map((idx) => (
                <div key={idx} className="h-80 rounded-2xl bg-white border border-stone-200 animate-pulse" />
              ))}
            </div>
          ) : visibleTalks.length === 0 ? (
            <div className="p-12 rounded-3xl bg-white border border-stone-200 text-center space-y-3">
              {streamMode === 'audio' ? (
                <Headphones className="w-12 h-12 text-violet-300 mx-auto" />
              ) : (
                <Mic className="w-12 h-12 text-slate-300 mx-auto" />
              )}
              <h3 className="text-lg font-bold text-slate-900 font-['Azonix']">
                No {streamMode === 'audio' ? 'Audio' : streamMode === 'video' ? 'Video' : 'Podcast'} Episodes Match Your Filter
              </h3>
              <p className="text-xs text-slate-600 max-w-md mx-auto leading-relaxed">
                Try clearing the Language, Category, Sport, or Format dropdowns to browse all sessions.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setStreamMode('all');
                    setPodcastFormatFilter('all');
                    setSelectedLanguage('all');
                    setSelectedCategory('all');
                    setSelectedSportTopic('all');
                  }}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold cursor-pointer"
                >
                  Reset Filters
                </button>
                {isStaff && onOpenTalkStudio && (
                  <button
                    type="button"
                    onClick={onOpenTalkStudio}
                    className="px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Create Podcast Episode</span>
                  </button>
                )}
              </div>
            </div>
          ) : (() => {
            const renderEpisodeCard = (talk: SportechTalk) => {
              const mediaKind = inferTalkMediaKind(talk);
              const podcastFmt = inferTalkFormat(talk);
              const isAudio = mediaKind === 'audio';
              const isVertical = isVerticalPodcastFormat(podcastFmt, undefined, talk.recordingUrl || talk.streamUrl);
              const epTag = formatEpisodeNumberTag(talk);
              const langLabel = inferTalkLanguage(talk);
              const catLabel = getPodcastCategoryLabel(inferTalkCategory(talk), true);
              const sportLabel = inferTalkSportTopic(talk);
              const visualImg = resolveTalkVisualImage(
                talk.thumbnailUrl,
                isAudio ? undefined : talk.recordingUrl || talk.streamUrl,
                talk.domain
              );
              return (
                <article
                  key={talk.id}
                  onClick={() => setActiveTalk(talk)}
                  className={`group cursor-pointer rounded-2xl bg-white border overflow-hidden flex flex-col justify-between transition-all shadow-xs hover:shadow-lg ${
                    talk.status === 'live'
                      ? 'border-red-400 ring-1 ring-red-200'
                      : isAudio
                      ? 'border-violet-200/80 hover:border-violet-500'
                      : 'border-stone-200 hover:border-blue-400'
                  }`}
                >
                  <div>
                    <div className="relative aspect-video overflow-hidden bg-slate-900">
                      {visualImg ? (
                        <img
                          src={visualImg}
                          alt={talk.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        />
                      ) : (
                        <div className="w-full h-full bg-gradient-to-br from-slate-900 via-slate-800 to-violet-950 flex items-center justify-center">
                          <Mic className="w-8 h-8 text-violet-300/60" />
                        </div>
                      )}
                      <div
                        className={`absolute inset-0 bg-linear-to-t ${
                          isAudio
                            ? 'from-slate-950/95 via-violet-950/45 to-transparent'
                            : 'from-slate-950/90 via-slate-950/25 to-transparent'
                        }`}
                      />

                      {talk.status === 'live' ? (
                        <div className="absolute top-3 left-3">
                          <span className="px-2.5 py-1 rounded-lg bg-red-600 text-white text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 shadow-xs">
                            <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping" />
                            <span>LIVE NOW</span>
                          </span>
                        </div>
                      ) : isAudio ? (
                        <div className="absolute top-3 left-3">
                          <span className="px-2.5 py-1 rounded-lg bg-violet-600/95 text-white text-[10px] font-bold uppercase tracking-wider inline-flex items-center gap-1 shadow-xs">
                            <Headphones className="w-3 h-3" />
                            <span>{getPodcastFormatLabel(podcastFmt, true)}</span>
                          </span>
                        </div>
                      ) : (
                        <div className="absolute top-3 left-3">
                          <span className="px-2.5 py-1 rounded-lg bg-slate-950/85 text-white text-[10px] font-bold uppercase tracking-wider inline-flex items-center gap-1 backdrop-blur-xs">
                            {isVertical ? (
                              <Smartphone className="w-3 h-3 text-blue-300" />
                            ) : (
                              <Film className="w-3 h-3 text-blue-300" />
                            )}
                            <span>{getPodcastFormatLabel(podcastFmt, true)}</span>
                          </span>
                        </div>
                      )}

                      <div className="absolute top-3 right-3 z-[3]">
                        <ShareButton
                          variant="icon"
                          size="xs"
                          title={`Share ${talk.title}`}
                          payload={buildPodcastEpisodeSharePayload(talk)}
                        />
                      </div>

                      <div className="absolute bottom-3 left-3.5 right-3.5 flex items-center justify-between text-[11px] text-white font-medium gap-2 tabular-nums">
                        <span className="truncate">
                          {langLabel} · {catLabel}
                          {sportLabel ? ` · ${sportLabel}` : ''}
                          {talk.status !== 'live' ? ` · ${getTalkStatusLabel(talk.status)}` : ''}
                          {talk.publicationStatus === 'draft' ? ' · Draft' : ''}
                        </span>
                        <span className="shrink-0 flex items-center gap-1 text-slate-200">
                          {talk.durationMinutes ? (
                            <>
                              <Clock className="w-3 h-3 text-blue-300" />
                              <span>{talk.durationMinutes} min</span>
                            </>
                          ) : talk.scheduledStart ? (
                            <>
                              <Calendar className="w-3 h-3 text-blue-300" />
                              <span>{formatScheduledDateTime(talk.scheduledStart)}</span>
                            </>
                          ) : null}
                        </span>
                      </div>
                    </div>

                    <div className="p-5 space-y-2">
                      <div className="text-[11px] font-medium text-slate-500 truncate tabular-nums">
                        {epTag ? `${epTag} · ` : ''}
                        {(talk.targetApps || ['all']).map(getTalkTargetAppLabel).join(' · ')}
                      </div>
                      <h3 className="text-base sm:text-lg font-bold text-slate-900 group-hover:text-blue-600 transition-colors line-clamp-2 font-['Azonix']">
                        {talk.title}
                      </h3>
                      <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                        {talk.description || talk.topicTheme}
                      </p>
                    </div>
                  </div>

                  <div className="px-5 py-3.5 border-t border-stone-100 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5 truncate">
                        <UserCheck className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                        <span className="truncate">{talk.speakerName}</span>
                      </div>
                      <div className="text-[11px] text-slate-500 truncate flex items-center gap-1">
                        <span>{talk.speakerRole}</span>
                        {talk.speakerOrganization && (
                          <>
                            <span>·</span>
                            <Building2 className="w-3 h-3 inline shrink-0" />
                            <span className="truncate">{talk.speakerOrganization}</span>
                          </>
                        )}
                      </div>
                    </div>

                    <span
                      className={`px-3 py-1.5 rounded-xl text-white transition-colors text-xs font-bold flex items-center gap-1.5 shrink-0 whitespace-nowrap ${
                        isAudio
                          ? 'bg-violet-600 group-hover:bg-violet-700'
                          : 'bg-slate-950 group-hover:bg-blue-600'
                      }`}
                    >
                      {isAudio ? (
                        <Headphones className="w-3.5 h-3.5" />
                      ) : isVertical ? (
                        <Smartphone className="w-3.5 h-3.5" />
                      ) : (
                        <Play className="w-3.5 h-3.5 fill-current" />
                      )}
                      <span>
                        {talk.status === 'live'
                          ? 'Live'
                          : isAudio
                          ? 'Listen'
                          : podcastFmt === 'short'
                          ? 'Short'
                          : podcastFmt === 'reel'
                          ? 'Reel'
                          : 'Watch'}
                      </span>
                    </span>
                  </div>
                </article>
              );
            };

            if (groupBy === 'none') {
              return (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {visibleTalks.map(renderEpisodeCard)}
                </div>
              );
            }

            return (
              <div className="space-y-10">
                {groupedTalkSections.map((section) => (
                  <div key={section.key} className="space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 border-b border-stone-200 pb-3">
                      <div className="space-y-0.5 min-w-0">
                        <h3 className="text-lg sm:text-xl font-extrabold text-slate-950 font-['Azonix'] tracking-tight">
                          {section.title}
                        </h3>
                        <p className="text-xs text-slate-600">{section.description}</p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs font-semibold text-slate-500 tabular-nums">
                          {section.items.length} {section.items.length === 1 ? 'session' : 'sessions'}
                        </span>
                        {section.categoryId && selectedCategory === 'all' && (
                            <button
                              type="button"
                              onClick={() =>
                                handleCategoryDropdownChange(section.categoryId!)
                              }
                              className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                            >
                              Focus Track
                            </button>
                          )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                      {section.items.map(renderEpisodeCard)}
                    </div>
                  </div>
                ))}
              </div>
            );
          })()}
        </section>
        </>
        )}
      </main>

      {/* Complete Production 3-Tier Sportech Podcast Footer */}
      <footer className="bg-linear-to-b from-[#1e1b4b] via-[#172554] to-[#090f1d] text-white border-t border-white/10">
        {/* Tier 1: Broadcast Portal CTA & Episode Dispatch Newsletter */}
        <div className="border-b border-white/15">
          <div className="max-w-[1680px] 3xl:max-w-[1920px] mx-auto px-4 sm:px-6 lg:px-10 py-8 sm:py-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7 space-y-3">
              <p className="text-xs font-semibold text-violet-200 tracking-wide">
                Sportech Broadcast Division · Kampala Studio &amp; Live Streams
              </p>
              <h4 className="text-white font-bold text-lg sm:text-xl lg:text-2xl tracking-tight leading-snug text-balance max-w-2xl">
                Tune into East Africa’s coaches, sports technologists, and athlete leadership dialogues.
              </h4>
              <div className="pt-1 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    if (hasPodcastAccess) {
                      scrollToCatalogue();
                    } else {
                      onOpenAuthModal?.('signup');
                    }
                  }}
                  className="px-5 py-2.5 rounded-xl bg-white hover:bg-violet-50 text-[#172554] font-bold text-xs sm:text-sm transition-colors shadow-sm inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
                >
                  <span>{hasPodcastAccess ? 'Browse Episodes Directory' : 'Join Podcast Portal'}</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>
                {onOpenEnquiryModal && (
                  <button
                    type="button"
                    onClick={onOpenEnquiryModal}
                    className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white border border-white/20 font-semibold text-xs sm:text-sm transition-colors inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
                  >
                    <Mic className="w-4 h-4 text-violet-300 shrink-0" />
                    <span>Studio &amp; Guest Inquiries</span>
                  </button>
                )}
              </div>
            </div>

            <div className="lg:col-span-5 lg:flex lg:justify-end">
              <FooterNewsletterSignup
                sourceLabel="Sportech Podcast"
                title="Live Broadcast & Episode Alerts"
                description="Get notified when live shows, field highlights, and multi-language replays go live."
              />
            </div>
          </div>
        </div>

        {/* Tier 2: 12-Column Broadcast Directory */}
        <div className="max-w-[1680px] 3xl:max-w-[1920px] mx-auto px-4 sm:px-6 lg:px-10 py-10 sm:py-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
          {/* Column 1: Division + Borderless Group Logos, Studio Contact & Socials */}
          <div className="sm:col-span-2 lg:col-span-4 space-y-4">
            <div className="flex flex-wrap items-center gap-4 pb-3 border-b border-white/15">
              <SportechPodcastLogo variant="dark" size="md" showBorder={false} />
              <span className="h-6 w-px bg-white/20 hidden sm:inline-block" aria-hidden="true" />
              <SportechInnovationsLogo
                variant="dark"
                size="sm"
                showBorder={false}
                onClick={onBackToInnovations}
              />
            </div>
            {content.footerTagline && (
              <p className="text-xs sm:text-sm text-blue-100/90 max-w-md leading-relaxed">
                {content.footerTagline}
              </p>
            )}
            <div className="space-y-2 text-xs sm:text-sm text-blue-50">
              {content.footerLocation && (
                <div className="flex items-start gap-2.5">
                  <MapPin className="w-4 h-4 text-violet-300 shrink-0 mt-0.5" />
                  <span>{content.footerLocation}</span>
                </div>
              )}
              {content.footerContactEmail && (
                <div className="flex items-center gap-2.5 min-w-0">
                  <Mail className="w-4 h-4 text-violet-300 shrink-0" />
                  <a
                    href={sanitizeMailtoHref(content.footerContactEmail)}
                    className="hover:text-white underline underline-offset-4 min-w-0 break-all"
                  >
                    {content.footerContactEmail}
                  </a>
                </div>
              )}
              <div className="flex items-center gap-2.5 text-blue-100/85">
                <Clock className="w-4 h-4 text-violet-300 shrink-0" />
                <span>Broadcast Desk: Mon–Sat · 8:00 AM – 6:00 PM EAT</span>
              </div>
            </div>
            <div className="pt-1 space-y-2.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-violet-200">
                Connect With Us
              </div>
              <SocialLinks variant="footer" />
            </div>
          </div>

          {/* Column 2: Sportech Ecosystem & Navigation */}
          <div className="lg:col-span-3 space-y-4">
            <h4 className="text-xs font-bold uppercase tracking-wider text-violet-200 pb-2.5 border-b border-white/15">
              Sportech Ecosystem
            </h4>
            <ul className="space-y-2.5 text-xs sm:text-sm">
              {onBackToInnovations && (
                <li>
                  <button
                    type="button"
                    onClick={onBackToInnovations}
                    className="text-left text-blue-100/85 hover:text-white hover:underline underline-offset-4 transition-colors cursor-pointer"
                  >
                    Sportech Innovations
                  </button>
                </li>
              )}
              {canJumpToEducation && onEnterEducation && (
                <li>
                  <button
                    type="button"
                    onClick={onEnterEducation}
                    className="text-left text-blue-100/85 hover:text-white hover:underline underline-offset-4 transition-colors cursor-pointer"
                  >
                    Sportech Education
                  </button>
                </li>
              )}
              {onEnterShop && (
                <li>
                  <button
                    type="button"
                    onClick={onEnterShop}
                    className="text-left text-blue-100/85 hover:text-white hover:underline underline-offset-4 transition-colors cursor-pointer"
                  >
                    Sportech Shop
                  </button>
                </li>
              )}
              <li>
                <button
                  type="button"
                  onClick={() => {
                    if (hasPodcastAccess) {
                      scrollToCatalogue();
                    } else {
                      onOpenAuthModal?.('signup');
                    }
                  }}
                  className="text-left text-violet-300 font-bold hover:text-white hover:underline underline-offset-4 transition-colors cursor-pointer"
                >
                  Episodes Directory
                </button>
              </li>
              {onOpenDocsModal && (
                <li>
                  <button
                    type="button"
                    onClick={onOpenDocsModal}
                    className="text-left text-blue-100/85 hover:text-white hover:underline underline-offset-4 transition-colors cursor-pointer"
                  >
                    Documentation
                  </button>
                </li>
              )}
              {onOpenEnquiryModal && (
                <li>
                  <button
                    type="button"
                    onClick={onOpenEnquiryModal}
                    className="text-left text-blue-100/85 hover:text-white hover:underline underline-offset-4 transition-colors cursor-pointer"
                  >
                    Studio Enquiries
                  </button>
                </li>
              )}
            </ul>
          </div>

          {/* Column 3: Governance & Legal */}
          <div className="lg:col-span-2 space-y-4">
            <h4 className="text-xs font-bold uppercase tracking-wider text-violet-200 pb-2.5 border-b border-white/15">
              Governance &amp; Trust
            </h4>
            <ul className="space-y-2.5 text-xs sm:text-sm">
              <li>
                <button
                  type="button"
                  onClick={() => openPolicy('privacy')}
                  className="text-left text-blue-100/85 hover:text-white hover:underline underline-offset-4 transition-colors cursor-pointer"
                >
                  Privacy Policy
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => openPolicy('terms')}
                  className="text-left text-blue-100/85 hover:text-white hover:underline underline-offset-4 transition-colors cursor-pointer"
                >
                  Terms of Service
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => openPolicy('safeguarding')}
                  className="text-left text-blue-100/85 hover:text-white hover:underline underline-offset-4 transition-colors cursor-pointer"
                >
                  Broadcast Ethics
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => openPolicy('cookies')}
                  className="text-left text-blue-100/85 hover:text-white hover:underline underline-offset-4 transition-colors cursor-pointer"
                >
                  Cookie Preferences
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => openPolicy('accessibility')}
                  className="text-left text-blue-100/85 hover:text-white hover:underline underline-offset-4 transition-colors cursor-pointer"
                >
                  Accessibility
                </button>
              </li>
            </ul>
          </div>

          {/* Column 4: Podcast Studio Access */}
          <div className="lg:col-span-3 space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-violet-200 pb-2.5 border-b border-white/15">
              Podcast Studio Access
            </h4>
            {isStaff && onOpenTalkStudio ? (
              <button
                type="button"
                onClick={onOpenTalkStudio}
                className="w-full text-left p-3.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/20 transition-colors cursor-pointer space-y-1"
              >
                <div className="flex items-center justify-between gap-2 text-xs font-bold text-white">
                  <span className="flex items-center gap-1.5">
                    <Mic className="w-3.5 h-3.5 text-violet-300" />
                    <span>Open Podcast Studio</span>
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-violet-300" />
                </div>
                <p className="text-[11px] text-blue-100/85">
                  Publish live YouTube episodes, highlights &amp; upcoming posters
                </p>
              </button>
            ) : onOpenAuthModal && !hasPodcastAccess ? (
              <button
                type="button"
                onClick={() => onOpenAuthModal('signup')}
                className="w-full text-left p-3.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/20 transition-colors cursor-pointer space-y-1"
              >
                <div className="flex items-center justify-between gap-2 text-xs font-bold text-white">
                  <span className="flex items-center gap-1.5">
                    <Radio className="w-3.5 h-3.5 text-violet-300" />
                    <span>{user ? 'Unlock Podcast Access' : 'Get started'}</span>
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-violet-300" />
                </div>
                <p className="text-[11px] text-blue-100/85">
                  Register or log in inside Sportech Podcast for episodes &amp; live Q&amp;A
                </p>
              </button>
            ) : (
              <div className="p-3.5 rounded-xl bg-white/10 border border-white/15 space-y-1">
                <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                  <span>Podcast Access Active</span>
                </div>
                <p className="text-[11px] text-blue-100/85">
                  You have full access to live broadcasts, highlights &amp; replays.
                </p>
              </div>
            )}
            <div className="flex items-center gap-2 text-[11px] text-blue-200 pt-1">
              <ShieldCheck className="w-3.5 h-3.5 text-violet-300 shrink-0" />
              <span>Sportech Broadcast Division</span>
            </div>
          </div>
        </div>

        {/* Tier 3: Unified Legal Bottom Bar */}
        <FooterLegalBar
          copyrightPrefix={
            content.footerCopyright ||
            `© ${new Date().getFullYear()} Sportech Innovations · Sportech Podcast`
          }
          copyrightSuffix=""
          onCopyrightBrandClick={() => {
            closeAllHeaderMenus();
            if (user && isAdmin && onOpenAdminConsole) {
              onOpenAdminConsole();
              return;
            }
            onOpenAuthModal?.('signin', 'admin');
          }}
          onOpenPolicy={openPolicy}
          extraAction={
            onOpenEnquiryModal
              ? { label: 'Podcast & Guest Inquiries', onClick: onOpenEnquiryModal }
              : undefined
          }
          containerClassName="max-w-[1680px] 3xl:max-w-[1920px]"
        />
      </footer>

      {/* Episode Full Stage Modal */}
      <SportechTalkPlayerModal
        isOpen={Boolean(activeTalk) && hasPodcastAccess}
        talk={hasPodcastAccess ? activeTalk : null}
        isStaff={isStaff}
        onOpenAuthModal={onOpenAuthModal ? () => onOpenAuthModal('signin') : undefined}
        currentUser={
          user
            ? {
                uid: user.uid,
                displayName: profile?.displayName || user.displayName || user.email?.split('@')[0] || 'Member',
                email: user.email || undefined,
                role: isAdmin ? 'admin' : isEducator ? 'educator' : 'learner',
              }
            : null
        }
        onClose={() => setActiveTalk(null)}
      />

      {/* Video Highlight & Upcoming Poster Lightbox */}
      <TalkShowcaseLightboxModal
        item={hasPodcastAccess ? activeShowcase : null}
        linkedTalk={
          activeShowcase?.linkedTalkId
            ? talks.find((t) => t.id === activeShowcase.linkedTalkId) || null
            : null
        }
        isStaff={isStaff}
        onEditOverlay={(itemToEdit) => {
          setActiveShowcase(null);
          setEditingOverlayItem(itemToEdit);
        }}
        onOpenLinkedTalk={(linked) => setActiveTalk(linked)}
        onScrollToDirectory={scrollToCatalogue}
        onClose={() => setActiveShowcase(null)}
      />

      {/* Quick Overlay Text, Badge & Buttons CRUD Modal */}
      <TalkShowcaseOverlayEditorModal
        isOpen={Boolean(editingOverlayItem)}
        item={editingOverlayItem}
        onClose={() => setEditingOverlayItem(null)}
        onSaved={(saved) => {
          if (activeShowcase?.id === saved.id) setActiveShowcase(saved);
        }}
        onRequestDelete={(target) => {
          setEditingOverlayItem(null);
          setDeleteShowcaseTarget(target);
        }}
      />

      <ConfirmDialogModal
        isOpen={Boolean(deleteShowcaseTarget)}
        title="Delete Showcase Media"
        message={
          deleteShowcaseTarget
            ? `Permanently delete "${deleteShowcaseTarget.title}" and its custom text and buttons from Sportech Podcast?`
            : ''
        }
        confirmLabel="Delete"
        isProcessing={deletingShowcase}
        onConfirm={handleConfirmDeleteShowcase}
        onClose={() => {
          if (!deletingShowcase) setDeleteShowcaseTarget(null);
        }}
      />
      <LegalPolicyModal
        isOpen={legalModalOpen}
        initialTab={legalTab}
        onClose={() => setLegalModalOpen(false)}
        brandContext="Sportech Podcast"
      />
    </div>
  );
};

export const SportechPodcastPage = SportechTalksPage;
