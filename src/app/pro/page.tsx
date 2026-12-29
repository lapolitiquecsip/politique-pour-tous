"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Bell, Calculator, FileSearch, Gavel, LineChart, Mail, ScrollText, ShieldCheck, Table2 } from "lucide-react";
import { PLANS, SALES_OPEN } from "@/lib/constants";
import { mesurerAction } from "@/lib/mesure";
import DonneesStructurees from "@/components/seo/DonneesStructurees";
import QuestionsPro from "@/components/pro/QuestionsPro";
import { METIERS_PRO, QUESTIONS_PRO, donneesPro } from "@/lib/pro-metiers";
import { SITE, filAriane } from "@/lib/geo";

/**
 * Page de vente Pro, séparée du Premium (audit conversion §8 et §12, 15/12/2026) : un professionnel n'achète pas
 * « comprendre la politique », il achète du temps gagné. Chaque outil listé existe (voir le comparatif de /premium).
 * Le simulateur ne mesure rien : il calcule à partir des hypothèses saisies, et le dit.
 * L'achat passe par la fenêtre d'achat de /premium (« ?commande=pro »), la seule qui recueille l'accord CGV.
 */
const OUTILS = [
  { Icone: Gavel, titre: "Les commissions, réunion par réunion", texte: "Compte rendu intégral et analyse : positions, chiffres avancés, suites annoncées. Assemblée et Sénat.", gain: "Plus besoin de lire chaque compte rendu en entier" },
  { Icone: Bell, titre: "Les amendements, relevés toutes les heures", texte: "Auteur, groupe, article visé, sort. Classés par article, avec « Qui pèse » sur chaque texte.", gain: "Réagir le jour même" },
  { Icone: ScrollText, titre: "Le Journal officiel du jour, expliqué", texte: "Les textes du jour triés et expliqués, cherchables, et le suivi des décrets d'application loi par loi.", gain: "Le JO lu pour vous chaque matin" },
  { Icone: FileSearch, titre: "« Tout sur un sujet »", texte: "Tapez « apprentissage » : montants en vigueur, textes précis avec leur lien Légifrance, aides, débats en cours.", gain: "Une note de synthèse en une recherche" },
  { Icone: Mail, titre: "Des e-mails à la carte", texte: "Le matin à 7 h ou le dimanche : vos sujets d'abord, puis vos élus, vos commissions, vos ministères.", gain: "La veille vient à vous" },
  { Icone: Table2, titre: "Recherche plein texte et export CSV", texte: "Votes, amendements, décrets : exportez pour vos notes et vos tableaux.", gain: "Réutilisable dans votre travail" },
];
const fmt = (n: number) => n.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €";

