"use client";

import { useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowLeft, ArrowRight, BellRing, Briefcase, Check, Landmark, Layers, Loader2, Mail, Mic,
  Search, ShieldCheck, Sparkles, UserRound, Users, X, HeartHandshake, type LucideIcon,
} from "lucide-react";
import { api } from "@/lib/api";
import { useCommuneAuto, PropositionsCommune } from "@/lib/hooks/useCommuneAuto";
import { supabase } from "@/lib/supabase";
import { INTEREST_DOMAINS } from "@/lib/data/interestDomains";
import { raisons, type TexteAnalyse } from "@/lib/alertesTextes";

/**
 * L'accueil de l'offre Pro, pensé pour un usage professionnel.
 *
 * Quatre questions dont dépend tout ce que l'abonné reçoit : son métier, ses sujets, les
 * personnes et commissions qu'il suit, ses e-mails. Son sujet décrit en une phrase devient
 * une veille active ; son métier propose un jeu d'e-mails qu'il ajuste d'un geste. Avant,
 * ce parcours demandait l'âge et le logement, et laissait tous les e-mails professionnels
 * éteints : les abonnés à l'essai n'ont jamais rien reçu.
 *
 * Rien ne part sans le bouton « Activer mes e-mails ». Chaque étape s'enregistre en passant
 * à la suivante, et tout reste modifiable dans « E-mails & réglages ».
 */

const CLE_FAIT = "lpcs_tutoriel_pro_fait";

type Rythme = "aucun" | "quotidien" | "hebdo";
type Emails = Record<string, Rythme>;

const METIERS: { code: string; label: string; texte: string; Icone: LucideIcon; emails: Emails }[] = [
  { code: "affaires_publiques", label: "Affaires publiques", texte: "Suivre un secteur et anticiper les textes", Icone: Briefcase, emails: { agenda: "quotidien", textes: "quotidien", jo: "quotidien", commissions: "quotidien", europe: "hebdo" } },
  { code: "collaborateur", label: "Collaborateur parlementaire", texte: "Préparer une séance, une commission, un amendement", Icone: Landmark, emails: { agenda: "quotidien", commissions: "quotidien", textes: "quotidien", elus: "quotidien", amendements_elus: "quotidien", jo: "quotidien", votes_amendements: "hebdo" } },
  { code: "journaliste", label: "Journaliste", texte: "Repérer un sujet, retrouver une citation exacte", Icone: Mic, emails: { agenda: "quotidien", commissions: "quotidien", textes: "quotidien", elus: "quotidien", jo: "hebdo" } },
  { code: "elu", label: "Élu·e ou cabinet", texte: "Suivre les textes qui touchent un territoire", Icone: Users, emails: { agenda: "quotidien", textes: "quotidien", territoire: "quotidien", jo: "hebdo" } },
  { code: "association", label: "Association, syndicat, fédération", texte: "Défendre une cause au bon moment", Icone: HeartHandshake, emails: { agenda: "quotidien", textes: "quotidien", commissions: "hebdo", jo: "hebdo" } },
  { code: "autre", label: "Autre métier", texte: "L'essentiel, une fois par semaine", Icone: UserRound, emails: { textes: "hebdo", commissions: "hebdo", jo: "hebdo" } },
];

const RUBRIQUES: [string, string, string][] = [
  ["agenda", "Au Parlement", "Les séances et réunions à venir"],
  ["commissions", "Commissions et auditions", "Le résumé de chaque réunion"],
  ["textes", "Lois et propositions de loi", "Promulguées ou déposées"],
  ["jo", "Journal officiel", "Lois, ordonnances et décrets expliqués"],
  ["elus", "Mes élus suivis", "Leurs votes et l'actualité qui les cite"],
  ["amendements_elus", "Votes de mes élus sur les amendements", "Pour, contre, abstention"],
  ["votes_amendements", "Tous les votes d'amendements", "Avec la position de chaque groupe"],
  ["europe", "Votes européens", "Le Parlement européen expliqué"],
  ["territoire", "Mon territoire", "Commune, département ou région"],
];
const RYTHMES: [Rythme, string][] = [["aucun", "Non"], ["quotidien", "Le matin"], ["hebdo", "Le dimanche"]];
const SOURCES_VEILLE = ["amendements", "comptes_rendus", "debats", "questions", "journal_officiel", "agenda", "textes"];

