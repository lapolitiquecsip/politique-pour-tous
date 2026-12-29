import type { Metadata } from "next";

const title = "Veille parlementaire Pro : amendements, commissions, Journal officiel";
const description = "Votre veille parlementaire automatisée : amendements de l'Assemblée et du Sénat, commissions, débats, votes, Journal officiel et décrets. Un e-mail le matin, sources officielles. 24,99 € par mois.";
export const metadata: Metadata = { title, description, alternates: { canonical: "/pro/" }, openGraph: { title, description, images: ["/pro-apercu/espace.jpg"] } };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
