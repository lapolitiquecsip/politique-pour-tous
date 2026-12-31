/**
 * Catalogue des chiffres Eurostat des pages « Enjeux » (/presidentielles-2027/enjeux/…).
 *
 * Tous sortent de l'API publique d'Eurostat, sans clé et sans IA. Chaque ligne fixe TOUTES les dimensions du jeu :
 * si Eurostat en ajoute une, la lecture refuse la série au lieu de prendre la première modalité venue.
 * `bornes` : intervalle où la valeur française est plausible ; en dehors, rien n'est écrit.
 */
export type SerieEnjeu = {
  code: string; theme: string; label: string;
  /** Ce que le chiffre mesure, en une phrase lisible sans connaissance préalable. */
  quoi: string;
  unit: string; dataset: string; filters: string;
  bornes: [number, number];
  better?: "up" | "down";
  facteur?: number; decimales?: number;
  /** Région française au lieu du pays (outre-mer). */
  geo?: string;
  /** Diviseur : série du même jeu, pour un taux (détenus / places). */
  sur?: string;
  /** Pas de comparaison européenne : unités ou périmètres non comparables entre pays. */
  sansUE?: boolean;
};

const depense = (code: string, theme: string, label: string, quoi: string, cofog: string, bornes: [number, number]): SerieEnjeu => ({
  code, theme, label, quoi, unit: "% du PIB", dataset: "gov_10a_exp", filters: `unit=PC_GDP&sector=S13&cofog99=${cofog}&na_item=TE`, bornes });
const ges = (code: string, label: string, quoi: string, crf: string, bornes: [number, number]): SerieEnjeu => ({
  code, theme: "climat", label, quoi, unit: "Mt CO₂e", dataset: "env_air_gge", filters: `unit=MIO_T&airpol=GHG&src_crf=${crf}`, bornes, better: "down", sansUE: true });
const region = (geo: string, nom: string, suffixe: string): SerieEnjeu[] => [
  { code: `om_chomage_${suffixe}`, theme: "outre-mer", label: `Chômage ${nom}`, quoi: "Part des actifs de 15 à 74 ans sans emploi et qui en cherchent un.", unit: "%",
    dataset: "lfst_r_lfu3rt", filters: "unit=PC&sex=T&age=Y15-74&isced11=TOTAL", geo, bornes: [3, 50], better: "down", sansUE: true },
  { code: `om_pib_${suffixe}`, theme: "outre-mer", label: `Richesse par habitant ${nom}`, quoi: "PIB par habitant en parité de pouvoir d'achat. 100 = moyenne de l'Union européenne.", unit: "pour 100 dans l'UE",
    dataset: "nama_10r_2gdp", filters: "unit=PPS_HAB_EU27_2020", geo, bornes: [15, 130], better: "up", decimales: 0, sansUE: true },
];

