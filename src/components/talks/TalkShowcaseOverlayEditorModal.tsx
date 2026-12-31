import React, { useEffect, useState } from 'react';
import { ReadMore } from '../common/ReadMore';
import {
  X,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Type,
  MousePointerClick,
  Tag,
  CheckCircle2,
  Eye,
  EyeOff,
  ExternalLink,
  Image as ImageIcon,
  Film,
  Eraser,
} from 'lucide-react';
import {
  ShowcaseActionButton,
  ShowcaseButtonActionType,
  ShowcaseButtonVariant,
  SportechTalkShowcaseItem,
} from '../../types';
import { sportechTalksService } from '../../services/sportechTalksService';
import {
  getShowcaseContentFormatLabel,
  getTalkDomainFullLabel,
  inferShowcaseContentFormat,
  resolveTalkVisualImage,
} from '../../utils/talkHelpers';
import { normalizeExternalStreamUrl } from '../../utils/streamEmbed';
import { getReadableErrorMessage } from '../../firebase/errors';
import { notifyPopupError } from '../../utils/safeHelpers';
import { PopupMessageNotice } from '../PopupMessageNotice';

interface TalkShowcaseOverlayEditorModalProps {
  isOpen: boolean;
  item: SportechTalkShowcaseItem | null;
  onClose: () => void;
  onSaved?: (savedItem: SportechTalkShowcaseItem) => void;
  onRequestDelete?: (item: SportechTalkShowcaseItem) => void;
}

const BUTTON_ACTION_OPTIONS: { value: ShowcaseButtonActionType; label: string }[] = [
  { value: 'open_preview', label: 'Open Poster / Video Lightbox' },
  { value: 'open_linked_talk', label: 'Open Linked Talk Stage' },
  { value: 'external_link', label: 'Open External URL (e.g. Registration)' },
  { value: 'scroll_directory', label: 'Jump to Talks Directory' },
];

const BUTTON_VARIANT_OPTIONS: { value: ShowcaseButtonVariant; label: string }[] = [
  { value: 'primary', label: 'Vivid Blue' },
  { value: 'dark', label: 'Slate Dark' },
  { value: 'outline', label: 'White & Blue Outline' },
];

export const getShowcaseButtonClassName = (variant: ShowcaseButtonVariant): string => {
  if (variant === 'dark') {
    return 'bg-slate-950 hover:bg-slate-800 text-white border border-slate-950 shadow-xs';
  }
  if (variant === 'outline') {
    return 'bg-white hover:bg-blue-50 text-[#245BFF] border border-blue-200 shadow-xs';
  }
  return 'bg-[#245BFF] hover:bg-[#1A46D6] text-white border border-[#245BFF] shadow-xs';
};

