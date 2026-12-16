import React, { useState } from 'react';
import { useUser, useAuth } from '@clerk/clerk-react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Sparkles, Play, RotateCcw, AlertCircle, Loader2, FileText, CheckCircle2 } from 'lucide-react';
import { PageHeader } from '../components/dashboard/PageHeader';
import { AppBreadcrumb } from '../components/dashboard/AppBreadcrumb';
import { motion } from 'framer-motion';
import { useInterview } from '../hooks/useInterview';
import { useResume } from '../hooks/useResume';
import { generateInterviewSlug } from '../utils/slugHelper';
import { API_BASE_URL } from '../config/api';
import { useSettings } from '../hooks/useSettings';
import type { InterviewType, InterviewDifficulty, ExperienceLevel } from '../types';
import {
  DEFAULT_INTERVIEW_DURATION_MINUTES,
  DEFAULT_INTERVIEW_TIER,
  type InterviewDurationMinutes,
  type InterviewTier,
  getDurationForTier,
  getTierForDuration,
} from '../types/interview';

const INTERVIEW_DURATION_OPTIONS: Array<{
  tier: InterviewTier;
  durationMinutes: InterviewDurationMinutes;
  title: string;
  focus: string;
  badge?: string;
}> = [
  {
    tier: 'QUICK_SCREENING',
    durationMinutes: 15,
    title: 'Quick Screening',
    focus: 'Initial screening & core competency check',
  },
  {
    tier: 'STANDARD',
    durationMinutes: 30,
    title: 'Standard Interview',
    focus: 'Complete 6-stage professional interview',
    badge: 'Default',
  },
  {
    tier: 'ADVANCED_TECHNICAL',
    durationMinutes: 45,
    title: 'Advanced Technical',
    focus: 'In-depth technical & problem-solving assessment',
  },
];

interface SmartSetupResult {
  role: string;
  company: string;
  experienceLevel: ExperienceLevel;
  recommendedInterviewType: InterviewType;
  recommendedDifficulty: InterviewDifficulty;
  recommendedQuestionCount: number;
  skills: string[];
  focusAreas: string[];
  reasoning: string;
  confidence: "High" | "Medium" | "Low";
}

