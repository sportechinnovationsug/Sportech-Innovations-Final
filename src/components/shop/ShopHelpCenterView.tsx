import { ShopReturnsText, ShopWarrantyText } from './ShopPolicyTexts';
import React, { useState, useEffect } from 'react';
import {
  ShoppingBag,
  Truck,
  RotateCcw,
  ShieldCheck,
  HelpCircle,
  Headphones,
  MessageCircle,
  Mail,
  ChevronDown,
  ChevronRight,
  Search,
  ExternalLink,
  CheckCircle,
  Send,
  AlertCircle,
} from 'lucide-react';
import { ShopHelpTab, ShopOrder } from '../../types';
import {
  shopSiteContentService,
  HelpCenterContent,
  DEFAULT_HELP_CONTENT,
} from '../../services/shop/shopSiteContent';
import { fetchAllShopOrders, fetchCustomerShopOrders } from '../../services/shop/shopProductsService';
import { formatUGX } from '../../services/shop/shopFormat';
import { educationService } from '../../services/educationService';
import { useAuth } from '../../context/AuthContext';
import { sanitizeSafeHref, sanitizeTelHref } from '../../utils/safeHelpers';

interface ShopHelpCenterViewProps {
  initialTab?: ShopHelpTab;
  onNavigateToCatalog: () => void;
  onNavigateToContact: () => void;
}

