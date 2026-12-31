import React, { useEffect, useMemo, useState } from 'react';
import { ReadMore } from '../common/ReadMore';
import {
  ArrowLeftRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Layers,
  Plus,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  InnovationsServiceCarouselGroup,
  ServiceCarouselCardAction,
  ServiceCarouselCardItem,
  ServiceCarouselDirection,
  SportechInnovationsPageContent,
} from '../../types';
import { educationService } from '../../services/educationService';
import {
  DEFAULT_INNOVATIONS_PAGE_CONTENT,
  getCachedSiteContent,
  mergeInnovationsContent,
  resolveInnovationsImage,
  sanitizeServiceCarousels,
  subscribeToSiteContentChanges,
} from '../../utils/siteContent';
import { readAndCompressImage } from '../../utils/fileUpload';
import { getReadableErrorMessage } from '../../firebase/errors';
import { ConfirmDialogModal } from '../ConfirmDialogModal';
import { dispatchRuntimeNotice } from '../../utils/safeHelpers';

interface ServiceCarouselsAdminTabProps {
  adminUid?: string;
  initialGroupId?: string | null;
  onPreviewInnovations?: () => void;
}

const CONTAINER_THEME_OPTIONS: { value: string; label: string; previewClass: string }[] = [
  { value: 'bg-blue-600', label: 'Sportech Blue (Education Standard)', previewClass: 'bg-blue-600' },
  { value: 'bg-indigo-600', label: 'Studio Indigo (Podcast Standard)', previewClass: 'bg-indigo-600' },
  { value: 'bg-slate-900', label: 'Executive Navy', previewClass: 'bg-slate-900' },
  { value: 'bg-emerald-700', label: 'Pitch Emerald', previewClass: 'bg-emerald-700' },
  { value: 'bg-teal-700', label: 'Academy Teal', previewClass: 'bg-teal-700' },
  { value: 'bg-rose-700', label: 'Innovations Crimson', previewClass: 'bg-rose-700' },
  { value: 'bg-amber-700', label: 'Championship Amber', previewClass: 'bg-amber-700' },
];

const EMPTY_GROUP_FORM: Omit<InnovationsServiceCarouselGroup, 'cards'> = {
  id: '',
  serviceKey: '',
  title: '',
  subtitle: '',
  badgeText: '',
  ctaLabel: '',
  ctaAction: 'enter_education',
  targetUrl: '',
  direction: 'rtl',
  containerBgClass: 'bg-blue-600',
  sortOrder: 10,
  isActive: true,
};

const EMPTY_CARD_FORM: ServiceCarouselCardItem = {
  id: '',
  title: '',
  badgeText: '',
  metaText: '',
  description: '',
  imageUrl: '',
  ctaLabel: '',
  actionType: 'enter_education',
  targetUrl: '',
  sortOrder: 10,
  isActive: true,
};