const SECTEURS: [string, string][] = [
  ["sante", "Santé"], ["education", "Éducation"], ["agriculture", "Agriculture, pêche"], ["btp_logement", "BTP, immobilier"],
  ["commerce_artisanat", "Commerce, artisanat"], ["industrie", "Industrie"], ["transport", "Transport, logistique"], ["numerique", "Numérique"],
  ["culture_medias", "Culture, médias"], ["securite_defense", "Sécurité, défense"], ["justice", "Justice, droit"], ["social", "Social, associatif"],
  ["energie_environnement", "Énergie, environnement"], ["tourisme_restauration", "Tourisme, restauration"], ["finance_assurance", "Banque, assurance"], ["fonction_publique", "Administration"],
];
const REGIONS = ["Auvergne-Rhône-Alpes", "Bourgogne-Franche-Comté", "Bretagne", "Centre-Val de Loire", "Corse", "Grand Est", "Hauts-de-France", "Île-de-France", "Normandie", "Nouvelle-Aquitaine", "Occitanie", "Pays de la Loire", "Provence-Alpes-Côte d'Azur", "Guadeloupe", "Guyane", "Martinique", "La Réunion", "Mayotte"];

type Kind = "elu" | "commission" | "ministere" | "parti" | "candidat";
const KINDS: [Kind, string][] = [["elu", "Députés et sénateurs"], ["commission", "Commissions"], ["ministere", "Ministères"], ["parti", "Partis"], ["candidat", "Candidats 2027"]];
const SENSIBLES: Kind[] = ["candidat", "parti"];
type Elu = { ref: string; label: string; detail: string };

const ETAPES = [
  { id: "metier", titre: "Votre métier", icone: Briefcase },
  { id: "sujets", titre: "Vos sujets", icone: Layers },
  { id: "suivis", titre: "Vos suivis", icone: Users },
  { id: "emails", titre: "Vos e-mails", icone: Mail },
] as const;

const champ = "w-full rounded-xl border border-white/10 bg-white/5 px-3.5 py-3 text-base font-medium text-white placeholder-white/45 focus:border-fuchsia-400/60 focus:outline-none sm:text-sm [&>option]:bg-slate-900";
const sansAccent = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

