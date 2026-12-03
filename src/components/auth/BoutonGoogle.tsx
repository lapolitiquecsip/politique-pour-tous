"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { mesurerAction } from "@/lib/mesure";

/**
 * « Continuer avec Google » (03/12/2026, demande d'Hippolyte) : créer son compte ou se connecter en un clic.
 *
 * Le bouton n'apparaît QUE si le fournisseur Google est activé dans Supabase Auth (lu sur
 * /auth/v1/settings, une fois par session) : jamais de bouton qui mène à une erreur.
 * Retour sur /auth/callback (même adresse que les liens d'e-mail, déjà autorisée dans Supabase) ;
 * la page d'où l'on vient voyage dans sessionStorage (`CLE_OAUTH`). Le parrainage suit tout seul :
 * son code est gardé dans le navigateur et rattaché après la connexion (rattacherParrainSiBesoin).
 */
const CLE_ACTIF = "lpcs.google-actif";
export const CLE_OAUTH = "lpcs.oauth";

export function useGoogleActif(): boolean {
  const [actif, setActif] = useState(false);
  useEffect(() => {
    let vivant = true;
    try {
      const v = sessionStorage.getItem(CLE_ACTIF);
      // Déjà lu dans cette session : appliqué au tour suivant (pas de setState synchrone dans l'effet).
      if (v) { queueMicrotask(() => { if (vivant) setActif(v === "1"); }); return () => { vivant = false; }; }
    } catch { /* navigation privée stricte : on relit */ }
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL, cle = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !cle) return;
    fetch(`${url}/auth/v1/settings`, { headers: { apikey: cle } })
      .then(r => (r.ok ? r.json() : null))
      .then(d => {
        const ok = !!d?.external?.google;
        if (vivant) setActif(ok);
        try { sessionStorage.setItem(CLE_ACTIF, ok ? "1" : "0"); } catch { /* rien */ }
      })
      .catch(() => { /* hors ligne : pas de bouton */ });
    return () => { vivant = false; };
  }, []);
  return actif;
}

/** Part chez Google ; `suite` = la page interne où revenir ensuite. Renvoie un message d'erreur, ou null. */
export async function continuerAvecGoogle(suite: string, source: string): Promise<string | null> {
  mesurerAction(`google_${source}`);
  try { sessionStorage.setItem(CLE_OAUTH, JSON.stringify({ suite: /^\/(?!\/)/.test(suite) ? suite : "/", depuis: Date.now() })); } catch { /* rien */ }
  const { error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${window.location.origin}/auth/callback`, queryParams: { prompt: "select_account" } },
  });
  return error ? "La connexion avec Google n'a pas pu démarrer. Réessayez, ou utilisez votre e-mail." : null;
}

/** Le « G » officiel de Google (couleurs de la charte Google Identity). */
export function LogoGoogle({ taille = 18 }: { taille?: number }) {
  return (
    <svg width={taille} height={taille} viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

/** Bouton blanc « Continuer avec Google », selon la charte de Google (fond blanc, logo à gauche). */
export function BoutonGoogle({ suite, source, className = "", avant }: { suite: string; source: string; className?: string; avant?: () => void }) {
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState("");
  return (
    <div className={className}>
      <button type="button" disabled={envoi}
        onClick={async () => {
          setEnvoi(true); setErreur("");
          avant?.();
          const e = await continuerAvecGoogle(suite, source);
          if (e) { setErreur(e); setEnvoi(false); }
        }}
        className="flex w-full items-center justify-center gap-2.5 rounded-2xl border border-slate-200 bg-white px-5 py-3.5 text-[15px] font-bold text-slate-800 shadow-sm transition hover:bg-slate-50 hover:shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 disabled:cursor-wait disabled:opacity-80">
        {envoi ? <Loader2 size={18} className="animate-spin text-slate-500" /> : <LogoGoogle />}
        Continuer avec Google
      </button>
      {erreur && <p className="mt-2 text-center text-xs font-medium text-rose-500">{erreur}</p>}
    </div>
  );
}
