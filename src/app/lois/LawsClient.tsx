"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { FileText, Loader2, Search, Scale, Vote } from "lucide-react";
import { api } from "@/lib/api";
import {
  LEGISLATIVE_CATEGORIES,
  type LegislativeCategory,
  type LegislativeDossierDetail,
  type LegislativeListItem,
} from "@/lib/legislative";
import { LawCardBody, CARD_CLASS, lawTypeMeta, type LawCardStatus } from "@/components/lois/LawCard";
import IssuesVotesView from "@/components/lois/IssuesVotesView";
import SaveLawButton from "@/components/lois/SaveLawButton";
import DragScroller from "@/components/ui/DragScroller";
import DossierModal from "@/components/lois/DossierModal";

type Tab = "promulgated" | "ongoing" | "enjeux";

// --- Reclassement ergonomique de la navette parlementaire (inspiré de Datan) ---------------
// Chambre où le texte est ACTUELLEMENT examiné.
const CHAMBERS: Array<{ value: string | null; label: string; short: string }> = [
  { value: null, label: "Toutes les chambres", short: "Toutes" },
  { value: "AN", label: "Assemblée nationale", short: "Assemblée nationale" },
  { value: "SENAT", label: "Sénat", short: "Sénat" },
];
const TYPES: Array<{ value: string | null; label: string }> = [
  { value: null, label: "Tous les textes" },
  { value: "proposal", label: "Propositions de loi" },
  { value: "bill", label: "Projets de loi" },
];
// Étape courante dans la navette.
const STAGES: Array<{ value: string | null; label: string }> = [
  { value: null, label: "Toutes les étapes" },
  { value: "filed", label: "Déposé" },
  { value: "committee", label: "En commission" },
  { value: "public_debate", label: "En séance" },
  { value: "voted", label: "Voté" },
];
const stageLabel = (code?: string | null) => STAGES.find(s => s.value === code)?.label || null;
// Étape courante → badge de statut coloré (façon fil « Derniers votes »).
const stageStatus = (code?: string | null): LawCardStatus =>
  code === "voted" ? { label: "Voté", tone: "green" }
  : code === "public_debate" ? { label: "En séance", tone: "blue" }
  : code === "filed" ? { label: "Déposé", tone: "slate" }
  : { label: stageLabel(code) || "En commission", tone: "amber" };

