"use client";

import { useState } from "react";
import { Share2, Check } from "lucide-react";
import { api } from "@/lib/api";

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
  const partager = async (e: React.MouseEvent) => {
    e.stopPropagation();
    let id = dossierId || null;
    if (!id && scrutinId) id = await api.getDossierDuScrutin(scrutinId).catch(() => null);
    const url = id ? `${window.location.origin}/lois/texte/${id}/` : window.location.href;
    const texte = `${titre} · La politique, c'est simple`;
    if (navigator.share) {
      try { await navigator.share({ title: texte, url }); return; } catch { /* annulé : on copie */ }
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
