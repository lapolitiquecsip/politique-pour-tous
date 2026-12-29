import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, Check, Minus } from "lucide-react";
import DonneesStructurees from "@/components/seo/DonneesStructurees";
import QuestionsPro from "@/components/pro/QuestionsPro";
import { PLANS, SALES_OPEN } from "@/lib/constants";
import { SITE, filAriane } from "@/lib/geo";
import { METIERS_PRO, QUESTIONS_PRO, donneesPro, metierPro } from "@/lib/pro-metiers";

export const dynamicParams = false;
export const generateStaticParams = () => METIERS_PRO.map(m => ({ metier: m.slug }));
type P = { params: Promise<{ metier: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const m = metierPro((await params).metier); if (!m) return {};
  return { title: m.seo, description: m.description, alternates: { canonical: `/pro/${m.slug}/` }, openGraph: { title: m.seo, description: m.description, images: m.usages[0].image ? [m.usages[0].image] : undefined } };
}

export default async function Page({ params }: P) {
  const m = metierPro((await params).metier); if (!m) notFound();
  const questions = [...m.questions, ...QUESTIONS_PRO];
  const prix = `${PLANS.pro.monthly.toLocaleString("fr-FR", { minimumFractionDigits: 2 })} €`;
  const bouton = (
    <Link href="/premium/?offres=1&commande=pro" className="inline-flex min-h-[56px] items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-fuchsia-500 to-violet-600 px-7 text-[16px] font-black text-white shadow-lg transition hover:brightness-110">
      Choisir Pro : {prix} / mois <ArrowRight size={18} />
    </Link>
  );
  return (
    <main className="pb-20">
      <DonneesStructurees donnees={[
        ...donneesPro(`${SITE}/pro/${m.slug}/`, m.titre, m.description, questions, m.usages[0].image),
        filAriane([["Accueil", "/"], ["LPCS Pro", "/pro/"], [m.court, `/pro/${m.slug}/`]]),
      ]} />
      <section className="bg-gradient-to-br from-slate-950 via-purple-950 to-fuchsia-950 px-4 pb-14 pt-10 text-white md:pt-16">
        <div className="mx-auto max-w-3xl">
          <Link href="/pro/" className="text-[14px] font-bold text-fuchsia-300 hover:text-white">LPCS Pro</Link>{" "}
          <h1 className="mt-3 font-staatliches text-[2.7rem] uppercase leading-[0.95] tracking-tight md:text-7xl">{m.titre}</h1>{" "}
          <p className="mt-5 max-w-2xl text-[17px] leading-relaxed text-white/85 md:text-xl">{m.intro}</p>{" "}
          {SALES_OPEN && <div className="mt-7">{bouton}<p className="mt-3 text-[13px] text-white/70">Sans engagement, ou {PLANS.pro.annually} € par an.</p></div>}
        </div>
      </section>{" "}

      <section className="mx-auto max-w-5xl space-y-12 px-4 pt-14 md:space-y-20">
        {m.usages.map((u, i) => (
          <div key={u.titre} className={u.image ? "grid items-center gap-6 md:grid-cols-2 md:gap-12" : "mx-auto max-w-3xl"}>
            <div className={i % 2 ? "md:order-2" : ""}>
              <h2 className="text-[24px] font-black leading-tight text-foreground md:text-[32px]">{u.titre}</h2>{" "}
              <p className="mt-3 text-[16px] leading-relaxed text-muted-foreground md:text-[18px]">{u.texte}</p>
            </div>{" "}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {u.image && <img src={u.image} alt={u.alt || ""} loading="lazy" className="w-full rounded-2xl border border-border shadow-xl" />}
          </div>
        ))}
      </section>{" "}

      <section className="mx-auto max-w-3xl px-4 pt-16">
        <div className="rounded-3xl border border-border bg-card p-6">
          <h2 className="text-[20px] font-black text-foreground">Ce qu&apos;il faut savoir avant</h2>{" "}
          <ul className="mt-4 space-y-3 text-[15px] leading-relaxed text-muted-foreground">
            {m.limites.map(l => <li key={l} className="flex gap-3"><Minus size={18} className="mt-1 shrink-0 text-foreground/50" /> <span>{l}</span></li>)}{" "}
            <li className="flex gap-3"><Check size={18} className="mt-1 shrink-0 text-emerald-600" /> <span>Pro comprend tout Premium. <Link href="/premium/?offres=1#comparatif" className="font-bold text-foreground underline">Voir le comparatif</Link></span></li>
          </ul>
        </div>
      </section>{" "}

      <QuestionsPro questions={questions} />{" "}
      <section className="mx-auto max-w-3xl px-4 pt-14 text-center">
        {SALES_OPEN && bouton}{" "}
        <p className="mt-8 text-[15px] text-muted-foreground">
          Aussi pour : {METIERS_PRO.filter(x => x.slug !== m.slug).map((x, i) => <span key={x.slug}>{i ? ", " : ""}<Link href={`/pro/${x.slug}/`} className="font-bold text-foreground underline">{x.court.toLowerCase()}</Link></span>)}. Une question ? <Link href="/contact/" className="font-bold text-foreground underline">Écrivez-nous</Link>.
        </p>
      </section>
    </main>
  );
}
