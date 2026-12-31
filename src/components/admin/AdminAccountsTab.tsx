import React, { useState, useMemo } from 'react';
import {
  ShieldCheck,
  KeyRound,
  UserPlus,
  Sparkles,
  Eye,
  EyeOff,
  Copy,
  Check,
  Send,
  RefreshCw,
  Trash2,
  Ban,
  CheckCircle2,
  Lock,
  Mail,
  ShieldAlert,
  Crown,
  Building2,
  Layers,
  Edit3,
} from 'lucide-react';
import {
  AdminAccount,
  AdminCredentialVaultRecord,
  InnovationsServiceItem,
  ServiceId,
} from '../../types';
import { useAuth } from '../../context/AuthContext';
import { educationService } from '../../services/educationService';
import { getReadableErrorMessage } from '../../firebase/errors';
import { safeFormatDate, safeFormatDateTime } from '../../utils/safeHelpers';
import { PopupMessageNotice } from '../PopupMessageNotice';
import { SendAdminCredentialsModal } from './SendAdminCredentialsModal';
import {
  generateCryptographicPassword,
  PASSWORD_MIN_LENGTH,
  validateStrongPassword,
} from '../../utils/authSecurity';

const SUPER_ADMIN_EMAIL = 'sportechinnovationsug@gmail.com';

const ACADEMY_OPTIONS: Array<{ id: ServiceId; label: string }> = [
  { id: 'code-academy', label: 'Code Academy' },
  { id: 'athlete-education', label: 'Athlete Academy' },
  { id: 'coach-education', label: 'Coaches Academy' },
  { id: 'referees-academy', label: 'Referees Academy' },
];

interface AdminAccountsTabProps {
  admins: AdminAccount[];
  adminCredentials?: Record<string, AdminCredentialVaultRecord>;
  innovationsServices?: InnovationsServiceItem[];
  currentUserEmail?: string;
  currentUserUid?: string;
  onRefresh: () => Promise<void>;
  onAskConfirm: (opts: {
    title: string;
    message: string;
    confirmLabel?: string;
    onConfirm: () => Promise<void> | void;
  }) => void;
}

