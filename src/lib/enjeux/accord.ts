/** Les couleurs d'une position (29/12/2026) : rouge vif « pas du tout d'accord », vert vif « tout à fait », plus claires pour « plutôt ». Le mot est toujours écrit : la couleur ne parle jamais seule. */
type Avis = { badge: string; carte: string; anneau: string };
export const POUR = "bg-[#0d8739] text-white", CONTRE = "bg-[#e01020] text-white";
const AVIS: Record<string, Avis> = {
  "2": { badge: POUR, carte: "border-[#0d8739] bg-[#0d8739]/10 dark:bg-[#0d8739]/25", anneau: "ring-[#0d8739]" },
  "1": { badge: "bg-[#9be8b4] text-[#07351a]", carte: "border-[#5fca83] bg-[#5fca83]/10 dark:bg-[#0d8739]/15", anneau: "ring-[#5fca83]" },
  "0": { badge: "bg-muted text-foreground", carte: "border-border bg-card", anneau: "ring-border" },
  "-1": { badge: "bg-[#ffb59e] text-[#4c1003]", carte: "border-[#ff8a68] bg-[#ff8a68]/10 dark:bg-[#e01020]/12", anneau: "ring-[#ff8a68]" },
  "-2": { badge: CONTRE, carte: "border-[#e01020] bg-[#e01020]/10 dark:bg-[#e01020]/25", anneau: "ring-[#e01020]" },
};
export const avis = (p: number | null | undefined): Avis => AVIS[String(p ?? 0)] ?? AVIS["0"];
