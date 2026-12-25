export type NotificationCategory =
  | 'interview_completed'
  | 'report_generated'
  | 'resume_uploaded'
  | 'ai_recommendation'
  | 'assessment_completed'
  | 'platform_announcement';

export interface AppNotification {
  id: string;
  category: NotificationCategory;
  title: string;
  description: string;
  createdAt: string;
  read: boolean;
  actionPath?: string;
  isDemo: boolean;
}

const STORAGE_KEY = 'preppilot_demo_notifications_v1';

/**
 * Demo notifications used when no backend notification API is configured.
 * Clearly tagged with `isDemo: true` to distinguish from live server events.
 */
export function createDemoNotifications(now = Date.now()): AppNotification[] {
  return [
    {
      id: 'demo-notif-1',
      category: 'report_generated',
      title: 'Interview report generated',
      description: 'Your AI evaluation and competency breakdown for Frontend Engineer are ready to review.',
      createdAt: new Date(now - 12 * 60 * 1000).toISOString(),
      read: false,
      actionPath: '/history',
      isDemo: true,
    },
    {
      id: 'demo-notif-2',
      category: 'ai_recommendation',
      title: 'AI interview recommendation available',
      description: 'Based on your recent sessions, practice System Design & API Scalability next.',
      createdAt: new Date(now - 2 * 60 * 60 * 1000).toISOString(),
      read: false,
      actionPath: '/generate/suggested',
      isDemo: true,
    },
    {
      id: 'demo-notif-3',
      category: 'interview_completed',
      title: 'Interview completed',
      description: 'You completed a 25-minute Behavioral & Leadership mock interview.',
      createdAt: new Date(now - 5 * 60 * 60 * 1000).toISOString(),
      read: false,
      actionPath: '/history',
      isDemo: true,
    },
    {
      id: 'demo-notif-4',
      category: 'resume_uploaded',
      title: 'Resume successfully uploaded',
      description: 'Your resume was parsed and indexed for tailored interview questions.',
      createdAt: new Date(now - 26 * 60 * 60 * 1000).toISOString(),
      read: true,
      actionPath: '/resume',
      isDemo: true,
    },
    {
      id: 'demo-notif-5',
      category: 'assessment_completed',
      title: 'Assessment completed',
      description: 'Data Structures & Algorithms practice assessment scored and saved to analytics.',
      createdAt: new Date(now - 3 * 24 * 60 * 60 * 1000).toISOString(),
      read: true,
      actionPath: '/preparation/history',
      isDemo: true,
    },
    {
      id: 'demo-notif-6',
      category: 'platform_announcement',
      title: 'New: Coding Workspace & Replay tools',
      description: 'Review your interview timeline and practice live coding challenges in one place.',
      createdAt: new Date(now - 6 * 24 * 60 * 60 * 1000).toISOString(),
      read: true,
      actionPath: '/coding',
      isDemo: true,
    },
  ];
}

export function loadNotifications(): AppNotification[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return createDemoNotifications();
    }
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === null) {
      const initial = createDemoNotifications();
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
      return initial;
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed;
    }
  } catch {
    // Fallback to fresh demo notifications if storage is unavailable or corrupted
  }
  return createDemoNotifications();
}

export function saveNotifications(notifications: AppNotification[]): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(notifications));
    }
  } catch {
    // Ignore storage quota or privacy mode errors
  }
}

export function formatRelativeTime(isoDate: string, now = Date.now()): string {
  const timestamp = new Date(isoDate).getTime();
  if (Number.isNaN(timestamp)) return 'Recently';

  const diffSeconds = Math.max(0, Math.floor((now - timestamp) / 1000));
  if (diffSeconds < 60) return 'Just now';

  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes}m ago`;

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d ago`;

  const diffWeeks = Math.floor(diffDays / 7);
  return `${diffWeeks}w ago`;
}

