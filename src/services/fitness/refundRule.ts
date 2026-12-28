/** Sportech Fitness, piece F17a: the owner's refund rule for paid programmes (28 Dec 2026). */
export const REFUND_DAYS = 7;
export const REFUND_TRAINING_DAYS = 2;

/** One sentence for people, the same before paying, in the Help Centre and in the Terms. */
export const REFUND_RULE = `You may ask for a full refund within ${REFUND_DAYS} days of paying, if no more than ${REFUND_TRAINING_DAYS} training days after the free one were finished.`;

/** For an administrator: until when, how much was trained, and what the rule says. */
export const refundFacts = (openedAt: string, trainingDays: number, now: Date) => {
  const until = new Date(new Date(openedAt).getTime() + REFUND_DAYS * 864e5);
  const trained = trainingDays <= REFUND_TRAINING_DAYS;
  return {
    trained,
    inTime: now <= until,
    text: `${trainingDays === 0 ? 'No training day' : trainingDays === 1 ? '1 training day' : `${trainingDays} training days`} finished after the free one. ${
      trained
        ? `Full refund if asked for before ${until.toLocaleString('en-GB', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Kampala' })}.`
        : `More than ${REFUND_TRAINING_DAYS}, so the rule gives no refund.`
    }`,
  };
};
