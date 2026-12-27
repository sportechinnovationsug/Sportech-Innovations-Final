import React from 'react';

const TEXT = {
  order: ['A parent or guardian orders for you.', 'You are under 18. Please ask them to order with their own account.'],
  pay: ['A parent or guardian pays for you.', 'You are under 18, so you cannot pay online. Please ask them to contact Sportech about the payment.'],
  chat: ['You can read, but not write here.', 'Your parent or guardian can allow messages in their Account settings, under My children.'],
} as const;

/** Tells a child, in plain words, what their account cannot do (task 10.5c). */
export const ChildLimitNote: React.FC<{ about: keyof typeof TEXT; className?: string }> = ({ about, className = '' }) => (
  <p role="note" className={`rounded-xl border border-[#E6E6E0] bg-white px-3 py-2 text-[13px] leading-relaxed text-black ${className}`}>
    <strong className="font-semibold">{TEXT[about][0]}</strong> {TEXT[about][1]}
  </p>
);
