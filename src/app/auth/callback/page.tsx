"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2, AlertCircle, Lock } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { mesurerAction } from "@/lib/mesure";
import { CLE_OAUTH } from "@/components/auth/ConnexionSociale";

/**
 * Retour des liens envoyés par e-mail : confirmation d'inscription, et
 * réinitialisation du mot de passe.
 *
 * Le lien de confirmation pointait vers cette adresse alors qu'elle n'existait
 * pas : le nouveau membre cliquait et tombait sur une page introuvable. Supabase
 * a déjà validé l'adresse quand le navigateur arrive ici ; la session revient dans
 * l'URL et le client la lit tout seul (`detectSessionInUrl`).
 *
 * Un lien de réinitialisation arrive avec `type=recovery` : on propose alors de
 * choisir le nouveau mot de passe, la session temporaire le permettant.
 */
type Etat = "attente" | "connecte" | "confirme" | "erreur" | "nouveau_mdp" | "mdp_ok" | "google_nouveau" | "google_connecte";

/** Retour de Google ou d'Apple : la page d'où l'on est parti, gardée 15 min dans sessionStorage (ConnexionSociale). */
const lireOauth = (): { suite: string; nom: string; fournisseur: string } | null => {
  if (typeof window === "undefined") return null;
  try {
    const o = JSON.parse(sessionStorage.getItem(CLE_OAUTH) || "null");
    return o && Date.now() - Number(o.depuis) < 15 * 60e3 ? { suite: /^\/(?![\/\\])/.test(o.suite) ? o.suite : "/", fournisseur: o.fournisseur === "apple" ? "apple" : "google", nom: o.fournisseur === "apple" ? "Apple" : "Google" } : null;
  } catch { return null; }
};

const lireUrl = () => {
  if (typeof window === "undefined") return { erreur: "", recuperation: false };
  const p = new URLSearchParams(window.location.hash.slice(1) || window.location.search);
  const e = p.get("error_description") || "";
  return {
    erreur: !e ? "" : /expired|invalid/i.test(e)
      ? "Ce lien a expiré ou a déjà servi. Retournez à la connexion : vous pourrez en demander un nouveau."
      : e,
    recuperation: p.get("type") === "recovery",
  };
};

