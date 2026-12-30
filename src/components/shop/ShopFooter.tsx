import { useShopSports } from '../../hooks/useShopSports';
import { useCanOpenFitness } from '../../hooks/useCanOpenFitness';
import { openFitnessPage } from '../../services/fitness/fitnessAddress';
import React, { useState, useEffect } from 'react';
import {
  MapPin,
  Phone,
  Mail,
  Clock,
  ShieldCheck,
  Truck,
  MessageCircle,
  ExternalLink,
  HelpCircle,
} from 'lucide-react';
import { SportCategory, ShopActiveScreen, ShopHelpTab } from '../../types';
import { shopSiteContentService } from '../../services/shop/shopSiteContent';
import { SportechShopLogo } from '../SportechShopLogo';
import { SportechInnovationsLogo } from '../SportechInnovationsLogo';
import { SocialLinks } from '../SocialLinks';
import { FooterNewsletterSignup, FooterLegalBar } from '../common/FooterPrimitives';
import { LegalPolicyModal, LegalPolicyTab } from '../modals/LegalPolicyModal';
import { sanitizeMailtoHref, sanitizeSafeHref, sanitizeTelHref } from '../../utils/safeHelpers';

interface ShopFooterProps {
  onNavigate: (screen: ShopActiveScreen, helpTab?: ShopHelpTab) => void;
  onSelectSport: (sport: SportCategory) => void;
  onOpenAccount: () => void;
  onNavigateEcosystem?: (target: 'innovations' | 'education' | 'podcast') => void;
}

