import React from 'react';

/** Shown to someone under 18. Nothing about them is saved (task 10.5a). */
export const UnderAgeNotice: React.FC<{ onClose: () => void; closeLabel: string }> = ({ onClose, closeLabel }) => (
  <div role="status" className="space-y-3 text-sm leading-relaxed text-slate-700">
    <h3 className="text-lg font-bold text-black">Thank you for your interest in Sportech</h3>
    <p>
      At the moment you need to be 18 or over to have an account. Sign-up for young people, with a parent&rsquo;s or
      guardian&rsquo;s permission, is coming soon.
    </p>
    <p>You can still look around the courses, the Podcast and the Shop. A parent or guardian can create their own account.</p>
    <p className="text-[13px] text-slate-500">We did not save your date of birth or any other details from this form.</p>
    <button type="button" onClick={onClose} className="btn-primary min-h-[44px] w-full px-5 text-sm">
      {closeLabel}
    </button>
  </div>
);
