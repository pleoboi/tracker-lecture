import Link from "next/link";

const TOOLS = [
  { href: "/admin/genres", title: "Hardcover : genres et couvertures", text: "Valider les genres proposés (genres actuels + votes des lecteurs Hardcover) et les couvertures de meilleure qualité." },
  { href: "/admin/fusion", title: "Fusionner des livres", text: "Regrouper les doublons d'un même livre (titres différents, éditions) sur une seule fiche." },
  { href: "/admin/qualifier", title: "Qualifier les genres", text: "Passer en revue les livres qui ont peu de genres et les compléter un par un." },
];

export default function AdminOutils() {
  return (
    <div>
      <h1 className="mb-5 text-xl font-bold tracking-tight">Outils</h1>
      <ul className="grid gap-3 sm:grid-cols-2">
        {TOOLS.map((t) => (
          <li key={t.href}>
            <Link href={t.href} className="block h-full rounded-xl border border-line bg-card p-4 hover:border-violet">
              <div className="text-[14.5px] font-semibold">{t.title}</div>
              <p className="mt-1 text-[12.5px] leading-relaxed text-muted">{t.text}</p>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
