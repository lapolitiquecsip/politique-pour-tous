import type { Metadata } from "next";

export const metadata: Metadata = {
  title: { absolute: "Mon brief politique gratuit | La politique, c'est simple", template: "%s | La politique, c'est simple" },
  description: "Chaque samedi, gratuitement : l'essentiel de la semaine politique, les votes de votre député, votre territoire et vos sujets, la présidentielle 2027.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
