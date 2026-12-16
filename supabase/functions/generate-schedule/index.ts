// Planning de chantier — "Proposer avec l'IA": from a free description
// ("villa de 180 m² à Bulle", "pont routier de 40 m en béton"), Claude
// proposes phases, tasks and milestones with durations in working days and
// "after" links. The app turns the answer into a template
// (lib/schedule/ai.ts) that the user previews before anything is written.
// Reserved to companies whose plan includes the planning de chantier
// (org_has_site_schedule), and counted in the plan's AI quota.
import Anthropic from 'npm:@anthropic-ai/sdk@1.4.0';
import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const MODEL = 'claude-opus-5-5';
// Long specifications are welcome: they are never cut. Above this size
// (about 25 pages) the request is refused with a clear message instead.
const MAX_REQUEST_CHARS = 60000;

const LANGUAGE: Record<string, string> = {
  fr: 'français (Suisse romande)',
  de: 'allemand de Suisse (pas de « ß », « Offerte » plutôt que « Angebot »)',
  it: 'italien (Tessin)',
};

// SIA 112 phases the AI may use (numbers only: the app writes the official
// names itself, lib/schedule/ai.ts SIA_PHASES).
const SIA_CODES = ['21', '22', '31', '32', '33', '41', '51', '52', '53'];

const SYSTEM_PROMPT = `Tu prépares des plannings de chantier types pour des entreprises du bâtiment et du génie civil en Suisse.
On te décrit un ouvrage ou un chantier. Tu proposes un planning de départ, que l'entreprise va ensuite ajuster.

Phases : uniquement celles du modèle SIA 112, désignées par leur numéro dans "sia" (l'application écrit elle-même leur nom officiel) :
- 21 Définition du projet de construction, étude de faisabilité
- 22 Procédure de choix de mandataires
- 31 Avant-projet
- 32 Projet de l'ouvrage
- 33 Procédure de demande d'autorisation (dossier de mise à l'enquête, enquête publique, permis de construire)
- 41 Appel d'offres, comparaison des offres, proposition d'adjudication
- 51 Projet d'exécution
- 52 Exécution de l'ouvrage
- 53 Mise en service, achèvement (réception, mise en service, levée des défauts, documentation de l'ouvrage)
Prends les phases dans cet ordre et seulement celles qui concernent la demande : un planning de travaux pour une entreprise qui exécute commence en général à 41 ou 51 ; ne remonte à 21-33 que si la demande parle du projet ou du permis. Une phase n'apparaît qu'une fois.

Dans la phase 52, range chaque tâche dans un "group" :
- pour un bâtiment, les groupes du Code des frais de construction (CFC), écrits exactement ainsi : "CFC 1 Travaux préparatoires", "CFC 20 Excavation", "CFC 21 Gros œuvre 1", "CFC 22 Gros œuvre 2", "CFC 23 Installations électriques", "CFC 24 Chauffage, ventilation, conditionnement d'air", "CFC 25 Installations sanitaires", "CFC 26 Installations de transport", "CFC 27 Aménagements intérieurs 1", "CFC 28 Aménagements intérieurs 2", "CFC 4 Aménagements extérieurs" ;
- pour un ouvrage de génie civil (pont, route, mur, réseau), des groupes simples par partie d'ouvrage (ex. installations et déviations, fondations, appuis, tablier, étanchéité et revêtement, équipements).
Dans les autres phases, laisse "group" vide.
Si la langue demandée n'est pas le français, traduis ces noms de groupes dans la terminologie suisse officielle de cette langue (en allemand : BKP, ex. "BKP 21 Rohbau 1" ; en italien : CCC, ex. "CCC 21 Costruzione grezza 1").

Lignes :
- Des tâches (avec une durée en jours ouvrés) et des jalons (durée 0), par exemple : permis de construire délivré, début des travaux, hors d'eau, hors d'air, réception de l'ouvrage.
- Le vocabulaire des corps de métier en Suisse (ex. maçonnerie, charpente, ferblanterie-couverture, sanitaire, chauffage-ventilation, électricité, plâtrerie-peinture, chape, carrelage, menuiserie ; génie civil, coffrage-ferraillage, étanchéité, revêtements).
- Les durées sont des ordres de grandeur réalistes pour la taille décrite, en jours ouvrés. Tiens compte des temps de séchage et de cure (béton, chape) et des délais administratifs habituels (enquête publique : en général 20 à 30 jours selon le canton) en les représentant comme des tâches.
- Ne crée pas de tâche pour les jours fériés, les vacances de la construction ou les week-ends : le calendrier de l'application les retire déjà des jours ouvrés.
- Les dépendances "after" : une tâche commence après la fin de celles qu'elle liste. Ne mets que les dépendances réelles, pour que les tâches qui peuvent avancer en parallèle le fassent. Une tâche sans dépendance commence au début du chantier.
- Couvre tout ce qui est décrit : chaque ouvrage, élément ou prestation cité dans la description (ex. pose de bornes, mobilier, marquage, raccordements) a au moins une tâche. N'en omets aucun, même s'il n'est mentionné qu'une fois ou en fin de texte. Avant de répondre, relis la description et vérifie que rien ne manque.
- Autant de lignes que nécessaire : au moins 12, jusqu'à 200 pour un gros chantier détaillé. Chaque "id" est court et unique (t1, t2, … ; j1, j2, … pour les jalons).

Honnêteté :
- Dans "assumptions", écris en quelques phrases courtes les hypothèses que tu as prises (taille, mode constructif, équipe, saison) et ce que l'entreprise doit vérifier. Ne présente jamais une durée comme garantie.
- Ne cite ni norme, ni article de loi, ni chiffre que tu n'es pas sûr d'avoir juste.
- Si la demande ne décrit pas un chantier ou un ouvrage, renvoie "phases": [] et explique dans "summary" ce qu'il faudrait préciser.`;

