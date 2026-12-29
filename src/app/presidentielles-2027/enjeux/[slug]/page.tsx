import type { Metadata } from "next";
import { notFound } from "next/navigation";
import DonneesStructurees from "@/components/seo/DonneesStructurees";
import PageEnjeu from "@/components/enjeux/PageEnjeu";
import { DOMAINES, REPERES, domaineDe } from "@/lib/enjeux/domaines";
import { enTexte, type Chiffre } from "@/lib/enjeux/chiffres";
import { debatDe, dossierDe, lireChiffres, loisDe, propositionsDe } from "@/lib/enjeux/donnees";
import { ID_ORGANISATION, SITE, filAriane } from "@/lib/geo";

export const dynamicParams = false;
export const generateStaticParams = () => DOMAINES.map((d) => ({ slug: d.slug }));
type P = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const d = domaineDe((await params).slug); if (!d) return {};
  let phare = "";
  try { const M = await lireChiffres(); phare = d.codes.slice(0, 2).map((k) => M.get(k)).filter((c): c is Chiffre => !!c).map((c) => `${c.label} : ${enTexte(c, c.value)} (${c.period_label}).`).join(" "); } catch { /* sans chiffre */ }
  const title = `${d.nom} : tout comprendre avant la présidentielle 2027`, description = `${d.accroche} ${phare} Fonctionnement, histoire, pour et contre, positions des candidats.`;
  return { title, description, alternates: { canonical: `/presidentielles-2027/enjeux/${d.slug}/` }, openGraph: { title, description } };
}

export default async function Page({ params }: P) {
  const d = domaineDe((await params).slug); if (!d) notFound();
  // Une lecture ratée arrête la construction : mieux vaut garder la version en ligne qu'une page vide.
  const [M, debat, propositions, lois, { dossier, maj, args }] = await Promise.all([lireChiffres(), debatDe(d), propositionsDe(d), loisDe(d), dossierDe(d)]);
  const codes = [...new Set([...d.codes, ...d.questions.flatMap((n) => REPERES[n] ?? [])])];
  const initiaux = codes.map((k) => M.get(k)).filter((c): c is Chiffre => !!c);
  const url = `${SITE}/presidentielles-2027/enjeux/${d.slug}/`;
  return (
    <>
      <DonneesStructurees donnees={[
        { "@context": "https://schema.org", "@type": "Dataset", "@id": `${url}#donnees`, url, name: `${d.nom} en France : chiffres officiels`, description: `${d.accroche} Chiffres officiels, sources citées, avec les positions des candidats à la présidentielle de 2027.`, inLanguage: "fr-FR", isAccessibleForFree: true, creator: { "@id": ID_ORGANISATION }, variableMeasured: initiaux.slice(0, 12).map((c) => ({ "@type": "PropertyValue", name: c.label, value: c.value, unitText: c.unit ?? undefined })) },
        ...(dossier?.questions.length ? [{ "@context": "https://schema.org", "@type": "FAQPage", "@id": `${url}#questions`, mainEntity: dossier.questions.map((q) => ({ "@type": "Question", name: q.q, acceptedAnswer: { "@type": "Answer", text: q.r } })) }] : []),
        filAriane([["Accueil", "/"], ["Présidentielle 2027", "/presidentielles-2027/"], ["Les vrais chiffres", "/presidentielles-2027/enjeux/"], [d.nom, `/presidentielles-2027/enjeux/${d.slug}/`]]),
      ]} />
      <PageEnjeu key={d.slug} slug={d.slug} initiaux={initiaux} debat={debat} propositions={propositions} lois={lois} dossier={dossier} maj={maj} args={args} />
    </>
  );
}