export const AdminAccountsTab: React.FC<AdminAccountsTabProps> = ({
  admins,
  innovationsServices = [],
  currentUserEmail,
  currentUserUid,
  onRefresh,
  onAskConfirm,
}) => {
  const {
    createAdminAccount,
    rotateAdminPassword,
    getAppDisplayName,
    getPlatformDisplayName,
  } = useAuth();

  // Create Admin Form State
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [title, setTitle] = useState('Platform & Operations Administrator');
  const [password, setPassword] = useState('');
  const [showCreatePassword, setShowCreatePassword] = useState(false);
  const [assignedPlatforms, setAssignedPlatforms] = useState<string[]>(['sportech-education']);
  const [assignedServices, setAssignedServices] = useState<ServiceId[]>([
    'code-academy',
    'athlete-education',
    'coach-education',
    'referees-academy',
  ]);
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);
  const [lastCreatedAdmin, setLastCreatedAdmin] = useState<AdminAccount | null>(null);

  // Inline Scope Editor State
  const [editingScopeAdminId, setEditingScopeAdminId] = useState<string | null>(null);
  const [editScopePlatforms, setEditScopePlatforms] = useState<string[]>([]);
  const [editScopeServices, setEditScopeServices] = useState<ServiceId[]>([]);
  const [savingScope, setSavingScope] = useState(false);
  const [downloadsBusyId, setDownloadsBusyId] = useState<string | null>(null);

  // Directory State
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [sendCredsModalState, setSendCredsModalState] = useState<{
    admin: AdminAccount | null;
  }>({ admin: null });
  const [sendingResetId, setSendingResetId] = useState<string | null>(null);

  const [statusBusyId, setStatusBusyId] = useState<string | null>(null);
  const [tabFeedback, setTabFeedback] = useState<string | null>(null);

  const platformOptions = useMemo(() => {
    const list: Array<{ id: string; label: string; hint: string }> = [
      {
        id: 'sportech-innovations',
        label: 'Sportech Innovations',
        hint: 'Parent Landing, 3-Line Menu & Services CMS',
      },
      {
        id: 'sportech-education',
        label: 'Sportech Education',
        hint: '4 Academies, Courses, Educators & Grading',
      },
      {
        id: 'sportech-podcast',
        label: 'Sportech Podcast',
        hint: 'Podcast Studio, Episodes, Highlights, Posters & Logo CMS',
      },
      {
        id: 'sportech-shop',
        label: 'Sportech Shop',
        hint: 'Products, Orders, Pickup Locations & Shop CMS',
      },
      {
        id: 'sportech-fitness',
        label: 'Sportech Fitness',
        hint: 'Logo and enquiries; more when it is ready',
      },
    ];
    innovationsServices
      .filter(
        (svc) =>
          svc.isActive !== false &&
          svc.id !== 'svc-sportech-education' &&
          svc.actionType !== 'enter_education' &&
          svc.id !== 'svc-sportech-podcast' &&
          svc.actionType !== 'enter_podcast' &&
          svc.id !== 'svc-sportech-shop' &&
          svc.actionType !== 'enter_shop'
      )
      .forEach((svc) => {
        list.push({
          id: svc.id,
          label: svc.title,
          hint: svc.tagline || 'Platform Service',
        });
      });
    return list;
  }, [innovationsServices]);

  const resolvePlatformName = (pid: string) => {
    if (pid === 'all') return 'All Sportech Platforms';
    const found = platformOptions.find((p) => p.id === pid);
    return found ? found.label : getPlatformDisplayName(pid);
  };

  const normalizedAdmins = useMemo(() => {
    const hasRoot = admins.some(
      (a) => a.email?.toLowerCase().trim() === SUPER_ADMIN_EMAIL.toLowerCase()
    );
    if (hasRoot) return admins;
    const syntheticRoot: AdminAccount = {
      id: currentUserUid || 'super_admin_root',
      uid: currentUserUid || 'super_admin_root',
      email: currentUserEmail || SUPER_ADMIN_EMAIL,
      displayName: 'Overall Super Admin',
      title: 'Overall Super Administrator',
      adminTier: 'super_admin',
      status: 'active',
      assignedServices: ['all'],
      assignedPlatforms: ['all'],
      createdBy: 'system_root',
      createdAt: new Date().toISOString(),
    };
    return [syntheticRoot, ...admins];
  }, [admins, currentUserEmail, currentUserUid]);

  const togglePlatform = (platformId: string) => {
    setAssignedPlatforms((prev) => {
      const cleaned = prev.filter((p) => p !== 'all');
      if (cleaned.includes(platformId)) {
        return cleaned.filter((p) => p !== platformId);
      }
      return [...cleaned, platformId];
    });
  };

  const selectAllPlatforms = () => {
    setAssignedPlatforms(['all']);
  };

  const includesEducationInCreate =
    assignedPlatforms.includes('all') || assignedPlatforms.includes('sportech-education');

  const toggleService = (svc: ServiceId) => {
    setAssignedServices((prev) =>
      prev.includes(svc) ? prev.filter((item) => item !== svc) : [...prev, svc]
    );
  };

  const selectAllAcademies = () => {
    setAssignedServices(ACADEMY_OPTIONS.map((a) => a.id));
  };

  const handleOpenEditScope = (admin: AdminAccount) => {
    const currPlats =
      admin.assignedPlatforms && admin.assignedPlatforms.length > 0
        ? admin.assignedPlatforms
        : ['sportech-education'];
    const currServs: ServiceId[] =
      !admin.assignedServices || admin.assignedServices.includes('all')
        ? ACADEMY_OPTIONS.map((a) => a.id)
        : (admin.assignedServices.filter((s) => s !== 'all') as ServiceId[]);
    setEditingScopeAdminId(admin.id);
    setEditScopePlatforms(currPlats);
    setEditScopeServices(currServs.length > 0 ? currServs : ACADEMY_OPTIONS.map((a) => a.id));
  };

  const handleSaveEditScope = async (admin: AdminAccount) => {
    if (editScopePlatforms.length === 0) {
      setFormError('Select at least one Sportech platform for this Admin.');
      return;
    }
    const includesEdu =
      editScopePlatforms.includes('all') || editScopePlatforms.includes('sportech-education');
    if (includesEdu && editScopeServices.length === 0) {
      setFormError('Select at least one academy under Sportech Education.');
      return;
    }
    setSavingScope(true);
    try {
      const normalizedServices: (ServiceId | 'all')[] = includesEdu
        ? editScopeServices.length === ACADEMY_OPTIONS.length
          ? ['all']
          : editScopeServices
        : ['all'];
      const normalizedPlatforms = editScopePlatforms.includes('all')
        ? ['all']
        : editScopePlatforms;

      await educationService.updateAdminScope(admin.id, normalizedPlatforms, normalizedServices);
      setTabFeedback(
        `Updated platform scope for ${admin.displayName} (${normalizedPlatforms.map(resolvePlatformName).join(', ')}).`
      );
      setEditingScopeAdminId(null);
      await onRefresh();
    } catch (err: any) {
      setFormError(getReadableErrorMessage(err, 'Could not update Admin platform assignment.'));
    } finally {
      setSavingScope(false);
    }
  };

  const handleToggleDownloads = async (admin: AdminAccount) => {
    const allowed = !admin.canDownloadContent;
    setDownloadsBusyId(admin.id);
    setFormError(null);
    try {
      await educationService.updateAdminDownloads(admin.id, allowed);
      setTabFeedback(allowed ? `${admin.displayName} may now download course content.` : `${admin.displayName} can no longer download course content.`);
      await onRefresh();
    } catch (err) {
      setFormError(getReadableErrorMessage(err, 'This could not be saved. Please try again.'));
    } finally {
      setDownloadsBusyId(null);
    }
  };

  const handleCreateAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    if (!displayName.trim() || !email.trim() || !password.trim()) {
      setFormError('Please enter the Admin full name, email address, and initial setup password.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setFormError('Please enter a valid email address (e.g. name@sportech.education).');
      return;
    }
    const pwEval = validateStrongPassword(password.trim(), [email.trim(), displayName.trim()]);
    if (!pwEval.valid) {
      setFormError(
        pwEval.errors[0] ||
          `Admin password must be at least ${PASSWORD_MIN_LENGTH} characters with uppercase, lowercase, number, and symbol.`
      );
      return;
    }
    if (assignedPlatforms.length === 0) {
      setFormError('Please assign at least one Sportech platform for this Administrator.');
      return;
    }
    if (includesEducationInCreate && assignedServices.length === 0) {
      setFormError('Please assign at least one academy under Sportech Education.');
      return;
    }

    setCreating(true);
    try {
      const normalizedScope: (ServiceId | 'all')[] = includesEducationInCreate
        ? assignedServices.length === ACADEMY_OPTIONS.length
          ? ['all']
          : assignedServices
        : ['all'];
      const normalizedPlatforms = assignedPlatforms.includes('all') ? ['all'] : assignedPlatforms;

      const res = await createAdminAccount({
        displayName: displayName.trim(),
        email: email.trim().toLowerCase(),
        password: password.trim(),
        title: title.trim() || 'Platform Administrator',
        assignedServices: normalizedScope,
        assignedPlatforms: normalizedPlatforms,
      });

      if (res.success && res.admin) {
        setLastCreatedAdmin(res.admin);
        setFormSuccess(
          `Admin account created for ${res.admin.displayName} (${res.admin.email}) scoped to ${normalizedPlatforms.map(resolvePlatformName).join(', ')}.${
            res.setupEmailSent ? ' A password setup link was dispatched automatically.' : ''
          }`
        );
        setDisplayName('');
        setEmail('');
        setPassword('');
        setTitle('Platform & Operations Administrator');
        setAssignedPlatforms(['sportech-education']);
        setAssignedServices(ACADEMY_OPTIONS.map((a) => a.id));
        await onRefresh();
      } else {
        setFormError(res.error || 'Could not create Administrator account.');
      }
    } catch (err: any) {
      setFormError(getReadableErrorMessage(err, 'Failed to provision Administrator account.'));
    } finally {
      setCreating(false);
    }
  };

  const handleCopyOnboardingGuide = async (admin: AdminAccount) => {
    const portalUrl = typeof window !== 'undefined' ? window.location.origin : 'https://sportech.education';
    const plats =
      admin.assignedPlatforms && admin.assignedPlatforms.length > 0
        ? admin.assignedPlatforms
        : ['sportech-education'];
    const platformLabel = plats.includes('all')
      ? 'All Sportech Platforms'
      : plats.map(resolvePlatformName).join(', ');
    const hasEdu = plats.includes('all') || plats.includes('sportech-education');
    const scopeLabel = !hasEdu
      ? 'N/A'
      : !admin.assignedServices || admin.assignedServices.includes('all')
      ? 'All 4 Sportech Academies'
      : admin.assignedServices.map((s) => getAppDisplayName(s)).join(', ');

    const text =
      `Sportech Administrator Account Onboarding\n` +
      `--------------------------------------------------\n` +
      `Name: ${admin.displayName}\n` +
      `Email: ${admin.email}\n` +
      `Role: Admin\n` +
      `Password Setup: Use the official password setup email link sent to your inbox\n` +
      `Assigned Platform(s): ${platformLabel}\n` +
      (hasEdu ? `Assigned Academies: ${scopeLabel}\n` : '') +
      `Portal: ${portalUrl}`;

    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(admin.id);
      setTimeout(() => setCopiedId(null), 3000);
    } catch {
      setFormError('Could not copy to clipboard automatically.');
    }
  };

  const handleSendPasswordResetLink = async (admin: AdminAccount) => {
    setSendingResetId(admin.id);
    setFormError(null);
    try {
      const res = await rotateAdminPassword(admin);
      if (res.success) {
        setTabFeedback(
          res.message || `Official single-use password reset email sent to ${admin.email}.`
        );
        await onRefresh();
      } else {
        setFormError(res.error || 'Could not dispatch password reset email.');
      }
    } catch (err: any) {
      setFormError(getReadableErrorMessage(err, 'Failed to send password reset email.'));
    } finally {
      setSendingResetId(null);
    }
  };

  const handleToggleSuspend = (admin: AdminAccount) => {
    const nextStatus = admin.status === 'suspended' ? 'active' : 'suspended';
    onAskConfirm({
      title: nextStatus === 'suspended' ? 'Suspend Administrator Access' : 'Reactivate Administrator Access',
      message:
        nextStatus === 'suspended'
          ? `Suspend "${admin.displayName}" (${admin.email})? They will immediately lose all Admin permissions and be blocked from signing in as an Admin until reactivated.`
          : `Reactivate Administrator access for "${admin.displayName}" (${admin.email})?`,
      confirmLabel: nextStatus === 'suspended' ? 'Suspend Admin' : 'Reactivate Admin',
      onConfirm: async () => {
        setStatusBusyId(admin.id);
        try {
          await educationService.updateAdminStatus(admin.id, nextStatus);
          setTabFeedback(
            nextStatus === 'suspended'
              ? `Suspended Administrator access for ${admin.displayName}.`
              : `Reactivated Administrator access for ${admin.displayName}.`
          );
          await onRefresh();
        } finally {
          setStatusBusyId(null);
        }
      },
    });
  };

  const handleRevokeAdmin = (admin: AdminAccount) => {
    onAskConfirm({
      title: 'Revoke Administrator Privileges',
      message: `Permanently revoke Administrator access and remove the issued password record for "${admin.displayName}" (${admin.email})? Their profile will be downgraded to Learner access.`,
      confirmLabel: 'Revoke Admin',
      onConfirm: async () => {
        setStatusBusyId(admin.id);
        try {
          await educationService.revokeAdminAccount(admin.id);
          setTabFeedback(`Revoked Administrator privileges for ${admin.displayName} (${admin.email}).`);
          await onRefresh();
        } finally {
          setStatusBusyId(null);
        }
      },
    });
  };

  const subAdminsCount = normalizedAdmins.filter(
    (a) => a.adminTier !== 'super_admin' && a.email?.toLowerCase() !== SUPER_ADMIN_EMAIL.toLowerCase()
  ).length;

  return (
    <div className="space-y-6">
      {/* Authority Notice Banner */}
      <div className="p-5 sm:p-6 rounded-3xl bg-linear-to-br from-slate-900 via-slate-900 to-blue-950 text-white border border-slate-800 shadow-lg space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-blue-600/20 border border-blue-400/40 text-blue-300 flex items-center justify-center shrink-0">
              <Crown className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider bg-amber-400/20 text-amber-200 border border-amber-400/30">
                  Overall Super Admin Vault
                </span>
                <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-500/20 text-emerald-200 border border-emerald-400/30">
                  Public Admin Registration Blocked
                </span>
              </div>
              <h2 className="text-lg sm:text-xl font-bold mt-1 text-white">
                Administrator Accounts &amp; Password Issuance
              </h2>
              <p className="text-xs text-slate-300 mt-1 leading-relaxed max-w-3xl">
                Only the Overall Super Admin (<span className="font-mono text-white">{SUPER_ADMIN_EMAIL}</span>) can create Administrator accounts, issue or rotate Admin passwords, suspend access, or revoke privileges. Users can no longer self-register as Administrators.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="px-3.5 py-2 rounded-2xl bg-white/10 border border-white/15 text-center">
              <div className="text-lg font-extrabold leading-none">{subAdminsCount}</div>
              <div className="text-[10px] text-slate-300 mt-1">Issued Admins</div>
            </div>
          </div>
        </div>
      </div>

      {tabFeedback && (
        <PopupMessageNotice
          variant="success"
          title="Super Admin Vault Updated"
          message={tabFeedback}
          onDismiss={() => setTabFeedback(null)}
        />
      )}

      {/* Main Split Grid: Create Form (Left) + Admin Vault Directory (Right) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* LEFT: Provision New Admin Form */}
        <div className="xl:col-span-5 p-5 sm:p-6 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
            <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-200 text-blue-700 flex items-center justify-center shrink-0">
              <UserPlus className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Create Admin &amp; Issue Password
              </h3>
              <p className="text-[11px] text-slate-500">
                Creates the login + active Admin role without signing you out.
              </p>
            </div>
          </div>

          {formError && (
            <PopupMessageNotice
              variant="error"
              title="Cannot Provision Admin"
              message={formError}
              onDismiss={() => setFormError(null)}
            />
          )}

          {formSuccess && (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-950 text-xs space-y-2.5">
              <div className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <p className="font-medium leading-relaxed">{formSuccess}</p>
              </div>
              {lastCreatedAdmin && (
                <button
                  type="button"
                  onClick={() =>
                    setSendCredsModalState({
                      admin: lastCreatedAdmin,
                    })
                  }
                  className="w-full py-2 px-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Send Onboarding Guide to {lastCreatedAdmin.displayName}</span>
                </button>
              )}
            </div>
          )}

          <form noValidate onSubmit={handleCreateAdmin} className="space-y-3.5 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Admin Full Name *
              </label>
              <input
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g. Sarah Namukasa"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Dedicated Admin Email Address *
              </label>
              <div className="relative">
                <Mail className="absolute left-3 top-2.5 w-3.5 h-3.5 text-slate-400" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin.name@sportech.education"
                  className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 font-mono focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                />
              </div>
              <p className="text-[10px] text-slate-500 mt-1">
                Must not already belong to a Learner or Educator account.
              </p>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Admin Title / Responsibility
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Operations & Admissions Admin"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
              />
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className="font-semibold text-slate-700">
                  Initial Setup Password * <span className="text-slate-400 font-normal">(min {PASSWORD_MIN_LENGTH} chars)</span>
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setPassword(generateCryptographicPassword(16));
                    setShowCreatePassword(true);
                  }}
                  className="px-2 py-0.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 font-semibold text-[10px] flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <Sparkles className="w-3 h-3" />
                  <span>Auto-Generate</span>
                </button>
              </div>
              <div className="relative">
                <Lock className="absolute left-3 top-2.5 w-3.5 h-3.5 text-slate-400" />
                <input
                  type={showCreatePassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="12+ chars with symbol, digit & mixed case"
                  className="w-full pl-8 pr-9 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 font-mono focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                />
                <button
                  type="button"
                  onClick={() => setShowCreatePassword(!showCreatePassword)}
                  className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                  aria-label={showCreatePassword ? 'Hide password' : 'Show password'}
                >
                  {showCreatePassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
              <p className="text-[10px] text-slate-500 mt-1">
                Passwords are never stored in plaintext. An official setup link is dispatched to the Admin&apos;s inbox.
              </p>
            </div>

            {/* Assigned Platforms Picker */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label className="font-semibold text-slate-700">Assigned Sportech Platform(s) *</label>
                <button
                  type="button"
                  onClick={selectAllPlatforms}
                  className={`text-[10px] font-bold hover:underline cursor-pointer ${
                    assignedPlatforms.includes('all') ? 'text-emerald-700' : 'text-blue-600'
                  }`}
                >
                  {assignedPlatforms.includes('all') ? '✓ All Platforms Selected' : 'Grant All Platforms'}
                </button>
              </div>
              <div className="space-y-1.5">
                {platformOptions.map((plat) => {
                  const checked = assignedPlatforms.includes('all') || assignedPlatforms.includes(plat.id);
                  const Icon = plat.id === 'sportech-innovations' ? Building2 : Layers;
                  return (
                    <button
                      key={plat.id}
                      type="button"
                      onClick={() => togglePlatform(plat.id)}
                      className={`w-full px-3 py-2 rounded-xl border text-left text-[11px] flex items-center justify-between gap-2 transition-all cursor-pointer ${
                        checked
                          ? 'bg-slate-900 border-slate-900 text-white shadow-2xs'
                          : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <span
                          className={`w-3.5 h-3.5 rounded flex items-center justify-center border shrink-0 ${
                            checked
                              ? 'bg-blue-500 border-blue-400 text-white'
                              : 'bg-white border-slate-300'
                          }`}
                        >
                          {checked && <Check className="w-2.5 h-2.5" />}
                        </span>
                        <Icon className="w-3.5 h-3.5 shrink-0 opacity-80" />
                        <span className="font-bold min-w-0 wrap-break-word">{plat.label}</span>
                      </span>
                      <span className={`text-[10px] min-w-0 wrap-break-word ${checked ? 'text-slate-300' : 'text-slate-500'}`}>
                        {plat.hint}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {includesEducationInCreate && (
              <div className="space-y-1.5 animate-in fade-in">
                <div className="flex items-center justify-between">
                  <label className="font-semibold text-slate-700">Assigned Education Academies *</label>
                  <button
                    type="button"
                    onClick={selectAllAcademies}
                    className="text-[10px] font-bold text-blue-600 hover:underline cursor-pointer"
                  >
                    Select All (4)
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {ACADEMY_OPTIONS.map((opt) => {
                    const checked = assignedServices.includes(opt.id);
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => toggleService(opt.id)}
                        className={`px-2.5 py-2 rounded-xl border text-left text-[11px] font-semibold flex items-center gap-2 transition-all cursor-pointer ${
                          checked
                            ? 'bg-blue-50 border-blue-500 text-blue-900 shadow-2xs'
                            : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        <span
                          className={`w-3.5 h-3.5 rounded flex items-center justify-center border shrink-0 ${
                            checked
                              ? 'bg-blue-600 border-blue-600 text-white'
                              : 'bg-white border-slate-300'
                          }`}
                        >
                          {checked && <Check className="w-2.5 h-2.5" />}
                        </span>
                        <span className="min-w-0 wrap-break-word">{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={creating}
              className="w-full py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-colors shadow-xs cursor-pointer disabled:opacity-50"
            >
              {creating ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Provisioning Admin...</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="w-4 h-4" />
                  <span>Create Admin &amp; Issue Password</span>
                </>
              )}
            </button>
          </form>
        </div>

        {/* RIGHT: Admin Directory & Security Controls */}
        <div className="xl:col-span-7 space-y-4">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Admin Directory &amp; Security Controls ({normalizedAdmins.length})
              </h3>
              <p className="text-[11px] text-slate-500">
                Manage Admin platform scope, 2FA posture, official password resets, or suspend/revoke access.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void onRefresh()}
              className="px-3 py-1.5 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Refresh Directory</span>
            </button>
          </div>

          <div className="space-y-3">
            {normalizedAdmins.map((admin) => {
              const isRoot =
                admin.adminTier === 'super_admin' ||
                admin.email?.toLowerCase().trim() === SUPER_ADMIN_EMAIL.toLowerCase();
              const isSuspended = admin.status === 'suspended';

              const adminPlats =
                admin.assignedPlatforms && admin.assignedPlatforms.length > 0
                  ? admin.assignedPlatforms
                  : isRoot
                  ? ['all']
                  : ['sportech-education'];
              const hasEduAccess = adminPlats.includes('all') || adminPlats.includes('sportech-education');

              const scopeText = !hasEduAccess
                ? null
                : !admin.assignedServices || admin.assignedServices.includes('all')
                ? 'All 4 Academies'
                : admin.assignedServices.map((s) => getAppDisplayName(s)).join(', ');

              const isEditingScope = editingScopeAdminId === admin.id;

              return (
                <div
                  key={admin.id}
                  className={`p-4 sm:p-5 rounded-2xl border transition-all space-y-3 ${
                    isRoot
                      ? 'bg-linear-to-r from-amber-50/80 via-white to-blue-50/50 border-amber-300 shadow-xs'
                      : isSuspended
                      ? 'bg-red-50/40 border-red-200'
                      : 'bg-white border-slate-200 shadow-xs'
                  }`}
                >
                  {/* Top Identity Row */}
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-sm text-slate-900">
                          {admin.displayName}
                        </span>
                        {isRoot ? (
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider bg-amber-100 text-amber-900 border border-amber-300 inline-flex items-center gap-1">
                            <Crown className="w-3 h-3 text-amber-700" />
                            <span>Overall Super User • Root Authority</span>
                          </span>
                        ) : (
                          <>
                            <span
                              className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider ${
                                isSuspended
                                  ? 'bg-red-100 text-red-800 border border-red-200'
                                  : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                              }`}
                            >
                              {isSuspended ? 'Suspended' : 'Active Admin'}
                            </span>
                            {admin.credentialsSentAt && (
                              <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                                Sent {safeFormatDate(admin.credentialsSentAt)}
                              </span>
                            )}
                          </>
                        )}
                      </div>

                      <div className="text-xs font-mono text-blue-700 break-all">{admin.email}</div>

                      {/* Assigned Platforms Badges */}
                      <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                        {adminPlats.map((pid) => (
                          <span
                            key={pid}
                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                              pid === 'all'
                                ? 'bg-slate-900 text-amber-300 border-slate-800'
                                : pid === 'sportech-innovations'
                                ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
                                : pid === 'sportech-education'
                                ? 'bg-blue-50 text-blue-800 border-blue-200'
                                : 'bg-teal-50 text-teal-800 border-teal-200'
                            }`}
                          >
                            {resolvePlatformName(pid)}
                          </span>
                        ))}
                      </div>

                      <div className="text-[11px] text-slate-600 flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span>{admin.title}</span>
                        {scopeText && (
                          <>
                            <span>•</span>
                            <span>{scopeText}</span>
                          </>
                        )}
                        {!isRoot && admin.createdAt && (
                          <>
                            <span>•</span>
                            <span>Provisioned {safeFormatDate(admin.createdAt)}</span>
                          </>
                        )}
                      </div>
                    </div>

                    {!isRoot && (
                      <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            isEditingScope
                              ? setEditingScopeAdminId(null)
                              : handleOpenEditScope(admin)
                          }
                          className={`px-2.5 py-1.5 rounded-xl border font-semibold text-[11px] flex items-center gap-1 cursor-pointer transition-colors ${
                            isEditingScope
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                          }`}
                        >
                          <Edit3 className="w-3 h-3" />
                          <span>{isEditingScope ? 'Close Scope' : 'Platforms'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setSendCredsModalState({
                              admin,
                            })
                          }
                          className="px-2.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-[11px] flex items-center gap-1 cursor-pointer transition-colors"
                        >
                          <Send className="w-3 h-3" />
                          <span>Send Onboarding</span>
                        </button>

                        <button
                          type="button"
                          disabled={statusBusyId === admin.id}
                          onClick={() => handleToggleSuspend(admin)}
                          className={`px-2.5 py-1.5 rounded-xl border font-semibold text-[11px] flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-50 ${
                            isSuspended
                              ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-300'
                              : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-300'
                          }`}
                        >
                          {isSuspended ? <CheckCircle2 className="w-3 h-3" /> : <Ban className="w-3 h-3" />}
                          <span>{isSuspended ? 'Reactivate' : 'Suspend'}</span>
                        </button>

                        <button
                          type="button"
                          disabled={statusBusyId === admin.id}
                          onClick={() => handleRevokeAdmin(admin)}
                          className="px-2.5 py-1.5 rounded-xl bg-white hover:bg-red-50 text-red-600 border border-red-200 font-semibold text-[11px] flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-50"
                          title="Revoke Administrator privileges"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Revoke</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {!isRoot && hasEduAccess && (
                    <label className="flex min-h-[44px] cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-[14px]">
                      <input
                        type="checkbox"
                        checked={admin.canDownloadContent === true}
                        disabled={downloadsBusyId === admin.id}
                        onChange={() => void handleToggleDownloads(admin)}
                        className="mt-0.5 h-5 w-5 shrink-0 accent-[#245BFF]"
                      />
                      <span className="min-w-0 text-slate-900">
                        <span className="block font-semibold">May download course content</span>
                        <span className="block text-[13px] text-slate-600">PDF notes and other lesson files. Learners, educators and other admins can only read and watch them in the app.</span>
                      </span>
                    </label>
                  )}

                  {/* Inline Platform Scope Editor */}
                  {!isRoot && isEditingScope && (
                    <div className="p-3.5 rounded-xl bg-blue-50/60 border border-blue-200 space-y-3 text-xs animate-in fade-in">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-900">Edit Platform Assignment</span>
                        <button
                          type="button"
                          onClick={() => setEditScopePlatforms(['all'])}
                          className="text-[10px] font-bold text-blue-700 hover:underline cursor-pointer"
                        >
                          Grant All Platforms
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {platformOptions.map((plat) => {
                          const active =
                            editScopePlatforms.includes('all') ||
                            editScopePlatforms.includes(plat.id);
                          return (
                            <button
                              key={plat.id}
                              type="button"
                              onClick={() =>
                                setEditScopePlatforms((prev) => {
                                  const cleaned = prev.filter((p) => p !== 'all');
                                  return cleaned.includes(plat.id)
                                    ? cleaned.filter((p) => p !== plat.id)
                                    : [...cleaned, plat.id];
                                })
                              }
                              className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer ${
                                active
                                  ? 'bg-slate-900 text-white border-slate-900'
                                  : 'bg-white text-slate-700 border-slate-300'
                              }`}
                            >
                              {active && <Check className="w-3 h-3" />}
                              <span>{plat.label}</span>
                            </button>
                          );
                        })}
                      </div>

                      {(editScopePlatforms.includes('all') ||
                        editScopePlatforms.includes('sportech-education')) && (
                        <div className="space-y-1">
                          <span className="text-[10px] font-bold text-slate-600 uppercase">
                            Sportech Education Academies
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            {ACADEMY_OPTIONS.map((opt) => {
                              const active = editScopeServices.includes(opt.id);
                              return (
                                <button
                                  key={opt.id}
                                  type="button"
                                  onClick={() =>
                                    setEditScopeServices((prev) =>
                                      prev.includes(opt.id)
                                        ? prev.filter((s) => s !== opt.id)
                                        : [...prev, opt.id]
                                    )
                                  }
                                  className={`px-2 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                                    active
                                      ? 'bg-blue-600 text-white border-blue-600'
                                      : 'bg-white text-slate-600 border-slate-300'
                                  }`}
                                >
                                  {opt.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingScopeAdminId(null)}
                          className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 text-[11px] font-semibold cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={savingScope}
                          onClick={() => void handleSaveEditScope(admin)}
                          className="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                        >
                          {savingScope ? 'Saving...' : 'Save Platform Scope'}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Account Security & Reset Row (Sub-admins only) */}
                  {!isRoot ? (
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 flex-wrap">
                          <KeyRound className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                          <span className="font-semibold text-slate-700">Security Posture:</span>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                              admin.mfaEnrolled
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : 'bg-amber-50 text-amber-800 border-amber-200'
                            }`}
                          >
                            {admin.mfaEnrolled ? '2FA Enrolled' : '2FA Not Enrolled'}
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleCopyOnboardingGuide(admin)}
                            className="px-2 py-0.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                          >
                            {copiedId === admin.id ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-600" />
                                <span>Copied Guide</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                <span>Copy Guide</span>
                              </>
                            )}
                          </button>
                        </div>

                        <button
                          type="button"
                          disabled={sendingResetId === admin.id}
                          onClick={() =>
                            onAskConfirm({
                              title: 'Send Official Password Reset Link',
                              message: `Dispatch an expiring single-use password reset email directly to "${admin.displayName}" (${admin.email})? Plaintext passwords are never stored or shared.`,
                              confirmLabel: 'Send Reset Email',
                              onConfirm: async () => {
                                await handleSendPasswordResetLink(admin);
                              },
                            })
                          }
                          className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer self-start sm:self-auto disabled:opacity-50"
                        >
                          <Send className="w-3 h-3" />
                          <span>
                            {sendingResetId === admin.id ? 'Sending Reset...' : 'Send Password Reset Link'}
                          </span>
                        </button>
                      </div>

                      {admin.passwordResetRequestedAt && (
                        <div className="text-[10px] text-slate-500">
                          Last password reset link dispatched: {safeFormatDateTime(admin.passwordResetRequestedAt)}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="px-3 py-2 rounded-xl bg-amber-50/70 border border-amber-200 text-[11px] text-amber-950 flex items-center justify-between gap-2 flex-wrap">
                      <span className="flex items-center gap-2">
                        <Lock className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                        <span>
                          Root Super User account — protected against deletion, suspension, or external modification.
                        </span>
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                          admin.mfaEnrolled
                            ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                            : 'bg-white text-amber-900 border-amber-300'
                        }`}
                      >
                        {admin.mfaEnrolled ? '2FA Enrolled' : 'Enable 2FA in Account Settings'}
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Send Admin Onboarding Modal */}
      <SendAdminCredentialsModal
        isOpen={Boolean(sendCredsModalState.admin)}
        admin={sendCredsModalState.admin}
        innovationsServices={innovationsServices}
        onClose={() => setSendCredsModalState({ admin: null })}
        onSentUpdate={(updated) => {
          setSendCredsModalState((prev) => ({ ...prev, admin: updated }));
          setTabFeedback(
            `Onboarding dispatch recorded for ${updated.displayName} (${updated.credentialsSentTo || updated.email}).`
          );
          void onRefresh();
        }}
      />
    </div>
  );
};
