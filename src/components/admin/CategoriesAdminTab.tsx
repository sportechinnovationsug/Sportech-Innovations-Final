import React, { useMemo, useState } from 'react';
import {
  Atom,
  BookOpen,
  Briefcase,
  ChevronDown,
  ChevronUp,
  Coins,
  Cpu,
  Edit3,
  FolderOpen,
  FolderPlus,
  Layers,
  Palette,
  Plus,
  RefreshCw,
  Search,
  Sigma,
  Trash2,
  TrendingUp,
  Trophy,
  X,
} from 'lucide-react';
import { Course, CourseCategory, CourseSubcategory, ServiceId } from '../../types';
import { educationService } from '../../services/educationService';
import { getReadableErrorMessage } from '../../firebase/errors';
import { ConfirmDialogModal } from '../ConfirmDialogModal';
import { PopupMessageNotice } from '../PopupMessageNotice';

interface CategoriesAdminTabProps {
  categories: CourseCategory[];
  courses: Course[];
  selectedService: ServiceId | 'all';
  onRefresh: () => Promise<void> | void;
  onViewCategoryCourses?: (categoryName: string) => void;
  onActionSuccess?: (msg: string) => void;
  onActionError?: (msg: string) => void;
}

const ICON_OPTIONS = [
  { id: 'BookOpen', label: 'Book' },
  { id: 'Sigma', label: 'Math / Sigma' },
  { id: 'Cpu', label: 'Tech / CPU' },
  { id: 'Trophy', label: 'Sports / Trophy' },
  { id: 'Atom', label: 'Science / Atom' },
  { id: 'Coins', label: 'Business / Coins' },
  { id: 'TrendingUp', label: 'Growth / Trends' },
  { id: 'Briefcase', label: 'Management' },
  { id: 'Palette', label: 'Arts / Design' },
  { id: 'Layers', label: 'Layers' },
  { id: 'FolderOpen', label: 'Curriculum' },
] as const;

