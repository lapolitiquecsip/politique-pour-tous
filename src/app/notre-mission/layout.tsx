import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Notre mission : qui fait La politique, c'est simple",
  description: "Un site indépendant, créé par Hippolyte, étudiant à Sciences Po Aix : rendre la politique compréhensible à partir des sources officielles. Méthode, sources, usage de l'IA.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
