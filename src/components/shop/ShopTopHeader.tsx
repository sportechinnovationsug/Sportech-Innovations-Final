import React, { useState, useRef, useEffect } from 'react';
import {
  Search,
  ShoppingBag,
  ChevronDown,
  ChevronRight,
  Truck,
  RotateCcw,
  ShieldCheck,
  HelpCircle,
  Headphones,
  MessageCircle,
  Mail,
  Home,
  Info,
  Phone,
  Compass,
  LayoutDashboard,
  CalendarDays,
  Layers,
  GraduationCap,
  Mic,
  Building2,
  UserPlus,
  LogOut,
  X,
  LifeBuoy,
  Trophy,
  SlidersHorizontal,
} from 'lucide-react';
import { useCart } from '../../context/CartContext';
import { useAuth } from '../../context/AuthContext';
import {
  ShopActiveScreen,
  ShopHelpTab,
  SportCategory,
  ProductSegment,
} from '../../types';
import { SPORTS_LIST, SEGMENTS_LIST } from '../../data/shopData';
import {
  shopSiteContentService,
  ContactUsContent,
  HelpCenterContent,
  DEFAULT_HELP_CONTENT,
} from '../../services/shop/shopSiteContent';
import { SportechInnovationsLogo } from '../SportechInnovationsLogo';
import { ShopSportIcon, getShopSportDisplayName } from './ShopSportIcon';

type ShopExploreHeadingKey =
  | 'storefront'
  | 'disciplines'
  | 'segments'
  | 'help'
  | 'platform'
  | 'admin';

interface ShopTopHeaderProps {
  activeScreen: ShopActiveScreen;
  selectedSport: SportCategory | null;
  selectedSegment: ProductSegment | null;
  onSelectSport: (sport: SportCategory | null) => void;
  onSelectSegment: (segment: ProductSegment | null) => void;
  onNavigate: (screen: ShopActiveScreen, helpTab?: ShopHelpTab) => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  onOpenAccount: () => void;
  onOpenAdmin: () => void;
  onNavigateEcosystem?: (target: 'innovations' | 'education' | 'podcast') => void;
  overlayHero?: boolean;
}

const SCREEN_LABELS: Record<ShopActiveScreen, string> = {
  home: 'Store Home',
  catalog: 'Catalog',
  disciplines: 'Disciplines',
  dashboard: 'Athlete Hub',
  schedule: 'Orders & Dispatch',
  about: 'About Us',
  contact: 'Contact',
  help: 'Help Center',
  admin: 'Admin Console',
};