export default function PagePro() {
  const [heures, setHeures] = useState(3);
  const [taux, setTaux] = useState(25);
  const tempsMois = (heures * 52) / 12;
  const valeur = tempsMois * taux;
  const prix = PLANS.pro.monthly;
  const commander = (annuel: boolean) => {
    void mesurerAction(`pro_page_achat_${annuel ? "an" : "mois"}`);
    window.location.href = `/premium/?offres=1&commande=pro${annuel ? "&annuel=1" : ""}`;
  };

  return (
    <main className="pb-20">
      <DonneesStructurees donnees={[...donneesPro(`${SITE}/pro/`, "LPCS Pro : votre veille parlementaire, automatisée", "Amendements, commissions, débats, votes, Journal officiel et décrets d'application, surveillés pour les professionnels.", QUESTIONS_PRO, "/pro-apercu/espace.jpg"), filAriane([["Accueil", "/"], ["LPCS Pro", "/pro/"]])]} />
      <section className="bg-gradient-to-br from-slate-950 via-purple-950 to-fuchsia-950 px-4 pb-14 pt-12 text-white md:pt-20">
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-xs font-black uppercase tracking-[0.2em] text-fuchsia-300">LPCS Pro · pour les professionnels</p>{" "}
          <h1 className="mt-3 font-staatliches text-5xl uppercase leading-[0.92] tracking-tight md:text-7xl">Votre veille parlementaire, automatisée</h1>{" "}
          <p className="mx-auto mt-5 max-w-xl text-[16px] leading-relaxed text-white/80 md:text-lg">
            Collaborateurs parlementaires, cabinets, affaires publiques, journalistes : les commissions, les amendements et le Journal officiel, lus et triés pour vous.
          </p>{" "}
          {SALES_OPEN ? (
            <div className="mx-auto mt-7 flex max-w-md flex-col gap-2.5">
              <button type="button" onClick={() => commander(false)}
                className="flex min-h-[56px] items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-fuchsia-500 to-violet-600 px-6 text-[16px] font-black shadow-lg transition hover:brightness-110">
                Choisir Pro : {fmt(prix)} / mois <ArrowRight size={18} />
              </button>
              <button type="button" onClick={() => commander(true)} className="text-[13.5px] font-bold text-white/80 underline decoration-white/30 underline-offset-4 hover:text-white">
                Ou {PLANS.pro.annually} € par an (plus de 2 mois offerts)
              </button>
            </div>
          ) : (
            <p className="mt-7 text-sm font-bold text-white/70">Ouverture prochaine des abonnements.</p>
          )}
          <p className="mt-4 flex items-center justify-center gap-1.5 text-[12px] font-bold text-white/55"><ShieldCheck size={14} /> Sans engagement · facture sur simple demande · paiement Stripe</p>
        </div>
      </section>{" "}

      <section className="mx-auto max-w-5xl px-4 pt-12">
        <h2 className="text-center text-[22px] font-black text-foreground">Vous êtes</h2>{" "}
        <div className="mt-4 grid gap-3 md:grid-cols-3">
          {METIERS_PRO.map(m => (
            <Link key={m.slug} href={`/pro/${m.slug}/`} className="flex min-h-[64px] items-center justify-between gap-3 rounded-2xl border border-border bg-card px-5 py-3 text-[16px] font-bold text-foreground shadow-sm transition hover:border-fuchsia-500">
              {m.court} <ArrowRight size={18} className="shrink-0 text-fuchsia-600 dark:text-fuchsia-300" />{" "}
            </Link>
          ))}
        </div>
      </section>{" "}

      <section className="mx-auto max-w-5xl px-4 pt-14">
        <h2 className="text-center font-staatliches text-3xl uppercase tracking-tight text-foreground md:text-5xl">Ce que Pro fait à votre place</h2>{" "}
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {OUTILS.map(({ Icone, titre, texte, gain }) => (
            <div key={titre} className="flex flex-col rounded-3xl border border-border bg-card p-5 shadow-sm">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-fuchsia-500 to-violet-600 text-white"><Icone size={21} /></span>{" "}
              <h3 className="mt-3 text-[16px] font-black leading-snug text-foreground">{titre}</h3>{" "}
              <p className="mt-1.5 flex-1 text-[14px] leading-relaxed text-muted-foreground">{texte}</p>{" "}
              <p className="mt-3 text-[12.5px] font-bold text-fuchsia-700 dark:text-fuchsia-300">{gain}</p>
            </div>
          ))}
        </div>{" "}
        <p className="mt-4 text-center text-[13px] text-muted-foreground">
          Pro comprend aussi tout Premium. <Link href="/premium/?offres=1#comparatif" className="font-bold underline">Le comparatif complet</Link>
        </p>
      </section>{" "}

      <section className="mx-auto max-w-3xl px-4 pt-14">
        <div className="rounded-3xl border border-border bg-card p-6 shadow-sm">
          <h2 className="flex items-center gap-2 text-[19px] font-black text-foreground"><Calculator size={20} className="text-fuchsia-600" /> Combien vaut le temps gagné ?</h2>{" "}
          <p className="mt-1 text-[13px] text-muted-foreground">Un calcul à partir de VOS hypothèses : ce n&apos;est pas un gain mesuré chez nos clients.</p>{" "}
          <div className="mt-5 grid gap-5 md:grid-cols-2">
            <label className="block text-[14px] font-bold text-foreground">
              Temps de veille économisé par semaine : {heures.toLocaleString("fr-FR")} h
              <input type="range" min={0} max={10} step={0.5} value={heures} onChange={e => setHeures(Number(e.target.value))} className="mt-2 w-full accent-fuchsia-600" />
            </label>
            <label className="block text-[14px] font-bold text-foreground">
              Coût horaire de votre temps : {taux} €
              <input type="range" min={10} max={150} step={5} value={taux} onChange={e => setTaux(Number(e.target.value))} className="mt-2 w-full accent-fuchsia-600" />
            </label>
          </div>{" "}
          <div className="mt-5 grid grid-cols-3 gap-3 text-center">
            <div className="rounded-2xl bg-muted/60 p-3"><p className="text-xl font-black text-foreground">{Math.round(tempsMois)} h</p><p className="text-[11px] font-semibold text-muted-foreground">gagnées par mois</p></div>
            <div className="rounded-2xl bg-muted/60 p-3"><p className="text-xl font-black text-foreground">{Math.round(valeur).toLocaleString("fr-FR")} €</p><p className="text-[11px] font-semibold text-muted-foreground">valeur de ce temps</p></div>
            <div className="rounded-2xl bg-fuchsia-50 p-3 dark:bg-fuchsia-950/30"><p className="text-xl font-black text-fuchsia-700 dark:text-fuchsia-300">{fmt(prix)}</p><p className="text-[11px] font-semibold text-muted-foreground">coût de Pro par mois</p></div>
          </div>
          <p className="mt-3 text-[12px] text-muted-foreground">Temps mensuel = heures par semaine × 52 / 12. Valeur = temps mensuel × coût horaire. Hors taxes et frais.</p>
        </div>
      </section>{" "}

      <QuestionsPro questions={QUESTIONS_PRO} />{" "}

      <section className="mx-auto max-w-3xl px-4 pt-12 text-center">
        <LineChart size={26} className="mx-auto text-fuchsia-600" />{" "}
        <h2 className="mt-2 text-[22px] font-black text-foreground">Une question avant de vous abonner ?</h2>{" "}
        <p className="mt-1.5 text-[15px] text-muted-foreground">Écrivez-nous : nous répondons nous-mêmes.</p>{" "}
        <Link href="/contact" onClick={() => void mesurerAction("pro_page_contact")} className="mt-4 inline-flex items-center gap-2 rounded-full border border-border bg-card px-5 py-3 text-[15px] font-bold text-foreground">
          <Mail size={16} /> Nous écrire
        </Link>
      </section>
    </main>
  );
}
