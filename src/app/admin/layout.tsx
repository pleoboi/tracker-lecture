import type { Metadata, Viewport } from "next";
import AdminShell from "./AdminShell";

export const metadata: Metadata = {
  title: { default: "Swena Admin", template: "%s · Swena Admin" },
  manifest: "/admin.webmanifest",
  appleWebApp: { capable: true, statusBarStyle: "default", title: "Swena Admin" },
  icons: {
    icon: [{ url: "/admin/icon", sizes: "512x512", type: "image/png" }],
    apple: [{ url: "/admin/apple-icon.png", sizes: "180x180", type: "image/png" }],
  },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#0f1115" };

// Pose la palette admin avant le premier rendu (pas de flash violet clair)
const ADMIN_THEME = `document.documentElement.classList.add("admin");document.documentElement.classList.remove("manga");`;

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: ADMIN_THEME }} />
      <AdminShell>{children}</AdminShell>
    </>
  );
}
