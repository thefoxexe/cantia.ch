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
    const { request, organization_id, locale, canton, start_date, trade_templates, mode, current, today } = await req.json();
    const editing = mode === 'edit';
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
    const { data: hasPlanning } = await userClient.rpc('org_has_site_schedule', { org_id: organization_id });
    if (hasPlanning !== true) return json({ error: 'Le planning de chantier n’est pas inclus dans votre formule.' }, 403);

    const { data: allowed, error: quotaError } = await userClient.rpc('check_and_log_ai_usage', { p_organization_id: organization_id });
    if (quotaError) return json({ error: 'Accès refusé' }, 403);
    if (!allowed) return json({ error: "Quota d'utilisations IA mensuel atteint sur votre plan. Passez à un plan supérieur pour continuer." }, 403);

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

    const client = new Anthropic({ apiKey });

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
