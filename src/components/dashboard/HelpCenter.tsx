import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  BrainCircuit,
  ChevronRight,
  FileBarChart2,
  FileText,
  HelpCircle,
  LifeBuoy,
  Mic,
  Rocket,
  Search,
  Sparkles,
  X,
} from 'lucide-react';

interface HelpArticle {
  id: string;
  title: string;
  summary: string;
  content: string[];
  icon: React.ElementType;
  route?: string;
  routeLabel?: string;
  keywords: string[];
}

const HELP_ARTICLES: HelpArticle[] = [
  {
    id: 'getting-started',
    title: 'Getting Started',
    summary: 'Set up your profile, upload a resume, and run your first session.',
    content: [
      'Start by uploading your resume in Resume Manager so PrepPilot AI can tailor questions to your background.',
      'Open Mock Interviews to choose a role, difficulty level, and interview focus, then test your microphone and camera before starting.',
    ],
    icon: Rocket,
    route: '/how-it-works',
    routeLabel: 'View How It Works',
    keywords: ['onboarding', 'setup', 'start', 'begin', 'guide'],
  },
  {
    id: 'generate-interview',
    title: 'How to generate a mock interview',
    summary: 'Configure role, skills, difficulty, and duration for custom practice.',
    content: [
      'Navigate to Mock Interviews from the sidebar and select your target job title, experience level, and interview type (Behavioral, Technical, or Mixed).',
      'You can also choose AI-suggested interviews tailored to your uploaded resume and past performance.',
    ],
    icon: Sparkles,
    route: '/generate',
    routeLabel: 'Generate Mock Interview',
    keywords: ['create', 'mock', 'session', 'role', 'custom'],
  },
  {
    id: 'manage-resumes',
    title: 'How to upload and manage resumes',
    summary: 'Upload PDF resumes for personalized questions and readiness insights.',
    content: [
      'Go to Resume Manager to upload a PDF resume. PrepPilot AI extracts your skills, projects, and experience to personalize mock interviews.',
      'You can review parsed skills or upload an updated version anytime.',
    ],
    icon: FileText,
    route: '/resume',
    routeLabel: 'Open Resume Manager',
    keywords: ['pdf', 'cv', 'upload', 'parse', 'resume'],
  },
  {
    id: 'ai-evaluation',
    title: 'How AI interview evaluation works',
    summary: 'Understand competency scoring, structured rubrics, and feedback.',
    content: [
      'After you finish an interview, your responses are evaluated across technical accuracy, clarity, problem-solving, and communication structure.',
      'Each question receives targeted strengths, improvement suggestions, and actionable follow-up guidance.',
    ],
    icon: BrainCircuit,
    route: '/features',
    routeLabel: 'Explore Platform Features',
    keywords: ['scoring', 'ai', 'grading', 'rubric', 'feedback'],
  },
  {
    id: 'interview-reports',
    title: 'Understanding interview reports',
    summary: 'Read overall scores, competency breakdowns, and replay timelines.',
    content: [
      'Every completed interview generates a detailed report with an overall score, skill matrix, hiring readiness summary, and question-by-question review.',
      'Use History to reopen any past report or replay your session.',
    ],
    icon: FileBarChart2,
    route: '/sample-report',
    routeLabel: 'View Sample Report',
    keywords: ['report', 'score', 'analytics', 'replay', 'history'],
  },
  {
    id: 'troubleshoot-av',
    title: 'Troubleshooting microphone and webcam',
    summary: 'Fix browser permission prompts, audio input, and camera issues.',
    content: [
      'Ensure your browser has permission to access your microphone and camera for this site (check the lock/site-settings icon in the address bar).',
      'Close other apps using your camera or mic, verify the active input device in system settings, and reload the interview setup page.',
    ],
    icon: Mic,
    route: '/settings',
    routeLabel: 'Open Interview Settings',
    keywords: ['audio', 'video', 'camera', 'mic', 'permission', 'browser'],
  },
  {
    id: 'faq',
    title: 'Frequently Asked Questions',
    summary: 'Answers about plans, interview history, assessments, and privacy.',
    content: [
      'Your interview history, coding practice, and assessment results are saved automatically to your account.',
      'For plan details and included features, visit the Pricing page; for data handling details, review our Privacy Policy.',
    ],
    icon: BookOpen,
    route: '/pricing',
    routeLabel: 'View Plans & FAQ',
    keywords: ['questions', 'pricing', 'privacy', 'account', 'billing'],
  },
  {
    id: 'contact-support',
    title: 'Contact Support',
    summary: 'Reach our support team for technical help or account questions.',
    content: [
      'Visit our Contact page to submit an inquiry or email pranavagneeshm@gmail.com directly for technical assistance, bug reports, or billing questions.',
    ],
    icon: LifeBuoy,
    route: '/contact',
    routeLabel: 'Go to Contact Page',
    keywords: ['email', 'help', 'bug', 'issue', 'support'],
  },
];

