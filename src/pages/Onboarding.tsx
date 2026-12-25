import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth, useUser } from '@clerk/clerk-react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Check,
  CheckCircle2,
  GraduationCap,
  Loader2,
  Plus,
  Target,
  User as UserIcon,
  X,
} from 'lucide-react';
import { Logo } from '@/components/Logo';
import { Button } from '@/components/ui/button';
import { useSubscriptionStore } from '@/stores/subscriptionStore';
import type { UserProfileRecord } from '@/types/subscription';

const STEPS = [
  { id: 1, title: 'Personal Info', icon: UserIcon },
  { id: 2, title: 'Education', icon: GraduationCap },
  { id: 3, title: 'Career Info', icon: Briefcase },
  { id: 4, title: 'Prep Goals', icon: Target },
  { id: 5, title: 'Review', icon: CheckCircle2 },
];

const EXPERIENCE_LEVELS: UserProfileRecord['experienceLevel'][] = [
  'Student',
  'Fresher',
  'Junior',
  'Mid',
  'Senior',
  'Lead',
];

const SUGGESTED_SKILLS = [
  'React',
  'TypeScript',
  'Node.js',
  'Python',
  'Java',
  'System Design',
  'SQL',
  'Data Structures',
];

export const Onboarding: React.FC = () => {
  const navigate = useNavigate();
  const { getToken } = useAuth();
  const { user } = useUser();
  const { profile, loadProfile, saveProfile, finishOnboarding } = useSubscriptionStore();

  const [step, setStep] = useState<number>(1);
  const [initializing, setInitializing] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [skillInput, setSkillInput] = useState<string>('');
  const hasHydratedRef = React.useRef<boolean>(false);

  const [form, setForm] = useState({
    fullName: '',
    location: '',
    avatarUrl: '',
    educationLevel: '',
    institution: '',
    degree: '',
    graduationYear: '',
    targetRole: '',
    experienceLevel: 'Mid' as UserProfileRecord['experienceLevel'],
    technicalSkills: [] as string[],
    careerInterests: '',
    prepGoals: {
      technicalInterviews: true,
      behavioralInterviews: true,
      codingInterviews: false,
      communicationImprovement: true,
    },
  });

  useEffect(() => {
    if (hasHydratedRef.current) return;
    hasHydratedRef.current = true;

    const hydrate = async () => {
      setInitializing(true);
      try {
        let currentProfile = profile;
        if (!currentProfile) {
          const token = await getToken();
          if (token) {
            currentProfile = await loadProfile(token);
          }
        }

        const fallbackName =
          user?.fullName ||
          `${user?.firstName || ''} ${user?.lastName || ''}`.trim();

        if (currentProfile) {
          if (currentProfile.isOnboarded) {
            navigate('/dashboard', { replace: true });
            return;
          }
          setForm({
            fullName: currentProfile.fullName || fallbackName || '',
            location: currentProfile.location || '',
            avatarUrl: currentProfile.avatarUrl || user?.imageUrl || '',
            educationLevel: currentProfile.educationLevel || '',
            institution: currentProfile.institution || '',
            degree: currentProfile.degree || '',
            graduationYear: currentProfile.graduationYear || '',
            targetRole: currentProfile.targetRole || '',
            experienceLevel: currentProfile.experienceLevel || 'Mid',
            technicalSkills: currentProfile.technicalSkills || [],
            careerInterests: currentProfile.careerInterests || '',
            prepGoals: {
              technicalInterviews: currentProfile.prepGoals?.technicalInterviews ?? true,
              behavioralInterviews: currentProfile.prepGoals?.behavioralInterviews ?? true,
              codingInterviews: currentProfile.prepGoals?.codingInterviews ?? false,
              communicationImprovement: currentProfile.prepGoals?.communicationImprovement ?? true,
            },
          });
          setStep(Math.min(Math.max(currentProfile.onboardingStep || 1, 1), 5));
        } else {
          setForm((prev) => ({
            ...prev,
            fullName: fallbackName || '',
            avatarUrl: user?.imageUrl || '',
          }));
        }
      } finally {
        setInitializing(false);
      }
    };

    hydrate();
  }, [profile, getToken, loadProfile, user, navigate]);

  const addSkill = (rawSkill: string) => {
    const trimmed = rawSkill.trim();
    if (!trimmed) return;
    if (form.technicalSkills.some((s) => s.toLowerCase() === trimmed.toLowerCase())) {
      setSkillInput('');
      return;
    }
    setForm((prev) => ({
      ...prev,
      technicalSkills: [...prev.technicalSkills, trimmed].slice(0, 30),
    }));
    setSkillInput('');
  };

  const removeSkill = (skill: string) => {
    setForm((prev) => ({
      ...prev,
      technicalSkills: prev.technicalSkills.filter((s) => s !== skill),
    }));
  };

  const validateStep = (currentStep: number): string | null => {
    if (currentStep === 1 && !form.fullName.trim()) {
      return 'Please enter your full name to continue.';
    }
    if (currentStep === 3 && !form.targetRole.trim()) {
      return 'Please specify your target role (e.g., Frontend Engineer).';
    }
    return null;
  };

  const handleNext = async () => {
    setError(null);
    const validationError = validateStep(step);
    if (validationError) {
      setError(validationError);
      return;
    }

    const nextStep = Math.min(step + 1, 5);
    setSaving(true);
    try {
      const token = await getToken();
      if (!token) {
        throw new Error('Authentication session expired. Please sign in again.');
      }
      await saveProfile(token, {
        ...form,
        onboardingStep: nextStep,
        welcomeSeen: true,
      });
      setStep(nextStep);
    } catch (err: any) {
      setError(err?.message || 'Failed to save your progress. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleBack = () => {
    setError(null);
    setStep((prev) => Math.max(prev - 1, 1));
  };

  const handleComplete = async () => {
    setError(null);
    const err1 = validateStep(1);
    const err3 = validateStep(3);
    if (err1 || err3) {
      setError(err1 || err3);
      return;
    }

    setSaving(true);
    try {
      const token = await getToken();
      if (!token) {
        throw new Error('Authentication session expired. Please sign in again.');
      }
      await finishOnboarding(token, {
        ...form,
        onboardingStep: 5,
        welcomeSeen: true,
      });
      navigate('/dashboard', { replace: true });
    } catch (err: any) {
      setError(err?.message || 'Could not complete onboarding. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  if (initializing) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
          <p className="text-sm font-medium text-slate-600">Loading your profile setup...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 py-8 px-4 sm:px-6 lg:px-8 overflow-y-auto">
      <div className="max-w-3xl w-full mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <Link to="/welcome" className="inline-flex items-center">
            <Logo className="h-7" />
          </Link>
          <span className="text-xs font-semibold text-slate-500">
            Step {step} of {STEPS.length}
          </span>
        </div>

        {/* Stepper */}
        <nav aria-label="Onboarding progress" className="bg-white rounded-2xl border border-slate-200 p-3 sm:p-4 shadow-2xs">
          <ol className="grid grid-cols-5 gap-2">
            {STEPS.map((item) => {
              const Icon = item.icon;
              const isCompleted = step > item.id;
              const isCurrent = step === item.id;

              return (
                <li key={item.id} className="flex flex-col items-center text-center gap-1.5">
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition-colors ${
                      isCompleted
                        ? 'bg-emerald-100 text-emerald-700'
                        : isCurrent
                          ? 'bg-blue-600 text-white shadow-xs'
                          : 'bg-slate-100 text-slate-400'
                    }`}
                  >
                    {isCompleted ? <Check size={14} /> : <Icon size={14} />}
                  </div>
                  <span
                    className={`text-[11px] font-semibold hidden sm:block ${
                      isCurrent ? 'text-slate-900' : 'text-slate-500'
                    }`}
                  >
                    {item.title}
                  </span>
                </li>
              );
            })}
          </ol>
        </nav>

        {/* Main Card */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8 space-y-6">
          {error && (
            <div
              role="alert"
              className="flex items-center gap-2.5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs sm:text-sm font-medium"
            >
              <AlertCircle size={16} className="text-red-600 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <AnimatePresence mode="wait">
            {step === 1 && (
              <motion.div
                key="step-1"
                initial={{ opacity: 0, x: 10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -10 }}
                className="space-y-5"
              >
                <div>
                  <h1 className="text-xl font-bold text-slate-900">Personal Information</h1>
                  <p className="text-sm text-slate-500 mt-1">
                    Confirm your display details. Your email is already verified via Clerk.
                  </p>
                </div>

                <div className="flex items-center gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200/80">
                  {form.avatarUrl ? (
                    <img
                      src={form.avatarUrl}
                      alt={form.fullName || 'Profile'}
                      className="w-12 h-12 rounded-full object-cover border border-slate-200"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center font-bold">
                      {(form.fullName || 'U').charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">
                      {form.fullName || 'PrepPilot Candidate'}
                    </p>
                    <p className="text-xs text-slate-500 truncate">
                      {user?.primaryEmailAddress?.emailAddress || profile?.email || ''}
                    </p>
                  </div>
                </div>

                <div className="space-y-4">
                  <div>
                    <label
                      htmlFor="onboarding-fullName"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Full Name <span className="text-red-500">*</span>
                    </label>
                    <input
                      id="onboarding-fullName"
                      type="text"
                      value={form.fullName}
                      onChange={(e) => setForm((p) => ({ ...p, fullName: e.target.value }))}
                      placeholder="e.g. Aarav Sharma"
                      className="w-full h-10 rounded-xl border border-slate-200 px-3.5 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="onboarding-location"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Location <span className="text-slate-400 font-normal">(optional)</span>
                    </label>
                    <input
                      id="onboarding-location"
                      type="text"
                      value={form.location}
                      onChange={(e) => setForm((p) => ({ ...p, location: e.target.value }))}
                      placeholder="e.g. Bengaluru, India"
                      className="w-full h-10 rounded-xl border border-slate-200 px-3.5 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    />
                  </div>
                </div>
              </motion.div>
            )}

            {step === 2 && (
              <motion.div
                key="step-2"
                initial={{ opacity: 0, x: 10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -10 }}
                className="space-y-5"
              >
                <div>
                  <h1 className="text-xl font-bold text-slate-900">Education</h1>
                  <p className="text-sm text-slate-500 mt-1">
                    Optional background details to help contextualize your preparation.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="onboarding-educationLevel"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Education Level
                    </label>
                    <select
                      id="onboarding-educationLevel"
                      value={form.educationLevel}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, educationLevel: e.target.value }))
                      }
                      className="w-full h-10 rounded-xl border border-slate-200 px-3 text-sm text-slate-900 bg-white outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    >
                      <option value="">Select level (optional)</option>
                      <option value="Bachelor's">Bachelor&apos;s</option>
                      <option value="Master's">Master&apos;s</option>
                      <option value="PhD">PhD</option>
                      <option value="Bootcamp / Self-Taught">Bootcamp / Self-Taught</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="onboarding-graduationYear"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Graduation Year
                    </label>
                    <input
                      id="onboarding-graduationYear"
                      type="text"
                      value={form.graduationYear}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, graduationYear: e.target.value }))
                      }
                      placeholder="e.g. 2025"
                      className="w-full h-10 rounded-xl border border-slate-200 px-3.5 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label
                      htmlFor="onboarding-institution"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      College or University
                    </label>
                    <input
                      id="onboarding-institution"
                      type="text"
                      value={form.institution}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, institution: e.target.value }))
                      }
                      placeholder="e.g. IIT Bombay"
                      className="w-full h-10 rounded-xl border border-slate-200 px-3.5 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label
                      htmlFor="onboarding-degree"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Degree / Major
                    </label>
                    <input
                      id="onboarding-degree"
                      type="text"
                      value={form.degree}
                      onChange={(e) => setForm((p) => ({ ...p, degree: e.target.value }))}
                      placeholder="e.g. B.Tech in Computer Science"
                      className="w-full h-10 rounded-xl border border-slate-200 px-3.5 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    />
                  </div>
                </div>
              </motion.div>
            )}

            {step === 3 && (
              <motion.div
                key="step-3"
                initial={{ opacity: 0, x: 10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -10 }}
                className="space-y-5"
              >
                <div>
                  <h1 className="text-xl font-bold text-slate-900">Career Information</h1>
                  <p className="text-sm text-slate-500 mt-1">
                    Tell us what role you are targeting so PrepPilot AI can tailor mock interviews.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="onboarding-targetRole"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Target Role <span className="text-red-500">*</span>
                    </label>
                    <input
                      id="onboarding-targetRole"
                      type="text"
                      value={form.targetRole}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, targetRole: e.target.value }))
                      }
                      placeholder="e.g. Full Stack Engineer"
                      className="w-full h-10 rounded-xl border border-slate-200 px-3.5 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="onboarding-experienceLevel"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Experience Level
                    </label>
                    <select
                      id="onboarding-experienceLevel"
                      value={form.experienceLevel}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          experienceLevel: e.target.value as UserProfileRecord['experienceLevel'],
                        }))
                      }
                      className="w-full h-10 rounded-xl border border-slate-200 px-3 text-sm text-slate-900 bg-white outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    >
                      {EXPERIENCE_LEVELS.map((lvl) => (
                        <option key={lvl} value={lvl}>
                          {lvl}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="onboarding-skills"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Primary Technical Skills
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="onboarding-skills"
                      type="text"
                      value={skillInput}
                      onChange={(e) => setSkillInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addSkill(skillInput);
                        }
                      }}
                      placeholder="Add a skill and press Enter"
                      className="flex-1 h-10 rounded-xl border border-slate-200 px-3.5 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => addSkill(skillInput)}
                      className="h-10 rounded-xl px-3"
                    >
                      <Plus size={15} />
                    </Button>
                  </div>

                  {form.technicalSkills.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-2.5">
                      {form.technicalSkills.map((skill) => (
                        <span
                          key={skill}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-blue-50 text-blue-700 border border-blue-100"
                        >
                          {skill}
                          <button
                            type="button"
                            onClick={() => removeSkill(skill)}
                            aria-label={`Remove ${skill}`}
                            className="hover:text-blue-900"
                          >
                            <X size={12} />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap gap-1.5 mt-2.5">
                    {SUGGESTED_SKILLS.filter(
                      (s) => !form.technicalSkills.includes(s)
                    ).map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => addSkill(s)}
                        className="px-2.5 py-1 rounded-full text-[11px] font-medium bg-slate-100 text-slate-600 hover:bg-slate-200 transition-colors"
                      >
                        + {s}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="onboarding-interests"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Career Interests <span className="text-slate-400 font-normal">(optional)</span>
                  </label>
                  <textarea
                    id="onboarding-interests"
                    rows={2}
                    value={form.careerInterests}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, careerInterests: e.target.value }))
                    }
                    placeholder="e.g. Distributed systems, product engineering, AI applications"
                    className="w-full rounded-xl border border-slate-200 p-3 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  />
                </div>
              </motion.div>
            )}

            {step === 4 && (
              <motion.div
                key="step-4"
                initial={{ opacity: 0, x: 10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -10 }}
                className="space-y-5"
              >
                <div>
                  <h1 className="text-xl font-bold text-slate-900">
                    Interview Preparation Goals
                  </h1>
                  <p className="text-sm text-slate-500 mt-1">
                    Choose the areas you want to focus on first.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {[
                    {
                      key: 'technicalInterviews' as const,
                      title: 'Technical Interviews',
                      desc: 'Architecture, fundamentals, and role-specific depth',
                    },
                    {
                      key: 'behavioralInterviews' as const,
                      title: 'Behavioral Interviews',
                      desc: 'STAR stories, leadership, and team collaboration',
                    },
                    {
                      key: 'codingInterviews' as const,
                      title: 'Coding Interviews',
                      desc: 'Algorithms, data structures, and problem solving',
                    },
                    {
                      key: 'communicationImprovement' as const,
                      title: 'Communication Improvement',
                      desc: 'Clarity, pacing, and structured explanations',
                    },
                  ].map((goal) => {
                    const checked = form.prepGoals[goal.key];
                    return (
                      <button
                        key={goal.key}
                        type="button"
                        role="checkbox"
                        aria-checked={checked}
                        onClick={() =>
                          setForm((p) => ({
                            ...p,
                            prepGoals: {
                              ...p.prepGoals,
                              [goal.key]: !checked,
                            },
                          }))
                        }
                        className={`p-4 rounded-xl border text-left transition-all ${
                          checked
                            ? 'border-blue-500 bg-blue-50/50 shadow-2xs'
                            : 'border-slate-200 bg-white hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-bold text-slate-900">
                            {goal.title}
                          </span>
                          <span
                            className={`w-5 h-5 rounded-md flex items-center justify-center border ${
                              checked
                                ? 'bg-blue-600 border-blue-600 text-white'
                                : 'border-slate-300 bg-white'
                            }`}
                          >
                            {checked && <Check size={12} />}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                          {goal.desc}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </motion.div>
            )}

            {step === 5 && (
              <motion.div
                key="step-5"
                initial={{ opacity: 0, x: 10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -10 }}
                className="space-y-5"
              >
                <div>
                  <h1 className="text-xl font-bold text-slate-900">Review and Complete</h1>
                  <p className="text-sm text-slate-500 mt-1">
                    Confirm your profile details before entering your dashboard.
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-5 space-y-3 text-sm">
                  <div className="flex justify-between gap-4 py-1 border-b border-slate-200/70">
                    <span className="text-slate-500">Full Name</span>
                    <span className="font-semibold text-slate-900">{form.fullName}</span>
                  </div>
                  {form.location && (
                    <div className="flex justify-between gap-4 py-1 border-b border-slate-200/70">
                      <span className="text-slate-500">Location</span>
                      <span className="font-semibold text-slate-900">{form.location}</span>
                    </div>
                  )}
                  {(form.institution || form.degree) && (
                    <div className="flex justify-between gap-4 py-1 border-b border-slate-200/70">
                      <span className="text-slate-500">Education</span>
                      <span className="font-semibold text-slate-900 text-right">
                        {[form.degree, form.institution, form.graduationYear]
                          .filter(Boolean)
                          .join(' • ')}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between gap-4 py-1 border-b border-slate-200/70">
                    <span className="text-slate-500">Target Role</span>
                    <span className="font-semibold text-slate-900">
                      {form.targetRole} ({form.experienceLevel})
                    </span>
                  </div>
                  <div className="flex justify-between gap-4 py-1">
                    <span className="text-slate-500">Skills</span>
                    <span className="font-semibold text-slate-900 text-right">
                      {form.technicalSkills.length > 0
                        ? form.technicalSkills.join(', ')
                        : 'Not specified'}
                    </span>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Footer Navigation */}
          <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
            {step > 1 ? (
              <Button
                type="button"
                variant="outline"
                onClick={handleBack}
                disabled={saving}
                className="rounded-xl gap-1.5"
              >
                <ArrowLeft size={15} />
                <span>Back</span>
              </Button>
            ) : (
              <div />
            )}

            {step < 5 ? (
              <Button
                type="button"
                onClick={handleNext}
                disabled={saving}
                className="bg-blue-600 hover:bg-blue-700 text-white rounded-xl px-6 gap-1.5 font-semibold"
              >
                {saving ? (
                  <>
                    <Loader2 size={15} className="animate-spin" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <>
                    <span>{step === 2 ? 'Save & Continue' : 'Continue'}</span>
                    <ArrowRight size={15} />
                  </>
                )}
              </Button>
            ) : (
              <Button
                type="button"
                onClick={handleComplete}
                disabled={saving}
                className="bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-700 hover:to-violet-700 text-white rounded-xl px-6 gap-1.5 font-semibold"
              >
                {saving ? (
                  <>
                    <Loader2 size={15} className="animate-spin" />
                    <span>Completing setup...</span>
                  </>
                ) : (
                  <>
                    <span>Complete Setup</span>
                    <CheckCircle2 size={15} />
                  </>
                )}
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default Onboarding;

