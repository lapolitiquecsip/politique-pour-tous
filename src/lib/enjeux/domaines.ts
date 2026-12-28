/**
 * Les sujets de la rubrique « Enjeux » (28/12/2026) : pour chacun, ses chiffres officiels (codes de la table
 * `indicators`, remplie par scripts/update-indicators.ts), les affirmations du quiz qui s'y rattachent (positions des
 * candidats, sourcées), et les mots qui y rangent lois et propositions. AUCUN chiffre n'est écrit ici, sauf les
 * objectifs officiels, lus à la source le 28/12/2026.
 */
import type { LegislativeCategory } from "@/lib/legislative";

export type Domaine = {
  slug: string; nom: string; groupe: string; icone: string;
  /** Une phrase : ce qu'on vient vérifier ici. */
  accroche: string;
  /** Tous les chiffres, les trois premiers en grand. */
  codes: string[];
  /** Numéros des affirmations du quiz. */
  questions: number[];
  lois: { categories: LegislativeCategory[]; mots: RegExp };
  propositions: RegExp;
};

export const GROUPES = ["Votre quotidien", "L'argent et l'économie", "Vivre ensemble", "La planète", "La France, ses territoires et le monde"] as const;

export const DOMAINES: Domaine[] = [
  { slug: "pouvoir-achat", nom: "Pouvoir d'achat", groupe: GROUPES[0], icone: "wallet", accroche: "Salaires, prix, pauvreté : ce qui a vraiment changé pour les ménages.",
    codes: ["eco_inflation", "pa_smic", "pa_pauvrete", "pa_niveau", "pa_smic_moyen", "pa_alimentation", "ene_prix_elec", "pa_inegalites", "pa_privation"],
    questions: [1, 5, 3, 4, 2, 6, 7, 8], lois: { categories: ["economy_finance", "social_labour"], mots: /pouvoir d.achat|salaire|prix|consommat|titre.restaurant|prime|SMIC|inflation|vie ch[eè]re/i },
    propositions: /pouvoir d.achat|salaire|smic|vie ch[eè]re|inflation|pauvret/i },
  { slug: "sante", nom: "Santé", groupe: GROUPES[0], icone: "heart", accroche: "Médecins, hôpital, remboursements : où en est notre système de soins.",
    codes: ["san_renoncement", "sante_generalistes", "san_lits", "san_vie", "san_depense", "san_reste", "sante_medecins", "san_depense_pub", "san_mort_infantile"],
    questions: [34, 29, 28, 33, 31, 30, 32], lois: { categories: ["health"], mots: /./ }, propositions: /sant[ée]|h[oô]pita|m[ée]decin|soins?\b|m[ée]dicament|fin de vie/i },
  { slug: "retraites", nom: "Retraites", groupe: GROUPES[0], icone: "hourglass", accroche: "Âge de départ, coût, niveau de vie : les chiffres avant le débat.",
    codes: ["retr_age_depart", "retr_depenses", "retr_dependance", "retr_niveau_vie", "retr_emploi_seniors", "emp_carriere"],
    questions: [19, 20, 25], lois: { categories: ["social_labour"], mots: /retraite|pension|vieillesse|s[ée]nior/i }, propositions: /retraite|capitalisation|\bpensions?\b/i },
  { slug: "emploi", nom: "Travail et emploi", groupe: GROUPES[0], icone: "briefcase", accroche: "Chômage, temps de travail, jeunes : l'état réel du marché du travail.",
    codes: ["eco_chomage", "emp_taux", "emp_jeunes", "emp_longue", "emp_heures", "edu_neet", "emp_carriere"],
    questions: [24, 23, 21, 22, 6, 27, 26], lois: { categories: ["social_labour"], mots: /travail|emploi|salari|ch[oô]mage|apprenti|licenci|syndic|formation professionnelle/i }, propositions: /ch[oô]mage|\bemplois?\b|temps de travail|\bRSA\b|35 ?h|32 ?h|code du travail|apprentissage/i },
  { slug: "logement", nom: "Logement", groupe: GROUPES[0], icone: "home", accroche: "Prix, loyers, propriétaires : se loger en France, chiffres en main.",
    codes: ["log_surcharge", "log_prix", "log_proprietaires", "log_surpeuplement", "log_depense"],
    questions: [73, 74, 77, 76, 75], lois: { categories: ["territories_housing"], mots: /logement|loyer|locat|habitat|immobili|urbanis|copropri|h[ée]bergement/i }, propositions: /logement|loyer|locataire|HLM|propri[ée]taire|encadrement des loyers/i },
  { slug: "education", nom: "Éducation", groupe: GROUPES[0], icone: "graduation", accroche: "Classes, diplômes, décrochage : ce que donnent l'école et l'université.",
    codes: ["edu_taille_classe", "edu_decrochage", "edu_superieur", "edu_depense", "edu_neet", "edu_bac_taux", "edu_bacheliers", "edu_eleves_1d", "edu_eleves_college", "edu_eleves_lycee"],
    questions: [39, 36, 37, 38, 35, 40, 41], lois: { categories: ["education_culture"], mots: /[ée]col|[ée]l[eè]ve|enseign|universit|[ée]tudiant|[ée]ducat|scolaire|harc[eè]lement/i }, propositions: /[ée]ducation|[ée]cole|enseign|universit|professeur|[ée]l[eè]ve/i },
  { slug: "transports", nom: "Transports", groupe: GROUPES[0], icone: "train", accroche: "Voiture électrique, train, sécurité routière : comment on se déplace.",
    codes: ["tra_ve_neuves", "tra_train", "tra_tues", "cli_transport"],
    questions: [63, 65, 66], lois: { categories: ["territories_housing", "environment_agriculture", "economy_finance", "justice_security"], mots: /transport|mobilit|ferrovi|train|rout|a[ée]rien|autorout|v[ée]hicule|conduct/i }, propositions: /transport|mobilit|\btrains?\b|ferrovi|autoroute|automobil|v[ée]hicule/i },

  { slug: "finances-publiques", nom: "Impôts et dette", groupe: GROUPES[1], icone: "landmark", accroche: "Dette, déficit, impôts : combien la France dépense, et avec quel argent.",
    codes: ["eco_dette", "fin_deficit", "fin_prelevements", "fin_dette_md", "fin_interets", "eu_depense", "eu_prelevements", "fin_protection", "fin_cotisations", "fin_production", "eu_dette"],
    questions: [12, 18, 13, 9, 14, 10, 11, 17, 15, 16], lois: { categories: ["economy_finance"], mots: /imp[oô]t|fisc|budget|financ|taxe|dette|fraude|comptes/i }, propositions: /imp[oô]t|fiscal|dette|d[ée]ficit|budget|d[ée]penses? publi|\bISF\b|\bTVA\b/i },
  { slug: "industrie", nom: "Industrie et numérique", groupe: GROUPES[1], icone: "factory", accroche: "Usines, exportations, recherche, IA : ce que la France produit encore.",
    codes: ["ind_industrie", "ind_commerce", "ind_recherche", "eco_croissance", "fin_production", "ind_numerique", "ind_internet"],
    questions: [15, 16, 27, 26], lois: { categories: ["economy_finance"], mots: /industri|entrepris|num[ée]rique|intelligence artificielle|commerce|simplif|artisan|innovation/i }, propositions: /industri|entreprise|num[ée]rique|intelligence artificielle|r[ée]industrialis|recherche et d[ée]veloppement|\bPME\b/i },
  { slug: "agriculture", nom: "Agriculture", groupe: GROUPES[1], icone: "wheat", accroche: "Fermes, revenus, pesticides : la réalité des campagnes.",
    codes: ["agr_fermes", "agr_revenu", "agr_pesticides", "agr_bio", "cli_agri", "pa_alimentation"],
    questions: [70, 69, 72, 68, 71], lois: { categories: ["environment_agriculture"], mots: /agric|[ée]lev(?!és)|alimenta|p[eê]che|vitic|semence|for[eê]t|foncier/i }, propositions: /agric|paysan|[ée]levage|pesticide|mercosur|alimentaire/i },

  { slug: "securite", nom: "Sécurité", groupe: GROUPES[2], icone: "shield", accroche: "Homicides, violences, cambriolages : ce que la police enregistre, année par année.",
    codes: ["secu_homicides", "secu_coups", "secu_cambriolages", "secu_sexuelles", "secu_intrafamiliales", "secu_vols_violents", "secu_escroqueries", "secu_stupefiants", "secu_homicides_hab", "secu_policiers", "secu_depense"],
    questions: [48, 47, 42, 45, 49], lois: { categories: ["justice_security"], mots: /s[ée]curit|polic|gendarm|violenc|terroris|narcotrafic|stup[ée]fi|d[ée]linqu|vol\b|ordre public|sapeur/i }, propositions: /s[ée]curit[ée] (int|pub|du quot)|polic|gendarm|d[ée]linquan|narcotrafi|stup[ée]fiant|cannabis/i },
  { slug: "justice", nom: "Justice et prisons", groupe: GROUPES[2], icone: "scale", accroche: "Prisons, juges, peines : les moyens et les résultats.",
    codes: ["jus_occupation", "jus_detenus", "jus_juges", "jus_places", "secu_depense"],
    questions: [43, 46, 42, 44, 50], lois: { categories: ["justice_security"], mots: /justice|p[ée]nal|p[ée]nitent|prison|judiciaire|magistrat|peine|victime|proc[ée]dure|mineur/i }, propositions: /justice (?!social|fiscal|climat)|prison|p[ée]nal|magistrat|\bjuges?\b|peines? (planch|minim|altern)|perp[ée]tuit/i },
  { slug: "immigration", nom: "Immigration", groupe: GROUPES[2], icone: "globe", accroche: "Titres de séjour, asile, expulsions : les chiffres, sans commentaire.",
    codes: ["immi_immigres", "immi_titres", "immi_asile", "immi_entrees", "immi_etrangers", "immi_oqtf", "immi_retours", "immi_nes_etranger", "immi_origine_afrique", "immi_naturalises"],
    questions: [51, 57, 55, 58, 53, 52, 54, 56], lois: { categories: ["justice_security", "institutions", "other", "social_labour"], mots: /immigr|[ée]tranger|asile|s[ée]jour|nationalit|r[ée]tention administrative|fronti[eè]re|droit du sol/i }, propositions: /immigr|migrat|[ée]trangers?\b|\basile\b|droit du sol|regroupement familial|OQTF/i },
  { slug: "societe", nom: "Famille et égalité", groupe: GROUPES[2], icone: "users", accroche: "Naissances, égalité femmes-hommes, laïcité : la société qui change.",
    codes: ["soc_naissances", "soc_salaires", "soc_ages", "soc_fecondite", "secu_sexuelles", "ins_femmes"],
    questions: [95, 97, 96, 32, 7], lois: { categories: ["social_labour", "health", "justice_security", "institutions", "other"], mots: /famill|enfan|[ée]galit|femme|parent|handicap|la[ïi]c|discrimin|sexuel|naissance|fin de vie|aide [àa] mourir/i }, propositions: /famille|natalit|[ée]galit[ée] (entre|femmes|prof)|la[ïi]cit|handicap|discriminat|violences (sexistes|conjugales)|cr[eè]che/i },
  { slug: "institutions", nom: "Démocratie et institutions", groupe: GROUPES[2], icone: "vote", accroche: "Participation, Parlement, référendum : comment fonctionne notre démocratie.",
    codes: ["ins_abst_pres", "ins_abst_legi", "ins_femmes", "ins_abst_muni", "ins_corruption"],
    questions: [88, 89, 87, 93, 91, 90, 92, 94, 100], lois: { categories: ["institutions"], mots: /./ }, propositions: /r[ée]f[ée]rendum|institution|proportionnelle|constitution(?!nel)|VIe r[ée]publique|49\.3|vote blanc|parlementaire/i },
  { slug: "culture", nom: "Culture et médias", groupe: GROUPES[2], icone: "clapper", accroche: "Budget, emplois, audiovisuel public : la place de la culture.",
    codes: ["cul_depense", "cul_emploi"],
    questions: [98, 99], lois: { categories: ["education_culture"], mots: /cultur|audiovisuel|m[ée]dia|patrimoine|presse|cin[ée]ma|livre|sport|artist|restitution/i }, propositions: /cultur(?!e intensive)|audiovisuel|m[ée]dias?\b|patrimoine|spectacle|\bpresse\b/i },

  { slug: "climat", nom: "Climat et environnement", groupe: GROUPES[3], icone: "leaf", accroche: "Émissions de CO₂, déchets, objectifs : la France tient-elle ses engagements ?",
    codes: ["cli_ges", "cli_ges_hab", "cli_transport", "cli_agri", "cli_industrie", "cli_batiments", "env_recyclage", "ene_renouv_finale"],
    questions: [64, 63, 66, 65, 67], lois: { categories: ["environment_agriculture"], mots: /climat|environ|[ée]colog|d[ée]chet|pollu|eau|biodivers|artificialis|animal|PFAS|montagne|littoral/i }, propositions: /climat|[ée]cologi|biodiversit|pollution|d[ée]chets|carbone|environnement/i },
  { slug: "energie", nom: "Énergie", groupe: GROUPES[3], icone: "zap", accroche: "Nucléaire, éolien, factures : d'où vient notre énergie et à quel prix.",
    codes: ["ene_nucleaire", "ene_renouvelable", "ene_prix_elec", "ene_co2", "ene_fossile", "ene_renouv_finale", "ene_dependance", "ene_conso"],
    questions: [59, 60, 61, 62, 4], lois: { categories: ["environment_agriculture", "economy_finance"], mots: /[ée]nerg|nucl[ée]aire|[ée]lectri|gaz|[ée]olien|hydro|p[ée]trole|carburant/i }, propositions: /[ée]nerg|nucl[ée]aire|[ée]olien|[ée]lectricit|solaire|hydrog[eè]ne|\bEPR\b/i },

  { slug: "defense", nom: "Défense", groupe: GROUPES[4], icone: "plane", accroche: "Budget des armées, OTAN, Ukraine : ce que la France engage.",
    codes: ["def_depense", "def_montant"],
    questions: [83, 81, 80, 84, 82, 41], lois: { categories: ["defence_international"], mots: /d[ée]fens|militaire|arm[ée]e|programmation|anciens combattants|r[ée]serv|strat[ée]gi|armement/i }, propositions: /d[ée]fense (nat|eur|fran)|arm[ée]es?\b|militaire|\bOTAN\b|ukraine|dissuasion|service national/i },
  { slug: "union-europeenne", nom: "Europe et monde", groupe: GROUPES[4], icone: "star", accroche: "Contribution, comparaison avec nos voisins, aide au développement.",
    codes: ["eur_contribution", "eu_dette", "eu_chomage", "pa_niveau", "eur_aide", "ind_commerce"],
    questions: [78, 79, 85, 86, 18, 69], lois: { categories: ["defence_international"], mots: /accord|convention|union europ|europ[ée]en|coop[ée]ration|trait[ée]|international/i }, propositions: /union europ|\bUE\b|europ[ée]en|trait[ée]s?\b|diplomati|commission europ/i },
  { slug: "outre-mer", nom: "Outre-mer", groupe: GROUPES[4], icone: "palmtree", accroche: "Guadeloupe, Martinique, Guyane, La Réunion, Mayotte : les écarts avec l'Hexagone.",
    codes: ["om_chomage_mayotte", "om_chomage_guyane", "om_chomage_guadeloupe", "om_chomage_reunion", "om_chomage_martinique", "om_pib_mayotte", "om_pib_guyane", "om_pib_guadeloupe", "om_pib_reunion", "om_pib_martinique"],
    questions: [], lois: { categories: ["territories_housing", "institutions", "economy_finance", "social_labour", "health", "environment_agriculture", "justice_security", "education_culture", "defence_international", "other"], mots: /outre.mer|mayotte|guyan|guadeloup|martini|r[ée]union(?!s)\b|cal[ée]donie|polyn[ée]s|saint.martin|wallis/i }, propositions: /outre.mer|mayotte|guyane|guadeloupe|martinique|la r[ée]union|antilles|cal[ée]donie|polyn[ée]sie/i },
];
export const domaineDe = (slug: string) => DOMAINES.find((d) => d.slug === slug) ?? null;

