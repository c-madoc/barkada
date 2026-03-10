import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { supabase, resolveLocalUrl } from "@/lib/supabase";
import {
  registerForPushNotifications,
  savePushToken,
  removePushToken,
} from "@/lib/push-notifications";
import type { Session, User } from "@supabase/supabase-js";

export type Profile = {
  first_name: string | null;
  last_name: string | null;
  avatar_url: string | null;
  role: string;
  onboarding_completed_at: string | null;
  status: string;
  suspended_reason: string | null;
};

type AuthContextType = {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextType>({
  session: null,
  user: null,
  profile: null,
  loading: true,
  refreshProfile: async () => {},
  signOut: async () => {},
});

export function useAuth() {
  return useContext(AuthContext);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const pushTokenRef = useRef<string | null>(null);

  async function registerPush(userId: string) {
    const token = await registerForPushNotifications();
    if (token) {
      await savePushToken(userId, token);
      pushTokenRef.current = token;
    }
  }

  async function fetchProfile(userId: string) {
    const { data, error } = await supabase
      .from("profiles")
      .select("first_name, last_name, avatar_url, role, onboarding_completed_at, status, suspended_reason")
      .eq("id", userId)
      .single();
    if (error) {
      console.warn("Failed to fetch profile:", error.message);
    }
    if (data?.avatar_url) {
      data.avatar_url = resolveLocalUrl(data.avatar_url);
    }
    setProfile(data);
  }

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      if (session?.user) {
        fetchProfile(session.user.id).then(() => setLoading(false));
        registerPush(session.user.id);
      } else {
        setLoading(false);
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      if (session?.user) {
        fetchProfile(session.user.id);
        registerPush(session.user.id);
      } else {
        setProfile(null);
        // Push token cleanup is handled by signOut() before the session
        // is invalidated. No need to attempt it here — RLS would block
        // the delete since auth.uid() is already null.
        pushTokenRef.current = null;
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  // Real-time profile subscription — keeps name, avatar, role in sync
  // when changed from web or another device
  useEffect(() => {
    const userId = session?.user?.id;
    if (!userId) return;

    const channel = supabase
      .channel(`profile:${userId}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "profiles",
          filter: `id=eq.${userId}`,
        },
        (payload) => {
          const updated = payload.new as Record<string, unknown>;
          // Merge only fields actually present in the payload.
          // Without REPLICA IDENTITY FULL, UPDATE events only include
          // changed columns — missing fields would be undefined, and
          // fallback defaults (e.g. role → "user") would overwrite
          // the real values, corrupting profile state.
          setProfile((prev) => {
            if (!prev) return prev;
            const next = { ...prev };
            if ("first_name" in updated) next.first_name = (updated.first_name as string) ?? null;
            if ("last_name" in updated) next.last_name = (updated.last_name as string) ?? null;
            if ("avatar_url" in updated) next.avatar_url = updated.avatar_url ? resolveLocalUrl(updated.avatar_url as string) : null;
            if ("role" in updated) next.role = (updated.role as string) ?? "user";
            if ("onboarding_completed_at" in updated) next.onboarding_completed_at = (updated.onboarding_completed_at as string) ?? null;
            if ("status" in updated) next.status = (updated.status as string) ?? "active";
            if ("suspended_reason" in updated) next.suspended_reason = (updated.suspended_reason as string) ?? null;
            return next;
          });
        }
      )
      .subscribe((status, err) => {
        if (err) {
          console.warn("Profile realtime subscription error:", err.message);
        }
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, [session?.user?.id]);

  const refreshProfile = async () => {
    if (session?.user) {
      await fetchProfile(session.user.id);
    }
  };

  const signOut = async () => {
    // Remove push token BEFORE signing out, while the session is still
    // valid and RLS allows the delete.
    if (pushTokenRef.current) {
      await removePushToken(pushTokenRef.current);
      pushTokenRef.current = null;
    }
    await supabase.auth.signOut({ scope: 'local' });
  };

  return (
    <AuthContext.Provider
      value={{ session, user: session?.user ?? null, profile, loading, refreshProfile, signOut }}
    >
      {children}
    </AuthContext.Provider>
  );
}
