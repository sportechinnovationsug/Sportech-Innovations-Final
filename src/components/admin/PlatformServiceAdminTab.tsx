import React, { useEffect, useState } from 'react';
import { ReadMore } from '../common/ReadMore';
import {
  CheckCircle2,
  ExternalLink,
  Layers,
  Mail,
  RefreshCw,
  Save,
  Sparkles,
} from 'lucide-react';
import { Enquiry, InnovationsServiceItem } from '../../types';
import { educationService } from '../../services/educationService';
import { resolveInnovationsImage } from '../../utils/siteContent';
import { getReadableErrorMessage } from '../../firebase/errors';
import { safeFormatDate } from '../../utils/safeHelpers';
import { PopupMessageNotice } from '../PopupMessageNotice';

interface PlatformServiceAdminTabProps {
  serviceItem: InnovationsServiceItem | null;
  platformId: string;
  enquiries: Enquiry[];
  adminUid?: string;
  onRefresh: () => Promise<void>;
  onPreviewInnovations?: () => void;
}

export const PlatformServiceAdminTab: React.FC<PlatformServiceAdminTabProps> = ({
  serviceItem,
  platformId,
  enquiries,
  adminUid,
  onRefresh,
  onPreviewInnovations,
}) => {
  const [title, setTitle] = useState(serviceItem?.title || '');
  const [tagline, setTagline] = useState(serviceItem?.tagline || '');
  const [badgeText, setBadgeText] = useState(serviceItem?.badgeText || 'Platform');
  const [description, setDescription] = useState(serviceItem?.description || '');
  const [status, setStatus] = useState<'live' | 'beta' | 'coming_soon'>(
    serviceItem?.status || 'coming_soon'
  );
  const [ctaLabel, setCtaLabel] = useState(serviceItem?.ctaLabel || 'Open Platform');
  const [targetUrl, setTargetUrl] = useState(serviceItem?.targetUrl || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (!serviceItem) return;
    setTitle(serviceItem.title);
    setTagline(serviceItem.tagline);
    setBadgeText(serviceItem.badgeText);
    setDescription(serviceItem.description);
    setStatus(serviceItem.status);
    setCtaLabel(serviceItem.ctaLabel);
    setTargetUrl(serviceItem.targetUrl || '');
    setError(null);
    setSuccess(null);
  }, [serviceItem]);

  const matchingEnquiries = enquiries.filter(
    (e) =>
      e.serviceId === platformId ||
      (serviceItem?.title &&
        e.subject?.toLowerCase().includes(serviceItem.title.toLowerCase()))
  );

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!serviceItem) return;
    if (!title.trim()) {
      setError('Platform title is required.');
      return;
    }
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      await educationService.saveInnovationsService({
        ...serviceItem,
        title: title.trim(),
        tagline: tagline.trim(),
        badgeText: badgeText.trim() || 'Platform',
        description: description.trim(),
        status,
        ctaLabel: ctaLabel.trim() || 'Explore Platform',
        targetUrl: targetUrl.trim() || undefined,
        actionType: targetUrl.trim()
          ? 'external_url'
          : serviceItem.actionType === 'external_url'
          ? 'open_details'
          : serviceItem.actionType,
      });
      setSuccess(`Saved settings for ${title.trim()}.`);
      await onRefresh();
    } catch (err) {
      setError(getReadableErrorMessage(err, 'Could not update platform settings.'));
    } finally {
      setSaving(false);
    }
  };

  if (!serviceItem) {
    return (
      <div className="p-8 rounded-2xl bg-slate-50 border border-slate-200 text-center space-y-3">
        <Layers className="w-8 h-8 text-blue-600 mx-auto" />
        <h3 className="text-base font-bold text-slate-900">
          Platform Record Not Found ({platformId})
        </h3>
        <p className="text-xs text-slate-600 max-w-md mx-auto">
          This service platform may have been renamed or removed from the Sportech Innovations portfolio.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Platform Overview Hero */}
      <div className="p-5 sm:p-6 rounded-2xl bg-linear-to-r from-slate-900 via-slate-900 to-[#1E40AF] text-white border border-slate-800 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-4 min-w-0">
          <div className="w-16 h-12 rounded-xl overflow-hidden bg-white/10 border border-white/20 flex items-center justify-center shrink-0">
            {resolveInnovationsImage(serviceItem.imageUrl, 'devices') ? (
              <img
                src={resolveInnovationsImage(serviceItem.imageUrl, 'devices')}
                alt={serviceItem.title}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <Layers className="w-5 h-5 text-white/70" />
            )}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-blue-500/25 text-blue-200 border border-blue-400/30">
                {serviceItem.badgeText || 'Sportech Service'}
              </span>
              <span
                className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                  status === 'live'
                    ? 'bg-emerald-500/25 text-emerald-200'
                    : status === 'beta'
                    ? 'bg-amber-500/25 text-amber-200'
                    : 'bg-white/15 text-slate-200'
                }`}
              >
                {status === 'live' ? 'Live Platform' : status === 'beta' ? 'Beta Preview' : 'Upcoming'}
              </span>
            </div>
            <h2 className="text-lg sm:text-xl font-bold mt-1 min-w-0 wrap-break-word text-white">
              {serviceItem.title} — Admin Console
            </h2>
            <p className="text-xs text-blue-100/85 mt-0.5 min-w-0 wrap-break-word">{serviceItem.tagline}</p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          {onPreviewInnovations && (
            <button
              type="button"
              onClick={onPreviewInnovations}
              className="px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>View on Innovations</span>
            </button>
          )}
        </div>
      </div>

      {error && (
        <PopupMessageNotice
          variant="error"
          title="Could Not Save Platform"
          message={error}
          onDismiss={() => setError(null)}
        />
      )}

      {success && (
        <PopupMessageNotice
          variant="success"
          title="Platform Updated"
          message={success}
          onDismiss={() => setSuccess(null)}
        />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Settings Form */}
        <form
          onSubmit={handleSave}
          className="lg:col-span-7 p-5 sm:p-6 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-4 text-xs"
        >
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#245BFF]" />
              <h3 className="text-sm font-bold text-slate-900">
                Service Platform Configuration
              </h3>
            </div>
            <span className="text-[11px] font-mono text-slate-400">{serviceItem.id}</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Platform Title *</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:border-[#245BFF]"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Release Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as 'live' | 'beta' | 'coming_soon')}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:border-[#245BFF]"
              >
                <option value="live">Live (Listed in Member Login/Sign Up)</option>
                <option value="beta">Beta Testing</option>
                <option value="coming_soon">Upcoming / Coming Soon</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Short Tagline</label>
              <input
                type="text"
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:border-[#245BFF]"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Badge Label</label>
              <input
                type="text"
                value={badgeText}
                onChange={(e) => setBadgeText(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:border-[#245BFF]"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Platform Description</label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:border-[#245BFF]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Primary CTA Button Label</label>
              <input
                type="text"
                value={ctaLabel}
                onChange={(e) => setCtaLabel(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:border-[#245BFF]"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                External / App URL <span className="text-slate-400 font-normal">(optional)</span>
              </label>
              <input
                type="url"
                value={targetUrl}
                onChange={(e) => setTargetUrl(e.target.value)}
                placeholder="https://..."
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 font-mono focus:outline-none focus:border-[#245BFF]"
              />
            </div>
          </div>

          <div className="pt-2 flex items-center justify-end gap-2">
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-xl bg-[#245BFF] hover:bg-[#1A46D6] text-white font-bold text-xs flex items-center gap-2 cursor-pointer disabled:opacity-50 shadow-xs"
            >
              {saving ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <>
                  <Save className="w-3.5 h-3.5" />
                  <span>Save Platform Changes</span>
                </>
              )}
            </button>
          </div>
        </form>

        {/* Platform Activity & Enquiries Summary */}
        <div className="lg:col-span-5 p-5 sm:p-6 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <Mail className="w-4 h-4 text-[#245BFF]" />
              <h3 className="text-sm font-bold text-slate-900">
                Early Access &amp; Platform Enquiries ({matchingEnquiries.length})
              </h3>
            </div>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>

          {matchingEnquiries.length === 0 ? (
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 leading-relaxed">
              No direct enquiries tagged for <strong>{serviceItem.title}</strong> yet. As users request early access or submit partner enquiries, they will appear here and in the Enquiries inbox.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
              {matchingEnquiries.map((enq) => (
                <div
                  key={enq.id}
                  className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900 min-w-0 wrap-break-word">{enq.subject}</span>
                    <span className="text-[10px] text-slate-500 shrink-0">
                      {safeFormatDate(enq.createdAt)}
                    </span>
                  </div>
                  <div className="text-[11px] text-blue-700 font-mono">
                    {enq.name} • {enq.email}
                  </div>
                  <ReadMore lines={2} className="text-[11px] text-slate-600">{enq.message}</ReadMore>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