/** Les chiffres officiels à avoir sous les yeux pour juger chaque affirmation. Absent : aucun chiffre ne la concerne directement. */
export const REPERES: Record<number, string[]> = {
  1: ["pa_smic", "pa_smic_moyen"], 2: ["fin_cotisations"], 3: ["pa_alimentation", "eco_inflation"], 4: ["ene_prix_elec"], 5: ["eco_inflation"], 6: ["emp_heures"], 7: ["soc_fecondite", "pa_pauvrete"], 8: ["pa_inegalites"],
  9: ["pa_inegalites", "fin_prelevements"], 10: ["fin_prelevements"], 11: ["pa_inegalites"], 12: ["eu_depense", "fin_deficit"], 13: ["eu_depense"], 14: ["pa_inegalites"], 15: ["fin_production", "ind_industrie"], 16: ["fin_prelevements"], 18: ["fin_deficit", "eco_dette"],
  19: ["retr_age_depart", "retr_depenses"], 20: ["retr_age_depart", "retr_dependance"], 21: ["emp_heures", "emp_taux"], 22: ["emp_heures"], 23: ["emp_longue", "pa_pauvrete"], 24: ["eco_chomage", "emp_longue"], 25: ["retr_depenses", "retr_niveau_vie"], 27: ["eco_chomage", "emp_taux"],
  28: ["san_reste", "san_depense"], 29: ["sante_generalistes", "san_renoncement"], 31: ["san_reste", "san_renoncement"], 33: ["san_reste"], 34: ["san_lits", "san_depense_pub"],
  36: ["edu_decrochage"], 37: ["edu_depense"], 38: ["edu_superieur"], 39: ["edu_taille_classe"],
  42: ["jus_occupation"], 43: ["jus_places", "jus_occupation"], 46: ["jus_occupation", "jus_detenus"], 47: ["secu_stupefiants"], 48: ["secu_policiers"], 50: ["secu_homicides"],
  51: ["immi_titres", "immi_immigres"], 54: ["immi_immigres"], 55: ["immi_titres"], 56: ["immi_etrangers"], 57: ["immi_oqtf", "immi_retours"], 58: ["immi_asile"],
  59: ["ene_nucleaire", "ene_co2"], 60: ["ene_nucleaire", "ene_co2"], 61: ["ene_renouvelable", "ene_renouv_finale"], 62: ["ene_renouvelable"], 63: ["tra_ve_neuves", "cli_transport"], 64: ["cli_ges", "cli_transport"], 65: ["tra_train"], 66: ["cli_transport", "tra_tues"], 67: ["cli_ges_hab", "env_recyclage"],
  68: ["agr_pesticides", "agr_bio"], 69: ["agr_revenu", "agr_fermes"], 70: ["agr_revenu", "agr_fermes"], 71: ["cli_agri"], 72: ["agr_fermes", "agr_pesticides"],
  73: ["log_surcharge", "log_prix"], 74: ["log_surpeuplement", "log_surcharge"], 75: ["log_surpeuplement"], 76: ["cli_batiments"], 77: ["log_proprietaires", "log_prix"],
  78: ["eur_contribution"], 80: ["def_depense"], 81: ["def_montant"], 83: ["def_depense", "def_montant"], 86: ["eur_contribution"],
  88: ["ins_abst_legi"], 90: ["ins_abst_pres", "ins_abst_legi"], 91: ["ins_abst_pres"], 98: ["cul_depense"], 100: ["ins_abst_pres"],
};

