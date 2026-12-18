import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Compass,
  Edit3,
  ExternalLink,
  GraduationCap,
  HeartHandshake,
  HelpCircle,
  Layers,
  LayoutGrid,
  LifeBuoy,
  LogOut,
  Mail,
  MapPin,
  Mic,
  Newspaper,
  ShieldCheck,
  ShoppingBag,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  CompanyCategory,
  Course,
  InnovationsGallerySlide,
  InnovationsHeroSlide,
  InnovationsNavItem,
  InnovationsNavSubItem,
  InnovationsServiceCarouselGroup,
  InnovationsServiceItem,
  NewsCategory,
  NewsTargetPlatform,
  PartnerLogo,
  ServiceCarouselCardAction,
  ServiceCarouselCardItem,
  ServiceId,
  ShopProduct,
  SportLogo,
  SportechInnovationsPageContent,
  SportechTalk,
  SportechTalkShowcaseItem,
} from '../types';
import {
  buildGetStartedServiceChecklist,
  DEFAULT_INNOVATIONS_NAV_ITEMS,
  DEFAULT_INNOVATIONS_PAGE_CONTENT,
  filterExploreNavItems,
  getCachedSiteContent,
  hydrateInnovationsNavItemVisuals,
  resolveInnovationsImage,
  sanitizeServiceCarousels,
  subscribeToSiteContentChanges,
} from '../utils/siteContent';
import { educationService } from '../services/educationService';
import { sportechTalksService } from '../services/sportechTalksService';
import { fetchShopProducts } from '../services/shop/shopProductsService';
import { getYouTubeThumbnailUrl } from '../utils/streamEmbed';
import { useAuth } from '../context/AuthContext';
import { openSafeExternalUrl, sanitizeMailtoHref, sanitizeSafeHref, SIGNED_OUT_EVENT } from '../utils/safeHelpers';
import {
  CardVisualCarousel,
  HeroVisualCarousel,
  SingleFrameCarousel,
  VisualCarouselCardItem,
} from '../components/innovations/VisualCarousel';
import { ServiceHighlightCarousel } from '../components/innovations/ServiceHighlightCarousel';
import { PlatformChooserModal } from '../components/modals/PlatformChooserModal';
import { SportechInnovationsLogo } from '../components/SportechInnovationsLogo';
import { PartnerLogosMarquee } from '../components/PartnerLogosMarquee';
import { ShareButton } from '../components/common/ShareButton';
import { buildInnovationsSharePayload } from '../utils/shareHelpers';
import { NewsPortalView } from '../components/innovations/NewsPortalView';
import { CompanyPortalView } from '../components/innovations/CompanyPortalView';
import { MembershipPortalView } from '../components/innovations/MembershipPortalView';
import { JoinOurTeamPortalView } from '../components/innovations/JoinOurTeamPortalView';
import { PageHeroBanner } from '../components/common/PageHeroBanner';
import { SocialLinks } from '../components/SocialLinks';
import { FooterNewsletterSignup, FooterLegalBar } from '../components/common/FooterPrimitives';
import { LegalPolicyModal, LegalPolicyTab } from '../components/modals/LegalPolicyModal';
import {
  topBarWrapper,
  topBarInset,
  topBarCapsule,
  topBarRow,
  topBarGhostButton,
  topBarMenuButton,
  topBarPrimaryButton,
  topBarAccountButton,
  topBarAvatar,
  topBarPhoneMenu,
  topBarPhoneMenuHeader,
  topBarPhoneMenuTitle,
  topBarPhoneMenuClose,
  topBarPhoneMenuBody,
  topBarPhoneMenuSection,
  topBarPhoneMenuRow,
} from '../components/common/topBarStyles';

interface SportechInnovationsPageProps {
  onEnterEducation: () => void;
  onEnterPodcast: () => void;
  onEnterShop?: () => void;
  openAuthModal?: (
    mode?: 'signin' | 'signup',
    service?: ServiceId,
    role?: 'learner' | 'educator' | 'admin',
    adminPlatform?: string,
    targetPlatform?: string
  ) => void;
  onOpenAdminEditor?: () => void;
  onManageNews?: () => void;
  onManageCompany?: () => void;
  onSelectEducationTarget?: (target?: ServiceId | 'verify-certificate') => void;
  onManageServiceCarousels?: () => void;
  onManagePartnerLogos?: () => void;
  onManageSportLogos?: () => void;
  onOpenEnquiryModal?: () => void;
  onOpenDashboard?: () => void;
  initialDivisionSlug?: string | null;
}

const getPageFallbackKind = (
  slug: string
): 'hero' | 'devices' | 'education' | 'company' | 'events' | 'team' | 'community' => {
  if (slug.includes('company')) return 'company';
  if (slug.includes('event') || slug.includes('news')) return 'events';
  if (slug.includes('team')) return 'team';
  if (slug.includes('support') || slug.includes('member')) return 'community';
  if (slug.includes('service')) return 'education';
  return 'hero';
};

const getNavIconBySlug = (slug: string): React.ComponentType<{ className?: string }> => {
  if (slug.includes('company')) return Building2;
  if (slug.includes('service')) return Layers;
  if (slug.includes('news')) return Newspaper;
  if (slug.includes('member')) return Award;
  if (slug.includes('team')) return Users;
  if (slug.includes('event')) return Calendar;
  if (slug.includes('support')) return HeartHandshake;
  return Compass;
};

