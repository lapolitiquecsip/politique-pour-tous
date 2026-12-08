"use client";
import { useEffect } from "react";

/** Redirection immédiate (le site est statique : pas de redirection côté serveur). */
export default function Redirection({ vers }: { vers: string }) {
  useEffect(() => { window.location.replace(vers); }, [vers]);
  return (
    <>
      <meta httpEquiv="refresh" content={`0;url=${vers}`} />
      <p className="p-8 text-center text-sm text-slate-500"><a href={vers}>lapolitiquecestsimple.fr</a></p>
    </>
  );
}
