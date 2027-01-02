import { useJoinFirst } from '../components/common/JoinServiceDialog';
import { countPage, countStep, useSearchCount } from '../utils/useCounter';
import { PRODUCT_FIELDS } from '../utils/shopSearch';
import { smartFilter } from '../utils/smartSearch';
import { useShopSports } from '../hooks/useShopSports';
import React, { useState, useEffect } from 'react';
import { SlidersHorizontal, X, ShieldCheck, Filter } from 'lucide-react';
import {
  ShopProduct,
  ShopOrder,
  SportCategory,
  ProductSegment,
  ShopActiveScreen,
  ShopHelpTab,
} from '../types';
import { useAuth } from '../context/AuthContext';
import { hasPlatformAdminAccess, RbacContext } from '../utils/rbac';
import { fetchShopProducts } from '../services/shop/shopProductsService';
import { shopSiteContentService } from '../services/shop/shopSiteContent';
import { pickupLocationsService } from '../services/shop/shopPickupLocations';
import { SEGMENTS_LIST } from '../data/shopData';
import { ShopTopBanner } from '../components/shop/ShopTopBanner';
import { ShopTopHeader } from '../components/shop/ShopTopHeader';
import { ShopFooter } from '../components/shop/ShopFooter';
import { ShopHomeLandingView } from '../components/shop/ShopHomeLandingView';
import { ShopAthleteDashboard } from '../components/shop/ShopAthleteDashboard';
import { ShopDisciplineExplorer } from '../components/shop/ShopDisciplineExplorer';
import { ShopProductCard } from '../components/shop/ShopProductCard';
import { ShopOrderScheduleView } from '../components/shop/ShopOrderScheduleView';
import { ShopAboutUsView } from '../components/shop/ShopAboutUsView';
import { ShopContactUsView } from '../components/shop/ShopContactUsView';
import { SHOP_HELP_PAGES, openHelp } from '../help/openHelp';
import { ShopCartDrawer } from '../components/shop/ShopCartDrawer';
import { ShopProductDetailModal } from '../components/shop/ShopProductDetailModal';
import { ShopCheckoutModal } from '../components/shop/ShopCheckoutModal';
import { ShopOrderConfirmationModal } from '../components/shop/ShopOrderConfirmationModal';
import { ShopAdminWorkspace } from '../components/shop/ShopAdminWorkspace';
import { ShopSportIcon, getShopSportDisplayName } from '../components/shop/ShopSportIcon';

interface SportechShopPageProps {
  onBackToInnovations: () => void;
  onSwitchApp?: (view: 'innovations' | 'education' | 'podcast') => void;
  onOpenAuthModal: (notice?: string) => void;
  /** Task 7.3: the shared account hub, profile settings, and the screen to open first. */
  onOpenMyAccount?: () => void;
  onOpenAccountSettings?: () => void;
  initialScreen?: ShopActiveScreen;
  /** Task 7.4: changes each time the app asks an open Shop to show initialScreen. */
  screenRequestId?: number;
  /** Fitness piece F16b: open this product once the catalogue is there. */
  openProductId?: string | null;
  onProductOpened?: () => void;
}

