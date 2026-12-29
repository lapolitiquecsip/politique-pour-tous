"use client";

import { motion, AnimatePresence } from "framer-motion";
import {
  MapPin, Users, Building2, TrendingUp, Search, ArrowRight, Vote,
  History, Building, ChevronRight, Map, Layers, LayoutGrid, Lock, Loader2, Star, Coins, Scale, ShieldCheck
} from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useState, useEffect, useRef, Suspense } from "react";
import Link from "next/link";
import DragScroller from "@/components/ui/DragScroller";
import GlossaryText from "@/components/ui/GlossaryText";
import { usePremium } from "@/lib/hooks/usePremium";
import { api } from "@/lib/api";
import { getPremiumUrl, cn } from "@/lib/utils";
import { departmentPaths } from "@/lib/data/departmentPaths";
import { provenanceLine } from "@/lib/data/indicator-sources";
import { useCommuneSearch } from "@/lib/hooks/useCommuneSearch";
import type { CommuneResult } from "@/lib/hooks/useCommuneSearch";
import CommuneDetailPanel from "@/components/local/CommuneDetailPanel";
import TerritoryDetailPanel from "@/components/local/TerritoryDetailPanel";
import { REGIONS, DEPARTMENTS } from "@/lib/data/territories";
import { StaggerTestimonials } from "@/components/ui/stagger-testimonials";
import { AwardBadge } from "@/components/ui/award-badge";
import LocalHero from "@/components/local/LocalHero";
import SectionNav from "@/components/lois/SectionNav";

const getPartyTheme = (party: string) => {
  switch (party) {
    case "PS":
      return {
        badge: "bg-rose-600 text-white shadow-rose-600/30",
        text: "text-rose-700 dark:text-rose-400",
        hoverBg: "group-hover/btn:bg-rose-600",
        hoverText: "group-hover:text-rose-600"
      };
    case "EELV":
      return {
        badge: "bg-emerald-600 text-white shadow-emerald-600/30",
        text: "text-emerald-700 dark:text-emerald-400",
        hoverBg: "group-hover/btn:bg-emerald-600",
        hoverText: "group-hover:text-emerald-600"
      };
    case "LR":
      return {
        badge: "bg-blue-600 text-white shadow-blue-600/30",
        text: "text-blue-700 dark:text-blue-400",
        hoverBg: "group-hover/btn:bg-blue-600",
        hoverText: "group-hover:text-blue-600"
      };
    case "Horizons":
      return {
        badge: "bg-cyan-600 text-white shadow-cyan-600/30",
        text: "text-cyan-700 dark:text-cyan-400",
        hoverBg: "group-hover/btn:bg-cyan-600",
        hoverText: "group-hover:text-cyan-600"
      };
    case "MoDem":
      return {
        badge: "bg-orange-700 text-white shadow-orange-500/30",
        text: "text-orange-400",
        hoverBg: "group-hover/btn:bg-orange-500",
        hoverText: "group-hover:text-orange-500"
      };
    case "UDI":
      return {
        badge: "bg-amber-500 text-slate-950 shadow-amber-500/30",
        text: "text-amber-700 dark:text-amber-400",
        hoverBg: "group-hover/btn:bg-amber-500",
        hoverText: "group-hover:text-amber-500"
      };
    case "PRG":
      return {
        badge: "bg-fuchsia-600 text-white shadow-fuchsia-600/30",
        text: "text-fuchsia-500",
        hoverBg: "group-hover/btn:bg-fuchsia-600",
        hoverText: "group-hover:text-fuchsia-600"
      };
    case "Renaissance":
    case "RE":
    case "LREM":
      return {
        badge: "bg-sky-600 text-white shadow-sky-600/30",
        text: "text-sky-500",
        hoverBg: "group-hover/btn:bg-sky-600",
        hoverText: "group-hover:text-sky-600"
      };
    case "DVD":
      return {
        badge: "bg-indigo-900 text-white shadow-indigo-900/30",
        text: "text-indigo-700 dark:text-indigo-400",
        hoverBg: "group-hover/btn:bg-indigo-900",
        hoverText: "group-hover:text-indigo-900"
      };
    case "DVG":
    default:
      return {
        badge: "bg-fuchsia-600 text-white shadow-fuchsia-600/30",
        text: "text-fuchsia-700 dark:text-fuchsia-400",
        hoverBg: "group-hover/btn:bg-fuchsia-600",
        hoverText: "group-hover:text-fuchsia-600"
      };
  }
};

const cardColors = [
  { text: 'text-pink-500', bg: 'bg-pink-500', lightBg: 'bg-pink-50 dark:bg-pink-500/10' },
  { text: 'text-emerald-500', bg: 'bg-emerald-500', lightBg: 'bg-emerald-50 dark:bg-emerald-500/10' },
  { text: 'text-blue-500', bg: 'bg-blue-500', lightBg: 'bg-blue-50 dark:bg-blue-500/10' },
  { text: 'text-purple-500', bg: 'bg-purple-500', lightBg: 'bg-purple-50 dark:bg-purple-500/10' },
  { text: 'text-amber-700 dark:text-amber-400', bg: 'bg-amber-500', lightBg: 'bg-amber-50 dark:bg-amber-500/10' },
  { text: 'text-rose-500', bg: 'bg-rose-500', lightBg: 'bg-rose-50 dark:bg-rose-500/10' },
  { text: 'text-indigo-500', bg: 'bg-indigo-500', lightBg: 'bg-indigo-50 dark:bg-indigo-500/10' },
  { text: 'text-cyan-500', bg: 'bg-cyan-500', lightBg: 'bg-cyan-50 dark:bg-cyan-500/10' },
];