function LawsContent({ initialItems }: { initialItems?: LegislativeListItem[] }) {
  const [tab, setTab] = useState<Tab>("promulgated");
  const [category, setCategory] = useState<LegislativeCategory | null>(null);
  const [search, setSearch] = useState("");
  // Filtres propres à la navette parlementaire (onglet « textes en cours »).
  const [chamber, setChamber] = useState<string | null>(null);   // AN | SENAT (côté serveur)
  const [stage, setStage] = useState<string | null>(null);       // status_code (côté serveur)
  const [textType, setTextType] = useState<string | null>(null); // proposal | bill (côté client)
  // Les dernières lois promulguées, lues à la construction du site : affichées d'emblée
  // (et visibles des moteurs de recherche), puis rafraîchies sans faire clignoter la liste.
  const [items, setItems] = useState<LegislativeListItem[]>(initialItems ?? []);
  const [loading, setLoading] = useState(!initialItems?.length);
  const rafraichirEnSilence = useRef(!!initialItems?.length);
  const [error, setError] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [detail, setDetail] = useState<LegislativeDossierDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [openedItem, setOpenedItem] = useState<LegislativeListItem | null>(null); // repli si détail muet
  const hydratedFromUrl = useRef(false);

  const load = useCallback(async () => {
    if (tab === "enjeux") { setLoading(false); return; }   // l'onglet Enjeux charge ses propres données
    const silencieux = rafraichirEnSilence.current;
    rafraichirEnSilence.current = false;
    if (!silencieux) setLoading(true);
    setError(null);
    // 14/12/2026 : un échec passager de la base (pendant l'écriture d'un cron) affichait
    // « momentanément indisponibles » ; on réessaie deux fois avant de l'afficher.
    const lire = () => tab === "promulgated"
      ? api.getPromulgatedLaws({ category, search, limit: 40 })
      : api.getLegislativeDossiers({ category, search, chamber: chamber || undefined, status: stage || undefined, limit: 40 });
    try {
      let rows;
      try { rows = await lire(); }
      catch {
        await new Promise(r => setTimeout(r, 1500));
        try { rows = await lire(); }
        catch { await new Promise(r => setTimeout(r, 4000)); rows = await lire(); }
      }
      setItems(rows); setHasMore(rows.length === 40);
    } catch (cause) {
      console.error(cause);
      // Rafraîchissement de la liste déjà affichée : on la garde plutôt que d'afficher une erreur.
      if (!silencieux) setError("Les données législatives sont momentanément indisponibles.");
    } finally { setLoading(false); }
  }, [tab, category, search, chamber, stage]);

  // Le type (proposition/projet) est filtré côté client (non porté par le RPC).
  const visibleItems = tab === "ongoing" && textType ? items.filter(i => (i as any).text_type === textType) : items;

  useEffect(() => { const timer = window.setTimeout(load, 250); return () => window.clearTimeout(timer); }, [load]);

  /**
   * Inscrit le texte ouvert dans l'adresse SANS passer par le routeur.
   *
   * `router.replace` déclenche une navigation Next ; sur un site exporté en statique,
   * elle peut aller jusqu'au rechargement complet de la page — la liste repart de
   * zéro, la fiche aussi, et le panneau reste sur son rond qui tourne le temps que
   * tout se reconstruise. L'adresse reste partageable, la page ne bouge plus.
   */
  const inscrireAdresse = (url: string) => {
    try { window.history.replaceState(window.history.state, "", url); } catch { /* adresse inchangée */ }
  };

  const openDossier = useCallback(async (id: string, item?: LegislativeListItem) => {
    setOpenedItem(item || null); setDetailLoading(true); setDetail(null);
    inscrireAdresse(`/lois/?dossier=${id}`);
    try { setDetail(await api.getLegislativeDossier(id)); } finally { setDetailLoading(false); }
  }, []);

  useEffect(() => {
    if (hydratedFromUrl.current) return;
    hydratedFromUrl.current = true;
    // Lu directement dans l'adresse : useSearchParams obligeait à rendre toute la liste dans
    // le navigateur seulement (rien dans le HTML construit).
    const params = new URLSearchParams(window.location.search);
    const id = params.get("dossier");
    if (id) void openDossier(id);
    // 14/12/2026 : ?theme=<catégorie> (lien « Que dit la loi aujourd'hui ? » des fiches candidats) :
    // la liste arrive filtrée sur ce thème, et on y descend.
    const theme = params.get("theme");
    if (!id && theme && LEGISLATIVE_CATEGORIES.some(c => c.value === theme)) {
      setCategory(theme as LegislativeCategory);
      setTimeout(() => document.getElementById("lois-filtre-theme")?.scrollIntoView({ behavior: "smooth", block: "start" }), 500);
    }
  }, [openDossier]);

  const closeDossier = () => { setDetail(null); setDetailLoading(false); setOpenedItem(null); inscrireAdresse("/lois/"); };

  /**
   * Passe au texte précédent ou suivant de la liste affichée.
   *
   * On se repère sur le texte ouvert plutôt que sur un indice gardé en mémoire : les
   * filtres peuvent avoir redessiné la liste entre-temps, et un indice périmé ouvrirait
   * un texte sans rapport. Renvoie null aux extrémités, ce qui éteint la flèche.
   */
  const voisin = (sens: -1 | 1): LegislativeListItem | null => {
    const courant = detail?.dossier?.id ?? openedItem?.id;
    if (!courant) return null;
    const i = visibleItems.findIndex(x => x.id === courant);
    if (i < 0) return null;
    return visibleItems[i + sens] ?? null;
  };
  const precedent = voisin(-1);
  const suivant = voisin(1);

  const loadMore = async () => {
    const last = items.at(-1); if (!last) return;
    setLoading(true);
    try {
      const rows = tab === "promulgated"
        ? await api.getPromulgatedLaws({ category, search, cursorDate: last.promulgated_at || undefined, cursorId: last.jorf_id || undefined, limit: 40 })
        : await api.getLegislativeDossiers({ category, search, chamber: chamber || undefined, status: stage || undefined, cursorDate: last.cursor_date || undefined, cursorId: last.official_id, limit: 40 });
      setItems(current => [...current, ...rows]); setHasMore(rows.length === 40);
    } finally { setLoading(false); }
  };

  return (
    <section className="mx-auto max-w-7xl px-4 pb-24 text-foreground">
      <div className="flex flex-col gap-5 rounded-[2rem] border border-border bg-muted p-5 md:p-8">
        {/* Onglets : sur mobile, icône AU-DESSUS d'un libellé court centré (fini le texte qui se
            replie de travers) ; sur desktop, disposition en ligne inchangée. */}
        <div className="grid grid-cols-3 gap-2 rounded-2xl bg-card p-2 shadow-sm">
          <button onClick={() => setTab("promulgated")} className={`flex flex-col items-center justify-center gap-1.5 rounded-xl px-2 py-3 text-center text-xs font-black leading-tight transition md:flex-row md:gap-2 md:py-4 md:text-base ${tab === "promulgated" ? "bg-red-600 text-white" : "text-muted-foreground"}`}><Scale size={18} className="shrink-0" />{" "}<span>Lois promulguées</span></button>{" "}
          <button onClick={() => setTab("ongoing")} className={`flex flex-col items-center justify-center gap-1.5 rounded-xl px-2 py-3 text-center text-xs font-black leading-tight transition md:flex-row md:gap-2 md:py-4 md:text-base ${tab === "ongoing" ? "bg-slate-950 text-white" : "text-muted-foreground"}`}><FileText size={18} className="shrink-0" />{" "}<span>Textes en cours</span></button>{" "}
          <button onClick={() => setTab("enjeux")} className={`flex flex-col items-center justify-center gap-1.5 rounded-xl px-2 py-3 text-center text-xs font-black leading-tight transition md:flex-row md:gap-2 md:py-4 md:text-base ${tab === "enjeux" ? "bg-violet-600 text-white" : "text-muted-foreground"}`}><Vote size={18} className="shrink-0" />{" "}<span>Votes par enjeu</span></button>
        </div>{" "}
        {tab !== "enjeux" && (
        <div className="flex flex-col gap-3 md:flex-row">
          <label className="flex flex-1 items-center gap-3 rounded-xl border border-border bg-card px-4 text-muted-foreground focus-within:border-slate-400"><Search size={18} />{" "}<input value={search} onChange={event => setSearch(event.target.value)} className="w-full bg-transparent py-4 outline-none text-foreground placeholder:text-slate-400" placeholder="Rechercher un texte officiel" /></label>{" "}
          <select id="lois-filtre-theme" value={category || ""} onChange={event => setCategory((event.target.value || null) as LegislativeCategory | null)} className="rounded-xl border border-border bg-card px-4 py-4 font-bold text-foreground outline-none"><option value="">Toutes les catégories</option>{LEGISLATIVE_CATEGORIES.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}</select>
        </div>
        )}{" "}

        {/* Sous-filtres de la navette : où en est le texte, quel type, quelle étape. */}
        {tab === "ongoing" && (
          <div className="flex flex-col gap-3 border-t border-border pt-4">
            <div>
              <p className="mb-2 text-[10px] font-black uppercase tracking-widest text-muted-foreground">Chambre saisie actuellement</p>{" "}
              <div className="inline-flex flex-wrap gap-2">
                {CHAMBERS.map(c => (
                  <button key={c.label} onClick={() => setChamber(c.value)} className={`rounded-full px-4 py-2 text-[11px] font-black uppercase tracking-wide transition ${chamber === c.value ? "bg-slate-950 text-white shadow" : "bg-card border border-border text-muted-foreground hover:border-slate-400"}`}>{c.short}{" "}</button>
                ))}
              </div>
            </div>{" "}
            <div className="flex flex-col gap-3 sm:flex-row sm:gap-8">
              <div>
                <p className="mb-2 text-[10px] font-black uppercase tracking-widest text-muted-foreground">Type de texte</p>{" "}
                <div className="inline-flex flex-wrap gap-2">
                  {TYPES.map(t => (
                    <button key={t.label} onClick={() => setTextType(t.value)} className={`rounded-full px-4 py-2 text-[11px] font-black uppercase tracking-wide transition ${textType === t.value ? "bg-red-600 text-white shadow" : "bg-card border border-border text-muted-foreground hover:border-red-300"}`}>{t.label}{" "}</button>
                  ))}
                </div>
              </div>{" "}
              <div>
                <p className="mb-2 text-[10px] font-black uppercase tracking-widest text-muted-foreground">Étape</p>{" "}
                <div className="inline-flex flex-wrap gap-2">
                  {STAGES.map(s => (
                    <button key={s.label} onClick={() => setStage(s.value)} className={`rounded-full px-4 py-2 text-[11px] font-black uppercase tracking-wide transition ${stage === s.value ? "bg-amber-500 text-slate-950 shadow" : "bg-card border border-border text-muted-foreground hover:border-amber-300"}`}>{s.label}{" "}</button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>{" "}

      {tab === "enjeux" ? <IssuesVotesView /> : (<>
      <div className="mt-10"><h2 className="text-4xl font-staatliches uppercase md:text-6xl text-foreground">{tab === "promulgated" ? "Publiées au Journal officiel" : "Dans la navette parlementaire"}</h2>{" "}<p className="mt-2 text-muted-foreground">{tab === "promulgated" ? "Seule une publication JORF peut faire apparaître un texte ici." : "Suivez chaque texte : la chambre qui l'examine, son type et son étape."}</p></div>{" "}
      {loading && <div className="flex justify-center py-24"><Loader2 className="animate-spin text-red-700 dark:text-red-400" /></div>}{" "}
      {error && <div className="mt-8 rounded-2xl bg-red-50 dark:bg-red-500/10 p-5 font-bold text-red-800 dark:text-red-300">{error}</div>}{" "}
      {!loading && !error && visibleItems.length > 0 && <DragScroller ariaLabel="Textes législatifs" className="mt-8 !gap-5 pb-3">{visibleItems.map(item => {
        const status: LawCardStatus | null = tab === "promulgated"
          ? { label: "Promulguée", tone: "green" }
          : stageStatus(item.status_code);
        // Accent de bordure coloré par type (proposition = violet, projet = cyan), onglet « en cours ».
        const cardType = tab === "ongoing" ? (item as any).text_type : null;
        const accent = lawTypeMeta(cardType)?.accent || "";
        return (
          <div key={item.id} className="relative w-[82vw] max-w-[22rem] shrink-0">
            <button onClick={() => openDossier(item.id, item)} className={`${CARD_CLASS} ${accent}`}>
              <LawCardBody
                title={item.display_title || item.title}
                date={item.promulgated_at || item.latest_step_at}
                status={status}
                category={item.category}
                type={cardType}
              />
            </button>
            <SaveLawButton itemId={item.id} />{" "}
          </div>
        );
      })}
      {hasMore && (
        <button type="button" onClick={loadMore} disabled={loading}
          className="flex w-40 shrink-0 flex-col items-center justify-center gap-2 rounded-[2rem] border border-dashed border-border text-[11px] font-black uppercase tracking-widest text-muted-foreground transition hover:border-slate-400 hover:text-foreground disabled:opacity-50">
          <span className="text-2xl leading-none">+</span>{" "}
          Textes suivants
        </button>
      )}
      </DragScroller>}{" "}
      {!loading && !error && !visibleItems.length && <div className="py-20 text-center text-muted-foreground">Aucun texte officiel ne correspond à ces filtres.</div>}
      </>)}
      <DossierModal
        detail={detail} loading={detailLoading} fallback={openedItem} onClose={closeDossier}
        onPrev={precedent ? () => openDossier(precedent.id, precedent) : undefined}
        onNext={suivant ? () => openDossier(suivant.id, suivant) : undefined}
        prevTitle={precedent?.display_title || precedent?.title || null}
        nextTitle={suivant?.display_title || suivant?.title || null}
      />
    </section>
  );
}

export default function LawsClient({ initialItems }: { initialItems?: LegislativeListItem[] }) {
  return <Suspense fallback={<div className="flex justify-center py-24"><Loader2 className="animate-spin text-red-700 dark:text-red-400" /></div>}><LawsContent initialItems={initialItems} /></Suspense>;
}
