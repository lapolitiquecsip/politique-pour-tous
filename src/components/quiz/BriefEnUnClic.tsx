"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Loader2, Mail } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { mesurerAction } from "@/lib/mesure";

/**
 * Le brief gratuit du samedi, proposé après le résultat du quiz (28/12/2026) : les comptes créés au quiz ne recevaient
 * ensuite plus rien. Le clic EST l'accord, écrit en clair sur le bouton ; rien n'est coché d'avance. Aucune donnée du
 * quiz n'accompagne la demande. Invisible pour qui reçoit déjà le brief.
 */
export default function BriefEnUnClic() {
  const [etat, setEtat] = useState<"cache" | "propose" | "envoi" | "ok" | "erreur">("cache");
  const [id, setId] = useState<string | null>(null);
  useEffect(() => {
    void supabase.auth.getSession().then(async ({ data }) => {
      const u = data.session?.user.id;
      if (!u) return;
      const { data: p, error } = await supabase.from("user_preferences").select("brief_consenti_le").eq("user_id", u).maybeSingle();
      if (!error && !p?.brief_consenti_le) { setId(u); setEtat("propose"); }
    });
  }, []);
  const activer = async () => {
    if (!id) return;
    setEtat("envoi");
    const le = new Date().toISOString();
    const { error } = await supabase.from("user_preferences").upsert({ user_id: id, recap_hebdo: true, brief_consenti_le: le, updated_at: le }, { onConflict: "user_id" });
    if (error) { setEtat("erreur"); return; }
    void mesurerAction("brief_active"); void mesurerAction("brief_active_quiz");
    setEtat("ok");
  };
  if (etat === "cache") return null;
  return (
    <section className="mx-auto mt-8 max-w-2xl rounded-3xl border border-border bg-card p-5 text-center shadow-sm md:p-6" aria-live="polite">
      {etat === "ok" ? (
        <p className="flex items-center justify-center gap-2 text-[16px] font-bold text-foreground"><CheckCircle2 size={20} className="shrink-0 text-emerald-600" /> C&apos;est noté : premier e-mail samedi matin.</p>
      ) : (
        <>
          <h2 className="font-staatliches text-3xl uppercase leading-[0.95] tracking-tight text-foreground">La suite de la campagne, chaque samedi</h2>
          <p className="mx-auto mt-2 max-w-md text-[15px] leading-relaxed text-muted-foreground">L&apos;essentiel de la semaine politique et de la présidentielle, en 5 minutes de lecture.</p>
          <button onClick={activer} disabled={etat === "envoi"} className="mt-4 inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-primary px-5 text-[15px] font-black text-primary-foreground transition hover:opacity-90 disabled:opacity-70 sm:w-auto">
            {etat === "envoi" ? <Loader2 size={18} className="animate-spin" /> : <Mail size={18} />} Recevoir l&apos;e-mail du samedi
          </button>
          <p className="mt-2 text-[13px] text-muted-foreground">Gratuit. Désinscription en un clic dans chaque e-mail.</p>
          {etat === "erreur" && <p className="mt-2 text-[14px] font-bold text-rose-700 dark:text-rose-300">L&apos;enregistrement n&apos;a pas abouti. Réessayez.</p>}
        </>
      )}
    </section>
  );
}
