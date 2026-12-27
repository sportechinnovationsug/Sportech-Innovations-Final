import React, { useCallback, useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useDialogA11y } from '../../hooks/useDialogA11y';
import { myParentRequests } from '../../services/parentConsentService';
import { ParentRequestsPanel } from '../admin/ParentRequestsPanel';
import { MyChildrenPanel } from './MyChildrenPanel';
import { ParentConsentForm } from './ParentConsentForm';

/** Sent by the age question once an adult has answered. */
export const AGE_CONFIRMED_EVENT = 'sportech:age-confirmed';

type Step = 'none' | 'welcome' | 'form' | 'agreed' | 'declined' | 'nothing' | 'admin' | 'children';

const openedWith = (name: string): boolean => {
  try {
    return new URLSearchParams(window.location.search).get(name) === '1';
  } catch {
    return false;
  }
};

/**
 * Opens by itself for a signed-in adult whose email address a child gave (task 10.5b), from the
 * link in the parent's email, and from the link in the email to Sportech.
 */
export const ParentConsentHost: React.FC<{ onSignIn: () => void; onAdminSignIn: () => void; onSignUp: () => void }> = ({ onSignIn, onAdminSignIn, onSignUp }) => {
  const { user, isAdmin } = useAuth();
  const uid = user?.emailVerified ? user.uid : null;
  const [fromEmail] = useState(() => openedWith('parent-consent'));
  const [forAdmin] = useState(() => openedWith('parent-requests'));
  const [forChildren] = useState(() => openedWith('my-children'));
  const [step, setStep] = useState<Step>(fromEmail || forAdmin || forChildren ? 'welcome' : 'none');
  const [requestId, setRequestId] = useState('');
  const [later, setLater] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closed = useRef(false);
  const close = useCallback(() => {
    closed.current = true;
    setLater(true);
    setStep('none');
  }, []);
  useDialogA11y(dialogRef, { active: step !== 'none', onClose: close });

  useEffect(() => {
    if (!uid) return;
    let active = true;
    // "Sign in" hides this window, so after the sign-in it opens again, unless the person closed it.
    const openIfIdle = (next: Step) => setStep((s) => (!closed.current && (s === 'welcome' || s === 'none') ? next : s));
    const look = () => {
      if (forAdmin) {
        // The role arrives a moment after the sign-in; until then the window stays closed.
        if (isAdmin) openIfIdle('admin');
        return;
      }
      myParentRequests()
        .then((rows) => {
          if (!active) return;
          if (rows.length > 0) {
            setRequestId(rows[0].id);
            setStep('form');
          } else if (forChildren) {
            openIfIdle('children');
          } else if (fromEmail) {
            openIfIdle('nothing');
          }
        })
        .catch(() => undefined);
    };
    look();
    window.addEventListener(AGE_CONFIRMED_EVENT, look);
    return () => {
      active = false;
      window.removeEventListener(AGE_CONFIRMED_EVENT, look);
    };
  }, [uid, isAdmin, forAdmin, forChildren, fromEmail]);

  if (step === 'none' || (later && step === 'welcome') || (step === 'welcome' && uid)) return null;

  const button = (text: string, onClick: () => void, primary = true) => (
    <button type="button" onClick={onClick} className={`${primary ? 'btn-primary' : 'btn-secondary'} min-h-[46px] w-full px-5 text-sm`}>{text}</button>
  );
  const goTo = (open: () => void) => () => {
    setStep('none');
    open();
  };

  return (
    <div className="fixed inset-0 z-[110] overflow-y-auto bg-slate-950/70 p-3 backdrop-blur-sm sm:p-6">
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-label={step === 'admin' ? 'Parent requests' : step === 'children' ? 'My children' : 'Permission for a child'} className={`relative mx-auto my-4 w-full ${step === 'admin' ? 'max-w-2xl' : 'max-w-lg'} rounded-2xl bg-white p-5 text-black shadow-2xl sm:p-7`}>
        <div className="mb-2 flex justify-end">
          <button type="button" onClick={close} aria-label="Close" className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"><X className="h-5 w-5" /></button>
        </div>
        {step === 'form' && <ParentConsentForm key={requestId} requestId={requestId} onDone={setStep} />}
        {step === 'admin' && <ParentRequestsPanel />}
        {step === 'children' && <MyChildrenPanel />}
        {step !== 'form' && step !== 'admin' && step !== 'children' && (
          <div className="space-y-4 text-sm leading-relaxed text-slate-700">
            {step === 'welcome' && (forAdmin ? (
              <><h2 className="text-xl font-bold text-black">Parent requests</h2><p>Please sign in with your administrator account.</p>{button('Sign in', goTo(onAdminSignIn))}</>
            ) : forChildren ? (
              <><h2 className="text-xl font-bold text-black">My children</h2><p>Please sign in with your own account, the one you used to give your permission.</p>{button('Sign in', goTo(onSignIn))}</>
            ) : (
              <>
                <h2 className="text-xl font-bold text-black">A young person asks for your permission</h2>
                <p>To protect children, only an adult with their own account can decide. Please use <strong className="text-black">the email address our message was sent to</strong>.</p>
                {button('Create my own account', goTo(onSignUp))}
                {button('I already have an account', goTo(onSignIn), false)}
              </>
            ))}
            {step === 'agreed' && <><h2 className="text-xl font-bold text-black">Thank you</h2><p>Sportech will call you on the number you gave. After that call we email you, and the child can create the account.</p>{button('Close', close)}</>}
            {step === 'declined' && <><h2 className="text-xl font-bold text-black">The request is deleted</h2><p>No account is created, and we keep nothing about this request.</p>{button('Close', close)}</>}
            {step === 'nothing' && <><h2 className="text-xl font-bold text-black">There is no open request</h2><p>There is no request for this email address, it was already answered, or it is older than 7 days. The child can ask again from the sign-up form.</p>{button('Close', close)}</>}
          </div>
        )}
      </div>
    </div>
  );
};
