"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, Loader2, MapPin, Mail, Sparkles } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { INTEREST_DOMAINS } from "@/lib/data/interestDomains";
import { demanderBienvenue } from "@/lib/bienvenue";
import { mesurerAction } from "@/lib/mesure";

/**
 * « Mon brief politique » (15/12/2026) — l'entrée gratuite du site, en 3 étapes :
 * 1. code postal → sa commune et son député ; 2. ses sujets ; 3. l'accord explicite (case
 * non cochée) puis la création du compte. Sans compte, les choix attendent dans le navigateur
 * (localStorage) et s'appliquent au retour, connecté (connexion e-mail, Google, ou lien de
 * confirmation : /auth/callback renvoie ici).
 *
 * Ce que reçoit un compte gratuit (et rien de plus n'est promis) : le brief du samedi
 * (recap-hebdo, version « gratuit ») — l'essentiel de la semaine, les votes du député suivi,
 * son territoire, ses sujets, le dernier sondage de la présidentielle. Un seul élu suivi en
 * gratuit (déclencheur limite_suivi_gratuit en base).
 */

type Commune = { n: string; i: string; c: string; d: string; k: number[] };
type Depute = { id: string; slug: string; first_name: string; last_name: string; party: string | null; constituency_number: number | null };
type Choix = { cp: string; commune: Commune; depute: Depute | null; sujets: string[] };

const CLE_BRIEF = "lpcs.brief-en-attente";
const CLE_CP = "lpcs.code-postal";

async function appliquer(userId: string, c: Choix): Promise<{ suivi: "ok" | "limite" | "aucun" }> {
  const { error } = await supabase.from("user_preferences").upsert({
    user_id: userId, postal_code: c.cp, city: c.commune.n, department: c.commune.c,
    interests: c.sujets, recap_hebdo: true, brief_consenti_le: new Date().toISOString(), updated_at: new Date().toISOString(),
  }, { onConflict: "user_id" });
  if (error) throw new Error(error.message);
  if (!c.depute) return { suivi: "aucun" };
  const { data: deja } = await supabase.from("user_follows").select("id").eq("user_id", userId).eq("deputy_id", c.depute.id).maybeSingle();
  if (deja) return { suivi: "ok" };
  const { error: e } = await supabase.from("user_follows").insert({ user_id: userId, deputy_id: c.depute.id });
  if (e) return { suivi: /suivi_gratuit_limite/.test(e.message) ? "limite" : "aucun" };
  return { suivi: "ok" };
}

