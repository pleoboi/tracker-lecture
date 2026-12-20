import type { Metadata, Viewport } from "next";
import { Dela_Gothic_One, Fraunces, Inter } from "next/font/google";
import localFont from "next/font/local";
import "./globals.css";
import AppShell from "../components/AppShell";
import { AuthProvider } from "../lib/auth-context";
import GlobalBadgeChecker from "../components/GlobalBadgeChecker";
import PushPermissionPrompt from "../components/PushPermissionPrompt";
import ServiceWorkerRegistrar from "../components/ServiceWorkerRegistrar";
import CookieBanner from "../components/CookieBanner";
import Splash from "../components/Splash";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const fraunces = Fraunces({
  subsets: ["latin"],
  variable: "--font-fraunces",
  display: "swap",
  axes: ["opsz", "SOFT"],
});

// Police du site : Poppins, hébergée chez nous (WOFF2, caractères latins seulement).
// Pas de fichier Black : les textes en 900 prennent l'ExtraBold, plus lisible.
// (next/font exige des valeurs écrites en toutes lettres : les deux listes ne peuvent pas être partagées)
const poppins = localFont({
  variable: "--font-poppins",
  display: "swap",
  src: [
    { path: "../fonts/poppins/Poppins-Light.woff2", weight: "300", style: "normal" },
    { path: "../fonts/poppins/Poppins-LightItalic.woff2", weight: "300", style: "italic" },
    { path: "../fonts/poppins/Poppins-Regular.woff2", weight: "400", style: "normal" },
    { path: "../fonts/poppins/Poppins-Italic.woff2", weight: "400", style: "italic" },
    { path: "../fonts/poppins/Poppins-Medium.woff2", weight: "500", style: "normal" },
    { path: "../fonts/poppins/Poppins-MediumItalic.woff2", weight: "500", style: "italic" },
    { path: "../fonts/poppins/Poppins-SemiBold.woff2", weight: "600", style: "normal" },
    { path: "../fonts/poppins/Poppins-SemiBoldItalic.woff2", weight: "600", style: "italic" },
    { path: "../fonts/poppins/Poppins-Bold.woff2", weight: "700", style: "normal" },
    { path: "../fonts/poppins/Poppins-BoldItalic.woff2", weight: "700", style: "italic" },
    { path: "../fonts/poppins/Poppins-ExtraBold.woff2", weight: "800", style: "normal" },
    { path: "../fonts/poppins/Poppins-ExtraBoldItalic.woff2", weight: "800", style: "italic" },
  ],
});

// Les chiffres (et seulement eux) sont agrandis de 10 % : les nombres ressortent mieux des textes autour
const poppinsDigits = localFont({
  variable: "--font-poppins-digits",
  display: "swap",
  adjustFontFallback: false,
  src: [
    { path: "../fonts/poppins/Poppins-Light.woff2", weight: "300", style: "normal" },
    { path: "../fonts/poppins/Poppins-LightItalic.woff2", weight: "300", style: "italic" },
    { path: "../fonts/poppins/Poppins-Regular.woff2", weight: "400", style: "normal" },
    { path: "../fonts/poppins/Poppins-Italic.woff2", weight: "400", style: "italic" },
    { path: "../fonts/poppins/Poppins-Medium.woff2", weight: "500", style: "normal" },
    { path: "../fonts/poppins/Poppins-MediumItalic.woff2", weight: "500", style: "italic" },
    { path: "../fonts/poppins/Poppins-SemiBold.woff2", weight: "600", style: "normal" },
    { path: "../fonts/poppins/Poppins-SemiBoldItalic.woff2", weight: "600", style: "italic" },
    { path: "../fonts/poppins/Poppins-Bold.woff2", weight: "700", style: "normal" },
    { path: "../fonts/poppins/Poppins-BoldItalic.woff2", weight: "700", style: "italic" },
    { path: "../fonts/poppins/Poppins-ExtraBold.woff2", weight: "800", style: "normal" },
    { path: "../fonts/poppins/Poppins-ExtraBoldItalic.woff2", weight: "800", style: "italic" },
  ],
  declarations: [
    { prop: "unicode-range", value: "U+0030-0039" },
    { prop: "size-adjust", value: "110%" },
  ],
});

// Mot « swena » du logo (en-tête et ouverture de l'app)
const haskoy = localFont({
  variable: "--font-haskoy",
  display: "block",
  src: [{ path: "../../public/fonts/Haskoy-Bold.woff2", weight: "700", style: "normal" }],
});

// Titres du mode Manga (gothique japonaise, un seul poids)
const dela = Dela_Gothic_One({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-dela",
  display: "swap",
});

// Pose la classe .manga avant le premier rendu quand on arrive directement
// sur /manga (sinon flash de la palette Swena le temps que React s'hydrate).
const MANGA_THEME_SCRIPT = `(function(){try{var p=location.pathname;if(p==="/manga"||p.indexOf("/manga/")===0)document.documentElement.classList.add("manga")}catch(e){}})();`;

export const metadata: Metadata = {
  title: "Swena",
  description: "Ton club de lecture privé",
  manifest: "/manifest.json",
  // Preuve de propriété du site pour Google Search Console (validation de l'écran de connexion Google)
  verification: { google: "FOw7HSpRuN3xcj38nJHSi-rXxqbrHnRsL4aAxR3AfAo" },
  appleWebApp: {
    capable: true,
    // "default" : l'appli installée commence SOUS la barre d'état. Avec "black-translucent", la page
    // passait dessous et iOS 26 y pose un dégradé flou qui floutait tout l'en-tête (iPhone 15).
    statusBarStyle: "default",
    title: "Swena",
  },
  icons: {
    icon: [
      { url: "/icon", sizes: "512x512", type: "image/png" },
      { url: "/icon", sizes: "192x192", type: "image/png" },
    ],
    // Extension .png explicite — Safari la recherche en priorité
    apple: [
      { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
    shortcut: "/icon",
  },
};

export const viewport: Viewport = {
  // Couleur de la barre d'état = fond de l'app (clair / sombre selon le réglage du téléphone)
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#e9ecef" },
    { media: "(prefers-color-scheme: dark)", color: "#1c1720" },
  ],
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="fr" className={`${poppins.variable} ${poppinsDigits.variable} ${haskoy.variable} ${inter.variable} ${fraunces.variable} ${dela.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: MANGA_THEME_SCRIPT }} />
      </head>
      <body className="bg-paper text-ink">
        <AuthProvider>
          <Splash />
          <AppShell>{children}</AppShell>
          <GlobalBadgeChecker />
          <PushPermissionPrompt />
          <ServiceWorkerRegistrar />
        </AuthProvider>
        <CookieBanner />
      </body>
    </html>
  );
}
