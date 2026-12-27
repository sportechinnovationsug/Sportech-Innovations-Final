import React from 'react';
import { openHelp } from '../../help/openHelp';

/**
 * The Shop's rules on returns, refunds and warranty (task 10.5d), decided by the owner on
 * 27 December 2026. The Terms of Service (LegalPolicyModal) say the same in short: change both.
 * Ugandan law (Sale of Goods and Supply of Services Act) gives customers rights for faulty or
 * wrong goods that a shop cannot remove, so the last line must stay.
 */
const CONTACT = 'sportechinnovationsug@gmail.com';

const Block: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <div className="space-y-2 rounded-xl border border-stone-200 bg-[#FAF8F5] p-4">
    <h3 className="text-[15px] font-bold text-slate-900">{title}</h3>
    {children}
  </div>
);
const List: React.FC<{ items: React.ReactNode[] }> = ({ items }) => (
  <ul className="list-disc space-y-1.5 pl-5">
    {items.map((item, i) => <li key={i}>{item}</li>)}
  </ul>
);
const Rights = () => (
  <p className="font-semibold text-slate-900">These rules do not take away your rights under Ugandan law.</p>
);

const HowToReport = () => (
  <Block title="How to tell us">
    <ol className="list-decimal space-y-1.5 pl-5">
      <li>Write to <a href={`mailto:${CONTACT}`} className="inline-block max-w-full break-all font-semibold text-[#245BFF] underline underline-offset-4">{CONTACT}</a> within 7 days of receiving the product.</li>
      <li>Give your order number, say what is wrong and add a photo.</li>
      <li>We answer you and arrange the exchange. Please do not send anything back before we answer.</li>
    </ol>
  </Block>
);

export const ShopReturnsText: React.FC = () => (
  <div className="space-y-4 text-sm leading-relaxed text-slate-700">
    <Block title="If you change your mind">
      <p>Goods once sold are not returnable. Please check the product, the size and the colour before you order. We do not take a product back or refund it because you changed your mind or chose the wrong size.</p>
      <p>You can still cancel an order yourself while it is waiting to be prepared. If you already paid for it, you get your money back in full.</p>
    </Block>
    <Block title="If something is wrong with the product">
      <p>We exchange it when:</p>
      <List items={['it has a fault in how it was made;', 'it is not the product you ordered, or not as we described it;', 'it was broken when it reached you.']} />
      <p>Please tell us within 7 days of receiving it. Sportech pays the transport for the exchange.</p>
    </Block>
    <Block title="When you get your money back">
      <p>If we cannot exchange the product, for example because it is out of stock, we refund the price and the delivery fee within 7 days after we have checked it. We pay it by mobile money or in the way you paid.</p>
    </Block>
    <HowToReport />
    <Rights />
  </div>
);

export const ShopWarrantyText: React.FC = () => (
  <div className="space-y-4 text-sm leading-relaxed text-slate-700">
    <Block title="7 days for faults in how the product was made">
      <p>If you find such a fault, for example a sole that comes off or a seam that opens, tell us within 7 days of receiving the product. We exchange it and pay the transport. If we cannot exchange it, you get your money back.</p>
      <p>If the maker of the product gives a longer warranty, you keep that too.</p>
    </Block>
    <Block title="What is not covered">
      <List items={['normal wear from using the product;', 'damage from an accident;', 'damage from wrong use, wrong washing or a repair by someone else.']} />
    </Block>
    <HowToReport />
    <Rights />
  </div>
);

/** Shown at the checkout, so that customers know the rule before they order. */
export const ShopReturnsShortNote: React.FC<{ className?: string }> = ({ className = '' }) => (
  <p className={`text-[13px] leading-relaxed text-slate-700 ${className}`}>
    <strong className="font-semibold text-slate-900">Please check your order.</strong> We do not take products back because you changed your mind or chose the wrong size. A faulty, wrong or broken product is exchanged if you tell us within 7 days. <button type="button" onClick={() => openHelp('returns', 'shop')} className="font-semibold text-[#245BFF] underline underline-offset-4 cursor-pointer">Read the full rules</button>
  </p>
);
