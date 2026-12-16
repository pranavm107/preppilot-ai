import React from 'react';
import { Award, Clock, Layers, Quote } from 'lucide-react';
import type {
  CompetencyAssessmentStatus,
  CompetencyEvidenceRecord,
  StageEvaluation,
} from '../../../server/src/types/interviewReport';

interface CompetencyStageBreakdownProps {
  durationMinutes?: 15 | 30 | 45;
  competencies?: CompetencyEvidenceRecord[];
  stages?: StageEvaluation[];
}

const STATUS_BADGE: Record<
  CompetencyAssessmentStatus,
  { label: string; className: string }
> = {
  SUFFICIENT_EVIDENCE: {
    label: 'Assessed',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  PARTIAL_EVIDENCE: {
    label: 'Partial Evidence',
    className: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  INSUFFICIENT_EVIDENCE: {
    label: 'Insufficient Evidence',
    className: 'bg-rose-50 text-rose-700 border-rose-200',
  },
  NOT_ASSESSED: {
    label: 'Not Assessed',
    className: 'bg-slate-100 text-slate-600 border-slate-200',
  },
};

export const CompetencyStageBreakdown: React.FC<CompetencyStageBreakdownProps> = ({
  durationMinutes,
  competencies = [],
  stages = [],
}) => {
  if (competencies.length === 0 && stages.length === 0) return null;

  const formatLabel =
    durationMinutes === 15
      ? '15 min · Quick Screening'
      : durationMinutes === 45
        ? '45 min · Advanced Technical'
        : durationMinutes === 30
          ? '30 min · Standard Interview'
          : null;

  return (
    <div className="space-y-6">
      {/* Seven-Competency Breakdown */}
      {competencies.length > 0 && (
        <section
          aria-label="Seven-Competency Evaluation"
          className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-2xs space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Award size={18} className="text-blue-600" aria-hidden="true" />
              <h2 className="text-base sm:text-lg font-bold text-slate-900">
                Competency Breakdown
              </h2>
            </div>
            {formatLabel && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-700 border border-slate-200">
                <Clock size={12} aria-hidden="true" />
                {formatLabel}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {competencies.map((comp) => {
              const badge = STATUS_BADGE[comp.status] || STATUS_BADGE.NOT_ASSESSED;
              const hasNumericScore =
                typeof comp.score === 'number' &&
                comp.status !== 'NOT_ASSESSED' &&
                comp.status !== 'INSUFFICIENT_EVIDENCE';

              return (
                <div
                  key={comp.competency}
                  className="rounded-xl border border-slate-200/90 bg-slate-50/60 p-4 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">
                        {comp.label}
                      </h3>
                      <span
                        className={`inline-block mt-1 px-2 py-0.5 text-[11px] font-semibold rounded-full border ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                    </div>

                    <div className="text-right shrink-0">
                      {hasNumericScore ? (
                        <span className="text-lg font-bold text-slate-900">
                          {comp.score}
                          <span className="text-xs font-medium text-slate-500">/100</span>
                        </span>
                      ) : (
                        <span className="text-xs font-medium text-slate-500">—</span>
                      )}
                    </div>
                  </div>

                  {comp.evidenceItems.length > 0 ? (
                    <div className="space-y-1.5 pt-1 border-t border-slate-200/70">
                      {comp.evidenceItems.slice(0, 2).map((item, idx) => (
                        <div key={`${comp.competency}-${idx}`} className="text-xs text-slate-600">
                          <p className="font-medium text-slate-700">{item.claim}</p>
                          {item.verbatimQuote && (
                            <p className="mt-0.5 flex items-start gap-1 text-slate-500 italic">
                              <Quote size={11} className="shrink-0 mt-0.5 text-slate-400" aria-hidden="true" />
                              <span className="line-clamp-2">&ldquo;{item.verbatimQuote}&rdquo;</span>
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500 pt-1 border-t border-slate-200/70">
                      {comp.status === 'NOT_ASSESSED'
                        ? 'Not reached within this interview format.'
                        : 'No supporting answer evidence recorded.'}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Stage-by-Stage Breakdown */}
      {stages.length > 0 && (
        <section
          aria-label="Interview Stage Evaluation"
          className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-2xs space-y-4"
        >
          <div className="flex items-center gap-2">
            <Layers size={18} className="text-indigo-600" aria-hidden="true" />
            <h2 className="text-base sm:text-lg font-bold text-slate-900">
              Stage-by-Stage Evaluation
            </h2>
          </div>

          <div className="divide-y divide-slate-100">
            {stages.map((stage) => {
              const durationMin = Math.max(0, Math.round(stage.durationMs / 60_000));
              const targetMin = Math.max(0, Math.round(stage.targetMs / 60_000));
              const stageBadge =
                stage.status === 'ASSESSED'
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : stage.status === 'PARTIAL'
                    ? 'bg-amber-50 text-amber-700 border-amber-200'
                    : 'bg-slate-100 text-slate-600 border-slate-200';

              return (
                <div
                  key={stage.stageId}
                  className="py-3 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-slate-900">
                        {stage.label}
                      </span>
                      <span
                        className={`px-2 py-0.5 text-[11px] font-semibold rounded-full border ${stageBadge}`}
                      >
                        {stage.status === 'NOT_ASSESSED'
                          ? 'Not Assessed'
                          : stage.status === 'PARTIAL'
                            ? 'Partial'
                            : 'Assessed'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500">{stage.summary}</p>
                  </div>

                  <div className="flex items-center gap-4 text-xs shrink-0">
                    <span className="text-slate-500">
                      {durationMin}m / {targetMin}m target
                    </span>
                    <span className="font-bold text-slate-800 w-12 text-right">
                      {typeof stage.score === 'number' ? `${stage.score}/100` : '—'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};

