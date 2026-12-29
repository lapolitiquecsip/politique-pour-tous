"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, ChevronDown, Loader2, Search, X } from "lucide-react";
import { api } from "@/lib/api";
import { LEGISLATIVE_CATEGORIES, categoryLabel, type LegislativeCategory, type LegislativeDossierDetail, type LegislativeListItem } from "@/lib/legislative";
import { CHIFFRES_DU_DOMAINE, toutesLesLois, jour, mois, sansAccent, type LoiListe } from "@/lib/loisListe";
import LigneLoi, { IconeDomaine } from "@/components/lois/LigneLoi";
import AlerteDomaine from "@/components/lois/AlerteDomaine";
import IssuesVotesView from "@/components/lois/IssuesVotesView";
import DossierModal from "@/components/lois/DossierModal";

/**
 * Page « Lois » (refaite le 29/12/2026, téléphone d'abord) : trois onglets, une recherche, les domaines en un geste,
 * puis des listes verticales. Les lois votées tiennent toutes dans la page : filtre et recherche sont immédiats.
 */
type Onglet = "votees" | "cours" | "votes";
type Ouvrable = { id: string; titre: string };
const ONGLETS: { v: Onglet; t: string }[] = [{ v: "votees", t: "Lois votées" }, { v: "cours", t: "En cours" }, { v: "votes", t: "Qui vote quoi" }];
const PREMIERES = 6, PAR_DOMAINE = 3;

const CHAMBRES = [["", "Partout"], ["AN", "À l'Assemblée"], ["SENAT", "Au Sénat"]] as const;
const ETAPES = [["", "Toutes"], ["filed", "Déposé"], ["committee", "En commission"], ["public_debate", "En séance"], ["voted", "Voté par une chambre"]] as const;
const TYPES = [["", "Tous les textes"], ["bill", "Du Gouvernement"], ["proposal", "Des parlementaires"]] as const;
const ETAT: Record<string, string> = { filed: "Déposé", committee: "En commission", public_debate: "En séance", voted: "Voté par une chambre", joint_committee: "Commission mixte", constitutional_review: "Conseil constitutionnel", awaiting_jorf_verification: "Bientôt publié" };

/** Lit deux fois de plus avant d'abandonner : la base répond parfois mal pendant une mise à jour. */
async function insister<T>(lire: () => Promise<T>): Promise<T> {
  for (const attente of [1500, 4000]) { try { return await lire(); } catch { await new Promise((r) => setTimeout(r, attente)); } }
  return lire();
}

