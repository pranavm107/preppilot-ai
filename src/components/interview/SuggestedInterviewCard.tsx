import React, { useState, useEffect } from 'react';
import type { SuggestedInterview } from '../../types/recommendation';
import { Sparkles, Briefcase, Clock, Target, HelpCircle, BookOpen, Pencil, Check, X, SlidersHorizontal } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

interface SuggestedInterviewCardProps {
  recommendation: SuggestedInterview;
  onStart: () => void;
  onCustomize?: () => void;
  onUpdateRecommendation?: (updated: SuggestedInterview) => void;
  onEditProfile?: () => void;
  loading?: boolean;
}

const SuggestedInterviewCard: React.FC<SuggestedInterviewCardProps> = ({
  recommendation,
  onStart,
  onCustomize,
  onUpdateRecommendation,
  onEditProfile,
  loading,
}) => {
  const navigate = useNavigate();
  const [isEditing, setIsEditing] = useState(false);
  const [draftRole, setDraftRole] = useState(recommendation.targetRole);
  const [draftCompany, setDraftCompany] = useState(recommendation.targetCompany || '');
  const [draftType, setDraftType] = useState<SuggestedInterview['interviewType']>(recommendation.interviewType);
  const [draftDifficulty, setDraftDifficulty] = useState<SuggestedInterview['difficulty']>(recommendation.difficulty);
  const [draftExperience, setDraftExperience] = useState<SuggestedInterview['experienceLevel']>(recommendation.experienceLevel);
  const [draftQuestions, setDraftQuestions] = useState(recommendation.questionCount);
  const [draftDuration, setDraftDuration] = useState(recommendation.durationMinutes);
  const [draftTopics, setDraftTopics] = useState((recommendation.focusAreas ?? []).join(', '));

  useEffect(() => {
    setDraftRole(recommendation.targetRole);
    setDraftCompany(recommendation.targetCompany || '');
    setDraftType(recommendation.interviewType);
    setDraftDifficulty(recommendation.difficulty);
    setDraftExperience(recommendation.experienceLevel);
    setDraftQuestions(recommendation.questionCount);
    setDraftDuration(recommendation.durationMinutes);
    setDraftTopics((recommendation.focusAreas ?? []).join(', '));
  }, [recommendation]);

  const handleSaveEdits = () => {
    const trimmedRole = draftRole.trim() || recommendation.targetRole;
    const topics = draftTopics
      .split(',')
      .map(t => t.trim())
      .filter(Boolean)
      .slice(0, 3);

    const updated: SuggestedInterview = {
      ...recommendation,
      targetRole: trimmedRole,
      targetCompany: draftCompany.trim() || null,
      interviewType: draftType,
      difficulty: draftDifficulty,
      experienceLevel: draftExperience,
      questionCount: Math.min(10, Math.max(3, Number(draftQuestions) || 5)),
      durationMinutes: Math.min(60, Math.max(15, Number(draftDuration) || 30)),
      focusAreas: topics,
    };

    onUpdateRecommendation?.(updated);
    setIsEditing(false);
  };

  const difficultyMap: Record<string, string> = {
    EASY: 'Easy',
    MEDIUM: 'Medium',
    HARD: 'Hard',
  };

  const displayDifficulty = difficultyMap[recommendation.difficulty] || recommendation.difficulty || 'Medium';
  const focusAreas = recommendation.focusAreas ?? [];
  const preparationFocus = recommendation.preparationFocus ?? [];
  const reason = recommendation.recommendationReason ?? "Recommended based on your profile and interview activity.";

  const hasPerformanceHistory = recommendation.personalizationFactors?.includes('Past interview performance');
  const hasResumeContext = recommendation.personalizationFactors?.includes('Resume context');
  const headerSubtitle = hasPerformanceHistory
    ? 'Based on your profile and recent performance'
    : hasResumeContext
      ? 'Tailored from your career profile and resume'
      : 'Tailored from your career profile and goals';

  return (
    <div className="w-full bg-white rounded-xl shadow-xs border border-slate-200/90 overflow-hidden flex flex-col h-full">
      {/* Header */}
      <div className="bg-gradient-to-r from-blue-600 to-indigo-600 p-4 sm:p-5 text-white relative overflow-hidden">
        <div className="absolute top-0 right-0 p-4 opacity-10">
          <Sparkles size={80} />
        </div>
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center gap-1.5 text-blue-100 font-medium tracking-wide text-xs uppercase">
              <Sparkles size={14} />
              AI Recommended Interview
            </div>
            <h2 className="text-lg sm:text-xl font-bold">{headerSubtitle}</h2>
          </div>

          <div className="flex items-center gap-2">
            {recommendation.personalizationLevel && (
              <span
                className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold bg-white/15 text-white border border-white/25 backdrop-blur-xs"
                title={
                  recommendation.personalizationFactors?.length
                    ? `Personalized using: ${recommendation.personalizationFactors.join(', ')}`
                    : undefined
                }
              >
                {recommendation.personalizationLevel} Personalization
              </span>
            )}
            {onEditProfile && (
              <button
                type="button"
                onClick={onEditProfile}
                disabled={loading}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-white/15 hover:bg-white/25 text-white border border-white/20 transition-colors cursor-pointer"
              >
                <SlidersHorizontal size={12} />
                Edit Career Profile
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="p-4 sm:p-5 flex flex-col flex-grow">
        {isEditing ? (
          <div className="mb-4 p-4 rounded-xl border border-blue-200 bg-blue-50/40 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                Review & Edit Configuration
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-200/60 rounded-md"
                >
                  <X size={12} /> Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveEdits}
                  className="inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-md"
                >
                  <Check size={12} /> Apply Changes
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label htmlFor="edit-target-role" className="block font-semibold text-slate-700 mb-1">Target Role</label>
                <input
                  id="edit-target-role"
                  type="text"
                  value={draftRole}
                  onChange={e => setDraftRole(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white"
                />
              </div>
              <div>
                <label htmlFor="edit-target-company" className="block font-semibold text-slate-700 mb-1">Target Company</label>
                <input
                  id="edit-target-company"
                  type="text"
                  value={draftCompany}
                  onChange={e => setDraftCompany(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white"
                />
              </div>
              <div>
                <label htmlFor="edit-interview-type" className="block font-semibold text-slate-700 mb-1">Interview Type</label>
                <select
                  id="edit-interview-type"
                  value={draftType}
                  onChange={e => setDraftType(e.target.value as SuggestedInterview['interviewType'])}
                  className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white"
                >
                  <option value="Technical">Technical</option>
                  <option value="Behavioral">Behavioral</option>
                  <option value="Mixed">Mixed</option>
                  <option value="HR">HR</option>
                  <option value="MCQ">MCQ</option>
                </select>
              </div>
              <div>
                <label htmlFor="edit-difficulty" className="block font-semibold text-slate-700 mb-1">Difficulty</label>
                <select
                  id="edit-difficulty"
                  value={draftDifficulty}
                  onChange={e => setDraftDifficulty(e.target.value as SuggestedInterview['difficulty'])}
                  className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white"
                >
                  <option value="EASY">Easy</option>
                  <option value="MEDIUM">Medium</option>
                  <option value="HARD">Hard</option>
                </select>
              </div>
              <div>
                <label htmlFor="edit-experience" className="block font-semibold text-slate-700 mb-1">Experience Level</label>
                <select
                  id="edit-experience"
                  value={draftExperience}
                  onChange={e => setDraftExperience(e.target.value as SuggestedInterview['experienceLevel'])}
                  className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white"
                >
                  <option value="Student">Student</option>
                  <option value="Junior">Junior</option>
                  <option value="Mid">Mid</option>
                  <option value="Senior">Senior</option>
                  <option value="Lead">Lead</option>
                </select>
              </div>
              <div>
                <label htmlFor="edit-questions" className="block font-semibold text-slate-700 mb-1">Questions (3–10)</label>
                <input
                  id="edit-questions"
                  type="number"
                  min={3}
                  max={10}
                  value={draftQuestions}
                  onChange={e => setDraftQuestions(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white"
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="edit-topics" className="block font-semibold text-slate-700 mb-1">Suggested Topics (comma-separated, max 3)</label>
                <input
                  id="edit-topics"
                  type="text"
                  value={draftTopics}
                  onChange={e => setDraftTopics(e.target.value)}
                  placeholder="e.g., System Design, React, Algorithms"
                  className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white"
                />
              </div>
            </div>
          </div>
        ) : null}

        {/* Core Metadata Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-y-3.5 gap-x-4 mb-4 pb-4 border-b border-slate-100">
          <div className="space-y-0.5">
            <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-1">
              <Briefcase size={12} /> Target Role
            </span>
            <p className="font-semibold text-slate-800 text-sm truncate">{recommendation.targetRole}</p>
            {recommendation.targetCompany && (
              <p className="text-xs text-slate-500 truncate">at {recommendation.targetCompany}</p>
            )}
          </div>

          <div className="space-y-0.5">
            <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-1">
              <Target size={12} /> Interview Type
            </span>
            <p className="font-medium text-slate-800 text-xs sm:text-sm">{recommendation.interviewType}</p>
          </div>

          <div className="space-y-0.5">
            <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-1">
              <Sparkles size={12} /> Difficulty
            </span>
            <div>
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-blue-50 text-blue-700 border border-blue-200">
                {displayDifficulty}
              </span>
            </div>
          </div>

          <div className="space-y-0.5">
            <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-1">
              <Briefcase size={12} /> Experience
            </span>
            <p className="font-medium text-slate-800 text-xs sm:text-sm">{recommendation.experienceLevel}</p>
          </div>

          <div className="space-y-0.5">
            <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-1">
              <HelpCircle size={12} /> Questions
            </span>
            <p className="font-medium text-slate-800 text-xs sm:text-sm">{recommendation.questionCount}</p>
          </div>

          <div className="space-y-0.5">
            <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-1">
              <Clock size={12} /> Duration
            </span>
            <p className="font-medium text-slate-800 text-xs sm:text-sm">{recommendation.durationMinutes} mins</p>
          </div>
        </div>

        {/* Focus Areas */}
        {focusAreas.length > 0 && (
          <div className="mb-4">
            <span className="text-xs font-semibold text-slate-700 mb-2 block">Focus Areas</span>
            <div className="flex flex-wrap gap-1.5">
              {focusAreas.map((area, idx) => (
                <span key={idx} className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-medium bg-indigo-50 text-indigo-700 border border-indigo-100">
                  {area}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Recommendation Reason */}
        <div className="mb-4 bg-slate-50/80 p-3.5 sm:p-4 rounded-xl border border-slate-200/70">
          <span className="text-xs font-semibold text-slate-700 mb-1.5 flex items-center gap-1.5">
            <BookOpen size={14} className="text-indigo-500" />
            Why we recommend this
          </span>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            {reason}
          </p>
          {recommendation.personalizationFactors && recommendation.personalizationFactors.length > 0 && (
            <p className="text-[11px] text-slate-500 mt-2">
              Signals used: {recommendation.personalizationFactors.join(' • ')}
            </p>
          )}
        </div>

        {recommendation.resumeAnalysisWarning && (
          <div className="mb-4 p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs">
            {recommendation.resumeAnalysisWarning}
          </div>
        )}

        {/* Coaching & Prep (Optional) */}
        {(recommendation.coachingMessage || preparationFocus.length > 0) && (
          <div className="mb-4 space-y-2.5">
            {recommendation.coachingMessage && (
              <div className="p-3 bg-amber-50/60 border border-amber-200/70 rounded-lg">
                <span className="text-xs font-semibold text-amber-800 block mb-0.5">Coach's Tip</span>
                <p className="text-xs text-amber-700 italic">"{recommendation.coachingMessage}"</p>
              </div>
            )}
            {preparationFocus.length > 0 && (
              <div>
                <span className="text-xs font-semibold text-slate-700 block mb-1.5">Preparation Focus</span>
                <ul className="list-disc list-inside text-xs text-slate-600 space-y-0.5">
                  {preparationFocus.map((focus, idx) => (
                    <li key={idx}>{focus}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {/* Actions (pushed to bottom) */}
        <div className="mt-auto flex flex-col sm:flex-row items-center gap-3 pt-3.5 border-t border-slate-100">
          <button
            onClick={onStart}
            disabled={loading}
            className="w-full sm:w-auto px-5 h-9 bg-blue-600 text-white font-medium text-xs sm:text-sm rounded-lg shadow-xs hover:bg-blue-700 transition-colors disabled:opacity-70 disabled:cursor-not-allowed flex items-center justify-center gap-2 cursor-pointer"
          >
            {loading ? (
              <span className="flex items-center gap-2">
                <svg className="animate-spin h-4 w-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
                Starting...
              </span>
            ) : (
              'Start Recommended Interview'
            )}
          </button>

          {onUpdateRecommendation && !isEditing && (
            <button
              type="button"
              onClick={() => setIsEditing(true)}
              disabled={loading}
              className="w-full sm:w-auto px-4 h-9 text-slate-700 font-medium text-xs sm:text-sm border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors disabled:opacity-50 flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Pencil size={13} />
              Edit Configuration
            </button>
          )}

          <button
            onClick={onCustomize ? onCustomize : () => navigate('/generate')}
            disabled={loading}
            className="w-full sm:w-auto px-4 h-9 text-slate-600 font-medium text-xs sm:text-sm hover:bg-slate-100 rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
          >
            Customize Instead
          </button>
        </div>
      </div>
    </div>
  );
};

export default SuggestedInterviewCard;