/** Objectifs officiels, lus à la source le 28/12/2026. `base` : l'objectif est une part de la valeur de cette année-là. */
export const OBJECTIFS: Record<string, { valeur: number; base?: string; texte: string; url: string }> = {
  cli_ges: { valeur: 0.5, base: "1990", texte: "Objectif de la stratégie bas-carbone : diviser par deux les émissions de 1990 d'ici 2030", url: "https://www.ecologie.gouv.fr/politiques-publiques/strategie-nationale-bas-carbone-snbc" },
  ene_renouv_finale: { valeur: 33, texte: "Objectif français : plus de 33 % en 2030", url: "https://www.ecologie.gouv.fr/politiques-publiques/energies-renouvelables" },
  fin_deficit: { valeur: -3, texte: "Règle européenne : pas plus de 3 % de déficit", url: "https://www.insee.fr/fr/metadonnees/definition/c1348" },
  eco_dette: { valeur: 60, texte: "Règle européenne : 60 % du PIB au plus", url: "https://www.insee.fr/fr/metadonnees/definition/c1348" },
  eu_dette: { valeur: 60, texte: "Règle européenne : 60 % du PIB au plus", url: "https://www.insee.fr/fr/metadonnees/definition/c1348" },
  edu_decrochage: { valeur: 8, texte: "Objectif de l'Union : moins de 8 % en 2030", url: "https://education.ec.europa.eu/about-eea/strategic-framework" },
  edu_superieur: { valeur: 47, texte: "Objectif de l'Union : au moins 47 % en 2030", url: "https://education.ec.europa.eu/about-eea/strategic-framework" },
  def_depense: { valeur: 3.5, texte: "Engagement OTAN : au moins 3,5 % en 2035, avec le mode de calcul de l'OTAN", url: "https://www.nato.int/en/about-us/official-texts-and-resources/official-texts/2025/06/25/the-hague-summit-declaration" },
  eur_aide: { valeur: 0.7, texte: "Objectif des Nations unies : 0,7 %", url: "https://sdgs.un.org/goals/goal17" },
};
