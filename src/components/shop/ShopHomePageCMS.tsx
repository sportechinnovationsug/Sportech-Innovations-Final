import React, { useState } from 'react';
import {
  Save,
  RotateCcw,
  Plus,
  Trash2,
  Check,
  Compass,
  Trophy,
  ShieldCheck,
  PhoneCall,
  Sparkles,
  RefreshCw,
} from 'lucide-react';
import { HomePageContent, DisciplineItem } from '../../services/shop/shopSiteContent';
import { ShopAdvertsAndBannerCMS } from './ShopAdvertsAndBannerCMS';

interface ShopHomePageCMSProps {
  content: HomePageContent;
  onSave: (updated: HomePageContent) => Promise<void> | void;
  onReset: () => void;
  isSaving: boolean;
  successMessage: string | null;
}

export const ShopHomePageCMS: React.FC<ShopHomePageCMSProps> = ({
  content,
  onSave,
  onReset,
  isSaving,
  successMessage,
}) => {
  const [form, setForm] = useState<HomePageContent>(content);
  const [activeSection, setActiveSection] = useState<
    'adverts' | 'disciplines' | 'hero' | 'pillars' | 'curated' | 'support'
  >('adverts');

  const [newDisciplineId, setNewDisciplineId] = useState('');
  const [newDisciplineName, setNewDisciplineName] = useState('');
  const [newDisciplineShort, setNewDisciplineShort] = useState('');
  const [newDisciplineDesc, setNewDisciplineDesc] = useState('');
  const [newDisciplineBadge, setNewDisciplineBadge] = useState('');
  const [isAddingDiscipline, setIsAddingDiscipline] = useState(false);

  React.useEffect(() => {
    setForm(content);
  }, [content]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(form);
  };

  const handleAddDiscipline = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDisciplineName.trim()) return;

    const slug =
      newDisciplineId.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_') ||
      newDisciplineName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_');

    const newItem: DisciplineItem = {
      id: slug,
      name: newDisciplineName.trim(),
      shortName: newDisciplineShort.trim() || newDisciplineName.split('/')[0].trim(),
      icon: slug,
      description: newDisciplineDesc.trim(),
      badge: newDisciplineBadge.trim() || undefined,
      isActive: true,
    };

    setForm({
      ...form,
      disciplinesSection: {
        ...form.disciplinesSection,
        disciplines: [...form.disciplinesSection.disciplines, newItem],
      },
    });

    setNewDisciplineId('');
    setNewDisciplineName('');
    setNewDisciplineShort('');
    setNewDisciplineDesc('');
    setNewDisciplineBadge('');
    setIsAddingDiscipline(false);
  };

  const handleUpdateDiscipline = (
    index: number,
    field: keyof DisciplineItem,
    value: string | boolean | undefined
  ) => {
    const list = [...form.disciplinesSection.disciplines];
    list[index] = { ...list[index], [field]: value };
    setForm({
      ...form,
      disciplinesSection: {
        ...form.disciplinesSection,
        disciplines: list,
      },
    });
  };

  const handleDeleteDiscipline = (index: number) => {
    const list = form.disciplinesSection.disciplines.filter((_, i) => i !== index);
    setForm({
      ...form,
      disciplinesSection: {
        ...form.disciplinesSection,
        disciplines: list,
      },
    });
  };

  return (
    <div className="space-y-6">
      <div className="bg-[#0F172A] text-white p-5 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border border-slate-800 shadow-xs text-left">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#245BFF] text-white uppercase tracking-wider">
              Live Home CMS
            </span>
            <h3 className="text-base font-bold text-white">
              Home Page Content &amp; Sports Disciplines Manager
            </h3>
          </div>
          <p className="text-xs text-slate-300 mt-1 max-w-2xl">
            Control headlines, sports discipline badges, value pillars, and support banners shown on Sportech Shop.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0 self-end sm:self-auto">
          <button
            type="button"
            onClick={onReset}
            className="px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-200 bg-white/10 hover:bg-white/20 hover:text-white transition-colors cursor-pointer flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Clear Home Copy</span>
          </button>

          <button
            type="button"
            onClick={handleSubmit}
            disabled={isSaving}
            className="btn-primary px-5 py-2.5 rounded-xl text-xs uppercase tracking-wider flex items-center gap-2 cursor-pointer disabled:opacity-50"
          >
            {isSaving ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                <span>Saving CMS...</span>
              </>
            ) : (
              <>
                <Save className="w-4 h-4" />
                <span>Save Home Page</span>
              </>
            )}
          </button>
        </div>
      </div>

      {successMessage && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2 font-medium">
          <Check className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}

      <div className="flex overflow-x-auto gap-2 border-b border-stone-200 pb-2 text-xs font-bold">
        {[
          { id: 'adverts', label: 'Top Deals & Adverts', icon: <Sparkles className="w-4 h-4" /> },
          {
            id: 'disciplines',
            label: `Disciplines (${form.disciplinesSection.disciplines.length})`,
            icon: <Compass className="w-4 h-4" />,
          },
          { id: 'hero', label: 'Hero Taglines', icon: <Sparkles className="w-4 h-4 text-amber-500" /> },
          { id: 'pillars', label: 'Value Pillars', icon: <ShieldCheck className="w-4 h-4 text-emerald-600" /> },
          { id: 'curated', label: 'Curated Headers', icon: <Trophy className="w-4 h-4 text-[#245BFF]" /> },
          { id: 'support', label: 'Support Banner', icon: <PhoneCall className="w-4 h-4 text-emerald-600" /> },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveSection(tab.id as typeof activeSection)}
            className={`px-4 py-2 rounded-xl transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap ${
              activeSection === tab.id
                ? 'bg-[#EEF3FF] text-[#245BFF] border border-blue-200 font-bold'
                : 'text-slate-600 hover:text-slate-900 hover:bg-stone-100'
            }`}
          >
            {tab.icon}
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {activeSection === 'adverts' && (
        <ShopAdvertsAndBannerCMS content={form} onChange={(updated) => setForm(updated)} />
      )}

      {activeSection === 'disciplines' && (
        <div className="space-y-6 text-left">
          <div className="p-5 rounded-2xl bg-white border border-stone-200 space-y-4">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800 flex items-center gap-2">
              <Compass className="w-4 h-4 text-[#245BFF]" />
              <span>Disciplines Section Headings</span>
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div>
                <label className="block text-slate-600 mb-1 font-medium">Section Heading</label>
                <input
                  type="text"
                  value={form.disciplinesSection.title}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      disciplinesSection: { ...form.disciplinesSection, title: e.target.value },
                    })
                  }
                  className="w-full px-3 py-2 bg-[#FAF8F5] border border-stone-200 rounded-lg text-slate-900 focus:bg-white focus:border-[#245BFF] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-slate-600 mb-1 font-medium">Section Subtitle</label>
                <input
                  type="text"
                  value={form.disciplinesSection.subtitle}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      disciplinesSection: { ...form.disciplinesSection, subtitle: e.target.value },
                    })
                  }
                  className="w-full px-3 py-2 bg-[#FAF8F5] border border-stone-200 rounded-lg text-slate-900 focus:bg-white focus:border-[#245BFF] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-slate-600 mb-1 font-medium">View All Button</label>
                <input
                  type="text"
                  value={form.disciplinesSection.viewAllButtonText}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      disciplinesSection: {
                        ...form.disciplinesSection,
                        viewAllButtonText: e.target.value,
                      },
                    })
                  }
                  className="w-full px-3 py-2 bg-[#FAF8F5] border border-stone-200 rounded-lg text-slate-900 focus:bg-white focus:border-[#245BFF] focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between">
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                Home Page Sport Disciplines ({form.disciplinesSection.disciplines.length})
              </h4>
            </div>
            <button
              type="button"
              onClick={() => setIsAddingDiscipline(!isAddingDiscipline)}
              className="px-3.5 py-1.5 rounded-xl bg-[#EEF3FF] hover:bg-blue-100 text-[#245BFF] text-xs font-bold cursor-pointer flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isAddingDiscipline ? 'Close Add Form' : 'Add New Discipline'}</span>
            </button>
          </div>

          {isAddingDiscipline && (
            <form
              onSubmit={handleAddDiscipline}
              className="p-5 rounded-2xl bg-[#EEF3FF] border border-blue-200 text-xs space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-600 mb-1 font-medium">Sport ID</label>
                  <input
                    type="text"
                    placeholder="e.g. volleyball"
                    value={newDisciplineId}
                    onChange={(e) => setNewDisciplineId(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-stone-200 rounded-lg focus:border-[#245BFF] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1 font-medium">Sport Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Volleyball / Court"
                    value={newDisciplineName}
                    onChange={(e) => setNewDisciplineName(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-stone-200 rounded-lg focus:border-[#245BFF] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1 font-medium">Card Short Label</label>
                  <input
                    type="text"
                    placeholder="e.g. Volleyball"
                    value={newDisciplineShort}
                    onChange={(e) => setNewDisciplineShort(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-stone-200 rounded-lg focus:border-[#245BFF] focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-slate-600 mb-1 font-medium">Gear Description</label>
                  <input
                    type="text"
                    placeholder="e.g. Tournament balls, knee pads & netting"
                    value={newDisciplineDesc}
                    onChange={(e) => setNewDisciplineDesc(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-stone-200 rounded-lg focus:border-[#245BFF] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1 font-medium">Badge Tag</label>
                  <input
                    type="text"
                    placeholder="e.g. Match Ready"
                    value={newDisciplineBadge}
                    onChange={(e) => setNewDisciplineBadge(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-stone-200 rounded-lg focus:border-[#245BFF] focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddingDiscipline(false)}
                  className="btn-secondary px-4 py-2 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button type="submit" className="btn-primary px-4 py-2 rounded-lg cursor-pointer">
                  Insert Discipline
                </button>
              </div>
            </form>
          )}

          <div className="border border-stone-200 rounded-2xl overflow-hidden bg-white">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FAF8F5] border-b border-stone-200 text-slate-600 font-bold uppercase tracking-wider text-[10px]">
                  <tr>
                    <th className="py-2.5 px-3">Discipline Name</th>
                    <th className="py-2.5 px-3">Card Label</th>
                    <th className="py-2.5 px-3">Description</th>
                    <th className="py-2.5 px-3 w-28">Badge</th>
                    <th className="py-2.5 px-3 w-20 text-center">Visible</th>
                    <th className="py-2.5 px-3 w-16 text-right">Delete</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {form.disciplinesSection.disciplines.map((d, index) => (
                    <tr key={d.id || index} className="hover:bg-[#FAF8F5]/80 transition-colors">
                      <td className="py-2.5 px-3 font-semibold text-slate-900">
                        <input
                          type="text"
                          value={d.name}
                          onChange={(e) => handleUpdateDiscipline(index, 'name', e.target.value)}
                          className="w-full px-2 py-1 bg-transparent hover:bg-white focus:bg-white border border-transparent focus:border-[#245BFF] rounded-md"
                        />
                      </td>
                      <td className="py-2.5 px-3">
                        <input
                          type="text"
                          value={d.shortName}
                          onChange={(e) => handleUpdateDiscipline(index, 'shortName', e.target.value)}
                          className="w-full px-2 py-1 bg-transparent hover:bg-white focus:bg-white border border-transparent focus:border-[#245BFF] rounded-md font-medium text-slate-700"
                        />
                      </td>
                      <td className="py-2.5 px-3">
                        <input
                          type="text"
                          value={d.description}
                          onChange={(e) => handleUpdateDiscipline(index, 'description', e.target.value)}
                          className="w-full px-2 py-1 bg-transparent hover:bg-white focus:bg-white border border-transparent focus:border-[#245BFF] rounded-md text-slate-500 text-[11px]"
                        />
                      </td>
                      <td className="py-2.5 px-3">
                        <input
                          type="text"
                          value={d.badge || ''}
                          onChange={(e) => handleUpdateDiscipline(index, 'badge', e.target.value)}
                          className="w-full px-2 py-1 bg-[#FAF8F5] border border-stone-200 rounded-md text-[11px] font-semibold text-[#245BFF]"
                        />
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <button
                          type="button"
                          onClick={() =>
                            handleUpdateDiscipline(index, 'isActive', d.isActive === false)
                          }
                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase cursor-pointer ${
                            d.isActive !== false
                              ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                              : 'bg-stone-100 text-slate-500 border border-stone-200'
                          }`}
                        >
                          {d.isActive !== false ? 'Shown' : 'Hidden'}
                        </button>
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleDeleteDiscipline(index)}
                          className="p-1.5 text-slate-400 hover:text-red-600 rounded cursor-pointer"
                          title={`Delete ${d.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeSection === 'hero' && (
        <div className="p-5 rounded-2xl bg-white border border-stone-200 space-y-4 text-xs text-left">
          <h4 className="font-bold uppercase tracking-wider text-slate-800">Hero Headlines &amp; Badges</h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-slate-600 mb-1 font-medium">Kicker</label>
              <input
                type="text"
                value={form.hero.kicker}
                onChange={(e) => setForm({ ...form, hero: { ...form.hero, kicker: e.target.value } })}
                className="w-full px-3 py-2 bg-[#FAF8F5] border border-stone-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-slate-600 mb-1 font-medium">Location Tag</label>
              <input
                type="text"
                value={form.hero.kickerLocation}
                onChange={(e) =>
                  setForm({ ...form, hero: { ...form.hero, kickerLocation: e.target.value } })
                }
                className="w-full px-3 py-2 bg-[#FAF8F5] border border-stone-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-slate-600 mb-1 font-medium">Title Line 1</label>
              <input
                type="text"
                value={form.hero.title}
                onChange={(e) => setForm({ ...form, hero: { ...form.hero, title: e.target.value } })}
                className="w-full px-3 py-2 bg-[#FAF8F5] border border-stone-200 rounded-lg font-bold"
              />
            </div>
            <div>
              <label className="block text-slate-600 mb-1 font-medium">Title Line 2</label>
              <input
                type="text"
                value={form.hero.titleGradient}
                onChange={(e) =>
                  setForm({ ...form, hero: { ...form.hero, titleGradient: e.target.value } })
                }
                className="w-full px-3 py-2 bg-[#FAF8F5] border border-stone-200 rounded-lg font-bold"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-slate-600 mb-1 font-medium">Subtitle</label>
              <textarea
                rows={3}
                value={form.hero.subtitle}
                onChange={(e) =>
                  setForm({ ...form, hero: { ...form.hero, subtitle: e.target.value } })
                }
                className="w-full px-3 py-2 bg-[#FAF8F5] border border-stone-200 rounded-lg"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-slate-600 mb-1 font-medium">
                Hero Backdrop Image URL (Optional — leave blank for default Sportech Shop showroom backdrop)
              </label>
              <input
                type="url"
                placeholder="https://... or /assets/shop/..."
                value={form.hero.heroBackdropUrl || ''}
                onChange={(e) =>
                  setForm({ ...form, hero: { ...form.hero, heroBackdropUrl: e.target.value } })
                }
                className="w-full px-3 py-2 bg-[#FAF8F5] border border-stone-200 rounded-lg"
              />
            </div>
          </div>
        </div>
      )}

      {activeSection === 'pillars' && (
        <div className="space-y-6 text-left">
          <div className="p-5 rounded-2xl bg-white border border-stone-200 space-y-4 text-xs">
            <h4 className="font-bold uppercase tracking-wider text-slate-800">
              Why Choose Sportech Shop Headings
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-slate-600 mb-1 font-medium">Kicker Tag</label>
                <input
                  type="text"
                  value={form.whyChooseSection.kicker}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      whyChooseSection: { ...form.whyChooseSection, kicker: e.target.value },
                    })
                  }
                  className="w-full px-3 py-2 bg-[#FAF8F5] border border-stone-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-slate-600 mb-1 font-medium">Section Heading</label>
                <input
                  type="text"
                  value={form.whyChooseSection.title}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      whyChooseSection: { ...form.whyChooseSection, title: e.target.value },
                    })
                  }
                  className="w-full px-3 py-2 bg-[#FAF8F5] border border-stone-200 rounded-lg font-bold"
                />
              </div>
              <div>
                <label className="block text-slate-600 mb-1 font-medium">Section Subtitle</label>
                <input
                  type="text"
                  value={form.whyChooseSection.subtitle}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      whyChooseSection: { ...form.whyChooseSection, subtitle: e.target.value },
                    })
                  }
                  className="w-full px-3 py-2 bg-[#FAF8F5] border border-stone-200 rounded-lg"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            {form.whyChooseSection.pillars.map((pillar, idx) => (
              <div key={idx} className="p-5 rounded-2xl bg-white border border-stone-200 space-y-3">
                <span className="font-bold text-[#245BFF] uppercase tracking-wider text-[11px] block">
                  Pillar {idx + 1}
                </span>
                <div>
                  <label className="block text-slate-500 mb-1 font-medium">Pillar Title</label>
                  <input
                    type="text"
                    value={pillar.title}
                    onChange={(e) => {
                      const updated = [...form.whyChooseSection.pillars];
                      updated[idx] = { ...updated[idx], title: e.target.value };
                      setForm({
                        ...form,
                        whyChooseSection: { ...form.whyChooseSection, pillars: updated },
                      });
                    }}
                    className="w-full px-3 py-2 bg-[#FAF8F5] border border-stone-200 rounded-lg font-bold"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 mb-1 font-medium">Pillar Description</label>
                  <textarea
                    rows={4}
                    value={pillar.description}
                    onChange={(e) => {
                      const updated = [...form.whyChooseSection.pillars];
                      updated[idx] = { ...updated[idx], description: e.target.value };
                      setForm({
                        ...form,
                        whyChooseSection: { ...form.whyChooseSection, pillars: updated },
                      });
                    }}
                    className="w-full px-3 py-2 bg-[#FAF8F5] border border-stone-200 rounded-lg"
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeSection === 'curated' && (
        <div className="p-5 rounded-2xl bg-white border border-stone-200 space-y-4 text-xs text-left">
          <h4 className="font-bold uppercase tracking-wider text-slate-800">
            Curated Equipment Showcase Headers
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-slate-600 mb-1 font-medium">Tag Badge</label>
              <input
                type="text"
                value={form.sampleGearSection.badge}
                onChange={(e) =>
                  setForm({
                    ...form,
                    sampleGearSection: { ...form.sampleGearSection, badge: e.target.value },
                  })
                }
                className="w-full px-3 py-2 bg-[#FAF8F5] border border-stone-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-slate-600 mb-1 font-medium">Section Heading</label>
              <input
                type="text"
                value={form.sampleGearSection.title}
                onChange={(e) =>
                  setForm({
                    ...form,
                    sampleGearSection: { ...form.sampleGearSection, title: e.target.value },
                  })
                }
                className="w-full px-3 py-2 bg-[#FAF8F5] border border-stone-200 rounded-lg font-bold"
              />
            </div>
            <div>
              <label className="block text-slate-600 mb-1 font-medium">Section Subtitle</label>
              <input
                type="text"
                value={form.sampleGearSection.subtitle}
                onChange={(e) =>
                  setForm({
                    ...form,
                    sampleGearSection: { ...form.sampleGearSection, subtitle: e.target.value },
                  })
                }
                className="w-full px-3 py-2 bg-[#FAF8F5] border border-stone-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-slate-600 mb-1 font-medium">Explore All Button Label</label>
              <input
                type="text"
                value={form.sampleGearSection.exploreButtonText}
                onChange={(e) =>
                  setForm({
                    ...form,
                    sampleGearSection: {
                      ...form.sampleGearSection,
                      exploreButtonText: e.target.value,
                    },
                  })
                }
                className="w-full px-3 py-2 bg-[#FAF8F5] border border-stone-200 rounded-lg"
              />
            </div>
          </div>
        </div>
      )}

      {activeSection === 'support' && (
        <div className="p-5 rounded-2xl bg-white border border-stone-200 space-y-4 text-xs text-left">
          <h4 className="font-bold uppercase tracking-wider text-slate-800">
            Bottom Support &amp; WhatsApp Callout Banner
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-slate-600 mb-1 font-medium">Banner Kicker</label>
              <input
                type="text"
                value={form.supportCallout.kicker}
                onChange={(e) =>
                  setForm({
                    ...form,
                    supportCallout: { ...form.supportCallout, kicker: e.target.value },
                  })
                }
                className="w-full px-3 py-2 bg-[#FAF8F5] border border-stone-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-slate-600 mb-1 font-medium">Banner Main Heading</label>
              <input
                type="text"
                value={form.supportCallout.title}
                onChange={(e) =>
                  setForm({
                    ...form,
                    supportCallout: { ...form.supportCallout, title: e.target.value },
                  })
                }
                className="w-full px-3 py-2 bg-[#FAF8F5] border border-stone-200 rounded-lg font-bold"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-slate-600 mb-1 font-medium">Banner Description</label>
              <textarea
                rows={2}
                value={form.supportCallout.description}
                onChange={(e) =>
                  setForm({
                    ...form,
                    supportCallout: { ...form.supportCallout, description: e.target.value },
                  })
                }
                className="w-full px-3 py-2 bg-[#FAF8F5] border border-stone-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-slate-600 mb-1 font-medium">Track Order Button Text</label>
              <input
                type="text"
                value={form.supportCallout.trackButtonText}
                onChange={(e) =>
                  setForm({
                    ...form,
                    supportCallout: { ...form.supportCallout, trackButtonText: e.target.value },
                  })
                }
                className="w-full px-3 py-2 bg-[#FAF8F5] border border-stone-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-slate-600 mb-1 font-medium">WhatsApp Button Text</label>
              <input
                type="text"
                value={form.supportCallout.whatsappButtonText}
                onChange={(e) =>
                  setForm({
                    ...form,
                    supportCallout: { ...form.supportCallout, whatsappButtonText: e.target.value },
                  })
                }
                className="w-full px-3 py-2 bg-[#FAF8F5] border border-stone-200 rounded-lg"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
