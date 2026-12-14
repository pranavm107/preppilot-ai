// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const mockGetDocs = vi.fn();
const mockQuery = vi.fn((...args: any[]) => ({ args }));
const mockWhere = vi.fn((...args: any[]) => ({ field: args[0], op: args[1], val: args[2] }));
const mockOrderBy = vi.fn((...args: any[]) => ({ field: args[0], dir: args[1] }));
const mockCollection = vi.fn((...args: any[]) => ({ name: args[1] }));

vi.mock('firebase/firestore', () => ({
  collection: (...args: any[]) => mockCollection(...args),
  doc: vi.fn(),
  getDocs: (...args: any[]) => mockGetDocs(...args),
  getDoc: vi.fn(),
  query: (...args: any[]) => mockQuery(...args),
  where: (...args: any[]) => mockWhere(...args),
  updateDoc: vi.fn(),
  setDoc: vi.fn(),
  serverTimestamp: vi.fn(),
  writeBatch: vi.fn(),
  orderBy: (...args: any[]) => mockOrderBy(...args),
  deleteDoc: vi.fn(),
  Timestamp: vi.fn(),
}));

vi.mock('../../config/firebase.config', () => ({
  db: {},
}));

const mockUseUser = vi.fn();
const mockGetToken = vi.fn();
const mockNavigate = vi.fn();
const mockUseParams = vi.fn();
const mockGetSignedResumeUrl = vi.fn();
const mockRefreshInterviews = vi.fn();
const mockRefreshResumes = vi.fn();
const mockUseInterview = vi.fn();
const mockUseResume = vi.fn();

vi.mock('@clerk/clerk-react', () => ({
  useUser: () => mockUseUser(),
  useAuth: () => ({ getToken: mockGetToken }),
}));

vi.mock('react-router-dom', () => ({
  useParams: () => mockUseParams(),
  useNavigate: () => mockNavigate,
}));

vi.mock('../../hooks/useInterview', () => ({
  useInterview: () => mockUseInterview(),
}));

vi.mock('../../hooks/useResume', () => ({
  useResume: () => mockUseResume(),
}));

vi.mock('../../services/resumeService', async () => {
  const actual = await vi.importActual<typeof import('../../services/resumeService')>('../../services/resumeService');
  return {
    ...actual,
    getSignedResumeUrl: (...args: any[]) => mockGetSignedResumeUrl(...args),
  };
});

import { getUserInterviews, getInterviewCreatedAtMs } from '../../services/interviewService';
import InterviewPage from '../../pages/Interview';

