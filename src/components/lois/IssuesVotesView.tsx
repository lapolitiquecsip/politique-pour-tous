"use client";

import { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { AN_GROUPS_ORDERED } from "@/lib/data/partyGroups";
import { Loader2, CheckCircle2, XCircle } from "lucide-react";

const MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juill.", "août", "sept.", "oct.", "nov.", "déc."];
const frDate = (d?: string | null) => { const m = String(d || "").match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${+m[3]} ${MOIS[+m[2] - 1]} ${m[1]}` : ""; };
const cleanTitle = (t?: string | null, objet?: string | null) => {
  const base = (objet && objet.length > 8 ? objet : t) || "";
  return base.replace(/^l'ensemble (de |du |de la |des )?(la |le |les )?/i, "").replace(/^(projet|proposition) de loi\s*/i, "").trim().replace(/^\w/, c => c.toUpperCase());
};

type Vote = { id: string; title: string; objet: string; date: string; resultat: string; issues: string[]; groups: { po: string; pour: number; contre: number; abstention: number; total: number }[] };

// Position d'un groupe sur un vote : majorité pour / contre / abstention.
function groupPos(g?: { pour: number; contre: number; abstention: number; total: number }) {
  if (!g || !g.total) return null;
  if (g.pour > g.contre) return "pour" as const;
  if (g.contre > g.pour) return "contre" as const;
  return "abst" as const;
}
const POS_CLS = { pour: "bg-emerald-700 text-white", contre: "bg-rose-700 text-white", abst: "bg-slate-200 text-slate-800 dark:bg-slate-700 dark:text-slate-100" };

// Vue ENJEUX : on entre par thème et on voit les VOTES CLÉS (votes solennels) + comment chaque
// groupe de l'Assemblée a voté. Inspiré de leurs-votes.fr, sur données officielles.
export default function IssuesVotesView() {
  const [votes, setVotes] = useState<Vote[] | null>(null);
  const [issues, setIssues] = useState<any[]>([]);
  const [sel, setSel] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      const [v, i] = await Promise.all([api.getKeyVotes(), api.getIssues()]);
      if (active) { setVotes(v as Vote[]); setIssues(i as any[]); }
    })();
    return () => { active = false; };
  }, []);

  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const v of votes || []) for (const iss of v.issues) m.set(iss, (m.get(iss) || 0) + 1);
    return m;
  }, [votes]);

  const activeIssues = useMemo(() => issues.filter(i => (counts.get(i.slug) || 0) >= 2), [issues, counts]);
  const current = sel || activeIssues[0]?.slug || null;
  const filtered = useMemo(() => (votes || []).filter(v => current && v.issues.includes(current)), [votes, current]);

  if (!votes) return <div className="flex justify-center py-24"><Loader2 className="animate-spin text-red-700 dark:text-red-400" /></div>;
  if (activeIssues.length === 0) return <div className="mt-8 rounded-2xl bg-muted p-8 text-center text-muted-foreground">Les votes par enjeu seront disponibles très bientôt.</div>;

  const camp = (v: Vote, p: "pour" | "contre" | "abst") => AN_GROUPS_ORDERED.filter((g) => groupPos(v.groups.find((x) => x.po === g.po)) === p).map((g) => g.short);
  return (
    <div className="mt-6">
      <h2 className="font-staatliches text-[30px] uppercase leading-none tracking-tight text-foreground md:text-4xl">Qui vote quoi à l&apos;Assemblée</h2>{" "}
      <p className="mt-1.5 text-[14.5px] leading-relaxed text-muted-foreground">Choisissez un sujet : les votes sur l&apos;ensemble d&apos;un texte, et le choix de chaque groupe.</p>{" "}
      <div className="sticky top-16 z-20 -mx-4 mt-3 border-b border-border bg-background/95 backdrop-blur">
        <div role="group" aria-label="Sujet" className="flex gap-2 overflow-x-auto px-4 py-2.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:flex-wrap">
          {activeIssues.map(i => {
            const on = i.slug === current;
            return (
              <button key={i.slug} type="button" aria-pressed={on} onClick={() => setSel(i.slug)}
                className={`min-h-[44px] shrink-0 whitespace-nowrap rounded-full border px-4 text-[14.5px] font-semibold ${on ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-foreground"}`}>
                {i.title} <span className={on ? "opacity-80" : "text-muted-foreground"}>{counts.get(i.slug)}</span>
              </button>
            );
          })}
        </div>
      </div>{" "}
      <ul className="mt-2 divide-y divide-border">
        {filtered.map(v => {
          const adopte = /adopt/i.test(v.resultat || "");
          return (
            <li key={v.id} className="py-5">
              <p className="flex flex-wrap items-center gap-x-3 text-[13px] text-muted-foreground">
                <span>{frDate(v.date)}</span>{" "}
                <span className="inline-flex items-center gap-1 font-bold text-foreground">{adopte ? <CheckCircle2 size={14} className="text-emerald-700 dark:text-emerald-400" /> : <XCircle size={14} className="text-rose-600 dark:text-rose-400" />}{adopte ? "Adopté" : "Rejeté"}</span>
              </p>{" "}
              <h3 className="mt-1 text-[17px] font-bold leading-snug text-foreground">{cleanTitle(v.title, v.objet)}</h3>{" "}
              <dl className="mt-3 space-y-2">
                {([["pour", "Pour"], ["contre", "Contre"], ["abst", "Abstention"]] as const).map(([p, nom]) => {
                  const L = camp(v, p);
                  return L.length ? (
                    <div key={p} className="flex gap-3">
                      <dt className="w-[82px] shrink-0 pt-1 text-[14px] font-bold text-foreground">{nom}</dt>{" "}
                      <dd className="flex flex-wrap gap-1.5">{L.map(g => <span key={g} className={`rounded-lg px-2.5 py-1 text-[13px] font-bold ${POS_CLS[p]}`}>{g}</span>)}</dd>
                    </div>
                  ) : null;
                })}
              </dl>
            </li>
          );
        })}
      </ul>{" "}
      <p className="mt-6 text-[13px] leading-relaxed text-muted-foreground">Source : données ouvertes de l&apos;Assemblée nationale. Un groupe est classé selon le vote majoritaire de ses députés.</p>
    </div>
  );
}