export const ServiceCarouselsAdminTab: React.FC<ServiceCarouselsAdminTabProps> = ({
  adminUid,
  initialGroupId,
  onPreviewInnovations,
}) => {
  const [pageContent, setPageContent] = useState<SportechInnovationsPageContent>(() =>
    getCachedSiteContent().innovations || DEFAULT_INNOVATIONS_PAGE_CONTENT
  );
  const [selectedGroupId, setSelectedGroupId] = useState<string>(() => {
    const initial =
      initialGroupId ||
      getCachedSiteContent().innovations?.serviceCarousels?.[0]?.id ||
      '';
    return initial;
  });

  const [groupModalMode, setGroupModalMode] = useState<'none' | 'create' | 'edit'>('none');
  const [groupForm, setGroupForm] = useState<Omit<InnovationsServiceCarouselGroup, 'cards'>>(EMPTY_GROUP_FORM);

  const [cardForm, setCardForm] = useState<ServiceCarouselCardItem>(EMPTY_CARD_FORM);
  const [editingCardId, setEditingCardId] = useState<string | null>(null);
  const [uploadingCardImg, setUploadingCardImg] = useState(false);

  const [saving, setSaving] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    onConfirm: () => Promise<void>;
  } | null>(null);
  const [confirmLoading, setConfirmLoading] = useState(false);

  useEffect(() => {
    let mounted = true;
    void educationService.getSitePageContent('innovations').then((res) => {
      if (!mounted) return;
      const merged = mergeInnovationsContent(res);
      setPageContent(merged);
      setSelectedGroupId((prev) => {
        if (initialGroupId && merged.serviceCarousels?.some((g) => g.id === initialGroupId)) {
          return initialGroupId;
        }
        if (prev && merged.serviceCarousels?.some((g) => g.id === prev)) return prev;
        return merged.serviceCarousels?.[0]?.id || '';
      });
    });

    const unsub = subscribeToSiteContentChanges((map) => {
      if (!mounted || !map.innovations) return;
      const merged = mergeInnovationsContent(map.innovations);
      setPageContent(merged);
    });

    return () => {
      mounted = false;
      unsub();
    };
  }, [initialGroupId]);

  const carousels = useMemo(
    () => sanitizeServiceCarousels(pageContent.serviceCarousels),
    [pageContent.serviceCarousels]
  );

  const selectedGroup = useMemo(
    () => carousels.find((g) => g.id === selectedGroupId) || carousels[0] || null,
    [carousels, selectedGroupId]
  );

  const showNotice = (msg: string) => {
    setSuccessMsg(msg);
    setTimeout(() => setSuccessMsg(null), 5000);
  };

  const reportErr = (err: unknown, fallback: string) => {
    dispatchRuntimeNotice({
      severity: 'error',
      title: 'Service Carousels CMS Error',
      message: getReadableErrorMessage(err, fallback),
      userTaskPrompt: 'Ensure your Administrator role is active and uploaded images are compact, then try again.',
      source: 'ServiceCarouselsAdminTab',
      dedupeKey: 'service-carousels-admin-error',
    });
  };

  const persistCarousels = async (
    nextGroups: InnovationsServiceCarouselGroup[],
    notice: string
  ) => {
    setSaving(true);
    try {
      const sanitized = sanitizeServiceCarousels(nextGroups);
      const nextContent: SportechInnovationsPageContent = {
        ...pageContent,
        serviceCarousels: sanitized,
      };
      if (JSON.stringify(nextContent).length > 880000) {
        throw new Error('Total page content + uploaded images exceeds the size limit. Please use smaller images or presets.');
      }
      await educationService.saveSitePageContent('innovations', nextContent, adminUid);
      setPageContent(nextContent);
      showNotice(notice);
    } catch (err) {
      reportErr(err, 'Could not save service carousels.');
    } finally {
      setSaving(false);
    }
  };

  // ==================== SERVICE CAROUSEL GROUP CRUD ====================
  const openCreateGroup = () => {
    setGroupForm({
      ...EMPTY_GROUP_FORM,
      id: `srv-carousel-${Date.now().toString(36)}`,
      sortOrder: carousels.length + 1,
    });
    setGroupModalMode('create');
  };

  const openEditGroup = (group: InnovationsServiceCarouselGroup) => {
    setGroupForm({
      id: group.id,
      serviceKey: group.serviceKey,
      title: group.title,
      subtitle: group.subtitle,
      badgeText: group.badgeText,
      ctaLabel: group.ctaLabel,
      ctaAction: group.ctaAction,
      targetUrl: group.targetUrl || '',
      direction: group.direction,
      containerBgClass: group.containerBgClass,
      sortOrder: group.sortOrder,
      isActive: group.isActive,
    });
    setGroupModalMode('edit');
  };

  const handleSaveGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!groupForm.title.trim()) return;

    const cleanKey = (groupForm.serviceKey || groupForm.title)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-');

    if (groupModalMode === 'create') {
      const newGroup: InnovationsServiceCarouselGroup = {
        ...groupForm,
        id: groupForm.id || `srv-carousel-${Date.now().toString(36)}`,
        serviceKey: cleanKey,
        cards: [],
      };
      const nextList = [...carousels, newGroup];
      await persistCarousels(nextList, `Created "${newGroup.title}" service carousel.`);
      setSelectedGroupId(newGroup.id);
    } else if (groupModalMode === 'edit') {
      const nextList = carousels.map((g) =>
        g.id === groupForm.id
          ? {
              ...g,
              ...groupForm,
              serviceKey: cleanKey || g.serviceKey,
            }
          : g
      );
      await persistCarousels(nextList, `Updated "${groupForm.title}" carousel settings.`);
    }
    setGroupModalMode('none');
  };

  const handleToggleGroupActive = async (group: InnovationsServiceCarouselGroup) => {
    const nextList = carousels.map((g) =>
      g.id === group.id ? { ...g, isActive: !g.isActive } : g
    );
    await persistCarousels(
      nextList,
      `"${group.title}" carousel is now ${!group.isActive ? 'visible' : 'hidden'} on Our Services.`
    );
  };

  const handleMoveGroup = async (idx: number, delta: -1 | 1) => {
    const targetIdx = idx + delta;
    if (targetIdx < 0 || targetIdx >= carousels.length) return;
    const copy = [...carousels];
    const [moved] = copy.splice(idx, 1);
    copy.splice(targetIdx, 0, moved);
    const reordered = copy.map((g, i) => ({ ...g, sortOrder: i + 1 }));
    await persistCarousels(reordered, 'Updated Our Services carousel order.');
  };

  const handleDeleteGroup = (group: InnovationsServiceCarouselGroup) => {
    setConfirmAction({
      title: `Delete "${group.title}" Carousel?`,
      message: `This will permanently delete the "${group.title}" service carousel and all ${group.cards.length} highlight card(s) inside it.`,
      confirmLabel: 'Delete Carousel',
      onConfirm: async () => {
        const nextList = carousels.filter((g) => g.id !== group.id);
        await persistCarousels(nextList, `Deleted "${group.title}" carousel.`);
        setSelectedGroupId(nextList[0]?.id || '');
      },
    });
  };

  // ==================== SERVICE CARD CRUD ====================
  const handleStartEditCard = (card: ServiceCarouselCardItem) => {
    setEditingCardId(card.id);
    setCardForm({ ...card });
  };

  const handleResetCardForm = () => {
    setEditingCardId(null);
    setCardForm({
      ...EMPTY_CARD_FORM,
      actionType: selectedGroup?.ctaAction || 'enter_education',
      sortOrder: (selectedGroup?.cards.length || 0) + 1,
    });
  };

  const handleUploadCardImage = async (file?: File | null) => {
    if (!file) return;
    setUploadingCardImg(true);
    try {
      const uploaded = await readAndCompressImage(file, 640, 0.72);
      setCardForm((prev) => ({ ...prev, imageUrl: uploaded.dataUrl }));
    } catch (err) {
      reportErr(err, 'Could not upload highlight card image.');
    } finally {
      setUploadingCardImg(false);
    }
  };

  const handleSaveCard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGroup || !cardForm.title.trim()) return;

    const cardId = editingCardId || `svc-card-${Date.now().toString(36)}`;
    const nextCard: ServiceCarouselCardItem = {
      ...cardForm,
      id: cardId,
      title: cardForm.title.trim(),
      badgeText: (cardForm.badgeText || 'HIGHLIGHT').trim(),
      metaText: (cardForm.metaText || '').trim(),
      description: (cardForm.description || '').trim(),
      ctaLabel: (cardForm.ctaLabel || selectedGroup.ctaLabel || 'Explore').trim(),
      sortOrder:
        typeof cardForm.sortOrder === 'number'
          ? cardForm.sortOrder
          : selectedGroup.cards.length + 1,
    };

    const nextGroups = carousels.map((g) => {
      if (g.id !== selectedGroup.id) return g;
      const existingIdx = g.cards.findIndex((c) => c.id === cardId);
      const nextCards =
        existingIdx >= 0
          ? g.cards.map((c) => (c.id === cardId ? nextCard : c))
          : [...g.cards, nextCard];
      return { ...g, cards: nextCards };
    });

    await persistCarousels(
      nextGroups,
      editingCardId
        ? `Updated "${nextCard.title}" inside ${selectedGroup.title}.`
        : `Added "${nextCard.title}" to ${selectedGroup.title}.`
    );
    handleResetCardForm();
  };

  const handleToggleCardActive = async (card: ServiceCarouselCardItem) => {
    if (!selectedGroup) return;
    const nextGroups = carousels.map((g) =>
      g.id === selectedGroup.id
        ? {
            ...g,
            cards: g.cards.map((c) =>
              c.id === card.id ? { ...c, isActive: !c.isActive } : c
            ),
          }
        : g
    );
    await persistCarousels(
      nextGroups,
      `"${card.title}" is now ${!card.isActive ? 'visible' : 'hidden'}.`
    );
  };

  const handleMoveCard = async (idx: number, delta: -1 | 1) => {
    if (!selectedGroup) return;
    const sorted = [...selectedGroup.cards].sort(
      (a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999)
    );
    const targetIdx = idx + delta;
    if (targetIdx < 0 || targetIdx >= sorted.length) return;
    const [moved] = sorted.splice(idx, 1);
    sorted.splice(targetIdx, 0, moved);
    const reorderedCards = sorted.map((c, i) => ({ ...c, sortOrder: i + 1 }));
    const nextGroups = carousels.map((g) =>
      g.id === selectedGroup.id ? { ...g, cards: reorderedCards } : g
    );
    await persistCarousels(nextGroups, `Updated card order in ${selectedGroup.title}.`);
  };

  const handleDeleteCard = (card: ServiceCarouselCardItem) => {
    if (!selectedGroup) return;
    setConfirmAction({
      title: `Delete "${card.title}"?`,
      message: `Remove "${card.title}" from the ${selectedGroup.title} service carousel?`,
      confirmLabel: 'Delete Card',
      onConfirm: async () => {
        const nextGroups = carousels.map((g) =>
          g.id === selectedGroup.id
            ? { ...g, cards: g.cards.filter((c) => c.id !== card.id) }
            : g
        );
        await persistCarousels(
          nextGroups,
          `Removed "${card.title}" from ${selectedGroup.title}.`
        );
        if (editingCardId === card.id) {
          handleResetCardForm();
        }
      },
    });
  };

  const inputClass =
    'w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600';
  const labelClass = 'block text-[11px] font-bold text-slate-700 mb-1';

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="p-5 sm:p-6 rounded-2xl bg-gradient-to-r from-blue-600 via-blue-700 to-indigo-700 text-white flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-md">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-sm bg-white/15 border border-white/30 text-[10px] font-extrabold uppercase tracking-[0.16em]">
              OUR SERVICES CAROUSELS CRUD
            </span>
            <span className="text-xs text-blue-100 font-semibold">
              Synced to Sportech Innovations
            </span>
          </div>
          <h2 className="text-lg sm:text-xl font-bold mt-2 text-white">
            Manage Service Highlight Carousels &amp; Detail Cards
          </h2>
          <p className="text-xs text-blue-100 mt-1 max-w-2xl">
            Add, edit, reorder, or remove carousels and their highlight cards for Sportech Education (Right to Left), Sportech Podcast (Left to Right), and any additional service.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onPreviewInnovations && (
            <button
              type="button"
              onClick={onPreviewInnovations}
              className="px-4 py-2 rounded-xl bg-white hover:bg-blue-50 text-blue-700 text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>View Our Services</span>
            </button>
          )}
        </div>
      </div>

      {successMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Service Carousel Groups Row */}
      <div className="p-5 rounded-2xl bg-white border border-slate-200 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Service Carousels ({carousels.length})
            </h3>
            <p className="text-[11px] text-slate-500">
              Click a service carousel below to manage the highlight cards entailed inside that service.
            </p>
          </div>
          <button
            type="button"
            onClick={openCreateGroup}
            className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Service Carousel</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {carousels.map((group, idx) => {
            const active = selectedGroup?.id === group.id;
            return (
              <div
                key={group.id}
                onClick={() => {
                  setSelectedGroupId(group.id);
                  setEditingCardId(null);
                  setCardForm({
                    ...EMPTY_CARD_FORM,
                    actionType: group.ctaAction || 'enter_education',
                    sortOrder: group.cards.length + 1,
                  });
                }}
                className={`p-4 rounded-xl border transition-all cursor-pointer space-y-2.5 ${
                  active
                    ? 'border-blue-600 bg-blue-50/70 ring-2 ring-blue-100'
                    : 'border-slate-200 bg-slate-50/70 hover:border-blue-300'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className={`inline-block w-3 h-3 rounded-full shrink-0 ${
                          group.containerBgClass || 'bg-blue-600'
                        }`}
                      />
                      <span className="text-sm font-extrabold text-slate-900 min-w-0 wrap-break-word">
                        {group.title}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                      <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-bold text-slate-700">
                        {group.direction === 'ltr' ? 'Left → Right (LTR)' : 'Right → Left (RTL)'}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-bold text-slate-700">
                        {group.cards.filter((c) => c.isActive !== false).length}/{group.cards.length} Cards
                      </span>
                      {group.isActive === false && (
                        <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                          Hidden
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {group.subtitle && (
                  <ReadMore lines={2} className="text-[11px] text-slate-600">{group.subtitle}</ReadMore>
                )}

                <div
                  className="flex items-center justify-between pt-2 border-t border-slate-200/80 gap-1"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={idx === 0 || saving}
                      onClick={() => void handleMoveGroup(idx, -1)}
                      className="p-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-600 disabled:opacity-35 cursor-pointer"
                      title="Move up"
                    >
                      <ChevronUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === carousels.length - 1 || saving}
                      onClick={() => void handleMoveGroup(idx, 1)}
                      className="p-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-600 disabled:opacity-35 cursor-pointer"
                      title="Move down"
                    >
                      <ChevronDown className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleToggleGroupActive(group)}
                      className="p-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 cursor-pointer"
                      title={group.isActive === false ? 'Show carousel' : 'Hide carousel'}
                    >
                      {group.isActive === false ? (
                        <EyeOff className="w-3.5 h-3.5 text-amber-600" />
                      ) : (
                        <Eye className="w-3.5 h-3.5 text-emerald-600" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditGroup(group)}
                      className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-blue-500 text-slate-700 hover:text-blue-700 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Edit3 className="w-3 h-3" />
                      <span>Settings</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteGroup(group)}
                      className="p-1.5 rounded-lg bg-white border border-slate-200 hover:border-red-400 text-red-600 cursor-pointer"
                      title="Delete carousel"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Group Create/Edit Inline Panel */}
      {groupModalMode !== 'none' && (
        <form
          onSubmit={(e) => void handleSaveGroup(e)}
          className="p-5 rounded-2xl bg-slate-50 border-2 border-blue-200 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-blue-200/70 pb-3">
            <h3 className="text-sm font-bold text-slate-900">
              {groupModalMode === 'create'
                ? 'Add New Service Carousel'
                : `Edit "${groupForm.title}" Carousel Settings`}
            </h3>
            <button
              type="button"
              onClick={() => setGroupModalMode('none')}
              className="text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div>
              <label className={labelClass}>Service Carousel Title *</label>
              <input
                type="text"
                required
                placeholder="e.g. Sportech Education"
                value={groupForm.title}
                onChange={(e) => setGroupForm((p) => ({ ...p, title: e.target.value }))}
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>Glide Direction *</label>
              <select
                value={groupForm.direction}
                onChange={(e) =>
                  setGroupForm((p) => ({
                    ...p,
                    direction: e.target.value as ServiceCarouselDirection,
                  }))
                }
                className={inputClass}
              >
                <option value="rtl">Right to Left (Sportech Education style)</option>
                <option value="ltr">Left to Right (Sportech Podcast style)</option>
              </select>
            </div>

            <div>
              <label className={labelClass}>Carousel Color Banner</label>
              <select
                value={groupForm.containerBgClass}
                onChange={(e) =>
                  setGroupForm((p) => ({ ...p, containerBgClass: e.target.value }))
                }
                className={inputClass}
              >
                {CONTAINER_THEME_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className={labelClass}>Concise 1-Line Subtitle</label>
              <input
                type="text"
                placeholder="Concise summary of what this service offers"
                value={groupForm.subtitle}
                onChange={(e) => setGroupForm((p) => ({ ...p, subtitle: e.target.value }))}
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>Primary Action Button Label</label>
              <input
                type="text"
                placeholder="Open Sportech Education"
                value={groupForm.ctaLabel}
                onChange={(e) => setGroupForm((p) => ({ ...p, ctaLabel: e.target.value }))}
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>Primary Action Target</label>
              <select
                value={groupForm.ctaAction}
                onChange={(e) =>
                  setGroupForm((p) => ({
                    ...p,
                    ctaAction: e.target.value as ServiceCarouselCardAction,
                  }))
                }
                className={inputClass}
              >
                <option value="enter_education">Open Sportech Education</option>
                <option value="enter_podcast">Open Sportech Podcast</option>
                <option value="enter_shop">Open Sportech Shop</option>
                <option value="open_chooser">Open Get Started Chooser</option>
                <option value="enquiry">Open Enquiry Form</option>
                <option value="external_url">External URL</option>
              </select>
            </div>

            {groupForm.ctaAction === 'external_url' && (
              <div>
                <label className={labelClass}>External URL</label>
                <input
                  type="url"
                  placeholder="https://..."
                  value={groupForm.targetUrl || ''}
                  onChange={(e) =>
                    setGroupForm((p) => ({ ...p, targetUrl: e.target.value }))
                  }
                  className={inputClass}
                />
              </div>
            )}

            <div className="flex items-end pb-2">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={groupForm.isActive !== false}
                  onChange={(e) =>
                    setGroupForm((p) => ({ ...p, isActive: e.target.checked }))
                  }
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                <span>Visible on Our Services</span>
              </label>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-blue-200/70">
            <button
              type="button"
              onClick={() => setGroupModalMode('none')}
              className="px-4 py-2 rounded-xl bg-white border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Saving...' : 'Save Carousel Settings'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Selected Service Highlight Cards CRUD */}
      {selectedGroup && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Card Add/Edit Form */}
          <form
            onSubmit={(e) => void handleSaveCard(e)}
            className="lg:col-span-5 p-5 rounded-2xl bg-white border border-slate-200 space-y-3.5"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {editingCardId
                    ? `Edit Highlight Card`
                    : `Add Highlight to ${selectedGroup.title}`}
                </h3>
                <p className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                  <ArrowLeftRight className="w-3 h-3 text-blue-600" />
                  <span>
                    Scrolls{' '}
                    {selectedGroup.direction === 'ltr' ? 'Left to Right' : 'Right to Left'}
                  </span>
                </p>
              </div>
              {editingCardId && (
                <button
                  type="button"
                  onClick={handleResetCardForm}
                  className="text-xs font-bold text-blue-600 hover:underline cursor-pointer"
                >
                  + New Card
                </button>
              )}
            </div>

            <div>
              <label className={labelClass}>Card Title *</label>
              <input
                type="text"
                required
                placeholder="e.g. Sportech Code Academy"
                value={cardForm.title}
                onChange={(e) => setCardForm((p) => ({ ...p, title: e.target.value }))}
                className={inputClass}
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className={labelClass}>Corner Badge</label>
                <input
                  type="text"
                  placeholder="e.g. CODE ACADEMY"
                  value={cardForm.badgeText}
                  onChange={(e) =>
                    setCardForm((p) => ({ ...p, badgeText: e.target.value }))
                  }
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Short Meta Tag</label>
                <input
                  type="text"
                  placeholder="e.g. Track Meta"
                  value={cardForm.metaText}
                  onChange={(e) =>
                    setCardForm((p) => ({ ...p, metaText: e.target.value }))
                  }
                  className={inputClass}
                />
              </div>
            </div>

            <div>
              <label className={labelClass}>To-the-Point Description</label>
              <textarea
                rows={2}
                placeholder="Concise summary bringing out what this part of the service entails."
                value={cardForm.description}
                onChange={(e) =>
                  setCardForm((p) => ({ ...p, description: e.target.value }))
                }
                className={`${inputClass} resize-none`}
              />
            </div>

            {/* Card Image Upload */}
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
              <label className={labelClass}>Card Image</label>
              <div className="flex items-center gap-2.5">
                {resolveInnovationsImage(cardForm.imageUrl, 'education') ? (
                  <img
                    src={resolveInnovationsImage(cardForm.imageUrl, 'education')}
                    alt={cardForm.title || 'Card preview'}
                    className="w-20 h-14 rounded-lg object-cover border border-slate-200 shrink-0 bg-white"
                  />
                ) : (
                  <div className="w-20 h-14 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0">
                    <ImageIcon className="w-4 h-4 text-slate-400" />
                  </div>
                )}
                <div className="flex-1 space-y-1.5 min-w-0">
                  <input
                    type="url"
                    placeholder="Paste image URL or upload custom photo"
                    value={(cardForm.imageUrl || '').startsWith('__DEFAULT_') ? '' : cardForm.imageUrl || ''}
                    onChange={(e) => setCardForm((p) => ({ ...p, imageUrl: e.target.value }))}
                    className={inputClass}
                  />
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-[11px] font-semibold text-slate-700 cursor-pointer">
                    <Upload className="w-3 h-3" />
                    <span>{uploadingCardImg ? 'Uploading...' : 'Upload Custom Photo'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => void handleUploadCardImage(e.target.files?.[0])}
                    />
                  </label>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className={labelClass}>Bottom Link Label</label>
                <input
                  type="text"
                  placeholder="Explore Track"
                  value={cardForm.ctaLabel}
                  onChange={(e) =>
                    setCardForm((p) => ({ ...p, ctaLabel: e.target.value }))
                  }
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Card Click Action</label>
                <select
                  value={cardForm.actionType}
                  onChange={(e) =>
                    setCardForm((p) => ({
                      ...p,
                      actionType: e.target.value as ServiceCarouselCardAction,
                    }))
                  }
                  className={inputClass}
                >
                  <option value="enter_education">Open Sportech Education</option>
                  <option value="enter_podcast">Open Sportech Podcast</option>
                  <option value="enter_shop">Open Sportech Shop</option>
                  <option value="open_chooser">Open Get Started Chooser</option>
                  <option value="enquiry">Open Enquiry Modal</option>
                  <option value="external_url">External URL</option>
                </select>
              </div>
            </div>

            {cardForm.actionType === 'external_url' && (
              <div>
                <label className={labelClass}>External URL</label>
                <input
                  type="url"
                  placeholder="https://..."
                  value={cardForm.targetUrl || ''}
                  onChange={(e) =>
                    setCardForm((p) => ({ ...p, targetUrl: e.target.value }))
                  }
                  className={inputClass}
                />
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5 items-center pt-1">
              <div>
                <label className={labelClass}>Sort Order</label>
                <input
                  type="number"
                  min={1}
                  value={cardForm.sortOrder}
                  onChange={(e) =>
                    setCardForm((p) => ({
                      ...p,
                      sortOrder: Number(e.target.value) || 1,
                    }))
                  }
                  className={inputClass}
                />
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer pt-4">
                <input
                  type="checkbox"
                  checked={cardForm.isActive !== false}
                  onChange={(e) =>
                    setCardForm((p) => ({ ...p, isActive: e.target.checked }))
                  }
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                <span>Visible Card</span>
              </label>
            </div>

            <div className="pt-2 flex justify-end gap-2 border-t border-slate-100">
              {editingCardId && (
                <button
                  type="button"
                  onClick={handleResetCardForm}
                  className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Cancel Edit
                </button>
              )}
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? 'Saving...' : editingCardId ? 'Update Card' : 'Add Highlight Card'}</span>
              </button>
            </div>
          </form>

          {/* Cards List inside Selected Service Carousel */}
          <div className="lg:col-span-7 p-5 rounded-2xl bg-white border border-slate-200 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {selectedGroup.title} — Cards ({selectedGroup.cards.length})
                </h3>
                <p className="text-[11px] text-slate-500">
                  Cards slide continuously{' '}
                  <strong>
                    {selectedGroup.direction === 'ltr' ? 'Left to Right' : 'Right to Left'}
                  </strong>{' '}
                  without stopping on hover.
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 text-[11px] font-bold">
                Theme: {selectedGroup.containerBgClass}
              </span>
            </div>

            {selectedGroup.cards.length === 0 ? (
              <div className="p-8 text-center rounded-xl bg-slate-50 border border-dashed border-slate-300 space-y-2">
                <Layers className="w-7 h-7 text-slate-400 mx-auto" />
                <p className="text-xs font-semibold text-slate-600">
                  No cards in "{selectedGroup.title}" yet. Add your first highlight card using the form on the left.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {[...selectedGroup.cards]
                  .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999))
                  .map((card, idx, arr) => (
                    <div
                      key={card.id}
                      className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                        editingCardId === card.id
                          ? 'border-blue-500 bg-blue-50/50'
                          : 'border-slate-200 bg-slate-50/60 hover:bg-white'
                      }`}
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        {resolveInnovationsImage(card.imageUrl, 'education') ? (
                          <img
                            src={resolveInnovationsImage(card.imageUrl, 'education')}
                            alt={card.title}
                            className="w-20 h-14 rounded-lg object-cover border border-slate-200 shrink-0 bg-white"
                          />
                        ) : (
                          <div className="w-20 h-14 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0">
                            <ImageIcon className="w-4 h-4 text-slate-400" />
                          </div>
                        )}
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="px-1.5 py-0.5 rounded bg-slate-900 text-white text-[9px] font-bold uppercase tracking-wider">
                              {card.badgeText}
                            </span>
                            {card.metaText && (
                              <span className="text-[10px] font-bold text-blue-600 min-w-0 wrap-break-word">
                                {card.metaText}
                              </span>
                            )}
                            {card.isActive === false && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[9px] font-bold">
                                Hidden
                              </span>
                            )}
                          </div>
                          <h4 className="text-xs sm:text-sm font-bold text-slate-900 min-w-0 wrap-break-word">
                            {card.title}
                          </h4>
                          <ReadMore lines={2} className="text-[11px] text-slate-600">
                            {card.description}
                          </ReadMore>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0 self-end sm:self-center">
                        <button
                          type="button"
                          disabled={idx === 0 || saving}
                          onClick={() => void handleMoveCard(idx, -1)}
                          className="p-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-600 disabled:opacity-35 cursor-pointer"
                          title="Move card earlier"
                        >
                          <ChevronUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === arr.length - 1 || saving}
                          onClick={() => void handleMoveCard(idx, 1)}
                          className="p-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-600 disabled:opacity-35 cursor-pointer"
                          title="Move card later"
                        >
                          <ChevronDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void handleToggleCardActive(card)}
                          className="p-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 cursor-pointer"
                          title={card.isActive === false ? 'Show card' : 'Hide card'}
                        >
                          {card.isActive === false ? (
                            <EyeOff className="w-3.5 h-3.5 text-amber-600" />
                          ) : (
                            <Eye className="w-3.5 h-3.5 text-emerald-600" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleStartEditCard(card)}
                          className="p-1.5 rounded-lg bg-white border border-slate-200 hover:border-blue-500 text-blue-600 cursor-pointer"
                          title="Edit card"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteCard(card)}
                          className="p-1.5 rounded-lg bg-white border border-slate-200 hover:border-red-400 text-red-600 cursor-pointer"
                          title="Delete card"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Confirmation Dialog Modal */}
      {confirmAction && (
        <ConfirmDialogModal
          isOpen={Boolean(confirmAction)}
          title={confirmAction.title}
          message={confirmAction.message}
          confirmLabel={confirmAction.confirmLabel}
          isProcessing={confirmLoading}
          onClose={() => {
            if (!confirmLoading) setConfirmAction(null);
          }}
          onConfirm={async () => {
            setConfirmLoading(true);
            try {
              await confirmAction.onConfirm();
              setConfirmAction(null);
            } finally {
              setConfirmLoading(false);
            }
          }}
        />
      )}
    </div>
  );
};
