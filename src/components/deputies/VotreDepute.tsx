"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Bell, Check, Loader2, MapPin, Minus, X } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { api } from "@/lib/api";
import { deputyPhotoSources } from "@/lib/initiators";
import { mesurerAction } from "@/lib/mesure";
import { usePremium } from "@/lib/hooks/usePremium";
import { useEssaiPremium, PastillePremium } from "@/components/premium/useEssaiPremium";

/**
 * « Votre député » en un code postal (14/12/2026) — le moment « c'est MON élu » du parcours.
 *
 * Code postal → commune(s) → circonscription(s) → député(s) en fonction. La correspondance est
 * calculée une fois pour toutes (contours officiels des circonscriptions 2024 croisés avec ceux des
 * communes) et servie en petits fichiers statiques : /donnees/cp/<2 premiers chiffres>.json.
 * Une commune partagée entre plusieurs circonscriptions (grandes villes) affiche ses députés.
 *
 * `dossierId` : sur une fiche de loi, on affiche en plus CE QU'IL A VOTÉ sur ce texte.
 * Le code postal est retenu (localStorage) : la question n'est posée qu'une fois sur tout le site.
 */

type Commune = { n: string; i: string; c: string; d: string; k: number[] };
type Depute = { slug: string; first_name: string; last_name: string; party: string | null; party_color: string | null;
  an_id: string | null; photo_url: string | null; participation_rate: number | null; constituency_number: number | null; department: string };
type Vote = { position: string; scrutin: string; titre: string; ensemble: boolean; autres: number };

const CLE_CP = "lpcs.code-postal";
const cacheCp = new Map<string, Promise<Record<string, Commune[]> | null>>();
const lireCp = (cp: string) => {
  const pre = cp.slice(0, 2);
  if (!cacheCp.has(pre)) cacheCp.set(pre, fetch(`/donnees/cp/${pre}.json`).then(r => (r.ok ? r.json() : null)).catch(() => null));
  return cacheCp.get(pre)!;
};