export const HelpCenter: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [selectedArticle, setSelectedArticle] = useState<HelpArticle | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();

  const filteredArticles = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return HELP_ARTICLES;

    return HELP_ARTICLES.filter(
      (article) =>
        article.title.toLowerCase().includes(normalized) ||
        article.summary.toLowerCase().includes(normalized) ||
        article.keywords.some((kw) => kw.includes(normalized))
    );
  }, [query]);

  useEffect(() => {
    if (!isOpen) {
      setSelectedArticle(null);
      return;
    }

    const focusTimer = window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 50);

    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (selectedArticle) {
          setSelectedArticle(null);
        } else {
          setIsOpen(false);
          triggerRef.current?.focus();
        }
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, selectedArticle]);

  const handleNavigate = (path: string) => {
    setIsOpen(false);
    navigate(path);
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-label="Help & Support"
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        className={`p-1.5 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 ${
          isOpen
            ? 'bg-slate-100 text-slate-900'
            : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'
        }`}
      >
        <HelpCircle size={18} />
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            role="dialog"
            aria-label="Help and Support Center"
            initial={{ opacity: 0, y: 6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.98 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            className="fixed inset-x-3 top-15 sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-96 z-50 bg-white rounded-xl border border-slate-200 shadow-xl shadow-slate-900/10 overflow-hidden"
          >
            {/* Header */}
            <div className="px-4 py-3 border-b border-slate-100 bg-white">
              <div className="flex items-center justify-between gap-2">
                {selectedArticle ? (
                  <button
                    type="button"
                    onClick={() => setSelectedArticle(null)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 rounded"
                  >
                    <ArrowLeft size={14} />
                    <span>Back to topics</span>
                  </button>
                ) : (
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 tracking-tight">
                      How can we help?
                    </h2>
                    <p className="text-[11px] text-slate-500">
                      Guides, troubleshooting & support resources
                    </p>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  aria-label="Close help menu"
                  className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
                >
                  <X size={14} />
                </button>
              </div>

              {!selectedArticle && (
                <div className="relative mt-2.5">
                  <Search
                    size={14}
                    className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search help articles..."
                    aria-label="Search help articles"
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg py-1.5 pl-8 pr-7 text-xs text-slate-800 placeholder:text-slate-400 outline-none focus:ring-2 focus:ring-blue-500/15 focus:border-blue-500 transition-all"
                  />
                  {query && (
                    <button
                      type="button"
                      onClick={() => setQuery('')}
                      aria-label="Clear search"
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    >
                      <X size={12} />
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Body */}
            <div className="max-h-[min(22rem,60vh)] overflow-y-auto">
              {selectedArticle ? (
                <div className="p-4 space-y-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-100 text-blue-600 flex items-center justify-center shrink-0">
                      <selectedArticle.icon size={16} />
                    </div>
                    <h3 className="text-sm font-bold text-slate-900">
                      {selectedArticle.title}
                    </h3>
                  </div>

                  <div className="space-y-2 text-xs text-slate-600 leading-relaxed">
                    {selectedArticle.content.map((paragraph, idx) => (
                      <p key={idx}>{paragraph}</p>
                    ))}
                  </div>

                  {selectedArticle.route && (
                    <button
                      type="button"
                      onClick={() => handleNavigate(selectedArticle.route!)}
                      className="w-full mt-2 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors"
                    >
                      <span>{selectedArticle.routeLabel || 'Open page'}</span>
                      <ArrowRight size={13} />
                    </button>
                  )}
                </div>
              ) : filteredArticles.length === 0 ? (
                <div className="px-6 py-8 text-center">
                  <p className="text-sm font-semibold text-slate-900">
                    No matching articles
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Try searching for &ldquo;resume&rdquo;, &ldquo;microphone&rdquo;, or &ldquo;report&rdquo;.
                  </p>
                </div>
              ) : (
                <div className="p-1.5 space-y-0.5">
                  {filteredArticles.map((article) => {
                    const Icon = article.icon;
                    return (
                      <button
                        key={article.id}
                        type="button"
                        onClick={() => setSelectedArticle(article)}
                        className="w-full px-2.5 py-2 rounded-lg flex items-center gap-2.5 text-left hover:bg-slate-50 transition-colors group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
                      >
                        <div className="w-7 h-7 rounded-md bg-slate-100 group-hover:bg-blue-50 text-slate-600 group-hover:text-blue-600 flex items-center justify-center shrink-0 transition-colors">
                          <Icon size={14} />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-semibold text-slate-800 group-hover:text-slate-950 truncate">
                            {article.title}
                          </p>
                          <p className="text-[11px] text-slate-500 truncate">
                            {article.summary}
                          </p>
                        </div>
                        <ChevronRight
                          size={14}
                          className="text-slate-300 group-hover:text-slate-500 shrink-0 transition-colors"
                        />
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="px-4 py-2.5 border-t border-slate-100 bg-slate-50/80 flex items-center justify-between gap-2">
              <p className="text-[11px] text-slate-600">
                Need more help?{' '}
                <Link
                  to="/contact"
                  onClick={() => setIsOpen(false)}
                  className="font-semibold text-blue-600 hover:text-blue-700 hover:underline"
                >
                  Contact our support team.
                </Link>
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

