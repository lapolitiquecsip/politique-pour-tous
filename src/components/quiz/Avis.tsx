import { ThumbsDown, ThumbsUp } from "lucide-react";
import { libelle } from "@/lib/quiz";
import { avis } from "@/lib/enjeux/accord";

/** L'étiquette colorée d'une position : couleur, pouce et mots. */
export default function Avis({ p, className = "" }: { p: number | null | undefined; className?: string }) {
  const I = (p ?? 0) > 0 ? ThumbsUp : (p ?? 0) < 0 ? ThumbsDown : null;
  return <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[14px] font-black leading-tight ${avis(p).badge} ${className}`}>{I && <I size={15} aria-hidden className="shrink-0" />}{libelle(p)}</span>;
}
