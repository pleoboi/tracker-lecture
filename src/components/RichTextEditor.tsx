"use client";

import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { TextStyle } from "@tiptap/extension-text-style";
import { Extension } from "@tiptap/core";
import Image from "@tiptap/extension-image";
import type { EditorView } from "@tiptap/pm/view";
import { useEffect, useRef, useState } from "react";
import { supabase } from "../lib/supabase";
import { compressImage } from "../lib/image";
import GifPicker from "./chat/GifPicker";

const MAX_IMAGE_MB = 8;

/** Envoie une image (ou un GIF, gardé tel quel pour rester animé) et renvoie son adresse publique. */
async function uploadImage(file: File): Promise<string> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Connecte-toi pour ajouter une image.");
  if (file.size > MAX_IMAGE_MB * 1024 * 1024) throw new Error(`Image trop lourde (${MAX_IMAGE_MB} Mo max).`);
  const ready = file.type === "image/gif" ? file : await compressImage(file, { maxDimension: 1400 });
  const ext = ready.type === "image/gif" ? "gif" : ready.type === "image/png" ? "png" : ready.type === "image/webp" ? "webp" : "jpg";
  const { data, error } = await supabase.storage.from("session-photos").upload(`${user.id}/review-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`, ready, { upsert: false, contentType: ready.type, cacheControl: "31536000" });
  if (error || !data) throw new Error(`Envoi de l'image impossible : ${error?.message ?? "erreur inconnue"}`);
  return supabase.storage.from("session-photos").getPublicUrl(data.path).data.publicUrl;
}

// Extension pour la taille de police
const FontSize = Extension.create({
  name: "fontSize",
  addOptions() {
    return { types: ["textStyle"] };
  },
  addGlobalAttributes() {
    return [
      {
        types: this.options.types,
        attributes: {
          fontSize: {
            default: null,
            parseHTML: (el) => (el as HTMLElement).style.fontSize || null,
            renderHTML: (attrs) => {
              if (!attrs.fontSize) return {};
              return { style: `font-size: ${attrs.fontSize}` };
            },
          },
        },
      },
    ];
  },
});

interface Props {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  autoFocus?: boolean;
  /** Mini-review de log : pas de mise en forme, juste le texte et les images / GIF. */
  compact?: boolean;
}

// Défini hors du composant : sinon React le voit comme un nouveau type à chaque
// rendu et remonte tous les boutons de la barre à chaque frappe.
function ToolBtn({
  active,
  onClick,
  children,
  title,
}: {
  active?: boolean;
  onClick: () => void;
  children: React.ReactNode;
  title: string;
}) {
  return (
    <button
      type="button"
      onMouseDown={(e) => { e.preventDefault(); onClick(); }}
      title={title}
      className={`flex h-7 w-7 items-center justify-center rounded-lg text-xs transition-colors ${
        active
          ? "bg-violet text-cream"
          : "text-muted hover:bg-violet-soft hover:text-violet-deep"
      }`}
    >
      {children}
    </button>
  );
}

