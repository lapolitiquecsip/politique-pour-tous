"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Bell, ChartPie, Check, MapPin, ScrollText, Star, Vote } from "lucide-react";
import { api } from "@/lib/api";

/**
 * Les alertes de l'abonné Pro, en liste dense plutôt qu'en cartes à faire glisser : un
 * professionnel balaie vingt lignes du regard, il ne feuillette pas vingt cartes.
 *
 * Plusieurs élus suivis qui votent le même texte ne font qu'UNE ligne : le texte est nommé
 * une fois, et chaque élu y porte son vote.
 */
type Elu = { nom: string; chambre: string; photos: string[]; href: string | null };
type Notif = {
  id: string; type: string; title: string; detail: string | null; position: string | null;
  domain?: string | null; url?: string | null; place?: string | null; event_at: string | null; created_at: string;
  read: boolean; scrutin_id?: string | null; elu?: Elu; texte?: string | null; resume?: string | null;
};
type Famille = "textes" | "votes" | "suivis" | "territoire";
type LigneAlerte = { cle: string; famille: Famille; titre: string; detail: string | null; origine: string; date: string; url: string | null; lu: boolean; votes: { elu?: Elu; position: string; nom: string }[] };

const FAMILLES: { id: Famille; label: string; Icone: typeof Bell; ton: string }[] = [
  { id: "textes", label: "Textes", Icone: ScrollText, ton: "bg-violet-600 text-white" },
  { id: "votes", label: "Votes", Icone: Vote, ton: "bg-sky-600 text-white" },
  { id: "suivis", label: "Suivis", Icone: Star, ton: "bg-blue-600 text-white" },
  { id: "territoire", label: "Territoire", Icone: MapPin, ton: "bg-emerald-700 text-white" },
];
const familleDe = (t: string): Famille => t === "vote" ? "votes" : t === "local" ? "territoire" : t.startsWith("suivi_") || t === "sondage" ? "suivis" : "textes";
const VOTE: Record<string, [string, string]> = {
  POUR: ["pour", "bg-emerald-500/15 text-emerald-300 ring-emerald-400/30"],
  CONTRE: ["contre", "bg-rose-500/15 text-rose-300 ring-rose-400/30"],
  ABSTENTION: ["abstention", "bg-sky-500/15 text-sky-300 ring-sky-400/30"],
  NON_VOTANT: ["n'a pas voté", "bg-white/10 text-white/70 ring-white/15"],
};
const quand = (d: string) => {
  const jours = Math.round((new Date(new Date().toDateString()).getTime() - new Date(new Date(d).toDateString()).getTime()) / 864e5);
  return jours === 0 ? "aujourd'hui" : jours === 1 ? "hier" : new Date(d).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
};
const PAS = 8;

function regrouper(items: Notif[]): LigneAlerte[] {
  const lignes: LigneAlerte[] = [], votes = new Map<string, LigneAlerte>();
  for (const n of items) {
    const date = n.event_at || n.created_at, famille = familleDe(n.type);
    if (famille !== "votes") {
      lignes.push({ cle: n.id, famille, titre: n.title, detail: n.detail, origine: n.place || (n.type === "loi" ? "Loi et règlement" : n.type === "sondage" ? "Sondage" : n.type === "local" ? "Territoire" : n.domain) || "Alerte", date, url: n.url || null, lu: n.read, votes: [] });
      continue;
    }
    const cle = String(n.scrutin_id || n.title);
    const vote = { elu: n.elu, position: String(n.position || "").toUpperCase(), nom: n.elu?.nom || n.detail || "Élu suivi" };
    const deja = votes.get(cle);
    if (deja) { deja.votes.push(vote); deja.lu = deja.lu && n.read; continue; }
    const l: LigneAlerte = { cle: n.id, famille, titre: n.texte || n.title, detail: n.resume && n.resume !== n.texte ? n.resume : null, origine: n.elu?.chambre || "Vote", date, url: null, lu: n.read, votes: [vote] };
    votes.set(cle, l); lignes.push(l);
  }
  return lignes;
}

function Portrait({ elu }: { elu?: Elu }) {
  const [rang, setRang] = useState(0);
  if (!elu || rang >= elu.photos.length) return null;
  // eslint-disable-next-line @next/next/no-img-element -- photos officielles d'origines multiples, avec repli
  return <img src={elu.photos[rang]} alt="" loading="lazy" onError={() => setRang(r => r + 1)} className="h-5 w-5 shrink-0 rounded-full object-cover object-top" />;
}

