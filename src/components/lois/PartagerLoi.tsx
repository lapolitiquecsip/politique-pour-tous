"use client";

import { useState } from "react";
import { Share2, Check } from "lucide-react";
import { api } from "@/lib/api";
import { usePremium } from "@/lib/hooks/usePremium";

/**
 * « Partager » une loi ou une loi votée (16/12/2026), pour tout le monde, gratuit comme abonné :
 * partage natif (mobile) ou copie du lien de la page du texte (/lois/texte/<id>/). Depuis un vote, le
 * dossier est retrouvé par l'identifiant du scrutin. Les abonnés offrent l'analyse approfondie, elle,
 * avec le bouton « Offrir cette analyse » dans l'analyse.
 */
export default function PartagerLoi({ dossierId, scrutinId, titre, clair = false, className = "" }: {
  dossierId?: string | null; scrutinId?: string | null; titre: string;
  /** Bouton blanc translucide, pour un en-tête coloré. */
  clair?: boolean; className?: string;
}) {
  const [copie, setCopie] = useState(false);
  const { isPremium } = usePremium();
  const partager = async (e: React.MouseEvent) => {
    e.stopPropagation();
    let id = dossierId || null;
    if (!id && scrutinId) id = await api.getDossierDuScrutin(scrutinId).catch(() => null);
    let url = id ? `${window.location.origin}/lois/texte/${id}/` : window.location.href;
    let texte = `${titre} · La politique, c'est simple`;
    // 17/12 : un abonné partage le CADEAU (l'analyse approfondie lisible par celui qui reçoit le lien), pas la page verrouillée.
    if (isPremium && id) {
      try {
        const code = await api.offrirAnalyse(id);
        url = `${window.location.origin}/lois/analyse-offerte/?c=${encodeURIComponent(code)}`;
        texte = `Je t'offre l'analyse approfondie de « ${titre} » sur La politique, c'est simple 🎁`;
      } catch { /* pas encore d'analyse : on partage la page du texte */ }
    }
    if (navigator.share) {
      try { await navigator.share({ title: texte, text: texte, url }); return; } catch { /* annulé : on copie */ }
    }
    try { await navigator.clipboard.writeText(url); setCopie(true); setTimeout(() => setCopie(false), 1800); } catch { /* presse-papier bloqué */ }
  };
  return (
    <button type="button" onClick={partager} aria-label="Partager ce texte"
      className={`inline-flex items-center gap-2 rounded-full px-3.5 py-2 text-[11px] font-black uppercase tracking-widest transition ${clair
        ? "bg-white/20 text-white hover:bg-white/30"
        : "bg-slate-900 text-white hover:bg-slate-700 dark:bg-white dark:text-slate-900"} ${className}`}>
      {copie ? <><Check size={14} /> Lien copié !</> : <><Share2 size={14} /> Partager</>}
    </button>
  );
}
