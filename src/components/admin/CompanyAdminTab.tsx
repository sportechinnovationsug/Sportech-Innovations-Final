import React, { useEffect, useMemo, useState } from 'react';
import { ReadMore } from '../common/ReadMore';
import {
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FolderOpen,
  Image as ImageIcon,
  Layers,
  Plus,
  Save,
  Search,
  ShieldAlert,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  CompanyCategory,
  CompanyEntry,
  CompanyEntryActionType,
} from '../../types';
import { educationService } from '../../services/educationService';
import { slugifyCompanyText } from '../../utils/companyDefaults';
import {
  resolveInnovationsImage,
} from '../../utils/siteContent';
import { readAndCompressImage } from '../../utils/fileUpload';
import { getReadableErrorMessage } from '../../firebase/errors';
import { dispatchRuntimeNotice } from '../../utils/safeHelpers';
import { ConfirmDialogModal } from '../ConfirmDialogModal';

interface CompanyAdminTabProps {
  isSuperAdmin?: boolean;
  adminUid?: string;
  onPreviewCompanyPage?: () => void;
}

type CompanyAdminSubTab = 'entries' | 'categories';

const ACTION_OPTIONS: { value: CompanyEntryActionType; label: string }[] = [
  { value: 'none', label: 'Detail Modal Only (No External Action)' },
  { value: 'enquiry', label: 'Open Enquiry / Application Form' },
  { value: 'open_newsroom', label: 'Open Sportech Newsroom' },
  { value: 'enter_education', label: 'Open Sportech Education' },
  { value: 'enter_podcast', label: 'Open Sportech Podcast' },
  { value: 'enter_shop', label: 'Open Sportech Shop' },
  { value: 'external_url', label: 'Open External URL' },
];

const makeEmptyEntryForm = (
  categories: CompanyCategory[]
): Omit<CompanyEntry, 'id'> & { id?: string } => {
  const firstCat = categories[0];
  return {
    categoryId: firstCat?.id || '',
    categoryName: firstCat?.name || '',
    categorySlug: firstCat?.slug || '',
    title: '',
    subtitle: '',
    badgeLabel: '',
    metaText: '',
    summary: '',
    body: '',
    highlights: [],
    imageUrl: '',
    contactEmail: '',
    contactPhone: '',
    locationLabel: '',
    ctaLabel: '',
    actionType: 'enquiry',
    actionUrl: '',
    isFeatured: false,
    publicationStatus: 'published',
    sortOrder: 1,
  };
};

const EMPTY_CATEGORY_FORM: Omit<CompanyCategory, 'id' | 'slug'> & {
  id?: string;
  slug?: string;
} = {
  name: '',
  eyebrow: '',
  headline: '',
  description: '',
  sortOrder: 10,
  isActive: true,
};

