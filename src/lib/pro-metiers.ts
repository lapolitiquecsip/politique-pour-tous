/**
 * Pages Pro par métier (29/12/2026) : contenu, questions fréquentes et données structurées.
 * Écrites dans le HTML construit, donc lisibles par Google et par les moteurs génératifs.
 * Règle : chaque phrase décrit une fonction qui existe, limites comprises.
 */
import { PLANS } from "@/lib/constants";
import { ID_ORGANISATION, SITE } from "@/lib/geo";

const prix = PLANS.pro.monthly.toLocaleString("fr-FR", { minimumFractionDigits: 2 });
export type Question = [string, string];
export type Metier = {
  slug: string; court: string; titre: string; seo: string; description: string; intro: string;
  usages: { titre: string; texte: string; image?: string; alt?: string }[];
  limites: string[]; questions: Question[];
};

export const QUESTIONS_PRO: Question[] = [
  ["Que surveille LPCS Pro ?", "Les amendements de l'Assemblée nationale et du Sénat, les réunions de commission et leurs comptes rendus, les débats en séance de l'Assemblée, les questions des députés au Gouvernement, le Journal officiel, l'agenda des deux chambres, les nouveaux textes déposés et les décrets d'application."],
  ["Combien coûte une veille parlementaire avec LPCS Pro ?", `${prix} € par mois, sans engagement, ou ${PLANS.pro.annually} € par an. Le tarif est public et le même pour tous. À titre de repère, un outil spécialisé du marché affichait entre 380 et 450 € par mois et par utilisateur le 29 décembre 2026.`],
  ["Comment crée-t-on une veille ?", "En décrivant son sujet en une phrase, par exemple « le reste à charge en Ehpad ». L'outil propose les mots-clés, que l'on peut modifier, montre ce que la veille aurait trouvé ces 30 derniers jours, puis cherche chaque heure dans les sources officielles."],
  ["D'où viennent les informations ?", "Des publications officielles : données ouvertes de l'Assemblée nationale et du Sénat, Journal officiel et Légifrance, répertoire des représentants d'intérêts de la HATVP. Chaque alerte cite l'extrait exact et renvoie au document d'origine."],
  ["Reçoit-on trop d'e-mails ?", "Non : un seul e-mail le matin à 7 h regroupe tout, vos sujets en premier. Il ne part pas s'il n'y a rien de nouveau. On peut aussi choisir un envoi chaque dimanche, ou recevoir une veille dès qu'une information sort."],
  ["Peut-on interroger ces données depuis Claude ou ChatGPT ?", "Oui, avec un assistant qui accepte les connecteurs MCP. L'abonné crée sa clé dans son espace, puis son assistant peut chercher dans les débats, les votes, les amendements, les questions, le lobbying déclaré et les lois, avec les liens officiels."],
];

