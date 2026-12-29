/**
 * Un texte rédigé par l'IA puis coupé en route (« …votre identité. Les entreprises ») : on n'affiche que ses phrases
 * complètes. Rien de complet : null, la rubrique disparaît plutôt que de montrer une phrase tronquée.
 */
export function phrasesEntieres(texte: string | null | undefined): string | null {
  const t = (texte ?? "").trim();
  if (!t || /[.!?…»)]$/.test(t)) return t || null;
  return /^[\s\S]*[.!?…](?=\s)/.exec(t)?.[0] ?? null;
}