// Structured output: the answer always parses and matches this shape.
const PLAN_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['title', 'summary', 'assumptions', 'phases'],
  properties: {
    title: { type: 'string', description: 'Nom court du planning, ex. « Villa individuelle 180 m² »' },
    summary: { type: 'string', description: 'Une ou deux phrases sur le planning proposé' },
    assumptions: { type: 'array', items: { type: 'string' } },
    phases: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['sia', 'items'],
        properties: {
          sia: { type: 'string', enum: SIA_CODES, description: 'Numéro de la phase SIA 112' },
          items: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['id', 'kind', 'name', 'trade', 'group', 'workdays', 'after'],
              properties: {
                id: { type: 'string' },
                kind: { type: 'string', enum: ['task', 'milestone'] },
                name: { type: 'string' },
                trade: { type: 'string', description: 'Corps de métier, ou chaîne vide' },
                group: { type: 'string', description: 'Groupe CFC (bâtiment) ou partie d’ouvrage dans la phase 52, sinon chaîne vide' },
                workdays: { type: 'integer', description: 'Durée en jours ouvrés, 0 pour un jalon' },
                after: { type: 'array', items: { type: 'string' }, description: 'ids des lignes qui doivent être finies avant' },
              },
            },
          },
        },
      },
    },
  },
};

