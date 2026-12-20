import React, { useState, useEffect, useRef } from 'react';
import { useDialogA11y } from '../hooks/useDialogA11y';
import {
  X,
  Mail,
  Lock,
  User,
  AlertCircle,
  CheckCircle2,
  ArrowRight,
  Eye,
  EyeOff,
  UserPlus,
  LogIn,
  KeyRound,
  ShieldAlert,
  ShieldCheck,
  Code2,
  GraduationCap,
  Trophy,
  BookOpen,
  Scale,
  MailCheck,
  RefreshCw,
  Building2,
  Layers,
  Mic,
  ShoppingBag,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { auth } from '../backend/compat/instances';
import { getActionableErrorDetails } from '../firebase/errors';
import { InnovationsServiceItem, ServiceId } from '../types';
import { educationService } from '../services/educationService';
import { PopupMessageNotice } from './PopupMessageNotice';
import {
  fieldButtonRight,
  fieldErrorText,
  fieldIconLeft,
  fieldInput,
  fieldLabel,
  fieldLabelNote,
  fieldSelect,
  fieldWrap,
} from './common/formStyles';
import { dispatchRuntimeNotice } from '../utils/safeHelpers';
import {
  GENERIC_LOGIN_ERROR,
  GENERIC_RESET_MESSAGE,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  validateStrongPassword,
} from '../utils/authSecurity';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialMode?: 'signin' | 'signup' | 'reset';
  initialService?: ServiceId | null;
  initialRole?: 'learner' | 'educator' | 'admin';
  initialAdminPlatform?: string;
  initialPlatform?: string;
  onAuthSuccess?: (
    service: ServiceId,
    role: 'learner' | 'educator' | 'admin',
    adminPlatform?: string,
    targetPlatform?: string
  ) => void;
}