export const SERIES_ENJEUX: SerieEnjeu[] = [
  // Climat et environnement
  ges("cli_ges", "Émissions de gaz à effet de serre", "Tout ce que la France émet sur son sol en un an, hors forêts et sols, converti en CO₂.", "TOTX4_MEMO", [200, 600]),
  { code: "cli_ges_hab", theme: "climat", label: "Émissions par habitant", quoi: "Les émissions du territoire divisées par la population. Les produits importés ne sont pas comptés.", unit: "t CO₂e", dataset: "sdg_13_10", filters: "unit=T_HAB&src_crf=TOTX4_MEMO", bornes: [2, 12], better: "down" },
  ges("cli_transport", "Émissions des transports", "Voitures, camions, vols intérieurs, trains et bateaux. Les vols internationaux ne sont pas compris.", "CRF1A3", [60, 170]),
  ges("cli_agri", "Émissions de l'agriculture", "Élevage, engrais et sols agricoles. Les tracteurs sont comptés ailleurs.", "CRF3", [40, 100]),
  ges("cli_industrie", "Émissions de l'industrie (énergie brûlée)", "Combustibles brûlés dans les usines et sur les chantiers, sans les réactions chimiques.", "CRF1A2", [15, 100]),
  ges("cli_batiments", "Émissions des logements", "Chauffage, eau chaude et cuisson au gaz ou au fioul. L'électricité est comptée ailleurs.", "CRF1A4B", [15, 90]),
  { code: "env_recyclage", theme: "climat", label: "Déchets ménagers recyclés", quoi: "Part des déchets municipaux recyclés ou compostés.", unit: "%", dataset: "sdg_11_60", filters: "", bornes: [15, 80], better: "up" },
  // Énergie
  { code: "ene_renouv_finale", theme: "energie", label: "Énergies renouvelables, toutes énergies", quoi: "Part des renouvelables dans toute l'énergie consommée : électricité, chaleur et carburants.", unit: "% de la consommation", dataset: "nrg_ind_ren", filters: "unit=PC&nrg_bal=REN", bornes: [8, 60], better: "up" },
  { code: "ene_dependance", theme: "energie", label: "Énergie importée", quoi: "Part de l'énergie consommée qui vient de l'étranger. L'uranium n'est pas compté comme une importation.", unit: "%", dataset: "nrg_ind_id", filters: "unit=PC&siec=TOTAL", bornes: [20, 70], better: "down" },
  { code: "ene_conso", theme: "energie", label: "Consommation d'énergie", quoi: "Énergie consommée par les ménages, les entreprises et les transports, en millions de tonnes équivalent pétrole.", unit: "Mtep", dataset: "nrg_ind_eff", filters: "unit=MTOE&nrg_bal=FEC_EED", bornes: [80, 190], better: "down", sansUE: true },
  { code: "ene_prix_elec", theme: "energie", label: "Prix de l'électricité des ménages", quoi: "Prix moyen toutes taxes comprises, pour un foyer consommant 2 500 à 5 000 kWh par an.", unit: "€/kWh", dataset: "nrg_pc_204", filters: "currency=EUR&tax=I_TAX&nrg_cons=KWH2500-4999", bornes: [0.08, 0.6], better: "down", decimales: 3 },
  // Transports
  { code: "tra_ve_neuves", theme: "transports", label: "Voitures neuves électriques", quoi: "Part des voitures neuves immatriculées dans l'année qui sont 100 % électriques.", unit: "%", dataset: "road_eqr_zev", filters: "unit=PC&mot_nrg=ELC&vehicle=CAR", bornes: [0.1, 100], better: undefined },
  { code: "tra_train", theme: "transports", label: "Part du train dans les déplacements", quoi: "Part des kilomètres parcourus en train, face à la voiture et au car.", unit: "%", dataset: "tran_hv_psmod", filters: "unit=PC&vehicle=TRN", bornes: [5, 30] },
  { code: "tra_tues", theme: "transports", label: "Morts sur la route", quoi: "Personnes tuées dans un accident de la route, pour 100 000 habitants.", unit: "pour 100 000 hab.", dataset: "sdg_11_40", filters: "unit=RT&tra_infr=TOTAL", bornes: [2, 16], better: "down" },
  // Santé
  { code: "san_depense", theme: "sante", label: "Dépenses de santé", quoi: "Tout ce que le pays dépense pour se soigner, payé par la Sécurité sociale, les mutuelles et les ménages.", unit: "% du PIB", dataset: "hlth_sha11_hf", filters: "unit=PC_GDP&icha11_hf=TOT_HF", bornes: [7, 16] },
  { code: "san_reste", theme: "sante", label: "Reste à charge des ménages", quoi: "Part des dépenses de santé que les patients paient de leur poche, après Sécurité sociale et mutuelle.", unit: "%", dataset: "hlth_sha11_hf", filters: "unit=PC_CHE&icha11_hf=HF3", bornes: [4, 25], better: "down" },
  { code: "san_lits", theme: "sante", label: "Lits d'hôpital", quoi: "Lits d'hospitalisation complète, publics et privés.", unit: "pour 100 000 hab.", dataset: "hlth_rs_bds1", filters: "unit=P_HTHAB&facility=HBEDT&hlthcare=TOTAL", bornes: [250, 1100], better: "up", decimales: 0 },
  { code: "san_vie", theme: "sante", label: "Espérance de vie", quoi: "Âge moyen au décès d'un bébé né cette année, si la mortalité restait celle d'aujourd'hui.", unit: "ans", dataset: "demo_mlexpec", filters: "unit=YR&sex=T&age=Y_LT1", bornes: [75, 90], better: "up" },
  { code: "san_mort_infantile", theme: "sante", label: "Mortalité infantile", quoi: "Bébés décédés avant un an, pour 1 000 naissances.", unit: "pour 1 000 naissances", dataset: "demo_minfind", filters: "indic_de=INFMORRT", bornes: [2, 9], better: "down" },
  { code: "san_renoncement", theme: "sante", label: "Soins non obtenus", quoi: "Personnes de 16 ans et plus qui ont dû renoncer à une consultation : trop chère, trop loin ou trop d'attente.", unit: "%", dataset: "sdg_03_60", filters: "sex=T", bornes: [0.3, 15], better: "down" },
  depense("san_depense_pub", "sante", "Dépense publique de santé", "Ce que l'État et la Sécurité sociale consacrent à la santé.", "GF07", [5, 14]),
  // Éducation
  { code: "edu_decrochage", theme: "education", label: "Jeunes sortis sans diplôme", quoi: "Jeunes de 18 à 24 ans qui ont au plus le brevet et ne suivent plus de formation.", unit: "%", dataset: "edat_lfse_14", filters: "unit=PC&sex=T&wstatus=POP&age=Y18-24", bornes: [3, 25], better: "down" },
  { code: "edu_superieur", theme: "education", label: "Diplômés du supérieur", quoi: "Part des 25-34 ans qui ont un diplôme après le bac.", unit: "%", dataset: "edat_lfse_03", filters: "unit=PC&sex=T&age=Y25-34&isced11=ED5-8", bornes: [15, 75], better: "up" },
  { code: "edu_neet", theme: "education", label: "Jeunes ni en emploi, ni en formation", quoi: "Part des 15-29 ans qui ne travaillent pas et n'étudient pas.", unit: "%", dataset: "edat_lfse_20", filters: "unit=PC&sex=T&age=Y15-29&wstatus=NEMP&training=NO_FE_NO_NFE", bornes: [5, 25], better: "down" },
  depense("edu_depense", "education", "Dépense publique d'éducation", "Ce que l'État et les collectivités consacrent à l'enseignement, de la maternelle à l'université.", "GF09", [3, 8]),
  // Emploi
  { code: "emp_taux", theme: "emploi", label: "Personnes en emploi", quoi: "Part des 20-64 ans qui travaillent.", unit: "% des 20-64 ans", dataset: "lfsi_emp_a", filters: "unit=PC_POP&indic_em=EMP_LFS&sex=T&age=Y20-64", bornes: [60, 90], better: "up" },
  { code: "emp_jeunes", theme: "emploi", label: "Chômage des jeunes", quoi: "Part des actifs de 15 à 24 ans sans emploi. Les étudiants qui ne cherchent pas de travail ne sont pas comptés.", unit: "%", dataset: "une_rt_a", filters: "unit=PC_ACT&sex=T&age=Y15-24", bornes: [8, 35], better: "down" },
  { code: "emp_longue", theme: "emploi", label: "Chômage de longue durée", quoi: "Actifs sans emploi depuis au moins un an.", unit: "% des actifs", dataset: "une_ltu_a", filters: "unit=PC_ACT&sex=T&age=Y15-74&indic_em=LTU", bornes: [0.5, 8], better: "down" },
  { code: "emp_heures", theme: "emploi", label: "Temps de travail par semaine", quoi: "Heures réellement travaillées en moyenne par les 20-64 ans, temps partiels et indépendants compris.", unit: "heures", dataset: "lfsa_ewhun2", filters: "unit=HR&sex=T&worktime=TOTAL&age=Y20-64&wstatus=EMP&nace_r2=TOTAL", bornes: [30, 45] },
  { code: "emp_carriere", theme: "emploi", label: "Durée d'une vie active", quoi: "Nombre d'années qu'une personne de 15 ans passera au travail ou à en chercher.", unit: "ans", dataset: "lfsi_dwl_a", filters: "sex=T", bornes: [28, 48] },
  // Pouvoir d'achat
  { code: "pa_smic", theme: "pouvoir-achat", label: "SMIC brut mensuel", quoi: "Salaire minimum légal pour un temps plein, avant cotisations.", unit: "€", dataset: "earn_mw_cur", filters: "currency=EUR", bornes: [1000, 3500], better: undefined, decimales: 0, sansUE: true },
  { code: "pa_smic_moyen", theme: "pouvoir-achat", label: "SMIC face au salaire moyen", quoi: "Ce que représente le salaire minimum par rapport au salaire moyen.", unit: "% du salaire moyen", dataset: "earn_mw_avgr2", filters: "nace_r2=B-S&indic_se=MMW_MEAN_ME_PP", bornes: [35, 70], sansUE: true },
  { code: "pa_pauvrete", theme: "pouvoir-achat", label: "Taux de pauvreté", quoi: "Personnes dont le niveau de vie est inférieur à 60 % du niveau de vie médian.", unit: "%", dataset: "ilc_li02", filters: "unit=PC&sex=T&age=TOTAL&statinfo=MED_EI&rskpovth=B_60", bornes: [9, 25], better: "down" },
  { code: "pa_privation", theme: "pouvoir-achat", label: "Privation matérielle sévère", quoi: "Personnes qui ne peuvent pas se payer au moins 7 dépenses courantes sur 13 : chauffage, vacances, repas, imprévus…", unit: "%", dataset: "ilc_mdsd11", filters: "unit=PC&sex=T&age=TOTAL", bornes: [2, 20], better: "down" },
  { code: "pa_inegalites", theme: "pouvoir-achat", label: "Inégalités de revenus (indice de Gini)", quoi: "0 : tout le monde a le même revenu. 100 : une seule personne a tout. Après impôts et aides.", unit: "sur 100", dataset: "ilc_di12", filters: "statinfo=GINI_HND&age=TOTAL", bornes: [22, 42], better: "down" },
  { code: "pa_niveau", theme: "pouvoir-achat", label: "Richesse produite par habitant", quoi: "PIB par habitant une fois l'inflation retirée.", unit: "€ (prix de 2020)", dataset: "sdg_08_10", filters: "unit=CLV20_EUR_HAB&na_item=B1GQ", bornes: [28000, 50000], better: "up", decimales: 0 },
  { code: "pa_alimentation", theme: "pouvoir-achat", label: "Hausse des prix alimentaires", quoi: "Évolution moyenne sur l'année des prix de l'alimentation et des boissons sans alcool.", unit: "% sur un an", dataset: "prc_hicp_aind", filters: "unit=RCH_A_AVG&coicop=CP01", bornes: [-6, 20], better: "down" },
  // Impôts et finances publiques
  { code: "fin_deficit", theme: "finances-publiques", label: "Solde des comptes publics", quoi: "Recettes moins dépenses de l'État, des collectivités et de la Sécurité sociale. Un chiffre négatif est un déficit.", unit: "% du PIB", dataset: "gov_10dd_edpt1", filters: "unit=PC_GDP&sector=S13&na_item=B9", bornes: [-12, 3], better: "up" },
  { code: "fin_interets", theme: "finances-publiques", label: "Intérêts de la dette", quoi: "Ce que coûtent chaque année les intérêts versés aux prêteurs.", unit: "% du PIB", dataset: "gov_10dd_edpt1", filters: "unit=PC_GDP&sector=S13&na_item=D41PAY", bornes: [0.8, 6], better: "down" },
  { code: "fin_prelevements", theme: "finances-publiques", label: "Impôts et cotisations", quoi: "Total des impôts et des cotisations sociales prélevés dans l'année, institutions européennes comprises.", unit: "% du PIB", dataset: "gov_10a_taxag", filters: "unit=PC_GDP&sector=S13_S212&na_item=D2_D5_D91_D61_M_D995", bornes: [38, 52] },
  { code: "fin_cotisations", theme: "finances-publiques", label: "Dont cotisations sociales", quoi: "Cotisations payées par les salariés, les employeurs et les indépendants.", unit: "% du PIB", dataset: "gov_10a_taxag", filters: "unit=PC_GDP&sector=S13_S212&na_item=D61", bornes: [12, 25] },
  { code: "fin_production", theme: "finances-publiques", label: "Impôts de production", quoi: "Impôts que les entreprises paient même sans bénéfice : foncier, masse salariale, valeur ajoutée.", unit: "% du PIB", dataset: "gov_10a_taxag", filters: "unit=PC_GDP&sector=S13_S212&na_item=D29", bornes: [2, 7] },
  depense("fin_protection", "finances-publiques", "Dépense de protection sociale", "Retraites, chômage, famille, logement et minima sociaux. C'est le premier poste de dépense publique.", "GF10", [18, 32]),
  // Logement
  { code: "log_proprietaires", theme: "logement", label: "Propriétaires de leur logement", quoi: "Part de la population qui vit dans un logement dont le foyer est propriétaire, crédit en cours compris.", unit: "%", dataset: "ilc_lvho02", filters: "tenure=OWN&rskpovth=TOTAL&hhcomp=TOTAL&unit=PC", bornes: [45, 80] },
  { code: "log_surcharge", theme: "logement", label: "Budget logement trop lourd", quoi: "Personnes dont le logement prend plus de 40 % du revenu, une fois les aides déduites.", unit: "%", dataset: "ilc_lvho07a", filters: "sex=T&age=TOTAL&rskpovth=TOTAL&unit=PC", bornes: [2, 20], better: "down" },
  { code: "log_surpeuplement", theme: "logement", label: "Logements surpeuplés", quoi: "Personnes qui vivent dans un logement avec trop peu de pièces pour le foyer.", unit: "%", dataset: "ilc_lvho05a", filters: "sex=T&age=TOTAL&rskpovth=TOTAL&unit=PC", bornes: [4, 25], better: "down" },
  { code: "log_prix", theme: "logement", label: "Évolution des prix des logements", quoi: "Variation des prix d'achat sur un an, maisons et appartements, neufs et anciens.", unit: "% sur un an", dataset: "prc_hpi_a", filters: "purchase=TOTAL&unit=RCH_A_AVG", bornes: [-15, 20] },
  depense("log_depense", "logement", "Dépense publique de logement", "Logement, eau, éclairage public et aménagement. Les aides au logement versées aux ménages n'y sont pas.", "GF06", [0.4, 3]),
  // Agriculture
  { code: "agr_bio", theme: "agriculture", label: "Terres cultivées en bio", quoi: "Part des terres agricoles certifiées bio ou en cours de conversion.", unit: "% des terres", dataset: "org_cropar", filters: "unit=PC_UAA&agprdmet=TOTAL&crops=UAAXK0000", bornes: [2, 30] },
  { code: "agr_pesticides", theme: "agriculture", label: "Ventes de pesticides", quoi: "Quantité de substances actives vendues, y compris celles autorisées en bio comme le soufre et le cuivre.", unit: "tonnes", dataset: "aei_fm_salpest09", filters: "unit=KG&pesticid=TOTAL", bornes: [30000, 120000], better: "down", facteur: 0.001, decimales: 0, sansUE: true },
  { code: "agr_revenu", theme: "agriculture", label: "Revenu agricole par travailleur", quoi: "Revenu dégagé par personne travaillant dans une ferme, inflation retirée. 100 = niveau de 2020.", unit: "(2020 = 100)", dataset: "sdg_02_20", filters: "unit=CLV_I20", bornes: [50, 180], better: "up", decimales: 0, sansUE: true },
  { code: "agr_fermes", theme: "agriculture", label: "Exploitations agricoles", quoi: "Nombre de fermes, toutes tailles et tous statuts confondus.", unit: "fermes", dataset: "ef_m_farmleg", filters: "geo=FR&statinfo=TOTAL&leg_form=TOTAL&farmtype=TOTAL&so_eur=TOTAL&uaarea=TOTAL&unit=HLD", bornes: [200000, 900000], decimales: 0, sansUE: true },
  // Justice
  { code: "jus_detenus", theme: "justice", label: "Personnes en prison", quoi: "Personnes détenues, condamnées ou en attente de jugement.", unit: "détenus", dataset: "crim_pris_cap", filters: "indic_cr=PRIS_ACT_CAP&unit=NR", bornes: [50000, 110000], decimales: 0, sansUE: true },
  { code: "jus_places", theme: "justice", label: "Places de prison", quoi: "Capacité officielle des prisons.", unit: "places", dataset: "crim_pris_cap", filters: "indic_cr=PRIS_OFF_CAP&unit=NR", bornes: [45000, 100000], decimales: 0, sansUE: true },
  { code: "jus_occupation", theme: "justice", label: "Occupation des prisons", quoi: "Nombre de détenus pour 100 places. Au-dessus de 100, les prisons sont surpeuplées.", unit: "détenus pour 100 places", dataset: "crim_pris_cap", filters: "indic_cr=PRIS_ACT_CAP&unit=NR", sur: "indic_cr=PRIS_OFF_CAP&unit=NR", facteur: 100, bornes: [90, 180], better: "down", decimales: 0 },
  { code: "jus_juges", theme: "justice", label: "Juges professionnels", quoi: "Juges en poste, sans les procureurs ni les juges non professionnels.", unit: "pour 100 000 hab.", dataset: "crim_just_job", filters: "isco08=OC2612A&sex=T&unit=P_HTHAB", bornes: [6, 25] },
  // Sécurité
  { code: "secu_policiers", theme: "securite", label: "Policiers et gendarmes", quoi: "Effectifs de police et de gendarmerie, rapportés à la population.", unit: "pour 100 000 hab.", dataset: "crim_just_job", filters: "isco08=OC5412&sex=T&unit=P_HTHAB", bornes: [200, 500], decimales: 0 },
  { code: "secu_homicides_hab", theme: "securite", label: "Homicides rapportés à la population", quoi: "Homicides enregistrés par la police et la gendarmerie, pour 100 000 habitants.", unit: "pour 100 000 hab.", dataset: "crim_off_cat", filters: "iccs=ICCS0101&unit=P_HTHAB", bornes: [0.5, 4], better: "down", decimales: 2 },
  depense("secu_depense", "securite", "Dépense publique de sécurité et de justice", "Police, pompiers, tribunaux et prisons.", "GF03", [1, 4]),
  // Immigration
  { code: "immi_etrangers", theme: "immigration", label: "Étrangers vivant en France", quoi: "Habitants qui n'ont pas la nationalité française. Un immigré devenu français n'est pas compté.", unit: "personnes", dataset: "migr_pop1ctz", filters: "age=TOTAL&sex=T&unit=NR&citizen=FOR_STLS", bornes: [3e6, 1.2e7], decimales: 0, sansUE: true },
  { code: "immi_oqtf", theme: "immigration", label: "Ordres de quitter le territoire", quoi: "Étrangers hors Union européenne visés par une obligation de quitter le territoire dans l'année.", unit: "personnes", dataset: "migr_eiord", filters: "age=TOTAL&citizen=TOTAL&unit=PER&sex=T", bornes: [50000, 250000], decimales: 0, sansUE: true },
  { code: "immi_retours", theme: "immigration", label: "Départs effectifs après un ordre", quoi: "Étrangers visés par un ordre de quitter le territoire et repartis vers un pays hors de l'Union, de force ou non.", unit: "personnes", dataset: "migr_eirtn", filters: "age=TOTAL&citizen=TOTAL&c_dest=THRD&unit=PER&sex=T", bornes: [3000, 80000], decimales: 0, sansUE: true },
  // Défense
  depense("def_depense", "defense", "Dépense publique de défense", "Dépense totale de défense au sens des comptes nationaux. L'OTAN compte aussi les pensions et arrive à un chiffre plus élevé.", "GF02", [1, 6]),
  { code: "def_montant", theme: "defense", label: "Dépense de défense, en euros", quoi: "Montant total dépensé dans l'année, sans corriger l'inflation.", unit: "Md€", dataset: "gov_10a_exp", filters: "unit=MIO_EUR&sector=S13&cofog99=GF02&na_item=TE", bornes: [25, 200], facteur: 0.001, sansUE: true },
  // Europe
  { code: "eur_contribution", theme: "union-europeenne", label: "Contribution au budget de l'Union", quoi: "Versements de la France calculés sur sa TVA et sa richesse. Ce qu'elle reçoit en retour n'est pas déduit.", unit: "Md€", dataset: "gov_10a_main", filters: "unit=MIO_EUR&sector=S13&na_item=D76PAY", bornes: [8, 60], facteur: 0.001, sansUE: true },
  { code: "eur_aide", theme: "union-europeenne", label: "Aide aux pays en développement", quoi: "Aide publique au développement, rapportée au revenu national.", unit: "% du revenu national", dataset: "sdg_17_10", filters: "unit=PC_GNI&partner=ODA", bornes: [0.2, 1.2], decimales: 2 },
  // Industrie, recherche, numérique
  { code: "ind_industrie", theme: "industrie", label: "Poids de l'industrie", quoi: "Part de l'industrie manufacturière dans la richesse produite par toute l'économie.", unit: "% de la valeur ajoutée", dataset: "nama_10_a10", filters: "unit=PC_TOT&na_item=B1G&nace_r2=C", bornes: [6, 28] },
  { code: "ind_commerce", theme: "industrie", label: "Commerce extérieur de marchandises", quoi: "Exportations moins importations de biens. Un chiffre négatif veut dire que la France achète plus qu'elle ne vend.", unit: "% du PIB", dataset: "bop_gdp6_q", filters: "freq=A&bop_item=G&stk_flow=BAL&partner=WRL_REST&s_adj=NSA&unit=PC_GDP", bornes: [-9, 5], better: "up" },
  { code: "ind_recherche", theme: "industrie", label: "Dépenses de recherche", quoi: "Recherche et développement, dans les entreprises et dans le public.", unit: "% du PIB", dataset: "rd_e_gerdtot", filters: "unit=PC_GDP&sectperf=TOTAL", bornes: [1.5, 4], better: "up", decimales: 2 },
  { code: "ind_numerique", theme: "industrie", label: "Compétences numériques de base", quoi: "Part des 16-74 ans à l'aise avec les usages courants : chercher, écrire, communiquer, se protéger en ligne.", unit: "%", dataset: "isoc_sk_dskl_i21", filters: "ind_type=IND_TOTAL&indic_is=I_DSK2_BAB&unit=PC_IND", bornes: [40, 95], better: "up" },
  { code: "ind_internet", theme: "industrie", label: "Foyers connectés à internet", quoi: "Part des foyers qui ont un accès à internet chez eux.", unit: "%", dataset: "isoc_ci_in_h", filters: "unit=PC_HH&hhtyp=TOTAL", bornes: [70, 100], better: "up" },
  // Société
  { code: "soc_salaires", theme: "societe", label: "Écart de salaire femmes-hommes", quoi: "Différence de salaire horaire brut, sans tenir compte du métier ni du temps partiel.", unit: "%", dataset: "earn_gr_gpgr2", filters: "unit=PC&nace_r2=B-S_X_O", bornes: [3, 25], better: "down" },
  { code: "soc_naissances", theme: "societe", label: "Naissances", quoi: "Bébés nés dans l'année, outre-mer compris.", unit: "naissances", dataset: "demo_gind", filters: "indic_de=LBIRTH", bornes: [450000, 900000], decimales: 0, sansUE: true },
  { code: "soc_fecondite", theme: "societe", label: "Enfants par femme", quoi: "Nombre moyen d'enfants qu'aurait une femme au cours de sa vie avec les comportements actuels.", unit: "enfants", dataset: "demo_find", filters: "indic_de=TOTFERRT", bornes: [1.1, 2.4], decimales: 2 },
  { code: "soc_ages", theme: "societe", label: "Habitants de 65 ans et plus", quoi: "Part de la population qui a au moins 65 ans.", unit: "%", dataset: "demo_pjanind", filters: "indic_de=PC_Y65_MAX", bornes: [12, 32] },
  // Institutions
  { code: "ins_femmes", theme: "institutions", label: "Femmes au Parlement", quoi: "Part des sièges de l'Assemblée et du Sénat occupés par des femmes.", unit: "%", dataset: "sdg_05_50", filters: "org_inst=PARL_NAT", bornes: [10, 60] },
  { code: "ins_corruption", theme: "institutions", label: "Perception de la corruption", quoi: "Note de Transparency International, fondée sur l'avis d'experts et de chefs d'entreprise. 100 : aucune corruption perçue.", unit: "sur 100", dataset: "sdg_16_50", filters: "", bornes: [45, 95], better: "up", decimales: 0 },
  // Culture
  depense("cul_depense", "culture", "Dépense publique de culture et de sport", "Culture, sport, audiovisuel public et cultes.", "GF08", [0.6, 3]),
  { code: "cul_emploi", theme: "culture", label: "Emplois culturels", quoi: "Part des emplois liés à la culture : spectacle, édition, audiovisuel, patrimoine, design.", unit: "% des emplois", dataset: "cult_emp_sex", filters: "unit=PC_EMP&sex=T", bornes: [2, 9] },
  // Outre-mer
  ...region("FRY1", "en Guadeloupe", "guadeloupe"), ...region("FRY2", "en Martinique", "martinique"), ...region("FRY3", "en Guyane", "guyane"),
  ...region("FRY4", "à La Réunion", "reunion"), ...region("FRY5", "à Mayotte", "mayotte"),
];

