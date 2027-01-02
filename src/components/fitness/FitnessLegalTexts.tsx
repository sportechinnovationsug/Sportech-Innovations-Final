import React from 'react';
import { REFUND_RULE } from '../../services/fitness/refundRule';

/** Sportech Fitness, piece F17a: its parts of the Privacy Policy and the Terms. Shown only to people who can open Fitness. */
export const FitnessPrivacyText: React.FC = () => (
  <>
    <h3 className="text-base font-bold text-slate-950">8. Sportech Fitness</h3>
    <p>
      <strong className="text-slate-950">Health questions.</strong> Before the first training we ask 7 questions about health.
      The answers stay on the screen of your phone or computer: we do not receive or save them. We keep only the date when the
      questions were finished, and we ask again after one year.
    </p>
    <p>
      <strong className="text-slate-950">What we keep.</strong> The trainings you finish (the programme, the day, the number of
      sets, how long it took and when), the results you save from fitness tests, and the programmes you bought. We use them to
      show you your progress and to open what you paid for. We do not sell them or use them for advertising.
    </p>
    <p>
      <strong className="text-slate-950">Who sees it.</strong> Only you see your trainings and test results. Our Fitness team sees
      who bought which programme and, to decide about a refund, how many training days were finished after paying. For a child, the
      parent or guardian answers the health questions, sees how many trainings the child finished and when the last one was, and can
      stop Fitness at any time under My children.
    </p>
    <p>
      <strong className="text-slate-950">Deleting.</strong> You can delete a test result yourself. When an account is deleted, its
      trainings, test results, programmes and the date of the health questions are deleted too. The record of a payment stays in
      our books.
    </p>
    <p>
      <strong className="text-slate-950">Videos.</strong> The training videos are on YouTube. Preview pictures come from YouTube,
      and the video loads when you press play. Google then receives technical details such as your internet address, under its own
      privacy policy.
    </p>
  </>
);

export const FitnessTermsText: React.FC = () => (
  <>
    <h3 className="text-base font-bold text-slate-950">5. Sportech Fitness</h3>
    <p>
      <strong className="text-slate-950">Training safely.</strong> The programmes and tests are general training for healthy people.
      They are not medical advice and do not replace a doctor. Answer the health questions truthfully. If you are ill, injured or
      pregnant, or if the questions tell you so, ask a doctor before you train. Stop when something hurts, or when you feel dizzy or
      very short of breath. Under 18, a parent or guardian must have allowed Fitness.
    </p>
    <p>
      <strong className="text-slate-950">Paid programmes.</strong> A programme is paid once, for one account, and there is no monthly
      payment. The first training day is free to try. The whole programme opens once Pesapal has confirmed the payment and the amount
      matches the price, or when an administrator confirms a payment made in another way. When we
      improve a programme or take it off the list, you keep the last checked version. If something in it may not be safe, we can close it
      until it is checked again. Programmes and videos are for your own
      training: please do not copy, share or sell them.
    </p>
    <p>
      <strong className="text-slate-950">Refunds for Fitness programmes.</strong> {REFUND_RULE} If a parent bought it for a child, the
      training days of the child count. You always get the full amount back if you paid twice, or if the payment opened nothing new.
      After a refund the programme closes; what you already trained stays in My fitness. This does not take away your rights under
      Ugandan law.
    </p>
  </>
);
