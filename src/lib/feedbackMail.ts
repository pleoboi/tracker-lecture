// Mise en forme du mail reçu à chaque retour d'un membre (HTML compatible clients mail : tableaux + styles en ligne).

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const KIND: Record<string, { label: string; color: string; soft: string; sentence: string }> = {
  bug: { label: "Bug", color: "#c2410c", soft: "#ffedd5", sentence: "signale un bug" },
  idee: { label: "Idée", color: "#6f5da6", soft: "#e9e2f4", sentence: "propose une idée" },
  retour: { label: "Remarque", color: "#0f766e", soft: "#ccfbf1", sentence: "donne son avis" },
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

export function feedbackHtml(p: { kind: string; name: string; email?: string | null; message: string; page: string; ua: string; images: string[]; when: Date }): string {
  const k = KIND[p.kind] ?? KIND.retour;
  const date = p.when.toLocaleString("fr-FR", { timeZone: "Europe/Paris", weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
  const initial = esc((p.name.trim()[0] ?? "?").toUpperCase());
  const shots = p.images.length
    ? `<tr><td style="padding:4px 28px 6px"><p style="margin:18px 0 8px;font-size:11px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:#8a8296">Captures d&#8217;écran (${p.images.length})</p>
        ${p.images.map((u, i) => `<a href="${esc(u)}" style="text-decoration:none"><img src="${esc(u)}" alt="Capture ${i + 1}" width="${p.images.length === 1 ? 300 : 160}" style="display:inline-block;width:${p.images.length === 1 ? 300 : 160}px;max-width:100%;border-radius:12px;border:1px solid #e7dfcf;margin:0 8px 8px 0;vertical-align:top"></a>`).join("")}
      </td></tr>`
    : "";
  const reply = p.email
    ? `<tr><td style="padding:6px 28px 26px"><a href="mailto:${esc(p.email)}?subject=${encodeURIComponent("Re: " + k.label + " sur Swena")}" style="display:inline-block;background:#6f5da6;color:#ffffff;text-decoration:none;font-weight:700;font-size:14px;padding:12px 22px;border-radius:12px">Répondre à ${esc(p.name.split(" ")[0])}</a></td></tr>`
    : `<tr><td style="padding-bottom:20px"></td></tr>`;

  return `<!doctype html><html><body style="margin:0;padding:0;background:#f4efe6">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4efe6;padding:24px 12px"><tr><td align="center">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fcf8f2;border-radius:20px;overflow:hidden;border:1px solid #e7dfcf;font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;color:#2b2733">
    <tr><td style="background:#6f5da6;padding:18px 28px">
      <span style="font-family:Georgia,'Times New Roman',serif;font-size:22px;font-weight:700;color:#ffffff;letter-spacing:.02em">Swena</span>
      <span style="float:right;font-size:11px;font-weight:700;letter-spacing:.16em;text-transform:uppercase;color:#d8cfe6;line-height:28px">Boîte à idées</span>
    </td></tr>
    <tr><td style="padding:26px 28px 6px">
      <span style="display:inline-block;background:${k.soft};color:${k.color};font-size:11px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;padding:5px 12px;border-radius:999px">${k.label}</span>
      <table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:14px"><tr>
        <td style="width:44px;height:44px;background:#e9e2f4;border-radius:22px;text-align:center;font-family:Georgia,serif;font-size:20px;font-weight:700;color:#6f5da6">${initial}</td>
        <td style="padding-left:12px"><div style="font-size:16px;font-weight:700">${esc(p.name)} <span style="font-weight:400;color:#574f63">${k.sentence}</span></div>
        <div style="font-size:12px;color:#968da1">${esc(date)}</div></td>
      </tr></table>
    </td></tr>
    <tr><td style="padding:16px 28px 8px">
      <div style="background:#ffffff;border:1px solid #e7dfcf;border-left:4px solid ${k.color};border-radius:12px;padding:16px 18px;font-size:15px;line-height:1.6;white-space:pre-wrap">${esc(p.message)}</div>
    </td></tr>
    ${shots}
    <tr><td style="padding:14px 28px 4px">
      <table role="presentation" cellpadding="0" cellspacing="0" style="font-size:12px;color:#968da1">
        <tr><td style="padding:2px 12px 2px 0;font-weight:700;letter-spacing:.08em;text-transform:uppercase;font-size:10px">Page</td><td style="color:#574f63">${esc(p.page || "inconnue")}</td></tr>
        <tr><td style="padding:2px 12px 2px 0;font-weight:700;letter-spacing:.08em;text-transform:uppercase;font-size:10px">Appareil</td><td style="color:#574f63">${esc(describeDevice(p.ua))}</td></tr>
      </table>
    </td></tr>
    ${reply}
  </table>
  <p style="font-family:-apple-system,Segoe UI,Arial,sans-serif;font-size:11px;color:#968da1;margin:14px 0 0">Reçu depuis le formulaire de retours de Swena.</p>
</td></tr></table></body></html>`;
}
