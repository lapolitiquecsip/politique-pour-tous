"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { Building2, Gavel, GraduationCap, HeartPulse, House, Landmark, Leaf, ScrollText, Shield, Briefcase, Wallet, type LucideIcon } from "lucide-react";
import { categoryLabel, type LegislativeCategory } from "@/lib/legislative";
import SaveLawButton from "@/components/lois/SaveLawButton";

export const ICONE_DOMAINE: Record<LegislativeCategory, LucideIcon> = {
  economy_finance: Wallet, social_labour: Briefcase, health: HeartPulse, education_culture: GraduationCap, environment_agriculture: Leaf,
  justice_security: Gavel, institutions: Landmark, defence_international: Shield, territories_housing: House, other: ScrollText,
};
export const IconeDomaine = ({ c, size = 18, className = "" }: { c: LegislativeCategory; size?: number; className?: string }) => {
  const I = ICONE_DOMAINE[c] ?? Building2;
  return <I size={size} className={className} aria-hidden="true" />;
};

/** Une loi dans une liste verticale : toute la ligne s'ouvre. Le lien mène à la page du texte (moteurs, nouvel onglet). */
export default function LigneLoi({ id, titre, bref, date, categorie, etat, onOuvrir }: {
  id: string; titre: string; bref?: string; date: string; categorie?: LegislativeCategory | null; etat?: ReactNode; onOuvrir: () => void;
}) {
  return (
    <li className="relative flex items-start gap-1">
      <Link href={`/lois/texte/${id}/`} prefetch={false}
        onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return; e.preventDefault(); onOuvrir(); }}
        className="group min-w-0 flex-1 py-4">
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted-foreground">
          <span>{date}</span>{" "}
          {categorie && <span className="inline-flex items-center gap-1.5"><IconeDomaine c={categorie} size={14} />{categoryLabel(categorie)}</span>}{" "}
          {etat}
        </span>{" "}
        <span className="mt-1 block text-[17px] font-bold leading-snug text-foreground underline-offset-4 group-hover:underline">{titre}</span>{" "}
        {bref && <span className="mt-1 line-clamp-2 text-[14.5px] leading-relaxed text-muted-foreground">{bref}</span>}
      </Link>{" "}
      <SaveLawButton itemId={id} className="mt-3 h-11 w-11 shrink-0" />
    </li>
  );
}
