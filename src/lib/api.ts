import type { FonctionElu } from "@/lib/data/institutionalRoles";
import { mediaBanni } from './medias-bannis';
import { supabase } from "./supabase";

/** Version des CGV acceptée au paiement (à changer à chaque modification des CGV). */
export const CGV_VERSION = '2026-11-19';
/** Accord d'achat donné sans compte, en attente d'être versé au compte que le paiement crée. */
const CLE_ACCORD_ATTENTE = 'lpcs.accord-achat-attente';
export type AbonnementEnCours = { id?: string; nom: string; montant: string; periode: string; fin: number; fin_texte: string; resilie?: boolean; essai_fin?: number; essai_fin_texte?: string; sans_carte?: boolean };
/** Un résultat de api.rechercherLois. */
export type LoiTrouvee = { id: string; titre: string; type: string | null; statut: string | null; date: string | null };

// Commissions permanentes qu'on peut suivre (intitulés tels que dans les comptes rendus).
const COMMISSIONS_SUIVIES: [string, string][] = [
  ["AN", "Commission des affaires culturelles et de l'éducation"], ["AN", "Commission des affaires économiques"],
  ["AN", "Commission des affaires étrangères"], ["AN", "Commission des affaires sociales"],
  ["AN", "Commission de la défense nationale et des forces armées"], ["AN", "Commission du développement durable et de l'aménagement du territoire"],
  ["AN", "Commission des finances, de l'économie générale et du contrôle budgétaire"], ["AN", "Commission des lois constitutionnelles, de la législation et de l'administration générale"],
  ["AN", "Commission des affaires européennes"],
  ["SENAT", "Commission des affaires économiques"], ["SENAT", "Commission des affaires étrangères, de la défense et des forces armées"],
  ["SENAT", "Commission des affaires sociales"], ["SENAT", "Commission de l'aménagement du territoire et du développement durable"],
  ["SENAT", "Commission de la culture, de l'éducation et de la communication"], ["SENAT", "Commission des finances"],
  ["SENAT", "Commission des lois"], ["SENAT", "Commission des affaires européennes"],
];
import type { LegislativeCategory, LegislativeDossierDetail, LegislativeListItem } from "./legislative";
import { parseInitiators, normalizeName, deputyPhotoSources } from "./initiators";

/**
 * API Client — FULL SUPABASE MIGRATION (SERVERLESS)
 * 🏛️ Direct connection to Supabase DB, bypassing the need for Railway/Express.
 */

/**
 * Finances locales réelles (OFGL) — commune ou département.
 * Sélectionne toujours le millésime le plus récent présent en base, pour que le site
 * suive automatiquement l'évolution des données (ex. passage 2024 → 2025).
 */
async function fetchLocalFinances(table: 'commune_finances' | 'department_finances', codeColumn: 'insee_code' | 'dep_code', code: string) {
  if (!code) return null;
  const { data, error } = await supabase
    .from(table)
    .select(table === 'department_finances'
      ? 'indicator, montant, euros_par_habitant, source_url, year, entity_note'
      : 'indicator, montant, euros_par_habitant, source_url, year')
    .eq(codeColumn, code)
    .order('year', { ascending: false });
  if (error || !data || data.length === 0) return null;
  const year = (data as any[])[0].year;
  const rows = (data as any[]).filter(r => r.year === year);
  const m: Record<string, number> = {};
  const eph: Record<string, number> = {};
  let source_url = '';
  let entity_note: string | null = null;
  for (const r of rows) {
    m[r.indicator] = Number(r.montant);
    eph[r.indicator] = r.euros_par_habitant != null ? Number(r.euros_par_habitant) : NaN;
    if (r.source_url) source_url = r.source_url;
    if (r.entity_note) entity_note = r.entity_note;
  }
  const get = (k: string) => (k in m ? m[k] : null);
  const getEph = (k: string) => (Number.isFinite(eph[k]) ? eph[k] : null);
  return {
    year,
    recettes: get('recettes_fonctionnement'), recettes_hab: getEph('recettes_fonctionnement'),
    depenses: get('depenses_fonctionnement'), depenses_hab: getEph('depenses_fonctionnement'),
    epargne: get('epargne_brute'), epargne_hab: getEph('epargne_brute'),
    investissement: get('depenses_investissement'), investissement_hab: getEph('depenses_investissement'),
    encours_dette: get('encours_dette'), encours_dette_hab: getEph('encours_dette'),
    // Action sociale — spécifique aux départements (absent pour les communes).
    rsa: get('allocations_rsa'), rsa_hab: getEph('allocations_rsa'),
    apa: get('allocations_apa'), apa_hab: getEph('allocations_apa'),
    pch: get('allocations_pch'), pch_hab: getEph('allocations_pch'),
    entity_note,
    source_url,
  };
}

// Recherche de lois plus TOLÉRANTE : le RPC ne cherche que dans le titre officiel long. On
// développe les sigles/surnoms courants vers les termes réellement présents dans les titres
// officiels (ex. « LPM » → « programmation militaire », « PLFSS » → « financement de la sécurité
// sociale »), pour que l'utilisateur retrouve la loi sans connaître son intitulé exact.
const SEARCH_SYNONYMS: Record<string, string> = {
  lpm: "programmation militaire",
  plf: "loi de finances",
  plfss: "financement de la sécurité sociale",
  lfss: "financement de la sécurité sociale",
  lfr: "finances rectificative",
  lom: "orientation des mobilités",
  egalim: "agriculture et alimentation",
  elan: "logement",
  ppl: "proposition de loi",
  pjl: "projet de loi",
  ia: "intelligence artificielle",
  pma: "procréation médicalement assistée",
  gpa: "gestation pour autrui",
  smic: "salaire minimum",
  rsa: "revenu de solidarité",
};
function expandLawSearch(q?: string | null): string | null {
  const raw = (q || "").trim();
  if (!raw) return null;
  return SEARCH_SYNONYMS[raw.toLowerCase()] || raw;
}

export type EluKind = "depute" | "senateur" | "eurodepute";
export type ChangementElu = { nature: "ajout" | "retrait" | "modification"; categorie: string | null; avant: string | null; apres: string | null; detecte_le: string };
const lecturesFonctions = new Map<string, Promise<{ fonctions: (FonctionElu & { source_url: string | null })[]; changements: ChangementElu[]; verifieLe: string | null }>>();

export type LoiApplication = {
  jorf_id: string; titre: string; publiee_le: string | null; commission: string | null; sans_echeancier?: boolean; application_directe?: boolean;
  nb_mesures: number; nb_appliquees: number; nb_attente: number; nb_retard: number; maj_le: string;
};
export type MesureApplication = {
  loi_jorf_id: string; ordre: number; articles: string | null; objet: string | null; observation: string | null; decret_id: string | null;
  echeance: string | null; eventuelle: boolean; etat: "applique" | "attente" | "sans_objet"; delai_jours: number | null;
};
export type FiltresApplication = { vue: "attente" | "retard" | "toutes"; depuis: string | null; commission: string; recherche: string; jorfId: string };
const filtrerApplication = (q: any, f: FiltresApplication) => {
  if (f.jorfId) return q.eq('jorf_id', f.jorfId);
  q = q.gt('nb_mesures', 0);
  if (f.vue === 'attente') q = q.gt('nb_attente', 0);
  if (f.vue === 'retard') q = q.gt('nb_retard', 0);
  if (f.depuis) q = q.gte('publiee_le', f.depuis);
  if (f.commission) q = q.eq('commission', f.commission);
  if (f.recherche) q = q.ilike('titre', `%${f.recherche}%`);
  return q;
};

/**
 * Fusionne dans `d` le dossier de l'autre chambre pour le même texte : étapes et scrutins des
 * deux chambres (sans doublon, dans l'ordre du temps), adresses officielles des deux, et le
 * statut de celui dont la dernière étape est la plus récente (le texte est chez lui).
 */
function fusionnerNavette(d: LegislativeDossierDetail, autre: LegislativeDossierDetail, autreMeta: { current_chamber?: string | null; status_code?: string | null } | null) {
  // Une même étape, nommée autrement par l'autre chambre (« Adoption en séance » / « Texte adopté ») :
  // même jour, même chambre, même nature (dépôt, adoption, transmission…) = une seule étape.
  const NATURES = ['depot', 'adopt', 'transmis', 'rapport', 'commission', 'promulg', 'rejet', 'cmp', 'saisine', 'decision'];
  const cle = (s: { step_label: string; chamber: string; occurred_at: string | null }) => {
    const l = s.step_label.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    return `${(s.occurred_at || '').slice(0, 10)}|${String(s.chamber || '').toUpperCase()}|${NATURES.find(n => l.includes(n)) ?? l}`;
  };
  const vus = new Set(d.steps.map(cle)); const ids = new Set(d.steps.map(s => s.official_id));
  // Les grandes phases sans date (« 1ère lecture ») restent celles du dossier ouvert, en tête comme avant.
  const ajouts = autre.steps.filter(s => s.occurred_at && !vus.has(cle(s)) && !ids.has(s.official_id));
  d.steps = [...d.steps.filter(s => !s.occurred_at), ...[...d.steps.filter(s => s.occurred_at), ...ajouts]
    .sort((a, b) => String(a.occurred_at).localeCompare(String(b.occurred_at)))];
  const scrutins = new Set((d.scrutins || []).map((s: any) => s.official_id));
  d.scrutins = [...(d.scrutins || []), ...(autre.scrutins || []).filter((s: any) => !scrutins.has(s.official_id))];
  d.dossier.source_urls = [...new Set([...(d.dossier.source_urls || []), ...(autre.dossier.source_urls || [])])];
  d.summary ??= autre.summary;
  d.premium_analysis ??= autre.premium_analysis;
  d.promulgation ??= autre.promulgation;
  const moi = Date.parse(d.dossier.latest_step_at || '') || 0, lui = Date.parse(autre.dossier.latest_step_at || '') || 0;
  if (lui > moi) {
    d.dossier.status_label = autre.dossier.status_label;
    d.dossier.latest_step_at = autre.dossier.latest_step_at;
    if (autreMeta?.current_chamber) d.dossier.current_chamber = autreMeta.current_chamber;
    if (autreMeta?.status_code) d.dossier.status_code = autreMeta.status_code;
  }
  d.dossier.updated_at = [d.dossier.updated_at, autre.dossier.updated_at].filter(Boolean).sort().pop() ?? null;
}

/**
 * Le fichier vidéo des réunions de commission (lu par le lecteur du site), colonnes ajoutées par
 * la migration 2026112401. Tant qu'elles manquent (code 42703), on lit sans : les boutons vidéo
 * retombent alors sur le lien officiel.
 */
let videoEnBase = true;
async function lireAvecVideo(requete: (video: string) => PromiseLike<{ data: any; error: any }>): Promise<{ data: any; error: any }> {
  if (videoEnBase) {
    const r = await requete(', video_mp4, video_debut');
    if (!r.error || r.error.code !== '42703') return r;
    videoEnBase = false;
  }
  return requete('');
}