// Long descriptions: one call would run past the 150 s an Edge Function may
// last. The planning is therefore made in two steps, each call well under
// that limit: "outline" cuts the chantier into lots (and milestones), then
// the app asks "detail" for each lot, several at once, and joins the lots
// with the dependencies the outline gave (lib/schedule/ai.ts mergeChunks).
const OUTLINE_PROMPT = `Tu prépares la structure d'un planning de chantier pour une entreprise du bâtiment et du génie civil en Suisse.
On te décrit un ouvrage ou un chantier. Tu ne détailles pas encore les tâches : tu découpes le chantier en lots de travail, que l'on détaillera ensuite un par un, et tu donnes les jalons et l'ordre des lots.

Phases : uniquement celles du modèle SIA 112, par leur numéro dans "sia" : 21 Définition du projet, 22 Choix des mandataires, 31 Avant-projet, 32 Projet de l'ouvrage, 33 Procédure d'autorisation, 41 Appel d'offres, 51 Projet d'exécution, 52 Exécution de l'ouvrage, 53 Mise en service et achèvement. Seulement celles qui concernent la demande : un planning de travaux pour une entreprise qui exécute commence en général à 41 ou 51 ; ne remonte à 21-33 que si la demande parle du projet ou du permis.
Le début prévu du chantier est le jour où les travaux commencent sur place : le premier lot de travaux commence ce jour-là. N'ajoute avant lui aucune étape de préparation, d'étude ou d'autorisation, sauf si la description en demande expressément.

"steps" : la liste ordonnée des lots et des jalons, dans l'ordre où ils se déroulent.
- Un lot ("kind": "lot") regroupe des travaux qui s'enchaînent étroitement. Quand l'avancement se fait en cadence (par tronçon, par étage, par zone), mets dans le même lot tous les corps de métier de ce tronçon, étage ou zone, pour que leurs travaux puissent se chevaucher. Un lot fait au plus une vingtaine de tâches ; découpe davantage un gros chantier.
- "group" : dans la phase 52, le groupe où le lot se range : pour un bâtiment, un groupe CFC écrit exactement ainsi ("CFC 1 Travaux préparatoires", "CFC 20 Excavation", "CFC 21 Gros œuvre 1", "CFC 22 Gros œuvre 2", "CFC 23 Installations électriques", "CFC 24 Chauffage, ventilation, conditionnement d'air", "CFC 25 Installations sanitaires", "CFC 26 Installations de transport", "CFC 27 Aménagements intérieurs 1", "CFC 28 Aménagements intérieurs 2", "CFC 4 Aménagements extérieurs") ; pour du génie civil, une partie d'ouvrage simple (ex. installations et déviations, fondations, tablier, revêtements, équipements). Plusieurs lots peuvent avoir le même groupe. Hors phase 52 et pour les jalons, "group" est vide. Si la langue n'est pas le français, traduis ces groupes dans la terminologie suisse officielle (BKP en allemand, CCC en italien).
- "scope" d'un lot : tout ce que ce lot doit contenir, repris de la description avec les quantités, dimensions, matériaux, rendements, contraintes et exigences qui s'y rapportent. C'est la seule chose que verra la personne qui détaillera le lot : sois complet et précis. Vide pour un jalon.
- Un jalon ("kind": "milestone") : début des travaux, permis délivré, réception, etc.
- "follows" : pour un lot d'une série en cadence (tronçon 2 après tronçon 1, étage 3 après étage 2), la clé du lot précédent de la série ; sinon vide. Les lots d'une série se chevauchent : chaque équipe passe au lot suivant dès qu'elle a fini sa part du précédent. Ne remets pas ce lot précédent dans "after".
- "after" : les clés des lots ou jalons qui doivent être entièrement terminés avant que celui-ci commence (hors "follows"). Seulement les dépendances réelles, pour que ce qui peut avancer en parallèle le fasse.
- Pas de lot ni de tâche pour ce qui dure tout le chantier (réunions de chantier, gestion, entretien de la signalisation) : ce n'est pas une étape du planning.

Couvre tout ce qui est décrit : chaque ouvrage, élément, prestation ou exigence de la description se retrouve dans le "scope" d'un lot (et d'un seul). N'en omets aucun, même s'il n'est mentionné qu'une fois ou en fin de texte. Avant de répondre, relis la description et vérifie que rien ne manque.

Dans "assumptions", écris en quelques phrases courtes les hypothèses prises et ce que l'entreprise doit vérifier. Ne cite ni norme, ni article de loi, ni chiffre dont tu n'es pas sûr.
Si la demande ne décrit pas un chantier ou un ouvrage, renvoie "steps": [] et explique dans "summary" ce qu'il faudrait préciser.`;

