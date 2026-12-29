"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { supabase } from "./supabase";
import { isAuthRetryableFetchError, type User } from "@supabase/supabase-js";

interface AuthCtx {
  user: User | null;
  loading: boolean;
}

const AuthContext = createContext<AuthCtx>({ user: null, loading: true });

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase.auth.getUser().then(async ({ data: { user }, error }) => {
      // Réseau coupé au démarrage : on garde la session du téléphone au lieu d'afficher l'app déconnectée
      if (!user && isAuthRetryableFetchError(error)) user = (await supabase.auth.getSession()).data.session?.user ?? null;
      setUser(user);
      setLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      setUser(session?.user ?? null);
      // Safari efface au bout de 7 jours un cookie écrit par la page : le serveur le repose avec une durée longue
      if (event === "TOKEN_REFRESHED") setTimeout(() => { fetch("/api/session", { cache: "no-store" }).catch(() => {}); }, 0);
    });

    return () => subscription.unsubscribe();
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
