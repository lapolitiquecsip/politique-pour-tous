import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "LPCS Pro : votre veille parlementaire, automatisée",
  description: "Commissions réunion par réunion, amendements relevés toutes les heures, Journal officiel expliqué, décrets d'application, e-mails à la carte. Pour les collaborateurs parlementaires, cabinets et affaires publiques.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