export default function MonBriefPage() {
  const [etape, setEtape] = useState<1 | 2 | 3 | 4>(1);
  const [cp, setCp] = useState("");
  const [communes, setCommunes] = useState<Commune[] | null>(null);
  const [commune, setCommune] = useState<Commune | null>(null);
  const [deputes, setDeputes] = useState<Depute[] | null>(null);
  const [depute, setDepute] = useState<Depute | null>(null);
  const [sujets, setSujets] = useState<string[]>([]);
  const [accord, setAccord] = useState(false);
  const [charge, setCharge] = useState(false);
  const [erreur, setErreur] = useState("");
  const [userId, setUserId] = useState<string | null>(null);
  const [fini, setFini] = useState<null | { suivi: "ok" | "limite" | "aucun"; depute: Depute | null }>(null);

  useEffect(() => { window.scrollTo({ top: 0 }); }, [etape]);

  // Retour connecté avec des choix en attente : on les applique tout de suite.
  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      const id = data.session?.user.id ?? null;
      setUserId(id);
      let attente: Choix | null = null;
      try { attente = JSON.parse(localStorage.getItem(CLE_BRIEF) || "null"); } catch { /* rien */ }
      // Lien de confirmation ouvert sur un autre appareil : les choix voyagent avec le compte.
      const meta = data.session?.user.user_metadata?.brief as Choix | undefined;
      if (id && !attente?.commune && meta?.commune) {
        const { data: pr } = await supabase.from("user_preferences").select("brief_consenti_le").eq("user_id", id).maybeSingle();
        if (!pr?.brief_consenti_le) attente = meta;
      }
      if (id && attente?.commune) {
        setEtape(4); setCharge(true);
        try {
          const r = await appliquer(id, attente);
          localStorage.removeItem(CLE_BRIEF);
          void mesurerAction("brief_active"); void demanderBienvenue(true);
          setFini({ ...r, depute: attente.depute });
        } catch { setErreur("L'enregistrement n'a pas abouti. Réessayez."); setEtape(3); }
        setCharge(false);
        return;
      }
      // Arrivée depuis une fiche de loi (« ?sujet=sante ») : le sujet est déjà coché.
      const sujet = new URLSearchParams(window.location.search).get("sujet");
      if (sujet && INTEREST_DOMAINS.some(d => d.code === sujet)) setSujets(s => (s.includes(sujet) ? s : [...s, sujet]));
      try { const s = localStorage.getItem(CLE_CP); if (s && /^\d{5}$/.test(s)) void chercher(s); } catch { /* rien */ }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function chercher(v: string) {
    setCp(v); setCommunes(null); setCommune(null); setDeputes(null); setDepute(null); setErreur("");
    if (!/^\d{5}$/.test(v)) return;
    setCharge(true);
    const table: Record<string, Commune[]> | null = await fetch(`/donnees/cp/${v.slice(0, 2)}.json`).then(r => (r.ok ? r.json() : null)).catch(() => null);
    const liste = table?.[v] ?? [];
    setCharge(false);
    if (!liste.length) { setErreur("Code postal introuvable. Vérifiez les 5 chiffres."); return; }
    try { localStorage.setItem(CLE_CP, v); } catch { /* rien */ }
    setCommunes(liste);
    if (liste.length === 1) void choisir(liste[0]);
  }

  async function choisir(c: Commune) {
    setCommune(c); setDeputes(null); setDepute(null); setCharge(true);
    let q = supabase.from("deputies").select("id, slug, first_name, last_name, party, constituency_number").eq("department", c.d).neq("sitting", false);
    if (c.k.length) q = q.in("constituency_number", c.k);
    const { data } = await q.order("constituency_number");
    const liste = (data || []) as Depute[];
    setDeputes(liste); setCharge(false);
    if (liste.length === 1) setDepute(liste[0]);
  }

  async function valider() {
    if (!commune || !accord) return;
    const choix: Choix = { cp, commune, depute, sujets };
    setErreur("");
    if (userId) {
      setCharge(true); setEtape(4);
      try { const r = await appliquer(userId, choix); void mesurerAction("brief_active"); void demanderBienvenue(true); setFini({ ...r, depute }); }
      catch { setErreur("L'enregistrement n'a pas abouti. Réessayez."); setEtape(3); }
      setCharge(false);
      return;
    }
    try { localStorage.setItem(CLE_BRIEF, JSON.stringify(choix)); } catch { /* rien */ }
    void mesurerAction("brief_vers_inscription");
    window.location.href = "/login/?inscription=1&suite=/mon-brief/";
  }

  const carte = "rounded-3xl border border-border bg-card p-5 shadow-sm sm:p-6";
  const bouton = "inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 px-5 py-3.5 text-[16px] font-bold text-white shadow-md transition active:scale-[0.98] disabled:opacity-40";

  return (
    <main className="mx-auto max-w-xl px-4 pb-16 pt-8 sm:pt-12">
      <p className="text-[12px] font-black uppercase tracking-[0.18em] text-indigo-600 dark:text-indigo-300">Gratuit · chaque samedi matin</p>
      <h1 className="mt-2 text-[30px] font-black leading-[1.1] text-foreground sm:text-[36px]">Mon brief politique</h1>
      <p className="mt-3 text-[15.5px] leading-relaxed text-muted-foreground">
        Un e-mail par semaine : l&apos;essentiel de la semaine politique, ce qu&apos;a voté votre député, ce qui concerne votre territoire et vos sujets, et le dernier sondage de la présidentielle 2027.
      </p>

      {etape < 4 && (
        <ol className="mt-6 flex gap-2 text-[12px] font-bold">
          {["Votre député", "Vos sujets", "Recevoir"].map((t, i) => (
            <li key={t} className={`flex-1 rounded-full px-3 py-1.5 text-center ${etape === i + 1 ? "bg-indigo-600 text-white" : etape > i + 1 ? "bg-indigo-100 text-indigo-800 dark:bg-indigo-500/20 dark:text-indigo-200" : "bg-slate-100 text-slate-500 dark:bg-slate-800"}`}>{i + 1}. {t}</li>
          ))}
        </ol>
      )}

      {etape === 1 && (
        <section className={`${carte} mt-4`}>
          <h2 className="flex items-center gap-2 text-[17px] font-black"><MapPin size={18} className="text-indigo-600" /> Votre code postal</h2>
          <input value={cp} onChange={e => { const v = e.target.value.replace(/\D/g, "").slice(0, 5); setCp(v); if (v.length === 5) void chercher(v); }}
            inputMode="numeric" autoComplete="postal-code" placeholder="Ex. 69003" aria-label="Votre code postal"
            className="mt-3 w-full rounded-2xl border border-border bg-white px-4 py-3 text-[17px] font-semibold tracking-wide outline-none ring-indigo-400/40 focus:ring-4 dark:bg-slate-950" />
          {erreur && <p className="mt-2 text-[13px] text-rose-600">{erreur}</p>}
          {charge && <Loader2 size={18} className="mt-3 animate-spin text-indigo-600" />}
          {communes && communes.length > 1 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {communes.map(c => (
                <button key={c.i} type="button" onClick={() => void choisir(c)}
                  className={`rounded-full border px-3 py-1.5 text-[13px] font-semibold ${commune?.i === c.i ? "border-indigo-500 bg-indigo-50 text-indigo-900 dark:bg-indigo-500/20 dark:text-indigo-100" : "border-border bg-white dark:bg-slate-900"}`}>{c.n}</button>
              ))}
            </div>
          )}
          {commune && deputes && (
            <div className="mt-4 space-y-2">
              <p className="text-[13px] font-semibold text-muted-foreground">
                {deputes.length > 1 ? `${commune.n} a ${deputes.length} députés : lequel est le vôtre ? (vous pourrez passer)` : deputes.length ? `Votre député à ${commune.n} :` : `Aucun député en fonction trouvé pour ${commune.n}.`}
              </p>
              {deputes.map(d => (
                <button key={d.id} type="button" onClick={() => setDepute(d)}
                  className={`flex w-full items-center justify-between rounded-2xl border px-4 py-3 text-left ${depute?.id === d.id ? "border-indigo-500 bg-indigo-50 dark:bg-indigo-500/15" : "border-border bg-white dark:bg-slate-950"}`}>
                  <span><span className="block text-[15px] font-black">{d.first_name} {d.last_name}</span>
                    <span className="block text-[12.5px] text-muted-foreground">{d.party}{d.constituency_number ? ` · ${d.constituency_number}${d.constituency_number === 1 ? "re" : "e"} circonscription` : ""}</span></span>
                  {depute?.id === d.id && <Check size={18} className="text-indigo-600" />}
                </button>
              ))}
            </div>
          )}
          <button type="button" disabled={!commune || !deputes} onClick={() => { void mesurerAction("brief_etape:cp"); setEtape(2); }} className={`${bouton} mt-5`}>
            Continuer <ArrowRight size={18} />
          </button>
        </section>
      )}

      {etape === 2 && (
        <section className={`${carte} mt-4`}>
          <h2 className="text-[17px] font-black">Les sujets qui vous intéressent</h2>
          <p className="mt-1 text-[13px] text-muted-foreground">Facultatif. Votre brief mettra en avant ce qui les concerne.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {INTEREST_DOMAINS.map(d => {
              const pris = sujets.includes(d.code);
              return (
                <button key={d.code} type="button" onClick={() => setSujets(pris ? sujets.filter(x => x !== d.code) : [...sujets, d.code])}
                  className={`rounded-full border px-3.5 py-2 text-[13.5px] font-semibold transition ${pris ? "border-transparent text-white" : "border-border bg-white text-foreground dark:bg-slate-900"}`}
                  style={pris ? { background: d.color } : undefined}>{pris ? "✓ " : ""}{d.label}</button>
              );
            })}
          </div>
          <div className="mt-5 flex gap-2">
            <button type="button" onClick={() => setEtape(1)} className="rounded-2xl border border-border px-4 py-3 text-[15px] font-bold">Retour</button>
            <button type="button" onClick={() => { void mesurerAction("brief_etape:sujets"); setEtape(3); }} className={bouton}>Continuer <ArrowRight size={18} /></button>
          </div>
        </section>
      )}

      {etape === 3 && commune && (
        <section className={`${carte} mt-4`}>
          <h2 className="flex items-center gap-2 text-[17px] font-black"><Mail size={18} className="text-indigo-600" /> Votre brief, chaque samedi à 8 h</h2>
          <ul className="mt-3 space-y-1.5 text-[14px] leading-snug">
            <li>▸ L&apos;essentiel de la semaine politique</li>
            {depute && <li>▸ Les votes de {depute.first_name} {depute.last_name}, que vous suivrez</li>}
            <li>▸ Ce qui concerne {commune.n} et son département</li>
            {sujets.length > 0 && <li>▸ Vos sujets : {INTEREST_DOMAINS.filter(d => sujets.includes(d.code)).map(d => d.label).join(", ")}</li>}
            <li>▸ Le dernier sondage de la présidentielle 2027</li>
          </ul>
          <label className="mt-5 flex cursor-pointer items-start gap-3 rounded-2xl bg-slate-50 p-3 text-[13.5px] leading-snug dark:bg-slate-900">
            <input type="checkbox" checked={accord} onChange={e => setAccord(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-indigo-600" />
            <span>J&apos;accepte de recevoir mon brief politique par e-mail chaque samedi. Désinscription en un clic depuis chaque e-mail.</span>
          </label>
          {erreur && <p className="mt-2 text-[13px] text-rose-600">{erreur}</p>}
          <div className="mt-5 flex gap-2">
            <button type="button" onClick={() => setEtape(2)} className="rounded-2xl border border-border px-4 py-3 text-[15px] font-bold">Retour</button>
            <button type="button" disabled={!accord} onClick={() => void valider()} className={bouton}>
              {userId ? "Activer mon brief" : "Créer mon compte gratuit"} <ArrowRight size={18} />
            </button>
          </div>
          {!userId && <p className="mt-3 text-center text-[12.5px] text-muted-foreground">Gratuit, sans carte bancaire. Déjà un compte ? Vous pourrez vous connecter à l&apos;étape suivante.</p>}
        </section>
      )}

      {etape === 4 && (
        <section className={`${carte} mt-6 text-center`}>
          {charge ? <Loader2 size={26} className="mx-auto animate-spin text-indigo-600" /> : fini ? (
            <>
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300"><Check size={28} strokeWidth={3} /></div>
              <h2 className="mt-4 text-[22px] font-black">Votre brief est activé</h2>
              <p className="mt-2 text-[14.5px] text-muted-foreground">Premier envoi samedi à 8 h.</p>
              {fini.suivi === "ok" && fini.depute && <p className="mt-2 text-[14px]">Vous suivez {fini.depute.first_name} {fini.depute.last_name} : ses votes seront dans votre brief.</p>}
              {fini.suivi === "limite" && <p className="mt-2 text-[14px]">Vous suivez déjà un élu : le compte gratuit en suit un. Avec Premium, suivez tous ceux que vous voulez.</p>}
              <div className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-left dark:border-amber-400/30 dark:bg-amber-400/10">
                <p className="flex items-center gap-2 text-[14px] font-black text-amber-950 dark:text-amber-100"><Sparkles size={16} /> Envie d&apos;être prévenu sans attendre samedi ?</p>
                <p className="mt-1 text-[13.5px] text-amber-950/80 dark:text-amber-100/80">Premium : une alerte à chaque vote des élus que vous suivez, sans limite d&apos;élus, et chaque loi expliquée mesure par mesure. 7 jours d&apos;essai gratuit, puis 3,99 € par mois.</p>
                <Link href="/premium/?via=brief_active" className="mt-3 inline-flex items-center gap-1.5 text-[14px] font-bold text-amber-900 underline underline-offset-4 dark:text-amber-200">Découvrir Premium <ArrowRight size={15} /></Link>
              </div>
              <Link href="/dashboard" className="mt-5 inline-block text-[14px] font-semibold text-indigo-700 underline underline-offset-4 dark:text-indigo-300">Mon espace</Link>
            </>
          ) : <p className="text-[14px] text-rose-600">{erreur}</p>}
        </section>
      )}
    </main>
  );
}
