"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { createPortal } from "react-dom";
import { CalendarDays, CircleHelp, Menu, UserRound, X } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { api } from "@/lib/api";
import PremiumPreferences from "@/components/dashboard/PremiumPreferences";
import AlertesPro from "@/components/dashboard/AlertesPro";
import CommuneFeedCard from "@/components/dashboard/CommuneFeedCard";
import CandidatesFollowFeed from "@/components/dashboard/CandidatesFollowFeed";
import CommissionsRegistre from "@/components/home/CommissionsRegistre";
import JournalOfficielDuJour from "@/components/home/JournalOfficielDuJour";
import TopicBrief from "@/components/pro/TopicBrief";
import AmendementsAN from "@/components/pro/AmendementsAN";
import FilActualitePro from "@/components/pro/FilActualitePro";
import DecretsApplication from "@/components/pro/DecretsApplication";
import Veilles from "@/components/pro/Veilles";
import DebatsSeance from "@/components/pro/DebatsSeance";
import Cartographie from "@/components/pro/Cartographie";
import Explorer from "@/components/pro/Explorer";
import TableauDeBord from "@/components/pro/TableauDeBord";
import PastilleRubrique from "@/components/pro/PastilleRubrique";
import RecherchePro from "@/components/pro/RecherchePro";
import { GROUPES, RUBRIQUES, ongletDeLAncre, type IdOnglet } from "@/components/pro/rubriques";

/**
 * L'espace de travail d'un abonné Pro.
 *
 * Sur ordinateur, un menu latéral rangé par usage (surveiller, rechercher, régler) : les
 * treize rubriques se voient d'un coup, là où la barre d'onglets en cachait la moitié. Sur
 * téléphone, la barre qui défile au doigt reste, avec un bouton qui ouvre le même menu.
 *
 * L'habillage commun vit dans globals.css (.espace-pro) : une seule carte, un seul accent,
 * des intitulés en minuscules lisibles, quel que soit l'outil.
 *
 * L'onglet suit l'ancre de l'adresse : les liens des e-mails (/premium#journal-officiel,
 * #amendements, #preferences, #emails-pro…) ouvrent directement le bon.
 */
const descendre = (ancre: string) => { for (const ms of [500, 1600]) setTimeout(() => document.getElementById(ancre)?.scrollIntoView({ block: "start" }), ms); };

