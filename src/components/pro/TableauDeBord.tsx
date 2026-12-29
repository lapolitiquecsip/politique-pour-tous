"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Bell, BellRing, CalendarDays, Mail, MapPin, Users, Video } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { api } from "@/lib/api";
import MentionIA from "@/components/shared/MentionIA";
import AlertesListe from "./AlertesListe";
import PastilleRubrique from "./PastilleRubrique";
import type { IdOnglet } from "./rubriques";

const CLE_VISITE_AMDT = "lpcs_amendements_visite";
const jourLong = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
type Rdv = { id: string; date: string; title: string; short_title: string | null; institution: string; etat: string | null; lieu: string | null; ouverte_presse: boolean | null; filmee: boolean | null };
const heureDe = (t: string) => { const m = t.match(/^\[(\d{1,2})[h:](\d{2})\]/); return m ? `${m[1].padStart(2, "0")}:${m[2]}` : /^\[le soir/i.test(t) ? "Soir" : ""; };
type VeilleCourte = { id: string; intitule: string; mots_cles: string[]; actif: boolean };
const NB_RDV = 6;

/** « Aujourd'hui » : quatre repères, ce qui concerne l'abonné, puis ce qui vient. */
export default function TableauDeBord({ userId, nbSuivis, ouvrir, lancer, surNonLues: remonter }: {
  userId: string; nbSuivis: number; ouvrir: (id: IdOnglet, ancre?: string) => void; lancer: (id: IdOnglet, q: string) => void; surNonLues: (n: number) => void;
}) {
  const [nonLues, setNonLues] = useState<number | null>(null);
  const [prefs, setPrefs] = useState<{ emails: number; ville: boolean } | null>(null);
  const [veilles, setVeilles] = useState<VeilleCourte[] | null>(null);
  const [jo, setJo] = useState<{ date: string; n: number; digest: string | null } | null>(null);
  const [com, setCom] = useState<{ date: string; n: number } | null>(null);
  const [amdt, setAmdt] = useState<{ n: number; depuis: boolean; dernier: string | null } | null>(null);
  const [rdv, setRdv] = useState<Rdv[] | null>(null);
  const [sujet, setSujet] = useState("");
  const surNonLues = useCallback((n: number) => { setNonLues(n); remonter(n); }, [remonter]);

  useEffect(() => {
    let vivant = true;
    supabase.from("user_preferences").select("abonnements_pro, city").eq("user_id", userId).maybeSingle()
      .then(({ data }) => { if (vivant) setPrefs({ emails: Object.values((data?.abonnements_pro as Record<string, string>) || {}).filter(v => v && v !== "aucun").length, ville: !!data?.city }); });
    supabase.from("veilles").select("id, intitule, mots_cles, actif").eq("user_id", userId).order("cree_le", { ascending: false })
      .then(({ data }) => { if (vivant) setVeilles((data as VeilleCourte[]) || []); });
    api.getJorfEditions(1).then(r => { const e = r?.[0] as { date: string; text_count: number; digest: string | null } | undefined; if (vivant && e) setJo({ date: e.date, n: e.text_count, digest: e.digest }); }).catch(() => {});
    api.getCommissionDays(80).then(r => { if (vivant && r[0]) setCom({ date: r[0].date, n: r[0].total }); }).catch(() => {});
    supabase.from("events").select("id, date, title, short_title, institution, etat, lieu, ouverte_presse, filmee").gte("date", new Date().toLocaleDateString("en-CA")).order("date").limit(40)
      .then(({ data }) => { if (vivant) setRdv(((data as Rdv[]) || []).filter(e => !/annul|supprim/i.test(e.etat || ""))
        .sort((a, b) => a.date.slice(0, 10).localeCompare(b.date.slice(0, 10)) || (heureDe(a.title) || "99").localeCompare(heureDe(b.title) || "99"))); });
    let visite: string | null = null;
    try { visite = localStorage.getItem(CLE_VISITE_AMDT); } catch { /* navigation privée */ }
    Promise.all([
      supabase.from("amendements_an").select("uid", { count: "exact", head: true }).gt("vu_le", visite || new Date(Date.now() - 864e5).toISOString()),
      supabase.from("amendements_an").select("vu_le").order("vu_le", { ascending: false }).limit(1),
    ]).then(([{ count }, { data }]) => { if (vivant) setAmdt({ n: count ?? 0, depuis: !!visite, dernier: data?.[0]?.vu_le ?? null }); });
    return () => { vivant = false; };
  }, [userId]);

  const etapes = prefs ? [
    { fait: prefs.emails > 0, titre: "Choisir vos e-mails", Icone: Mail, aller: () => ouvrir("preferences", "emails-pro") },
    { fait: nbSuivis > 0, titre: "Suivre vos élus", Icone: Users, href: "/deputes" },
    { fait: prefs.ville, titre: "Indiquer votre commune", Icone: MapPin, aller: () => ouvrir("preferences", "profil") },
  ].filter(e => !e.fait) : [];

  return (
    <div className="space-y-4 lg:space-y-5">
      {/* Quatre repères : chacun mène à sa rubrique. */}
      <div className="carte-pro grid grid-cols-2 overflow-hidden lg:grid-cols-4">
        <Repere titre="Alertes non lues" chiffre={nonLues} legende={nonLues ? "à parcourir ci-dessous" : "vous êtes à jour"}
          onClick={() => document.getElementById("alertes")?.scrollIntoView({ behavior: "smooth", block: "start" })} />
        <Repere id="amendements" titre="Amendements" chiffre={amdt?.n} legende={amdt && !amdt.n && amdt.dernier ? `aucun depuis le ${new Date(amdt.dernier).toLocaleDateString("fr-FR", { day: "numeric", month: "long" })}` : amdt?.depuis ? "nouveaux depuis votre visite" : "repérés en 24 heures"} onClick={() => ouvrir("amendements")} />
        <Repere id="journal-officiel" titre="Journal officiel" chiffre={jo?.n} legende={jo ? `textes, ${jourLong(jo.date)}` : ""} onClick={() => ouvrir("journal-officiel")} />
        <Repere id="commissions" titre="Commissions" chiffre={com?.n} legende={com ? `réunion${com.n > 1 ? "s" : ""}, ${jourLong(com.date)}` : ""} onClick={() => ouvrir("commissions")} />
      </div>{" "}

      <div className="grid gap-4 lg:gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-4 lg:space-y-5">
          <div id="alertes" className="scroll-mt-32"><AlertesListe userId={userId} surNonLues={surNonLues} /></div>{" "}
          {jo?.digest && (
            <section className="carte-pro p-4 md:p-5">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <h3 className="titre-pro flex items-center gap-2.5"><PastilleRubrique id="journal-officiel" taille={26} /> L&apos;essentiel du Journal officiel</h3>{" "}
                <button type="button" onClick={() => ouvrir("journal-officiel")} className="lien-pro">Lire l&apos;édition <ArrowRight size={14} /></button>
              </div>{" "}
              <p className="mt-2 line-clamp-6 md:line-clamp-none max-w-[88ch] text-[14.5px] leading-relaxed text-white/80">{jo.digest}</p>{" "}
              <MentionIA sombre source={{ libelle: "sommaire officiel de l'édition" }} />
            </section>
          )}
        </div>{" "}

        <div className="grid min-w-0 content-start gap-4 md:grid-cols-2 lg:gap-5 xl:grid-cols-1">
          <section className="carte-pro p-4 md:p-5">
            <div className="flex items-center justify-between gap-3">
              <h3 className="titre-pro flex items-center gap-2.5"><PastilleRubrique id="veilles" taille={26} /> Mes veilles</h3>{" "}
              {!!veilles?.length && <button type="button" onClick={() => ouvrir("veilles")} className="lien-pro">Gérer <ArrowRight size={14} /></button>}
            </div>{" "}
            {veilles && veilles.length > 0 ? (
              <ul className="mt-2 divide-y divide-white/[0.07]">
                {veilles.slice(0, 5).map(v => (
                  <li key={v.id} className="flex items-start gap-2.5 py-2.5">
                    <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${v.actif ? "bg-emerald-400" : "bg-white/30"}`}><span className="sr-only">{v.actif ? "Active" : "En pause"}</span></span>{" "}
                    <span className="min-w-0"><span className="block text-[14px] font-semibold leading-snug text-white">{v.intitule}</span>{" "}<span className="block truncate text-[12.5px] text-white/60">{v.mots_cles.join(", ")}</span></span>
                  </li>
                ))}
              </ul>
            ) : veilles && (
              <form onSubmit={e => { e.preventDefault(); if (sujet.trim().length >= 3) lancer("veilles", sujet.trim()); }}>
                <p className="mt-1.5 text-[13.5px] leading-relaxed text-white/70">Écrivez votre sujet : vous serez prévenu dès qu&apos;il apparaît au Parlement ou au Journal officiel.</p>{" "}
                <input value={sujet} onChange={e => setSujet(e.target.value)} maxLength={300} aria-label="Sujet à surveiller" placeholder="Ex. : le reste à charge en Ehpad"
                  className="mt-3 min-h-[44px] w-full rounded-lg border border-white/[0.14] bg-white/[0.05] px-3 text-[16px] text-white placeholder-white/50 focus:border-fuchsia-400/60 focus:outline-none lg:text-[14px]" />{" "}
                <button type="submit" disabled={sujet.trim().length < 3} className="bouton-pro mt-2 w-full"><BellRing size={16} /> Surveiller ce sujet</button>
              </form>
            )}
          </section>{" "}

          <section className="carte-pro p-4 md:p-5">
            <div className="flex items-center justify-between gap-3">
              <h3 className="titre-pro flex items-center gap-2.5"><span aria-hidden className="flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-cyan-500 to-cyan-800 text-white" ><CalendarDays size={16} /></span> À venir au Parlement</h3>{" "}
              <Link href="/calendrier" className="lien-pro">Calendrier <ArrowRight size={14} /></Link>
            </div>{" "}
            {rdv && !rdv.length && <p className="mt-2 text-[13.5px] text-white/65">Aucune réunion annoncée pour le moment.</p>}
            <ul className="mt-1">
              {(rdv || []).slice(0, NB_RDV).map((e, i, l) => {
                const jour = String(e.date).slice(0, 10);
                return (
                  <li key={e.id}>
                    {(i === 0 || String(l[i - 1].date).slice(0, 10) !== jour) && <p className="mt-3 text-[13px] font-semibold text-fuchsia-300 first-letter:uppercase">{jourLong(jour)}</p>}
                    <div className="flex gap-3 border-b border-white/[0.07] py-2.5">
                      <span className="w-10 shrink-0 pt-px text-[13px] font-semibold tabular-nums text-white/80">{heureDe(e.title)}</span>{" "}
                      <span className="min-w-0">
                        <span className="line-clamp-3 text-[13.5px] leading-snug text-white">{e.short_title || e.title.replace(/^\[[^\]]*\]\s*/, "")}</span>{" "}
                        <span className="mt-1 flex flex-wrap items-center gap-x-2 text-[12.5px] text-white/60">
                          <span>{e.institution === "AN" ? "Assemblée" : e.institution}</span>
                          {/eventuel|éventuel/i.test(e.etat || "") && <span>à confirmer</span>}
                          {e.ouverte_presse && <span className="text-emerald-300">ouverte à la presse</span>}
                          {e.filmee && <span className="inline-flex items-center gap-1"><Video size={12} /> filmée</span>}
                        </span>
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>{" "}

          {etapes.length > 0 && (
            <section className="carte-pro p-4 md:p-5">
              <h3 className="titre-pro">Pour des alertes plus précises</h3>{" "}
              <ul className="mt-1.5 divide-y divide-white/[0.07]">
                {etapes.map(({ titre, Icone, href, aller }) => {
                  const cls = "group flex min-h-[46px] w-full items-center gap-3 text-left text-[14px] font-semibold text-white hover:text-fuchsia-200";
                  const c = <><Icone size={16} className="shrink-0 text-fuchsia-300" /> <span className="flex-1">{titre}</span> <ArrowRight size={15} className="shrink-0 text-white/45 group-hover:text-fuchsia-200" /></>;
                  return <li key={titre}>{href ? <Link href={href} className={cls}>{c}</Link> : <button type="button" onClick={aller} className={cls}>{c}</button>}</li>;
                })}
              </ul>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}

function Repere({ id, titre, chiffre, legende, onClick }: { id?: IdOnglet; titre: string; chiffre?: number | null; legende: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick}
      className="flex min-w-0 flex-col border-white/[0.08] p-4 text-left transition hover:bg-white/[0.04] focus-visible:bg-white/[0.06] [&:nth-child(-n+2)]:border-b [&:nth-child(even)]:border-l md:p-5 lg:[&:nth-child(-n+2)]:border-b-0 lg:[&:not(:first-child)]:border-l">
      <span className="flex items-center gap-2.5 text-[13.5px] font-semibold text-white/85">{id ? <PastilleRubrique id={id} taille={30} /> : <span aria-hidden className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-[9px] bg-gradient-to-br from-fuchsia-500 to-purple-700 text-white"><Bell size={18} strokeWidth={2.2} /></span>} <span className="truncate">{titre}</span></span>{" "}
      <span className="mt-3 font-staatliches text-4xl leading-none tabular-nums text-white lg:text-[44px]">{chiffre == null ? <span className="text-white/30">–</span> : chiffre.toLocaleString("fr-FR")}</span>{" "}
      <span className="mt-1.5 text-[12.5px] leading-snug text-white/60">{legende}</span>
    </button>
  );
}
