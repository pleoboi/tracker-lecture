import { NextRequest, NextResponse } from "next/server";
import { createClient } from "../../../lib/supabase-server";
import { adminSupabase } from "../../../lib/push.server";
import { feedbackHtml, feedbackSubject } from "../../../lib/feedbackMail";
import { notifyAdmin } from "../../../lib/adminNotify.server";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const BUCKET = "feedback";
const KINDS: Record<string, string> = { bug: "Bug", idee: "Idée de fonctionnalité", retour: "Retour / remarque", jaime: "Fonctionnalités aimées" };
const MAX_IMAGES = 3;
const MAX_IMAGE_BYTES = 3 * 1024 * 1024;

async function ensureBucket() {
  const { data } = await adminSupabase.storage.listBuckets();
  if (!data?.some((b) => b.name === BUCKET)) {
    await adminSupabase.storage.createBucket(BUCKET, { public: false, fileSizeLimit: 5 * 1024 * 1024, allowedMimeTypes: ["image/jpeg", "image/png", "image/webp"] });
  }
}

// POST (multipart) : kind, message, page, images[] — enregistre le retour et le fait suivre par mail.
export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Connecte-toi pour envoyer un retour." }, { status: 401 });

  const form = await req.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: "Requête invalide." }, { status: 400 });
  const kind = String(form.get("kind") ?? "retour");
  const message = String(form.get("message") ?? "").trim().slice(0, 4000);
  const page = String(form.get("page") ?? "").slice(0, 300);
  if (!KINDS[kind]) return NextResponse.json({ error: "Type inconnu." }, { status: 400 });
  if (message.length < 5) return NextResponse.json({ error: "Écris au moins quelques mots." }, { status: 400 });

  const files = form.getAll("images").filter((f): f is File => f instanceof File && f.size > 0).slice(0, MAX_IMAGES);
  for (const f of files) {
    if (!/^image\/(jpeg|png|webp)$/.test(f.type) || f.size > MAX_IMAGE_BYTES) return NextResponse.json({ error: "Une image est trop lourde ou n'est pas au bon format." }, { status: 400 });
  }

  // Anti-abus : 10 retours par heure et par membre (ignoré si la table n'existe pas encore)
  const since = new Date(Date.now() - 3600_000).toISOString();
  const { count } = await adminSupabase.from("user_feedback").select("id", { count: "exact", head: true }).eq("user_id", user.id).gte("created_at", since);
  if ((count ?? 0) >= 10) return NextResponse.json({ error: "Beaucoup de retours d'un coup, réessaie un peu plus tard." }, { status: 429 });

  const { data: prof } = await adminSupabase.from("user_profiles").select("display_name").eq("id", user.id).maybeSingle();
  const name = (prof as { display_name?: string } | null)?.display_name || "Membre";
  const ua = (req.headers.get("user-agent") ?? "").slice(0, 300);

  // Captures : copie privée dans le stockage + pièces jointes du mail
  const stored: string[] = [];
  const attachments: { filename: string; content: string }[] = [];
  const links: string[] = [];
  if (files.length) await ensureBucket().catch(() => {});
  for (const [i, f] of files.entries()) {
    const buf = Buffer.from(await f.arrayBuffer());
    const ext = f.type === "image/png" ? "png" : f.type === "image/webp" ? "webp" : "jpg";
    const path = `${user.id}/${Date.now()}-${i}.${ext}`;
    const { error } = await adminSupabase.storage.from(BUCKET).upload(path, buf, { contentType: f.type });
    if (!error) {
      stored.push(path);
      const { data: signed } = await adminSupabase.storage.from(BUCKET).createSignedUrl(path, 60 * 60 * 24 * 365);
      if (signed?.signedUrl) links.push(signed.signedUrl);
    }
    attachments.push({ filename: `capture-${i + 1}.${ext}`, content: buf.toString("base64") });
  }

  const { error: dbError } = await adminSupabase.from("user_feedback").insert({ user_id: user.id, kind, message, page, user_agent: ua, images: stored });

  // Alerte push sur Swena Admin dès qu'un retour est enregistré (le mail seul ne suffisait pas : il peut ne pas arriver)
  if (!dbError) {
    const KIND_PUSH: Record<string, string> = { bug: "Bug signalé", idee: "Nouvelle idée", retour: "Nouvel avis", jaime: "Ce que j'aime" };
    await notifyAdmin({
      title: `${KIND_PUSH[kind] ?? "Nouveau retour"} · ${name}`,
      body: message.length > 110 ? message.slice(0, 110) + "…" : message,
      url: "/admin/suggestions",
    });
  }

  // Mail vers la boîte perso (Resend). Sans clé configurée, le retour reste seulement en base.
  let emailed = false;
  const key = process.env.RESEND_API_KEY;
  const to = process.env.FEEDBACK_TO_EMAIL || "swena.contact@gmail.com";
  if (key && to) {
    const html = feedbackHtml({ kind, name, email: user.email, message, page, ua, images: links, when: new Date() });
    const send = (withReply: boolean) =>
      fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from: process.env.FEEDBACK_FROM_EMAIL || "Swena <onboarding@resend.dev>",
          to: [to],
          subject: `[Swena] ${feedbackSubject(kind, name)}`,
          text: `${KINDS[kind]} de ${name}${user.email ? ` (${user.email})` : ""}\n\n${message}\n\n${page}`,
          html,
          attachments,
          ...(withReply && user.email ? { reply_to: user.email } : {}),
        }),
      }).catch(() => null);
    // Un deuxième essai sans adresse de réponse si Resend refuse le premier envoi
    let res = await send(true);
    if (!res?.ok) {
      console.error("[feedback] Resend (1er essai):", res?.status, await res?.text().catch(() => ""));
      res = await send(false);
    }
    emailed = !!res?.ok;
    if (res && !res.ok) console.error("[feedback] Resend (2e essai):", res.status, await res.text().catch(() => ""));
  }

  if (dbError && !emailed) return NextResponse.json({ error: "Impossible d'envoyer ton retour pour l'instant." }, { status: 500 });
  return NextResponse.json({ ok: true });
}
