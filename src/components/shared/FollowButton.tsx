"use client";

import { useEssaiPremium, PastillePremium } from "@/components/premium/useEssaiPremium";
import { useEffect, useState } from "react";
import { Bell, BellRing, Loader2 } from "lucide-react";
import { usePremium } from "@/lib/hooks/usePremium";
import { api } from "@/lib/api";
import { supabase } from "@/lib/supabase";
import Link from "next/link";

// Bouton « Suivre » réutilisable (députés, sénateurs, eurodéputés). Suivre déclenche des
// notifications sur les votes de l'élu (générées côté serveur). Premium : alerte à chaque vote,
// sans limite. Compte gratuit (15/12/2026) : UN élu, dont les votes arrivent dans le brief du
// samedi (la base refuse le deuxième : déclencheur limite_suivi_gratuit). Sans compte : on invite
// à créer le compte gratuit, puis retour sur cette fiche.
export default function FollowButton({
  kind, id, label,
}: {
  kind: "mep" | "senator" | "deputy";
  id: string | null | undefined;
  label: string; // ex. « cet eurodéputé », « ce sénateur », « ce député »
}) {
  const { userId, isPremium } = usePremium();
  const { ouvrir } = useEssaiPremium();
  const [following, setFollowing] = useState(false);
  const [checking, setChecking] = useState(true);
  const [loading, setLoading] = useState(false);
  const [limite, setLimite] = useState(false);
  const [sansBrief, setSansBrief] = useState(false);
  // Page de retour après inscription, lue après le premier rendu (pages pré-générées).
  const [ici, setIci] = useState("/");
  useEffect(() => { setIci(window.location.pathname); }, []);

  useEffect(() => {
    let active = true;
    if (!userId || !id) { setChecking(false); return; }
    api.checkFollowing(userId, kind, String(id)).then(f => { if (active) { setFollowing(f); setChecking(false); } }).catch(() => { if (active) setChecking(false); });
    return () => { active = false; };
  }, [userId, id, kind]);

  if (!id) return null;

  const alertePremium = (
    <button type="button" onClick={() => ouvrir(`suivre_${kind}`)}
      className="inline-flex items-center gap-2 rounded-2xl border border-amber-400/50 bg-amber-400/10 px-4 py-3 text-[13px] font-bold text-amber-900 transition hover:bg-amber-400/20 dark:text-amber-300">
      <Bell size={15} /> Être alerté à chacun de ses votes <PastillePremium />
    </button>
  );

  // Sans compte : suivre gratuitement (compte à créer, retour ici) ou l'alerte immédiate Premium.
  if (!userId) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <Link href={`/login/?inscription=1&suite=${encodeURIComponent(ici)}`}
          className="inline-flex items-center gap-2 rounded-2xl border border-slate-300 px-4 py-3 text-[13px] font-bold text-slate-800 transition hover:border-sky-400 hover:text-sky-700 dark:border-slate-700 dark:text-slate-200">
          <Bell size={15} /> Suivre ses votes, gratuitement
        </Link>
        {alertePremium}
      </div>
    );
  }

  const toggle = async () => {
    if (!userId) return;
    setLoading(true);
    const prev = following;
    setFollowing(!prev);
    try {
      if (kind === "mep") { prev ? await api.unfollowMep(userId, String(id)) : await api.followMep(userId, String(id)); }
      else if (kind === "deputy") { prev ? await api.unfollowDeputy(userId, String(id)) : await api.followDeputy(userId, String(id)); }
      else { prev ? await api.unfollowSenator(userId, String(id)) : await api.followSenator(userId, String(id)); }
      if (!prev && !isPremium) {
        const { data } = await supabase.from("user_preferences").select("brief_consenti_le").eq("user_id", userId).maybeSingle();
        setSansBrief(!data?.brief_consenti_le);
      }
    } catch (e) {
      setFollowing(prev);
      if (/suivi_gratuit_limite/.test(String((e as Error)?.message))) { setLimite(true); ouvrir(`suivre_limite_${kind}`); }
    }
    finally { setLoading(false); }
  };

  return (
    <div className="flex flex-col items-start gap-2">
    <button
      onClick={toggle}
      disabled={loading || checking}
      className={`inline-flex items-center gap-2 rounded-2xl px-5 py-3 text-[11px] font-black uppercase tracking-widest transition disabled:opacity-60 ${
        following
          ? "bg-sky-600 text-white shadow-lg shadow-sky-600/25 hover:bg-sky-700"
          : "border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-sky-400 hover:text-sky-600"
      }`}
    >
      {loading || checking ? <Loader2 size={14} className="animate-spin" /> : following ? <BellRing size={14} /> : <Bell size={14} />}{" "}
      {following ? (isPremium ? "Suivi·e — notifications activées" : "Suivi·e — ses votes dans votre brief") : `Suivre ${label}${isPremium ? "" : " (gratuit)"}`}
    </button>
    {!isPremium && !following && !limite && <p className="text-[12px] text-muted-foreground">Compte gratuit : un élu suivi, ses votes chaque samedi dans votre brief.</p>}
    {limite && <p className="text-[12.5px] font-semibold text-amber-800 dark:text-amber-300">Vous suivez déjà un élu : le compte gratuit en suit un. Premium : autant d&apos;élus que vous voulez, alerte à chaque vote.</p>}
    {following && sansBrief && <Link href="/mon-brief/" className="text-[12.5px] font-bold text-indigo-700 underline underline-offset-4 dark:text-indigo-300">Activer mon brief du samedi pour recevoir ses votes</Link>}
    {!isPremium && following && alertePremium}
    </div>
  );
}