const INFRA_AUTH_ERROR_CODES = new Set([
  'auth/unauthorized-domain',
  'auth/operation-not-allowed',
  'auth/popup-timeout',
  'auth/network-timeout',
  'auth/network-request-failed',
  'auth/web-storage-unsupported',
  'auth/unauthorized-continue-uri',
  'auth/invalid-continue-uri',
  'resource-exhausted',
  'quota-exceeded',
]);

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  initialMode = 'signin',
  initialService = 'code-academy',
  initialRole = 'learner',
  initialAdminPlatform = 'sportech-education',
  initialPlatform,
  onAuthSuccess,
}) => {
  const {
    user,
    isAdmin,
    isEducator,
    requiresEmailVerification,
    mfaChallenge,
    cancelMfaChallenge,
    completeMfaSignIn,
    registerForApp,
    isRegisteredForApp,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    resendVerificationEmail,
    checkEmailVerification,
    resetPassword,
    logout,
  } = useAuth();

  const [mode, setMode] = useState<'signin' | 'signup' | 'reset' | 'verify-email'>(initialMode);
  const [selectedService, setSelectedService] = useState<ServiceId>(initialService || 'code-academy');
  const [selectedRole, setSelectedRole] = useState<'learner' | 'educator' | 'admin'>(initialRole || 'learner');
  const [selectedAdminPlatform, setSelectedAdminPlatform] = useState<string>(
    initialAdminPlatform || 'sportech-education'
  );
  const [selectedPlatform, setSelectedPlatform] = useState<string>(
    initialPlatform ||
      (initialAdminPlatform === 'sportech-podcast'
        ? 'sportech-podcast'
        : initialAdminPlatform === 'sportech-shop'
        ? 'sportech-shop'
        : 'sportech-education')
  );
  const [customServices, setCustomServices] = useState<InnovationsServiceItem[]>([]);

  const [emailOrUsername, setEmailOrUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [learnerCategory, setLearnerCategory] = useState('Youth Tech Innovator');
  const [showPassword, setShowPassword] = useState(false);
  const [honeypotWebsite, setHoneypotWebsite] = useState('');
  const formOpenedAtRef = useRef<number>(Date.now());
  const emailInputRef = useRef<HTMLInputElement>(null);
  const [mfaCode, setMfaCode] = useState('');
  const [mfaVerifying, setMfaVerifying] = useState(false);

  const [loading, setLoading] = useState(false);
  const [googleSigningIn, setGoogleSigningIn] = useState(false);
  const [checkingVerify, setCheckingVerify] = useState(false);
  const [resendingVerify, setResendingVerify] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [verificationEmail, setVerificationEmail] = useState('');
  const [errorState, setErrorState] = useState<string | null>(null);
  const setError = (msg: string | null) => {
    setErrorState(msg);
  };
  const reportCaughtAuthError = (err: unknown, fallback: string, customMessage?: string) => {
    const details = getActionableErrorDetails(err, fallback);
    const finalMessage = customMessage || details.message;
    const errorCode =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code || '').toLowerCase()
        : '';
    const rawError =
      err instanceof Error ? `${err.name}: ${err.message}` : typeof err === 'string' ? err : undefined;
    setErrorState(finalMessage);

    const isInfraError =
      INFRA_AUTH_ERROR_CODES.has(errorCode) ||
      (rawError || '').toLowerCase().includes('requests-from-referer') ||
      (rawError || '').toLowerCase().includes('unauthorized-domain');

    if (isInfraError) {
      const modeName =
        mode === 'signup'
          ? 'Account Registration'
          : mode === 'reset'
          ? 'Password Reset'
          : mode === 'verify-email'
          ? 'Email Verification'
          : 'Sign In';
      dispatchRuntimeNotice({
        ...details,
        locationLabel: details.locationLabel || `${modeName} Dialog`,
        message: finalMessage,
        technicalDetails: details.technicalDetails || rawError || finalMessage,
        userTaskPrompt:
          details.userTaskPrompt || 'Inspect authentication code, role selection, and user account record.',
        source: `AuthModal.${mode}`,
        errorCode: errorCode || undefined,
        rawError,
      });
    }
  };
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [unregisteredNotice, setUnregisteredNotice] = useState<{
    message: string;
    targetService: ServiceId;
    targetPlatform?: string;
    targetName: string;
    registeredServices: ServiceId[];
    registeredNames: string;
  } | null>(null);

  const resetState = () => {
    setError(null);
    setSuccessMsg(null);
    setUnregisteredNotice(null);
  };

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setTimeout(() => setResendCooldown((prev) => Math.max(0, prev - 1)), 1000);
    return () => clearTimeout(t);
  }, [resendCooldown]);

  useEffect(() => {
    if (!isOpen) return;
    if (initialService) {
      setSelectedService(initialService);
    }
    if (initialRole) {
      setSelectedRole(initialRole);
    }
    setSelectedAdminPlatform(initialAdminPlatform || 'sportech-education');
    setSelectedPlatform(
      initialPlatform ||
        (initialAdminPlatform === 'sportech-podcast'
          ? 'sportech-podcast'
          : initialAdminPlatform === 'sportech-shop'
          ? 'sportech-shop'
          : 'sportech-education')
    );
    void educationService
      .getInnovationsServices()
      .then((list) => setCustomServices(list))
      .catch(() => setCustomServices([]));

    if (initialRole !== 'admin' && user && requiresEmailVerification && initialMode !== 'reset') {
      setVerificationEmail(user.email || '');
      setMode('verify-email');
    } else if (initialRole === 'admin') {
      setMode(initialMode === 'reset' ? 'reset' : 'signin');
    } else {
      setMode(initialMode);
    }
    resetState();
    setHoneypotWebsite('');
    formOpenedAtRef.current = Date.now();
    setMfaCode('');
    cancelMfaChallenge();
    setLoading(false);
    setGoogleSigningIn(false);
    // Only initialize modal state when opened or initial props change, not mid-login when auth state flickers
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialService, initialRole, initialMode, initialAdminPlatform, initialPlatform]);

  // If user switches to signup mode, only Learners self-register (Educators & Admins use separate privileged credentials)
  useEffect(() => {
    if (mode === 'signup' && selectedRole !== 'learner') {
      setSelectedRole('learner');
    }
  }, [mode, selectedRole]);

  // Adjust default category based on service
  useEffect(() => {
    if (selectedService === 'code-academy') {
      setLearnerCategory('Youth Tech Innovator');
    } else if (selectedService === 'athlete-education') {
      setLearnerCategory('Competitive Athlete (Student)');
    } else if (selectedService === 'coach-education') {
      setLearnerCategory('Grassroots Coach');
    } else if (selectedService === 'referees-academy') {
      setLearnerCategory('Certified Match Official');
    }
  }, [selectedService]);

  const switchMode = (newMode: 'signin' | 'signup' | 'reset' | 'verify-email') => {
    resetState();
    setHoneypotWebsite('');
    formOpenedAtRef.current = Date.now();
    setMfaCode('');
    cancelMfaChallenge();
    setMode(newMode);
    if (newMode === 'signup' && selectedRole !== 'learner') {
      setSelectedRole('learner');
    }
  };

  const adminPlatformOptions = React.useMemo(() => {
    const base: { id: string; label: string; badge: string; icon: React.ComponentType<{ className?: string }> }[] = [
      {
        id: 'sportech-innovations',
        label: 'Sportech Innovations',
        badge: 'Parent HQ',
        icon: Building2,
      },
      {
        id: 'sportech-education',
        label: 'Sportech Education',
        badge: '4 Academies',
        icon: GraduationCap,
      },
      {
        id: 'sportech-podcast',
        label: 'Sportech Podcast',
        badge: 'Live',
        icon: Mic,
      },
      {
        id: 'sportech-shop',
        label: 'Sportech Shop',
        badge: 'Store',
        icon: ShoppingBag,
      },
    ];
    const extras = customServices.filter(
      (s) =>
        s.isActive !== false &&
        s.id !== 'svc-sportech-education' &&
        s.actionType !== 'enter_education' &&
        s.id !== 'svc-sportech-podcast' &&
        s.actionType !== 'enter_podcast' &&
        s.id !== 'svc-sportech-shop' &&
        s.actionType !== 'enter_shop'
    );
    extras.forEach((svc) => {
      base.push({
        id: svc.id,
        label: svc.title,
        badge: svc.status === 'live' ? 'Live' : svc.status === 'beta' ? 'Beta' : 'Soon',
        icon: Layers,
      });
    });
    return base;
  }, [customServices]);

  const getAdminPlatformLabel = (platformId: string) => {
    const found = adminPlatformOptions.find((p) => p.id === platformId);
    return found ? found.label : platformId;
  };

  const getServiceDisplayName = (id: ServiceId) => {
    switch (id) {
      case 'code-academy':
        return 'Sportech Code Academy';
      case 'athlete-education':
        return 'Sportech Athlete Academy';
      case 'coach-education':
        return 'Sportech Coaches Academy';
      case 'referees-academy':
        return 'Sportech Referees Academy';
    }
  };

  const isDedicatedAdminAuth = initialRole === 'admin';
  const activeTargetPlatform = selectedRole === 'admin' ? undefined : selectedPlatform;
  const isPodcastDestination = selectedRole !== 'admin' && selectedPlatform === 'sportech-podcast';
  const isShopDestination = selectedRole !== 'admin' && selectedPlatform === 'sportech-shop';
  const destinationDisplayName = isPodcastDestination
    ? 'Sportech Podcast'
    : isShopDestination
    ? 'Sportech Shop'
    : getServiceDisplayName(selectedService);

  const handleGoogleSignIn = async () => {
    resetState();
    setLoading(true);
    setGoogleSigningIn(true);
    try {
      const targetAdminPlat = selectedRole === 'admin' ? selectedAdminPlatform : undefined;
      await signInWithGoogle(
        selectedService,
        selectedRole === 'admin',
        mode === 'signup',
        targetAdminPlat,
        activeTargetPlatform
      );
      onAuthSuccess?.(selectedService, selectedRole, targetAdminPlat, activeTargetPlatform);
      onClose();
    } catch (err: any) {
      console.info('Google Sign In notice:', err?.code || 'auth-error');
      if (err?.code === 'auth/multi-factor-auth-required') {
        setMfaCode('');
        setError(null);
        return;
      }
      if (err?.code === 'auth/app-not-registered') {
        setUnregisteredNotice({
          message: err.message,
          targetService: err.targetService,
          targetPlatform: err.targetPlatform,
          targetName:
            err.targetName ||
            (err.targetPlatform === 'sportech-podcast'
              ? 'Sportech Podcast'
              : err.targetPlatform === 'sportech-shop'
              ? 'Sportech Shop'
              : getServiceDisplayName(err.targetService)),
          registeredServices: err.registeredServices || [],
          registeredNames: err.registeredNames || 'your registered app',
        });
        setError(null);
      } else {
        reportCaughtAuthError(err, 'Failed to sign in with Google. Please try again.');
      }
    } finally {
      setGoogleSigningIn(false);
      setLoading(false);
    }
  };

  const handleMfaSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    resetState();
    const cleanedOtp = mfaCode.replace(/\s+/g, '');
    if (!/^\d{6}$/.test(cleanedOtp)) {
      setError('Enter the 6-digit verification code from your authenticator app.');
      return;
    }
    setMfaVerifying(true);
    try {
      await completeMfaSignIn(cleanedOtp);
      const targetAdminPlat = selectedRole === 'admin' ? selectedAdminPlatform : undefined;
      setSuccessMsg('Two-factor authentication verified. Signing in...');
      setTimeout(() => {
        onAuthSuccess?.(selectedService, selectedRole, targetAdminPlat, activeTargetPlatform);
        onClose();
      }, 250);
    } catch (err: any) {
      reportCaughtAuthError(err, 'Verification code could not be confirmed. Please try again.');
    } finally {
      setMfaVerifying(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    resetState();

    const cleanInput = emailOrUsername.trim();
    if (!cleanInput) {
      setError(
        selectedRole === 'educator'
          ? isPodcastDestination
            ? 'Please enter your host username or email.'
            : 'Please enter your educator username or email.'
          : 'Please provide your email address.'
      );
      return;
    }

    if (mode === 'signup') {
      if (!displayName.trim()) {
        setError('Please provide your full name.');
        return;
      }
      const pwEval = validateStrongPassword(password, [cleanInput, displayName]);
      if (!pwEval.valid) {
        setError(
          pwEval.errors[0] ||
            `Password must be at least ${PASSWORD_MIN_LENGTH} characters with uppercase, lowercase, number, and symbol.`
        );
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match. Please verify.');
        return;
      }
    } else if (mode === 'signin') {
      if (!password) {
        setError('Please enter your password.');
        return;
      }
    }

    setLoading(true);

    try {
      if (mode === 'signin') {
        let signinWatchdog: ReturnType<typeof setTimeout> | undefined;
        const targetAdminPlat = selectedRole === 'admin' ? selectedAdminPlatform : undefined;
        const loggedInProfile = await Promise.race([
          signInWithEmail(
            cleanInput,
            password,
            selectedService,
            selectedRole === 'admin',
            selectedRole === 'educator',
            targetAdminPlat,
            activeTargetPlatform
          ),
          new Promise<never>((_, reject) => {
            signinWatchdog = setTimeout(() => {
              const timeoutErr = new Error(
                'Sign-in took too long to respond. Please check your internet connection and retry.'
              );
              (timeoutErr as { code?: string }).code = 'auth/network-timeout';
              reject(timeoutErr);
            }, 20000);
          }),
        ]).finally(() => {
          if (signinWatchdog !== undefined) clearTimeout(signinWatchdog);
        });

        const currentAuthUser = auth.currentUser;
        const isGoogle = Boolean(currentAuthUser?.providerData?.some((p) => p.providerId === 'google.com'));

        if (
          selectedRole === 'learner' &&
          loggedInProfile?.role === 'learner' &&
          currentAuthUser &&
          !currentAuthUser.emailVerified &&
          !isGoogle
        ) {
          setVerificationEmail(currentAuthUser.email || cleanInput);
          setMode('verify-email');
          setSuccessMsg('Please verify your email address before entering your account.');
          return;
        }

        const roleLabel =
          selectedRole === 'admin'
            ? 'Administrator'
            : selectedRole === 'educator'
            ? isPodcastDestination
              ? 'Host (Podcast Studio)'
              : 'Educator (Course Manager)'
            : isPodcastDestination
            ? 'Member'
            : isShopDestination
            ? 'Customer'
            : 'Learner';

        setSuccessMsg(
          selectedRole === 'admin'
            ? `Signed in to ${getAdminPlatformLabel(selectedAdminPlatform)} Admin Console!`
            : `Signed in to ${destinationDisplayName} as ${roleLabel}!`
        );
        setTimeout(() => {
          onAuthSuccess?.(selectedService, selectedRole, targetAdminPlat, activeTargetPlatform);
          onClose();
        }, 250);
      } else if (mode === 'signup') {
        const signupRes = await signUpWithEmail(
          cleanInput,
          password,
          displayName,
          selectedService,
          'learner',
          isPodcastDestination
            ? 'Sportech Podcast Member'
            : isShopDestination
            ? 'Sportech Shop Athlete & Club Customer'
            : learnerCategory,
          activeTargetPlatform,
          {
            honeypotValue: honeypotWebsite,
            formOpenedAtMs: formOpenedAtRef.current,
          }
        );
        if (!signupRes.emailVerified) {
          setVerificationEmail(signupRes.email);
          setMode('verify-email');
          if (signupRes.verificationSent) {
            setResendCooldown(30);
            setSuccessMsg(
              `Verification email sent to ${signupRes.email}! Click the verification link in your inbox, then click "I've Verified My Email" below.`
            );
          } else {
            setSuccessMsg(
              `Account registered for ${destinationDisplayName} (${signupRes.email}). Click "Resend Verification Email" below to receive your verification link.`
            );
          }
          return;
        }
        setSuccessMsg(`Account created and registered for ${destinationDisplayName}! Welcome.`);
        setTimeout(() => {
          onAuthSuccess?.(selectedService, 'learner', undefined, activeTargetPlatform);
          onClose();
        }, 250);
      } else if (mode === 'reset') {
        await resetPassword(cleanInput);
        setSuccessMsg(GENERIC_RESET_MESSAGE);
      }
    } catch (err: any) {
      console.info('Auth attempt status:', err?.code || 'auth-error');
      if (err?.code === 'auth/email-not-verified' && mode === 'signin' && cleanInput.includes('@')) {
        // Supabase: the account exists but its e-mail is not confirmed yet. Offer to resend the link.
        setVerificationEmail(cleanInput);
        setMode('verify-email');
        setError(null);
        setSuccessMsg('Your email address is not confirmed yet. Open the link we sent you, or resend it below.');
        return;
      }
      if (err?.code === 'auth/multi-factor-auth-required') {
        setMfaCode('');
        setError(null);
        return;
      }
      if (err?.code === 'auth/app-not-registered') {
        setUnregisteredNotice({
          message: err.message,
          targetService: err.targetService,
          targetPlatform: err.targetPlatform,
          targetName:
            err.targetName ||
            (err.targetPlatform === 'sportech-podcast'
              ? 'Sportech Podcast'
              : err.targetPlatform === 'sportech-shop'
              ? 'Sportech Shop'
              : getServiceDisplayName(err.targetService)),
          registeredServices: err.registeredServices || [],
          registeredNames: err.registeredNames || 'your registered app',
        });
        setError(null);
        return;
      }

      let customMsg: string | undefined;

      switch (err?.code) {
        case 'auth/user-not-found':
        case 'auth/wrong-password':
        case 'auth/invalid-credential':
        case 'auth/invalid-login-credentials':
          customMsg = GENERIC_LOGIN_ERROR;
          break;
        case 'auth/email-already-in-use':
          customMsg = 'An account with this email already exists. Click "Sign In" to continue or use "Forgot password?" if needed.';
          break;
        case 'auth/weak-password':
          customMsg = `Password is too weak. Use at least ${PASSWORD_MIN_LENGTH} characters including uppercase, lowercase, a number, and a symbol.`;
          break;
        case 'auth/invalid-email':
          customMsg = 'Please enter a valid email address or username.';
          break;
        case 'auth/missing-password':
          customMsg = 'Please enter your password.';
          break;
        case 'auth/rate-limited':
        case 'auth/too-many-requests':
          customMsg = err?.message || 'Too many authentication attempts. Please wait a moment and try again.';
          break;
        case 'auth/account-deleted':
          customMsg = err?.message || 'This account has been removed by an Administrator and can no longer be accessed.';
          break;
        case 'auth/account-suspended':
          customMsg = err?.message || 'This account is currently suspended. Please contact Sportech administration.';
          break;
        default:
          if (err?.message?.includes('INVALID_LOGIN_CREDENTIALS')) {
            customMsg = GENERIC_LOGIN_ERROR;
          }
          break;
      }
      reportCaughtAuthError(err, 'Something went wrong during authentication. Please try again.', customMsg);
    } finally {
      setLoading(false);
    }
  };

  const signupPasswordCheck = mode === 'signup'
    ? validateStrongPassword(password, [emailOrUsername, displayName])
    : null;
  // Only flag a mismatch once the confirmation is at least as long as the
  // password, so the field doesn't turn red while the person is still typing.
  const confirmMismatch =
    mode === 'signup' &&
    confirmPassword.length > 0 &&
    confirmPassword.length >= password.length &&
    confirmPassword !== password;

  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogA11y(dialogRef, { active: isOpen, onClose: onClose });
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/55 backdrop-blur-xs animate-in fade-in overflow-hidden">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-heading"
        className="relative w-full max-w-[440px] md:max-w-[780px] max-h-[calc(100dvh-1rem)] sm:max-h-[calc(100dvh-2rem)] overflow-y-auto lg:overflow-visible bg-white border border-slate-200 rounded-2xl shadow-2xl text-slate-900"
      >
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          className="absolute top-3 right-3 z-20 w-8 h-8 flex items-center justify-center rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-900 transition-colors cursor-pointer"
          aria-label="Close dialog"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="grid grid-cols-1 md:grid-cols-[276px_minmax(0,1fr)]">
          {/* LEFT PANEL: Brand, Destination Academy & Role Selector */}
          <div className="bg-slate-50/90 border-b md:border-b-0 md:border-r border-slate-200 p-3 sm:p-5 flex flex-col justify-between gap-2.5 md:gap-3">
            <div className="space-y-2 md:space-y-3 min-w-0">
              {/* Clean Editorial Header */}
              <div className="pr-8 md:pr-0">
                <p className="text-[11px] font-semibold text-[#245BFF] tracking-tight">
                  {selectedRole === 'admin'
                    ? getAdminPlatformLabel(selectedAdminPlatform)
                    : isPodcastDestination
                    ? 'Sportech Podcast'
                    : isShopDestination
                    ? 'Sportech Shop'
                    : 'Sportech Education'}
                </p>
                <h3
                  id="auth-modal-heading"
                  className="text-base sm:text-lg font-bold text-slate-900 tracking-tight leading-snug mt-0.5"
                >
                  {mfaChallenge
                    ? 'Two-Factor Verification'
                    : mode === 'reset'
                    ? 'Reset Account Password'
                    : mode === 'verify-email'
                    ? 'Verify Your Email'
                    : mode === 'signup'
                    ? isPodcastDestination
                      ? 'Join Sportech Podcast'
                      : isShopDestination
                      ? 'Create Shop Account'
                      : 'Create Learner Account'
                    : selectedRole === 'admin'
                    ? 'Sign In to Admin Panel'
                    : 'Sign In to Workspace'}
                </h3>
                <p className="hidden md:block text-[11px] text-slate-500 mt-1 leading-relaxed">
                  {mode === 'verify-email'
                    ? isPodcastDestination
                      ? 'Verify your email to join Sportech Podcast live discussions.'
                      : isShopDestination
                      ? 'Verify your email to complete orders and track shipments.'
                      : 'Verify your email to enter your academy.'
                    : selectedRole === 'admin'
                    ? 'Select the Sportech platform you want to administer, then sign in.'
                    : isPodcastDestination
                    ? 'Sign in or register to join Sportech Podcast broadcasts & live Q&A.'
                    : isShopDestination
                    ? 'Sign in or register to add gear to your bag, place orders, and track deliveries or pickups.'
                    : 'Choose your academy and role, then enter your credentials.'}
                </p>
              </div>

              {/* 1. Target Platform (Admin / Podcast) or Destination Academy (Learner/Educator) */}
              {selectedRole === 'admin' && mode !== 'signup' ? (
                <div className="space-y-2">
                  <span className="block text-[11px] font-semibold text-slate-600">
                    1. Target Admin Platform
                  </span>
                  <div className="grid grid-cols-1 gap-1.5 max-h-44 overflow-y-auto pr-0.5">
                    {adminPlatformOptions.map((plat) => {
                      const Icon = plat.icon;
                      const isActive = selectedAdminPlatform === plat.id;
                      return (
                        <button
                          key={plat.id}
                          type="button"
                          onClick={() => setSelectedAdminPlatform(plat.id)}
                          className={`px-2.5 py-2 rounded-xl border text-left transition-all flex items-center justify-between gap-2 min-w-0 cursor-pointer ${
                            isActive
                              ? 'border-slate-900 bg-slate-900 text-white font-bold shadow-2xs'
                              : 'bg-white border-slate-200 text-slate-700 hover:text-slate-900 hover:border-slate-300 font-medium'
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <Icon className="w-3.5 h-3.5 shrink-0" />
                            <span className="text-[11px] truncate">{plat.label}</span>
                          </span>
                          <span
                            className={`text-[9px] font-bold uppercase px-1.5 py-0.5 rounded shrink-0 ${
                              isActive ? 'bg-white/15 text-white' : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            {plat.badge}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {selectedAdminPlatform === 'sportech-education' && (
                    <div className="pt-1 space-y-1">
                      <span className="block text-[10px] font-semibold text-slate-500">
                        Starting Academy Focus
                      </span>
                      <div className="grid grid-cols-2 gap-1">
                        {[
                          { id: 'code-academy', label: 'Code' },
                          { id: 'athlete-education', label: 'Athlete' },
                          { id: 'coach-education', label: 'Coaches' },
                          { id: 'referees-academy', label: 'Referees' },
                        ].map((srv) => (
                          <button
                            key={srv.id}
                            type="button"
                            onClick={() => setSelectedService(srv.id as ServiceId)}
                            className={`px-2 py-1 rounded-lg border text-[10px] font-semibold transition-all cursor-pointer truncate ${
                              selectedService === srv.id
                                ? 'border-[#245BFF] bg-blue-50 text-[#1A46D6] font-bold'
                                : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                            }`}
                          >
                            {srv.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : isPodcastDestination ? (
                <div className="space-y-2">
                  <span className="block text-[11px] font-semibold text-slate-600">
                    1. Destination Platform
                  </span>
                  <div className="p-3 rounded-xl border border-violet-300 bg-violet-50/90 text-violet-950 flex items-center gap-2.5 shadow-2xs">
                    <div className="w-8 h-8 rounded-lg bg-violet-600 text-white flex items-center justify-center shrink-0">
                      <Mic className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold truncate">Sportech Podcast</div>
                      <div className="text-[10px] text-violet-700 truncate">
                        Live Broadcasts, Highlights &amp; Q&amp;A
                      </div>
                    </div>
                  </div>
                </div>
              ) : isShopDestination ? (
                <div className="space-y-2">
                  <span className="block text-[11px] font-semibold text-slate-600">
                    1. Destination Platform
                  </span>
                  <div className="p-3 rounded-xl border border-blue-200 bg-blue-50/90 text-slate-900 flex items-center gap-2.5 shadow-2xs">
                    <div className="w-8 h-8 rounded-lg bg-[#245BFF] text-white flex items-center justify-center shrink-0">
                      <ShoppingBag className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold truncate">Sportech Shop</div>
                      <div className="text-[10px] text-[#1A46D6] truncate">
                        Official Sports Gear, Kits &amp; Equipment
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <span className="block text-[11px] font-semibold text-slate-600">
                    1. Destination Academy
                  </span>
                  <div className="grid grid-cols-2 md:grid-cols-1 gap-1.5">
                    {[
                      { id: 'code-academy', label: 'Code Academy', icon: Code2, activeClass: 'border-[#245BFF] bg-blue-50/90 text-[#1A46D6]' },
                      { id: 'athlete-education', label: 'Athlete Academy', icon: GraduationCap, activeClass: 'border-[#245BFF] bg-blue-50/90 text-[#1A46D6]' },
                      { id: 'coach-education', label: 'Coaches Academy', icon: Trophy, activeClass: 'border-[#245BFF] bg-blue-50/90 text-[#1A46D6]' },
                      { id: 'referees-academy', label: 'Referees Academy', icon: Scale, activeClass: 'border-[#245BFF] bg-blue-50/90 text-[#1A46D6]' },
                    ].map((srv) => {
                      const Icon = srv.icon;
                      const isActive = selectedService === srv.id;
                      return (
                        <button
                          key={srv.id}
                          type="button"
                          onClick={() => setSelectedService(srv.id as ServiceId)}
                          className={`px-2.5 py-2 rounded-xl border text-left transition-all flex items-center gap-2 min-w-0 cursor-pointer ${
                            isActive
                              ? `${srv.activeClass} font-bold shadow-2xs`
                              : 'bg-white border-slate-200 text-slate-600 hover:text-slate-900 hover:border-slate-300 font-medium'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5 shrink-0" />
                          <span className="text-[11px] truncate whitespace-nowrap">{srv.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 2. Account Role */}
              {mode !== 'verify-email' && (
                <div className="space-y-1.5">
                  <span className="block text-[11px] font-semibold text-slate-600">
                    2. Account Role
                  </span>

                  {isDedicatedAdminAuth ? (
                    <>
                      <div className="py-2 px-3 rounded-xl bg-slate-900 text-white text-xs font-bold flex items-center gap-2 shadow-2xs">
                        <ShieldAlert className="w-4 h-4 text-sky-300 shrink-0" />
                        <span>Administrator Access</span>
                      </div>
                      <p className="text-[11px] text-slate-600 leading-snug bg-slate-100 border border-slate-200 rounded-xl px-2.5 py-2">
                        <strong>Restricted Admin Access:</strong> Sign in with the email and password issued exclusively by the Overall Super Admin.
                      </p>
                    </>
                  ) : isShopDestination ? (
                    <div className="space-y-1.5">
                      <div className="py-2 px-3 rounded-xl bg-[#245BFF] text-white text-xs font-bold flex items-center gap-2 shadow-2xs">
                        <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
                        <span>Shop Customer</span>
                      </div>
                      <p className="text-[11px] text-slate-500 leading-snug">
                        Sign in or register free to place gear orders &amp; track pickups or deliveries.
                      </p>
                    </div>
                  ) : (
                    <>
                      <div className="grid grid-cols-2 p-0.5 bg-slate-200/70 rounded-xl border border-slate-200 gap-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedRole('learner');
                            setError(null);
                          }}
                          className={`py-1.5 px-2 rounded-lg text-[11px] transition-all flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                            selectedRole === 'learner'
                              ? 'bg-[#245BFF] text-white shadow-2xs font-bold'
                              : 'text-slate-600 hover:text-slate-900 hover:bg-white/80 font-medium'
                          }`}
                        >
                          <User className="w-3.5 h-3.5 shrink-0" />
                          <span>{isPodcastDestination ? 'Member' : 'Learner'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setSelectedRole('educator');
                            setError(null);
                          }}
                          disabled={mode === 'signup'}
                          title={
                            mode === 'signup'
                              ? isPodcastDestination
                                ? 'Host accounts are provisioned by Administrators'
                                : 'Educator accounts are provisioned by Administrators'
                              : undefined
                          }
                          className={`py-1.5 px-2 rounded-lg text-[11px] transition-all flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 ${
                            mode === 'signup'
                              ? 'opacity-40 cursor-not-allowed text-slate-400'
                              : selectedRole === 'educator'
                              ? 'bg-indigo-600 text-white shadow-2xs font-bold cursor-pointer'
                              : 'text-slate-600 hover:text-slate-900 hover:bg-white/80 font-medium cursor-pointer'
                          }`}
                        >
                          <BookOpen className="w-3.5 h-3.5 shrink-0" />
                          <span>{isPodcastDestination ? 'Host' : 'Educator'}</span>
                        </button>
                      </div>

                      {/* Role-specific compact hint */}
                      {selectedRole === 'educator' && mode !== 'signup' ? (
                        <p className="text-[11px] text-slate-500 leading-snug">
                          {isPodcastDestination
                            ? 'Sign in with the Host credentials issued by an Administrator.'
                            : 'Sign in with the Educator username or email and password issued by an Administrator.'}
                        </p>
                      ) : mode === 'signup' ? (
                        <p className="text-[11px] text-slate-500 leading-snug">
                          {isPodcastDestination
                            ? 'Sign up free with your email or Google to unlock Sportech Podcast broadcasts, highlights, and episodes.'
                            : 'Public registration is for Learners only. Educator passwords are issued solely by Administrators.'}
                        </p>
                      ) : null}
                    </>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* RIGHT PANEL: Mode Switcher, Credentials Form & Google OAuth */}
          <div className="p-3 sm:p-5 md:p-6 flex flex-col justify-center min-w-0">
            {/* Mode Switcher */}
            {!mfaChallenge && mode !== 'reset' && mode !== 'verify-email' && !isDedicatedAdminAuth && (
              <div className="mb-2.5 md:mb-3 md:pr-8 grid grid-cols-2 p-0.5 bg-slate-100 rounded-xl border border-slate-200 text-xs font-semibold gap-0.5">
                <button
                  type="button"
                  onClick={() => switchMode('signin')}
                  className={`py-2 px-2.5 rounded-lg transition-all flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${
                    mode === 'signin'
                      ? 'bg-white text-slate-900 shadow-2xs font-bold border border-slate-200'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <LogIn className="w-3.5 h-3.5 shrink-0" />
                  <span>Sign In</span>
                </button>
                <button
                  type="button"
                  onClick={() => switchMode('signup')}
                  className={`py-2 px-2.5 rounded-lg transition-all flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${
                    mode === 'signup'
                      ? 'bg-[#245BFF] text-white shadow-2xs font-bold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <UserPlus className="w-3.5 h-3.5 shrink-0" />
                  <span>{isPodcastDestination || isShopDestination ? 'Get Started' : 'Register Learner'}</span>
                </button>
              </div>
            )}

            {/* Reset Password Back Link */}
            {mode === 'reset' && (
              <div className="mb-3">
                <button
                  type="button"
                  onClick={() => switchMode('signin')}
                  className="text-xs font-semibold text-[#245BFF] hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <ArrowRight className="w-3.5 h-3.5 rotate-180" />
                  <span>Back to Sign In</span>
                </button>
              </div>
            )}

            {/* Existing Signed-In Learner 1-Click App Enrollment */}
            {user &&
              !isAdmin &&
              !isEducator &&
              !requiresEmailVerification &&
              mode !== 'verify-email' &&
              selectedRole === 'learner' &&
              !isRegisteredForApp(selectedService, activeTargetPlatform) && (
              <div className="mb-3 p-2.5 rounded-xl bg-blue-50/80 border border-blue-200 text-xs text-blue-950 flex items-center justify-between gap-2.5">
                <div className="min-w-0">
                  <div className="font-semibold text-slate-900 truncate text-[11px]">{user.email}</div>
                  <div className="text-[10px] text-slate-600 truncate">
                    Unlock {destinationDisplayName}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={loading}
                  onClick={async () => {
                    setLoading(true);
                    try {
                      await registerForApp(selectedService, learnerCategory, activeTargetPlatform);
                      setSuccessMsg(`Account registered for ${destinationDisplayName}!`);
                      setTimeout(() => {
                        onAuthSuccess?.(selectedService, selectedRole, undefined, activeTargetPlatform);
                        onClose();
                      }, 800);
                    } catch (err: any) {
                      reportCaughtAuthError(err, 'Failed to register account for this platform.');
                    } finally {
                      setLoading(false);
                    }
                  }}
                  className="px-3 py-1.5 bg-[#245BFF] hover:bg-[#1A46D6] text-white rounded-lg font-semibold text-[11px] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                >
                  {loading ? 'Enrolling...' : '1-Click Enroll'}
                </button>
              </div>
            )}

            {/* Unregistered App Alert */}
            {unregisteredNotice && (
              <div className="mb-3 p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-xs space-y-2 animate-in fade-in">
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <h4 className="font-bold text-amber-900 text-xs">
                      Registration Required for {unregisteredNotice.targetName}
                    </h4>
                    <p className="text-[11px] text-amber-800 mt-0.5 leading-snug">
                      {unregisteredNotice.message}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      switchMode('signup');
                      setSelectedService(unregisteredNotice.targetService);
                      if (unregisteredNotice.targetPlatform) {
                        setSelectedPlatform(unregisteredNotice.targetPlatform);
                      }
                      setUnregisteredNotice(null);
                    }}
                    className="px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-[11px] flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <UserPlus className="w-3 h-3" />
                    <span>Register</span>
                  </button>

                  {unregisteredNotice.registeredServices.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedPlatform('sportech-education');
                        setSelectedService(unregisteredNotice.registeredServices[0]);
                        setUnregisteredNotice(null);
                      }}
                      className="px-3 py-1 rounded-lg bg-white border border-amber-300 text-amber-900 hover:bg-amber-100 font-semibold text-[11px] cursor-pointer transition-colors"
                    >
                      <span>Switch to {unregisteredNotice.registeredNames}</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Inline Error & Success Feedback Banners */}
            {errorState && (
              <PopupMessageNotice
                variant="error"
                title={
                  mode === 'signup'
                    ? 'Registration Issue'
                    : mode === 'reset'
                    ? 'Password Reset Issue'
                    : mode === 'verify-email'
                    ? 'Verification Notice'
                    : 'Sign-In Issue'
                }
                message={errorState}
                onDismiss={() => setErrorState(null)}
                className="mb-3"
              />
            )}

            {successMsg && (
              <PopupMessageNotice
                variant="success"
                title="Success"
                message={successMsg}
                onDismiss={() => setSuccessMsg(null)}
                className="mb-3"
              />
            )}

            {/* TWO-FACTOR AUTHENTICATION CHALLENGE SCREEN */}
            {mfaChallenge ? (
              <form noValidate onSubmit={handleMfaSubmit} className="space-y-3.5">
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-center space-y-2">
                  <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center mx-auto shadow-xs">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="font-bold text-slate-900 text-sm">Authenticator Code Required</h4>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                      Enter the 6-digit verification code from your authenticator app
                      {mfaChallenge.emailHint ? (
                        <>
                          {' '}for <strong className="text-slate-900">{mfaChallenge.emailHint}</strong>
                        </>
                      ) : null}.
                    </p>
                  </div>
                </div>

                <div>
                  <label htmlFor="sportech-auth-mfa" className={fieldLabel}>
                    6-Digit Verification Code *
                  </label>
                  <input
                    id="sportech-auth-mfa"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    required
                    value={mfaCode}
                    onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="000000"
                    className={fieldInput({ extra: 'text-center font-mono tracking-[0.4em]' })}
                  />
                </div>

                <div className="space-y-2">
                  <button
                    type="submit"
                    disabled={mfaVerifying || mfaCode.length !== 6}
                    className="w-full py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {mfaVerifying ? (
                      <RefreshCw className="w-4 h-4 animate-spin" />
                    ) : (
                      <ShieldCheck className="w-4 h-4" />
                    )}
                    <span>{mfaVerifying ? 'Verifying Code...' : 'Verify & Complete Sign In'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      cancelMfaChallenge();
                      setMfaCode('');
                      setError(null);
                    }}
                    className="w-full py-2 px-3 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 hover:text-slate-900 cursor-pointer"
                  >
                    Cancel &amp; Use Different Credentials
                  </button>
                </div>
              </form>
            ) : mode === 'verify-email' ? (
              <div className="space-y-3">
                <div className="p-4 rounded-xl bg-blue-50/70 border border-blue-200 text-center space-y-2">
                  <div className="w-10 h-10 rounded-xl bg-[#245BFF] text-white flex items-center justify-center mx-auto shadow-xs">
                    <MailCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="font-bold text-slate-900 text-sm">Check Your Email Inbox</h4>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                      Verification link sent to{' '}
                      <strong className="text-slate-900 break-all">{verificationEmail || user?.email || emailOrUsername}</strong>.
                      Open it (check Spam if needed), then continue below.
                    </p>
                  </div>
                </div>

                <div className="space-y-2">
                  <button
                    type="button"
                    disabled={checkingVerify}
                    onClick={async () => {
                      setError(null);
                      if (!user) {
                        // Not signed in yet (account waiting for e-mail confirmation): sign in now.
                        setEmailOrUsername(verificationEmail || emailOrUsername);
                        switchMode('signin');
                        setSuccessMsg('Once you have opened the confirmation link, sign in with your email and password.');
                        return;
                      }
                      setCheckingVerify(true);
                      try {
                        const verified = await checkEmailVerification();
                        if (verified) {
                          setSuccessMsg(`Email verified! Entering ${destinationDisplayName}...`);
                          setTimeout(() => {
                            onAuthSuccess?.(selectedService, selectedRole, undefined, activeTargetPlatform);
                            onClose();
                          }, 600);
                        } else {
                          setError('Your email is not verified yet. Please click the verification link in your email inbox, then try again.');
                        }
                      } catch (err: any) {
                        reportCaughtAuthError(err, 'Unable to check verification status. Please try again.');
                      } finally {
                        setCheckingVerify(false);
                      }
                    }}
                    className="w-full py-2.5 px-4 rounded-xl bg-[#245BFF] hover:bg-[#1A46D6] text-white font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {checkingVerify ? (
                      <RefreshCw className="w-4 h-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4" />
                    )}
                    <span>{checkingVerify ? 'Checking Verification...' : "I've Verified My Email — Continue"}</span>
                  </button>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={resendingVerify || resendCooldown > 0}
                      onClick={async () => {
                        setError(null);
                        setResendingVerify(true);
                        try {
                          const alreadyVerified = await resendVerificationEmail(verificationEmail || emailOrUsername);
                          if (alreadyVerified) {
                            setSuccessMsg(`Your email is already verified! Entering ${destinationDisplayName}...`);
                            setTimeout(() => {
                              onAuthSuccess?.(selectedService, selectedRole, undefined, activeTargetPlatform);
                              onClose();
                            }, 600);
                          } else {
                            setResendCooldown(30);
                            setSuccessMsg(`Fresh verification email sent to ${verificationEmail || user?.email || emailOrUsername}.`);
                          }
                        } catch (err: any) {
                          reportCaughtAuthError(err, 'Failed to resend verification email. Please wait a moment and try again.');
                        } finally {
                          setResendingVerify(false);
                        }
                      }}
                      className="py-2 px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <Mail className="w-3.5 h-3.5 text-[#245BFF]" />
                      <span className="truncate">
                        {resendingVerify
                          ? 'Sending...'
                          : resendCooldown > 0
                          ? `Resend (${resendCooldown}s)`
                          : 'Resend Email'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await logout({ redirectToLanding: false });
                        } catch {}
                        switchMode('signup');
                      }}
                      className="py-2 px-3 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 hover:text-slate-900 cursor-pointer"
                    >
                      Use Different Email
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <>
                <form noValidate onSubmit={handleSubmit} className="space-y-2 md:space-y-2.5 relative">
                  {/* Anti-automation honeypot field */}
                  <div
                    aria-hidden="true"
                    className="absolute -left-[9999px] w-px h-px overflow-hidden opacity-0 pointer-events-none"
                  >
                    <label htmlFor="sportech-website-field">Website</label>
                    <input
                      id="sportech-website-field"
                      type="text"
                      name="website"
                      tabIndex={-1}
                      autoComplete="off"
                      value={honeypotWebsite}
                      onChange={(e) => setHoneypotWebsite(e.target.value)}
                    />
                  </div>

                  {mode === 'signup' && (
                    <div className={`grid grid-cols-1 ${isPodcastDestination || isShopDestination ? '' : 'sm:grid-cols-2'} gap-2 md:gap-2.5`}>
                      <div className="min-w-0">
                        <label htmlFor="sportech-auth-name" className={fieldLabel}>
                          Full Name *
                        </label>
                        <div className={fieldWrap}>
                          <User className={fieldIconLeft} aria-hidden="true" />
                          <input
                            id="sportech-auth-name"
                            type="text"
                            autoComplete="name"
                            required
                            maxLength={80}
                            value={displayName}
                            onChange={(e) => setDisplayName(e.target.value)}
                            placeholder="Samuel Okello"
                            className={fieldInput({ iconLeft: true })}
                          />
                        </div>
                      </div>

                      {!isPodcastDestination && !isShopDestination && (
                        <div className="min-w-0">
                          <label htmlFor="sportech-auth-focus" className={fieldLabel}>
                            Learner Focus
                          </label>
                          <select
                            id="sportech-auth-focus"
                            value={learnerCategory}
                            onChange={(e) => setLearnerCategory(e.target.value)}
                            className={fieldSelect()}
                          >
                            <option value="Youth Tech Innovator">Youth Tech Innovator</option>
                            <option value="Competitive Athlete (Student)">Competitive Athlete</option>
                            <option value="Grassroots Coach">Grassroots Coach</option>
                            <option value="Certified Match Official">Match Official</option>
                            <option value="University / Diploma Learner">Diploma Learner</option>
                            <option value="General Learner">General Learner</option>
                          </select>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Email or Username */}
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="sportech-auth-email" className={fieldLabel}>
                        {selectedRole === 'educator'
                          ? isPodcastDestination
                            ? 'Host Username or Email *'
                            : 'Educator Username or Email *'
                          : 'Email Address *'}
                      </label>
                      {mode === 'signup' && (
                        <span className="mb-[6px] text-[12px] text-[#5E6168] truncate">
                          Verification email sent
                        </span>
                      )}
                    </div>
                    <div className={fieldWrap}>
                      {selectedRole === 'educator' ? (
                        <User className={fieldIconLeft} aria-hidden="true" />
                      ) : (
                        <Mail className={fieldIconLeft} aria-hidden="true" />
                      )}
                      <input
                        id="sportech-auth-email"
                        ref={emailInputRef}
                        autoComplete={selectedRole === 'educator' ? 'username' : 'email'}
                        type={selectedRole === 'educator' ? 'text' : 'email'}
                        required
                        maxLength={120}
                        value={emailOrUsername}
                        onChange={(e) => setEmailOrUsername(e.target.value)}
                        placeholder={
                          selectedRole === 'educator'
                            ? isPodcastDestination
                              ? 'host_username or host@sportech.com'
                              : 'arthur_educator or educator@sportech.com'
                            : 'name@example.com'
                        }
                        className={fieldInput({ iconLeft: true })}
                      />
                    </div>
                  </div>

                  {/* Passwords */}
                  {mode === 'signup' ? (
                    <div className="space-y-2">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 md:gap-2.5">
                        <div className="min-w-0">
                          <label htmlFor="sportech-auth-new-password" className={fieldLabel}>
                            Password * <span className={fieldLabelNote}>(min {PASSWORD_MIN_LENGTH})</span>
                          </label>
                          <div className={fieldWrap}>
                            <Lock className={fieldIconLeft} aria-hidden="true" />
                            <input
                              id="sportech-auth-new-password"
                              type={showPassword ? 'text' : 'password'}
                              required
                              maxLength={PASSWORD_MAX_LENGTH}
                              autoComplete="new-password"
                              value={password}
                              onChange={(e) => setPassword(e.target.value)}
                              placeholder="12+ chars"
                              className={fieldInput({ iconLeft: true, iconRight: true })}
                            />
                            <button
                              type="button"
                              onClick={() => setShowPassword(!showPassword)}
                              className={fieldButtonRight}
                              title={showPassword ? 'Hide password' : 'Show password'}
                              aria-label={showPassword ? 'Hide password' : 'Show password'}
                            >
                              {showPassword ? <EyeOff className="w-[16px] h-[16px]" /> : <Eye className="w-[16px] h-[16px]" />}
                            </button>
                          </div>
                        </div>

                        <div className="min-w-0">
                          <label htmlFor="sportech-auth-confirm-password" className={fieldLabel}>
                            Confirm Password *
                          </label>
                          <div className={fieldWrap}>
                            <KeyRound className={fieldIconLeft} aria-hidden="true" />
                            <input
                              id="sportech-auth-confirm-password"
                              aria-invalid={confirmMismatch || undefined}
                              aria-describedby={confirmMismatch ? 'sportech-auth-confirm-error' : undefined}
                              type={showPassword ? 'text' : 'password'}
                              required
                              maxLength={PASSWORD_MAX_LENGTH}
                              autoComplete="new-password"
                              value={confirmPassword}
                              onChange={(e) => setConfirmPassword(e.target.value)}
                              placeholder="Confirm password"
                              className={fieldInput({ iconLeft: true, invalid: confirmMismatch })}
                            />
                          </div>
                          {confirmMismatch && (
                            <p id="sportech-auth-confirm-error" className={fieldErrorText}>
                              Passwords don't match yet.
                            </p>
                          )}
                        </div>
                      </div>

                      {password.length > 0 && signupPasswordCheck && (
                        <div className="p-2 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                          <div className="flex items-center justify-between text-[10px]">
                            <span className="font-semibold text-slate-600">Password Strength</span>
                            <span
                              className={`font-bold uppercase ${
                                signupPasswordCheck.strength === 'strong'
                                  ? 'text-emerald-700'
                                  : signupPasswordCheck.strength === 'good'
                                  ? 'text-blue-700'
                                  : signupPasswordCheck.strength === 'fair'
                                  ? 'text-amber-700'
                                  : 'text-red-600'
                              }`}
                            >
                              {signupPasswordCheck.strength}
                            </span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
                            <div
                              className={`h-full transition-all duration-200 ${
                                signupPasswordCheck.strength === 'strong'
                                  ? 'bg-emerald-600'
                                  : signupPasswordCheck.strength === 'good'
                                  ? 'bg-blue-600'
                                  : signupPasswordCheck.strength === 'fair'
                                  ? 'bg-amber-500'
                                  : 'bg-red-500'
                              }`}
                              style={{ width: `${Math.min(100, Math.max(20, signupPasswordCheck.score * 25))}%` }}
                            />
                          </div>
                          {!signupPasswordCheck.valid && signupPasswordCheck.errors[0] && (
                            <p className="text-[10px] text-slate-600 leading-snug">
                              {signupPasswordCheck.errors[0]}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  ) : mode === 'signin' ? (
                    <div>
                      <div className="flex items-center justify-between">
                        <label htmlFor="sportech-auth-password" className={fieldLabel}>Password *</label>
                        <button
                          type="button"
                          onClick={() => switchMode('reset')}
                          className="mb-[6px] text-[13px] font-medium text-[#245BFF] hover:underline cursor-pointer"
                        >
                          Forgot password?
                        </button>
                      </div>
                      <div className={fieldWrap}>
                        <Lock className={fieldIconLeft} aria-hidden="true" />
                        <input
                          id="sportech-auth-password"
                          autoComplete="current-password"
                          type={showPassword ? 'text' : 'password'}
                          required
                          maxLength={PASSWORD_MAX_LENGTH}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="••••••••"
                          className={fieldInput({ iconLeft: true, iconRight: true })}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          className={fieldButtonRight}
                          title={showPassword ? 'Hide password' : 'Show password'}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                        >
                          {showPassword ? <EyeOff className="w-[16px] h-[16px]" /> : <Eye className="w-[16px] h-[16px]" />}
                        </button>
                      </div>
                    </div>
                  ) : null}

                  <button
                    type="submit"
                    disabled={loading}
                    className={`w-full mt-1 min-h-[44px] py-2.5 px-4 font-semibold text-[14px] rounded-[12px] transition-all shadow-xs flex items-center justify-center gap-2 disabled:opacity-50 text-white cursor-pointer whitespace-nowrap ${
                      selectedRole === 'educator'
                        ? 'bg-indigo-600 hover:bg-indigo-700'
                        : selectedRole === 'admin'
                        ? 'bg-slate-900 hover:bg-slate-800'
                        : 'bg-[#245BFF] hover:bg-[#1A46D6]'
                    }`}
                  >
                    {loading ? (
                      <span className="inline-block w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
                    ) : (
                      <>
                        <span className="truncate">
                          {mode === 'signin' &&
                            (isPodcastDestination && selectedRole === 'learner'
                              ? 'Sign In to Sportech Podcast'
                              : isShopDestination && selectedRole === 'learner'
                              ? 'Sign In to Sportech Shop'
                              : `Sign In as ${
                                  selectedRole === 'educator'
                                    ? isPodcastDestination
                                      ? 'Host'
                                      : 'Educator'
                                    : selectedRole === 'admin'
                                    ? 'Administrator'
                                    : 'Learner'
                                }`)}
                          {mode === 'signup' &&
                            (isPodcastDestination || isShopDestination
                              ? 'Get Started & Send Verification Email'
                              : 'Register & Send Verification Email')}
                          {mode === 'reset' && 'Send Password Reset Email'}
                        </span>
                        <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                      </>
                    )}
                  </button>
                </form>

                {/* Google OAuth */}
                {mode !== 'reset' && selectedRole !== 'educator' && (
                  <>
                    <div className="relative my-2.5">
                      <div className="absolute inset-0 flex items-center">
                        <div className="w-full border-t border-slate-200" />
                      </div>
                      <div className="relative flex justify-center text-[10px]">
                        <span className="bg-white px-2 text-slate-400 font-medium">Or continue with</span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleGoogleSignIn}
                      disabled={loading}
                      className="w-full min-h-[44px] py-2 px-4 bg-white hover:bg-[#F7F7F2] border border-[#C9CAC4] rounded-[12px] text-[14px] font-semibold text-black hover:text-slate-900 flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-60"
                    >
                      {googleSigningIn ? (
                        <>
                          <span className="inline-block w-3.5 h-3.5 border-2 border-[#245BFF] border-t-transparent rounded-full animate-spin shrink-0" />
                          <span>Waiting for Google Sign-In...</span>
                        </>
                      ) : (
                        <>
                          <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                            <path
                              fill="#2563eb"
                              d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                            />
                            <path
                              fill="#1d4ed8"
                              d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                            />
                            <path
                              fill="#3b82f6"
                              d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                            />
                            <path
                              fill="#1e40af"
                              d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                            />
                          </svg>
                          <span>Continue with Google</span>
                        </>
                      )}
                    </button>
                  </>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
