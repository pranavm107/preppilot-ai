import React, { Suspense, lazy } from 'react';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';

// Layouts
import PublicLayout from '../layouts/PublicLayout';
import ProtectedLayout from '../layouts/ProtectedLayout';
import AuthLayout from '../layouts/AuthLayout';

// Public Pages
import Home from '../pages/Home';
import Features from '../pages/Features';
import HowItWorks from '../pages/HowItWorks';
import About from '../pages/About';
import Contact from '../pages/Contact';
import Pricing from '../pages/Pricing';
import SignInPage from '../pages/SignIn';
import SignUpPage from '../pages/SignUp';
import NotFound from '../pages/NotFound';
import PrivacyPolicy from '../pages/PrivacyPolicy';
import TermsOfService from '../pages/TermsOfService';
import CookiePolicy from '../pages/CookiePolicy';
import RefundPolicy from '../pages/RefundPolicy';
import SampleReport from '../pages/SampleReport';
// Protected Pages (lazy-loaded to split heavy interview, coding, and analytics chunks)
const Dashboard = lazy(() => import('../pages/Dashboard'));
const Welcome = lazy(() => import('../pages/Welcome'));
const Onboarding = lazy(() => import('../pages/Onboarding'));
const Upgrade = lazy(() => import('../pages/Upgrade'));
const Generate = lazy(() => import('../pages/Generate'));
const SuggestedInterviewPage = lazy(() => import('../pages/SuggestedInterview'));
const Interview = lazy(() => import('../pages/Interview'));
const InterviewRuntime = lazy(() => import('../pages/InterviewRuntime'));
const MCQRuntime = lazy(() => import('../pages/MCQRuntime'));
const InterviewReportPage = lazy(() => import('../pages/InterviewReport'));
const InterviewReplay = lazy(() => import('../pages/InterviewReplay'));
const InterviewReview = lazy(() => import('../pages/InterviewReview'));
const History = lazy(() => import('../pages/History'));
const Profile = lazy(() => import('../pages/Profile'));
const Settings = lazy(() => import('../pages/Settings'));
const Resume = lazy(() => import('../pages/Resume'));
const AnalyticsDashboard = lazy(() => import('../pages/AnalyticsDashboard'));
const Achievements = lazy(() => import('../pages/Achievements'));
const CareerDashboard = lazy(() => import('../pages/CareerDashboard'));
const PreparationLanding = lazy(() =>
  import('../pages/PreparationLanding').then((m) => ({ default: m.PreparationLanding }))
);
const PreparationCategory = lazy(() =>
  import('../pages/PreparationCategory').then((m) => ({ default: m.PreparationCategory }))
);
const PreparationAssessment = lazy(() =>
  import('../pages/PreparationAssessment').then((m) => ({ default: m.PreparationAssessment }))
);
const PreparationResult = lazy(() =>
  import('../pages/PreparationResult').then((m) => ({ default: m.PreparationResult }))
);
const PreparationHistory = lazy(() =>
  import('../pages/PreparationHistory').then((m) => ({ default: m.PreparationHistory }))
);
const PreparationAnalytics = lazy(() =>
  import('../pages/PreparationAnalytics').then((m) => ({ default: m.PreparationAnalytics }))
);
const PreparationRecommendations = lazy(() =>
  import('../pages/PreparationRecommendations').then((m) => ({ default: m.PreparationRecommendations }))
);
const PreparationPractice = lazy(() =>
  import('../pages/PreparationPractice').then((m) => ({ default: m.PreparationPractice }))
);
const CodingDashboard = lazy(() => import('../pages/CodingDashboard'));
const CodingProblemDetails = lazy(() => import('../pages/CodingProblemDetails'));
const CodingWorkspace = lazy(() => import('../pages/CodingWorkspace'));

const RouteFallback: React.FC = () => (
  <div className="flex items-center justify-center min-h-[50vh]">
    <div className="w-8 h-8 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
  </div>
);

const router = createBrowserRouter([
  {
    path: '/',
    element: <PublicLayout />,
    errorElement: <NotFound />,
    children: [
      { index: true, element: <Home /> },
      { path: 'features', element: <Features /> },
      { path: 'how-it-works', element: <HowItWorks /> },
      { path: 'about', element: <About /> },
      { path: 'contact', element: <Contact /> },
      { path: 'pricing', element: <Pricing /> },
      { path: 'sample-report', element: <SampleReport /> },
      { path: 'privacy', element: <PrivacyPolicy /> },
      { path: 'terms', element: <TermsOfService /> },
      { path: 'cookies', element: <CookiePolicy /> },
      { path: 'refund-policy', element: <RefundPolicy /> },
    ],
  },
  {
    path: '/',
    element: <AuthLayout />,
    children: [
      { path: 'sign-in/*', element: <SignInPage /> },
      { path: 'sign-up/*', element: <SignUpPage /> },
    ],
  },
  {
    path: '/',
    element: <ProtectedLayout />,
    children: [
      { path: 'welcome', element: <Welcome /> },
      { path: 'onboarding', element: <Onboarding /> },
      { path: 'upgrade', element: <Upgrade /> },
      { path: 'dashboard', element: <Dashboard /> },
      { path: 'generate', element: <Generate /> },
      { path: 'generate/suggested', element: <SuggestedInterviewPage /> },
      { path: 'interview/:id', element: <Interview /> },
      { path: 'session/:sessionId', element: <InterviewRuntime /> },
      { path: 'mcq/:id', element: <MCQRuntime /> },
      { path: 'report/:sessionId', element: <InterviewReportPage /> },
      { path: 'replay/:sessionId', element: <InterviewReplay /> },
      { path: 'review/:sessionId', element: <InterviewReview /> },
      { path: 'history', element: <History /> },
      { path: 'profile/*', element: <Profile /> },
      { path: 'settings', element: <Settings /> },
      { path: 'resume', element: <Resume /> },
      { path: 'analytics', element: <AnalyticsDashboard /> },
      { path: 'achievements', element: <Achievements /> },
      { path: 'career', element: <CareerDashboard /> },
      { path: 'preparation', element: <PreparationLanding /> },
      { path: 'preparation/practice', element: <PreparationPractice /> },
      { path: 'preparation/history', element: <PreparationHistory /> },
      { path: 'preparation/analytics', element: <PreparationAnalytics /> },
      { path: 'preparation/recommendations', element: <PreparationRecommendations /> },
      { path: 'preparation/:category', element: <PreparationCategory /> },
      { path: 'preparation/assessment/:id', element: <PreparationAssessment /> },
      { path: 'preparation/results/:id', element: <PreparationResult /> },
      { path: 'coding', element: <CodingDashboard /> },
      { path: 'coding/problem/:slug', element: <CodingProblemDetails /> },
      { path: 'coding/problem/:slug/workspace', element: <CodingWorkspace /> },
    ],
  },
  {
    path: '*',
    element: <NotFound />
  }
]);

const AppRoutes: React.FC = () => {
  return (
    <Suspense fallback={<RouteFallback />}>
      <RouterProvider router={router} />
    </Suspense>
  );
};

export default AppRoutes;
