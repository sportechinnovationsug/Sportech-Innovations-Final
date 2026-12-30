import React, { useState } from 'react';
import { CheckCircle2, Mail, MessageCircle, Phone } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { educationService } from '../../services/educationService';
import { shopSiteContentService } from '../../services/shop/shopSiteContent';
import { sanitizeDisplayNameInput, validateEmailAddress } from '../../utils/authSecurity';
import { sanitizeSafeHref, sanitizeTelHref } from '../../utils/safeHelpers';
import { fieldInput, fieldLabel, fieldLabelNote, fieldSelect } from '../common/formStyles';
import { HELP_TOPICS, findArticle, mayRead, type HelpTopicId } from '../../help/helpContent';

export const HELP_EMAIL = 'sportechinnovationsug@gmail.com';
/** The saved message may hold 2,000 characters. */
const MAX_MESSAGE = 2000;

const HINTS: Partial<Record<HelpTopicId, string>> = {
  shop: 'Your order number, and what is wrong. For a faulty product, say what you see; we will ask for a photo.',
  payments: 'The course or order number, the amount, the date and the confirmation code. Never your PIN.',
  learning: 'The name of the course and the module.',
  problems: 'Which page it was, what you pressed, what you saw, and which phone or computer you use.',
  fitness: 'The name of the programme or test, and what is wrong. Please do not write about your health.',
  safety: 'What happened, when, and where on the website.',
};

interface Props { topic: HelpTopicId; aboutId?: string; showFitness: boolean }