export default function EspacePro({ userId, nbSuivis, suivis, onTutoriel }: {
  userId: string; nbSuivis: number; suivis: ReactNode; onTutoriel: () => void;
}) {
  const [onglet, setOnglet] = useState<IdOnglet>("aujourdhui");
  // Le sujet venu de la recherche commune ; « n » remonte l'outil à chaque nouvelle demande.
  const [demande, setDemande] = useState<{ id: IdOnglet; q: string; n: number } | null>(null);
  const [menu, setMenu] = useState(false);
  const [nonLues, setNonLues] = useState(0);
  const [prenom, setPrenom] = useState("");
  const barre = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let vivant = true;
    supabase.from("profiles").select("display_name").eq("id", userId).maybeSingle()
      .then(({ data }) => { if (vivant) setPrenom(String(data?.display_name || "").split(" ")[0]); });
    api.getUnreadNotificationCount(userId).then(n => { if (vivant) setNonLues(n); }).catch(() => {});
    return () => { vivant = false; };
  }, [userId]);

  // L'ancre décide de l'onglet, à l'arrivée comme en cours de visite (liens internes).
  useEffect(() => {
    const appliquer = () => {
      const id = ongletDeLAncre(window.location.hash);
      if (!id) return;
      setOnglet(id);
      const cible = window.location.hash.replace(/^#/, "");
      // Une ancre interne à l'onglet (#emails-pro) : on y descend une fois l'onglet rendu.
      if (cible && cible !== id) descendre(cible);
    };
    appliquer();
    window.addEventListener("hashchange", appliquer);
    return () => window.removeEventListener("hashchange", appliquer);
  }, []);

  const ouvrir = useCallback((id: IdOnglet, ancre?: string) => {
    setOnglet(id); setMenu(false); setDemande(null);
    // L'adresse garde l'onglet (partage, retour arrière) sans faire sauter la page.
    history.replaceState(null, "", id === "aujourdhui" ? window.location.pathname + window.location.search : `#${id}`);
    window.scrollTo({ top: 0 });
    if (ancre) descendre(ancre);
  }, []);
  const lancer = useCallback((id: IdOnglet, q: string) => { ouvrir(id); setDemande(d => ({ id, q, n: (d?.n ?? 0) + 1 + Date.now() })); }, [ouvrir]);

  // L'onglet actif reste visible dans la barre qui défile au doigt.
  useEffect(() => {
    const b = barre.current, a = b?.querySelector<HTMLElement>(`[data-onglet="${onglet}"]`);
    if (b && a) b.scrollLeft = a.offsetLeft - (b.clientWidth - a.offsetWidth) / 2;
  }, [onglet]);

  // Menu ouvert sur téléphone : la page derrière ne défile plus, Échap referme.
  useEffect(() => {
    if (!menu) return;
    const touche = (e: KeyboardEvent) => { if (e.key === "Escape") setMenu(false); };
    document.body.style.overflow = "hidden"; document.addEventListener("keydown", touche);
    return () => { document.body.style.overflow = ""; document.removeEventListener("keydown", touche); };
  }, [menu]);

  const r = RUBRIQUES.find(x => x.id === onglet)!;
  const q = demande?.id === onglet ? demande.q : "";
  const cle = `${onglet}-${demande?.id === onglet ? demande.n : 0}`;

  const liens = (grand: boolean) => (
    <>
      {GROUPES.map((g, i) => (
        <div key={i} className={i ? "mt-4" : ""}>
          {g.titre && <p className="mb-1 px-3 text-[12.5px] font-semibold text-white/50">{g.titre}</p>}{" "}
          <ul className={grand ? "grid grid-cols-2 gap-1.5" : "space-y-0.5"}>
            {g.rubriques.map(({ id, label, mini }) => {
              const actif = onglet === id;
              return (
                <li key={id}>
                  <button type="button" onClick={() => ouvrir(id)} aria-current={actif ? "page" : undefined} title={grand ? undefined : mini}
                    className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-[14px] font-semibold leading-tight transition ${grand ? "min-h-[62px] bg-white/[0.05]" : "min-h-[37px]"} ${actif ? "!bg-fuchsia-500/20 text-white" : "text-white/80 hover:bg-white/[0.06] hover:text-white"}`}>
                    <PastilleRubrique id={id} taille={grand ? 34 : 26} />{" "}
                    <span className="min-w-0 flex-1">{label}{grand && <>{" "}<span className="mt-0.5 block text-[12px] font-normal leading-tight text-white/60">{mini}</span></>}</span>
                    {id === "aujourdhui" && nonLues > 0 && <span className="rounded-full bg-rose-600 px-2 py-0.5 text-[12px] font-bold tabular-nums text-white">{nonLues > 99 ? "99+" : nonLues}<span className="sr-only"> alertes non lues</span></span>}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}{" "}
      <div className="mt-4 space-y-0.5 border-t border-white/[0.08] pt-3">
        {([["/calendrier", "Calendrier du Parlement", CalendarDays], ["/dashboard", "Mon compte", UserRound]] as const).map(([href, label, Icone]) => (
          <Link key={href} href={href} className="flex min-h-[40px] items-center gap-3 rounded-lg px-3 text-[13.5px] text-white/65 transition hover:bg-white/[0.06] hover:text-white"><Icone size={16} className="shrink-0" /> {label}</Link>
        ))}{" "}
        <button type="button" onClick={() => { setMenu(false); onTutoriel(); }} className="flex min-h-[40px] w-full items-center gap-3 rounded-lg px-3 text-left text-[13.5px] text-white/65 transition hover:bg-white/[0.06] hover:text-white"><CircleHelp size={16} className="shrink-0" /> Guide pas à pas</button>
      </div>
    </>
  );

  return (
    <div className="espace-pro relative z-20 lg:grid lg:grid-cols-[248px_minmax(0,1fr)]">
      {/* Menu latéral, sur ordinateur. */}
      <aside className="hidden border-r border-white/[0.08] bg-[#0a0e1a] lg:block">
        <nav aria-label="Rubriques de l'espace Pro" className="sticky top-16 max-h-[calc(100vh-4rem)] overflow-y-auto px-3 py-4 [scrollbar-width:thin]">
          <p className="mb-4 flex items-center gap-2 px-3 font-staatliches text-2xl uppercase leading-none text-white">Mon espace <span className="rounded-md bg-gradient-to-r from-violet-500 to-fuchsia-600 px-2 pb-0.5 pt-1 text-lg">Pro</span></p>{" "}
          {liens(false)}
        </nav>
      </aside>{" "}

      {/* Barre du téléphone : le menu complet, puis les rubriques au doigt. */}
      <div className="sticky top-16 z-30 flex border-b border-white/[0.08] bg-[#0b0f1b] lg:hidden">
        <button type="button" onClick={() => setMenu(true)} aria-label="Toutes les rubriques" aria-haspopup="dialog" className="flex w-14 shrink-0 items-center justify-center border-r border-white/[0.08] text-white"><Menu size={20} /></button>{" "}
        <nav ref={barre} aria-label="Rubriques" className="relative flex gap-1 overflow-x-auto px-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {RUBRIQUES.map(({ id, court }) => (
            <button key={id} type="button" data-onglet={id} onClick={() => ouvrir(id)} aria-current={onglet === id ? "page" : undefined}
              className={`inline-flex min-h-[50px] shrink-0 items-center gap-2 border-b-2 px-2 text-[14px] font-semibold transition ${onglet === id ? "border-fuchsia-400 text-white" : "border-transparent text-white/70"}`}><PastilleRubrique id={id} taille={24} /> {court}</button>
          ))}
        </nav>
      </div>{" "}
      {/* Hors de l'espace (portail) : sinon l'en-tête du site passe par-dessus et cache la fermeture. */}
      {menu && createPortal(
        <div role="dialog" aria-modal="true" aria-label="Rubriques de l'espace Pro" className="fixed inset-0 z-[200] overflow-y-auto bg-[#0b0f1b] p-4 pb-24 lg:hidden">
          <div className="mb-4 flex items-center justify-between">
            <p className="font-staatliches text-2xl uppercase text-white">Mon espace Pro</p>{" "}
            <button type="button" autoFocus onClick={() => setMenu(false)} aria-label="Fermer le menu" className="flex h-11 w-11 items-center justify-center rounded-lg bg-white/[0.07] text-white"><X size={20} /></button>
          </div>{" "}
          {liens(true)}
        </div>, document.body,
      )}

      <div className="min-w-0 px-4 pb-16 pt-5 md:px-6 lg:px-8 lg:pt-7">
        <div className="mx-auto max-w-[1240px]">
          <header className="mb-5 flex flex-col gap-4 lg:mb-6 lg:flex-row lg:items-start lg:justify-between lg:gap-10">
            <div className="min-w-0">
              <h1 className="flex items-center gap-3 font-staatliches text-[34px] uppercase leading-none tracking-tight text-white lg:text-[42px]">
                {onglet !== "aujourdhui" && <PastilleRubrique id={onglet} taille={40} />}{" "}
                <span className="pt-1">{onglet === "aujourdhui" ? (prenom ? `Bonjour ${prenom}` : "Le point du jour") : r.label}</span>
              </h1>{" "}
              <p className="mt-1.5 max-w-[80ch] text-[14.5px] leading-relaxed text-white/70">{r.aide}</p>
            </div>{" "}
            {/* Sur téléphone, la recherche commune n'occupe l'écran que sur « Aujourd'hui ». */}
            <div className={`shrink-0 ${onglet === "aujourdhui" ? "" : "hidden lg:block"}`}><RecherchePro lancer={lancer} /></div>
          </header>{" "}

          <div key={cle} className="apparait-pro">
            {onglet === "aujourdhui" && <TableauDeBord userId={userId} nbSuivis={nbSuivis} ouvrir={ouvrir} lancer={lancer} surNonLues={setNonLues} />}
            {onglet === "dossier" && <TopicBrief initial={q} />}
            {onglet === "explorer" && <Explorer initial={q} />}
            {onglet === "veilles" && <Veilles initial={q} />}
            {onglet === "debats" && <DebatsSeance initial={q} />}
            {onglet === "cartographie" && <Cartographie initial={q} />}
            {onglet === "journal-officiel" && <JournalOfficielDuJour direct />}
            {onglet === "commissions" && <CommissionsRegistre direct />}
            {onglet === "amendements" && <AmendementsAN initial={q} />}
            {onglet === "decrets" && <DecretsApplication />}
            {onglet === "fil-actualite" && <FilActualitePro userId={userId} />}
            {onglet === "suivis" && <div className="space-y-5">{suivis}<CandidatesFollowFeed /><CommuneFeedCard /></div>}
            {onglet === "preferences" && <div className="space-y-5"><AlertesPro userId={userId} /><div id="profil" className="scroll-mt-32"><PremiumPreferences userId={userId} /></div></div>}
          </div>
        </div>
      </div>
    </div>
  );
}
