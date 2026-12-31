"use client";

import { Modal } from "./ui";
import InviteShare from "./InviteShare";

/**
 * Rappel de parrainage affiché une fois, à partir du 7e jour suivant la création
 * du compte (AppShell décide du déclenchement). Jamais montré avant : on laisse
 * l'utilisateur s'installer dans l'app avant de lui proposer d'inviter des amis.
 */
export default function ReferralPromptModal({ open, onClose, userId }: { open: boolean; onClose: () => void; userId?: string }) {
  const handleClose = () => {
    if (userId) localStorage.setItem(`referral_prompt_seen_${userId}`, "1");
    onClose();
  };

  return (
    <Modal open={open} onClose={handleClose} title="Et si tu invitais des amis ?">
      <div className="flex flex-col gap-4">
        <p className="text-[13px] leading-relaxed text-muted">
          Swena est plus sympa à plusieurs. Chaque ami qui rejoint grâce à toi te rapproche du badge Le Parrain.
        </p>
        {userId && <InviteShare userId={userId} />}
        <button type="button" onClick={handleClose} className="py-1 text-[13px] font-semibold text-muted hover:text-ink">Plus tard</button>
      </div>
    </Modal>
  );
}
