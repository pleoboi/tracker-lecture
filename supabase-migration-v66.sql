-- v66 : ferme les accès trop larges à la base. Swena n'utilise aucun de ces chemins depuis le navigateur.

-- Fonctions qui modifient n'importe quel livre ou profil : réservées au serveur
REVOKE EXECUTE ON FUNCTION public.update_book_metadata(integer, text, text, text, text, integer) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.increment_quiz_stats(uuid, integer) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.increment_sprint_stats(uuid, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.update_book_metadata(integer, text, text, text, text, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.increment_quiz_stats(uuid, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.increment_sprint_stats(uuid, integer) TO service_role;

-- Badges et quiz : seul le serveur les attribue (il n'est pas soumis à ces règles)
DROP POLICY IF EXISTS user_badges_insert_service ON public.user_badges;
DROP POLICY IF EXISTS qa_insert_service ON public.quiz_attempts;
DROP POLICY IF EXISTS quiz_insert_service ON public.book_quizzes;
DROP POLICY IF EXISTS quiz_upsert_service ON public.book_quizzes;