function Choix({ nom, valeur, options, onChange }: { nom: string; valeur: string; options: readonly (readonly [string, string])[]; onChange: (v: string) => void }) {
  return (
    <label className="relative block min-w-0">
      <span className="mb-1 block text-[13px] font-semibold text-muted-foreground">{nom}</span>{" "}
      <select value={valeur} onChange={(e) => onChange(e.target.value)} className="min-h-[48px] w-full appearance-none truncate rounded-xl border border-border bg-card pl-3 pr-9 text-[16px] font-semibold text-foreground">
        {options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
      </select>
      <ChevronDown size={18} aria-hidden="true" className="pointer-events-none absolute bottom-[15px] right-3 text-muted-foreground" />
    </label>
  );
}

export default function LawsClient({ initialItems }: { initialItems: LoiListe[] }) {
  const [onglet, setOnglet] = useState<Onglet>("votees");
  const [domaine, setDomaine] = useState<LegislativeCategory | null>(null);
  const [saisie, setSaisie] = useState(""), [recherche, setRecherche] = useState("");
  // Lois votées
  const [lois, setLois] = useState<LoiListe[]>(initialItems), [toutes, setToutes] = useState(false);
  const [etatLois, setEtatLois] = useState<"" | "charge" | "erreur">(initialItems.length ? "" : "charge");
  // Textes en cours
  const [cours, setCours] = useState<LegislativeListItem[]>([]), [etatCours, setEtatCours] = useState<"" | "charge" | "erreur">("charge"), [resteCours, setResteCours] = useState(false);
  const [chambre, setChambre] = useState(""), [etape, setEtape] = useState(""), [type, setType] = useState("");
  // Fiche ouverte
  const [detail, setDetail] = useState<LegislativeDossierDetail | null>(null), [ficheCharge, setFicheCharge] = useState(false), [ouvert, setOuvert] = useState<Ouvrable | null>(null);
  const haut = useRef<HTMLDivElement>(null), rail = useRef<HTMLDivElement>(null), demandeCours = useRef(0), ficheVoulue = useRef<string | null>(null);

  const lireLois = useCallback(async () => {
    try { setLois(await insister(() => toutesLesLois(api.getPromulgatedLaws))); setEtatLois(""); }
    catch { setEtatLois((e) => (e === "charge" ? "erreur" : e)); }
  }, []);
  useEffect(() => { const t = setTimeout(() => void lireLois(), 0); return () => clearTimeout(t); }, [lireLois]);
  useEffect(() => { const t = setTimeout(() => setRecherche(saisie.trim()), 300); return () => clearTimeout(t); }, [saisie]);

  const lireCours = useCallback(async (apres?: LegislativeListItem) => {
    const n = ++demandeCours.current;
    setEtatCours("charge");
    try {
      const r = await insister(() => api.getLegislativeDossiers({ category: domaine, search: recherche, chamber: chambre || undefined, status: etape || undefined, limit: 40, ...(apres ? { cursorDate: apres.cursor_date || undefined, cursorId: apres.official_id } : {}) }));
      if (n !== demandeCours.current) return;
      setCours((l) => (apres ? [...l, ...r.filter((x) => !l.some((y) => y.id === x.id))] : r)); setResteCours(r.length > 0); setEtatCours("");
    } catch { if (n === demandeCours.current) setEtatCours("erreur"); }
  }, [domaine, recherche, chambre, etape]);
  useEffect(() => { if (onglet !== "cours") return; const t = setTimeout(() => void lireCours(), 0); return () => clearTimeout(t); }, [onglet, lireCours]);

  /* ── Adresse et fiche. Ouvrir une fiche ajoute une étape à l'historique : le geste « retour » du téléphone la ferme. ── */
  const adresse = useCallback((d: LegislativeCategory | null) => (d ? `/lois/?theme=${d}` : "/lois/"), []);
  const charger = useCallback(async (id: string, x?: Ouvrable) => {
    ficheVoulue.current = id; setOuvert(x ?? null); setDetail(null); setFicheCharge(true);
    try { const r = await api.getLegislativeDossier(id); if (ficheVoulue.current === id) setDetail(r); }
    catch { /* DossierModal affiche le repli */ }
    finally { if (ficheVoulue.current === id) setFicheCharge(false); }
  }, []);
  const effacer = useCallback(() => { ficheVoulue.current = null; setDetail(null); setFicheCharge(false); setOuvert(null); }, []);
  const ouvrir = (x: Ouvrable) => {
    const url = `/lois/?dossier=${x.id}`;
    try { if (ficheVoulue.current) window.history.replaceState(window.history.state, "", url); else window.history.pushState({ ...window.history.state, lpcsFiche: true }, "", url); } catch { /* adresse inchangée */ }
    void charger(x.id, x);
  };
  const fermer = () => {
    const ajoutee = window.history.state?.lpcsFiche;
    effacer();
    try { if (ajoutee) window.history.back(); else window.history.replaceState(window.history.state, "", adresse(domaine)); } catch { /* adresse inchangée */ }
  };
  const lireAdresse = useCallback(() => {
    const p = new URLSearchParams(window.location.search), id = p.get("dossier"), th = p.get("theme");
    if (id) { if (ficheVoulue.current !== id) void charger(id); return; }
    effacer();
    setDomaine(LEGISLATIVE_CATEGORIES.some((c) => c.value === th) ? (th as LegislativeCategory) : null);
  }, [charger, effacer]);
  useEffect(() => {
    const t = setTimeout(lireAdresse, 0);
    window.addEventListener("popstate", lireAdresse);
    return () => { clearTimeout(t); window.removeEventListener("popstate", lireAdresse); };
  }, [lireAdresse]);

  const choisir = (d: LegislativeCategory | null, remonter = false) => {
    setDomaine(d); setToutes(false);
    try { window.history.replaceState(window.history.state, "", adresse(d)); } catch { /* adresse inchangée */ }
    if (remonter) haut.current?.scrollIntoView({ block: "start" });
  };
  // La pastille choisie reste visible dans le rail.
  useEffect(() => {
    const r = rail.current, b = r?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (r && b) r.scrollTo({ left: b.offsetLeft - r.clientWidth / 2 + b.offsetWidth / 2, behavior: "smooth" });
  }, [domaine, onglet]);

  const compte = useMemo(() => { const m = new Map<string, number>(); for (const l of lois) m.set(l.categorie, (m.get(l.categorie) ?? 0) + 1); return m; }, [lois]);
  const trouvees = useMemo(() => {
    const mots = sansAccent(recherche).split(/\s+/).filter(Boolean);
    return lois.filter((l) => (!domaine || l.categorie === domaine) && (!mots.length || mots.every((m) => sansAccent(`${l.titre} ${l.bref} ${categoryLabel(l.categorie)}`).includes(m))));
  }, [lois, domaine, recherche]);
  const enCours = type ? cours.filter((l) => l.text_type === type) : cours;
  const accueil = !domaine && !recherche && !toutes;
  const visibles = accueil ? trouvees.slice(0, PREMIERES) : trouvees;
  const domaines = LEGISLATIVE_CATEGORIES.filter((c) => compte.get(c.value));

  const suite: Ouvrable[] = onglet === "cours" ? enCours.map((l) => ({ id: l.id, titre: l.display_title || l.title })) : trouvees;
  const position = suite.findIndex((x) => x.id === (ouvert?.id ?? detail?.dossier?.id));
  const avant = position > 0 ? suite[position - 1] : null, apres = position >= 0 ? suite[position + 1] ?? null : null;

  const ligne = (l: LoiListe, court = false) => <LigneLoi key={l.id} id={l.id} titre={l.titre} bref={court ? undefined : l.bref} date={jour(l.date)} categorie={court || domaine ? null : l.categorie} onOuvrir={() => ouvrir(l)} />;
  const bouton = "flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl border border-border bg-card px-4 text-[15px] font-bold text-foreground transition hover:bg-muted disabled:opacity-60";
  const titre2 = "font-staatliches text-[30px] uppercase leading-none tracking-tight md:text-4xl";
  const charge = <p className="flex items-center justify-center gap-2 py-16 text-[15px] text-muted-foreground" role="status"><Loader2 size={20} className="animate-spin" /> Chargement des textes</p>;
  const panne = (relancer: () => void) => <div className="py-10 text-center" role="alert"><p className="text-[15px] text-foreground">Les textes n&apos;ont pas pu être chargés.</p><button type="button" onClick={relancer} className={`${bouton} mx-auto mt-3 max-w-xs`}>Réessayer</button></div>;
  const chiffres = domaine ? CHIFFRES_DU_DOMAINE[domaine] : null;

  // Regroupées par mois : on se repère dans le temps en faisant défiler.
  const parMois: { m: string; L: LoiListe[] }[] = [];
  for (const l of visibles) { const m = mois(l.date); if (parMois.at(-1)?.m === m) parMois.at(-1)!.L.push(l); else parMois.push({ m, L: [l] }); }

  return (
    <div className="mx-auto max-w-5xl px-4">
      <div role="tablist" aria-label="Lois" className="mt-5 grid grid-cols-3 border-b border-border md:max-w-xl">
        {ONGLETS.map((o) => (
          <button key={o.v} type="button" role="tab" aria-selected={onglet === o.v} onClick={() => setOnglet(o.v)}
            className={`-mb-px min-h-[50px] border-b-[3px] px-1 text-[15px] font-bold leading-tight ${onglet === o.v ? "border-red-600 text-foreground" : "border-transparent text-muted-foreground"}`}>{o.t}</button>
        ))}
      </div>{" "}

      {onglet === "votes" ? <IssuesVotesView /> : <>
        {/* Recherche des lois */}
        <label className="relative mt-4 block">
          <span className="sr-only">Chercher une loi</span>
          <Search size={19} aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input type="search" value={saisie} onChange={(e) => setSaisie(e.target.value)} enterKeyHint="search" autoComplete="off" placeholder="Chercher : retraites, logement…"
            className="min-h-[52px] w-full rounded-2xl border border-border bg-card pl-11 pr-12 text-[16px] text-foreground placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:appearance-none" />
          {saisie && <button type="button" onClick={() => setSaisie("")} aria-label="Effacer la recherche" className="absolute right-1 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center text-muted-foreground"><X size={18} /></button>}
        </label>{" "}

        <div ref={haut} className="scroll-mt-16" />
        {/* Le choix du domaine reste sous le pouce pendant la lecture. */}
        <div className="sticky top-16 z-20 -mx-4 mt-2 lg:static border-b border-border bg-background/95 backdrop-blur">
          <div ref={rail} id="lois-filtre-theme" role="group" aria-label="Domaine" className="relative flex gap-2 overflow-x-auto px-4 py-2.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:flex-wrap">
            {[{ value: null, label: "Tous" }, ...(onglet === "votees" ? domaines : LEGISLATIVE_CATEGORIES)].map((c) => {
              const on = domaine === c.value;
              return (
                <button key={c.label} type="button" aria-pressed={on} onClick={() => choisir(c.value, true)}
                  className={`inline-flex min-h-[44px] shrink-0 items-center gap-2 whitespace-nowrap rounded-full border px-4 text-[14.5px] font-semibold ${on ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-foreground"}`}>
                  {c.value && <IconeDomaine c={c.value} size={16} />}{c.label}{onglet === "votees" && <span className={on ? "opacity-80" : "text-muted-foreground"}>{c.value ? compte.get(c.value) : lois.length}</span>}
                </button>
              );
            })}
          </div>
        </div>{" "}

        {onglet === "votees" && (
          <section className="mt-6" aria-live="polite">
            <h2 className={titre2}>{recherche ? `${trouvees.length} loi${trouvees.length > 1 ? "s" : ""} pour « ${recherche} »` : domaine ? categoryLabel(domaine) : "Les dernières lois votées"}</h2>{" "}
            {!recherche && <p className="mt-1.5 text-[14.5px] leading-relaxed text-muted-foreground">Votées par le Parlement et publiées au Journal officiel. Touchez une loi pour la comprendre.</p>}{" "}
            {etatLois === "charge" && !lois.length ? charge : etatLois === "erreur" && !lois.length ? panne(() => { setEtatLois("charge"); void lireLois(); }) : trouvees.length === 0 ? (
              <div className="py-10 text-center">
                <p className="text-[15px] leading-relaxed text-foreground">Aucune loi votée ne correspond{domaine ? ` dans « ${categoryLabel(domaine)} »` : ""}.</p>
                {domaine && recherche && <button type="button" onClick={() => choisir(null)} className={`${bouton} mx-auto mt-3 max-w-sm`}>Chercher dans tous les domaines</button>}
                <button type="button" onClick={() => setOnglet("cours")} className={`${bouton} mx-auto mt-3 max-w-sm`}>Chercher dans les textes en cours</button>
              </div>
            ) : <>
              {parMois.map((g) => (
                <div key={g.m} className="mt-5">
                  <h3 className="border-b border-border pb-2 text-[15px] font-bold text-foreground">{g.m}</h3>{" "}
                  <ul className="divide-y divide-border">{g.L.map((l) => ligne(l))}</ul>
                </div>
              ))}{" "}
              {accueil && lois.length > PREMIERES && <button type="button" onClick={() => setToutes(true)} className={`${bouton} mt-4`}>Voir les {lois.length} lois par date</button>}
            </>}{" "}

            {chiffres && !recherche && (
              <Link href={`/presidentielles-2027/enjeux/${chiffres.slug}/`} className="mt-6 flex min-h-[56px] items-center gap-3 rounded-2xl bg-muted px-4 py-3 text-[15px] font-bold leading-snug text-foreground">
                <span className="flex-1">{chiffres.nom} : tout comprendre, chiffres et candidats</span>{" "}<ArrowRight size={19} className="shrink-0" />
              </Link>
            )}{" "}
            {!recherche && lois.length > 0 && <AlerteDomaine domaine={domaine ? categoryLabel(domaine) : null} />}{" "}

            {accueil && (
              <div className="mt-12">
                <h2 className={titre2}>Domaine par domaine</h2>{" "}
                <div className="mt-4 grid gap-x-10 gap-y-9 md:grid-cols-2">
                  {domaines.map((c) => (
                    <section key={c.value} aria-label={c.label}>
                      <h3 className="flex items-center gap-2.5 border-b-2 border-foreground pb-2 text-[18px] font-bold"><IconeDomaine c={c.value} size={20} />{c.label}</h3>{" "}
                      <ul className="divide-y divide-border">{lois.filter((l) => l.categorie === c.value).slice(0, PAR_DOMAINE).map((l) => ligne(l, true))}</ul>{" "}
                      {(compte.get(c.value) ?? 0) > PAR_DOMAINE && <button type="button" onClick={() => choisir(c.value, true)} className="inline-flex min-h-[46px] items-center gap-1.5 text-[15px] font-bold underline underline-offset-4">Voir les {compte.get(c.value)} lois <ArrowRight size={16} /></button>}
                    </section>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}{" "}

        {onglet === "cours" && (
          <section className="mt-6">
            <h2 className={titre2}>{domaine ? categoryLabel(domaine) : "En discussion au Parlement"}</h2>{" "}
            <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-3">
              <Choix nom="Où" valeur={chambre} options={CHAMBRES} onChange={setChambre} />
              <Choix nom="Étape" valeur={etape} options={ETAPES} onChange={setEtape} />
              <div className="col-span-2 md:col-span-1"><Choix nom="Proposé par" valeur={type} options={TYPES} onChange={setType} /></div>
            </div>{" "}
            {etatCours === "erreur" ? panne(() => void lireCours()) : etatCours === "charge" && !cours.length ? charge : <>
              {enCours.length === 0 ? <p className="py-12 text-center text-[15px] text-muted-foreground">{resteCours ? "Rien dans les premiers textes lus. Continuez avec les suivants." : "Aucun texte en cours ne correspond à ces choix."}</p> : (
                <ul className={`mt-3 divide-y divide-border ${etatCours === "charge" ? "opacity-50" : ""}`}>
                  {enCours.map((l) => <LigneLoi key={l.id} id={l.id} titre={l.display_title || l.title} date={jour(l.latest_step_at)} categorie={domaine ? null : l.category}
                    etat={<span className="font-bold text-foreground">{ETAT[l.status_code] ?? "En cours"}</span>} onOuvrir={() => ouvrir({ id: l.id, titre: l.display_title || l.title })} />)}
                </ul>
              )}{" "}
              {resteCours && <button type="button" disabled={etatCours === "charge"} onClick={() => void lireCours(cours.at(-1))} className={`${bouton} mt-4`}>{etatCours === "charge" ? "Chargement…" : "Voir les textes suivants"}</button>}
            </>}
          </section>
        )}
      </>}

      <DossierModal detail={detail} loading={ficheCharge} fallback={ouvert ? { id: ouvert.id, title: ouvert.titre } : null} onClose={fermer}
        onPrev={avant ? () => ouvrir(avant) : undefined} onNext={apres ? () => ouvrir(apres) : undefined} prevTitle={avant?.titre ?? null} nextTitle={apres?.titre ?? null} />
    </div>
  );
}
