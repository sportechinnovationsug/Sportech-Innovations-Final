import React, { useState } from 'react';
import {
  Code2,
  GraduationCap,
  Trophy,
  BookOpen,
  Menu,
  X,
  User as UserIcon,
  LogOut,
  ShieldAlert,
  ChevronDown,
  Layers,
  Sparkles,
  ArrowLeft,
  LayoutGrid,
  MoreHorizontal,
  Mail,
  ChevronRight,
  Settings,
  ShoppingBag,
  UserPlus,
  Scale,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ServiceId } from '../types';

interface NavbarProps {
  currentView: string;
  setCurrentView: (view: string) => void;
  activePlatform: ServiceId | null;
  setActivePlatform: (service: ServiceId | null) => void;
  openAuthModal: (mode?: 'signin' | 'signup', service?: ServiceId, role?: 'learner' | 'educator' | 'admin') => void;
  openEnquiryModal: () => void;
  openDocsModal: () => void;
  openAccountSettings?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentView,
  setCurrentView,
  activePlatform,
  setActivePlatform,
  openAuthModal,
  openEnquiryModal,
  openDocsModal,
  openAccountSettings,
}) => {
  const { user, profile, isAdmin, isEducator, logout } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [adminMoreMenuOpen, setAdminMoreMenuOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [switchSubmenuOpen, setSwitchSubmenuOpen] = useState(false);

  const navigateTo = (view: string) => {
    setCurrentView(view);
    setMobileMenuOpen(false);
    setUserDropdownOpen(false);
    setAdminMoreMenuOpen(false);
    setUserMenuOpen(false);
    setSwitchSubmenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const getPlatformInfo = () => {
    switch (activePlatform) {
      case 'code-academy':
        return {
          title: 'Code Academy',
          badgeColor: 'bg-blue-500/20 text-blue-300 border border-blue-400/40',
          icon: Code2,
          themeColor: 'text-blue-400',
        };
      case 'athlete-education':
        return {
          title: 'Athlete Education',
          badgeColor: 'bg-indigo-500/20 text-indigo-300 border border-indigo-400/40',
          icon: GraduationCap,
          themeColor: 'text-indigo-400',
        };
      case 'coach-education':
        return {
          title: 'Coach Education',
          badgeColor: 'bg-sky-500/20 text-sky-300 border border-sky-400/40',
          icon: Trophy,
          themeColor: 'text-sky-400',
        };
      case 'referees-academy':
        return {
          title: 'Referees Academy',
          badgeColor: 'bg-amber-500/20 text-amber-300 border border-amber-400/40',
          icon: Scale,
          themeColor: 'text-amber-400',
        };
      default:
        return {
          title: 'Unified Gateway',
          badgeColor: 'bg-white/10 text-slate-200 border border-white/20',
          icon: Sparkles,
          themeColor: 'text-blue-400',
        };
    }
  };

  const platformInfo = getPlatformInfo();

  return (
    <header className="sticky top-0 z-40 bg-[#0c1427]/98 backdrop-blur-md border-b border-slate-800 text-white shadow-md">
      {/* Clean Vivid Blue/Sky Top Accent Bar - Zero Yellow */}
      <div className="h-0.5 bg-linear-to-r from-blue-600 via-sky-400 to-indigo-600 w-full" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-20">
          
          {/* Logo & Brand with Active Platform Indicator */}
          <div className="flex items-center gap-3">
            <div
              className="flex items-center gap-3 cursor-pointer group"
              onClick={() => {
                if (!user) {
                  navigateTo('gateway');
                } else if (isAdmin) {
                  navigateTo('admin');
                } else if (isEducator) {
                  navigateTo('admin');
                } else {
                  navigateTo('learner-dashboard');
                }
              }}
            >
              <div className="w-10 h-10 rounded-xl bg-linear-to-tr from-blue-600 to-indigo-600 flex items-center justify-center shadow-md text-white group-hover:scale-105 transition-transform">
                <Sparkles className="w-5 h-5 text-sky-200" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-extrabold text-xl tracking-tight text-white">
                    SPORTECH
                  </span>
                  <span className={`px-2 py-0.5 text-[10px] font-bold tracking-wider uppercase rounded-md ${platformInfo.badgeColor}`}>
                    {platformInfo.title}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 font-medium">Sportech Innovations • Uganda</p>
              </div>
            </div>

          </div>

          {/* Desktop Navigation Links */}
          <nav className="hidden lg:flex items-center gap-1.5 font-medium text-sm">
            {currentView === 'admin' ? (
              /* ADMIN PANEL NAVIGATION: Nav links housed strictly under "More" icon menu so they don't fill out the nav section */
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-blue-600/15 border border-blue-500/30 text-blue-300 text-xs font-semibold">
                  <ShieldAlert className="w-4 h-4 text-blue-400" />
                  <span>{isEducator && !isAdmin ? 'Educator Console' : 'Admin Console'}</span>
                </div>

                {/* MORE MENU DROPDOWN - Houses: Switch App, App Home, Courses, My Dashboard, Admin Console, Enquiry */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setAdminMoreMenuOpen(!adminMoreMenuOpen)}
                    className="px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 hover:text-white flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
                    title="More Navigation Menu"
                  >
                    <MoreHorizontal className="w-4 h-4 text-blue-400" />
                    <span>More</span>
                    <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform ${adminMoreMenuOpen ? 'rotate-180' : ''}`} />
                  </button>

                  {adminMoreMenuOpen && (
                    <div className="absolute left-0 mt-2 w-72 bg-[#0f172a] border border-slate-700 rounded-2xl shadow-2xl p-2 z-50 animate-in fade-in text-white space-y-1">
                      <div className="px-3 py-2 border-b border-slate-800 text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center justify-between">
                        <span>{isEducator && !isAdmin ? 'Educator Navigation Menu' : 'Admin Navigation Menu'}</span>
                        <button type="button" onClick={() => setAdminMoreMenuOpen(false)} className="text-slate-400 hover:text-white cursor-pointer">
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {/* 1. Switch App (Strictly Administrator Only) */}
                      {isAdmin && (
                        <div className="p-0.5">
                          <button
                            type="button"
                            onClick={() => setSwitchSubmenuOpen(!switchSubmenuOpen)}
                            className="w-full text-left px-3 py-2 rounded-xl hover:bg-slate-800 text-xs font-semibold text-slate-200 hover:text-white flex items-center justify-between transition-colors cursor-pointer"
                          >
                            <div className="flex items-center gap-2.5">
                              <LayoutGrid className="w-4 h-4 text-blue-400" />
                              <span>Switch App</span>
                            </div>
                            <ChevronRight className={`w-3.5 h-3.5 text-slate-400 transition-transform ${switchSubmenuOpen ? 'rotate-90' : ''}`} />
                          </button>

                          {switchSubmenuOpen && (
                            <div className="mt-1 ml-3 pl-2 border-l border-slate-700 space-y-1 py-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setAdminMoreMenuOpen(false);
                                  setActivePlatform('code-academy');
                                  navigateTo('platform-home');
                                }}
                                className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center gap-2 cursor-pointer ${
                                  activePlatform === 'code-academy' ? 'bg-blue-600/20 text-blue-300 font-semibold' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                                }`}
                              >
                                <Code2 className="w-3.5 h-3.5 text-blue-400" />
                                <span>Sportech Code Academy</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setAdminMoreMenuOpen(false);
                                  setActivePlatform('athlete-education');
                                  navigateTo('platform-home');
                                }}
                                className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center gap-2 cursor-pointer ${
                                  activePlatform === 'athlete-education' ? 'bg-indigo-600/20 text-indigo-300 font-semibold' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                                }`}
                              >
                                <GraduationCap className="w-3.5 h-3.5 text-indigo-400" />
                                <span>Sportech Athlete Education</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setAdminMoreMenuOpen(false);
                                  setActivePlatform('coach-education');
                                  navigateTo('platform-home');
                                }}
                                className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center gap-2 cursor-pointer ${
                                  activePlatform === 'coach-education' ? 'bg-sky-600/20 text-sky-300 font-semibold' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                                }`}
                              >
                                <Trophy className="w-3.5 h-3.5 text-sky-400" />
                                <span>Sportech Coach Education</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setAdminMoreMenuOpen(false);
                                  setActivePlatform('referees-academy');
                                  navigateTo('platform-home');
                                }}
                                className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center gap-2 cursor-pointer ${
                                  activePlatform === 'referees-academy' ? 'bg-amber-600/20 text-amber-300 font-semibold' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                                }`}
                              >
                                <Scale className="w-3.5 h-3.5 text-amber-400" />
                                <span>Sportech Referees Academy</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setAdminMoreMenuOpen(false);
                                  setActivePlatform(null);
                                  navigateTo('gateway');
                                }}
                                className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-slate-400 hover:text-white hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                              >
                                <ArrowLeft className="w-3.5 h-3.5" />
                                <span>Welcome Gateway</span>
                              </button>
                            </div>
                          )}
                        </div>
                      )}

                      {/* 2. App Home */}
                      <button
                        type="button"
                        onClick={() => {
                          setAdminMoreMenuOpen(false);
                          navigateTo(activePlatform ? 'platform-home' : 'gateway');
                        }}
                        className="w-full text-left px-3 py-2 rounded-xl hover:bg-slate-800 text-xs font-semibold text-slate-200 hover:text-white flex items-center gap-2.5 transition-colors cursor-pointer"
                      >
                        <Sparkles className="w-4 h-4 text-sky-400" />
                        <span>App Home</span>
                      </button>

                      {/* 3. Courses */}
                      <button
                        type="button"
                        onClick={() => {
                          setAdminMoreMenuOpen(false);
                          navigateTo('courses');
                        }}
                        className="w-full text-left px-3 py-2 rounded-xl hover:bg-slate-800 text-xs font-semibold text-slate-200 hover:text-white flex items-center gap-2.5 transition-colors cursor-pointer"
                      >
                        <BookOpen className="w-4 h-4 text-emerald-400" />
                        <span>Courses</span>
                      </button>

                      {/* 4. My Dashboard (Learners only) */}
                      {!isAdmin && !isEducator && (
                        <button
                          type="button"
                          onClick={() => {
                            setAdminMoreMenuOpen(false);
                            navigateTo('learner-dashboard');
                          }}
                          className="w-full text-left px-3 py-2 rounded-xl hover:bg-slate-800 text-xs font-semibold text-slate-200 hover:text-white flex items-center gap-2.5 transition-colors cursor-pointer"
                        >
                          <UserIcon className="w-4 h-4 text-indigo-400" />
                          <span>My Dashboard</span>
                        </button>
                      )}

                      {/* 5. Admin Console (Active) */}
                      <button
                        type="button"
                        onClick={() => {
                          setAdminMoreMenuOpen(false);
                          navigateTo('admin');
                        }}
                        className="w-full text-left px-3 py-2 rounded-xl bg-blue-600/20 border border-blue-500/40 text-xs font-semibold text-blue-300 flex items-center justify-between transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5">
                          <ShieldAlert className="w-4 h-4 text-blue-400" />
                          <span>{isEducator && !isAdmin ? 'Educator Workspace' : 'Admin Console'}</span>
                        </div>
                        <span className="text-[10px] bg-blue-500/30 text-blue-200 px-1.5 py-0.5 rounded font-bold uppercase">
                          Active
                        </span>
                      </button>

                      <div className="my-1 border-t border-slate-800" />

                      {/* 6. Enquiry */}
                      <button
                        type="button"
                        onClick={() => {
                          setAdminMoreMenuOpen(false);
                          openEnquiryModal();
                        }}
                        className="w-full text-left px-3 py-2 rounded-xl hover:bg-slate-800 text-xs font-semibold text-slate-200 hover:text-white flex items-center gap-2.5 transition-colors cursor-pointer"
                      >
                        <Mail className="w-4 h-4 text-amber-400" />
                        <span>Enquiry</span>
                      </button>

                      {/* Docs */}
                      <button
                        type="button"
                        onClick={() => {
                          setAdminMoreMenuOpen(false);
                          openDocsModal();
                        }}
                        className="w-full text-left px-3 py-2 rounded-xl hover:bg-slate-800 text-xs font-semibold text-slate-400 hover:text-white flex items-center gap-2.5 transition-colors cursor-pointer"
                      >
                        <Layers className="w-3.5 h-3.5" />
                        <span>Docs</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              /* USER-SIDE NAVIGATION: App Home, Courses, and Switch App collapsed under one unified menu */
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setUserMenuOpen(!userMenuOpen)}
                  className="px-4 py-2 rounded-xl bg-slate-800/90 hover:bg-slate-750 border border-slate-700 text-xs font-bold text-slate-100 hover:text-white flex items-center gap-2 transition-all cursor-pointer shadow-xs"
                  title="Platform Navigation Menu"
                >
                  <LayoutGrid className="w-4 h-4 text-blue-400" />
                  <span>Platform Menu</span>
                  <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform ${userMenuOpen ? 'rotate-180' : ''}`} />
                </button>

                {userMenuOpen && (
                  <div className="absolute left-0 mt-2 w-72 bg-[#0f172a] border border-slate-700 rounded-2xl shadow-2xl p-2 z-50 animate-in fade-in text-white space-y-1">
                    <div className="px-3 py-2 border-b border-slate-800 text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center justify-between">
                      <span>Platform Navigation</span>
                      <button type="button" onClick={() => setUserMenuOpen(false)} className="text-slate-400 hover:text-white cursor-pointer">
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* 1. App Home */}
                    <button
                      type="button"
                      onClick={() => {
                        setUserMenuOpen(false);
                        navigateTo(activePlatform ? 'platform-home' : 'gateway');
                      }}
                      className={`w-full text-left px-3 py-2 rounded-xl text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                        currentView === 'platform-home' || (!activePlatform && currentView === 'gateway')
                          ? 'bg-blue-600/20 text-blue-300 font-bold border border-blue-500/30'
                          : 'hover:bg-slate-800 text-slate-200 hover:text-white'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <Sparkles className="w-4 h-4 text-sky-400" />
                        <span>App Home</span>
                      </div>
                      {(currentView === 'platform-home' || (!activePlatform && currentView === 'gateway')) && (
                        <span className="text-[10px] bg-blue-500/30 text-blue-200 px-1.5 py-0.5 rounded font-bold uppercase">Active</span>
                      )}
                    </button>

                    {/* 2. Courses */}
                    <button
                      type="button"
                      onClick={() => {
                        setUserMenuOpen(false);
                        navigateTo('courses');
                      }}
                      className={`w-full text-left px-3 py-2 rounded-xl text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                        currentView === 'courses' || currentView === 'course-detail'
                          ? 'bg-blue-600/20 text-blue-300 font-bold border border-blue-500/30'
                          : 'hover:bg-slate-800 text-slate-200 hover:text-white'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <BookOpen className="w-4 h-4 text-emerald-400" />
                        <span>Courses {activePlatform ? `(${platformInfo.title})` : ''}</span>
                      </div>
                      {(currentView === 'courses' || currentView === 'course-detail') && (
                        <span className="text-[10px] bg-blue-500/30 text-blue-200 px-1.5 py-0.5 rounded font-bold uppercase">Active</span>
                      )}
                    </button>

                    {/* 3. Switch App - RESTRICTED TO ADMIN ONLY */}
                    {isAdmin && (
                      <div className="p-0.5 border-t border-slate-800 pt-1">
                        <button
                          type="button"
                          onClick={() => setSwitchSubmenuOpen(!switchSubmenuOpen)}
                          className="w-full text-left px-3 py-2 rounded-xl hover:bg-slate-800 text-xs font-semibold text-slate-200 hover:text-white flex items-center justify-between transition-colors cursor-pointer"
                        >
                          <div className="flex items-center gap-2.5">
                            <LayoutGrid className="w-4 h-4 text-blue-400" />
                            <span>Switch App (Admin)</span>
                          </div>
                          <ChevronRight className={`w-3.5 h-3.5 text-slate-400 transition-transform ${switchSubmenuOpen ? 'rotate-90' : ''}`} />
                        </button>

                        {switchSubmenuOpen && (
                          <div className="mt-1 ml-3 pl-2 border-l border-slate-700 space-y-1 py-1">
                            <button
                              type="button"
                              onClick={() => {
                                setUserMenuOpen(false);
                                setActivePlatform('code-academy');
                                navigateTo('platform-home');
                              }}
                              className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center gap-2 cursor-pointer ${
                                activePlatform === 'code-academy' ? 'bg-blue-600/20 text-blue-300 font-semibold' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                              }`}
                            >
                              <Code2 className="w-3.5 h-3.5 text-blue-400" />
                              <span>Sportech Code Academy</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setUserMenuOpen(false);
                                setActivePlatform('athlete-education');
                                navigateTo('platform-home');
                              }}
                              className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center gap-2 cursor-pointer ${
                                activePlatform === 'athlete-education' ? 'bg-indigo-600/20 text-indigo-300 font-semibold' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                              }`}
                            >
                              <GraduationCap className="w-3.5 h-3.5 text-indigo-400" />
                              <span>Sportech Athlete Education</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setUserMenuOpen(false);
                                setActivePlatform('coach-education');
                                navigateTo('platform-home');
                              }}
                              className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center gap-2 cursor-pointer ${
                                activePlatform === 'coach-education' ? 'bg-sky-600/20 text-sky-300 font-semibold' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                              }`}
                            >
                              <Trophy className="w-3.5 h-3.5 text-sky-400" />
                              <span>Sportech Coach Education</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setUserMenuOpen(false);
                                setActivePlatform('referees-academy');
                                navigateTo('platform-home');
                              }}
                              className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center gap-2 cursor-pointer ${
                                activePlatform === 'referees-academy' ? 'bg-amber-600/20 text-amber-300 font-semibold' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                              }`}
                            >
                              <Scale className="w-3.5 h-3.5 text-amber-400" />
                              <span>Sportech Referees Academy</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setUserMenuOpen(false);
                                setActivePlatform(null);
                                navigateTo('gateway');
                              }}
                              className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-slate-400 hover:text-white hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                            >
                              <ArrowLeft className="w-3.5 h-3.5" />
                              <span>Welcome Gateway</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setUserMenuOpen(false);
                                setActivePlatform(null);
                                navigateTo('sportech-shop');
                              }}
                              className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-slate-300 hover:text-white hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                            >
                              <ShoppingBag className="w-3.5 h-3.5 text-emerald-400" />
                              <span>Sportech Shop</span>
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    {/* 4. My Dashboard (Learners only) */}
                    {user && !isAdmin && !isEducator && (
                      <button
                        type="button"
                        onClick={() => {
                          setUserMenuOpen(false);
                          navigateTo('learner-dashboard');
                        }}
                        className={`w-full text-left px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-2.5 transition-colors cursor-pointer ${
                          currentView === 'learner-dashboard' ? 'bg-blue-600/20 text-blue-300 font-bold border border-blue-500/30' : 'hover:bg-slate-800 text-slate-200 hover:text-white'
                        }`}
                      >
                        <UserIcon className="w-4 h-4 text-indigo-400" />
                        <span>My Dashboard</span>
                      </button>
                    )}

                    {/* 5. Educator or Admin Console */}
                    {(isEducator || isAdmin) && (
                      <button
                        type="button"
                        onClick={() => {
                          setUserMenuOpen(false);
                          navigateTo('admin');
                        }}
                        className="w-full text-left px-3 py-2 rounded-xl hover:bg-slate-800 text-xs font-semibold text-sky-300 hover:text-sky-200 flex items-center gap-2.5 transition-colors cursor-pointer"
                      >
                        <GraduationCap className="w-4 h-4 text-sky-400" />
                        <span>{isEducator && !isAdmin ? 'Educator Console' : 'Admin Console'}</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            <button
              onClick={openDocsModal}
              className="px-3 py-2 text-xs font-semibold uppercase tracking-wider text-slate-400 hover:text-white hover:bg-white/10 rounded-lg flex items-center gap-1.5 cursor-pointer"
              title="System Architecture & Data Dictionary"
            >
              <Layers className="w-3.5 h-3.5 text-slate-400" />
              <span>Docs</span>
            </button>
          </nav>

          {/* Right Action Buttons */}
          <div className="hidden lg:flex items-center gap-3">
            {currentView !== 'admin' && (
              <button
                onClick={openEnquiryModal}
                className="px-4 py-2 text-xs font-semibold uppercase tracking-wider text-slate-200 border border-slate-600 hover:bg-white/10 hover:border-slate-400 hover:text-white rounded-xl transition-colors cursor-pointer"
              >
                Enquire
              </button>
            )}

            {user ? (
              <div className="relative">
                <button
                  onClick={() => setUserDropdownOpen(!userDropdownOpen)}
                  className="flex items-center gap-2 px-3 py-1.5 bg-slate-800/80 hover:bg-slate-750 border border-slate-700 rounded-xl transition-colors"
                >
                  <div className="w-8 h-8 rounded-full bg-linear-to-tr from-blue-600 to-indigo-600 flex items-center justify-center text-xs font-bold text-white shadow-xs overflow-hidden shrink-0">
                    {profile?.photoURL || user.photoURL ? (
                      <img
                        src={profile?.photoURL || user.photoURL || ''}
                        alt={profile?.displayName || user.displayName || 'Google Profile'}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      profile?.displayName?.charAt(0).toUpperCase() || user.email?.charAt(0).toUpperCase() || 'U'
                    )}
                  </div>
                  <div className="text-left">
                    <div className="text-xs font-semibold text-white max-w-[110px] min-w-0 wrap-anywhere">
                      {profile?.displayName || user.displayName || user.email?.split('@')[0]}
                    </div>
                    <div className="text-[10px] text-sky-300 font-medium">
                      {isAdmin ? 'Administrator' : isEducator ? 'Educator' : 'Learner'}
                    </div>
                  </div>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 ml-1" />
                </button>

                {userDropdownOpen && (
                  <div className="absolute right-0 mt-2 w-64 bg-[#0f172a] border border-slate-700 rounded-xl shadow-2xl p-2 z-50 animate-in fade-in text-white">
                    <div className="px-3 py-2 border-b border-slate-800 mb-1 flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-slate-800 flex items-center justify-center overflow-hidden shrink-0 border border-slate-700">
                        {profile?.photoURL || user.photoURL ? (
                          <img
                            src={profile?.photoURL || user.photoURL || ''}
                            alt={profile?.displayName || user.displayName || 'Google Profile'}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span className="text-sm font-bold text-white">
                            {profile?.displayName?.charAt(0).toUpperCase() || user.email?.charAt(0).toUpperCase() || 'U'}
                          </span>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-white min-w-0 wrap-anywhere">
                          {profile?.displayName || user.displayName || user.email?.split('@')[0]}
                        </p>
                        <p className="text-[11px] text-slate-400 min-w-0 wrap-anywhere">{user.email}</p>
                        <div className="mt-1 flex items-center gap-1.5 flex-wrap">
                          <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${
                            isAdmin ? 'bg-purple-500/20 text-purple-300 border border-purple-400/30' : isEducator ? 'bg-sky-500/20 text-sky-300 border border-sky-400/30' : 'bg-blue-500/20 text-blue-300 border border-blue-400/30'
                          }`}>
                            {isAdmin ? 'Admin' : isEducator ? 'Educator' : 'Learner'}
                          </span>
                          {profile?.targetService && (
                            <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase bg-slate-800 text-slate-300 min-w-0 wrap-break-word border border-slate-700">
                              {profile.targetService.replace('-', ' ')}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {!isAdmin && !isEducator && (
                      <button
                        onClick={() => {
                          setUserDropdownOpen(false);
                          navigateTo('learner-dashboard');
                        }}
                        className="w-full text-left px-3 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white rounded-lg flex items-center gap-2"
                      >
                        <BookOpen className="w-4 h-4 text-blue-400" />
                        <span>My Learning Dashboard</span>
                      </button>
                    )}

                    {isEducator && !isAdmin && (
                      <button
                        onClick={() => {
                          setUserDropdownOpen(false);
                          navigateTo('admin');
                        }}
                        className="w-full text-left px-3 py-2 text-xs font-medium text-sky-300 hover:bg-sky-500/10 rounded-lg flex items-center gap-2"
                      >
                        <GraduationCap className="w-4 h-4 text-sky-400" />
                        <span>Educator Course Console</span>
                      </button>
                    )}

                    {isAdmin && (
                      <>
                        <button
                          onClick={() => {
                            setUserDropdownOpen(false);
                            navigateTo('admin');
                          }}
                          className="w-full text-left px-3 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white rounded-lg flex items-center gap-2"
                        >
                          <ShieldAlert className="w-4 h-4 text-slate-400" />
                          <span>Admin Console</span>
                        </button>
                        <button
                          onClick={() => {
                            setUserDropdownOpen(false);
                            setActivePlatform(null);
                            navigateTo('gateway');
                          }}
                          className="w-full text-left px-3 py-2 text-xs font-medium text-sky-300 hover:bg-slate-800 rounded-lg flex items-center gap-2"
                        >
                          <LayoutGrid className="w-4 h-4 text-sky-400" />
                          <span>Switch Application (Admin)</span>
                        </button>
                      </>
                    )}

                    <button
                      onClick={() => {
                        setUserDropdownOpen(false);
                        openAccountSettings?.();
                      }}
                      className="w-full text-left px-3 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white rounded-lg flex items-center gap-2 mt-0.5"
                    >
                      <Settings className="w-4 h-4 text-blue-400" />
                      <span>Account Settings</span>
                    </button>

                    <button
                      onClick={() => {
                        logout();
                        setUserDropdownOpen(false);
                      }}
                      className="w-full text-left px-3 py-2 text-xs font-medium text-red-400 hover:bg-red-950/30 rounded-lg flex items-center gap-2 mt-1 border-t border-slate-800 pt-2"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => openAuthModal('signup', activePlatform || undefined)}
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-xl shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Get started</span>
                </button>
              </div>
            )}
          </div>

          {/* Mobile Menu Button */}
          <div className="flex items-center gap-2 lg:hidden">
            {isAdmin && activePlatform && (
              <button
                onClick={() => {
                  setActivePlatform(null);
                  navigateTo('gateway');
                }}
                className="px-2.5 py-1 rounded-lg bg-slate-800 text-[11px] font-bold text-sky-300 border border-slate-700"
              >
                Switch App
              </button>
            )}
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="p-2 text-slate-300 hover:text-white rounded-lg hover:bg-slate-800"
            >
              {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden border-t border-slate-800 bg-[#0c1427] px-4 pt-4 pb-6 space-y-3 animate-in slide-in-from-top-4 shadow-xl text-white">
          <div className="space-y-1">
            {/* If unauthenticated or admin: show Gateway & Academies exploration */}
            {(!user || isAdmin) && (
              <>
                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setActivePlatform(null);
                    navigateTo('gateway');
                  }}
                  className="w-full text-left px-3 py-2.5 rounded-xl text-sm font-bold text-sky-300 bg-sky-500/10 flex items-center gap-2"
                >
                  <LayoutGrid className="w-4 h-4 text-sky-400" />
                  <span>Welcome Gateway</span>
                </button>

                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setActivePlatform('code-academy');
                    navigateTo('platform-home');
                  }}
                  className="w-full text-left px-3 py-2.5 rounded-xl text-sm font-semibold text-slate-300 hover:bg-slate-800 flex items-center gap-2"
                >
                  <Code2 className="w-4 h-4 text-blue-400" />
                  <span>Sportech Code Academy</span>
                </button>

                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setActivePlatform('athlete-education');
                    navigateTo('platform-home');
                  }}
                  className="w-full text-left px-3 py-2.5 rounded-xl text-sm font-semibold text-slate-300 hover:bg-slate-800 flex items-center gap-2"
                >
                  <GraduationCap className="w-4 h-4 text-indigo-400" />
                  <span>Athlete Education</span>
                </button>

                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setActivePlatform('coach-education');
                    navigateTo('platform-home');
                  }}
                  className="w-full text-left px-3 py-2.5 rounded-xl text-sm font-semibold text-slate-300 hover:bg-slate-800 flex items-center gap-2"
                >
                  <Trophy className="w-4 h-4 text-sky-400" />
                  <span>Coach Education</span>
                </button>

                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setActivePlatform('referees-academy');
                    navigateTo('platform-home');
                  }}
                  className="w-full text-left px-3 py-2.5 rounded-xl text-sm font-semibold text-slate-300 hover:bg-slate-800 flex items-center gap-2"
                >
                  <Scale className="w-4 h-4 text-amber-400" />
                  <span>Referees Academy</span>
                </button>

                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setActivePlatform(null);
                    navigateTo('sportech-shop');
                  }}
                  className="w-full text-left px-3 py-2.5 rounded-xl text-sm font-semibold text-slate-300 hover:bg-slate-800 flex items-center gap-2"
                >
                  <ShoppingBag className="w-4 h-4 text-emerald-400" />
                  <span>Sportech Shop</span>
                </button>
              </>
            )}

            {/* If logged in learner: strictly locked to their dashboard and courses - NO SWITCH APP */}
            {user && !isAdmin && !isEducator && (
              <>
                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    navigateTo('learner-dashboard');
                  }}
                  className="w-full text-left px-3 py-2.5 rounded-xl text-sm font-bold text-blue-300 bg-blue-600/20 border border-blue-500/30 flex items-center gap-2"
                >
                  <BookOpen className="w-4 h-4 text-blue-400" />
                  <span>My Learning Dashboard</span>
                </button>

                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    navigateTo('courses');
                  }}
                  className="w-full text-left px-3 py-2.5 rounded-xl text-sm font-semibold text-slate-300 hover:bg-slate-800 flex items-center gap-2"
                >
                  <Layers className="w-4 h-4 text-emerald-400" />
                  <span>Enrolled Courses</span>
                </button>
              </>
            )}

            {/* If logged in educator: strictly locked to educator console & courses */}
            {user && isEducator && !isAdmin && (
              <>
                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    navigateTo('admin');
                  }}
                  className="w-full text-left px-3 py-2.5 rounded-xl text-sm font-semibold text-sky-300 bg-sky-500/20 border border-sky-400/40 flex items-center gap-2"
                >
                  <GraduationCap className="w-4 h-4 text-sky-400" />
                  <span>Educator Workspace</span>
                </button>

                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    navigateTo('courses');
                  }}
                  className="w-full text-left px-3 py-2.5 rounded-xl text-sm font-semibold text-slate-300 hover:bg-slate-800 flex items-center gap-2"
                >
                  <Layers className="w-4 h-4 text-emerald-400" />
                  <span>Courses Catalogue</span>
                </button>
              </>
            )}

            {/* If Admin: full console & cross-app switcher */}
            {isAdmin && (
              <button
                onClick={() => {
                  setMobileMenuOpen(false);
                  navigateTo('admin');
                }}
                className="w-full text-left px-3 py-2.5 rounded-xl text-sm font-semibold text-white bg-slate-800 border border-slate-700 flex items-center gap-2"
              >
                <ShieldAlert className="w-4 h-4 text-blue-400" />
                <span>Admin Console (All Apps)</span>
              </button>
            )}
          </div>

          <div className="pt-2 border-t border-slate-800 flex flex-col gap-2">
            <button
              onClick={() => {
                setMobileMenuOpen(false);
                openEnquiryModal();
              }}
              className="w-full py-2.5 rounded-xl text-center text-xs font-semibold uppercase tracking-wider text-slate-200 border border-slate-700 bg-slate-800/60"
            >
              Enquire with Sportech
            </button>
            {!user ? (
              <button
                onClick={() => {
                  setMobileMenuOpen(false);
                  openAuthModal('signup');
                }}
                className="w-full py-2.5 rounded-xl text-center text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-xs"
              >
                <UserPlus className="w-4 h-4" />
                <span>Get started</span>
              </button>
            ) : (
              <div className="space-y-2">
                {/* Profile Card in Drawer */}
                <div className="p-3 rounded-xl bg-slate-800/60 border border-slate-700 flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-slate-700 flex items-center justify-center overflow-hidden shrink-0">
                    {profile?.photoURL || user.photoURL ? (
                      <img
                        src={profile?.photoURL || user.photoURL || ''}
                        alt={profile?.displayName || user.displayName || 'Google Profile'}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="text-sm font-bold text-white">
                        {profile?.displayName?.charAt(0).toUpperCase() || user.email?.charAt(0).toUpperCase() || 'U'}
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-white min-w-0 wrap-anywhere">
                      {profile?.displayName || user.displayName || user.email?.split('@')[0]}
                    </p>
                    <p className="text-[10px] text-slate-400 min-w-0 wrap-anywhere">{user.email}</p>
                    <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded text-[9px] font-bold uppercase bg-blue-500/20 text-blue-300">
                      {isAdmin ? 'Admin' : isEducator ? 'Educator' : 'Learner'}
                    </span>
                  </div>
                </div>

                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    openAccountSettings?.();
                  }}
                  className="w-full py-2.5 rounded-xl text-center text-xs font-semibold text-slate-200 bg-slate-800 hover:bg-slate-700 border border-slate-700 flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <Settings className="w-4 h-4 text-blue-400" />
                  <span>Account Settings</span>
                </button>
                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    logout();
                  }}
                  className="w-full py-2.5 rounded-xl text-center text-xs font-semibold text-red-400 bg-red-950/20 border border-red-900/30 flex items-center justify-center gap-2 cursor-pointer hover:bg-red-950/40 transition-colors"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Sign Out</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
};