function Interrupteur({ actif, onChange, label }: { actif: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={actif} aria-label={label} onClick={() => onChange(!actif)}
      className={`relative h-6 w-11 shrink-0 rounded-full transition ${actif ? "bg-fuchsia-500" : "bg-white/15"}`}>
      <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${actif ? "left-[22px]" : "left-0.5"}`} />
    </button>
  );
}

function Entete({ titre, children }: { titre: string; children: React.ReactNode }) {
  return (
    <div>
      <h2 className="font-staatliches text-3xl uppercase leading-none tracking-tight sm:text-4xl">{titre}</h2>{" "}
      <p className="mt-2 text-[15px] leading-relaxed text-white/75">{children}</p>
    </div>
  );
}

export default function TutorielPro({ userId, ouvert, onFermer }: { userId: string; ouvert: boolean; onFermer: () => void }) {
  const [etape, setEtape] = useState(0);
  const [charge, setCharge] = useState(true);
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState("");
  const [email, setEmail] = useState("");

  const [metier, setMetier] = useState("");
  const [sujets, setSujets] = useState<string[]>([]);
  const [secteur, setSecteur] = useState("");
  const [phrase, setPhrase] = useState("");
  const [veilles, setVeilles] = useState<{ id: number; intitule: string; mots_cles: string[] }[]>([]);
  const [creation, setCreation] = useState(false);

  const [ville, setVille] = useState(""); const [codePostal, setCodePostal] = useState("");
  const [departement, setDepartement] = useState(""); const [region, setRegion] = useState("");
  const commune = useCommuneAuto(ville, codePostal, c => {
    if (!ville.trim()) setVille(c.nom);
    if (!/^\d{5}$/.test(codePostal.trim()) && c.codesPostaux.length === 1) setCodePostal(c.codesPostaux[0]);
    if (c.codeDep) setDepartement(c.codeDep);
    if (REGIONS.includes(c.region)) setRegion(c.region);
  });

  const [consentement, setConsentement] = useState<string | null>(null);
  const [suivis, setSuivis] = useState<{ kind: string; ref: string; label: string }[]>([]);
  const [options, setOptions] = useState<Record<string, { ref: string; label: string }[]> | null>(null);
  const [elus, setElus] = useState<Elu[]>([]);
  const [elusSuivis, setElusSuivis] = useState<string[]>([]);
  const [onglet, setOnglet] = useState<Kind>("elu");
  const [recherche, setRecherche] = useState("");

  const [emails, setEmails] = useState<Emails>({});
  const [dejaChoisis, setDejaChoisis] = useState(false);
  const [alertesTextes, setAlertesTextes] = useState(true); const [recap, setRecap] = useState(true);
  const [textes, setTextes] = useState<TexteAnalyse[] | null>(null);

  useEffect(() => {
    if (!ouvert) return;
    let vivant = true;
    // ?bienvenue=3 ouvre directement la troisième étape (lien d'un e-mail, contrôle visuel).
    const voulue = Number(new URLSearchParams(window.location.search).get("bienvenue"));
    setEtape(voulue >= 1 && voulue <= ETAPES.length ? voulue - 1 : 0);
    supabase.auth.getUser().then(({ data }) => { if (vivant) setEmail(data.user?.email ?? ""); }).catch(() => {});
    Promise.all([
      api.getUserPreferences(userId), api.getSuivis().catch(() => []), api.getOptionsSuivi().catch(() => null),
      supabase.from("veilles").select("id, intitule, mots_cles").order("cree_le", { ascending: false }),
      supabase.from("user_follows").select("deputy_id, senator_id").eq("user_id", userId),
    ]).then(([p, s, o, v, f]: [any, any, any, any, any]) => {
      if (!vivant) return;
      if (p) {
        setMetier(p.metier || ""); setSecteur(p.secteur || ""); setSujets(p.interests || []);
        setVille(p.city || ""); setDepartement(p.department || ""); setRegion(p.region || ""); setCodePostal(p.postal_code || "");
        setAlertesTextes(p.alertes_textes ?? true); setRecap(p.recap_hebdo ?? true); setConsentement(p.consentement_suivis || null);
        const choisis = (p.abonnements_pro || {}) as Emails;
        const actifs = Object.values(choisis).some(r => r && r !== "aucun");
        setDejaChoisis(actifs);
        setEmails(actifs ? choisis : METIERS.find(m => m.code === p.metier)?.emails ?? {});
      }
      setSuivis(s || []); setOptions(o); setVeilles(v?.data || []);
      setElusSuivis((f?.data || []).map((x: any) => (x.deputy_id ? `d|${x.deputy_id}` : x.senator_id ? `s|${x.senator_id}` : "")).filter(Boolean));
      setCharge(false);
    }).catch(() => { if (vivant) setCharge(false); });
    Promise.all([
      supabase.from("deputies").select("id, first_name, last_name, party, department").eq("sitting", true).order("last_name").limit(1000),
      supabase.from("senators").select("id, first_name, last_name, senate_group, department").eq("sitting", true).order("last_name").limit(1000),
    ]).then(([d, s]) => {
      if (!vivant) return;
      setElus([
        ...(d.data || []).map((x: any) => ({ ref: `d|${x.id}`, label: `${x.first_name} ${x.last_name}`, detail: ["Assemblée", x.party, x.department].filter(Boolean).join(", ") })),
        ...(s.data || []).map((x: any) => ({ ref: `s|${x.id}`, label: `${x.first_name} ${x.last_name}`, detail: ["Sénat", x.senate_group, x.department].filter(Boolean).join(", ") })),
      ]);
    });
    api.getTextesImpacts(14).then(t => { if (vivant) setTextes(t as TexteAnalyse[]); }).catch(() => { if (vivant) setTextes([]); });
    return () => { vivant = false; };
  }, [ouvert, userId]);

  // La fenêtre occupe l'écran : la page derrière ne doit pas défiler sous le doigt.
  useEffect(() => {
    if (!ouvert) return;
    const avant = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = avant; };
  }, [ouvert]);

  const concernes = useMemo(() => {
    const profil = { profession: "", age_range: "", logement: "", enfants: "", secteur, interests: sujets, department: departement };
    return (textes ?? []).map(t => ({ t, pourquoi: raisons(t, profil) })).filter(x => x.pourquoi.length)
      .sort((a, b) => b.t.importance - a.t.importance || String(b.t.date_texte).localeCompare(String(a.t.date_texte)));
  }, [textes, secteur, sujets, departement]);

  const choisirMetier = (code: string) => {
    setMetier(code);
    // Le jeu proposé suit le métier, sauf si l'abonné a déjà réglé ses e-mails lui-même.
    if (!dejaChoisis) setEmails(METIERS.find(m => m.code === code)?.emails ?? {});
  };

  const enregistrer = async (avecEmails = false): Promise<boolean> => {
    setEnCours(true); setErreur("");
    try {
      await api.saveUserPreferences(userId, {
        metier: metier || null, secteur: secteur || null, interests: sujets,
        city: ville.trim() || null, department: departement.trim() || null, region: region || null, postal_code: codePostal.trim() || null,
        ...(avecEmails ? { abonnements_pro: emails, alertes_textes: alertesTextes, recap_hebdo: recap } : {}),
      });
      return true;
    } catch { setErreur("Enregistrement impossible. Vérifiez votre connexion, puis réessayez."); return false; }
    finally { setEnCours(false); }
  };

  /** Le sujet décrit en une phrase devient une veille ; sans modèle disponible, la phrase elle-même sert de mot-clé. */
  const creerVeille = async (): Promise<boolean> => {
    const p = phrase.trim();
    if (p.length < 3) return true;
    setCreation(true); setErreur("");
    let v = { intitule: p.slice(0, 80), mots_cles: [p.slice(0, 80)], exclusions: [] as string[] };
    try {
      const { data } = await supabase.functions.invoke<any>("veille-mots-cles", { body: { action: "suggerer", phrase: p } });
      if (data?.mots_cles?.length) v = { intitule: data.intitule || v.intitule, mots_cles: data.mots_cles, exclusions: data.exclusions || [] };
    } catch { /* la phrase suffit */ }
    const { data, error } = await supabase.from("veilles")
      .insert({ ...v, user_id: userId, sources: SOURCES_VEILLE, rythme: "quotidien" }).select("id, intitule, mots_cles").single();
    setCreation(false);
    if (error || !data) { setErreur(/30 veilles/.test(error?.message || "") ? "Vous avez déjà 30 veilles." : "La veille n'a pas pu être créée, réessayez."); return false; }
    setVeilles(l => [data as any, ...l]); setPhrase("");
    return true;
  };
  const retirerVeille = async (id: number) => {
    setVeilles(l => l.filter(v => v.id !== id));
    await supabase.from("veilles").delete().eq("id", id);
  };

  const derniere = etape === ETAPES.length - 1;
  const suivant = async () => {
    // Une phrase tapée sans valider ne doit pas être perdue.
    if (ETAPES[etape].id === "sujets" && !(await creerVeille())) return;
    if (await enregistrer()) setEtape(e => Math.min(e + 1, ETAPES.length - 1));
  };
  const terminer = async () => {
    if (!(await enregistrer(true))) return;
    try { localStorage.setItem(CLE_FAIT, new Date().toISOString()); } catch {}
    onFermer();
  };
  const plusTard = () => { try { localStorage.setItem(CLE_FAIT, "plus-tard"); } catch {} onFermer(); };

  const estSuivi = (kind: string, ref: string) => (kind === "elu" ? elusSuivis.includes(ref) : suivis.some(s => s.kind === kind && s.ref === ref));
  const basculer = async (kind: Kind, o: { ref: string; label: string }) => {
    const on = estSuivi(kind, o.ref);
    if (kind === "elu") {
      const [ch, id] = o.ref.split("|");
      setElusSuivis(l => (on ? l.filter(r => r !== o.ref) : [...l, o.ref]));
      const appel = ch === "d" ? (on ? api.unfollowDeputy : api.followDeputy) : (on ? api.unfollowSenator : api.followSenator);
      await (appel(userId, id) as Promise<unknown>).catch(() => setElusSuivis(l => (on ? [...l, o.ref] : l.filter(r => r !== o.ref))));
      return;
    }
    if (!on && SENSIBLES.includes(kind) && !consentement) return;
    setSuivis(l => (on ? l.filter(s => !(s.kind === kind && s.ref === o.ref)) : [...l, { kind, ref: o.ref, label: o.label }]));
    await (on ? api.retirerSuivi(kind, o.ref) : api.ajouterSuivi(kind, o.ref, o.label)).catch(() => {});
  };
  const consentir = async () => {
    const maintenant = new Date().toISOString();
    setConsentement(maintenant);
    await api.saveUserPreferences(userId, { consentement_suivis: maintenant }).catch(() => {});
  };

  const visibles = useMemo((): { ref: string; label: string; detail?: string }[] => {
    const q = sansAccent(recherche.trim());
    if (onglet === "elu") return q.length < 2 ? [] : elus.filter(o => sansAccent(`${o.label} ${o.detail}`).includes(q)).slice(0, 30);
    return (options?.[onglet] ?? []).filter(o => !q || sansAccent(o.label).includes(q)).slice(0, 60);
  }, [options, elus, onglet, recherche]);
  const choisis = [
    ...elus.filter(e => elusSuivis.includes(e.ref)).map(e => ({ kind: "elu" as Kind, ref: e.ref, label: e.label })),
    ...suivis.filter(s => KINDS.some(k => k[0] === s.kind)).map(s => ({ kind: s.kind as Kind, ref: s.ref, label: s.label })),
  ];

  const e = ETAPES[etape];
  const nbEmails = Object.values(emails).filter(r => r && r !== "aucun").length;

  return (
    <AnimatePresence>
      {ouvert && (
        <motion.div
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          className="fixed inset-0 z-[120] flex items-end justify-center bg-slate-950/85 backdrop-blur-sm sm:items-center sm:p-6"
          role="dialog" aria-modal="true" aria-label="Réglage de votre espace Pro"
        >
          <motion.div
            initial={{ y: 24, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 24, opacity: 0 }}
            transition={{ duration: 0.22, ease: "easeOut" }}
            className="dark flex h-[100dvh] w-full max-w-2xl flex-col overflow-hidden bg-[#0b1020] text-white shadow-2xl sm:h-auto sm:max-h-[88vh] sm:rounded-[2rem] sm:border sm:border-fuchsia-400/20"
          >
            <div className="shrink-0 border-b border-white/10 px-5 pb-4 pt-5 sm:px-7">
              <div className="flex items-center justify-between gap-3">
                <p className="flex items-center gap-2 text-[13px] font-bold text-fuchsia-300">
                  <e.icone size={15} /> {e.titre} <span className="font-medium text-white/55">({etape + 1} sur {ETAPES.length})</span>
                </p>{" "}
                <button type="button" onClick={plusTard} aria-label="Fermer"
                  className="-mr-2 flex h-10 w-10 items-center justify-center rounded-full text-white/60 transition hover:bg-white/10 hover:text-white"><X size={19} /></button>
              </div>{" "}
              <div className="mt-2.5 flex gap-1.5" aria-hidden>
                {ETAPES.map((x, i) => (
                  <span key={x.id} className={`h-1 flex-1 rounded-full transition-colors ${i <= etape ? "bg-gradient-to-r from-fuchsia-500 to-purple-500" : "bg-white/10"}`} />
                ))}
              </div>
            </div>{" "}

            <div key={e.id} className="min-h-0 flex-1 overflow-y-auto px-5 py-6 sm:px-7">
              {charge ? (
                <div className="flex justify-center py-16"><Loader2 className="animate-spin text-fuchsia-300" /></div>
              ) : (
                <motion.div initial={{ opacity: 0, x: 14 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.16 }}>

                  {e.id === "metier" && (
                    <div className="space-y-5">
                      <Entete titre="Que faites-vous ?">Votre métier règle ce que nous vous envoyons. Deux minutes suffisent, et tout reste modifiable.</Entete>{" "}
                      <div className="grid gap-2.5 sm:grid-cols-2">
                        {METIERS.map(({ code, label, texte, Icone }) => {
                          const on = metier === code;
                          return (
                            <button key={code} type="button" aria-pressed={on} onClick={() => choisirMetier(code)}
                              className={`flex items-start gap-3 rounded-2xl p-4 text-left transition ${on ? "bg-fuchsia-500/20 ring-2 ring-fuchsia-400" : "bg-white/[0.05] ring-1 ring-white/10 hover:bg-white/10"}`}>
                              <Icone size={20} className={`mt-0.5 shrink-0 ${on ? "text-fuchsia-200" : "text-white/60"}`} />{" "}
                              <span><span className="block text-[15px] font-bold leading-snug text-white">{label}</span>{" "}<span className="mt-0.5 block text-[13px] leading-snug text-white/65">{texte}</span></span>{" "}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {e.id === "sujets" && (
                    <div className="space-y-7">
                      <Entete titre="Que devez-vous surveiller ?">Décrivez votre sujet avec vos mots. Nous le cherchons chaque heure dans les amendements, les commissions, les débats, les questions et le Journal officiel.</Entete>{" "}
                      <div>
                        <div className="flex flex-col gap-2 sm:flex-row">
                          <input value={phrase} onChange={x => setPhrase(x.target.value)} onKeyDown={x => { if (x.key === "Enter") creerVeille(); }} maxLength={300}
                            aria-label="Votre sujet en une phrase" placeholder="Ex. : le reste à charge en Ehpad" className={champ} />{" "}
                          <button type="button" onClick={creerVeille} disabled={creation || phrase.trim().length < 3}
                            className="inline-flex min-h-[46px] shrink-0 items-center justify-center gap-2 rounded-xl bg-white px-5 text-sm font-bold text-slate-900 transition hover:bg-white/90 disabled:opacity-40">
                            {creation ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />} Surveiller{" "}
                          </button>
                        </div>{" "}
                        {veilles.length > 0 && (
                          <ul className="mt-3 space-y-2">
                            {veilles.slice(0, 5).map(v => (
                              <li key={v.id} className="flex items-start gap-3 rounded-2xl bg-emerald-400/10 p-3.5 ring-1 ring-emerald-400/25">
                                <Check size={17} className="mt-0.5 shrink-0 text-emerald-300" />{" "}
                                <span className="min-w-0 flex-1"><span className="block text-[14px] font-bold text-white">{v.intitule}</span>{" "}<span className="mt-0.5 block text-[12.5px] leading-snug text-white/65">{v.mots_cles.join(", ")}</span></span>{" "}
                                <button type="button" onClick={() => retirerVeille(v.id)} aria-label={`Retirer la veille ${v.intitule}`} className="-m-1.5 p-1.5 text-white/50 hover:text-white"><X size={16} /></button>{" "}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>{" "}
                      <div>
                        <p className="text-[15px] font-bold text-white">Vos domaines</p>{" "}
                        <p className="mt-0.5 text-[13px] text-white/60">Les textes de ces domaines passent en tête de vos e-mails.</p>{" "}
                        <div className="mt-3 flex flex-wrap gap-2">
                          {INTEREST_DOMAINS.map(d => {
                            const on = sujets.includes(d.code);
                            return (
                              <button key={d.code} type="button" aria-pressed={on}
                                onClick={() => setSujets(l => (on ? l.filter(c => c !== d.code) : [...l, d.code]))}
                                className={`inline-flex min-h-[40px] items-center gap-2 rounded-full px-3.5 text-[13px] font-bold transition ${on ? "bg-white text-slate-900" : "bg-white/[0.06] text-white/80 ring-1 ring-white/10 hover:bg-white/10"}`}>
                                <span className="h-2 w-2 rounded-full" style={{ background: d.color }} />{" "}{d.label}{" "}{on && <Check size={14} />}{" "}
                              </button>
                            );
                          })}
                        </div>
                      </div>{" "}
                      <label className="block"><span className="text-[15px] font-bold text-white">Le secteur que vous suivez</span>{" "}
                        <select value={secteur} onChange={x => setSecteur(x.target.value)} className={`${champ} mt-2`}>
                          <option value="">Aucun en particulier</option>
                          {SECTEURS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                        </select></label>
                    </div>
                  )}

                  {e.id === "suivis" && (
                    <div className="space-y-5">
                      <Entete titre="Qui suivez-vous ?">Élus, commissions, ministères : leurs votes, leurs réunions et leurs annonces arrivent dans vos e-mails.</Entete>{" "}
                      {choisis.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                          {choisis.map(s => (
                            <button key={`${s.kind}|${s.ref}`} type="button" onClick={() => basculer(s.kind, s)} aria-label={`Ne plus suivre ${s.label}`}
                              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-fuchsia-400/30 bg-fuchsia-500/15 px-3 text-left text-[13px] font-bold text-white">
                              {s.label} {" "}<X size={14} className="shrink-0 text-white/60" />{" "}
                            </button>
                          ))}
                        </div>
                      )}{" "}
                      <div className="-mx-5 flex gap-1.5 overflow-x-auto px-5 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
                        {KINDS.map(([k, l]) => (
                          <button key={k} type="button" aria-pressed={onglet === k} onClick={() => { setOnglet(k); setRecherche(""); }}
                            className={`min-h-[40px] shrink-0 rounded-full px-4 text-[13px] font-bold transition ${onglet === k ? "bg-white text-slate-900" : "bg-white/[0.06] text-white/75 hover:bg-white/10"}`}>{l}{" "}</button>
                        ))}
                      </div>{" "}
                      {SENSIBLES.includes(onglet) && !consentement ? (
                        <div className="rounded-2xl border border-fuchsia-400/30 bg-fuchsia-500/10 p-4 text-[14px] leading-relaxed text-white/85">
                          <p className="flex items-start gap-2"><ShieldCheck size={17} className="mt-0.5 shrink-0 text-fuchsia-300" />{" "}
                            <span>Suivre un parti ou un candidat peut laisser deviner une opinion politique, que la loi protège particulièrement. Nous ne l&apos;utilisons que pour vous envoyer les informations qui les concernent ; elle n&apos;est ni partagée ni revendue, et vous pouvez retirer votre accord à tout moment.</span></p>{" "}
                          <button type="button" onClick={consentir} className="mt-3 min-h-[42px] rounded-xl bg-white px-5 text-sm font-bold text-slate-900">J&apos;accepte</button>
                        </div>
                      ) : (
                        <div>
                          <div className="relative">
                            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/50" />
                            <input value={recherche} onChange={x => setRecherche(x.target.value)} aria-label="Rechercher" placeholder={onglet === "elu" ? "Un nom, un département, un groupe" : "Rechercher"} className={`${champ} pl-10`} />
                          </div>{" "}
                          <div className="mt-3 grid gap-1.5">
                            {visibles.map(o => {
                              const on = estSuivi(onglet, o.ref);
                              return (
                                <button key={o.ref} type="button" aria-pressed={on} onClick={() => basculer(onglet, o)}
                                  className={`flex min-h-[46px] items-center justify-between gap-3 rounded-xl px-3.5 py-2 text-left text-[14px] font-semibold transition ${on ? "bg-fuchsia-500/20 text-white ring-1 ring-fuchsia-400/40" : "bg-white/[0.04] text-white/85 hover:bg-white/10"}`}>
                                  <span className="min-w-0">{o.label}{o.detail && <span className="block text-[12.5px] font-normal text-white/60">{o.detail}</span>}</span>{" "}
                                  {on && <Check size={17} className="shrink-0 text-fuchsia-300" />}{" "}
                                </button>
                              );
                            })}{" "}
                            {!visibles.length && <p className="py-3 text-[14px] text-white/60">{onglet === "elu" && recherche.trim().length < 2 ? "Tapez au moins deux lettres." : "Aucun résultat."}</p>}
                          </div>
                        </div>
                      )}{" "}
                      <details className="rounded-2xl bg-white/[0.04] p-4 ring-1 ring-white/10" open={metier === "elu" || !!ville}>
                        <summary className="cursor-pointer text-[15px] font-bold text-white">Suivre aussi un territoire</summary>{" "}
                        <div className="mt-3 grid gap-3 sm:grid-cols-2">
                          <label className="block text-[13px] font-bold text-white/75">Commune{" "}
                            <input value={ville} onChange={x => setVille(x.target.value)} placeholder="Nantes" className={`${champ} mt-1.5`} autoComplete="address-level2" /></label>{" "}
                          <label className="block text-[13px] font-bold text-white/75">Code postal{" "}
                            <input value={codePostal} onChange={x => setCodePostal(x.target.value.replace(/[^0-9]/g, "").slice(0, 5))} placeholder="44000" inputMode="numeric" className={`${champ} mt-1.5`} autoComplete="postal-code" /></label>{" "}
                          <PropositionsCommune {...commune} />
                        </div>
                      </details>
                    </div>
                  )}

                  {e.id === "emails" && (
                    <div className="space-y-6">
                      <Entete titre="Vos e-mails">
                        Un seul e-mail le matin à 7 h{email ? <>, à <strong className="break-all text-white">{email}</strong></> : null}. Vos sujets en premier, puis les rubriques choisies. Rien ne part s&apos;il n&apos;y a rien de nouveau.
                      </Entete>{" "}
                      <ul className="divide-y divide-white/[0.08] rounded-2xl bg-white/[0.04] ring-1 ring-white/10">
                        {RUBRIQUES.map(([code, titre, texte]) => {
                          const valeur = emails[code] || "aucun";
                          return (
                            <li key={code} className="flex flex-col gap-2.5 p-3.5 sm:flex-row sm:items-center sm:justify-between">
                              <span><span className={`block text-[14.5px] font-bold ${valeur === "aucun" ? "text-white/70" : "text-white"}`}>{titre}</span>{" "}<span className="block text-[12.5px] leading-snug text-white/60">{texte}</span></span>{" "}
                              <span role="radiogroup" aria-label={`${titre} : fréquence`} className="grid shrink-0 grid-cols-3 gap-1 rounded-xl bg-black/30 p-1 sm:w-[270px]">
                                {RYTHMES.map(([r, l]) => (
                                  <button key={r} type="button" role="radio" aria-checked={valeur === r} onClick={() => { setDejaChoisis(true); setEmails(m => ({ ...m, [code]: r })); }}
                                    className={`min-h-[38px] rounded-lg px-1 text-[12.5px] font-bold transition ${valeur === r ? (r === "aucun" ? "bg-white/15 text-white" : "bg-fuchsia-600 text-white") : "text-white/65 hover:text-white"}`}>{l}{" "}</button>
                                ))}
                              </span>{" "}
                            </li>
                          );
                        })}{" "}
                        <li className="flex items-center justify-between gap-4 p-3.5">
                          <span><span className="block text-[14.5px] font-bold">Alerte immédiate</span>{" "}<span className="block text-[12.5px] leading-snug text-white/60">Une loi votée ou un décret qui touche vos domaines, quatre par jour au plus</span></span>{" "}
                          <Interrupteur actif={alertesTextes} onChange={setAlertesTextes} label="Alerte immédiate" />
                        </li>{" "}
                        <li className="flex items-center justify-between gap-4 p-3.5">
                          <span><span className="block text-[14.5px] font-bold">La semaine politique en 5 minutes</span>{" "}<span className="block text-[12.5px] leading-snug text-white/60">Le samedi à 8 h</span></span>{" "}
                          <Interrupteur actif={recap} onChange={setRecap} label="Récap du samedi" />
                        </li>
                      </ul>{" "}

                      {/* La preuve par l'exemple : ce que ces réglages auraient signalé. */}
                      <div className="rounded-2xl border border-fuchsia-400/25 bg-fuchsia-500/[0.07] p-4">
                        <p className="flex items-center gap-2 text-[15px] font-bold text-white"><BellRing size={16} className="text-fuchsia-300" /> Ce que vous auriez reçu ces 14 derniers jours</p>{" "}
                        {textes === null ? <div className="flex justify-center py-6"><Loader2 className="animate-spin text-fuchsia-300" /></div>
                          : concernes.length ? (
                            <ul className="mt-3 space-y-2">
                              {concernes.slice(0, 3).map(({ t }) => (
                                <li key={t.id} className="rounded-xl bg-black/25 p-3">
                                  <p className="text-[14px] font-bold leading-snug text-white">{t.titre}</p>{" "}
                                  {t.explication && <p className="mt-1 text-[13px] leading-snug text-white/70">{t.explication}</p>}{" "}
                                </li>
                              ))}{" "}
                              {concernes.length > 3 && <li className="pt-1 text-[13px] text-white/65">Et {concernes.length - 3} autre{concernes.length > 4 ? "s" : ""} texte{concernes.length > 4 ? "s" : ""} de vos domaines.</li>}
                            </ul>
                          ) : (
                            <p className="mt-2 text-[14px] leading-relaxed text-white/75">
                              {!sujets.length && !secteur ? "Choisissez au moins un domaine à l'étape « Vos sujets » pour que les textes soient triés pour vous." : "Aucun texte important dans vos domaines sur cette période."}
                            </p>
                          )}
                      </div>
                    </div>
                  )}
                </motion.div>
              )}
            </div>{" "}

            {erreur && <p role="alert" className="shrink-0 bg-rose-500/20 px-5 py-2.5 text-[13px] font-bold text-rose-100 sm:px-7">{erreur}</p>}{" "}
            <div className="flex shrink-0 items-center justify-between gap-3 border-t border-white/10 px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 sm:px-7">
              {etape > 0 ? (
                <button type="button" onClick={() => { setErreur(""); setEtape(x => x - 1); }}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-3 text-sm font-bold text-white/70 transition hover:text-white"><ArrowLeft size={16} /> Retour</button>
              ) : (
                <button type="button" onClick={plusTard} className="min-h-[44px] rounded-full px-3 text-sm font-bold text-white/60 transition hover:text-white">Plus tard</button>
              )}{" "}
              <button type="button" onClick={derniere ? terminer : suivant} disabled={enCours || creation || charge || (etape === 0 && !metier)}
                className="inline-flex min-h-[46px] items-center gap-2 rounded-full bg-gradient-to-r from-fuchsia-500 to-purple-600 px-6 text-sm font-bold text-white shadow-lg shadow-fuchsia-500/30 transition hover:brightness-110 disabled:opacity-50">
                {(enCours || creation) && <Loader2 size={16} className="animate-spin" />}{" "}
                {derniere ? (nbEmails || alertesTextes || recap ? "Activer mes e-mails" : "Terminer sans e-mail") : "Continuer"}{" "}
                {!derniere && !enCours && !creation && <ArrowRight size={16} />}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** Le tutoriel a-t-il déjà été vu sur cet appareil ? */
export function tutorielProDejaVu(): boolean {
  try { return !!localStorage.getItem(CLE_FAIT); } catch { return true; }
}