export const ShopTopHeader: React.FC<ShopTopHeaderProps> = ({
  activeScreen,
  selectedSport,
  selectedSegment,
  onSelectSport,
  onSelectSegment,
  onNavigate,
  searchQuery,
  setSearchQuery,
  onOpenAccount,
  onOpenAdmin,
  onNavigateEcosystem,
  overlayHero = false,
}) => {
  const { totalItems, setIsCartOpen } = useCart();
  const { user, profile, isAdmin, isSuperAdmin, logout } = useAuth();

  const [exploreOpen, setExploreOpen] = useState(false);
  const [activeExploreHeading, setActiveExploreHeading] =
    useState<ShopExploreHeadingKey | null>(null);
  const [activeExploreHeadingTop, setActiveExploreHeadingTop] = useState<number>(0);
  const [mobileExpandedHeading, setMobileExpandedHeading] =
    useState<ShopExploreHeadingKey | null>(null);
  const [isHelpDropdownOpen, setIsHelpDropdownOpen] = useState(false);
  const [isUserDropdownOpen, setIsUserDropdownOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);

  const [contactInfo, setContactInfo] = useState<ContactUsContent>(
    () => shopSiteContentService.getSiteContent().contact
  );
  const [helpContent, setHelpContent] = useState<HelpCenterContent>(
    () => shopSiteContentService.getSiteContent().help || DEFAULT_HELP_CONTENT
  );

  const exploreTriggerRef = useRef<HTMLButtonElement>(null);
  const exploreDesktopPanelRef = useRef<HTMLDivElement>(null);
  const exploreMobilePanelRef = useRef<HTMLDivElement>(null);
  const helpMenuRef = useRef<HTMLDivElement>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const mobileSearchTriggerRef = useRef<HTMLButtonElement>(null);
  const mobileSearchPanelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleContentUpdate = () => {
      const current = shopSiteContentService.getSiteContent();
      setContactInfo(current.contact);
      setHelpContent(current.help || DEFAULT_HELP_CONTENT);
    };
    window.addEventListener('sportech_shop_site_content_updated', handleContentUpdate);
    return () =>
      window.removeEventListener('sportech_shop_site_content_updated', handleContentUpdate);
  }, []);

  const closeAllMenus = () => {
    setExploreOpen(false);
    setActiveExploreHeading(null);
    setActiveExploreHeadingTop(0);
    setMobileExpandedHeading(null);
    setIsHelpDropdownOpen(false);
    setIsUserDropdownOpen(false);
  };

  useEffect(() => {
    const isInside = (ref: React.RefObject<HTMLElement | null>, target: Node) =>
      Boolean(ref.current && ref.current.contains(target));

    const handleOutsidePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;

      const insideExplore =
        isInside(exploreTriggerRef, target) ||
        isInside(exploreDesktopPanelRef, target) ||
        isInside(exploreMobilePanelRef, target);

      if (!insideExplore) {
        setExploreOpen(false);
        setActiveExploreHeading(null);
        setMobileExpandedHeading(null);
      }

      if (!isInside(helpMenuRef, target)) {
        setIsHelpDropdownOpen(false);
      }

      if (!isInside(userMenuRef, target)) {
        setIsUserDropdownOpen(false);
      }

      if (
        !isInside(mobileSearchTriggerRef, target) &&
        !isInside(mobileSearchPanelRef, target)
      ) {
        setMobileSearchOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeAllMenus();
        setMobileSearchOpen(false);
      }
    };

    document.addEventListener('pointerdown', handleOutsidePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handleOutsidePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const handleNavigateScreen = (screen: ShopActiveScreen, helpTab?: ShopHelpTab) => {
    closeAllMenus();
    setMobileSearchOpen(false);
    onNavigate(screen, helpTab);
  };

  const handleSelectDiscipline = (sport: SportCategory | null) => {
    closeAllMenus();
    setMobileSearchOpen(false);
    onSelectSport(sport);
    onNavigate('catalog');
  };

  const handleSelectRange = (segment: ProductSegment | null) => {
    closeAllMenus();
    setMobileSearchOpen(false);
    onSelectSegment(segment);
    onNavigate('catalog');
  };

  const handleSearchSubmit = () => {
    closeAllMenus();
    setMobileSearchOpen(false);
    if (activeScreen !== 'catalog') {
      onNavigate('catalog');
    }
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleSearchSubmit();
    }
  };

  const displayName =
    profile?.displayName ||
    user?.displayName ||
    user?.providerData?.find((p) => Boolean(p.displayName))?.displayName ||
    (user?.email ? user.email.split('@')[0] : 'Athlete');

  const firstName =
    profile?.displayName?.split(' ')[0] ||
    user?.displayName?.split(' ')[0] ||
    user?.email?.split('@')[0] ||
    'Member';

  const initials = (displayName || 'SP').charAt(0).toUpperCase();

  const ICON_MAP: Record<string, React.ReactNode> = {
    order: <ShoppingBag className="w-4 h-4 text-[#245BFF]" />,
    track: <Truck className="w-4 h-4 text-[#245BFF]" />,
    returns: <RotateCcw className="w-4 h-4 text-slate-700" />,
    warranty: <ShieldCheck className="w-4 h-4 text-emerald-600" />,
    faqs: <HelpCircle className="w-4 h-4 text-slate-600" />,
    live_help: <Headphones className="w-4 h-4 text-[#245BFF]" />,
    whatsapp: <MessageCircle className="w-4 h-4 text-emerald-600" />,
    message: <Mail className="w-4 h-4 text-slate-700" />,
  };

  const dynamicMenuItems = (helpContent.menuItems || DEFAULT_HELP_CONTENT.menuItems)
    .filter((it) => it.isActive !== false)
    .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0))
    .map((it) => ({
      id: it.id as ShopHelpTab,
      title: it.title,
      subtitle: it.subtitle,
      badge: it.badge,
      icon: ICON_MAP[it.id] || <HelpCircle className="w-4 h-4 text-slate-600" />,
    }));

  const exploreHeadings: {
    key: ShopExploreHeadingKey;
    label: string;
    subtitle: string;
    countLabel: string;
    icon: React.ComponentType<{ className?: string }>;
    group: 'Main Directory' | 'Role Workspace';
  }[] = [
    {
      key: 'storefront',
      label: 'Shop Navigation',
      subtitle: 'Home, catalog, athlete hub & orders',
      countLabel: '7 pages',
      icon: ShoppingBag,
      group: 'Main Directory',
    },
    {
      key: 'disciplines',
      label: 'Sports Disciplines',
      subtitle: 'Filter athletic gear by sport',
      countLabel: `${SPORTS_LIST.length} sports`,
      icon: Trophy,
      group: 'Main Directory',
    },
    {
      key: 'segments',
      label: 'Equipment Ranges',
      subtitle: 'Match gear, training, wear & recovery',
      countLabel: `${SEGMENTS_LIST.length} ranges`,
      icon: SlidersHorizontal,
      group: 'Main Directory',
    },
    {
      key: 'help',
      label: 'Help & Policies',
      subtitle: 'Order steps, tracking, returns & warranty',
      countLabel: `${dynamicMenuItems.length} guides`,
      icon: LifeBuoy,
      group: 'Main Directory',
    },
    {
      key: 'platform',
      label: 'Sportech Ecosystem',
      subtitle: 'Switch between Innovations, Education & Podcast',
      countLabel: '3 portals',
      icon: Compass,
      group: 'Main Directory',
    },
  ];

  if (isAdmin && Boolean(user)) {
    exploreHeadings.push({
      key: 'admin',
      label: 'Shop Admin Console',
      subtitle: 'Products CRUD, orders, pickup depots & CMS',
      countLabel: 'Console',
      icon: ShieldCheck,
      group: 'Role Workspace',
    });
  }

  const mainHeadings = exploreHeadings.filter((h) => h.group === 'Main Directory');
  const roleHeadings = exploreHeadings.filter((h) => h.group === 'Role Workspace');
  const activeHeadingObj =
    exploreHeadings.find((h) => h.key === activeExploreHeading) || null;

  const renderHeadingItems = (headingKey: ShopExploreHeadingKey) => {
    switch (headingKey) {
      case 'storefront':
        return (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {[
              {
                id: 'home' as ShopActiveScreen,
                label: 'Store Home',
                desc: 'Featured drops, deals & highlights',
                icon: Home,
              },
              {
                id: 'catalog' as ShopActiveScreen,
                label: 'All Equipment Catalog',
                desc: 'Browse full pro inventory in UGX',
                icon: ShoppingBag,
              },
              {
                id: 'disciplines' as ShopActiveScreen,
                label: 'Disciplines & Standards',
                desc: 'Gear specs across sports',
                icon: Layers,
              },
              {
                id: 'dashboard' as ShopActiveScreen,
                label: 'Athlete Hub',
                desc: 'Personal gear picks & activity',
                icon: LayoutDashboard,
              },
              {
                id: 'schedule' as ShopActiveScreen,
                label: 'Orders & Dispatch',
                desc: 'Track orders & delivery schedule',
                icon: CalendarDays,
              },
              {
                id: 'about' as ShopActiveScreen,
                label: 'About Sportech Shop',
                desc: 'Mission, quality & sourcing',
                icon: Info,
              },
              {
                id: 'contact' as ShopActiveScreen,
                label: 'Contact & Inquiries',
                desc: 'Store support & team orders',
                icon: Phone,
              },
            ].map((item) => {
              const Icon = item.icon;
              const isActive = activeScreen === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavigateScreen(item.id)}
                  className={`w-full text-left px-3.5 py-2.5 rounded-xl flex items-start gap-2.5 transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#EEF2FF] text-[#245BFF] border border-blue-200/80'
                      : 'hover:bg-slate-50 text-slate-800 border border-stone-200/60'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 mt-0.5 shrink-0 ${
                      isActive ? 'text-[#245BFF]' : 'text-slate-500'
                    }`}
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-bold leading-snug">{item.label}</div>
                    <div className="text-[11px] text-slate-500 truncate">{item.desc}</div>
                  </div>
                </button>
              );
            })}
          </div>
        );

      case 'disciplines':
        return (
          <div className="space-y-2 max-h-[54vh] overflow-y-auto pr-1">
            <button
              type="button"
              onClick={() => handleSelectDiscipline(null)}
              className={`w-full text-left px-3.5 py-2.5 rounded-xl text-xs font-bold flex items-center justify-between gap-2 border transition-colors cursor-pointer ${
                activeScreen === 'catalog' && selectedSport === null
                  ? 'bg-[#245BFF] text-white border-[#245BFF]'
                  : 'bg-[#faf8f5] hover:bg-blue-50 text-slate-800 border-stone-200/70'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <ShopSportIcon sportId="all" size="xs" />
                <span>All Equipment (Every Sport)</span>
              </span>
              <ChevronRight className="w-3.5 h-3.5 shrink-0 opacity-75" />
            </button>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {SPORTS_LIST.map((sp) => {
                const isSelected = activeScreen === 'catalog' && selectedSport === sp.id;
                const displayName = getShopSportDisplayName(sp.id);
                return (
                  <button
                    key={sp.id}
                    type="button"
                    onClick={() => handleSelectDiscipline(sp.id)}
                    className={`text-left px-3 py-2.5 rounded-xl text-xs font-semibold border flex items-center gap-2.5 transition-colors cursor-pointer min-w-0 ${
                      isSelected
                        ? 'bg-[#245BFF] text-white border-[#245BFF]'
                        : 'text-slate-700 hover:text-[#245BFF] hover:bg-blue-50/70 border-stone-200/60'
                    }`}
                  >
                    <ShopSportIcon sportId={sp.id} size="xs" />
                    <span className="truncate">{displayName}</span>
                  </button>
                );
              })}
            </div>
          </div>
        );

      case 'segments':
        return (
          <div className="space-y-2 max-h-[54vh] overflow-y-auto pr-1">
            <button
              type="button"
              onClick={() => handleSelectRange(null)}
              className={`w-full text-left px-3.5 py-2.5 rounded-xl text-xs font-bold flex items-center justify-between border transition-colors cursor-pointer ${
                activeScreen === 'catalog' && selectedSegment === null
                  ? 'bg-[#EEF2FF] text-[#245BFF] border border-blue-200/80'
                  : 'bg-[#faf8f5] hover:bg-blue-50 text-slate-800 border-stone-200/70'
              }`}
            >
              <span>All Gear Ranges</span>
              <ChevronRight className="w-3.5 h-3.5 shrink-0 opacity-75" />
            </button>

            <div className="grid grid-cols-1 gap-1.5">
              {SEGMENTS_LIST.map((sg) => {
                const isSelected = activeScreen === 'catalog' && selectedSegment === sg.id;
                return (
                  <button
                    key={sg.id}
                    type="button"
                    onClick={() => handleSelectRange(sg.id)}
                    className={`w-full text-left px-3.5 py-2.5 rounded-xl border transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#245BFF] text-white border-[#245BFF]'
                        : 'bg-[#faf8f5] hover:bg-blue-50 text-slate-800 border-stone-200/70'
                    }`}
                  >
                    <div className="text-xs font-bold">{sg.name}</div>
                    <div
                      className={`text-[11px] mt-0.5 truncate ${
                        isSelected ? 'text-blue-100' : 'text-slate-500'
                      }`}
                    >
                      {sg.description}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        );

      case 'help':
        return (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-[54vh] overflow-y-auto pr-1">
            {dynamicMenuItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigateScreen('help', item.id)}
                className="w-full text-left px-3 py-2.5 rounded-xl border border-stone-200/70 bg-[#faf8f5] hover:bg-blue-50 transition-colors cursor-pointer flex items-start gap-2.5"
              >
                <div className="p-1.5 rounded-lg bg-white border border-stone-200 shrink-0 mt-0.5">
                  {item.icon}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 truncate">{item.title}</div>
                  <div className="text-[11px] text-slate-500 truncate">{item.subtitle}</div>
                </div>
              </button>
            ))}
          </div>
        );

      case 'platform':
        return (
          <div className="grid grid-cols-1 gap-2">
            {onNavigateEcosystem && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    closeAllMenus();
                    onNavigateEcosystem('innovations');
                  }}
                  className="w-full text-left px-3.5 py-2.5 rounded-xl text-xs font-semibold bg-[#faf8f5] hover:bg-blue-50 text-slate-800 border border-stone-200/70 flex items-center gap-3 cursor-pointer"
                >
                  <Building2 className="w-4 h-4 text-slate-600 shrink-0" />
                  <div className="min-w-0">
                    <div className="font-bold text-slate-900">Sportech Innovations</div>
                    <div className="text-[11px] text-slate-500 truncate">
                      Parent portal, company &amp; newsroom
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    closeAllMenus();
                    onNavigateEcosystem('education');
                  }}
                  className="w-full text-left px-3.5 py-2.5 rounded-xl text-xs font-semibold bg-[#faf8f5] hover:bg-blue-50 text-slate-800 border border-stone-200/70 flex items-center gap-3 cursor-pointer"
                >
                  <GraduationCap className="w-4 h-4 text-[#245BFF] shrink-0" />
                  <div className="min-w-0">
                    <div className="font-bold text-slate-900">Sportech Education</div>
                    <div className="text-[11px] text-slate-500 truncate">
                      4 academies, courses &amp; QR certificates
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    closeAllMenus();
                    onNavigateEcosystem('podcast');
                  }}
                  className="w-full text-left px-3.5 py-2.5 rounded-xl text-xs font-semibold bg-[#faf8f5] hover:bg-blue-50 text-slate-800 border border-stone-200/70 flex items-center gap-3 cursor-pointer"
                >
                  <Mic className="w-4 h-4 text-indigo-600 shrink-0" />
                  <div className="min-w-0">
                    <div className="font-bold text-slate-900">Sportech Podcast</div>
                    <div className="text-[11px] text-slate-500 truncate">
                      Live studio broadcasts, reels &amp; audio
                    </div>
                  </div>
                </button>
              </>
            )}
          </div>
        );

      case 'admin':
        return (
          <div className="space-y-2.5">
            <p className="text-xs text-slate-600 leading-relaxed">
              Manage athletic gear inventory, track customer orders, update pickup depots, and edit storefront banners.
            </p>
            <button
              type="button"
              onClick={() => {
                closeAllMenus();
                onOpenAdmin();
              }}
              className="w-full px-4 py-3 rounded-xl bg-slate-950 hover:bg-[#245BFF] text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Open Shop Admin Console</span>
            </button>
          </div>
        );
    }
  };

  return (
    <div
      className={`sticky top-0 z-50 ${
        overlayHero ? 'h-0 overflow-visible ' : ''
      }w-full max-w-full pointer-events-none`}
    >
      <div
        className={`w-full px-2 min-[380px]:px-3 sm:px-5 lg:px-10 pt-2 sm:pt-3 lg:pt-3.5${
          overlayHero ? '' : ' pb-1.5'
        }`}
      >
        {/* FLOATING MILKY-WHITE ROUNDED NAV CAPSULE (Consistent with Innovations, Education & Podcast) */}
        <header className="pointer-events-auto relative z-50 mx-auto max-w-[1440px] rounded-full bg-[#faf8f5]/92 backdrop-blur-xl border border-white/85 shadow-[0_12px_32px_-10px_rgba(15,23,42,0.24)] px-2.5 min-[380px]:px-3.5 sm:px-5 lg:px-7">
          <div className="h-[46px] sm:h-[54px] lg:h-[58px] 3xl:h-[62px] flex items-center justify-between gap-1 min-[390px]:gap-1.5 sm:gap-2.5 lg:gap-4 2xl:gap-6 3xl:gap-8 min-w-0">
            {/* Left Zone: Sportech Innovations Logo + Divider + Explore Mega-Menu Trigger + Breadcrumb */}
            <div className="flex items-center gap-2.5 min-[390px]:gap-3 sm:gap-4 lg:gap-5 shrink min-w-0">
              <div className="shrink-0 flex items-center">
                <SportechInnovationsLogo
                  variant="light"
                  size="nav"
                  format="rectangular"
                  showBorder={false}
                  onClick={() => {
                    closeAllMenus();
                    if (onNavigateEcosystem) {
                      onNavigateEcosystem('innovations');
                    } else {
                      handleNavigateScreen('home');
                    }
                  }}
                  ariaLabel="Sportech Innovations Home"
                />
              </div>

              <span
                className="hidden xl:inline-block h-5 sm:h-6 w-px bg-stone-200 shrink-0"
                aria-hidden="true"
              />

              <button
                ref={exploreTriggerRef}
                type="button"
                onClick={() => {
                  setIsHelpDropdownOpen(false);
                  setIsUserDropdownOpen(false);
                  setMobileSearchOpen(false);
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

              {activeScreen !== 'home' && (
                <div className="hidden xl:flex items-center gap-2 text-xs text-slate-500 pl-2.5 border-l border-stone-200 min-w-0">
                  <button
                    type="button"
                    onClick={() => handleNavigateScreen('home')}
                    className="hover:text-[#245BFF] transition-colors cursor-pointer whitespace-nowrap font-medium"
                  >
                    Home
                  </button>
                  <ChevronRight className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                  <span className="text-slate-950 font-bold truncate max-w-[130px]">
                    {SCREEN_LABELS[activeScreen] || 'Catalog'}
                  </span>
                </div>
              )}
            </div>

            {/* Center Zone: Fluid Gear Search Bar (Matches TopNavbar) */}
            <div className="flex-1 max-w-sm lg:max-w-lg xl:max-w-xl hidden md:block min-w-0">
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <Search className="w-3.5 h-3.5 lg:w-4 lg:h-4" />
                </div>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setSearchQuery(nextVal);
                    if (nextVal && activeScreen !== 'catalog') {
                      onNavigate('catalog');
                    }
                  }}
                  onKeyDown={handleSearchKeyDown}
                  placeholder="Search cleats, kits, gear, sports..."
                  className="w-full pl-9 lg:pl-10 pr-20 py-1.5 lg:py-2 bg-white/80 border border-stone-200 rounded-full text-xs lg:text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#245BFF] focus:bg-white transition-all"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="absolute inset-y-0 right-11 px-1.5 flex items-center text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleSearchSubmit}
                  aria-label="Search gear"
                  className="absolute inset-y-1 right-1 px-3 rounded-full bg-[#245BFF] hover:bg-[#1A46D6] text-white text-xs font-semibold flex items-center justify-center transition-colors cursor-pointer"
                >
                  <Search className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Right Zone: Mobile Search + Enquire + Help Desk + Shopping Bag + Admin + Auth/Account */}
            <div className="flex items-center gap-1 min-[390px]:gap-1.5 sm:gap-2 lg:gap-2.5 shrink-0">
              <button
                ref={mobileSearchTriggerRef}
                type="button"
                onClick={() => {
                  closeAllMenus();
                  setMobileSearchOpen((prev) => !prev);
                }}
                aria-label="Toggle search bar"
                className="md:hidden w-7 h-7 min-[390px]:w-7.5 min-[390px]:h-7.5 flex items-center justify-center rounded-full text-slate-600 hover:text-[#245BFF] hover:bg-blue-50 border border-stone-200 transition-colors cursor-pointer shrink-0"
              >
                <Search className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => handleNavigateScreen('contact')}
                className="hidden lg:inline-flex items-center gap-1.5 px-3 lg:px-3.5 py-1.5 lg:py-2 rounded-full text-xs lg:text-[13px] font-semibold text-slate-700 hover:text-[#245BFF] hover:bg-blue-50 border border-stone-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                title="Store Contact & Institutional Orders"
              >
                <Mail className="w-3.5 h-3.5 text-slate-500" />
                <span>Enquire</span>
              </button>

              {/* Help Desk Dropdown (Matches Innovations, Education & Podcast) */}
              <div className="relative shrink-0" ref={helpMenuRef}>
                <button
                  type="button"
                  onClick={() => {
                    setExploreOpen(false);
                    setIsUserDropdownOpen(false);
                    setIsHelpDropdownOpen((prev) => !prev);
                  }}
                  aria-expanded={isHelpDropdownOpen}
                  className={`w-7 h-7 min-[390px]:w-7.5 min-[390px]:h-7.5 sm:w-auto sm:h-auto sm:px-3 lg:px-3.5 sm:py-1.5 lg:py-2 rounded-full border text-xs lg:text-[13px] font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    activeScreen === 'help' || isHelpDropdownOpen
                      ? 'text-[#245BFF] bg-[#EEF2FF] border-blue-200 font-bold'
                      : 'text-slate-700 border-stone-200 hover:border-blue-300 hover:bg-blue-50/50'
                  }`}
                >
                  <HelpCircle className="w-3.5 h-3.5 text-[#245BFF] shrink-0" />
                  <span className="hidden lg:inline">Help Desk</span>
                  <ChevronDown
                    className={`hidden sm:block w-3.5 h-3.5 text-slate-400 transition-transform ${
                      isHelpDropdownOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {isHelpDropdownOpen && (
                  <div className="absolute right-0 mt-2 w-[min(92vw,21rem)] max-h-[75dvh] overflow-y-auto bg-white border border-stone-200 rounded-2xl shadow-2xl p-2.5 z-50 text-slate-800 space-y-1">
                    <div className="px-3 py-2 border-b border-stone-100 flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <LifeBuoy className="w-4 h-4 text-[#245BFF]" />
                        <span className="text-xs font-bold text-slate-900">
                          Shop Help Desk
                        </span>
                      </div>
                      <span className="text-[11px] font-semibold text-[#245BFF]">
                        Kampala Hub
                      </span>
                    </div>

                    <div className="pt-1 space-y-0.5">
                      {dynamicMenuItems.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleNavigateScreen('help', item.id)}
                          className="w-full px-3 py-2 flex items-start gap-2.5 hover:bg-blue-50/70 rounded-xl transition-colors text-left cursor-pointer group"
                        >
                          <div className="p-1.5 rounded-lg bg-[#FAF8F5] border border-stone-200 shrink-0 mt-0.5">
                            {item.icon}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="text-xs font-semibold text-slate-900 group-hover:text-[#245BFF] transition-colors flex items-center gap-1.5">
                              <span className="truncate">{item.title}</span>
                              {item.badge && (
                                <span className="text-[10px] text-[#245BFF] font-bold">
                                  {item.badge}
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-slate-500 truncate">
                              {item.subtitle}
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>

                    {onNavigateEcosystem && (
                      <div className="pt-1.5 border-t border-stone-100 space-y-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            closeAllMenus();
                            onNavigateEcosystem('innovations');
                          }}
                          className="w-full text-left px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-[#245BFF] rounded-xl flex items-center gap-2 cursor-pointer transition-colors"
                        >
                          <Building2 className="w-3.5 h-3.5 text-slate-600" />
                          <span>Sportech Innovations</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            closeAllMenus();
                            onNavigateEcosystem('education');
                          }}
                          className="w-full text-left px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-[#245BFF] rounded-xl flex items-center gap-2 cursor-pointer transition-colors"
                        >
                          <GraduationCap className="w-3.5 h-3.5 text-[#245BFF]" />
                          <span>Sportech Education</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            closeAllMenus();
                            onNavigateEcosystem('podcast');
                          }}
                          className="w-full text-left px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-[#245BFF] rounded-xl flex items-center gap-2 cursor-pointer transition-colors"
                        >
                          <Mic className="w-3.5 h-3.5 text-indigo-600" />
                          <span>Sportech Podcast</span>
                        </button>
                      </div>
                    )}

                    {contactInfo.phone?.trim() && (
                      <div className="px-3 py-2 bg-[#FAF8F5] border-t border-stone-100 flex items-center justify-between text-xs rounded-b-xl mt-1">
                        <span className="text-slate-500 text-[11px]">Phone support:</span>
                        <a
                          href={`tel:${contactInfo.phone.replace(/[^0-9+]/g, '')}`}
                          className="text-[#245BFF] hover:underline font-bold text-[11px]"
                        >
                          {contactInfo.phone}
                        </a>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Shopping Bag Button */}
              <button
                type="button"
                onClick={() => {
                  closeAllMenus();
                  setIsCartOpen(true);
                }}
                className="relative w-7 h-7 min-[390px]:w-7.5 min-[390px]:h-7.5 sm:w-auto sm:h-auto sm:px-3 lg:px-3.5 sm:py-1.5 lg:py-2 rounded-full border border-stone-200 hover:border-blue-300 hover:bg-blue-50/60 text-slate-700 hover:text-[#245BFF] text-xs lg:text-[13px] font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                aria-label="View Shopping Bag"
                title="Shopping Bag"
              >
                <ShoppingBag className="w-3.5 h-3.5 text-[#245BFF] shrink-0" />
                <span className="hidden xl:inline">Bag</span>
                {totalItems > 0 && (
                  <span className="absolute -top-1 -right-1 sm:static bg-[#245BFF] text-white text-[10px] font-bold min-w-[18px] h-[18px] px-1 rounded-full flex items-center justify-center tabular-nums">
                    {totalItems}
                  </span>
                )}
              </button>

              {isAdmin && Boolean(user) && (
                <button
                  type="button"
                  onClick={() => {
                    closeAllMenus();
                    onOpenAdmin();
                  }}
                  className="hidden xl:inline-flex items-center gap-1.5 px-3 lg:px-3.5 py-1.5 lg:py-2 rounded-full bg-blue-50 hover:bg-[#245BFF] text-[#245BFF] hover:text-white border border-blue-200 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                  <span>Shop Admin</span>
                </button>
              )}

              {/* Get started OR Authenticated Account Dropdown */}
              {!user ? (
                <button
                  type="button"
                  onClick={() => {
                    closeAllMenus();
                    onOpenAccount();
                  }}
                  className="px-2.5 min-[390px]:px-3 sm:px-3.5 lg:px-4 py-1.5 lg:py-2 rounded-full bg-[#245BFF] hover:bg-[#1A46D6] text-white font-bold text-[11px] min-[390px]:text-xs sm:text-[13px] flex items-center gap-1 sm:gap-1.5 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                >
                  <UserPlus className="hidden sm:block w-3.5 h-3.5 shrink-0" />
                  {/* Short label on phones so the top bar fits */}
                  <span className="hidden sm:inline">Get started</span>
                  <span className="sm:hidden">Join</span>
                </button>
              ) : (
                <div ref={userMenuRef} className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      setExploreOpen(false);
                      setIsHelpDropdownOpen(false);
                      setIsUserDropdownOpen((prev) => !prev);
                    }}
                    aria-expanded={isUserDropdownOpen}
                    className="flex items-center gap-1.5 sm:gap-2 p-0.5 sm:px-2 lg:px-2.5 sm:py-1 rounded-full border border-stone-200 hover:border-blue-300 hover:bg-blue-50/40 transition-colors cursor-pointer shrink-0"
                  >
                    <div className="w-7 h-7 sm:w-7.5 sm:h-7.5 lg:w-8 lg:h-8 rounded-full bg-[#245BFF] flex items-center justify-center text-[11px] font-bold text-white shadow-2xs overflow-hidden shrink-0">
                      {profile?.photoURL || user.photoURL ? (
                        <img
                          src={profile?.photoURL || user.photoURL || ''}
                          alt={displayName}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        initials
                      )}
                    </div>
                    <span className="text-xs lg:text-[13px] font-semibold text-slate-800 max-w-[96px] xl:max-w-[130px] truncate hidden xl:inline">
                      {firstName}
                    </span>
                    <ChevronDown
                      className={`hidden xl:block w-3.5 h-3.5 text-slate-400 transition-transform ${
                        isUserDropdownOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {isUserDropdownOpen && (
                    <div className="absolute right-0 mt-2 w-[min(92vw,16.5rem)] max-h-[75dvh] overflow-y-auto bg-white border border-stone-200 rounded-2xl shadow-xl p-2 z-50 text-slate-800">
                      <div className="px-3 py-2.5 border-b border-stone-100 mb-1 flex items-center gap-3">
                        <div className="w-9 h-9 rounded-full bg-slate-100 flex items-center justify-center overflow-hidden shrink-0 border border-stone-200">
                          {profile?.photoURL || user.photoURL ? (
                            <img
                              src={profile?.photoURL || user.photoURL || ''}
                              alt={displayName}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <span className="text-xs font-bold text-slate-700">{initials}</span>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-bold text-slate-900 truncate">
                            {displayName}
                          </p>
                          <p className="text-[11px] text-slate-500 truncate">{user.email}</p>
                          <span className="text-[10px] font-bold uppercase tracking-wider text-[#245BFF]">
                            {isSuperAdmin
                              ? 'Super Admin'
                              : isAdmin
                              ? 'Administrator'
                              : 'Shop Member'}
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleNavigateScreen('dashboard')}
                        className="w-full text-left px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-blue-50 hover:text-[#245BFF] rounded-xl flex items-center gap-2 cursor-pointer"
                      >
                        <LayoutDashboard className="w-4 h-4 text-[#245BFF]" />
                        <span>Athlete Hub</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleNavigateScreen('schedule')}
                        className="w-full text-left px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-blue-50 hover:text-[#245BFF] rounded-xl flex items-center gap-2 cursor-pointer"
                      >
                        <CalendarDays className="w-4 h-4 text-[#245BFF]" />
                        <span>Orders &amp; Dispatch</span>
                      </button>

                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => {
                            closeAllMenus();
                            onOpenAdmin();
                          }}
                          className="w-full text-left px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-blue-50 hover:text-[#245BFF] rounded-xl flex items-center gap-2 cursor-pointer"
                        >
                          <ShieldCheck className="w-4 h-4 text-[#245BFF]" />
                          <span>Shop Admin Console</span>
                        </button>
                      )}

                      {onNavigateEcosystem && (
                        <div className="pt-1 mt-1 border-t border-stone-100 space-y-0.5">
                          <button
                            type="button"
                            onClick={() => {
                              closeAllMenus();
                              onNavigateEcosystem('education');
                            }}
                            className="w-full text-left px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-blue-50 hover:text-[#245BFF] rounded-xl flex items-center gap-2 cursor-pointer"
                          >
                            <GraduationCap className="w-4 h-4 text-[#245BFF]" />
                            <span>Sportech Education</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              closeAllMenus();
                              onNavigateEcosystem('podcast');
                            }}
                            className="w-full text-left px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-blue-50 hover:text-[#245BFF] rounded-xl flex items-center gap-2 cursor-pointer"
                          >
                            <Mic className="w-4 h-4 text-indigo-600" />
                            <span>Sportech Podcast</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              closeAllMenus();
                              onNavigateEcosystem('innovations');
                            }}
                            className="w-full text-left px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-blue-50 hover:text-[#245BFF] rounded-xl flex items-center gap-2 cursor-pointer"
                          >
                            <Building2 className="w-4 h-4 text-slate-500" />
                            <span>Sportech Innovations</span>
                          </button>
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          closeAllMenus();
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

        {/* Collapsible Mobile Search Drawer */}
        {mobileSearchOpen && (
          <div
            ref={mobileSearchPanelRef}
            className="md:hidden pointer-events-auto mx-auto max-w-[1440px] mt-2 rounded-2xl bg-[#faf8f5]/95 backdrop-blur-xl border border-white/85 shadow-[0_14px_36px_-10px_rgba(15,23,42,0.22)] p-2.5"
          >
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                <Search className="w-4 h-4" />
              </div>
              <input
                type="text"
                autoFocus
                value={searchQuery}
                onChange={(e) => {
                  const nextVal = e.target.value;
                  setSearchQuery(nextVal);
                  if (nextVal && activeScreen !== 'catalog') {
                    onNavigate('catalog');
                  }
                }}
                onKeyDown={handleSearchKeyDown}
                placeholder="Search cleats, kits, gear, sports..."
                className="w-full pl-9 pr-16 py-2 bg-white border border-stone-200 rounded-xl text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#245BFF]"
              />
              <button
                type="button"
                onClick={handleSearchSubmit}
                className="absolute inset-y-1 right-1 px-2.5 rounded-lg bg-[#245BFF] text-white text-xs font-semibold cursor-pointer"
              >
                Go
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ORGANIZED HEADING-BASED "EXPLORE" MEGA-MENU (Matches Innovations, Education & Podcast) */}
      {exploreOpen && (
        <>
          <div
            onClick={closeAllMenus}
            className="fixed inset-0 z-40 bg-slate-950/15 pointer-events-auto"
            aria-hidden="true"
          />

          <div className="fixed inset-x-0 top-[62px] sm:top-[76px] lg:top-[82px] 3xl:top-[88px] z-50 px-2 min-[380px]:px-3 sm:px-5 lg:px-10 pointer-events-none">
            <div className="max-w-[1440px] mx-auto">
              {/* DESKTOP HOVER-FLYOUT HEADINGS MENU (md+) */}
              <div
                ref={exploreDesktopPanelRef}
                role="dialog"
                aria-label="Explore Sportech Shop Menu"
                onMouseLeave={() => setActiveExploreHeading(null)}
                className="hidden md:block relative pointer-events-auto md:w-56 lg:w-64 bg-white border border-stone-200 rounded-2xl shadow-[0_24px_60px_-14px_rgba(15,23,42,0.22)] overflow-visible"
              >
                <div
                  onMouseEnter={() => setActiveExploreHeading(null)}
                  className="px-4 py-2 bg-[#faf8f5] border-b border-stone-200 rounded-t-2xl flex items-center justify-between gap-2"
                >
                  <div className="min-w-0 flex items-center gap-1.5 text-xs">
                    <span className="font-extrabold text-slate-950 truncate">Explore</span>
                    <span className="text-stone-300" aria-hidden="true">
                      ·
                    </span>
                    <span className="font-semibold text-[#245BFF] truncate">Sportech Shop</span>
                  </div>
                  <button
                    type="button"
                    onClick={closeAllMenus}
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
                            <span className="block text-xs font-bold truncate">
                              {heading.label}
                            </span>
                            <span className="block text-[11px] text-slate-500 truncate">
                              {heading.countLabel}
                            </span>
                          </span>
                        </span>
                        <ChevronRight
                          className={`w-4 h-4 shrink-0 transition-transform duration-150 ${
                            isHovered ? 'text-[#245BFF] translate-x-0.5' : 'text-slate-300'
                          }`}
                        />
                      </button>
                    );
                  })}

                  {roleHeadings.length > 0 && (
                    <div className="pt-1.5 mt-1 border-t border-stone-100 space-y-0.5">
                      <div className="px-3 pt-0.5 pb-0.5 text-[10px] font-bold tracking-wider uppercase text-blue-700">
                        Store Management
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
                                <span className="block text-xs font-bold truncate">
                                  {heading.label}
                                </span>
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
                aria-label="Mobile Explore Sportech Shop Menu"
                className="md:hidden pointer-events-auto bg-white border border-stone-200 rounded-2xl shadow-2xl max-h-[75dvh] overflow-y-auto p-3 space-y-2"
              >
                <div className="flex items-center justify-between px-2 pb-2 border-b border-stone-100">
                  <span className="text-xs font-extrabold text-slate-950">
                    Explore Sportech Shop
                  </span>
                  <button
                    type="button"
                    onClick={closeAllMenus}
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
      )}
    </div>
  );
};
