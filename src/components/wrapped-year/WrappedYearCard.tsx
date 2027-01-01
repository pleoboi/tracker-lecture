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
    <Link href={WRAPPED_YEAR_PATH} className={`relative block overflow-hidden rounded-2xl bg-[#3B1296] bg-cover bg-[position:100%_0%] px-5 pb-5 pt-4 text-white shadow-md transition-transform active:scale-[0.99] ${className}`} style={{ backgroundImage: "url(/wrapped/4.webp)" }}>
      <span className="flex items-end justify-between gap-3">
        <span className="min-w-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/wrapped/wrapped.webp" alt="Ton Wrapped" className="block h-auto w-[118px] brightness-0 invert" />
          <span className="-ml-0.5 mt-1 block font-serif text-[62px] font-extrabold leading-[0.9] tracking-[-0.06em]">{WRAPPED_YEAR}</span>
        </span>
        <span className="shrink-0 rounded-full bg-[#E9ECEF] px-4 py-2 text-[13px] font-bold text-[#1C1720]">Découvrir</span>
      </span>
    </Link>
  );
}
