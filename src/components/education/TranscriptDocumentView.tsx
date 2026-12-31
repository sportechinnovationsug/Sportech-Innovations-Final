import React, { useEffect, useState } from 'react';
import { Award, CheckCircle2, FileCheck2, ShieldAlert, ShieldCheck } from 'lucide-react';
import { IssuedTranscript } from '../../types';
import { BrandingConfig } from '../../utils/branding';
import {
  ACADEMY_CERTIFICATE_THEMES,
  resolveCertificateBranding,
} from '../../utils/certificateConfig';
import { generateTranscriptQrDataUrl } from '../../utils/qrCodeHelper';
import { safeFormatDate } from '../../utils/safeHelpers';
import {
  TRANSCRIPT_GRADING_LEGEND,
  buildTranscriptVerifyUrl,
} from '../../utils/transcriptConfig';

interface TranscriptDocumentViewProps {
  transcript: IssuedTranscript;
  brandingOverride?: BrandingConfig;
}

export const TranscriptDocumentView: React.FC<TranscriptDocumentViewProps> = ({
  transcript,
  brandingOverride,
}) => {
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const primaryService = transcript.courses[0]?.serviceId || 'coach-education';
  const resolved = resolveCertificateBranding(primaryService, brandingOverride);
  const { global: globalBrand, academy: academyBrand, globalDisplayName, academyDisplayName } =
    resolved;

  useEffect(() => {
    let cancelled = false;
    generateTranscriptQrDataUrl(transcript.verificationId, { width: 240 })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [transcript.verificationId]);

  const verifyUrl = buildTranscriptVerifyUrl(transcript.verificationId);
  const isFull = transcript.transcriptType === 'full';
  const formattedIssueDate = safeFormatDate(
    transcript.issuedAt,
    'en-GB',
    transcript.issuedAt.slice(0, 10)
  );

  return (
    <div
      id="sportech-transcript-sheet"
      className="relative w-full bg-white text-slate-900 border-2 border-slate-900 rounded-xl shadow-lg overflow-hidden"
    >
      {/* Inner Hairline */}
      <div className="m-2 sm:m-3 border border-amber-500/45 rounded-lg p-4 sm:p-7 space-y-6 bg-[#FCFBF9]">
        {/* Institutional Header */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pb-5 border-b border-slate-200">
          <div className="flex items-center gap-3">
            <div className="w-14 h-14 rounded-xl bg-white border border-slate-200 p-1.5 flex items-center justify-center shrink-0 overflow-hidden shadow-xs">
              <img
                src={globalBrand.logoUrl}
                alt={globalDisplayName}
                className="w-full h-full object-contain"
              />
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-amber-700">
                Office of the Academic Registrar
              </p>
              <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight">
                {globalDisplayName}
              </h2>
              <p className="text-[11px] text-slate-500">
                Sportech Innovations &middot; Kampala, Uganda
              </p>
            </div>
          </div>

          <div className="flex flex-col items-center sm:items-end gap-1.5 text-center sm:text-right">
            <span
              className={`px-3 py-1 rounded-md text-[11px] font-extrabold uppercase tracking-wider border ${
                isFull
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-blue-50 text-blue-800 border-blue-200'
              }`}
            >
              {isFull ? 'Official Full Academic Transcript' : 'Official Partial Academic Transcript'}
            </span>
            <p className="text-[11px] font-mono text-slate-600 tabular-nums">
              ID: <strong className="text-slate-900">{transcript.verificationId}</strong>
            </p>
            <p className="text-[11px] text-slate-500 tabular-nums">
              Issued: {formattedIssueDate}
            </p>
          </div>

          {transcript.courses.length === 1 && (
            <div className="hidden lg:flex w-14 h-14 rounded-xl bg-white border border-slate-200 p-1.5 items-center justify-center shrink-0 overflow-hidden shadow-xs">
              <img
                src={academyBrand.logoUrl}
                alt={academyDisplayName}
                className="w-full h-full object-contain"
              />
            </div>
          )}
        </div>

        {/* Revocation Alert if Revoked */}
        {transcript.status === 'revoked' && (
          <div className="p-3.5 rounded-xl bg-red-50 border-2 border-red-300 text-red-900 flex items-center gap-3">
            <ShieldAlert className="w-5 h-5 text-red-600 shrink-0" />
            <div className="text-xs">
              <strong className="uppercase tracking-wider block">
                Transcript Revoked in Official Registry
              </strong>
              <span>
                {transcript.revokedReason ||
                  'This document has been flagged or revoked by Sportech Education Administration.'}
              </span>
            </div>
          </div>
        )}

        {/* Student & Cumulative KPI Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Scholar Name
            </div>
            <div className="text-sm sm:text-base font-bold text-slate-950 mt-0.5">
              {transcript.studentName}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5 min-w-0 wrap-break-word" title={transcript.scopeLabel}>
              {transcript.totalCoursesCount}{' '}
              {transcript.totalCoursesCount === 1 ? 'Course' : 'Courses'} Recorded
            </div>
          </div>

          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Cumulative CGPA
            </div>
            <div className="text-lg sm:text-xl font-extrabold text-blue-700 tabular-nums mt-0.5">
              {transcript.cgpa !== undefined ? `${transcript.cgpa.toFixed(2)} / 4.00` : 'Credit Pass'}
            </div>
            <div className="text-[11px] text-slate-500 tabular-nums">
              {transcript.overallAveragePercent !== undefined
                ? `Weighted Avg: ${transcript.overallAveragePercent}% (Grade ${transcript.overallGradeLetter})`
                : `Standing: ${transcript.overallGradeLetter}`}
            </div>
          </div>

          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Parts completed
            </div>
            <div className="text-lg sm:text-xl font-extrabold text-slate-900 tabular-nums mt-0.5">
              {transcript.completedUnitsTotal} / {transcript.totalUnitsAcrossScope}
            </div>
            <div className="text-[11px] text-slate-500 tabular-nums">
              {transcript.gradedUnitsCount} with a mark
            </div>
          </div>

          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Academic Standing
            </div>
            <div className="text-sm font-bold text-emerald-700 mt-1 flex items-center gap-1.5">
              <Award className="w-4 h-4 shrink-0" />
              <span>{transcript.academicStanding}</span>
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">{transcript.gpaScale}</div>
          </div>
        </div>

        {/* Course-by-Course Unit Breakdown */}
        <div className="space-y-5">
          {transcript.courses.map((course) => {
            const academyTheme =
              ACADEMY_CERTIFICATE_THEMES[course.serviceId] ||
              ACADEMY_CERTIFICATE_THEMES['coach-education'];

            return (
              <div
                key={course.courseId}
                className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-xs"
              >
                <div className="px-4 py-3 bg-slate-100/90 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-700">
                        {academyTheme.academyDefaultName}
                      </span>
                      {course.category && (
                        <span className="text-[11px] font-medium text-slate-500">
                          {course.category}
                        </span>
                      )}
                    </div>
                    <h3 className="text-sm sm:text-base font-bold text-slate-900 mt-1">
                      {course.courseTitle}
                    </h3>
                    {course.instructorName && (
                      <p className="text-[11px] text-slate-500">
                        Faculty Lead: {course.instructorName}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-3 shrink-0 tabular-nums">
                    <div className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-right">
                      <div className="text-[10px] font-semibold uppercase text-slate-500">
                        Parts completed
                      </div>
                      <div className="text-xs font-extrabold text-slate-900">
                        {course.completedUnits}/{course.totalUnits} ({course.completionPercent}%)
                      </div>
                    </div>
                    <div className="px-3 py-1.5 rounded-lg bg-blue-50 border border-blue-200 text-right">
                      <div className="text-[10px] font-semibold uppercase text-blue-700">
                        Course GPA
                      </div>
                      <div className="text-xs font-extrabold text-blue-800">
                        {course.courseGpa !== undefined
                          ? `${course.courseGpa.toFixed(2)} (${course.courseGradeLetter})`
                          : `Credit (${course.courseGradeLetter})`}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-900 text-white text-[10px] uppercase tracking-wider">
                        <th className="py-2 px-3 w-12">#</th>
                        <th className="py-2 px-3">Part of the course</th>
                        <th className="py-2 px-3">Term</th>
                        <th className="py-2 px-3">Status</th>
                        <th className="py-2 px-3 text-right">Score</th>
                        <th className="py-2 px-3 text-center">Grade</th>
                        <th className="py-2 px-3 text-right">Grade Pt</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 tabular-nums">
                      {course.units.map((unit, i) => (
                        <React.Fragment key={unit.lessonId}>
                        {unit.moduleLabel && unit.moduleLabel !== course.units[i - 1]?.moduleLabel && (
                          <tr className="bg-[#F5F8FF]">
                            <th scope="colgroup" colSpan={7} className="px-3 py-2 text-left text-[12px] font-bold text-black">
                              {unit.moduleLabel}
                            </th>
                          </tr>
                        )}
                        <tr className="hover:bg-slate-50/70">
                          <td className="py-2 px-3 font-mono text-slate-500">
                            {unit.numberLabel || String(unit.unitNumber).padStart(2, '0')}
                          </td>
                          <td className="py-2 px-3 font-semibold text-slate-900">
                            {unit.unitTitle}
                          </td>
                          <td className="py-2 px-3 text-slate-500 whitespace-nowrap">
                            {unit.termLabel || 'Core'}
                          </td>
                          <td className="py-2 px-3 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                                unit.isCompleted ? 'text-emerald-700' : 'text-slate-500'
                              }`}
                            >
                              {unit.isCompleted && <CheckCircle2 className="w-3 h-3 shrink-0" />}
                              <span>{unit.completionLabel}</span>
                            </span>
                          </td>
                          <td className="py-2 px-3 text-right font-semibold text-slate-800">
                            {unit.scorePercent !== undefined ? `${unit.scorePercent}%` : '—'}
                          </td>
                          <td className="py-2 px-3 text-center">
                            <span
                              className={`inline-flex items-center justify-center min-w-[26px] px-1.5 py-0.5 rounded font-bold text-[11px] ${
                                unit.gradeLetter === 'A'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : unit.gradeLetter === 'B'
                                  ? 'bg-blue-100 text-blue-800'
                                  : unit.gradeLetter === 'C'
                                  ? 'bg-amber-100 text-amber-800'
                                  : unit.gradeLetter === 'F'
                                  ? 'bg-red-100 text-red-800'
                                  : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {unit.gradeLetter}
                            </span>
                          </td>
                          <td className="py-2 px-3 text-right font-bold text-slate-900">
                            {unit.gradePoint !== undefined ? unit.gradePoint.toFixed(2) : '—'}
                          </td>
                        </tr>
                        </React.Fragment>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })}
        </div>

        {/* Grading Scale Legend */}
        <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11px] text-slate-600 tabular-nums">
          <span className="font-bold text-slate-800 uppercase tracking-wider text-[10px]">
            Grading Scale:
          </span>
          {TRANSCRIPT_GRADING_LEGEND.map((item) => (
            <span key={item.grade}>
              <strong className="text-slate-900">{item.grade}</strong> ({item.range}) = {item.points}
            </span>
          ))}
        </div>

        {/* Verification Ledger & QR Footer */}
        <div className="pt-4 border-t border-amber-500/35 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-1.5 text-xs">
            <div className="flex items-center gap-1.5 font-bold text-slate-900">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Tamper-Evident Academic Registry Record</span>
            </div>
            <p className="font-mono text-[11px] text-slate-600 tabular-nums">
              Verification ID: <strong className="text-slate-900">{transcript.verificationId}</strong>{' '}
              &bull; Checksum: <strong className="text-slate-900">{transcript.securityFingerprint}</strong>
            </p>
            <p className="text-[11px] text-slate-500 break-all">
              Online Verification: {verifyUrl}
            </p>
            <div className="pt-1 flex items-center gap-2 text-[11px] font-semibold text-slate-700">
              <FileCheck2 className="w-3.5 h-3.5 text-blue-600 shrink-0" />
              <span>Issued by the Office of the Academic Registrar &bull; Sportech Education</span>
            </div>
          </div>

          <div className="flex flex-col items-center gap-1 shrink-0 self-center sm:self-auto">
            <div className="p-1.5 bg-white border border-amber-400/70 rounded-lg shadow-xs">
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt={`QR Verification for ${transcript.verificationId}`}
                  className="w-20 h-20 block"
                />
              ) : (
                <div className="w-20 h-20 bg-slate-100 animate-pulse rounded" />
              )}
            </div>
            <span className="text-[9px] font-bold uppercase tracking-wider text-slate-600">
              Scan to Verify
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
