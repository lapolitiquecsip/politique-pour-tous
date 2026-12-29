"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronDown, ExternalLink, FilePenLine, Loader2, Search, Users, X } from "lucide-react";
import { supabase } from "@/lib/supabase";
import SuivreBouton from "@/components/shared/SuivreBouton";
import VoteAmendement from "@/components/votes/VoteAmendement";
import AmendementsParArticle from "@/components/pro/AmendementsParArticle";

/**
 * Amendements de l'Assemblée nationale en temps réel — réservé aux membres Pro.
 *
 * Relevés toutes les heures dans Eliasse, l'application de séance de l'AN (job
 * backend sync-amendements-an) : tous les amendements des textes en discussion, en
 * séance comme en commission, avec leur sort dès qu'il est connu. La table
 * amendements_an n'est lisible que par un membre Pro (RLS, fonction est_pro).
 *
 * Filtres : texte, groupe, sort, recherche (auteur, numéro, contenu). « Nouveau » :
 * repéré depuis la dernière visite (mémorisée dans le navigateur).
 * Sénat (01/11/2026) : même outil sur amendements_senat (AMELI, relevé quotidien), bascule en haut.
 * Alertes (30/10/2026) : le texte ou le groupe choisi se suit d'un clic ; chaque nouvel
 * amendement arrive alors par e-mail et dans la cloche, dès le relevé (backend alertes-amendements).
 * Par article (05/11/2026) : un texte choisi se lit aussi article par article, amendements
 * identiques regroupés, export Excel et Word (AmendementsParArticle).
 */

type Amendement = {
  uid: string; numero: string; texte_uid: string; texte_titre: string | null; organe: string | null; division: string | null;
  sort: string | null; auteur: string | null; auteur_type: string | null; groupe: string | null; depute_slug: string | null;
  cosignataires: string | null; nb_cosignataires: number | null; sous_amendement: boolean; dispositif: string | null; expose: string | null;
  url: string | null; vu_le: string; sort_le: string | null; scrutin_id: string | null; vote_mode: string | null;
};
type Texte = { texte_uid: string; texte_titre: string | null; nb: number; dernier: string };

const PAR_PAGE = 25;
const SORTS: [string, string][] = [["", "Tous"], ["attente", "Pas encore examinés"], ["Adopté", "Adoptés"], ["Rejeté", "Rejetés"], ["Tombé", "Tombés"], ["Retiré", "Retirés"], ["Non soutenu", "Non soutenus"], ["vote_public", "Vote par député disponible"]];
const CLE_VISITE = "lpcs_amendements_visite";
const COLONNES = "uid, numero, texte_uid, texte_titre, organe, division, sort, auteur, auteur_type, groupe, depute_slug, cosignataires, nb_cosignataires, sous_amendement, dispositif, expose, url, vu_le, sort_le, scrutin_id, vote_mode";

// Au Sénat, le slug s'appelle senateur_slug : alias pour garder le même type.
const COLONNES_SENAT = COLONNES.replace("depute_slug", "depute_slug:senateur_slug");
type Chambre = "an" | "senat";

const tonSort = (s: string | null) =>
  s === "Adopté" ? "bg-emerald-500/15 text-emerald-300 ring-emerald-400/30"
  : s === "Rejeté" ? "bg-rose-500/15 text-rose-300 ring-rose-400/30"
  : s ? "bg-white/10 text-white/70 ring-white/15"
  : "bg-amber-500/15 text-amber-200 ring-amber-400/30";

const quand = (iso: string) => {
  const d = new Date(iso); const min = Math.round((Date.now() - d.getTime()) / 60000);
  if (min < 60) return `il y a ${Math.max(1, min)} min`;
  if (min < 24 * 60) return `il y a ${Math.round(min / 60)} h`;
  return d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
};