const DepartmentGridCard: React.FC<{
  item: any;
  onSelect: (item: any) => void;
  isPremium?: boolean;
}> = ({ item, onSelect, isPremium }) => {
  const colorIndex = (item.id.charCodeAt(0) + (item.id.charCodeAt(item.id.length - 1) || 0)) % cardColors.length;
  const theme = cardColors[colorIndex];

  // Resolve party theme or fall back to standard color index theme
  const partyTheme = getPartyTheme(item.party);
  const cardTheme = partyTheme.text !== "text-fuchsia-700 dark:text-fuchsia-400" ? partyTheme : {
    badge: `bg-${theme.text.split('-')[1]}-600 text-white shadow-${theme.text.split('-')[1]}-600/30`,
    text: theme.text,
    hoverBg: `group-hover/btn:${theme.bg}`,
    hoverText: `group-hover:${theme.text}`
  };

  const pathData = departmentPaths[item.id];

  return (
    <motion.div
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={{ y: -6, transition: { duration: 0.2 } }}
      onClick={() => onSelect(item)}
      className="cursor-pointer border border-border/80 bg-card rounded-3xl overflow-hidden flex flex-col hover:border-slate-300 hover:shadow-xl transition-all duration-300 shadow-sm"
    >
      {/* Top Banner: Colored background and two columns */}
      <div className={cn("relative h-36 shrink-0 w-full flex items-center justify-between overflow-hidden border-b border-border px-6", theme.lightBg)}>
        {/* Subtle background graphic */}
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(255,255,255,0.4),transparent_70%)]" />{" "}

        {/* Left column: Text */}
        <div className="relative z-10 max-w-[65%] space-y-1">
          <span className={cn("text-[9px] font-black uppercase tracking-widest px-2.5 py-0.5 rounded-full bg-card border inline-block shadow-sm", theme.text)}>
            N° {item.id}
          </span>{" "}
          <p className="text-slate-400 font-bold text-[8px] uppercase tracking-widest mt-1">Département</p>{" "}
          <h4 className="text-foreground font-extrabold text-lg leading-tight line-clamp-2">{item.name}</h4>
        </div>{" "}

        {/* Right column: Geographic Shape */}
        <div className="relative w-20 h-20 shrink-0 flex items-center justify-center rounded-2xl bg-white/90 border border-border/80 shadow-md overflow-hidden p-2 transition-transform hover:scale-105">
          {pathData ? (
            <svg
              viewBox={pathData.viewBox}
              className={cn("w-full h-full drop-shadow-sm opacity-90", theme.text)}
              preserveAspectRatio="xMidYMid meet"
            >
              <path
                d={pathData.d}
                fill="currentColor"
                stroke="white"
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
            </svg>
          ) : (
            <MapPin size={28} className={theme.text} />
          )}
        </div>
      </div>{" "}

      {/* Body Content */}
      <div className="p-6 flex-1 flex flex-col justify-between space-y-5 bg-card">
        <div className="space-y-3">
          {/* President row */}
          <div className="flex items-center gap-3">
            <div className={cn("w-9 h-9 rounded-xl flex items-center justify-center shrink-0 bg-muted border border-border text-muted-foreground")}>
              <Users size={14} />
            </div>{" "}
            <div className="min-w-0">
              <p className="text-[8px] font-black uppercase tracking-widest text-slate-400">Président</p>{" "}
              <p className="font-bold text-foreground text-xs truncate">{item.president}</p>
            </div>
          </div>{" "}

          {/* Party row */}
          <div className="flex items-center gap-3">
            <div className={cn("w-9 h-9 rounded-xl flex items-center justify-center shrink-0 bg-muted border border-border text-muted-foreground")}>
              <Building2 size={14} />
            </div>{" "}
            <div className="min-w-0">
              <p className="text-[8px] font-black uppercase tracking-widest text-slate-400">Parti Majoritaire</p>{" "}
              <span className={cn("inline-block font-black text-[9px] px-2 py-0.5 rounded-full mt-0.5 border border-border shadow-sm bg-muted text-slate-700 dark:text-slate-200",
                item.party !== "N/A" && "font-black"
              )}>
                {item.party}
              </span>
            </div>
          </div>
        </div>{" "}

        {/* Action Button */}
        <div className="pt-3 border-t border-slate-50 flex items-center justify-between group/btn">
          <span className={cn("text-[9px] font-black uppercase tracking-widest transition-colors duration-200", cardTheme.text)}>
            Analyser
          </span>{" "}
          <div className={cn("w-8 h-8 rounded-full bg-muted flex items-center justify-center text-slate-400 transition-all duration-300",
            "group-hover/btn:bg-rose-600 group-hover/btn:text-white group-hover/btn:scale-110 shadow-sm"
          )}>
            <ChevronRight size={14} />
          </div>
        </div>
      </div>
    </motion.div>
  );
};

/** Une région ou un département sur téléphone : une ligne, toute la ligne ouvre la fiche. */
function LigneTerritoire({ item, onSelect }: { item: any; onSelect: (t: any) => void }) {
  return (
    <li>
      <button type="button" onClick={() => onSelect(item)}
        className="flex min-h-[64px] w-full items-center gap-3 rounded-2xl border border-border bg-card p-3 text-left shadow-sm transition active:scale-[0.99] dark:bg-slate-900">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-rose-500/10 text-[12px] font-black text-rose-700 dark:text-rose-300">
          {item.type === "region" ? <Map size={18} /> : item.id}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-bold text-foreground">{item.name}</span>
          {item.president && <span className="block truncate text-[12px] text-muted-foreground">{item.president}{item.party && item.party !== "N/A" ? ` · ${item.party}` : ""}</span>}
        </span>
        <ChevronRight size={18} className="shrink-0 text-muted-foreground" />
      </button>
    </li>
  );
}

