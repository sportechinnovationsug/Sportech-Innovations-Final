import { searchFields, smartFilter } from '../../utils/smartSearch';
import React, { useState, useEffect } from 'react';
import {
  Save,
  RotateCcw,
  CheckCircle2,
  Plus,
  Trash2,
  Search,
  Eye,
  EyeOff,
} from 'lucide-react';
import {
  shopSiteContentService,
  HelpCenterContent,
  FaqItem,
  DEFAULT_HELP_CONTENT,
} from '../../services/shop/shopSiteContent';

const FAQ_FIELDS = searchFields<{ question: string; answer: string; category: string }>([10, (f) => f.question], [5, (f) => f.category], [3, (f) => f.answer]);

export const ShopHelpCenterCMS: React.FC = () => {
  const [helpForm, setHelpForm] = useState<HelpCenterContent>(
    () => shopSiteContentService.getSiteContent().help || DEFAULT_HELP_CONTENT
  );

  const [activeSubTab, setActiveSubTab] = useState<'faqs' | 'policies'>('faqs');
  const [isSaving, setIsSaving] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [editingFaqId, setEditingFaqId] = useState<string | null>(null);
  const [confirmingReset, setConfirmingReset] = useState(false);
  const [confirmDeleteFaqId, setConfirmDeleteFaqId] = useState<string | null>(null);
  const [faqSearch, setFaqSearch] = useState('');

  const [newFaq, setNewFaq] = useState<Omit<FaqItem, 'id'>>({
    question: '',
    answer: '',
    category: 'General',
    isActive: true,
  });
  const [isAddingFaq, setIsAddingFaq] = useState(false);

  useEffect(() => {
    const handleUpdate = () => {
      setHelpForm(shopSiteContentService.getSiteContent().help || DEFAULT_HELP_CONTENT);
    };
    window.addEventListener('sportech_shop_site_content_updated', handleUpdate);
    return () => window.removeEventListener('sportech_shop_site_content_updated', handleUpdate);
  }, []);

  const handleSaveAll = async (updatedContent: HelpCenterContent) => {
    setIsSaving(true);
    setSuccessMessage(null);
    try {
      setHelpForm(updatedContent);
      shopSiteContentService.saveSiteContent({ help: updatedContent });
      setSuccessMessage('Saved. Customers see it in the Help Centre.');
      setTimeout(() => setSuccessMessage(null), 4000);
    } catch (err) {
      console.warn('Help CMS save notice:', err);
    } finally {
      setIsSaving(false);
    }
  };

  const handleAddFaq = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFaq.question.trim() || !newFaq.answer.trim()) return;

    const item: FaqItem = {
      id: `faq-${Date.now()}`,
      question: newFaq.question.trim(),
      answer: newFaq.answer.trim(),
      category: newFaq.category.trim() || 'General',
      isActive: true,
    };

    const updatedFaqs = [...(helpForm.faqs || []), item];
    handleSaveAll({ ...helpForm, faqs: updatedFaqs });
    setNewFaq({ question: '', answer: '', category: 'General', isActive: true });
    setIsAddingFaq(false);
  };

  const handleDeleteFaq = (id: string) => {
    const updatedFaqs = (helpForm.faqs || []).filter((f) => f.id !== id);
    handleSaveAll({ ...helpForm, faqs: updatedFaqs });
    setConfirmDeleteFaqId(null);
  };

  const handleToggleFaqActive = (id: string) => {
    const updatedFaqs = (helpForm.faqs || []).map((f) =>
      f.id === id ? { ...f, isActive: !f.isActive } : f
    );
    handleSaveAll({ ...helpForm, faqs: updatedFaqs });
  };

  const handleUpdateFaq = (id: string, field: keyof FaqItem, value: string | boolean) => {
    const updatedFaqs = (helpForm.faqs || []).map((f) =>
      f.id === id ? { ...f, [field]: value } : f
    );
    setHelpForm({ ...helpForm, faqs: updatedFaqs });
  };

  const filteredFaqs = smartFilter(helpForm.faqs || [], faqSearch, FAQ_FIELDS);

  return (
    <div className="space-y-6 text-left">
      {successMessage && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span className="font-semibold">{successMessage}</span>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-stone-200 shadow-2xs">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-[#EEF3FF] text-[#245BFF]">
              Storefront CMS
            </span>
            <span className="text-xs text-slate-400">Help Centre</span>
          </div>
          <h2 className="text-lg font-black text-slate-900 mt-1">Your own Shop questions and rules</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Add questions and answers for the Shop. They appear in the Help Centre under the Shop questions, and in its search.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {confirmingReset ? (
            <div className="flex items-center gap-2 bg-amber-50 border border-amber-200 px-3 py-1.5 rounded-xl text-xs">
              <span className="font-bold text-amber-900">Clear your own help texts?</span>
              <button
                type="button"
                onClick={() => {
                  setConfirmingReset(false);
                  handleSaveAll(DEFAULT_HELP_CONTENT);
                }}
                className="px-2.5 py-1 rounded bg-rose-600 text-white font-bold cursor-pointer"
              >
                Confirm
              </button>
              <button
                type="button"
                onClick={() => setConfirmingReset(false)}
                className="px-2.5 py-1 rounded bg-white border border-stone-200 text-slate-700 font-semibold cursor-pointer"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmingReset(true)}
              className="btn-secondary px-3.5 py-2 text-xs rounded-xl flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Clear Copy</span>
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-stone-200 pb-2 text-xs font-bold">
        {[
          { id: 'faqs', label: `FAQs (${(helpForm.faqs || []).length})` },
          { id: 'policies', label: 'Rules' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveSubTab(tab.id as typeof activeSubTab)}
            className={`px-4 py-2 rounded-xl transition-all cursor-pointer ${
              activeSubTab === tab.id
                ? 'bg-[#245BFF] text-white'
                : 'bg-stone-100 text-slate-700 hover:bg-stone-200'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeSubTab === 'faqs' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search FAQs by question, answer, category..."
                value={faqSearch}
                onChange={(e) => setFaqSearch(e.target.value)}
                className="w-full text-xs pl-10 pr-4 py-2 rounded-xl border border-stone-200 bg-white focus:outline-none focus:border-[#245BFF]"
              />
            </div>

            <button
              type="button"
              onClick={() => setIsAddingFaq(!isAddingFaq)}
              className="btn-primary px-3.5 py-2 text-xs rounded-xl flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isAddingFaq ? 'Cancel' : 'Add New FAQ'}</span>
            </button>
          </div>

          {isAddingFaq && (
            <form onSubmit={handleAddFaq} className="p-4 bg-[#EEF3FF] rounded-2xl border border-blue-200 space-y-3 text-xs">
              <div className="font-bold text-slate-900 flex items-center gap-1.5">
                <Plus className="w-4 h-4 text-[#245BFF]" />
                <span>Create New Frequently Asked Question</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <input
                    type="text"
                    required
                    placeholder="Question *"
                    value={newFaq.question}
                    onChange={(e) => setNewFaq({ ...newFaq, question: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-stone-200 rounded-lg focus:border-[#245BFF] focus:outline-none"
                  />
                </div>
                <div>
                  <input
                    type="text"
                    placeholder="Category (e.g. Delivery)"
                    value={newFaq.category}
                    onChange={(e) => setNewFaq({ ...newFaq, category: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-stone-200 rounded-lg focus:border-[#245BFF] focus:outline-none"
                  />
                </div>
              </div>
              <textarea
                rows={3}
                required
                placeholder="Detailed answer *"
                value={newFaq.answer}
                onChange={(e) => setNewFaq({ ...newFaq, answer: e.target.value })}
                className="w-full px-3 py-2 bg-white border border-stone-200 rounded-lg focus:border-[#245BFF] focus:outline-none"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddingFaq(false)}
                  className="btn-secondary px-3 py-1.5 text-xs rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button type="submit" className="btn-primary px-4 py-1.5 text-xs rounded-lg cursor-pointer">
                  Publish FAQ
                </button>
              </div>
            </form>
          )}

          <div className="space-y-3">
            {filteredFaqs.length === 0 ? (
              <div className="p-6 rounded-xl border border-dashed border-stone-200 bg-white text-center text-xs text-slate-500">
                No FAQs published yet. Click &ldquo;Add New FAQ&rdquo; above to add customer support questions.
              </div>
            ) : filteredFaqs.map((faq) => {
              const isEditing = editingFaqId === faq.id;
              const isConfirmingDel = confirmDeleteFaqId === faq.id;
              return (
                <div
                  key={faq.id}
                  className={`p-4 rounded-xl border transition-all bg-white space-y-3 ${
                    faq.isActive ? 'border-stone-200' : 'border-stone-200/60 bg-stone-50/60 opacity-60'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1 space-y-2">
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-stone-100 text-slate-600">
                          {faq.category}
                        </span>
                        {!faq.isActive && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                            Hidden from public
                          </span>
                        )}
                      </div>

                      {isEditing ? (
                        <div className="space-y-2">
                          <input
                            type="text"
                            value={faq.question}
                            onChange={(e) => handleUpdateFaq(faq.id, 'question', e.target.value)}
                            className="w-full text-xs font-bold text-slate-900 border border-stone-300 rounded-lg p-2 focus:border-[#245BFF] focus:outline-none"
                          />
                          <textarea
                            rows={3}
                            value={faq.answer}
                            onChange={(e) => handleUpdateFaq(faq.id, 'answer', e.target.value)}
                            className="w-full text-xs text-slate-600 border border-stone-300 rounded-lg p-2 focus:border-[#245BFF] focus:outline-none"
                          />
                        </div>
                      ) : (
                        <div>
                          <h4 className="text-xs font-black text-slate-900">{faq.question}</h4>
                          <p className="text-xs text-slate-600 mt-1 leading-relaxed">{faq.answer}</p>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleToggleFaqActive(faq.id)}
                        className={`p-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                          faq.isActive
                            ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                            : 'bg-stone-100 text-slate-500 hover:bg-stone-200'
                        }`}
                        title={faq.isActive ? 'Hide FAQ' : 'Show FAQ'}
                      >
                        {faq.isActive ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (isEditing) {
                            handleSaveAll(helpForm);
                            setEditingFaqId(null);
                          } else {
                            setEditingFaqId(faq.id);
                          }
                        }}
                        className="btn-secondary px-2.5 py-1.5 text-xs rounded-lg cursor-pointer"
                      >
                        {isEditing ? 'Save' : 'Edit'}
                      </button>

                      {isConfirmingDel ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleDeleteFaq(faq.id)}
                            className="px-2 py-1 rounded bg-rose-600 text-white text-[11px] font-bold cursor-pointer"
                          >
                            Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteFaqId(null)}
                            className="px-2 py-1 rounded bg-stone-100 text-slate-600 text-[11px] cursor-pointer"
                          >
                            No
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteFaqId(faq.id)}
                          className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                          title="Delete FAQ"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {activeSubTab === 'policies' && (
        <div className="space-y-5">
          <p className="rounded-xl border border-blue-200 bg-[#EEF3FF] p-4 text-sm text-slate-800">
            Leave a field empty to show the standard Sportech rules. A text you write here replaces them in the Help
            Centre, but not in the Terms of Service. Phone and WhatsApp numbers are set under About &amp; Contact.
          </p>
          <div className="p-5 bg-white rounded-2xl border border-stone-200 space-y-2">
            <label htmlFor="own-returns" className="block text-sm font-bold text-slate-900">Returns and refunds</label>
            <textarea
              id="own-returns"
              rows={5}
              value={helpForm.returnsPolicySummary}
              onChange={(e) => setHelpForm({ ...helpForm, returnsPolicySummary: e.target.value })}
              className="w-full text-sm px-3 py-2 rounded-xl border border-stone-200 bg-white focus:outline-none focus:border-[#245BFF]"
            />
          </div>

          <div className="p-5 bg-white rounded-2xl border border-stone-200 space-y-2">
            <label htmlFor="own-warranty" className="block text-sm font-bold text-slate-900">Warranty</label>
            <textarea
              id="own-warranty"
              rows={5}
              value={helpForm.warrantySummary}
              onChange={(e) => setHelpForm({ ...helpForm, warrantySummary: e.target.value })}
              className="w-full text-sm px-3 py-2 rounded-xl border border-stone-200 bg-white focus:outline-none focus:border-[#245BFF]"
            />
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="button"
              onClick={() => handleSaveAll(helpForm)}
              disabled={isSaving}
              className="btn-primary px-5 py-2.5 text-xs rounded-xl flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>{isSaving ? 'Saving...' : 'Save rules'}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