export const ShopHelpCenterView: React.FC<ShopHelpCenterViewProps> = ({
  initialTab = 'order',
  onNavigateToCatalog,
}) => {
  const { user, profile, isAdmin } = useAuth();
  const [activeTab, setActiveTab] = useState<ShopHelpTab>(initialTab);
  const [contactContent, setContactContent] = useState(() => shopSiteContentService.getSiteContent().contact);
  const [helpContent, setHelpContent] = useState<HelpCenterContent>(
    () => shopSiteContentService.getSiteContent().help || DEFAULT_HELP_CONTENT
  );

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    const handleUpdate = () => {
      const current = shopSiteContentService.getSiteContent();
      setContactContent(current.contact);
      setHelpContent(current.help || DEFAULT_HELP_CONTENT);
    };
    window.addEventListener('sportech_shop_site_content_updated', handleUpdate);

    shopSiteContentService
      .syncFromFirestore()
      .then((c) => {
        if (c?.contact) setContactContent(c.contact);
        if (c?.help) setHelpContent(c.help);
      })
      .catch(() => {});

    return () => {
      window.removeEventListener('sportech_shop_site_content_updated', handleUpdate);
    };
  }, []);

  // Order Tracking state
  const [trackQuery, setTrackQuery] = useState('');
  const [trackedOrder, setTrackedOrder] = useState<ShopOrder | null>(null);
  const [trackError, setTrackError] = useState<string | null>(null);
  const [isSearchingTrack, setIsSearchingTrack] = useState(false);

  // Live Help state
  const [chatMessages, setChatMessages] = useState<
    Array<{ sender: 'agent' | 'user'; text: string; time: string }>
  >([
    {
      sender: 'agent',
      text:
        helpContent.liveHelpGreeting ||
        'Welcome to Sportech Shop Support. How can we help you today?',
      time: 'Just now',
    },
  ]);
  const [chatInput, setChatInput] = useState('');

  // Send Message form
  const [msgSent, setMsgSent] = useState(false);
  const [msgSending, setMsgSending] = useState(false);
  const [msgError, setMsgError] = useState<string | null>(null);
  const [msgForm, setMsgForm] = useState({
    name: profile?.displayName || user?.displayName || '',
    phone: profile?.phoneNumber || '',
    email: user?.email || '',
    message: '',
  });

  // FAQ Accordion
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [faqSearch, setFaqSearch] = useState('');

  const ICON_MAP: Record<string, React.ReactNode> = {
    order: <ShoppingBag className="w-4 h-4" />,
    track: <Truck className="w-4 h-4" />,
    returns: <RotateCcw className="w-4 h-4" />,
    warranty: <ShieldCheck className="w-4 h-4" />,
    faqs: <HelpCircle className="w-4 h-4" />,
    live_help: <Headphones className="w-4 h-4" />,
    whatsapp: <MessageCircle className="w-4 h-4 text-emerald-500" />,
    message: <Mail className="w-4 h-4" />,
  };

  const HELP_TABS: Array<{ id: ShopHelpTab; label: string; icon: React.ReactNode; badge?: string }> = (
    helpContent.menuItems || DEFAULT_HELP_CONTENT.menuItems
  )
    .filter((it) => it.isActive !== false)
    .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0))
    .map((it) => ({
      id: it.id as ShopHelpTab,
      label: it.title,
      icon: ICON_MAP[it.id] || <HelpCircle className="w-4 h-4" />,
      badge: it.badge,
    }));

  const handleTrackSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = trackQuery.trim().toLowerCase();
    if (!q) return;

    setIsSearchingTrack(true);
    setTrackedOrder(null);
    setTrackError(null);

    try {
      const orders =
        user && !isAdmin
          ? await fetchCustomerShopOrders(user.uid)
          : await fetchAllShopOrders();

      const matched = orders.find(
        (o) =>
          o.orderNumber.toLowerCase() === q ||
          (o.id && o.id.toLowerCase() === q) ||
          (o.customerPhone && o.customerPhone.replace(/\s+/g, '').includes(q.replace(/\s+/g, '')))
      );

      if (matched) {
        setTrackedOrder(matched);
      } else {
        setTrackError(
          user
            ? `No order matching "${trackQuery.trim()}" was found on your account. Verify the SPT-XXXX code or contact our WhatsApp desk.`
            : 'No matching local order found. Sign in to inspect all saved orders under your athlete account.'
        );
      }
    } catch {
      setTrackError('Unable to check order status right now. Please contact our dispatch desk.');
    } finally {
      setIsSearchingTrack(false);
    }
  };

  const handleSendLiveMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    const userText = chatInput.trim();
    const newMsgs = [...chatMessages, { sender: 'user' as const, text: userText, time: 'Now' }];
    setChatMessages(newMsgs);
    setChatInput('');

    setTimeout(() => {
      const contactLine = contactContent.phone?.trim()
        ? ` You can also reach our support desk at ${contactContent.phone}.`
        : '';
      let reply =
        `Thank you for reaching out. Our support team will review your message.${contactLine}`;
      const lower = userText.toLowerCase();
      if (lower.includes('order') || lower.includes('track')) {
        reply =
          'To check your order status, open the Track Your Order tab and enter your order number or account phone number.';
      } else if (lower.includes('delivery') || lower.includes('pickup')) {
        reply =
          'Delivery and pickup station details are shown at checkout once products and pickup stations are configured.';
      }
      setChatMessages((prev) => [...prev, { sender: 'agent', text: reply, time: 'Just now' }]);
    }, 450);
  };

  const handleSupportMessageSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsgSending(true);
    setMsgError(null);
    try {
      const res = await educationService.submitEnquiry({
        name: msgForm.name.trim(),
        email: msgForm.email.trim() || 'shop-guest@sportechinnovations.org',
        phone: msgForm.phone.trim(),
        serviceId: 'sportech-shop',
        subject: 'Sportech Shop Help Desk Ticket',
        message: msgForm.message.trim(),
        userType: 'Help Center Ticket',
      });
      if (res.success) {
        setMsgSent(true);
      } else {
        setMsgError(res.message || 'Could not send message.');
      }
    } catch {
      setMsgError('Network issue sending ticket. Please try WhatsApp support.');
    } finally {
      setMsgSending(false);
    }
  };

  const faqsList = (
    helpContent.faqs && helpContent.faqs.length > 0 ? helpContent.faqs : DEFAULT_HELP_CONTENT.faqs
  ).filter((f) => f.isActive !== false);

  const filteredFaqs = faqsList.filter(
    (f) =>
      f.question.toLowerCase().includes(faqSearch.toLowerCase()) ||
      f.answer.toLowerCase().includes(faqSearch.toLowerCase()) ||
      (f.category || '').toLowerCase().includes(faqSearch.toLowerCase())
  );

  const whatsappDigits = (
    contactContent.whatsappNumber ||
    helpContent.whatsappNumber ||
    ''
  ).replace(/\D/g, '');
  const whatsappUrl = whatsappDigits
    ? `https://wa.me/${whatsappDigits}?text=${encodeURIComponent(
        'Hello Sportech Shop! I have an inquiry regarding an order or product.'
      )}`
    : '';

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-8 py-8 space-y-8">
      <div className="text-left pb-4 border-b border-stone-200">
        <div className="flex items-center gap-2">
          <span className="px-2.5 py-0.5 rounded text-[11px] font-bold bg-[#EEF3FF] text-[#245BFF] border border-blue-200 uppercase tracking-wider">
            Help &amp; Support Hub
          </span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight mt-1">
          {helpContent.bannerTitle || 'Sportech Shop Help Center'}
        </h1>
        {helpContent.bannerSubtitle && (
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            {helpContent.bannerSubtitle}
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Navigation Menu */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-stone-200 p-3 shadow-2xs space-y-1">
          <div className="px-3 py-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Help Services &amp; Pages
          </div>
          {HELP_TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                type="button"
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`w-full flex items-center justify-between p-3 rounded-xl text-xs font-semibold transition-all cursor-pointer text-left ${
                  isActive
                    ? 'bg-[#245BFF] text-white shadow-xs font-bold'
                    : 'text-slate-700 hover:bg-[#FAF8F5] hover:text-black'
                }`}
              >
                <div className="flex items-center gap-3">
                  <span className={isActive ? 'text-white' : 'text-slate-500'}>{tab.icon}</span>
                  <span>{tab.label}</span>
                </div>
                <div className="flex items-center gap-2">
                  {tab.badge && (
                    <span
                      className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full ${
                        isActive ? 'bg-white/20 text-white' : 'bg-[#EEF3FF] text-[#245BFF]'
                      }`}
                    >
                      {tab.badge}
                    </span>
                  )}
                  <ChevronRight className={`w-3.5 h-3.5 ${isActive ? 'text-white' : 'text-slate-400'}`} />
                </div>
              </button>
            );
          })}
        </div>

        {/* Right Panel */}
        <div className="lg:col-span-8 bg-white rounded-2xl border border-stone-200 p-6 sm:p-8 shadow-2xs text-left min-h-[460px]">
          {activeTab === 'order' && (
            <div className="space-y-6">
              <div className="flex items-center gap-3 pb-4 border-b border-stone-100">
                <div className="w-10 h-10 rounded-xl bg-[#EEF3FF] text-[#245BFF] flex items-center justify-center">
                  <ShoppingBag className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-black text-slate-900">How to Place an Order</h2>
                  <p className="text-xs text-slate-500">Fast, streamlined ordering in 4 simple steps</p>
                </div>
              </div>

              <div className="space-y-4">
                {[
                  {
                    step: '1',
                    title: 'Select Discipline & Equipment',
                    desc: 'Use the left sidebar or the "Select Sport" filter to find specialized gear for Football, Basketball, Athletics, Rugby, Tennis, and more.',
                  },
                  {
                    step: '2',
                    title: 'Choose Size & Specifications',
                    desc: 'Select your exact footwear size (EU 38–46) or equipment specs, check live inventory status, and click "Add to Bag".',
                  },
                  {
                    step: '3',
                    title: 'Choose Doorstep Delivery or Station Pick-up',
                    desc: `Enter your delivery address for rapid courier dispatch or select free Showroom Pick-up at ${contactContent.physicalAddress || 'our authorized station'}.`,
                  },
                  {
                    step: '4',
                    title: 'Confirm Order & Track Fulfillment',
                    desc: 'Receive an instant confirmation order code (SPT-XXXX) to track your delivery status in real time.',
                  },
                ].map((s) => (
                  <div
                    key={s.step}
                    className="flex items-start gap-3.5 p-3.5 rounded-xl bg-[#FAF8F5] border border-stone-200/80"
                  >
                    <span className="w-6 h-6 rounded-full bg-[#245BFF] text-white text-xs font-bold flex items-center justify-center shrink-0">
                      {s.step}
                    </span>
                    <div className="space-y-0.5">
                      <h3 className="text-xs font-bold text-slate-900">{s.title}</h3>
                      <p className="text-xs text-slate-600">{s.desc}</p>
                    </div>
                  </div>
                ))}
              </div>

              <div className="pt-2">
                <button
                  type="button"
                  onClick={onNavigateToCatalog}
                  className="btn-primary px-5 py-2.5 rounded-xl text-xs uppercase tracking-wider cursor-pointer"
                >
                  Start Shopping Equipment
                </button>
              </div>
            </div>
          )}

          {activeTab === 'track' && (
            <div className="space-y-6">
              <div className="flex items-center gap-3 pb-4 border-b border-stone-100">
                <div className="w-10 h-10 rounded-xl bg-[#EEF3FF] text-[#245BFF] flex items-center justify-center">
                  <Truck className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-black text-slate-900">Track Your Order</h2>
                  <p className="text-xs text-slate-500">Look up live dispatch status for your equipment order</p>
                </div>
              </div>

              <form onSubmit={handleTrackSubmit} className="space-y-3">
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Enter Order Number or Phone Number
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    required
                    placeholder="Order number or phone number"
                    value={trackQuery}
                    onChange={(e) => setTrackQuery(e.target.value)}
                    className="flex-1 text-xs px-3.5 py-2.5 rounded-xl border border-stone-200 bg-[#FAF8F5] focus:bg-white focus:border-[#245BFF] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={isSearchingTrack}
                    className="btn-primary px-5 py-2.5 rounded-xl text-xs uppercase tracking-wider cursor-pointer disabled:opacity-50"
                  >
                    {isSearchingTrack ? 'Searching...' : 'Track'}
                  </button>
                </div>
              </form>

              {trackError && (
                <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-center gap-2 font-medium">
                  <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
                  <span>{trackError}</span>
                </div>
              )}

              {trackedOrder && (
                <div className="p-5 rounded-2xl bg-[#FAF8F5] border border-blue-200 space-y-4">
                  <div className="flex items-center justify-between pb-3 border-b border-stone-200">
                    <div>
                      <div className="text-[11px] text-slate-500 font-semibold uppercase">Order Number</div>
                      <div className="text-sm font-black text-[#245BFF] font-mono">
                        {trackedOrder.orderNumber}
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 uppercase">
                      {trackedOrder.orderStatus}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-4 text-xs">
                    <div>
                      <span className="text-slate-500 block">Recipient:</span>
                      <span className="font-bold text-slate-800">{trackedOrder.customerName}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Total Amount:</span>
                      <span className="font-bold text-slate-900 tabular-nums">
                        {formatUGX(trackedOrder.totalAmount)}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Destination:</span>
                      <span className="font-bold text-slate-800">
                        {trackedOrder.fulfillmentType === 'pickup'
                          ? trackedOrder.pickupLocationName || 'Pickup Station'
                          : `${trackedOrder.district} · ${trackedOrder.deliveryAddress}`}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Fulfillment Method:</span>
                      <span className="font-bold text-[#245BFF] uppercase">
                        {trackedOrder.fulfillmentType === 'pickup' ? 'Station Pickup' : 'Courier Delivery'}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'returns' && (
            <div className="space-y-6">
              <div className="flex items-center gap-3 pb-4 border-b border-stone-100">
                <div className="w-10 h-10 rounded-xl bg-[#EEF3FF] text-[#245BFF] flex items-center justify-center">
                  <RotateCcw className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-black text-slate-900">Return &amp; Refund Policy</h2>
                  {helpContent.returnsPolicyDays && (
                    <p className="text-xs text-slate-500">
                      {helpContent.returnsPolicyDays} exchange window
                    </p>
                  )}
                </div>
              </div>

              {/* A text written in the admin pages replaces the standard rules. */}
              {!helpContent.returnsPolicySummary?.trim() ? <ShopReturnsText /> : (
              <div className="space-y-4 text-xs text-slate-600 leading-relaxed">
                <div className="p-4 rounded-xl bg-[#FAF8F5] border border-stone-200 space-y-2">
                  <h3 className="font-bold text-slate-900 text-sm">
                    {helpContent.returnsPolicyDays
                      ? `${helpContent.returnsPolicyDays} Return & Exchange Policy`
                      : 'Return & Exchange Policy'}
                  </h3>
                  <p>
                    {helpContent.returnsPolicySummary}
                  </p>
                </div>
              </div>
              )}
            </div>
          )}

          {activeTab === 'warranty' && (
            <div className="space-y-6">
              <div className="flex items-center gap-3 pb-4 border-b border-stone-100">
                <div className="w-10 h-10 rounded-xl bg-[#EEF3FF] text-[#245BFF] flex items-center justify-center">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-black text-slate-900">Product Warranty</h2>
                  {helpContent.warrantyPeriod && (
                    <p className="text-xs text-slate-500">
                      Coverage duration: {helpContent.warrantyPeriod}
                    </p>
                  )}
                </div>
              </div>

              {!helpContent.warrantySummary?.trim() ? <ShopWarrantyText /> : (
              <div className="space-y-4 text-xs text-slate-600 leading-relaxed">
                <div className="p-4 rounded-xl bg-[#EEF3FF]/60 border border-blue-200 space-y-2">
                  <h3 className="font-bold text-slate-900 text-sm">Warranty Coverage</h3>
                  <p>
                    {helpContent.warrantySummary}
                  </p>
                </div>
              </div>
              )}
            </div>
          )}

          {activeTab === 'faqs' && (
            <div className="space-y-6">
              <div className="flex items-center gap-3 pb-4 border-b border-stone-100">
                <div className="w-10 h-10 rounded-xl bg-[#EEF3FF] text-[#245BFF] flex items-center justify-center">
                  <HelpCircle className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-black text-slate-900">Frequently Asked Questions</h2>
                  <p className="text-xs text-slate-500">Store policies and ordering questions</p>
                </div>
              </div>

              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search questions..."
                  value={faqSearch}
                  onChange={(e) => setFaqSearch(e.target.value)}
                  className="w-full text-xs pl-10 pr-4 py-2.5 rounded-xl border border-stone-200 bg-[#FAF8F5] focus:bg-white focus:border-[#245BFF] focus:outline-none"
                />
              </div>

              <div className="space-y-3">
                {filteredFaqs.length === 0 ? (
                  <div className="p-6 rounded-xl bg-[#FAF8F5] border border-stone-200 text-center text-xs text-slate-500">
                    No FAQs published yet.
                  </div>
                ) : (
                  filteredFaqs.map((faq, idx) => {
                    const isOpen = openFaq === idx;
                    return (
                      <div
                        key={faq.id || idx}
                        className="border border-stone-200 rounded-xl overflow-hidden transition-all bg-white"
                      >
                        <button
                          type="button"
                          onClick={() => setOpenFaq(isOpen ? null : idx)}
                          className="w-full p-4 flex items-center justify-between text-left hover:bg-[#FAF8F5] cursor-pointer"
                        >
                          <span className="text-xs font-bold text-slate-900 pr-4">{faq.question}</span>
                          <ChevronDown
                            className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${
                              isOpen ? 'rotate-180 text-[#245BFF]' : ''
                            }`}
                          />
                        </button>
                        {isOpen && (
                          <div className="px-4 pb-4 text-xs text-slate-600 border-t border-stone-100 pt-3 bg-[#FAF8F5] leading-relaxed">
                            {faq.answer}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {activeTab === 'live_help' && (
            <div className="space-y-4 flex flex-col h-[460px]">
              <div className="flex items-center justify-between pb-3 border-b border-stone-100 shrink-0">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#EEF3FF] text-[#245BFF] flex items-center justify-center">
                    <Headphones className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-black text-slate-900">Live Help Desk</h2>
                    <p className="text-[11px] text-emerald-600 font-bold">
                      Customer Support
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveTab('whatsapp')}
                  className="text-xs text-emerald-600 font-bold hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <span>Switch to WhatsApp</span>
                  <ExternalLink className="w-3 h-3" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto space-y-3 p-3 rounded-xl bg-[#FAF8F5] border border-stone-200">
                {chatMessages.map((msg, i) => (
                  <div
                    key={i}
                    className={`flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-xs leading-relaxed ${
                        msg.sender === 'user'
                          ? 'bg-[#245BFF] text-white rounded-br-none shadow-xs'
                          : 'bg-white text-slate-800 border border-stone-200 rounded-bl-none shadow-2xs'
                      }`}
                    >
                      {msg.text}
                    </div>
                    <span className="text-[10px] text-slate-400 mt-1 px-1">{msg.time}</span>
                  </div>
                ))}
              </div>

              <form onSubmit={handleSendLiveMessage} className="flex gap-2 shrink-0">
                <input
                  type="text"
                  placeholder="Ask about gear specs, sizing, delivery to your area..."
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  className="flex-1 text-xs px-3.5 py-2.5 rounded-xl border border-stone-200 bg-[#FAF8F5] focus:bg-white focus:border-[#245BFF] focus:outline-none"
                />
                <button
                  type="submit"
                  className="btn-primary px-4 py-2.5 rounded-xl text-xs uppercase tracking-wider cursor-pointer flex items-center gap-1.5"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Send</span>
                </button>
              </form>
            </div>
          )}

          {activeTab === 'whatsapp' && (
            <div className="space-y-6">
              <div className="flex items-center gap-3 pb-4 border-b border-stone-100">
                <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                  <MessageCircle className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-black text-slate-900">Direct WhatsApp Athlete Line</h2>
                  <p className="text-xs text-slate-500">
                    Fastest response for urgent gear, match day emergencies &amp; custom sizing
                  </p>
                </div>
              </div>

              <div className="bg-[#0F172A] text-white p-6 sm:p-8 rounded-2xl shadow-sm space-y-4">
                <div className="text-emerald-400 text-xs font-bold uppercase tracking-wider">
                  WhatsApp Support Desk
                </div>

                <h3 className="text-xl sm:text-2xl font-black text-white">
                  {contactContent.whatsappDisplay || contactContent.phone || 'WhatsApp Support Not Configured'}
                </h3>

                <div className="pt-2 flex flex-wrap items-center gap-3">
                  {sanitizeSafeHref(whatsappUrl) ? (
                    <a
                      href={sanitizeSafeHref(whatsappUrl)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-6 py-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs uppercase tracking-wider flex items-center gap-2 transition-all shadow-sm"
                    >
                      <MessageCircle className="w-4 h-4" />
                      <span>Open WhatsApp Chat</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setActiveTab('message')}
                      className="px-6 py-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs uppercase tracking-wider flex items-center gap-2 transition-all shadow-sm cursor-pointer"
                    >
                      <Mail className="w-4 h-4" />
                      <span>Send Support Message Instead</span>
                    </button>
                  )}

                  {contactContent.phone && (
                    <a
                      href={sanitizeTelHref(contactContent.phone)}
                      className="px-5 py-3.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-xs uppercase tracking-wider transition-colors"
                    >
                      Direct Call: {contactContent.phone}
                    </a>
                  )}
                </div>
              </div>

              {(contactContent.openingHoursWeekdays || contactContent.openingHoursSaturdays) && (
                <div className="p-4 rounded-xl bg-[#FAF8F5] border border-stone-200 text-xs text-slate-600 space-y-1">
                  <span className="font-bold text-slate-800">Support Schedule:</span>
                  <p>
                    {[contactContent.openingHoursWeekdays, contactContent.openingHoursSaturdays]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
              )}
            </div>
          )}

          {activeTab === 'message' && (
            <div className="space-y-6">
              <div className="flex items-center gap-3 pb-4 border-b border-stone-100">
                <div className="w-10 h-10 rounded-xl bg-[#EEF3FF] text-[#245BFF] flex items-center justify-center">
                  <Mail className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-black text-slate-900">Send Sportech Shop a Message</h2>
                  <p className="text-xs text-slate-500">Submit an athlete ticket or institutional quote request</p>
                </div>
              </div>

              {msgError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{msgError}</span>
                </div>
              )}

              {msgSent ? (
                <div className="p-8 text-center bg-[#FAF8F5] rounded-2xl border border-emerald-200 space-y-4">
                  <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
                    <CheckCircle className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900">Message Submitted</h3>
                    <p className="text-xs text-slate-600 mt-1">
                      Our customer desk has logged your request. We will contact you via phone or email shortly.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setMsgSent(false);
                      setMsgForm({
                        name: profile?.displayName || '',
                        phone: profile?.phoneNumber || '',
                        email: user?.email || '',
                        message: '',
                      });
                    }}
                    className="btn-primary px-5 py-2.5 rounded-xl text-xs uppercase tracking-wider cursor-pointer"
                  >
                    Submit Another Inquiry
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSupportMessageSubmit} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                        Your Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={msgForm.name}
                        onChange={(e) => setMsgForm({ ...msgForm, name: e.target.value })}
                        placeholder="Full name"
                        className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-stone-200 bg-[#FAF8F5] focus:bg-white focus:border-[#245BFF] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                        Phone Number *
                      </label>
                      <input
                        type="tel"
                        required
                        value={msgForm.phone}
                        onChange={(e) => setMsgForm({ ...msgForm, phone: e.target.value })}
                        placeholder="Phone number"
                        className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-stone-200 bg-[#FAF8F5] focus:bg-white focus:border-[#245BFF] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                      Email Address
                    </label>
                    <input
                      type="email"
                      value={msgForm.email}
                      onChange={(e) => setMsgForm({ ...msgForm, email: e.target.value })}
                      placeholder="Email address"
                      className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-stone-200 bg-[#FAF8F5] focus:bg-white focus:border-[#245BFF] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                      Your Message or Equipment Needs *
                    </label>
                    <textarea
                      rows={4}
                      required
                      value={msgForm.message}
                      onChange={(e) => setMsgForm({ ...msgForm, message: e.target.value })}
                      placeholder="Specify the equipment, discipline, sizes, or question..."
                      className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-stone-200 bg-[#FAF8F5] focus:bg-white focus:border-[#245BFF] focus:outline-none resize-none"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={msgSending}
                    className="btn-primary w-full py-3 rounded-xl text-xs uppercase tracking-wider cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    <Send className="w-4 h-4" />
                    <span>{msgSending ? 'Sending...' : 'Send Message'}</span>
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
