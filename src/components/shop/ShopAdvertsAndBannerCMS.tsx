import { useShopSports } from '../../hooks/useShopSports';
import React, { useState } from 'react';
import {
  Plus,
  Trash2,
  Sparkles,
  Layers,
} from 'lucide-react';
import {
  HomePageContent,
  TopBannerContent,
  TopBannerDeal,
  HeroAdvertsContent,
  HeroAdvertSlide,
  AdvertTheme,
  DEFAULT_TOP_BANNER,
  DEFAULT_HERO_ADVERTS,
} from '../../services/shop/shopSiteContent';
import { SPORTS_LIST } from '../../data/shopData';

interface ShopAdvertsAndBannerCMSProps {
  content: HomePageContent;
  onChange: (updated: HomePageContent) => void;
}

export const ShopAdvertsAndBannerCMS: React.FC<ShopAdvertsAndBannerCMSProps> = ({
  content,
  onChange,
}) => {
  const ourShopSports = useShopSports();
  const [subTab, setSubTab] = useState<'top_banner' | 'hero_adverts'>('top_banner');

  const topBanner: TopBannerContent = content.topBanner || DEFAULT_TOP_BANNER;
  const heroAdverts: HeroAdvertsContent = content.heroAdverts || DEFAULT_HERO_ADVERTS;

  const [newDealKicker, setNewDealKicker] = useState('');
  const [newDealHeadline, setNewDealHeadline] = useState('');
  const [newDealPercentage, setNewDealPercentage] = useState('');
  const [newDealAction, setNewDealAction] = useState('Shop Now');
  const [isAddingDeal, setIsAddingDeal] = useState(false);

  const [isAddingSlide, setIsAddingSlide] = useState(false);
  const [newSlideTheme, setNewSlideTheme] = useState<AdvertTheme>('vivid_blue');
  const [newSlidePrefix, setNewSlidePrefix] = useState('');
  const [newSlideTag, setNewSlideTag] = useState('');
  const [newSlideHeadline, setNewSlideHeadline] = useState('');
  const [newSlideSubtitle, setNewSlideSubtitle] = useState('');
  const [newSlideDate, setNewSlideDate] = useState('');
  const [newSlideTime, setNewSlideTime] = useState('');
  const [newSlidePill, setNewSlidePill] = useState('');
  const [newSlideTcs, setNewSlideTcs] = useState('');
  const [newSlideDiscover, setNewSlideDiscover] = useState('Discover');
  const [newSlideSport, setNewSlideSport] = useState(SPORTS_LIST[0]?.id || 'football');
  const [newSlideImage, setNewSlideImage] = useState('');
  const [newSlideBadge, setNewSlideBadge] = useState('');
  const [newSlideBadgeSub, setNewSlideBadgeSub] = useState('');

  const updateTopBanner = (patch: Partial<TopBannerContent>) => {
    const updated: TopBannerContent = { ...topBanner, ...patch };
    onChange({
      ...content,
      topBanner: updated,
    });
  };

  const handleAddDeal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDealHeadline.trim()) return;

    const newDeal: TopBannerDeal = {
      id: `deal-${Date.now()}`,
      kicker: newDealKicker.trim().toUpperCase(),
      headline: newDealHeadline.trim().toUpperCase(),
      percentageCut: newDealPercentage.trim().toUpperCase(),
      actionText: newDealAction.trim() || 'Shop Now',
    };

    updateTopBanner({
      deals: [...(topBanner.deals || []), newDeal],
    });

    setNewDealHeadline('');
    setNewDealKicker('');
    setNewDealPercentage('');
    setIsAddingDeal(false);
  };

  const handleDeleteDeal = (dealId: string) => {
    updateTopBanner({
      deals: (topBanner.deals || []).filter((d) => d.id !== dealId),
    });
  };

  const handleUpdateDeal = (dealId: string, patch: Partial<TopBannerDeal>) => {
    updateTopBanner({
      deals: (topBanner.deals || []).map((d) => (d.id === dealId ? { ...d, ...patch } : d)),
    });
  };

  const updateHeroAdverts = (patch: Partial<HeroAdvertsContent>) => {
    const updated: HeroAdvertsContent = { ...heroAdverts, ...patch };
    onChange({
      ...content,
      heroAdverts: updated,
    });
  };

  const handleAddSlide = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSlideHeadline.trim()) return;

    const newSlide: HeroAdvertSlide = {
      id: `slide-${Date.now()}`,
      theme: newSlideTheme,
      badgePrefix: newSlidePrefix.trim(),
      badgeTag: newSlideTag.trim(),
      headlineTitle: newSlideHeadline.trim(),
      headlineSubtitle: newSlideSubtitle.trim(),
      scheduleDate: newSlideDate.trim(),
      scheduleTime: newSlideTime.trim(),
      productPillText: newSlidePill.trim(),
      tcsText: newSlideTcs.trim(),
      discoverLinkText: newSlideDiscover.trim() || 'Discover',
      sportCategory: newSlideSport,
      visualImage: newSlideImage.trim(),
      visualBadge: newSlideBadge.trim(),
      visualBadgeSubtitle: newSlideBadgeSub.trim(),
      isActive: true,
    };

    updateHeroAdverts({
      slides: [...(heroAdverts.slides || []), newSlide],
    });

    setNewSlideHeadline('');
    setNewSlideSubtitle('');
    setNewSlidePill('');
    setNewSlideImage('');
    setIsAddingSlide(false);
  };

  const handleDeleteSlide = (slideId: string) => {
    updateHeroAdverts({
      slides: (heroAdverts.slides || []).filter((s) => s.id !== slideId),
    });
  };

  const handleToggleSlideActive = (slideId: string) => {
    updateHeroAdverts({
      slides: (heroAdverts.slides || []).map((s) =>
        s.id === slideId ? { ...s, isActive: !s.isActive } : s
      ),
    });
  };

  const handleUpdateSlide = (slideId: string, patch: Partial<HeroAdvertSlide>) => {
    updateHeroAdverts({
      slides: (heroAdverts.slides || []).map((s) => (s.id === slideId ? { ...s, ...patch } : s)),
    });
  };

  return (
    <div className="space-y-6 text-xs text-left">
      <div className="flex flex-wrap items-center gap-2 border-b border-stone-200 pb-2">
        <button
          type="button"
          onClick={() => setSubTab('top_banner')}
          className={`px-3.5 py-2 rounded-xl font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
            subTab === 'top_banner'
              ? 'bg-[#245BFF] text-white shadow-xs'
              : 'bg-stone-100 text-slate-700 hover:bg-stone-200'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>Top Notice &amp; Deals Ticker</span>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('hero_adverts')}
          className={`px-3.5 py-2 rounded-xl font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
            subTab === 'hero_adverts'
              ? 'bg-[#245BFF] text-white shadow-xs'
              : 'bg-stone-100 text-slate-700 hover:bg-stone-200'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          <span>Hero Advert Slideshow ({heroAdverts.slides?.length || 0})</span>
        </button>
      </div>

      {subTab === 'top_banner' && (
        <div className="space-y-6">
          <div className="bg-white border border-stone-200 rounded-2xl p-5 shadow-2xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-stone-100">
              <div>
                <h4 className="font-bold text-slate-900 text-sm">Top Ribbon Settings</h4>
                <p className="text-slate-500 text-[11px]">
                  Controls the announcement bar shown above the Sportech Shop header.
                </p>
              </div>
              <label className="inline-flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={topBanner.isActive !== false}
                  onChange={(e) => updateTopBanner({ isActive: e.target.checked })}
                  className="w-4 h-4 accent-[#245BFF] rounded cursor-pointer"
                />
                <span>Show Top Banner</span>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-slate-600 mb-1 font-medium">Hotline Display</label>
                <input
                  type="text"
                  value={topBanner.hotlineDisplay}
                  onChange={(e) => updateTopBanner({ hotlineDisplay: e.target.value })}
                  className="w-full px-3 py-2 bg-[#FAF8F5] border border-stone-200 rounded-lg text-slate-900 focus:bg-white focus:border-[#245BFF] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-slate-600 mb-1 font-medium">Action Button Text</label>
                <input
                  type="text"
                  value={topBanner.actionButtonText}
                  onChange={(e) => updateTopBanner({ actionButtonText: e.target.value })}
                  className="w-full px-3 py-2 bg-[#FAF8F5] border border-stone-200 rounded-lg text-slate-900 focus:bg-white focus:border-[#245BFF] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-slate-600 mb-1 font-medium">Partner Tag</label>
                <input
                  type="text"
                  value={topBanner.partnerTag}
                  onChange={(e) => updateTopBanner({ partnerTag: e.target.value })}
                  className="w-full px-3 py-2 bg-[#FAF8F5] border border-stone-200 rounded-lg text-slate-900 focus:bg-white focus:border-[#245BFF] focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="bg-white border border-stone-200 rounded-2xl p-5 shadow-2xs space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-stone-100">
              <div>
                <h4 className="font-bold text-slate-900 text-sm">
                  Active Deal Announcements ({topBanner.deals?.length || 0})
                </h4>
                <p className="text-slate-500 text-[11px]">
                  Announcements rotate automatically in the top ticker ribbon.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setIsAddingDeal(!isAddingDeal)}
                className="btn-primary px-3 py-1.5 rounded-lg flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isAddingDeal ? 'Cancel' : 'Add Deal Announcement'}</span>
              </button>
            </div>

            {isAddingDeal && (
              <form
                onSubmit={handleAddDeal}
                className="p-4 rounded-xl bg-[#EEF3FF] border border-blue-200 space-y-3"
              >
                <h5 className="font-bold text-slate-900 text-xs">Create New Deal Announcement</h5>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-slate-600 text-[11px] font-semibold mb-1">
                      Kicker Badge
                    </label>
                    <input
                      type="text"
                      value={newDealKicker}
                      onChange={(e) => setNewDealKicker(e.target.value)}
                      placeholder="e.g. FLASH SALE"
                      className="w-full px-2.5 py-1.5 bg-white border border-stone-300 rounded text-slate-900 font-bold uppercase text-xs"
                      required
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-slate-600 text-[11px] font-semibold mb-1">
                      Headline Words
                    </label>
                    <input
                      type="text"
                      value={newDealHeadline}
                      onChange={(e) => setNewDealHeadline(e.target.value)}
                      placeholder="Enter deal headline..."
                      className="w-full px-2.5 py-1.5 bg-white border border-stone-300 rounded text-slate-900 font-semibold text-xs"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-slate-600 text-[11px] font-semibold mb-1">
                      Discount / Tag
                    </label>
                    <input
                      type="text"
                      value={newDealPercentage}
                      onChange={(e) => setNewDealPercentage(e.target.value)}
                      placeholder="e.g. SAVE 20%"
                      className="w-full px-2.5 py-1.5 bg-white border border-stone-300 rounded text-slate-900 font-mono font-bold text-xs"
                      required
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsAddingDeal(false)}
                    className="btn-secondary px-3 py-1.5 rounded cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="btn-primary px-4 py-1.5 rounded cursor-pointer flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Save to Ribbon</span>
                  </button>
                </div>
              </form>
            )}

            <div className="space-y-2.5">
              {(topBanner.deals || []).map((deal, idx) => (
                <div
                  key={deal.id || idx}
                  className="p-3 rounded-xl bg-[#FAF8F5] border border-stone-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
                    <span className="w-5 h-5 rounded-full bg-stone-200 text-slate-700 font-mono font-bold text-[10px] flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>

                    <input
                      type="text"
                      value={deal.kicker}
                      onChange={(e) =>
                        handleUpdateDeal(deal.id, { kicker: e.target.value.toUpperCase() })
                      }
                      className="px-2 py-0.5 rounded bg-[#245BFF] text-white font-black text-[10px] uppercase max-w-[120px] focus:outline-none"
                    />

                    <input
                      type="text"
                      value={deal.headline}
                      onChange={(e) => handleUpdateDeal(deal.id, { headline: e.target.value })}
                      className="flex-1 min-w-[200px] px-2 py-0.5 rounded bg-white border border-stone-300 text-slate-900 font-semibold text-xs focus:border-[#245BFF] focus:outline-none"
                    />

                    <input
                      type="text"
                      value={deal.percentageCut}
                      onChange={(e) =>
                        handleUpdateDeal(deal.id, { percentageCut: e.target.value.toUpperCase() })
                      }
                      className="px-2 py-0.5 rounded bg-red-600 text-white font-mono font-black text-[10px] max-w-[90px] focus:outline-none"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => handleDeleteDeal(deal.id)}
                    className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded cursor-pointer transition-colors self-end sm:self-auto"
                    title="Delete this announcement"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {subTab === 'hero_adverts' && (
        <div className="space-y-6">
          <div className="bg-white border border-stone-200 rounded-2xl p-5 shadow-2xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-stone-100">
              <div>
                <h4 className="font-bold text-slate-900 text-sm">Hero Advert Slider Settings</h4>
                <p className="text-slate-500 text-[11px]">
                  Configure hero promo slides and autoplay cadence.
                </p>
              </div>
              <div className="flex items-center gap-4">
                <label className="inline-flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={heroAdverts.isActive !== false}
                    onChange={(e) => updateHeroAdverts({ isActive: e.target.checked })}
                    className="w-4 h-4 accent-[#245BFF] rounded cursor-pointer"
                  />
                  <span>Enable Slider</span>
                </label>
              </div>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-slate-600 text-[11px]">
                Active Flyers: <strong>{(heroAdverts.slides || []).filter((s) => s.isActive).length}</strong>{' '}
                of {(heroAdverts.slides || []).length}
              </span>

              <button
                type="button"
                onClick={() => setIsAddingSlide(!isAddingSlide)}
                className="btn-primary px-3.5 py-1.5 rounded-lg flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isAddingSlide ? 'Cancel' : 'Create New Advert Flyer'}</span>
              </button>
            </div>
          </div>

          {isAddingSlide && (
            <form
              onSubmit={handleAddSlide}
              className="bg-white border-2 border-[#245BFF] rounded-2xl p-5 shadow-md space-y-4"
            >
              <h4 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <Plus className="w-4 h-4 text-[#245BFF]" />
                <span>Create New Sportech Shop Advert Flyer</span>
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Brand Theme</label>
                  <select
                    value={newSlideTheme}
                    onChange={(e) => setNewSlideTheme(e.target.value as AdvertTheme)}
                    className="w-full px-3 py-2 bg-[#FAF8F5] border border-stone-300 rounded-lg text-slate-900 font-bold"
                  >
                    <option value="vivid_blue">Cobalt Blue (#245BFF) &amp; Black</option>
                    <option value="black_blue">Deep Carbon &amp; Cobalt</option>
                    <option value="athletic_red">Athletic Red &amp; Dark</option>
                    <option value="monochrome_dark">Monochrome Dark</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-700 font-bold mb-1">Badge Prefix</label>
                  <input
                    type="text"
                    value={newSlidePrefix}
                    onChange={(e) => setNewSlidePrefix(e.target.value)}
                    className="w-full px-3 py-2 bg-[#FAF8F5] border border-stone-300 rounded-lg text-slate-900 font-semibold"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-bold mb-1">Badge Tag</label>
                  <input
                    type="text"
                    value={newSlideTag}
                    onChange={(e) => setNewSlideTag(e.target.value)}
                    className="w-full px-3 py-2 bg-[#FAF8F5] border border-stone-300 rounded-lg text-slate-900 font-bold uppercase"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-slate-700 font-bold mb-1">Major Headline Title *</label>
                  <input
                    type="text"
                    value={newSlideHeadline}
                    onChange={(e) => setNewSlideHeadline(e.target.value)}
                    placeholder="Enter flyer headline..."
                    className="w-full px-3 py-2 bg-[#FAF8F5] border border-stone-300 rounded-lg text-slate-900 font-bold"
                    required
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-bold mb-1">Headline Subtitle</label>
                  <input
                    type="text"
                    value={newSlideSubtitle}
                    onChange={(e) => setNewSlideSubtitle(e.target.value)}
                    placeholder="Enter subtitle..."
                    className="w-full px-3 py-2 bg-[#FAF8F5] border border-stone-300 rounded-lg text-slate-900 font-semibold"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-bold mb-1">Schedule Prefix</label>
                  <input
                    type="text"
                    value={newSlideDate}
                    onChange={(e) => setNewSlideDate(e.target.value)}
                    className="w-full px-3 py-2 bg-[#FAF8F5] border border-stone-300 rounded-lg text-slate-900 font-mono"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-bold mb-1">Drop Tag</label>
                  <input
                    type="text"
                    value={newSlideTime}
                    onChange={(e) => setNewSlideTime(e.target.value)}
                    className="w-full px-3 py-2 bg-[#FAF8F5] border border-stone-300 rounded-lg text-slate-900 font-mono font-bold"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-bold mb-1">Sport Category</label>
                  <select
                    value={newSlideSport}
                    onChange={(e) => setNewSlideSport(e.target.value as typeof newSlideSport)}
                    className="w-full px-3 py-2 bg-[#FAF8F5] border border-stone-300 rounded-lg text-slate-900 font-semibold"
                  >
                    {ourShopSports.map((sp) => (
                      <option key={sp.id} value={sp.id}>
                        {sp.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-slate-700 font-bold mb-1">Product Pill Label</label>
                  <input
                    type="text"
                    value={newSlidePill}
                    onChange={(e) => setNewSlidePill(e.target.value)}
                    placeholder="e.g. Featured Equipment Label"
                    className="w-full px-3 py-2 bg-[#FAF8F5] border border-stone-300 rounded-lg text-slate-900 font-bold"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-bold mb-1">Certification Badge</label>
                  <input
                    type="text"
                    value={newSlideBadge}
                    onChange={(e) => setNewSlideBadge(e.target.value)}
                    className="w-full px-3 py-2 bg-[#FAF8F5] border border-stone-300 rounded-lg text-slate-900 font-bold uppercase"
                  />
                </div>

                <div className="sm:col-span-3 space-y-1.5">
                  <label className="block text-slate-700 font-bold">Visual Image Path / URL</label>
                  <input
                    type="text"
                    value={newSlideImage}
                    onChange={(e) => setNewSlideImage(e.target.value)}
                    placeholder="https://... or upload via Product Media Manager"
                    className="w-full px-3 py-2 bg-[#FAF8F5] border border-stone-300 rounded-lg text-slate-900 font-mono text-xs"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2.5 pt-3 border-t border-stone-100">
                <button
                  type="button"
                  onClick={() => setIsAddingSlide(false)}
                  className="btn-secondary px-4 py-2 rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-primary px-5 py-2 rounded-xl cursor-pointer flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>Save Advert Flyer</span>
                </button>
              </div>
            </form>
          )}

          <div className="space-y-4">
            {(heroAdverts.slides || []).map((slide, idx) => (
              <div
                key={slide.id || idx}
                className={`bg-white border rounded-2xl p-4 sm:p-5 shadow-2xs transition-all ${
                  slide.isActive ? 'border-stone-200' : 'border-stone-200 opacity-60 bg-stone-50/50'
                }`}
              >
                <div className="flex flex-col lg:flex-row gap-4 items-start lg:items-center justify-between">
                  <div className="flex items-start sm:items-center gap-3.5 flex-1 min-w-0">
                    <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl bg-slate-900 overflow-hidden shrink-0 border border-stone-200 flex items-center justify-center">
                      {slide.visualImage ? (
                        <img
                          src={slide.visualImage}
                          alt={slide.headlineTitle}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Layers className="w-6 h-6 text-slate-500" />
                      )}
                    </div>

                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-bold text-slate-400 text-[10px]">#{idx + 1}</span>
                        <span className="bg-[#245BFF] text-white font-black text-[9px] px-1.5 py-0.5 rounded uppercase">
                          {slide.badgeTag}
                        </span>
                        <span className="bg-stone-100 text-slate-700 font-bold text-[10px] px-2 py-0.5 rounded capitalize">
                          {slide.theme.replace('_', ' ')}
                        </span>
                        <span className="text-slate-500 font-medium text-[10px]">
                          Category: {slide.sportCategory}
                        </span>
                      </div>

                      <h4 className="font-black text-slate-900 text-sm sm:text-base tracking-tight min-w-0 wrap-break-word">
                        {slide.headlineTitle} · {slide.headlineSubtitle}
                      </h4>

                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
                        <span className="font-mono font-semibold text-[#245BFF]">
                          {slide.scheduleDate} {slide.scheduleTime}
                        </span>
                        <span className="text-slate-300">|</span>
                        <span className="font-bold text-slate-800 bg-stone-100 px-2 py-0.5 rounded">
                          {slide.productPillText}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 self-end lg:self-auto">
                    <select
                      value={slide.theme}
                      onChange={(e) =>
                        handleUpdateSlide(slide.id, { theme: e.target.value as AdvertTheme })
                      }
                      className="px-2.5 py-1 bg-[#FAF8F5] border border-stone-300 rounded font-bold text-xs"
                    >
                      <option value="vivid_blue">Cobalt Blue</option>
                      <option value="black_blue">Carbon &amp; Blue</option>
                      <option value="athletic_red">Athletic Red</option>
                      <option value="monochrome_dark">Monochrome Dark</option>
                    </select>

                    <button
                      type="button"
                      onClick={() => handleToggleSlideActive(slide.id)}
                      className={`px-3 py-1 rounded font-bold text-xs cursor-pointer transition-colors ${
                        slide.isActive
                          ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                          : 'bg-stone-200 text-slate-600 hover:bg-stone-300'
                      }`}
                    >
                      {slide.isActive ? 'Active' : 'Disabled'}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDeleteSlide(slide.id)}
                      className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded cursor-pointer transition-colors"
                      title="Delete flyer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
