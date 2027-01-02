import React, { useEffect, useState } from 'react';
import { CheckCircle2, CreditCard } from 'lucide-react';
import { useAccountRules } from '../../hooks/useAccountRules';
import { fitnessHealthService } from '../../services/fitness/fitnessHealthService';
import type { ProgrammePage } from '../../services/fitness/fitnessListService';
import { myChildren } from '../../services/parentConsentService';
import { startOnlinePayment } from '../../services/paymentsService';
import { REFUND_RULE } from '../../services/fitness/refundRule';
import { formatUGX } from '../../services/shop/shopFormat';
import { cardSurface } from '../common/cardStyles';
import { useJoinFirst } from '../common/JoinServiceDialog';
import { fieldLabel, fieldSelect } from '../common/formStyles';
import { OnlinePaymentComingSoon, PaymentTestNotice, useOnlinePayment } from '../common/PaymentTestNotice';

const OFFICE = 'sportechinnovationsug@gmail.com';

/** Sportech Fitness, piece F15: buy a paid programme once, for oneself or for an own child. */
export const FitnessBuy: React.FC<{ page: ProgrammePage }> = ({ page }) => {
  const online = useOnlinePayment();
  const { isChild } = useAccountRules();
  const [children, setChildren] = useState<Array<{ id: string; name: string }>>([]);
  // '' = for oneself
  const [forWhom, setForWhom] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const { joinFirst, joinDialog } = useJoinFirst('sportech-fitness', page.name);

  useEffect(() => {
    if (isChild) return;
    let left = false;
    Promise.all([fitnessHealthService.children(), myChildren()])
      .then(([inFitness, all]) => {
        if (!left) setChildren(all.filter((c) => inFitness.some((f) => f.id === c.id)).map((c) => ({ id: c.id, name: c.child_name })));
      })
      .catch(() => undefined); // Without the list, people can still buy for themselves.
    return () => { left = true; };
  }, [isChild]);

  if (page.mine && children.length === 0) return null;
  if (isChild) {
    return (
      <section aria-label="Buy this programme" className={`${cardSurface} p-5 sm:p-6`}>
        <h3 className="text-[18px] font-extrabold">This programme costs {formatUGX(page.priceUgx)}</h3>
        <p className="mt-1 text-[15px] leading-relaxed">You can try the first training day for free. To open the other days, ask your parent or guardian. They sign in with their own account, open this programme and choose your name.</p>
      </section>
    );
  }

  const child = children.find((c) => c.id === forWhom) ?? (page.mine ? children[0] : undefined);
  const pay = async () => {
    setBusy(true);
    setError('');
    try {
      window.location.assign(await startOnlinePayment('fitness_programme', child ? `${page.id}_${child.id}` : page.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Online payment is not available right now.');
      setBusy(false);
    }
  };
  const mail = `mailto:${OFFICE}?subject=${encodeURIComponent(`Fitness programme: ${page.name}`)}&body=${encodeURIComponent(`I want to pay for the programme "${page.name}" (${formatUGX(page.priceUgx)}) in another way.\n\nThe email address of the Sportech account that needs the programme: `)}`;

  return (
    <section aria-label="Buy this programme" className={`${cardSurface} space-y-4 p-5 sm:p-6`}>
      {joinDialog}
      <div>
        <h3 className="text-[20px] font-extrabold">{page.mine ? 'Buy it for your child too' : 'Open the whole programme'}</h3>
        <p className="mt-1 text-[28px] font-extrabold leading-tight">{formatUGX(page.priceUgx)}<span className="ml-2 text-[15px] font-medium text-[#5E6168]">paid once</span></p>
        <ul className="mt-2 space-y-1.5 text-[15px]">
          {['All training days, videos and safety tips', 'You keep it, there is no monthly payment', ...(page.mine ? [] : ['Try the first training day for free before you pay'])].map((t) => <li key={t} className="flex items-start gap-2"><CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#0B7A3B]" aria-hidden="true" />{t}</li>)}
        </ul>
      </div>
      {children.length > 0 && (
        <div className="max-w-md">
          <label htmlFor="buy-for" className={fieldLabel}>Who is it for?</label>
          <select id="buy-for" value={child?.id ?? ''} onChange={(e) => { setForWhom(e.target.value); setError(''); }} className={fieldSelect()}>
            {!page.mine && <option value="">Me</option>}
            {children.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
      )}
      <p className="text-[14px] text-[#5E6168]">Please answer the health questions before you pay, so you know if training is safe for {child ? 'your child' : 'you'}.</p>
      <p className="text-[14px] text-[#5E6168]"><strong className="text-black">Refunds:</strong> {REFUND_RULE}</p>
      {online === 'open' && (
        <div className="space-y-2">
          <PaymentTestNotice />
          <button type="button" disabled={busy} onClick={() => joinFirst(() => void pay())} className="btn-primary min-h-[50px] w-full gap-2 px-6 text-[16px] disabled:opacity-60 sm:w-auto"><CreditCard className="h-5 w-5" aria-hidden="true" />{busy ? 'Opening Pesapal…' : `Pay now online · ${formatUGX(page.priceUgx)}`}</button>
          <p className="text-[13px] text-[#5E6168]">Mobile money or card through Pesapal. The programme opens as soon as the payment is confirmed.</p>
        </div>
      )}
      {online === 'coming_soon' && <OnlinePaymentComingSoon>For now, write to us and we tell you how to pay.</OnlinePaymentComingSoon>}
      {error && <p role="alert" className="rounded-[12px] bg-[#FBE9EA] p-3 text-[14px] font-medium text-[#A5131D]">{error}</p>}
      <p className="text-[14px]">Do you want to pay in another way? <a href={mail} className="font-semibold text-[#245BFF] underline">Write to us</a>. We open the programme when we have your payment.</p>
    </section>
  );
};