const COLOR_OPTIONS = [
  { id: 'blue', label: 'Blue', badgeClass: 'bg-blue-50 text-blue-700 border-blue-200', dotClass: 'bg-blue-600' },
  { id: 'purple', label: 'Purple', badgeClass: 'bg-purple-50 text-purple-700 border-purple-200', dotClass: 'bg-purple-600' },
  { id: 'amber', label: 'Amber', badgeClass: 'bg-amber-50 text-amber-800 border-amber-200', dotClass: 'bg-amber-500' },
  { id: 'cyan', label: 'Cyan', badgeClass: 'bg-cyan-50 text-cyan-800 border-cyan-200', dotClass: 'bg-cyan-600' },
  { id: 'emerald', label: 'Emerald', badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200', dotClass: 'bg-emerald-600' },
  { id: 'teal', label: 'Teal', badgeClass: 'bg-teal-50 text-teal-800 border-teal-200', dotClass: 'bg-teal-600' },
  { id: 'indigo', label: 'Indigo', badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200', dotClass: 'bg-indigo-600' },
  { id: 'rose', label: 'Rose', badgeClass: 'bg-rose-50 text-rose-700 border-rose-200', dotClass: 'bg-rose-600' },
] as const;

const SERVICE_OPTIONS: Array<{ id: ServiceId | 'all'; label: string; shortLabel: string; badgeClass: string }> = [
  { id: 'all', label: 'All Academies', shortLabel: 'Global', badgeClass: 'bg-slate-100 text-slate-700 border-slate-300' },
  { id: 'code-academy', label: 'Code Academy', shortLabel: 'Software & Tech', badgeClass: 'bg-blue-50 text-blue-700 border-blue-200' },
  { id: 'athlete-education', label: 'Athlete Academy', shortLabel: 'Dual-Career & Health', badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  { id: 'coach-education', label: 'Coaches Academy', shortLabel: 'Tactical & Sports', badgeClass: 'bg-teal-50 text-teal-800 border-teal-200' },
  { id: 'referees-academy', label: 'Referees Academy', shortLabel: 'Laws & VAR', badgeClass: 'bg-amber-50 text-amber-800 border-amber-200' },
];

export const renderCategoryIconBadge = (iconName?: string, className: string = 'w-4 h-4') => {
  switch ((iconName || '').toLowerCase()) {
    case 'sigma':
      return <Sigma className={className} />;
    case 'cpu':
      return <Cpu className={className} />;
    case 'trophy':
      return <Trophy className={className} />;
    case 'atom':
      return <Atom className={className} />;
    case 'coins':
      return <Coins className={className} />;
    case 'trendingup':
      return <TrendingUp className={className} />;
    case 'briefcase':
      return <Briefcase className={className} />;
    case 'palette':
      return <Palette className={className} />;
    case 'layers':
      return <Layers className={className} />;
    case 'folderopen':
      return <FolderOpen className={className} />;
    default:
      return <BookOpen className={className} />;
  }
};

export const getCategoryThemeClasses = (color?: string) => {
  const found = COLOR_OPTIONS.find((c) => c.id === (color || '').toLowerCase());
  return found?.badgeClass || 'bg-blue-50 text-blue-700 border-blue-200';
};

export const CategoriesAdminTab: React.FC<CategoriesAdminTabProps> = ({
  categories,
  courses,
  selectedService,
  onRefresh,
  onViewCategoryCourses,
  onActionSuccess,
  onActionError,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [scopeFilter, setScopeFilter] = useState<'workspace' | 'all'>('all');

  // Create / Edit Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<CourseCategory | null>(null);
  const [formState, setFormState] = useState<{
    name: string;
    description: string;
    serviceId: ServiceId | 'all';
    icon: string;
    color: string;
    sortOrder: number;
    subcategories: CourseSubcategory[];
  }>({
    name: '',
    description: '',
    serviceId: 'all',
    icon: 'BookOpen',
    color: 'blue',
    sortOrder: categories.length + 1,
    subcategories: [],
  });

  const [newSubName, setNewSubName] = useState('');
  const [newSubDesc, setNewSubDesc] = useState('');
  const [modalError, setModalError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [reorderingId, setReorderingId] = useState<string | null>(null);

  // Delete Confirmation Modal State
  const [deleteTarget, setDeleteTarget] = useState<CourseCategory | null>(null);
  const [deleting, setDeleting] = useState(false);

  const sortedCategories = useMemo(
    () =>
      [...categories].sort((a, b) => {
        const orderDiff = (a.sortOrder ?? 999) - (b.sortOrder ?? 999);
        if (orderDiff !== 0) return orderDiff;
        return (a.name || '').localeCompare(b.name || '');
      }),
    [categories]
  );

  const visibleCategories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sortedCategories.filter((cat) => {
      const appScope = cat.serviceId || 'all';
      if (scopeFilter === 'workspace' && selectedService !== 'all') {
        if (appScope !== 'all' && appScope !== selectedService) return false;
      }
      if (!q) return true;
      const inName = (cat.name || '').toLowerCase().includes(q);
      const inDesc = (cat.description || '').toLowerCase().includes(q);
      const inSubs = (cat.subcategories || []).some((s) =>
        (s.name || '').toLowerCase().includes(q)
      );
      return inName || inDesc || inSubs;
    });
  }, [sortedCategories, scopeFilter, selectedService, searchQuery]);

  const totalSubcategories = useMemo(
    () => categories.reduce((acc, c) => acc + (c.subcategories?.length || 0), 0),
    [categories]
  );

  const openCreateModal = () => {
    setEditingCategory(null);
    setModalError(null);
    setNewSubName('');
    setNewSubDesc('');
    setFormState({
      name: '',
      description: '',
      serviceId: selectedService !== 'all' ? selectedService : 'all',
      icon: 'BookOpen',
      color: 'blue',
      sortOrder: sortedCategories.length + 1,
      subcategories: [],
    });
    setModalOpen(true);
  };

  const openEditModal = (cat: CourseCategory) => {
    setEditingCategory(cat);
    setModalError(null);
    setNewSubName('');
    setNewSubDesc('');
    setFormState({
      name: cat.name || '',
      description: cat.description || '',
      serviceId: (cat.serviceId as ServiceId | 'all') || 'all',
      icon: cat.icon || 'BookOpen',
      color: cat.color || 'blue',
      sortOrder: typeof cat.sortOrder === 'number' ? cat.sortOrder : 1,
      subcategories: Array.isArray(cat.subcategories) ? [...cat.subcategories] : [],
    });
    setModalOpen(true);
  };

  const handleAddDraftSubcategory = () => {
    const trimmed = newSubName.trim();
    if (!trimmed) return;
    if (formState.subcategories.some((s) => s.name.toLowerCase() === trimmed.toLowerCase())) {
      setModalError(`Subcategory "${trimmed}" is already in this category.`);
      return;
    }
    setModalError(null);
    const sub: CourseSubcategory = {
      id: `sub_${Date.now().toString(36)}_${trimmed.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 18)}`,
      name: trimmed,
      slug: trimmed.toLowerCase().replace(/[^a-z0-9]+/g, '-') || `sub-${Date.now().toString(36)}`,
      description: newSubDesc.trim() || undefined,
      sortOrder: formState.subcategories.length + 1,
    };
    setFormState((prev) => ({
      ...prev,
      subcategories: [...prev.subcategories, sub],
    }));
    setNewSubName('');
    setNewSubDesc('');
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = formState.name.trim();
    if (!trimmedName) {
      setModalError('Please enter a category name.');
      return;
    }

    const duplicate = categories.find(
      (c) =>
        (c.name || '').trim().toLowerCase() === trimmedName.toLowerCase() &&
        c.id !== editingCategory?.id
    );
    if (duplicate) {
      setModalError(`A category named "${duplicate.name}" already exists. Edit it instead.`);
      return;
    }

    setModalError(null);
    setSaving(true);
    try {
      const slugBase = trimmedName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
      let catId = editingCategory?.id || (slugBase ? `cat-${slugBase}` : `cat-${Date.now().toString(36)}`);
      if (!editingCategory && categories.some((c) => c.id === catId)) {
        catId = `${catId}-${Date.now().toString(36)}`;
      }

      const draftSubs = [...formState.subcategories];
      const pendingSub = newSubName.trim();
      if (pendingSub && !draftSubs.some((s) => s.name.toLowerCase() === pendingSub.toLowerCase())) {
        draftSubs.push({
          id: `sub_${Date.now().toString(36)}_${pendingSub.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 18)}`,
          name: pendingSub,
          slug: pendingSub.toLowerCase().replace(/[^a-z0-9]+/g, '-') || `sub-${Date.now().toString(36)}`,
          description: newSubDesc.trim() || undefined,
          sortOrder: draftSubs.length + 1,
        });
      }

      const normalizedSubs: CourseSubcategory[] = draftSubs
        .filter((s) => (s.name || '').trim().length > 0)
        .map((s, idx) => ({
          ...s,
          name: s.name.trim(),
          slug: s.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-') || `sub-${idx + 1}`,
          sortOrder: idx + 1,
        }));

      const savedCat: CourseCategory = {
        id: catId,
        name: trimmedName,
        slug: slugBase || catId,
        description:
          formState.description.trim() ||
          `Specialized educational curriculum track in ${trimmedName}.`,
        serviceId: formState.serviceId || 'all',
        icon: formState.icon || 'BookOpen',
        color: formState.color || 'blue',
        sortOrder: Number.isFinite(Number(formState.sortOrder))
          ? Math.max(1, Math.round(Number(formState.sortOrder)))
          : sortedCategories.length + 1,
        subcategories: normalizedSubs,
      };

      await educationService.saveCategory(savedCat);

      // Keep course records synced if category was renamed
      if (editingCategory && editingCategory.name.toLowerCase() !== trimmedName.toLowerCase()) {
        const affectedCourses = courses.filter(
          (c) => (c.category || '').trim().toLowerCase() === editingCategory.name.trim().toLowerCase()
        );
        if (affectedCourses.length > 0) {
          await Promise.all(
            affectedCourses.map((c) =>
              educationService.saveCourse({ ...c, category: trimmedName })
            )
          );
        }
      }

      setModalOpen(false);
      setEditingCategory(null);
      setNewSubName('');
      setNewSubDesc('');
      onActionSuccess?.(
        editingCategory
          ? `Category "${savedCat.name}" updated successfully!`
          : `Category "${savedCat.name}" created successfully!`
      );
      await onRefresh();
    } catch (err) {
      const msg = getReadableErrorMessage(err, 'Failed to save category to Cloud Firestore.');
      setModalError(msg);
      onActionError?.(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await educationService.deleteCategory(deleteTarget.id);
      const removedName = deleteTarget.name;
      setDeleteTarget(null);
      onActionSuccess?.(`Category "${removedName}" deleted from Cloud Firestore.`);
      await onRefresh();
    } catch (err) {
      onActionError?.(getReadableErrorMessage(err, 'Failed to delete category.'));
    } finally {
      setDeleting(false);
    }
  };

  const handleMoveOrder = async (index: number, direction: 'up' | 'down') => {
    const swapIndex = direction === 'up' ? index - 1 : index + 1;
    if (swapIndex < 0 || swapIndex >= sortedCategories.length) return;
    const current = sortedCategories[index];
    const target = sortedCategories[swapIndex];
    setReorderingId(current.id);
    try {
      const currentOrder = current.sortOrder ?? index + 1;
      const targetOrder = target.sortOrder ?? swapIndex + 1;
      const resolvedCurrentOrder = currentOrder === targetOrder ? swapIndex + 1 : targetOrder;
      const resolvedTargetOrder = currentOrder === targetOrder ? index + 1 : currentOrder;

      await Promise.all([
        educationService.saveCategory({ ...current, sortOrder: resolvedCurrentOrder }),
        educationService.saveCategory({ ...target, sortOrder: resolvedTargetOrder }),
      ]);
      await onRefresh();
    } catch (err) {
      onActionError?.(getReadableErrorMessage(err, 'Failed to reorder categories.'));
    } finally {
      setReorderingId(null);
    }
  };

  const getCoursesForCategory = (catName: string) =>
    courses.filter((c) => (c.category || '').trim().toLowerCase() === catName.trim().toLowerCase());

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-lg font-bold text-slate-900 font-['Space_Grotesk']">
              Course Categories &amp; Subcategories CRUD
            </h2>
            <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-blue-50 text-blue-700 border border-blue-200">
              {categories.length} Categories
            </span>
            <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-indigo-50 text-indigo-700 border border-indigo-200">
              {totalSubcategories} Subcategories
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Create, edit, reorder, and delete major course categories, assign them to specific academies or all academies, and manage nested subcategories.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={openCreateModal}
            className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer"
          >
            <FolderPlus className="w-4 h-4" />
            <span>+ Create Category</span>
          </button>
        </div>
      </div>

      {/* Search & Scope Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl bg-slate-50 border border-slate-200">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search categories, descriptions, or subcategories..."
            className="w-full pl-9 pr-8 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
              aria-label="Clear category search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center bg-white p-0.5 rounded-xl border border-slate-200 text-xs">
            <button
              type="button"
              onClick={() => setScopeFilter('all')}
              className={`px-3 py-1.5 rounded-lg font-semibold transition-all cursor-pointer ${
                scopeFilter === 'all'
                  ? 'bg-slate-900 text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All Categories ({categories.length})
            </button>
            {selectedService !== 'all' && (
              <button
                type="button"
                onClick={() => setScopeFilter('workspace')}
                className={`px-3 py-1.5 rounded-lg font-semibold transition-all cursor-pointer ${
                  scopeFilter === 'workspace'
                    ? 'bg-blue-600 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Active Academy Only
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => void onRefresh()}
            className="px-3 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Categories List */}
      {visibleCategories.length === 0 ? (
        <div className="p-10 rounded-2xl bg-slate-50 border border-dashed border-slate-300 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 border border-blue-200 flex items-center justify-center mx-auto">
            <Layers className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900 font-['Space_Grotesk']">
              {searchQuery ? 'No matching categories found' : 'No course categories yet'}
            </h3>
            <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
              {searchQuery
                ? 'Try clearing your search filter or create a new category directly.'
                : 'Create your first major course category to organize courses and subcategories across Sportech Education.'}
            </p>
          </div>
          <div className="flex items-center justify-center gap-2 pt-1">
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-100 cursor-pointer"
              >
                Clear Search
              </button>
            )}
            <button
              type="button"
              onClick={openCreateModal}
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create Category</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3.5">
          {visibleCategories.map((cat) => {
            const globalIndex = sortedCategories.findIndex((c) => c.id === cat.id);
            const linkedCourses = getCoursesForCategory(cat.name);
            const subs = Array.isArray(cat.subcategories) ? cat.subcategories : [];
            const serviceMeta =
              SERVICE_OPTIONS.find((s) => s.id === (cat.serviceId || 'all')) || SERVICE_OPTIONS[0];
            const themeClass = getCategoryThemeClasses(cat.color);
            const isReordering = reorderingId === cat.id;

            return (
              <div
                key={cat.id}
                className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200 hover:border-slate-300 shadow-xs transition-all flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="flex items-start gap-3.5 min-w-0 flex-1">
                  {/* Reorder Controls */}
                  <div className="flex flex-col items-center gap-0.5 pt-0.5 shrink-0">
                    <button
                      type="button"
                      disabled={globalIndex <= 0 || isReordering}
                      onClick={() => handleMoveOrder(globalIndex, 'up')}
                      title="Move Category Up"
                      className="p-1 rounded-md text-slate-400 hover:text-slate-800 hover:bg-slate-100 disabled:opacity-25 cursor-pointer"
                    >
                      <ChevronUp className="w-3.5 h-3.5" />
                    </button>
                    <span className="text-[10px] font-bold text-slate-400 tabular-nums">
                      #{cat.sortOrder ?? globalIndex + 1}
                    </span>
                    <button
                      type="button"
                      disabled={globalIndex >= sortedCategories.length - 1 || isReordering}
                      onClick={() => handleMoveOrder(globalIndex, 'down')}
                      title="Move Category Down"
                      className="p-1 rounded-md text-slate-400 hover:text-slate-800 hover:bg-slate-100 disabled:opacity-25 cursor-pointer"
                    >
                      <ChevronDown className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Icon Badge */}
                  <div
                    className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 ${themeClass}`}
                  >
                    {renderCategoryIconBadge(cat.icon, 'w-5 h-5')}
                  </div>

                  {/* Details */}
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-sm sm:text-base font-bold text-slate-900 font-['Space_Grotesk']">
                        {cat.name}
                      </h3>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${serviceMeta.badgeClass}`}
                      >
                        {serviceMeta.label}
                      </span>
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                        {subs.length} {subs.length === 1 ? 'Subcategory' : 'Subcategories'}
                      </span>
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                        {linkedCourses.length} {linkedCourses.length === 1 ? 'Course' : 'Courses'}
                      </span>
                    </div>

                    <p className="text-xs text-slate-600 leading-relaxed">
                      {cat.description || `Curriculum track in ${cat.name}.`}
                    </p>

                    {subs.length > 0 && (
                      <div className="flex items-center gap-1.5 flex-wrap pt-1">
                        {subs.map((sub) => (
                          <span
                            key={sub.id}
                            className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-slate-50 text-slate-700 border border-slate-200"
                          >
                            {sub.name}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* CRUD Action Buttons */}
                <div className="flex items-center gap-2 flex-wrap shrink-0 lg:justify-end">
                  {onViewCategoryCourses && (
                    <button
                      type="button"
                      onClick={() => onViewCategoryCourses(cat.name)}
                      className="px-3 py-1.5 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <BookOpen className="w-3.5 h-3.5 text-slate-500" />
                      <span>Courses ({linkedCourses.length})</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => openEditModal(cat)}
                    className="px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Edit Category</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDeleteTarget(cat)}
                    className="px-3 py-1.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* CREATE / EDIT CATEGORY MODAL */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in">
          <div className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-white border border-slate-200 rounded-2xl shadow-2xl p-6 text-slate-900 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-blue-700 block">
                  Category Management (CRUD)
                </span>
                <h3 className="font-bold text-base text-slate-900 font-['Space_Grotesk']">
                  {editingCategory ? `Edit Category: ${editingCategory.name}` : 'Create New Category'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setModalOpen(false);
                  setEditingCategory(null);
                }}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {modalError && (
              <PopupMessageNotice
                variant="error"
                title="Category Form Notice"
                message={modalError}
                onDismiss={() => setModalError(null)}
              />
            )}

            <form noValidate onSubmit={handleSaveCategory} className="space-y-4 text-xs">
              {/* Name & Sort Order */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div className="sm:col-span-3">
                  <label className="block font-semibold text-slate-700 mb-1">
                    Category Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Sports Medicine, Artificial Intelligence, Nutrition..."
                    value={formState.name}
                    onChange={(e) => setFormState((prev) => ({ ...prev, name: e.target.value }))}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Display Order
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={999}
                    value={formState.sortOrder}
                    onChange={(e) =>
                      setFormState((prev) => ({
                        ...prev,
                        sortOrder: Math.max(1, Number(e.target.value) || 1),
                      }))
                    }
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600"
                  />
                </div>
              </div>

              {/* Description */}
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Description
                </label>
                <textarea
                  rows={2}
                  placeholder="Describe the curriculum focus and topics covered in this category..."
                  value={formState.description}
                  onChange={(e) =>
                    setFormState((prev) => ({ ...prev, description: e.target.value }))
                  }
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600"
                />
              </div>

              {/* Academy Scope */}
              <div>
                <label className="block font-semibold text-slate-700 mb-1.5">
                  Academy Availability Scope
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {SERVICE_OPTIONS.map((app) => (
                    <button
                      key={app.id}
                      type="button"
                      onClick={() => setFormState((prev) => ({ ...prev, serviceId: app.id }))}
                      className={`p-2 rounded-xl border text-left transition-all cursor-pointer ${
                        formState.serviceId === app.id
                          ? 'bg-blue-50 border-blue-600 text-blue-900 ring-1 ring-blue-500'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <div className="font-bold text-[11px]">{app.label}</div>
                      <div className="text-[10px] text-slate-500 mt-0.5">{app.shortLabel}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Icon & Color Theme */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1.5">
                    Category Icon
                  </label>
                  <select
                    value={formState.icon}
                    onChange={(e) => setFormState((prev) => ({ ...prev, icon: e.target.value }))}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 font-medium focus:outline-none focus:border-blue-600"
                  >
                    {ICON_OPTIONS.map((ic) => (
                      <option key={ic.id} value={ic.id}>
                        {ic.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1.5">
                    Color Theme &amp; Preview
                  </label>
                  <div className="flex items-center gap-2">
                    <div
                      className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${getCategoryThemeClasses(
                        formState.color
                      )}`}
                    >
                      {renderCategoryIconBadge(formState.icon, 'w-4 h-4')}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {COLOR_OPTIONS.map((col) => (
                        <button
                          key={col.id}
                          type="button"
                          onClick={() => setFormState((prev) => ({ ...prev, color: col.id }))}
                          title={col.label}
                          className={`w-6 h-6 rounded-full border-2 flex items-center justify-center cursor-pointer transition-transform ${
                            formState.color === col.id
                              ? 'border-slate-900 scale-110'
                              : 'border-white hover:scale-105'
                          }`}
                        >
                          <span className={`w-4 h-4 rounded-full ${col.dotClass}`} />
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Subcategories Management */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <div>
                  <h4 className="font-bold text-xs text-slate-900 font-['Space_Grotesk'] flex items-center gap-1.5">
                    <Layers className="w-4 h-4 text-indigo-600" />
                    <span>
                      Subcategories ({formState.subcategories.length})
                    </span>
                  </h4>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Optionally organize this category into focused subcategories.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end bg-white p-3 rounded-xl border border-slate-200">
                  <div className="sm:col-span-5">
                    <label className="block text-[10px] font-semibold text-slate-600 mb-1">
                      Subcategory Name
                    </label>
                    <input
                      type="text"
                      placeholder="Enter subcategory name..."
                      value={newSubName}
                      onChange={(e) => setNewSubName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddDraftSubcategory();
                        }
                      }}
                      className="w-full px-3 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <label className="block text-[10px] font-semibold text-slate-600 mb-1">
                      Optional Note
                    </label>
                    <input
                      type="text"
                      placeholder="Short note (optional)"
                      value={newSubDesc}
                      onChange={(e) => setNewSubDesc(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddDraftSubcategory();
                        }
                      }}
                      className="w-full px-3 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <button
                      type="button"
                      onClick={handleAddDraftSubcategory}
                      className="w-full px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Subcategory</span>
                    </button>
                  </div>
                </div>

                {formState.subcategories.length > 0 && (
                  <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
                    {formState.subcategories.map((sub, idx) => (
                      <div
                        key={sub.id}
                        className="flex items-center justify-between gap-2 p-2 rounded-xl bg-white border border-slate-200"
                      >
                        <div className="flex items-center gap-2 flex-1 min-w-0">
                          <span className="w-5 h-5 rounded-md bg-indigo-100 text-indigo-800 font-bold text-[10px] flex items-center justify-center shrink-0">
                            {idx + 1}
                          </span>
                          <input
                            type="text"
                            value={sub.name}
                            onChange={(e) => {
                              const nextName = e.target.value;
                              setFormState((prev) => ({
                                ...prev,
                                subcategories: prev.subcategories.map((item, i) =>
                                  i === idx ? { ...item, name: nextName } : item
                                ),
                              }));
                            }}
                            className="flex-1 min-w-0 px-2 py-1 bg-slate-50 border border-slate-200 rounded-lg font-semibold text-slate-900 focus:outline-none focus:border-indigo-500"
                          />
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => {
                              const arr = [...formState.subcategories];
                              [arr[idx - 1], arr[idx]] = [arr[idx], arr[idx - 1]];
                              setFormState((prev) => ({ ...prev, subcategories: arr }));
                            }}
                            className="p-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                            title="Move Up"
                          >
                            <ChevronUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === formState.subcategories.length - 1}
                            onClick={() => {
                              const arr = [...formState.subcategories];
                              [arr[idx], arr[idx + 1]] = [arr[idx + 1], arr[idx]];
                              setFormState((prev) => ({ ...prev, subcategories: arr }));
                            }}
                            className="p-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                            title="Move Down"
                          >
                            <ChevronDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setFormState((prev) => ({
                                ...prev,
                                subcategories: prev.subcategories.filter((_, i) => i !== idx),
                              }));
                            }}
                            className="p-1 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                            title="Remove Subcategory"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-3 flex justify-end gap-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => {
                    setModalOpen(false);
                    setEditingCategory(null);
                  }}
                  className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-blue-600 text-white font-semibold hover:bg-blue-700 shadow-xs flex items-center gap-2 disabled:opacity-50 cursor-pointer"
                >
                  {saving ? (
                    <>
                      <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <span>{editingCategory ? 'Save Category Changes' : 'Create Category'}</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      <ConfirmDialogModal
        isOpen={Boolean(deleteTarget)}
        title="Delete Course Category"
        message={
          deleteTarget
            ? (() => {
                const count = getCoursesForCategory(deleteTarget.name).length;
                return count > 0
                  ? `Are you sure you want to delete "${deleteTarget.name}"? ${count} existing ${
                      count === 1 ? 'course currently references' : 'courses currently reference'
                    } this category — those courses will remain intact, and you can reassign their category anytime.`
                  : `Are you sure you want to delete the category "${deleteTarget.name}"?`;
              })()
            : ''
        }
        confirmLabel="Delete Category"
        isProcessing={deleting}
        onConfirm={handleConfirmDelete}
        onClose={() => {
          if (!deleting) setDeleteTarget(null);
        }}
      />
    </div>
  );
};