// Featured cities shown by default (Top 20)
const FEATURED_CITIES = [
  { name: "Paris", code: "75056", mayor: "Emmanuel Grégoire", party: "PS", population: "2.1M", image: "/cities/paris_bg_1779624272735.webp" },
  { name: "Marseille", code: "13055", mayor: "Benoît Payan", party: "DVG", population: "870K", image: "/cities/marseille_bg_1779624285652.webp" },
  { name: "Lyon", code: "69123", mayor: "Grégory Doucet", party: "EELV", population: "522K", image: "/cities/lyon_bg_1779624298539.webp" },
  { name: "Toulouse", code: "31555", mayor: "Jean-Luc Moudenc", party: "LR", population: "498K", image: "/cities/toulouse_bg_1779624313174.webp" },
  { name: "Nice", code: "06088", mayor: "Eric Ciotti", party: "LR", population: "342K", image: "/cities/nice_bg_1779624331877.webp" },
  { name: "Nantes", code: "44109", mayor: "Johanna Rolland", party: "PS", population: "320K", image: "/cities/nantes_bg_1779624348520.webp" },
  { name: "Montpellier", code: "34172", mayor: "Michaël Delafosse", party: "PS", population: "300K", image: "/cities/montpellier_bg_1779624362702.webp" },
  { name: "Strasbourg", code: "67482", mayor: "Catherine Trautmann", party: "PS", population: "290K", image: "/cities/strasbourg_bg_1779624376756.webp" },
  { name: "Bordeaux", code: "33063", mayor: "Thomas Cazenave", party: "Horizons", population: "260K", image: "/cities/bordeaux_bg_1779624397748.webp" },
  { name: "Lille", code: "59350", mayor: "Arnaud Deslandes", party: "PS", population: "236K", image: "/cities/lille_bg_1779624410952.webp" },
  { name: "Rennes", code: "35238", mayor: "Nathalie Appéré", party: "PS", population: "225K", image: "/cities/rennes_bg_1779624423348.webp" },
  { name: "Reims", code: "51454", mayor: "Arnaud Robinet", party: "Horizons", population: "180K", image: "/cities/reims_bg_1779624439328.webp" },
  { name: "Toulon", code: "83137", mayor: "Josée Massi", party: "DVD", population: "180K", image: "/cities/toulon_bg_1779624460673.webp" },
  { name: "Saint-Étienne", code: "42218", mayor: "Régis Juanico", party: "PS", population: "174K", image: "/cities/saint_etienne_bg_1779624474559.webp" },
  { name: "Le Havre", code: "76351", mayor: "Édouard Philippe", party: "Horizons", population: "165K", image: "/cities/le_havre_bg_1779624488137.webp" },
  { name: "Grenoble", code: "38185", mayor: "Laurence Ruffin", party: "EELV", population: "158K", image: "/cities/grenoble_bg_1779624501302.webp" },
  { name: "Dijon", code: "21231", mayor: "Nathalie Koenders", party: "PS", population: "158K", image: "/cities/dijon_bg_1779624520804.webp" },
  { name: "Angers", code: "49007", mayor: "Christophe Béchu", party: "Horizons", population: "155K", image: "/cities/angers_bg.webp" },
  { name: "Nîmes", code: "30189", mayor: "Vincent Bouget", party: "DVG", population: "148K", image: "/cities/nimes_bg.webp" },
  { name: "Villeurbanne", code: "69266", mayor: "Cédric Van Styvendael", party: "PS", population: "154K", image: "/cities/villeurbanne_bg.webp" },
];

// Aperçu du comparateur : deux territoires réels et trois indicateurs officiels,
// lus en base comme dans le comparateur lui-même (aucun chiffre écrit ici).
// Chaque valeur est montrée avec son producteur et son année.
type TeaserMetric = { label: string; key: string; format: (v: number) => string };
const nombreFr = (v: number, d = 1) => v.toLocaleString("fr-FR", { maximumFractionDigits: d });
const teaserConfigs: Record<"commune" | "departement" | "region", {
  title: string; description: string;
  entityA: string; subA: string; codeA: string;
  entityB: string; subB: string; codeB: string;
  metrics: TeaserMetric[];
}> = {
  commune: {
    title: "Comparateur de communes",
    description: "Comparez les indicateurs publics de deux villes — délinquance enregistrée, prix de l'immobilier, qualité de l'air, risques… — chacun avec sa source et son année.",
    entityA: "Lyon", subA: "69000", codeA: "69123",
    entityB: "Bordeaux", subB: "33000", codeB: "33063",
    metrics: [
      { label: "Violences / 1 000 hab.", key: "securite.atteintesPersonnes", format: v => nombreFr(v) },
      { label: "Vols et cambriolages / 1 000 hab.", key: "securite.atteintesBiens", format: v => nombreFr(v) },
      { label: "Prix médian au m²", key: "logement.prixM2", format: v => `${nombreFr(v, 0)} €` },
    ],
  },
  departement: {
    title: "Comparateur de départements",
    description: "Comparez l'emploi, les revenus, l'éducation, la santé, la sécurité et le logement de deux départements, à partir des chiffres officiels datés.",
    entityA: "Rhône", subA: "N° 69", codeA: "69",
    entityB: "Gironde", subB: "N° 33", codeB: "33",
    metrics: [
      { label: "Taux de chômage", key: "economie.chomage", format: v => `${nombreFr(v)} %` },
      { label: "Réussite au bac", key: "education.bac", format: v => `${nombreFr(v)} %` },
      { label: "Violences / 1 000 hab.", key: "securite.atteintesPersonnes", format: v => nombreFr(v) },
    ],
  },
  region: {
    title: "Comparateur de régions",
    description: "Comparez les finances, l'emploi et les conditions de vie de deux régions, à partir des chiffres officiels datés.",
    entityA: "Île-de-France", subA: "Région", codeA: "R11",
    entityB: "PACA", subB: "Région", codeB: "R93",
    metrics: [
      { label: "Budget par habitant", key: "finances.budgetHabitant", format: v => `${nombreFr(v, 0)} €` },
      { label: "Taux d'endettement", key: "finances.endettement", format: v => `${nombreFr(v)} %` },
      { label: "Taux de chômage", key: "economie.chomage", format: v => `${nombreFr(v)} %` },
    ],
  },
};

const lireCase = (data: any, key: string): number | null => {
  const v = key.split(".").reduce((o, k) => (o == null ? null : o[k]), data);
  return typeof v === "number" ? v : null;
};

export default function LocalPoliticsPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-muted flex items-center justify-center"><Loader2 className="animate-spin text-rose-700 dark:text-rose-400" size={40} /></div>}>
      <LocalPoliticsContent />
    </Suspense>
  );
}