export const CompanyAdminTab: React.FC<CompanyAdminTabProps> = ({
  isSuperAdmin = false,
  adminUid,
  onPreviewCompanyPage,
}) => {
  const [subTab, setSubTab] = useState<CompanyAdminSubTab>('entries');
  const [categories, setCategories] = useState<CompanyCategory[]>([]);
  const [entries, setEntries] = useState<CompanyEntry[]>([]);

  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [entryForm, setEntryForm] = useState(() => makeEmptyEntryForm([]));
  const [highlightsText, setHighlightsText] = useState('');
  const [savingEntry, setSavingEntry] = useState(false);
  const [uploadingImg, setUploadingImg] = useState(false);

  const [filterCatId, setFilterCatId] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<'all' | 'published' | 'draft'>('all');
  const [searchTerm, setSearchTerm] = useState('');

  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [catForm, setCatForm] = useState(EMPTY_CATEGORY_FORM);
  const [savingCat, setSavingCat] = useState(false);

  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    onConfirm: () => Promise<void>;
  } | null>(null);
  const [confirmLoading, setConfirmLoading] = useState(false);

  useEffect(() => {
    const unsubCats = educationService.subscribeCompanyCategories((list) => {
      setCategories(list);
    });
    const unsubEntries = educationService.subscribeCompanyEntries(isSuperAdmin, (list) => {
      setEntries(list);
    });
    return () => {
      unsubCats();
      unsubEntries();
    };
  }, [isSuperAdmin]);

  const sortedCategories = useMemo(
    () => [...categories].sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999)),
    [categories]
  );

  const sortedEntries = useMemo(
    () => [...entries].sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999)),
    [entries]
  );

  const filteredEntries = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return sortedEntries.filter((e) => {
      if (filterCatId !== 'all' && e.categoryId !== filterCatId) return false;
      if (filterStatus !== 'all' && e.publicationStatus !== filterStatus) return false;
      if (!q) return true;
      return (
        e.title.toLowerCase().includes(q) ||
        (e.subtitle || '').toLowerCase().includes(q) ||
        e.categoryName.toLowerCase().includes(q) ||
        e.summary.toLowerCase().includes(q)
      );
    });
  }, [sortedEntries, filterCatId, filterStatus, searchTerm]);

  const showNotice = (msg: string) => {
    setSuccessMsg(msg);
    setTimeout(() => setSuccessMsg(null), 5000);
  };

  const reportErr = (err: unknown, fallback: string) => {
    dispatchRuntimeNotice({
      severity: 'error',
      title: 'Super Admin Company CMS Error',
      message: getReadableErrorMessage(err, fallback),
      userTaskPrompt: 'Ensure you are signed in with Super User privileges and try again.',
      source: 'CompanyAdminTab',
      dedupeKey: 'company-admin-error',
    });
  };

  if (!isSuperAdmin) {
    return (
      <div className="p-8 rounded-2xl bg-amber-50 border border-amber-200 text-center space-y-3">
        <ShieldAlert className="w-8 h-8 text-amber-600 mx-auto" />
        <h3 className="text-base font-bold text-slate-900">Super User Access Required</h3>
        <p className="text-xs sm:text-sm text-slate-700 max-w-md mx-auto">
          Company Sub-Tabs &amp; Corporate Profile CRUD (About Us, Leadership, Careers, Press, Partners, and Locations) is restricted strictly to the Super User Administrator.
        </p>
      </div>
    );
  }

  // ==================== ENTRIES CRUD ====================
  const resetEntryForm = () => {
    setEditingEntryId(null);
    setEntryForm({
      ...makeEmptyEntryForm(sortedCategories),
      sortOrder: sortedEntries.length + 1,
    });
    setHighlightsText('');
  };

  const startEditEntry = (entry: CompanyEntry) => {
    setEditingEntryId(entry.id);
    setEntryForm({ ...entry });
    setHighlightsText((entry.highlights || []).join('\n'));
    setSubTab('entries');
  };

  const handleDuplicateEntry = (entry: CompanyEntry) => {
    setEditingEntryId(null);
    setEntryForm({
      ...entry,
      id: undefined,
      title: `${entry.title} (Copy)`,
      publicationStatus: 'draft',
      isFeatured: false,
      sortOrder: sortedEntries.length + 1,
    });
    setHighlightsText((entry.highlights || []).join('\n'));
    setSubTab('entries');
    showNotice('Entry duplicated into the editor as a draft. Customize and save when ready.');
  };

  const handleEntryCategoryChange = (catId: string) => {
    const matched = sortedCategories.find((c) => c.id === catId);
    if (!matched) return;
    setEntryForm((p) => ({
      ...p,
      categoryId: matched.id,
      categoryName: matched.name,
      categorySlug: matched.slug,
    }));
  };

  const handleUploadImage = async (file?: File | null) => {
    if (!file) return;
    setUploadingImg(true);
    try {
      const uploaded = await readAndCompressImage(file, 880, 0.72);
      setEntryForm((p) => ({ ...p, imageUrl: uploaded.dataUrl }));
    } catch (err) {
      reportErr(err, 'Could not process image.');
    } finally {
      setUploadingImg(false);
    }
  };

  const handleSaveEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!entryForm.title.trim()) return;
    setSavingEntry(true);
    try {
      const parsedHighlights = highlightsText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);
      const saved = await educationService.saveCompanyEntry({
        ...entryForm,
        id: editingEntryId || undefined,
        highlights: parsedHighlights,
        createdBy: adminUid,
      });
      resetEntryForm();
      showNotice(
        editingEntryId
          ? `Updated "${saved.title}".`
          : `Created "${saved.title}" under ${saved.categoryName}.`
      );
    } catch (err) {
      reportErr(err, 'Could not save Company entry.');
    } finally {
      setSavingEntry(false);
    }
  };

  const handleToggleEntryStatus = async (entry: CompanyEntry) => {
    try {
      const nextStatus = entry.publicationStatus === 'published' ? 'draft' : 'published';
      await educationService.saveCompanyEntry({
        ...entry,
        publicationStatus: nextStatus,
      });
      showNotice(`"${entry.title}" is now ${nextStatus}.`);
    } catch (err) {
      reportErr(err, 'Could not update entry status.');
    }
  };

  const handleToggleEntryFeatured = async (entry: CompanyEntry) => {
    try {
      await educationService.saveCompanyEntry({
        ...entry,
        isFeatured: !entry.isFeatured,
      });
      showNotice(
        !entry.isFeatured
          ? `"${entry.title}" marked as featured.`
          : `"${entry.title}" removed from featured.`
      );
    } catch (err) {
      reportErr(err, 'Could not update featured status.');
    }
  };

  const handleMoveEntryOrder = async (entry: CompanyEntry, delta: -1 | 1) => {
    const idx = sortedEntries.findIndex((e) => e.id === entry.id);
    const targetIdx = idx + delta;
    if (idx < 0 || targetIdx < 0 || targetIdx >= sortedEntries.length) return;
    const swap = sortedEntries[targetIdx];
    try {
      await Promise.all([
        educationService.saveCompanyEntry({ ...entry, sortOrder: targetIdx + 1 }),
        educationService.saveCompanyEntry({ ...swap, sortOrder: idx + 1 }),
      ]);
      showNotice('Updated Company entry display order.');
    } catch (err) {
      reportErr(err, 'Could not reorder entries.');
    }
  };

  // ==================== CATEGORIES / SUB-TABS CRUD ====================
  const resetCatForm = () => {
    setEditingCatId(null);
    setCatForm({ ...EMPTY_CATEGORY_FORM, sortOrder: sortedCategories.length + 1 });
  };

  const startEditCategory = (cat: CompanyCategory) => {
    setEditingCatId(cat.id);
    setCatForm({ ...cat });
    setSubTab('categories');
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catForm.name.trim()) return;
    setSavingCat(true);
    try {
      const saved = await educationService.saveCompanyCategory({
        ...catForm,
        id: editingCatId || undefined,
        slug: catForm.slug?.trim() || slugifyCompanyText(catForm.name),
      });
      resetCatForm();
      showNotice(
        editingCatId
          ? `Updated sub-tab "${saved.name}".`
          : `Added new Company sub-tab "${saved.name}".`
      );
    } catch (err) {
      reportErr(err, 'Could not save Company sub-tab.');
    } finally {
      setSavingCat(false);
    }
  };

  const handleToggleCategoryActive = async (cat: CompanyCategory) => {
    try {
      await educationService.saveCompanyCategory({
        ...cat,
        isActive: !cat.isActive,
      });
      showNotice(`"${cat.name}" is now ${!cat.isActive ? 'visible' : 'hidden'} on the Company page.`);
    } catch (err) {
      reportErr(err, 'Could not toggle sub-tab visibility.');
    }
  };

  const handleMoveCategoryOrder = async (cat: CompanyCategory, delta: -1 | 1) => {
    const idx = sortedCategories.findIndex((c) => c.id === cat.id);
    const targetIdx = idx + delta;
    if (idx < 0 || targetIdx < 0 || targetIdx >= sortedCategories.length) return;
    const swap = sortedCategories[targetIdx];
    try {
      await Promise.all([
        educationService.saveCompanyCategory({ ...cat, sortOrder: targetIdx + 1 }),
        educationService.saveCompanyCategory({ ...swap, sortOrder: idx + 1 }),
      ]);
      showNotice('Updated Company sub-tab order.');
    } catch (err) {
      reportErr(err, 'Could not reorder sub-tabs.');
    }
  };

  const inputClass =
    'w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500';
  const labelClass = 'block text-[11px] font-bold text-slate-700 mb-1';

  return (
    <div className="space-y-6">
      {/* HEADER */}
      <div className="p-5 sm:p-6 rounded-2xl bg-slate-950 text-white flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-md">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-sm border border-amber-300/70 text-[10px] font-extrabold uppercase tracking-[0.16em] text-amber-300">
              SUPER USER ADMIN PANEL
            </span>
            <span className="text-xs text-sky-300 font-bold">Company Sub-Tabs &amp; Entries CMS</span>
          </div>
          <h2 className="text-lg sm:text-xl font-bold mt-2 text-white">
            Company Tab CRUD — Story, Leadership, Careers, Press, Partners &amp; Locations
          </h2>
          <p className="text-xs text-slate-300 mt-1">
            Create, edit, reorder, publish, or delete sub-tabs and placeholder entries across every category in the Company tab.
          </p>
        </div>

        {onPreviewCompanyPage && (
          <button
            type="button"
            onClick={onPreviewCompanyPage}
            className="self-start md:self-auto px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Preview Company Page</span>
          </button>
        )}
      </div>

      {successMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* INNER SUB-TAB SWITCHER */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-100 p-1.5 rounded-2xl border border-slate-200">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSubTab('entries')}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
              subTab === 'entries'
                ? 'bg-slate-950 text-white shadow-xs'
                : 'text-slate-700 hover:bg-white'
            }`}
          >
            <Building2 className="w-3.5 h-3.5" />
            <span>Company Entries CRUD ({sortedEntries.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('categories')}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
              subTab === 'categories'
                ? 'bg-slate-950 text-white shadow-xs'
                : 'text-slate-700 hover:bg-white'
            }`}
          >
            <FolderOpen className="w-3.5 h-3.5" />
            <span>Company Sub-Tabs / Categories ({sortedCategories.length})</span>
          </button>
        </div>
      </div>

      {/* ==================== TAB 1: COMPANY ENTRIES CRUD ==================== */}
      {subTab === 'entries' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* LEFT: CREATE / EDIT FORM */}
          <form
            onSubmit={handleSaveEntry}
            className="xl:col-span-5 p-5 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {editingEntryId ? 'Edit Company Entry' : 'Add New Company Entry'}
                </h3>
                <p className="text-[11px] text-slate-500">
                  Assign to any Company sub-tab (Story, Leadership, Careers, Press, Partners, Contact).
                </p>
              </div>
              {editingEntryId && (
                <button
                  type="button"
                  onClick={resetEntryForm}
                  className="text-xs font-semibold text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  Cancel Edit
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={labelClass}>Company Sub-Tab *</label>
                <select
                  value={entryForm.categoryId}
                  onChange={(e) => handleEntryCategoryChange(e.target.value)}
                  className={inputClass}
                >
                  {sortedCategories.length === 0 && (
                    <option value="">-- Create a Company Sub-Tab first --</option>
                  )}
                  {sortedCategories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className={labelClass}>Publication Status</label>
                <select
                  value={entryForm.publicationStatus}
                  onChange={(e) =>
                    setEntryForm((p) => ({
                      ...p,
                      publicationStatus: e.target.value as 'published' | 'draft',
                    }))
                  }
                  className={inputClass}
                >
                  <option value="published">Published (Visible)</option>
                  <option value="draft">Draft (Hidden)</option>
                </select>
              </div>
            </div>

            <div>
              <label className={labelClass}>Title / Name / Role Heading *</label>
              <input
                type="text"
                required
                placeholder="e.g. Full Name — Role Title, Location"
                value={entryForm.title}
                onChange={(e) => setEntryForm((p) => ({ ...p, title: e.target.value }))}
                className={inputClass}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={labelClass}>Subtitle / Role / Department</label>
                <input
                  type="text"
                  placeholder="e.g. Executive Leadership · Full-Time"
                  value={entryForm.subtitle || ''}
                  onChange={(e) => setEntryForm((p) => ({ ...p, subtitle: e.target.value }))}
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Kicker / Group Label</label>
                <input
                  type="text"
                  placeholder="e.g. Leadership Team, Careers, Partners"
                  value={entryForm.badgeLabel || ''}
                  onChange={(e) => setEntryForm((p) => ({ ...p, badgeLabel: e.target.value }))}
                  className={inputClass}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={labelClass}>Metadata Line</label>
                <input
                  type="text"
                  placeholder="e.g. Location · Schedule"
                  value={entryForm.metaText || ''}
                  onChange={(e) => setEntryForm((p) => ({ ...p, metaText: e.target.value }))}
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Location / Address</label>
                <input
                  type="text"
                  placeholder="e.g. City / Street Address"
                  value={entryForm.locationLabel || ''}
                  onChange={(e) => setEntryForm((p) => ({ ...p, locationLabel: e.target.value }))}
                  className={inputClass}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={labelClass}>Contact Email (Optional)</label>
                <input
                  type="email"
                  placeholder="sportechinnovationsug@gmail.com"
                  value={entryForm.contactEmail || ''}
                  onChange={(e) => setEntryForm((p) => ({ ...p, contactEmail: e.target.value }))}
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Contact Phone (Optional)</label>
                <input
                  type="text"
                  placeholder="+256 ..."
                  value={entryForm.contactPhone || ''}
                  onChange={(e) => setEntryForm((p) => ({ ...p, contactPhone: e.target.value }))}
                  className={inputClass}
                />
              </div>
            </div>

            <div>
              <label className={labelClass}>Concise Summary (1–2 lines) *</label>
              <textarea
                rows={2}
                required
                placeholder="Brief summary displayed on the card."
                value={entryForm.summary}
                onChange={(e) => setEntryForm((p) => ({ ...p, summary: e.target.value }))}
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>Full Details / Description *</label>
              <textarea
                rows={4}
                required
                placeholder="Full biography, job responsibilities, press statement, partner brief, or directions."
                value={entryForm.body}
                onChange={(e) => setEntryForm((p) => ({ ...p, body: e.target.value }))}
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>Highlights / Key Bullets (One per line)</label>
              <textarea
                rows={3}
                placeholder={'Key bullet 1\nKey bullet 2\nKey bullet 3'}
                value={highlightsText}
                onChange={(e) => setHighlightsText(e.target.value)}
                className={inputClass}
              />
            </div>

            {/* Image Upload / Preset */}
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-800">Card Image / Portrait</span>
                <label className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-[11px] font-bold text-slate-700 flex items-center gap-1 cursor-pointer shrink-0">
                  <Upload className="w-3 h-3" />
                  <span>{uploadingImg ? 'Uploading...' : 'Upload Photo'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => void handleUploadImage(e.target.files?.[0])}
                  />
                </label>
              </div>
              <div className="flex items-center gap-3">
                {resolveInnovationsImage(entryForm.imageUrl, 'company') ? (
                  <img
                    src={resolveInnovationsImage(entryForm.imageUrl, 'company')}
                    alt="Preview"
                    className="w-20 h-12 rounded-lg object-cover border border-slate-200 shrink-0"
                  />
                ) : (
                  <div className="w-20 h-12 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0">
                    <ImageIcon className="w-4 h-4 text-slate-400" />
                  </div>
                )}
                <input
                  type="url"
                  placeholder="Paste image URL or upload custom photo"
                  value={(entryForm.imageUrl || '').startsWith('__DEFAULT_') ? '' : entryForm.imageUrl || ''}
                  onChange={(e) => setEntryForm((p) => ({ ...p, imageUrl: e.target.value }))}
                  className={inputClass}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className={labelClass}>Button Action</label>
                <select
                  value={entryForm.actionType || 'none'}
                  onChange={(e) =>
                    setEntryForm((p) => ({
                      ...p,
                      actionType: e.target.value as CompanyEntryActionType,
                    }))
                  }
                  className={inputClass}
                >
                  {ACTION_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelClass}>CTA Button Text</label>
                <input
                  type="text"
                  placeholder="e.g. Apply Now"
                  value={entryForm.ctaLabel || ''}
                  onChange={(e) => setEntryForm((p) => ({ ...p, ctaLabel: e.target.value }))}
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Display Order</label>
                <input
                  type="number"
                  min={1}
                  max={999}
                  value={entryForm.sortOrder}
                  onChange={(e) =>
                    setEntryForm((p) => ({ ...p, sortOrder: Number(e.target.value) || 1 }))
                  }
                  className={inputClass}
                />
              </div>
            </div>

            {entryForm.actionType === 'external_url' && (
              <div>
                <label className={labelClass}>External URL *</label>
                <input
                  type="url"
                  required
                  placeholder="https://..."
                  value={entryForm.actionUrl || ''}
                  onChange={(e) => setEntryForm((p) => ({ ...p, actionUrl: e.target.value }))}
                  className={inputClass}
                />
              </div>
            )}

            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={entryForm.isFeatured}
                onChange={(e) => setEntryForm((p) => ({ ...p, isFeatured: e.target.checked }))}
                className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              <span>Feature prominently at top of this sub-tab</span>
            </label>

            <button
              type="submit"
              disabled={savingEntry}
              className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>
                {savingEntry
                  ? 'Saving...'
                  : editingEntryId
                  ? 'Save Changes to Company Entry'
                  : 'Create Company Entry'}
              </span>
            </button>
          </form>

          {/* RIGHT: ENTRIES LIST */}
          <div className="xl:col-span-7 space-y-4">
            <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs flex flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-[180px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  placeholder="Search entries..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <select
                value={filterCatId}
                onChange={(e) => setFilterCatId(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 bg-white"
              >
                <option value="all">All Sub-Tabs ({sortedEntries.length})</option>
                {sortedCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>

              <select
                value={filterStatus}
                onChange={(e) =>
                  setFilterStatus(e.target.value as 'all' | 'published' | 'draft')
                }
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 bg-white"
              >
                <option value="all">All Statuses</option>
                <option value="published">Published</option>
                <option value="draft">Draft</option>
              </select>
            </div>

            {filteredEntries.length === 0 ? (
              <div className="p-8 rounded-2xl bg-white border border-slate-200 text-center space-y-2">
                <Layers className="w-7 h-7 text-slate-300 mx-auto" />
                <p className="text-xs font-semibold text-slate-600">
                  No Company entries match the active filter.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredEntries.map((entry, idx) => (
                  <div
                    key={entry.id}
                    className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs flex flex-col sm:flex-row gap-4 justify-between"
                  >
                    <div className="flex gap-3.5 min-w-0">
                      {resolveInnovationsImage(entry.imageUrl, 'company') ? (
                        <img
                          src={resolveInnovationsImage(entry.imageUrl, 'company')}
                          alt={entry.title}
                          className="w-20 h-16 rounded-xl object-cover border border-slate-200 shrink-0"
                        />
                      ) : (
                        <div className="w-20 h-16 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0">
                          <Building2 className="w-5 h-5 text-slate-400" />
                        </div>
                      )}
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider">
                          <span className="text-blue-600">{entry.categoryName}</span>
                          <span className="text-slate-300">·</span>
                          <span
                            className={
                              entry.publicationStatus === 'published'
                                ? 'text-emerald-700'
                                : 'text-amber-700'
                            }
                          >
                            {entry.publicationStatus}
                          </span>
                          {entry.isFeatured && (
                            <>
                              <span className="text-slate-300">·</span>
                              <span className="text-amber-600">Featured</span>
                            </>
                          )}
                        </div>
                        <h4 className="text-sm font-bold text-slate-900 min-w-0 wrap-break-word">
                          {entry.title}
                        </h4>
                        <ReadMore lines={2} className="text-xs text-slate-600">{entry.summary}</ReadMore>
                      </div>
                    </div>

                    <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={idx === 0 || filterCatId !== 'all' || filterStatus !== 'all'}
                          onClick={() => void handleMoveEntryOrder(entry, -1)}
                          title="Move up"
                          className="p-1.5 rounded-lg border border-slate-200 text-slate-600 disabled:opacity-30 cursor-pointer"
                        >
                          <ChevronUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={
                            idx === filteredEntries.length - 1 ||
                            filterCatId !== 'all' ||
                            filterStatus !== 'all'
                          }
                          onClick={() => void handleMoveEntryOrder(entry, 1)}
                          title="Move down"
                          className="p-1.5 rounded-lg border border-slate-200 text-slate-600 disabled:opacity-30 cursor-pointer"
                        >
                          <ChevronDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleToggleEntryFeatured(entry)}
                          title="Toggle featured"
                          className={`p-1.5 rounded-lg border cursor-pointer ${
                            entry.isFeatured
                              ? 'border-amber-300 bg-amber-50 text-amber-600'
                              : 'border-slate-200 text-slate-500 hover:text-amber-600'
                          }`}
                        >
                          <Star className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleToggleEntryStatus(entry)}
                          title={
                            entry.publicationStatus === 'published'
                              ? 'Unpublish to draft'
                              : 'Publish entry'
                          }
                          className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-blue-600 cursor-pointer"
                        >
                          {entry.publicationStatus === 'published' ? (
                            <Eye className="w-3.5 h-3.5" />
                          ) : (
                            <EyeOff className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleDuplicateEntry(entry)}
                          title="Duplicate entry"
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-[11px] font-semibold text-slate-700 flex items-center gap-1 cursor-pointer"
                        >
                          <Copy className="w-3 h-3" />
                          <span>Copy</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => startEditEntry(entry)}
                          className="px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-600 text-blue-700 hover:text-white border border-blue-200 text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer"
                        >
                          <Edit3 className="w-3 h-3" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmAction({
                              title: 'Delete Company Entry?',
                              message: `Permanently delete "${entry.title}" from ${entry.categoryName}?`,
                              confirmLabel: 'Delete Entry',
                              onConfirm: async () => {
                                await educationService.deleteCompanyEntry(entry.id);
                                if (editingEntryId === entry.id) resetEntryForm();
                                showNotice(`Deleted "${entry.title}".`);
                              },
                            })
                          }
                          className="p-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer"
                          title="Delete entry"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== TAB 2: COMPANY SUB-TABS / CATEGORIES CRUD ==================== */}
      {subTab === 'categories' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleSaveCategory}
            className="xl:col-span-5 p-5 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {editingCatId ? 'Edit Company Sub-Tab' : 'Add New Company Sub-Tab'}
                </h3>
                <p className="text-[11px] text-slate-500">
                  Sub-tabs appear across the top bar of the Company page and inside the Explore menu.
                </p>
              </div>
              {editingCatId && (
                <button
                  type="button"
                  onClick={resetCatForm}
                  className="text-xs font-semibold text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  Cancel Edit
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className={labelClass}>Sub-Tab Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Leadership / Team"
                  value={catForm.name}
                  onChange={(e) => setCatForm((p) => ({ ...p, name: e.target.value }))}
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Order</label>
                <input
                  type="number"
                  min={1}
                  max={999}
                  value={catForm.sortOrder}
                  onChange={(e) =>
                    setCatForm((p) => ({ ...p, sortOrder: Number(e.target.value) || 1 }))
                  }
                  className={inputClass}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={labelClass}>Eyebrow</label>
                <input
                  type="text"
                  placeholder="e.g. Executive & Faculty Leads"
                  value={catForm.eyebrow || ''}
                  onChange={(e) => setCatForm((p) => ({ ...p, eyebrow: e.target.value }))}
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>URL Slug (Optional)</label>
                <input
                  type="text"
                  placeholder="auto-generated-slug"
                  value={catForm.slug || ''}
                  onChange={(e) => setCatForm((p) => ({ ...p, slug: e.target.value }))}
                  className={inputClass}
                />
              </div>
            </div>

            <div>
              <label className={labelClass}>Section Headline</label>
              <input
                type="text"
                placeholder="Headline displayed above cards inside this sub-tab"
                value={catForm.headline || ''}
                onChange={(e) => setCatForm((p) => ({ ...p, headline: e.target.value }))}
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>Section Description</label>
              <textarea
                rows={3}
                placeholder="Concise introduction shown under the sub-tab headline."
                value={catForm.description || ''}
                onChange={(e) => setCatForm((p) => ({ ...p, description: e.target.value }))}
                className={inputClass}
              />
            </div>

            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={catForm.isActive}
                onChange={(e) => setCatForm((p) => ({ ...p, isActive: e.target.checked }))}
                className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              <span>Visible on Company page sub-tab bar</span>
            </label>

            <button
              type="submit"
              disabled={savingCat}
              className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>
                {savingCat
                  ? 'Saving...'
                  : editingCatId
                  ? 'Update Company Sub-Tab'
                  : 'Create Company Sub-Tab'}
              </span>
            </button>
          </form>

          <div className="xl:col-span-7 space-y-3">
            {sortedCategories.map((cat, idx) => {
              const entryCount = sortedEntries.filter(
                (e) => e.categoryId === cat.id || e.categorySlug === cat.slug
              ).length;
              return (
                <div
                  key={cat.id}
                  className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                      <span className="text-slate-950 text-sm">{cat.name}</span>
                      <span className="text-slate-400">·</span>
                      <span className="text-blue-600 tabular-nums">{entryCount} entries</span>
                      <span className="text-slate-400">·</span>
                      <span className={cat.isActive ? 'text-emerald-700' : 'text-amber-700'}>
                        {cat.isActive ? 'Active' : 'Hidden'}
                      </span>
                    </div>
                    {cat.headline && (
                      <p className="text-xs font-semibold text-slate-700 min-w-0 wrap-break-word">
                        {cat.headline}
                      </p>
                    )}
                    {cat.description && (
                      <ReadMore lines={2} className="text-xs text-slate-500">{cat.description}</ReadMore>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => void handleMoveCategoryOrder(cat, -1)}
                      className="p-1.5 rounded-lg border border-slate-200 text-slate-600 disabled:opacity-30 cursor-pointer"
                      title="Move up"
                    >
                      <ChevronUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === sortedCategories.length - 1}
                      onClick={() => void handleMoveCategoryOrder(cat, 1)}
                      className="p-1.5 rounded-lg border border-slate-200 text-slate-600 disabled:opacity-30 cursor-pointer"
                      title="Move down"
                    >
                      <ChevronDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleToggleCategoryActive(cat)}
                      className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-blue-600 cursor-pointer"
                      title={cat.isActive ? 'Hide sub-tab' : 'Show sub-tab'}
                    >
                      {cat.isActive ? (
                        <Eye className="w-3.5 h-3.5" />
                      ) : (
                        <EyeOff className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => startEditCategory(cat)}
                      className="px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-600 text-blue-700 hover:text-white border border-blue-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <Edit3 className="w-3 h-3" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmAction({
                          title: 'Delete Company Sub-Tab?',
                          message: `Remove "${cat.name}" from the Company sub-tab bar? Entries linked to it will stay stored until reassigned or deleted.`,
                          confirmLabel: 'Delete Sub-Tab',
                          onConfirm: async () => {
                            await educationService.deleteCompanyCategory(cat.id);
                            if (editingCatId === cat.id) resetCatForm();
                            showNotice(`Deleted sub-tab "${cat.name}".`);
                          },
                        })
                      }
                      className="p-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer"
                      title="Delete sub-tab"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {confirmAction && (
        <ConfirmDialogModal
          isOpen={true}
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
            } catch (err) {
              reportErr(err, 'Action could not be completed.');
            } finally {
              setConfirmLoading(false);
            }
          }}
        />
      )}
    </div>
  );
};