const Generate: React.FC = () => {
  const { user } = useUser();
  const { getToken } = useAuth();
  const navigate = useNavigate();
  const { createInterview, loading: creatingInterview } = useInterview();
  const { resumes, loading: loadingResumes } = useResume();

  const location = useLocation();
  const recommendation = location.state?.recommendation;

  const difficultyMap: Record<string, string> = {
    EASY: 'Easy',
    MEDIUM: 'Medium',
    HARD: 'Hard',
  };

  const experienceMap: Record<string, string> = {
    Student: 'Fresher',
    Junior: 'Junior',
    Mid: 'Mid',
    Senior: 'Senior',
    Lead: 'Senior',
  };

  const { settings } = useSettings();
  const hasUserModifiedSelection = React.useRef(false);

  const [jobDescription, setJobDescription] = useState('');
  const [showTextInput, setShowTextInput] = useState(false);
  const [pastedResumeText, setPastedResumeText] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisResult, setAnalysisResult] = useState<SmartSetupResult | null>(null);
  const [analysisError, setAnalysisError] = useState<string | null>(null);

  const DEMO_SAMPLE_RESUME = `Alex Chen - Senior Full-Stack Engineer
Summary: Full-stack engineer with 5+ years building scalable web applications and microservices using TypeScript, React, Node.js, and PostgreSQL. Experienced in distributed architectures, RESTful APIs, and CI/CD pipelines.

Technical Skills:
- Frontend: React, Next.js, TypeScript, TailwindCSS, State Management
- Backend: Node.js, Express, REST APIs, GraphQL, Python
- Database & Infrastructure: PostgreSQL, Redis, Docker, Cloud Services

Work Experience:
Lead Software Engineer | CloudScale Inc. (2022 - Present)
- Architected high-throughput API gateway handling 15M daily requests with sub-50ms latency.
- Led migration from monolithic codebase to containerized microservices.

Software Engineer | FinTech Solutions (2019 - 2022)
- Built responsive user dashboards in React and TypeScript.
- Designed automated testing pipelines improving release velocity by 40%.`;

  const [formData, setFormData] = useState({
    resumeId: '',
    company: recommendation?.targetCompany || '',
    role: recommendation?.targetRole || '',
    interviewType: (recommendation?.interviewType || 'Technical') as InterviewType,
    difficulty: (recommendation ? (difficultyMap[recommendation.difficulty] || 'Medium') : 'Medium') as InterviewDifficulty,
    experienceLevel: (recommendation ? (experienceMap[recommendation.experienceLevel] || 'Mid') : 'Mid') as ExperienceLevel,
    language: 'English',
    interviewTier: (recommendation?.durationMinutes
      ? getTierForDuration(recommendation.durationMinutes)
      : DEFAULT_INTERVIEW_TIER) as InterviewTier,
    duration: (recommendation?.durationMinutes === 15 || recommendation?.durationMinutes === 45
      ? recommendation.durationMinutes
      : DEFAULT_INTERVIEW_DURATION_MINUTES) as InterviewDurationMinutes,
    totalQuestions: recommendation?.questionCount || 5,
  });
  
  const [error, setError] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);

  // Sync saved interview preferences on load if user hasn't made explicit manual choices
  React.useEffect(() => {
    if (!recommendation && !hasUserModifiedSelection.current && settings?.interview) {
      const preferredDiff = settings.interview.defaultDifficulty === 'Beginner' ? 'Easy' : settings.interview.defaultDifficulty;
      const preferredType = settings.interview.defaultInterviewType;
      setFormData(prev => ({
        ...prev,
        ...(preferredDiff && { difficulty: preferredDiff as InterviewDifficulty }),
        ...(preferredType && { interviewType: preferredType as InterviewType }),
      }));
    }
  }, [settings, recommendation]);

  const handleReset = () => {
    hasUserModifiedSelection.current = false;
    const preferredDiff = settings?.interview?.defaultDifficulty === 'Beginner' ? 'Easy' : (settings?.interview?.defaultDifficulty || 'Medium');
    const preferredType = settings?.interview?.defaultInterviewType || 'Technical';
    const readyResume = resumes.find(r => r.isDefault && (r.analysis?.parsedText || r.analysis?.normalizedText)) || resumes.find(r => r.analysis?.parsedText || r.analysis?.normalizedText);
    setFormData({
      resumeId: readyResume?.id || '',
      company: '',
      role: '',
      interviewType: preferredType as InterviewType,
      difficulty: preferredDiff as InterviewDifficulty,
      experienceLevel: 'Mid',
      language: 'English',
      interviewTier: DEFAULT_INTERVIEW_TIER,
      duration: DEFAULT_INTERVIEW_DURATION_MINUTES,
      totalQuestions: 5,
    });
    setJobDescription('');
    setPastedResumeText('');
    setShowTextInput(false);
    setAnalysisResult(null);
    setAnalysisError(null);
    setError(null);
  };

  const handleAnalyze = async () => {
    if (!formData.resumeId && !jobDescription.trim() && !pastedResumeText.trim()) {
      setAnalysisError("Please provide a Resume, pasted Resume Text, or a Job Description to analyze.");
      return;
    }
    
    try {
      setAnalyzing(true);
      setAnalysisError(null);
      const token = await getToken();
      
      const response = await fetch(`${API_BASE_URL}/api/interviews/smart-setup`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}` 
        },
        body: JSON.stringify({
          resumeId: formData.resumeId || null,
          resumeText: pastedResumeText.trim() || null,
          jobDescription: jobDescription.trim() || null
        })
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => null);
        const extractedMessage =
          errorData?.error?.message ||
          (typeof errorData?.error === 'string' ? errorData.error : null) ||
          errorData?.message ||
          'Failed to analyze context.';
        throw new Error(extractedMessage);
      }

      const { data } = await response.json();
      setAnalysisResult(data);
      
      // Auto-fill form data with recommendations
      setFormData(prev => ({
        ...prev,
        role: data.role || prev.role,
        company: data.company || prev.company,
        experienceLevel: data.experienceLevel || prev.experienceLevel,
        interviewType: data.recommendedInterviewType || prev.interviewType,
        difficulty: data.recommendedDifficulty || prev.difficulty,
        totalQuestions: data.recommendedQuestionCount || prev.totalQuestions,
      }));

    } catch (err: any) {
      setAnalysisError(err.message || 'We couldn\'t analyze your information right now. You can continue with manual setup.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!user?.id) return;
    
    if (!formData.company || !formData.role) {
      setError("Company and Role are required.");
      return;
    }

    try {
      setGenerating(true);
      
      const token = await getToken();
      
      const response = await fetch(`${API_BASE_URL}/api/interviews/generate`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}` 
        },
        body: JSON.stringify({
          userId: user.id,
          resumeId: formData.resumeId || null,
          targetCompany: formData.company,
          targetRole: formData.role,
          interviewType: formData.interviewType,
          difficulty: formData.difficulty,
          candidateExperienceLevel: formData.experienceLevel,
          language: formData.language,
          durationMinutes: formData.duration,
          interviewTier: formData.interviewTier,
          ...(jobDescription.trim() && { jobDescription: jobDescription.trim() }),
          totalQuestions: formData.totalQuestions,
          company: formData.company,
          role: formData.role,
          experience: formData.experienceLevel,
          questionCount: formData.totalQuestions
        })
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => null);
        throw new Error(errorData?.error || 'Failed to generate questions from AI.');
      }

      const responseData = await response.json();

      if (responseData.id) {
        const interviewId = responseData.id;
        
        if (formData.interviewType === 'MCQ') {
          navigate(`/mcq/${interviewId}`);
          return;
        }

        const sessionResponse = await fetch(`${API_BASE_URL}/api/interview-sessions`, {
          method: 'POST',
          headers: { 
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}` 
          },
          body: JSON.stringify({
            userId: user.id,
            interviewId: interviewId
          })
        });

        if (sessionResponse.ok) {
          const sessionData = await sessionResponse.json();
          navigate(`/session/${sessionData.id}`);
          return;
        }
      }

      const questionsArray = Array.isArray(responseData) ? responseData : (responseData.interview?.questions || []);
      const mockQuestions = questionsArray.map((q: any, index: number) => ({
        order: index + 1,
        question: q.question || q.title || 'Interview Question',
        expectedAnswer: q.expectedAnswer || q.answer || '',
        answer: '',
        answerDuration: 0,
        score: null,
        feedback: null,
        status: 'pending'
      }));

      const newInterview = await createInterview(
        user.id,
        {
          resumeId: formData.resumeId || null,
          title: `${formData.company} ${formData.role} Interview`,
          company: formData.company,
          role: formData.role,
          interviewType: formData.interviewType,
          difficulty: formData.difficulty,
          experienceLevel: formData.experienceLevel,
          language: formData.language,
          totalQuestions: formData.totalQuestions,
          duration: formData.duration,
          interviewTier: formData.interviewTier,
          aiProvider: 'Groq',
          feedbackId: null
        },
        mockQuestions
      );

      navigate(`/interview/${generateInterviewSlug(newInterview)}`);
      
    } catch (err: any) {
      setError(err.message || 'We couldn\'t generate the interview right now. Your setup is still saved. Please try again.');
    } finally {
      setGenerating(false);
    }
  };

  const isRecommended = (field: keyof SmartSetupResult, currentVal: any) => {
    if (!analysisResult) return false;
    // Map between form fields and analysis fields
    let aiVal: any;
    if (field === 'role') aiVal = analysisResult.role;
    if (field === 'company') aiVal = analysisResult.company;
    if (field === 'experienceLevel') aiVal = analysisResult.experienceLevel;
    if (field === 'recommendedInterviewType') aiVal = analysisResult.recommendedInterviewType;
    if (field === 'recommendedDifficulty') aiVal = analysisResult.recommendedDifficulty;
    if (field === 'recommendedQuestionCount') aiVal = analysisResult.recommendedQuestionCount;

    return aiVal === currentVal;
  };

  return (
    <div className="pb-24">
      <AppBreadcrumb items={[
        { label: 'Practice' },
        { label: 'Mock Interviews', path: '/generate' },
        { label: 'Smart Setup' }
      ]} />
      <PageHeader 
        title="Smart Interview Setup" 
        description="Provide your context, get AI recommendations, and review your configuration before generating the interview."
        icon={Sparkles}
      />
      
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.1 }}
        className="max-w-5xl mx-auto space-y-6"
      >
        {/* Step 1: Context & Analysis */}
        <div className="bg-white p-5 sm:p-6 rounded-xl shadow-sm border border-slate-200">
          <h2 className="text-lg font-bold text-slate-900 mb-4 flex items-center gap-2">
            <FileText className="text-blue-600" size={20} />
            1. Provide Context
          </h2>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-3.5">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs sm:text-sm font-semibold text-slate-700">Select Resume (Optional)</label>
                  <button
                    type="button"
                    onClick={() => setShowTextInput(prev => !prev)}
                    className="text-xs text-blue-600 hover:text-blue-800 font-medium underline"
                  >
                    {showTextInput ? 'Hide text input' : 'Use resume text instead'}
                  </button>
                </div>
                <select 
                  value={formData.resumeId}
                  onChange={e => {
                    setFormData({...formData, resumeId: e.target.value});
                    setAnalysisResult(null); // Reset analysis if context changes
                  }}
                  disabled={loadingResumes || resumes.length === 0}
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition-all appearance-none cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <option value="">No Resume Context</option>
                  {resumes.map(r => {
                    const hasExtractedText = Boolean(r.analysis?.parsedText || r.analysis?.normalizedText);
                    const title = r.metadata?.title || r.metadata?.fileName || r.id;
                    return (
                      <option key={r.id} value={r.id}>
                        {title} {hasExtractedText ? '✓ (Ready)' : '(Pending / No Text)'}
                      </option>
                    );
                  })}
                </select>
              </div>

              {showTextInput && (
                <div className="space-y-1.5 p-3 bg-slate-50 border border-slate-200 rounded-lg">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-slate-700">Paste Resume Text / Summary</label>
                    <button
                      type="button"
                      onClick={() => {
                        setPastedResumeText(DEMO_SAMPLE_RESUME);
                        setAnalysisResult(null);
                      }}
                      className="text-[11px] text-indigo-600 hover:text-indigo-800 font-semibold underline"
                    >
                      Insert Demo Sample
                    </button>
                  </div>
                  <textarea
                    value={pastedResumeText}
                    onChange={e => {
                      setPastedResumeText(e.target.value);
                      setAnalysisResult(null);
                    }}
                    placeholder="Paste plain resume text or candidate summary here..."
                    rows={4}
                    className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition-all resize-none"
                  />
                  <div className="text-right text-[11px] text-slate-400">
                    {pastedResumeText.length} characters
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-xs sm:text-sm font-semibold text-slate-700">Job Description (Optional)</label>
                <textarea 
                  value={jobDescription}
                  onChange={e => {
                    setJobDescription(e.target.value);
                    setAnalysisResult(null);
                  }}
                  placeholder="Paste the job description here..."
                  rows={4}
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition-all resize-none"
                />
              </div>

              <button 
                type="button"
                onClick={handleAnalyze}
                disabled={analyzing || (!formData.resumeId && !jobDescription.trim() && !pastedResumeText.trim())}
                className="w-full py-2 bg-indigo-50 text-indigo-700 text-xs sm:text-sm font-semibold rounded-lg border border-indigo-100 hover:bg-indigo-100 transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {analyzing ? (
                  <><Loader2 size={16} className="animate-spin" /> Analyzing context...</>
                ) : (
                  <><Sparkles size={16} /> Analyze & Recommend</>
                )}
              </button>

              {analysisError && (
                <div className="p-2.5 bg-rose-50 border border-rose-100 rounded-lg text-rose-700 text-xs font-medium">
                  {analysisError}
                </div>
              )}
            </div>

            {/* Analysis Result Panel */}
            <div className="bg-slate-50 rounded-xl border border-slate-200 p-4 sm:p-5">
              {analysisResult ? (
                <div className="space-y-4">
                  <div className="flex items-center gap-2 text-emerald-600 font-semibold mb-4">
                    <CheckCircle2 size={20} /> Setup recommendations ready
                  </div>
                  
                  <div className="bg-white p-4 rounded-xl border border-slate-200">
                    <h3 className="text-sm font-semibold text-slate-700 mb-2">Why this setup?</h3>
                    <p className="text-sm text-slate-600">{analysisResult.reasoning}</p>
                    <div className="mt-3 flex items-center gap-2">
                      <span className="text-xs font-semibold text-slate-500">Confidence:</span>
                      <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                        analysisResult.confidence === 'High' ? 'bg-emerald-100 text-emerald-700' :
                        analysisResult.confidence === 'Medium' ? 'bg-amber-100 text-amber-700' : 'bg-rose-100 text-rose-700'
                      }`}>
                        {analysisResult.confidence}
                      </span>
                    </div>
                  </div>

                  <div>
                    <h3 className="text-sm font-semibold text-slate-700 mb-2">Key Skills Detected</h3>
                    <div className="flex flex-wrap gap-2">
                      {analysisResult.skills.map((skill, i) => (
                        <span key={i} className="px-3 py-1 bg-blue-100 text-blue-700 text-xs font-semibold rounded-full">
                          {skill}
                        </span>
                      ))}
                      {analysisResult.skills.length === 0 && <span className="text-sm text-slate-500">None detected</span>}
                    </div>
                  </div>

                  <div>
                    <h3 className="text-sm font-semibold text-slate-700 mb-2">Expected Focus Areas</h3>
                    <ul className="text-sm text-slate-600 space-y-1 list-disc pl-4">
                      {analysisResult.focusAreas.map((area, i) => (
                        <li key={i}>{area}</li>
                      ))}
                      {analysisResult.focusAreas.length === 0 && <li>None detected</li>}
                    </ul>
                  </div>
                </div>
              ) : (
                <div className="h-full flex flex-col items-center justify-center text-center text-slate-500 py-12">
                  <Sparkles size={32} className="mb-3 text-slate-300" />
                  <p className="font-medium text-slate-700">Ready to analyze</p>
                  <p className="text-sm mt-1 max-w-xs mx-auto">Provide a resume or job description, and we'll recommend the best interview settings for you.</p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Step 2: Review & Edit */}
        <form onSubmit={handleSubmit} className="bg-white p-5 sm:p-6 rounded-xl shadow-sm border border-slate-200">
          <h2 className="text-lg font-bold text-slate-900 mb-4 flex items-center gap-2">
            <RotateCcw className="text-blue-600" size={20} />
            2. Review & Edit
          </h2>

          {error && (
            <div className="mb-4 p-3 bg-rose-50 border border-rose-100 rounded-lg flex items-start gap-2.5 text-rose-700">
              <AlertCircle className="shrink-0 mt-0.5" size={16} />
              <p className="text-xs sm:text-sm font-medium">{error}</p>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
            
            {/* Role */}
            <div className="space-y-1.5">
              <div className="flex justify-between items-end">
                <label className="text-xs sm:text-sm font-semibold text-slate-700">Target Role <span className="text-rose-500">*</span></label>
                {analysisResult && (
                  <span className={`text-[11px] font-bold ${isRecommended('role', formData.role) ? 'text-indigo-600' : 'text-slate-500'}`}>
                    {isRecommended('role', formData.role) ? '✨ Recommended' : '✎ Your choice'}
                  </span>
                )}
              </div>
              <input 
                type="text" 
                required
                value={formData.role}
                onChange={e => setFormData({...formData, role: e.target.value})}
                placeholder="e.g. Frontend Engineer"
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition-all"
              />
            </div>

            {/* Company */}
            <div className="space-y-1.5">
              <div className="flex justify-between items-end">
                <label className="text-xs sm:text-sm font-semibold text-slate-700">Target Company <span className="text-rose-500">*</span></label>
                {analysisResult && (
                  <span className={`text-[11px] font-bold ${isRecommended('company', formData.company) ? 'text-indigo-600' : 'text-slate-500'}`}>
                    {isRecommended('company', formData.company) ? '✨ Recommended' : '✎ Your choice'}
                  </span>
                )}
              </div>
              <input 
                type="text" 
                required
                value={formData.company}
                onChange={e => setFormData({...formData, company: e.target.value})}
                placeholder="e.g. Google, Stripe"
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition-all"
              />
            </div>

            {/* Interview Type */}
            <div className="space-y-1.5">
              <div className="flex justify-between items-end">
                <label className="text-xs sm:text-sm font-semibold text-slate-700">Interview Type</label>
                {analysisResult && (
                  <span className={`text-[11px] font-bold ${isRecommended('recommendedInterviewType', formData.interviewType) ? 'text-indigo-600' : 'text-slate-500'}`}>
                    {isRecommended('recommendedInterviewType', formData.interviewType) ? '✨ Recommended' : '✎ Your choice'}
                  </span>
                )}
              </div>
              <select 
                value={formData.interviewType}
                onChange={e => {
                  hasUserModifiedSelection.current = true;
                  setFormData({...formData, interviewType: e.target.value as any});
                }}
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition-all appearance-none cursor-pointer"
              >
                <option value="Technical">Technical</option>
                <option value="HR">HR</option>
                <option value="Behavioral">Behavioral</option>
                <option value="Mixed">Mixed</option>
                <option value="MCQ">MCQ Interview</option>
              </select>
            </div>

            {/* Experience Level */}
            <div className="space-y-1.5">
              <div className="flex justify-between items-end">
                <label className="text-xs sm:text-sm font-semibold text-slate-700">Experience Level</label>
                {analysisResult && (
                  <span className={`text-[11px] font-bold ${isRecommended('experienceLevel', formData.experienceLevel) ? 'text-indigo-600' : 'text-slate-500'}`}>
                    {isRecommended('experienceLevel', formData.experienceLevel) ? '✨ Recommended' : '✎ Your choice'}
                  </span>
                )}
              </div>
              <select 
                value={formData.experienceLevel}
                onChange={e => setFormData({...formData, experienceLevel: e.target.value as any})}
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition-all appearance-none cursor-pointer"
              >
                <option value="Fresher">Fresher</option>
                <option value="Junior">Junior (1-3 yrs)</option>
                <option value="Mid">Mid (3-5 yrs)</option>
                <option value="Senior">Senior (5+ yrs)</option>
              </select>
            </div>

            {/* Difficulty */}
            <div className="space-y-1.5">
              <div className="flex justify-between items-end">
                <label className="text-xs sm:text-sm font-semibold text-slate-700">Difficulty Level</label>
                {analysisResult && (
                  <span className={`text-[11px] font-bold ${isRecommended('recommendedDifficulty', formData.difficulty) ? 'text-indigo-600' : 'text-slate-500'}`}>
                    {isRecommended('recommendedDifficulty', formData.difficulty) ? '✨ Recommended' : '✎ Your choice'}
                  </span>
                )}
              </div>
              <select 
                value={formData.difficulty}
                onChange={e => {
                  hasUserModifiedSelection.current = true;
                  setFormData({...formData, difficulty: e.target.value as any});
                }}
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition-all appearance-none cursor-pointer"
              >
                <option value="Easy">Easy</option>
                <option value="Medium">Medium</option>
                <option value="Hard">Hard</option>
              </select>
            </div>

            {/* Number of Questions */}
            <div className="space-y-1.5">
              <div className="flex justify-between items-end">
                <label className="text-xs sm:text-sm font-semibold text-slate-700">Number of Questions: {formData.totalQuestions}</label>
                {analysisResult && (
                  <span className={`text-[11px] font-bold ${isRecommended('recommendedQuestionCount', formData.totalQuestions) ? 'text-indigo-600' : 'text-slate-500'}`}>
                    {isRecommended('recommendedQuestionCount', formData.totalQuestions) ? '✨ Recommended' : '✎ Your choice'}
                  </span>
                )}
              </div>
              <input 
                type="range"
                min="3"
                max="10"
                step="1"
                value={formData.totalQuestions}
                onChange={e => setFormData({...formData, totalQuestions: parseInt(e.target.value)})}
                className="w-full mt-2 accent-blue-600"
              />
              <div className="flex justify-between text-xs text-slate-400">
                <span>3 Qs</span>
                <span>10 Qs</span>
              </div>
            </div>

          </div>

          {/* Interview Duration & Format Selector */}
          <div className="mt-5 space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs sm:text-sm font-semibold text-slate-700">
                Interview Format &amp; Duration
              </label>
              <span className="text-xs text-slate-500">
                {formData.duration} minutes · 6 structured stages
              </span>
            </div>
            <div
              role="radiogroup"
              aria-label="Interview Duration"
              className="grid grid-cols-1 sm:grid-cols-3 gap-3"
            >
              {INTERVIEW_DURATION_OPTIONS.map((option) => {
                const isSelected = formData.interviewTier === option.tier;
                return (
                  <button
                    key={option.tier}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    onClick={() => {
                      hasUserModifiedSelection.current = true;
                      setFormData((prev) => ({
                        ...prev,
                        interviewTier: option.tier,
                        duration: getDurationForTier(option.tier),
                      }));
                    }}
                    className={`text-left p-4 rounded-xl border transition-all cursor-pointer ${
                      isSelected
                        ? 'border-[#2563EB] bg-blue-50/60 ring-2 ring-blue-500/15 shadow-2xs'
                        : 'border-[#E2E8F0] bg-[#F8FAFC] hover:border-slate-300 hover:bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className={`text-xs sm:text-sm font-semibold ${isSelected ? 'text-[#172033]' : 'text-[#172033]'}`}>
                        {option.title}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {option.badge && (
                          <span className="px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide rounded bg-blue-100 text-[#2563EB]">
                            {option.badge}
                          </span>
                        )}
                        <span className={`text-xs font-semibold ${isSelected ? 'text-[#2563EB]' : 'text-[#64748B]'}`}>
                          {option.durationMinutes} min
                        </span>
                      </div>
                    </div>
                    <p className="text-xs text-[#64748B] leading-relaxed">
                      {option.focus}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Setup Summary Panel before generation */}
          {analysisResult && (
            <div className="mt-6 bg-slate-50 p-4 rounded-xl border border-slate-200">
              <h3 className="text-xs sm:text-sm font-semibold text-slate-800 mb-2.5">Setup Summary</h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs sm:text-sm">
                <div>
                  <span className="text-slate-500 block mb-0.5 text-xs">Role</span>
                  <span className="font-semibold text-slate-800 line-clamp-1">{formData.role || '-'}</span>
                </div>
                <div>
                  <span className="text-slate-500 block mb-0.5 text-xs">Type</span>
                  <span className="font-semibold text-slate-800">{formData.interviewType}</span>
                </div>
                <div>
                  <span className="text-slate-500 block mb-0.5 text-xs">Difficulty</span>
                  <span className="font-semibold text-slate-800">{formData.difficulty}</span>
                </div>
                <div>
                  <span className="text-slate-500 block mb-0.5 text-xs">Duration</span>
                  <span className="font-semibold text-slate-800">{formData.duration} min</span>
                </div>
              </div>
            </div>
          )}

          <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between">
            <button 
              type="button"
              onClick={handleReset}
              className="px-4 py-2 text-xs sm:text-sm text-slate-600 font-medium hover:bg-slate-100 rounded-lg transition-colors flex items-center gap-1.5"
            >
              <RotateCcw size={15} />
              Reset
            </button>
            <button 
              type="submit"
              disabled={creatingInterview || generating || !user?.id}
              className="px-5 py-2 text-xs sm:text-sm bg-blue-600 text-white font-semibold rounded-lg shadow-sm hover:bg-blue-700 hover:shadow-md transition-all flex items-center gap-1.5 disabled:opacity-70 disabled:cursor-not-allowed"
            >
              {generating || creatingInterview ? (
                <>
                  <Loader2 size={15} className="animate-spin" />
                  {generating ? 'Generating AI Questions...' : 'Saving...'}
                </>
              ) : (
                <>
                  <Play size={15} />
                  Generate Interview
                </>
              )}
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
};

export default Generate;