export const SportechInnovationsPage: React.FC<SportechInnovationsPageProps> = ({
  onEnterEducation,
  onEnterPodcast,
  onEnterShop,
  openAuthModal,
  onOpenAdminEditor,
  onManageNews,
  onManageCompany,
  onSelectEducationTarget,
  onManageServiceCarousels,
  onManagePartnerLogos,
  onManageSportLogos,
  onOpenEnquiryModal,
  onOpenDashboard,
  initialDivisionSlug,
}) => {
  const { user, profile, isAdmin, isSuperAdmin, isEducator, logout } = useAuth();

  const [content, setContent] = useState<SportechInnovationsPageContent>(
    () => getCachedSiteContent().innovations || DEFAULT_INNOVATIONS_PAGE_CONTENT
  );
  const [navItems, setNavItems] = useState<InnovationsNavItem[]>(DEFAULT_INNOVATIONS_NAV_ITEMS);
  const [companyCategories, setCompanyCategories] = useState<CompanyCategory[]>([]);
  const [newsCategories, setNewsCategories] = useState<NewsCategory[]>([]);
  const [services, setServices] = useState<InnovationsServiceItem[]>([]);
  const [partnerLogos, setPartnerLogos] = useState<PartnerLogo[]>([]);
  const [loadingPartnerLogos, setLoadingPartnerLogos] = useState(true);
  const [sportLogos, setSportLogos] = useState<SportLogo[]>([]);
  const [loadingSportLogos, setLoadingSportLogos] = useState(true);
  const [liveCourses, setLiveCourses] = useState<Course[]>([]);
  const [liveTalks, setLiveTalks] = useState<SportechTalk[]>([]);
  const [liveTalkShowcase, setLiveTalkShowcase] = useState<SportechTalkShowcaseItem[]>([]);
  const [liveShopProducts, setLiveShopProducts] = useState<ShopProduct[]>([]);

  // null = Main Landing Overview Page; string slug = Dedicated Standalone Page for that Menu Item
  const [activePageSlug, setActivePageSlug] = useState<string | null>(() => {
    if (initialDivisionSlug) return initialDivisionSlug.trim().toLowerCase();
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    const div = params.get('division');
    return div ? div.trim().toLowerCase() : null;
  });
  const [activeCompanyTabSlug, setActiveCompanyTabSlug] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    if (params.get('division')?.trim().toLowerCase() !== 'company') return null;
    const tab = params.get('tab');
    return tab ? tab.trim().toLowerCase() : null;
  });
  const [activeNewsTabSlug, setActiveNewsTabSlug] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    if (params.get('division')?.trim().toLowerCase() !== 'news') return null;
    const tab = params.get('tab');
    return tab ? tab.trim().toLowerCase() : null;
  });
  const [activeMembershipTabSlug, setActiveMembershipTabSlug] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    if (params.get('division')?.trim().toLowerCase() !== 'membership') return null;
    const tab = params.get('tab');
    return tab ? tab.trim().toLowerCase() : null;
  });
  const [activeTeamTabSlug, setActiveTeamTabSlug] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    if (params.get('division')?.trim().toLowerCase() !== 'join-our-team') return null;
    const tab = params.get('tab');
    return tab ? tab.trim().toLowerCase() : null;
  });

  useEffect(() => {
    if (initialDivisionSlug) {
      setActivePageSlug(initialDivisionSlug.trim().toLowerCase());
    }
  }, [initialDivisionSlug]);

  const [menuOpen, setMenuOpen] = useState(false);
  const [hoveredNavId, setHoveredNavId] = useState<string | null>(null);
  const [mobileExpandedNavId, setMobileExpandedNavId] = useState<string | null>(null);
  const [helpDropdownOpen, setHelpDropdownOpen] = useState(false);
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [detailModalService, setDetailModalService] = useState<InnovationsServiceItem | null>(null);
  const [platformPickerOpen, setPlatformPickerOpen] = useState(false);
  const [openFaqId, setOpenFaqId] = useState<string | null>('faq-1');
  const [legalModalOpen, setLegalModalOpen] = useState(false);
  const [legalTab, setLegalTab] = useState<LegalPolicyTab>('privacy');
  const openPolicy = (tab: LegalPolicyTab) => {
    setLegalTab(tab);
    setLegalModalOpen(true);
  };

  const menuToggleRef = useRef<HTMLButtonElement>(null);
  const menuDesktopPanelRef = useRef<HTMLDivElement>(null);
  const menuMobilePanelRef = useRef<HTMLDivElement>(null);
  const helpMenuRef = useRef<HTMLDivElement>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const unsubLocal = subscribeToSiteContentChanges((all) => {
      if (all.innovations) setContent(all.innovations);
    });
    const unsubSite = educationService.subscribeAllSitePagesContent((all) => {
      if (all.innovations) setContent(all.innovations);
    });
    const unsubNav = educationService.subscribeInnovationsNavItems((items) => {
      setNavItems(items.map(hydrateInnovationsNavItemVisuals));
    });
    const unsubSvc = educationService.subscribeInnovationsServices((list) => {
      setServices(list);
    });
    const unsubCompanyCats = educationService.subscribeCompanyCategories((cats) => {
      setCompanyCategories(cats);
    });
    const unsubNewsCats = educationService.subscribeNewsCategories((cats) => {
      setNewsCategories(cats);
    });
    const unsubTalks = sportechTalksService.subscribeSportechTalks(
      (list) => setLiveTalks(list),
      { includeDrafts: false }
    );
    const unsubTalkShowcase = sportechTalksService.subscribeTalkShowcaseItems(
      (list) => setLiveTalkShowcase(list),
      { includeDrafts: false }
    );
    let active = true;
    educationService
      .getPartnerLogos()
      .then((list) => {
        if (active) setPartnerLogos(list);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingPartnerLogos(false);
      });
    educationService
      .getSportLogos()
      .then((list) => {
        if (active) setSportLogos(list);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingSportLogos(false);
      });
    educationService
      .getCourses()
      .then((list) => {
        if (active) {
          setLiveCourses(list.filter((c) => c.publicationStatus === 'published'));
        }
      })
      .catch(() => {});
    fetchShopProducts()
      .then((list) => {
        if (active) {
          setLiveShopProducts(list.filter((p) => p.isActive !== false));
        }
      })
      .catch(() => {});
    return () => {
      active = false;
      unsubLocal();
      unsubSite();
      unsubNav();
      unsubSvc();
      unsubCompanyCats();
      unsubNewsCats();
      unsubTalks();
      unsubTalkShowcase();
    };
  }, []);

  const closeMenu = () => {
    setMenuOpen(false);
    setHoveredNavId(null);
    setMobileExpandedNavId(null);
  };

  const closeAllHeaderMenus = () => {
    closeMenu();
    setHelpDropdownOpen(false);
    setUserDropdownOpen(false);
  };

  useEffect(() => {
    const isInside = (ref: React.RefObject<HTMLElement | null>, target: Node) =>
      Boolean(ref.current && ref.current.contains(target));

    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (helpDropdownOpen && !isInside(helpMenuRef, target)) {
        setHelpDropdownOpen(false);
      }
      if (userDropdownOpen && !isInside(userMenuRef, target)) {
        setUserDropdownOpen(false);
      }
      if (menuOpen) {
        const insideMenu =
          isInside(menuToggleRef, target) ||
          isInside(menuDesktopPanelRef, target) ||
          isInside(menuMobilePanelRef, target);
        if (!insideMenu) {
          closeMenu();
        }
      }
    };

    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeAllHeaderMenus();
        setDetailModalService(null);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [menuOpen, helpDropdownOpen, userDropdownOpen]);

  useEffect(() => {
    const handleSignedOut = () => {
      setActivePageSlug(null);
      closeAllHeaderMenus();
      setDetailModalService(null);
      setPlatformPickerOpen(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    window.addEventListener(SIGNED_OUT_EVENT, handleSignedOut);
    return () => {
      window.removeEventListener(SIGNED_OUT_EVENT, handleSignedOut);
    };
  }, []);

  const activeNavItems = useMemo(
    () =>
      [...navItems]
        .filter((item) => item.isActive !== false)
        .map(hydrateInnovationsNavItemVisuals)
        .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999)),
    [navItems]
  );

  const exploreNavItems = useMemo(
    () => filterExploreNavItems(activeNavItems),
    [activeNavItems]
  );

  const activeCompanyCategories = useMemo(
    () =>
      [...companyCategories]
        .filter((cat) => cat.isActive !== false)
        .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999)),
    [companyCategories]
  );

  const activeNewsCategories = useMemo(
    () =>
      [...newsCategories]
        .filter((cat) => cat.isActive !== false)
        .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999)),
    [newsCategories]
  );

  const activeServices = useMemo(
    () =>
      [...services]
        .filter((svc) => svc.isActive !== false)
        .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999)),
    [services]
  );

  const authSelectablePlatforms = useMemo(
    () => buildGetStartedServiceChecklist(activeServices, navItems),
    [activeServices, navItems]
  );

  const openServiceChooser = () => {
    closeAllHeaderMenus();
    setPlatformPickerOpen(true);
  };

  const handleChooseServiceAndContinue = (svc: InnovationsServiceItem) => {
    setPlatformPickerOpen(false);
    handleServiceAction(svc);
  };

  const handleFooterAdminSignIn = () => {
    closeAllHeaderMenus();
    if (user && isAdmin && onOpenAdminEditor) {
      onOpenAdminEditor();
      return;
    }
    openAuthModal?.('signin', undefined, 'admin', 'sportech-innovations', 'sportech-innovations');
  };

  const activeMenuPage = useMemo(() => {
    if (!activePageSlug) return null;
    return activeNavItems.find((item) => item.slug === activePageSlug) || null;
  }, [activeNavItems, activePageSlug]);

  const syncDivisionQueryParam = (
    slug: string | null,
    subTabOverride?: string | null
  ) => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    if (slug) {
      url.searchParams.set('division', slug);
    } else {
      url.searchParams.delete('division');
    }
    if (slug !== 'news') {
      url.searchParams.delete('story');
    }
    if (slug === 'company') {
      const resolvedTab = subTabOverride !== undefined ? subTabOverride : activeCompanyTabSlug;
      if (resolvedTab) {
        url.searchParams.set('tab', resolvedTab);
      } else {
        url.searchParams.delete('tab');
      }
    } else if (slug === 'news') {
      const resolvedTab = subTabOverride !== undefined ? subTabOverride : activeNewsTabSlug;
      if (resolvedTab && resolvedTab !== 'all') {
        url.searchParams.set('tab', resolvedTab);
      } else {
        url.searchParams.delete('tab');
      }
    } else if (slug === 'membership') {
      const resolvedTab = subTabOverride !== undefined ? subTabOverride : activeMembershipTabSlug;
      if (resolvedTab && resolvedTab !== 'all') {
        url.searchParams.set('tab', resolvedTab);
      } else {
        url.searchParams.delete('tab');
      }
    } else if (slug === 'join-our-team') {
      const resolvedTab = subTabOverride !== undefined ? subTabOverride : activeTeamTabSlug;
      if (resolvedTab && resolvedTab !== 'all') {
        url.searchParams.set('tab', resolvedTab);
      } else {
        url.searchParams.delete('tab');
      }
    } else {
      url.searchParams.delete('tab');
    }
    window.history.replaceState({}, '', url.toString());
  };

  const navigateToOverview = () => {
    closeMenu();
    setActivePageSlug(null);
    syncDivisionQueryParam(null, null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleEnterEducationClean = () => {
    closeMenu();
    syncDivisionQueryParam(null, null);
    onEnterEducation();
  };

  const handleEnterPodcastClean = () => {
    closeMenu();
    syncDivisionQueryParam(null, null);
    onEnterPodcast();
  };

  const handleEnterShopClean = () => {
    closeMenu();
    syncDivisionQueryParam(null, null);
    onEnterShop?.();
  };

  const navigateToMenuPage = (item: InnovationsNavItem, subTabOverride?: string | null) => {
    closeMenu();
    if (item.actionType === 'enter_education') {
      syncDivisionQueryParam(null, null);
      onEnterEducation();
      return;
    }
    if (item.actionType === 'enter_podcast') {
      syncDivisionQueryParam(null, null);
      onEnterPodcast();
      return;
    }
    if (item.actionType === 'enter_shop') {
      syncDivisionQueryParam(null, null);
      onEnterShop?.();
      return;
    }
    if (item.actionType === 'external_url' && item.targetValue) {
      openSafeExternalUrl(item.targetValue);
      return;
    }
    if (item.slug === 'company') {
      const resolved = subTabOverride !== undefined ? subTabOverride : null;
      setActiveCompanyTabSlug(resolved);
    }
    if (item.slug === 'news') {
      const resolved = subTabOverride !== undefined ? subTabOverride : 'all';
      setActiveNewsTabSlug(resolved);
    }
    if (item.slug === 'membership') {
      const resolved = subTabOverride !== undefined ? subTabOverride : 'all';
      setActiveMembershipTabSlug(resolved);
    }
    if (item.slug === 'join-our-team') {
      const resolved = subTabOverride !== undefined ? subTabOverride : 'all';
      setActiveTeamTabSlug(resolved);
    }
    setActivePageSlug(item.slug);
    syncDivisionQueryParam(
      item.slug,
      item.slug === 'company' ||
        item.slug === 'news' ||
        item.slug === 'membership' ||
        item.slug === 'join-our-team'
        ? subTabOverride ?? null
        : null
    );
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleServiceAction = (svc: InnovationsServiceItem) => {
    closeMenu();
    if (svc.actionType === 'enter_education') {
      handleEnterEducationClean();
      return;
    }
    if (svc.actionType === 'enter_podcast' || svc.id === 'svc-sportech-podcast') {
      handleEnterPodcastClean();
      return;
    }
    if (svc.actionType === 'enter_shop' || svc.id === 'svc-sportech-shop') {
      handleEnterShopClean();
      return;
    }
    if (svc.actionType === 'external_url' && svc.targetUrl) {
      openSafeExternalUrl(svc.targetUrl);
      return;
    }
    setDetailModalService(svc);
  };

  const handleSubItemAction = (parentItem: InnovationsNavItem, sub: InnovationsNavSubItem) => {
    closeMenu();
    if (sub.actionType === 'enter_education') {
      syncDivisionQueryParam(null, null);
      onEnterEducation();
      return;
    }
    if (sub.actionType === 'enter_podcast') {
      syncDivisionQueryParam(null, null);
      onEnterPodcast();
      return;
    }
    if (sub.actionType === 'enter_shop') {
      syncDivisionQueryParam(null, null);
      onEnterShop?.();
      return;
    }
    if (sub.actionType === 'enquiry') {
      if (onOpenEnquiryModal) onOpenEnquiryModal();
      return;
    }
    if (sub.actionType === 'external_url' && sub.targetValue) {
      openSafeExternalUrl(sub.targetValue);
      return;
    }
    const rawTarget = (sub.targetValue || '').trim();
    if (rawTarget.startsWith('company:')) {
      const subTabSlug = rawTarget.slice('company:'.length).trim().toLowerCase();
      const companyItem = activeNavItems.find((i) => i.slug === 'company') || parentItem;
      navigateToMenuPage(companyItem, subTabSlug || null);
      return;
    }
    if (rawTarget.startsWith('news:')) {
      const subTabSlug = rawTarget.slice('news:'.length).trim().toLowerCase();
      const newsItem = activeNavItems.find((i) => i.slug === 'news') || parentItem;
      navigateToMenuPage(newsItem, subTabSlug || 'all');
      return;
    }
    if (rawTarget.startsWith('membership:')) {
      const subTabSlug = rawTarget.slice('membership:'.length).trim().toLowerCase();
      const membershipItem = activeNavItems.find((i) => i.slug === 'membership') || parentItem;
      navigateToMenuPage(membershipItem, subTabSlug || 'all');
      return;
    }
    if (rawTarget.startsWith('join-our-team:')) {
      const subTabSlug = rawTarget.slice('join-our-team:'.length).trim().toLowerCase();
      const teamItem = activeNavItems.find((i) => i.slug === 'join-our-team') || parentItem;
      navigateToMenuPage(teamItem, subTabSlug || 'all');
      return;
    }
    const targetSlug = rawTarget || parentItem.slug;
    const targetItem = activeNavItems.find((i) => i.slug === targetSlug) || parentItem;
    navigateToMenuPage(targetItem);
  };

  const handleGallerySlideAction = (slide: InnovationsGallerySlide) => {
    if (slide.ctaAction === 'enter_podcast') {
      handleEnterPodcastClean();
      return;
    }
    if (slide.ctaAction === 'enter_shop') {
      handleEnterShopClean();
      return;
    }
    if (slide.ctaAction === 'signup') {
      if (user) handleEnterEducationClean();
      else openServiceChooser();
      return;
    }
    if (slide.ctaAction === 'enquiry') {
      if (onOpenEnquiryModal) onOpenEnquiryModal();
      return;
    }
    if (slide.ctaAction === 'external_url' && slide.targetUrl) {
      openSafeExternalUrl(slide.targetUrl);
      return;
    }
    handleEnterEducationClean();
  };

  const handleMenuPagePrimaryAction = (page: InnovationsNavItem) => {
    if (page.slug === 'membership' && !user) {
      openServiceChooser();
      return;
    }
    if (page.slug === 'join-our-team' || page.slug === 'support-us') {
      if (onOpenEnquiryModal) onOpenEnquiryModal();
      return;
    }
    handleEnterEducationClean();
  };

  const heroSlides: InnovationsHeroSlide[] = useMemo(() => {
    if (Array.isArray(content.heroSlides) && content.heroSlides.length > 0) {
      return content.heroSlides;
    }
    return [
      {
        id: 'hero-fallback',
        eyebrow: content.heroEyebrow,
        title: content.heroTitle,
        subtitle: content.heroSubtitle,
        imageUrl: content.heroBackdropUrl || '',
        ctaText: content.heroPrimaryCtaText || 'Open Sportech Education',
        ctaAction: 'enter_education',
      },
    ];
  }, [content]);

  const liveEducationCards: ServiceCarouselCardItem[] = useMemo(() => {
    const academyLabel = (serviceId: ServiceId): string => {
      if (serviceId === 'code-academy') return 'CODE ACADEMY';
      if (serviceId === 'athlete-education') return 'ATHLETE EDU';
      if (serviceId === 'coach-education') return 'COACH EDU';
      return 'REFEREES';
    };
    return [...liveCourses].map((course, idx) => ({
      id: `live-edu-${course.id}`,
      title: course.title,
      badgeText: academyLabel(course.serviceId),
      metaText: [course.category, course.level, course.duration].filter(Boolean).join(' · '),
      description:
        course.description ||
        (Array.isArray(course.learningObjectives)
          ? course.learningObjectives.join(' · ')
          : '') ||
        'Certified programme in Sportech Education.',
      imageUrl: resolveInnovationsImage(course.thumbnail),
      ctaLabel: 'Open Course',
      actionType: 'enter_education',
      targetUrl: course.serviceId,
      sortOrder: idx + 1,
      isActive: true,
    }));
  }, [liveCourses]);

  const livePodcastCards: ServiceCarouselCardItem[] = useMemo(() => {
    const cards: ServiceCarouselCardItem[] = [];
    const seenIds = new Set<string>();

    liveTalkShowcase.forEach((item) => {
      if (item.publicationStatus === 'draft') return;
      seenIds.add(item.id);
      const ytThumb = getYouTubeThumbnailUrl(item.videoUrl || '');
      cards.push({
        id: `live-pod-showcase-${item.id}`,
        title: item.title,
        badgeText:
          item.badgeText || (item.kind === 'video_highlight' ? 'HIGHLIGHT' : 'UPCOMING'),
        metaText: [item.speakerName, item.eventDateLabel || item.domain].filter(Boolean).join(' · '),
        description: item.caption || 'Watch and listen inside Sportech Podcast.',
        imageUrl: resolveInnovationsImage(item.imageUrl || ytThumb || ''),
        ctaLabel: 'Watch / Listen',
        actionType: 'enter_podcast',
        targetUrl: '',
        sortOrder: cards.length + 1,
        isActive: true,
      });
    });

    liveTalks.forEach((talk) => {
      if (talk.publicationStatus === 'draft' || seenIds.has(talk.id)) return;
      const ytThumb = getYouTubeThumbnailUrl(talk.streamUrl);
      cards.push({
        id: `live-pod-talk-${talk.id}`,
        title: talk.title,
        badgeText: talk.status === 'live' ? 'LIVE NOW' : (talk.domain || 'PODCAST').toUpperCase(),
        metaText: [
          talk.speakerName,
          talk.podcastFormat || talk.topicTheme,
          talk.durationMinutes ? `${talk.durationMinutes} min` : '',
        ]
          .filter(Boolean)
          .join(' · '),
        description: talk.description || 'Episode & broadcast session inside Sportech Podcast.',
        imageUrl: resolveInnovationsImage(talk.thumbnailUrl || ytThumb || ''),
        ctaLabel: 'Open Sportech Podcast',
        actionType: 'enter_podcast',
        targetUrl: '',
        sortOrder: cards.length + 1,
        isActive: true,
      });
    });

    return cards;
  }, [liveTalkShowcase, liveTalks]);

  const liveShopCards: ServiceCarouselCardItem[] = useMemo(() => {
    return [...liveShopProducts].map((product, idx) => ({
      id: `live-shop-${product.id}`,
      title: product.name,
      badgeText:
        typeof product.price === 'number' && product.price > 0
          ? `${product.currency || 'UGX'} ${product.price.toLocaleString()}`
          : product.sportName || 'GEAR',
      metaText: [product.sportName || product.sport, product.segmentName || product.segment]
        .filter(Boolean)
        .join(' · '),
      description: product.description || 'Performance equipment & apparel in Sportech Shop.',
      imageUrl: resolveInnovationsImage(product.imageUrl),
      ctaLabel: 'View in Shop',
      actionType: 'enter_shop',
      targetUrl: '',
      sortOrder: idx + 1,
      isActive: true,
    }));
  }, [liveShopProducts]);

  const visibleServiceCarousels: InnovationsServiceCarouselGroup[] = useMemo(() => {
    const cmsGroups = sanitizeServiceCarousels(content.serviceCarousels).filter(
      (group) => group.isActive !== false
    );

    const resolveLiveCardsForGroup = (group: InnovationsServiceCarouselGroup): ServiceCarouselCardItem[] | null => {
      const key = `${group.serviceKey || ''} ${group.title || ''}`.toLowerCase();
      if (group.ctaAction === 'enter_education' || key.includes('education') || key.includes('academy')) {
        return liveEducationCards;
      }
      if (group.ctaAction === 'enter_podcast' || key.includes('podcast') || key.includes('talk')) {
        return livePodcastCards;
      }
      if (group.ctaAction === 'enter_shop' || key.includes('shop') || key.includes('store') || key.includes('gear')) {
        return liveShopCards;
      }
      return null;
    };

    const hydratedGroups = cmsGroups.map((group) => {
      const liveCards = resolveLiveCardsForGroup(group);
      const cleanCustomCards = (group.cards || []).filter(
        (c) => c.isActive !== false && !String(c.imageUrl || '').startsWith('__DEFAULT_INNOVATIONS_')
      );
      if (liveCards !== null) {
        return {
          ...group,
          cards: liveCards.length > 0 ? liveCards : cleanCustomCards,
        };
      }
      return {
        ...group,
        cards: cleanCustomCards,
      };
    });

    const hasService = (targetAction: ServiceCarouselCardAction, keyword: string) =>
      hydratedGroups.some(
        (g) =>
          g.ctaAction === targetAction ||
          g.serviceKey.toLowerCase().includes(keyword) ||
          g.title.toLowerCase().includes(keyword)
      );

    if (!hasService('enter_education', 'education') && liveEducationCards.length > 0) {
      hydratedGroups.push({
        id: 'live-carousel-education',
        serviceKey: 'sportech-education',
        title: 'Sportech Education',
        subtitle: 'Live published courses across Code, Athlete, Coach, and Referees academies.',
        badgeText: 'EDUCATION',
        ctaLabel: 'Get Started',
        ctaAction: 'enter_education',
        direction: 'rtl',
        containerBgClass: 'bg-blue-600',
        sortOrder: 1,
        isActive: true,
        cards: liveEducationCards,
      });
    }

    if (!hasService('enter_podcast', 'podcast') && livePodcastCards.length > 0) {
      hydratedGroups.push({
        id: 'live-carousel-podcast',
        serviceKey: 'sportech-podcast',
        title: 'Sportech Podcast',
        subtitle: 'Latest broadcasts, panel sessions, and highlights from Sportech Podcast.',
        badgeText: 'PODCAST',
        ctaLabel: 'Get Started',
        ctaAction: 'enter_podcast',
        direction: 'ltr',
        containerBgClass: 'bg-indigo-600',
        sortOrder: 2,
        isActive: true,
        cards: livePodcastCards,
      });
    }

    if (!hasService('enter_shop', 'shop') && liveShopCards.length > 0) {
      hydratedGroups.push({
        id: 'live-carousel-shop',
        serviceKey: 'sportech-shop',
        title: 'Sportech Shop',
        subtitle: 'Active training gear and performance equipment published in Sportech Shop.',
        badgeText: 'SHOP',
        ctaLabel: 'Get Started',
        ctaAction: 'enter_shop',
        direction: 'rtl',
        containerBgClass: 'bg-slate-900',
        sortOrder: 3,
        isActive: true,
        cards: liveShopCards,
      });
    }

    return hydratedGroups.sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999));
  }, [content.serviceCarousels, liveEducationCards, livePodcastCards, liveShopCards]);

  const handleServiceCarouselAction = (
    actionType: ServiceCarouselCardAction,
    targetUrl?: string
  ) => {
    closeMenu();
    if (actionType === 'enter_podcast') {
      handleEnterPodcastClean();
      return;
    }
    if (actionType === 'enter_shop') {
      handleEnterShopClean();
      return;
    }
    if (actionType === 'open_chooser') {
      openServiceChooser();
      return;
    }
    if (actionType === 'enquiry') {
      if (onOpenEnquiryModal) onOpenEnquiryModal();
      return;
    }
    if (actionType === 'external_url' && targetUrl) {
      openSafeExternalUrl(targetUrl);
      return;
    }
    if (
      actionType === 'enter_education' &&
      onSelectEducationTarget &&
      (targetUrl === 'code-academy' ||
        targetUrl === 'athlete-education' ||
        targetUrl === 'coach-education' ||
        targetUrl === 'referees-academy')
    ) {
      syncDivisionQueryParam(null, null);
      onSelectEducationTarget(targetUrl as ServiceId);
      return;
    }
    handleEnterEducationClean();
  };

  const serviceCarouselItems: VisualCarouselCardItem[] = useMemo(
    () =>
      activeServices.map((svc) => ({
        id: svc.id,
        title: svc.title,
        caption: svc.description,
        metaLabel: svc.tagline,
        imageUrl: svc.imageUrl,
        fallbackKind:
          svc.actionType === 'enter_education'
            ? 'education'
            : svc.id.includes('telemetry')
            ? 'devices'
            : 'events',
        badgeLabel: svc.badgeText,
        badgeTone: svc.status === 'live' ? 'live' : svc.status === 'beta' ? 'beta' : 'soon',
        ctaLabel: svc.ctaLabel,
        featured: svc.isFeatured || svc.status === 'live',
        onAction: () => handleServiceAction(svc),
      })),
    [activeServices]
  );

  const divisionCarouselItems: VisualCarouselCardItem[] = useMemo(
    () =>
      activeNavItems.map((item) => ({
        id: item.id,
        title: item.label,
        caption: item.summary,
        metaLabel: item.eyebrow,
        imageUrl: item.heroImageUrl,
        fallbackKind: getPageFallbackKind(item.slug),
        ctaLabel: `Open ${item.label}`,
        featured: activePageSlug === item.slug,
        onAction: () => navigateToMenuPage(item),
      })),
    [activeNavItems, activePageSlug]
  );

  const showcaseSlides = useMemo(() => {
    if (Array.isArray(content.showcaseSlides) && content.showcaseSlides.length > 0) {
      return content.showcaseSlides;
    }
    if (!content.devicesSectionTitle?.trim() && !content.devicesImageUrl?.trim()) {
      return [];
    }
    return [
      {
        id: 'show-default',
        title: content.devicesSectionTitle,
        caption: content.devicesSectionSubtitle,
        metaLabel: content.devicesSectionKicker,
        imageUrl: content.devicesImageUrl,
      },
    ];
  }, [content]);

  const renderNavFlyoutDetails = (item: InnovationsNavItem) => {
    if (item.slug === 'company' && activeCompanyCategories.length > 0) {
      const resolvedCompanySlug =
        activeCompanyTabSlug || activeCompanyCategories[0]?.slug || null;
      return (
        <div className="space-y-0.5">
          {activeCompanyCategories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => navigateToMenuPage(item, cat.slug)}
              className={`w-full text-left px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-xs font-bold transition-colors cursor-pointer group ${
                activePageSlug === 'company' && resolvedCompanySlug === cat.slug
                  ? 'bg-[#EEF2FF] text-[#245BFF]'
                  : 'text-slate-800 hover:bg-[#EEF2FF] hover:text-[#245BFF]'
              }`}
            >
              <span className="truncate">{cat.name}</span>
            </button>
          ))}
        </div>
      );
    }

    if (item.slug === 'news') {
      const resolvedNewsSlug = activeNewsTabSlug || 'all';
      return (
        <div className="space-y-0.5">
          <button
            type="button"
            onClick={() => navigateToMenuPage(item, 'all')}
            className={`w-full text-left px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-xs font-bold transition-colors cursor-pointer group ${
              activePageSlug === 'news' && resolvedNewsSlug === 'all'
                ? 'bg-[#EEF2FF] text-[#245BFF]'
                : 'text-slate-800 hover:bg-[#EEF2FF] hover:text-[#245BFF]'
            }`}
          >
            <span className="truncate">All News</span>
          </button>
          {activeNewsCategories.map((cat) => {
            const isActiveNewsSub =
              activePageSlug === 'news' &&
              (resolvedNewsSlug === cat.slug.toLowerCase() ||
                resolvedNewsSlug === cat.id.toLowerCase());
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => navigateToMenuPage(item, cat.slug)}
                className={`w-full text-left px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-xs font-bold transition-colors cursor-pointer group ${
                  isActiveNewsSub
                    ? 'bg-[#EEF2FF] text-[#245BFF]'
                    : 'text-slate-800 hover:bg-[#EEF2FF] hover:text-[#245BFF]'
                }`}
              >
                <span className="truncate">{cat.name}</span>
              </button>
            );
          })}
        </div>
      );
    }

    const subItems = [...(item.subItems || [])].sort(
      (a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999)
    );

    if (subItems.length === 0) {
      return (
        <div className="space-y-0.5">
          <button
            type="button"
            onClick={() => navigateToMenuPage(item)}
            className="w-full text-left px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-xs font-bold text-slate-800 hover:bg-[#EEF2FF] hover:text-[#245BFF] transition-colors cursor-pointer group"
          >
            <span className="truncate">{item.label}</span>
          </button>
        </div>
      );
    }

    return (
      <div className="space-y-0.5">
        {subItems.map((sub) => {
          const rawTarget = (sub.targetValue || '').trim().toLowerCase();
          const isMembershipSubActive =
            item.slug === 'membership' &&
            activePageSlug === 'membership' &&
            rawTarget === `membership:${activeMembershipTabSlug || 'all'}`;
          const isTeamSubActive =
            item.slug === 'join-our-team' &&
            activePageSlug === 'join-our-team' &&
            rawTarget === `join-our-team:${activeTeamTabSlug || 'all'}`;
          const isActiveSub = isMembershipSubActive || isTeamSubActive;

          return (
            <button
              key={sub.id}
              type="button"
              onClick={() => handleSubItemAction(item, sub)}
              className={`w-full text-left px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-xs font-bold transition-colors cursor-pointer group ${
                isActiveSub
                  ? 'bg-[#EEF2FF] text-[#245BFF]'
                  : 'text-slate-800 hover:bg-[#EEF2FF] hover:text-[#245BFF]'
              }`}
            >
              <span className="truncate">{sub.label}</span>
            </button>
          );
        })}
      </div>
    );
  };

  return (
    <div className="min-h-[100dvh] bg-white text-slate-900 font-['Plus_Jakarta_Sans'] selection:bg-[#245BFF] selection:text-white flex flex-col">
      {/* FLOATING BLACK ROUNDED TOP BAR — INSET FROM EDGES, FLOATING OVER HERO (shared top-bar styles) */}
      <div className={topBarWrapper(true)}>
        <div className={topBarInset(true)}>
          <header className={topBarCapsule}>
            <div className={topBarRow}>
            {/* TOP LEFT: Sportech Innovations Logo + Divider + Explore Trigger + Breadcrumb */}
            <div className="flex items-center gap-2.5 min-[390px]:gap-3 sm:gap-4 lg:gap-5 shrink min-w-0">
              <div className="shrink-0 flex items-center">
                <SportechInnovationsLogo
                  variant="dark"
                  size="nav"
                  format="rectangular"
                  showBorder={false}
                  onClick={navigateToOverview}
                  ariaLabel={`${content.logoTitle || 'SPORTECH'} ${content.logoSubtitle || 'INNOVATIONS'} Home`}
                />
              </div>

              <span className="hidden xl:inline-block h-6 w-px bg-[#2E2F33] shrink-0" aria-hidden="true" />

              <button
                ref={menuToggleRef}
                type="button"
                onClick={() => {
                  setHelpDropdownOpen(false);
                  setUserDropdownOpen(false);
                  setMenuOpen((prev) => {
                    const next = !prev;
                    if (!next) {
                      setHoveredNavId(null);
                      setMobileExpandedNavId(null);
                    }
                    return next;
                  });
                }}
                aria-expanded={menuOpen}
                aria-haspopup="true"
                aria-label={menuOpen ? 'Close explore menu' : 'Open explore menu'}
                className={`min-[390px]:ml-0.5 sm:ml-1 ${topBarMenuButton(menuOpen)}`}
              >
                <Compass className="w-[18px] h-[18px] shrink-0" />
                {/* Phones show the compass only, so the top bar fits without overlapping */}
                <span className="hidden sm:inline">Explore</span>
                <ChevronDown
                  className={`hidden sm:block w-3 h-3 sm:w-3.5 sm:h-3.5 transition-transform duration-200 shrink-0 ${
                    menuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {activeMenuPage && (
                <div className="hidden xl:flex items-center gap-2 text-xs text-[#9A9DA4] pl-2.5 border-l border-[#2E2F33] min-w-0">
                  <button
                    type="button"
                    onClick={navigateToOverview}
                    className="hover:text-white transition-colors cursor-pointer whitespace-nowrap font-medium"
                  >
                    Overview
                  </button>
                  <ChevronRight className="w-3.5 h-3.5 text-[#5E6168] shrink-0" />
                  <span className="text-white font-bold truncate max-w-[160px]">{activeMenuPage.label}</span>
                </div>
              )}
            </div>

            {/* RIGHT ZONE: Share + Enquire + Help Desk + Edit in Admin + Get started OR Authenticated Account Dropdown */}
            <div className="flex items-center gap-1 min-[390px]:gap-1.5 sm:gap-2 lg:gap-2.5 shrink-0">
              <ShareButton
                variant="topbar"
                title={
                  activeMenuPage
                    ? `Share ${activeMenuPage.label}`
                    : 'Share Sportech Innovations'
                }
                payload={buildInnovationsSharePayload({
                  divisionLabel: activeMenuPage?.label,
                  divisionSlug: activeMenuPage?.slug,
                  eyebrow: activeMenuPage?.eyebrow,
                  headline: activeMenuPage?.headline,
                  summary: activeMenuPage ? activeMenuPage.summary || activeMenuPage.headline : content.heroSubtitle,
                  imageUrl: activeMenuPage?.heroImageUrl || heroSlides[0]?.imageUrl,
                })}
              />

              {onOpenEnquiryModal && (
                <button
                  type="button"
                  onClick={() => {
                    closeAllHeaderMenus();
                    onOpenEnquiryModal();
                  }}
                  className={`hidden md:inline-flex ${topBarGhostButton}`}
                  title="Send Partnership, Services or Portal Enquiry"
                >
                  <Mail className="w-4 h-4" />
                  <span className="hidden lg:inline">Enquire</span>
                </button>
              )}

              {/* Innovations Help Desk Dropdown (Matches Sportech Education) */}
              <div ref={helpMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => {
                    closeMenu();
                    setUserDropdownOpen(false);
                    setHelpDropdownOpen((prev) => !prev);
                  }}
                  aria-expanded={helpDropdownOpen}
                  aria-label="Help Desk"
                  className={`inline-flex ${topBarGhostButton}`}
                >
                  <HelpCircle className="w-[18px] h-[18px]" />
                  <span className="hidden lg:inline">Help Desk</span>
                  <ChevronDown
                    className={`hidden lg:block w-3.5 h-3.5 text-[#9A9DA4] transition-transform ${
                      helpDropdownOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {helpDropdownOpen && (
                  <div className="absolute right-0 mt-2 w-[min(92vw,19rem)] max-h-[75dvh] overflow-y-auto bg-white border border-stone-200 rounded-2xl shadow-2xl p-2.5 z-50 text-slate-800 space-y-1">
                    <div className="px-3 py-2 border-b border-stone-100 flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <LifeBuoy className="w-4 h-4 text-[#245BFF]" />
                        <span className="text-xs font-bold text-slate-900">
                          Innovations Desk
                        </span>
                      </div>
                      <span className="text-[11px] font-semibold text-[#245BFF]">
                        Ecosystem Guide
                      </span>
                    </div>

                    <div className="pt-1 space-y-0.5">
                      <button
                        type="button"
                        onClick={openServiceChooser}
                        className="w-full text-left px-3 py-2 text-xs font-medium text-slate-700 hover:bg-blue-50 hover:text-[#245BFF] rounded-xl flex items-center gap-2.5 cursor-pointer transition-colors"
                      >
                        <Compass className="w-4 h-4 text-[#245BFF] shrink-0" />
                        <div>
                          <div className="font-semibold leading-tight">Choose a Service</div>
                          <div className="text-[10px] text-slate-500">
                            Pick Education, Podcast or Shop &amp; continue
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
                            <div className="font-semibold leading-tight">Corporate &amp; Partnership Enquiry</div>
                            <div className="text-[10px] text-slate-500">
                              Connect with our team &amp; divisions
                            </div>
                          </div>
                        </button>
                      )}

                      <div className="pt-1.5 border-t border-stone-100 space-y-0.5">
                        <button
                          type="button"
                          onClick={handleEnterEducationClean}
                          className="w-full text-left px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-[#245BFF] rounded-xl flex items-center gap-2 cursor-pointer transition-colors"
                        >
                          <GraduationCap className="w-3.5 h-3.5 text-[#245BFF]" />
                          <span>Sportech Education</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleEnterPodcastClean}
                          className="w-full text-left px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-[#245BFF] rounded-xl flex items-center gap-2 cursor-pointer transition-colors"
                        >
                          <Mic className="w-3.5 h-3.5 text-indigo-600" />
                          <span>Sportech Podcast</span>
                        </button>
                        {onEnterShop && (
                          <button
                            type="button"
                            onClick={handleEnterShopClean}
                            className="w-full text-left px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-[#245BFF] rounded-xl flex items-center gap-2 cursor-pointer transition-colors"
                          >
                            <ShoppingBag className="w-3.5 h-3.5 text-emerald-600" />
                            <span>Sportech Shop</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {user && isAdmin && onOpenAdminEditor && (
                <button
                  type="button"
                  onClick={() => {
                    closeAllHeaderMenus();
                    onOpenAdminEditor();
                  }}
                  className={`hidden xl:inline-flex ${topBarGhostButton} shadow-[inset_0_0_0_1.5px_#3A3B40]`}
                >
                  <Edit3 className="w-4 h-4 shrink-0" />
                  <span>Edit in Admin</span>
                </button>
              )}

              {!user ? (
                <button
                  type="button"
                  onClick={openServiceChooser}
                  className={topBarPrimaryButton}
                >
                  <UserPlus className="hidden sm:block w-3.5 h-3.5 shrink-0" />
                  {/* Short label on phones so the top bar fits */}
                  <span className="hidden sm:inline">{content.signupButtonText || 'Get started'}</span>
                  <span className="sm:hidden">Join</span>
                </button>
              ) : (
                <div ref={userMenuRef} className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      closeMenu();
                      setHelpDropdownOpen(false);
                      setUserDropdownOpen((prev) => !prev);
                    }}
                    aria-expanded={userDropdownOpen}
                    aria-label="Account menu"
                    className={topBarAccountButton}
                  >
                    <div className={topBarAvatar}>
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
                    <span className="text-sm font-semibold text-white max-w-[130px] truncate hidden xl:inline">
                      {profile?.displayName?.split(' ')[0] ||
                        user.displayName?.split(' ')[0] ||
                        user.email?.split('@')[0]}
                    </span>
                    <ChevronDown
                      className={`hidden xl:block w-3.5 h-3.5 text-[#9A9DA4] transition-transform ${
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
                              ? 'Educator'
                              : 'Member'}
                          </span>
                        </div>
                      </div>

                      {onOpenDashboard && (
                        <button
                          type="button"
                          onClick={() => {
                            closeAllHeaderMenus();
                            onOpenDashboard();
                          }}
                          className="w-full text-left px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-blue-50 hover:text-[#245BFF] rounded-xl flex items-center gap-2 cursor-pointer"
                        >
                          <LayoutGrid className="w-4 h-4 text-[#245BFF]" />
                          <span>
                            {isAdmin
                              ? 'Admin Console'
                              : isEducator
                              ? 'Educator Workspace'
                              : 'My Account'}
                          </span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={handleEnterEducationClean}
                        className="w-full text-left px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-blue-50 hover:text-[#245BFF] rounded-xl flex items-center gap-2 cursor-pointer"
                      >
                        <GraduationCap className="w-4 h-4 text-[#245BFF]" />
                        <span>Sportech Education</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleEnterPodcastClean}
                        className="w-full text-left px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-blue-50 hover:text-[#245BFF] rounded-xl flex items-center gap-2 cursor-pointer"
                      >
                        <Mic className="w-4 h-4 text-indigo-600" />
                        <span>Sportech Podcast</span>
                      </button>

                      {onEnterShop && (
                        <button
                          type="button"
                          onClick={handleEnterShopClean}
                          className="w-full text-left px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-blue-50 hover:text-[#245BFF] rounded-xl flex items-center gap-2 cursor-pointer"
                        >
                          <ShoppingBag className="w-4 h-4 text-emerald-600" />
                          <span>Sportech Shop</span>
                        </button>
                      )}

                      {isAdmin && onOpenAdminEditor && (
                        <button
                          type="button"
                          onClick={() => {
                            closeAllHeaderMenus();
                            onOpenAdminEditor();
                          }}
                          className="w-full text-left px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-blue-50 hover:text-[#245BFF] rounded-xl flex items-center gap-2 cursor-pointer"
                        >
                          <Edit3 className="w-4 h-4 text-[#245BFF]" />
                          <span>Innovations CMS</span>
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

        {/* ORGANIZED EXPLORE MEGA-MENU DROPDOWN (ANCHORED BELOW FLOATING NAV) */}
        {menuOpen && (
          <>
            {/* Click-outside Backdrop */}
            <div
              onClick={closeMenu}
              className="fixed inset-0 z-40 bg-slate-950/15 pointer-events-auto"
              aria-hidden="true"
            />

            <div className="fixed inset-x-0 top-[62px] sm:top-[76px] lg:top-[82px] 3xl:top-[88px] z-50 px-2 min-[380px]:px-3 sm:px-5 lg:px-10 pointer-events-none">
              <div className="max-w-[1440px] mx-auto">
                {/* DESKTOP HOVER-FLYOUT LIST (EXACT EXPLORE MENU FORMAT) */}
                <div
                  ref={menuDesktopPanelRef}
                  role="dialog"
                  aria-label="Explore Sportech Innovations Menu"
                  onMouseLeave={() => setHoveredNavId(null)}
                  className="hidden md:block relative pointer-events-auto md:w-56 lg:w-64 bg-white border border-stone-200 rounded-2xl shadow-[0_24px_60px_-14px_rgba(15,23,42,0.22)] overflow-visible"
                >
                  {/* Compact Explore Header */}
                  <div
                    onMouseEnter={() => setHoveredNavId(null)}
                    className="px-4 py-2 bg-[#faf8f5] border-b border-stone-200 rounded-t-2xl flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0 flex items-center gap-1.5 text-xs">
                      <span className="font-extrabold text-slate-950 truncate">Explore</span>
                      <span className="text-stone-300" aria-hidden="true">·</span>
                      <span className="font-semibold text-[#245BFF] truncate">
                        {activeMenuPage ? activeMenuPage.label : 'Sportech Innovations'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={closeMenu}
                      aria-label="Close explore menu"
                      className="p-1 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-stone-200/70 transition-colors cursor-pointer shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Headings List (Tier 1) */}
                  <div className="p-2 space-y-0.5">
                    {exploreNavItems.map((item) => {
                      const Icon = getNavIconBySlug(item.slug);
                      const subCount =
                        item.slug === 'company' && activeCompanyCategories.length > 0
                          ? activeCompanyCategories.length
                          : item.slug === 'news'
                          ? activeNewsCategories.length + 1
                          : (item.subItems || []).length;
                      const hasSubItems = subCount > 0;
                      const isHovered = hasSubItems && hoveredNavId === item.id;
                      const isSelected = activePageSlug === item.slug;
                      const countText = hasSubItems
                        ? `${subCount} ${subCount === 1 ? 'item' : 'items'}`
                        : 'Page';

                      return (
                        <div
                          key={item.id}
                          className="relative"
                          onMouseEnter={() => setHoveredNavId(hasSubItems ? item.id : null)}
                        >
                          <button
                            type="button"
                            onFocus={() => setHoveredNavId(hasSubItems ? item.id : null)}
                            onClick={() => navigateToMenuPage(item)}
                            aria-expanded={hasSubItems ? isHovered : undefined}
                            className={`w-full text-left px-3 py-2 rounded-xl flex items-center justify-between gap-2.5 transition-colors cursor-pointer ${
                              isHovered || isSelected
                                ? 'bg-[#EEF2FF] text-[#245BFF]'
                                : 'text-slate-800 hover:bg-slate-50'
                            }`}
                          >
                            <span className="flex items-center gap-2.5 min-w-0">
                              <Icon
                                className={`w-4 h-4 shrink-0 ${
                                  isHovered || isSelected ? 'text-[#245BFF]' : 'text-slate-500'
                                }`}
                              />
                              <span className="min-w-0">
                                <span className="block text-xs font-bold truncate">{item.label}</span>
                                <span className="block text-[11px] text-slate-500 truncate">
                                  {countText}
                                </span>
                              </span>
                            </span>
                            {hasSubItems && (
                              <ChevronRight
                                className={`w-4 h-4 shrink-0 transition-transform duration-150 ${
                                  isHovered || isSelected
                                    ? 'text-[#245BFF] translate-x-0.5'
                                    : 'text-slate-300'
                                }`}
                              />
                            )}
                          </button>

                          {/* TIER 2 FLYOUT: Compact Sub-Item Card Hugging Its List Height */}
                          {isHovered && (
                            <div className="absolute left-full -top-2 pl-4 z-50">
                              <div className="md:w-48 lg:w-56 max-h-[calc(100dvh-9rem)] overflow-y-auto bg-white border border-stone-200 rounded-2xl shadow-[0_24px_60px_-14px_rgba(15,23,42,0.22)] p-2.5 space-y-1.5">
                                <div className="px-2.5 pb-2 border-b border-stone-100 flex items-center justify-between gap-2">
                                  <h3 className="text-xs font-extrabold text-slate-950 truncate">
                                    {item.label}
                                  </h3>
                                  <button
                                    type="button"
                                    onClick={() => navigateToMenuPage(item)}
                                    className="text-[11px] font-bold text-[#245BFF] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                                  >
                                    All
                                  </button>
                                </div>

                                {renderNavFlyoutDetails(item)}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* MOBILE ACCORDION (< md) — MATCHES EXPLORE MOBILE PANEL */}
                <div
                  ref={menuMobilePanelRef}
                  role="dialog"
                  aria-label="Sportech Innovations Mobile Menu"
                  className={topBarPhoneMenu}
                >
                  <div className={topBarPhoneMenuHeader}>
                    <div className={topBarPhoneMenuTitle}>
                      <span className="font-scoreboard text-base tracking-[0.03em]">Explore</span>
                      <span className="text-xs font-semibold text-[#9A9DA4] truncate">
                        {activeMenuPage ? activeMenuPage.label : 'Sportech Innovations'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={closeMenu}
                      aria-label="Close explore menu"
                      className={topBarPhoneMenuClose}
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>

                  <div className={topBarPhoneMenuBody}>
                    {exploreNavItems.map((item) => {
                      const Icon = getNavIconBySlug(item.slug);
                      const isSelected = activePageSlug === item.slug;
                      const subCount =
                        item.slug === 'company' && activeCompanyCategories.length > 0
                          ? activeCompanyCategories.length
                          : item.slug === 'news'
                          ? activeNewsCategories.length + 1
                          : (item.subItems || []).length;
                      const hasSubItems = subCount > 0;
                      const isExpanded = hasSubItems && mobileExpandedNavId === item.id;

                      return (
                        <div
                          key={item.id}
                          className={topBarPhoneMenuSection}
                        >
                          <div className="flex items-center">
                            <button
                              type="button"
                              onClick={() => navigateToMenuPage(item)}
                              className={`flex-1 min-h-[56px] text-left px-4 py-3 flex items-center gap-2.5 min-w-0 transition-colors cursor-pointer ${
                                isSelected ? 'bg-[#EEF2FF] text-[#245BFF]' : 'text-black hover:bg-[#F7F7F2]'
                              }`}
                            >
                              <Icon
                                className={`w-4 h-4 shrink-0 ${
                                  isSelected || isExpanded ? 'text-[#245BFF]' : 'text-slate-500'
                                }`}
                              />
                              <span className="min-w-0">
                                <span className="block text-sm font-bold truncate">{item.label}</span>
                                <span className="block text-xs text-[#5E6168] truncate">
                                  {hasSubItems ? `${subCount} ${subCount === 1 ? 'item' : 'items'}` : 'Page'}
                                </span>
                              </span>
                            </button>
                            {hasSubItems && (
                              <button
                                type="button"
                                aria-label={`Sub-items for ${item.label}`}
                                aria-expanded={isExpanded}
                                onClick={() =>
                                  setMobileExpandedNavId((prev) => (prev === item.id ? null : item.id))
                                }
                                className="min-w-[56px] min-h-[56px] flex items-center justify-center text-[#5E6168] hover:text-[#245BFF] cursor-pointer"
                              >
                                <ChevronDown
                                  className={`w-4 h-4 transition-transform duration-200 ${
                                    isExpanded ? 'rotate-180 text-[#245BFF]' : ''
                                  }`}
                                />
                              </button>
                            )}
                          </div>

                          {isExpanded && (
                            <div className="p-2 bg-white border-t border-stone-100">
                              {renderNavFlyoutDetails(item)}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </>
        )}
      </div>

      {/* ========================================================================
          MODE A: DEDICATED STANDALONE PAGE FOR SELECTED 3-LINE MENU ITEM
         ======================================================================== */}
      {activeMenuPage ? (
        <main className="flex-1">
          {/* STANDALONE PAGE SINGLE-IMAGE CENTERED HERO (ZERO BUTTONS ON HERO IMAGE; APPLIES TO ALL DIVISIONS INCLUDING NEWS) */}
          <PageHeroBanner
            variant="full"
            imageUrl={resolveInnovationsImage(
              activeMenuPage.heroImageUrl,
              getPageFallbackKind(activeMenuPage.slug)
            )}
            imageAlt={activeMenuPage.label}
            serviceLogo={
              <SportechInnovationsLogo
                variant="dark"
                size="md"
                showBorder={false}
                className="drop-shadow-[0_4px_16px_rgba(12,20,39,0.75)]"
              />
            }
            eyebrow={activeMenuPage.eyebrow || activeMenuPage.label}
            title={activeMenuPage.headline || activeMenuPage.label}
            subtitle={activeMenuPage.summary}
            ariaLabel={activeMenuPage.label}
          />

          {/* CLEAN EDITORIAL ACTION BAR BELOW HERO (NON-PORTAL DIVISIONS) */}
          {activeMenuPage.slug !== 'news' &&
            activeMenuPage.slug !== 'company' &&
            activeMenuPage.slug !== 'membership' &&
            activeMenuPage.slug !== 'join-our-team' && (
            <section className="bg-white border-b border-stone-200 py-4 sm:py-5">
              <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={navigateToOverview}
                    className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.14em] text-slate-600 hover:text-[#245BFF] transition-colors cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>Back to Overview</span>
                  </button>

                  {isAdmin && (onOpenAdminEditor || onManageNews) && (
                    <button
                      type="button"
                      onClick={onOpenAdminEditor || onManageNews}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-stone-200 bg-[#faf8f5] hover:bg-blue-50 hover:border-blue-200 text-slate-800 hover:text-[#245BFF] text-xs font-bold cursor-pointer transition-colors"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>{`Edit ${activeMenuPage.label} Page`}</span>
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleMenuPagePrimaryAction(activeMenuPage)}
                    className="px-5 py-2.5 rounded-xl bg-[#245BFF] hover:bg-[#1A46D6] text-white font-bold text-xs sm:text-sm inline-flex items-center gap-2 transition-colors shadow-xs cursor-pointer whitespace-nowrap"
                  >
                    <span>{activeMenuPage.ctaLabel || 'Open Sportech Education'}</span>
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  </button>
                  {onOpenEnquiryModal && (
                    <button
                      type="button"
                      onClick={onOpenEnquiryModal}
                      className="px-4 py-2.5 rounded-xl bg-[#faf8f5] hover:bg-slate-100 border border-stone-200 text-slate-800 font-semibold text-xs sm:text-sm inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Mail className="w-4 h-4 text-slate-500" />
                      <span>Direct Enquiry</span>
                    </button>
                  )}
                  <ShareButton
                    variant="outline"
                    size="sm"
                    label="Share Division"
                    title={`Share ${activeMenuPage.label}`}
                    payload={buildInnovationsSharePayload({
                      divisionLabel: activeMenuPage.label,
                      divisionSlug: activeMenuPage.slug,
                      eyebrow: activeMenuPage.eyebrow,
                      headline: activeMenuPage.headline,
                      summary: activeMenuPage.summary || activeMenuPage.headline,
                      imageUrl: activeMenuPage.heroImageUrl,
                    })}
                  />
                </div>
              </div>
            </section>
          )}

          {/* DEDICATED PROFESSIONAL EDITORIAL NEWSROOM ON "NEWS" PAGE */}
          {activeMenuPage.slug === 'news' && (
            <NewsPortalView
              isAdmin={isAdmin}
              initialSubTabSlug={activeNewsTabSlug}
              onBackToOverview={navigateToOverview}
              onManageNews={onManageNews || onOpenAdminEditor}
              onNavigateTarget={(targetPlatform?: NewsTargetPlatform, externalUrl?: string) => {
                if (externalUrl && openSafeExternalUrl(externalUrl)) {
                  return;
                }
                if (targetPlatform === 'podcast') {
                  handleEnterPodcastClean();
                  return;
                }
                if (targetPlatform === 'sportech-shop') {
                  handleEnterShopClean();
                  return;
                }
                if (targetPlatform === 'enquiry') {
                  if (onOpenEnquiryModal) onOpenEnquiryModal();
                  return;
                }
                if (targetPlatform === 'innovations') {
                  navigateToOverview();
                  return;
                }
                if (
                  targetPlatform === 'code-academy' ||
                  targetPlatform === 'athlete-education' ||
                  targetPlatform === 'coach-education' ||
                  targetPlatform === 'referees-academy' ||
                  targetPlatform === 'verify-certificate'
                ) {
                  if (onSelectEducationTarget) {
                    onSelectEducationTarget(targetPlatform);
                  } else {
                    handleEnterEducationClean();
                  }
                  return;
                }
                handleEnterEducationClean();
              }}
            />
          )}

          {/* DEDICATED COMPANY PORTAL WITH INTERACTIVE SUB-TABS & SUPER-ADMIN CRUD */}
          {activeMenuPage.slug === 'company' && (
            <CompanyPortalView
              isSuperAdmin={isSuperAdmin}
              initialSubTabSlug={activeCompanyTabSlug}
              partnerLogos={partnerLogos}
              loadingPartnerLogos={loadingPartnerLogos}
              onSubTabChange={(subSlug) => {
                setActiveCompanyTabSlug(subSlug);
                syncDivisionQueryParam('company', subSlug);
              }}
              onBackToOverview={navigateToOverview}
              onManageCompany={onManageCompany || (isSuperAdmin ? onOpenAdminEditor : undefined)}
              onOpenEnquiryModal={onOpenEnquiryModal}
              onOpenNewsroom={() => {
                const newsItem = activeNavItems.find((i) => i.slug === 'news');
                if (newsItem) navigateToMenuPage(newsItem);
              }}
              onEnterEducation={handleEnterEducationClean}
              onEnterPodcast={handleEnterPodcastClean}
              onEnterShop={handleEnterShopClean}
            />
          )}

          {/* DEDICATED USER APP-JOINING & RULES PORTAL ON "MEMBERSHIP" PAGE */}
          {activeMenuPage.slug === 'membership' && (
            <MembershipPortalView
              isAdmin={isAdmin}
              initialSubTabSlug={activeMembershipTabSlug}
              onSubTabChange={(tabSlug) => {
                setActiveMembershipTabSlug(tabSlug);
                syncDivisionQueryParam('membership', tabSlug);
              }}
              onBackToOverview={navigateToOverview}
              onManageMembership={onOpenAdminEditor}
              onEnterEducation={handleEnterEducationClean}
              onEnterPodcast={handleEnterPodcastClean}
              onEnterShop={handleEnterShopClean}
              onSelectEducationTarget={onSelectEducationTarget}
              openAuthModal={openAuthModal}
            />
          )}

          {/* DEDICATED ORGANIZATIONAL STRUCTURE & CAREERS PORTAL ON "JOIN OUR TEAM" PAGE */}
          {activeMenuPage.slug === 'join-our-team' && (
            <JoinOurTeamPortalView
              isAdmin={isAdmin}
              isSuperAdmin={isSuperAdmin}
              initialSubTabSlug={activeTeamTabSlug}
              onSubTabChange={(tabSlug) => {
                setActiveTeamTabSlug(tabSlug);
                syncDivisionQueryParam('join-our-team', tabSlug);
              }}
              onBackToOverview={navigateToOverview}
              onManageRoles={onManageCompany || onOpenAdminEditor}
            />
          )}

          {/* GALLERY VISUAL CAROUSEL FOR THIS MENU PAGE */}
          {activeMenuPage.slug !== 'news' &&
            activeMenuPage.slug !== 'company' &&
            activeMenuPage.slug !== 'membership' &&
            activeMenuPage.slug !== 'join-our-team' &&
            Array.isArray(activeMenuPage.gallerySlides) &&
            activeMenuPage.gallerySlides.length > 0 && (
            <section className="py-12 sm:py-16 bg-white border-t border-stone-200">
              <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 space-y-6">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#245BFF]">
                    Visual Showcase
                  </p>
                  <h2 className="text-xl sm:text-3xl font-extrabold text-slate-950 tracking-tight mt-1">
                    {activeMenuPage.label} Highlights
                  </h2>
                </div>

                <CardVisualCarousel
                  ariaLabel={`${activeMenuPage.label} visual highlights`}
                  items={activeMenuPage.gallerySlides.map((slide) => ({
                    id: slide.id,
                    title: slide.title,
                    caption: slide.caption,
                    metaLabel: slide.metaLabel,
                    imageUrl: slide.imageUrl,
                    fallbackKind: getPageFallbackKind(activeMenuPage.slug),
                    ctaLabel: slide.ctaLabel,
                    onAction: slide.ctaAction ? () => handleGallerySlideAction(slide) : undefined,
                  }))}
                />
              </div>
            </section>
          )}

          {/* PER-SERVICE DETAIL CAROUSELS EMBEDDED ON "OUR SERVICES" PAGE */}
          {activeMenuPage.slug === 'our-services' &&
            (visibleServiceCarousels.length > 0 || serviceCarouselItems.length > 0) && (
              <section className="py-12 sm:py-16 bg-[#faf8f5] border-t border-stone-200">
                <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 space-y-6 sm:space-y-8">
                  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#245BFF]">
                        {content.servicesSectionKicker}
                      </p>
                      <h2 className="text-xl sm:text-3xl font-extrabold text-slate-950 tracking-tight mt-1">
                        {content.servicesSectionTitle}
                      </h2>
                    </div>

                    {isAdmin && (onManageServiceCarousels || onOpenAdminEditor) && (
                      <button
                        type="button"
                        onClick={onManageServiceCarousels || onOpenAdminEditor}
                        className="self-start sm:self-auto px-4 py-2 rounded-xl border border-blue-200 bg-[#EEF2FF] hover:bg-[#245BFF] text-[#245BFF] hover:text-white text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Manage Service Carousels</span>
                      </button>
                    )}
                  </div>

                  {visibleServiceCarousels.length > 0 ? (
                    <div className="space-y-6 sm:space-y-8">
                      {visibleServiceCarousels.map((group) => (
                        <ServiceHighlightCarousel
                          key={group.id}
                          group={group}
                          isAdmin={isAdmin}
                          onCardAction={(actionType, targetUrl) =>
                            handleServiceCarouselAction(actionType, targetUrl)
                          }
                          onPrimaryAction={(g) =>
                            handleServiceCarouselAction(g.ctaAction, g.targetUrl)
                          }
                          onManageCarousel={
                            isAdmin ? () => (onManageServiceCarousels || onOpenAdminEditor)?.() : undefined
                          }
                        />
                      ))}
                    </div>
                  ) : (
                    <CardVisualCarousel
                      ariaLabel="Sportech Innovations services carousel"
                      items={serviceCarouselItems}
                    />
                  )}
                </div>
              </section>
            )}

          {/* VISUAL METRIC / SNAPSHOT CARDS */}
          {activeMenuPage.slug !== 'news' &&
            activeMenuPage.slug !== 'company' &&
            activeMenuPage.slug !== 'membership' &&
            activeMenuPage.slug !== 'join-our-team' &&
            Array.isArray(activeMenuPage.visualCards) &&
            activeMenuPage.visualCards.length > 0 && (
            <section className="py-12 sm:py-16 bg-[#faf8f5] border-t border-stone-200">
              <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 grid grid-cols-1 md:grid-cols-3 gap-5">
                {activeMenuPage.visualCards.map((card) => (
                  <div
                    key={card.id}
                    className="rounded-2xl overflow-hidden border border-stone-200 bg-white flex flex-col shadow-xs"
                  >
                    {(() => {
                      const cardImg = resolveInnovationsImage(
                        card.imageUrl,
                        getPageFallbackKind(activeMenuPage.slug)
                      );
                      return cardImg ? (
                        <div className="relative aspect-[16/9] bg-[#0f172a] overflow-hidden">
                          <img
                            src={cardImg}
                            alt={card.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        </div>
                      ) : null;
                    })()}
                    <div className="p-5 space-y-2 flex-1 flex flex-col justify-between">
                      <div>
                        {card.metricValue && (
                          <div className="text-2xl sm:text-3xl font-extrabold text-[#245BFF] tracking-tight tabular-nums">
                            {card.metricValue}
                          </div>
                        )}
                        <h3 className="text-lg font-bold text-slate-950 tracking-tight mt-1">
                          {card.title}
                        </h3>
                        {card.caption && (
                          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed mt-1">
                            {card.caption}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* CONCISE NOTE */}
          {activeMenuPage.slug !== 'news' &&
            activeMenuPage.slug !== 'company' &&
            activeMenuPage.slug !== 'membership' &&
            activeMenuPage.slug !== 'join-our-team' &&
            activeMenuPage.body &&
            activeMenuPage.body.trim() && (
            <section className="py-10 bg-white border-t border-stone-200">
              <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10">
                <div className="p-6 sm:p-8 rounded-2xl bg-[#faf8f5] border border-stone-200 flex flex-col md:flex-row md:items-center justify-between gap-6">
                  <p className="text-sm sm:text-base text-slate-700 leading-relaxed max-w-3xl">
                    {activeMenuPage.body}
                  </p>
                  <button
                    type="button"
                    onClick={() => handleMenuPagePrimaryAction(activeMenuPage)}
                    className="self-start md:self-auto px-5 py-3 rounded-xl bg-[#245BFF] hover:bg-[#1A46D6] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <span>{activeMenuPage.ctaLabel || 'Get Started'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </section>
          )}
        </main>
      ) : (
        /* ========================================================================
           MODE B: MAIN SPORTECH INNOVATIONS VISUAL LANDING PAGE (SPORTECH EDUCATION BRAND SYSTEM)
           ======================================================================== */
        <main className="flex-1">
          {/* 1. SINGLE-IMAGE CENTERED WELCOMING HERO */}
          <HeroVisualCarousel
            slides={heroSlides}
            imageUrl={content.heroBackdropUrl}
            eyebrow={content.heroEyebrow}
            title={content.heroTitle}
            subtitle={
              content.heroSubtitle?.trim() ||
              'Sports education, podcasts and gear in one ecosystem, from Kampala to the world.'
            }
            actions={
              <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3 pt-3">
                <button
                  type="button"
                  onClick={handleEnterEducationClean}
                  className="min-h-[48px] px-3.5 min-[390px]:px-4 sm:px-6 rounded-full bg-[#245BFF] hover:bg-[#1A46D6] text-white font-bold text-sm sm:text-base inline-flex items-center gap-1.5 sm:gap-2 transition-colors cursor-pointer focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  <GraduationCap className="w-[18px] h-[18px]" aria-hidden="true" />
                  <span>Education</span>
                </button>
                <button
                  type="button"
                  onClick={handleEnterPodcastClean}
                  className="min-h-[48px] px-3.5 min-[390px]:px-4 sm:px-6 rounded-full bg-black/40 hover:bg-white hover:text-black text-white font-bold text-sm sm:text-base inline-flex items-center gap-1.5 sm:gap-2 shadow-[inset_0_0_0_1.5px_rgba(255,255,255,0.7)] backdrop-blur-sm transition-colors cursor-pointer focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  <Mic className="w-[18px] h-[18px]" aria-hidden="true" />
                  <span>Podcast</span>
                </button>
                <button
                  type="button"
                  onClick={handleEnterShopClean}
                  className="min-h-[48px] px-3.5 min-[390px]:px-4 sm:px-6 rounded-full bg-black/40 hover:bg-white hover:text-black text-white font-bold text-sm sm:text-base inline-flex items-center gap-1.5 sm:gap-2 shadow-[inset_0_0_0_1.5px_rgba(255,255,255,0.7)] backdrop-blur-sm transition-colors cursor-pointer focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  <ShoppingBag className="w-[18px] h-[18px]" aria-hidden="true" />
                  <span>Shop</span>
                </button>
              </div>
            }
          />

          {/* 1B. PARTNER ORGANIZATIONS HORIZONTAL MARQUEE (BEFORE OUR SERVICES, NO HEADING).
              Hidden from visitors while empty; admins still see it with its Add button. */}
          {(partnerLogos.length > 0 || isAdmin) && (
          <section className="py-8 sm:py-10 bg-[#faf8f5] border-t border-stone-200">
            <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10">
              <PartnerLogosMarquee
                ariaLabel="Partner Organizations"
                emptyMessage="Partner and benchmark organization logos will slide here once added in the Admin Console."
                addButtonLabel="Add Partner Logos"
                logos={partnerLogos}
                loading={loadingPartnerLogos}
                isAdmin={isAdmin}
                onManageLogos={onManagePartnerLogos || onOpenAdminEditor}
              />
            </div>
          </section>
          )}

          {/* 2. OUR SERVICES — DEDICATED PER-SERVICE HIGHLIGHT CAROUSELS */}
          <section
            id="innovations-services"
            className="py-14 sm:py-20 bg-white border-t border-stone-200 overflow-x-hidden"
          >
            <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 space-y-8 sm:space-y-10">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div className="space-y-1.5">
                  <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#245BFF]">
                    {content.servicesSectionKicker}
                  </p>
                  <h2 className="text-xl sm:text-3xl font-extrabold text-slate-950 tracking-tight line-clamp-2 text-balance">
                    {content.servicesSectionTitle}
                  </h2>
                  <p className="text-sm text-slate-600 max-w-xl">{content.servicesSectionSubtitle}</p>
                </div>

                {isAdmin && (onManageServiceCarousels || onOpenAdminEditor) && (
                  <button
                    type="button"
                    onClick={onManageServiceCarousels || onOpenAdminEditor}
                    className="self-start sm:self-auto px-4 py-2 rounded-xl border border-blue-200 bg-[#EEF2FF] hover:bg-[#245BFF] text-[#245BFF] hover:text-white text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Manage Service Carousels</span>
                  </button>
                )}
              </div>

              {visibleServiceCarousels.length > 0 ? (
                <div className="space-y-10 sm:space-y-14">
                  {visibleServiceCarousels.map((group) => {
                    const isPodcastGroup =
                      group.ctaAction === 'enter_podcast' ||
                      group.serviceKey.toLowerCase().includes('podcast') ||
                      group.title.toLowerCase().includes('podcast');

                    return (
                      <ServiceHighlightCarousel
                        key={group.id}
                        group={group}
                        isAdmin={isAdmin}
                        layoutMode={isPodcastGroup ? 'deck' : 'marquee'}
                        onCardAction={(actionType, targetUrl) =>
                          handleServiceCarouselAction(actionType, targetUrl)
                        }
                        onPrimaryAction={(g) =>
                          handleServiceCarouselAction(g.ctaAction, g.targetUrl)
                        }
                        onManageCarousel={
                          isAdmin
                            ? () => (onManageServiceCarousels || onOpenAdminEditor)?.()
                            : undefined
                        }
                      />
                    );
                  })}
                </div>
              ) : serviceCarouselItems.length > 0 ? (
                <CardVisualCarousel
                  ariaLabel="Sportech Innovations Services"
                  items={serviceCarouselItems}
                />
              ) : (
                <div className="space-y-4">
                  {/* Built-in service cards, shown until service content is added in the Admin Console. */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
                    {[
                      {
                        id: 'education',
                        name: 'Sportech Education',
                        text: 'Code, athlete, coach and referees academies, with certificates you can verify.',
                        cta: 'Open Education',
                        Icon: GraduationCap,
                        onOpen: handleEnterEducationClean,
                      },
                      {
                        id: 'podcast',
                        name: 'Sportech Podcast',
                        text: 'Live broadcasts, conversations and stories from the media studio.',
                        cta: 'Open Podcast',
                        Icon: Mic,
                        onOpen: handleEnterPodcastClean,
                      },
                      {
                        id: 'shop',
                        name: 'Sportech Shop',
                        text: 'Official sports gear, kits and club equipment, delivered or ready for pickup.',
                        cta: 'Open Shop',
                        Icon: ShoppingBag,
                        onOpen: handleEnterShopClean,
                      },
                    ].map(({ id, name, text, cta, Icon, onOpen }) => (
                      <button
                        key={id}
                        type="button"
                        onClick={onOpen}
                        className="group text-left rounded-[20px] bg-black text-white p-6 sm:p-7 flex flex-col gap-5 min-h-[260px] hover:-translate-y-0.5 hover:shadow-[0_22px_44px_-20px_rgba(36,91,255,0.55)] transition-all cursor-pointer focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[#245BFF]"
                      >
                        <span className="w-12 h-12 rounded-full bg-[#1C1C1F] ring-1 ring-[#2E2F33] flex items-center justify-center group-hover:bg-[#245BFF] group-hover:ring-[#245BFF] transition-colors">
                          <Icon className="w-[22px] h-[22px]" aria-hidden="true" />
                        </span>
                        <span className="flex-1 space-y-2">
                          <span className="block font-scoreboard text-lg sm:text-xl tracking-[0.03em] leading-tight">
                            {name}
                          </span>
                          <span className="block text-sm text-[#9A9DA4] leading-relaxed">{text}</span>
                        </span>
                        <span className="inline-flex items-center gap-2 self-start min-h-[44px] px-4 rounded-full bg-[#245BFF] group-hover:bg-[#1A46D6] text-sm font-bold transition-colors">
                          {cta}
                          <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" aria-hidden="true" />
                        </span>
                      </button>
                    ))}
                  </div>
                  {isAdmin && (
                    <p className="text-xs text-[#5E6168]">
                      Admins only: these built-in cards show until you add service carousels in the Admin Console.
                    </p>
                  )}
                </div>
              )}
            </div>
          </section>

          {/* 3. EXPLORE MENU PAGES VISUAL CAROUSEL (WARM OFF-WHITE CANVAS #FAF8F5) */}
          {divisionCarouselItems.length > 0 && (
            <section className="py-14 sm:py-20 bg-[#faf8f5] border-t border-stone-200">
              <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 space-y-8">
                <div className="space-y-1.5">
                  <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#245BFF]">
                    {content.sectionsHubKicker}
                  </p>
                  <h2 className="text-xl sm:text-3xl font-extrabold text-slate-950 tracking-tight line-clamp-2 text-balance">
                    {content.sectionsHubTitle}
                  </h2>
                  <p className="text-sm text-slate-600 max-w-xl">{content.sectionsHubSubtitle}</p>
                </div>

                <CardVisualCarousel
                  ariaLabel="Explore Sportech Innovations Pages"
                  items={divisionCarouselItems}
                />
              </div>
            </section>
          )}

          {/* 3B. OUR SPORTS OFFER HORIZONTAL MARQUEE (LEFT TO RIGHT, RIGHT UNDER INSIDE SPORTECH INNOVATIONS).
              Hidden from visitors while empty; admins still see it with its Add button. */}
          {(sportLogos.length > 0 || isAdmin) && (
          <section className="py-8 sm:py-10 bg-[#faf8f5] border-t border-stone-200">
            <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10">
              <PartnerLogosMarquee
                title="Our Sports Offer"
                ariaLabel="Our Sports Offer"
                emptyMessage="Sports discipline logos will slide here once added in the Admin Console."
                addButtonLabel="Add Sports Logos"
                direction="ltr"
                logos={sportLogos}
                loading={loadingSportLogos}
                isAdmin={isAdmin}
                onManageLogos={onManageSportLogos || onOpenAdminEditor}
              />
            </div>
          </section>
          )}

          {/* 4. MULTI-DEVICE & ECOSYSTEM SHOWCASE CAROUSEL (CRISP WHITE CANVAS) */}
          {(content.devicesSectionTitle?.trim() ||
            showcaseSlides.length > 0 ||
            content.devicesSectionHighlights.length > 0) && (
            <section className="py-14 sm:py-20 bg-white border-t border-stone-200">
              <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
                <div className="lg:col-span-5 space-y-5">
                  <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#245BFF]">
                    {content.devicesSectionKicker}
                  </p>
                  <h2 className="text-xl sm:text-3xl font-extrabold text-slate-950 tracking-tight line-clamp-2 text-balance">
                    {content.devicesSectionTitle}
                  </h2>
                  <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                    {content.devicesSectionSubtitle}
                  </p>
                  <ul className="space-y-2.5">
                    {content.devicesSectionHighlights.map((highlight, idx) => (
                      <li key={idx} className="flex items-start gap-2.5 text-sm text-slate-700 font-medium">
                        <CheckCircle2 className="w-4 h-4 text-[#245BFF] shrink-0 mt-0.5" />
                        <span>{highlight}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        if (user) handleEnterEducationClean();
                        else openServiceChooser();
                      }}
                      className="px-6 py-3 rounded-xl bg-[#245BFF] hover:bg-[#1A46D6] text-white font-bold text-sm inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shadow-xs"
                    >
                      <span>
                        {user ? 'Open Sportech Education' : content.devicesCtaText || 'Get Started'}
                      </span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {showcaseSlides.length > 0 && (
                  <div className="lg:col-span-7">
                    <SingleFrameCarousel
                      fallbackKind="devices"
                      slides={showcaseSlides.map((s) => ({
                        ...s,
                        onAction: handleEnterEducationClean,
                      }))}
                    />
                  </div>
                )}
              </div>
            </section>
          )}

          {/* 5. COMPACT 3-STEP STRIP (WARM OFF-WHITE CANVAS #FAF8F5) */}
          {content.steps.length > 0 && (
            <section className="py-12 sm:py-16 bg-[#faf8f5] border-t border-stone-200">
              <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 space-y-8">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#245BFF]">
                    {content.stepsSectionKicker}
                  </p>
                  <h2 className="text-lg sm:text-2xl font-extrabold text-slate-950 tracking-tight line-clamp-2 mt-1">
                    {content.stepsSectionTitle}
                  </h2>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                  {content.steps.map((step) => (
                    <div
                      key={step.id}
                      className="p-6 rounded-2xl bg-white border border-stone-200 shadow-xs space-y-2"
                    >
                      <span className="inline-block text-xl font-extrabold text-[#245BFF] tabular-nums">
                        {step.stepNumber}
                      </span>
                      <h3 className="text-lg font-bold text-slate-950">{step.title}</h3>
                      <p className="text-sm text-slate-600">{step.description}</p>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          )}

          {/* 6. COMPACT FAQ (CRISP WHITE CANVAS) */}
          {content.faqs.length > 0 && (
            <section className="py-12 sm:py-16 bg-white border-t border-stone-200">
              <div className="max-w-3xl mx-auto px-4 sm:px-6 space-y-6">
                <h2 className="text-lg sm:text-2xl font-extrabold text-slate-950 text-center tracking-tight line-clamp-2">
                  {content.faqTitle || 'Quick Answers'}
                </h2>

                <div className="space-y-2.5">
                  {content.faqs.map((faq) => {
                    const isOpen = openFaqId === faq.id;
                    return (
                      <div
                        key={faq.id}
                        className="rounded-xl bg-[#faf8f5] border border-stone-200 overflow-hidden"
                      >
                        <button
                          type="button"
                          onClick={() => setOpenFaqId(isOpen ? null : faq.id)}
                          aria-expanded={isOpen}
                          className="w-full text-left px-5 py-4 flex items-center justify-between gap-4 text-sm sm:text-base font-bold text-slate-950 hover:bg-[#EEF2FF]/60 transition-colors cursor-pointer"
                        >
                          <span>{faq.question}</span>
                          <ChevronDown
                            className={`w-4 h-4 text-[#245BFF] shrink-0 transition-transform duration-200 ${
                              isOpen ? 'rotate-180' : ''
                            }`}
                          />
                        </button>
                        {isOpen && (
                          <div className="px-5 pb-4 pt-3 text-sm text-slate-600 leading-relaxed bg-white border-t border-stone-200">
                            {faq.answer}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>
          )}

          {/* 7. BOTTOM CONVERSION STRIP (BLACK, AZONIX "GET STARTED", BLUE CTA — design v2) */}
          <section className="py-16 sm:py-20 bg-black text-white">
            <div className="max-w-3xl mx-auto px-4 sm:px-6 text-center space-y-4">
              <p className="font-scoreboard text-base sm:text-lg tracking-[0.08em] text-[#245BFF]">
                Get started
              </p>
              {content.bottomCtaTitle?.trim() && (
                <h2 className="text-2xl sm:text-4xl font-extrabold text-white tracking-tight line-clamp-2 text-balance">
                  {content.bottomCtaTitle}
                </h2>
              )}
              {content.bottomCtaSubtitle?.trim() && (
                <p className="text-sm sm:text-base text-[#9A9DA4]">{content.bottomCtaSubtitle}</p>
              )}
              <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    if (user) handleEnterEducationClean();
                    else openServiceChooser();
                  }}
                  className="min-h-[48px] px-7 rounded-full bg-[#245BFF] hover:bg-[#1A46D6] text-white font-bold text-sm sm:text-base inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  <span>
                    {user
                      ? 'Open Sportech Education'
                      : content.bottomCtaButtonText || 'Get Started Free'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </section>
        </main>
      )}

      {/* SPORTECH INNOVATIONS PRODUCTION 3-TIER FOOTER */}
      <footer className="mt-auto bg-linear-to-b from-[#1e40af] via-[#172554] to-[#090f1d] text-white border-t border-blue-400/25">
        {/* Tier 1: Institutional Ecosystem CTA & Newsletter Dispatch */}
        <div className="border-b border-white/15">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-8 sm:py-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7 space-y-3">
              <p className="text-xs font-semibold text-blue-200 tracking-wide">
                Kampala, Uganda · East Africa Sports Technology Group
              </p>
              <h4 className="text-white font-bold text-lg sm:text-xl lg:text-2xl tracking-tight leading-snug text-balance max-w-2xl">
                Partner with Sportech Innovations across education, media broadcasting, and sports commerce.
              </h4>
              <div className="pt-1 flex flex-wrap items-center gap-3">
                {onOpenEnquiryModal && (
                  <button
                    type="button"
                    onClick={onOpenEnquiryModal}
                    className="px-5 py-2.5 rounded-xl bg-white hover:bg-blue-50 text-[#172554] font-bold text-xs sm:text-sm transition-colors shadow-sm inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
                  >
                    <span>Support &amp; Partnerships</span>
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  </button>
                )}
                {onSelectEducationTarget && (
                  <button
                    type="button"
                    onClick={() => onSelectEducationTarget('verify-certificate')}
                    className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white border border-white/20 font-semibold text-xs sm:text-sm transition-colors inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
                  >
                    <ShieldCheck className="w-4 h-4 text-sky-300 shrink-0" />
                    <span>Verify Digital Credential</span>
                  </button>
                )}
              </div>
            </div>

            <div className="lg:col-span-5 lg:flex lg:justify-end">
              <FooterNewsletterSignup
                sourceLabel="Sportech Innovations"
                title="Group Dispatches & Announcements"
                description="Stay informed on new academies, live broadcasts, partnerships, and technical releases."
              />
            </div>
          </div>
        </div>

        {/* Tier 2: 12-Column Corporate & Ecosystem Directory */}
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-10 sm:py-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-8 lg:gap-10">
          {/* Column 1: Brand Identity, Verified Contact & Social Channels */}
          <div className="sm:col-span-2 lg:col-span-4 space-y-4">
            <SportechInnovationsLogo
              variant="dark"
              size="md"
              showBorder={false}
              onClick={navigateToOverview}
              ariaLabel={`${content.logoTitle || 'SPORTECH'} ${content.logoSubtitle || 'INNOVATIONS'} Overview`}
            />
            {content.footerTagline && (
              <p className="text-xs sm:text-sm text-blue-100/90 leading-relaxed max-w-md">
                {content.footerTagline}
              </p>
            )}
            <div className="space-y-2 text-xs sm:text-sm text-blue-50">
              {content.footerLocation && (
                <div className="flex items-start gap-2.5">
                  <MapPin className="w-4 h-4 text-sky-300 shrink-0 mt-0.5" />
                  <span>{content.footerLocation}</span>
                </div>
              )}
              {content.footerContactEmail && (
                <div className="flex items-center gap-2.5 min-w-0">
                  <Mail className="w-4 h-4 text-sky-300 shrink-0" />
                  <a
                    href={sanitizeMailtoHref(content.footerContactEmail)}
                    className="hover:text-white underline underline-offset-4 min-w-0 break-all"
                  >
                    {content.footerContactEmail}
                  </a>
                </div>
              )}
              <div className="flex items-center gap-2.5 text-blue-100/85">
                <Clock className="w-4 h-4 text-sky-300 shrink-0" />
                <span>Office Hours: Mon–Sat · 8:00 AM – 6:00 PM EAT</span>
              </div>
            </div>
            <div className="pt-1 space-y-2.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-blue-200">
                Connect With Us
              </div>
              <SocialLinks variant="footer" />
            </div>
          </div>

          {/* Column 2: Company & Divisions */}
          <div className="lg:col-span-3 space-y-4">
            <h4 className="text-xs font-bold uppercase tracking-wider text-blue-200 pb-2.5 border-b border-white/15">
              Company &amp; Divisions
            </h4>
            <ul className="space-y-2.5 text-xs sm:text-sm">
              <li>
                <button
                  type="button"
                  onClick={navigateToOverview}
                  className={`text-left transition-colors cursor-pointer ${
                    !activeMenuPage ? 'text-white font-bold' : 'text-blue-100/85 hover:text-white'
                  }`}
                >
                  Overview
                </button>
              </li>
              {activeNavItems.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => navigateToMenuPage(item)}
                    className={`text-left transition-colors cursor-pointer ${
                      activePageSlug === item.slug
                        ? 'text-sky-300 font-bold'
                        : 'text-blue-100/85 hover:text-white'
                    }`}
                  >
                    {item.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {/* Column 3: Trust & Governance */}
          <div className="lg:col-span-2 space-y-4">
            <h4 className="text-xs font-bold uppercase tracking-wider text-blue-200 pb-2.5 border-b border-white/15">
              Trust &amp; Policies
            </h4>
            <ul className="space-y-2.5 text-xs sm:text-sm">
              {onSelectEducationTarget && (
                <li>
                  <button
                    type="button"
                    onClick={() => onSelectEducationTarget('verify-certificate')}
                    className="text-left text-blue-100/85 hover:text-white hover:underline underline-offset-4 transition-colors cursor-pointer"
                  >
                    Verify Credential
                  </button>
                </li>
              )}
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
                  Safeguarding &amp; Ethics
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => openPolicy('accessibility')}
                  className="text-left text-blue-100/85 hover:text-white hover:underline underline-offset-4 transition-colors cursor-pointer"
                >
                  Accessibility Notice
                </button>
              </li>
            </ul>
          </div>

          {/* Column 4: Live Platforms */}
          <div className="lg:col-span-3 space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-blue-200 pb-2.5 border-b border-white/15">
              Live Platforms
            </h4>
            <button
              type="button"
              onClick={handleEnterEducationClean}
              className="w-full text-left p-3.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/20 transition-colors cursor-pointer space-y-1"
            >
              <div className="flex items-center justify-between gap-2 text-xs font-bold text-white">
                <span className="flex items-center gap-1.5">
                  <GraduationCap className="w-3.5 h-3.5 text-sky-300" />
                  <span>Sportech Education</span>
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-sky-300" />
              </div>
              <p className="text-[11px] text-blue-100/85">
                Code, Athlete, Coaches &amp; Referees Academies
              </p>
            </button>
            <button
              type="button"
              onClick={handleEnterPodcastClean}
              className="w-full text-left p-3.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/20 transition-colors cursor-pointer space-y-1"
            >
              <div className="flex items-center justify-between gap-2 text-xs font-bold text-white">
                <span className="flex items-center gap-1.5">
                  <Mic className="w-3.5 h-3.5 text-sky-300" />
                  <span>Sportech Podcast</span>
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-sky-300" />
              </div>
              <p className="text-[11px] text-blue-100/85">
                Live Broadcasts, Conversations &amp; Media Studio
              </p>
            </button>
            {onEnterShop && (
              <button
                type="button"
                onClick={handleEnterShopClean}
                className="w-full text-left p-3.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/20 transition-colors cursor-pointer space-y-1"
              >
                <div className="flex items-center justify-between gap-2 text-xs font-bold text-white">
                  <span className="flex items-center gap-1.5">
                    <ShoppingBag className="w-3.5 h-3.5 text-sky-300" />
                    <span>Sportech Shop</span>
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-sky-300" />
                </div>
                <p className="text-[11px] text-blue-100/85">
                  Official Sports Gear, Kits &amp; Club Equipment
                </p>
              </button>
            )}
            <div className="flex items-center gap-2 text-[11px] text-blue-200 pt-1">
              <ShieldCheck className="w-3.5 h-3.5 text-sky-300 shrink-0" />
              <span>QR-Verified Digital Credentials</span>
            </div>
          </div>
        </div>

        {/* Tier 3: Unified Legal Bottom Bar */}
        {(() => {
          const rawCopyright = (
            content.footerCopyright ||
            `© ${new Date().getFullYear()} Sportech Innovations. All rights reserved.`
          ).trim();
          const match = rawCopyright.match(/^(©\s*\d{4}\s*Sportech\s*Innovations)(.*)$/i);
          const prefix = match ? match[1] : rawCopyright;
          const suffix = match ? match[2] : '';
          return (
            <FooterLegalBar
              copyrightPrefix={prefix}
              copyrightSuffix={suffix}
              onCopyrightBrandClick={handleFooterAdminSignIn}
              onOpenPolicy={openPolicy}
              extraAction={
                onOpenEnquiryModal
                  ? { label: 'Support & Partnerships', onClick: onOpenEnquiryModal }
                  : undefined
              }
              containerClassName="max-w-[1440px]"
            />
          );
        })()}
      </footer>

      {/* MODAL FOR UPCOMING / BETA SERVICES */}
      {detailModalService && (
        <div className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-xl rounded-2xl bg-white border border-stone-200 overflow-hidden shadow-2xl">
            <div className="relative aspect-[16/9] bg-[#0f172a]">
              {resolveInnovationsImage(detailModalService.imageUrl, 'devices') && (
                <img
                  src={resolveInnovationsImage(detailModalService.imageUrl, 'devices')}
                  alt={detailModalService.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              )}
              <button
                type="button"
                onClick={() => setDetailModalService(null)}
                aria-label="Close service preview"
                className="absolute top-3 right-3 p-2 rounded-xl bg-slate-950/70 hover:bg-slate-950 text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#245BFF]">
                  {detailModalService.badgeText} · {detailModalService.tagline}
                </div>
                <h3 className="text-2xl font-extrabold text-slate-950 mt-1">
                  {detailModalService.title}
                </h3>
              </div>
              <p className="text-sm text-slate-600 leading-relaxed">
                {detailModalService.description}
              </p>
              <div className="pt-2 flex flex-wrap items-center justify-end gap-2.5">
                {onOpenEnquiryModal && (
                  <button
                    type="button"
                    onClick={() => {
                      setDetailModalService(null);
                      onOpenEnquiryModal();
                    }}
                    className="px-4 py-2.5 rounded-xl border border-stone-200 text-xs font-semibold text-slate-700 hover:bg-stone-50 cursor-pointer"
                  >
                    Request Early Access
                  </button>
                )}
                {detailModalService.actionType === 'external_url' && sanitizeSafeHref(detailModalService.targetUrl) ? (
                  <a
                    href={sanitizeSafeHref(detailModalService.targetUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-5 py-2.5 rounded-xl bg-[#245BFF] hover:bg-[#1A46D6] text-white text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <span>{detailModalService.ctaLabel}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setDetailModalService(null);
                      handleEnterEducationClean();
                    }}
                    className="px-5 py-2.5 rounded-xl bg-[#245BFF] hover:bg-[#1A46D6] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>Open Sportech Education</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
      <PlatformChooserModal
        isOpen={platformPickerOpen}
        mode="choose_service"
        platforms={authSelectablePlatforms}
        onClose={() => setPlatformPickerOpen(false)}
        onSelectPlatform={handleChooseServiceAndContinue}
        onManagePlatforms={isAdmin && onOpenAdminEditor ? onOpenAdminEditor : undefined}
      />
      <LegalPolicyModal
        isOpen={legalModalOpen}
        initialTab={legalTab}
        onClose={() => setLegalModalOpen(false)}
        brandContext="Sportech Innovations"
      />
    </div>
  );
};
