"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Bell, Check, Landmark, Minus, X } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { mesurerAction } from "@/lib/mesure";
import { usePremium } from "@/lib/hooks/usePremium";
import { groupeDuParti } from "@/lib/groupe-du-parti";
import { cleanTitle } from "@/components/lois/AdoptedTextsFeed";
import { PastillePremium, useEssaiPremium } from "@/components/premium/useEssaiPremium";

/**
 * « Promesses… et actes » (14/12/2026) : sur la fiche d'un candidat, les derniers votes finaux du
 * groupe de son parti à l'Assemblée. C'est le pont naturel du visiteur venu de TikTok pour un
 * candidat vers les lois (chaque ligne ouvre la fiche du texte) et vers le Premium (alerte à chaque
 * texte voté par ce groupe, case « Chaque texte voté » des e-mails Premium).
 * Rien ne s'affiche pour un parti sans groupe clair à l'Assemblée (lib/groupe-du-parti.ts).
 */
type Ligne = { id: string; date: string; titre: string; adopte: boolean | null; position: "POUR" | "CONTRE" | "ABSTENTION"; dossier: string | null };

const POS = {
  POUR: { mot: "Pour", classe: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300", Icone: Check },
  CONTRE: { mot: "Contre", classe: "bg-rose-100 text-rose-800 dark:bg-rose-500/15 dark:text-rose-300", Icone: X },
  ABSTENTION: { mot: "Abstention", classe: "bg-amber-100 text-amber-900 dark:bg-amber-500/15 dark:text-amber-200", Icone: Minus },
} as const;

const dateCourte = (d: string) => new Date(d).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });

export default function CampAssemblee({ parti, nomCandidat }: { parti?: string | null; nomCandidat: string }) {
  const groupe = groupeDuParti(parti);
  const [lignes, setLignes] = useState<Ligne[] | null>(null);
  const { isPremium } = usePremium() || { isPremium: false };
  const { ouvrir } = useEssaiPremium();

  useEffect(() => {
    if (!groupe) return;
    let actif = true;
    (async () => {
      const { data } = await supabase.from("scrutins")
        .select("id, date_scrutin, title, objet, resultat, group_results")
        .eq("type", "LOI").ilike("title", "l'ensemble%")
        .order("date_scrutin", { ascending: false }).limit(30);
      const res: Ligne[] = [];
      for (const s of (data || []) as any[]) {
        const g = (s.group_results || []).find((x: any) => x.group_id === groupe.id);
        if (!g || g.pour + g.contre + g.abstention === 0) continue;   // le groupe n'a pas pris part
        // Position du groupe = celle de la majorité de ses votants.
        const position = g.pour >= g.contre && g.pour >= g.abstention ? "POUR" : g.contre >= g.abstention ? "CONTRE" : "ABSTENTION";
        const r = String(s.resultat || "").toLowerCase();
        res.push({ id: s.id, date: s.date_scrutin, titre: cleanTitle(s), position,
          adopte: /a adopté/.test(r) ? true : /n'a pas adopté|a rejeté/.test(r) ? false : null, dossier: null });
        if (res.length === 4) break;
      }
      // La fiche du texte quand le vote est relié à son dossier ; sinon la page des lois votées.
      if (res.length) {
        const { data: liens } = await supabase.from("legislative_scrutins").select("official_id, dossier_id").in("official_id", res.map(l => l.id));
        const parId = new Map((liens || []).map((l: any) => [l.official_id, l.dossier_id]));
        for (const l of res) l.dossier = (parId.get(l.id) as string) || null;
      }
      if (actif) setLignes(res);
    })().catch(() => { if (actif) setLignes([]); });
    return () => { actif = false; };
  }, [groupe?.id]);  // eslint-disable-line react-hooks/exhaustive-deps

  if (!groupe || !lignes || lignes.length === 0) return null;

  return (
    <section className="mt-8 rounded-3xl border border-blue-200 bg-gradient-to-br from-blue-50 via-white to-indigo-50 p-4 dark:border-blue-500/25 dark:from-slate-900 dark:via-slate-900 dark:to-indigo-950/40 md:p-5">
      <p className="text-[11px] font-black uppercase tracking-widest text-blue-700 dark:text-blue-300">Les promesses… et les actes</p>
      <h3 className="mt-1 flex items-center gap-2 text-[19px] font-black leading-snug text-foreground dark:text-white">
        <Landmark size={18} className="shrink-0 text-blue-700 dark:text-blue-300" /> Ce que vote son camp à l&apos;Assemblée
      </h3>
      <p className="mt-1 text-[13px] leading-snug text-muted-foreground">
        Derniers votes sur l&apos;ensemble d&apos;un texte du groupe <strong className="text-foreground">{groupe.label}</strong>
        {groupe.precision ? `, ${groupe.precision}` : ", le groupe de son parti"}. Position de la majorité de ses députés qui ont voté.
      </p>
      <ul className="mt-3 space-y-2">
        {lignes.map(l => {
          const p = POS[l.position];
          return (
            <li key={l.id}>
              <Link href={l.dossier ? `/lois/?dossier=${l.dossier}` : "/deputes/#adoptes"} onClick={() => void mesurerAction("pont_camp_loi")}
                className="group flex items-center gap-3 rounded-2xl border border-border bg-white p-3 transition hover:border-blue-300 dark:bg-slate-950/60">
                <span className={`flex w-[86px] shrink-0 flex-col items-center rounded-xl px-1.5 py-1.5 text-center text-[11px] font-black uppercase ${p.classe}`}>
                  <p.Icone size={15} strokeWidth={3} /> {p.mot}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 text-[14px] font-bold leading-snug text-foreground dark:text-white">{l.titre}</span>
                  <span className="mt-0.5 block text-[11.5px] font-semibold text-muted-foreground">
                    {dateCourte(l.date)}{l.adopte === true ? " · texte adopté" : l.adopte === false ? " · texte rejeté" : ""}
                  </span>
                </span>
                <ArrowRight size={16} className="shrink-0 text-muted-foreground transition group-hover:translate-x-0.5" />
              </Link>
            </li>
          );
        })}
      </ul>
      <Link href="/deputes/#adoptes" onClick={() => void mesurerAction("pont_camp_toutes_lois")}
        className="mt-3 inline-flex items-center gap-1.5 text-[13px] font-black text-blue-700 underline-offset-2 hover:underline dark:text-blue-300">
        Toutes les lois votées à l&apos;Assemblée <ArrowRight size={14} />
      </Link>
      {!isPremium && (
        <button type="button" onClick={() => ouvrir("camp_candidat")}
          className="mt-3 flex w-full items-center justify-between gap-2 rounded-2xl border border-amber-300/70 bg-amber-50 px-3.5 py-2.5 text-left text-[13px] font-bold text-amber-950 transition hover:bg-amber-100 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-200">
          <span className="flex items-center gap-2"><Bell size={15} className="shrink-0" /> Recevoir chaque texte voté par le camp de {nomCandidat}</span>
          <PastillePremium className="shrink-0" />
        </button>
      )}
    </section>
  );
}
