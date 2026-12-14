"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Landmark, ScrollText, Users, Vote } from "lucide-react";
import { mesurerAction } from "@/lib/mesure";

/**
 * Page introuvable (14/12/2026). Avant : la page 404 par défaut, en anglais, sans issue.
 * Or un tiers des visiteurs arrivés de Google sur une loi tombaient dessus : seules les lois
 * sorties de commission ont une page construite (/lois/texte/<id>/), les autres non.
 * Une loi absente est donc ouverte dans sa fiche interactive (/lois/?dossier=<id>), qui
 * existe pour TOUS les textes. Pour le reste, on propose les vraies portes d'entrée du site.
 */
const LOI = /^\/lois\/texte\/([0-9a-f-]{36})\/?$/i;

const PORTES = [
  { href: "/presidentielles-2027/", Icone: Vote, titre: "Présidentielle 2027", texte: "Les candidats et leurs propositions, thème par thème" },
  { href: "/deputes/", Icone: Users, titre: "Trouver mon député", texte: "Ses votes, sa présence, ses propositions" },
  { href: "/lois/", Icone: ScrollText, titre: "Les lois expliquées", texte: "Ce qui change, qui a voté quoi" },
  { href: "/", Icone: Landmark, titre: "Accueil", texte: "Ce qui se passe aujourd'hui au Parlement" },
];

export default function Introuvable() {
  const [redirige, setRedirige] = useState(false);
  useEffect(() => {
    const m = window.location.pathname.match(LOI);
    if (m) {
      setRedirige(true);
      void mesurerAction("loi_404_rattrapee", window.location.pathname);
      window.location.replace(`/lois/?dossier=${m[1]}`);
    } else {
      void mesurerAction("page_404", window.location.pathname);
    }
  }, []);

  if (redirige) {
    return (
      <main className="flex min-h-[60vh] items-center justify-center px-6 text-center">
        <p className="text-base font-semibold text-muted-foreground">Ouverture de la fiche de la loi…</p>
      </main>
    );
  }
  return (
    <main className="mx-auto flex min-h-[70vh] w-full max-w-2xl flex-col items-center px-5 py-14 text-center">
      <p className="text-xs font-black uppercase tracking-[0.2em] text-muted-foreground">Page introuvable</p>
      <h1 className="mt-3 font-staatliches text-5xl uppercase leading-none text-foreground dark:text-white sm:text-6xl">
        Cette page a changé d&apos;adresse
      </h1>
      <p className="mt-4 max-w-md text-[15px] leading-relaxed text-muted-foreground">
        Le contenu que vous cherchez est sûrement encore là. Voici les rubriques les plus consultées :
      </p>
      <nav className="mt-8 grid w-full gap-3 sm:grid-cols-2">
        {PORTES.map(({ href, Icone, titre, texte }) => (
          <Link key={href} href={href}
            className="group flex items-center gap-3 rounded-2xl border border-border bg-card p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 text-white"><Icone size={20} /></span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-bold text-foreground dark:text-white">{titre}</span>
              <span className="block text-[13px] text-muted-foreground">{texte}</span>
            </span>
            <ArrowRight size={16} className="shrink-0 text-muted-foreground transition group-hover:translate-x-0.5" />
          </Link>
        ))}
      </nav>
    </main>
  );
}
