-- v49 : réactions sur les messages privés (un pouce ou un autre emoji).
-- Une seule réaction par personne et par message : en choisir une autre remplace la précédente.
-- Seules les deux personnes de la conversation voient et posent des réactions.

CREATE TABLE IF NOT EXISTS public.message_reactions (
  message_id  bigint      NOT NULL REFERENCES public.direct_messages(id) ON DELETE CASCADE,
  user_id     uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  emoji       text        NOT NULL CHECK (char_length(emoji) BETWEEN 1 AND 16),
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (message_id, user_id)
);

ALTER TABLE public.message_reactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS reactions_select ON public.message_reactions;
CREATE POLICY reactions_select ON public.message_reactions FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM public.direct_messages m
          WHERE m.id = message_id AND (m.sender_id = auth.uid() OR m.recipient_id = auth.uid()))
);

DROP POLICY IF EXISTS reactions_insert ON public.message_reactions;
CREATE POLICY reactions_insert ON public.message_reactions FOR INSERT TO authenticated WITH CHECK (
  user_id = auth.uid() AND EXISTS (SELECT 1 FROM public.direct_messages m
          WHERE m.id = message_id AND (m.sender_id = auth.uid() OR m.recipient_id = auth.uid()))
);

DROP POLICY IF EXISTS reactions_update ON public.message_reactions;
CREATE POLICY reactions_update ON public.message_reactions FOR UPDATE TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS reactions_delete ON public.message_reactions;
CREATE POLICY reactions_delete ON public.message_reactions FOR DELETE TO authenticated
  USING (user_id = auth.uid());