export default function AlertesListe({ userId, surNonLues }: { userId: string; surNonLues?: (n: number) => void }) {
  const [items, setItems] = useState<Notif[] | null>(null);
  const [nonLues, setNonLues] = useState(0);
  const [filtre, setFiltre] = useState<"toutes" | "nonlues" | Famille>("toutes");
  const [visibles, setVisibles] = useState(PAS);

  useEffect(() => {
    let vivant = true;
    Promise.all([api.getNotifications(userId, 80), api.getUnreadNotificationCount(userId)])
      .then(([l, n]) => { if (vivant) { setItems(l as Notif[]); setNonLues(n); surNonLues?.(n); } })
      .catch(() => { if (vivant) setItems([]); });
    return () => { vivant = false; };
  }, [userId, surNonLues]);

  const lignes = useMemo(() => regrouper(items || []), [items]);
  const montrees = lignes.filter(l => filtre === "toutes" || (filtre === "nonlues" ? !l.lu : l.famille === filtre));
  const toutLire = async () => {
    setNonLues(0); surNonLues?.(0); setItems(l => l?.map(n => ({ ...n, read: true })) ?? null);
    try { await api.markNotificationsRead(userId); } catch { /* sans conséquence : elles redeviendront « non lues » */ }
  };
  const onglets = [
    { id: "toutes" as const, label: "Toutes", n: lignes.length },
    { id: "nonlues" as const, label: "Non lues", n: lignes.filter(l => !l.lu).length },
    ...FAMILLES.map(f => ({ id: f.id, label: f.label, Icone: f.Icone, n: lignes.filter(l => l.famille === f.id).length })),
  ].filter(o => o.id === "toutes" || o.n > 0);

  return (
    <section className="carte-pro overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 pt-4 md:px-5">
        <h3 className="titre-pro">Ce qui vous concerne</h3>{" "}
        {nonLues > 0 && <button type="button" onClick={toutLire} className="inline-flex min-h-[36px] items-center gap-1.5 text-[13px] font-semibold text-fuchsia-300 hover:text-fuchsia-200"><Check size={14} /> Tout marquer comme lu</button>}
      </div>{" "}
      {lignes.length > 0 && (
        <div className="flex gap-1 overflow-x-auto border-b border-white/[0.08] px-3 pt-2 [scrollbar-width:none] md:px-4 [&::-webkit-scrollbar]:hidden" role="group" aria-label="Filtrer les alertes">
          {onglets.map(o => (
            <button key={o.id} type="button" aria-pressed={filtre === o.id} onClick={() => { setFiltre(o.id); setVisibles(PAS); }}
              className={`inline-flex min-h-[42px] shrink-0 items-center gap-1.5 border-b-2 px-2 text-[13px] font-semibold transition ${filtre === o.id ? "border-fuchsia-400 text-white" : "border-transparent text-white/60 hover:text-white"}`}>
              {"Icone" in o && <o.Icone size={15} />} {o.label} <span className="tabular-nums text-white/50">{o.n}</span>
            </button>
          ))}
        </div>
      )}{" "}

      {items === null ? (
        <div role="status" aria-label="Chargement des alertes" className="space-y-3 p-5">{[0, 1, 2, 3].map(i => <div key={i} className="h-12 animate-pulse rounded-lg bg-white/[0.05]" />)}</div>
      ) : !lignes.length ? (
        <div className="flex items-start gap-3 p-5 pt-3 text-[14px] leading-relaxed text-white/70">
          <Bell size={18} className="mt-0.5 shrink-0 text-fuchsia-300" />{" "}
          <p>Aucune alerte pour l&apos;instant. Un texte, un vote ou une annonce qui touche vos veilles, vos élus ou votre commune apparaîtra ici.</p>
        </div>
      ) : !montrees.length ? (
        <p className="p-5 text-[14px] text-white/65">Tout est lu.</p>
      ) : (
        <ul className="divide-y divide-white/[0.07]">
          {montrees.slice(0, visibles).map(l => {
            const f = FAMILLES.find(x => x.id === l.famille)!;
            const interne = l.url?.startsWith("/");
            const titre = <span className="text-[14.5px] font-semibold leading-snug text-white">{l.titre}</span>;
            return (
              <li key={l.cle} className={`flex gap-3 px-4 py-3.5 transition hover:bg-white/[0.03] md:px-5 ${l.lu ? "" : "bg-fuchsia-500/[0.05]"}`}>
                <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${f.ton}`}>{l.origine === "Sondage" ? <ChartPie size={16} /> : <f.Icone size={16} />}</span>{" "}
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 text-[12.5px] text-white/60">
                    {!l.lu && <span className="h-2 w-2 shrink-0 rounded-full bg-fuchsia-400"><span className="sr-only">Non lue</span></span>}
                    <span className="min-w-0 truncate">{l.origine}</span>{" "}
                    <time dateTime={l.date} className="ml-auto shrink-0">{quand(l.date)}</time>
                  </p>{" "}
                  <p className="mt-0.5 line-clamp-3">
                    {l.url ? (interne ? <Link href={l.url} className="hover:underline">{titre}</Link> : <a href={l.url} target="_blank" rel="noopener noreferrer" className="hover:underline">{titre}</a>) : titre}
                  </p>{" "}
                  {l.detail && <p className="mt-1 line-clamp-2 text-[13px] leading-snug text-white/65">{l.detail}</p>}
                  {l.votes.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {l.votes.map((v, i) => {
                        const [mot, ton] = VOTE[v.position] || VOTE.NON_VOTANT;
                        const c = <><Portrait elu={v.elu} /> <span>{v.nom}</span> <strong className="font-bold">{mot}</strong></>;
                        const cls = `inline-flex min-h-[30px] items-center gap-1.5 rounded-full py-1 pl-1.5 pr-2.5 text-[12.5px] ring-1 ring-inset ${ton}`;
                        return v.elu?.href ? <Link key={i} href={v.elu.href} className={`${cls} hover:brightness-125`}>{c}</Link> : <span key={i} className={cls}>{c}</span>;
                      })}
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {montrees.length > visibles && (
        <button type="button" onClick={() => setVisibles(v => v + 12)} className="min-h-[46px] w-full border-t border-white/[0.08] text-[13.5px] font-semibold text-white/80 transition hover:bg-white/[0.04] hover:text-white">
          Afficher la suite ({montrees.length - visibles})
        </button>
      )}
    </section>
  );
}
