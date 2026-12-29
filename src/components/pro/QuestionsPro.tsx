import type { Question } from "@/lib/pro-metiers";

/** Questions fréquentes : la réponse est dans le HTML même repliée, donc lue par les moteurs. */
export default function QuestionsPro({ questions }: { questions: Question[] }) {
  return (
    <section className="mx-auto max-w-3xl px-4 pt-14">
      <h2 className="text-center font-staatliches text-3xl uppercase tracking-tight text-foreground md:text-5xl">Vos questions</h2>{" "}
      <div className="mt-6 divide-y divide-border rounded-3xl border border-border bg-card px-5">
        {questions.map(([q, r], i) => (
          <details key={q} className="group py-1" open={i === 0}>
            <summary className="flex min-h-[52px] cursor-pointer list-none items-center justify-between gap-4 text-[16px] font-bold text-foreground [&::-webkit-details-marker]:hidden">
              <h3>{q}</h3>{" "}<span aria-hidden className="text-xl text-fuchsia-600 transition group-open:rotate-45 dark:text-fuchsia-300">+</span>
            </summary>{" "}
            <p className="pb-4 text-[15px] leading-relaxed text-muted-foreground">{r}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