const POSITION: Record<string, { mot: string; classe: string; Icone: typeof Check }> = {
  POUR: { mot: "a voté POUR", classe: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300", Icone: Check },
  CONTRE: { mot: "a voté CONTRE", classe: "bg-rose-100 text-rose-800 dark:bg-rose-500/15 dark:text-rose-300", Icone: X },
  ABSTENTION: { mot: "s'est abstenu(e) sur", classe: "bg-amber-100 text-amber-900 dark:bg-amber-500/15 dark:text-amber-200", Icone: Minus },
  NON_VOTANT: { mot: "n'a pas pris part au vote", classe: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300", Icone: Minus },
};

function Photo({ d }: { d: Depute }) {
  const sources = useMemo(() => deputyPhotoSources(d.an_id, d.slug, d.photo_url), [d]);
  const [i, setI] = useState(0);
  if (i >= sources.length) {
    return <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-slate-200 text-sm font-black text-slate-600 dark:bg-slate-700 dark:text-slate-200">{d.first_name[0]}{d.last_name[0]}</span>;
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={sources[i]} alt="" onError={() => setI(i + 1)} className="h-14 w-14 shrink-0 rounded-2xl object-cover object-top" />;
}

export default function VotreDepute({ dossierId, titre, source }: { dossierId?: string | null; titre?: string; source: string }) {
  const { isPremium } = usePremium();
  const { ouvrir, fenetre } = useEssaiPremium();
  const [cp, setCp] = useState("");
  const [communes, setCommunes] = useState<Commune[] | null>(null);
  const [commune, setCommune] = useState<Commune | null>(null);
  const [deputes, setDeputes] = useState<Depute[] | null>(null);
  const [votes, setVotes] = useState<Record<string, Vote | null>>({});
  const [etat, setEtat] = useState<"" | "charge" | "inconnu">("");

  // Code postal déjà donné ailleurs sur le site : on répond tout de suite.
  useEffect(() => {
    try { const s = localStorage.getItem(CLE_CP); if (s && /^\d{5}$/.test(s)) void chercher(s, true); } catch { /* rien */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function chercher(valeur: string, auto = false) {
    setCp(valeur); setCommunes(null); setCommune(null); setDeputes(null);
    if (!/^\d{5}$/.test(valeur)) return;
    setEtat("charge");
    const table = await lireCp(valeur);
    const liste = table?.[valeur] ?? [];
    if (!liste.length) { setEtat("inconnu"); return; }
    setEtat("");
    try { localStorage.setItem(CLE_CP, valeur); } catch { /* rien */ }
    if (!auto) void mesurerAction(`depute_cp:${source}`);
    setCommunes(liste);
    if (liste.length === 1) void choisir(liste[0]);
  }

  async function choisir(c: Commune) {
    setCommune(c); setDeputes(null); setEtat("charge");
    let q = supabase.from("deputies")
      .select("slug, first_name, last_name, party, party_color, an_id, photo_url, participation_rate, constituency_number, department")
      .eq("department", c.d).neq("sitting", false);
    if (c.k.length) q = q.in("constituency_number", c.k);
    const { data } = await q.order("constituency_number");
    const liste = (data || []) as Depute[];
    setDeputes(liste); setEtat("");
    if (dossierId && liste.length) void lireVotes(liste);
  }

  async function lireVotes(liste: Depute[]) {
    const scrutins = ((await api.getDossierScrutins(dossierId!)) as any[]).filter(s => s.chamber === "AN" && s.official_id);
    if (!scrutins.length) { setVotes(Object.fromEntries(liste.map(d => [d.slug, null]))); return; }
    // Le vote qui compte : le dernier vote sur « l'ensemble » du texte. Jamais un amendement présenté
    // comme s'il s'agissait du texte entier : sans vote final, on dit combien de votes partiels il y a eu.
    const tri = [...scrutins].sort((a, b) => String(b.voted_at).localeCompare(String(a.voted_at)));
    const final = tri.find(s => /ensemble/i.test(s.title || ""));
    const ids = tri.map(s => s.official_id).slice(0, 60);
    const anIds = liste.map(d => d.an_id).filter(Boolean) as string[];
    const { data } = await supabase.from("deputy_votes").select("deputy_an_id, scrutin_id, position").in("deputy_an_id", anIds).in("scrutin_id", ids);
    const res: Record<string, Vote | null> = {};
    for (const d of liste) {
      const siens = (data || []).filter((v: any) => v.deputy_an_id === d.an_id && v.position !== "NON_VOTANT");
      if (final) {
        const v = siens.find((x: any) => x.scrutin_id === final.official_id) as any;
        res[d.slug] = { position: v ? v.position : "ABSENT", scrutin: final.official_id, titre: final.title || "", ensemble: true, autres: 0 };
      } else {
        res[d.slug] = { position: "PARTIEL", scrutin: siens[0]?.scrutin_id || "", titre: "", ensemble: false, autres: siens.length };
      }
    }
    setVotes(res);
  }

  return (
    <section className="rounded-3xl border border-blue-200 bg-gradient-to-br from-blue-50 via-white to-indigo-50 p-4 shadow-sm dark:border-blue-500/25 dark:from-slate-900 dark:via-slate-900 dark:to-indigo-950/40 sm:p-5">
      {fenetre}
      <h2 className="flex items-center gap-2 text-[17px] font-black leading-snug text-foreground dark:text-white">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 text-white"><MapPin size={16} /></span>
        {titre ?? (dossierId ? "Et votre député, qu'a-t-il voté ?" : "Qui est votre député ?")}
      </h2>
      <form className="mt-3 flex gap-2" onSubmit={e => { e.preventDefault(); void chercher(cp); }}>
        <input value={cp} onChange={e => { const v = e.target.value.replace(/\D/g, "").slice(0, 5); setCp(v); if (v.length === 5) void chercher(v); }}
          inputMode="numeric" autoComplete="postal-code" placeholder="Votre code postal" aria-label="Votre code postal"
          className="min-w-0 flex-1 rounded-2xl border border-border bg-white px-4 py-3 text-[16px] font-semibold tracking-wide text-foreground outline-none ring-blue-400/40 placeholder:font-medium placeholder:text-slate-400 focus:ring-4 dark:bg-slate-950" />
        <button type="submit" className="inline-flex shrink-0 items-center gap-1.5 rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 px-4 py-3 text-[15px] font-bold text-white shadow-md transition active:scale-[0.98]">
          {etat === "charge" ? <Loader2 size={16} className="animate-spin" /> : <>Voir <ArrowRight size={16} /></>}
        </button>
      </form>
      {etat === "inconnu" && <p className="mt-2 text-[13px] text-rose-600">Code postal introuvable. Vérifiez les 5 chiffres.</p>}

      {communes && communes.length > 1 && !commune && (
        <div className="mt-3">
          <p className="text-[13px] font-semibold text-muted-foreground">Quelle commune ?</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {communes.map(c => (
              <button key={c.i} type="button" onClick={() => void choisir(c)}
                className="rounded-full border border-border bg-white px-3 py-1.5 text-[13px] font-semibold text-foreground transition hover:border-blue-400 dark:bg-slate-900">{c.n}</button>
            ))}
          </div>
        </div>
      )}

      {commune && deputes && (
        <div className="mt-3 space-y-2.5">
          {deputes.length > 1 && (
            <p className="text-[12.5px] text-muted-foreground">{commune.n} est partagée entre {deputes.length} circonscriptions : voici ses députés.</p>
          )}
          {deputes.length === 0 && <p className="text-[13px] text-muted-foreground">Aucun député en fonction trouvé pour {commune.n} (siège vacant ?).</p>}
          {deputes.map(d => {
            const v = votes[d.slug];
            const pos = v ? POSITION[v.position] ?? POSITION.NON_VOTANT : null;
            return (
              <div key={d.slug} className="rounded-2xl border border-border bg-white p-3 dark:bg-slate-950/60">
                <Link href={`/deputes/${d.slug}/${v?.scrutin ? `?vote=${encodeURIComponent(v.scrutin)}` : ""}`} onClick={() => void mesurerAction(`depute_fiche:${source}`)}
                  className="group flex items-center gap-3">
                  <Photo d={d} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15.5px] font-black leading-tight text-foreground dark:text-white">{d.first_name} {d.last_name}</span>
                    <span className="mt-0.5 block truncate text-[12.5px] font-semibold" style={{ color: d.party_color || undefined }}>{d.party}</span>
                    <span className="block text-[12px] text-muted-foreground">
                      {d.constituency_number ? `${d.constituency_number}${d.constituency_number === 1 ? "re" : "e"} circ. · ` : ""}{d.department}
                    </span>
                  </span>
                  <ArrowRight size={18} className="shrink-0 text-muted-foreground transition group-hover:translate-x-0.5" />
                </Link>
                {dossierId && (
                  <div className="mt-2.5">
                    {v === undefined && <div className="h-8 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />}
                    {v === null && <p className="rounded-xl bg-slate-50 px-3 py-2 text-[12.5px] text-muted-foreground dark:bg-slate-900">Pas de vote nominatif de l&apos;Assemblée sur ce texte (vote à main levée ou texte pas encore voté).</p>}
                    {v && v.position === "PARTIEL" && (
                      <p className="rounded-xl bg-slate-50 px-3 py-2 text-[12.5px] text-muted-foreground dark:bg-slate-900">
                        Pas encore de vote final nominatif sur ce texte.{v.autres > 0 ? ` ${d.first_name} ${d.last_name} a pris part à ${v.autres} vote${v.autres > 1 ? "s" : ""} sur ses articles ou amendements : détail sur sa fiche.` : ""}
                      </p>
                    )}
                    {v && v.position === "ABSENT" && (
                      <p className="rounded-xl bg-slate-50 px-3 py-2 text-[13px] font-semibold text-slate-700 dark:bg-slate-900 dark:text-slate-300">
                        {d.first_name} {d.last_name} n&apos;a pas pris part au vote sur l&apos;ensemble du texte.
                      </p>
                    )}
                    {v && pos && v.position !== "PARTIEL" && v.position !== "ABSENT" && (
                      <p className={`flex items-center gap-2 rounded-xl px-3 py-2 text-[13.5px] font-bold ${pos.classe}`}>
                        <pos.Icone size={15} strokeWidth={3} /> <span>{`${d.first_name} ${d.last_name} ${pos.mot} l'ensemble du texte`}</span>
                      </p>
                    )}
                  </div>
                )}
                {!isPremium && (
                  <Link href="/mon-brief/" onClick={() => void mesurerAction(`brief_cta:${source}`)}
                    className="mt-2.5 flex w-full items-center justify-between gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-left text-[12.5px] font-bold text-indigo-950 transition hover:bg-indigo-100 dark:border-indigo-400/30 dark:bg-indigo-400/10 dark:text-indigo-100">
                    <span>Ses votes chaque samedi dans votre brief</span>
                    <span className="rounded-full bg-indigo-600 px-2 py-0.5 text-[10.5px] font-black uppercase tracking-wide text-white">Gratuit</span>
                  </Link>
                )}
                {!isPremium && (
                  <button type="button" onClick={() => ouvrir(`alerte_depute:${source}`)}
                    className="mt-2.5 flex w-full items-center justify-between gap-2 rounded-xl border border-amber-300/70 bg-amber-50 px-3 py-2 text-left text-[12.5px] font-bold text-amber-950 transition hover:bg-amber-100 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-200">
                    <span className="flex items-center gap-2"><Bell size={14} /> Être alerté à chacun de ses votes</span>
                    <PastillePremium />
                  </button>
                )}
              </div>
            );
          })}
          {communes && communes.length > 1 && (
            <button type="button" onClick={() => { setCommune(null); setDeputes(null); }} className="text-[12.5px] font-semibold text-blue-700 underline underline-offset-4 dark:text-blue-300">Changer de commune</button>
          )}
        </div>
      )}
    </section>
  );
}
