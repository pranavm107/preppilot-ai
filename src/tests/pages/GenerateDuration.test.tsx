// @vitest-environment jsdom
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import Generate from '../../pages/Generate';
import * as clerk from '@clerk/clerk-react';

vi.mock('@clerk/clerk-react', () => ({
  useUser: vi.fn(),
  useAuth: vi.fn(),
}));

const mockNavigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock('../../hooks/useInterview', () => ({
  useInterview: () => ({
    createInterview: vi.fn(),
    loading: false,
  }),
}));

vi.mock('../../hooks/useResume', () => ({
  useResume: () => ({
    resumes: [],
    loading: false,
  }),
}));

vi.mock('../../hooks/useSettings', () => ({
  useSettings: () => ({
    settings: null,
  }),
}));

describe('Generate Page — Interview Duration Selector (Phase 2)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(clerk.useUser).mockReturnValue({
      isLoaded: true,
      user: { id: 'user-123' },
    } as any);
    vi.mocked(clerk.useAuth).mockReturnValue({
      getToken: vi.fn().mockResolvedValue('fake-token'),
    } as any);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('defaults to Standard Interview (30 min) and displays all three duration options', () => {
    render(
      <MemoryRouter>
        <Generate />
      </MemoryRouter>
    );

    const quick = screen.getByRole('radio', { name: /Quick Screening/i });
    const standard = screen.getByRole('radio', { name: /Standard Interview/i });
    const advanced = screen.getByRole('radio', { name: /Advanced Technical/i });

    expect(quick).toHaveAttribute('aria-checked', 'false');
    expect(standard).toHaveAttribute('aria-checked', 'true');
    expect(advanced).toHaveAttribute('aria-checked', 'false');
  });

  it('updates selected tier/duration and sends them in POST /api/interviews/generate', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ id: 'interview-123', interview: {} }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ id: 'session-456' }),
      });
    globalThis.fetch = fetchMock as any;

    render(
      <MemoryRouter>
        <Generate />
      </MemoryRouter>
    );

    // Select 45-minute Advanced Technical
    const advanced = screen.getByRole('radio', { name: /Advanced Technical/i });
    fireEvent.click(advanced);
    expect(advanced).toHaveAttribute('aria-checked', 'true');

    // Fill required role & company
    fireEvent.change(screen.getByPlaceholderText(/e\.g\. Google/i), {
      target: { value: 'Stripe' },
    });
    fireEvent.change(screen.getByPlaceholderText(/e\.g\. Frontend Engineer/i), {
      target: { value: 'Backend Engineer' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Generate Interview/i }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalled();
    });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toContain('/api/interviews/generate');
    const body = JSON.parse(init.body);
    expect(body.durationMinutes).toBe(45);
    expect(body.interviewTier).toBe('ADVANCED_TECHNICAL');
  });
});
