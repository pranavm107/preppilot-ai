import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Bell,
  Check,
  CheckCheck,
  CheckCircle2,
  ClipboardCheck,
  FileBarChart2,
  FileUp,
  Inbox,
  Megaphone,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  type AppNotification,
  type NotificationCategory,
  createDemoNotifications,
  formatRelativeTime,
  loadNotifications,
  saveNotifications,
} from '@/services/notificationService';

type NotificationFilter = 'all' | 'unread';

const categoryMeta: Record<
  NotificationCategory,
  { icon: React.ElementType; bgClass: string; iconClass: string }
> = {
  interview_completed: {
    icon: CheckCircle2,
    bgClass: 'bg-emerald-50 border-emerald-100',
    iconClass: 'text-emerald-600',
  },
  report_generated: {
    icon: FileBarChart2,
    bgClass: 'bg-blue-50 border-blue-100',
    iconClass: 'text-blue-600',
  },
  resume_uploaded: {
    icon: FileUp,
    bgClass: 'bg-indigo-50 border-indigo-100',
    iconClass: 'text-indigo-600',
  },
  ai_recommendation: {
    icon: Sparkles,
    bgClass: 'bg-violet-50 border-violet-100',
    iconClass: 'text-violet-600',
  },
  assessment_completed: {
    icon: ClipboardCheck,
    bgClass: 'bg-amber-50 border-amber-100',
    iconClass: 'text-amber-600',
  },
  platform_announcement: {
    icon: Megaphone,
    bgClass: 'bg-slate-100 border-slate-200',
    iconClass: 'text-slate-700',
  },
};

export interface NotificationCenterProps {
  initialNotifications?: AppNotification[];
}