export default function RichTextEditor({ value, onChange, placeholder, autoFocus, compact }: Props) {
  const [uploading, setUploading] = useState(0);
  const [imgError, setImgError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [gifOpen, setGifOpen] = useState(false);

  // Insère les images à l'endroit du curseur (copier-coller) ou du dépôt (glisser-déposer)
  const insertFiles = (view: EditorView, files: File[], pos?: number) => {
    const images = files.filter((f) => f.type.startsWith("image/"));
    if (!images.length) return false;
    setImgError(null);
    for (const f of images) {
      setUploading((n) => n + 1);
      uploadImage(f)
        .then((src) => {
          const node = view.state.schema.nodes.image.create({ src, alt: "" });
          const at = pos ?? view.state.selection.from;
          view.dispatch(view.state.tr.insert(Math.min(at, view.state.doc.content.size), node));
        })
        .catch((e: Error) => setImgError(e.message))
        .finally(() => setUploading((n) => n - 1));
    }
    return true;
  };

  const insertUrls = (view: EditorView, urls: string[]) => {
    let at = view.state.selection.from;
    for (const src of urls) {
      const node = view.state.schema.nodes.image.create({ src, alt: "" });
      view.dispatch(view.state.tr.insert(Math.min(at, view.state.doc.content.size), node));
      at += node.nodeSize;
    }
  };

  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: false, codeBlock: false, code: false, horizontalRule: false }),
      TextStyle,
      FontSize,
      Image.configure({ inline: false, allowBase64: false, HTMLAttributes: { class: "review-img", loading: "lazy" } }),
    ],
    content: value?.startsWith("<") ? value : value ? `<p>${value.replace(/\n/g, "</p><p>")}</p>` : "",
    onUpdate({ editor: e }) {
      const html = e.isEmpty ? "" : e.getHTML();
      onChange(html);
    },
    autofocus: autoFocus ? "end" : false,
    editorProps: {
      attributes: {
        class: `tiptap-editor outline-none ${compact ? "min-h-[48px]" : "min-h-[96px]"} text-sm text-ink leading-relaxed`,
        "data-placeholder": placeholder ?? "",
      },
      handlePaste(view, event) {
        const cd = event.clipboardData;
        if (!cd) return false;
        // Copier un GIF depuis le web (Giphy, Tenor, Google Images…) : le presse-papiers contient la page HTML
        // avec l'adresse du GIF, et souvent une image fixe de sa première frame. On prend l'adresse pour garder
        // l'animation, comme sur Teams.
        const html = cd.getData("text/html");
        const srcs = [...html.matchAll(/<img[^>]+src=["']([^"']+)["']/gi)].map((m) => m[1].replace(/&amp;/g, "&")).filter((u) => /^https:\/\//.test(u));
        const text = cd.getData("text/plain").trim();
        const gifs = srcs.filter((u) => /\.gif(\?|$)|giphy\.com|tenor\.com|\/media\.[^/]+\/.*gif/i.test(u));
        const urlGif = /^https:\/\/\S+\.gif(\?\S*)?$/i.test(text) ? [text] : [];
        const fromWeb = gifs.length ? gifs : urlGif;
        if (fromWeb.length) {
          insertUrls(view, fromWeb);
          return true;
        }
        const files = [...(cd.files ?? [])];
        if (files.length) return insertFiles(view, files);
        // Image copiée depuis une page sans fichier joint : on garde son adresse
        if (srcs.length && !text) {
          insertUrls(view, srcs);
          return true;
        }
        return false;
      },
      handleDrop(view, event) {
        const files = [...(event.dataTransfer?.files ?? [])];
        if (!files.length) return false;
        const pos = view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos;
        return insertFiles(view, files, pos);
      },
    },
  });

  useEffect(() => {
    if (!editor) return;
    const current = editor.isEmpty ? "" : editor.getHTML();
    const incoming = value?.startsWith("<") ? value : value ? `<p>${value.replace(/\n/g, "</p><p>")}</p>` : "";
    if (incoming !== current) {
      editor.commands.setContent(incoming, { emitUpdate: false });
    }
  }, [value, editor]);

  if (!editor) return null;

  const setFontSize = (size: string | null) => {
    if (size) {
      editor.chain().focus().setMark("textStyle", { fontSize: size }).run();
    } else {
      editor.chain().focus().unsetMark("textStyle").run();
    }
  };

  const currentFontSize = editor.getAttributes("textStyle").fontSize as string | undefined;

  return (
    <div className="flex flex-col gap-0 rounded-xl border border-line bg-input focus-within:border-violet">
      {/* Barre d'outils (compact : seulement le bouton image, pour les mini-reviews de log) */}
      <div className={`flex items-center gap-0.5 px-2 py-1.5 ${compact ? "order-last" : "border-b border-line"}`}>
        {!compact && (<>
        <ToolBtn
          active={editor.isActive("bold")}
          onClick={() => editor.chain().focus().toggleBold().run()}
          title="Gras"
        >
          {/* icône gras */}
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="M7 5h6a3.5 3.5 0 0 1 0 7H7z" />
            <path d="M7 12h7a3.5 3.5 0 0 1 0 7H7z" />
          </svg>
        </ToolBtn>
        <ToolBtn
          active={editor.isActive("italic")}
          onClick={() => editor.chain().focus().toggleItalic().run()}
          title="Italique"
        >
          {/* icône italique */}
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <line x1="19" y1="5" x2="11" y2="5" />
            <line x1="13" y1="19" x2="5" y2="19" />
            <line x1="15" y1="5" x2="9" y2="19" />
          </svg>
        </ToolBtn>
        <ToolBtn
          active={editor.isActive("bulletList")}
          onClick={() => editor.chain().focus().toggleBulletList().run()}
          title="Liste"
        >
          <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor">
            <circle cx="2" cy="4" r="1.5" />
            <rect x="5" y="3" width="9" height="2" rx="1" />
            <circle cx="2" cy="8" r="1.5" />
            <rect x="5" y="7" width="9" height="2" rx="1" />
            <circle cx="2" cy="12" r="1.5" />
            <rect x="5" y="11" width="9" height="2" rx="1" />
          </svg>
        </ToolBtn>
        <div className="mx-1 h-4 w-px bg-line" />
        {/* Taille */}
        {(
          [
            { key: "S", size: "11px", title: "Petit", glyph: "10px" },
            { key: "M", size: null, title: "Normal", glyph: "13px" },
            { key: "L", size: "17px", title: "Grand", glyph: "16px" },
          ] as { key: string; size: string | null; title: string; glyph: string }[]
        ).map(({ key, size, title, glyph }) => (
          <ToolBtn
            key={key}
            active={size === null ? !currentFontSize : currentFontSize === size}
            onClick={() => setFontSize(size)}
            title={title}
          >
            {/* glyphe « A » dimensionné pour signifier la taille */}
            <span style={{ fontSize: glyph, lineHeight: 1, fontWeight: 600 }}>A</span>
          </ToolBtn>
        ))}
        <div className="mx-1 h-4 w-px bg-line" />
        </>)}
        <ToolBtn onClick={() => fileRef.current?.click()} title="Ajouter une image ou un GIF (ou colle-la directement dans le texte)">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="4" width="18" height="16" rx="2.5" />
            <circle cx="9" cy="10" r="1.8" />
            <path d="M21 16l-5-5-8 9" />
          </svg>
        </ToolBtn>
        <ToolBtn active={gifOpen} onClick={() => setGifOpen((v) => !v)} title="Ajouter un GIF ou un sticker">
          <span style={{ fontSize: "10px", lineHeight: 1, fontWeight: 800, letterSpacing: "0.02em" }}>GIF</span>
        </ToolBtn>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => {
            const files = [...(e.target.files ?? [])];
            e.target.value = "";
            if (editor) insertFiles(editor.view, files);
          }}
        />
        {compact && uploading === 0 && <span className="ml-1 text-[11px] text-muted">Photo ou GIF : colle-les ou choisis-en un</span>}
        {uploading > 0 && <span className="ml-auto text-[11px] font-semibold text-muted">Envoi de l&apos;image…</span>}
      </div>
      {imgError && <p className="px-3 pt-2 text-[12px] font-semibold text-danger">{imgError}</p>}

      {/* Zone de saisie */}
      <div className={compact ? "px-3 pb-1 pt-2.5" : "px-3 py-2.5"}>
        <EditorContent editor={editor} />
      </div>
      {gifOpen && (
        <div className="order-last overflow-hidden rounded-b-xl">
          <GifPicker
            onClose={() => setGifOpen(false)}
            onPick={(g) => { setGifOpen(false); editor.chain().focus().setImage({ src: g.url, alt: g.title }).run(); }}
          />
        </div>
      )}
    </div>
  );
}
