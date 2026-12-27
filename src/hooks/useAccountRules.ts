import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { myAccountRules, type AccountRules } from '../services/parentConsentService';

const NO_LIMITS: AccountRules = { isChild: false, mayChat: true };
let known: { uid: string; rules: Promise<AccountRules> } | null = null;

/**
 * What a child's account may not do (task 10.5c), so that the pages can say it before the
 * database refuses it. If this cannot be read, nothing is hidden: the database still decides.
 */
export function useAccountRules(): AccountRules {
  const { user } = useAuth();
  const uid = user?.emailVerified ? user.uid : null;
  const [rules, setRules] = useState<AccountRules>(NO_LIMITS);
  useEffect(() => {
    if (!uid) {
      known = null;
      setRules(NO_LIMITS);
      return;
    }
    let active = true;
    if (known?.uid !== uid) known = { uid, rules: myAccountRules() };
    known.rules
      .then((r) => active && setRules(r))
      .catch(() => {
        known = null;
        if (active) setRules(NO_LIMITS);
      });
    return () => {
      active = false;
    };
  }, [uid]);
  return rules;
}