export const SportechShopPage: React.FC<SportechShopPageProps> = ({
  onBackToInnovations,
  onSwitchApp,
  onOpenAuthModal,
  onOpenMyAccount,
  onOpenAccountSettings,
  initialScreen,
  screenRequestId,
  openProductId,
  onProductOpened,
}) => {
  const { user, profile, isAdmin, isSuperAdmin, isEducator } = useAuth();
  const rbacCtx: RbacContext = {
    uid: user?.uid,
    email: user?.email,
    emailVerified: user?.emailVerified,
    role: profile?.role,
    adminTier: profile?.adminTier,
    status: profile?.status,
    assignedPlatforms: profile?.assignedPlatforms,
    assignedServices: profile?.assignedServices,
    isAdminFlag: isAdmin,
    isSuperAdminFlag: isSuperAdmin,
    isEducatorFlag: isEducator,
  };
  const hasShopAdmin = hasPlatformAdminAccess(rbacCtx, 'sportech-shop');
  const [products, setProducts] = useState<ShopProduct[]>([]);
  const [loading, setLoading] = useState(true);

  const [activeScreen, setActiveScreen] = useState<ShopActiveScreen>(initialScreen || 'home');
  useEffect(() => {
    if (screenRequestId && initialScreen) setActiveScreen(initialScreen);
    // Only a new request should switch the screen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screenRequestId]);

  const ourShopSports = useShopSports();
  const [selectedSport, setSelectedSport] = useState<SportCategory | null>(null);
  const [selectedSegment, setSelectedSegment] = useState<ProductSegment | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortOption, setSortOption] = useState<'featured' | 'price-asc' | 'price-desc' | 'name'>(
    'featured'
  );

  const [selectedProduct, setSelectedProduct] = useState<ShopProduct | null>(null);
  useEffect(() => {
    if (!openProductId || loading) return;
    const wanted = products.find((p) => p.id === openProductId && p.isActive);
    setActiveScreen('catalog');
    if (wanted) setSelectedProduct(wanted);
    onProductOpened?.();
  }, [openProductId, loading, products, onProductOpened]);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  useEffect(() => { if (selectedProduct) { countPage(`product:${selectedProduct.id}`); countStep('product_open'); } }, [selectedProduct]);
  useEffect(() => { if (isCheckoutOpen) countStep('checkout_open'); }, [isCheckoutOpen]);
  const [checkoutAfterSignIn, setCheckoutAfterSignIn] = useState(false);
  const { joinFirst, joinDialog } = useJoinFirst('sportech-shop');

  // A visitor who pressed "Go to checkout" signs in first; open checkout once they have.
  useEffect(() => {
    if (user && profile && checkoutAfterSignIn) {
      setCheckoutAfterSignIn(false);
      joinFirst(() => setIsCheckoutOpen(true));
    }
    // joinFirst reads the newest profile.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, profile, checkoutAfterSignIn]);

  const goToCheckout = () => {
    if (!user) {
      setCheckoutAfterSignIn(true);
      onOpenAuthModal('Sign in or create a free account to check out. Your bag is kept.');
      return;
    }
    joinFirst(() => setIsCheckoutOpen(true));
  };
  const [isAdminOpen, setIsAdminOpen] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState<ShopOrder | null>(null);

  useEffect(() => {
    const handleRequireAuth = (event: Event) => {
      const customEvent = event as CustomEvent;
      const msg =
        customEvent.detail?.message ||
        'Please sign in or register an account before adding sports equipment to your bag.';
      onOpenAuthModal(msg);
    };
    window.addEventListener('sportech_require_auth', handleRequireAuth);
    return () => window.removeEventListener('sportech_require_auth', handleRequireAuth);
  }, [onOpenAuthModal]);

  const handleOpenAccount = () => {
    if (!user) {
      onOpenAuthModal('Sign in to access your Sportech Shop orders, profile, and checkout.');
    } else {
      setActiveScreen('dashboard');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleNavigate = (screen: ShopActiveScreen, helpTab?: ShopHelpTab) => {
    if (screen === 'help') {
      // "Track your order" shows the orders themselves; everything else opens the Help Centre.
      if (helpTab === 'track') setActiveScreen('schedule');
      else openHelp(SHOP_HELP_PAGES[helpTab || ''] || 'home', 'shop');
      if (helpTab === 'track') window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (screen === 'admin') {
      if (hasShopAdmin) {
        setIsAdminOpen(true);
      } else {
        onOpenAuthModal('Sportech Shop Administrator privileges are required to open the Store Admin Console.');
      }
      return;
    }
    setActiveScreen(screen);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const loadCatalog = async () => {
    setLoading(true);
    try {
      const prods = await fetchShopProducts();
      setProducts(prods);
    } catch (err) {
      console.warn('Shop catalog load notice:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCatalog();
    shopSiteContentService.syncFromFirestore().catch(() => {});
    pickupLocationsService.fetchPickupLocations().catch(() => {});

    const handleCatalogUpdate = () => {
      loadCatalog();
    };
    window.addEventListener('sportech_catalog_updated', handleCatalogUpdate);
    return () => window.removeEventListener('sportech_catalog_updated', handleCatalogUpdate);
  }, []);

  const filteredProducts = smartFilter(products, searchQuery, PRODUCT_FIELDS).filter(
    (p) => p.isActive && (!selectedSport || p.sport === selectedSport) && (!selectedSegment || p.segment === selectedSegment)
  );

  useSearchCount('shop', searchQuery, filteredProducts.length, products.length > 0);

  const sortedProducts = [...filteredProducts].sort((a, b) => {
    if (sortOption === 'price-asc') return a.price - b.price;
    if (sortOption === 'price-desc') return b.price - a.price;
    if (sortOption === 'name') return a.name.localeCompare(b.name);
    // While somebody searches, the best result stays first.
    if (searchQuery.trim()) return 0;
    return (b.featured ? 1 : 0) - (a.featured ? 1 : 0);
  });

  const currentSportDefinition = ourShopSports.find((s) => s.id === selectedSport);
  const currentSegmentDefinition = SEGMENTS_LIST.find((s) => s.id === selectedSegment);

  const handleResetFilters = () => {
    setSelectedSport(null);
    setSelectedSegment(null);
    setSearchQuery('');
  };

  const handleNavigateToCatalogWithSport = (sport?: SportCategory) => {
    if (sport) {
      setSelectedSport(sport);
      setSelectedSegment(null);
    } else {
      setSelectedSport(null);
      setSelectedSegment(null);
    }
    setActiveScreen('catalog');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleEcosystemNavigate = (target: 'innovations' | 'education' | 'podcast') => {
    if (target === 'innovations') {
      onBackToInnovations();
    } else if (onSwitchApp) {
      onSwitchApp(target);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#111111] flex flex-col font-['Plus_Jakarta_Sans']">
      <ShopTopHeader
        activeScreen={activeScreen}
        selectedSport={selectedSport}
        selectedSegment={selectedSegment}
        overlayHero={activeScreen === 'home'}
        onSelectSport={(sport) => {
          setSelectedSport(sport);
          setActiveScreen('catalog');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onSelectSegment={(segment) => {
          setSelectedSegment(segment);
          setActiveScreen('catalog');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onNavigate={handleNavigate}
        searchQuery={searchQuery}
        setSearchQuery={(q) => {
          setSearchQuery(q);
          if (q && activeScreen !== 'catalog') {
            setActiveScreen('catalog');
          }
        }}
        onOpenAccount={handleOpenAccount}
        onOpenAdmin={() => handleNavigate('admin')}
        onNavigateEcosystem={handleEcosystemNavigate}
        onOpenMyAccount={onOpenMyAccount}
        onOpenAccountSettings={onOpenAccountSettings}
      />

      {activeScreen !== 'home' && (
        <ShopTopBanner
          onNavigateToCatalog={() => handleNavigate('catalog')}
          onCallForDeals={() => handleNavigate('contact')}
        />
      )}

      <div className="flex-1">
          {activeScreen === 'home' && (
            <ShopHomeLandingView
              products={products}
              onSelectProduct={(p) => setSelectedProduct(p)}
              onNavigateToCatalog={handleNavigateToCatalogWithSport}
              onSelectSegment={(segment) => {
                setSelectedSegment(segment);
                setSelectedSport(null);
                setActiveScreen('catalog');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onNavigateToScreen={(screen) => handleNavigate(screen)}
              onNavigateToHelp={(tab) => handleNavigate('help', tab)}
              belowHeroSlot={
                <ShopTopBanner
                  onNavigateToCatalog={() => handleNavigate('catalog')}
                  onCallForDeals={() => handleNavigate('contact')}
                />
              }
            />
          )}

          {activeScreen === 'dashboard' && (
            <ShopAthleteDashboard
              products={products}
              onSelectProduct={(p) => setSelectedProduct(p)}
              onNavigateToCatalog={handleNavigateToCatalogWithSport}
              onOpenAddProduct={() => handleNavigate('admin')}
              onNavigateToSchedule={() => setActiveScreen('schedule')}
            />
          )}

          {activeScreen === 'disciplines' && (
            <ShopDisciplineExplorer
              products={products}
              onSelectSport={(sport) => {
                setSelectedSport(sport);
                setActiveScreen('catalog');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />
          )}

          {activeScreen === 'catalog' && (
            <div className="p-4 sm:p-8 space-y-6 max-w-[1600px] mx-auto">
              {(selectedSport || selectedSegment || searchQuery) && (
                <div className="bg-white p-3 sm:p-4 rounded-2xl border border-stone-200 shadow-2xs flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-500 mr-1 flex items-center gap-1.5">
                      <Filter className="w-3.5 h-3.5 text-[#245BFF]" />
                      <span>Active Filters:</span>
                    </span>

                    {currentSportDefinition && (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[#EEF3FF] text-[#245BFF] border border-blue-200">
                        <ShopSportIcon sportId={currentSportDefinition.id} size="sm" />
                        <span>{currentSportDefinition.name}</span>
                        <button
                          type="button"
                          onClick={() => setSelectedSport(null)}
                          className="hover:text-blue-900 ml-1 p-0.5 rounded-full hover:bg-blue-200/60 cursor-pointer"
                          title="Remove sport discipline filter"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    )}

                    {currentSegmentDefinition && (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[#FAF8F5] text-slate-800 border border-stone-300">
                        <span>Range: {currentSegmentDefinition.name}</span>
                        <button
                          type="button"
                          onClick={() => setSelectedSegment(null)}
                          className="hover:text-black ml-1 p-0.5 rounded-full hover:bg-stone-200 cursor-pointer"
                          title="Remove equipment range filter"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    )}

                    {searchQuery && (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-stone-100 text-slate-700 border border-stone-200">
                        <span>Keyword: &ldquo;{searchQuery}&rdquo;</span>
                        <button
                          type="button"
                          onClick={() => setSearchQuery('')}
                          className="hover:text-black ml-1 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="text-xs text-[#245BFF] hover:underline font-bold uppercase tracking-wider flex items-center gap-1 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Reset All</span>
                  </button>
                </div>
              )}

              <div className="bg-white p-4 rounded-2xl border border-stone-200 shadow-2xs space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 uppercase tracking-wider mr-1">
                      <SlidersHorizontal className="w-3.5 h-3.5 text-[#245BFF]" />
                      <span>Equipment Range:</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setSelectedSegment(null)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer border ${
                          selectedSegment === null
                            ? 'bg-[#245BFF] text-white border-[#245BFF] shadow-2xs font-bold'
                            : 'bg-[#FAF8F5] text-slate-600 border-stone-200 hover:text-[#111111]'
                        }`}
                      >
                        All Gear
                      </button>
                      {SEGMENTS_LIST.map((sg) => {
                        const isSelected = selectedSegment === sg.id;
                        return (
                          <button
                            type="button"
                            key={sg.id}
                            onClick={() => setSelectedSegment(isSelected ? null : sg.id)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer border ${
                              isSelected
                                ? 'bg-[#245BFF] text-white border-[#245BFF] shadow-2xs font-bold'
                                : 'bg-[#FAF8F5] text-slate-600 border-stone-200 hover:text-[#111111]'
                            }`}
                            title={sg.description}
                          >
                            {sg.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-xs text-slate-400 font-semibold uppercase">Sort:</span>
                    <select
                      value={sortOption}
                      onChange={(e) =>
                        setSortOption(e.target.value as 'featured' | 'price-asc' | 'price-desc' | 'name')
                      }
                      className="text-xs py-1.5 px-3 bg-[#FAF8F5] border border-stone-200 rounded-lg text-slate-800 focus:bg-white focus:border-[#245BFF] focus:outline-none cursor-pointer font-semibold"
                    >
                      <option value="featured">Featured Gear</option>
                      <option value="price-asc">Price: Low to High</option>
                      <option value="price-desc">Price: High to Low</option>
                      <option value="name">Product Name (A-Z)</option>
                    </select>
                  </div>
                </div>

                {currentSportDefinition && (
                  <div className="pt-3 border-t border-stone-100 flex items-center justify-between text-xs text-slate-600">
                    <p>
                      <span className="text-[#111111] font-bold">
                        {currentSportDefinition.name}:
                      </span>{' '}
                      {currentSportDefinition.description}
                    </p>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between pb-3 border-b border-stone-200 pt-2">
                <div>
                  <h1 className="text-xl sm:text-2xl font-black tracking-tight text-slate-900 flex items-center gap-2.5">
                    {selectedSport && (
                      <span className="w-8 h-8 rounded-lg bg-[#EEF3FF] text-[#245BFF] flex items-center justify-center shrink-0">
                        <ShopSportIcon sportId={selectedSport} size="md" />
                      </span>
                    )}
                    <span>
                      {selectedSport
                        ? getShopSportDisplayName(selectedSport)
                        : selectedSegment
                        ? currentSegmentDefinition?.name
                        : 'All Equipment & Training Gear'}
                    </span>
                    {selectedSegment && selectedSport && (
                      <span className="text-[#245BFF] text-base font-bold">
                        / {currentSegmentDefinition?.name}
                      </span>
                    )}
                  </h1>
                  <p className="text-xs text-slate-500 mt-1 font-medium">
                    Sports gear · Prices in UGX · Nationwide fulfillment
                  </p>
                </div>

                {hasShopAdmin && (
                  <button
                    type="button"
                    onClick={() => handleNavigate('admin')}
                    className="btn-secondary hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs cursor-pointer"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 text-[#245BFF]" />
                    <span>Manage Inventory</span>
                  </button>
                )}
              </div>

              <div>
                {loading ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                    {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
                      <div
                        key={i}
                        className="bg-white rounded-2xl border border-stone-200 p-4 space-y-4 shadow-2xs"
                      >
                        <div className="aspect-[4/3] bg-stone-100 rounded-xl" />
                        <div className="h-4 bg-stone-100 rounded w-2/3" />
                        <div className="h-3 bg-stone-100 rounded w-1/3" />
                        <div className="h-6 bg-stone-100 rounded w-1/2" />
                      </div>
                    ))}
                  </div>
                ) : products.length === 0 ? (
                  <div className="text-center py-20 bg-white rounded-2xl border border-stone-200 p-8 space-y-4 shadow-2xs">
                    <div className="w-14 h-14 rounded-2xl bg-[#EEF3FF] text-[#245BFF] flex items-center justify-center mx-auto">
                      <ShopSportIcon sportId={selectedSport || 'all'} size="lg" />
                    </div>
                    <div className="space-y-1.5">
                      <p className="text-lg font-bold text-slate-900">
                        Equipment Catalog Ready for Stocking
                      </p>
                      <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                        Sports gear added through the Sportech Shop Admin Console will appear here for athletes and institutions.
                      </p>
                    </div>
                    {hasShopAdmin ? (
                      <button
                        type="button"
                        onClick={() => handleNavigate('admin')}
                        className="btn-primary px-6 py-2.5 text-xs inline-flex items-center gap-2 cursor-pointer"
                      >
                        <ShieldCheck className="w-4 h-4" />
                        <span>Add Products via Admin Console</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleNavigate('contact')}
                        className="btn-secondary px-5 py-2.5 text-xs cursor-pointer"
                      >
                        Contact Store Support for Custom Orders
                      </button>
                    )}
                  </div>
                ) : sortedProducts.length === 0 ? (
                  <div className="text-center py-20 bg-white rounded-2xl border border-stone-200 p-8 space-y-4 shadow-2xs">
                    <div className="w-12 h-12 rounded-full bg-[#EEF3FF] text-[#245BFF] flex items-center justify-center mx-auto">
                      <ShopSportIcon sportId={selectedSport || 'all'} size="lg" />
                    </div>
                    <div>
                      <p className="text-base font-bold text-[#111111]">No sports items found</p>
                      <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                        Try selecting another discipline from the Explore menu or clearing search keywords.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleResetFilters}
                      className="btn-primary px-5 py-2 text-xs cursor-pointer"
                    >
                      Reset All Filters
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                    {sortedProducts.map((product) => (
                      <ShopProductCard
                        key={product.id}
                        product={product}
                        onSelectProduct={(p) => setSelectedProduct(p)}
                      />
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeScreen === 'schedule' && (
            <ShopOrderScheduleView
              onNavigateToCatalog={() => setActiveScreen('catalog')}
              onOpenAccount={handleOpenAccount}
            />
          )}

          {activeScreen === 'about' && (
            <ShopAboutUsView
              onNavigateToCatalog={() => handleNavigate('catalog')}
              onNavigateToContact={() => handleNavigate('contact')}
              onOpenAdmin={hasShopAdmin ? () => setIsAdminOpen(true) : undefined}
            />
          )}

          {activeScreen === 'contact' && (
            <ShopContactUsView
              onOpenAdmin={hasShopAdmin ? () => setIsAdminOpen(true) : undefined}
              onNavigateToHelp={(tab) => handleNavigate('help', tab as ShopHelpTab)}
            />
          )}
        </div>

        <ShopFooter
          onNavigate={handleNavigate}
          onSelectSport={(sport) => {
            setSelectedSport(sport);
            setActiveScreen('catalog');
          }}
          onOpenAccount={handleOpenAccount}
          onNavigateEcosystem={(target) => {
            if (onSwitchApp) {
              onSwitchApp(target);
            } else if (target === 'innovations') {
              onBackToInnovations();
            }
          }}
        />

      <ShopCartDrawer onProceedToCheckout={goToCheckout} />

      <ShopProductDetailModal
        product={selectedProduct}
        onClose={() => setSelectedProduct(null)}
      />

      {joinDialog}
      <ShopCheckoutModal
        isOpen={isCheckoutOpen}
        onClose={() => setIsCheckoutOpen(false)}
        onOrderSuccess={(order) => {
          setIsCheckoutOpen(false);
          setConfirmedOrder(order);
        }}
        onRequireAuth={() => {
          setIsCheckoutOpen(false);
          setCheckoutAfterSignIn(true);
          onOpenAuthModal('Sign in or create a free account to check out. Your bag is kept.');
        }}
      />

      <ShopOrderConfirmationModal
        order={confirmedOrder}
        onClose={() => setConfirmedOrder(null)}
        onViewOrders={() => {
          setConfirmedOrder(null);
          setActiveScreen('schedule');
        }}
      />

      {hasShopAdmin && (
        <ShopAdminWorkspace
          isOpen={isAdminOpen}
          onClose={() => setIsAdminOpen(false)}
          onRefreshCatalog={loadCatalog}
        />
      )}
    </div>
  );
};
