// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter } from 'react-router-dom';
import { NotificationCenter } from '@/components/dashboard/NotificationCenter';
import { HelpCenter } from '@/components/dashboard/HelpCenter';
import { ProUpgradeCard } from '@/components/dashboard/ProUpgradeCard';
import { createDemoNotifications } from '@/services/notificationService';

const mockNavigate = vi.fn();

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

describe('NotificationCenter', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
  });

  it('opens on click, shows unread count, and closes on Escape or outside click', async () => {
    const items = createDemoNotifications();
    render(
      <MemoryRouter>
        <div>
          <div data-testid="outside">Outside</div>
          <NotificationCenter initialNotifications={items} />
        </div>
      </MemoryRouter>
    );

    const trigger = screen.getByRole('button', { name: /notifications/i });
    expect(screen.getByTestId('unread-indicator')).toBeInTheDocument();

    fireEvent.click(trigger);
    expect(screen.getByRole('dialog', { name: 'Notifications' })).toBeInTheDocument();
    expect(screen.getByTestId('unread-count-badge')).toHaveTextContent('3 unread');

    // Escape closes and returns focus
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Notifications' })).not.toBeInTheDocument();
    });

    // Reopen and close via outside click
    fireEvent.click(trigger);
    expect(screen.getByRole('dialog', { name: 'Notifications' })).toBeInTheDocument();
    fireEvent.mouseDown(screen.getByTestId('outside'));
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Notifications' })).not.toBeInTheDocument();
    });
  });

  it('filters unread items, marks individual and all as read', () => {
    const items = createDemoNotifications();
    render(
      <MemoryRouter>
        <NotificationCenter initialNotifications={items} />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: /notifications/i }));

    // Filter to Unread
    fireEvent.click(screen.getByRole('button', { name: /Unread \(3\)/i }));
    expect(screen.getByText('Interview report generated')).toBeInTheDocument();
    expect(screen.queryByText('Resume successfully uploaded')).not.toBeInTheDocument();

    // Mark individual item as read
    fireEvent.click(
      screen.getByRole('button', { name: 'Mark "Interview report generated" as read' })
    );
    expect(screen.getByTestId('unread-count-badge')).toHaveTextContent('2 unread');

    // Mark all as read
    fireEvent.click(screen.getByRole('button', { name: /mark all read/i }));
    expect(screen.queryByTestId('unread-indicator')).not.toBeInTheDocument();
    expect(screen.getByText("You're all caught up")).toBeInTheDocument();
  });

  it('requires confirmation before clearing notifications and shows empty state', () => {
    const items = createDemoNotifications();
    render(
      <MemoryRouter>
        <NotificationCenter initialNotifications={items} />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: /notifications/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Clear notification history' }));

    // Confirmation bar appears
    expect(screen.getByRole('alertdialog', { name: 'Confirm clear notifications' })).toBeInTheDocument();

    // Cancel keeps notifications
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(screen.getByText('Interview report generated')).toBeInTheDocument();

    // Confirm clears notifications and displays empty state
    fireEvent.click(screen.getByRole('button', { name: 'Clear notification history' }));
    fireEvent.click(screen.getByRole('button', { name: 'Clear all' }));
    expect(screen.getByText('No notifications yet')).toBeInTheDocument();
  });
});

describe('HelpCenter', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('opens on click, filters articles with search, opens article detail, and closes on Escape', async () => {
    render(
      <MemoryRouter>
        <HelpCenter />
      </MemoryRouter>
    );

    const trigger = screen.getByRole('button', { name: /help & support/i });
    fireEvent.click(trigger);

    expect(screen.getByRole('dialog', { name: 'Help and Support Center' })).toBeInTheDocument();
    expect(screen.getByText('How can we help?')).toBeInTheDocument();
    expect(screen.getByText(/Need more help\?/i)).toBeInTheDocument();
    expect(screen.getByText('Contact our support team.')).toHaveAttribute('href', '/contact');

    // Search articles
    const searchInput = screen.getByLabelText('Search help articles');
    fireEvent.change(searchInput, { target: { value: 'microphone' } });
    expect(screen.getByText('Troubleshooting microphone and webcam')).toBeInTheDocument();
    expect(screen.queryByText('Getting Started')).not.toBeInTheDocument();

    // Open article detail
    fireEvent.click(screen.getByText('Troubleshooting microphone and webcam'));
    expect(screen.getByRole('button', { name: /back to topics/i })).toBeInTheDocument();

    // Escape from detail returns to list, second Escape closes popover
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('button', { name: /back to topics/i })).not.toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Help and Support Center' })).not.toBeInTheDocument();
    });
  });
});

describe('ProUpgradeCard', () => {
  afterEach(() => {
    cleanup();
  });

  it('renders compact branding, actions, and links to /upgrade and /pricing', () => {
    const onNavigate = vi.fn();
    render(
      <MemoryRouter>
        <ProUpgradeCard onNavigate={onNavigate} />
      </MemoryRouter>
    );

    expect(screen.getByText('PrepPilot Free')).toBeInTheDocument();
    expect(screen.getByText('Unlock PrepPilot Pro')).toBeInTheDocument();
    expect(screen.getByText('Unlimited practice and advanced AI insights.')).toBeInTheDocument();

    const exploreProLink = screen.getByRole('link', { name: /explore pro/i });
    expect(exploreProLink).toHaveAttribute('href', '/upgrade');
    fireEvent.click(exploreProLink);
    expect(onNavigate).toHaveBeenCalledTimes(1);

    const viewPlansLink = screen.getByRole('link', { name: /view plans/i });
    expect(viewPlansLink).toHaveAttribute('href', '/pricing');
  });
});

