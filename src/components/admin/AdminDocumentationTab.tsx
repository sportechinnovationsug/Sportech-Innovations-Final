import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  Database,
  Download,
  FileCode2,
  FileText,
  GitBranch,
  Layers,
  Search,
  Shield,
} from 'lucide-react';
import {
  buildLiveManualData,
  generateLiveUserGuideMarkdown,
  LivePlatformSnapshot,
} from '../../utils/softwareManualBuilder';
import { downloadSoftwareUserGuidePdf } from '../../utils/softwareManualPdf';
import {
  downloadSecurityAndReadinessReportPdf,
  OVERALL_READINESS_SCORE,
} from '../../utils/securityReadinessPdf';

interface AdminDocumentationTabProps {
  snapshot: LivePlatformSnapshot;
}

type DocViewMode = 'guide' | 'modules' | 'markdown';

export const AdminDocumentationTab: React.FC<AdminDocumentationTabProps> = ({ snapshot }) => {
  const [viewMode, setViewMode] = useState<DocViewMode>('guide');
  const [searchTerm, setSearchTerm] = useState('');
  const [downloadStatus, setDownloadStatus] = useState<string | null>(null);
  const [copiedMarkdown, setCopiedMarkdown] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);

  const manualData = useMemo(() => buildLiveManualData(snapshot), [snapshot]);
  const liveMarkdown = useMemo(() => generateLiveUserGuideMarkdown(snapshot), [snapshot]);

  const query = searchTerm.trim().toLowerCase();

  const filteredSections = useMemo(() => {
    if (!query) return manualData.sections;
    return manualData.sections.filter(
      (sec) =>
        sec.title.toLowerCase().includes(query) ||
        sec.summary.toLowerCase().includes(query) ||
        sec.audience.toLowerCase().includes(query) ||
        sec.steps.some(
          (st) =>
            st.heading.toLowerCase().includes(query) ||
            st.details.some((d) => d.toLowerCase().includes(query))
        )
    );
  }, [manualData.sections, query]);

  const filteredPages = useMemo(() => {
    if (!query) return manualData.manifest.pages;
    return manualData.manifest.pages.filter(
      (p) =>
        p.name.toLowerCase().includes(query) ||
        p.file.toLowerCase().includes(query) ||
        p.summary.toLowerCase().includes(query)
    );
  }, [manualData.manifest.pages, query]);

  const filteredAdminTabs = useMemo(() => {
    if (!query) return manualData.manifest.adminTabs;
    return manualData.manifest.adminTabs.filter(
      (t) =>
        t.id.toLowerCase().includes(query) ||
        t.label.toLowerCase().includes(query) ||
        t.summary.toLowerCase().includes(query)
    );
  }, [manualData.manifest.adminTabs, query]);

  const filteredCollections = useMemo(() => {
    if (!query) return manualData.manifest.collections;
    return manualData.manifest.collections.filter(
      (c) =>
        c.path.toLowerCase().includes(query) ||
        c.entity.toLowerCase().includes(query) ||
        c.description.toLowerCase().includes(query)
    );
  }, [manualData.manifest.collections, query]);

  const handleDownloadPdf = () => {
    setExportingPdf(true);
    try {
      const result = downloadSoftwareUserGuidePdf(snapshot);
      setDownloadStatus(
        `Downloaded ${result.filename} (${result.pageCount} pages) synced with code fingerprint ${manualData.manifest.fingerprint} and live catalog data.`
      );
      setTimeout(() => setDownloadStatus(null), 6000);
    } finally {
      setExportingPdf(false);
    }
  };

  const handleDownloadSecurityReportPdf = () => {
    setExportingPdf(true);
    try {
      const result = downloadSecurityAndReadinessReportPdf(snapshot);
      setDownloadStatus(
        `Downloaded ${result.filename} (${result.pageCount} pages) — Overall Completeness & Security Readiness Score: ${result.score}/100 (${result.score}%).`
      );
      setTimeout(() => setDownloadStatus(null), 7000);
    } finally {
      setExportingPdf(false);
    }
  };

  const handleDownloadMarkdown = () => {
    const blob = new Blob([liveMarkdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'Sportech-Education-User-Guide.md';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
    setDownloadStatus(
      `Downloaded Sportech-Education-User-Guide.md synced with code fingerprint ${manualData.manifest.fingerprint} and live catalog data.`
    );
    setTimeout(() => setDownloadStatus(null), 6000);
  };

  const handleCopyMarkdown = async () => {
    try {
      await navigator.clipboard.writeText(liveMarkdown);
      setCopiedMarkdown(true);
      setTimeout(() => setCopiedMarkdown(false), 2500);
    } catch {
      setDownloadStatus('Clipboard permission blocked; use Download Markdown (.md) instead.');
      setTimeout(() => setDownloadStatus(null), 4000);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in">
      {/* Header & Primary Export Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-5">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-semibold text-blue-700">Living Software Manual</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">Sync {manualData.manifest.fingerprint}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">Updated {manualData.generatedAtReadable}</span>
            </div>
            <h2 className="text-2xl font-bold text-slate-900 tracking-tight">
              {manualData.globalBrandName} — Complete Software User Guide
            </h2>
            <p className="text-sm text-slate-600 max-w-3xl leading-relaxed">
              Automatically tracks new pages, console modules, Firestore schemas, and live catalog or branding updates. Download an always-current PDF manual or Markdown guide at any time.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleDownloadSecurityReportPdf}
              disabled={exportingPdf}
              className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <Shield className="w-4 h-4 text-emerald-400" />
              <span>
                Security &amp; Readiness Audit ({OVERALL_READINESS_SCORE}% · PDF)
              </span>
            </button>

            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={exportingPdf}
              className="px-4 py-2.5 rounded-xl bg-[#245BFF] hover:bg-[#1A46D6] text-white text-xs font-semibold flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <Download className="w-4 h-4" />
              <span>{exportingPdf ? 'Generating PDF...' : 'Download User Guide (PDF)'}</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadMarkdown}
              className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileCode2 className="w-4 h-4 text-slate-600" />
              <span>Download Markdown (.md)</span>
            </button>

            <button
              type="button"
              onClick={handleCopyMarkdown}
              className="px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copiedMarkdown ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-slate-500" />
                  <span>Copy MD</span>
                </>
              )}
            </button>
          </div>
        </div>

        {downloadStatus && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{downloadStatus}</span>
          </div>
        )}

        {/* Synchronized Metrics Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-100">
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-[11px] font-semibold text-slate-500">Detected Pages & Modules</div>
            <div className="text-xl font-bold text-slate-900 mt-1 tabular-nums">
              {manualData.manifest.pages.length} / {manualData.manifest.adminTabs.length}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
              {manualData.manifest.components.length} UI components scanned
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-[11px] font-semibold text-slate-500">Live Courses & Units</div>
            <div className="text-xl font-bold text-slate-900 mt-1 tabular-nums">
              {snapshot.courses.length} / {manualData.totalUnits}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
              {snapshot.categories.length} categories · {manualData.totalSubcategories} subcategories
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-[11px] font-semibold text-slate-500">Homepage Brand Logos</div>
            <div className="text-xl font-bold text-slate-900 mt-1 tabular-nums">
              {manualData.activePartnerLogosCount + manualData.activeSportLogosCount}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
              {manualData.activePartnerLogosCount} partners · {manualData.activeSportLogosCount} sports
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-[11px] font-semibold text-slate-500">Firestore & Approval Gate</div>
            <div className="text-xl font-bold text-slate-900 mt-1 tabular-nums">
              {manualData.manifest.collections.length} Collections
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
              {snapshot.pendingApprovalsCount} items awaiting review
            </div>
          </div>
        </div>
      </div>

      {/* Filter & View Switcher Toolbar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl overflow-x-auto">
          <button
            type="button"
            onClick={() => setViewMode('guide')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              viewMode === 'guide'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>How to Use (Full Guide)</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('modules')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              viewMode === 'modules'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Detected Modules & Schema</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('markdown')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              viewMode === 'markdown'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Live Markdown Source</span>
          </button>
        </div>

        <div className="relative w-full md:w-80">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Filter guide sections, roles, or schema..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600"
          />
        </div>
      </div>

      {/* VIEW 1: FULL SOFTWARE USER GUIDE */}
      {viewMode === 'guide' && (
        <div className="space-y-6">
          {/* Role-Based Access Control Matrix */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Shield className="w-4 h-4 text-blue-600" />
                  <span>Role-Based Access Control & Approval Gate Matrix</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Strict separation between Learners, Educators (staged for approval), and Administrators.
                </p>
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 text-slate-700 font-semibold border-b border-slate-200">
                    <th className="py-2.5 px-3.5">Capability</th>
                    <th className="py-2.5 px-3.5">Learner</th>
                    <th className="py-2.5 px-3.5">Educator / Instructor</th>
                    <th className="py-2.5 px-3.5">Administrator</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {manualData.roleMatrix.map((row) => (
                    <tr key={row.capability} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3.5 font-semibold text-slate-900">{row.capability}</td>
                      <td className="py-2.5 px-3.5 text-slate-600">{row.learner}</td>
                      <td className="py-2.5 px-3.5 text-amber-800 font-medium">{row.educator}</td>
                      <td className="py-2.5 px-3.5 text-emerald-800 font-medium">{row.admin}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Step-by-Step Software Guide Sections */}
          {filteredSections.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-xs text-slate-500">
              No guide sections matched &ldquo;{searchTerm}&rdquo;.
            </div>
          ) : (
            <div className="space-y-4">
              {filteredSections.map((section) => (
                <div
                  key={section.id}
                  className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4"
                >
                  <div className="border-b border-slate-100 pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-medium text-blue-700">
                        {section.number}. {section.audience}
                      </div>
                      <h3 className="text-lg font-bold text-slate-900 mt-0.5">{section.title}</h3>
                    </div>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                    {section.summary}
                  </p>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {section.steps.map((step) => (
                      <div
                        key={step.heading}
                        className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2"
                      >
                        <h4 className="font-bold text-xs sm:text-sm text-slate-900">
                          {step.heading}
                        </h4>
                        <ul className="space-y-1.5 text-xs text-slate-600 list-disc pl-4">
                          {step.details.map((d, idx) => (
                            <li key={idx} className="leading-relaxed">
                              {d}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Auto-Detected Features & Change History */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <GitBranch className="w-4 h-4 text-blue-600" />
                <span>Automatically Detected Features & Change History</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Tracks codebase module changes and runtime catalog/branding updates automatically.
              </p>
            </div>

            {manualData.runtimeEvents.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-bold text-slate-800">
                  Recent Live Catalog & Branding Updates
                </h4>
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl bg-slate-50/50">
                  {manualData.runtimeEvents.map((ev, idx) => (
                    <div
                      key={`${ev.timestamp}_${idx}`}
                      className="px-4 py-2.5 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-1"
                    >
                      <span className="text-slate-800 font-medium">{ev.summary}</span>
                      <span className="text-[11px] font-mono text-slate-500 tabular-nums shrink-0">
                        {ev.timestamp.slice(0, 16).replace('T', ' ')}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-3">
              <h4 className="text-xs font-bold text-slate-800">
                Codebase Feature Detection Changelog
              </h4>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
                {manualData.manifest.detectedChanges.map((ch) => (
                  <div key={`${ch.date}_${ch.fingerprint}`} className="p-4 space-y-1.5 text-xs">
                    <div className="flex flex-wrap items-center gap-2 text-slate-500">
                      <span className="font-mono font-semibold text-slate-800 tabular-nums">
                        {ch.date}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-blue-700">{ch.fingerprint}</span>
                    </div>
                    <p className="text-slate-700 font-medium leading-relaxed">{ch.summary}</p>
                    {ch.addedItems.length > 0 && (
                      <p className="text-[11px] text-slate-500">
                        <strong className="text-slate-700">Detected additions:</strong>{' '}
                        {ch.addedItems.join(', ')}
                      </p>
                    )}
                    {ch.removedItems.length > 0 && (
                      <p className="text-[11px] text-slate-500">
                        <strong className="text-slate-700">Detected removals:</strong>{' '}
                        {ch.removedItems.join(', ')}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* VIEW 2: AUTO-DETECTED MODULES & FIRESTORE SCHEMA */}
      {viewMode === 'modules' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <h3 className="text-base font-bold text-slate-900">
              Admin & Educator Console Modules ({filteredAdminTabs.length})
            </h3>
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 text-slate-700 font-semibold border-b border-slate-200">
                    <th className="py-2.5 px-3.5">Tab ID</th>
                    <th className="py-2.5 px-3.5">Module Label</th>
                    <th className="py-2.5 px-3.5">Access Scope</th>
                    <th className="py-2.5 px-3.5">Capabilities</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredAdminTabs.map((tab) => (
                    <tr key={tab.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3.5 font-mono text-blue-700 whitespace-nowrap">{tab.id}</td>
                      <td className="py-2.5 px-3.5 font-semibold text-slate-900 whitespace-nowrap">{tab.label}</td>
                      <td className="py-2.5 px-3.5 text-slate-600 whitespace-nowrap">{tab.audience}</td>
                      <td className="py-2.5 px-3.5 text-slate-600">{tab.summary}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <h3 className="text-base font-bold text-slate-900">
              Detected Pages & Views ({filteredPages.length})
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredPages.map((p) => (
                <div key={p.file} className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-xs text-slate-900">{p.name}</span>
                    <span className="font-mono text-[10px] text-slate-500">{p.file}</span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">{p.summary}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Database className="w-4 h-4 text-blue-600" />
              <span>Detected Cloud Firestore Collections ({filteredCollections.length})</span>
            </h3>
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 text-slate-700 font-semibold border-b border-slate-200">
                    <th className="py-2.5 px-3.5">Firestore Path</th>
                    <th className="py-2.5 px-3.5">Blueprint Entity</th>
                    <th className="py-2.5 px-3.5">Purpose</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredCollections.map((col) => (
                    <tr key={col.path} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3.5 font-mono text-blue-700 whitespace-nowrap">{col.path}</td>
                      <td className="py-2.5 px-3.5 font-semibold text-slate-900 whitespace-nowrap">{col.entity}</td>
                      <td className="py-2.5 px-3.5 text-slate-600">{col.description}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* VIEW 3: LIVE MARKDOWN SOURCE PREVIEW */}
      {viewMode === 'markdown' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Live Synchronized Markdown Manual
              </h3>
              <p className="text-xs text-slate-500">
                Mirrors the repository&apos;s auto-generated Markdown manual merged with your live Firestore catalog and branding.
              </p>
            </div>
            <span className="text-xs font-mono text-slate-500 tabular-nums">
              {liveMarkdown.length.toLocaleString()} chars
            </span>
          </div>
          <pre className="p-4 rounded-xl bg-slate-950 text-slate-100 text-xs font-mono leading-relaxed overflow-x-auto max-h-[640px] whitespace-pre-wrap">
            {liveMarkdown}
          </pre>
        </div>
      )}
    </div>
  );
};