export default function AuthCallbackPage() {
  const router = useRouter();
  const [url] = useState(lireUrl);
  const [oauth] = useState(lireOauth);
  const [etat, setEtat] = useState<Etat>(() => (url.erreur ? "erreur" : "attente"));
  const [mdp, setMdp] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const [erreurMdp, setErreurMdp] = useState("");

  useEffect(() => {
    if (url.erreur) return;
    let actif = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!actif) return;
      // Retour de Google : compte créé à l'instant ou simple connexion ; on revient à la page de départ.
      if (oauth && data.session) {
        try { sessionStorage.removeItem(CLE_OAUTH); } catch { /* rien */ }
        const cree = Date.parse(data.session.user.created_at || "");
        const nouveau = Number.isFinite(cree) && Date.now() - cree < 10 * 60e3;
        if (nouveau) mesurerAction(`inscription_${oauth.fournisseur}`);
        setEtat(nouveau ? "google_nouveau" : "google_connecte");
        setTimeout(() => router.replace(oauth.suite), nouveau ? 1800 : 900);
        return;
      }
      if (url.recuperation && data.session) { setEtat("nouveau_mdp"); return; }
      if (data.session) {
        setEtat("connecte");
        // Inscription commencée par « Mon brief » : on y revient pour appliquer ses choix.
        let brief = !url.recuperation && !!data.session.user.user_metadata?.brief && Date.now() - Date.parse(data.session.user.created_at || "") < 7 * 864e5;
        try { brief ||= !!localStorage.getItem("lpcs.brief-en-attente"); } catch { /* rien */ }
        // 17/12 : inscription commencée depuis une analyse offerte → on retourne ouvrir le cadeau.
        let cadeau = "";
        try { cadeau = localStorage.getItem("lpcs.cadeau-analyse") || ""; if (cadeau) localStorage.removeItem("lpcs.cadeau-analyse"); } catch { /* rien */ }
        if (cadeau && /^[A-Za-z0-9_-]{8,40}$/.test(cadeau)) { setTimeout(() => router.replace(`/lois/analyse-offerte/?c=${cadeau}`), 1200); return; }
        // 22/12 : inscription commencée à la fin du quiz présidentielle → on y retourne voir son résultat (24 h au plus).
        let quiz = false;
        try {
          const q = JSON.parse(localStorage.getItem("lpcs.quiz-inscription") || "null");
          quiz = !!q && Date.now() - Number(q.depuis) < 864e5;
          localStorage.removeItem("lpcs.quiz-inscription");
        } catch { /* rien */ }
        if (quiz) { setTimeout(() => router.replace("/presidentielles-2027/quiz/"), 1200); return; }
        setTimeout(() => router.replace(brief ? "/mon-brief/" : "/dashboard"), 1500);
      } else {
        // Lien ouvert sur un autre appareil que celui de l'inscription : l'adresse
        // est bien confirmée, mais la session n'a pas suivi. Il suffit de se connecter.
        setEtat(url.recuperation ? "erreur" : "confirme");
      }
    });
    return () => { actif = false; };
  }, [router, url, oauth]);

  const enregistrer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mdp.length < 6) { setErreurMdp("6 caractères au minimum."); return; }
    setEnvoi(true);
    setErreurMdp("");
    const { error } = await supabase.auth.updateUser({ password: mdp });
    setEnvoi(false);
    if (error) { setErreurMdp("Le changement n'a pas abouti. Redemandez un lien depuis la page de connexion."); return; }
    setEtat("mdp_ok");
    setTimeout(() => router.replace("/dashboard"), 1500);
  };

  const bouton = "mt-6 inline-block rounded-2xl bg-gradient-to-r from-blue-600 via-rose-600 to-amber-600 px-6 py-3 font-bold text-white";

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-md rounded-[32px] border border-border bg-card p-8 text-center shadow-2xl">
        {etat === "attente" && (
          <>
            <Loader2 className="mx-auto mb-4 h-10 w-10 animate-spin text-amber-500" />{" "}
            <p className="text-muted-foreground">Vérification du lien…</p>
          </>
        )}
        {(etat === "connecte" || etat === "confirme") && (
          <>
            <CheckCircle2 className="mx-auto mb-4 h-12 w-12 text-emerald-500" />{" "}
            <h1 className="mb-2 text-2xl font-extrabold text-foreground">Adresse confirmée !</h1>{" "}
            <p className="text-muted-foreground">
              {etat === "connecte"
                ? "Votre compte est actif. Ouverture de votre espace…"
                : "Votre compte est actif. Connectez-vous pour accéder à votre espace."}
            </p>{" "}
            {etat === "confirme" && <Link href="/login" className={bouton}>Se connecter</Link>}
          </>
        )}{" "}
        {etat === "nouveau_mdp" && (
          <form onSubmit={enregistrer} className="text-left">
            <Lock className="mx-auto mb-4 h-10 w-10 text-amber-500" />{" "}
            <h1 className="mb-2 text-center text-2xl font-extrabold text-foreground">Nouveau mot de passe</h1>{" "}
            <p className="mb-5 text-center text-muted-foreground">Choisissez-en un, vous serez connecté aussitôt.</p>{" "}
            <input
              type="password" required minLength={6} autoFocus
              value={mdp} onChange={e => setMdp(e.target.value)}
              placeholder="6 caractères au minimum"
              className="w-full rounded-2xl border border-border bg-muted px-4 py-4 font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-rose-500/40"
            />{" "}
            {erreurMdp && <p className="mt-2 text-sm font-medium text-rose-500">{erreurMdp}</p>}{" "}
            <button type="submit" disabled={envoi} className={`${bouton} w-full disabled:opacity-50`}>
              {envoi ? "Enregistrement…" : "Enregistrer"}
            </button>
          </form>
        )}{" "}
        {(etat === "google_nouveau" || etat === "google_connecte") && (
          <>
            <CheckCircle2 className="mx-auto mb-4 h-12 w-12 text-emerald-500" />{" "}
            <h1 className="mb-2 text-2xl font-extrabold text-foreground">{etat === "google_nouveau" ? "Bienvenue !" : "Vous êtes connecté"}</h1>{" "}
            <p className="text-muted-foreground">
              {etat === "google_nouveau" ? `Votre compte est créé avec ${oauth?.nom ?? "Google"}. On vous ramène où vous étiez…` : "On vous ramène où vous étiez…"}
            </p>
          </>
        )}{" "}
        {etat === "mdp_ok" && (
          <>
            <CheckCircle2 className="mx-auto mb-4 h-12 w-12 text-emerald-500" />{" "}
            <h1 className="mb-2 text-2xl font-extrabold text-foreground">Mot de passe changé</h1>{" "}
            <p className="text-muted-foreground">Ouverture de votre espace…</p>
          </>
        )}
        {etat === "erreur" && (
          <>
            <AlertCircle className="mx-auto mb-4 h-12 w-12 text-rose-500" />{" "}
            <h1 className="mb-2 text-2xl font-extrabold text-foreground">{oauth ? "Connexion interrompue" : "Lien non valide"}</h1>{" "}
            <p className="text-muted-foreground">
              {oauth
                ? `La connexion avec ${oauth.nom} a été annulée ou n'a pas abouti. Vous pouvez réessayer, ou créer votre compte avec votre e-mail.`
                : url.erreur || "Ce lien n'a pas pu être utilisé. Retournez à la connexion pour en demander un nouveau."}
            </p>{" "}
            <Link href="/login" className={bouton}>Aller à la connexion</Link>
          </>
        )}
      </div>
    </div>
  );
}