export const TalkShowcaseOverlayEditorModal: React.FC<TalkShowcaseOverlayEditorModalProps> = ({
  isOpen,
  item,
  onClose,
  onSaved,
  onRequestDelete,
}) => {
  const [showBadge, setShowBadge] = useState(true);
  const [badgeText, setBadgeText] = useState('');
  const [showOverlayText, setShowOverlayText] = useState(true);
  const [eyebrowText, setEyebrowText] = useState('');
  const [title, setTitle] = useState('');
  const [caption, setCaption] = useState('');
  const [actionButtons, setActionButtons] = useState<ShowcaseActionButton[]>([]);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !item) return;
    setErrorMsg(null);
    setShowBadge(item.showBadge !== false);
    setBadgeText(item.badgeText || '');
    setShowOverlayText(item.showOverlayText !== false);
    setEyebrowText(item.eyebrowText || '');
    setTitle(item.title || '');
    setCaption(item.caption || '');
    setActionButtons(
      Array.isArray(item.actionButtons)
        ? item.actionButtons.map((b) => ({ ...b }))
        : []
    );
  }, [isOpen, item]);

  if (!isOpen || !item) return null;

  const isVideo = item.kind === 'video_highlight';
  const resolvedFormat = inferShowcaseContentFormat(item);
  const defaultBadge = getShowcaseContentFormatLabel(resolvedFormat).toUpperCase();
  const defaultEyebrow = [
    getTalkDomainFullLabel(item.domain),
    isVideo ? item.durationLabel : item.eventDateLabel,
    item.speakerName,
  ]
    .filter(Boolean)
    .join(' · ');

  const previewImg = resolveTalkVisualImage(item.imageUrl, item.videoUrl, item.domain);
  const isSyntheticTalkHighlight = item.id.startsWith('talk_hl_');

  const handleAddButton = () => {
    if (actionButtons.length >= 4) return;
    setActionButtons((prev) => [
      ...prev,
      {
        id: `btn_${Date.now()}_${prev.length + 1}`,
        label: prev.length === 0 ? 'Register Now' : 'Learn More',
        actionType: 'open_preview',
        url: '',
        variant: prev.length === 0 ? 'primary' : 'outline',
      },
    ]);
  };

  const handleUpdateButton = (
    idx: number,
    patch: Partial<ShowcaseActionButton>
  ) => {
    setActionButtons((prev) =>
      prev.map((btn, i) => (i === idx ? { ...btn, ...patch } : btn))
    );
  };

  const handleMoveButton = (idx: number, direction: -1 | 1) => {
    const nextIdx = idx + direction;
    if (nextIdx < 0 || nextIdx >= actionButtons.length) return;
    setActionButtons((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, moved);
      return copy;
    });
  };

  const handleRemoveButton = (idx: number) => {
    setActionButtons((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const cleanTitle = title.trim();
    if (!cleanTitle) {
      const msg = 'Headline title is required (toggle "Show Text Footer" off if you want to hide text on the card).';
      setErrorMsg(msg);
      notifyPopupError({
        title: 'Overlay Headline Required',
        where: 'Sportech Podcast Text & Buttons Editor',
        message: msg,
        source: 'TalkShowcaseOverlayEditorModal',
      });
      return;
    }

    for (let i = 0; i < actionButtons.length; i += 1) {
      const btn = actionButtons[i];
      if (!btn.label.trim()) {
        const msg = `Button #${i + 1} needs a button label (or delete that button).`;
        setErrorMsg(msg);
        return;
      }
      if (btn.actionType === 'external_link') {
        const normalized = normalizeExternalStreamUrl(btn.url || '');
        if (!normalized || !/^https?:\/\//i.test(normalized)) {
          const msg = `Button "${btn.label}" uses an external link — please enter a valid https:// URL.`;
          setErrorMsg(msg);
          return;
        }
      }
    }

    setSaving(true);
    try {
      const saved = await sportechTalksService.saveTalkShowcaseItem({
        ...item,
        id: isSyntheticTalkHighlight ? undefined : item.id,
        title: cleanTitle,
        caption: caption.trim() || undefined,
        badgeText: badgeText.trim() || undefined,
        showBadge,
        eyebrowText: eyebrowText.trim() || undefined,
        showOverlayText,
        actionButtons: actionButtons.map((b) => ({
          ...b,
          label: b.label.trim().slice(0, 40),
          url:
            b.actionType === 'external_link' && b.url?.trim()
              ? normalizeExternalStreamUrl(b.url.trim())
              : undefined,
        })),
      });
      onSaved?.(saved);
      onClose();
    } catch (err) {
      const readable = getReadableErrorMessage(err, 'Unable to update text and buttons for this image.');
      setErrorMsg(readable);
      notifyPopupError({
        title: 'Save Overlay Failed',
        where: 'Sportech Podcast Text & Buttons Editor',
        message: readable,
        source: 'TalkShowcaseOverlayEditorModal',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[98] flex items-center justify-center p-3 sm:p-5 bg-slate-950/75 backdrop-blur-xs overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Edit text and buttons on uploaded image"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-4xl bg-white border border-slate-200 rounded-2xl sm:rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92dvh] text-slate-900"
      >
        {/* Modal Header */}
        <div className="px-5 py-4 bg-slate-950 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Type className="w-5 h-5 text-blue-400 shrink-0" />
            <div className="min-w-0">
              <h3 className="text-base font-bold min-w-0 wrap-break-word text-white">
                Edit Text &amp; Buttons on Uploaded Media
              </h3>
              <p className="text-[11px] text-slate-400 min-w-0 wrap-break-word">
                Add, update, hide, or delete badges, captions, and interactive action buttons
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close editor"
            className="p-1.5 rounded-xl text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form noValidate onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
          {errorMsg && (
            <PopupMessageNotice
              variant="error"
              title="Check Text & Button Settings"
              message={errorMsg}
              onDismiss={() => setErrorMsg(null)}
            />
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Left Live Preview Card */}
            <div className="lg:col-span-5 space-y-2 lg:sticky lg:top-0">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Live Carousel Card Preview
              </div>
              <div className="p-[3px] rounded-[22px] bg-linear-to-br from-[#245BFF] via-white to-[#00A3FF] shadow-md">
                <div className="rounded-[19px] bg-white overflow-hidden flex flex-col min-h-[290px]">
                  <div className="relative flex-1 min-h-[180px] bg-slate-900 flex items-center justify-center overflow-hidden">
                    {previewImg ? (
                      <img
                        src={previewImg}
                        alt={title || 'Preview'}
                        referrerPolicy="no-referrer"
                        className={`w-full h-48 ${
                          isVideo && item.aspectOrientation === 'landscape'
                            ? 'object-cover'
                            : 'object-contain px-3 pt-10 pb-2'
                        }`}
                      />
                    ) : (
                      <ImageIcon className="w-8 h-8 text-slate-500" />
                    )}
                    {showBadge && (
                      <div className="absolute top-2.5 left-2.5">
                        <span className="px-2.5 py-1 rounded-lg bg-white/95 text-slate-900 text-[10px] font-bold uppercase tracking-wider inline-flex items-center gap-1.5 border border-blue-200/80 shadow-xs">
                          {isVideo ? (
                            <Film className="w-3 h-3 text-[#245BFF]" />
                          ) : (
                            <ImageIcon className="w-3 h-3 text-[#245BFF]" />
                          )}
                          <span>{badgeText.trim() || defaultBadge}</span>
                        </span>
                      </div>
                    )}
                  </div>

                  {(showOverlayText || actionButtons.length > 0) && (
                    <div className="bg-white border-t border-blue-100 px-3.5 py-3 space-y-2">
                      {showOverlayText && (
                        <div className="space-y-0.5">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-[#245BFF] min-w-0 wrap-break-word">
                            {eyebrowText.trim() || defaultEyebrow}
                          </div>
                          <div className="text-sm font-extrabold text-slate-950 wrap-break-word">
                            {title.trim() || 'Untitled Talk'}
                          </div>
                          {caption.trim() && (
                            <ReadMore lines={2} className="text-[11px] text-slate-600">{caption.trim()}</ReadMore>
                          )}
                        </div>
                      )}

                      {actionButtons.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          {actionButtons.map((btn) => (
                            <span
                              key={btn.id}
                              className={`px-2.5 py-1 rounded-lg text-[10px] font-bold inline-flex items-center gap-1 ${getShowcaseButtonClassName(
                                btn.variant
                              )}`}
                            >
                              <span>{btn.label || 'Button'}</span>
                              {btn.actionType === 'external_link' && (
                                <ExternalLink className="w-2.5 h-2.5" />
                              )}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                Tip: Turn off Top Badge or Text Footer if your uploaded flyer already contains designed text.
              </p>
            </div>

            {/* Right CRUD Controls */}
            <div className="lg:col-span-7 space-y-4">
              {/* 1. Badge Text CRUD */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-bold text-slate-900 flex items-center gap-1.5">
                    <Tag className="w-4 h-4 text-[#245BFF]" />
                    <span>1. Top-Left Image Badge</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowBadge((v) => !v)}
                    className={`px-2.5 py-1 rounded-lg font-semibold inline-flex items-center gap-1.5 cursor-pointer border ${
                      showBadge
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-slate-200 text-slate-700 border-slate-300'
                    }`}
                  >
                    {showBadge ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    <span>{showBadge ? 'Visible' : 'Hidden'}</span>
                  </button>
                </div>

                {showBadge && (
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={badgeText}
                      onChange={(e) => setBadgeText(e.target.value)}
                      maxLength={60}
                      placeholder={`Custom badge text (default: ${defaultBadge})`}
                      className="flex-1 px-3 py-2 rounded-xl bg-white border border-slate-300 text-slate-900"
                    />
                    {badgeText && (
                      <button
                        type="button"
                        onClick={() => setBadgeText('')}
                        title="Reset to default badge"
                        className="px-2.5 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 font-semibold cursor-pointer inline-flex items-center gap-1"
                      >
                        <Eraser className="w-3.5 h-3.5" />
                        <span>Reset</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* 2. Overlay / Footer Text CRUD */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-bold text-slate-900 flex items-center gap-1.5">
                    <Type className="w-4 h-4 text-[#245BFF]" />
                    <span>2. Text Overlay / Footer Copy</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowOverlayText((v) => !v)}
                    className={`px-2.5 py-1 rounded-lg font-semibold inline-flex items-center gap-1.5 cursor-pointer border ${
                      showOverlayText
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-slate-200 text-slate-700 border-slate-300'
                    }`}
                  >
                    {showOverlayText ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    <span>{showOverlayText ? 'Visible on Card' : 'Hidden (Image Only)'}</span>
                  </button>
                </div>

                <div className="space-y-2.5">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="font-semibold text-slate-700">
                        Top Eyebrow Line (e.g. Track · Date · Speaker)
                      </label>
                      {eyebrowText && (
                        <button
                          type="button"
                          onClick={() => setEyebrowText('')}
                          className="text-[11px] text-slate-500 hover:text-red-600 cursor-pointer"
                        >
                          Clear custom eyebrow
                        </button>
                      )}
                    </div>
                    <input
                      type="text"
                      value={eyebrowText}
                      onChange={(e) => setEyebrowText(e.target.value)}
                      maxLength={140}
                      placeholder={defaultEyebrow || 'e.g. TECHNOLOGY & ENGINEERING · SAT 7 DEC'}
                      className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 text-slate-900"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Main Headline *
                    </label>
                    <input
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      maxLength={200}
                      placeholder="Headline shown on image card"
                      className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 text-slate-900 font-semibold"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="font-semibold text-slate-700">
                        Subtext / Caption
                      </label>
                      {caption && (
                        <button
                          type="button"
                          onClick={() => setCaption('')}
                          className="text-[11px] text-red-600 hover:underline cursor-pointer"
                        >
                          Delete caption
                        </button>
                      )}
                    </div>
                    <textarea
                      rows={2}
                      value={caption}
                      onChange={(e) => setCaption(e.target.value)}
                      maxLength={1000}
                      placeholder="Optional supporting copy beneath the headline..."
                      className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 text-slate-900 resize-none"
                    />
                  </div>
                </div>
              </div>

              {/* 3. Action Buttons CRUD */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="font-bold text-slate-900 flex items-center gap-1.5">
                    <MousePointerClick className="w-4 h-4 text-[#245BFF]" />
                    <span>3. Buttons on Image ({actionButtons.length}/4)</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddButton}
                    disabled={actionButtons.length >= 4}
                    className="px-3 py-1.5 rounded-xl bg-[#245BFF] hover:bg-[#1A46D6] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Button</span>
                  </button>
                </div>

                {actionButtons.length === 0 ? (
                  <div className="p-3 rounded-xl bg-white border border-dashed border-slate-300 text-center text-slate-500">
                    No buttons on this image yet. Click <strong>Add Button</strong> to attach Register, Watch, or custom link buttons.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {actionButtons.map((btn, idx) => (
                      <div
                        key={btn.id}
                        className="p-3 rounded-xl bg-white border border-slate-200 space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-slate-700">Button #{idx + 1}</span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleMoveButton(idx, -1)}
                              disabled={idx === 0}
                              title="Move up"
                              className="p-1 rounded-lg hover:bg-slate-100 text-slate-600 disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMoveButton(idx, 1)}
                              disabled={idx === actionButtons.length - 1}
                              title="Move down"
                              className="p-1 rounded-lg hover:bg-slate-100 text-slate-600 disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveButton(idx)}
                              title="Delete button"
                              className="p-1 rounded-lg hover:bg-red-50 text-red-600 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                              Button Label *
                            </label>
                            <input
                              type="text"
                              value={btn.label}
                              onChange={(e) => handleUpdateButton(idx, { label: e.target.value })}
                              maxLength={40}
                              placeholder="e.g. Register Now"
                              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-slate-900 font-semibold"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                              Button Style
                            </label>
                            <select
                              value={btn.variant}
                              onChange={(e) =>
                                handleUpdateButton(idx, {
                                  variant: e.target.value as ShowcaseButtonVariant,
                                })
                              }
                              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-slate-900"
                            >
                              {BUTTON_VARIANT_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <div className={btn.actionType === 'external_link' ? '' : 'sm:col-span-2'}>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                              Click Action
                            </label>
                            <select
                              value={btn.actionType}
                              onChange={(e) =>
                                handleUpdateButton(idx, {
                                  actionType: e.target.value as ShowcaseButtonActionType,
                                })
                              }
                              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-slate-900"
                            >
                              {BUTTON_ACTION_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          </div>

                          {btn.actionType === 'external_link' && (
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                Target URL *
                              </label>
                              <input
                                type="url"
                                value={btn.url || ''}
                                onChange={(e) => handleUpdateButton(idx, { url: e.target.value })}
                                maxLength={500}
                                placeholder="https://..."
                                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-slate-900"
                              />
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Modal Footer Actions */}
          <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div>
              {onRequestDelete && !isSyntheticTalkHighlight && (
                <button
                  type="button"
                  onClick={() => onRequestDelete(item)}
                  className="px-3.5 py-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Uploaded Item</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-xl bg-[#245BFF] hover:bg-[#1A46D6] text-white font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{saving ? 'Saving...' : 'Save Text & Buttons'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
