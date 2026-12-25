import React, { useEffect, useRef, useState } from 'react';
import { useAuth, useUser } from '@clerk/clerk-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { signInWithCustomToken, signOut } from 'firebase/auth';
import { auth } from '../config/firebase.config';
import { API_BASE_URL } from '../config/api';
import { syncUser } from '../services/userService';
import { provisionUserAccount } from '../services/subscriptionService';
import { useSubscriptionStore } from '../stores/subscriptionStore';

interface AuthHandlerProps {
  children: React.ReactNode;
}

const AuthHandler: React.FC<AuthHandlerProps> = ({ children }) => {
  const { isLoaded, isSignedIn, user } = useUser();
  const { getToken } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [isProcessing, setIsProcessing] = useState(false);
  const hasCheckedRef = useRef<string | null>(null);
  const setProvisionResult = useSubscriptionStore((s) => s.setProvisionResult);
  const resetSubscription = useSubscriptionStore((s) => s.reset);

  useEffect(() => {
    if (isLoaded && !isSignedIn) {
      if (auth.currentUser) {
        signOut(auth).catch((err) => {
          console.warn('Error signing out of Firebase Auth:', err);
        });
      }
      hasCheckedRef.current = null;
      resetSubscription();
      return;
    }

    const handleSync = async () => {
      if (!isLoaded || !isSignedIn || !user) return;
      if (hasCheckedRef.current === user.id) return;

      setIsProcessing(true);
      try {
        hasCheckedRef.current = user.id;

        const clerkToken = await getToken();

        // Bridge Clerk identity to Firebase Auth so strict Firestore security rules can verify request.auth.uid
        if (clerkToken && auth.currentUser?.uid !== user.id) {
          try {
            const res = await fetch(`${API_BASE_URL}/api/auth/firebase-token`, {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${clerkToken}`,
              },
            });
            if (res.ok) {
              const data = (await res.json()) as { token?: string };
              if (data.token) {
                await signInWithCustomToken(auth, data.token);
              }
            }
          } catch (firebaseAuthError) {
            console.warn('Firebase custom token sign-in skipped:', firebaseAuthError);
          }
        }

        // Provision account & Free subscription authoritatively on the backend
        if (clerkToken) {
          try {
            const clerkName =
              user.fullName ||
              `${user.firstName || ''} ${user.lastName || ''}`.trim();
            const clerkEmail = user.primaryEmailAddress?.emailAddress || '';
            const clerkImage = user.imageUrl || '';

            const provision = await Promise.race([
              provisionUserAccount(clerkToken, {
                email: clerkEmail,
                fullName: clerkName,
                avatarUrl: clerkImage,
              }),
              new Promise<null>((resolve) => setTimeout(() => resolve(null), 4000)),
            ]);

            if (provision) {
              setProvisionResult(provision);

              const currentPath = location.pathname;
              const isOnboardingRoute =
                currentPath.startsWith('/welcome') ||
                currentPath.startsWith('/onboarding');

              if (!isOnboardingRoute && !provision.profile.isOnboarded) {
                if (provision.isNewUser || !provision.profile.welcomeSeen) {
                  navigate('/welcome', { replace: true });
                } else if (currentPath === '/dashboard') {
                  navigate('/onboarding', { replace: true });
                }
              }
            }
          } catch (provisionError) {
            console.warn('Backend account provisioning skipped:', provisionError);
          }
        }

        await Promise.race([
          syncUser(user),
          new Promise((resolve) => setTimeout(resolve, 2000)),
        ]);
      } catch (error) {
        console.error('Error syncing user to Firestore:', error);
        hasCheckedRef.current = null;
      } finally {
        setIsProcessing(false);
      }
    };

    handleSync();
  }, [
    isLoaded,
    isSignedIn,
    user,
    getToken,
    location.pathname,
    navigate,
    setProvisionResult,
    resetSubscription,
  ]);

  if (!isLoaded || isProcessing) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-slate-50">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
          <p className="text-slate-600 font-medium">Authenticating workspace...</p>
        </div>
      </div>
    );
  }

  return <>{children}</>;
};

export default AuthHandler;
