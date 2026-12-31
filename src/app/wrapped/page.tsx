"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import WrappedYearStory, { WrappedYearNotice } from "../../components/wrapped-year/WrappedYearStory";
import { useAuth } from "../../lib/auth-context";
import { isAdminUser } from "../../lib/admins";
import { isMangaPath } from "../../lib/manga";
import { fetchWrappedYear } from "../../lib/wrappedYear.client";
import { WRAPPED_YEAR, WRAPPED_YEAR_HOUR, wrappedYearOpen, wrappedYearOpensAt, wrappedYearSeenKey, type WrappedYearData } from "../../lib/wrappedYear";

type State = "loading" | "early" | "empty" | "error" | WrappedYearData;

/** Le Wrapped de l'année : fermé jusqu'au 1er janvier 9 h (heure du téléphone), sauf pour les admins. */
export default function WrappedYearPage() {
  const router = useRouter();
  const { user } = useAuth();
  const [state, setState] = useState<State>("loading");
  const [mounted, setMounted] = useState(false);
  const userId = user?.id;
  const admin = isAdminUser(user);

  useEffect(() => { setMounted(true); }, []); // eslint-disable-line react-hooks/set-state-in-effect

  useEffect(() => {
    if (!userId) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const load = async () => {
      try {
        const data = await fetchWrappedYear();
        if (!alive) return;
        setState(data ?? "empty");
        if (data && wrappedYearOpen()) localStorage.setItem(wrappedYearSeenKey(userId), "1");
      } catch {
        if (alive) setState("error");
      }
    };
    if (admin || wrappedYearOpen()) void load();
    else {
      // S'ouvre tout seul à 9 h si la page est restée affichée
      const wait = wrappedYearOpensAt().getTime() - Date.now();
      timer = setTimeout(() => { if (alive) setState("early"); }, 0);
      if (wait < 86_400_000) {
        const at = setTimeout(() => { if (alive) { setState("loading"); void load(); } }, wait + 300);
        return () => { alive = false; clearTimeout(timer); clearTimeout(at); };
      }
    }
    return () => { alive = false; clearTimeout(timer); };
  }, [userId, admin]);

  const close = useCallback(() => {
    const last = /swena_last_manga=([^;]+)/.exec(document.cookie)?.[1];
    router.replace(last && isMangaPath(last) ? last : "/accueil");
  }, [router]);

  if (!mounted) return null;
  if (state === "loading") return <WrappedYearNotice title={String(WRAPPED_YEAR)} text="Préparation de ton Wrapped" progress={0} />;
  if (state === "early") return <WrappedYearNotice title={String(WRAPPED_YEAR)} text={`Ton Wrapped arrive le 1er janvier à ${WRAPPED_YEAR_HOUR} h. Encore un peu de patience !`} onClose={close} />;
  if (state === "empty") return <WrappedYearNotice title={String(WRAPPED_YEAR)} text="Tu n'as pas encore noté de lecture cette année. Rendez-vous l'an prochain !" onClose={close} />;
  if (state === "error") return <WrappedYearNotice title="Oups" text="Ton Wrapped n'a pas pu se charger. Vérifie ta connexion, puis réessaie." onClose={close} />;
  return <WrappedYearStory data={state} onClose={close} />;
}