export const METIERS_PRO: Metier[] = [
  {
    slug: "affaires-publiques", court: "Affaires publiques", titre: "La veille parlementaire des affaires publiques",
    seo: "Veille parlementaire pour les affaires publiques",
    description: `Suivez un secteur dans les amendements, les commissions, les débats et le Journal officiel. Une alerte le matin, sourcée. ${prix} € par mois, sans engagement.`,
    intro: "Un amendement déposé le soir peut changer un secteur le lendemain. LPCS Pro surveille vos sujets chaque heure et vous dit chaque matin ce qui a bougé, qui le porte et où le lire.",
    usages: [
      { titre: "Décrivez votre secteur une fois", texte: "Une phrase suffit pour créer une veille. Elle cherche dans les amendements des deux chambres, les commissions, les débats, les questions et le Journal officiel, et cite l'extrait exact.", image: "/pro-apercu/veilles.jpg", alt: "Une veille créée à partir d'une phrase, avec ses mots-clés" },
      { titre: "Repérez qui pèse sur le sujet", texte: "Le classement des parlementaires les plus actifs : interventions, questions, amendements déposés et adoptés. Avec les cosignatures et les représentants d'intérêts déclarés à la HATVP.", image: "/pro-apercu/poids.jpg", alt: "Le classement des parlementaires actifs sur un sujet" },
      { titre: "Suivez le texte jusqu'au décret", texte: "Amendements classés par article, étapes de la navette, vote de chaque groupe, puis décrets d'application parus ou attendus, loi par loi." },
      { titre: "Rendez une note le jour même", texte: "« Tout sur un sujet » réunit les textes en vigueur, les montants et les débats en cours. La note s'exporte en Word ou en PDF, les tableaux en CSV." },
    ],
    limites: ["Pas de suivi en direct des réunions à huis clos : seules les sources publiques sont lues.", "Les débats en séance couvrent l'Assemblée nationale depuis 2024 ; pour le Sénat, les amendements, les votes et les commissions sont suivis.", "Pas de base de contacts ni de gestion de rendez-vous."],
    questions: [
      ["Comment suivre les amendements d'un secteur ?", "Créez une veille sur le secteur : les nouveaux amendements qui le citent, à l'Assemblée comme au Sénat, arrivent avec leur auteur, leur groupe, l'article visé et l'extrait qui vous concerne."],
      ["Peut-on savoir quels lobbys sont actifs sur un sujet ?", "Oui, à partir du répertoire public de la HATVP : organisations, objets déclarés de leurs actions et décideurs publics visés."],
    ],
  },
  {
    slug: "collaborateurs-parlementaires", court: "Collaborateurs parlementaires", titre: "L'outil de travail des collaborateurs parlementaires",
    seo: "Outil de veille pour collaborateur parlementaire",
    description: `Agenda, commissions, amendements, votes et décrets d'application réunis pour préparer une séance ou une note. ${prix} € par mois, sans engagement.`,
    intro: "Entre la commission du matin et la séance du soir, le temps manque pour tout lire. LPCS Pro réunit l'agenda, les comptes rendus, les amendements et les votes, déjà triés sur les sujets de votre élu.",
    usages: [
      { titre: "Commencez la journée informé", texte: "À 7 h, un e-mail : ce qui est à l'ordre du jour des deux chambres, ce qui a été dit en commission, ce que votre élu a voté et ce qui touche ses sujets.", image: "/pro-apercu/emails.jpg", alt: "Le choix des rubriques reçues par e-mail" },
      { titre: "Préparez une commission", texte: "Chaque réunion est résumée : positions, chiffres avancés, suites annoncées. Le compte rendu intégral reste à portée, orateur par orateur.", image: "/pro-apercu/commissions.jpg", alt: "L'analyse d'une réunion de commission" },
      { titre: "Travaillez un texte article par article", texte: "Tous les amendements d'un article côte à côte, leur auteur, leur groupe et leur sort, avec les votes en scrutin public." },
      { titre: "Vérifiez qu'une loi s'applique", texte: "Les décrets d'application attendus et parus, loi par loi : de quoi nourrir une question écrite." },
    ],
    limites: ["LPCS Pro ne remplace pas les outils internes de dépôt d'amendements des assemblées.", "Le vote de chaque élu n'existe que pour les scrutins publics : les votes à main levée ne sont pas nominatifs.", "Le service est indépendant de l'Assemblée nationale et du Sénat."],
    questions: [
      ["Peut-on suivre les votes d'un député ou d'un sénateur ?", "Oui. Suivez l'élu, et ses votes en scrutin public arrivent dans l'e-mail du matin, y compris sur les amendements si vous choisissez cette rubrique."],
      ["Comment suivre les décrets d'application d'une loi ?", "Une rubrique les liste loi par loi, à partir des données officielles et du Journal officiel : mesures prises, mesures attendues, et alerte à la parution."],
    ],
  },
  {
    slug: "journalistes", court: "Journalistes", titre: "La veille parlementaire des journalistes",
    seo: "Veille parlementaire pour journalistes",
    description: `Retrouvez une citation exacte en séance, un vote, un amendement ou un décret, avec le lien officiel. ${prix} € par mois, sans engagement.`,
    intro: "Une citation exacte, un vote vérifié, un décret passé inaperçu : LPCS Pro cherche dans les documents publics et vous donne toujours la source d'origine.",
    usages: [
      { titre: "Retrouvez qui a dit quoi", texte: "Recherche dans les comptes rendus de séance de l'Assemblée depuis 2024 : l'orateur, la date, le passage exact et le lien vers le document officiel.", image: "/pro-apercu/debats.jpg", alt: "Les prises de parole en séance sur un sujet" },
      { titre: "Posez votre question", texte: "L'Explorer répond à partir des débats, des votes, des questions et des amendements. Chaque phrase porte le numéro de sa source, et il dit quand il ne trouve pas.", image: "/pro-apercu/explorer.jpg", alt: "Une question posée à l'Explorer et sa réponse sourcée" },
      { titre: "Repérez le décret du jour", texte: "Le Journal officiel trié et expliqué chaque matin : les textes qui changent quelque chose, séparés des actes de routine." },
      { titre: "Suivez la campagne de 2027", texte: "Sondages, temps de parole, réseaux sociaux et programmes des candidats, présentés de la même façon pour tous." },
    ],
    limites: ["Les résumés sont rédigés avec l'aide d'une IA à partir des documents officiels : pour citer, ouvrez toujours le document officiel joint.", "La recherche dans les débats en séance couvre l'Assemblée nationale, pas encore le Sénat.", "Pas de dépêches ni d'articles de presse en texte intégral."],
    questions: [
      ["Comment retrouver une citation prononcée à l'Assemblée nationale ?", "Tapez les mots prononcés dans la recherche des débats : l'outil donne l'orateur, la date, le point de l'ordre du jour, le passage et le lien vers le compte rendu officiel."],
      ["Le site est-il partisan ?", "Non. La politique, c'est simple est indépendant et non partisan : les mêmes données et la même présentation pour tous les élus et tous les partis."],
    ],
  },
];
export const metierPro = (slug: string) => METIERS_PRO.find(m => m.slug === slug);

