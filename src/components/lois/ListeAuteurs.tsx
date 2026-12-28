import { parseInitiators } from "@/lib/initiators";

const VISIBLES = 3;

/**
 * Les auteurs d'un texte (28/12/2026) : certaines propositions ont plus de cent signataires.
 * On montre les trois premiers et le nombre des autres ; la liste complète s'ouvre à la demande
 * (balise native : lisible par les moteurs de recherche, marche sans JavaScript).
 */
export default function ListeAuteurs({ auteurs }: { auteurs: string }) {
  const noms = [...new Set(parseInitiators(auteurs))];
  if (!noms.length) return <>{auteurs}</>;
  if (noms.length <= VISIBLES + 1) return <>{auteurs.length > 200 ? noms.join(", ") : auteurs}</>;
  const reste = noms.slice(VISIBLES);
  return (
    <>
      {noms.slice(0, VISIBLES).join(", ")} et {reste.length} autres{" "}
      <details className="group mt-1.5">
        <summary className="inline-flex cursor-pointer list-none items-center py-1 text-[13px] font-semibold text-blue-700 underline underline-offset-2 dark:text-blue-300 [&::-webkit-details-marker]:hidden">
          <span className="group-open:hidden">Voir tous les signataires</span>
          <span className="hidden group-open:inline">Masquer la liste</span>
        </summary>
        <p className="mt-1 max-h-56 overflow-y-auto text-[13px] font-normal leading-relaxed text-muted-foreground">{reste.join(", ")}</p>
      </details>
    </>
  );
}
