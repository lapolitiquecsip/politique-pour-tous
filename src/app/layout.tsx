import type { Metadata, Viewport } from "next";
import { DM_Sans, Staatliches, Playfair_Display, Bebas_Neue } from "next/font/google";
import "./globals.css";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import { ThemeProvider } from "@/components/providers";
import PremiumButton from "@/components/premium/PremiumButton";
import PwaProvider from "@/components/pwa/PwaProvider";
import InvitationCompte from "@/components/layout/InvitationCompte";
import Mesure from "@/components/analytics/Mesure";

const dmSans = DM_Sans({
  variable: "--font-dm-sans",
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700", "800"],
});

const staatliches = Staatliches({
  variable: "--font-staatliches",
  subsets: ["latin"],
  weight: ["400"],
});

// Boutons des formules Premium / Pro (23/11/2026).
const bebasNeue = Bebas_Neue({
  variable: "--font-bebas-neue",
  subsets: ["latin"],
  weight: ["400"],
});

const playfairDisplay = Playfair_Display({
  variable: "--font-playfair",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://lapolitiquecestsimple.fr"),
  // Chaque page donne son propre titre ; le nom du site s'ajoute derrière.
  title: { default: "La politique, c'est simple", template: "%s | La politique, c'est simple" },
  description: "Les lois expliquées, les votes de vos députés et sénateurs, le budget, les élections : la politique française rendue lisible, à partir des sources officielles.",
  applicationName: "La politique, c'est simple",
  openGraph: { type: "website", locale: "fr_FR", siteName: "La politique, c'est simple" },
  twitter: { card: "summary_large_image" },
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Politique", statusBarStyle: "default" },
  icons: {
    // ?v=3 = cache-buster : l'icône a changé plusieurs fois à la même URL ; sans version, les
    // navigateurs continuent de servir l'ancienne depuis leur cache. Bump ce numéro à chaque
    // changement d'icône.
    icon: [
      { url: "/icons/icon.svg?v=3", type: "image/svg+xml" },
      { url: "/icons/icon-192.png?v=3", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png?v=3", sizes: "512x512", type: "image/png" },
    ],
    apple: "/icons/apple-touch-icon.png?v=3",
  },
};

export const viewport: Viewport = {
  themeColor: "#1a3566",
};

import GlossaryProvider from "@/components/providers/GlossaryProvider";
import HelpBubble from "@/components/help/HelpBubble";
import LecteurVideo from "@/components/video/LecteurVideo";
import EssaiPremium from "@/components/premium/EssaiPremium";
import DonneesStructurees from "@/components/seo/DonneesStructurees";
import { organisationEtSite } from "@/lib/geo";

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="fr"
      className={`${dmSans.variable} ${staatliches.variable} ${bebasNeue.variable} ${playfairDisplay.variable} antialiased scroll-smooth`}
      suppressHydrationWarning
    >
      {/*
        Niveau d'abonnement posé sur <html> AVANT le premier rendu.
        Sans lui, le bouton « tableau de bord » se peint en gris puis vire à l'or ou au
        violet une fois l'abonnement vérifié : le clignotement se voit à chaque page.
        Ce n'est qu'un habillage — l'accès aux rubriques réservées reste décidé par la
        vérification côté base, jamais par cette valeur mémorisée.
      */}
      {/* Dans <head> : un <script> enfant direct de <html> est du HTML invalide (erreur d'hydratation). */}
      <head>
        {/* Sécurité (15/12/2026) : GitHub Pages n'envoie aucun en-tête de sécurité ; cette politique minimale
            interdit plugins et détournement de <base>, et force le HTTPS des ressources, sans gêner Stripe, YouTube, cartes. */}
        <meta httpEquiv="Content-Security-Policy" content="object-src 'none'; base-uri 'self'; upgrade-insecure-requests" />
        <meta name="referrer" content="strict-origin-when-cross-origin" />
        {/* Connexion à la base ouverte pendant le chargement du JavaScript (DNS + TLS, ~0,5 s
            sur mobile) : les premières requêtes de la page partent sur une liaison prête. */}
        {process.env.NEXT_PUBLIC_SUPABASE_URL && <link rel="preconnect" href={process.env.NEXT_PUBLIC_SUPABASE_URL} crossOrigin="anonymous" />}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var d=document.documentElement.dataset,t=localStorage.getItem("lpcs.tier");if(t==="pro"||t==="elite")d.abonnement=t;if(localStorage.getItem("lpcs.connecte")==="1")d.connecte="1";}catch(e){}`,
          }}
        />
      </head>
      <body className="min-h-screen flex flex-col font-sans bg-background text-foreground transition-colors duration-300">
        <DonneesStructurees donnees={organisationEtSite()} />
        <ThemeProvider>
          <GlossaryProvider>
            <Header />
            <main className="flex-1 pt-16">
              {children}
            </main>
            <Footer />
            <PremiumButton />
            <HelpBubble />
            <PwaProvider />
            <Mesure />
            <InvitationCompte />
            <LecteurVideo />
            <EssaiPremium />
          </GlossaryProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