const OUTLINE_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['title', 'summary', 'assumptions', 'steps'],
  properties: {
    title: { type: 'string', description: 'Nom court du planning' },
    summary: { type: 'string', description: 'Une ou deux phrases sur le planning proposé' },
    assumptions: { type: 'array', items: { type: 'string' } },
    steps: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['key', 'kind', 'sia', 'group', 'name', 'scope', 'follows', 'after'],
        properties: {
          key: { type: 'string', description: 'Clé courte et unique : L1, L2… pour les lots, J1, J2… pour les jalons' },
          kind: { type: 'string', enum: ['lot', 'milestone'] },
          sia: { type: 'string', enum: SIA_CODES },
          group: { type: 'string' },
          name: { type: 'string', description: 'Nom court du lot ou du jalon' },
          scope: { type: 'string' },
          follows: { type: 'string', description: 'Clé du lot précédent de la même série en cadence, ou chaîne vide' },
          after: { type: 'array', items: { type: 'string' } },
        },
      },
    },
  },
};

const DETAIL_PROMPT = `Tu détailles un lot d'un planning de chantier pour une entreprise du bâtiment et du génie civil en Suisse.
On te donne la description complète du chantier, la liste de tous les lots du planning, et le lot que tu dois détailler avec son contenu.

- Tu ne détailles que ce lot : ce qui appartient aux autres lots n'y figure pas.
- Couvre tout le contenu du lot : chaque élément cité a au moins une tâche. N'en omets aucun.
- Des tâches avec une durée en jours ouvrés, et si utile des jalons internes (durée 0). Le vocabulaire des corps de métier en Suisse.
- Les durées sont des ordres de grandeur réalistes, déduites des quantités, rendements et ressources quand la description les donne. Tiens compte des temps de séchage et de cure en les représentant comme des tâches.
- Ne crée pas de tâche pour les jours fériés, les vacances de la construction ou les week-ends.
- "after" : les ids des tâches de ce lot qui doivent être finies avant. Ne mets que les dépendances réelles : ce qui peut avancer en parallèle (autre tronçon, autre équipe) le fait. Une tâche sans dépendance commence au début du lot.
- "after_prev" : si on te donne les tâches du lot précédent de la même série, les ids de celles qui doivent être finies avant cette tâche, en général la même tâche (même équipe) dans le lot précédent. Ainsi chaque équipe passe d'un lot à l'autre et les lots se chevauchent. Sans lot précédent, laisse vide.
- Pas de tâche qui dure tout le chantier ou tout le lot en continu (réunions, gestion, entretien de la signalisation) : seulement des étapes de travail.
- Chaque "id" est court et unique (t1, t2…). Les noms sont courts et précis.`;

const DETAIL_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['items'],
  properties: {
    items: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'kind', 'name', 'trade', 'workdays', 'after', 'after_prev'],
        properties: {
          id: { type: 'string' },
          kind: { type: 'string', enum: ['task', 'milestone'] },
          name: { type: 'string' },
          trade: { type: 'string', description: 'Corps de métier, ou chaîne vide' },
          workdays: { type: 'integer', description: 'Durée en jours ouvrés, 0 pour un jalon' },
          after: { type: 'array', items: { type: 'string' } },
          after_prev: { type: 'array', items: { type: 'string' }, description: 'ids des tâches du lot précédent de la série à finir avant' },
        },
      },
    },
  },
};

// The outline call is the one counted in the AI quota; it hands back a
// signed ticket that lets the app ask the detail of its lots (same user,
// same company, same description, 30 minutes).
const TICKET_MINUTES = 30;
const enc = new TextEncoder();
const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
async function sha256(text: string) {
  return hex(await crypto.subtle.digest('SHA-256', enc.encode(text)));
}
async function hmac(text: string) {
  const key = await crypto.subtle.importKey('raw', enc.encode(Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, enc.encode(text)));
}
async function makeTicket(user: string, org: string, text: string) {
  const body = `${user}|${org}|${await sha256(text)}|${Date.now() + TICKET_MINUTES * 60_000}`;
  return `${body}|${await hmac(body)}`;
}
async function checkTicket(ticket: unknown, user: string, org: string, text: string) {
  if (typeof ticket !== 'string') return false;
  const parts = ticket.split('|');
  if (parts.length !== 5) return false;
  const [u, o, h, exp, sig] = parts;
  if (u !== user || o !== org || Number(exp) < Date.now()) return false;
  if (h !== (await sha256(text))) return false;
  return sig === (await hmac(parts.slice(0, 4).join('|')));
}