describe('Interview Lookup & Preview Resume Compatibility', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseUser.mockReturnValue({ user: { id: 'user_1' } });
    mockGetToken.mockResolvedValue('clerk-jwt-token');
    mockGetSignedResumeUrl.mockResolvedValue('https://signed.example/resume.pdf?token=xyz');
  });

  it('retrieves and sorts both top-level createdAt and metadata.createdAt interviews without Firestore orderBy(createdAt)', async () => {
    mockGetDocs.mockResolvedValue({
      docs: [
        {
          id: 'interview_legacy_1',
          data: () => ({
            id: 'interview_legacy_1',
            userId: 'user_1',
            company: 'Legacy Corp',
            role: 'Backend Engineer',
            createdAt: { seconds: 1700000000, toMillis: () => 1700000000000 },
          }),
        },
        {
          id: 'interview_backend_2',
          data: () => ({
            id: 'interview_backend_2',
            userId: 'user_1',
            company: 'Generated AI Corp',
            role: 'Full Stack Engineer',
            metadata: {
              createdAt: '2026-12-13T12:00:00.000Z',
            },
          }),
        },
      ],
    });

    const result = await getUserInterviews('user_1');

    expect(mockWhere).toHaveBeenCalledWith('userId', '==', 'user_1');
    expect(mockOrderBy).not.toHaveBeenCalledWith('createdAt', 'desc');
    expect(result).toHaveLength(2);
    expect(result[0].id).toBe('interview_backend_2');
    expect(result[0].createdAt).toBe('2026-12-13T12:00:00.000Z');
    expect(result[1].id).toBe('interview_legacy_1');
    expect(getInterviewCreatedAtMs(result[0])).toBeGreaterThan(getInterviewCreatedAtMs(result[1]));
  });

  it('renders a backend-generated interview on /interview/:id and triggers signed resume preview', async () => {
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    mockUseParams.mockReturnValue({ id: 'interview_1797146103455_911' });
    mockUseInterview.mockReturnValue({
      interviews: [
        {
          id: 'interview_1797146103455_911',
          userId: 'user_1',
          company: 'Staging Test Co',
          role: 'Software Engineer',
          status: 'Not Started',
          interviewType: 'Technical',
          difficulty: 'Medium',
          duration: 30,
          questionCount: 5,
          resumeId: 'res_1',
          questions: [],
          metadata: {
            createdAt: '2026-12-13T12:00:00.000Z',
          },
          createdAt: '2026-12-13T12:00:00.000Z',
        },
      ],
      loading: false,
      refreshInterviews: mockRefreshInterviews,
      startInterview: vi.fn(),
    });
    mockUseResume.mockReturnValue({
      resumes: [
        {
          id: 'res_1',
          userId: 'user_1',
          metadata: {
            title: 'Senior Full Stack Engineer.pdf',
            fileName: 'Senior Full Stack Engineer.pdf',
            fileUrl: '',
            storagePath: 'user_1/res_1.pdf',
            fileSize: 1024,
            fileType: 'application/pdf',
          },
          analysis: {
            parsedText: 'TypeScript React Node.js',
          },
        },
      ],
      loading: false,
      refreshResumes: mockRefreshResumes,
    });

    render(React.createElement(InterviewPage));

    expect(screen.queryByText('Interview Not Found')).toBeNull();
    expect(screen.getByText('Software Engineer')).toBeTruthy();

    const previewBtn = screen.getByRole('button', { name: /Preview Resume/i });
    expect((previewBtn as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(previewBtn);

    await waitFor(() => {
      expect(mockGetSignedResumeUrl).toHaveBeenCalledWith('res_1', 'clerk-jwt-token');
      expect(openSpy).toHaveBeenCalledWith(
        'https://signed.example/resume.pdf?token=xyz',
        '_blank',
        'noopener,noreferrer'
      );
    });

    openSpy.mockRestore();
  });

  it('renders the welcoming Interview Start card, checklist, and Start My Interview action for Ready interviews', () => {
    const startInterviewMock = vi.fn();
    mockUseParams.mockReturnValue({ id: 'interview_ready_1' });
    mockUseInterview.mockReturnValue({
      interviews: [
        {
          id: 'interview_ready_1',
          userId: 'user_1',
          company: 'PrepPilot Labs',
          role: 'AI Engineer',
          status: 'Ready',
          interviewType: 'Technical',
          difficulty: 'Medium',
          duration: 30,
          totalQuestions: 5,
          resumeId: null,
          questions: [],
          metadata: {
            createdAt: '2026-12-13T12:00:00.000Z',
          },
          createdAt: '2026-12-13T12:00:00.000Z',
        },
      ],
      loading: false,
      refreshInterviews: mockRefreshInterviews,
      startInterview: startInterviewMock,
    });
    mockUseResume.mockReturnValue({
      resumes: [],
      loading: false,
      refreshResumes: mockRefreshResumes,
    });

    render(React.createElement(InterviewPage));

    expect(screen.getByText('Your next opportunity starts here.')).toBeTruthy();
    expect(
      screen.getByText(
        'Every great interview begins with preparation. Take a deep breath, trust what you know, and give it your best.'
      )
    ).toBeTruthy();
    expect(screen.getByText('Find a quiet and comfortable place.')).toBeTruthy();
    expect(screen.getByText('Make sure your microphone, camera, and internet connection are ready.')).toBeTruthy();
    expect(screen.getByText('Take your time and answer confidently.')).toBeTruthy();
    expect(screen.getByText("You've got this. Focus on one question at a time.")).toBeTruthy();
    expect(screen.getByText('30 minutes')).toBeTruthy();

    const startBtn = screen.getByRole('button', { name: /Start My Interview/i });
    fireEvent.click(startBtn);
    expect(startInterviewMock).toHaveBeenCalledWith('interview_ready_1');
  });
});
