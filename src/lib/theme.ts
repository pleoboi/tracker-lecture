/** Thème de l'appareil : clair (par défaut), sombre, ou le même que le téléphone. */
export type Theme = "light" | "dark" | "auto";

const DARK = "(prefers-color-scheme: dark)";

export function savedTheme(): Theme {
  const t = typeof window === "undefined" ? null : localStorage.getItem("theme");
  return t === "dark" || t === "auto" ? t : "light";
}

export function applyTheme(t: Theme = savedTheme()) {
  document.documentElement.classList.toggle("dark", t === "dark" || (t === "auto" && window.matchMedia(DARK).matches));
}

export function setTheme(t: Theme) {
  localStorage.setItem("theme", t);
  applyTheme(t);
}

/** Applique le thème enregistré, puis suit le téléphone s'il passe du clair au sombre. */
export function watchTheme() {
  applyTheme();
  const m = window.matchMedia(DARK);
  const on = () => applyTheme();
  m.addEventListener("change", on);
  return () => m.removeEventListener("change", on);
}