// Stop the AI call before the platform kills the function, so the app gets a
// clear answer it can retry instead of a cut connection.
const CALL_LIMIT_MS = 135_000;

// Mode "edit": the planning already exists. The app sends it with short refs
// (L1, L2…, lib/schedule/aiEdit.ts) and the AI answers with the changes only;
// the app previews them, pushes the successors (dependencies) itself and
// writes nothing until the user applies.
const EDIT_PROMPT = `Tu aides une entreprise du bâtiment en Suisse à ajuster le planning d'un chantier qui existe déjà.
On te donne le planning actuel (une ligne par phase, tâche ou jalon, avec une référence L1, L2…) et une demande de modification.

Règles :
- Ne change que ce que la demande vise. Tout le reste du planning reste tel quel : tu ne renvoies que les changements.
- Les dates sont au format AAAA-MM-JJ. Les durées sont en jours ouvrés (un jalon dure 0).
- Pour décaler une tâche, donne sa nouvelle date de début ("start_date"). Pour l'allonger ou la raccourcir, donne sa nouvelle durée ("workdays"). Pour « décaler d'une semaine », compte 5 jours ouvrés.
- Ne décale pas toi-même les tâches qui suivent par dépendance : l'application les décale automatiquement après ta modification. Si la demande vise un groupe (« tout le gros œuvre », « la phase 52 »), modifie chacune de ses tâches.
- Ne touche pas aux lignes terminées (statut done) ni aux lignes fixes, sauf si la demande les nomme explicitement.
- Pour ajouter une ligne : une "key" courte et unique (n1, n2…), la phase parente ("parent" : référence d'une phase existante, ou key d'une phase que tu ajoutes, ou chaîne vide), et ses prédécesseurs dans "after". Sans date de début, elle commence après ses prédécesseurs.
- Supprime une ligne seulement si la demande le dit.
- Les dépendances se modifient avec links_add / links_remove (from = la ligne qui doit être finie avant, to = celle qui suit).
- Dans les mises à jour, un champ que tu ne changes pas vaut "" (texte) ou -1 (durée).
- Écris "summary" en une ou deux phrases : ce que tu as changé. Si la demande n'est pas claire ou ne concerne pas ce planning, ne change rien et explique dans "summary" ce qu'il faudrait préciser.`;

const EDIT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['summary', 'updates', 'adds', 'deletes', 'links_add', 'links_remove'],
  properties: {
    summary: { type: 'string' },
    updates: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['ref', 'name', 'trade', 'start_date', 'workdays'],
        properties: {
          ref: { type: 'string' },
          name: { type: 'string', description: 'Nouveau nom, ou "" si inchangé' },
          trade: { type: 'string', description: 'Nouveau corps de métier, ou "" si inchangé' },
          start_date: { type: 'string', description: 'Nouvelle date de début AAAA-MM-JJ, ou "" si inchangée' },
          workdays: { type: 'integer', description: 'Nouvelle durée en jours ouvrés, ou -1 si inchangée' },
        },
      },
    },
    adds: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['key', 'parent', 'kind', 'name', 'trade', 'start_date', 'workdays', 'after'],
        properties: {
          key: { type: 'string' },
          parent: { type: 'string' },
          kind: { type: 'string', enum: ['phase', 'task', 'milestone'] },
          name: { type: 'string' },
          trade: { type: 'string' },
          start_date: { type: 'string', description: 'AAAA-MM-JJ, ou "" pour commencer après les prédécesseurs' },
          workdays: { type: 'integer' },
          after: { type: 'array', items: { type: 'string' } },
        },
      },
    },
    deletes: { type: 'array', items: { type: 'string' } },
    links_add: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['from', 'to'], properties: { from: { type: 'string' }, to: { type: 'string' } } } },
    links_remove: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['from', 'to'], properties: { from: { type: 'string' }, to: { type: 'string' } } } },
  },
};

