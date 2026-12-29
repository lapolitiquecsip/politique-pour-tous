import { Bell, BellRing, BookOpen, FileCheck2, FilePenLine, Landmark, LayoutDashboard, MessageSquareQuote, Network, Newspaper, Rss, Settings, Sparkles, Star } from "lucide-react";

/**
 * Le plan de l'espace Pro : chaque rubrique, son intitulé, ce qu'elle fait, et les ancres
 * d'adresse qui y mènent (celles des e-mails comprises : ne pas en retirer).
 */
export type IdOnglet = "aujourdhui" | "dossier" | "explorer" | "veilles" | "debats" | "cartographie" | "journal-officiel" | "commissions" | "amendements" | "decrets" | "fil-actualite" | "suivis" | "preferences";
export type Rubrique = { id: IdOnglet; label: string; court: string; aide: string; Icone: typeof Bell; ancres: string[] };

export const GROUPES: { titre: string | null; rubriques: Rubrique[] }[] = [
  { titre: null, rubriques: [
    { id: "aujourdhui", label: "Aujourd'hui", court: "Aujourd'hui", Icone: LayoutDashboard, ancres: ["", "alertes"], aide: "Ce qui a bougé au Parlement et au Journal officiel, et ce qui vous concerne." },
  ] },
  { titre: "Surveiller", rubriques: [
    { id: "veilles", label: "Mes veilles", court: "Veilles", Icone: BellRing, ancres: [], aide: "Décrivez un sujet : il est cherché chaque heure dans les amendements, les commissions, les débats, le Journal officiel, l'agenda et les nouveaux textes. Chaque alerte cite l'extrait exact." },
    { id: "amendements", label: "Amendements", court: "Amendements", Icone: FilePenLine, ancres: [], aide: "Les amendements déposés à l'Assemblée et au Sénat, en séance et en commission, avec leur sort." },
    { id: "commissions", label: "Commissions", court: "Commissions", Icone: Landmark, ancres: [], aide: "Réunion par réunion, dans les deux chambres : ce qui s'est dit, les accords et les désaccords." },
    { id: "journal-officiel", label: "Journal officiel", court: "JO", Icone: Newspaper, ancres: [], aide: "L'édition du jour, classée par rubrique et par ministère, avec le lien vers chaque texte." },
    { id: "decrets", label: "Décrets d'application", court: "Décrets", Icone: FileCheck2, ancres: [], aide: "Ce que chaque loi attend encore, et ce qui est paru. Suivez une loi pour être prévenu du prochain décret." },
    { id: "fil-actualite", label: "Actualité", court: "Actualité", Icone: Rss, ancres: [], aide: "L'actualité politique sourcée, mise à jour plusieurs fois par jour." },
  ] },
  { titre: "Rechercher", rubriques: [
    { id: "dossier", label: "Tout sur un sujet", court: "Sujet", Icone: BookOpen, ancres: ["tout-sur-un-sujet"], aide: "Les montants en vigueur, les textes de loi précis et ce qui change, réunis en une note que vous pouvez exporter." },
    { id: "explorer", label: "Explorer IA", court: "Explorer", Icone: Sparkles, ancres: ["connecteur"], aide: "Posez une question comme à un analyste. La réponse vient des seuls débats, amendements, questions, déclarations de lobbying et textes de loi : chaque phrase renvoie à sa source." },
    { id: "debats", label: "Débats et questions", court: "Débats", Icone: MessageSquareQuote, ancres: [], aide: "Chaque prise de parole à l'Assemblée depuis 2024 et les questions au Gouvernement, d'après les comptes rendus officiels." },
    { id: "cartographie", label: "Qui pèse", court: "Qui pèse", Icone: Network, ancres: [], aide: "Les parlementaires les plus actifs sur un sujet, le poids des groupes, les cosignatures et le lobbying déclaré." },
  ] },
  { titre: "Mon espace", rubriques: [
    { id: "suivis", label: "Mes suivis", court: "Suivis", Icone: Star, ancres: ["parrainage"], aide: "Vos élus, vos lois, vos candidats et votre commune." },
    { id: "preferences", label: "E-mails et réglages", court: "Réglages", Icone: Settings, ancres: ["emails-pro"], aide: "Ce que vous recevez, à quel rythme, et les thèmes qui vous concernent." },
  ] },
];
export const RUBRIQUES = GROUPES.flatMap(g => g.rubriques);
export const ongletDeLAncre = (h: string): IdOnglet | null => {
  const a = h.replace(/^#/, "");
  return RUBRIQUES.find(o => o.id === a || o.ancres.includes(a))?.id ?? null;
};
