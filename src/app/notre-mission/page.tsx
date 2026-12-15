import Link from "next/link";
import { ArrowRight, BadgeCheck, Bot, Database, Mail, Scale, ShieldCheck } from "lucide-react";

/**
 * « Notre mission » (audit conversion §11, 15/12/2026) : un site qui demande de payer pour de l'information
 * politique doit dire qui le fait et comment. Prénom et parcours validés par Hippolyte (choix du 15/12) ;
 * rien d'autre sur sa vie privée. La méthode reprend ce que disent les mentions légales, sans rien y ajouter.
 */
const METHODE = [
  { Icone: Database, titre: "Des sources officielles", texte: "Assemblée nationale, Sénat, Journal officiel, Parlement européen, Insee, data.gouv.fr. Chaque information renvoie à son origine." },
  { Icone: Bot, titre: "L'IA pour rédiger, les sources pour vérifier", texte: "Une partie des textes (résumés de lois, analyses, brief) est rédigée par intelligence artificielle à partir des documents officiels. Ce qui part par e-mail est contrôlé automatiquement contre ses sources. Seul le texte officiel fait foi." },
  { Icone: Scale, titre: "Les mêmes règles pour tous", texte: "Chaque candidat, chaque parti, chaque élu est traité de la même façon : mêmes rubriques, mêmes sources, mêmes outils de suivi." },
  { Icone: BadgeCheck, titre: "Une erreur ? Elle est corrigée", texte: "Signalez-la depuis la page Contact : elle est vérifiée et corrigée." },
];

export default function NotreMission() {
  return (
    <main className="mx-auto max-w-3xl px-4 pb-20 pt-10 md:pt-16">
      <p className="text-xs font-black uppercase tracking-[0.2em] text-red-600">Notre mission</p>{" "}
      <h1 className="mt-2 font-staatliches text-5xl uppercase leading-[0.95] tracking-tight text-foreground md:text-6xl">
        Arriver débutant, repartir en connaissant les faits
      </h1>{" "}

      <section className="mt-8 space-y-4 text-[16px] leading-relaxed text-slate-700 dark:text-slate-300">
        <p>
          Je m&apos;appelle <strong className="text-foreground">Hippolyte</strong>, je suis étudiant à <strong className="text-foreground">Sciences Po Aix</strong>.
          Autour de moi, je voyais surtout de la défiance envers la politique : des promesses dont on ne sait pas si elles sont tenues,
          des débats où chacun a son avis mais où personne ne sait ce que dit vraiment la loi.
        </p>{" "}
        <p>
          Pourtant, presque tout est public : chaque vote de chaque député, chaque texte, chaque décret. Le problème, c&apos;est que
          c&apos;est illisible. J&apos;ai donc créé <strong className="text-foreground">La politique, c&apos;est simple</strong> : un site qui lit
          ces sources officielles chaque jour et les explique simplement, pour que chacun puisse se faire son avis sur des faits.
        </p>{" "}
        <p>
          Le site n&apos;est rattaché à aucun parti et ne soutient aucun candidat. Ce qui permet de comprendre reste gratuit ;
          les abonnements Premium et Pro financent le reste.
        </p>
      </section>{" "}

      <section className="mt-12">
        <h2 className="font-staatliches text-3xl uppercase tracking-tight text-foreground">Comment c&apos;est fait</h2>{" "}
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {METHODE.map(({ Icone, titre, texte }) => (
            <div key={titre} className="rounded-2xl border border-border bg-card p-5">
              <Icone size={22} className="text-red-600" />{" "}
              <h3 className="mt-2 text-[16px] font-black text-foreground">{titre}</h3>{" "}
              <p className="mt-1 text-[14px] leading-relaxed text-muted-foreground">{texte}</p>
            </div>
          ))}
        </div>{" "}
        <p className="mt-4 text-[13px] text-muted-foreground">
          Le détail des sources, des licences et de l&apos;usage de l&apos;IA est dans les <Link href="/mentions-legales/#sources" className="underline">mentions légales</Link>.
          Paiements par Stripe (nous ne voyons jamais votre carte), abonnements sans engagement : voir les <Link href="/cgv" className="underline">CGV</Link>.
        </p>
      </section>{" "}

      <section className="mt-12 rounded-3xl border border-blue-200 bg-blue-50/70 p-6 dark:border-blue-900/60 dark:bg-blue-950/30">
        <h2 className="text-[19px] font-black text-foreground">Commencez par le brief gratuit</h2>{" "}
        <p className="mt-1.5 text-[15px] leading-relaxed text-slate-700 dark:text-slate-300">
          Chaque samedi, l&apos;essentiel de la semaine politique : les lois adoptées, les votes de votre député, la présidentielle.
        </p>{" "}
        <div className="mt-4 flex flex-wrap gap-3">
          <Link href="/mon-brief/?via=mission" className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-blue-600 to-indigo-600 px-5 py-3 text-[15px] font-bold text-white shadow-md">
            Recevoir mon brief gratuit <ArrowRight size={16} />
          </Link>{" "}
          <Link href="/contact" className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-5 py-3 text-[15px] font-bold text-foreground">
            <Mail size={16} /> M&apos;écrire
          </Link>
        </div>
        <p className="mt-3 flex items-center gap-1.5 text-[12px] text-muted-foreground"><ShieldCheck size={13} /> Gratuit, sans carte bancaire, désinscription en un clic.</p>
      </section>
    </main>
  );
}
