import React, { useState, useEffect } from 'react';
import {
  Phone,
  Mail,
  MapPin,
  Clock,
  Send,
  CheckCircle,
  MessageCircle,
  ExternalLink,
  Edit3,
  Building,
  AlertCircle,
} from 'lucide-react';
import {
  shopSiteContentService,
  ContactUsContent,
  DEFAULT_CONTACT_CONTENT,
} from '../../services/shop/shopSiteContent';
import { educationService } from '../../services/educationService';
import { useAuth } from '../../context/AuthContext';
import { SportechShopLogo } from '../SportechShopLogo';
import { sanitizeMailtoHref, sanitizeSafeHref, sanitizeTelHref } from '../../utils/safeHelpers';

interface ShopContactUsViewProps {
  onOpenAdmin?: () => void;
  onNavigateToHelp?: (tab?: string) => void;
}

export const ShopContactUsView: React.FC<ShopContactUsViewProps> = ({
  onOpenAdmin,
}) => {
  const { user, profile, isAdmin } = useAuth();
  const [content, setContent] = useState<ContactUsContent>(
    () => shopSiteContentService.getSiteContent().contact || DEFAULT_CONTACT_CONTENT
  );

  const [form, setForm] = useState({
    name: profile?.displayName || user?.displayName || '',
    email: user?.email || '',
    phone: profile?.phoneNumber || '',
    sport: 'Football',
    subject: '',
    message: '',
  });
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    const handleUpdate = () => {
      setContent(shopSiteContentService.getSiteContent().contact || DEFAULT_CONTACT_CONTENT);
    };
    window.addEventListener('sportech_shop_site_content_updated', handleUpdate);
    shopSiteContentService
      .syncFromFirestore()
      .then((c) => {
        if (c && c.contact) setContent(c.contact);
      })
      .catch(() => {});
    return () => window.removeEventListener('sportech_shop_site_content_updated', handleUpdate);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setSubmitError(null);

    try {
      const res = await educationService.submitEnquiry({
        name: form.name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        serviceId: 'sportech-shop',
        subject: form.subject.trim() || `Sportech Shop Inquiry (${form.sport})`,
        message: form.message.trim(),
        userType: `Shop · ${form.sport}`,
      });

      if (res.success) {
        setIsSubmitted(true);
      } else {
        setSubmitError(res.message || 'Could not submit inquiry right now. Please try again.');
      }
    } catch {
      setSubmitError('Network error while sending inquiry. Please try WhatsApp or phone support.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const whatsappDigits = (
    content?.whatsappNumber ||
    content?.phone ||
    ''
  ).replace(/\D/g, '');
  const whatsappUrl = whatsappDigits
    ? `https://wa.me/${whatsappDigits}?text=${encodeURIComponent(
        'Hello Sportech Shop! I have an inquiry regarding sports equipment and delivery.'
      )}`
    : '';

  const formatHours = (val?: string, prefix?: string): string => {
    if (!val?.trim()) return '';
    return prefix && val.includes(prefix) ? val.replace(prefix, '').trim() : val.trim();
  };

  const phonePrimary = (content?.phone || '').trim();
  const phoneSecondary = (content?.secondaryPhone || '').trim();
  const supportEmail = (content?.supportEmail || DEFAULT_CONTACT_CONTENT.supportEmail).trim();
  const ordersEmail = (content?.ordersEmail || '').trim();
  const address = (content?.physicalAddress || '').trim();
  const city = (content?.city || '').trim();
  const country = (content?.country || '').trim();
  const pickupNotice = (content?.pickupInstructions || '').trim();
  const weekdayHours = formatHours(content?.openingHoursWeekdays, 'Monday – Friday: ');
  const saturdayHours = formatHours(content?.openingHoursSaturdays, 'Saturday: ');
  const sundayHours = formatHours(content?.openingHoursSundays, 'Sunday: ');
  const hasHours = Boolean(weekdayHours || saturdayHours || sundayHours || pickupNotice);

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#111111]">
      {/* Hero Header */}
      <section className="relative overflow-hidden bg-white border-b border-stone-200 py-10 sm:py-12 px-4 sm:px-8">
        <div className="relative max-w-6xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-6 text-left">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-4">
              <SportechShopLogo variant="light" size="sm" showBorder={false} />
              <span className="text-xs font-bold uppercase tracking-wider text-[#245BFF]">
                Customer Support &amp; Inquiries
              </span>

              {user && isAdmin && onOpenAdmin && (
                <button
                  type="button"
                  onClick={onOpenAdmin}
                  className="px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-300 text-xs font-bold flex items-center gap-1 hover:bg-amber-100 transition-colors cursor-pointer"
                  title="Edit contact info in Admin Console"
                >
                  <Edit3 className="w-3.5 h-3.5 text-amber-700" />
                  <span>Edit in Admin</span>
                </button>
              )}
            </div>

            <h1 className="text-xl sm:text-2xl md:text-3xl lg:text-4xl font-black uppercase text-slate-900 tracking-tight">
              Contact Sportech Shop
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 max-w-xl font-medium leading-relaxed">
              Send an equipment, bulk order, or fulfillment inquiry directly to our store support desk.
            </p>
          </div>

          {sanitizeSafeHref(whatsappUrl) && (
            <a
              href={sanitizeSafeHref(whatsappUrl)}
              target="_blank"
              rel="noopener noreferrer"
              className="px-5 py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs uppercase tracking-wider transition-all duration-200 shadow-xs flex items-center gap-2.5 shrink-0 self-start sm:self-auto"
            >
              <MessageCircle className="w-4 h-4" />
              <span>Chat on WhatsApp</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>
      </section>

      {/* Main Grid */}
      <section className="max-w-6xl mx-auto px-4 sm:px-8 py-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 text-left">
          {/* Left Column: Channels & Hours */}
          <div className="lg:col-span-5 space-y-6">
            <div className="bg-white rounded-2xl border border-stone-200 p-6 shadow-2xs space-y-5">
              <div className="flex items-center justify-between pb-3 border-b border-stone-100">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900 flex items-center gap-2">
                  <Building className="w-4 h-4 text-[#245BFF]" />
                  <span>Direct Contact Channels</span>
                </h2>
              </div>

              {(phonePrimary || phoneSecondary) && (
                <div className="flex items-start gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-[#EEF3FF] text-[#245BFF] flex items-center justify-center shrink-0">
                    <Phone className="w-4 h-4" />
                  </div>
                  <div className="space-y-0.5 min-w-0">
                    <div className="text-[11px] text-slate-500 font-bold uppercase tracking-wider">
                      Telephone Inquiries
                    </div>
                    {phonePrimary && (
                      <div className="text-sm font-bold text-slate-900 truncate">
                        <a href={sanitizeTelHref(phonePrimary)} className="hover:text-[#245BFF] transition-colors">
                          {phonePrimary}
                        </a>
                      </div>
                    )}
                    {phoneSecondary && (
                      <div className="text-xs text-slate-600 truncate">
                        <a href={sanitizeTelHref(phoneSecondary)} className="hover:text-[#245BFF] transition-colors">
                          {phoneSecondary}
                        </a>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {(supportEmail || ordersEmail) && (
                <div className="flex items-start gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-[#EEF3FF] text-[#245BFF] flex items-center justify-center shrink-0">
                    <Mail className="w-4 h-4" />
                  </div>
                  <div className="space-y-0.5 min-w-0">
                    <div className="text-[11px] text-slate-500 font-bold uppercase tracking-wider">
                      Official Email
                    </div>
                    {supportEmail && (
                      <div className="text-sm font-bold text-slate-900 truncate">
                        <a href={sanitizeMailtoHref(supportEmail)} className="hover:text-[#245BFF] transition-colors">
                          {supportEmail}
                        </a>
                      </div>
                    )}
                    {ordersEmail && (
                      <div className="text-xs text-slate-600 truncate">Orders: {ordersEmail}</div>
                    )}
                  </div>
                </div>
              )}

              {(address || city || country) && (
                <div className="flex items-start gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-[#EEF3FF] text-[#245BFF] flex items-center justify-center shrink-0">
                    <MapPin className="w-4 h-4" />
                  </div>
                  <div className="space-y-0.5">
                    <div className="text-[11px] text-slate-500 font-bold uppercase tracking-wider">
                      Showroom &amp; Dispatch
                    </div>
                    {address && <div className="text-xs font-bold text-slate-900 leading-snug">{address}</div>}
                    {(city || country) && (
                      <div className="text-[11px] text-slate-500">
                        {[city, country].filter(Boolean).join(', ')}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {hasHours && (
              <div className="bg-white rounded-2xl border border-stone-200 p-6 shadow-2xs space-y-4">
                <div className="flex items-center gap-2 pb-3 border-b border-stone-100">
                  <Clock className="w-4 h-4 text-[#245BFF]" />
                  <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                    Working &amp; Dispatch Hours
                  </h2>
                </div>

                {(weekdayHours || saturdayHours || sundayHours) && (
                  <div className="space-y-2.5 text-xs">
                    {weekdayHours && (
                      <div className="flex justify-between pb-2 border-b border-stone-100">
                        <span className="text-slate-600 font-medium">Monday – Friday</span>
                        <span className="font-bold text-slate-900">{weekdayHours}</span>
                      </div>
                    )}
                    {saturdayHours && (
                      <div className="flex justify-between pb-2 border-b border-stone-100">
                        <span className="text-slate-600 font-medium">Saturday</span>
                        <span className="font-bold text-slate-900">{saturdayHours}</span>
                      </div>
                    )}
                    {sundayHours && (
                      <div className="flex justify-between">
                        <span className="text-slate-600 font-medium">Sunday</span>
                        <span className="font-bold text-slate-900">{sundayHours}</span>
                      </div>
                    )}
                  </div>
                )}

                {pickupNotice && (
                  <div className="pt-3 text-[11px] text-slate-600 bg-[#FAF8F5] p-3.5 rounded-xl leading-relaxed border border-stone-200/80">
                    <span className="font-bold text-slate-800">Pick-up Notice: </span>
                    {pickupNotice}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right Column: Enquiry Form */}
          <div className="lg:col-span-7">
            <div className="bg-white rounded-2xl border border-stone-200 p-6 sm:p-8 shadow-2xs space-y-6">
              <div>
                <h2 className="text-base sm:text-lg md:text-xl font-bold text-slate-900 tracking-tight">
                  Send Sportech Shop a Message
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Fill out the inquiry form below and our store support desk will respond.
                </p>
              </div>

              {submitError && (
                <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2 font-medium">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{submitError}</span>
                </div>
              )}

              {isSubmitted ? (
                <div className="p-8 text-center bg-[#FAF8F5] rounded-2xl border border-emerald-200 space-y-4">
                  <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
                    <CheckCircle className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900">Message Received!</h3>
                    <p className="text-xs text-slate-600 mt-1 max-w-sm mx-auto">
                      Thank you, <span className="font-bold">{form.name}</span>. Your inquiry regarding{' '}
                      <span className="font-bold">{form.sport}</span> gear has been logged for our fulfillment desk.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setIsSubmitted(false);
                      setForm({
                        name: profile?.displayName || '',
                        email: user?.email || '',
                        phone: profile?.phoneNumber || '',
                        sport: 'Football',
                        subject: '',
                        message: '',
                      });
                    }}
                    className="btn-primary px-5 py-2.5 rounded-xl text-xs uppercase tracking-wider cursor-pointer"
                  >
                    Send Another Message
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                        Your Full Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={form.name}
                        onChange={(e) => setForm({ ...form, name: e.target.value })}
                        placeholder="Full name"
                        className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-stone-200 bg-[#FAF8F5] focus:bg-white focus:border-[#245BFF] focus:ring-2 focus:ring-blue-100 focus:outline-none transition-all"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                        Phone Number *
                      </label>
                      <input
                        type="tel"
                        required
                        value={form.phone}
                        onChange={(e) => setForm({ ...form, phone: e.target.value })}
                        placeholder="Phone number"
                        className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-stone-200 bg-[#FAF8F5] focus:bg-white focus:border-[#245BFF] focus:ring-2 focus:ring-blue-100 focus:outline-none transition-all"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                        Email Address *
                      </label>
                      <input
                        type="email"
                        required
                        value={form.email}
                        onChange={(e) => setForm({ ...form, email: e.target.value })}
                        placeholder="Email address"
                        className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-stone-200 bg-[#FAF8F5] focus:bg-white focus:border-[#245BFF] focus:ring-2 focus:ring-blue-100 focus:outline-none transition-all"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                        Sport Discipline
                      </label>
                      <select
                        value={form.sport}
                        onChange={(e) => setForm({ ...form, sport: e.target.value })}
                        className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-stone-200 bg-[#FAF8F5] focus:bg-white focus:border-[#245BFF] focus:outline-none cursor-pointer"
                      >
                        <option value="Football">Football / Soccer</option>
                        <option value="Basketball">Basketball</option>
                        <option value="Athletics">Athletics &amp; Running</option>
                        <option value="Rugby">Rugby</option>
                        <option value="Tennis">Tennis &amp; Racket Sports</option>
                        <option value="Combat">Boxing &amp; Combat</option>
                        <option value="Volleyball">Volleyball &amp; Netball</option>
                        <option value="Swimming">Swimming &amp; Aquatics</option>
                        <option value="Other">General / Other Discipline</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                      Subject / Reason for Inquiry
                    </label>
                    <input
                      type="text"
                      required
                      value={form.subject}
                      onChange={(e) => setForm({ ...form, subject: e.target.value })}
                      placeholder="Order or equipment inquiry subject"
                      className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-stone-200 bg-[#FAF8F5] focus:bg-white focus:border-[#245BFF] focus:ring-2 focus:ring-blue-100 focus:outline-none transition-all"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                      Detailed Message *
                    </label>
                    <textarea
                      rows={4}
                      required
                      value={form.message}
                      onChange={(e) => setForm({ ...form, message: e.target.value })}
                      placeholder="Enter your inquiry details..."
                      className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-stone-200 bg-[#FAF8F5] focus:bg-white focus:border-[#245BFF] focus:ring-2 focus:ring-blue-100 focus:outline-none resize-none transition-all"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="btn-primary w-full py-3.5 rounded-xl text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <Send className="w-4 h-4" />
                    <span>{isSubmitting ? 'Sending Message...' : 'Submit Message to Sportech Desk'}</span>
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
