import React, { useState } from 'react';
import { X, Layers, Database, Shield, BookOpen, GitBranch, Cpu, CheckCircle2 } from 'lucide-react';

interface DocumentationModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const DocumentationModal: React.FC<DocumentationModalProps> = ({ isOpen, onClose }) => {
  const [activeTab, setActiveTab] = useState<'charter' | 'architecture' | 'schema' | 'security' | 'roles' | 'roadmap'>('architecture');

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-6 bg-slate-900/50 backdrop-blur-xs animate-in fade-in">
      <div className="relative w-full max-w-5xl 2xl:max-w-6xl h-[90dvh] sm:h-[85dvh] bg-white border border-slate-200 rounded-2xl shadow-2xl flex flex-col text-slate-900 overflow-hidden">
        
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-2 px-4 sm:px-6 py-3 sm:py-4 border-b border-slate-200 bg-slate-50">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center border border-blue-200 shrink-0">
              <Layers className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-sm sm:text-base font-['Space_Grotesk'] text-slate-900 leading-snug">
                Sportech Education — System Architecture & PRD
              </h3>
              <p className="text-xs text-slate-500 truncate">
                Official Engineering Documentation • Sportech Innovations • Uganda & East Africa
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-200 transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1 px-4 sm:px-6 border-b border-slate-200 bg-slate-50/50 overflow-x-auto py-2">
          {[
            { id: 'architecture', label: 'Architecture & Flow', icon: Cpu },
            { id: 'schema', label: 'Firestore Data Dictionary', icon: Database },
            { id: 'security', label: 'Security & Rules', icon: Shield },
            { id: 'roles', label: 'Roles & RBAC', icon: BookOpen },
            { id: 'charter', label: 'Project Charter & Scope', icon: GitBranch },
            { id: 'roadmap', label: 'Future Web App Roadmap', icon: CheckCircle2 },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap flex items-center gap-2 transition-colors ${
                  isActive
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-8 space-y-6 text-slate-600 text-xs sm:text-sm leading-relaxed">
          
          {/* ARCHITECTURE TAB */}
          {activeTab === 'architecture' && (
            <div className="space-y-6 animate-in fade-in">
              <div>
                <h4 className="text-lg font-bold text-slate-900 font-['Space_Grotesk'] mb-2">
                  System Architecture & Data-Flow
                </h4>
                <p className="text-slate-500 text-xs">
                  Sportech Education is architected as a high-performance modern Single-Page Application (React 19 + TypeScript + Vite) coupled with Google Cloud Firebase serverless infrastructure.
                </p>
              </div>

              <div className="p-3.5 sm:p-4 rounded-xl bg-slate-900 text-slate-200 space-y-3 font-mono text-[11px] sm:text-xs shadow-xs overflow-x-auto">
                <div className="text-blue-400 font-bold">// High-Level Architecture Topology</div>
                <div>
                  [Client Tier: Vite + React 19 + Tailwind v4 + Motion UI]
                  <br />
                  &nbsp;&nbsp;&nbsp;&nbsp;│
                  <br />
                  &nbsp;&nbsp;&nbsp;&nbsp;├──► [Firebase Authentication] (Google OAuth & Email/Password State)
                  <br />
                  &nbsp;&nbsp;&nbsp;&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;└── JWT verification, UID association
                  <br />
                  &nbsp;&nbsp;&nbsp;&nbsp;├──► [Cloud Firestore Enterprise] (Custom Database ID: ai-studio-9096af3d-2167-4f13-84fb-4c6528b31c5b)
                  <br />
                  &nbsp;&nbsp;&nbsp;&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;├── public collections: /services, /sports, /courses, /courses/[id]/lessons
                  <br />
                  &nbsp;&nbsp;&nbsp;&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;├── educator/admin: /educators, /users
                  <br />
                  &nbsp;&nbsp;&nbsp;&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;├── learner restricted: /users/[uid], /enrolments/[id], /progress/[id]
                  <br />
                  &nbsp;&nbsp;&nbsp;&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;└── staff audit: /enquiries, /enrolments
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <h5 className="font-bold text-slate-900 text-xs">1. Code Academy</h5>
                  <p className="text-xs text-slate-600">
                    Software engineering, match telemetry in Python, wearable sensors, and sports analytics algorithms.
                  </p>
                </div>
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <h5 className="font-bold text-slate-900 text-xs">2. Athlete Education</h5>
                  <p className="text-xs text-slate-600">
                    Dual-career synchronization with university degrees, wealth preservation, media presence, and anti-doping integrity.
                  </p>
                </div>
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <h5 className="font-bold text-slate-900 text-xs">3. Coach Education</h5>
                  <p className="text-xs text-slate-600">
                    Tactical periodisation, game models, session plans, and child safeguarding across 10 core sports in Uganda.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* SCHEMA / DATA DICTIONARY TAB */}
          {activeTab === 'schema' && (
            <div className="space-y-6 animate-in fade-in">
              <div>
                <h4 className="text-lg font-bold text-slate-900 font-['Space_Grotesk'] mb-2">
                  Cloud Firestore Entity Schema
                </h4>
                <p className="text-slate-500 text-xs">
                  Authoritative collections and data structures deployed to Cloud Firestore.
                </p>
              </div>

              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="font-mono text-xs font-bold text-blue-700">/educators/{'{educatorId}'}</div>
                  <p className="text-xs text-slate-600">
                    Stores educator accounts provisioned by administrators. Attributes: <code>username</code>, <code>email</code>, <code>displayName</code>, <code>role: 'educator'</code>, <code>targetService: 'all'</code>, <code>status: 'active'</code>.
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="font-mono text-xs font-bold text-blue-700">/courses/{'{courseId}'}</div>
                  <p className="text-xs text-slate-600">
                    Stores full syllabus courses. Includes <code>serviceId</code>, <code>sportId</code>, <code>title</code>, <code>description</code>, <code>learningObjectives</code>, <code>publicationStatus</code>.
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="font-mono text-xs font-bold text-blue-700">/enrolments/{'{enrolmentId}'}</div>
                  <p className="text-xs text-slate-600">
                    Tracks learner enrolment records with <code>userId</code>, <code>courseId</code>, <code>status: 'active' | 'completed'</code>, <code>enrolledAt</code>.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* SECURITY & RULES TAB */}
          {activeTab === 'security' && (
            <div className="space-y-6 animate-in fade-in">
              <div>
                <h4 className="text-lg font-bold text-slate-900 font-['Space_Grotesk'] mb-2">
                  Security Architecture & Access Rules
                </h4>
                <p className="text-slate-500 text-xs">
                  Enforces least-privilege security via Firestore security rules.
                </p>
              </div>

              <div className="p-3.5 sm:p-4 rounded-xl bg-slate-900 text-slate-100 font-mono text-[11px] sm:text-xs space-y-2 overflow-x-auto">
                <div className="text-emerald-400 font-bold">// Rule Helpers Summary</div>
                <div className="text-slate-300">
                  function isSignedIn() &#123; return request.auth != null; &#125;<br />
                  function isAdmin() &#123; return isSignedIn() && (request.auth.token.email == 'admin@sportech.com' || exists(/databases/$(database)/documents/admins/$(request.auth.uid))); &#125;<br />
                  function isEducator() &#123; return isSignedIn() && (exists(/databases/$(database)/documents/educators/$(request.auth.uid)) || get(/databases/$(database)/documents/users/$(request.auth.uid)).data.role == 'educator'); &#125;<br />
                  function canManageContent() &#123; return isAdmin() || isEducator(); &#125;
                </div>
              </div>
            </div>
          )}

          {/* ROLES & RBAC TAB */}
          {activeTab === 'roles' && (
            <div className="space-y-6 animate-in fade-in">
              <div>
                <h4 className="text-lg font-bold text-slate-900 font-['Space_Grotesk'] mb-2">
                  Role-Based Access Control (RBAC) Matrix
                </h4>
                <p className="text-slate-500 text-xs">
                  Explicit permission model across Learner, Educator, and Administrator roles.
                </p>
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 text-slate-700 font-semibold border-b border-slate-200">
                      <th className="py-2.5 px-3">Role</th>
                      <th className="py-2.5 px-3">Learning Materials CRUD</th>
                      <th className="py-2.5 px-3">Learner Grading</th>
                      <th className="py-2.5 px-3">Learners Management</th>
                      <th className="py-2.5 px-3">Course Addition</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    <tr>
                      <td className="py-2.5 px-3 font-semibold text-slate-900">Learner</td>
                      <td className="py-2.5 px-3 text-slate-500">Read & Submit Work</td>
                      <td className="py-2.5 px-3 text-slate-400">View Own Grades</td>
                      <td className="py-2.5 px-3 text-slate-600">Self-Enrol</td>
                      <td className="py-2.5 px-3 text-slate-400">—</td>
                    </tr>
                    <tr>
                      <td className="py-2.5 px-3 font-semibold text-indigo-700">Educator</td>
                      <td className="py-2.5 px-3 text-emerald-700 font-medium">Full CRUD (Assignments, Quizzes, Questions, All Data Forms)</td>
                      <td className="py-2.5 px-3 text-emerald-700 font-medium">Evaluate & Grade Learners</td>
                      <td className="py-2.5 px-3 text-slate-500 font-medium">Read-Only Audit (Cannot Add or Remove Learners)</td>
                      <td className="py-2.5 px-3 text-slate-500 font-medium">Cannot Add Courses (Admin Only)</td>
                    </tr>
                    <tr>
                      <td className="py-2.5 px-3 font-semibold text-blue-700">Administrator</td>
                      <td className="py-2.5 px-3 text-emerald-700 font-medium">Full Authority</td>
                      <td className="py-2.5 px-3 text-emerald-700 font-medium">Full Oversight</td>
                      <td className="py-2.5 px-3 text-emerald-700 font-medium">Provision & Manage Accounts</td>
                      <td className="py-2.5 px-3 text-emerald-700 font-medium">Add & Archive Courses</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* CHARTER & SCOPE TAB */}
          {activeTab === 'charter' && (
            <div className="space-y-6 animate-in fade-in">
              <div>
                <h4 className="text-lg font-bold text-slate-900 font-['Space_Grotesk'] mb-2">
                  Project Charter & Scope Boundary
                </h4>
                <p className="text-slate-500 text-xs">
                  Sportech Education is founded by Sportech Innovations to bridge the massive gap between modern digital capabilities, athletic dual-career realities, and scientific coaching standards in East Africa.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <h5 className="font-bold text-slate-900 text-xs">Core Objectives</h5>
                  <ul className="list-disc pl-4 space-y-1 text-slate-600 text-xs">
                    <li>Provide certified digital skill tracks tailored for the sports industry.</li>
                    <li>Equip athletes with financial literacy, media readiness, and second-career degrees.</li>
                    <li>Standardize coaching pedagogy across 10 core sports in Uganda and the region.</li>
                    <li>Deploy a scalable serverless architecture on Google Cloud Firebase.</li>
                  </ul>
                </div>
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <h5 className="font-bold text-slate-900 text-xs">Guiding Boundaries</h5>
                  <ul className="list-disc pl-4 space-y-1 text-slate-600 text-xs">
                    <li>No mock persistence: All changes persist to Cloud Firestore.</li>
                    <li>No unaccredited license claims: Certificates represent internal Sportech completion.</li>
                    <li>Zero-Trust security rules deployed to prevent unauthorized record edits.</li>
                  </ul>
                </div>
              </div>
            </div>
          )}

          {/* ROADMAP TAB */}
          {activeTab === 'roadmap' && (
            <div className="space-y-6 animate-in fade-in">
              <div>
                <h4 className="text-lg font-bold text-slate-900 font-['Space_Grotesk'] mb-2">
                  Phased Web Application Roadmap
                </h4>
                <p className="text-slate-500 text-xs">
                  Expansion path from the present MVP release into an all-encompassing Learning Management System (LMS).
                </p>
              </div>

              <div className="space-y-3">
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-start gap-3">
                  <div className="px-2 py-1 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold">Phase 1</div>
                  <div>
                    <h5 className="font-bold text-slate-900 text-xs">Current MVP (Deployed)</h5>
                    <p className="text-xs text-slate-600">
                      Full-stack website with 3 core services, 10-sport coach catalogue, Firebase Auth (Google & Email), Firestore data layer, real enrolment, interactive lesson viewer, lesson progress tracking, enquiry submission, and admin management console.
                    </p>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-start gap-3">
                  <div className="px-2 py-1 rounded bg-blue-50 text-blue-700 border border-blue-200 text-xs font-bold">Phase 2</div>
                  <div>
                    <h5 className="font-bold text-slate-900 text-xs">Interactive LMS & Video Streaming</h5>
                    <p className="text-xs text-slate-600">
                      Cloud Storage video streaming for drill demonstrations, multiple-choice quizzes per lesson, automated certificate PDF generation, and cohort chat discussions.
                    </p>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-start gap-3">
                  <div className="px-2 py-1 rounded bg-indigo-50 text-indigo-800 border border-indigo-200 text-xs font-bold">Phase 3</div>
                  <div>
                    <h5 className="font-bold text-slate-900 text-xs">Mobile PWA &amp; Federation Portals</h5>
                    <p className="text-xs text-slate-600">
                      Progressive Web App with offline caching for field coaches, real-time telemetry sync, and federated national federation dashboards.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

        </div>

        {/* Modal Footer */}
        <div className="px-4 sm:px-6 py-3 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span className="truncate">Project ID: ai-studio-applet-webapp-540b4</span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-800 font-medium transition-colors"
          >
            Close Documentation
          </button>
        </div>

      </div>
    </div>
  );
};