function LocalPoliticsContent() {
  const { userId, isPremium, loading: pLoading } = usePremium();
  const searchParams = useSearchParams();
  const [activeTab, setActiveTab] = useState<"region" | "departement" | "commune">("commune");
  const [search, setSearch] = useState("");
  const [visibleCount, setVisibleCount] = useState(12);

  useEffect(() => {
    setVisibleCount(12);
  }, [search, activeTab]);
  const communeSearch = useCommuneSearch();
  const [selectedCommune, setSelectedCommune] = useState<CommuneResult | null>(null);
  const [showDropdown, setShowDropdown] = useState(false);
  const [savedItems, setSavedItems] = useState<any[]>([]);
  const [loadingSave, setLoadingSave] = useState<string | null>(null);
  const [dynamicTerritories, setDynamicTerritories] = useState<any[]>([]);

  useEffect(() => {
    if (userId && isPremium) {
      api.getUserSavedItems(userId).then(setSavedItems);
    }
    api.getTerritories().then(data => {
      if (data && data.length > 0) setDynamicTerritories(data);
    });
    // Pre-load mayors DB to avoid "Données non disponibles" on direct clicks
    communeSearch.ensureMayorsLoaded();
  }, [userId, isPremium, communeSearch]);

  const [selectedTerritory, setSelectedTerritory] = useState<any | null>(null);

  // Les cartes « Par où commencer ? » de l'en-tête : bon onglet, puis la recherche à l'écran.
  // Sur ordinateur, le curseur est déjà dans le champ ; pas sur téléphone, où le clavier
  // surgirait et masquerait la moitié de l'écran.
  const champRecherche = useRef<HTMLInputElement>(null);
  const choisirEchelon = (e: "commune" | "departement" | "region", focus = false) => {
    setActiveTab(e);
    setSearch("");
    setShowDropdown(false);
    if (e !== "commune") setSelectedCommune(null);
    requestAnimationFrame(() => setTimeout(() => {
      const champ = champRecherche.current;
      // Le champ, sous le sommaire collant : il reste visible au-dessus du clavier.
      if (champ) window.scrollTo({ top: champ.getBoundingClientRect().top + window.scrollY - 140, behavior: "smooth" });
      // Clavier : quand on l'a demandé (« Trouver ma commune »), ou d'office sur ordinateur.
      if (focus || window.matchMedia("(pointer: fine)").matches) setTimeout(() => champ?.focus({ preventScroll: true }), focus ? 600 : 0);
    }, 50));
  };

  // Vrais chiffres de l'aperçu du comparateur, rechargés au changement d'onglet.
  const [teaserData, setTeaserData] = useState<{ tab: string; a: any; b: any } | null>(null);
  useEffect(() => {
    const config = teaserConfigs[activeTab];
    let annule = false;
    Promise.all([api.getTerritoryDetail(config.codeA, config.entityA), api.getTerritoryDetail(config.codeB, config.entityB)])
      .then(([a, b]) => { if (!annule) setTeaserData({ tab: activeTab, a, b }); })
      .catch(() => { if (!annule) setTeaserData({ tab: activeTab, a: null, b: null }); });
    return () => { annule = true; };
  }, [activeTab]);

  useEffect(() => {
    const code = searchParams.get('code');
    const type = searchParams.get('type');

    if (code && type) {
      if (type === 'commune') {
        setActiveTab('commune');
        // Fetch commune data and open panel
        const fetchCommune = async () => {
           try {
             const res = await fetch(`https://geo.api.gouv.fr/communes/${code}?fields=nom,code,codesPostaux,population,departement,region`, { signal: AbortSignal.timeout(8000) });
             const data = await res.json();
             if (data && data.code) {
               setSelectedCommune(data);
             }
           } catch (e) {
             console.error("Error fetching linked commune:", e);
           }
        };
        fetchCommune();
      } else if (type === 'region' || type === 'department') {
        // Le favori est enregistré par NOM (cf. TerritoryDetailPanel). On retrouve
        // l'item et on OUVRE directement sa fiche (panneau), sans laisser l'utilisateur
        // sur la page générale.
        const norm = (s: string) => (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
        const target = norm(decodeURIComponent(code));
        const list = type === 'region' ? REGIONS : DEPARTMENTS;
        const found = list.find((t: any) => norm(t.name) === target || norm(t.id) === target);
        setActiveTab(type === 'region' ? 'region' : 'departement');
        if (found) {
          setSelectedTerritory({ id: found.id, name: found.name, type });
        } else {
          setSearch(decodeURIComponent(code)); // repli : filtre la grille
        }
      }
    }
  }, [searchParams]);

  const toggleFavorite = async (id: string, type: 'region' | 'department') => {
    if (!userId) {
      alert("Veuillez vous connecter pour enregistrer vos favoris.");
      return;
    }

    if (!isPremium) {
      alert("Cette fonctionnalité est réservée aux membres PREMIUM. Passez à l'offre Premium pour suivre vos territoires !");
      return;
    }

    setLoadingSave(id);
    try {
      const isCurrentlySaved = savedItems.some(i => i.item_id === id && i.item_type === type);
      if (isCurrentlySaved) {
        await api.unsaveItem(userId, id, type);
      } else {
        await api.saveItem(userId, id, type);
      }

      // Refresh saved items list
      const updated = await api.getUserSavedItems(userId);
      setSavedItems(updated);
    } catch (err: any) {
      console.error("Error toggling favorite:", err);
    } finally {
      setLoadingSave(null);
    }
  };

  const filteredItems = (() => {
    const s = search.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

    const filterFn = (name: string, president?: string) => {
      const normName = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
      const normPres = president ? president.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase() : "";
      return normName.includes(s) || normPres.includes(s);
    };

    if (activeTab === "region") {
      const base = REGIONS.map(r => {
        const dyn = dynamicTerritories.find(d => d.id === r.id && d.type === 'region');
        return dyn ? { ...r, ...dyn } : r;
      });
      return base.filter(r => filterFn(r.name, r.president));
    } else if (activeTab === "departement") {
      const base = DEPARTMENTS.map(d => {
        const dyn = dynamicTerritories.find(dt => dt.id === d.id && dt.type === 'department');
        return dyn ? { ...d, ...dyn, type: 'department' as const } : { ...d, type: 'department' as const };
      });
      return base.filter(d => filterFn(d.name, d.president));
    }
    return []; // communes handled separately
  })();

  return (
    <>
    <main className="min-h-screen bg-muted pb-20">
      {/* 1. EN-TÊTE : carte des départements, mairie, « qui fait quoi », choix de l'échelon. */}
      <LocalHero
        onEchelon={choisirEchelon}
        liens={[
          { label: "Prochaines élections", href: "#echeances", Icone: Vote },
          { label: "Comparer deux territoires", href: "#comparateur", Icone: Scale },
        ]}
      />{" "}
      <SectionNav accent="bg-rose-600" items={[
        { id: "explorer", label: "Mon territoire" },
        { id: "echeances", label: "Élections" },
        ...(activeTab === "commune" ? [{ id: "maires", label: "Maires" }] : []),
        { id: "comparateur", label: "Comparateur" },
      ]} />{" "}

      <div className="container mx-auto max-w-7xl px-4 mt-6 md:mt-12">
        {/* 1.5 L'ÉCHELON : une ligne compacte (le gros panneau empilait trois boutons de 100 px). */}
        <div id="explorer" className="mb-5 scroll-mt-32 md:mb-10">
          <div role="tablist" aria-label="Échelon" className="mx-auto grid max-w-3xl grid-cols-3 gap-1 rounded-2xl border border-border bg-card p-1 shadow-sm">
            {[
              // Chaque échelon a SA couleur d'état actif (classes littérales pour Tailwind JIT).
              { id: "commune", label: "La Commune", icon: LayoutGrid, active: "bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 shadow-inner", iconOn: "bg-emerald-100 dark:bg-emerald-500/10", dot: "bg-emerald-600" },
              { id: "departement", label: "Le Département", icon: Layers, active: "bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-300 shadow-inner", iconOn: "bg-rose-100 dark:bg-rose-500/10", dot: "bg-rose-600" },
              { id: "region", label: "La Région", icon: Map, active: "bg-sky-50 dark:bg-sky-500/10 text-sky-700 dark:text-sky-300 shadow-inner", iconOn: "bg-sky-100 dark:bg-sky-500/10", dot: "bg-sky-600" },
            ].map((tab) => {
              const isActive = activeTab === tab.id;
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => { setActiveTab(tab.id as any); setSearch(""); }}
                  className={`flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl px-1 text-[13px] font-black transition sm:gap-2 sm:text-sm ${isActive ? tab.active : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}
                >
                  <Icon size={17} strokeWidth={isActive ? 2.5 : 2} className="hidden shrink-0 sm:block" />
                  <span className="truncate">{tab.label.replace(/^(La|Le) /, "")}</span>
                </button>
              );
            })}
          </div>
        </div>{" "}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 md:gap-12">
          {/* LEFT COL: Search & List */}
          <div className="lg:col-span-8 space-y-6 md:space-y-12">
            {/* Search Input */}
            <div className="relative group">
              <div className="absolute inset-y-0 left-4 flex items-center pointer-events-none text-slate-400 group-focus-within:text-rose-600 transition-colors md:left-6">
                <Search size={20} />
              </div>{" "}
              <input
                ref={champRecherche}
                id="recherche-elu"
                type="search"
                enterKeyHint="search"
                autoComplete="off"
                placeholder={
                  activeTab === 'commune'
                    ? "Votre commune ou code postal…"
                    : activeTab === 'departement'
                    ? "Un département, un président…"
                    : "Une région, un président…"
                }
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  if (activeTab === 'commune') {
                    communeSearch.setQuery(e.target.value);
                    setShowDropdown(true);
                  }
                }}
                className="w-full bg-card border-2 border-border rounded-2xl py-4 pl-12 pr-4 text-base font-medium text-foreground focus:outline-none focus:border-rose-600/40 transition-all shadow-sm md:rounded-3xl md:py-6 md:pl-16 md:text-xl"
              />

              {/* Commune Dropdown */}
              <AnimatePresence>
                {activeTab === 'commune' && showDropdown && search.length >= 2 && (
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 10 }}
                    className="absolute top-full left-0 w-full mt-4 bg-card rounded-3xl border border-border shadow-2xl z-50 overflow-hidden max-h-96 overflow-y-auto"
                  >
                    {communeSearch.results.map((c: CommuneResult) => (
                      <button
                        key={c.code}
                        onClick={() => {
                          setSelectedCommune(c);
                          setSearch("");
                          setShowDropdown(false);
                        }}
                        className="w-full px-5 py-4 text-left hover:bg-muted border-b border-border/60 flex items-center justify-between group md:px-8 md:py-6"
                      >
                        <div>
                          <p className="text-lg font-bold text-foreground group-hover:text-rose-600 transition-colors">{c.nom}</p>{" "}
                          <p className="text-sm text-slate-400">{c.codesPostaux[0]} • {c.departement.nom}</p>
                        </div>{" "}
                        <div className="w-10 h-10 rounded-full bg-muted flex items-center justify-center text-slate-400 group-hover:bg-rose-600 group-hover:text-white transition-all">
                          <ChevronRight size={20} />
                        </div>{" "}
                      </button>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>{" "}

            {/* Content Display */}
            <div className="space-y-8">
              {activeTab === 'commune' && (
                <>
                  {!selectedCommune ? (
                    <div className="space-y-8">
                      <div className="flex items-center justify-between">
                        <h3 className="text-2xl font-staatliches uppercase tracking-wide">Villes à la Une</h3>{" "}
                        <div className="flex items-center gap-2 text-rose-700 dark:text-rose-400 font-black text-[10px] uppercase tracking-widest">
                          <span className="w-2 h-2 rounded-full bg-rose-600" />{" "}
                          Données officielles
                        </div>
                      </div>{" "}
                      {/* Un rail horizontal : la grille faisait descendre toute la page avant
                          d'atteindre la suite. Glisser au doigt, flèches à la souris. */}
                      <DragScroller ariaLabel="Grandes villes" className="!gap-4 md:!gap-5">
                        {FEATURED_CITIES.map((city, idx) => {
                          const theme = getPartyTheme(city.party);
                          return (
                            <motion.button
                              key={city.code}
                              initial={{ opacity: 0, y: 20 }}
                              animate={{ opacity: 1, y: 0 }}
                              transition={{ delay: idx * 0.1 }}
                              onClick={() => {
                                // Simulate selecting a commune from search
                                setSelectedCommune({
                                  nom: city.name,
                                  code: city.code,
                                  population: city.population.endsWith('M')
                                    ? Math.round(parseFloat(city.population) * 1000000)
                                    : city.population.endsWith('K')
                                    ? Math.round(parseFloat(city.population) * 1000)
                                    : parseInt(city.population),
                                  codesPostaux: [],
                                  departement: { nom: "" },
                                  region: { nom: "" }
                                } as any);
                              }}
                              className="group relative w-[78vw] max-w-[21rem] shrink-0 bg-card rounded-[2.5rem] border border-border overflow-hidden hover:shadow-2xl transition-shadow duration-500 text-left sm:w-[19rem]"
                            >
                              <div className="h-40 overflow-hidden relative">
                                <img src={city.image.startsWith('/') ? `${process.env.NEXT_PUBLIC_BASE_PATH || ''}${city.image}` : city.image} alt={city.name} loading="lazy" decoding="async" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700" />{" "}
                                <div className="absolute inset-0 bg-gradient-to-t from-slate-900/90 via-slate-900/20 to-transparent" />{" "}
                                <div className="absolute bottom-4 left-6 z-10 flex flex-col items-start gap-2">
                                  <span className={`${theme.badge} px-5 pt-2 pb-1 rounded-2xl shadow-lg font-staatliches uppercase tracking-wider text-2xl inline-block transform -rotate-2 hover:rotate-0 transition-transform`}>
                                    {city.name}
                                  </span>{" "}
                                  <p className="text-white font-black text-[9px] uppercase tracking-widest bg-slate-900/60 backdrop-blur-md px-3 py-1 rounded-full border border-white/10">
                                    {city.mayor} <span className="opacity-60">•</span> <span className="text-white/90">{city.party}</span>
                                  </p>
                                </div>
                              </div>{" "}
                              <div className="p-6">
                                <div className="grid grid-cols-1 gap-6 py-6 border-y border-slate-50">
                                  <div className="space-y-1">
                                    <span className="text-[9px] font-black uppercase text-muted-foreground tracking-widest flex items-center gap-1"><Users size={10} /> Population</span>{" "}
                                    <p className="text-sm font-black text-foreground">{city.population}</p>
                                  </div>
                                </div>{" "}
                                <div className={`w-full flex items-center justify-between group/btn text-foreground ${theme.hoverText} transition-colors pt-2`}>
                                  <span className="text-[10px] font-black uppercase tracking-widest">Voir les détails</span>{" "}
                                  <div className={`w-10 h-10 rounded-full bg-muted flex items-center justify-center ${theme.hoverBg} group-hover/btn:text-white transition-all`}><ChevronRight size={18} /></div>
                                </div>
                              </div>
                            </motion.button>
                          );
                        })}
                      </DragScroller>
                    </div>
                  ) : (
                    <div className="flex items-center gap-4">
                      <button
                        onClick={() => setSelectedCommune(null)}
                        className="flex items-center gap-2 text-muted-foreground hover:text-rose-600 transition-colors font-black text-[10px] uppercase tracking-widest"
                      >
                        <ChevronRight className="rotate-180" size={16} />{" "}
                        Retour à la liste
                      </button>
                    </div>
                  )}
                </>
              )}{" "}

              {/* REGION TAB: Carousel */}
              {activeTab === 'region' && (
                <div className="w-full md:py-4">
                  <ul className="space-y-2 md:hidden">
                    {filteredItems.map((item: any) => <LigneTerritoire key={item.id} item={{ ...item, type: 'region' }} onSelect={(t) => setSelectedTerritory(t)} />)}
                  </ul>
                  <div className="hidden md:block">
                    <StaggerTestimonials
                      items={filteredItems.map((item: any) => ({...item, type: 'region'}))}
                      onSelect={(t) => setSelectedTerritory(t)}
                      isPremium={isPremium}
                    />
                  </div>
                </div>
              )}{" "}

              {/* DEPARTMENT TAB: Grid and Pagination */}
              {activeTab === 'departement' && (
                <div className="w-full py-4 space-y-8">
                  {filteredItems.length === 0 ? (
                    <div className="text-center py-20 bg-card border border-border/60 rounded-[2.5rem] shadow-sm">
                      <p className="text-muted-foreground font-bold text-sm">Aucun département ne correspond à votre recherche.</p>
                    </div>
                  ) : (
                    <>
                      <ul className="space-y-2 md:hidden">
                        {filteredItems.slice(0, visibleCount).map((item: any) => <LigneTerritoire key={item.id} item={item} onSelect={(t) => setSelectedTerritory(t)} />)}
                      </ul>
                      <div className="hidden md:grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                        {filteredItems.slice(0, visibleCount).map((item: any) => (
                          <DepartmentGridCard
                            key={item.id}
                            item={item}
                            onSelect={(t) => setSelectedTerritory(t)}
                            isPremium={isPremium}
                          />
                        ))}
                      </div>{" "}

                      {filteredItems.length > visibleCount && (
                        <div className="flex justify-center pt-4">
                          <button
                            onClick={() => setVisibleCount(prev => prev + 12)}
                            className={cn(
                              "min-h-[48px] w-full max-w-sm px-8 bg-card border-2 border-border text-slate-700 dark:text-slate-200 font-black text-sm rounded-2xl shadow-sm hover:border-rose-600 hover:text-rose-600 transition-all active:scale-[0.98] duration-200 cursor-pointer"
                            )}
                          >
                            Voir {Math.min(12, filteredItems.length - visibleCount)} départements de plus
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          </div>{" "}

          {/* RIGHT COL: Sidebars */}
          <div className="lg:col-span-4 space-y-8">
            {/* Prochaines échéances Card */}
            <div id="echeances" className="scroll-mt-32 bg-slate-900 rounded-[2rem] p-6 md:rounded-[2.5rem] md:p-8 text-white relative overflow-hidden">
               <div className="absolute top-0 right-0 w-32 h-32 bg-rose-600/20 blur-3xl rounded-full" />{" "}
               <div className="relative z-10 space-y-8">
                 <div className="flex items-center gap-3">
                   <div className="w-10 h-10 rounded-2xl bg-white/10 flex items-center justify-center"><Vote size={20} className="text-rose-700 dark:text-rose-400" /></div>{" "}
                   <h3 className="text-2xl font-staatliches uppercase tracking-wide">Prochaines échéances</h3>
                 </div>{" "}

                 <div className="space-y-4">
                    {[
                      {
                        // date de FIN de la fenêtre : sert à décider si l'échéance est passée.
                        end: new Date("2026-03-31"),
                        periode: "Mars 2026",
                        titre: "Élections municipales",
                        desc: "Élection des conseils municipaux de toutes les communes, qui désignent ensuite le maire.",
                      },
                      {
                        end: new Date("2026-06-30"),
                        periode: "Avril – juin 2026",
                        titre: "Installation des intercommunalités (EPCI)",
                        // Explication en clair : c'est ce point qui n'était pas compris.
                        desc: "Après les municipales, chaque commune envoie des élus siéger dans son intercommunalité — l'EPCI (communauté de communes, d'agglomération ou métropole), le regroupement de communes qui gère ensemble transports, déchets, eau, urbanisme… Ces conseils intercommunaux se réunissent alors pour élire leur président.",
                      },
                      {
                        end: new Date("2028-03-31"),
                        periode: "Mars 2028",
                        titre: "Régionales & départementales",
                        desc: "Renouvellement des conseils régionaux et départementaux (et de leurs présidents).",
                      },
                    ].map((e, i) => {
                      const passe = new Date() > e.end;
                      return (
                        <div key={i} className={`bg-white/5 p-5 rounded-2xl border border-white/10 ${passe ? "opacity-70" : ""}`}>
                          <p className={`font-black text-[9px] uppercase tracking-widest mb-1 flex items-center gap-2 ${passe ? "text-slate-300" : "text-rose-400"}`}>
                            {passe && <span className="w-1 h-1 rounded-full bg-slate-400" />} {e.periode}
                          </p>{" "}
                          <p className="font-bold text-lg mb-1">{e.titre}</p>{" "}
                          {/* Badge de statut calculé à partir de la date du jour : plus de « à venir » périmé. */}
                          <span className={`inline-block mb-2 rounded-md px-2 py-0.5 text-[9px] font-black uppercase tracking-widest ${passe ? "bg-emerald-500/15 text-emerald-300" : "bg-rose-500/15 text-rose-300"}`}>
                            {passe ? "✓ Terminé" : "À venir"}
                          </span>{" "}
                          <p className="text-sm text-white/80 leading-relaxed">{e.desc}</p>{" "}
                        </div>
                      );
                    })}
                 </div>
               </div>
            </div>{" "}

            {/* Mayors by Party Panel */}
            {activeTab === 'commune' && (
              <div id="maires" className="scroll-mt-32 bg-card dark:bg-slate-900 rounded-[2rem] border border-border dark:border-slate-800 p-6 space-y-6 md:rounded-[2.5rem] md:p-8 md:space-y-8">
                <div className="flex items-center justify-between">
                  <div className="space-y-1">
                    <h3 className="text-2xl font-staatliches uppercase tracking-wide text-foreground dark:text-white">Maires par Étiquette</h3>{" "}
                    <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">France entière • Mandature 2026 vs 2020</p>
                  </div>{" "}
                  <div className="w-12 h-12 rounded-2xl bg-muted dark:bg-slate-800 flex items-center justify-center text-foreground dark:text-slate-100 border border-border dark:border-slate-800 shadow-sm">
                    <Building size={22} />
                  </div>
                </div>{" "}

                <div className="space-y-5 max-h-[500px] overflow-y-auto pr-2 custom-scrollbar">
                  {[
                    { party: "Sans Étiquette", count: 22856, diff: -161, color: "bg-slate-400", total: 34965 },
                    { party: "Divers Droite", count: 4850, diff: -130, color: "bg-indigo-900", total: 34965 },
                    { party: "Divers Gauche", count: 3200, diff: 90, color: "bg-fuchsia-600", total: 34965 },
                    { party: "Les Républicains", count: 1250, diff: -180, color: "bg-blue-600", total: 34965 },
                    { party: "Parti Socialiste", count: 850, diff: -110, color: "bg-rose-600", total: 34965 },
                    { party: "Parti Communiste", count: 580, diff: -40, color: "bg-red-700", total: 34965 },
                    { party: "Horizons", count: 350, diff: 350, color: "bg-cyan-600", total: 34965 },
                    { party: "Renaissance", count: 310, diff: 130, color: "bg-sky-600", total: 34965 },
                    { party: "RN", count: 280, diff: 155, color: "bg-sky-900", total: 34965 },
                    { party: "UDI", count: 210, diff: -60, color: "bg-amber-500", total: 34965 },
                    { party: "MoDem", count: 140, diff: -25, color: "bg-orange-500", total: 34965 },
                    { party: "Les Écologistes", count: 120, diff: -25, color: "bg-emerald-600", total: 34965 },
                    { party: "LFI", count: 9, diff: 6, color: "bg-red-900", total: 34965 },
                  ].map((stat, idx) => (
                    <div key={idx} className="space-y-2 group">
                      <div className="flex items-center justify-between text-sm font-bold text-foreground dark:text-slate-200">
                        <span className="flex items-center gap-2">
                          <span className={`w-2 h-2 rounded-full ${stat.color} shadow-sm`} />{" "}
                          {stat.party}
                        </span>{" "}
                        <div className="flex items-center gap-2">
                          <span className="font-extrabold text-slate-950 dark:text-white">{stat.count.toLocaleString('fr-FR')}</span>{" "}
                          <span className={`inline-flex items-center text-[10px] px-1.5 py-0.5 rounded font-black tracking-tight ${
                            stat.diff >= 0
                              ? "bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400 border border-emerald-100 dark:border-emerald-900/30"
                              : "bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-400 border border-rose-100 dark:border-rose-900/30"
                          }`}>
                            {stat.diff >= 0 ? `+${stat.diff}` : stat.diff}
                          </span>
                        </div>
                      </div>{" "}
                      <div className="h-2.5 w-full bg-muted dark:bg-slate-800/80 rounded-full overflow-hidden">
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${(stat.count / stat.total) * 100}%` }}
                          transition={{ duration: 1, delay: 0.2 + (idx * 0.05) }}
                          className={`h-full ${stat.color} rounded-full`}
                        />
                      </div>{" "}
                    </div>
                  ))}
                </div>{" "}

                <div className="pt-4 border-t border-slate-50 dark:border-slate-800/80 space-y-3">
                  <p className="text-[9px] font-black uppercase tracking-widest text-muted-foreground flex items-center justify-center gap-4">
                    <span className="flex items-center gap-1.5"><span className="w-1.5 h-1.5 rounded-full bg-emerald-500" /> Progression</span>{" "}
                    <span className="flex items-center gap-1.5"><span className="w-1.5 h-1.5 rounded-full bg-rose-500" /> Recul</span>
                  </p>{" "}
                  <p className="text-xs text-muted-foreground dark:text-slate-400 italic text-center">
                    La majorité des communes rurales de moins de 3500 habitants sont gérées par des maires sans étiquette. Les évolutions comparent les résultats post-2026 à la mandature de 2020.
                  </p>
                </div>
              </div>
            )}{" "}

            {/* Premium Teaser / Comparator Access */}
            {(() => {
              const config = teaserConfigs[activeTab];
              return (
                <div id="comparateur" className="scroll-mt-32 bg-gradient-to-br from-amber-400 to-orange-500 rounded-[2rem] p-6 md:rounded-[2.5rem] md:p-8 text-foreground space-y-6 shadow-xl shadow-orange-200">
                  {pLoading ? (
                    <div className="flex flex-col items-center justify-center py-12 gap-4">
                      <Loader2 className="animate-spin text-foreground" size={32} />{" "}
                      <p className="text-xs font-bold text-foreground/60 uppercase tracking-wider">Vérification de l'accès...</p>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center justify-between">
                        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/25 border border-white/30 text-[9px] font-black uppercase tracking-widest text-foreground shadow-sm">
                          <Coins size={12} className="text-foreground fill-slate-900/10" />{" "}
                          {isPremium ? "Outil Premium Actif" : "Option Premium"}
                        </div>{" "}
                        <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center border border-white/10">
                          {isPremium ? (
                            <ShieldCheck size={14} className="text-foreground" />
                          ) : (
                            <Lock size={14} className="text-foreground" />
                          )}
                        </div>
                      </div>{" "}

                      <div className="space-y-2">
                        <h3 className="text-3xl font-staatliches uppercase tracking-wide leading-none">{config.title}</h3>{" "}
                        <p className="text-xs font-semibold opacity-95 leading-relaxed">
                          {isPremium
                            ? "Comparez deux territoires indicateur par indicateur, à partir des chiffres officiels datés."
                            : config.description}
                        </p>
                      </div>{" "}

                      {/* Comparator Preview Mockup */}
                      <div className="bg-white/15 backdrop-blur-md border border-white/20 rounded-3xl p-5 relative overflow-hidden shadow-inner my-2">
                        {/* Entity headers */}
                        <div className="grid grid-cols-7 items-center gap-1 text-center mb-4">
                          <div className="col-span-3 bg-white/30 rounded-2xl p-2.5 flex flex-col items-center border border-white/10 shadow-sm min-w-0">
                            <span className="text-[10px] font-black uppercase tracking-wider text-foreground truncate max-w-full">{config.entityA}</span>{" "}
                            <span className="text-[9px] font-bold text-slate-700 dark:text-slate-200 mt-0.5 truncate max-w-full">{config.subA}</span>
                          </div>{" "}
                          <div className="col-span-1 flex justify-center">
                            <span className="w-7 h-7 rounded-full bg-slate-900 text-white font-black text-[10px] flex items-center justify-center shadow-md border border-white/15">VS</span>
                          </div>{" "}
                          <div className="col-span-3 bg-white/30 rounded-2xl p-2.5 flex flex-col items-center border border-white/10 shadow-sm min-w-0">
                            <span className="text-[10px] font-black uppercase tracking-wider text-foreground truncate max-w-full">{config.entityB}</span>{" "}
                            <span className="text-[9px] font-bold text-slate-700 dark:text-slate-200 mt-0.5 truncate max-w-full">{config.subB}</span>
                          </div>
                        </div>{" "}

                        {/* Comparative Metrics (Locked & Blurred only if not premium) */}
                        <div className="space-y-3.5 relative">
                          {config.metrics.map((metric, i) => {
                            const pret = teaserData?.tab === activeTab;
                            const valA = pret ? lireCase(teaserData?.a, metric.key) : null;
                            const valB = pret ? lireCase(teaserData?.b, metric.key) : null;
                            const affiche = (v: number | null) => (!pret ? "…" : v === null ? "NC" : metric.format(v));
                            return (
                              <div key={metric.key} className={cn("text-xs font-bold text-foreground", i < config.metrics.length - 1 && "border-b border-white/10 pb-2")}>
                                <div className="grid grid-cols-7 items-center">
                                  <div className="col-span-2 text-left font-black">{affiche(valA)}</div>{" "}
                                  <div className="col-span-3 text-center text-[8px] uppercase tracking-widest text-slate-700 dark:text-slate-200 font-extrabold flex items-center justify-center gap-1">
                                    {i === 0 && <Scale size={10} className="opacity-60 shrink-0" />} {metric.label}
                                  </div>{" "}
                                  <div className="col-span-2 text-right font-black">{affiche(valB)}</div>
                                </div>{" "}
                                {pret && (valA !== null || valB !== null) && (
                                  <div className="mt-0.5 flex justify-between gap-2 text-[8px] font-bold uppercase tracking-wider text-slate-700/80 dark:text-slate-200/80">
                                    <span>{valA !== null ? provenanceLine(teaserData?.a?.provenance?.[metric.key]) : ""}</span>{" "}
                                    <span className="text-right">{valB !== null ? provenanceLine(teaserData?.b?.provenance?.[metric.key]) : ""}</span>
                                  </div>
                                )}
                              </div>
                            );
                          })}{" "}

                          {/* Lock Overlay */}
                          {!isPremium && (
                            <div className="absolute -inset-2 bg-white/5 backdrop-blur-[3.5px] rounded-2xl flex items-center justify-center border border-white/10 shadow-sm">
                              <div className="bg-slate-900/90 text-white px-4 py-2 rounded-full flex items-center gap-2 shadow-lg border border-white/10">
                                <Lock size={12} className="text-amber-400 fill-amber-400" />{" "}
                                <span className="text-[9px] font-black uppercase tracking-wider">Débloquer le comparateur</span>
                              </div>
                            </div>
                          )}
                        </div>{" "}
                        <p className="mt-4 text-[9px] font-bold leading-snug text-slate-700 dark:text-slate-200">
                          Exemple réel, chiffres bruts officiels — ni note ni classement. Le comparateur affiche la source et l&apos;année de chaque indicateur.
                        </p>
                      </div>{" "}

                      {isPremium ? (
                        <Link
                          href={`/local/comparateur/app?type=${activeTab === 'departement' ? 'department' : activeTab}`}
                          className="w-full py-4 bg-slate-900 hover:bg-slate-800 text-white rounded-2xl font-staatliches uppercase tracking-wider text-sm flex items-center justify-center gap-2 transition-colors shadow-lg active:scale-[0.98] duration-150"
                        >
                          <span>Lancer le comparateur</span>{" "}
                          <ArrowRight size={16} />
                        </Link>
                      ) : (
                        <AwardBadge
                          titleText="Découvrir l'offre Premium"
                          subtitleText="Accès Premium"
                          link={getPremiumUrl()}
                          className="w-full"
                        />
                      )}
                    </>
                  )}
                </div>
              );
            })()}
          </div>
        </div>
      </div>
    </main>{" "}

    <CommuneDetailPanel
      commune={selectedCommune}
      mayor={selectedCommune ? communeSearch.getMayor(selectedCommune.code) : null}
      onClose={() => setSelectedCommune(null)}
    />

    <TerritoryDetailPanel
      territory={selectedTerritory}
      onClose={() => setSelectedTerritory(null)}
      onNavigate={(t) => setSelectedTerritory(t)}
    />
    </>
  );
}
