import { create } from 'zustand';
import type {
  PlanEntitlements,
  ProvisionAccountResponse,
  SubscriptionDetailsResponse,
  SubscriptionPlanConfig,
  UsageSummary,
  UserProfileRecord,
  UserSubscriptionRecord,
} from '../types/subscription';
import { fetchMySubscription } from '../services/subscriptionService';
import {
  completeUserOnboarding,
  fetchMyProfile,
  updateMyProfile,
} from '../services/profileService';

interface SubscriptionStoreState {
  subscription: UserSubscriptionRecord | null;
  plan: SubscriptionPlanConfig | null;
  entitlements: PlanEntitlements | null;
  usage: UsageSummary | null;
  profile: UserProfileRecord | null;
  isNewUser: boolean;
  isNewSubscription: boolean;
  loading: boolean;
  error: string | null;

  setProvisionResult: (result: ProvisionAccountResponse) => void;
  setSubscriptionDetails: (details: SubscriptionDetailsResponse) => void;
  loadSubscription: (token: string) => Promise<SubscriptionDetailsResponse | null>;
  loadProfile: (token: string) => Promise<UserProfileRecord | null>;
  saveProfile: (token: string, updates: Partial<UserProfileRecord>) => Promise<UserProfileRecord>;
  finishOnboarding: (token: string, finalPayload?: Partial<UserProfileRecord>) => Promise<UserProfileRecord>;
  reset: () => void;
}

export const useSubscriptionStore = create<SubscriptionStoreState>((set) => ({
  subscription: null,
  plan: null,
  entitlements: null,
  usage: null,
  profile: null,
  isNewUser: false,
  isNewSubscription: false,
  loading: false,
  error: null,

  setProvisionResult: (result) =>
    set({
      subscription: result.subscription,
      plan: result.plan,
      entitlements: result.entitlements,
      usage: result.usage,
      profile: result.profile,
      isNewUser: Boolean(result.isNewUser),
      isNewSubscription: Boolean(result.isNewSubscription),
      loading: false,
      error: null,
    }),

  setSubscriptionDetails: (details) =>
    set({
      subscription: details.subscription,
      plan: details.plan,
      entitlements: details.entitlements,
      usage: details.usage,
      loading: false,
      error: null,
    }),

  loadSubscription: async (token) => {
    set({ loading: true, error: null });
    try {
      const details = await fetchMySubscription(token);
      set({
        subscription: details.subscription,
        plan: details.plan,
        entitlements: details.entitlements,
        usage: details.usage,
        loading: false,
      });
      return details;
    } catch (err: any) {
      set({
        loading: false,
        error: err?.message || 'Failed to load subscription',
      });
      return null;
    }
  },

  loadProfile: async (token) => {
    try {
      const profile = await fetchMyProfile(token);
      set({ profile });
      return profile;
    } catch {
      return null;
    }
  },

  saveProfile: async (token, updates) => {
    const profile = await updateMyProfile(token, updates);
    set({ profile });
    return profile;
  },

  finishOnboarding: async (token, finalPayload) => {
    const profile = await completeUserOnboarding(token, finalPayload);
    set({ profile, isNewUser: false, isNewSubscription: false });
    return profile;
  },

  reset: () =>
    set({
      subscription: null,
      plan: null,
      entitlements: null,
      usage: null,
      profile: null,
      isNewUser: false,
      isNewSubscription: false,
      loading: false,
      error: null,
    }),
}));