const BASE = "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/";
const UE27 = ["AT","BE","BG","CY","CZ","DE","DK","EE","EL","ES","FI","FR","HR","HU","IE","IT","LT","LU","LV","MT","NL","PL","PT","RO","SE","SI","SK"];
type Point = { period: string; value: number };

/** « 2024 », « 1er semestre 2026 », « 3e trimestre 2026 ». */
export function periodeEurostat(p: string): string {
  const s = p.match(/^(\d{4})-S([12])$/); if (s) return `${s[2] === "1" ? "1er" : "2e"} semestre ${s[1]}`;
  const q = p.match(/^(\d{4})-Q([1-4])$/); if (q) return `${q[2] === "1" ? "1er" : `${q[2]}e`} trimestre ${q[1]}`;
  return p;
}

async function lire(dataset: string, filters: string) {
  let erreur = "";
  for (let essai = 0; essai < 3; essai++) {
    if (essai) await new Promise(r => setTimeout(r, 4000 * essai));
    try {
      const r = await fetch(`${BASE}${dataset}?format=JSON&lang=FR${filters ? `&${filters}` : ""}`, { signal: AbortSignal.timeout(45000) });
      if (!r.ok) { erreur = `Eurostat a répondu ${r.status}`; if (r.status === 400 || r.status === 404) break; continue; }
      const j: any = await r.json();
      const ids: string[] = j.id, tailles: number[] = j.size;
      const libres = ids.filter((d, i) => tailles[i] > 1 && d !== "geo" && d !== "time");
      if (libres.length) throw new Error(`dimension non fixée : ${libres.join(", ")}`);
      const pas = tailles.map((_, i) => tailles.slice(i + 1).reduce((a, b) => a * b, 1));
      const geo = j.dimension.geo.category.index, temps = j.dimension.time.category.index;
      const pg = pas[ids.indexOf("geo")], pt = pas[ids.indexOf("time")];
      const serie = (g: string): Point[] => g in geo
        ? Object.entries<number>(temps).sort((a, b) => a[1] - b[1]).map(([period, t]) => ({ period, value: j.value[geo[g] * pg + t * pt] })).filter(p => typeof p.value === "number")
        : [];
      return { serie, publie: String(j.updated ?? "").slice(0, 10) || null };
    } catch (e) { erreur = (e as Error).message; if (erreur.startsWith("dimension")) break; }
  }
  throw new Error(erreur || "lecture impossible");
}