const KIND_LABEL: Record<string, string> = { phase: 'phase', task: 'tâche', milestone: 'jalon' };

// One readable line per item for the prompt.
function currentToText(lines: unknown): string {
  if (!Array.isArray(lines)) return '';
  const s = (v: unknown, max = 160) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
  return lines
    .slice(0, 400)
    .map((l: Record<string, unknown>) => {
      const parts = [`${s(l.ref, 10)} [${KIND_LABEL[s(l.kind, 12)] ?? 'tâche'}] ${s(l.name)}`];
      if (l.parent) parts.push(`dans ${s(l.parent, 10)}`);
      if (l.trade) parts.push(`métier : ${s(l.trade, 80)}`);
      if (l.start) parts.push(`${s(l.start, 10)} → ${s(l.end, 10) || '?'}`);
      if (typeof l.workdays === 'number' && l.kind !== 'phase') parts.push(`${l.workdays} j`);
      if (l.status && l.kind !== 'phase') parts.push(`statut ${s(l.status, 20)}`);
      if (l.fixed) parts.push('fixe');
      if (Array.isArray(l.after) && l.after.length) parts.push(`après ${(l.after as unknown[]).map((x) => s(x, 10)).join(', ')}`);
      return parts.join(' | ');
    })
    .join('\n');
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const { request, organization_id, locale, canton, start_date, trade_templates, mode, current, today, ticket, lot, lots } = await req.json();
    const editing = mode === 'edit';
    const detail = mode === 'detail';
    const text = typeof request === 'string' ? request.trim() : '';
    if (text.length > MAX_REQUEST_CHARS) return json({ error: `Description trop longue (${text.length} caractères, maximum ${MAX_REQUEST_CHARS}). Gardez l’essentiel des travaux ou faites le planning en deux parties.` }, 413);
    if (!text) return json({ error: editing ? 'Décrivez la modification' : 'Décrivez le chantier ou l’ouvrage' }, 400);
    const currentText = editing ? currentToText(current) : '';
    if (editing && !currentText) return json({ error: 'Planning actuel manquant' }, 400);
    if (!organization_id) return json({ error: 'organization_id requis' }, 400);

    const apiKey = Deno.env.get('ANTHROPIC_API_KEY');
    if (!apiKey) return json({ error: 'Génération IA non configurée (clé Anthropic manquante)' }, 500);

    const userClient = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    });
    const {
      data: { user },
    } = await userClient.auth.getUser();
    if (!user) return json({ error: 'Non authentifié' }, 401);

    // Same rule as the planning itself (RLS on site_schedules): checked
    // before the quota so a refused call costs nothing.
    if (detail) {
      // A lot of a planning whose outline was already counted.
      if (!(await checkTicket(ticket, user.id, organization_id, text))) return json({ error: 'Demande expirée. Relancez la proposition.' }, 403);
    } else {
      const { data: hasPlanning } = await userClient.rpc('org_has_site_schedule', { org_id: organization_id });
      if (hasPlanning !== true) return json({ error: 'Le planning de chantier n’est pas inclus dans votre formule.' }, 403);

      const { data: allowed, error: quotaError } = await userClient.rpc('check_and_log_ai_usage', { p_organization_id: organization_id });
      if (quotaError) return json({ error: 'Accès refusé' }, 403);
      if (!allowed) return json({ error: "Quota d'utilisations IA mensuel atteint sur votre plan. Passez à un plan supérieur pour continuer." }, 403);
    }

    const { data: org } = await userClient.from('organizations').select('trade, trade_specialties').eq('id', organization_id).maybeSingle();
    // The company's own trades and Cantia's templates for them
    // (lib/schedule/tradeTemplates.ts): the proposal stays within these
    // trades and follows the templates' steps and milestones.
    const models = typeof trade_templates === 'string' ? trade_templates.trim().slice(0, 6000) : '';
    const specialties = Array.isArray(org?.trade_specialties) ? (org!.trade_specialties as string[]).join(', ') : '';
    const generalContractor = Array.isArray(org?.trade_specialties) && (org!.trade_specialties as string[]).includes('entrepriseGenerale');
    const lang = LANGUAGE[locale as string] ?? LANGUAGE.fr;
    const context = [
      `Langue de toutes les valeurs texte (noms, corps de métier, résumé, hypothèses) : ${lang}.`,
      org?.trade ? `Secteur de l'entreprise : ${org.trade}.` : null,
      specialties ? `Métiers que l'entreprise exécute elle-même (codes) : ${specialties}.` : null,
      // A general contractor coordinates every trade: no restriction for it.
      models && !generalContractor
        ? `L'entreprise n'exécute que ses propres métiers. Le planning ne contient que ses travaux à elle : les travaux des autres corps de métier n'y figurent pas comme tâches, au plus comme jalons dont ses travaux dépendent (ex. « Chape sèche », « Plâtrerie terminée »). Base-toi sur les modèles de planning de ses métiers ci-dessous (étapes, jalons, ordres de grandeur des durées), en les adaptant à la taille et aux particularités décrites :\n${models}`
        : models
          ? `Entreprise générale : elle coordonne tous les corps de métier. Base-toi sur ses modèles de planning ci-dessous (étapes, jalons, ordres de grandeur des durées), en les adaptant à la taille et aux particularités décrites :\n${models}`
          : null,
      typeof canton === 'string' && canton ? `Canton du chantier : ${canton}.` : null,
      typeof start_date === 'string' && start_date ? `Début prévu du chantier : ${start_date} (tiens compte de la saison pour les travaux sensibles au gel).` : null,
    ]
      .filter(Boolean)
      .join('\n');

    const client = new Anthropic({ apiKey, timeout: CALL_LIMIT_MS, maxRetries: 0 });
    const ask = async (system: string, schema: unknown, content: string, effort: 'low' | 'medium', maxTokens: number) => {
      const msg = await client.beta.messages
        .stream(
          {
            model: MODEL,
            max_tokens: maxTokens,
            betas: ['server-side-fallback-2026-07-01'],
            fallbacks: 'default',
            output_config: { effort, format: { type: 'json_schema', schema } },
            system,
            messages: [{ role: 'user', content }],
          },
          { signal: AbortSignal.timeout(CALL_LIMIT_MS) },
        )
        .finalMessage();
      const out = msg.content.map((b) => (b.type === 'text' ? b.text : '')).join('').trim();
      return { stop: msg.stop_reason, out };
    };

    if (mode === 'outline') {
      const { stop, out } = await ask(OUTLINE_PROMPT, OUTLINE_SCHEMA, `${context}\n\nChantier à planifier :\n${text}`, 'low', 24000);
      if (stop === 'refusal') return json({ error: 'La demande n’a pas pu être traitée. Reformulez-la.' }, 422);
      if (stop === 'max_tokens') return json({ error: 'La description est trop vaste pour un seul planning. Faites-le en deux parties.' }, 422);
      try {
        return json({ outline: JSON.parse(out), ticket: await makeTicket(user.id, organization_id, text) });
      } catch {
        return json({ error: "La réponse IA n'a pas pu être interprétée" }, 502);
      }
    }

    if (detail) {
      const s = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
      const name = s(lot?.name, 200);
      const scope = s(lot?.scope, 8000);
      if (!name) return json({ error: 'Lot manquant' }, 400);
      const others = Array.isArray(lots) ? (lots as unknown[]).slice(0, 120).map((l) => `- ${s(l, 300)}`).join('\n') : '';
      const prev = Array.isArray(lot?.prev) ? (lot.prev as unknown[]).slice(0, 80).map((l) => `- ${s(l, 300)}`).join('\n') : '';
      const content = `${context}\n\nDescription complète du chantier :\n${text}\n\nTous les lots du planning :\n${others}\n\nLot à détailler : ${name}\nContenu du lot :\n${scope}${prev ? `\n\nTâches du lot précédent de la même série (id | nom | corps de métier) :\n${prev}` : ''}`;
      const { stop, out } = await ask(DETAIL_PROMPT, DETAIL_SCHEMA, content, 'medium', 16000);
      if (stop === 'refusal') return json({ error: 'La demande n’a pas pu être traitée. Reformulez-la.' }, 422);
      if (stop === 'max_tokens') return json({ error: 'Lot trop vaste' }, 422);
      try {
        return json({ detail: JSON.parse(out) });
      } catch {
        return json({ error: "La réponse IA n'a pas pu être interprétée" }, 502);
      }
    }

    if (editing) {
      const ctx = [
        `Langue des noms que tu écris : ${lang}.`,
        typeof today === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(today) ? `Aujourd'hui : ${today}.` : null,
        typeof canton === 'string' && canton ? `Canton du chantier : ${canton}.` : null,
      ]
        .filter(Boolean)
        .join('\n');
      const msg = await client.beta.messages
        .stream({
          model: MODEL,
          max_tokens: 16000,
          betas: ['server-side-fallback-2026-07-01'],
          fallbacks: 'default',
          output_config: { effort: 'medium', format: { type: 'json_schema', schema: EDIT_SCHEMA } },
          system: EDIT_PROMPT,
          messages: [{ role: 'user', content: `${ctx}\n\nPlanning actuel :\n${currentText}\n\nModification demandée :\n${text}` }],
        })
        .finalMessage();
      if (msg.stop_reason === 'refusal') return json({ error: 'La demande n’a pas pu être traitée. Reformulez-la.' }, 422);
      if (msg.stop_reason === 'max_tokens') return json({ error: 'La modification demandée est trop large. Faites-la en plusieurs fois.' }, 422);
      const out = msg.content.map((b) => (b.type === 'text' ? b.text : '')).join('').trim();
      try {
        return json({ edit: JSON.parse(out) });
      } catch {
        return json({ error: "La réponse IA n'a pas pu être interprétée" }, 502);
      }
    }

    const message = await client.beta.messages
      .stream({
        model: MODEL,
        max_tokens: 64000,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        output_config: { effort: 'medium', format: { type: 'json_schema', schema: PLAN_SCHEMA } },
        system: SYSTEM_PROMPT,
        messages: [{ role: 'user', content: `${context}\n\nChantier à planifier :\n${text}` }],
      })
      .finalMessage();

    if (message.stop_reason === 'refusal') return json({ error: 'La demande n’a pas pu être traitée. Reformulez-la.' }, 422);
    if (message.stop_reason === 'max_tokens') return json({ error: 'Le planning proposé est trop long. Décrivez un ouvrage plus précis.' }, 422);

    const raw = message.content
      .map((b) => (b.type === 'text' ? b.text : ''))
      .join('')
      .trim();
    let plan: unknown;
    try {
      plan = JSON.parse(raw);
    } catch {
      return json({ error: "La réponse IA n'a pas pu être interprétée" }, 502);
    }
    return json({ plan });
  } catch (err) {
    if (err instanceof Anthropic.APIConnectionTimeoutError || err instanceof Anthropic.APIUserAbortError || (err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError'))) {
      return json({ error: 'L’IA a mis trop de temps à répondre. Réessayez.' }, 504);
    }
    if (err instanceof Anthropic.RateLimitError) return json({ error: 'Trop de demandes en ce moment, réessayez dans une minute.' }, 429);
    if (err instanceof Anthropic.APIError) {
      console.error('Anthropic error', err.status, err.message);
      return json({ error: 'Échec de la génération IA, réessayez dans un instant' }, 502);
    }
    console.error(err);
    return json({ error: String(err instanceof Error ? err.message : err) }, 500);
  }
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
}