// Exposés et dispositifs relevés avec leurs entités HTML (« &nbsp; » s'affichait en clair).
const propre = (t: string | null) => (t || "").replace(/&nbsp;|&#160;/g, " ").replace(/&amp;/g, "&").replace(/&#0?39;|&rsquo;/g, "’").replace(/&quot;/g, "\"").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/[ 	]+/g, " ").trim();

// PostgREST : virgules et parenthèses cassent un filtre « or ».
const nettoyer = (q: string) => q.replace(/[,()*%\\]/g, " ").trim();

function Carte({ a, nouveau, chambre }: { a: Amendement; nouveau: boolean; chambre: Chambre }) {
  const [ouvert, setOuvert] = useState(false);
  return (
    <li className="rounded-2xl bg-white/[0.04] ring-1 ring-white/10">
      <button type="button" onClick={() => setOuvert(o => !o)} aria-expanded={ouvert} className="w-full p-4 text-left">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
          <span className="font-staatliches text-xl leading-none tracking-wide text-white">N° {a.numero}</span>{" "}
          <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 ${tonSort(a.sort)}`}>{a.sort || "Pas encore examiné"}</span>{" "}
          {a.sous_amendement && <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] font-bold text-white/70">Sous-amendement</span>}{" "}
          {nouveau && <span className="rounded-full bg-sky-500/20 px-2 py-0.5 text-[11px] font-black uppercase tracking-wider text-sky-200">Nouveau</span>}{" "}
          <span className="ml-auto text-xs text-white/50">repéré {quand(a.vu_le)}</span>
        </div>{" "}
        <p className="mt-2 text-[15px] font-semibold leading-snug text-white">
          {a.auteur || "Auteur inconnu"}
          {a.groupe && <span className="font-normal text-white/60"> · {a.groupe}</span>}
          {!!a.nb_cosignataires && <span className="font-normal text-white/60"> · {a.nb_cosignataires} cosignataire{a.nb_cosignataires > 1 ? "s" : ""}</span>}
        </p>{" "}
        <p className="mt-1 line-clamp-2 text-[13px] leading-snug text-white/60">{[a.division, a.organe].filter(Boolean).join(" · ")}</p>{" "}
        {a.texte_titre && <p className="mt-0.5 truncate text-[13px] text-white/45" title={a.texte_titre}>{a.texte_titre}</p>}{" "}
        {!ouvert && a.expose && <p className="mt-2 line-clamp-2 text-[13px] leading-relaxed text-white/70">{propre(a.expose)}</p>}{" "}
        <span className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-fuchsia-300">
          {ouvert ? "Replier" : "Lire l'amendement"} <ChevronDown size={14} className={`transition ${ouvert ? "rotate-180" : ""}`} />
        </span>
      </button>{" "}
      {/* Le vote : scrutin public (totaux, groupes, députés), main levée ou commission. */}
      <div className="px-4 pb-3 -mt-1"><VoteAmendement scrutinId={a.scrutin_id} mode={a.vote_mode} sort={a.sort} sombre deplie chambre={chambre} /></div>
      {ouvert && (
        <div className="space-y-4 border-t border-white/10 px-4 pb-4 pt-3 text-[14px] leading-relaxed text-white/85">
          {a.dispositif ? (
            <div>
              <h4 className="mb-1 text-[11px] font-black uppercase tracking-[0.18em] text-white/50">Dispositif</h4>{" "}
              <p className="whitespace-pre-line">{propre(a.dispositif)}</p>
            </div>
          ) : <p className="text-white/55">Le texte de l&apos;amendement sera disponible au prochain relevé.</p>}{" "}
          {a.expose && (
            <div>
              <h4 className="mb-1 text-[11px] font-black uppercase tracking-[0.18em] text-white/50">Exposé sommaire</h4>{" "}
              <p className="whitespace-pre-line text-white/75">{propre(a.expose)}</p>
            </div>
          )}{" "}
          {a.cosignataires && a.nb_cosignataires ? <p className="text-xs text-white/55"><Users size={12} className="mr-1 inline" />{a.cosignataires}</p> : null}{" "}
          {a.url && (
            <a href={a.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-xs font-bold text-white underline decoration-fuchsia-400 underline-offset-4">
              L&apos;amendement sur le site {chambre === "senat" ? "du Sénat" : <>de l&apos;Assemblée</>} <ExternalLink size={12} />
            </a>
          )}
        </div>
      )}
    </li>
  );
}

export default function AmendementsAN() {
  const [chambre, setChambre] = useState<Chambre>("an");
  const senat = chambre === "senat";
  const [textes, setTextes] = useState<Texte[]>([]);
  const [groupes, setGroupes] = useState<string[]>([]);
  const [texte, setTexte] = useState("");
  const [groupe, setGroupe] = useState("");
  // Lien depuis la fiche d'un député (« Ses amendements ») : ses seuls amendements.
  const [depute, setDepute] = useState("");
  const [sort, setSort] = useState("");
  const [saisie, setSaisie] = useState("");
  const [recherche, setRecherche] = useState("");
  const [liste, setListe] = useState<Amendement[]>([]);
  const [total, setTotal] = useState<number | null>(null);
  const [page, setPage] = useState(0);
  const [charge, setCharge] = useState(true);
  const [erreur, setErreur] = useState(false);
  const [viser, setViser] = useState(false);
  const [scrutin, setScrutin] = useState("");
  // Un texte choisi : liste chronologique, ou lecture article par article.
  const [vue, setVue] = useState<"liste" | "article">("liste");
  // Dernière visite : lue une fois, avant d'être remplacée par celle-ci.
  const [visite] = useState<string | null>(() => { try { return localStorage.getItem(CLE_VISITE); } catch { return null; } });
  useEffect(() => { try { localStorage.setItem(CLE_VISITE, new Date().toISOString()); } catch { /* navigation privée */ } }, []);

  // Lien depuis l'e-mail Pro (« Voir les amendements ») : /premium/?amdt-texte=…&amdt-q=…#amendements.
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    if (!p.get("amdt-texte") && !p.get("amdt-q") && !p.get("amdt-groupe") && !p.get("amdt-depute") && !p.get("amdt-scrutin") && !p.get("amdt-sort") && !p.get("chambre")) return;
    setScrutin(p.get("amdt-scrutin") || "");
    if (p.get("chambre") === "senat") setChambre("senat");
    setDepute(p.get("amdt-depute") || "");
    setTexte(p.get("amdt-texte") || "");
    setGroupe(p.get("amdt-groupe") || "");
    setSort(p.get("amdt-sort") || "");
    setSaisie(p.get("amdt-q") || "");
    setViser(true);
  }, []);
  // L'espace Pro se remplit au-dessus pendant quelques secondes : on recale la section jusqu'à ce qu'il soit stable.
  useEffect(() => {
    if (!viser || !liste.length) return;
    const caler = () => document.getElementById("amendements")?.scrollIntoView({ block: "start" });
    const ids = [300, 1500, 3500].map(ms => setTimeout(caler, ms));
    const fin = setTimeout(() => setViser(false), 3600);
    return () => { ids.forEach(clearTimeout); clearTimeout(fin); };
  }, [viser, liste.length]);

  useEffect(() => {
    supabase.from(senat ? "amendements_senat_textes" : "amendements_an_textes").select("texte_uid, texte_titre, nb, dernier").order("dernier", { ascending: false })
      .then(({ data }) => setTextes((data as Texte[]) || []));
    if (senat) supabase.from("amendements_senat_groupes").select("groupe")
      .then(({ data }) => setGroupes((data || []).map((d: any) => d.groupe).sort((a, b) => a.localeCompare(b, "fr"))));
    else supabase.from("deputies").select("party").eq("sitting", true)
      .then(({ data }) => setGroupes([...new Set((data || []).map((d: any) => d.party).filter(Boolean))].sort((a, b) => a.localeCompare(b, "fr"))));
  }, [senat]);

  // Recherche : on attend que la frappe s'arrête.
  useEffect(() => { const t = setTimeout(() => setRecherche(nettoyer(saisie)), 350); return () => clearTimeout(t); }, [saisie]);
  useEffect(() => { setPage(0); }, [texte, groupe, sort, recherche, depute, scrutin, chambre]);
  const basculer = (c: Chambre) => {
    if (c === chambre) return;
    setChambre(c); setTexte(""); setGroupe(""); setSaisie(""); setDepute(""); setScrutin(""); setListe([]);
  };

  useEffect(() => {
    let actif = true;
    setCharge(true); setErreur(false);
    let q = supabase.from(senat ? "amendements_senat" : "amendements_an").select(senat ? COLONNES_SENAT : COLONNES, { count: page === 0 ? "exact" : undefined })
      .order("vu_le", { ascending: false }).order("ordre", { ascending: true }).range(page * PAR_PAGE, page * PAR_PAGE + PAR_PAGE - 1);
    if (texte) q = q.eq("texte_uid", texte);
    if (groupe) q = q.eq("groupe", groupe);
    if (depute) q = q.eq(senat ? "senateur_slug" : "depute_slug", depute);
    if (scrutin) q = q.eq("scrutin_id", scrutin);
    if (sort === "attente") q = q.is("sort", null); else if (sort === "vote_public") q = q.eq("vote_mode", "scrutin_public"); else if (sort) q = q.eq("sort", sort);
    if (recherche) q = q.or(`auteur.ilike.%${recherche}%,numero.ilike.%${recherche}%,expose.ilike.%${recherche}%,dispositif.ilike.%${recherche}%`);
    q.then(({ data, count, error }) => {
      if (!actif) return;
      if (error) { setErreur(true); setCharge(false); return; }
      setListe(l => (page === 0 ? (data as unknown as Amendement[]) || [] : [...l, ...((data as unknown as Amendement[]) || [])]));
      if (page === 0) setTotal(count ?? null);
      setCharge(false);
    });
    return () => { actif = false; };
  }, [texte, groupe, sort, recherche, depute, scrutin, page, senat]);

  const derniere = useMemo(() => textes.reduce((m, t) => (t.dernier > m ? t.dernier : m), ""), [textes]);
  const filtres = !!(texte || groupe || sort || recherche || depute || scrutin);
  const select = "w-full min-h-[44px] appearance-none rounded-xl border border-white/10 bg-white/5 px-3.5 text-sm font-medium text-white focus:border-fuchsia-400/50 focus:outline-none [&>option]:bg-slate-900";

  return (
    <section className="overflow-hidden rounded-[2rem] border border-white/10 bg-white/[0.03] p-5 shadow-2xl shadow-black/40 md:rounded-[2.5rem] md:p-8">
      <div className="flex flex-wrap items-start gap-4">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-500 to-indigo-600 text-white shadow-lg shadow-sky-500/30"><FilePenLine size={22} /></span>{" "}
        <div className="min-w-0 flex-1">
          <h2 className="font-staatliches text-3xl uppercase leading-none tracking-tight text-white">Amendements <span className="text-sky-300">en temps réel</span></h2>{" "}
          <p className="mt-1 text-sm leading-relaxed text-white/65">
            {senat
              ? "Les amendements déposés au Sénat, en séance et en commission, avec leur sort et le vote quand il y a eu un scrutin public. Relevés chaque jour dans la base officielle du Sénat."
              : <>Tous les amendements déposés à l&apos;Assemblée sur les textes en discussion, en séance et en commission, avec leur sort. Relevés toutes les heures.</>}
            {derniere && <span className="text-white/50"> Amendement le plus récent : {quand(derniere)}.</span>}
          </p>
        </div>
      </div>{" "}

      <div className="mt-6 inline-flex gap-1 rounded-2xl border border-white/10 bg-black/20 p-1" role="group" aria-label="Chambre">
        {([["an", "Assemblée nationale"], ["senat", "Sénat"]] as [Chambre, string][]).map(([c, l]) => (
          <button key={c} type="button" onClick={() => basculer(c)} aria-pressed={chambre === c}
            className={`min-h-[40px] rounded-xl px-4 text-[13px] font-black transition ${chambre === c ? "bg-gradient-to-r from-sky-500 to-indigo-600 text-white" : "text-white/60 hover:text-white"}`}>{l}</button>
        ))}
      </div>{" "}

      <div className="mt-3 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <label className="col-span-2 block">
          <span className="sr-only">Texte</span>
          <select value={texte} onChange={e => setTexte(e.target.value)} className={select}>
            <option value="">Tous les textes ({textes.length})</option>
            {textes.map(t => <option key={t.texte_uid} value={t.texte_uid}>{(t.texte_titre || t.texte_uid).slice(0, 90)} — {t.nb}</option>)}
          </select>
        </label>{" "}
        <label className="block">
          <span className="sr-only">Groupe</span>
          <select value={groupe} onChange={e => setGroupe(e.target.value)} className={select}>
            <option value="">Tous les groupes</option>
            {groupes.map(g => <option key={g} value={g}>{g}</option>)}
          </select>
        </label>{" "}
        <label className="block">
          <span className="sr-only">Sort</span>
          <select value={sort} onChange={e => setSort(e.target.value)} className={select}>
            {[...SORTS, ...(senat ? [["Irrecevable", "Irrecevables"]] as [string, string][] : [])].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>{" "}
        <div className="relative col-span-2 lg:col-span-4">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/50" />
          <input value={saisie} onChange={e => setSaisie(e.target.value)} placeholder="Député, numéro, mot du texte…" enterKeyHint="search"
            className="w-full min-h-[44px] rounded-xl border border-white/10 bg-white/5 pl-10 pr-10 text-[15px] text-white placeholder-white/45 focus:border-fuchsia-400/50 focus:outline-none" />
          {saisie && <button type="button" onClick={() => setSaisie("")} aria-label="Effacer la recherche" className="absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center text-white/60 hover:text-white"><X size={16} /></button>}
        </div>
      </div>{" "}

      {/* Être alerté : le texte ou le groupe choisi, d'un clic. */}
      <div className="mt-3 flex flex-wrap items-center gap-2 rounded-2xl bg-fuchsia-500/[0.07] p-3 ring-1 ring-fuchsia-400/20">
        {texte || groupe ? (
          <>
            {texte && <SuivreBouton kind="amdt_texte" refId={texte} label={textes.find(t => t.texte_uid === texte)?.texte_titre || texte} libelles={["M'alerter sur ce texte", "Alertes activées : ce texte"]} className="!normal-case !tracking-normal text-[12px]" />}{" "}
            {groupe && <SuivreBouton kind="amdt_groupe" refId={groupe} label={groupe} libelles={[`M'alerter des amendements ${groupe}`, `Alertes activées : ${groupe}`]} className="!normal-case !tracking-normal text-[12px]" />}{" "}
            <span className="text-[12px] leading-snug text-white/55">Chaque nouvel amendement vous arrive par e-mail et dans vos alertes, dès le relevé horaire.</span>
          </>
        ) : (
          <span className="text-[13px] leading-snug text-white/70"><strong className="text-white">Soyez alerté en temps réel :</strong> choisissez un texte ou un groupe ci-dessus, puis activez l&apos;alerte.</span>
        )}
      </div>{" "}

      {texte && (
        <div className="mt-4 inline-flex gap-1 rounded-2xl border border-white/10 bg-black/20 p-1" role="group" aria-label="Présentation">
          {([["liste", "Liste"], ["article", "Par article, avec exports"]] as const).map(([v, l]) => (
            <button key={v} type="button" onClick={() => setVue(v)} aria-pressed={vue === v}
              className={`min-h-[38px] rounded-xl px-4 text-[12px] font-black transition ${vue === v ? "bg-white text-slate-900" : "text-white/60 hover:text-white"}`}>{l}</button>
          ))}
        </div>
      )}{" "}

      {texte && vue === "article" ? (
        <AmendementsParArticle chambre={chambre} texte={texte} titre={textes.find(t => t.texte_uid === texte)?.texte_titre || texte} />
      ) : (<>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-[13px] text-white/60">
        <span>{total != null ? <><strong className="font-bold text-white">{total.toLocaleString("fr-FR")}</strong> amendement{total > 1 ? "s" : ""}{filtres ? " correspondant à vos filtres" : ""}</> : " "}</span>{" "}
        {filtres && <button type="button" onClick={() => { setTexte(""); setGroupe(""); setSort(""); setSaisie(""); setDepute(""); setScrutin(""); }} className="font-bold text-fuchsia-300 hover:text-fuchsia-200">Effacer les filtres</button>}
      </div>{" "}

      {erreur ? (
        <p className="mt-4 rounded-2xl bg-rose-500/10 p-4 text-sm text-rose-200">Les amendements n&apos;ont pas pu être chargés. Réessayez dans un instant.</p>
      ) : !charge && !liste.length ? (
        <p className="mt-4 rounded-2xl bg-white/[0.04] p-6 text-center text-sm text-white/60">{filtres ? "Aucun amendement ne correspond à ces filtres." : "Le relevé est en cours : les amendements apparaîtront ici sous peu."}</p>
      ) : (
        <ul className="mt-3 space-y-2.5">
          {liste.map(a => <Carte key={a.uid} a={a} nouveau={!!visite && a.vu_le > visite} chambre={chambre} />)}
        </ul>
      )}{" "}

      {charge ? (
        <div className="flex justify-center py-6"><Loader2 className="animate-spin text-sky-300" /></div>
      ) : total != null && liste.length < total && (
        <button type="button" onClick={() => setPage(p => p + 1)}
          className="mt-4 flex w-full min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-white/10 bg-white/[0.05] text-sm font-bold text-white transition hover:bg-white/10">
          Voir plus <span className="font-normal text-white/55">({(total - liste.length).toLocaleString("fr-FR")} autres)</span> <ChevronDown size={16} />
        </button>
      )}
      </>)}
    </section>
  );
}
