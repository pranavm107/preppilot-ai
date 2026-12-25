import React from 'react';
import { Link } from 'react-router-dom';
import { Calendar, CheckCircle2, Clock, ExternalLink, History, Play, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';

export interface RecentActivityCardProps {
  recentInterviews?: any[];
}

export const RecentActivityCard: React.FC<RecentActivityCardProps> = ({
  recentInterviews = [],
}) => {
  return (
    <div className="bg-white rounded-xl shadow-xs border border-slate-200 p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2 mb-4">
        <div className="flex items-center gap-2">
          <History size={17} className="text-blue-600" />
          <h3 className="text-sm sm:text-base font-bold text-slate-900">
            Recent Interview Sessions
          </h3>
        </div>
        {recentInterviews.length > 0 && (
          <Link
            to="/history"
            className="text-xs font-semibold text-blue-600 hover:text-blue-700 hover:underline"
          >
            View all
          </Link>
        )}
      </div>

      {recentInterviews.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center space-y-3">
          <p className="text-sm font-semibold text-slate-800">
            No interview sessions recorded yet
          </p>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            Generate your first mock interview to start tracking scores and session reports.
          </p>
          <Link to="/generate" className="inline-block">
            <Button size="sm" className="bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs gap-1.5">
              <Sparkles size={13} />
              Generate Interview
            </Button>
          </Link>
        </div>
      ) : (
        <div className="divide-y divide-slate-100">
          {recentInterviews.slice(0, 4).map((session) => {
            const status = session.state || session.status || 'IN_PROGRESS';
            const isCompleted = status === 'COMPLETED' || status === 'Completed';
            const dateRaw = session.completedAt || session.createdAt;
            const dateLabel = dateRaw
              ? new Date(dateRaw).toLocaleDateString('en-US', {
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                })
              : 'Recent';
            const targetPath = isCompleted
              ? `/report/${session.id}`
              : `/session/${session.id}`;

            return (
              <div
                key={session.id}
                className="py-3 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="text-xs sm:text-sm font-semibold text-slate-900 truncate">
                      {session.role || 'Mock Interview'}
                    </p>
                    {session.interviewType && (
                      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                        {session.interviewType}
                      </span>
                    )}
                    {session.company && session.company !== 'Unknown' && (
                      <span className="text-[11px] text-slate-500 truncate">
                        &bull; {session.company}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5 mt-1 text-[11px] text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <Calendar size={11} />
                      {dateLabel}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full font-semibold ${
                        isCompleted
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-amber-50 text-amber-700'
                      }`}
                    >
                      {isCompleted ? <CheckCircle2 size={10} /> : <Clock size={10} />}
                      {isCompleted ? 'Completed' : 'In Progress'}
                    </span>
                    {isCompleted && typeof session.score === 'number' && (
                      <span className="font-semibold text-slate-700">
                        Score: {session.score}%
                      </span>
                    )}
                  </div>
                </div>

                {(!isCompleted || session.hasReport !== false) ? (
                  <Link to={targetPath} className="shrink-0">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="rounded-lg text-xs h-7.5 px-3 gap-1"
                    >
                      {isCompleted ? (
                        <>
                          <span>View Report</span>
                          <ExternalLink size={11} />
                        </>
                      ) : (
                        <>
                          <span>Resume</span>
                          <Play size={11} />
                        </>
                      )}
                    </Button>
                  </Link>
                ) : (
                  <span className="text-[11px] font-medium text-slate-400 shrink-0">
                    Report pending
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

