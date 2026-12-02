"use client";

import { useState } from "react";
import { Check, Copy, Link2 } from "lucide-react";
import { LIENS_SUIVI, lienConnu, lienDeSuivi, reseauDe, type Reseau } from "@/lib/liens-suivi";

/**
 * /admin/statistiques — les liens de suivi des réseaux sociaux (02/12/2026) : pour chaque lien posé
 * sur LinkedIn, Instagram ou TikTok, les visites qu'il amène et ce qu'elles donnent. Les chiffres
 * viennent de statistiques_site (clé « liens ») ; les liens de la liste sont tous affichés, même à
 * zéro, pour qu'Hippolyte puisse les copier.
 */
type Chiffres = { via: string; sessions: number; visiteurs: number; vues: number; duree_moyenne: number | null; inscriptions: number; clics_offres: number; clics_paiement: number; paiements: number };

const RESEAUX: (Reseau | "Autres")[] = ["LinkedIn", "Instagram", "TikTok", "Autres"];
const TEINTES: Record<string, string> = { LinkedIn: "text-sky-700", Instagram: "text-pink-600", TikTok: "text-slate-900", Autres: "text-slate-500" };
const nb = (n: number | null | undefined) => (n ?? 0).toLocaleString("fr-FR");
const duree = (s: number | null | undefined) => (s == null ? "—" : s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, "0")}`);

function Copier({ texte }: { texte: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button type="button" title={texte}
      onClick={() => { void navigator.clipboard?.writeText(texte).then(() => { setOk(true); setTimeout(() => setOk(false), 1500); }); }}
      className="inline-flex items-center gap-1 rounded-full border border-slate-200 px-2.5 py-1 text-[11px] font-bold text-slate-600 transition hover:bg-slate-50">
      {ok ? <Check size={12} className="text-emerald-600" /> : <Copy size={12} />} {ok ? "Copié" : "Copier le lien"}
    </button>
  );
}

export default function LiensSuiviAdmin({ liens, disponible }: { liens: Chiffres[] | undefined; disponible: boolean }) {
  const parCode = new Map((liens ?? []).map(l => [l.via, l]));
  const codes = [...LIENS_SUIVI.map(l => l.code), ...(liens ?? []).map(l => l.via).filter(c => !lienConnu(c))];
  const vide = (via: string): Chiffres => ({ via, sessions: 0, visiteurs: 0, vues: 0, duree_moyenne: null, inscriptions: 0, clics_offres: 0, clics_paiement: 0, paiements: 0 });

  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-1 flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-[12px] font-black uppercase tracking-widest text-slate-600"><Link2 size={15} /> Liens de suivi des réseaux sociaux</h2>
      </div>{" "}
      <p className="mb-4 text-xs leading-relaxed text-slate-500">
        Un lien par endroit : copie-le et colle-le à l&apos;endroit indiqué. « Visites » = arrivées par ce lien ; inscriptions et paiements = faits
        pendant la visite ou dans les 30 jours. Pour un post vers une page précise, ajoute <code className="rounded bg-slate-100 px-1">?via=li-post</code> à
        l&apos;adresse de la page.
      </p>{" "}
      {!disponible && (
        <p className="mb-4 rounded-2xl bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-800">
          Les liens sont déjà relevés à l&apos;arrivée, mais la base n&apos;enregistre pas encore leur code : les chiffres s&apos;afficheront après sa mise à jour.
        </p>
      )}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[860px] text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-left text-[10px] font-black uppercase tracking-widest text-slate-400">
              <th className="py-2">Endroit</th><th className="text-right">Visites</th><th className="text-right">Visiteurs</th><th className="text-right">Pages / visite</th>
              <th className="text-right">Temps moyen</th><th className="text-right">Inscriptions</th><th className="text-right">Vers le paiement</th><th className="text-right">Paiements</th><th className="pl-3" />
            </tr>
          </thead>
          {RESEAUX.map(reseau => {
            const lignes = codes.filter(c => reseauDe(c) === reseau).map(c => parCode.get(c) ?? vide(c));
            if (!lignes.length) return null;
            const total = lignes.reduce((t, l) => ({ ...t, sessions: t.sessions + l.sessions, visiteurs: t.visiteurs + l.visiteurs, vues: t.vues + l.vues, inscriptions: t.inscriptions + l.inscriptions, clics_paiement: t.clics_paiement + l.clics_paiement, paiements: t.paiements + l.paiements }), vide(reseau));
            return (
              <tbody key={reseau} className="divide-y divide-slate-100">
                <tr className="bg-slate-50">
                  <td className={`py-2 pl-2 text-xs font-black uppercase tracking-widest ${TEINTES[reseau]}`}>{reseau}</td>
                  <td className="text-right font-bold tabular-nums">{nb(total.sessions)}</td>
                  <td className="text-right font-bold tabular-nums">{nb(total.visiteurs)}</td>
                  <td className="text-right tabular-nums text-slate-500">{total.sessions ? (total.vues / total.sessions).toFixed(1).replace(".", ",") : "—"}</td>
                  <td />
                  <td className="text-right font-bold tabular-nums">{nb(total.inscriptions)}</td>
                  <td className="text-right font-bold tabular-nums">{nb(total.clics_paiement)}</td>
                  <td className="text-right font-bold tabular-nums text-emerald-700">{nb(total.paiements)}</td>
                  <td />
                </tr>
                {lignes.map(l => {
                  const connu = lienConnu(l.via);
                  return (
                    <tr key={l.via}>
                      <td className="py-2.5 pl-2">
                        <span className="font-semibold text-slate-800">{connu?.endroit ?? l.via}</span>{" "}
                        <span className="ml-1 font-mono text-[11px] text-slate-400">via={l.via}</span>
                        {connu && <span className="block text-xs text-slate-400">{connu.ou}</span>}
                      </td>
                      <td className="text-right tabular-nums">{nb(l.sessions)}</td>
                      <td className="text-right tabular-nums">{nb(l.visiteurs)}</td>
                      <td className="text-right tabular-nums text-slate-500">{l.sessions ? (l.vues / l.sessions).toFixed(1).replace(".", ",") : "—"}</td>
                      <td className="text-right tabular-nums text-slate-500">{duree(l.duree_moyenne)}</td>
                      <td className="text-right tabular-nums">{nb(l.inscriptions)}</td>
                      <td className="text-right tabular-nums">{nb(l.clics_paiement)}</td>
                      <td className="text-right font-bold tabular-nums text-emerald-700">{nb(l.paiements)}</td>
                      <td className="pl-3 text-right"><Copier texte={lienDeSuivi(l.via)} /></td>
                    </tr>
                  );
                })}
              </tbody>
            );
          })}
        </table>
      </div>
    </section>
  );
}
