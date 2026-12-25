import { create } from 'zustand';
import { API_BASE_URL } from '../config/api';

export interface DashboardData {
  dashboardState: string;
  metadata: {
    resumeUploaded: boolean;
    resumeAnalysed: boolean;
    careerGenerated: boolean;
    completedInterviews: number;
    draftInterviews: number;
    activeInterview: boolean;
    latestInterviewId?: string;
    latestDraftInterviewId?: string;
    latestCompletedReportId?: string;
    onboardingProgress: {
      totalSteps: number;
      completedCount: number;
      isCompleted: boolean;
      completedSteps: string[];
      nextStep: string | null;
      steps: {
        id: string;
        completed: boolean;
        enabled: boolean;
      }[];
    };
    
    activeResume?: {
      id: string;
      filename: string;
      uploadedAt: string;
      size: number;
      hasAnalysis: boolean;
      atsScore?: number;
    };
    recentInterviews: any[];
    stats: {
      totalResumes: number;
      completedInterviews: number;
      scoredInterviewsCount?: number;
      averageScore: number;
      scoreTrend: number;
      currentStreak: number;
      averageDuration: number;
    };
    achievements: {
      id: string;
      title: string;
      unlocked: boolean;
      progress?: number;
      max?: number;
    }[];
    performanceData: { 
      name: string; 
      date: string;
      score: number;
      interviewId: string;
      role: string;
      company: string;
    }[];
    recommendations: string[];
  }
}

interface AppState {
  dashboardData: DashboardData | null;
  loading: boolean;
  error: string | null;
  fetchDashboardData: (userId: string, token?: string | null) => Promise<void>;
}

export const useAppStore = create<AppState>((set) => ({
  dashboardData: null,
  loading: false,
  error: null,
  
  fetchDashboardData: async (userId: string, token?: string | null) => {
    set({ loading: true, error: null });
    try {
      const headers: Record<string, string> = {};
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
      const endpoint = token
        ? `${API_BASE_URL}/api/dashboard/summary`
        : `${API_BASE_URL}/api/dashboard/${encodeURIComponent(userId)}`;

      const res = await fetch(endpoint, { headers });
      if (!res.ok) {
        throw new Error('Failed to load dashboard data');
      }
      const data = await res.json();
      set({ dashboardData: data, loading: false, error: null });
    } catch (err: any) {
      console.error('Error fetching dashboard state:', err);
      set({
        error: err?.message || 'Failed to load dashboard data',
        loading: false,
      });
    }
  }
}));