export const api = {
  health: async () => ({ status: 'ok', source: 'supabase-direct' }),

  getVocabulary: async () => {
    const { data, error } = await supabase.from('vocabulary').select('*').order('term');
    if (error) { console.error(error); return []; }
    return data || [];
  },

  getDeputies: async () => {
    const { data, error } = await supabase.from('deputies').select('*').order('last_name');
    if (error) { console.error(error); return []; }
    // Exclut les élus qui ont quitté leur fonction (sitting=false) des listings actifs.
    return (data || []).filter((d: any) => d.sitting !== false);
  },

  getDeputyBySlug: async (slug: string) => {
    const { data, error } = await supabase.from('deputies').select('*').eq('slug', slug).single();
    if (error) { console.error(error); return null; }
    return data;
  },

  // Eurodéputés (députés européens français).
  getMeps: async (includeFormer = false) => {
    let query = supabase
      .from('meps')
      .select('id, full_name, first_name, last_name, slug, photo_url, national_party, ep_group, ep_group_code, country')
      .order('last_name');
    if (!includeFormer) query = query.eq('sitting', true);
    const { data, error } = await query;
    if (error) { console.error(error); return []; }
    return data || [];
  },
  getMepBySlug: async (slug: string) => {
    const { data, error } = await supabase.from('meps').select('*').eq('slug', slug).maybeSingle();
    if (error) { console.error(error); return null; }
    return data;
  },
  // Historique de votes d'un eurodéputé (votes principaux du Parlement européen).
  // Un vote précis d'un eurodéputé, pour l'ouvrir depuis une alerte même s'il ne
  // figure pas dans la première page de la liste.
  getMepVote: async (mepId: string, voteId: string) => {
    if (!mepId || !voteId) return null;
    const { data } = await supabase
      .from('mep_votes')
      .select('vote_id, title, reference, voted_at, position, result, url, is_main, category')
      .eq('mep_id', mepId).eq('vote_id', voteId).maybeSingle();
    return data;
  },
  getMepVotes: async (mepId: string, opts?: { limit?: number; offset?: number; onlyMain?: boolean; category?: string }) => {
    if (!mepId) return [];
    const limit = opts?.limit ?? 20;
    const offset = opts?.offset ?? 0;
    let q = supabase
      .from('mep_votes')
      .select('vote_id, title, reference, voted_at, position, result, url, is_main, category')
      .eq('mep_id', mepId);
    if (opts?.onlyMain) q = q.eq('is_main', true);
    if (opts?.category) q = q.eq('category', opts.category);
    const { data, error } = await q
      .order('voted_at', { ascending: false })
      .range(offset, offset + limit - 1);
    if (error || !data) return [];
    return data;
  },

  // Domaines de vote d'un eurodéputé + nombre de votes par domaine (pour les filtres).
  getMepVoteCategories: async (mepId: string, onlyMain = true) => {
    if (!mepId) return [] as { category: string; count: number }[];
    const counts = new Map<string, number>();
    for (let from = 0; ; from += 1000) {
      let q = supabase.from('mep_votes').select('category').eq('mep_id', mepId);
      if (onlyMain) q = q.eq('is_main', true);
      const { data, error } = await q.range(from, from + 999);
      if (error || !data) break;
      for (const r of data as any[]) { const c = r.category || 'Autres'; counts.set(c, (counts.get(c) || 0) + 1); }
      if (data.length < 1000) break;
    }
    return [...counts.entries()].map(([category, count]) => ({ category, count })).sort((a, b) => b.count - a.count);
  },

  // Taux d'activité de tous les élus d'une chambre, pour situer un élu par rapport aux autres
  // (classement de présence). mep = participation aux votes ; deputy/senator = participation.
  getActivityRates: async (kind: 'mep' | 'deputy' | 'senator') => {
    const table = kind === 'mep' ? 'meps' : kind === 'deputy' ? 'deputies' : 'senators';
    const col = kind === 'mep' ? 'attendance_rate' : 'participation_rate';
    const rows: { id: string; rate: number }[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await supabase.from(table).select(`id, ${col}`).not(col, 'is', null).neq('sitting', false).range(from, from + 999);
      if (error || !data) break;
      for (const r of data as any[]) rows.push({ id: String(r.id), rate: Number(r[col]) });
      if (data.length < 1000) break;
    }
    return rows;
  },

  // Nombre d'initiatives (auteur principal) de tous les élus d'une chambre, pour le classement.
  getInitiativeCounts: async (kind: 'deputy' | 'senator') => {
    const table = kind === 'deputy' ? 'deputies' : 'senators';
    const rows: { id: string; count: number }[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await supabase.from(table).select('id, initiative_primary_count').not('initiative_primary_count', 'is', null).neq('sitting', false).range(from, from + 999);
      if (error || !data) break;
      for (const r of data as any[]) rows.push({ id: String(r.id), count: Number(r.initiative_primary_count) });
      if (data.length < 1000) break;
    }
    return rows;
  },

  // Résultats de vote par groupe politique du Parlement européen (officiel, par scrutin).
  getVoteGroupResults: async (voteId: string) => {
    if (!voteId) return null;
    const { data } = await supabase.from('vote_group_results').select('groups').eq('vote_id', voteId).maybeSingle();
    return (data?.groups as any[]) || null;
  },

  // Explication pédagogique d'un vote (pré-générée par IA à partir des métadonnées officielles).
  getVoteExplanation: async (voteId: string) => {
    if (!voteId) return null;
    const { data } = await supabase
      .from('vote_explanations')
      .select('vote_id, title, title_fr, reference, subject, explanation, stakes')
      .eq('vote_id', voteId)
      .maybeSingle();
    return data;
  },

  // Présidents des conseils départementaux.
  getDepartmentPresidents: async () => {
    const { data, error } = await supabase.from('department_presidents').select('dep_code, dep_name, full_name, slug, photo_url, party').order('dep_name');
    if (error) { console.error(error); return []; }
    return data || [];
  },
  getDepartmentPresidentByDep: async (depCode: string) => {
    if (!depCode) return null;
    const { data } = await supabase.from('department_presidents').select('dep_code, full_name, slug, photo_url').eq('dep_code', depCode).maybeSingle();
    return data;
  },
  getDepartmentPresidentBySlug: async (slug: string) => {
    const { data } = await supabase.from('department_presidents').select('*').eq('slug', slug).maybeSingle();
    return data;
  },

  // Maires — fiche détaillée par commune (code INSEE) ou par slug.
  getMayorByInsee: async (insee: string) => {
    if (!insee) return null;
    const { data } = await supabase.from('mayors').select('*').eq('insee_code', insee).maybeSingle();
    return data;
  },
  getMayorBySlug: async (slug: string) => {
    if (!slug) return null;
    const { data } = await supabase.from('mayors').select('*').eq('slug', slug).maybeSingle();
    return data;
  },

  // Recherche de communes par nom (autocomplete « suivre ma commune »).
  searchCommunes: async (query: string) => {
    const q = (query || '').trim();
    if (q.length < 2) return [];
    const { data, error } = await supabase
      .from('mayors')
      .select('insee_code, commune_name, population')
      .ilike('commune_name', `${q}%`)
      .order('population', { ascending: false, nullsFirst: false })
      .limit(8);
    if (error) { console.warn('searchCommunes:', error.message); return []; }
    return (data || []) as { insee_code: string; commune_name: string; population: number | null }[];
  },

  getSenators: async () => {
    const { data, error } = await supabase.from('senators').select('*').order('last_name');
    if (error) { console.error(error); return []; }
    return (data || []).filter((s: any) => s.sitting !== false);
  },

  getSenatorBySlug: async (slug: string) => {
    const { data, error } = await supabase.from('senators').select('*').eq('slug', slug).single();
    if (error) { console.error(error); return null; }
    return data;
  },

  /**
   * Les pétitions les plus signées de l'Assemblée nationale.
   *
   * Colonnes choisies plutôt que `*` : la table en porte quinze, dont des
   * horodatages de collecte qui ne servent qu'au moteur d'ingestion. Cinquante
   * lignes complètes pèsent inutilement sur l'accueil, déjà lourd sur mobile.
   */
  getPetitions: async (limit = 50) => {
    const { data, error } = await supabase
      .from('petitions')
      .select('id, title, description, signatures, threshold, category, url, status, created_at')
      .eq('institution', 'AN')
      .order('signatures', { ascending: false })
      .limit(limit);
    if (error) { console.error(error); return []; }
    return data || [];
  },

  /** Les dernières déposées, dans l'ordre du dépôt. */
  getRecentPetitions: async (limit = 50) => {
    const { data, error } = await supabase
      .from('petitions')
      .select('id, title, description, signatures, threshold, category, url, status, created_at')
      .eq('institution', 'AN')
      .order('created_at', { ascending: false })
      .limit(limit);
    if (error) { console.error(error); return []; }
    return data || [];
  },

  getVotedLaws: async (limit = 20) => {
    const { data, error } = await supabase
      .from('scrutins')
      .select('*')
      .eq('type', 'LOI')
      .order('date_scrutin', { ascending: false })
      .limit(limit);
    if (error) { console.error(error); return []; }
    return data || [];
  },

  getScrutin: async (id: string) => {
    // maybeSingle : un identifiant orphelin (favori d'un ancien schéma) est un cas normal,
    // pas une erreur — .single() faisait remonter une exception à chaque fois.
    if (!id) return null;
    const { data, error } = await supabase.from('scrutins').select('*').eq('id', id).maybeSingle();
    if (error) { console.error(error); return null; }
    return data;
  },

  getCalendarEvents: async () => {
    // Dynamic range to ensure we get relevant events without hitting row limits
    const now = new Date();
    const oneWeekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    const twoMonthsAhead = new Date(now.getFullYear(), now.getMonth() + 2, 1).toISOString().split('T')[0];

    const { data, error } = await supabase
      .from('events')
      .select('*')
      .gte('date', oneWeekAgo)
      .lte('date', twoMonthsAhead)
      .order('date', { ascending: true })
      .limit(300);
    
    if (error) { console.error(error); return []; }
    return data || [];
  },

  /**
   * Les événements d'un seul jour (AAAA-MM-JJ). getCalendarEvents lit une fenêtre de
   * deux mois plafonnée à 300 lignes, triée par date : les journées chargées pouvaient
   * y être tronquées. L'accueil n'a besoin que d'aujourd'hui.
   */
  getEvenementsDuJour: async (jour: string) => {
    const { data, error } = await supabase.from('events').select('*').eq('date', jour).limit(200);
    if (error) { console.error(error); return []; }
    return data || [];
  },

  // Brique #4 — fil d'actualité par entité (ministère, département…). Renvoie [] si la table
  // n'existe pas encore ou est vide (composant masqué côté front).
  getEntityFeed: async (entityType: string, entityId: string, limit = 12) => {
    try {
      let q = supabase
        .from('entity_feed')
        .select('*')
        .eq('entity_type', entityType)
        .eq('entity_id', entityId);
      // Partis : seulement les articles lus et contrôlés (voir verification-article.ts côté backend).
      if (entityType === 'party') q = q.not('verifie_le', 'is', null);
      const { data, error } = await q
        .order('published_at', { ascending: false, nullsFirst: false })
        .order('created_at', { ascending: false })
        .limit(limit);
      if (error) { console.warn('API Warning (EntityFeed):', error.message); return []; }
      // Presse non lue : le résumé avait été écrit sur le seul titre. On montre le titre du journal.
      return (data || []).filter((r: any) => !mediaBanni(r.media, r.url, r.source_url)).map((r: any) => r.source_kind === 'google_news' && !r.verifie_le
        ? { ...r, title: r.titre_origine || r.title, summary: null }
        : r);
    } catch (e) {
      console.error('API Error (EntityFeed):', e);
      return [];
    }
  },

  getContent: async (limit = 10, institution?: string) => {
    try {
      let query = supabase.from('content').select('*').limit(limit).order('date_publication', { ascending: false }).order('created_at', { ascending: false });
      
      if (institution) {
        query = query.eq('institution', institution);
      }

      const { data, error } = await query;
      if (error) { 
        console.warn('API Warning (Content):', error.message); 
        return []; 
      }
      return (data || []).filter((r: any) => !mediaBanni(r.source_name, r.source_url));
    } catch (e) {
      console.error('API Error (Content):', e);
      return [];
    }
  },

  getPoliticians: async () => {
    const { data, error } = await supabase.from('politicians').select('*').order('last_name');
    if (error) { console.error(error); return []; }
    return data || [];
  },
  
  getTerritories: async (type?: 'region' | 'department') => {
    let query = supabase.from('territories').select('*').order('name');
    if (type) {
      query = query.eq('type', type);
    }
    const { data, error } = await query;
    if (error) {
      console.warn("Territories table not found or empty, falling back to local data.");
      return [];
    }
    return data || [];
  },

  getPolitician: async (id: string) => {
    const { data, error } = await supabase.from('politicians').select('*').eq('id', id).single();
    if (error) { console.error(error); return null; }
    return data;
  },

  getPoliticianPromises: async (id: string) => {
    const { data, error } = await supabase.rpc('public_promises', { p_politician: id, p_status: null, p_offset: 0, p_limit: 100 });
    if (error) { console.error(error); return []; }
    return (data || []).map((item: any) => ({
      id: item.id,
      citation: item.statement,
      status: item.assessment?.status,
      date_made: item.made_at,
      category: item.category,
      source_url: item.primary_source_url,
      actions: (item.evidence || []).map((evidence: any) => evidence.title),
      justification: item.assessment?.justification,
    }));
  },

  getTerritory: async (code: string) => {
    const { data, error } = await supabase.rpc('public_territory', { p_code: code });
    if (error) { console.error(error); return null; }
    return data;
  },

  getTerritoryIndicators: async (code: string, domain?: string) => {
    const { data, error } = await supabase.rpc('public_territory_indicators', { p_code: code, p_domain: domain || null });
    if (error) { console.error(error); return []; }
    return data || [];
  },

  getDataFreshness: async (domain?: string) => {
    const { data, error } = await supabase.rpc('public_data_freshness', { p_domain: domain || null });
    if (error) { console.error(error); return []; }
    return data || [];
  },

  getGovernment: async (date?: string) => {
    const { data, error } = await supabase.rpc('public_government', { p_date: date || new Date().toISOString().slice(0, 10) });
    if (error) { console.error(error); return null; }
    return data;
  },

  getStateBudget: async (year: number) => {
    const { data, error } = await supabase.rpc('public_state_budget', { p_year: year });
    if (error) { console.error(error); return null; }
    return data;
  },

  // Fiche détaillée d'un membre du gouvernement (bio Wikipédia + IA).
  getMinisterBySlug: async (slug: string) => {
    const { data, error } = await supabase.from('minister_profiles').select('*').eq('slug', slug).single();
    if (error) return null;
    return data;
  },
  getMinisters: async () => {
    const { data, error } = await supabase.from('minister_profiles').select('slug, full_name, normalized_name, photo_url');
    if (error || !data) return [];
    return data;
  },
  // Résout un nom de ministre vers sa fiche (slug), pour rendre le nom cliquable.
  findMinisterByName: async (fullName: string) => {
    if (!fullName) return null;
    const target = fullName.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    const { data } = await supabase.from('minister_profiles').select('slug, normalized_name, full_name');
    return (data || []).find((m: any) => m.normalized_name === target) ?? null;
  },
  // Répartition du budget par programme d'une mission (PLF 2026).
  getMinistryProgrammes: async (missionName: string) => {
    if (!missionName) return [];
    const { data, error } = await supabase
      .from('state_budget_programmes')
      .select('programme_name, programme_num, amount_2026')
      .eq('mission_name', missionName)
      .order('amount_2026', { ascending: false });
    if (error || !data) return [];
    return data;
  },

  // Finances réelles d'une commune (source OFGL, agrégée dans commune_finances).
  // Renvoie le millésime le plus récent disponible pour cette commune.
  getCommuneFinances: async (inseeCode: string) =>
    fetchLocalFinances('commune_finances', 'insee_code', inseeCode),

  // Finances réelles d'un département (source OFGL, agrégée dans department_finances).
  // Même forme que getCommuneFinances : millésime le plus récent disponible.
  // Le script de sync écrit déjà les lignes sur les codes utilisés par le site (67 et 68 pour
  // la Collectivité européenne d'Alsace ; 2A/2B, 972, 973 pour les collectivités uniques,
  // reprises de la base régions), chacune avec son entity_note. Aucune correspondance de code
  // n'est donc nécessaire ici.
  getDepartmentFinances: async (depCode: string) =>
    fetchLocalFinances('department_finances', 'dep_code', depCode),

  // Fiscalité locale d'une commune (REI) : taux votés + produits de la part communale.
  // Millésime le plus récent en base (le REI est publié plus tôt que les comptes OFGL).
  getCommuneFiscalite: async (inseeCode: string) => {
    if (!inseeCode) return null;
    const { data, error } = await supabase
      .from('commune_fiscalite')
      .select('indicator, valeur, source_url, year')
      .eq('insee_code', inseeCode)
      .order('year', { ascending: false });
    if (error || !data || data.length === 0) return null;
    const year = (data as any[])[0].year;
    const rows = (data as any[]).filter(r => r.year === year);
    const v: Record<string, number> = {};
    let source_url = '';
    for (const r of rows) { v[r.indicator] = Number(r.valeur); if (r.source_url) source_url = r.source_url; }
    const get = (k: string) => (k in v && Number.isFinite(v[k]) ? v[k] : null);
    return {
      year,
      taux_fb: get('taux_fb'), produit_fb: get('produit_fb'),
      taux_th: get('taux_th'), produit_th: get('produit_th'),
      taux_fnb: get('taux_fnb'), produit_fnb: get('produit_fnb'),
      source_url,
    };
  },

  // Publications de la présidence (elysee.fr) par type : conseil_ministres, discours,
  // deplacement, actualite. Tri antéchronologique.
  getElyseePublications: async (type: string, limit = 6) => {
    const { data, error } = await supabase
      .from('elysee_publications')
      .select('id, type, title, url, published_at, summary')
      .eq('type', type)
      .order('published_at', { ascending: false })
      .limit(limit);
    if (error || !data) return [];
    return data;
  },

  // Programme présidentiel et son avancement.
  // ATTENTION : `engagement`/`theme` sont des faits (programme officiel), mais
  // `status`/`justification` sont générés par IA (ai_generated) — le front doit le dire.
  getPresidentialProgram: async (year = 2022) => {
    const { data, error } = await supabase
      .from('presidential_program')
      .select('id, pacte, theme, engagement, source_url, status, justification, ai_generated, assessed_at, evidence, evidence_count, certitudes, arguments_pour, arguments_contre, confidence, verified')
      .eq('year', year);
    if (error || !data) return [];
    return data;
  },

  // Vrais votes d'un sénateur (scrutins solennels du Sénat).
  // Côté Sénat, le votant est identifié par son nom (pas d'id commun avec notre table),
  // d'où le rapprochement par nom insensible à la casse + filtre chambre = SENAT.
  // Votes du Sénat d'un·e sénateur·rice. Correspondance par MATRICULE officiel du Sénat
  // (voter_official_id) — fiable à 100 %, contrairement au nom. Repli sur le nom si besoin.
  // `type` (30/10/2026) : « lois » écarte côté serveur les scrutins sur des amendements (≈ 70 %
  // des votes, et l'essentiel du poids) ; « amendements » ne garde qu'eux, sans l'explication.
  getSenatorVotes: async (matricule: string | null, firstName?: string, lastName?: string, limit = 500, type: 'tout' | 'lois' | 'amendements' = 'tout') => {
    const AMDT = ["sur l'amendement%", 'sur l’amendement%', 'sur les amendements%', 'sur le sous-amendement%', 'sur les sous-amendements%'];
    const COLS = type === 'amendements'
      ? 'id, position, legislative_scrutins!inner(id, official_id, title, voted_at, chamber)'
      : 'id, position, legislative_scrutins!inner(id, official_id, title, explanation, voted_at, chamber)';
    let base = supabase
      .from('legislative_votes')
      .select(COLS)
      .eq('legislative_scrutins.chamber', 'SENAT')
      .limit(1000);
    if (type === 'lois') for (const m of AMDT) base = base.not('legislative_scrutins.title', 'ilike', m);
    if (type === 'amendements') base = base.ilike('legislative_scrutins.title', 'sur %amendement%');
    let data: any[] | null = null;
    if (matricule) {
      const res = await base.eq('voter_official_id', matricule);
      if (!res.error) data = res.data as any[];
    }
    // Le nom ne sert qu'à défaut de matricule : un sénateur qui n'a encore voté aucun scrutin (élu
    // en septembre) déclenchait sinon une recherche par nom sur 1,35 million de lignes, sans index.
    if (!matricule && (!data || data.length === 0) && (firstName || lastName)) {
      const name = `${firstName || ''} ${lastName || ''}`.trim();
      const res = await supabase
        .from('legislative_votes')
        .select('id, position, legislative_scrutins!inner(id, official_id, title, explanation, voted_at, chamber)')
        .ilike('voter_name', name)
        .eq('legislative_scrutins.chamber', 'SENAT')
        .limit(1000);
      if (!res.error) data = res.data as any[];
    }
    if (!data) return [];
    const STYLE: Record<string, { vote: string; color: string; bg: string }> = {
      for:        { vote: 'POUR',        color: 'text-emerald-700 dark:text-emerald-300', bg: 'bg-emerald-50 dark:bg-emerald-500/10' },
      against:    { vote: 'CONTRE',      color: 'text-red-700 dark:text-red-300',     bg: 'bg-red-50 dark:bg-red-500/10' },
      abstention: { vote: 'ABSTENTION',  color: 'text-slate-700 dark:text-slate-200',   bg: 'bg-slate-100 dark:bg-slate-500/10' },
      non_voting: { vote: "N'a pas voté", color: 'text-muted-foreground', bg: 'bg-slate-50 dark:bg-slate-500/10' },
    };
    return (data as any[])
      .map(r => {
        const sc = r.legislative_scrutins || {};
        const st = STYLE[String(r.position || '').toLowerCase()] || STYLE.abstention;
        const d = sc.voted_at ? new Date(sc.voted_at) : null;
        return {
          id: r.id,
          scrutin_id: sc.id || null,
          // L'alerte désigne le scrutin par son numéro officiel quand il existe.
          official_id: sc.official_id || null,
          title: sc.title || 'Scrutin',
          explanation: sc.explanation || null,
          _ts: d ? d.getTime() : 0,
          date: d ? d.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }) : '',
          ...st,
        };
      })
      .sort((a, b) => b._ts - a._ts)
      .slice(0, limit);
  },

  // Fil de notifications de l'utilisateur (votes de ses élus suivis).
  // Présidents de la République : liste (avatars/panneau) + fiche complète.
  getPresidents: async () => {
    const { data, error } = await supabase.from('presidents').select('slug, full_name, photo_url, term').order('sort_order');
    if (error) { console.error(error); return []; }
    return data ?? [];
  },
  getPresidentBySlug: async (slug: string) => {
    const { data, error } = await supabase.from('presidents').select('*').eq('slug', slug).maybeSingle();
    if (error) { console.error(error); return null; }
    return data;
  },

  // Auditions & travaux de commission (comptes rendus officiels) + résumé IA.

  /**
   * Indicateurs officiels de l'onglet « Enjeux », alimentés par le cron INSEE.
   * Renvoie une liste vide si la table n'existe pas encore : l'interface retombe
   * alors sur les chiffres écrits à la main, sans rien casser.
   */
  getIndicators: async () => {
    const { data, error } = await supabase
      .from('indicators')
      .select('code, theme, label, sub, value, unit, period, period_label, history, source, source_url, published_at, better_when, sort_order')
      .order('theme')
      .order('sort_order');
    if (error) return [];
    return data ?? [];
  },

  /**
   * Nom officiel de plusieurs territoires d'un coup, depuis notre propre base.
   *
   * Évite d'interroger geo.api.gouv.fr une fois par élément : en parallèle, ces
   * appels se font brider et certains dépassent le délai d'attente, si bien qu'une
   * commune enregistrée s'affichait « Commune 44114 » au lieu d'Orvault.
   */
  getTerritoryNames: async (codes: string[]) => {
    const uniques = [...new Set(codes.filter(Boolean))];
    if (!uniques.length) return new Map<string, string>();
    const { data, error } = await supabase
      .from('territories')
      .select('code, name')
      .in('code', uniques);
    if (error) return new Map<string, string>();
    return new Map((data ?? []).map((t: any) => [String(t.code), t.name as string]));
  },

  /* ════════ DÉBATS ET VOTES DES PRIMAIRES ════════ */

  /**
   * Les rendez-vous des primaires, du plus récent au plus ancien, annulés exclus.
   *
   * Renvoie une liste vide si la table n'existe pas encore : la rubrique disparaît
   * d'elle-même plutôt que de casser la page.
   */
  getPrimaryEvents: async (limit = 40) => {
    const { data, error } = await supabase
      .from('primary_events')
      .select('id, primaire, camp, type, titre, date_prevue, heure, diffuseur, participants, statut, video_id, video_url, video_title, resume, source_url')
      .neq('statut', 'annule')
      .order('date_prevue', { ascending: false })
      .limit(limit);
    if (error) return [];
    return data ?? [];
  },

  /**
   * Nom et photo de candidats donnés par leur identifiant d'URL, QUEL QUE SOIT leur statut :
   * les battus d'une primaire n'ont plus de fiche, mais restent nommés dans ses résultats
   * et dans la liste des participants à ses débats.
   */
  getCandidatesBySlugs: async (slugs: string[]) => {
    if (!slugs.length) return [];
    const { data, error } = await supabase
      .from('presidential_candidates')
      .select('slug, full_name, party, photo_url, status')
      .in('slug', slugs);
    if (error) return [];
    return data ?? [];
  },

  /* ════════ JOURNAL OFFICIEL DU JOUR (abonnement Pro) ════════ */

  /**
   * Les dernières éditions du Journal officiel, de la plus récente à la plus
   * ancienne, alimentées par le cron qui lit le flux OPENDATA de la DILA.
   *
   * SANS le sommaire : une édition compte une centaine de textes, et sept éditions
   * représenteraient quelques centaines de kilo-octets à hydrater sur la page
   * d'accueil, qui en souffre déjà sur mobile. Le sommaire du jour consulté est
   * demandé à part, par getJorfSections.
   *
   * Renvoie une liste vide si la table n'existe pas encore : la rubrique
   * disparaît alors d'elle-même au lieu de casser la page d'accueil.
   */
  getJorfEditions: async (limit = 7) => {
    const { data, error } = await supabase
      .from('jorf_editions')
      .select('date, num, title, eli_url, text_count, counts, digest, published_at')
      .order('date', { ascending: false })
      .limit(limit);
    if (error) return [];
    return data ?? [];
  },

  /** Sommaire complet d'une édition : rubriques, ministères et textes. */
  getJorfSections: async (date: string) => {
    const { data, error } = await supabase
      .from('jorf_editions')
      .select('sections')
      .eq('date', date)
      .maybeSingle();
    if (error || !data) return [];
    return (data.sections ?? []) as any[];
  },

  /**
   * Cherche un texte dans tout le Journal officiel conservé.
   *
   * La recherche porte sur la table plate jorf_texts, indexée en plein texte
   * français : l'intitulé pèse plus lourd que l'explication, et la racinisation
   * fait que « nomination » trouve aussi « nominations ».
   *
   * `websearch` est le mode d'analyse le plus proche de ce qu'un lecteur tape :
   * les mots sont combinés par ET, les guillemets forment une expression exacte
   * et un tiret exclut. Un mot mal orthographié ne ramène rien — c'est voulu :
   * mieux vaut zéro résultat qu'une liste au hasard.
   *
   * On retombe sur une correspondance simple quand la requête est trop courte
   * ou ne contient que des mots vides, cas où le plein texte ne rend rien.
   */
  searchJorf: async (
    q: string,
    opts: { nature?: string | null; depuis?: string | null; limit?: number } = {},
  ) => {
    const terme = q.trim();
    if (terme.length < 2) return [];
    const { nature, depuis, limit = 60 } = opts;

    const COLS = 'id, edition_date, rubrique, groupe, titre, nature, explication, source_explication';
    const base = () => {
      let r = supabase.from('jorf_texts').select(COLS);
      if (nature) r = r.eq('nature', nature);
      if (depuis) r = r.gte('edition_date', depuis);
      return r.order('edition_date', { ascending: false }).limit(limit);
    };

    const { data, error } = await base().textSearch('recherche', terme, {
      type: 'websearch', config: 'french',
    });
    if (!error && data?.length) return data;

    // Repli : l'utilisateur a tapé un fragment (« supp »), un numéro, ou la
    // migration n'est pas appliquée. `ilike` neutralise d'abord les jokers, un
    // « % » tapé au clavier ramenant sinon la table entière.
    const sansJoker = terme.replace(/[%_\\]/g, ' ').trim();
    if (!sansJoker) return [];
    const { data: repli } = await base().ilike('titre', `%${sansJoker}%`);
    return repli ?? [];
  },

  /** Natures présentes, pour proposer des filtres qui existent vraiment. */
  getJorfNatures: async () => {
    const { data, error } = await supabase.from('jorf_texts').select('nature').limit(5000);
    if (error) return [];
    const compte = new Map<string, number>();
    for (const r of data ?? []) {
      const n = (r as any).nature;
      if (n) compte.set(n, (compte.get(n) ?? 0) + 1);
    }
    return [...compte.entries()].sort((a, b) => b[1] - a[1]).map(([nature, count]) => ({ nature, count }));
  },

  /* ════════ SUIVI DES COMMISSIONS PARLEMENTAIRES (abonnement Pro) ════════ */

  /**
   * Réunions de commission d'une chambre, de la plus récente à la plus ancienne.
   *
   * `chamber` vaut 'AN' ou 'SENAT'. La colonne a été ajoutée par la migration
   * 2026091301 ; tant qu'elle n'est pas appliquée, on retombe sur une requête sans
   * filtre de chambre plutôt que de renvoyer une liste vide.
   */
  getCommissionMeetings: async (opts: {
    chamber?: 'AN' | 'SENAT';
    commission?: string | null;
    search?: string | null;
    limit?: number;
    offset?: number;
    /**
     * Charger l'analyse complète avec la liste.
     *
     * Elle pèse lourd : soixante-sept kilo-octets pour vingt-quatre réunions,
     * contre quatorze sans elle — presque cinq fois moins à transmettre, à
     * décoder et à hydrater. Sur une connexion déjà ouverte l'écart de latence
     * est mince — 318 ms contre 297 ms, médiane de sept mesures — et une
     * première mesure à froid qui donnait 1,3 s ne mesurait que la poignée de
     * main TLS. C'est donc le volume qui justifie le partage, et il se paie sur
     * les liaisons lentes. Comme l'analyse n'est lue qu'au dépliage d'une
     * réunion, les listes la laissent de côté et la demandent à la carte, par
     * getCommissionAnalysis.
     */
    withAnalysis?: boolean;
  } = {}) => {
    const { chamber, commission, search, limit = 20, offset = 0, withAnalysis = true } = opts;
    const COLS = withAnalysis
      ? 'ref, chamber, commission, title, meeting_date, cr_url, video_url, summary, analysis, speakers, topics'
      : 'ref, chamber, commission, title, meeting_date, cr_url, video_url, speakers, topics';

    // La syntaxe `or()` de PostgREST utilise la virgule comme séparateur et les
    // parenthèses comme groupes : un terme de recherche qui en contient casserait le
    // filtre. On neutralise ces caractères ainsi que les jokers de `ilike`.
    const safeSearch = search?.replace(/[,()*%\\]/g, " ").replace(/\s+/g, " ").trim();

    const build = (withChamber: boolean, video = '') => {
      let q = supabase.from('commission_reports').select((withChamber ? COLS : COLS.replace('chamber, ', '')) + video);
      if (withChamber && chamber) q = q.eq('chamber', chamber);
      if (commission) q = q.eq('commission', commission);
      // Recherche plein texte simple sur le titre ET le résumé (avantage Pro).
      if (safeSearch) q = q.or(`title.ilike.*${safeSearch}*,summary.ilike.*${safeSearch}*`);
      return q.order('meeting_date', { ascending: false }).range(offset, offset + limit - 1);
    };

    let res: any = await lireAvecVideo(v => build(true, v));
    if (res.error) res = await build(false); // migration non appliquée
    if (res.error) { console.error(res.error); return []; }
    return res.data ?? [];
  },

  /**
   * Analyse détaillée d'une réunion, chargée au moment où on la déplie.
   *
   * Renvoie aussi le résumé, qui sert de repli quand l'analyse structurée n'a pas
   * encore été produite.
   */
  /**
   * Les journées où des commissions ont siégé, de la plus récente à la plus ancienne.
   *
   * Deux colonnes seulement, et un plafond : à quarante octets la ligne, trois
   * cents réunions tiennent en douze kilo-octets et couvrent une trentaine de
   * jours de séance — la profondeur utile pour un suivi d'accueil. La liste
   * complète en pèse trente et un, ce qu'on ne fait pas payer à une rubrique
   * qu'on n'ouvrira pas forcément.
   *
   * Le regroupement se fait ici, faute de mieux : l'agrégation SQL est refusée
   * par PostgREST sur ce projet (« Use of aggregate functions is not allowed »).
   */
  getCommissionDays: async (limit = 300) => {
    const { data, error } = await supabase
      .from('commission_reports')
      .select('meeting_date, chamber')
      .order('meeting_date', { ascending: false })
      .limit(limit);
    if (error) return [];
    const par = new Map<string, { date: string; total: number; an: number; senat: number }>();
    for (const r of (data ?? []) as any[]) {
      const d = String(r.meeting_date ?? '').slice(0, 10);
      if (!d) continue;
      if (!par.has(d)) par.set(d, { date: d, total: 0, an: 0, senat: 0 });
      const j = par.get(d)!;
      j.total++;
      if (r.chamber === 'SENAT') j.senat++; else j.an++;
    }
    return [...par.values()].sort((a, b) => b.date.localeCompare(a.date));
  },

  /** Les réunions d'une journée, sans leur analyse — elle est lue au dépliage. */
  getCommissionsOfDay: async (date: string) => {
    const { data, error } = await lireAvecVideo(v => supabase
      .from('commission_reports')
      .select('ref, chamber, commission, title, meeting_date, cr_url, video_url, analyzed_at' + v)
      .eq('meeting_date', date)
      .order('commission', { ascending: true }));
    if (error) return [];
    return data ?? [];
  },

  /** Le compte rendu intégral d'une réunion (ou la transcription de sa vidéo), gardé sur le site. */
  getCommissionTranscript: async (ref: string) => {
    const { data, error } = await supabase
      .from('commission_transcripts')
      .select('texte, mots, source')
      .eq('ref', ref)
      .maybeSingle();
    if (error) return null;
    return data ?? null;
  },
  getCommissionAnalysis: async (ref: string) => {
    const { data, error } = await supabase
      .from('commission_reports')
      .select('analysis, summary')
      .eq('ref', ref)
      .maybeSingle();
    if (error || !data) return null;
    return data as { analysis: any; summary: string | null };
  },

  /**
   * Liste des commissions d'une chambre avec le nombre de réunions et la date de
   * la dernière. Sert de menu de navigation au suivi Pro.
   */
  getCommissionList: async (chamber: 'AN' | 'SENAT' = 'AN') => {
    const run = async (withChamber: boolean) => {
      let q = supabase.from('commission_reports').select(withChamber ? 'commission, meeting_date, chamber' : 'commission, meeting_date');
      if (withChamber) q = q.eq('chamber', chamber);
      return q.order('meeting_date', { ascending: false }).limit(2000);
    };

    let res: any = await run(true);
    if (res.error) res = await run(false);
    if (res.error || !res.data) return [];

    const byName = new Map<string, { name: string; count: number; last: string | null }>();
    for (const row of res.data as any[]) {
      const name = (row.commission || '').trim();
      if (!name) continue;
      const entry = byName.get(name) ?? { name, count: 0, last: null };
      entry.count += 1;
      // Les lignes arrivent déjà triées par date décroissante : la première vue est la plus récente.
      if (!entry.last) entry.last = row.meeting_date;
      byName.set(name, entry);
    }
    return [...byName.values()].sort((a, b) => b.count - a.count);
  },

  /* ════════ ONGLET « DYNAMIQUES » : SONDAGES, VEILLE PRESSE, TEMPS DE PAROLE ════════ */

  getSondages: async () => {
    const { data, error } = await supabase.from('sondages')
      .select('id, cle, tour, institut, date_debut, date_fin, echantillon, hypothese, resultats, source_url, notice_url, commanditaire')
      .order('date_fin', { ascending: false }).limit(2000);
    if (error) throw error;
    return (data || []) as import('./dynamiques').Sondage[];
  },
  getVeillePresse: async (jours: number) => {
    const { data: brut, error } = await supabase.rpc('veille_presse', { p_jours: jours });
    if (error) throw error;
    const data = brut ? { ...brut,
      par_media: (brut.par_media || []).filter((m: any) => !mediaBanni(m.media)),
      derniers: (brut.derniers || []).filter((m: any) => !mediaBanni(m.media, m.url)) } : brut;
    return data as {
      depuis: string | null; medias: number; articles: number;
      totaux: { slug: string; n: number; nb_medias: number; n_prec: number }[];
      par_jour: { slug: string; jour: string; n: number }[];
      par_media: { slug: string; media: string; n: number }[];
      derniers: { url: string; titre: string; media: string; publie_le: string; candidats: string[] }[];
    };
  },
  getArcomTempsParole: async () => {
    const { data, error } = await supabase.from('arcom_temps_parole').select('slug, mois, secondes, detail, maj_le').order('mois');
    if (error) throw error;
    return (data || []) as { slug: string; mois: string; secondes: number; detail: Record<string, number>; maj_le: string | null }[];
  },
  /** Passages des candidats dans les émissions mises en ligne par les chaînes (relevé horaire, 30 derniers jours). */
  getAntennePassages: async (jours = 30) => {
    const depuis = new Date(Date.now() - jours * 86400000).toISOString();
    const { data, error } = await supabase.from('antenne_passages')
      .select('video_id, slug, media, type_media, titre, url, publie_le, duree_s, format, secondes_attribuees, releve_le')
      .gte('publie_le', depuis).order('publie_le', { ascending: false }).limit(2000);
    if (error) throw error;
    return (data || []) as { video_id: string; slug: string; media: string; type_media: string; titre: string; url: string; publie_le: string; duree_s: number; format: 'entretien' | 'debat' | 'extrait'; secondes_attribuees: number; releve_le: string }[];
  },

  /* ════════ VEILLE RÉSEAUX SOCIAUX DES CANDIDATS (abonnement Pro) ════════ */

  /** Comptes suivis (officiels et de soutien) d'un candidat, ou de tous si omis. */
  getCandidateSocialAccounts: async (candidateId?: string) => {
    let q = supabase
      .from('candidate_social_accounts')
      .select('id, candidate_id, platform, handle, url, kind, label, external_id')
      .eq('active', true);
    if (candidateId) q = q.eq('candidate_id', candidateId);
    const { data, error } = await q;
    if (error || !data) return [];
    return data;
  },

  /**
   * Relevés quotidiens des comptes passés en argument, sur `days` jours.
   * Les tendances (7 j / 30 j) sont calculées côté interface à partir de ces séries :
   * aucune tendance n'est figée en base, donc aucune ne peut devenir fausse.
   */
  // Publications récentes des comptes suivis (vues, j'aime, commentaires, partages).
  getCandidateSocialPosts: async (accountIds: string[], days = 35) => {
    if (!accountIds.length) return [];
    const since = new Date(Date.now() - days * 864e5).toISOString();
    const { data, error } = await supabase
      .from('candidate_social_posts')
      .select('account_id, candidate_id, platform, post_id, url, texte, publie_le, vues, likes, commentaires, partages, est_video, releve_le')
      .in('account_id', accountIds)
      .gte('publie_le', since)
      .order('publie_le', { ascending: false })
      .limit(3000);
    if (error || !data) return [];
    return data;
  },

  getCandidateSocialSnapshots: async (accountIds: string[], days = 90) => {
    if (!accountIds.length) return [];
    const since = new Date(Date.now() - days * 864e5).toISOString().slice(0, 10);
    // Par pages, du plus récent au plus ancien : la base rend 1 000 lignes au plus par requête. Lue en
    // une fois et en ordre croissant, la liste s'arrêtait à des relevés vieux de plusieurs semaines.
    const lignes: any[] = [];
    for (let de = 0; ; de += 1000) {
      const { data, error } = await supabase
        .from('candidate_social_snapshots')
        .select('account_id, captured_on, followers, total_views, posts, period_views, period_posts, engagement, status, source')
        .in('account_id', accountIds)
        .gte('captured_on', since)
        .order('captured_on', { ascending: false })
        .order('account_id')
        .range(de, de + 999);
      if (error || !data) break;
      lignes.push(...data);
      if (data.length < 1000) break;
    }
    return lignes.reverse();
  },

  /**
   * Les auditions et tables rondes d'une chambre pour un mois donné (« 2026-10 »), des plus
   * récentes aux plus anciennes. Sans l'analyse détaillée, demandée au dépliage d'une carte.
   */
  getAuditionsDuMois: async (chamber: 'AN' | 'SENAT', mois: string) => {
    const [annee, numero] = mois.split('-').map(Number);
    const debut = `${mois}-01`;
    const suivant = numero === 12 ? `${annee + 1}-01-01` : `${annee}-${String(numero + 1).padStart(2, '0')}-01`;
    const { data, error } = await lireAvecVideo(v => supabase
      .from('commission_reports')
      .select('ref, chamber, commission, title, meeting_date, cr_url, video_url, summary, speakers, topics' + v)
      .eq('chamber', chamber)
      .gte('meeting_date', debut).lt('meeting_date', suivant)
      .or('title.ilike.%audition%,title.ilike.%table ronde%')
      .order('meeting_date', { ascending: false })
      .limit(200));
    if (error) { console.warn('API Warning (getAuditionsDuMois):', error.message); return []; }
    return data ?? [];
  },
  /** Le mois de la plus ancienne audition connue d'une chambre : borne de la flèche « précédent ». */
  getPremierMoisAuditions: async (chamber: 'AN' | 'SENAT') => {
    const { data } = await supabase
      .from('commission_reports').select('meeting_date').eq('chamber', chamber)
      .or('title.ilike.%audition%,title.ilike.%table ronde%')
      .order('meeting_date', { ascending: true }).limit(1);
    return data?.[0]?.meeting_date ? String(data[0].meeting_date).slice(0, 7) : null;
  },
  getCommissionReports: async (limit = 12) => {
    const { data, error } = await lireAvecVideo(v => supabase
      .from('commission_reports')
      .select('ref, chamber, commission, title, meeting_date, cr_url, video_url, summary' + v)
      .order('meeting_date', { ascending: false })
      .limit(limit));
    if (error) { console.error(error); return []; }
    return data ?? [];
  },

  getNotifications: async (userId: string, limit = 50) => {
    const base = 'id, type, title, detail, position, domain, url, importance, event_at, read, created_at, deputy_id, senator_id, scrutin_id';
    // Tri par DATE DU VOTE (event_at) décroissante — le vote le plus récent en haut, tous élus
    // confondus. created_at en second critère pour les rares notifs sans date d'événement.
    const ord = (q: any) => q.order('event_at', { ascending: false, nullsFirst: false }).order('created_at', { ascending: false });
    // `place` (lieu de l'actualité) vient de la migration 2026092901 du backend : sans
    // elle, on retombe sur la sélection précédente plutôt que de vider le fil.
    let res: any = await ord(supabase.from('user_notifications').select(`${base}, mep_id, place`).eq('user_id', userId)).limit(limit);
    if (res.error) res = await ord(supabase.from('user_notifications').select(`${base}, mep_id`).eq('user_id', userId)).limit(limit);
    if (res.error) { // colonne mep_id absente (migration non appliquée) → repli
      res = await ord(supabase.from('user_notifications').select(base).eq('user_id', userId)).limit(limit);
    }
    if (res.error) { console.error(res.error); return []; }
    const rows: any[] = res.data || [];

    // Une alerte de vote se lit d'abord par QUI a voté : on y joint l'élu (nom,
    // photo, parti) et l'adresse de sa fiche, ouverte directement sur le vote
    // expliqué. Trois petites requêtes par identifiants, plutôt qu'une jointure :
    // `mep_id` n'est pas une clé étrangère.
    const ids = (k: string) => [...new Set(rows.map(r => r[k]).filter(Boolean))];
    const depIds = ids('deputy_id'), senIds = ids('senator_id'), mepIds = ids('mep_id');
    const mepVotes = [...new Set(rows.filter(r => r.mep_id && r.scrutin_id).map(r => String(r.scrutin_id)))];
    const anVotes = [...new Set(rows.filter(r => r.deputy_id && r.scrutin_id).map(r => String(r.scrutin_id)))];
    const senVotes = [...new Set(rows.filter(r => r.senator_id && r.scrutin_id).map(r => String(r.scrutin_id)))];
    const vide = Promise.resolve({ data: [] as any[] });
    // Le résumé de chaque texte voté, pour que la carte dise de quoi il s'agit
    // après l'avoir nommé.
    const [resAN, resSenat] = await Promise.all([
      anVotes.length ? supabase.from('scrutins').select('id, summary').in('id', anVotes) : vide,
      senVotes.length ? supabase.from('legislative_scrutins').select('official_id, explanation').in('official_id', senVotes) : vide,
    ]);
    const RA = new Map<string, string>(((resAN as any).data || []).map((x: any) => [String(x.id), x.summary]));
    const RS = new Map<string, string>(((resSenat as any).data || []).map((x: any) => [String(x.official_id), x.explanation]));
    const premierePhrase = (t: unknown) => {
      const s = String(t ?? '').replace(/\s+/g, ' ').trim();
      const m = s.match(/^.{20,260}?[.!?](\s|$)/);
      return (m ? m[0] : s.slice(0, 220)).trim() || null;
    };
    const [deps, sens, meps, expl] = await Promise.all([
      depIds.length ? supabase.from('deputies').select('id, slug, first_name, last_name, photo_url, an_id, party, party_color').in('id', depIds) : vide,
      senIds.length ? supabase.from('senators').select('id, slug, first_name, last_name, photo_url, party, party_color').in('id', senIds) : vide,
      mepIds.length ? supabase.from('meps').select('id, slug, full_name, first_name, last_name, photo_url, ep_group_code, national_party').in('id', mepIds) : vide,
      // Les votes européens portent un intitulé officiel en anglais (« Objection
      // pursuant to Rule 115… ») : le résumé français de l'explication le remplace.
      mepVotes.length ? supabase.from('vote_explanations').select('vote_id, subject, title_fr').in('vote_id', mepVotes) : vide,
    ]);
    const parId = (r: any) => new Map(((r as any).data || []).map((x: any) => [String(x.id ?? x.vote_id), x]));
    const D = parId(deps), S = parId(sens), M = parId(meps), E = parId(expl);
    const avecVote = (chemin: string, slug: string | null, scrutin: unknown) =>
      slug ? `${chemin}/${slug}${scrutin ? `?vote=${encodeURIComponent(String(scrutin))}` : ''}` : null;

    for (const r of rows) {
      if (r.type !== 'vote') continue;
      const d: any = r.deputy_id && D.get(String(r.deputy_id));
      const s: any = r.senator_id && S.get(String(r.senator_id));
      const m: any = r.mep_id && M.get(String(r.mep_id));
      if (d) r.elu = {
        chambre: 'Assemblée nationale', nom: `${d.first_name} ${d.last_name}`.trim(), parti: d.party, couleur: d.party_color,
        photos: deputyPhotoSources(d.an_id, d.slug, d.photo_url), href: avecVote('/deputes', d.slug, r.scrutin_id),
      };
      else if (s) r.elu = {
        chambre: 'Sénat', nom: `${s.first_name} ${s.last_name}`.trim(), parti: s.party, couleur: s.party_color,
        photos: [s.photo_url].filter(Boolean), href: avecVote('/senateurs', s.slug, r.scrutin_id),
      };
      else if (m) r.elu = {
        chambre: 'Parlement européen', nom: m.full_name || `${m.first_name} ${m.last_name}`.trim(),
        parti: m.national_party || m.ep_group_code, couleur: null,
        photos: [m.photo_url].filter(Boolean), href: avecVote('/eurodeputes', m.slug, r.scrutin_id),
      };
      // Le NOM du texte voté, puis ce qu'il contient. Au Parlement européen,
      // l'intitulé officiel anglais cède la place à sa traduction.
      if (r.mep_id) {
        const fr: any = r.scrutin_id && E.get(String(r.scrutin_id));
        r.texte = fr?.title_fr || r.title;
        r.resume = fr?.subject || null;
      } else {
        r.texte = r.title;
        const res = r.deputy_id ? RA.get(String(r.scrutin_id)) : RS.get(String(r.scrutin_id));
        r.resume = res ? premierePhrase(res) : null;
      }
    }
    return rows;
  },
  getUnreadNotificationCount: async (userId: string) => {
    const { count, error } = await supabase
      .from('user_notifications')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .eq('read', false);
    if (error) return 0;
    return count || 0;
  },
  markNotificationsRead: async (userId: string, ids?: string[]) => {
    let q = supabase.from('user_notifications').update({ read: true }).eq('user_id', userId).eq('read', false);
    if (ids && ids.length) q = q.in('id', ids);
    const { error } = await q;
    if (error) throw new Error(error.message);
    return true;
  },
  // Efface définitivement les notifications lues de l'utilisateur (vide le fil des votes anciens).
  deleteReadNotifications: async (userId: string) => {
    const { error } = await supabase.from('user_notifications').delete().eq('user_id', userId).eq('read', true);
    if (error) throw new Error(error.message);
    return true;
  },

  // Préférences / profil du membre premium (base des notifications personnalisées).
  // Renvoie null si le profil n'est pas encore rempli (ou table non migrée).
  /* ════════ SUIVIS ÉLARGIS (Pro) : partis, ministères, candidats, commissions ════════ */
  getSuivis: async () => {
    const { data, error } = await supabase.from('user_suivis').select('id, kind, ref, label').order('cree_le');
    if (error) throw error;
    return (data || []) as { id: number; kind: string; ref: string; label: string }[];
  },
  ajouterSuivi: async (kind: string, ref: string, label: string) => {
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) throw new Error('Connexion requise');
    const { error } = await supabase.from('user_suivis').upsert({ user_id: u.user.id, kind, ref, label }, { onConflict: 'user_id,kind,ref', ignoreDuplicates: true });
    if (error) throw error;
  },
  /** Accord explicite pour suivre partis et candidats (opinion politique : RGPD, art. 9). */
  consentementSuivis: async (): Promise<string | null> => {
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) return null;
    const { data } = await supabase.from('user_preferences').select('consentement_suivis').eq('user_id', u.user.id).maybeSingle();
    return data?.consentement_suivis ?? null;
  },
  donnerConsentementSuivis: async () => {
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) throw new Error('Connexion requise');
    const { error } = await supabase.from('user_preferences').upsert({ user_id: u.user.id, consentement_suivis: new Date().toISOString(), updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
    if (error) throw error;
    // Trace datée de l'accord (RGPD art. 7.1 : pouvoir démontrer le consentement).
    await supabase.from('preuves_consentement').insert({ user_id: u.user.id, objet: 'suivis_politiques', version: '2026-10', details: { texte: 'Suivre un parti ou un candidat peut laisser deviner une opinion politique ; usage limité à l’envoi des informations qui les concernent.' } });
  },
  /** Accord donné juste avant le paiement : CGV acceptées + exécution immédiate demandée (C. conso. L221-25). */
  //  Sans compte (achat direct, le compte est créé par le paiement) : l'accord est gardé dans
  //  le navigateur, daté, puis versé au compte à la première connexion (verserAccordEnAttente).
  enregistrerAccordAchat: async (offre: string, periodicite: string) => {
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) {
      try { window.localStorage.setItem(CLE_ACCORD_ATTENTE, JSON.stringify({ offre, periodicite, version: CGV_VERSION, accepte_le: new Date().toISOString() })); }
      catch { /* navigation privée : l'achat n'est pas bloqué pour autant */ }
      return;
    }
    const { error } = await supabase.from('preuves_consentement').insert({
      user_id: u.user.id, objet: 'achat', version: CGV_VERSION,
      details: { offre, periodicite, cgv_acceptees: true, execution_immediate_demandee: true },
    });
    if (error) throw error;
  },
  /** L'accord donné sans compte, versé au compte créé par le paiement. Seulement s'il a moins
   *  de 48 h : au-delà, rien ne dit qu'il se rapporte à ce paiement. */
  verserAccordEnAttente: async () => {
    if (typeof window === 'undefined') return;
    let attente: { offre: string; periodicite: string; version: string; accepte_le: string } | null = null;
    try { attente = JSON.parse(window.localStorage.getItem(CLE_ACCORD_ATTENTE) || 'null'); } catch { return; }
    if (!attente) return;
    const oublier = () => { try { window.localStorage.removeItem(CLE_ACCORD_ATTENTE); } catch { /* rien */ } };
    if (!(Date.now() - new Date(attente.accepte_le).getTime() < 48 * 3600e3)) return oublier();
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) return;
    const { error } = await supabase.from('preuves_consentement').insert({
      user_id: u.user.id, objet: 'achat', version: attente.version,
      details: { offre: attente.offre, periodicite: attente.periodicite, cgv_acceptees: true, execution_immediate_demandee: true, accepte_le: attente.accepte_le, avant_creation_du_compte: true },
    });
    if (!error) oublier();
  },
  /** RGPD art. 15 et 20 : toutes les données du compte, en un fichier JSON. */
  exporterMesDonnees: async () => {
    const { data, error } = await supabase.rpc('exporter_mes_donnees');
    if (error) throw error;
    return data as Record<string, unknown>;
  },
  /** Efface toutes ses positions citoyennes sur les lois (retrait du consentement, RGPD art. 7.3). */
  effacerMesPositions: async () => {
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) throw new Error('Connexion requise');
    const { error } = await supabase.from('user_votes').delete().eq('user_id', u.user.id);
    if (error) throw error;
  },
  /** Versements automatiques du parrainage (Stripe Connect). */
  etatVersements: async () => {
    const { data, error } = await supabase.functions.invoke<{ relie: boolean; actif: boolean; a_completer?: boolean; en_verification?: boolean; error?: string }>('parrainage-versements', { body: { action: 'etat' } });
    if (error || !data || data.error) throw new Error(data?.error || 'indisponible');
    return data;
  },
  lienVersements: async (action: 'relier' | 'tableau') => {
    const { data, error } = await supabase.functions.invoke<{ url?: string; error?: string }>('parrainage-versements', { body: { action } });
    if (error || !data?.url) throw new Error(data?.error || 'indisponible');
    return data.url;
  },
  /** RGPD art. 17. Renvoie « abonnement_actif » s'il faut d'abord résilier. */
  supprimerMonCompte: async () => {
    const { data, error } = await supabase.rpc('supprimer_mon_compte');
    if (error) throw error;
    return data as 'supprime' | 'abonnement_actif';
  },
  etatAbonnement: async () => {
    const { data, error } = await supabase.functions.invoke<{ abonnements?: AbonnementEnCours[]; error?: string }>('abonnement', { body: { action: 'etat' } });
    if (error) throw error;
    return data?.abonnements ?? [];
  },
  resilierAbonnement: async () => {
    const { data, error } = await supabase.functions.invoke<{ ok?: boolean; resiliations?: AbonnementEnCours[]; error?: string }>('abonnement', { body: { action: 'resilier' } });
    if (error || !data?.ok) throw new Error(data?.error || 'La résiliation a échoué.');
    return data.resiliations ?? [];
  },
  retirerSuivi: async (kind: string, ref: string) => {
    const { error } = await supabase.from('user_suivis').delete().eq('kind', kind).eq('ref', ref);
    if (error) throw error;
  },
  /** Ce qu'on peut suivre, par type (libellé lisible + référence stockée). */
  /** Partis dont le vote est donné dans les e-mails (ceux qui ont un groupe à l'Assemblée), libellés comme les suivis. */
  getPartisSuivables: async (slugs: string[]) => {
    const { data } = await supabase.from('political_parties').select('slug, name, abbrev').in('slug', slugs);
    return (data || []).map((p: any) => ({ ref: p.slug as string, label: (p.abbrev && p.abbrev !== p.name ? `${p.name} (${p.abbrev})` : p.name) as string, sigle: (p.abbrev || p.name) as string }));
  },
  getOptionsSuivi: async () => {
    const slug = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[’']/g, ' ').replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    const [partis, ministeres, candidats, textesAmdt, groupesAmdt, loisApp] = await Promise.all([
      supabase.from('political_parties').select('slug, name, abbrev').order('name'),
      supabase.from('ministries').select('name').order('name'),
      supabase.from('presidential_candidates').select('id, full_name').eq('status', 'declared').order('full_name'),
      // Amendements (Pro) : les textes en discussion, et les groupes tels qu'écrits dans amendements_an.groupe.
      supabase.from('amendements_an_textes').select('texte_uid, texte_titre').order('dernier', { ascending: false }),
      supabase.from('deputies').select('party').eq('sitting', true),
      // Décrets d'application (Pro) : les lois qui attendent encore des mesures, les plus récentes d'abord.
      supabase.from('application_lois').select('jorf_id, titre').gt('nb_attente', 0).gte('publiee_le', '2024-07-18').order('publiee_le', { ascending: false }),
    ]);
    const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
    return {
      parti: (partis.data || []).map((p: any) => ({ ref: p.slug, label: p.abbrev && p.abbrev !== p.name ? `${p.name} (${p.abbrev})` : p.name })),
      ministere: (ministeres.data || []).map((m: any) => ({ ref: slug(m.name), label: cap(m.name) })),
      candidat: (candidats.data || []).map((c: any) => ({ ref: String(c.id), label: c.full_name })),
      commission: COMMISSIONS_SUIVIES.map(([ch, nom]) => ({ ref: `${ch}|${nom}`, label: `${nom} (${ch === 'AN' ? 'Assemblée' : 'Sénat'})` })),
      app_loi: ((loisApp as any).data || []).map((l: any) => ({ ref: l.jorf_id, label: l.titre })),
      amdt_texte: (textesAmdt.data || []).map((t: any) => ({ ref: t.texte_uid, label: t.texte_titre || t.texte_uid })),
      amdt_groupe: [...new Set((groupesAmdt.data || []).map((d: any) => d.party).filter(Boolean))].sort((a: any, b: any) => a.localeCompare(b, 'fr')).map((g: any) => ({ ref: g, label: g })),
    };
  },

  /**
   * Les textes analysés pour les alertes Pro (« un texte vous concerne ») sur les derniers
   * jours : sert au tutoriel d'accueil à montrer ce qu'un profil aurait reçu.
   */
  getTextesImpacts: async (jours = 14) => {
    const depuis = new Date(Date.now() - jours * 864e5).toISOString();
    const { data, error } = await supabase.from('textes_impacts')
      .select('id, source, titre, explication, extrait, importance, publics, secteurs, domaines, territoire, date_texte, url')
      .gte('date_texte', depuis.slice(0, 10)).order('date_texte', { ascending: false }).limit(400);
    if (error) return [];
    return data ?? [];
  },
  getUserPreferences: async (userId: string) => {
    const { data, error } = await supabase.from('user_preferences').select('*').eq('user_id', userId).maybeSingle();
    if (error) { console.warn('API Warning (getUserPreferences):', error.message); return null; }
    return data;
  },
  saveUserPreferences: async (userId: string, prefs: {
    age_range?: string | null; profession?: string | null; region?: string | null;
    department?: string | null; city?: string | null; postal_code?: string | null;
    interests?: string[]; notify_email?: boolean; email_min_importance?: number;
    recap_hebdo?: boolean; perimetre?: string; rythmes?: Record<string, string>;
    secteur?: string | null; logement?: string | null; enfants?: string | null; alertes_textes?: boolean; consentement_suivis?: string | null;
    abonnements_pro?: Record<string, string>;
  }) => {
    const { error } = await supabase.from('user_preferences').upsert(
      { user_id: userId, ...prefs, updated_at: new Date().toISOString() },
      { onConflict: 'user_id' },
    );
    if (error) throw new Error(error.message);
    return true;
  },

  // Fil vidéo de la présidence (chaîne YouTube officielle de l'Élysée).
  // Fil vidéo du Sénat — chaîne officielle Public Sénat.
  getSenatVideos: async (limit = 12) => {
    const { data, error } = await supabase
      .from('senat_videos')
      .select('video_id, title, published_at, url, thumbnail_url, description, resume_ia')
      .order('published_at', { ascending: false })
      .limit(limit);
    if (error || !data) return [];
    return data;
  },

  // Fil vidéo de l'Assemblée (séances, auditions) — chaîne officielle LCP · Assemblée nationale.
  getAnVideos: async (limit = 12) => {
    const { data, error } = await supabase
      .from('an_videos')
      .select('video_id, title, published_at, url, thumbnail_url, description, resume_ia')
      .order('published_at', { ascending: false })
      .limit(limit);
    if (error || !data) return [];
    return data;
  },

  getElyseeVideos: async (limit = 12) => {
    const { data, error } = await supabase
      .from('elysee_videos')
      .select('video_id, title, published_at, url, thumbnail_url, description, resume_ia')
      .order('published_at', { ascending: false })
      .limit(limit);
    if (error || !data) return [];
    return data;
  },

  // Propositions/idées d'un candidat (scrapées verbatim du site officiel de son mouvement).
  getCandidateProposals: async (candidateId: string) => {
    // Lu par tranches : Supabase s'arrête à 1 000 lignes par requête, et J.-L. Mélenchon en a
    // plus de 1 800 depuis « L'Avenir en commun » (1 069 mesures, novembre 2026).
    // Tranches lues EN PARALLÈLE (13/12/2026) : lues l'une après l'autre, les 3 000 lignes de
    // J.-L. Mélenchon (2,6 Mo) faisaient attendre la fiche plusieurs secondes sur téléphone.
    const tranche = (de: number) => supabase
      .from('candidate_proposals')
      .select('theme, subsection, text, source_url, explanation')
      .eq('candidate_id', candidateId)
      .order('sort_order', { ascending: true })
      .order('id', { ascending: true })
      .range(de, de + 999);
    const { count } = await supabase.from('candidate_proposals').select('id', { count: 'exact', head: true }).eq('candidate_id', candidateId);
    const n = Math.min(count ?? 1000, 20000);
    const lots = await Promise.all(Array.from({ length: Math.max(1, Math.ceil(n / 1000)) }, (_, i) => tranche(i * 1000)));
    return lots.flatMap(r => r.error || !r.data ? [] : r.data);
  },

  /** Sanctions du Conseil constitutionnel (juge électoral) rattachées à une fiche. */
  getSanctionsConstit: async (type: string, slug: string) => {
    const { data } = await supabase.from('sanctions_constit_elus')
      .select('sanctions_constit(numero, nature, date_dec, circonscription, sanction, motif, etiquette, url, civilite, prenom, nom)')
      .eq('entity_type', type).eq('entity_slug', slug);
    return ((data || []).map((r: any) => r.sanctions_constit).filter(Boolean) as any[])
      .sort((a, b) => String(b.date_dec).localeCompare(String(a.date_dec)));
  },
  /** D'où vient le programme d'un candidat (présentation vidéo officielle, PDF…). */
  getSourcesProgramme: async (candidateId: string) => {
    const { data } = await supabase.from('programmes_sources').select('source_url, titre, traite_le')
      .eq('candidate_id', candidateId).eq('statut', 'programme').order('traite_le', { ascending: false });
    return (data || []) as { source_url: string; titre: string | null; traite_le: string }[];
  },
  /** Candidats déclarés d'un parti (fiche parti : leur programme y figure aussi). */
  getCandidatsDuParti: async (nomParti: string, sigle?: string | null) => {
    const { data } = await supabase.from('presidential_candidates').select('id, full_name, slug, party, photo_url').eq('status', 'declared');
    const n = (x: string) => (x || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
    // « Les Ecologistes » ↔ « Les Écologistes — EELV », « PCF » ↔ sigle du Parti communiste.
    return (data || []).filter((c: any) => !!n(c.party) && (n(c.party) === n(nomParti) || n(nomParti).startsWith(n(c.party) + ' ') || (!!sigle && n(c.party) === n(sigle))));
  },
  // Fil vidéo d'un candidat (sa chaîne YouTube officielle). Vide s'il n'a pas de chaîne vérifiée.
  getCandidateVideos: async (candidateId: string, limit = 12) => {
    const { data, error } = await supabase
      .from('candidate_videos')
      .select('video_id, title, published_at, url, thumbnail_url, description, resume_ia')
      .eq('candidate_id', candidateId)
      .order('published_at', { ascending: false })
      .limit(limit);
    if (error || !data) return [];
    return data;
  },

  // Derniers décrets d'un ministère (filtre par mots-clés du nom du ministère).
  getDecreesForMinistry: async (keywords: string[], limit = 5) => {
    if (!keywords.length) return [];
    const or = keywords.map(k => `title.ilike.*${k}*`).join(',');
    const { data, error } = await supabase.from('decrees').select('jorf_id, title, display_title, decree_type, date_publi, source_url, summary').or(or).order('date_publi', { ascending: false }).limit(limit);
    if (error || !data) return [];
    return data;
  },

  // Derniers décrets publiés au Journal Officiel (source DILA, sans IA).
  getDecrees: async (limit = 6) => {
    const { data, error } = await supabase
      .from('decrees')
      .select('jorf_id, title, display_title, decree_type, date_publi, source_url, summary')
      .order('date_publi', { ascending: false })
      .limit(limit);
    if (error) { console.error(error); return []; }
    return data || [];
  },

  getElectionResults: async (election: string, round: number, territory?: string, offset = 0, limit = 100) => {
    const { data, error } = await supabase.rpc('public_elections', { p_election: election, p_round: round, p_territory: territory || null, p_offset: offset, p_limit: limit });
    if (error) { console.error(error); return []; }
    return data || [];
  },

  getPromulgatedLaws: async (filters: { category?: LegislativeCategory | null; search?: string; cursorDate?: string; cursorId?: string; limit?: number } = {}) => {
    const { data, error } = await supabase.rpc('public_promulgated_laws', {
      p_category: filters.category || null,
      p_search: expandLawSearch(filters.search),
      p_cursor_date: filters.cursorDate || null,
      p_cursor_id: filters.cursorId || null,
      p_limit: filters.limit || 20,
    });
    if (error) throw error;
    const items = (data || []) as LegislativeListItem[];
    if (items.length) {
      const { data: titles } = await supabase.from('dossier_display_title').select('dossier_id, display_title').in('dossier_id', items.map(i => i.id));
      const byId = new Map((titles || []).map((t: any) => [t.dossier_id, t.display_title]));
      for (const it of items) it.display_title = byId.get(it.id) || null;
    }
    return items;
  },

  getLegislativeDossiers: async (filters: { status?: string; chamber?: string; category?: LegislativeCategory | null; search?: string; cursorDate?: string; cursorId?: string; limit?: number } = {}) => {
    const { data, error } = await supabase.rpc('public_legislative_dossiers', {
      p_status: filters.status || null,
      p_chamber: filters.chamber || null,
      p_category: filters.category || null,
      p_search: expandLawSearch(filters.search),
      p_cursor_date: filters.cursorDate || null,
      p_cursor_id: filters.cursorId || null,
      p_limit: filters.limit || 20,
    });
    if (error) throw error;
    let items = (data || []) as LegislativeListItem[];
    // Enrichissement (le RPC ne les renvoie pas) : type de texte + titre synthétisé.
    if (items.length) {
      const ids = items.map(i => i.id);
      const [types, titles] = await Promise.all([
        supabase.from('legislative_dossiers').select('id, text_type, companion_dossier_id').in('id', ids),
        supabase.from('dossier_display_title').select('dossier_id, display_title').in('dossier_id', ids),
      ]);
      const typeById = new Map((types.data || []).map((t: any) => [t.id, t.text_type]));
      const titleById = new Map((titles.data || []).map((t: any) => [t.dossier_id, t.display_title]));
      for (const it of items) { (it as any).text_type = typeById.get(it.id) || null; it.display_title = titleById.get(it.id) || null; }
      // Un même texte a un dossier par chambre (relié par companion_dossier_id) : sans filtre de
      // chambre, on ne montre que le plus avancé des deux. La règle ne dépend que de la paire,
      // donc le texte n'apparaît qu'une fois, quelle que soit la page où tombe chacun des dossiers.
      if (!filters.chamber) {
        const compagnon = new Map((types.data || []).filter((t: any) => t.companion_dossier_id).map((t: any) => [t.id, t.companion_dossier_id as string]));
        if (compagnon.size) {
          const { data: autres } = await supabase.from('legislative_dossiers').select('id, latest_step_at').in('id', [...compagnon.values()]);
          const etapeDe = new Map((autres || []).map((a: any) => [a.id, a.latest_step_at as string | null]));
          const plusAvance = (it: LegislativeListItem) => {
            const c = compagnon.get(it.id); if (!c || !etapeDe.has(c)) return true;
            const moi = Date.parse(it.latest_step_at || '') || 0, lui = Date.parse(etapeDe.get(c) || '') || 0;
            return moi > lui || (moi === lui && it.id < c);
          };
          items = items.filter(plusAvance);
        }
      }
    }
    return items;
  },

  // Résumés « impact citoyen » (À partir de maintenant…) pour un lot de lois promulguées.
  getLawCitizenImpacts: async (ids: string[]) => {
    if (!ids || ids.length === 0) return [] as { dossier_id: string; impact: string }[];
    const { data } = await supabase.from('law_citizen_impact').select('dossier_id, impact').in('dossier_id', ids);
    return (data || []) as { dossier_id: string; impact: string }[];
  },

  // Fil chronologique des derniers votes SOLENNELS (vote sur l'ensemble d'un texte + motions),
  // déjà décryptés (catégorie, résumé). Source : scrutins publics de l'Assemblée nationale.
  getRecentSolemnVotes: async (limit = 16) => {
    const { data, error } = await supabase
      .from('scrutins')
      .select('id, numero, date_scrutin, title, objet, resultat, category, summary, why_it_matters, pour, contre, abstention, dossier_url, type')
      .in('type', ['LOI', 'MOTION'])
      .order('date_scrutin', { ascending: false })
      .limit(limit);
    if (error) { console.error(error); return []; }
    return data || [];
  },

  // Derniers votes solennels « sur l'ensemble » d'un texte à l'Assemblée : issue, votes par
  // parti (group_results) et étape suivante vérifiée (via scrutin_navette). Pour la page AN.
  getRecentAssemblyTexts: async (limit = 12) => {
    const { data, error } = await supabase
      .from('scrutins')
      .select('id, numero, date_scrutin, title, objet, resultat, category, summary, why_it_matters, pour, contre, abstention, non_votant, group_results, dossier_url')
      .eq('type', 'LOI')
      .ilike('title', "l'ensemble%")
      .order('date_scrutin', { ascending: false })
      .limit(limit);
    if (error) { console.error(error); return []; }
    const scrutins = data || [];
    if (scrutins.length === 0) return [];
    // Étape suivante (table séparée, tolérante si absente / migration non encore appliquée).
    try {
      const ids = scrutins.map((s: any) => s.id);
      const { data: nav } = await supabase.from('scrutin_navette').select('scrutin_id, navette_status, navette_label').in('scrutin_id', ids);
      const byId = new Map((nav || []).map((n: any) => [n.scrutin_id, n]));
      return scrutins.map((s: any) => ({ ...s, navette: byId.get(s.id) || null }));
    } catch { return scrutins.map((s: any) => ({ ...s, navette: null })); }
  },

  // Fil « Décisions de l'UE concernant la France » (communiqués officiels de la Commission).
  getEuFranceDecisions: async (limit = 30) => {
    const { data, error } = await supabase
      .from('eu_france_decisions')
      .select('id, title, summary, url, published_at, category, institution')
      .order('published_at', { ascending: false })
      .limit(limit);
    if (error) { console.error(error); return []; }
    return data || [];
  },

  // Projets concrets cofinancés par l'UE en France (base officielle Kohesio).
  getEuFranceProjects: async (limit = 300) => {
    const { data, error } = await supabase
      .from('eu_france_projects')
      .select('id, name, eu_budget_eur, total_budget_eur, region, image_url, description, url')
      .order('eu_budget_eur', { ascending: false })
      .limit(limit);
    if (error) { console.error(error); return []; }
    return data || [];
  },

  // France ↔ budget de l'UE (donnée curée annuelle officielle).
  getEuFranceBudget: async () => {
    const { data, error } = await supabase
      .from('eu_france_budget')
      .select('year, contribution_eur, spending_eur, breakdown, source_url, source_label')
      .order('year', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) { console.error(error); return null; }
    return data;
  },

  // Série pluriannuelle (toutes les années curées, ordre croissant) pour l'évolution.
  getEuFranceBudgetSeries: async () => {
    const { data, error } = await supabase
      .from('eu_france_budget')
      .select('year, contribution_eur, spending_eur, breakdown, source_url, source_label')
      .order('year', { ascending: true });
    if (error) { console.error(error); return []; }
    return data ?? [];
  },

  // Données visuelles de l'analyse détaillée (essence / avant-après / impacts / vote),
  // extraites de l'analyse premium. Lisible par les membres premium (RLS). Null sinon.
  getLawVisual: async (dossierId: string) => {
    const { data, error } = await supabase.from('legislative_analyses')
      .select('visual').eq('dossier_id', dossierId).eq('audience', 'premium')
      .not('visual', 'is', null).limit(1).maybeSingle();
    if (error) return null;   // colonne absente (avant migration) ou non premium
    return (data as any)?.visual || null;
  },

  /* ════════ STATISTIQUES DU SITE ET PARRAINAGE ════════ */
  // Totaux de la mesure d'audience : réservé aux administrateurs (la fonction refuse les autres).
  getStatistiquesSite: async (jours = 30) => {
    const { data, error } = await supabase.rpc('statistiques_site', { p_jours: jours });
    if (error) throw error;
    return data as any;
  },
  // Le tableau de bord de parrainage du membre connecté (crée son code au premier appel).
  getMonParrainage: async () => {
    const { data, error } = await supabase.rpc('mon_parrainage');
    if (error) throw error;
    return data as {
      code: string; taux: number; duree_mois: number; delai_validation_jours: number; seuil_versement: number;
      clics: number; inscrits: number; abonnes: number; en_validation: number; disponible: number; verse: number;
      historique: { creee_le: string; montant_paye: number; commission: number; statut: string }[];
    };
  },
  // Tous les comptes et abonnés, avec totaux et inscriptions par jour (administrateurs).
  getMembresAdmin: async () => {
    const { data, error } = await supabase.rpc('membres_admin');
    if (error) throw error;
    return data as any;
  },
  // État exact des abonnements depuis Stripe (essai / payé / montant) : fonction « abonnements », administrateurs.
  synchroAbonnements: async () => {
    const { data, error } = await supabase.functions.invoke('abonnements', { method: 'POST' });
    if (error) throw error;
    return data as { ok?: boolean; incoherences?: string[] };
  },
  // Donner ou retirer un accès Premium / Pro à un membre (administrateur ; marqué « offert »).
  definirNiveau: async (userId: string, niveau: 'free' | 'elite' | 'pro') => {
    const { data, error } = await supabase.rpc('definir_niveau', { p_user: userId, p_niveau: niveau });
    if (error) throw error;
    return data as 'ok' | 'niveau_invalide' | 'membre_introuvable';
  },
  getParrainageAdmin: async () => {
    const { data, error } = await supabase.rpc('parrainage_admin');
    if (error) throw error;
    return data as any;
  },
  // Créer ou régler le lien d'un influenceur (code, taux négocié, nom). Admin seulement.
  configurerParrain: async (email: string, code: string, taux: number | null, nom: string) => {
    const { data, error } = await supabase.rpc('configurer_parrain', { p_email: email, p_code: code, p_taux: taux, p_nom: nom });
    if (error) throw error;
    return data as 'ok' | 'compte_introuvable' | 'code_invalide' | 'code_pris' | 'taux_invalide';
  },
  marquerCommissionsVersees: async (parrainId: string) => {
    const { data, error } = await supabase.rpc('marquer_commissions_versees', { p_parrain: parrainId });
    if (error) throw error;
    return data as number;
  },

  // Analyse approfondie d'un texte (chaque mesure, avant/après, chiffres, cadre
  // existant). Réservée aux abonnés PAR LA BASE (RLS) : null pour les autres.
  getAnalyseApprofondie: async (dossierId: string) => {
    const { data, error } = await supabase.from('dossier_analyses_approfondies')
      .select('analyse_loi, cadre, sources, texte_version, generated_at').eq('dossier_id', dossierId).maybeSingle();
    if (error) return null;
    return data as { analyse_loi: any; cadre: any; sources: { titre: string; url: string }[]; texte_version: string | null; generated_at: string } | null;
  },
  // Ce qu'un non-abonné peut en savoir : qu'elle existe et son ampleur, jamais son contenu.
  /* ════════ NICHES PARLEMENTAIRES (page Assemblée, 22/11/2026) ════════ */
  // Les niches repérées dans l'agenda officiel (publiques). [] tant que la table n'existe pas :
  // la section se masque d'elle-même.
  getNiches: async () => {
    const { data, error } = await supabase.from('niches_parlementaires').select('jour, session, groupe, textes').order('jour');
    if (error) return [];
    return (data || []) as { jour: string; session: string; groupe: string; textes: any[] }[];
  },
  // L'analyse détaillée : la base ne la rend qu'aux abonnés Premium et Pro.
  getNicheAnalyse: async (jour: string) => {
    const { data, error } = await supabase.from('niches_analyses').select('analyse_niche, sources, verifie, generated_at').eq('jour', jour).maybeSingle();
    if (error || !data) return null;
    return { ...data, analyse: data.analyse_niche } as { analyse: any; sources: { titre: string; url: string }[]; verifie: boolean; generated_at: string };
  },
  // Pour les autres : qu'elle existe et son ampleur, jamais son contenu.
  getNicheApercu: async (jour: string) => {
    const { data, error } = await supabase.rpc('public_niche_apercu', { p_jour: jour });
    if (error) return null;
    return data as { textes: number; arguments: number; par_texte: { pour: number; contre: number }[]; verifie: boolean; mots: number; generated_at: string } | null;
  },
  // Analyses OFFERTES (16/12/2026) : un membre Premium/Pro crée (ou retrouve) le lien cadeau d'une analyse approfondie ;
  // n'importe qui lit l'analyse avec ce lien, sans compte (fonctions security definer, table fermée).
  offrirAnalyse: async (dossierId: string) => {
    const { data, error } = await supabase.rpc('offrir_analyse', { p_dossier_id: dossierId });
    if (error) throw new Error(error.message || "Impossible de créer le lien");
    return data as string;
  },
  getAnalyseOfferte: async (code: string) => {
    const { data, error } = await supabase.rpc('public_analyse_offerte', { p_code: code });
    if (error) throw new Error(error.message || "Lien illisible");
    // Sans compte : « verrouille » + sommaire (titres des 6 premières mesures) ; connecté : l'analyse entière, rangée dans son compte.
    return data as null | { verrouille: boolean; dossier_id: string; titre: string; titre_officiel?: string; offre: "premium" | "pro";
      mesures?: number; chiffres?: number; titres?: string[];
      analyse_loi?: any; cadre?: any; sources?: { titre: string; url: string }[]; generated_at?: string };
  },
  // Une analyse reçue en cadeau par le membre connecté (même compte classique) : null sinon.
  getAnalyseRecue: async (dossierId: string) => {
    const { data: s } = await supabase.auth.getSession();
    if (!s.session) return null;
    const { data, error } = await supabase.rpc('analyse_recue', { p_dossier_id: dossierId });
    if (error) return null;
    return data as null | { analyse_loi: any; cadre: any; sources: { titre: string; url: string }[]; generated_at: string; offre: string };
  },
  getAnalyseApercu: async (dossierId: string) => {
    const { data, error } = await supabase.rpc('public_analyse_apercu', { p_dossier_id: dossierId });
    if (error) return null;
    return data as { mesures: number; chiffres: number; cadre: boolean; generated_at: string } | null;
  },
  // Le dossier législatif d'un vote de l'Assemblée (VTANR5L17V…).
  getDossierDuScrutin: async (scrutinId: string) => {
    const { data, error } = await supabase.rpc('public_dossier_du_scrutin', { p_scrutin: scrutinId });
    if (error) return null;
    return (data as string | null) || null;
  },

  getLegislativeDossier: async (id: string): Promise<LegislativeDossierDetail | null> => {
    // Un second essai : sous charge, la base peut refuser un appel isolé, et la
    // fiche passerait à tort pour « en cours de consolidation ».
    let { data, error } = await supabase.rpc('public_legislative_dossier', { p_id: id });
    if (error) {
      await new Promise(r => setTimeout(r, 1200));
      ({ data, error } = await supabase.rpc('public_legislative_dossier', { p_id: id }));
    }
    if (error) throw error;
    const detail = data as LegislativeDossierDetail | null;
    // Enrichit la fiche avec la chambre saisie, le type et l'étape (non portés par le RPC).
    if (detail?.dossier?.id) {
      const { data: meta } = await supabase.from('legislative_dossiers').select('current_chamber, text_type, status_code, companion_dossier_id').eq('id', detail.dossier.id).maybeSingle();
      if (meta) Object.assign(detail.dossier, meta);
      // Le dossier de l'autre chambre (même texte) : parcours complet, et statut le plus récent.
      if (meta?.companion_dossier_id) {
        const [{ data: autre }, { data: autreMeta }] = await Promise.all([
          supabase.rpc('public_legislative_dossier', { p_id: meta.companion_dossier_id }),
          supabase.from('legislative_dossiers').select('current_chamber, status_code').eq('id', meta.companion_dossier_id).maybeSingle(),
        ]);
        if (autre?.dossier) fusionnerNavette(detail, autre as LegislativeDossierDetail, autreMeta);
      }
    }
    return detail;
  },

  // Votes nominatifs d'un scrutin, chargés À LA DEMANDE (le RPC détail ne les inclut plus, pour
  // ne pas exploser sur les gros dossiers). Repli silencieux si le RPC n'est pas encore déployé.
  getScrutinVotes: async (scrutinId: string) => {
    const { data, error } = await supabase.rpc('public_scrutin_votes', { p_scrutin_id: scrutinId });
    if (error) { console.warn('getScrutinVotes:', error.message); return []; }
    return (data || []) as { voter_official_id: string; voter_name: string; group_code: string | null; position: string }[];
  },

  // Amendements & scrutins d'une loi, chargés À LA DEMANDE au dépliage (le RPC détail ne renvoie
  // plus que les compteurs → la fiche s'ouvre instantanément). Agrègent le dossier frère.
  getDossierAmendments: async (dossierId: string) => {
    const { data, error } = await supabase.rpc('public_dossier_amendments', { p_id: dossierId });
    if (error) { console.warn('getDossierAmendments:', error.message); return []; }
    return (data || []) as any[];
  },
  getDossierScrutins: async (dossierId: string) => {
    const { data, error } = await supabase.rpc('public_dossier_scrutins', { p_id: dossierId });
    if (error) { console.warn('getDossierScrutins:', error.message); return []; }
    return (data || []) as any[];
  },

  getProposals: async () => {
    // Les propositions en cours n'ont généralement pas de date d'adoption ni de contexte 'dossier_premium'
    const { data, error } = await supabase
      .from('laws')
      .select('*')
      .is('date_adopted', null)
      .neq('context', 'dossier_premium')
      .order('created_at', { ascending: false })
      .limit(5000);
    if (error) { console.error(error); return []; }
    return data || [];
  },

  getPremiumDossiers: async (categoryFilter?: string | null) => {
    // Les dossiers premium sont des lois adoptées (avec date_adopted et context='dossier_premium')
    let query = supabase
      .from('laws')
      .select('*')
      .ilike('context', 'dossier_premium%')
      .order('date_adopted', { ascending: false });
      
    if (categoryFilter) {
      // Support for exact match or 'includes' match if category string contains multiple
      query = query.or(`category.eq.${categoryFilter},category.ilike.%${categoryFilter}%`);
    }

    const { data: laws, error } = await query.limit(50);
    if (error) { console.error(error); return []; }
    if (!laws) return [];
    
    // Enrich with actual vote counts from scrutins table
    const scrutinIds = laws
      .map(l => l.context?.startsWith('dossier_premium:') ? l.context.split(':')[1] : null)
      .filter(Boolean);
      
    if (scrutinIds.length > 0) {
      const { data: scrutins, error: sError } = await supabase
        .from('scrutins')
        .select('id, pour, contre, abstention, group_results')
        .in('id', scrutinIds);
        
      if (!sError && scrutins) {
        return laws.map(law => {
          if (law.context?.startsWith('dossier_premium:')) {
            const sid = law.context.split(':')[1];
            const s = scrutins.find((x: any) => x.id === sid);
            if (s) {
              law.scrutin_data = s;
            }
          }
          return law;
        });
      }
    }

    return laws;
  },

  getLaw: async (id: string) => {
    // laws.id est un uuid : d'anciens votes référencent encore des slugs (« loi-immigration »).
    // Sans ce garde-fou, Postgres renvoie une erreur 22P02 et pollue la console à chaque appel.
    if (!id || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return null;
    const { data, error } = await supabase.from('laws').select('*').eq('id', id).maybeSingle();
    if (error) { console.error(error); return null; }
    return data;
  },
  
  getItddIndicators: async (level: 'region' | 'department' | 'commune', code: string) => {
    const { data, error } = await supabase
      .from('itdd_indicators')
      .select('variable,sub_field,year,value,unit,label,odd')
      .eq('level', level)
      .eq('territory_code', code)
      .order('year');
    if (error) { console.error(error); return []; }
    return data || [];
  },

  getRegionFinances: async (regionCode: string) => {
    const { data, error } = await supabase
      .from('region_finances')
      .select('year,indicator,montant_millions,euros_par_habitant')
      .eq('region_code', regionCode)
      .order('year');
    if (error) { console.error(error); return []; }
    return data || [];
  },

  // Synthèse du dernier millésime pour une région, au même format que les communes et
  // les départements (LocalFinancesSection). region_finances stocke des millions d'euros,
  // on repasse en euros pour homogénéiser l'affichage.
  getRegionFinancesSummary: async (regionCode: string) => {
    const { data, error } = await supabase
      .from('region_finances')
      .select('year,indicator,montant_millions,euros_par_habitant')
      .eq('region_code', regionCode)
      .order('year', { ascending: false });
    if (error || !data || data.length === 0) return null;
    const year = (data as any[])[0].year;
    const rows = (data as any[]).filter(r => r.year === year);
    const m: Record<string, number> = {};
    const eph: Record<string, number> = {};
    for (const r of rows) {
      if (r.montant_millions != null) m[r.indicator] = Number(r.montant_millions) * 1e6;
      eph[r.indicator] = r.euros_par_habitant != null ? Number(r.euros_par_habitant) : NaN;
    }
    const get = (k: string) => (k in m ? m[k] : null);
    const getEph = (k: string) => (Number.isFinite(eph[k]) ? eph[k] : null);
    return {
      year,
      recettes: get('recettes_fonctionnement'), recettes_hab: getEph('recettes_fonctionnement'),
      depenses: get('depenses_fonctionnement'), depenses_hab: getEph('depenses_fonctionnement'),
      epargne: get('epargne_brute'), epargne_hab: getEph('epargne_brute'),
      investissement: get('depenses_investissement'), investissement_hab: getEph('depenses_investissement'),
      encours_dette: get('encours_dette'), encours_dette_hab: getEph('encours_dette'),
      // Renseigné uniquement pour les collectivités uniques (Corse…).
      rsa: get('allocations_rsa'), rsa_hab: getEph('allocations_rsa'),
      apa: get('allocations_apa'), apa_hab: getEph('allocations_apa'),
      pch: get('allocations_pch'), pch_hab: getEph('allocations_pch'),
      entity_note: null as string | null,
      source_url: 'https://data.ofgl.fr/explore/dataset/ofgl-base-regions/',
    };
  },

  // 15/12/2026 : classés par popularité, têtes d'affiche en premier. D'abord la moyenne au
  // 1er tour des sondages des 60 derniers jours (au moins 5 sondages, pour qu'un nom testé
  // une ou deux fois ne passe pas devant), puis le nombre d'articles de la veille presse
  // sur 30 jours, puis l'ordre alphabétique. Calcul en base : RPC popularite_candidats.
  getCandidates: async () => {
    const [{ data, error }, { data: pop }] = await Promise.all([
      supabase.from('presidential_candidates').select('*').eq('status', 'declared').order('full_name'),
      supabase.rpc('popularite_candidats'),
    ]);
    if (error) { console.error(error); return []; }
    const score = new Map<string, { sondage: number | null; presse: number }>();
    for (const p of (pop || []) as { slug: string; sondage: number | null; nb_sondages: number; presse: number }[])
      score.set(p.slug, { sondage: p.nb_sondages >= 5 ? Number(p.sondage) : null, presse: p.presse || 0 });
    const vide = { sondage: null, presse: 0 };
    return (data || []).sort((a: any, b: any) => {
      const x = score.get(a.slug) ?? vide, y = score.get(b.slug) ?? vide;
      if (x.sondage !== null || y.sondage !== null) {
        if (x.sondage === null) return 1;
        if (y.sondage === null) return -1;
        if (y.sondage !== x.sondage) return y.sondage - x.sondage;
      }
      return y.presse - x.presse;   // à égalité, l'ordre alphabétique de la requête est gardé
    });
  },

  // Députés d'un département (par nom de département) — pour le fil conducteur local ↔ élus.
  getDeputiesByDepartment: async (departmentName: string) => {
    const { data, error } = await supabase
      .from('deputies')
      .select('slug, first_name, last_name, party, constituency_number, an_id, photo_url')
      .eq('department', departmentName)
      .order('constituency_number');
    if (error || !data) return [];
    return data;
  },

  // Sénateurs d'un département (par nom de département).
  getSenatorsByDepartment: async (departmentName: string) => {
    const { data, error } = await supabase
      .from('senators')
      .select('slug, first_name, last_name, party')
      .eq('department', departmentName)
      .neq('sitting', false)
      .order('last_name');
    if (error || !data) return [];
    return data;
  },

  // Explications concrètes des affaires judiciaires (générées + mises en cache côté backend).
  getLegalExplanations: async (caseKeys: string[]) => {
    if (!caseKeys.length) return {} as Record<string, string>;
    const { data, error } = await supabase
      .from('legal_case_explanations')
      .select('case_key, explanation')
      .in('case_key', caseKeys);
    if (error || !data) return {} as Record<string, string>;
    return Object.fromEntries(data.map((r: any) => [r.case_key, r.explanation])) as Record<string, string>;
  },

  // Historique d'un parti (adhérents + résultats électoraux).
  getPartyHistory: async (slug: string) => {
    const { data, error } = await supabase
      .from('party_history')
      .select('kind, year, value, label, source')
      .eq('party_slug', slug)
      .order('year');
    if (error || !data) return [];
    return data;
  },

  // --- Fiches partis ---
  /** Circonscriptions sans député en exercice : l'ancien titulaire a quitté l'Assemblée
   *  (élu sénateur, démission…) et personne n'y siège en attendant l'élection partielle. */
  getSiegesVacantsAN: async () => {
    const { data } = await supabase.from('deputies').select('first_name, last_name, department, constituency_number, sitting');
    const occupes = new Set((data || []).filter((d: any) => d.sitting).map((d: any) => `${d.department}|${d.constituency_number}`));
    const vus = new Map<string, any>();
    for (const d of (data || []) as any[]) {
      const k = `${d.department}|${d.constituency_number}`;
      if (!d.sitting && d.department && d.constituency_number && !occupes.has(k) && !vus.has(k))
        vus.set(k, { departement: d.department, circonscription: d.constituency_number, ancien: `${d.first_name} ${d.last_name}` });
    }
    return [...vus.values()].sort((x, y) => String(x.departement).localeCompare(String(y.departement), 'fr'));
  },
  getParties: async () => {
    const { data, error } = await supabase.from('political_parties').select('*').order('effectif', { ascending: false, nullsFirst: false });
    if (error || !data) return [];
    return data;
  },

  // Finances de TOUS les partis (pour comparer un parti aux autres : subventions, endettement).
  getPartyFinances: async () => {
    const { data, error } = await supabase
      .from('political_parties')
      .select('slug, name, abbrev, color, subventions_eur, dettes_eur, produits_eur');
    if (error || !data) return [];
    return data;
  },

  // Composition du Sénat par groupe (pour l'hémicycle). Compte les sénateurs par groupe.
  getSenateComposition: async () => {
    const counts = new Map<string, number>();
    for (let from = 0; ; from += 1000) {
      const { data, error } = await supabase.from('senators').select('senate_group').neq('sitting', false).range(from, from + 999);
      if (error || !data) break;
      for (const r of data as any[]) { const g = (r.senate_group || 'NI').trim(); counts.set(g, (counts.get(g) || 0) + 1); }
      if (data.length < 1000) break;
    }
    return [...counts.entries()].map(([group, seats]) => ({ group, seats }));
  },

  getPartyBySlug: async (slug: string) => {
    const { data, error } = await supabase.from('political_parties').select('*').eq('slug', slug).single();
    if (error) return null;
    return data;
  },

  // Résout la valeur `party` d'un élu/candidat vers sa fiche parti, via les alias.
  findPartyByAlias: async (value: string | null | undefined) => {
    if (!value) return null;
    const target = value.trim().toLowerCase();
    const { data, error } = await supabase.from('political_parties').select('slug, name, abbrev, color, aliases, logo_url');
    if (error || !data) return null;
    return data.find((p: any) => (p.aliases || []).some((a: string) => a.toLowerCase() === target)) ?? null;
  },

  // Taux d'emprunt à 10 ans (Eurostat), rafraîchis mensuellement par le cron finance-rates-sync
  // dans national_finance_indicators. Renvoie null si vide → le front retombe sur les valeurs codées.
  getBorrowingRates: async (): Promise<{ asOf: string; sourceLabel: string; sourceUrl: string; rows: { label: string; pct: number; avg?: boolean; self?: boolean }[] } | null> => {
    // Deux familles de codes : `bond_yield_10y_*` (QUOTIDIEN, CNBC/BCE — prioritaire) et
    // `long_term_rate_*` (mensuel Eurostat — repli si un pays manque en quotidien).
    const { data, error } = await supabase
      .from('national_finance_indicators')
      .select('indicator_code, value, source_updated_at')
      .or('indicator_code.like.bond_yield_10y_%,indicator_code.like.long_term_rate_%')
      .eq('value_type', 'observed');
    if (error || !data || !data.length) return null;
    const LABELS: Record<string, string> = { FR: 'France', DE: 'Allemagne', NL: 'Pays-Bas', ES: 'Espagne', BE: 'Belgique', IT: 'Italie', EA: 'Zone euro', US: 'États-Unis', GB: 'Royaume-Uni' };
    const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
    // Par géo : on retient la valeur QUOTIDIENNE si elle existe, sinon la mensuelle.
    const byGeo = new Map<string, { pct: number; date: string; daily: boolean }>();
    for (const r of data as any[]) {
      const daily = r.indicator_code.startsWith('bond_yield_10y_');
      const geo = r.indicator_code.replace(daily ? 'bond_yield_10y_' : 'long_term_rate_', '');
      const prev = byGeo.get(geo);
      if (!prev || (daily && !prev.daily)) byGeo.set(geo, { pct: Number(r.value), date: r.source_updated_at, daily });
    }
    const hasDaily = [...byGeo.values()].some(v => v.daily);
    // Date affichée = la plus récente parmi les valeurs retenues (quotidiennes si dispo).
    let maxDate = '';
    for (const v of byGeo.values()) { if ((!hasDaily || v.daily) && v.date > maxDate) maxDate = v.date; }
    const rows = [...byGeo.values()].length
      ? [...byGeo.entries()].map(([geo, v]) => ({ label: LABELS[geo] || geo, pct: v.pct, self: geo === 'FR', avg: geo === 'EA' })).sort((a, b) => a.pct - b.pct)
      : [];
    const d = maxDate ? new Date(maxDate) : null;
    // Données quotidiennes → date précise (jour) ; sinon repli mensuel.
    const asOf = d ? (hasDaily ? `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}` : `${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`) : '';
    return { asOf, sourceLabel: 'Taux de marché à 10 ans — CNBC & BCE', sourceUrl: 'https://www.cnbc.com/bonds/', rows };
  },

  // Membres d'un parti (députés / sénateurs / candidats) via ses alias.
  getPartyMembers: async (aliases: string[]) => {
    if (!aliases?.length) return { deputies: [], senators: [], candidates: [], meps: [] };
    const lower = new Set(aliases.map(a => a.toLowerCase()));
    const [dep, sen, cand, mepsAll] = await Promise.all([
      supabase.from('deputies').select('slug, first_name, last_name, party, an_id, photo_url, department').in('party', aliases).neq('sitting', false).order('last_name'),
      supabase.from('senators').select('slug, first_name, last_name, party, photo_url').in('party', aliases).neq('sitting', false).order('last_name'),
      supabase.from('presidential_candidates').select('id, slug, full_name, party, photo_url').in('party', aliases).eq('status', 'declared'),
      // Casse variable côté Parlement européen → filtrage insensible à la casse.
      supabase.from('meps').select('id, full_name, national_party, ep_group').eq('sitting', true).order('full_name'),
    ]);
    const meps = (mepsAll.data || []).filter((m: any) => lower.has((m.national_party || '').toLowerCase()));
    return { deputies: dep.data || [], senators: sen.data || [], candidates: cand.data || [], meps };
  },

  // --- Fil conducteur : relier une même personne entre ses différentes pages ---

  // Cette personne (nom complet) est-elle candidate déclarée à la présidentielle ?
  findCandidateByName: async (fullName: string) => {
    const target = normalizeName(fullName);
    if (!target) return null;
    const { data, error } = await supabase
      .from('presidential_candidates')
      .select('slug, full_name, political_side, party')
      .eq('status', 'declared');
    if (error || !data) return null;
    return data.find((c: any) => normalizeName(c.full_name) === target) ?? null;
  },

  // Cette personne (nom complet) a-t-elle une fiche député ou sénateur ?
  findMandateByName: async (fullName: string) => {
    const target = normalizeName(fullName);
    if (!target) return null;
    const parts = fullName.trim().split(/\s+/);
    const lastToken = parts[parts.length - 1] || fullName;
    for (const [table, type] of [['deputies', 'depute'], ['senators', 'senateur']] as const) {
      const { data } = await supabase
        .from(table)
        .select('slug, first_name, last_name')
        .ilike('last_name', `%${lastToken}%`);
      const hit = (data || []).find((p: any) => normalizeName(`${p.first_name} ${p.last_name}`) === target);
      if (hit) return { type, slug: hit.slug };
    }
    return null;
  },

  // Brique #3 — tags d'enjeux des scrutins (les "actes"). Filtré au seuil de confiance 0.7
  // (mieux vaut un filtre incomplet qu'un vote mal classé). Renvoie une map scrutin_id -> [slugs].
  getScrutinIssues: async (scrutinIds: (string | number)[], minConfidence = 0.7) => {
    const ids = [...new Set(scrutinIds.map(String))].filter(Boolean);
    const map: Record<string, string[]> = {};
    if (!ids.length) return map;
    try {
      for (let i = 0; i < ids.length; i += 300) {
        const chunk = ids.slice(i, i + 300);
        const { data, error } = await supabase
          .from('scrutin_issues')
          .select('scrutin_id, issue_slug, confidence')
          .in('scrutin_id', chunk)
          .gte('confidence', minConfidence);
        if (error) { console.warn('API Warning (ScrutinIssues):', error.message); continue; }
        for (const r of data || []) (map[r.scrutin_id] ||= []).push(r.issue_slug);
      }
    } catch (e) { console.error('API Error (ScrutinIssues):', e); }
    return map;
  },

  // Brique #3 — positions déclaratives ("ce qu'il dit") par enjeu. Renvoie une map issue_slug -> position.
  getEntityPositions: async (entityType: string, entityId: string) => {
    try {
      const { data, error } = await supabase
        .from('entity_positions')
        .select('*')
        .eq('entity_type', entityType)
        .eq('entity_id', entityId);
      if (error || !data) return {} as Record<string, any>;
      return Object.fromEntries(data.map((p: any) => [p.issue_slug, p])) as Record<string, any>;
    } catch (e) {
      console.error('API Error (EntityPositions):', e);
      return {} as Record<string, any>;
    }
  },

  getIssues: async () => {
    const { data, error } = await supabase.from('issues').select('*').order('sort_order');
    if (error || !data) return [];
    return data;
  },

  // Votes d'un groupe de l'Assemblée, du plus récent au plus ancien (fiche d'un parti, #votes).
  // « textes » : votes sur l'ensemble d'un texte ; sinon tous les scrutins, amendements compris.
  // Le dossier législatif (lien vers la loi) vient de scrutin_navette.
  getVotesDuGroupe: async ({ page = 0, parPage = 20, textes = true, recherche = "" }: { page?: number; parPage?: number; textes?: boolean; recherche?: string }) => {
    let q = supabase.from('scrutins')
      .select('id, date_scrutin, title, objet, resultat, group_results', { count: 'exact' })
      .eq('institution', 'AN')
      .order('date_scrutin', { ascending: false }).order('numero', { ascending: false })
      .range(page * parPage, page * parPage + parPage - 1);
    if (textes) q = q.eq('type', 'LOI').ilike('title', "l'ensemble%");
    const r = recherche.replace(/[,()*%\\]/g, ' ').trim();
    if (r) q = q.or(`objet.ilike.%${r}%,title.ilike.%${r}%`);
    const { data, count, error } = await q;
    if (error || !data) return { votes: [], total: 0 };
    const { data: nav } = await supabase.from('scrutin_navette').select('scrutin_id, dossier_id').in('scrutin_id', data.map((x: any) => x.id));
    const dossier = new Map((nav || []).map((n: any) => [n.scrutin_id, n.dossier_id]));
    return { votes: data.map((x: any) => ({ ...x, dossier_id: dossier.get(x.id) || null })), total: count ?? 0 };
  },

  // Votes CLÉS = votes solennels « sur l'ensemble » d'un texte à l'AN, tagués par enjeu (conf ≥ 0.7).
  // Chaque vote porte le résultat PAR GROUPE (group_results). Base commune du « scorecard » d'un parti
  // (comment son groupe vote par enjeu) et de la vue Enjeux (par thème, comment chaque groupe a voté).
  getKeyVotes: async () => {
    const { data: sc, error } = await supabase
      .from('scrutins')
      .select('id, title, objet, date_scrutin, resultat, group_results, why_it_matters, summary')
      .eq('type', 'LOI')
      .ilike('title', "l'ensemble%")
      .order('date_scrutin', { ascending: false });
    if (error || !sc) return [];
    const ids = sc.map((s: any) => s.id);
    const issuesByScrutin = new Map<string, string[]>();
    for (let i = 0; i < ids.length; i += 300) {
      const { data: si } = await supabase.from('scrutin_issues')
        .select('scrutin_id, issue_slug').in('scrutin_id', ids.slice(i, i + 300)).gte('confidence', 0.7);
      for (const r of (si || []) as any[]) {
        const arr = issuesByScrutin.get(r.scrutin_id) || [];
        arr.push(r.issue_slug); issuesByScrutin.set(r.scrutin_id, arr);
      }
    }
    return sc.map((s: any) => ({
      id: s.id, title: s.title, objet: s.objet, date: s.date_scrutin, resultat: s.resultat,
      why: s.why_it_matters, summary: s.summary,
      issues: issuesByScrutin.get(s.id) || [],
      groups: ((s.group_results as any[]) || []).map(g => ({ po: g.group_id, pour: g.pour ?? 0, contre: g.contre ?? 0, abstention: g.abstention ?? 0, total: g.total ?? 0 })),
    })).filter((v: any) => v.issues.length > 0);
  },

  getCandidatePositions: async () => {
    const { data, error } = await supabase.from('candidate_positions').select('candidate_slug, issue_slug, stance, summary, source_url');
    if (error || !data) return [];
    return data;
  },

  // Débats et grands face-à-face d'un candidat (primaires + chaînes et radios),
  // alimentés chaque jour par scripts/update-candidate-debates.ts.
  getCandidateDebates: async (candidateId: string) => {
    const { data, error } = await supabase
      .from('candidate_debates')
      .select('source_key, kind, title, broadcaster, date, url, video_id, thumbnail_url, a_venir, resume_ia')
      .eq('candidate_id', candidateId)
      .order('date', { ascending: false, nullsFirst: false })
      .limit(20);
    if (error) { console.error(error); return []; }
    return data || [];
  },
  getCandidateNews: async (candidateId: string) => {
    const { data, error } = await supabase
      .from('candidate_news')
      .select('*')
      .eq('candidate_id', candidateId)
      // Seulement les articles lus et contrôlés avant publication (voir verification-article.ts).
      .not('verifie_le', 'is', null)
      .order('date', { ascending: false })
      .limit(50);
    if (error) { console.error(error); return []; }
    return (data || []).filter((r: any) => !mediaBanni(r.source_name, r.source_url));
  },

  getLawsByAuthor: async (authorName: string) => {
    // Les dossiers législatifs relient l'auteur via le champ texte author_name.
    // On pré-filtre par le nom de famille (ilike), puis on confirme côté client que
    // l'élu figure bien parmi les initiateurs analysés — automatique pour toute
    // nouvelle proposition synchronisée dans legislative_dossiers.
    const parts = authorName.trim().split(/\s+/);
    const lastName = parts[parts.length - 1] || authorName;

    const { data, error } = await supabase
      .from('legislative_dossiers')
      .select('id,title,status_label,text_type,author_name,latest_step_at')
      .ilike('author_name', `%${lastName}%`)
      .order('latest_step_at', { ascending: false, nullsFirst: false });

    if (error) { console.error(error); return []; }

    const target = normalizeName(authorName);
    return (data || [])
      .filter((dossier: any) => parseInitiators(dossier.author_name).some(name => normalizeName(name) === target))
      .map((dossier: any) => ({ id: dossier.id, title: dossier.title, timeline: dossier.status_label }));
  },

  subscribeNewsletter: async (payload: { email: string, preferences: any, postal_code?: string, age?: string, csp?: string }) => {
    const { email, preferences, postal_code, age, csp } = payload;
    const { data, error } = await supabase
      .from('subscribers')
      .insert([{ 
        email, 
        preferences: { ...(preferences || {}), age, csp }, 
        postal_code: postal_code || null, 
        status: 'active' 
      }])
      .select()
      .single();

    if (error) {
      if (error.code === '23505') throw new Error("Cet e-mail est déjà abonné.");
      throw new Error(error.message || "Erreur d'inscription.");
    }
    return data;
  },

  getProfile: async (email: string) => {
    const { data, error } = await supabase
      .from('subscribers')
      .select('*')
      .eq('email', email)
      .single();
    if (error) {
      console.warn("Profile not found or error:", error.message);
      return null;
    }
    return data;
  },

  getSubscribers: async () => {
    const { data, error } = await supabase.from('subscribers').select('*').order('created_at', { ascending: false });
    if (error) { console.error(error); return []; }
    return data || [];
  },

  getPipelineLogs: async () => [], // Mode serverless : les logs de pipeline ne sont plus disponibles via Railway
  
  triggerAssembleePipeline: async () => ({ status: 'skipped', message: 'Pipeline requires a backend server. Run locally.' }),

  triggerAssembleePipelineByName: async (name: string) => ({ status: 'skipped', message: `Pipeline ${name} requires a backend server.` }),

  // --- USER ACTIVITY (VOte & Follow) ---
  
  getUserVotes: async (userId: string) => {
    // Pas de jointure : « laws » est une vue, sans clé étrangère vers user_votes. La demande
    // avec jointure échouait à chaque visite (erreur 400 en console) avant de se rabattre
    // sur celle-ci ; l'espace personnel retrouve lui-même le titre de chaque texte.
    const { data, error } = await supabase
      .from('user_votes')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });
    if (error) { console.error(error); return []; }
    return data || [];
  },

  saveUserVote: async (userId: string, lawId: string, vote: string) => {
    const { data, error } = await supabase
      .from('user_votes')
      .upsert([{ user_id: userId, law_id: lawId, vote }], { onConflict: 'user_id,law_id' })
      .select()
      .single();
    if (error) { throw new Error(error.message); }
    return data;
  },

  getLawVoteStats: async (lawId: string) => {
    // Totaux anonymes de tous les membres (fonction SQL) : la table elle-même n'est lisible
    // que ligne à ligne par son auteur, si bien qu'une lecture directe ne comptait que soi.
    const agrege = await supabase.rpc('stats_vote_citoyen', { p_law_id: lawId });
    if (!agrege.error && agrege.data) return agrege.data as { POUR: number; CONTRE: number; ABSTENTION: number; total: number };
    const { data, error } = await supabase
      .from('user_votes')
      .select('vote')
      .eq('law_id', lawId);
    
    if (error) {
      console.error("Erreur stats vote:", error);
      return { POUR: 0, CONTRE: 0, ABSTENTION: 0, total: 0 };
    }

    const stats = { POUR: 0, CONTRE: 0, ABSTENTION: 0, total: data.length };
    data.forEach((v: any) => {
      if (v.vote === 'POUR') stats.POUR++;
      else if (v.vote === 'CONTRE') stats.CONTRE++;
      else if (v.vote === 'ABSTENTION') stats.ABSTENTION++;
    });
    return stats;
  },

  // Suivis de l'utilisateur : députés ET sénateurs. Une ligne porte l'un ou l'autre
  // (contrainte CHECK en base), on expose donc un `elu` normalisé pour le front.
  getUserFollows: async (userId: string) => {
    // Embed complet (députés + sénateurs + eurodéputés). Si la relation `meps` n'existe pas
    // encore en base (migration non appliquée), on ne casse pas TOUTE la liste : on retente
    // sans les eurodéputés pour que députés et sénateurs restent visibles.
    let data: any[] | null = null;
    let res: any = await supabase.from('user_follows').select('*, deputies(*), senators(*), meps(*)').eq('user_id', userId);
    if (res.error) {
      console.warn('getUserFollows: embed meps indisponible, repli sans eurodéputés —', res.error.message);
      res = await supabase.from('user_follows').select('*, deputies(*), senators(*)').eq('user_id', userId);
    }
    if (res.error) { console.error(res.error); return []; }
    data = res.data;
    return (data || []).map((f: any) => {
      const type = f.senator_id ? 'senator' : f.mep_id ? 'mep' : 'deputy';
      const elu = type === 'senator' ? f.senators : type === 'mep' ? f.meps : f.deputies;
      const base = type === 'senator' ? 'senateurs' : type === 'mep' ? 'eurodeputes' : 'deputes';
      return {
        ...f,
        elu_type: type,
        elu,
        // Route de la fiche selon la chambre.
        elu_href: elu?.slug ? `/${base}/${elu.slug}` : null,
      };
    });
  },

  followDeputy: async (userId: string, deputyId: string) => {
    const { data, error } = await supabase
      .from('user_follows')
      .insert([{ user_id: userId, deputy_id: deputyId }])
      .select()
      .single();
    if (error) { throw new Error(error.message); }
    return data;
  },

  unfollowDeputy: async (userId: string, deputyId: string) => {
    const { error } = await supabase
      .from('user_follows')
      .delete()
      .eq('user_id', userId)
      .eq('deputy_id', deputyId);
    if (error) { throw new Error(error.message); }
    return true;
  },

  followSenator: async (userId: string, senatorId: string) => {
    const { data, error } = await supabase
      .from('user_follows')
      .insert([{ user_id: userId, senator_id: senatorId }])
      .select()
      .single();
    if (error) { throw new Error(error.message); }
    return data;
  },

  unfollowSenator: async (userId: string, senatorId: string) => {
    const { error } = await supabase
      .from('user_follows')
      .delete()
      .eq('user_id', userId)
      .eq('senator_id', senatorId);
    if (error) { throw new Error(error.message); }
    return true;
  },

  // Résout un NOM d'élu vers sa fiche principale (pour interconnecter le site : ex. le
  // dirigeant d'un parti → sa fiche). Cherche par ordre de priorité entre les chambres,
  // les candidats et le gouvernement. Renvoie { href, kind } ou null.
  resolvePersonHref: async (fullName: string) => {
    const name = (fullName || "").trim();
    if (!name) return null;
    const sources: Array<{ table: string; base: (r: any) => string; kind: string; nameCol?: string }> = [
      { table: 'meps', base: r => `/eurodeputes/${r.slug}`, kind: 'Eurodéputé·e' },
      { table: 'deputies', base: r => `/deputes/${r.slug}`, kind: 'Député·e' },
      { table: 'senators', base: r => `/senateurs/${r.slug}`, kind: 'Sénateur·rice' },
      { table: 'presidential_candidates', base: r => `/presidentielles-2027/?candidat=${r.slug}`, kind: 'Candidat·e 2027', nameCol: 'full_name' },
      { table: 'minister_profiles', base: r => `/executif/ministre/${r.slug}`, kind: 'Gouvernement', nameCol: 'full_name' },
    ];
    for (const s of sources) {
      let q = supabase.from(s.table).select('slug, photo_url, ' + (s.nameCol || 'first_name, last_name'));
      if (s.table === 'meps') q = q.eq('sitting', true);
      if (s.table === 'presidential_candidates') q = q.eq('status', 'declared');
      if (s.nameCol) q = q.ilike(s.nameCol, name);
      else { const parts = name.split(/\s+/); q = q.ilike('last_name', parts[parts.length - 1]).ilike('first_name', parts[0]); }
      const { data } = await q.limit(1);
      if (data && data[0] && (data[0] as any).slug) return { href: s.base(data[0]), kind: s.kind, photo: (data[0] as any).photo_url || null };
    }
    return null;
  },

  // Autres fonctions/rôles d'un·e élu·e EN PARALLÈLE de son mandat (ex. eurodéputé ET
  // président d'un parti). Croise le nom avec les partis (dirigeant), le gouvernement,
  // les candidats à la présidentielle, les présidents de département et les maires.
  // Toutes les fonctions (passées/présentes) d'une personne, croisées par nom entre les tables.
  // Sert à la fiche unifiée (onglets par fonction). Inclut la fonction courante.
  // Index LÉGER des élus + partis, chargé UNE fois puis filtré côté client (insensible aux
  // accents et au découpage prénom/nom). Évite la rigidité du ilike serveur.
  getSearchIndex: async () => {
    const [deps, sens, meps, mins, cands, parties] = await Promise.all([
      supabase.from('deputies').select('slug, first_name, last_name, party, photo_url').neq('sitting', false).limit(1000),
      supabase.from('senators').select('slug, first_name, last_name, party, photo_url').neq('sitting', false).limit(1000),
      supabase.from('meps').select('slug, full_name, ep_group_code, photo_url').eq('sitting', true).limit(1000),
      supabase.from('minister_profiles').select('slug, full_name, title, photo_url').limit(1000),
      supabase.from('presidential_candidates').select('slug, full_name, photo_url').eq('status', 'declared').limit(1000),
      supabase.from('political_parties').select('slug, name').limit(1000),
    ]);
    const M = (d: any) => `${d.first_name || ""} ${d.last_name || ""}`.trim();
    return [
      ...(deps.data || []).map((d: any) => ({ label: M(d), sub: `Député·e${d.party ? " · " + d.party : ""}`, href: `/deputes/${d.slug}`, type: 'deputy', img: d.photo_url, cat: 'Élus' })),
      ...(sens.data || []).map((d: any) => ({ label: M(d), sub: `Sénateur·rice${d.party ? " · " + d.party : ""}`, href: `/senateurs/${d.slug}`, type: 'senator', img: d.photo_url, cat: 'Élus' })),
      ...(meps.data || []).map((d: any) => ({ label: d.full_name, sub: `Eurodéputé·e${d.ep_group_code ? " · " + d.ep_group_code : ""}`, href: `/eurodeputes/${d.slug}`, type: 'mep', img: d.photo_url, cat: 'Élus' })),
      ...(mins.data || []).map((d: any) => ({ label: d.full_name, sub: d.title || 'Gouvernement', href: `/executif/ministre/${d.slug}`, type: 'minister', img: d.photo_url, cat: 'Élus' })),
      ...(cands.data || []).map((d: any) => ({ label: d.full_name, sub: 'Candidat·e 2027', href: `/presidentielles-2027/?candidat=${d.slug}`, type: 'candidate', img: d.photo_url, cat: 'Élus' })),
      ...(parties.data || []).map((p: any) => ({ label: p.name, sub: 'Parti politique', href: `/partis/${p.slug}`, type: 'party', img: null, cat: 'Partis' })),
    ];
  },

  /**
   * Trouver une loi par mots-clés (RechercheLois, ouvert à tous). Chaque mot doit figurer dans
   * le titre (ou le titre court), sans tenir compte des accents : « ecole » trouve « école ».
   * Les mots vides (« loi », « la », « de »…) sont ignorés. Si aucun texte ne contient TOUS les
   * mots (« aide à mourir » alors que le titre dit « assistance médicale à mourir »), on rend les
   * textes qui en contiennent le plus (`approchant`). Les rapports d'information sont écartés.
   */
  rechercherLois: async (q: string): Promise<{ lois: LoiTrouvee[]; approchant: boolean }> => {
    const VIDES = new Set(['le', 'la', 'les', 'de', 'des', 'du', 'un', 'une', 'et', 'ou', 'en', 'au', 'aux', 'pour', 'par', 'sur', 'dans', 'avec', 'sans', 'loi', 'lois', 'projet', 'proposition', 'texte', 'visant', 'relative', 'relatif', 'portant']);
    const sansAccent = (t: string) => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    const mots = [...new Set(sansAccent(q).replace(/[’']/g, ' ').split(/[^a-z0-9]+/).filter(m => m.length > 1 && !VIDES.has(m)))].slice(0, 6);
    if (!mots.length) return { lois: [], approchant: false };
    // Motif insensible aux accents pour l'opérateur imatch (expression régulière de Postgres).
    const motif = (m: string) => m.replace(/a/g, '[aàâä]').replace(/e/g, '[eéèêë]').replace(/i/g, '[iîï]').replace(/o/g, '[oôö]').replace(/u/g, '[uùûü]').replace(/c/g, '[cç]');
    const COLS = 'id, title, short_title, text_type, status_label, latest_step_at, deposited_at';
    const base = () => supabase.from('legislative_dossiers').select(COLS).not('title', 'ilike', 'DOSSIER :%').not('title', 'ilike', '%rapport d%information%');
    const enLoi = (d: any): LoiTrouvee => ({ id: d.id, titre: d.short_title || d.title, type: d.text_type, statut: d.status_label, date: d.latest_step_at || d.deposited_at });

    let tous = base();
    for (const m of mots) tous = tous.or(`title.imatch.${motif(m)},short_title.imatch.${motif(m)}`);
    const { data } = await tous.order('latest_step_at', { ascending: false, nullsFirst: false }).limit(40);
    if (data?.length || mots.length === 1) return { lois: (data || []).map(enLoi), approchant: false };

    // Aucun texte n'a tous les mots : chaque mot cherché à part, puis les textes classés par les
    // mots qu'ils contiennent, un mot rare pesant plus qu'un mot courant (« mourir » > « aide »).
    const parMot = await Promise.all(mots.map(m => base().or(`title.imatch.${motif(m)},short_title.imatch.${motif(m)}`)
      .order('latest_step_at', { ascending: false, nullsFirst: false }).limit(60)));
    const vus = new Map<string, any>();
    const frequence = new Map<string, number>();
    mots.forEach((m, i) => { const l = parMot[i].data || []; frequence.set(m, l.length); for (const d of l) vus.set(d.id, d); });
    const score = (d: any) => { const t = sansAccent(`${d.title} ${d.short_title || ''}`); return mots.reduce((s, m) => s + (t.includes(m) ? 1 / Math.max(1, frequence.get(m) || 1) : 0), 0); };
    const tries = [...vus.values()].map(d => ({ d, s: score(d) })).filter(x => x.s > 0).sort((a, b) => b.s - a.s).slice(0, 20);
    return { lois: tries.map(x => enLoi(x.d)), approchant: tries.length > 0 };
  },

  // Recherche serveur pour les grandes tables : communes (34k) + textes de loi. Insensible à
  // la casse ; on cible le mot le plus long pour tolérer les requêtes multi-mots.
  globalSearch: async (query: string) => {
    const s = (query || "").trim();
    if (s.length < 2) return [] as { category: string; items: any[] }[];
    const token = s.split(/\s+/).sort((a, b) => b.length - a.length)[0] || s;
    const like = `%${token}%`;
    const [mayors, dossiers] = await Promise.all([
      supabase.from('mayors').select('slug, commune_name, insee_code, population').ilike('commune_name', like).limit(8),
      supabase.from('legislative_dossiers').select('id, title, short_title').ilike('title', like).limit(6),
    ]);
    const communes = (mayors.data || []).map((m: any) => ({ label: m.commune_name, sub: `Commune${m.population ? " · " + Number(m.population).toLocaleString('fr-FR') + " hab." : ""}`, href: `/local?code=${m.insee_code}&type=commune`, type: 'commune' }));
    const textes = (dossiers.data || []).map((d: any) => ({ label: d.short_title || d.title, sub: 'Texte législatif', href: `/lois/?dossier=${d.id}`, type: 'law' }));
    return [
      { category: 'Territoires', items: communes },
      { category: 'Textes de loi', items: textes },
    ].filter(g => g.items.length > 0);
  },

  getPersonRoles: async (fullName: string) => {
    const name = (fullName || "").trim();
    type Role = { label: string; kind: string; href: string; type: string };
    if (!name) return [] as Role[];
    const roles: Role[] = [];
    const push = (label: string, kind: string, href: string, type: string) => roles.push({ label, kind, href, type });

    const norm = (s: string) => (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    const target = norm(name);
    const last = name.split(/\s+/).pop() || name;

    // NB : les MAIRES sont volontairement EXCLUS de ce croisement — 34 637 maires, matchés par
    // simple nom, produisent des homonymes (ex. un sénateur renvoyé vers un maire du même nom qui
    // est une autre personne). Sans identifiant commun fiable, on ne lie pas vers une fiche maire.
    const [parties, cands, mins, deps, dep2, sen2, mep2] = await Promise.all([
      supabase.from('political_parties').select('slug, name, leader').ilike('leader', name),
      // Candidats DÉCLARÉS seulement : une fiche retirée (pressenti, non-candidat) ne doit
      // jamais afficher « Candidat·e à la présidentielle » (cas Jordan Bardella, octobre 2026).
      supabase.from('presidential_candidates').select('slug, full_name, category').eq('status', 'declared').ilike('full_name', name),
      supabase.from('minister_profiles').select('slug, full_name, title, ministry_name').ilike('full_name', name),
      supabase.from('department_presidents').select('slug, full_name, dep_name').ilike('full_name', name),
      supabase.from('deputies').select('slug, first_name, last_name').ilike('last_name', `%${last}%`),
      supabase.from('senators').select('slug, first_name, last_name').ilike('last_name', `%${last}%`),
      supabase.from('meps').select('slug, full_name').ilike('full_name', `%${name}%`),
    ]);
    for (const d of (dep2.data || []) as any[]) if (norm(`${d.first_name} ${d.last_name}`) === target) push("Député·e à l'Assemblée", 'Assemblée', `/deputes/${d.slug}`, 'deputy');
    for (const s of (sen2.data || []) as any[]) if (norm(`${s.first_name} ${s.last_name}`) === target) push('Sénateur·rice', 'Sénat', `/senateurs/${s.slug}`, 'senator');
    for (const m of (mep2.data || []) as any[]) if (norm(m.full_name) === target) push('Eurodéputé·e', 'Europe', `/eurodeputes/${m.slug}`, 'mep');
    for (const m of (mins.data || []) as any[]) push(m.title || m.ministry_name || 'Membre du gouvernement', 'Gouvernement', `/executif/ministre/${m.slug}`, 'minister');
    for (const c of (cands.data || []) as any[]) push(c.category?.startsWith('Primaire') ? `Candidat·e à la ${String(c.category).toLowerCase()}` : 'Candidat·e à la présidentielle 2027', 'Présidentielle', `/presidentielles-2027/?candidat=${c.slug}`, 'candidate');
    for (const p of (parties.data || []) as any[]) push(`Dirigeant·e — ${p.name}`, 'Parti', `/partis/${p.slug}`, 'party');
    for (const d of (deps.data || []) as any[]) push(`Président·e du conseil départemental (${d.dep_name})`, 'Département', `/departements/${d.slug}`, 'department');
    return roles;
  },

  // Retrouve le nom complet d'une personne à partir d'un type de fonction + slug (pour la fiche unifiée).
  getPersonNameBySlug: async (type: string, slug: string): Promise<string | null> => {
    if (type === 'deputy') { const d = await (api as any).getDeputyBySlug(slug); return d ? `${d.first_name} ${d.last_name}` : null; }
    if (type === 'senator') { const s = await (api as any).getSenatorBySlug(slug); return s ? `${s.first_name} ${s.last_name}` : null; }
    if (type === 'mep') { const m = await (api as any).getMepBySlug(slug); return m ? (m.full_name || `${m.first_name} ${m.last_name}`) : null; }
    if (type === 'minister') { const m = await (api as any).getMinisterBySlug(slug); return m ? m.full_name : null; }
    return null;
  },

  getParallelRoles: async (fullName: string, selfHref?: string) => {
    const base = (h: string) => (h || "").split('?')[0].replace(/\/+$/, '');
    const self = base(selfHref || "");
    return (await (api as any).getPersonRoles(fullName)).filter((r: any) => base(r.href) !== self);
  },

  // Vérifie si l'utilisateur suit déjà un élu (toutes chambres).
  checkFollowing: async (userId: string, kind: 'deputy' | 'senator' | 'mep', id: string) => {
    if (!userId || !id) return false;
    const col = kind === 'senator' ? 'senator_id' : kind === 'mep' ? 'mep_id' : 'deputy_id';
    const { data } = await supabase.from('user_follows').select('id').eq('user_id', userId).eq(col, String(id)).maybeSingle();
    return !!data;
  },

  followMep: async (userId: string, mepId: string) => {
    const { data, error } = await supabase
      .from('user_follows')
      .insert([{ user_id: userId, mep_id: String(mepId) }])
      .select()
      .single();
    if (error) { throw new Error(error.message); }
    return data;
  },

  unfollowMep: async (userId: string, mepId: string) => {
    const { error } = await supabase
      .from('user_follows')
      .delete()
      .eq('user_id', userId)
      .eq('mep_id', String(mepId));
    if (error) { throw new Error(error.message); }
    return true;
  },

  // Retire un suivi par l'identifiant de la ligne : marche pour les deux chambres,
  // sans que l'appelant ait à savoir de quel type d'élu il s'agit.
  unfollowById: async (followId: string) => {
    const { error } = await supabase.from('user_follows').delete().eq('id', followId);
    if (error) { throw new Error(error.message); }
    return true;
  },


  // Un vote précis d'un député, pour l'ouvrir depuis une alerte même quand il
  // n'est pas dans la liste (qui ne garde que les lois et articles).
  getDeputyVote: async (anId: string, scrutinId: string) => {
    if (!anId || !scrutinId) return null;
    const { data } = await supabase
      .from('deputy_votes')
      .select('*, scrutins!inner(id, numero, date_scrutin, objet, resultat, type, category, dossier_url, pour, contre, abstention, non_votant)')
      .eq('deputy_an_id', anId).eq('scrutin_id', scrutinId).maybeSingle();
    return data;
  },
  getVotesByDeputy: async (anId: string) => {
    // Note: We filter for type 'LOI' as requested, to avoid useless amendment noise.
    // 'scrutins!inner' allows filtering on the related table
    const { data, error } = await supabase
      .from('deputy_votes')
      // Mesuré : avec `group_results`, cette requête transférait 894 Ko et mettait
      // 7,3 s ; sans, 182 Ko et 3,6 s. Le détail par groupe, le résumé et l'analyse
      // ne servent QUE dans la fenêtre d'un scrutin : les charger pour mille votes
      // d'avance alourdissait chaque fiche de député. Ils sont demandés à
      // l'ouverture, par getScrutinDetail. Les quatre compteurs, eux, restent :
      // ce sont des entiers, et la liste peut vouloir les montrer.
      .select('*, scrutins!inner(id, numero, date_scrutin, objet, resultat, type, category, dossier_url, pour, contre, abstention, non_votant)')
      .eq('deputy_an_id', anId)
      .in('scrutins.type', ['LOI', 'ARTICLE'])
      .order('date_scrutin', { ascending: false })
      .limit(1000);
    
    if (error) {
      console.error("Erreur récupération votes député:", error);
      return [];
    }

    return data || [];
  },

  /**
   * Les parties lourdes d'un scrutin : résumé, analyse, détail par groupe.
   *
   * Séparées de la liste à dessein — voir getVotesByDeputy. Un seul scrutin à la
   * fois, au moment où on l'ouvre.
   */
  getScrutinDetail: async (scrutinId: string) => {
    const { data, error } = await supabase
      .from('scrutins')
      .select('id, summary, why_it_matters, group_results')
      .eq('id', scrutinId)
      .maybeSingle();
    if (error) { console.warn('getScrutinDetail:', error.message); return null; }
    return data;
  },

  /** Le scrutin public qui a tranché un amendement : totaux, résultat et vote de chaque groupe. */
  getScrutinAmendement: async (scrutinId: string) => {
    const { data } = await supabase.from('scrutins').select('id, numero, date_scrutin, resultat, pour, contre, abstention, group_results').eq('id', scrutinId).maybeSingle();
    return data as { id: string; numero: number; date_scrutin: string; resultat: string | null; pour: number; contre: number; abstention: number; group_results: any[] | null } | null;
  },

  /** Les fonctions officielles d'un élu, le journal de ce qui a changé et la date du dernier contrôle. */
  getFonctionsElu: (kind: EluKind, slug: string) => {
    const cle = `${kind}|${slug}`;
    let lecture = lecturesFonctions.get(cle);
    if (!lecture) {
      lecture = Promise.all([
        supabase.from('elus_fonctions').select('categorie, libelle, qualite, organe, depuis, important, source_url').eq('elu_kind', kind).eq('elu_slug', slug),
        supabase.from('elus_changements').select('nature, categorie, avant, apres, detecte_le').eq('elu_kind', kind).eq('elu_slug', slug).neq('nature', 'bio_corrigee').order('detecte_le', { ascending: false }).limit(6),
        supabase.from('elus_verification').select('verifie_le').eq('elu_kind', kind).maybeSingle(),
      ]).then(([f, c, v]) => ({ fonctions: (f.data || []) as (FonctionElu & { source_url: string | null })[], changements: (c.data || []) as ChangementElu[], verifieLe: (v.data?.verifie_le as string | undefined) ?? null }));
      lecturesFonctions.set(cle, lecture);
    }
    return lecture;
  },

  /** Application d'une loi : sa fiche et ses mesures (baromètre de l'Assemblée nationale). */
  getApplicationLoi: async (jorfId: string) => {
    const { data: loi } = await supabase.from('application_lois').select('*').eq('jorf_id', jorfId).maybeSingle();
    if (!loi) return null;
    const { data: mesures } = await supabase.from('application_mesures').select('*').eq('loi_jorf_id', jorfId).order('ordre').limit(500);
    return { loi: loi as LoiApplication, mesures: (mesures || []) as MesureApplication[] };
  },

  /** Les lois de l'outil Pro, filtrées ; les plus récentes d'abord, seulement celles qui attendent des mesures. */
  getLoisApplication: async (f: FiltresApplication, page: number, parPage: number) => {
    const { data, count, error } = await filtrerApplication(supabase.from('application_lois').select('*', { count: page === 0 ? 'exact' : undefined }), f)
      .order('publiee_le', { ascending: false, nullsFirst: false }).order('jorf_id').range(page * parPage, page * parPage + parPage - 1);
    if (error) throw error;
    return { lois: (data || []) as LoiApplication[], total: count ?? null };
  },

  /** Le bilan chiffré depuis une date (moins de mille lois sur une législature). */
  getLoisApplicationBilan: async (depuis: string) => {
    const { data, error } = await supabase.from('application_lois')
      .select('jorf_id, titre, publiee_le, commission, nb_mesures, nb_appliquees, nb_attente, nb_retard, maj_le').gte('publiee_le', depuis).limit(1000);
    if (error) throw error;
    return (data || []) as LoiApplication[];
  },

  /** Les mesures des lois filtrées, pour l'export CSV. */
  getMesuresExport: async (f: FiltresApplication) => {
    const lois: LoiApplication[] = [];
    for (let de = 0; ; de += 1000) {
      const { data, error } = await filtrerApplication(supabase.from('application_lois').select('jorf_id, titre, publiee_le, commission'), f)
        .order('publiee_le', { ascending: false, nullsFirst: false }).order('jorf_id').range(de, de + 999);
      if (error) throw error;
      lois.push(...((data || []) as LoiApplication[]));
      if (!data || data.length < 1000) break;
    }
    const parLoi = new Map(lois.map(l => [l.jorf_id, l]));
    const lignes: (MesureApplication & { loi_titre: string; publiee_le: string | null; commission: string | null })[] = [];
    for (let i = 0; i < lois.length; i += 100) {
      const ids = lois.slice(i, i + 100).map(l => l.jorf_id);
      for (let de = 0; ; de += 1000) {
        const { data, error } = await supabase.from('application_mesures').select('*').in('loi_jorf_id', ids).order('loi_jorf_id').order('ordre').range(de, de + 999);
        if (error) throw error;
        for (const m of (data || []) as MesureApplication[]) {
          const l = parLoi.get(m.loi_jorf_id)!;
          lignes.push({ ...m, loi_titre: l.titre, publiee_le: l.publiee_le, commission: l.commission });
        }
        if (!data || data.length < 1000) break;
      }
    }
    return lignes;
  },

  /** Un scrutin d'amendement du Sénat, aux mêmes champs que celui de l'Assemblée. */
  getScrutinAmendementSenat: async (scrutinId: string) => {
    const { data } = await supabase.from('legislative_scrutins').select('id, official_id, voted_at, result_label, for_count, against_count, abstain_count, group_results, source_url').eq('id', scrutinId).maybeSingle();
    if (!data) return null;
    const d = data as any;
    return {
      id: d.id as string, numero: Number(/(\d+)$/.exec(d.official_id || '')?.[1] || 0), date_scrutin: d.voted_at as string, resultat: d.result_label as string | null,
      pour: d.for_count as number, contre: d.against_count as number, abstention: d.abstain_count as number, group_results: d.group_results as any[] | null, source_url: d.source_url as string | null,
    };
  },

  /** Le vote de chaque sénateur sur un scrutin ; son groupe est celui du jour du vote (page officielle). */
  getVotantsSenat: async (scrutinId: string, groupes: any[] | null) => {
    const { data: votes } = await supabase.from('legislative_votes').select('voter_official_id, voter_name, position, group_code').eq('scrutin_id', scrutinId).limit(400);
    const ids = [...new Set((votes || []).map((v: any) => v.voter_official_id).filter(Boolean))];
    const slugs = new Map<string, string>();
    for (let i = 0; i < ids.length; i += 200) {
      const { data } = await supabase.from('senators').select('slug, senate_matricule').in('senate_matricule', ids.slice(i, i + 200));
      for (const d of data || []) slugs.set((d as any).senate_matricule, (d as any).slug);
    }
    const libelles = new Map((groupes || []).map((g: any) => [g.group_id, g.group_label]));
    const POSITIONS: Record<string, string> = { for: 'POUR', against: 'CONTRE', abstain: 'ABSTENTION' };
    const nom = (t: string) => t.toLowerCase().replace(/(^|[\s'’-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase());
    return (votes || []).map((v: any) => ({
      position: POSITIONS[v.position] || 'NON_VOTANT', slug: slugs.get(v.voter_official_id) || null, first_name: '', last_name: nom(v.voter_name || ''),
      party: libelles.get(v.group_code) || '',
    })).sort((a: any, b: any) => a.last_name.split(' ').pop().localeCompare(b.last_name.split(' ').pop(), 'fr'));
  },

  /** Le vote de chaque député sur un scrutin, nom et groupe compris (pour « qui a voté quoi »). */
  getVotantsScrutin: async (scrutinId: string) => {
    const { data: votes } = await supabase.from('deputy_votes').select('deputy_an_id, position').eq('scrutin_id', scrutinId).limit(700);
    const ids = [...new Set((votes || []).map((v: any) => v.deputy_an_id))];
    const deputes = new Map<string, any>();
    for (let i = 0; i < ids.length; i += 200) {
      const { data } = await supabase.from('deputies').select('an_id, slug, first_name, last_name, party').in('an_id', ids.slice(i, i + 200));
      for (const d of data || []) deputes.set(d.an_id, d);
    }
    return (votes || []).map((v: any) => ({ position: String(v.position || '').toUpperCase(), ...(deputes.get(v.deputy_an_id) || {}) }))
      .filter((v: any) => v.last_name)
      .sort((a: any, b: any) => String(a.last_name).localeCompare(String(b.last_name), 'fr'));
  },

  /**
   * Les votes d'un député sur les AMENDEMENTS (scrutins publics), par pages de 20 — la liste des
   * lois (getVotesByDeputy) les écarte. Réservé à l'affichage Premium et Pro (choix de l'éditeur).
   */
  getVotesAmendementsDepute: async (anId: string, page = 0) => {
    const { data, count } = await supabase.from('deputy_votes')
      .select('id, position, scrutin_id, date_scrutin, scrutins!inner(id, numero, date_scrutin, objet, resultat, pour, contre, abstention, type)', { count: page === 0 ? 'exact' : undefined })
      .eq('deputy_an_id', anId).eq('scrutins.type', 'AMENDEMENT')
      .order('date_scrutin', { ascending: false }).range(page * 20, page * 20 + 19);
    return { votes: (data || []) as any[], total: count ?? null };
  },

  getUserSavedItems: async (userId: string) => {
    const { data, error } = await supabase
      .from('user_saved_items')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });
    if (error) { console.error(error); return []; }
    return data || [];
  },

  saveItem: async (userId: string, itemId: string, itemType: 'scrutin' | 'law' | 'commune' | 'department' | 'region') => {
    const { data, error } = await supabase
      .from('user_saved_items')
      .upsert([{ user_id: userId, item_id: itemId, item_type: itemType }], { onConflict: 'user_id,item_id,item_type' })
      .select()
      .single();
    if (error) { throw new Error(error.message); }
    return data;
  },

  unsaveItem: async (userId: string, itemId: string, itemType: 'scrutin' | 'law' | 'commune' | 'department' | 'region') => {
    const { error } = await supabase
      .from('user_saved_items')
      .delete()
      .eq('user_id', userId)
      .eq('item_id', itemId)
      .eq('item_type', itemType);
    if (error) { throw new Error(error.message); }
    return true;
  },

  // Formulaire de contact — insert direct Supabase (site statique, pas de backend).
  // RLS autorise l'insert anon uniquement ; pas de .select() (aucune lecture publique).
  // Le message passe par la fonction Edge `contact`, qui l'enregistre ET l'envoie
  // par e-mail à l'équipe. Écrit directement dans la table, il n'arrivait dans
  // aucune boîte : personne n'était prévenu.
  sendContactMessage: async (payload: { name: string; email: string; subject: string; message: string; site_web?: string }) => {
    const { data, error } = await supabase.functions.invoke<{ ok?: boolean; error?: string }>('contact', { body: payload });
    if (error) throw new Error(error.message);
    if (data?.error) throw new Error(data.error);
    return true;
  },

  // Détail territorial (région/département/commune) en direct Supabase — remplace l'ancien
  // endpoint Express /api/comparateur/:code (backend absent sur l'hébergement statique GitHub Pages).
  // Réplique le mapping canonique du backend (routes/comparateur.ts).
  getTerritoryDetail: async (code: string, name?: string) => {
    const [{ data: territory, error: tErr }, { data: indicators, error: iErr }] = await Promise.all([
      supabase.rpc('public_territory', { p_code: code }),
      supabase.rpc('public_territory_indicators', { p_code: code, p_domain: null }),
    ]);
    if (tErr || iErr || !territory) { console.error(tErr || iErr || 'Territoire absent du référentiel'); return null; }
    const payload: any = {
      id: territory.code, name: territory.name || name, type: territory.type,
      demographie: {}, economie: {}, education: {}, sante: {}, securite: {}, logement: {}, finances: {}, environnement: {},
      source_urls: territory.source_urls || [], source_updated_at: territory.source_updated_at,
      collected_at: territory.collected_at, data_freshness: territory.data_freshness,
      quality_status: territory.quality_status, isEstimated: false,
    };
    const mappings: Record<string, [string, string]> = {
      populationTotal: ['demographie', 'populationTotal'], densite: ['demographie', 'densite'], evolution10ans: ['demographie', 'evolution10ans'], moins25ans: ['demographie', 'moins25ans'], plus65ans: ['demographie', 'plus65ans'],
      chomage: ['economie', 'chomage'], revenuMedian: ['economie', 'revenuMedian'], pauvrete: ['economie', 'pauvrete'],
      bac: ['education', 'bac'], diplomesSup: ['education', 'diplomesSup'], decrochage: ['education', 'decrochage'], education_bac_success: ['education', 'bac'],
      medecins10k: ['sante', 'medecins10k'], scoreAPL: ['sante', 'scoreAPL'], health_apl_gp: ['sante', 'scoreAPL'], esperanceVie: ['sante', 'esperanceVie'],
      atteintesPersonnes: ['securite', 'atteintesPersonnes'], atteintesBiens: ['securite', 'atteintesBiens'], security_violence_rate: ['securite', 'atteintesPersonnes'], security_theft_burglary_rate: ['securite', 'atteintesBiens'],
      prixM2: ['logement', 'prixM2'], logementsSociaux: ['logement', 'logementsSociaux'], proprietaires: ['logement', 'proprietaires'], housing_sale_price_m2: ['logement', 'prixM2'], housing_social_share: ['logement', 'logementsSociaux'],
      budgetHabitant: ['finances', 'budgetHabitant'], endettement: ['finances', 'endettement'], investissement: ['finances', 'investissement'],
      qualiteAir: ['environnement', 'qualiteAir'], surfaceNaturelle: ['environnement', 'surfaceNaturelle'], risques: ['environnement', 'risques'], environment_atmo_mean_index: ['environnement', 'qualiteAir'], environment_risk_exposure_level: ['environnement', 'risques'], environment_major_risk_count: ['environnement', 'nombreRisques'],
    };
    const newest = new Map<string, any>();
    for (const indicator of (indicators || []) as any[]) {
      const current = newest.get(indicator.indicator_code);
      if (!current || indicator.reference_year > current.reference_year) newest.set(indicator.indicator_code, indicator);
    }
    payload.indicator_provenance = {};
    // Provenance par case affichée (« securite.atteintesBiens ») : plusieurs codes
    // alimentent parfois la même case (INSEE 2022 et SSMSI 2025 pour les vols).
    // La plus récente l'emporte, au lieu de dépendre de l'ordre de lecture, et la
    // case garde la source et l'année du chiffre réellement montré.
    payload.provenance = {};
    for (const [icode, indicator] of newest) {
      const mapping = mappings[icode];
      if (!mapping) continue;
      const slot = `${mapping[0]}.${mapping[1]}`;
      const provenance = { reference_year: indicator.reference_year, unit: indicator.unit, methodology_version: indicator.methodology_version, source_urls: indicator.source_urls, quality_status: indicator.quality_status };
      payload.indicator_provenance[icode] = provenance;
      payload.source_urls.push(...(indicator.source_urls || []));
      const held = payload.provenance[slot];
      if (held && held.reference_year >= indicator.reference_year) continue;
      payload[mapping[0]][mapping[1]] = indicator.value;
      payload.provenance[slot] = provenance;
    }
    payload.source_urls = [...new Set(payload.source_urls)];
    payload.sources = payload.source_urls.join(' | ');
    return payload;
  },

  /**
   * Le renouvellement du Sénat : où en est-on, et qui a été élu.
   *
   * Une seule ligne d'état est lue d'abord — elle dit la phase, les
   * circonscriptions qui votent et le solde des groupes. Le détail siège par
   * siège n'est demandé que si le scrutin a rendu son verdict : avant, il
   * n'existe pas, et le télécharger serait un aller-retour pour rien.
   *
   * Tout est alimenté par scripts/update-senate-election.ts depuis l'open data
   * du Sénat. La page n'a donc rien d'écrit en dur : elle affiche ce que la
   * liste officielle dit au moment où on la consulte.
   */
  getSenateElection: async (electionDate = '2026-09-27') => {
    const { data: status, error } = await supabase
      .from('senate_election_status')
      .select('*')
      .eq('election_date', electionDate)
      .maybeSingle();
    // Tant que la migration n'est pas appliquée, la page doit rester lisible :
    // elle retombe alors sur son affichage d'avant-scrutin.
    if (error || !status) return { status: null as any, results: [] as any[] };

    if (status.phase !== 'resultats') return { status, results: [] as any[] };

    const { data: results } = await supabase
      .from('senate_election_results')
      .select('dept_code, constituency, full_name, first_name, last_name, slug, photo_url, nuance, nuance_color, outcome, seats, electors, ballot')
      .eq('election_date', electionDate)
      .order('last_name');
    return { status, results: (results || []) as any[] };
  }

};