export const ShopFooter: React.FC<ShopFooterProps> = ({
  onNavigate,
  onSelectSport,
  onOpenAccount,
  onNavigateEcosystem,
}) => {
  const ourShopSports = useShopSports();
  const [content, setContent] = useState(() => shopSiteContentService.getSiteContent());
  const canOpenFitness = useCanOpenFitness();
  const [legalModalOpen, setLegalModalOpen] = useState(false);
  const [legalTab, setLegalTab] = useState<LegalPolicyTab>('privacy');

  useEffect(() => {
    const handleUpdate = () => {
      setContent(shopSiteContentService.getSiteContent());
    };
    window.addEventListener('sportech_shop_site_content_updated', handleUpdate);
    return () => window.removeEventListener('sportech_shop_site_content_updated', handleUpdate);
  }, []);

  const topSports = ourShopSports.filter((s) => s.id !== 'other');

  const handleSportClick = (sportId: string) => {
    onSelectSport(sportId as SportCategory);
    onNavigate('catalog');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleHelpClick = (tab: ShopHelpTab) => {
    onNavigate('help', tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openPolicy = (tab: LegalPolicyTab) => {
    setLegalTab(tab);
    setLegalModalOpen(true);
  };

  const whatsappDigits = (content.contact.whatsappNumber || '').replace(/\D/g, '');
  const whatsappUrl = whatsappDigits
    ? `https://wa.me/${whatsappDigits}?text=${encodeURIComponent(
        'Hello Sportech Shop! I am inquiring about athletic equipment and delivery.'
      )}`
    : '';
  const physicalLocation = [content.contact.physicalAddress, content.contact.city]
    .filter((v) => v && v.trim())
    .join(', ');

  return (
    <>
      <footer className="bg-black text-white border-t border-[#2E2F33] text-left mt-auto">
        {/* Tier 1: Store Trust Guarantees & Gear Release Alerts */}
        <div className="border-b border-[#2E2F33] bg-[#1C1C1F]">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-5">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#245BFF]/20 text-[#245BFF] border border-[#245BFF]/30 flex items-center justify-center shrink-0">
                  <Truck className="w-4.5 h-4.5" />
                </div>
                <div>
                  <h2 className="text-xs sm:text-sm font-bold text-white">Order Fulfillment</h2>
                  <p className="text-xs text-[#9A9DA4] mt-0.5 leading-relaxed">
                    {physicalLocation || 'Direct courier delivery & scheduled station pickup.'}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-4.5 h-4.5" />
                </div>
                <div>
                  <h2 className="text-xs sm:text-sm font-bold text-white">Sports Equipment</h2>
                  <p className="text-xs text-[#9A9DA4] mt-0.5 leading-relaxed">
                    Athletic, training, and matchday equipment catalog.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-300 border border-amber-500/30 flex items-center justify-center shrink-0">
                  <MapPin className="w-4.5 h-4.5" />
                </div>
                <div>
                  <h2 className="text-xs sm:text-sm font-bold text-white">Pickup &amp; Courier</h2>
                  <p className="text-xs text-[#9A9DA4] mt-0.5 leading-relaxed">
                    Collection stations and regional courier delivery options.
                  </p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 lg:flex lg:justify-end">
              <FooterNewsletterSignup
                sourceLabel="Sportech Shop"
                title="Product & Restock Updates"
                description="Receive email notifications when new products and restocks are published."
              />
            </div>
          </div>
        </div>

        {/* Tier 2: Organized 5-Column Commerce & Ecosystem Directory */}
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-10 sm:py-14">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-8 lg:gap-8">
            {/* Column 1: Parent Brand + Shop Emblem, Contact, WhatsApp & Socials */}
            <div className="sm:col-span-2 lg:col-span-4 space-y-4">
              <div className="flex flex-wrap items-center gap-4 pb-4 border-b border-[#2E2F33]">
                <SportechShopLogo
                  variant="dark"
                  size="sm"
                  showBorder={false}
                  onClick={() => onNavigate('home')}
                />
                <span className="h-6 w-px bg-[#1C1C1F] hidden sm:inline-block" aria-hidden="true" />
                <SportechInnovationsLogo
                  variant="dark"
                  size="sm"
                  showBorder={false}
                  onClick={
                    onNavigateEcosystem ? () => onNavigateEcosystem('innovations') : () => onNavigate('home')
                  }
                  ariaLabel="Sportech Innovations Overview"
                />
              </div>

              <p className="text-xs sm:text-sm text-[#9A9DA4] leading-relaxed max-w-md">
                Sportech Shop is the athletic equipment commerce platform of{' '}
                <strong className="text-white font-semibold">Sportech Innovations</strong>.
              </p>

              <div className="space-y-2 pt-1 text-xs sm:text-sm text-[#9A9DA4]">
                {physicalLocation && (
                  <div className="flex items-start gap-2.5">
                    <MapPin className="w-4 h-4 text-[#245BFF] shrink-0 mt-0.5" />
                    <span className="text-white">{physicalLocation}</span>
                  </div>
                )}
                {(content.contact.phone || content.contact.secondaryPhone) && (
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <Phone className="w-4 h-4 text-[#245BFF] shrink-0" />
                    {content.contact.phone && (
                      <a
                        href={sanitizeTelHref(content.contact.phone)}
                        className="text-white hover:text-[#9A9DA4] transition-colors tabular-nums"
                      >
                        {content.contact.phone}
                      </a>
                    )}
                    {content.contact.secondaryPhone && (
                      <>
                        {content.contact.phone && (
                          <span className="text-[#5E6168]" aria-hidden="true">
                            ·
                          </span>
                        )}
                        <a
                          href={sanitizeTelHref(content.contact.secondaryPhone)}
                          className="text-white hover:text-[#9A9DA4] transition-colors tabular-nums"
                        >
                          {content.contact.secondaryPhone}
                        </a>
                      </>
                    )}
                  </div>
                )}
                {content.contact.supportEmail && (
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Mail className="w-4 h-4 text-[#245BFF] shrink-0" />
                    <a
                      href={sanitizeMailtoHref(content.contact.supportEmail)}
                      className="text-white hover:text-[#9A9DA4] transition-colors underline underline-offset-4 break-all"
                    >
                      {content.contact.supportEmail}
                    </a>
                  </div>
                )}
                {content.contact.openingHoursWeekdays && (
                  <div className="flex items-center gap-2.5 text-[#9A9DA4]">
                    <Clock className="w-4 h-4 text-[#245BFF] shrink-0" />
                    <span>{content.contact.openingHoursWeekdays}</span>
                  </div>
                )}
              </div>

              {sanitizeSafeHref(whatsappUrl) && (
                <div className="pt-1 flex flex-wrap items-center gap-3">
                  <a
                    href={sanitizeSafeHref(whatsappUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>WhatsApp Support</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              )}

              <div className="pt-2 space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#9A9DA4]">
                  Connect With Us
                </div>
                <SocialLinks variant="footer" />
              </div>
            </div>

            {/* Column 2: Store Navigation */}
            <div className="lg:col-span-2 space-y-3.5">
              <h2 className="text-xs font-bold text-white uppercase tracking-wider pb-2.5 border-b border-[#2E2F33]">
                Store Navigation
              </h2>
              <ul className="space-y-2.5 text-xs sm:text-sm text-[#9A9DA4]">
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('home')}
                    className="hover:text-white hover:underline underline-offset-4 transition-colors cursor-pointer text-left"
                  >
                    Store Home
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('catalog')}
                    className="hover:text-white hover:underline underline-offset-4 transition-colors cursor-pointer text-left"
                  >
                    All Equipment Catalog
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('about')}
                    className="hover:text-white hover:underline underline-offset-4 transition-colors cursor-pointer text-left"
                  >
                    About Sportech Shop
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('contact')}
                    className="hover:text-white hover:underline underline-offset-4 transition-colors cursor-pointer text-left"
                  >
                    Contact &amp; Inquiries
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('dashboard')}
                    className="hover:text-white hover:underline underline-offset-4 transition-colors cursor-pointer text-left"
                  >
                    Athlete Hub &amp; Orders
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={onOpenAccount}
                    className="hover:text-white transition-colors cursor-pointer text-white font-semibold text-left"
                  >
                    Sign In / Profile
                  </button>
                </li>
              </ul>
            </div>

            {/* Column 3: Sports Disciplines */}
            <div className="lg:col-span-2 space-y-3.5">
              <h2 className="text-xs font-bold text-white uppercase tracking-wider pb-2.5 border-b border-[#2E2F33]">
                Sports Disciplines
              </h2>
              <ul className="space-y-2.5 text-xs sm:text-sm text-[#9A9DA4]">
                {topSports.map((sp) => (
                  <li key={sp.id}>
                    <button
                      type="button"
                      onClick={() => handleSportClick(sp.id)}
                      className="hover:text-white hover:underline underline-offset-4 transition-colors cursor-pointer text-left"
                    >
                      {sp.name}
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            {/* Column 4: Customer Help & Policies */}
            <div className="lg:col-span-2 space-y-3.5">
              <h2 className="text-xs font-bold text-white uppercase tracking-wider pb-2.5 border-b border-[#2E2F33] flex items-center gap-1.5">
                <HelpCircle className="w-3.5 h-3.5 text-[#245BFF]" />
                <span>Customer Care</span>
              </h2>
              <ul className="space-y-2.5 text-xs sm:text-sm text-[#9A9DA4]">
                <li>
                  <button
                    type="button"
                    onClick={() => handleHelpClick('order')}
                    className="hover:text-white hover:underline underline-offset-4 transition-colors cursor-pointer text-left"
                  >
                    Place an Order
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => handleHelpClick('track')}
                    className="hover:text-white transition-colors cursor-pointer text-white font-semibold text-left"
                  >
                    Track Your Order
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => handleHelpClick('returns')}
                    className="hover:text-white hover:underline underline-offset-4 transition-colors cursor-pointer text-left"
                  >
                    Return &amp; Refund Policy
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => handleHelpClick('warranty')}
                    className="hover:text-white hover:underline underline-offset-4 transition-colors cursor-pointer text-left"
                  >
                    Product Warranty
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => handleHelpClick('faqs')}
                    className="hover:text-white hover:underline underline-offset-4 transition-colors cursor-pointer text-left"
                  >
                    FAQs
                  </button>
                </li>
              </ul>
            </div>

            {/* Column 5: Ecosystem & Legal */}
            <div className="lg:col-span-2 space-y-3.5">
              <h2 className="text-xs font-bold text-white uppercase tracking-wider pb-2.5 border-b border-[#2E2F33]">
                Ecosystem &amp; Legal
              </h2>
              <ul className="space-y-2.5 text-xs sm:text-sm text-[#9A9DA4]">
                {onNavigateEcosystem && (
                  <>
                    <li>
                      <button
                        type="button"
                        onClick={() => onNavigateEcosystem('innovations')}
                        className="hover:text-white hover:underline underline-offset-4 transition-colors cursor-pointer text-left"
                      >
                        Sportech Innovations
                      </button>
                    </li>
                    <li>
                      <button
                        type="button"
                        onClick={() => onNavigateEcosystem('education')}
                        className="hover:text-white hover:underline underline-offset-4 transition-colors cursor-pointer text-left"
                      >
                        Sportech Education
                      </button>
                    </li>
                    <li>
                      <button
                        type="button"
                        onClick={() => onNavigateEcosystem('podcast')}
                        className="hover:text-white hover:underline underline-offset-4 transition-colors cursor-pointer text-left"
                      >
                        Sportech Podcast
                      </button>
                    </li>
                    {canOpenFitness && (
                      <li>
                        <button
                          type="button"
                          onClick={() => openFitnessPage()}
                          className="hover:text-white hover:underline underline-offset-4 transition-colors cursor-pointer text-left"
                        >
                          Sportech Fitness
                        </button>
                      </li>
                    )}
                  </>
                )}
                <li>
                  <button
                    type="button"
                    onClick={() => openPolicy('privacy')}
                    className="hover:text-white hover:underline underline-offset-4 transition-colors cursor-pointer text-left"
                  >
                    Privacy Policy
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => openPolicy('terms')}
                    className="hover:text-white hover:underline underline-offset-4 transition-colors cursor-pointer text-left"
                  >
                    Terms of Sale
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => openPolicy('cookies')}
                    className="hover:text-white hover:underline underline-offset-4 transition-colors cursor-pointer text-left"
                  >
                    Cookies &amp; Data
                  </button>
                </li>
              </ul>
            </div>
          </div>
        </div>

        {/* Tier 3: Unified Legal Bottom Bar */}
        <FooterLegalBar
          copyrightPrefix={`© ${new Date().getFullYear()} Sportech Shop · Sportech Innovations`}
          copyrightSuffix=". All rights reserved."
          onOpenPolicy={openPolicy}
          extraAction={{ label: 'Track Order', onClick: () => handleHelpClick('track') }}
          secondaryAction={{ label: 'Return Policy', onClick: () => handleHelpClick('returns') }}
          locationLabel={physicalLocation || 'Sportech Shop'}
          containerClassName="max-w-[1440px]"
        />
      </footer>

      <LegalPolicyModal
        isOpen={legalModalOpen}
        initialTab={legalTab}
        onClose={() => setLegalModalOpen(false)}
        brandContext="Sportech Shop"
      />
    </>
  );
};