async function collecter(s: SerieEnjeu) {
  const d = await lire(s.dataset, s.filters);
  const div = s.sur ? await lire(s.dataset, s.sur) : null;
  const n = s.decimales ?? 1, k = s.facteur ?? 1;
  const serie = (g: string) => {
    const b = div ? new Map(div.serie(g).map(p => [p.period, p.value])) : null;
    return d.serie(g).filter(p => !b || b.get(p.period)).map(p => ({ period: p.period, value: Number((p.value / (b ? b.get(p.period)! : 1) * k).toFixed(n)) }));
  };
  const fr = serie(s.geo ?? "FR").slice(-40);
  if (fr.length < 2) throw new Error("moins de deux points pour la France");
  const der = fr[fr.length - 1];
  if (der.value < s.bornes[0] || der.value > s.bornes[1]) throw new Error(`valeur ${der.value} hors de l'intervalle plausible ${s.bornes.join("–")}`);

  let ue: any = null;
  if (!s.sansUE) {
    // Classement à la dernière année où la France ET au moins 20 pays ont répondu.
    const pays = UE27.map(g => ({ g, m: new Map(serie(g).map(p => [p.period, p.value])) }));
    const per = [...fr].reverse().find(p => pays.filter(x => x.m.has(p.period)).length >= 20)?.period;
    const moy = serie("EU27_2020").slice(-40);
    const liste = per ? pays.filter(x => x.m.has(per)).map(x => ({ g: x.g, v: x.m.get(per)! })).sort((a, b) => b.v - a.v) : [];
    if (moy.length || liste.length) ue = {
      periode: per ?? moy[moy.length - 1]?.period, valeur: moy.find(p => p.period === (per ?? moy[moy.length - 1]?.period))?.value ?? null,
      histoire: moy, pays: liste, rang: liste.length ? 1 + liste.filter(p => p.v > liste.find(x => x.g === "FR")!.v).length : null, sur: liste.length || null,
    };
  }
  return {
    code: s.code, theme: s.theme, label: s.label, sub: null, quoi: s.quoi, value: der.value, unit: s.unit, period: der.period, period_label: periodeEurostat(der.period),
    history: fr, ue, source: "Eurostat", source_url: `https://ec.europa.eu/eurostat/databrowser/view/${s.dataset}/default/table?lang=fr`,
    series_id: s.dataset, provider: "eurostat", published_at: d.publie, better_when: s.better ?? null, updated_at: new Date().toISOString(),
  };
}

