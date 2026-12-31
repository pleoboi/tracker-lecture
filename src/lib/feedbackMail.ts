// Mise en forme du mail reçu à chaque retour d'un membre (HTML compatible clients mail : tableaux + styles en ligne).

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const KIND: Record<string, { label: string; color: string; soft: string; sentence: string }> = {
  bug: { label: "Bug", color: "#c2410c", soft: "#ffedd5", sentence: "signale un bug" },
  idee: { label: "Idée", color: "#5a1dca", soft: "#e6dff6", sentence: "propose une idée" },
  retour: { label: "Remarque", color: "#0f766e", soft: "#ccfbf1", sentence: "donne son avis" },
  jaime: { label: "J'aime", color: "#be185d", soft: "#fce7f3", sentence: "dit ce qui lui plaît" },
};

/** « iPhone · Safari », « Windows · Chrome »… à partir de l'identifiant du navigateur. */
export function describeDevice(ua: string): string {
  const os = /iPhone|iPad/.test(ua) ? "iPhone / iPad" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows" : /Mac OS X/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : "Appareil inconnu";
  const browser = /Edg\//.test(ua) ? "Edge" : /OPR\/|Opera/.test(ua) ? "Opera" : /Firefox\//.test(ua) ? "Firefox" : /CriOS|Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "";
  return browser ? `${os} · ${browser}` : os;
}

export function feedbackSubject(kind: string, name: string): string {
  const k = KIND[kind] ?? KIND.retour;
  return `${k.label} · ${name}`;
}

const SITE = process.env.NEXT_PUBLIC_SITE_URL || "https://tracker-lecture-nine.vercel.app";

export function feedbackHtml(p: { kind: string; name: string; email?: string | null; message: string; page: string; ua: string; images: string[]; when: Date }): string {
  const k = KIND[p.kind] ?? KIND.retour;
  const date = p.when.toLocaleString("fr-FR", { timeZone: "Europe/Paris", weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
  const w = p.images.length === 1 ? 320 : 170;
  const shots = p.images.length
    ? `<tr><td style="padding:36px 0 0">
        ${p.images.map((u, i) => `<a href="${esc(u)}" style="text-decoration:none"><img src="${esc(u)}" alt="Capture ${i + 1}" width="${w}" style="display:inline-block;width:${w}px;max-width:100%;border-radius:14px;margin:0 12px 12px 0;vertical-align:top"></a>`).join("")}
      </td></tr>`
    : "";
  const reply = p.email
    ? `<tr><td style="padding:40px 0 0"><a href="mailto:${esc(p.email)}?subject=${encodeURIComponent("Re: " + k.label + " sur Swena")}" style="font-size:14px;font-weight:600;color:#5a1dca;text-decoration:none">Répondre à ${esc(p.name.split(" ")[0])} &rarr;</a></td></tr>`
    : "";

  return `<!doctype html><html><body style="margin:0;padding:0;background:#ffffff">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#ffffff"><tr><td align="center" style="padding:48px 24px 56px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;color:#1c1720">
    <tr><td style="padding-bottom:44px">
      <table role="presentation" cellpadding="0" cellspacing="0"><tr>
        <td><img src="${SITE}/icon" width="34" height="34" alt="Swena" style="display:block;width:34px;height:34px;border-radius:9px"></td>
        <td style="padding-left:11px;font-family:Georgia,'Times New Roman',serif;font-size:20px;font-weight:700;color:#1c1720">Swena</td>
      </tr></table>
    </td></tr>
    <tr><td>
      <div style="font-size:11px;font-weight:700;letter-spacing:.18em;text-transform:uppercase;color:${k.color}">${k.label}</div>
      <div style="padding-top:14px;font-size:22px;line-height:1.3;font-weight:600;color:#1c1720">${esc(p.name)} <span style="font-weight:400;color:#8a8296">${k.sentence}</span></div>
      <div style="padding-top:6px;font-size:13px;color:#a39bad">${esc(date)}</div>
    </td></tr>
    <tr><td style="padding-top:36px;font-size:16px;line-height:1.75;color:#3a3544;white-space:pre-wrap">${esc(p.message)}</td></tr>
    ${shots}
    ${reply}
    <tr><td style="padding-top:56px"><div style="height:1px;background:#eeeaf3"></div></td></tr>
    <tr><td style="padding-top:18px;font-size:12px;line-height:1.8;color:#a39bad">
      ${esc(p.page || "page inconnue")} &nbsp;·&nbsp; ${esc(describeDevice(p.ua))}
    </td></tr>
  </table>
</td></tr></table></body></html>`;
}
