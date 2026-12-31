"use client";

import { useEffect } from "react";

/** Garde le lien du parrain dès l'arrivée : il compte même si on passe par une autre page avant de s'inscrire. */
export default function RememberInvite({ inviter }: { inviter: string }) {
  useEffect(() => {
    try { localStorage.setItem("swena_ref", inviter); } catch { /* stockage bloqué */ }
  }, [inviter]);
  return null;
}