/** Quatre lectures à la fois : Eurostat bride au-delà. Une série refusée laisse en base sa dernière valeur juste. */
/**
 * Abstention au premier tour, en % des inscrits. Un scrutin passé ne change plus : ces séries sont écrites une fois,
 * et complétées à la main après chaque élection. Résultats du ministère de l'Intérieur, réunis par Wikipédia.
 */
const ABSTENTION: { code: string; label: string; points: [string, number][] }[] = [
  { code: "ins_abst_pres", label: "Abstention à la présidentielle", points: [["1965",15.25],["1969",22.41],["1974",15.77],["1981",18.91],["1988",18.62],["1995",21.62],["2002",28.4],["2007",16.23],["2012",20.52],["2017",22.23],["2022",26.31]] },
  { code: "ins_abst_legi", label: "Abstention aux législatives", points: [["2002",35.58],["2007",39.56],["2012",42.78],["2017",51.3],["2022",52.49],["2024",33.29]] },
  { code: "ins_abst_muni", label: "Abstention aux municipales", points: [["2014",36.45],["2020",55.25],["2026",42.9]] },
];
export const collectAbstention = (): any[] => ABSTENTION.map((a, i) => {
  const history = a.points.map(([period, v]) => ({ period, value: Number(v.toFixed(1)) })), der = history[history.length - 1];
  return { code: a.code, theme: "institutions", label: a.label, sub: null, quoi: "Électeurs inscrits qui ne sont pas allés voter au premier tour.", value: der.value, unit: "% des inscrits",
    period: der.period, period_label: der.period, history, ue: null, source: "Ministère de l'Intérieur, via Wikipédia", source_url: "https://fr.wikipedia.org/wiki/Abstention_%C3%A9lectorale_en_France",
    series_id: "abstention", provider: "interieur", published_at: null, better_when: "down", sort_order: 90 + i, updated_at: new Date().toISOString() };
});

