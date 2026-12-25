// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter } from 'react-router-dom';
import { Sidebar } from '@/components/dashboard/Sidebar';
import { GettingStartedChecklist } from '@/components/dashboard/GettingStartedChecklist';
import type { OnboardingProgressResponse } from '@/services/profileService';

vi.mock('@clerk/clerk-react', () => ({
  UserButton: () => <div data-testid="user-button" />,
  useUser: () => ({
    user: {
      id: 'user-123',
      fullName: 'Aarav Sharma',
      primaryEmailAddress: { emailAddress: 'aarav@example.com' },
    },
  }),
}));

describe('Sidebar Pricing Navigation & GettingStartedChecklist', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('1, 2, 3, 4. Sidebar renders /pricing links in expanded, collapsed, and mobile states', () => {
    const onNavigate = vi.fn();
    render(
      <MemoryRouter>
        <Sidebar onNavigate={onNavigate} />
      </MemoryRouter>
    );

    const exploreProLink = screen.getByRole('link', { name: /explore pro/i });
    const viewPlansLink = screen.getByRole('link', { name: /view plans/i });
    expect(exploreProLink).toHaveAttribute('href', '/upgrade');
    expect(viewPlansLink).toHaveAttribute('href', '/pricing');

    // Verify independent scrolling nav and shrink-0 card layout
    const nav = screen.getByRole('navigation', { name: /sidebar navigation/i });
    expect(nav.className).toContain('flex-1');
    expect(nav.className).toContain('min-h-0');
    expect(nav.className).toContain('overflow-y-auto');
    expect(screen.getByTestId('sidebar-pro-card').className).toContain('shrink-0');

    // Collapse sidebar -> compact Upgrade to PrepPilot Pro icon link remains accessible
    fireEvent.click(screen.getByRole('button', { name: /collapse sidebar/i }));
    const collapsedUpgrade = screen.getByRole('link', { name: /upgrade to preppilot pro/i });
    expect(collapsedUpgrade).toHaveAttribute('href', '/upgrade');

    // Mobile sidebar drawer
    cleanup();
    render(
      <MemoryRouter>
        <Sidebar isMobile onNavigate={onNavigate} />
      </MemoryRouter>
    );
    const mobileUpgrade = screen.getByRole('link', { name: /explore pro/i });
    expect(mobileUpgrade).toHaveAttribute('href', '/upgrade');
    fireEvent.click(mobileUpgrade);
    expect(onNavigate).toHaveBeenCalledTimes(1);
  });

  it('5 & 6. GettingStartedChecklist renders all 5 steps and partial progress with percentage', () => {
    const partialProgress: OnboardingProgressResponse = {
      steps: {
        resumeUploaded: true,
        resumeAnalyzed: true,
        interviewGenerated: true,
        interviewCompleted: false,
        feedbackViewed: false,
      },
      completedCount: 3,
      totalCount: 5,
      percentage: 60,
      onboardingProgress: {
        totalSteps: 5,
        completedCount: 3,
        isCompleted: false,
        completedSteps: ['UPLOAD_RESUME', 'ANALYZE_RESUME', 'GENERATE_INTERVIEW'],
        nextStep: 'COMPLETE_INTERVIEW',
        steps: [
          { id: 'UPLOAD_RESUME', completed: true, enabled: true },
          { id: 'ANALYZE_RESUME', completed: true, enabled: true },
          { id: 'GENERATE_INTERVIEW', completed: true, enabled: true },
          { id: 'COMPLETE_INTERVIEW', completed: false, enabled: true },
          { id: 'VIEW_FEEDBACK', completed: false, enabled: false },
        ],
      },
    };

    render(
      <MemoryRouter>
        <GettingStartedChecklist progressData={partialProgress} />
      </MemoryRouter>
    );

    expect(screen.getByText('Getting Started')).toBeInTheDocument();
    expect(screen.getByText('3 / 5 Completed')).toBeInTheDocument();
    expect(screen.getByTestId('getting-started-percentage')).toHaveTextContent('60%');
    expect(screen.getByText('Upload Resume')).toBeInTheDocument();
    expect(screen.getByText('AI Resume Analysis')).toBeInTheDocument();
    expect(screen.getByText('Generate Interview')).toBeInTheDocument();
    expect(screen.getByText('Complete Interview')).toBeInTheDocument();
    expect(screen.getByText('View AI Feedback')).toBeInTheDocument();
    expect(screen.getByText('Complete an interview first.')).toBeInTheDocument();
  });

  it('15. GettingStartedChecklist displays completion success banner when all 5 steps are done', () => {
    const completedProgress: OnboardingProgressResponse = {
      steps: {
        resumeUploaded: true,
        resumeAnalyzed: true,
        interviewGenerated: true,
        interviewCompleted: true,
        feedbackViewed: true,
      },
      completedCount: 5,
      totalCount: 5,
      percentage: 100,
      onboardingProgress: {
        totalSteps: 5,
        completedCount: 5,
        isCompleted: true,
        completedSteps: [
          'UPLOAD_RESUME',
          'ANALYZE_RESUME',
          'GENERATE_INTERVIEW',
          'COMPLETE_INTERVIEW',
          'VIEW_FEEDBACK',
        ],
        nextStep: null,
        steps: [
          { id: 'UPLOAD_RESUME', completed: true, enabled: true },
          { id: 'ANALYZE_RESUME', completed: true, enabled: true },
          { id: 'GENERATE_INTERVIEW', completed: true, enabled: true },
          { id: 'COMPLETE_INTERVIEW', completed: true, enabled: true },
          { id: 'VIEW_FEEDBACK', completed: true, enabled: true },
        ],
      },
    };

    render(
      <MemoryRouter>
        <GettingStartedChecklist progressData={completedProgress} />
      </MemoryRouter>
    );

    expect(screen.getByText('5 / 5 Completed')).toBeInTheDocument();
    expect(screen.getByTestId('getting-started-percentage')).toHaveTextContent('100%');
    expect(
      screen.getByText('Great work! You have completed your PrepPilot getting-started journey.')
    ).toBeInTheDocument();
  });
});

