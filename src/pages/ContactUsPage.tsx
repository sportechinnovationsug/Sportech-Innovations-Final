import React, { useState, useEffect } from 'react';
import {
  Mail,
  Phone,
  MapPin,
  Clock,
  Send,
  CheckCircle2,
  GraduationCap,
  Trophy,
  Code2,
  Share2,
  Scale,
} from 'lucide-react';
import { educationService } from '../services/educationService';
import { ServiceId, Enquiry, ContactUsPageContent } from '../types';
import { getReadableErrorMessage } from '../firebase/errors';
import { SocialLinks } from '../components/SocialLinks';
import {
  getCachedSiteContent,
  resolveInnovationsImage,
  subscribeToSiteContentChanges,
} from '../utils/siteContent';
import { dispatchRuntimeNotice } from '../utils/safeHelpers';
import { PageHeroBanner } from '../components/common/PageHeroBanner';
import { SportechLogo } from '../components/SportechLogo';

interface ContactUsPageProps {
  setCurrentView: (view: string) => void;
  openEnquiryModal: () => void;
}

export const ContactUsPage: React.FC<ContactUsPageProps> = () => {
  const [content, setContent] = useState<ContactUsPageContent>(() => getCachedSiteContent().contact);

  useEffect(() => {
    let active = true;
    educationService
      .getSitePageContent('contact')
      .then((res) => {
        if (active) setContent(res);
      })
      .catch(() => {});

    const unsubFirestore = educationService.subscribeAllSitePagesContent((all) => {
      if (active) setContent(all.contact);
    });
    const unsubLocal = subscribeToSiteContentChanges((all) => {
      if (active) setContent(all.contact);
    });

    return () => {
      active = false;
      unsubFirestore();
      unsubLocal();
    };
  }, []);

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    serviceId: 'code-academy' as ServiceId,
    userType: 'learner' as 'learner' | 'coach' | 'parent' | 'institution',
    message: '',
  });

  const [submitting, setSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!errorMsg) return;
    dispatchRuntimeNotice({
      severity: 'error',
      title: 'Contact Form Notice',
      message: errorMsg,
      userTaskPrompt: 'Verify your name, email address, and message, then submit the form again.',
      source: 'ContactUsPage',
      dedupeKey: 'contact-form-error',
    });
    setErrorMsg(null);
  }, [errorMsg]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!formData.name.trim() || !formData.email.trim() || !formData.message.trim()) {
      setErrorMsg('Please complete all required fields (Name, Email, and Message).');
      return;
    }

    setSubmitting(true);
    try {
      const enquiry: Omit<Enquiry, 'id' | 'createdAt'> = {
        name: formData.name.trim(),
        email: formData.email.trim(),
        phone: formData.phone.trim(),
        serviceId: formData.serviceId,
        subject: `Enquiry from ${formData.name.trim()} (${formData.userType})`,
        userType: formData.userType,
        message: formData.message.trim(),
        status: 'new',
      };

      const result = await educationService.submitEnquiry(enquiry);
      if (!result.success) {
        setErrorMsg(result.message);
        return;
      }
      setSuccessMsg(`Thank you, ${formData.name.trim()}! ${content.formSuccessNote}`);
      setFormData({
        name: '',
        email: '',
        phone: '',
        serviceId: 'code-academy',
        userType: 'learner',
        message: '',
      });
    } catch (err) {
      console.info('Contact form submission error:', err);
      setErrorMsg(getReadableErrorMessage(err, 'Failed to send message. Please verify your internet connection.'));
    } finally {
      setSubmitting(false);
    }
  };

  const renderTrackIcon = (serviceId: ServiceId) => {
    if (serviceId === 'athlete-education') return <GraduationCap className="w-4 h-4 text-indigo-600" />;
    if (serviceId === 'coach-education') return <Trophy className="w-4 h-4 text-teal-700" />;
    if (serviceId === 'referees-academy') return <Scale className="w-4 h-4 text-amber-600" />;
    return <Code2 className="w-4 h-4 text-blue-600" />;
  };

  const getTrackPriceColor = (serviceId: ServiceId) => {
    if (serviceId === 'athlete-education') return 'text-indigo-600';
    if (serviceId === 'coach-education') return 'text-teal-700';
    if (serviceId === 'referees-academy') return 'text-amber-700';
    return 'text-blue-600';
  };

  return (
    <div className="min-h-screen bg-[#faf8f5] text-slate-900 pb-20">
      {/* Opening Single-Image Centered Hero Banner (Zero Buttons) */}
      <PageHeroBanner
        variant="section"
        imageUrl={resolveInnovationsImage(content.heroImageUrl, 'company')}
        imageAlt={content.heroTitle || 'Contact Us'}
        serviceLogo={<SportechLogo format="icon-only" size="md" activeService={null} />}
        eyebrow={content.heroBadge}
        title={content.heroTitle || 'Contact Us'}
        subtitle={content.heroSubtitle}
      />

      <section className="max-w-[1680px] 3xl:max-w-[1920px] mx-auto px-3 sm:px-6 lg:px-8 2xl:px-12 pt-10 sm:pt-12">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          
          {/* Left Column: Direct Contact Details & Info */}
          <div className="space-y-6">
            <div className="p-6 sm:p-8 rounded-2xl bg-white border border-slate-200 shadow-md space-y-6">
              <h2 className="text-lg font-bold text-slate-900 border-b border-slate-100 pb-3">
                {content.campusHubTitle || 'Contact Details'}
              </h2>

              <div className="space-y-4 text-xs">
                {content.locationAddress && (
                  <div className="flex items-start gap-3.5">
                    <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 border border-blue-200">
                      <MapPin className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="font-bold text-slate-900 block">{content.locationTitle || 'Location'}</span>
                      <span className="text-slate-600 leading-relaxed block mt-0.5">
                        {content.locationAddress}
                      </span>
                    </div>
                  </div>
                )}

                {content.phoneNumbers && (
                  <div className="flex items-start gap-3.5">
                    <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0 border border-emerald-200">
                      <Phone className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="font-bold text-slate-900 block">{content.phoneTitle || 'Phone'}</span>
                      <span className="text-slate-600 block mt-0.5">{content.phoneNumbers}</span>
                      {content.phoneSublabel && (
                        <span className="text-[10px] text-slate-400">{content.phoneSublabel}</span>
                      )}
                    </div>
                  </div>
                )}

                {(content.primaryEmail || content.secondaryEmail) && (
                  <div className="flex items-start gap-3.5">
                    <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0 border border-indigo-200">
                      <Mail className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <span className="font-bold text-slate-900 block">{content.emailTitle || 'Email'}</span>
                      {content.primaryEmail && (
                        <span className="text-slate-600 block mt-0.5 break-all">{content.primaryEmail}</span>
                      )}
                      {content.secondaryEmail && (
                        <span className="text-[10px] text-slate-400 break-all">{content.secondaryEmail}</span>
                      )}
                    </div>
                  </div>
                )}

                {(content.weekdayHours || content.weekendHours) && (
                  <div className="flex items-start gap-3.5">
                    <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0 border border-amber-200">
                      <Clock className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="font-bold text-slate-900 block">{content.hoursTitle || 'Hours'}</span>
                      {content.weekdayHours && (
                        <span className="text-slate-600 block mt-0.5">{content.weekdayHours}</span>
                      )}
                      {content.weekendHours && (
                        <span className="text-slate-600 block">{content.weekendHours}</span>
                      )}
                    </div>
                  </div>
                )}

                {!content.locationAddress && !content.phoneNumbers && !content.primaryEmail && !content.weekdayHours && (
                  <p className="text-slate-500 text-xs">
                    Contact details can be configured by an Admin in the Site Pages Editor.
                  </p>
                )}
              </div>
            </div>

            {/* Social Media & Instant Channels */}
            <div className="p-6 rounded-2xl bg-white border border-slate-200 shadow-md space-y-3.5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                <div className="flex items-center gap-2">
                  <Share2 className="w-4 h-4 text-blue-600" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                    {content.socialCardTitle || 'Official Channels'}
                  </h3>
                </div>
                {content.socialCardStatus && (
                  <span className="text-[10px] text-emerald-600 font-semibold bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                    {content.socialCardStatus}
                  </span>
                )}
              </div>
              {content.socialCardDescription && (
                <p className="text-xs text-slate-500 leading-relaxed">
                  {content.socialCardDescription}
                </p>
              )}
              <SocialLinks variant="inline" />
            </div>

            {/* Specialised Pillars Quick Directory */}
            {content.trackGuidanceItems.length > 0 && (
              <div className="p-6 rounded-2xl bg-white border border-slate-200 shadow-md space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  {content.trackGuidanceTitle || 'Programmes'}
                </h3>
                <div className="space-y-2 text-xs">
                  {content.trackGuidanceItems.map((item) => (
                    <div key={item.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        {renderTrackIcon(item.serviceId)}
                        <span className="font-semibold text-slate-800">{item.label}</span>
                      </div>
                      <span className={`font-bold ${getTrackPriceColor(item.serviceId)}`}>{item.priceLabel}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

          </div>

          {/* Right Column: Interactive Contact & Consultation Form */}
          <div className="lg:col-span-2 min-w-0">
            <div className="p-4 sm:p-10 rounded-2xl bg-white border border-slate-200 shadow-md space-y-6">
              
              <div className="space-y-1">
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                  {content.formTitle}
                </h2>
                <p className="text-xs text-slate-500">
                  {content.formSubtitle}
                </p>
              </div>

              {successMsg && (
                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-start gap-3 animate-in fade-in">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                  <div className="leading-relaxed">{successMsg}</div>
                </div>
              )}

              <form noValidate onSubmit={handleSubmit} className="space-y-4">
                
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      placeholder="Full name"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Email Address *
                    </label>
                    <input
                      type="email"
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      placeholder="Email address"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                      required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Phone / WhatsApp Number
                    </label>
                    <input
                      type="tel"
                      value={formData.phone}
                      onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                      placeholder="Phone or WhatsApp number"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Programme of Interest
                    </label>
                    <select
                      value={formData.serviceId}
                      onChange={(e) => setFormData({ ...formData, serviceId: e.target.value as ServiceId })}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                    >
                      {content.trackGuidanceItems.length > 0 ? (
                        content.trackGuidanceItems.map((item) => (
                          <option key={item.id} value={item.serviceId}>
                            Sportech {item.label}{item.priceLabel ? ` (${item.priceLabel})` : ''}
                          </option>
                        ))
                      ) : (
                        <>
                          <option value="code-academy">Sportech Code Academy</option>
                          <option value="athlete-education">Sportech Athlete Academy</option>
                          <option value="coach-education">Sportech Coaches Academy</option>
                          <option value="referees-academy">Sportech Referees Academy</option>
                        </>
                      )}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    I am enquiring as a:
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {[
                      { id: 'learner', label: content.userTypeLabels.learner || 'Student / Athlete' },
                      { id: 'coach', label: content.userTypeLabels.coach || 'Coach / Trainer' },
                      { id: 'parent', label: content.userTypeLabels.parent || 'Parent / Guardian' },
                      { id: 'institution', label: content.userTypeLabels.institution || 'Club / School' },
                    ].map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setFormData({ ...formData, userType: item.id as any })}
                        className={`py-2 px-2.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer text-center ${
                          formData.userType === item.id
                            ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                            : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Your Message / Specific Question *
                  </label>
                  <textarea
                    rows={5}
                    value={formData.message}
                    onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                    placeholder={content.formMessagePlaceholder || 'Write your enquiry or question...'}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    required
                  />
                </div>

                <p className="text-[12px] leading-relaxed text-slate-500">If you are under 18, please ask a parent or guardian to write to us.</p>
                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full sm:w-auto px-8 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs uppercase tracking-wider shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    {submitting ? (
                      <>
                        <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        <span>Submitting Enquiry...</span>
                      </>
                    ) : (
                      <>
                        <Send className="w-4 h-4" />
                        <span>{content.formSubmitButtonText || 'Send Enquiry'}</span>
                      </>
                    )}
                  </button>
                </div>

              </form>

            </div>
          </div>

        </div>

        {/* Full Social Channels Directory */}
        <div className="mt-12 p-[3px] rounded-[26px] bg-linear-to-br from-[#245BFF] via-white to-[#00A3FF] shadow-[0_20px_48px_-18px_rgba(36,91,255,0.28)]">
          <div className="p-6 sm:p-8 rounded-[23px] bg-white text-slate-900 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                {content.communityBannerBadge && (
                  <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-blue-700">
                    {content.communityBannerBadge}
                  </div>
                )}
                <h3 className="text-xl sm:text-2xl font-bold mt-1.5 text-slate-950">
                  {content.communityBannerTitle || 'Connect With Us'}
                </h3>
                {content.communityBannerDescription && (
                  <p className="text-xs sm:text-sm text-slate-600 mt-1 max-w-xl">
                    {content.communityBannerDescription}
                  </p>
                )}
              </div>
            </div>
            <SocialLinks variant="buttons" />
          </div>
        </div>
      </section>

    </div>
  );
};
