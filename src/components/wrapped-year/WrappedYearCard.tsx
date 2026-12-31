"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "../../lib/auth-context";
import { isAdminUser } from "../../lib/admins";
import { WRAPPED_YEAR, WRAPPED_YEAR_PATH, wrappedYearOpen, wrappedYearSeason } from "../../lib/wrappedYear";

/** Entrée du Wrapped de l'année, tout le mois de janvier (dès maintenant pour les admins, afin de le relire). */
export default function WrappedYearCard({ className = "" }: { className?: string }) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const admin = isAdminUser(user);

  useEffect(() => {
    const check = () => setOpen((wrappedYearSeason() && wrappedYearOpen()) || (admin && !wrappedYearOpen()));
    check();
    // L'app reste souvent ouverte en arrière-plan : la carte apparaît au retour
    document.addEventListener("visibilitychange", check);
    return () => document.removeEventListener("visibilitychange", check);
  }, [admin]);

  if (!open) return null;
  return (
    <Link href={WRAPPED_YEAR_PATH} className={`relative block overflow-hidden rounded-2xl bg-[#5A1DCA] p-5 text-white shadow-md transition-transform active:scale-[0.99] ${className}`}>
      <span aria-hidden className="absolute inset-0 bg-cover bg-center" style={{ backgroundImage: "linear-gradient(90deg, rgba(34,10,92,.72), rgba(34,10,92,.25)), url(/wrapped/4.webp)" }} />
      <span className="relative flex items-center gap-4">
        <span className="min-w-0 flex-1">
          <span className="block font-serif text-[20px] font-black leading-tight">Ton Wrapped {WRAPPED_YEAR}</span>
          <span className="mt-0.5 block text-[13px] font-medium text-white/85">Ton année de lecture est prête</span>
        </span>
        <span className="shrink-0 rounded-full bg-[#E9ECEF] px-4 py-2 text-[13px] font-bold text-[#1C1720]">Découvrir</span>
      </span>
    </Link>
  );
}
