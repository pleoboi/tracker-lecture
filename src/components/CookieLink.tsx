"use client";

import { openCookieSettings } from "../lib/cookieConsent";

/** Lien « Gérer mes cookies » (rouvre le bandeau de consentement). */
export default function CookieLink({ className = "" }: { className?: string }) {
  return (
    <button type="button" onClick={openCookieSettings} className={className}>
      Gérer mes cookies
    </button>
  );
}
