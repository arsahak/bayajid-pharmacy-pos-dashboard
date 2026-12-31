"use client";

import { useEffect, useState } from "react";
import { useStore } from "@/lib/store";
import { getLiveUser, userSignOut } from "@/app/actions/auth";

/**
 * SessionSync component - Syncs NextAuth session to Zustand store
 * This ensures that user permissions are available throughout the app. A permission the
 * admin changes takes effect within 30 seconds, without signing in again.
 */
export default function SessionSync() {
  const setUser = useStore((state) => state.setUser);
  const clearAuth = useStore((state) => state.clearAuth);
  const setAuthChecked = useStore((state) => state.setAuthChecked);
  const [syncing, setSyncing] = useState(true);

  useEffect(() => {
    let mounted = true;

    const syncSession = async () => {
      try {
        const { user, live, ended } = await getLiveUser();

        if (!mounted) return;

        if (ended) {
          await userSignOut(); // goes to the sign-in page, which forgets the user
        } else if (user && !live && useStore.getState().user?.id === user.id) {
          // Server not reachable: keep the permissions we already know
          setAuthChecked();
        } else if (user) {
          setUser(user);
        } else {
          // No session, clear the store
          clearAuth();
        }
      } catch (error) {
        console.error("Error syncing session:", error);
        // Could not ask the server (network, new version deployed): keep the user
        if (mounted) setAuthChecked();
      } finally {
        if (mounted) setSyncing(false);
      }
    };

    // Sync immediately on mount
    syncSession();

    // Set up interval to check session every 30 seconds
    const interval = setInterval(syncSession, 30000);

    return () => {
      mounted = false;
      clearInterval(interval);
    };
  }, [setUser, clearAuth, setAuthChecked]);

  // Show nothing while syncing to prevent flash
  if (syncing) {
    return null;
  }

  return null; // This component doesn't render anything
}