/** L'offre et les questions, pour les moteurs de recherche et les moteurs génératifs. */
export function donneesPro(url: string, nom: string, description: string, questions: Question[], image?: string) {
  return [
    {
      "@context": "https://schema.org", "@type": "SoftwareApplication", "@id": `${SITE}/pro/#logiciel`, name: "LPCS Pro", url: `${SITE}/pro/`, applicationCategory: "BusinessApplication", operatingSystem: "Web",
      description: "Veille parlementaire et réglementaire française : amendements, commissions, débats, votes, Journal officiel et décrets d'application, avec alertes par e-mail et liens officiels.",
      inLanguage: "fr-FR", publisher: { "@id": ID_ORGANISATION }, ...(image ? { screenshot: `${SITE}${image}` } : {}),
      audience: { "@type": "BusinessAudience", audienceType: "Affaires publiques, collaborateurs parlementaires, journalistes, associations" },
      offers: [
        { "@type": "Offer", name: "Pro, mensuel", price: String(PLANS.pro.monthly), priceCurrency: "EUR", url: `${SITE}/pro/`, availability: "https://schema.org/InStock" },
        { "@type": "Offer", name: "Pro, annuel", price: String(PLANS.pro.annually), priceCurrency: "EUR", url: `${SITE}/pro/`, availability: "https://schema.org/InStock" },
      ],
    },
    { "@context": "https://schema.org", "@type": "WebPage", "@id": `${url}#page`, url, name: nom, description, inLanguage: "fr-FR", about: { "@id": `${SITE}/pro/#logiciel` }, publisher: { "@id": ID_ORGANISATION } },
    { "@context": "https://schema.org", "@type": "FAQPage", "@id": `${url}#questions`, mainEntity: questions.map(([q, r]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: r } })) },
  ];
}