export const HelpContactForm: React.FC<Props> = ({ topic: firstTopic, aboutId, showFitness }) => {
  const { user, profile } = useAuth();
  const found = findArticle(aboutId);
  const about = found && mayRead(found.topic, showFitness) ? found : undefined;
  const [topic, setTopic] = useState<HelpTopicId>(about?.topic || (mayRead(firstTopic, showFitness) ? firstTopic : 'account'));
  const [name, setName] = useState(profile?.displayName || user?.displayName || '');
  const [email, setEmail] = useState(user?.email || '');
  const [message, setMessage] = useState('');
  const [error, setError] = useState<{ field: 'name' | 'email' | 'message' | 'form'; text: string } | null>(null);
  const [sending, setSending] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);

  const contact = shopSiteContentService.getSiteContent().contact;
  const whatsapp = (contact.whatsappNumber || '').replace(/\D/g, '');
  const whatsappUrl = whatsapp ? sanitizeSafeHref(`https://wa.me/${whatsapp}`) : '';
  const phoneUrl = contact.phone?.trim() ? sanitizeTelHref(contact.phone) : '';

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sending) return;
    const fail = (field: 'name' | 'email' | 'message', text: string) => {
      setError({ field, text });
      document.getElementById(`help-${field}`)?.focus();
    };
    const nameCheck = sanitizeDisplayNameInput(name);
    if (!nameCheck.valid) return fail('name', nameCheck.error || 'Please write your name.');
    const emailCheck = validateEmailAddress(email);
    if (!emailCheck.valid) return fail('email', 'Please write a correct email address, so that we can answer you.');
    if (message.trim().length < 10) return fail('message', 'Please tell us a little more, so that we can help you.');
    setError(null);
    setSending(true);
    const chosen = HELP_TOPICS.find((t) => t.id === topic)!;
    try {
      const result = await educationService.submitEnquiry({
        name: nameCheck.cleaned,
        email: emailCheck.normalized,
        serviceId: chosen.serviceId,
        subject: `Help: ${chosen.title}${about && about.topic === topic ? ` (${about.title})` : ''}`.slice(0, 140),
        message: message.trim().slice(0, MAX_MESSAGE),
        userType: 'Help Centre',
      });
      if (result.success) setSentTo(emailCheck.normalized);
      else setError({ field: 'form', text: result.message });
    } catch {
      setError({ field: 'form', text: `Your message was not sent. Check your internet and try again, or write to ${HELP_EMAIL}.` });
    } finally {
      setSending(false);
    }
  };

  if (sentTo) {
    return (
      <div role="status" className="rounded-[20px] border border-[#E2E2DC] bg-white p-5 sm:p-7 text-[15px] leading-relaxed text-[#3A3B40]">
        <CheckCircle2 className="mb-3 h-8 w-8 text-[#10803F]" aria-hidden="true" />
        <h2 className="text-[20px] font-bold text-black">We have your message</h2>
        <p className="mt-2">Our team answers by email to <strong className="text-black [overflow-wrap:anywhere]">{sentTo}</strong>. Please look in your Spam folder too.</p>
      </div>
    );
  }

  const invalid = (f: string) => error?.field === f;
  const errorText = (f: string) =>
    invalid(f) && <p id={`help-${f}-error`} role="alert" className="mt-1.5 text-[13px] font-semibold text-[#D21F2B]">{error!.text}</p>;

  return (
    <div className="space-y-4">
      <form noValidate onSubmit={send} className="space-y-4 rounded-[20px] border border-[#E2E2DC] bg-white p-5 sm:p-7">
        {about && <p className="text-[14px] text-[#5E6168]">About: <strong className="text-black">{about.title}</strong></p>}
        <div>
          <label htmlFor="help-topic" className={fieldLabel}>What is it about?</label>
          <select id="help-topic" value={topic} onChange={(e) => setTopic(e.target.value as HelpTopicId)} className={fieldSelect()}>
            {HELP_TOPICS.filter((t) => mayRead(t.id, showFitness)).map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
          </select>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="help-name" className={fieldLabel}>Your name</label>
            <input id="help-name" autoComplete="name" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} aria-invalid={invalid('name')} aria-describedby={invalid('name') ? 'help-name-error' : undefined} className={fieldInput({ invalid: invalid('name') })} />
            {errorText('name')}
          </div>
          <div>
            <label htmlFor="help-email" className={fieldLabel}>Your email address</label>
            <input id="help-email" type="email" inputMode="email" autoComplete="email" maxLength={120} value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={invalid('email')} aria-describedby={invalid('email') ? 'help-email-error' : undefined} className={fieldInput({ invalid: invalid('email') })} />
            {errorText('email')}
          </div>
        </div>
        <div>
          <label htmlFor="help-message" className={fieldLabel}>How can we help? <span className={fieldLabelNote}>({message.length} of {MAX_MESSAGE})</span></label>
          {HINTS[topic] && <p id="help-message-hint" className="mb-2 text-[13px] text-[#5E6168]">Useful to write: {HINTS[topic]}</p>}
          <textarea id="help-message" rows={6} maxLength={MAX_MESSAGE} value={message} onChange={(e) => setMessage(e.target.value)} aria-invalid={invalid('message')} aria-describedby={`${HINTS[topic] ? 'help-message-hint ' : ''}${invalid('message') ? 'help-message-error' : ''}`.trim() || undefined} className={fieldInput({ invalid: invalid('message'), extra: '!h-auto min-h-[150px] py-3 leading-relaxed' })} />
          {errorText('message')}
        </div>
        {!user && <p className="text-[13px] text-[#5E6168]">Are you under 18? Please ask a parent or guardian to write to us.</p>}
        {errorText('form')}
        <button type="submit" disabled={sending} className="btn-primary min-h-[48px] w-full px-6 text-[15px] sm:w-auto disabled:opacity-60">{sending ? 'Sending…' : 'Send message'}</button>
      </form>

      <div className="rounded-[20px] border border-[#E2E2DC] bg-white p-5 sm:p-7">
        <h2 className="text-[16px] font-bold text-black">Other ways to reach us</h2>
        <ul className="mt-2 space-y-1 text-[15px] font-semibold text-[#245BFF]">
          <li><a href={`mailto:${HELP_EMAIL}`} className="inline-flex min-h-[44px] items-center gap-2.5 break-all hover:underline"><Mail className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />{HELP_EMAIL}</a></li>
          {phoneUrl && <li><a href={phoneUrl} className="inline-flex min-h-[44px] items-center gap-2.5 hover:underline"><Phone className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />{contact.phone}</a></li>}
          {whatsappUrl && <li><a href={whatsappUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[44px] items-center gap-2.5 hover:underline"><MessageCircle className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />WhatsApp {contact.whatsappDisplay}</a></li>}
        </ul>
      </div>
    </div>
  );
};