export const NotificationCenter: React.FC<NotificationCenterProps> = ({
  initialNotifications,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [filter, setFilter] = useState<NotificationFilter>('all');
  const [confirmClear, setConfirmClear] = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[]>(
    () => initialNotifications ?? loadNotifications()
  );

  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const navigate = useNavigate();

  const unreadCount = useMemo(
    () => notifications.filter((item) => !item.read).length,
    [notifications]
  );

  const visibleNotifications = useMemo(() => {
    if (filter === 'unread') {
      return notifications.filter((item) => !item.read);
    }
    return notifications;
  }, [notifications, filter]);

  const updateNotifications = (
    updater: (prev: AppNotification[]) => AppNotification[]
  ) => {
    setNotifications((prev) => {
      const next = updater(prev);
      if (!initialNotifications) {
        saveNotifications(next);
      }
      return next;
    });
  };

  useEffect(() => {
    if (!isOpen) {
      setConfirmClear(false);
      return;
    }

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
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const handleMarkAsRead = (id: string) => {
    updateNotifications((prev) =>
      prev.map((item) => (item.id === id ? { ...item, read: true } : item))
    );
  };

  const handleMarkAllAsRead = () => {
    updateNotifications((prev) => prev.map((item) => ({ ...item, read: true })));
  };

  const handleClearAll = () => {
    updateNotifications(() => []);
    setConfirmClear(false);
  };

  const handleRestoreDemo = () => {
    updateNotifications(() => createDemoNotifications());
    setFilter('all');
  };

  const handleItemClick = (item: AppNotification) => {
    if (!item.read) {
      handleMarkAsRead(item.id);
    }
    if (item.actionPath) {
      setIsOpen(false);
      navigate(item.actionPath);
    }
  };

  const hasDemoItems = notifications.some((item) => item.isDemo);

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-label={
          unreadCount > 0
            ? `Notifications (${unreadCount} unread)`
            : 'Notifications'
        }
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        className={`relative p-1.5 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 ${
          isOpen
            ? 'bg-slate-100 text-slate-900'
            : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'
        }`}
      >
        <Bell size={18} />
        {unreadCount > 0 && (
          <span
            data-testid="unread-indicator"
            className="absolute top-1 right-1 flex h-2 w-2"
          >
            <span className="relative inline-flex rounded-full h-2 w-2 bg-blue-600 ring-2 ring-white" />
          </span>
        )}
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            role="dialog"
            aria-label="Notifications"
            initial={{ opacity: 0, y: 6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.98 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            className="fixed inset-x-3 top-15 sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-96 z-50 bg-white rounded-xl border border-slate-200 shadow-xl shadow-slate-900/10 overflow-hidden"
          >
            {/* Header */}
            <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2 bg-white">
              <div className="flex items-center gap-2 min-w-0">
                <h2 className="text-sm font-bold text-slate-900 tracking-tight">
                  Notifications
                </h2>
                {unreadCount > 0 && (
                  <span
                    data-testid="unread-count-badge"
                    className="inline-flex items-center justify-center px-1.5 py-0.5 text-[11px] font-semibold rounded-full bg-blue-50 text-blue-700 border border-blue-100"
                  >
                    {unreadCount} unread
                  </span>
                )}
                {hasDemoItems && (
                  <span
                    title="Sample activity shown while notification API is offline"
                    className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-slate-100 text-slate-500"
                  >
                    Demo
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={handleMarkAllAsRead}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium text-blue-600 hover:bg-blue-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
                  >
                    <CheckCheck size={13} />
                    <span>Mark all read</span>
                  </button>
                )}
                {notifications.length > 0 && !confirmClear && (
                  <button
                    type="button"
                    onClick={() => setConfirmClear(true)}
                    aria-label="Clear notification history"
                    title="Clear notification history"
                    className="p-1.5 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
            </div>

            {/* Clear confirmation bar */}
            {confirmClear && (
              <div
                role="alertdialog"
                aria-label="Confirm clear notifications"
                className="px-4 py-2.5 bg-red-50/80 border-b border-red-100 flex items-center justify-between gap-3"
              >
                <p className="text-xs font-medium text-red-900">
                  Clear all notification history?
                </p>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="px-2.5 py-1 rounded-md text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleClearAll}
                    className="px-2.5 py-1 rounded-md text-xs font-semibold text-white bg-red-600 hover:bg-red-700 transition-colors"
                  >
                    Clear all
                  </button>
                </div>
              </div>
            )}

            {/* Filter Tabs */}
            <div className="px-4 py-2 border-b border-slate-100 bg-slate-50/60 flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setFilter('all')}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors ${
                  filter === 'all'
                    ? 'bg-white text-slate-900 shadow-2xs border border-slate-200/80'
                    : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100/70'
                }`}
              >
                All ({notifications.length})
              </button>
              <button
                type="button"
                onClick={() => setFilter('unread')}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors ${
                  filter === 'unread'
                    ? 'bg-white text-slate-900 shadow-2xs border border-slate-200/80'
                    : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100/70'
                }`}
              >
                Unread ({unreadCount})
              </button>
            </div>

            {/* Notification List */}
            <div className="max-h-[min(24rem,65vh)] overflow-y-auto divide-y divide-slate-100">
              {visibleNotifications.length === 0 ? (
                <div className="px-6 py-10 text-center flex flex-col items-center">
                  <div className="w-10 h-10 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mb-3">
                    <Inbox size={18} />
                  </div>
                  <p className="text-sm font-semibold text-slate-900">
                    {filter === 'unread' && notifications.length > 0
                      ? "You're all caught up"
                      : 'No notifications yet'}
                  </p>
                  <p className="text-xs text-slate-500 mt-1 max-w-[240px] leading-relaxed">
                    {filter === 'unread' && notifications.length > 0
                      ? 'All notifications have been marked as read.'
                      : 'Updates about your interviews, reports, and resumes will appear here.'}
                  </p>
                  {notifications.length === 0 && (
                    <button
                      type="button"
                      onClick={handleRestoreDemo}
                      className="mt-3 text-xs font-semibold text-blue-600 hover:text-blue-700 hover:underline"
                    >
                      Load sample notifications
                    </button>
                  )}
                </div>
              ) : (
                visibleNotifications.map((item) => {
                  const meta = categoryMeta[item.category];
                  const Icon = meta.icon;

                  return (
                    <div
                      key={item.id}
                      className={`group px-4 py-3 flex items-start gap-3 transition-colors ${
                        item.read
                          ? 'bg-white hover:bg-slate-50/80'
                          : 'bg-blue-50/40 hover:bg-blue-50/70'
                      }`}
                    >
                      <div
                        className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 mt-0.5 ${meta.bgClass}`}
                      >
                        <Icon size={15} className={meta.iconClass} />
                      </div>

                      <button
                        type="button"
                        onClick={() => handleItemClick(item)}
                        className="flex-1 min-w-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 rounded-md"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p
                            className={`text-xs sm:text-[13px] truncate ${
                              item.read
                                ? 'font-medium text-slate-700'
                                : 'font-semibold text-slate-900'
                            }`}
                          >
                            {item.title}
                          </p>
                          <span className="text-[11px] text-slate-400 shrink-0 tabular-nums">
                            {formatRelativeTime(item.createdAt)}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5 line-clamp-2 leading-relaxed">
                          {item.description}
                        </p>
                      </button>

                      <div className="shrink-0 flex items-center gap-1 pt-0.5">
                        {!item.read && (
                          <button
                            type="button"
                            onClick={() => handleMarkAsRead(item.id)}
                            aria-label={`Mark "${item.title}" as read`}
                            title="Mark as read"
                            className="p-1 rounded-md text-blue-600 hover:bg-blue-100/80 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
                          >
                            <Check size={13} />
                          </button>
                        )}
                        {!item.read && (
                          <span
                            aria-hidden="true"
                            className="w-1.5 h-1.5 rounded-full bg-blue-600"
                          />
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

