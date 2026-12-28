import { api } from "@/lib/api";
import { toutesLesLois, type LoiListe } from "@/lib/loisListe";
import LawsClient from "./LawsClient";

/**
 * Page « Lois » : les lois publiées sont lues à la construction du site et arrivent dans le HTML
 * (moteurs de recherche, affichage immédiat même si la base tarde) ; LawsClient les rafraîchit.
 */
export default async function Page() {
  let lois: LoiListe[] = [];
  try { lois = await toutesLesLois(api.getPromulgatedLaws); } catch { /* la liste se chargera dans le navigateur */ }
  return (
    <div className="min-h-screen bg-background pb-24 text-foreground">
      <header className="mx-auto max-w-5xl px-4 pt-6 md:pt-14">
        <h1 className="font-staatliches text-[44px] uppercase leading-[0.92] tracking-tight md:text-7xl">Les lois, en clair</h1>{" "}
        <p className="mt-2 max-w-2xl text-[16px] leading-relaxed text-muted-foreground md:text-lg">Ce qui vient d&apos;être voté, ce qui se discute, et ce que ça change pour vous.</p>
      </header>{" "}
      <LawsClient initialItems={lois} />
    </div>
  );
}
