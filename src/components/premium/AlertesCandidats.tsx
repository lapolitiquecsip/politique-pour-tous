"use client";

import { useEffect, useState } from "react";
import { BellRing } from "lucide-react";
import { api } from "@/lib/api";
import { usePremium } from "@/lib/hooks/usePremium";
import { CANDIDATE_FOLLOWS_EVENT, getFollowedCandidates, inscrireAlertesCandidats } from "@/lib/candidateFollows";

/** Demande l'accord avant d'envoyer par e-mail l'actualité des candidats suivis, puis dit que les alertes sont actives. */
export default function AlertesCandidats({ className = "" }: { className?: string }) {
  const { isPremium } = usePremium();
  const [n, setN] = useState(0), [accord, setAccord] = useState<boolean | null>(null), [etat, setEtat] = useState<"" | "envoi" | "erreur">("");
  useEffect(() => { const lire = () => setN(getFollowedCandidates().length); lire(); window.addEventListener(CANDIDATE_FOLLOWS_EVENT, lire); return () => window.removeEventListener(CANDIDATE_FOLLOWS_EVENT, lire); }, []);
  useEffect(() => { if (isPremium && n) inscrireAlertesCandidats(api).then(setAccord).catch(() => setAccord(null)); }, [isPremium, n]);
  if (!isPremium || !n || accord === null) return null;
  if (accord) return <p className={`flex items-center gap-2 text-[14px] text-foreground ${className}`}><BellRing size={16} className="shrink-0 text-amber-600 dark:text-amber-400" /> Alertes e-mail actives pour {n > 1 ? `vos ${n} candidats` : "votre candidat"}.</p>;
  const accepter = async () => {
    setEtat("envoi");
    try { await api.donnerConsentementSuivis(); setAccord(await inscrireAlertesCandidats(api)); setEtat(""); } catch { setEtat("erreur"); }
  };
  return (
    <div className={`rounded-2xl border border-amber-400/60 bg-card p-4 text-left text-foreground ${className}`}>
      <p className="text-[15px] font-bold leading-snug">Recevoir leurs annonces par e-mail ?</p>
      <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">Suivre un candidat peut laisser deviner une opinion politique. Nous n&apos;utilisons cette information que pour vous envoyer son actualité, sans la partager. Vous pouvez arrêter à tout moment.</p>
      <button type="button" onClick={accepter} disabled={etat === "envoi"} className="mt-3 min-h-[46px] rounded-xl bg-primary px-4 text-[14px] font-bold text-primary-foreground disabled:opacity-60">J&apos;accepte et j&apos;active les alertes</button>
      {etat === "erreur" && <p role="alert" className="mt-2 text-[13px] text-rose-700 dark:text-rose-400">L&apos;enregistrement a échoué. Réessayez dans un instant.</p>}
    </div>
  );
}