/** Ce que mesurent les chiffres des autres collectes (INSEE, RTE, DREES, éducation, SSMSI). */
export const QUOI: Record<string, string> = {
  ene_nucleaire: "Part du nucléaire dans l'électricité produite en France.", ene_renouvelable: "Barrages, éoliennes, panneaux solaires et biomasse, dans l'électricité produite.",
  ene_fossile: "Gaz, charbon et fioul brûlés pour produire de l'électricité.", ene_co2: "CO₂ émis pour produire un kilowattheure d'électricité.",
  eco_croissance: "Évolution de la richesse produite d'un trimestre à l'autre, inflation retirée.", eco_inflation: "Hausse des prix à la consommation sur un an.",
  eco_chomage: "Part des actifs sans emploi, disponibles et qui en cherchent un.", eco_dette: "Tout ce que doivent l'État, les collectivités et la Sécurité sociale, rapporté à la richesse produite en un an.",
  fin_dette_md: "Montant total de la dette de l'État, des collectivités et de la Sécurité sociale.",
  edu_eleves_1d: "Élèves de maternelle et d'élémentaire.", edu_taille_classe: "Nombre moyen d'élèves dans une classe de maternelle ou d'élémentaire.", edu_eleves_college: "Élèves de la sixième à la troisième.",
  edu_eleves_lycee: "Élèves de seconde, première et terminale, hors lycée professionnel.", edu_bac_taux: "Part des candidats qui obtiennent le bac, toutes filières.", edu_bacheliers: "Nombre de candidats reçus au bac dans l'année.",
  eu_dette: "Dette publique en fin d'année, seule date comparable entre pays.", eu_depense: "Tout ce que dépensent l'État, les collectivités et la Sécurité sociale.",
  eu_prelevements: "Impôts, cotisations et autres recettes publiques.", eu_chomage: "Taux de chômage moyen sur l'année.",
  immi_immigres: "Personnes nées étrangères à l'étranger, y compris celles devenues françaises.", immi_nes_etranger: "Toutes les personnes nées hors de France, y compris les Français de naissance.",
  immi_entrees: "Immigrés arrivés dans l'année pour s'installer. Les départs ne sont pas déduits.", immi_origine_afrique: "Part des immigrés nés dans un pays d'Afrique.", immi_naturalises: "Part des immigrés qui ont acquis la nationalité française.",
  immi_titres: "Étrangers hors Union européenne qui reçoivent un titre pour la première fois : études, famille, travail, asile.", immi_asile: "Personnes qui demandent la protection de la France dans l'année.",
  retr_age_depart: "Âge auquel les retraités résidant en France partent en moyenne, régimes spéciaux compris.", retr_dependance: "Nombre de personnes de 65 ans et plus pour 100 personnes de 20 à 64 ans.",
  retr_emploi_seniors: "Part des 55-64 ans qui travaillent.", retr_depenses: "Pensions de retraite versées par les régimes publics.", retr_niveau_vie: "Revenu des 65 ans et plus comparé à celui des moins de 65 ans. 100 % : le même.",
  sante_medecins: "Médecins en activité, généralistes et spécialistes, remplaçants compris.", sante_generalistes: "Médecins généralistes en activité, en cabinet, à l'hôpital ou ailleurs.",
  secu_homicides: "Victimes d'homicide enregistrées par la police et la gendarmerie.", secu_intrafamiliales: "Victimes de violences physiques au sein de la famille ayant porté plainte ou signalées.",
  secu_cambriolages: "Cambriolages de logements enregistrés par la police et la gendarmerie.", secu_stupefiants: "Personnes mises en cause pour trafic. Le chiffre dépend aussi de l'activité de la police.",
  secu_sexuelles: "Victimes enregistrées par la police et la gendarmerie. La hausse vient aussi du fait que les victimes portent plus souvent plainte.",
  secu_coups: "Victimes de violences physiques hors de la famille.", secu_vols_violents: "Vols avec violence, sans arme.", secu_escroqueries: "Victimes d'escroquerie ou de fraude au paiement ayant porté plainte.",
};

export async function collectEnjeux(): Promise<any[]> {
  const out: any[] = [], file = SERIES_ENJEUX.map((s, i) => ({ s, i })), rates: string[] = [];
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let x = file.shift(); x; x = file.shift()) {
      try { out.push({ ...(await collecter(x.s)), sort_order: 100 + x.i }); }
      catch (e) { rates.push(x.s.code); console.log(`::warning::${x.s.code} (${x.s.dataset}) : ${(e as Error).message}`); }
    }
  }));
  console.log(`  ${out.length} série(s) lue(s) sur ${SERIES_ENJEUX.length}${rates.length ? ` — refusées : ${rates.join(", ")}` : ""}`);
  return out.sort((a, b) => a.sort_order - b.sort_order);
}
