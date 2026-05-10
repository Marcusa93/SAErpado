import { useQueryClient } from "@tanstack/react-query";
import type { Session, User } from "@supabase/supabase-js";
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode
} from "react";

import { getSupabaseSession, supabaseClient } from "@/services/api/client";

export interface AuthIdentity {
  fullName: string;
  email: string;
  role: string;
}

interface SignInWithPasswordInput {
  email: string;
  password: string;
}

interface AuthContextValue {
  user: User | null;
  session: Session | null;
  loading: boolean;
  isAuthenticated: boolean;
  identity: AuthIdentity;
  dataMode: "demo" | "live";
  signInWithPassword: (input: SignInWithPasswordInput) => Promise<void>;
  signOut: () => Promise<void>;
}

const demoIdentity: AuthIdentity = {
  fullName: "Modo demo",
  email: "Sin sesión autenticada",
  role: "Exploración local"
};

const AuthContext = createContext<AuthContextValue | null>(null);

function inferIdentity(user: User | null): AuthIdentity {
  if (!user) {
    return demoIdentity;
  }

  const metadata = user.user_metadata ?? {};
  const email = user.email ?? "sin-email";
  const fallbackName = email.includes("@") ? email.split("@")[0] : "Usuario";

  return {
    fullName:
      typeof metadata.full_name === "string" && metadata.full_name.trim()
        ? metadata.full_name
        : typeof metadata.name === "string" && metadata.name.trim()
          ? metadata.name
          : fallbackName,
    email,
    role:
      typeof metadata.role === "string" && metadata.role.trim()
        ? metadata.role
        : "Cuenta conectada"
  };
}

interface AuthProviderProps {
  children: ReactNode;
}

export function AuthProvider({ children }: AuthProviderProps) {
  const queryClient = useQueryClient();
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;

    async function bootstrapSession() {
      const activeSession = await getSupabaseSession();

      if (!isMounted) {
        return;
      }

      setSession(activeSession);
      setLoading(false);
    }

    void bootstrapSession();

    if (!supabaseClient) {
      return () => {
        isMounted = false;
      };
    }

    const {
      data: { subscription }
    } = supabaseClient.auth.onAuthStateChange((_event, nextSession) => {
      if (!isMounted) {
        return;
      }

      setSession(nextSession);
      setLoading(false);
      void queryClient.invalidateQueries();
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, [queryClient]);

  const value = useMemo<AuthContextValue>(() => {
    const user = session?.user ?? null;
    const isAuthenticated = Boolean(user);

    return {
      user,
      session,
      loading,
      isAuthenticated,
      identity: inferIdentity(user),
      dataMode: isAuthenticated ? "live" : "demo",
      async signInWithPassword({ email, password }) {
        if (!supabaseClient) {
          throw new Error("Supabase no está configurado en este entorno.");
        }

        const { error } = await supabaseClient.auth.signInWithPassword({
          email,
          password
        });

        if (error) {
          throw error;
        }
      },
      async signOut() {
        if (!supabaseClient) {
          return;
        }

        const { error } = await supabaseClient.auth.signOut();

        if (error) {
          throw error;
        }
      }
    };
  }, [loading, session]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth debe usarse dentro de AuthProvider");
  }

  return context;
}
