"use client";

import { supabase } from "@/lib/supabase";

/**
 * Demande l'e-mail de bienvenue d'un compte gratuit (fonction Edge `bienvenue`).
 * Le serveur décide (une seule fois par compte, comptes de moins de 3 jours, jamais les abonnés) ;
 * ici on évite seulement de le redemander à chaque page : une fois répondu, le navigateur s'en souvient.
 *
 * Pas pendant le parcours /mon-brief ni le retour de confirmation : le brief s'y active à l'instant,
 * et l'e-mail doit savoir s'il l'est (« arrive samedi » ou « une étape »). /mon-brief l'appelle lui-même
 * une fois les choix enregistrés.
 */
export async function demanderBienvenue(force = false) {
  try {
    const chemin = window.location.pathname;
    if (!force && (chemin.startsWith("/mon-brief") || chemin.startsWith("/auth") || chemin.startsWith("/admin"))) return;
    if (!force && window.localStorage.getItem("lpcs.brief-en-attente")) return;
    const { data } = await supabase.auth.getSession();
    const uid = data.session?.user?.id;
    if (!uid) return;
    // Compte de plus de 3 jours : le serveur refuserait, inutile de l'appeler.
    if (Date.now() - new Date(data.session!.user.created_at).getTime() > 3 * 864e5) return;
    const cle = `lpcs.bienvenue.${uid}`;
    if (window.localStorage.getItem(cle)) return;
    const { error } = await supabase.functions.invoke("bienvenue", { body: {} });
    if (!error) window.localStorage.setItem(cle, "1");
  } catch { /* hors ligne, navigation privée : on réessaiera */ }
}
