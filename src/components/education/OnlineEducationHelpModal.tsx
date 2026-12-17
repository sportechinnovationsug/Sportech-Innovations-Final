import React, { useState } from 'react';
import {
  X,
  BookOpen,
  FileCheck,
  Award,
  Shield,
  LifeBuoy,
  Phone,
  Mail,
  Calendar,
  Layers,
  Search,
  CheckCircle2,
  Sparkles,
  AlertCircle,
  GraduationCap,
  FileText,
  Video,
  Monitor,
  Download,
  Send,
} from 'lucide-react';

interface OnlineEducationHelpModalProps {
  isOpen: boolean;
  onClose: () => void;
  openEnquiryModal: () => void;
  openScheduleModal: () => void;
  openDocsModal: () => void;
  setCurrentView: (view: string) => void;
  initialTopic?: string;
}

type HelpCategory = 'getting_started' | 'assessments' | 'grading' | 'technical' | 'integrity' | 'contact_desk';

export const OnlineEducationHelpModal: React.FC<OnlineEducationHelpModalProps> = ({
  isOpen,
  onClose,
  openEnquiryModal,
  openScheduleModal,
  openDocsModal,
  setCurrentView,
  initialTopic,
}) => {
  const [activeCategory, setActiveCategory] = useState<HelpCategory>(
    (initialTopic as HelpCategory) || 'getting_started'
  );
  const [searchQuery, setSearchQuery] = useState('');

  if (!isOpen) return null;

  const categories = [
    {
      id: 'getting_started' as HelpCategory,
      title: 'Learner Orientation & Academies',
      icon: GraduationCap,
      description: 'Navigating the 4 academies, 30-day free trial, and study rooms',
    },
    {
      id: 'assessments' as HelpCategory,
      title: 'Assessments & Study Materials',
      icon: FileCheck,
      description: 'Differentiating Study/Learn materials vs Graded Submissions',
    },
    {
      id: 'grading' as HelpCategory,
      title: 'Gradebook & Certificates',
      icon: Award,
      description: 'Grading scale, GPA, faculty feedback, and verified credentials',
    },
    {
      id: 'integrity' as HelpCategory,
      title: 'Academic Honor Code',
      icon: Shield,
      description: 'Plagiarism policy, ethical citations, and student responsibilities',
    },
    {
      id: 'technical' as HelpCategory,
      title: 'Technical & Video Diagnostics',
      icon: Monitor,
      description: 'Video streaming, browser compatibility, and mobile experience',
    },
    {
      id: 'contact_desk' as HelpCategory,
      title: 'Desk Administrator Live Support',
      icon: LifeBuoy,
      description: 'Submit tickets, office hours, registrar contacts, and live phone line',
    },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="help-desk-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in"
    >
      <div className="relative w-full max-w-4xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh]">
        
        {/* Desk Administrator Header */}
        <div className="p-5 sm:p-6 bg-linear-to-r from-blue-700 via-blue-800 to-indigo-900 text-white border-b border-blue-600 flex items-start justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-white/10 border border-white/20 flex items-center justify-center text-white shrink-0 shadow-sm mt-0.5">
              <LifeBuoy className="w-6 h-6 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-white/20 text-white border border-white/30">
                  Online Education Help Desk
                </span>
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/20 text-emerald-200 border border-emerald-400/30">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  Desk Administrator On-Duty
                </span>
                <span className="text-[11px] text-blue-200">
                  Mon–Sat 8:00 AM – 8:00 PM EAT
                </span>
              </div>
              <h2 id="help-desk-title" className="text-lg sm:text-xl font-bold font-['Space_Grotesk'] mt-1">
                Sportech Learner Services & Academic Support Desk
              </h2>
              <p className="text-xs text-blue-100 max-w-2xl mt-0.5">
                Benchmarked against leading global digital learning platforms (Canvas LMS, Coursera, edX) to deliver professional academic guidance, assessment troubleshooting, and student services.
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 text-blue-200 hover:text-white hover:bg-white/10 rounded-xl transition-colors cursor-pointer shrink-0"
            aria-label="Close Help Desk"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Search Bar Row */}
        <div className="p-3.5 sm:px-6 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="relative w-full sm:max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search help topics (e.g. submit assignment, 30-day trial, video error)..."
              className="w-full pl-9 pr-4 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-hidden focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-colors"
            />
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto shrink-0">
            <button
              onClick={() => {
                onClose();
                openEnquiryModal();
              }}
              className="flex-1 sm:flex-none px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs flex items-center justify-center gap-1.5 shadow-xs transition-colors cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Submit Support Ticket</span>
            </button>
            <button
              onClick={() => {
                onClose();
                openScheduleModal();
              }}
              className="flex-1 sm:flex-none px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Calendar className="w-3.5 h-3.5 text-indigo-600" />
              <span>Term Calendar</span>
            </button>
          </div>
        </div>

        {/* Two-Column Workspace Layout */}
        <div className="flex-1 overflow-hidden flex flex-col md:flex-row">
          
          {/* Left Category Sidebar */}
          <div className="w-full md:w-72 bg-slate-50/80 border-b md:border-b-0 md:border-r border-slate-200 p-3 sm:p-4 space-y-1.5 overflow-y-auto shrink-0">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block px-2 mb-2">
              Help Desk Navigation
            </span>
            {categories.map((cat) => {
              const Icon = cat.icon;
              const isActive = activeCategory === cat.id;

              return (
                <button
                  key={cat.id}
                  onClick={() => setActiveCategory(cat.id)}
                  className={`w-full text-left p-3 rounded-2xl transition-all flex items-start gap-3 cursor-pointer ${
                    isActive
                      ? 'bg-blue-600 text-white shadow-xs font-semibold'
                      : 'hover:bg-slate-100 text-slate-700'
                  }`}
                >
                  <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${isActive ? 'text-white' : 'text-blue-600'}`} />
                  <div className="min-w-0">
                    <div className="text-xs leading-snug truncate">{cat.title}</div>
                    <div className={`text-[10px] line-clamp-1 mt-0.5 ${isActive ? 'text-blue-100' : 'text-slate-500'}`}>
                      {cat.description}
                    </div>
                  </div>
                </button>
              );
            })}

            <div className="pt-4 border-t border-slate-200 px-2 space-y-2">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                Quick Actions
              </span>
              <button
                onClick={() => {
                  onClose();
                  openDocsModal();
                }}
                className="w-full text-left p-2 rounded-xl text-xs text-slate-700 hover:bg-slate-100 flex items-center gap-2 cursor-pointer transition-colors"
              >
                <Layers className="w-3.5 h-3.5 text-blue-600" />
                <span>System Architecture Docs</span>
              </button>
              <button
                onClick={() => {
                  onClose();
                  setCurrentView('contact');
                }}
                className="w-full text-left p-2 rounded-xl text-xs text-slate-700 hover:bg-slate-100 flex items-center gap-2 cursor-pointer transition-colors"
              >
                <Phone className="w-3.5 h-3.5 text-emerald-600" />
                <span>Institutional Contact Page</span>
              </button>
            </div>
          </div>

          {/* Right Content Area */}
          <div className="flex-1 p-5 sm:p-7 overflow-y-auto space-y-6 text-slate-800">
            
            {/* CATEGORY 1: LEARNER ORIENTATION */}
            {activeCategory === 'getting_started' && (
              <div className="space-y-5 animate-in fade-in">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded text-[10px] font-bold uppercase bg-blue-50 text-blue-700 border border-blue-200">
                      Orientation Guide
                    </span>
                    <span className="text-xs text-slate-500">Learner Handbook §1.1</span>
                  </div>
                  <h3 className="text-lg font-bold text-slate-900 font-['Space_Grotesk'] mt-1">
                    Navigating the Sportech Education Ecosystem
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed mt-1">
                    Sportech Education operates four specialized professional academies across East Africa. Every learner is granted dedicated portal tools for their enrolled curriculum.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-4 rounded-2xl bg-blue-50/70 border border-blue-100 space-y-1.5">
                    <div className="font-bold text-blue-900 flex items-center gap-1.5">
                      <GraduationCap className="w-4 h-4 text-blue-600" />
                      <span>Sportech Code Academy</span>
                    </div>
                    <p className="text-slate-600 text-[11px] leading-relaxed">
                      Engineering software for athletic performance, match telemetry, automated tactical vision algorithms, and sports technology web applications.
                    </p>
                  </div>

                  <div className="p-4 rounded-2xl bg-indigo-50/70 border border-indigo-100 space-y-1.5">
                    <div className="font-bold text-indigo-900 flex items-center gap-1.5">
                      <BookOpen className="w-4 h-4 text-indigo-600" />
                      <span>Sportech Athlete Academy</span>
                    </div>
                    <p className="text-slate-600 text-[11px] leading-relaxed">
                      Holistic athletic education spanning sports science, nutrition, injury prevention, career management, and anti-doping regulations.
                    </p>
                  </div>

                  <div className="p-4 rounded-2xl bg-sky-50/70 border border-sky-100 space-y-1.5">
                    <div className="font-bold text-sky-900 flex items-center gap-1.5">
                      <Award className="w-4 h-4 text-sky-600" />
                      <span>Sportech Coaches Academy</span>
                    </div>
                    <p className="text-slate-600 text-[11px] leading-relaxed">
                      Modern tactical pedagogy, drills development, sports psychology, and data-driven training periodization for modern team managers.
                    </p>
                  </div>

                  <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-100 space-y-1.5">
                    <div className="font-bold text-amber-900 flex items-center gap-1.5">
                      <Shield className="w-4 h-4 text-amber-600" />
                      <span>Sportech Referees Academy</span>
                    </div>
                    <p className="text-slate-600 text-[11px] leading-relaxed">
                      Match officiating standards, rulebooks, VAR operations, dispute de-escalation, physical conditioning, and regional certifications.
                    </p>
                  </div>
                </div>

                {/* 30-Day Free Platform Trial Explanation */}
                <div className="p-4 rounded-2xl bg-linear-to-r from-amber-50 via-white to-amber-50 border border-amber-200 space-y-2">
                  <div className="flex items-center gap-2 text-amber-900 font-bold text-xs">
                    <Sparkles className="w-4 h-4 text-amber-600" />
                    <span>30-Day Free Trial Policy for Every Learner</span>
                  </div>
                  <p className="text-xs text-slate-700 leading-relaxed">
                    All courses across the platform are open with 100% free access for the first 30 days from your registration timestamp. Your Learner Dashboard features an active live counter displaying remaining trial days. You can complete units, attend virtual lectures, and submit assignments during this period without upfront billing.
                  </p>
                </div>

                {/* Switching Apps & Access Rules */}
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                  <h4 className="font-bold text-xs text-slate-900">
                    Switching Between Academies: Sign-Up & Sign-In Requirements
                  </h4>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    To maintain strict academic record separation, clicking a link to a different academy while inside an app requires that you have signed up or signed in for that specific academy. This guarantees your grades, enrolled course progress, and educator assignments are isolated to your designated study stream.
                  </p>
                </div>
              </div>
            )}

            {/* CATEGORY 2: ASSESSMENTS VS STUDY MATERIALS */}
            {activeCategory === 'assessments' && (
              <div className="space-y-5 animate-in fade-in">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded text-[10px] font-bold uppercase bg-emerald-50 text-emerald-800 border border-emerald-200">
                      Pedagogical Distinction
                    </span>
                    <span className="text-xs text-slate-500">Assessments Protocol §2.3</span>
                  </div>
                  <h3 className="text-lg font-bold text-slate-900 font-['Space_Grotesk'] mt-1">
                    Understanding "Study Material" vs "Graded Submissions"
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed mt-1">
                    Benchmarked against university LMS standards (Canvas LMS / Blackboard), educational resources are organized into two distinct functional categories:
                  </p>
                </div>

                {/* Side-by-side comparison */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Left: Study Material */}
                  <div className="p-4 rounded-2xl bg-emerald-50/50 border border-emerald-200 space-y-3">
                    <div className="flex items-center gap-2 text-emerald-900 font-bold text-xs">
                      <BookOpen className="w-4 h-4 text-emerald-600" />
                      <span>1. Study Materials ("Learn / Study")</span>
                    </div>
                    <p className="text-[11px] text-slate-700 leading-relaxed">
                      Foundational reading documents, video lecture recordings, tactical diagrams, and reference guides.
                    </p>
                    <div className="p-2.5 rounded-xl bg-white border border-emerald-200 text-[11px] text-emerald-800 space-y-1">
                      <div className="font-bold flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        <span>No Submission Required</span>
                      </div>
                      <p className="text-slate-600 text-[10px]">
                        The "Submit" button is intentionally omitted. Click <strong>"Study Material"</strong> to open the lecture notes reader or media viewer at your own pace.
                      </p>
                    </div>
                  </div>

                  {/* Right: Graded Assessments */}
                  <div className="p-4 rounded-2xl bg-blue-50/50 border border-blue-200 space-y-3">
                    <div className="flex items-center gap-2 text-blue-900 font-bold text-xs">
                      <FileCheck className="w-4 h-4 text-blue-600" />
                      <span>2. Graded Assessments ("Submit")</span>
                    </div>
                    <p className="text-[11px] text-slate-700 leading-relaxed">
                      Unit assignments, tests, coding practicums, drills, and multiple-choice quizzes designed to test competence.
                    </p>
                    <div className="p-2.5 rounded-xl bg-white border border-blue-200 text-[11px] text-blue-800 space-y-1">
                      <div className="font-bold flex items-center gap-1.5">
                        <Send className="w-3.5 h-3.5 text-blue-600" />
                        <span>Active Hand-In Button</span>
                      </div>
                      <p className="text-slate-600 text-[10px]">
                        Click <strong>"Submit Task"</strong> or <strong>"Take Quiz"</strong> to hand in your solution via file upload, external link, or quiz answer selection.
                      </p>
                    </div>
                  </div>
                </div>

                {/* Handing In Work Guidelines */}
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                  <h4 className="font-bold text-xs text-slate-900 flex items-center gap-1.5">
                    <FileText className="w-4 h-4 text-blue-600" />
                    <span>Accepted Assignment Submission Methods</span>
                  </h4>
                  <ul className="space-y-2 text-xs text-slate-600">
                    <li className="flex items-start gap-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-blue-600 mt-1.5 shrink-0" />
                      <span><strong>File Upload:</strong> PDF, Word (.docx), Excel (.xlsx), PowerPoint (.pptx), or ZIP archive (for programming lab source code). Max size 25MB.</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-blue-600 mt-1.5 shrink-0" />
                      <span><strong>External Solution Link:</strong> Shareable web link (e.g. Google Drive, Google Docs, GitHub repository, Figma board, or video link). Ensure link permissions are set to "Anyone with link can view".</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-blue-600 mt-1.5 shrink-0" />
                      <span><strong>Interactive Multiple-Choice Quizzes:</strong> Instant automatic grading upon answering all required questions.</span>
                    </li>
                  </ul>
                </div>
              </div>
            )}

            {/* CATEGORY 3: GRADING & CERTIFICATES */}
            {activeCategory === 'grading' && (
              <div className="space-y-5 animate-in fade-in">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded text-[10px] font-bold uppercase bg-indigo-50 text-indigo-700 border border-indigo-200">
                      Academic Records
                    </span>
                    <span className="text-xs text-slate-500">Grading System §3.0</span>
                  </div>
                  <h3 className="text-lg font-bold text-slate-900 font-['Space_Grotesk'] mt-1">
                    Grading System, GPA Calculation & Certificates
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed mt-1">
                    Official grades are grouped strictly within each enrolled course, reflecting weighted continuous assessment marks, practicum drill scores, and faculty reviews.
                  </p>
                </div>

                {/* Grade Scale Table */}
                <div className="border border-slate-200 rounded-2xl overflow-x-auto text-xs">
                  <table className="w-full text-left">
                    <thead className="bg-slate-50 text-slate-700 font-bold border-b border-slate-200">
                      <tr>
                        <th className="py-2.5 px-3">Grade</th>
                        <th className="py-2.5 px-3">Score Range</th>
                        <th className="py-2.5 px-3">Academic Standing</th>
                        <th className="py-2.5 px-3">Certificate Eligibility</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-slate-600">
                      <tr>
                        <td className="py-2 px-3 font-bold text-emerald-700">A (Distinction)</td>
                        <td className="py-2 px-3 font-mono">85% – 100%</td>
                        <td className="py-2 px-3">Exceptional Mastery</td>
                        <td className="py-2 px-3 text-emerald-600 font-medium">Eligible with Honors</td>
                      </tr>
                      <tr>
                        <td className="py-2 px-3 font-bold text-blue-700">B (Credit)</td>
                        <td className="py-2 px-3 font-mono">70% – 84%</td>
                        <td className="py-2 px-3">Proficient Competency</td>
                        <td className="py-2 px-3 text-emerald-600 font-medium">Eligible</td>
                      </tr>
                      <tr>
                        <td className="py-2 px-3 font-bold text-sky-700">C (Pass)</td>
                        <td className="py-2 px-3 font-mono">55% – 69%</td>
                        <td className="py-2 px-3">Satisfactory Completion</td>
                        <td className="py-2 px-3 text-emerald-600 font-medium">Eligible</td>
                      </tr>
                      <tr>
                        <td className="py-2 px-3 font-bold text-rose-700">F (Revision)</td>
                        <td className="py-2 px-3 font-mono">Below 55%</td>
                        <td className="py-2 px-3">Requires Revision</td>
                        <td className="py-2 px-3 text-rose-600 font-medium">Resubmission Required</td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* Verified Certificates */}
                <div className="p-4 rounded-2xl bg-indigo-50/70 border border-indigo-200 space-y-2">
                  <div className="flex items-center gap-2 text-indigo-900 font-bold text-xs">
                    <Award className="w-4 h-4 text-indigo-600" />
                    <span>Sportech Verified Certificate of Completion</span>
                  </div>
                  <p className="text-xs text-slate-700 leading-relaxed">
                    Once all course units are completed and assessments meet or exceed the 55% threshold, a "View Completion Certificate" button unlocks on your dashboard. Certificates feature encrypted Verification IDs verifiable by regional sports clubs, national federations, and technical employers.
                  </p>
                </div>
              </div>
            )}

            {/* CATEGORY 4: ACADEMIC INTEGRITY */}
            {activeCategory === 'integrity' && (
              <div className="space-y-5 animate-in fade-in">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded text-[10px] font-bold uppercase bg-rose-50 text-rose-700 border border-rose-200">
                      Honor Code
                    </span>
                    <span className="text-xs text-slate-500">Student Conduct §4.0</span>
                  </div>
                  <h3 className="text-lg font-bold text-slate-900 font-['Space_Grotesk'] mt-1">
                    Academic Honesty & Anti-Plagiarism Policy
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed mt-1">
                    Sportech Education holds all learners and educators to stringent academic standards to maintain the international credibility of our credentials.
                  </p>
                </div>

                <div className="space-y-3 text-xs text-slate-700">
                  <div className="p-4 rounded-2xl bg-white border border-slate-200 space-y-2">
                    <h4 className="font-bold text-slate-900 flex items-center gap-2">
                      <Shield className="w-4 h-4 text-rose-600" />
                      <span>Original Work Expectation</span>
                    </h4>
                    <p className="text-slate-600 leading-relaxed text-[11px]">
                      All written submissions, coaching philosophies, programming scripts, and referee match reports must be your original work. When citing tactical treatises, rulebooks, or published code algorithms, you must provide proper references.
                    </p>
                  </div>

                  <div className="p-4 rounded-2xl bg-white border border-slate-200 space-y-2">
                    <h4 className="font-bold text-slate-900 flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 text-amber-600" />
                      <span>Zero Tolerance for Assessment Fraud</span>
                    </h4>
                    <p className="text-slate-600 leading-relaxed text-[11px]">
                      Sharing completed quiz solutions, taking tests on behalf of other learners, or uploading uncredited AI-generated essays without practical analysis violates our Honor Code and may result in immediate credential revocation.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* CATEGORY 5: TECHNICAL TROUBLESHOOTING */}
            {activeCategory === 'technical' && (
              <div className="space-y-5 animate-in fade-in">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded text-[10px] font-bold uppercase bg-slate-100 text-slate-700 border border-slate-200">
                      System Diagnostics
                    </span>
                    <span className="text-xs text-slate-500">Technical Support §5.1</span>
                  </div>
                  <h3 className="text-lg font-bold text-slate-900 font-['Space_Grotesk'] mt-1">
                    Video Streaming, Playback & Device Diagnostics
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed mt-1">
                    Learn how our in-app media players operate and resolve common streaming or browser issues:
                  </p>
                </div>

                <div className="space-y-3 text-xs">
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                    <h4 className="font-bold text-slate-900 flex items-center gap-2">
                      <Video className="w-4 h-4 text-blue-600" />
                      <span>In-App Video Streaming Policy</span>
                    </h4>
                    <p className="text-slate-600 text-[11px] leading-relaxed">
                      All course videos and drill demonstrations stream directly inside the platform without external redirect buttons. If a YouTube video shows "Video unavailable", ensure third-party cookies or tracker blockers are not blocking embedded YouTube players.
                    </p>
                  </div>

                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                    <h4 className="font-bold text-slate-900 flex items-center gap-2">
                      <Monitor className="w-4 h-4 text-emerald-600" />
                      <span>Supported Browsers & Requirements</span>
                    </h4>
                    <p className="text-slate-600 text-[11px] leading-relaxed">
                      Sportech is fully optimized for modern desktop and mobile browsers: Google Chrome, Apple Safari (iOS/macOS), Mozilla Firefox, and Microsoft Edge. Recommended internet speed for HD lecture video is at least 3 Mbps.
                    </p>
                  </div>

                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                    <h4 className="font-bold text-slate-900 flex items-center gap-2">
                      <Download className="w-4 h-4 text-purple-600" />
                      <span>Clearing Local Storage & Refreshing</span>
                    </h4>
                    <p className="text-slate-600 text-[11px] leading-relaxed">
                      If your enrolled course progress does not appear immediately after enrolling, click the "Refresh records" button in your dashboard or reload the page to sync with Cloud Firestore.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* CATEGORY 6: DESK ADMINISTRATOR CONTACT */}
            {activeCategory === 'contact_desk' && (
              <div className="space-y-5 animate-in fade-in">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded text-[10px] font-bold uppercase bg-blue-50 text-blue-700 border border-blue-200">
                      Live Support
                    </span>
                    <span className="text-xs text-slate-500">Registrar & Student Services</span>
                  </div>
                  <h3 className="text-lg font-bold text-slate-900 font-['Space_Grotesk'] mt-1">
                    Connect with the Desk Administrator
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed mt-1">
                    Have an urgent enrolment query, billing question, or assessment grade appeal? Contact our student desk administrators directly:
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-4 rounded-2xl bg-white border border-slate-200 space-y-2">
                    <div className="flex items-center gap-2 font-bold text-slate-900">
                      <Phone className="w-4 h-4 text-emerald-600" />
                      <span>Academic Support Hotline</span>
                    </div>
                    <p className="text-slate-500 text-[11px]">
                      Submit an enquiry via the Contact Us page or Support Ticket button below.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        setCurrentView('contact');
                      }}
                      className="text-xs font-bold text-blue-700 hover:underline cursor-pointer"
                    >
                      Open Contact Directory
                    </button>
                  </div>

                  <div className="p-4 rounded-2xl bg-white border border-slate-200 space-y-2">
                    <div className="flex items-center gap-2 font-bold text-slate-900">
                      <Mail className="w-4 h-4 text-blue-600" />
                      <span>Registrar Desk Email</span>
                    </div>
                    <p className="text-slate-500 text-[11px]">
                      Official email for admissions, transcripts, and faculty escalations:
                    </p>
                    <div className="font-mono font-bold text-blue-700 text-xs">
                      sportechinnovationsug@gmail.com
                    </div>
                    <span className="text-[10px] text-slate-400 block">Average response time: &lt; 2 business hours</span>
                  </div>
                </div>

                {/* Direct Action Card */}
                <div className="p-5 rounded-2xl bg-linear-to-r from-blue-600 to-indigo-700 text-white space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm font-['Space_Grotesk']">
                      Submit an Official Help Desk Ticket
                    </span>
                    <Sparkles className="w-4 h-4 text-blue-200" />
                  </div>
                  <p className="text-xs text-blue-100 leading-relaxed">
                    Our student desk administrators track every inquiry with priority ticketing to ensure swift resolution of your course, grading, or technical needs.
                  </p>
                  <button
                    onClick={() => {
                      onClose();
                      openEnquiryModal();
                    }}
                    className="px-5 py-2.5 rounded-xl bg-white text-blue-700 font-bold text-xs uppercase tracking-wider font-['Space_Grotesk'] hover:bg-blue-50 transition-colors shadow-xs cursor-pointer"
                  >
                    Open New Support Ticket
                  </button>
                </div>
              </div>
            )}

          </div>

        </div>

        {/* Footer info bar */}
        <div className="p-3.5 sm:px-6 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-slate-500">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <span>Sportech Education Core Platform • Academic Help Desk v2.4</span>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-semibold cursor-pointer text-xs"
          >
            Close Help Desk
          </button>
        </div>

      </div>
    </div>
  );
};
