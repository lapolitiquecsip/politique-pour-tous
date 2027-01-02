// Les anciennes vignettes étaient choisies par le navigateur. Ne jamais
// retirer avec elles un original, même déjà réservé ou utilisé.
export async function cheminsRetrait(
  media: { chemin: string; mini: string | null },
  estOriginal: (chemin: string) => Promise<boolean>,
): Promise<string[]> {
  const chemins = [media.chemin];
  if (media.mini && media.mini !== media.chemin && !await estOriginal(media.mini)) chemins.push(media.mini);
  return chemins;
}
