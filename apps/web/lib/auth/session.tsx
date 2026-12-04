"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { api, ApiError, type Me } from "@/lib/api";

type SessionState =
  | { status: "loading"; me: null }
  | { status: "authenticated"; me: Me }
  | { status: "unauthenticated"; me: null };

type SessionValue = SessionState & {
  refresh: () => Promise<void>;
  logout: () => Promise<void>;
  /** Replace the session data after a profile update. */
  setMe: (me: Me) => void;
};

const SessionContext = createContext<SessionValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SessionState>({ status: "loading", me: null });

  const refresh = useCallback(async () => {
    try {
      const me = await api<Me>("/auth/me");
      setState({ status: "authenticated", me });
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setState({ status: "unauthenticated", me: null });
      } else {
        throw err;
      }
    }
  }, []);

  const logout = useCallback(async () => {
    await api("/auth/logout", { method: "POST" }).catch(() => undefined);
    setState({ status: "unauthenticated", me: null });
  }, []);

  useEffect(() => {
    // Initial load: fetch the session once on mount.
    let cancelled = false;
    api<Me>("/auth/me")
      .then((me) => !cancelled && setState({ status: "authenticated", me }))
      .catch(() => !cancelled && setState({ status: "unauthenticated", me: null }));
    return () => {
      cancelled = true;
    };
  }, []);

  const setMe = useCallback((me: Me) => setState({ status: "authenticated", me }), []);

  return (
    <SessionContext.Provider value={{ ...state, refresh, logout, setMe }}>
      {children}
    </SessionContext.Provider>
  );
}

export function useSession(): SessionValue {
  const value = useContext(SessionContext);
  if (!value) throw new Error("useSession must be used inside <SessionProvider>");
  return value;
}
