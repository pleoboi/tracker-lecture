"use client";

import { useEffect, useState } from "react";

// Sélecteur d'essais de couleur (développement uniquement) : ?accent=a|b|off ou les boutons.
const OPTIONS = [
  { id: "off", label: "Palette", dot: "#723fd1" },
  { id: "c", label: "Logo", dot: "#6b58b5" },
  { id: "a", label: "#0000FF", dot: "#0000ff" },
  { id: "b", label: "#1883FF", dot: "#1883ff" },
];

export default function AccentLab() {
  const [cur, setCur] = useState("off");

  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("accent");
    const saved = q ?? localStorage.getItem("swena-accent") ?? "off";
    apply(saved);
    setCur(saved);
  }, []);

  function apply(v: string) {
    if (v === "a" || v === "b" || v === "c") document.documentElement.dataset.accent = v;
    else delete document.documentElement.dataset.accent;
    localStorage.setItem("swena-accent", v);
  }

  if (process.env.NODE_ENV === "production") return null;
  return (
    <div className="fixed left-2 top-1/2 z-[200] flex -translate-y-1/2 flex-col gap-1 rounded-2xl border border-line bg-card/95 p-1 shadow-lg backdrop-blur">
      {OPTIONS.map((o) => (
        <button
          key={o.id}
          type="button"
          onClick={() => { apply(o.id); setCur(o.id); }}
          className={`flex items-center gap-1.5 rounded-xl px-2 py-1.5 text-[10.5px] font-semibold ${cur === o.id ? "bg-ink text-paper" : "text-ink-2"}`}
        >
          <span className="h-2.5 w-2.5 rounded-full" style={{ background: o.dot }} />
          {o.label}
        </button>
      ))}
    </div>
  );
}
