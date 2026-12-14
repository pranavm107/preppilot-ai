import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import type {
  CareerProfilePreferences,
  CareerResumeSummary,
} from '../../types/recommendation';
import { Briefcase, Building2, Target, Wrench, FileText, Loader2, CheckCircle2, AlertCircle, RefreshCw } from 'lucide-react';

interface CareerProfileFormProps {
  initialProfile?: Partial<CareerProfilePreferences>;
  resumes: CareerResumeSummary[];
  missingFields?: string[];
  loading?: boolean;
  saving?: boolean;
  retryingResume?: boolean;
  error?: string | null;
  storageError?: string | null;
  onSave: (profile: CareerProfilePreferences) => Promise<void> | void;
  onRetryResumeAnalysis?: (resumeId: string) => Promise<void> | void;
  onDismissStorageError?: () => void;
  onCancel?: () => void;
}

const EXPERIENCE_LEVELS: CareerProfilePreferences['experienceLevel'][] = [
  'Student',
  'Junior',
  'Mid',
  'Senior',
  'Lead',
];

const INTERVIEW_TYPES: CareerProfilePreferences['preferredInterviewType'][] = [
  'Technical',
  'Behavioral',
  'Mixed',
  'HR',
  'MCQ',
];

export const CareerProfileForm: React.FC<CareerProfileFormProps> = ({
  initialProfile,
  resumes,
  missingFields = [],
  loading = false,
  saving = false,
  retryingResume = false,
  error = null,
  storageError = null,
  onSave,
  onRetryResumeAnalysis,
  onDismissStorageError,
  onCancel,
}) => {
  const [targetRole, setTargetRole] = useState(initialProfile?.targetRole || '');
  const [targetCompany, setTargetCompany] = useState(initialProfile?.targetCompany || '');
  const [experienceLevel, setExperienceLevel] = useState<CareerProfilePreferences['experienceLevel']>(
    initialProfile?.experienceLevel || 'Mid'
  );
  const [skillsText, setSkillsText] = useState(
    (initialProfile?.technicalSkills || []).join(', ')
  );
  const [careerGoals, setCareerGoals] = useState(initialProfile?.careerGoals || '');
  const [preferredInterviewType, setPreferredInterviewType] = useState<
    CareerProfilePreferences['preferredInterviewType']
  >(initialProfile?.preferredInterviewType || 'Technical');
  const [selectedResumeId, setSelectedResumeId] = useState<string>(
    initialProfile?.selectedResumeId || ''
  );
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (!initialProfile) return;
    setTargetRole(initialProfile.targetRole || '');
    setTargetCompany(initialProfile.targetCompany || '');
    setExperienceLevel(initialProfile.experienceLevel || 'Mid');
    setSkillsText((initialProfile.technicalSkills || []).join(', '));
    setCareerGoals(initialProfile.careerGoals || '');
    setPreferredInterviewType(initialProfile.preferredInterviewType || 'Technical');
    setSelectedResumeId(initialProfile.selectedResumeId || '');
  }, [initialProfile]);

  const handleResumeChange = (newResumeId: string) => {
    setSelectedResumeId(newResumeId);
    const chosen = resumes.find(r => r.id === newResumeId);
    if (!chosen) return;

    // Pre-fill role or skills from resume if currently blank
    if (!targetRole.trim() && chosen.recommendedRoles.length > 0) {
      setTargetRole(chosen.recommendedRoles[0]);
    }
    if (!skillsText.trim() && chosen.skills.length > 0) {
      setSkillsText(chosen.skills.join(', '));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedRole = targetRole.trim();
    if (!trimmedRole) {
      setValidationError('Please enter your target job role so we can tailor your interview.');
      return;
    }

    setValidationError(null);
    const parsedSkills = Array.from(
      new Set(
        skillsText
          .split(',')
          .map(s => s.trim())
          .filter(Boolean)
      )
    );

    await onSave({
      targetRole: trimmedRole,
      targetCompany: targetCompany.trim(),
      experienceLevel,
      technicalSkills: parsedSkills,
      careerGoals: careerGoals.trim(),
      preferredInterviewType,
      selectedResumeId: selectedResumeId || null,
    });
  };

  // Compute live missing fields against current form state so warnings clear immediately
  const liveMissingFields = missingFields.filter(field => {
    if (field === 'targetRole') return !targetRole.trim();
    return true;
  });

  // Count duplicate filenames so we can disambiguate them clearly
  const filenameCounts = resumes.reduce<Record<string, number>>((acc, r) => {
    const name = r.fileName || 'Untitled Resume';
    acc[name] = (acc[name] || 0) + 1;
    return acc;
  }, {});

  const formatResumeLabel = (r: CareerResumeSummary) => {
    const baseName = r.fileName || 'Untitled Resume';
    const isDuplicate = (filenameCounts[baseName] || 0) > 1;
    let disambiguator = '';
    if (isDuplicate) {
      if (r.uploadedAt) {
        const d = new Date(r.uploadedAt);
        disambiguator = !Number.isNaN(d.getTime())
          ? ` — ${d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`
          : ` (#${r.id.slice(0, 4)})`;
      } else {
        disambiguator = ` (#${r.id.slice(0, 4)})`;
      }
    }
    const tags: string[] = [];
    if (r.isDefault) tags.push('Default');
    if (r.analysisStatus === 'PROCESSING') tags.push('Processing');
    else if (r.analysisStatus === 'FAILED') tags.push('Analysis Failed');
    else if (r.analysisStatus === 'ANALYZED' || r.hasAnalysis) tags.push('Analyzed');
    else tags.push('Not Analyzed');
    return `${baseName}${disambiguator} (${tags.join(', ')})`;
  };

  const selectedResumeObj = resumes.find(r => r.id === selectedResumeId);
  const selectedResumeUnanalyzed =
    Boolean(selectedResumeObj) &&
    !selectedResumeObj!.hasAnalysis &&
    selectedResumeObj!.analysisStatus !== 'PROCESSING';

  if (loading) {
    return (
      <div className="bg-white p-8 rounded-xl border border-slate-200/90 shadow-xs flex flex-col items-center justify-center min-h-[260px] gap-3">
        <Loader2 size={28} className="text-blue-600 animate-spin" />
        <p className="text-xs sm:text-sm text-slate-600">Loading your career profile and resume context...</p>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-white rounded-xl border border-slate-200/90 shadow-xs overflow-hidden"
      aria-label="Career Profile Form"
    >
      <div className="bg-gradient-to-r from-slate-900 to-slate-800 p-4 sm:p-5 text-white">
        <div className="flex items-center gap-2 text-xs font-medium text-blue-300 uppercase tracking-wider mb-1">
          <Briefcase size={14} />
          Career Profile Setup
        </div>
        <h2 className="text-base sm:text-lg font-bold">
          Tell us your target role & goals
        </h2>
        <p className="text-xs text-slate-300 mt-1">
          We pre-fill any existing resume or preference data automatically. No prior interviews required.
        </p>
      </div>

      <div className="p-4 sm:p-6 space-y-4">
        {liveMissingFields.length > 0 && (
          <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-start gap-2">
            <AlertCircle size={15} className="shrink-0 mt-0.5 text-amber-600" />
            <div>
              <strong className="font-semibold">Missing required context:</strong>{' '}
              {liveMissingFields.includes('targetRole') ? 'Target Job Role' : liveMissingFields.join(', ')}.
              Fill this in below to generate your personalized recommendation.
            </div>
          </div>
        )}

        {(validationError || error) && (
          <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2">
            <AlertCircle size={15} className="shrink-0 mt-0.5" />
            <span>{validationError || error}</span>
          </div>
        )}

        {storageError && (
          <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-start justify-between gap-2">
            <div className="flex items-start gap-2">
              <AlertCircle size={15} className="shrink-0 mt-0.5 text-amber-600" />
              <div>
                <strong className="font-semibold">Storage Connectivity Issue:</strong>{' '}
                {storageError}
              </div>
            </div>
            {onDismissStorageError && (
              <button
                type="button"
                onClick={onDismissStorageError}
                className="text-[11px] font-medium text-amber-700 hover:underline shrink-0 cursor-pointer"
              >
                Dismiss
              </button>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="career-target-role" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Target Job Role <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <Briefcase size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                id="career-target-role"
                type="text"
                value={targetRole}
                onChange={e => setTargetRole(e.target.value)}
                placeholder="e.g., Full Stack Engineer"
                className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                required
              />
            </div>
          </div>

          <div>
            <label htmlFor="career-target-company" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Target Company <span className="text-slate-400 font-normal">(optional)</span>
            </label>
            <div className="relative">
              <Building2 size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                id="career-target-company"
                type="text"
                value={targetCompany}
                onChange={e => setTargetCompany(e.target.value)}
                placeholder="e.g., Stripe, Google, or Startup"
                className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              />
            </div>
          </div>

          <div>
            <label htmlFor="career-experience-level" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Experience Level
            </label>
            <select
              id="career-experience-level"
              value={experienceLevel}
              onChange={e => setExperienceLevel(e.target.value as CareerProfilePreferences['experienceLevel'])}
              className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
            >
              {EXPERIENCE_LEVELS.map(level => (
                <option key={level} value={level}>
                  {level}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="career-interview-type" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Preferred Interview Type
            </label>
            <div className="relative">
              <Target size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <select
                id="career-interview-type"
                value={preferredInterviewType}
                onChange={e =>
                  setPreferredInterviewType(
                    e.target.value as CareerProfilePreferences['preferredInterviewType']
                  )
                }
                className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              >
                {INTERVIEW_TYPES.map(type => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div>
          <label htmlFor="career-skills" className="block text-xs font-semibold text-slate-700 mb-1.5">
            Technical Skills <span className="text-slate-400 font-normal">(comma-separated)</span>
          </label>
          <div className="relative">
            <Wrench size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              id="career-skills"
              type="text"
              value={skillsText}
              onChange={e => setSkillsText(e.target.value)}
              placeholder="e.g., React, TypeScript, Node.js, System Design"
              className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
            />
          </div>
        </div>

        <div>
          <label htmlFor="career-goals" className="block text-xs font-semibold text-slate-700 mb-1.5">
            Career Goals <span className="text-slate-400 font-normal">(optional)</span>
          </label>
          <textarea
            id="career-goals"
            rows={2}
            value={careerGoals}
            onChange={e => setCareerGoals(e.target.value)}
            placeholder="e.g., Prepare for senior backend system design rounds and improve API scalability answers."
            className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label htmlFor="career-resume" className="block text-xs font-semibold text-slate-700">
              Selected Resume <span className="text-slate-400 font-normal">(optional)</span>
            </label>
            <Link to="/resume" className="text-xs font-medium text-blue-600 hover:text-blue-700">
              Manage Resumes
            </Link>
          </div>
          <div className="relative">
            <FileText size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <select
              id="career-resume"
              value={selectedResumeId}
              onChange={e => handleResumeChange(e.target.value)}
              disabled={resumes.length === 0}
              className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 disabled:bg-slate-50 disabled:text-slate-500"
            >
              <option value="">
                {resumes.length === 0 ? 'No resumes uploaded yet (optional)' : 'No specific resume selected'}
              </option>
              {resumes.map(r => (
                <option key={r.id} value={r.id}>
                  {formatResumeLabel(r)}
                </option>
              ))}
            </select>
          </div>
          {resumes.length === 0 && (
            <p className="text-[11px] text-slate-500 mt-1">
              You can still generate a personalized interview without a resume, or upload one in{' '}
              <Link to="/resume" className="text-blue-600 hover:underline">Resume Manager</Link>.
            </p>
          )}
          {selectedResumeUnanalyzed && selectedResumeObj && (
            <div className="mt-2 p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <span className="font-semibold">
                  {selectedResumeObj.analysisStatus === 'FAILED'
                    ? 'Resume analysis failed:'
                    : 'Resume not analyzed yet:'}
                </span>{' '}
                {selectedResumeObj.analysisError ||
                  'Extracted text is unavailable. You can retry analysis or continue with profile-only personalization.'}
              </div>
              {onRetryResumeAnalysis && (
                <button
                  type="button"
                  disabled={retryingResume || saving}
                  onClick={() => onRetryResumeAnalysis(selectedResumeObj.id)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-amber-300 text-amber-800 rounded-md text-xs font-medium hover:bg-amber-100/60 shrink-0 disabled:opacity-50 cursor-pointer"
                >
                  {retryingResume ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />}
                  {retryingResume ? 'Retrying...' : 'Retry Analysis'}
                </button>
              )}
            </div>
          )}
          {selectedResumeObj?.latestAttemptFailed && (
            <div className="mt-2 p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-slate-700 text-xs">
              <span className="font-semibold">Using preserved analysis:</span> The latest re-analysis attempt failed
              {selectedResumeObj.latestAttemptError ? ` (${selectedResumeObj.latestAttemptError})` : ''}, so your earlier valid resume analysis is preserved.
            </div>
          )}
        </div>

        <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-end gap-2.5">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              disabled={saving}
              className="w-full sm:w-auto px-4 h-9 text-xs sm:text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
            >
              Cancel
            </button>
          )}
          <button
            type="submit"
            disabled={saving}
            className="w-full sm:w-auto px-5 h-9 bg-blue-600 text-white font-medium text-xs sm:text-sm rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-70 flex items-center justify-center gap-2 cursor-pointer"
          >
            {saving ? (
              <>
                <Loader2 size={14} className="animate-spin" />
                Saving & Generating...
              </>
            ) : (
              <>
                <CheckCircle2 size={14} />
                Save & Generate Recommendation
              </>
            )}
          </button>
        </div>
      </div>
    </form>
  );
};

export default CareerProfileForm;

