import { supabase } from "./supabase";
import { notifyUser } from "./push.client";

/** Suit un membre et le prévient tout de suite. Renvoie false si l'abonnement n'a pas été enregistré (dans ce cas, aucune notification). */
export async function followMember(me: string, memberId: string): Promise<boolean> {
  const { error } = await supabase.from("user_follows").insert({ follower_id: me, following_id: memberId });
  if (error) return false;
  void supabase.from("user_profiles").select("display_name").eq("id", me).maybeSingle().then(({ data }) => {
    const name = (data as { display_name: string | null } | null)?.display_name || "Un membre";
    notifyUser(memberId, "Swena", `${name} s'est abonné à toi`, `/membre/${me}`, "follows");
  });
  return true;
}
