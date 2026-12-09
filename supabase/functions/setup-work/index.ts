import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';
import * as XLSX from 'npm:xlsx@0.18.5';
import { unzipSync, strFromU8 } from 'npm:fflate@0.8.2';
import { initWasm, Resvg } from 'npm:@resvg/resvg-wasm@2.6.2';

// Mise en route, phase 2 (docs/mise-en-route.md): the back-office work on a
// customer's company. Platform admins only; every write into the customer's
// data also needs the access the customer granted (setup_access_grants,
// 14 days, revocable), and is written to setup_actions, which the customer
// reads as its delivery summary.
//
// Actions (body.action):
// - unpack {order_id}: opens the zips the customer sent into their files
//   (in batches: call again while « remaining » > 0).
// - triage {order_id}: gives every file a chapter and a short summary
//   (in batches, same), then plan {order_id}: the chapters of the order and
//   the questions to settle first. file_chapter {file_id, chapter} moves a
//   file, plan_answers {order_id, answers} keeps the answers.
// - chapter_start {order_id, chapter, instruction?} then chapter_add_file
//   {import_id, file_id} for each file of the chapter: one draft import
//   gathering every file of the chapter, checked as a whole.
// - settings_suggest {order_id}: company settings read from the documents.
// - analyze {order_id, kind, file_id | text+source_name, instruction?}:
//   reads the file (Excel, CSV, PDF, images, SVG, Word, OpenDocument, RTF,
//   text, JSON, XML, vCard, e-mail…), lets the AI map
//   the columns (tables) or extract the rows (documents, pasted text), then
//   checks every row (missing name, bad e-mail, phone, price, duplicates in
//   the file, already in Cantia, offer limit). Saved as a draft import.
// - reanalyze {import_id, instruction?}: same file, new instruction.
// - save_rows {import_id, rows}: the admin's corrections, checked again.
// - commit {import_id}: imports the rows kept (no error left).
// - undo {import_id}: removes what an import created, restores prices.
// - delete_import {import_id}: drops a draft.
// - settings_get / settings_save {order_id, patch}: company settings.
// - logo_from_file {order_id, file_id}: a sent image becomes the logo.
// - note {order_id, text}: a line in the customer's journal.
// - status {order_id, status}: in_progress / review / canceled, logged.
// - reminders (X-Dispatch-Secret, daily cron): one reminder when the
//   form is still not sent 3 days after payment.
//
// Self-contained (no ../_shared import): the deploy tool cannot resolve them.

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-dispatch-secret',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const MODEL = 'claude-sonnet-5';
const APP_URL = 'https://app.cantia.ch';
const MAX_ROWS = 5000;

type Kind = 'clients' | 'fournisseurs' | 'catalogue' | 'equipe' | 'devis' | 'factures';
type Level = 'error' | 'warning';
interface Issue {
  f: string;
  level: Level;
  msg: string;
}
interface Row {
  n: number; // line in the source (1-based, after the header)
  v: Record<string, string>;
  skip: boolean;
  skip_reason?: string | null;
  issues: Issue[];
  src?: string; // file the row comes from (chapter imports)
}

const KINDS: Kind[] = ['clients', 'fournisseurs', 'catalogue', 'equipe', 'devis', 'factures'];

const DOC_FIELDS = (facture: boolean) => [
  { key: 'client_name', label: 'Client', required: true, ai: 'Nom du client destinataire (raison sociale ou prénom nom).' },
  { key: 'client_address', label: 'Adresse du client', ai: 'Adresse du client sur une ligne : « rue no, NPA localité ».' },
  { key: 'client_email', label: 'E-mail du client', ai: 'E-mail du client si présent.' },
  { key: 'number', label: 'Numéro', ai: `Numéro ${facture ? 'de la facture' : 'du devis'} dans l’ancien logiciel.` },
  { key: 'date', label: 'Date', ai: 'Date du document, au format JJ.MM.AAAA.' },
  ...(facture ? [{ key: 'due_date', label: 'Échéance', ai: 'Date d’échéance de paiement, au format JJ.MM.AAAA, si indiquée.' }] : []),
  { key: 'status', label: 'Statut', ai: facture ? 'Statut : « envoyée » (à payer), « partielle » (acompte reçu) ou « payée ». Par défaut « envoyée ».' : 'Statut : « envoyé » (en attente de réponse), « accepté » ou « refusé ». Par défaut « envoyé ».' },
  { key: 'vat_rate', label: 'TVA %', ai: 'Taux de TVA appliqué en %, par exemple 8.1 ; vide si aucune TVA.' },
  { key: 'lines', label: 'Lignes', ai: 'Toutes les lignes du document, une par ligne de texte, au format exact « désignation | quantité | unité | prix unitaire HT ». Vide si le détail n’est pas connu.' },
  { key: 'amount', label: 'Total HT', ai: 'Montant total hors TVA en CHF (sert seulement si les lignes manquent).' },
];

const FIELDS: Record<Kind, { key: string; label: string; required?: boolean; ai: string }[]> = {
  clients: [
    { key: 'name', label: 'Nom', required: true, ai: "Nom à afficher : la raison sociale si c'est une entreprise, sinon prénom + nom (dans cet ordre)." },
    { key: 'company', label: 'Raison sociale', ai: "Raison sociale seule, uniquement si la ligne est une entreprise (sinon vide)." },
    { key: 'email', label: 'E-mail', ai: 'Adresse e-mail.' },
    { key: 'phone', label: 'Téléphone', ai: 'Téléphone (mobile de préférence, sinon fixe).' },
    { key: 'address', label: 'Adresse', ai: 'Adresse complète sur une ligne : « rue no, NPA localité ».' },
    { key: 'notes', label: 'Remarques', ai: 'Remarques utiles (contact, conditions…), sinon vide.' },
  ],
  fournisseurs: [
    { key: 'company_name', label: 'Entreprise', required: true, ai: "Nom de l'entreprise du fournisseur ou sous-traitant." },
    { key: 'contact_name', label: 'Contact', ai: 'Nom de la personne de contact.' },
    { key: 'trade', label: 'Métier', ai: 'Métier ou type de fourniture (ex. électricité, quincaillerie).' },
    { key: 'email', label: 'E-mail', ai: 'Adresse e-mail.' },
    { key: 'phone', label: 'Téléphone', ai: 'Téléphone.' },
    { key: 'iban', label: 'IBAN', ai: 'IBAN si présent.' },
    { key: 'notes', label: 'Remarques', ai: 'Adresse et remarques utiles, sinon vide.' },
  ],
  catalogue: [
    { key: 'description', label: 'Désignation', required: true, ai: "Désignation de l'article ou de la prestation, telle qu'elle apparaîtra sur un devis." },
    { key: 'unit', label: 'Unité', ai: 'Unité (h, m², m, ml, pce, kg, forfait…).' },
    { key: 'unit_price', label: 'Prix unitaire', ai: 'Prix unitaire de vente en CHF, hors TVA si les deux existent.' },
  ],
  equipe: [
    { key: 'full_name', label: 'Nom', required: true, ai: 'Prénom et nom.' },
    { key: 'email', label: 'E-mail', required: true, ai: 'Adresse e-mail personnelle de la personne.' },
    { key: 'role', label: 'Rôle', ai: 'Rôle : « admin » pour la direction ou le bureau qui gère l’entreprise, sinon « membre ». Indique aussi la fonction entre parenthèses si connue.' },
  ],
  devis: DOC_FIELDS(false),
  factures: DOC_FIELDS(true),
};


const LIMITS: Record<string, Record<Kind, number>> = {
  demarrage: { clients: 500, fournisseurs: 0, catalogue: 0, equipe: 0, devis: 0, factures: 0 },
  cle_en_main: { clients: 2000, fournisseurs: 300, catalogue: 1000, equipe: 15, devis: 0, factures: 0 },
};

const KIND_LABEL: Record<Kind, [string, string]> = {
  clients: ['client', 'clients'],
  fournisseurs: ['fournisseur', 'fournisseurs'],
  catalogue: ['article du catalogue', 'articles du catalogue'],
  equipe: ['invitation', 'invitations'],
  devis: ['devis', 'devis'],
  factures: ['facture', 'factures'],
};

const SETTINGS_FIELDS = [
  'name', 'street', 'postal_code', 'locality', 'phone', 'email', 'website', 'ide_number', 'iban',
  'brand_color', 'brand_accent_color', 'logo_placement', 'devis_validity_days', 'devis_terms', 'footer_text',
  'devis_email_message', 'facture_email_message', 'email_signature', 'default_vat_rate',
] as const;
const SETTINGS_LABEL: Record<string, string> = {
  name: 'nom', street: 'rue', postal_code: 'NPA', locality: 'localité', phone: 'téléphone', email: 'e-mail', website: 'site web',
  ide_number: 'numéro IDE', iban: 'IBAN', brand_color: 'couleur principale', brand_accent_color: 'couleur secondaire',
  logo_placement: 'position du logo', devis_validity_days: 'validité des devis', devis_terms: 'conditions des devis',
  footer_text: 'pied de page', devis_email_message: 'message d’envoi des devis', facture_email_message: 'message d’envoi des factures',
  email_signature: 'signature e-mail', default_vat_rate: 'taux de TVA par défaut',
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
  const admin = createClient(supabaseUrl, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

  try {
    const body = await req.json().catch(() => ({}));
    const action = String(body.action ?? '');

    if (action === 'reminders') {
      const secret = Deno.env.get('DISPATCH_SECRET');
      if (!secret || req.headers.get('x-dispatch-secret') !== secret) return json({ error: 'unauthorized' }, 401);
      return json(await sendReminders(admin));
    }

    const userClient = createClient(supabaseUrl, anonKey, { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } });
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) return json({ error: 'Non authentifié' }, 401);
    const { data: isAdmin } = await userClient.rpc('is_platform_admin');
    if (isAdmin !== true) return json({ error: 'Accès refusé' }, 403);

    const ctx = { admin, userId: user.id };

    switch (action) {
      case 'analyze':
        return json(await analyze(ctx, body));
      case 'reanalyze': {
        const imp = await loadImport(admin, body.import_id);
        if (imp.status !== 'draft') throw new Fail('Cet import est déjà fait.');
        return json(await analyze(ctx, { order_id: imp.order_id, kind: imp.kind, file_id: imp.file_id, text: imp.mapping?.source_text, source_name: imp.source_name, instruction: body.instruction, replace: imp.id }));
      }
      case 'save_rows':
        return json(await saveRows(ctx, body));
      case 'commit':
        return json(await commit(ctx, body));
      case 'undo':
        return json(await undo(ctx, body));
      case 'delete_import': {
        const imp = await loadImport(admin, body.import_id);
        if (imp.status === 'imported') throw new Fail('Annulez d’abord l’import.');
        await admin.from('setup_imports').delete().eq('id', imp.id);
        return json({ ok: true });
      }
      case 'settings_get':
        return json(await settingsGet(ctx, body));
      case 'settings_save':
        return json(await settingsSave(ctx, body));
      case 'logo_from_file':
        return json(await logoFromFile(ctx, body));
      case 'unpack':
        return json(await unpack(ctx, body));
      case 'triage':
        return json(await triage(ctx, body));
      case 'plan':
        return json(await buildPlan(ctx, body));
      case 'plan_answers':
        return json(await planAnswers(ctx, body));
      case 'file_chapter':
        return json(await fileChapter(ctx, body));
      case 'chapter_start':
        return json(await chapterStart(ctx, body));
      case 'chapter_add_file':
        return json(await chapterAddFile(ctx, body));
      case 'settings_suggest':
        return json(await settingsSuggest(ctx, body));
      case 'note': {
        const order = await loadOrder(admin, body.order_id);
        const text = String(body.text ?? '').trim().slice(0, 500);
        if (!text) throw new Fail('Texte vide');
        await log(admin, order, user.id, 'note', text);
        return json({ ok: true });
      }
      case 'status':
        return json(await setStatus(ctx, body));
      default:
        return json({ error: 'Action inconnue' }, 400);
    }
  } catch (err) {
    if (err instanceof Fail) return json({ error: err.message }, err.status);
    console.error(err);
    return json({ error: String(err instanceof Error ? err.message : err) }, 500);
  }
});

class Fail extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

interface Ctx {
  admin: SupabaseClient;
  userId: string;
}

// deno-lint-ignore no-explicit-any
type Any = any;

async function loadOrder(admin: SupabaseClient, id: unknown): Promise<Any> {
  const { data } = await admin.from('setup_orders').select('*, organizations(name)').eq('id', String(id ?? '')).maybeSingle();
  if (!data) throw new Fail('Commande introuvable', 404);
  return data;
}

async function loadImport(admin: SupabaseClient, id: unknown): Promise<Any> {
  const { data } = await admin.from('setup_imports').select('*').eq('id', String(id ?? '')).maybeSingle();
  if (!data) throw new Fail('Import introuvable', 404);
  return data;
}

async function requireGrant(admin: SupabaseClient, orgId: string): Promise<Any> {
  const { data } = await admin.rpc('active_setup_grant', { p_org: orgId });
  const g = Array.isArray(data) ? data[0] : data;
  if (!g?.id) throw new Fail('Le client n’a pas encore autorisé l’accès (ou il a expiré). Il le fait depuis Compte › Mise en route.', 403);
  return g;
}

async function log(admin: SupabaseClient, order: Any, actorId: string | null, action: string, summary: string, detail: Record<string, unknown> = {}) {
  await admin.from('setup_actions').insert({ organization_id: order.organization_id, order_id: order.id, actor_id: actorId, actor: 'cantia', action, summary, detail });
}

// ---------------------------------------------------------------------------
// Reading the files

interface Source {
  name: string;
  table?: string[][]; // rows of cells, header not yet found
  sheets?: string[];
  text?: string; // documents and pasted text
  media?: { type: 'document' | 'image'; mime: string; data: string };
}

async function readSource(admin: SupabaseClient, order: Any, fileId: unknown, text: unknown, sourceName: unknown): Promise<Source> {
  if (!fileId) {
    const t = String(text ?? '').trim();
    if (!t) throw new Fail('Choisissez un fichier ou collez du texte.');
    return { name: String(sourceName ?? 'Texte collé').slice(0, 120), text: t.slice(0, 150000) };
  }
  const { data: file } = await admin.from('setup_order_files').select('*').eq('id', String(fileId)).eq('order_id', order.id).maybeSingle();
  if (!file) throw new Fail('Fichier introuvable');
  const { data: blob, error } = await admin.storage.from('setup-files').download(file.path);
  if (error || !blob) throw new Fail('Téléchargement du fichier impossible');
  const buf = new Uint8Array(await blob.arrayBuffer());
  const name = file.name as string;
  const ext = (name.split('.').pop() ?? '').toLowerCase();

  if (['xlsx', 'xlsm', 'xls', 'xlsb', 'ods', 'numbers'].includes(ext)) {
    const wb = XLSX.read(buf, { type: 'array', cellDates: true });
    let best: string[][] = [];
    for (const sn of wb.SheetNames) {
      const rows = (XLSX.utils.sheet_to_json(wb.Sheets[sn], { header: 1, raw: false, defval: '' }) as unknown[][]).map((r) => r.map((c) => String(c ?? '').trim()));
      const filled = rows.filter((r) => r.some(Boolean));
      if (filled.length > best.length) best = filled;
    }
    return { name, table: best, sheets: wb.SheetNames };
  }
  if (['csv', 'tsv', 'txt'].includes(ext)) {
    const t = decodeText(buf);
    const table = parseDelimited(t);
    if (table.length >= 2 && table[0].length >= 2) return { name, table };
    return { name, text: t.slice(0, 150000) };
  }
  return readBuffer(name, buf);
}

const IMAGE_MIME: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', jfif: 'image/jpeg', webp: 'image/webp', gif: 'image/gif' };
const TEXT_EXT = ['txt', 'md', 'json', 'xml', 'html', 'htm', 'vcf', 'eml', 'ics', 'log', 'ini', 'yaml', 'yml', 'sql'];

// Any file the AI can read: tables, documents, images (SVG drawn to PNG),
// text. Formats it can't read get a clear message.
async function readBuffer(name: string, buf: Uint8Array): Promise<Source> {
  const ext = (name.split('.').pop() ?? '').toLowerCase();
  if (ext === 'pdf') {
    if (buf.length > 30 * 1024 * 1024) throw new Fail('PDF trop lourd pour l’IA (plus de 30 Mo) : découpez-le.');
    return { name, media: { type: 'document', mime: 'application/pdf', data: b64(buf) } };
  }
  if (IMAGE_MIME[ext]) {
    if (buf.length > 5 * 1024 * 1024) throw new Fail('Image trop lourde pour l’IA (plus de 5 Mo) : réduisez-la.');
    return { name, media: { type: 'image', mime: IMAGE_MIME[ext], data: b64(buf) } };
  }
  if (ext === 'svg') {
    const svg = decodeText(buf);
    try {
      const png = await svgToPng(buf);
      return { name, media: { type: 'image', mime: 'image/png', data: b64(png) }, text: svg.length < 4000 ? `Code SVG : ${svg}` : undefined };
    } catch {
      return { name, text: `Image SVG (code) :\n${svg.slice(0, 20000)}` };
    }
  }
  if (ext === 'docx' || ext === 'docm' || ext === 'dotx') return { name, text: officeText(buf, ['word/document.xml']) };
  if (ext === 'odt' || ext === 'odp') return { name, text: officeText(buf, ['content.xml']) };
  if (ext === 'pptx') {
    const files = unzipSync(buf, { filter: (f) => /^ppt\/slides\/slide\d+\.xml$/.test(f.name) });
    const slides = Object.keys(files).sort((a, b) => Number(a.match(/\d+/)?.[0]) - Number(b.match(/\d+/)?.[0]));
    return { name, text: slides.map((k, i) => `Diapositive ${i + 1} :\n${xmlText(strFromU8(files[k]))}`).join('\n\n').slice(0, 150000) };
  }
  if (ext === 'rtf') {
    const t = decodeText(buf)
      .replace(/\\par[d]?/g, '\n')
      .replace(/\\'([0-9a-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
      .replace(/\\[a-z]+-?\d* ?/gi, '')
      .replace(/[{}]/g, '');
    return { name, text: t.slice(0, 150000) };
  }
  if (TEXT_EXT.includes(ext) || ext === '') {
    const t = decodeText(buf);
    return { name, text: (ext === 'html' || ext === 'htm' ? t.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ') : t).slice(0, 150000) };
  }
  if (ext === 'doc') {
    // Old binary Word: the readable runs of text are enough for the AI.
    const runs = (new TextDecoder('utf-16le').decode(buf).match(/[\p{L}\p{N}][\p{L}\p{N}\p{P}\p{Zs}]{3,}/gu) ?? []).join('\n');
    if (runs.length > 40) return { name, text: runs.slice(0, 150000) };
    throw new Fail('Ancien format Word (.doc) illisible : demandez un .docx ou un PDF.');
  }
  if (ext === 'heic' || ext === 'heif') {
    // iPhone photos and logos: decoded here, shown to the AI as a JPEG.
    const img = await heicPixels(buf, 2000);
    const { default: jpegJs } = await import('npm:jpeg-js@0.4.4');
    return { name, media: { type: 'image', mime: 'image/jpeg', data: b64(jpegJs.encode({ data: img.data, width: img.w, height: img.h }, 85).data) } };
  }
  if (['tif', 'tiff', 'bmp', 'psd', 'ai', 'eps'].includes(ext)) {
    throw new Fail(`Image .${ext} non lue par l’IA : demandez-la en PNG, JPG ou PDF.`);
  }
  throw new Fail(`Format « .${ext} » non lu automatiquement. Demandez un export Excel, CSV ou PDF, ou collez le contenu en texte.`);
}

function xmlText(xml: string): string {
  return xml
    .replace(/<\/(w:p|text:p|text:h|a:p)>/g, '\n')
    .replace(/<(w:tab|text:tab)\/>/g, '\t')
    .replace(/<\/(w:tc|table:table-cell)>/g, '\t')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'");
}

function officeText(buf: Uint8Array, parts: string[]): string {
  const files = unzipSync(buf, { filter: (f) => parts.includes(f.name) });
  return parts.map((p) => (files[p] ? xmlText(strFromU8(files[p])) : '')).join('\n').slice(0, 150000);
}

// HEIC/HEIF to RGBA pixels, reduced so the longest side is at most `max`.
async function heicPixels(buf: Uint8Array, max: number): Promise<{ w: number; h: number; data: Uint8Array }> {
  let img: Any;
  try {
    // Loaded on demand: a problem here never stops the other actions.
    const { default: heicDecode } = await import('npm:heic-decode@2.1.0');
    img = await heicDecode({ buffer: buf });
  } catch (e) {
    console.error('heic', e);
    throw new Fail('Image HEIC illisible : demandez-la en PNG, JPG ou PDF.');
  }
  const src = new Uint8Array(img.data.buffer, img.data.byteOffset, img.data.length);
  return shrink(img.width, img.height, src, max);
}

// Area-average downscale of RGBA pixels.
function shrink(w: number, h: number, data: Uint8Array, max: number): { w: number; h: number; data: Uint8Array } {
  if (w <= max && h <= max) return { w, h, data };
  const s = max / Math.max(w, h);
  const nw = Math.max(1, Math.round(w * s));
  const nh = Math.max(1, Math.round(h * s));
  const out = new Uint8Array(nw * nh * 4);
  for (let y = 0; y < nh; y++) {
    const y0 = Math.floor(y / s);
    const y1 = Math.min(h, Math.max(y0 + 1, Math.floor((y + 1) / s)));
    for (let x = 0; x < nw; x++) {
      const x0 = Math.floor(x / s);
      const x1 = Math.min(w, Math.max(x0 + 1, Math.floor((x + 1) / s)));
      let r = 0, g = 0, b = 0, a = 0, n = 0;
      for (let yy = y0; yy < y1; yy++) {
        for (let xx = x0; xx < x1; xx++) {
          const i = (yy * w + xx) * 4;
          r += data[i]; g += data[i + 1]; b += data[i + 2]; a += data[i + 3]; n++;
        }
      }
      const o = (y * nw + x) * 4;
      out[o] = r / n; out[o + 1] = g / n; out[o + 2] = b / n; out[o + 3] = a / n;
    }
  }
  return { w: nw, h: nh, data: out };
}

let resvgReady: Promise<unknown> | null = null;
async function svgToPng(svg: Uint8Array, width = 1200): Promise<Uint8Array> {
  if (!resvgReady) resvgReady = initWasm(fetch('https://cdn.jsdelivr.net/npm/@resvg/resvg-wasm@2.6.2/index_bg.wasm'));
  await resvgReady;
  const r = new Resvg(new TextDecoder().decode(svg), { fitTo: { mode: 'width', value: width } });
  return r.render().asPng();
}

function decodeText(buf: Uint8Array): string {
  const utf8 = new TextDecoder('utf-8').decode(buf);
  if (!utf8.includes('\uFFFD')) return utf8.replace(/^\uFEFF/, '');
  return new TextDecoder('windows-1252').decode(buf);
}

function parseDelimited(text: string): string[][] {
  const first = text.split(/\r?\n/).slice(0, 5).join('\n');
  const delim = [';', ',', '\t', '|'].map((d) => [d, first.split(d).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === delim) { row.push(cell.trim()); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell.trim()); cell = '';
      if (row.some(Boolean)) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell.trim());
  if (row.some(Boolean)) rows.push(row);
  return rows;
}

function b64(buf: Uint8Array): string {
  let s = '';
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(s);
}

// ---------------------------------------------------------------------------
// AI

async function claude(system: string, content: Any[], maxTokens: number): Promise<Any> {
  const apiKey = Deno.env.get('ANTHROPIC_API_KEY');
  if (!apiKey) throw new Fail('Clé Anthropic manquante côté serveur', 500);
  let last = '';
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: MODEL, max_tokens: maxTokens, system, messages: [{ role: 'user', content }] }),
    });
    if (!res.ok) {
      last = `${res.status} ${await res.text()}`;
      console.error('Anthropic error', last);
      if (res.status >= 500 || res.status === 429) { await new Promise((r) => setTimeout(r, 2000)); continue; }
      break;
    }
    const out = await res.json();
    const text = (out.content ?? []).filter((b: Any) => b.type === 'text').map((b: Any) => b.text).join('');
    const parsed = parseJson(text);
    if (parsed) return { ...parsed, _truncated: out.stop_reason === 'max_tokens' };
    last = 'réponse illisible';
  }
  throw new Fail(`L’analyse IA a échoué (${last.slice(0, 120)}). Réessayez.`, 502);
}

function parseJson(text: string): Any | null {
  const t = text.replace(/```(?:json)?/g, '');
  const a = t.indexOf('{');
  const b = t.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  try {
    return JSON.parse(t.slice(a, b + 1));
  } catch {
    return null;
  }
}

function fieldList(kind: Kind) {
  return FIELDS[kind].map((f) => `- "${f.key}"${f.required ? ' (obligatoire)' : ''} : ${f.ai}`).join('\n');
}

const CONTEXT = 'Tu prépares l’import de données d’une entreprise suisse du bâtiment dans Cantia, son nouveau logiciel de gestion. Les données viennent de son ancien outil (Excel, export de logiciel, PDF, liste tapée à la main).';

async function aiMapTable(kind: Kind, table: string[][], instruction: string | null): Promise<{ headerRow: number; mapping: Record<string, Any[]>; notes: string }> {
  const head = table.slice(0, 15).map((r, i) => `Ligne ${i}: ${JSON.stringify(r.slice(0, 40).map((c) => c.slice(0, 80)))}`).join('\n');
  const system = `${CONTEXT}
On te montre les 15 premières lignes d'un tableau (index 0-based). Trouve la ligne d'en-têtes, puis indique quelle(s) colonne(s) remplissent chaque champ :
${fieldList(kind)}

Réponds UNIQUEMENT avec un JSON :
{"header_row": <index de la ligne d'en-têtes, -1 s'il n'y en a pas>,
 "mapping": {"<champ>": [ {"type":"column","index":<n>} | {"type":"template","indices":[<n>,...],"template":"{0} {1}"} ]},
 "notes": "<2 à 4 phrases en français pour l'administrateur : ce que contient le fichier, ce que tu as compris, ce qui est douteux ou manquant>"}
Règles : chaque champ a une liste ordonnée de sources, la première non vide d'une ligne gagne (ex. raison sociale, sinon prénom + nom). N'invente aucun index. Liste vide si rien ne correspond. Ne combine jamais des colonnes sans rapport.`;
  const user = `Type de données : ${kind}\n${head}${instruction ? `\n\nConsigne de l'administrateur (prioritaire) : ${instruction}` : ''}`;
  const out = await claude(system, [{ type: 'text', text: user }], 2000);
  return { headerRow: Number.isInteger(out.header_row) ? out.header_row : 0, mapping: out.mapping ?? {}, notes: String(out.notes ?? '') };
}

async function aiExtract(kind: Kind, src: Source, instruction: string | null): Promise<{ rows: Record<string, string>[]; notes: string; truncated: boolean }> {
  const system = `${CONTEXT}
Extrais du document TOUTES les entrées de type « ${kind} », avec ces champs :
${fieldList(kind)}

Réponds UNIQUEMENT avec un JSON : {"rows":[{"<champ>":"<valeur>", ...}], "notes":"<2 à 4 phrases en français pour l'administrateur : ce que contient le document, ce qui est douteux, illisible ou absent>"}
Recopie les valeurs telles qu'écrites (sans inventer ni corriger un e-mail ou un numéro). Laisse "" quand une valeur manque. N'ajoute aucune entrée qui n'est pas dans le document.`;
  const content: Any[] = [];
  if (src.media) content.push({ type: src.media.type, source: { type: 'base64', media_type: src.media.mime, data: src.media.data } });
  if (src.text) content.push({ type: 'text', text: `Document « ${src.name} » :\n\n${src.text}` });
  if (src.table) content.push({ type: 'text', text: `Tableau « ${src.name} » :\n${src.table.slice(0, 600).map((r) => r.join(' | ')).join('\n')}` });
  content.push({ type: 'text', text: `Type de données : ${kind}${instruction ? `\nConsigne de l'administrateur (prioritaire) : ${instruction}` : ''}` });
  const out = await claude(system, content, 32000);
  const rows = (Array.isArray(out.rows) ? out.rows : []).map((r: Any) => {
    const v: Record<string, string> = {};
    for (const f of FIELDS[kind]) v[f.key] = String(r?.[f.key] ?? '').trim();
    return v;
  });
  return { rows, notes: String(out.notes ?? ''), truncated: !!out._truncated };
}

function applyMapping(kind: Kind, table: string[][], headerRow: number, mapping: Record<string, Any[]>): Row[] {
  const start = headerRow >= 0 ? headerRow + 1 : 0;
  const out: Row[] = [];
  for (let i = start; i < table.length && out.length < MAX_ROWS; i++) {
    const cells = table[i];
    if (!cells.some(Boolean)) continue;
    const v: Record<string, string> = {};
    for (const f of FIELDS[kind]) {
      let value = '';
      for (const src of mapping[f.key] ?? []) {
        if (src?.type === 'column') value = String(cells[src.index] ?? '').trim();
        else if (src?.type === 'template' && Array.isArray(src.indices)) {
          const parts = src.indices.map((ix: number) => String(cells[ix] ?? '').trim());
          if (parts.some(Boolean)) {
            value = String(src.template ?? '').replace(/\{(\d+)\}/g, (_: string, k: string) => parts[Number(k)] ?? '');
            value = value.replace(/\s+/g, ' ').replace(/^[\s,]+|[\s,]+$/g, '').replace(/,\s*,/g, ',').trim();
          }
        }
        if (value) break;
      }
      v[f.key] = value;
    }
    out.push({ n: i - start + 1, v, skip: false, issues: [] });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Checking the rows

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i;
const COMPANY_RE = /\b(sa|s\.a\.|sàrl|sarl|s\.à\.r\.l\.|ag|gmbh|snc|sàrl|cie|fondation|stiftung|commune|gemeinde|association|verein|coop|régie|regie|immobili\w*|holding|ltd|inc|kg)\b/i;

function key(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function normPhone(raw: string): { value: string; issue?: string } {
  const s = raw.trim();
  if (!s) return { value: '' };
  let d = s.replace(/[^\d+]/g, '');
  if (d.startsWith('00')) d = '+' + d.slice(2);
  if (d.startsWith('+41')) d = '0' + d.slice(3);
  else if (d.startsWith('41') && d.length === 11) d = '0' + d.slice(2);
  if (/^0\d{9}$/.test(d)) return { value: `${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6, 8)} ${d.slice(8)}` };
  if (/^\d{9}$/.test(d)) { const z = '0' + d; return { value: `${z.slice(0, 3)} ${z.slice(3, 6)} ${z.slice(6, 8)} ${z.slice(8)}` }; }
  if (d.startsWith('+') && d.length >= 9) return { value: s };
  return { value: s, issue: `Numéro incomplet ou illisible : « ${s} »` };
}

function normPrice(raw: string): { value: number | null; issue?: string } {
  const s = raw.trim();
  if (!s) return { value: null };
  let t = s.replace(/chf|fr\.?|sfr\.?/gi, '').replace(/[\s'’`]/g, '').replace(/\.-+$|,-+$|–$/, '');
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) t = t.replace(/\./g, '').replace(',', '.');
  else t = t.replace(',', '.');
  const n = Number(t);
  if (!Number.isFinite(n)) return { value: null, issue: `Prix illisible : « ${s} »` };
  if (n < 0) return { value: null, issue: `Prix négatif : « ${s} »` };
  return { value: Math.round(n * 100) / 100 };
}

function normUnit(raw: string): string {
  const u = raw.trim().toLowerCase().replace(/\.$/, '');
  if (!u) return '';
  if (['h', 'heure', 'heures', 'hr', 'hrs', 'std', 'stunde', 'stunden', 'ora', 'ore'].includes(u)) return 'h';
  if (['m2', 'm²', 'qm', 'mq'].includes(u)) return 'm²';
  if (['m3', 'm³'].includes(u)) return 'm³';
  if (['ml', 'm1', 'lfm', 'mètre linéaire'].includes(u)) return 'ml';
  if (['pce', 'pc', 'pcs', 'pièce', 'pièces', 'piece', 'stk', 'stück', 'st', 'pz', 'u', 'unité'].includes(u)) return 'pce';
  if (['fft', 'forfait', 'forf', 'pauschal', 'pau', 'gl', 'global'].includes(u)) return 'forfait';
  if (['j', 'jour', 'jours', 'tag', 'giorno'].includes(u)) return 'jour';
  return raw.trim().slice(0, 20);
}

function normDate(raw: string): { value: string; issue?: string } {
  const s = raw.trim();
  if (!s) return { value: '' };
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  let y: number, mo: number, d: number;
  if (m) { y = +m[1]; mo = +m[2]; d = +m[3]; }
  else if ((m = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})$/))) { d = +m[1]; mo = +m[2]; y = +m[3] < 100 ? 2000 + +m[3] : +m[3]; }
  else return { value: '', issue: `Date illisible : « ${s} »` };
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || y < 1990 || y > 2100) return { value: '', issue: `Date illisible : « ${s} »` };
  return { value: `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}` };
}

interface DocLine { description: string; quantity: number; unit: string; unit_price: number }

function parseLines(raw: string): { lines: DocLine[]; issues: string[] } {
  const lines: DocLine[] = [];
  const issues: string[] = [];
  raw.split(/\n/).map((l) => l.trim()).filter(Boolean).forEach((l, i) => {
    const parts = l.split(/\s*[|\t]\s*/);
    let desc = parts[0];
    let qty: number | null = 1;
    let unit = 'forfait';
    let price: number | null = null;
    if (parts.length >= 4) { qty = normPrice(parts[1]).value; unit = normUnit(parts[2]) || 'pce'; price = normPrice(parts[3]).value; }
    else if (parts.length === 3) { qty = normPrice(parts[1]).value; price = normPrice(parts[2]).value; unit = 'pce'; }
    else if (parts.length === 2) price = normPrice(parts[1]).value;
    else { desc = l; price = 0; issues.push(`ligne ${i + 1} sans prix (mise à 0)`); }
    if (!desc || qty === null || price === null) issues.push(`ligne ${i + 1} illisible : « ${l.slice(0, 60)} »`);
    else lines.push({ description: desc.slice(0, 500), quantity: qty, unit, unit_price: price });
  });
  return { lines, issues };
}

interface Existing {
  keys: Map<string, string>; // dedup key -> label of what exists
  prices: Map<string, { unit_price: number; unit: string }>;
}

async function loadExisting(admin: SupabaseClient, orgId: string, kind: Kind): Promise<Existing> {
  const keys = new Map<string, string>();
  const prices = new Map<string, { unit_price: number; unit: string }>();
  if (kind === 'clients') {
    const { data } = await admin.from('clients').select('name, email').eq('organization_id', orgId).limit(20000);
    for (const c of data ?? []) {
      if (c.name) keys.set('n:' + key(c.name), c.name);
      if (c.email) keys.set('e:' + String(c.email).toLowerCase(), c.name);
    }
  } else if (kind === 'fournisseurs') {
    const { data } = await admin.from('subcontractors').select('company_name, email').eq('organization_id', orgId).limit(5000);
    for (const c of data ?? []) {
      keys.set('n:' + key(c.company_name), c.company_name);
      if (c.email) keys.set('e:' + String(c.email).toLowerCase(), c.company_name);
    }
  } else if (kind === 'catalogue') {
    const { data } = await admin.from('catalog_items').select('description, description_key, unit, unit_price').eq('organization_id', orgId).limit(20000);
    for (const c of data ?? []) {
      keys.set('n:' + key(c.description), c.description);
      prices.set('n:' + key(c.description), { unit_price: Number(c.unit_price), unit: c.unit });
    }
  } else if (kind === 'devis' || kind === 'factures') {
    const { data } = await admin.from(kind).select('number').eq('organization_id', orgId).not('number', 'is', null).limit(20000);
    for (const d of data ?? []) keys.set('num:' + String(d.number).trim().toLowerCase(), String(d.number));
  } else {
    const { data: members } = await admin.from('organization_members').select('user_id, full_name').eq('organization_id', orgId);
    for (const m of members ?? []) {
      const { data } = await admin.auth.admin.getUserById(m.user_id);
      if (data?.user?.email) keys.set('e:' + data.user.email.toLowerCase(), `${m.full_name ?? data.user.email} (déjà membre)`);
    }
    const { data: invites } = await admin.from('organization_invites').select('invited_email').eq('organization_id', orgId).is('used_at', null).eq('revoked', false).gt('expires_at', new Date().toISOString());
    for (const i of invites ?? []) if (i.invited_email) keys.set('e:' + i.invited_email.toLowerCase(), `${i.invited_email} (invitation en cours)`);
  }
  return { keys, prices };
}

// Checks every row. `fresh`: first analysis, so duplicates and rows that
// already exist are set aside by default; afterwards the admin's choice
// (skip or not) is kept and only the problems are recomputed.
function check(kind: Kind, rows: Row[], existing: Existing, limit: number, fresh: boolean): Row[] {
  const seen = new Map<string, number>();
  let kept = 0;
  for (const r of rows) {
    const v = r.v;
    const issues: Issue[] = [];
    for (const k of Object.keys(v)) {
      v[k] = k === 'lines'
        ? String(v[k] ?? '').split(/\r?\n/).map((l) => l.replace(/[ \u00a0]+/g, ' ').trim()).filter(Boolean).join('\n')
        : String(v[k] ?? '').replace(/\s+/g, ' ').trim();
    }
    for (const f of FIELDS[kind]) if (f.required && !v[f.key]) issues.push({ f: f.key, level: 'error', msg: `${f.label} manquant` });

    if ('email' in v && v.email) {
      const emails = v.email.split(/[;,\s/]+/).filter(Boolean);
      v.email = emails[0].toLowerCase().replace(/^mailto:/, '');
      if (emails.length > 1) issues.push({ f: 'email', level: 'warning', msg: `Plusieurs e-mails, seul le premier est gardé (${emails.slice(1).join(', ')})` });
      if (!EMAIL_RE.test(v.email)) issues.push({ f: 'email', level: 'error', msg: `E-mail invalide : « ${v.email} »` });
    }
    if ('phone' in v && v.phone) {
      const p = normPhone(v.phone);
      v.phone = p.value;
      if (p.issue) issues.push({ f: 'phone', level: 'warning', msg: p.issue });
    }
    if (kind === 'clients') {
      if (v.name && v.name.length < 2) issues.push({ f: 'name', level: 'error', msg: 'Nom trop court' });
      if (!v.email && !v.phone && !v.address) issues.push({ f: 'name', level: 'warning', msg: 'Ni e-mail, ni téléphone, ni adresse' });
    }
    if (kind === 'fournisseurs' && v.iban) {
      const iban = v.iban.replace(/\s+/g, '').toUpperCase();
      v.iban = iban.replace(/(.{4})/g, '$1 ').trim();
      if (!/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(iban)) issues.push({ f: 'iban', level: 'warning', msg: `IBAN douteux : « ${v.iban} »` });
    }
    if (kind === 'catalogue') {
      v.unit = normUnit(v.unit) || 'pce';
      const p = normPrice(v.unit_price ?? '');
      if (p.issue) issues.push({ f: 'unit_price', level: 'error', msg: p.issue });
      else if (p.value === null) { v.unit_price = '0'; issues.push({ f: 'unit_price', level: 'warning', msg: 'Prix manquant, mis à 0' }); }
      else v.unit_price = String(p.value);
      if (v.description.length > 300) { v.description = v.description.slice(0, 300); issues.push({ f: 'description', level: 'warning', msg: 'Désignation raccourcie à 300 caractères' }); }
    }
    if (kind === 'equipe') {
      const role = key(v.role ?? '');
      v.role = /admin|direct|gerant|patron|bureau|secretar|chef d entreprise|inhaber|geschaftsf|titolare/.test(role) ? 'admin' : 'membre';
    }

    if (kind === 'devis' || kind === 'factures') {
      if (v.client_email) {
        v.client_email = v.client_email.split(/[;,\s]+/)[0].toLowerCase();
        if (!EMAIL_RE.test(v.client_email)) issues.push({ f: 'client_email', level: 'warning', msg: `E-mail du client invalide, il sera laissé vide : « ${v.client_email} »` });
      }
      for (const f of kind === 'factures' ? ['date', 'due_date'] : ['date']) {
        const d = normDate(v[f] ?? '');
        if (d.issue) issues.push({ f, level: 'warning', msg: `${d.issue}, laissée vide` });
        v[f] = d.value || (d.issue ? '' : v[f] ?? '');
      }
      const st = key(v.status ?? '');
      v.status = kind === 'devis'
        ? (/accept|angenommen|accettat|sign/.test(st) ? 'accepté' : /refus|abgelehnt|rifiut/.test(st) ? 'refusé' : 'envoyé')
        : (/partiel|acompte|teil|parzial/.test(st) ? 'partielle' : /pay|bezahlt|pagat|regl|sold/.test(st) && !/non|nicht|impay|offen|ouvert/.test(st) ? 'payée' : 'envoyée');
      if (v.vat_rate) {
        const r = normPrice(v.vat_rate.replace('%', ''));
        if (r.value === null || r.value > 30) { issues.push({ f: 'vat_rate', level: 'warning', msg: `TVA illisible, le taux par défaut sera utilisé : « ${v.vat_rate} »` }); v.vat_rate = ''; }
        else v.vat_rate = String(r.value);
      }
      const parsed = parseLines(v.lines ?? '');
      for (const msg of parsed.issues) issues.push({ f: 'lines', level: msg.includes('illisible') ? 'error' : 'warning', msg: `Lignes : ${msg}` });
      if (parsed.lines.length) {
        v.lines = parsed.lines.map((l) => `${l.description} | ${l.quantity} | ${l.unit} | ${l.unit_price}`).join('\n');
        v.amount = String(Math.round(parsed.lines.reduce((t, l) => t + l.quantity * l.unit_price, 0) * 100) / 100);
      } else {
        const a = normPrice(v.amount ?? '');
        if (a.issue) issues.push({ f: 'amount', level: 'error', msg: a.issue });
        else if (a.value === null) issues.push({ f: 'amount', level: 'error', msg: 'Ni lignes ni montant total' });
        else { v.amount = String(a.value); issues.push({ f: 'lines', level: 'warning', msg: 'Sans détail : une seule ligne « Reprise » au montant total' }); }
      }
      if (v.number && existing.keys.has('num:' + v.number.trim().toLowerCase())) issues.push({ f: 'number', level: 'warning', msg: `Numéro ${v.number} déjà utilisé dans Cantia : un nouveau numéro sera attribué` });
    }

    // Duplicates in the file, then rows already in Cantia.
    const keyName = kind === 'clients' ? v.name : kind === 'fournisseurs' ? v.company_name : kind === 'catalogue' ? v.description : '';
    const isDoc = kind === 'devis' || kind === 'factures';
    const dupKeys = isDoc ? [v.number ? 'num:' + v.number.trim().toLowerCase() : ''].filter(Boolean) : [v.email ? 'e:' + v.email : '', keyName ? 'n:' + key(keyName) : ''].filter(Boolean);
    let dupReason: string | null = null;
    for (const k of dupKeys) {
      if (seen.has(k)) { dupReason = `Doublon de la ligne ${seen.get(k)}`; break; }
    }
    for (const k of dupKeys) if (!seen.has(k)) seen.set(k, r.n);
    let existsReason: string | null = null;
    let priceChange: string | null = null;
    for (const k of isDoc ? [] : dupKeys) {
      const hit = existing.keys.get(k);
      if (!hit) continue;
      if (kind === 'catalogue') {
        const before = existing.prices.get(k);
        if (before && Number(before.unit_price) !== Number(v.unit_price)) priceChange = `Existe déjà : le prix passera de ${before.unit_price} à ${v.unit_price}`;
        else existsReason = 'Existe déjà, identique';
      } else existsReason = `Existe déjà dans Cantia : ${hit}`;
      break;
    }
    if (dupReason) issues.push({ f: '', level: 'warning', msg: dupReason });
    if (existsReason) issues.push({ f: '', level: 'warning', msg: existsReason });
    if (priceChange) issues.push({ f: 'unit_price', level: 'warning', msg: priceChange });
    if (fresh && (dupReason || existsReason)) { r.skip = true; r.skip_reason = dupReason ?? existsReason; }

    if (!r.skip) {
      kept++;
      if (limit > 0 && kept > limit) issues.push({ f: '', level: 'warning', msg: `Au-delà de la limite de l’offre (${limit})` });
    }
    r.issues = issues;
  }
  return rows;
}

function summarize(rows: Row[]) {
  const kept = rows.filter((r) => !r.skip);
  return {
    total: rows.length,
    kept: kept.length,
    skipped: rows.length - kept.length,
    errors: kept.filter((r) => r.issues.some((i) => i.level === 'error')).length,
    warnings: kept.filter((r) => r.issues.some((i) => i.level === 'warning') && !r.issues.some((i) => i.level === 'error')).length,
  };
}

// ---------------------------------------------------------------------------
// Actions

async function analyze(ctx: Ctx, body: Any) {
  const { admin } = ctx;
  const order = await loadOrder(admin, body.order_id);
  const kind = body.kind as Kind;
  if (!KINDS.includes(kind)) throw new Fail('Type de données inconnu');
  const instruction = body.instruction ? String(body.instruction).slice(0, 1000) : null;
  const src = await readSource(admin, order, body.file_id, body.text, body.source_name);

  let rows: Row[];
  let notes = '';
  let mapping: Any = null;
  let method: 'table' | 'ai_extract' = 'table';
  if (src.table && src.table.length >= 2) {
    const m = await aiMapTable(kind, src.table, instruction);
    rows = applyMapping(kind, src.table, m.headerRow, m.mapping);
    const header = m.headerRow >= 0 ? src.table[m.headerRow] : [];
    mapping = {
      header_row: m.headerRow,
      fields: Object.fromEntries(
        FIELDS[kind].map((f) => [f.key, (m.mapping[f.key] ?? []).map((s: Any) => (s.type === 'column' ? header[s.index] || `colonne ${s.index + 1}` : (s.indices ?? []).map((i: number) => header[i] || `colonne ${i + 1}`).join(' + ')))]),
      ),
    };
    notes = m.notes;
    if (src.table.length - Math.max(0, m.headerRow + 1) > MAX_ROWS) notes += ` Fichier tronqué à ${MAX_ROWS} lignes.`;
  } else {
    method = 'ai_extract';
    const x = await aiExtract(kind, src, instruction);
    rows = x.rows.map((v, i) => ({ n: i + 1, v, skip: false, issues: [] }));
    notes = x.notes + (x.truncated ? ' Attention : le document est long, l’extraction s’est arrêtée avant la fin. Découpez le fichier ou importez la suite en collant le texte restant.' : '');
    if (!body.file_id) mapping = { source_text: src.text };
  }
  if (!rows.length) throw new Fail(`Aucune ligne trouvée. ${notes}`.trim());

  if (order.offer === 'demarrage' && kind !== 'clients') notes += ' À noter : ce type de données n’est pas compris dans Démarrage (seulement les clients).';
  if (kind === 'devis' || kind === 'factures') {
    const { data: bexio } = await admin.from('integrations').select('id').eq('organization_id', order.organization_id).eq('provider', 'bexio').eq('status', 'connected').eq('auto_sync_enabled', true).limit(1);
    if (bexio?.length) notes += ' Attention : bexio est connecté avec la synchronisation automatique, les documents importés partiront aussi dans bexio.';
  }
  const existing = await loadExisting(admin, order.organization_id, kind);
  rows = check(kind, rows, existing, LIMITS[order.offer]?.[kind] ?? 0, true);
  if (mapping && !body.file_id && src.text) mapping.source_text = src.text;

  const record = {
    organization_id: order.organization_id,
    order_id: order.id,
    file_id: body.file_id || null,
    source_name: src.name,
    kind,
    method,
    instruction,
    mapping,
    ai_notes: notes,
    rows,
    result: { summary: summarize(rows) },
    created_by: ctx.userId,
    updated_at: new Date().toISOString(),
  };
  if (body.replace) {
    await admin.from('setup_imports').update(record).eq('id', body.replace);
    return { import_id: body.replace, summary: summarize(rows) };
  }
  const { data, error } = await admin.from('setup_imports').insert(record).select('id').single();
  if (error) throw error;
  return { import_id: data.id, summary: summarize(rows) };
}

async function saveRows(ctx: Ctx, body: Any) {
  const { admin } = ctx;
  const imp = await loadImport(admin, body.import_id);
  if (imp.status !== 'draft') throw new Fail('Cet import est déjà fait.');
  const order = await loadOrder(admin, imp.order_id);
  const kind = imp.kind as Kind;
  const incoming = Array.isArray(body.rows) ? body.rows : imp.rows;
  const rows: Row[] = incoming.slice(0, MAX_ROWS).map((r: Any, i: number) => ({
    n: Number(r?.n) || i + 1,
    v: Object.fromEntries(FIELDS[kind].map((f) => [f.key, String(r?.v?.[f.key] ?? '').slice(0, 2000)])),
    skip: !!r?.skip,
    skip_reason: r?.skip ? r?.skip_reason ?? 'Ignorée' : null,
    issues: [],
    ...(r?.src ? { src: String(r.src).slice(0, 200) } : {}),
  }));
  const existing = await loadExisting(admin, order.organization_id, kind);
  check(kind, rows, existing, LIMITS[order.offer]?.[kind] ?? 0, false);
  const summary = summarize(rows);
  await admin.from('setup_imports').update({ rows, result: { summary }, updated_at: new Date().toISOString() }).eq('id', imp.id);
  return { summary };
}

async function commit(ctx: Ctx, body: Any) {
  const { admin } = ctx;
  const imp = await loadImport(admin, body.import_id);
  if (imp.status !== 'draft') throw new Fail('Cet import est déjà fait.');
  const order = await loadOrder(admin, imp.order_id);
  const grant = await requireGrant(admin, order.organization_id);
  const kind = imp.kind as Kind;
  const rows: Row[] = imp.rows;
  const kept = rows.filter((r) => !r.skip);
  const errors = kept.filter((r) => r.issues.some((i) => i.level === 'error'));
  if (errors.length) throw new Fail(`${errors.length} ligne(s) ont encore une erreur : corrigez-les ou ignorez-les (lignes ${errors.slice(0, 8).map((r) => r.n).join(', ')}${errors.length > 8 ? '…' : ''}).`);
  if (!kept.length) throw new Fail('Aucune ligne à importer.');
  const org = order.organization_id;
  const owner = grant.granted_by ?? null;
  const ids: string[] = [];
  const updates: Any[] = [];
  const failed: { n: number; msg: string }[] = [];

  const chunks = <T,>(a: T[], n: number) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));

  if (kind === 'clients' || kind === 'fournisseurs') {
    const table = kind === 'clients' ? 'clients' : 'subcontractors';
    const toRecord = (r: Row) =>
      kind === 'clients'
        ? {
            organization_id: org,
            type: r.v.company || COMPANY_RE.test(r.v.name) ? 'entreprise' : 'particulier',
            name: r.v.name,
            company_name: r.v.company || (COMPANY_RE.test(r.v.name) ? r.v.name : null),
            email: r.v.email || null,
            phone: r.v.phone || null,
            address: r.v.address || null,
            notes: r.v.notes || null,
            created_by: owner,
          }
        : {
            organization_id: org,
            company_name: r.v.company_name,
            contact_name: r.v.contact_name || null,
            trade: r.v.trade || null,
            email: r.v.email || null,
            phone: r.v.phone || null,
            iban: r.v.iban || null,
            notes: r.v.notes || null,
            created_by: owner,
          };
    for (const part of chunks(kept, 200)) {
      const { data, error } = await admin.from(table).insert(part.map(toRecord)).select('id');
      if (!error) { ids.push(...(data ?? []).map((d: Any) => d.id)); continue; }
      // One bad row must not lose the others: retry one by one.
      for (const r of part) {
        const { data: one, error: e1 } = await admin.from(table).insert(toRecord(r)).select('id').single();
        if (e1) failed.push({ n: r.n, msg: e1.message });
        else ids.push(one.id);
      }
    }
  } else if (kind === 'devis' || kind === 'factures') {
    const facture = kind === 'factures';
    const { data: orgRow } = await admin.from('organizations').select('default_vat_rate, vat_liable').eq('id', org).single();
    const defaultVat = orgRow?.vat_liable === false ? 0 : Number(orgRow?.default_vat_rate ?? 8.1);
    const { data: clientRows } = await admin.from('clients').select('id, name').eq('organization_id', org).limit(20000);
    const clientByName = new Map((clientRows ?? []).map((c: Any) => [key(c.name), c.id]));
    const { data: taken } = await admin.from(kind).select('number').eq('organization_id', org).not('number', 'is', null).limit(20000);
    const used = new Set((taken ?? []).map((d: Any) => String(d.number).trim().toLowerCase()));
    for (const r of kept) {
      const v = r.v;
      const lines = parseLines(v.lines ?? '').lines;
      const items = lines.length
        ? lines
        : [{ description: facture ? 'Reprise de la facture de l’ancien logiciel' : 'Reprise du devis de l’ancien logiciel', quantity: 1, unit: 'forfait', unit_price: Number(v.amount) }];
      const vat = v.vat_rate === '' || v.vat_rate == null ? defaultVat : Number(v.vat_rate);
      const number = v.number && !used.has(v.number.trim().toLowerCase()) ? v.number.trim() : null;
      const when = v.date ? `${v.date}T12:00:00Z` : undefined;
      const doc: Record<string, unknown> = {
        organization_id: org,
        number,
        client_name: v.client_name,
        client_address: v.client_address || null,
        client_email: v.client_email && EMAIL_RE.test(v.client_email) ? v.client_email : null,
        client_id: clientByName.get(key(v.client_name)) ?? null,
        status: 'draft',
        vat_rate: vat,
        created_by: owner,
        notes: v.number && !number ? `Numéro dans l’ancien logiciel : ${v.number}` : null,
        ...(when ? { created_at: when } : {}),
        ...(facture && v.due_date ? { due_date: v.due_date } : {}),
      };
      const { data: created, error } = await admin.from(kind).insert(doc).select('id').single();
      if (error) { failed.push({ n: r.n, msg: error.message }); continue; }
      const itemTable = facture ? 'facture_items' : 'devis_items';
      const fk = facture ? 'facture_id' : 'devis_id';
      const { error: itemsError } = await admin.from(itemTable).insert(items.map((it, i) => ({ [fk]: created.id, ...it, sort_order: i })));
      if (itemsError) {
        await admin.from(kind).delete().eq('id', created.id);
        failed.push({ n: r.n, msg: itemsError.message });
        continue;
      }
      // Status set after the lines: the accounting entry of an open
      // invoice is computed from its lines (trg_post_facture_entry).
      const target = facture
        ? ({ 'envoyée': 'sent', partielle: 'partial', 'payée': 'paid' } as Record<string, string>)[v.status] ?? 'sent'
        : ({ 'envoyé': 'sent', 'accepté': 'accepted', 'refusé': 'refused' } as Record<string, string>)[v.status] ?? 'sent';
      const paidAt = when ?? new Date().toISOString();
      await admin.from(kind).update({ status: target, ...(target === 'paid' ? { paid_at: paidAt } : {}) }).eq('id', created.id);
      if (target === 'paid') {
        const ht = items.reduce((t, it) => t + it.quantity * it.unit_price, 0);
        await admin.from('facture_payments').insert({ facture_id: created.id, amount: Math.round(ht * (1 + vat / 100) * 20) / 20, paid_at: paidAt, created_by: owner });
      }
      if (number) used.add(number.toLowerCase());
      ids.push(created.id);
    }
  } else if (kind === 'catalogue') {
    for (const r of kept) {
      const descKey = (await admin.rpc('normalize_catalog_key', { input: r.v.description })).data as string;
      const { data: before } = await admin.from('catalog_items').select('id, unit, unit_price').eq('organization_id', org).eq('description_key', descKey).maybeSingle();
      if (before) {
        const { error } = await admin.from('catalog_items').update({ unit: r.v.unit, unit_price: Number(r.v.unit_price) }).eq('id', before.id);
        if (error) failed.push({ n: r.n, msg: error.message });
        else updates.push({ id: before.id, unit: before.unit, unit_price: before.unit_price });
      } else {
        const { data, error } = await admin
          .from('catalog_items')
          .insert({ organization_id: org, description: r.v.description, description_key: descKey, unit: r.v.unit, unit_price: Number(r.v.unit_price), use_count: 0 })
          .select('id')
          .single();
        if (error) failed.push({ n: r.n, msg: error.message });
        else ids.push(data.id);
      }
    }
  } else {
    const expires = new Date(Date.now() + 30 * 86400000).toISOString();
    for (const r of kept) {
      const { data, error } = await admin
        .from('organization_invites')
        .insert({ organization_id: org, created_by: owner, invited_email: r.v.email, role: r.v.role === 'admin' ? 'admin' : 'member', expires_at: expires })
        .select('id')
        .single();
      if (error) failed.push({ n: r.n, msg: error.message });
      else ids.push(data.id);
    }
  }

  const [one, many] = KIND_LABEL[kind];
  const count = ids.length;
  const summaryText =
    kind === 'equipe'
      ? `${count} ${count > 1 ? many : one} préparée${count > 1 ? 's' : ''} pour l’équipe : ${kept.filter((r) => !failed.some((f) => f.n === r.n)).map((r) => r.v.full_name).slice(0, 15).join(', ')}`
      : `${count} ${count > 1 ? many : one} importé${kind === 'factures' ? 'e' : ''}${count > 1 && kind !== 'devis' ? 's' : ''}${updates.length ? `, ${updates.length} prix mis à jour` : ''} depuis « ${imp.source_name} »`;
  const result = { summary: summarize(rows), ids, updates, failed, table: kind };
  await admin.from('setup_imports').update({ status: 'imported', imported_at: new Date().toISOString(), result, updated_at: new Date().toISOString() }).eq('id', imp.id);
  await log(admin, order, ctx.userId, kind === 'equipe' ? 'team_prepared' : 'import', summaryText, {
    import_id: imp.id,
    source: imp.source_name,
    kind,
    count,
    updated: updates.length,
    ...(kind === 'equipe' ? { invite_ids: ids, emails: kept.map((r) => r.v.email) } : {}),
  });
  if (order.status === 'info_received' || order.status === 'paid') {
    await admin.from('setup_orders').update({ status: 'in_progress' }).eq('id', order.id);
  }
  return { imported: count, updated: updates.length, failed };
}

async function undo(ctx: Ctx, body: Any) {
  const { admin } = ctx;
  const imp = await loadImport(admin, body.import_id);
  if (imp.status !== 'imported') throw new Fail('Rien à annuler.');
  const order = await loadOrder(admin, imp.order_id);
  await requireGrant(admin, order.organization_id);
  const ids: string[] = imp.result?.ids ?? [];
  const kept: string[] = [];
  if (imp.kind === 'equipe') {
    await admin.from('organization_invites').update({ revoked: true }).in('id', ids).is('used_at', null);
  } else if (imp.kind === 'devis' || imp.kind === 'factures') {
    for (const id of ids) {
      // An invoice is cancelled first so its accounting entry is reversed.
      if (imp.kind === 'factures') await admin.from('factures').update({ status: 'cancelled' }).eq('id', id);
      const { error } = await admin.from(imp.kind).delete().eq('id', id);
      if (error) kept.push(id);
    }
  } else {
    const table = imp.kind === 'clients' ? 'clients' : imp.kind === 'fournisseurs' ? 'subcontractors' : 'catalog_items';
    for (const part of Array.from({ length: Math.ceil(ids.length / 200) }, (_, i) => ids.slice(i * 200, i * 200 + 200))) {
      const { error } = await admin.from(table).delete().in('id', part);
      if (error) {
        for (const id of part) {
          const { error: e1 } = await admin.from(table).delete().eq('id', id);
          if (e1) kept.push(id);
        }
      }
    }
    for (const u of imp.result?.updates ?? []) await admin.from('catalog_items').update({ unit: u.unit, unit_price: u.unit_price }).eq('id', u.id);
  }
  await admin.from('setup_imports').update({ status: 'undone', undone_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq('id', imp.id);
  await log(admin, order, ctx.userId, 'import_undone', `Import « ${imp.source_name} » annulé${kept.length ? ` (${kept.length} ligne(s) déjà utilisée(s) dans un devis ou une facture, conservée(s))` : ''}`, { import_id: imp.id });
  return { ok: true, kept: kept.length };
}

async function settingsGet(ctx: Ctx, body: Any) {
  const order = await loadOrder(ctx.admin, body.order_id);
  const { data: org } = await ctx.admin.from('organizations').select(['logo_url', ...SETTINGS_FIELDS].join(', ')).eq('id', order.organization_id).single();
  let logo: string | null = null;
  if ((org as Any)?.logo_url) logo = (await ctx.admin.storage.from('opus-storage').createSignedUrl((org as Any).logo_url, 600)).data?.signedUrl ?? null;
  const { data: g } = await ctx.admin.rpc('active_setup_grant', { p_org: order.organization_id });
  const grant = Array.isArray(g) ? g[0] : g;
  return { settings: org, logo, grant: grant?.id ? grant : null };
}

async function settingsSave(ctx: Ctx, body: Any) {
  const { admin } = ctx;
  const order = await loadOrder(admin, body.order_id);
  await requireGrant(admin, order.organization_id);
  const patch: Record<string, unknown> = {};
  for (const k of SETTINGS_FIELDS) if (body.patch && k in body.patch) patch[k] = body.patch[k] === '' ? null : body.patch[k];
  if ('devis_validity_days' in patch && patch.devis_validity_days !== null) patch.devis_validity_days = Math.max(1, Math.min(365, parseInt(String(patch.devis_validity_days), 10) || 30));
  if ('default_vat_rate' in patch && patch.default_vat_rate !== null) patch.default_vat_rate = Number(String(patch.default_vat_rate).replace(',', '.'));
  for (const c of ['brand_color', 'brand_accent_color']) if (patch[c] && !/^#[0-9a-f]{6}$/i.test(String(patch[c]))) throw new Fail('Couleur au format #RRGGBB');
  if (patch.name === null) delete patch.name;
  const { data: before } = await admin.from('organizations').select(Object.keys(patch).join(', ') || 'id').eq('id', order.organization_id).single();
  const changed = Object.keys(patch).filter((k) => String((before as Any)?.[k] ?? '') !== String(patch[k] ?? ''));
  if (!changed.length) return { changed: 0 };
  const { error } = await admin.from('organizations').update(Object.fromEntries(changed.map((k) => [k, patch[k]]))).eq('id', order.organization_id);
  if (error) throw new Fail(error.message);
  await log(admin, order, ctx.userId, 'settings', `Réglages mis à jour : ${changed.map((k) => SETTINGS_LABEL[k] ?? k).join(', ')}`, {
    changes: Object.fromEntries(changed.map((k) => [k, { from: (before as Any)?.[k] ?? null, to: patch[k] }])),
  });
  return { changed: changed.length };
}

async function logoFromFile(ctx: Ctx, body: Any) {
  const { admin } = ctx;
  const order = await loadOrder(admin, body.order_id);
  await requireGrant(admin, order.organization_id);
  const { data: file } = await admin.from('setup_order_files').select('*').eq('id', String(body.file_id ?? '')).eq('order_id', order.id).maybeSingle();
  if (!file) throw new Fail('Fichier introuvable');
  const ext = (file.name.split('.').pop() ?? '').toLowerCase();
  const mime: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', svg: 'image/png', heic: 'image/png', heif: 'image/png' };
  if (!mime[ext]) throw new Fail('Le logo doit être une image PNG, JPG, WebP, SVG ou HEIC. Pour un PDF, exportez-le d’abord en PNG.');
  const { data: blob } = await admin.storage.from('setup-files').download(file.path);
  if (!blob) throw new Fail('Téléchargement impossible');
  // An SVG or HEIC becomes a PNG (documents and e-mails need a bitmap).
  let data: Blob | Uint8Array = blob;
  let outExt = ext === 'jpeg' ? 'jpg' : ext;
  if (ext === 'svg') {
    try {
      data = await svgToPng(new Uint8Array(await blob.arrayBuffer()), 1200);
      outExt = 'png';
    } catch {
      throw new Fail('Ce SVG n’a pas pu être converti en image. Demandez le logo en PNG.');
    }
  }
  if (ext === 'heic' || ext === 'heif') {
    const img = await heicPixels(new Uint8Array(await blob.arrayBuffer()), 1200);
    const { encode: pngEncode } = await import('npm:fast-png@6.4.0');
    data = pngEncode({ width: img.w, height: img.h, data: img.data, channels: 4 });
    outExt = 'png';
  }
  const path = `${order.organization_id}/branding/logo-${Date.now()}.${outExt}`;
  const { error } = await admin.storage.from('opus-storage').upload(path, data, { contentType: mime[ext], upsert: true });
  if (error) throw new Fail(error.message);
  await admin.from('organizations').update({ logo_url: path }).eq('id', order.organization_id);
  await log(admin, order, ctx.userId, 'logo', `Logo mis en place (« ${file.name} »)`);
  return { ok: true };
}

async function setStatus(ctx: Ctx, body: Any) {
  const { admin } = ctx;
  const order = await loadOrder(admin, body.order_id);
  const status = String(body.status ?? '');
  const labels: Record<string, string> = { in_progress: 'Configuration commencée', review: 'Contrôle final en cours', canceled: 'Commande annulée' };
  if (!labels[status]) throw new Fail('Statut non autorisé');
  if (!['paid', 'info_received', 'in_progress', 'review'].includes(order.status)) throw new Fail('Cette commande est terminée.');
  await admin.from('setup_orders').update({ status }).eq('id', order.id);
  if (status === 'canceled') {
    await admin.from('setup_access_grants').update({ revoked_at: new Date().toISOString(), revoked_reason: 'canceled' }).eq('organization_id', order.organization_id).is('revoked_at', null);
  }
  await log(admin, order, ctx.userId, 'status', labels[status], { status });
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Reminders

const REMIND = {
  subject: { fr: 'Votre mise en route attend vos informations', de: 'Ihre Einrichtung wartet auf Ihre Angaben', it: 'Il vostro avvio attende le vostre informazioni' },
  title: { fr: 'Il nous manque vos informations', de: 'Uns fehlen noch Ihre Angaben', it: 'Ci mancano le vostre informazioni' },
  body: {
    fr: 'Merci encore pour votre commande. Pour que nous puissions configurer votre Cantia, il reste à remplir le court formulaire et à déposer vos fichiers (liste de clients, modèles de documents…) sous Compte › Mise en route. Le délai de livraison commence dès que vous les envoyez.',
    de: 'Nochmals danke für Ihre Bestellung. Damit wir Ihr Cantia einrichten können, füllen Sie bitte das kurze Formular aus und laden Sie Ihre Dateien (Kundenliste, Dokumentvorlagen…) unter Konto › Einrichtung hoch. Die Lieferfrist beginnt, sobald Sie sie senden.',
    it: 'Grazie ancora per il vostro ordine. Per poter configurare il vostro Cantia, compilate il breve modulo e caricate i vostri file (elenco clienti, modelli di documenti…) sotto Account › Avvio. Il termine di consegna decorre dall’invio.',
  },
  cta: { fr: 'Remplir le formulaire', de: 'Formular ausfüllen', it: 'Compilare il modulo' },
  tagline: { fr: 'Cantia · Logiciel de gestion suisse', de: 'Cantia · Schweizer Verwaltungssoftware', it: 'Cantia · Software gestionale svizzero' },
} as const;

async function sendReminders(admin: SupabaseClient) {
  const cutoff = new Date(Date.now() - 3 * 86400000).toISOString();
  const { data: orders } = await admin.from('setup_orders').select('*').eq('status', 'paid').is('reminded_at', null).lt('paid_at', cutoff).limit(50);
  const apiKey = Deno.env.get('RESEND_API_KEY');
  let sent = 0;
  for (const o of orders ?? []) {
    let email: string | null = null;
    if (o.created_by) email = (await admin.auth.admin.getUserById(o.created_by)).data?.user?.email ?? null;
    await admin.from('setup_orders').update({ reminded_at: new Date().toISOString() }).eq('id', o.id);
    if (!email || !apiKey) continue;
    const l = (o.locale === 'de' || o.locale === 'it' ? o.locale : 'fr') as 'fr' | 'de' | 'it';
    const html = `<div style="background:#F7F1E6;padding:40px 20px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
    <div style="max-width:480px;margin:0 auto;background:#FFFFFF;border-radius:16px;border:1px solid #E6D8C2;overflow:hidden;">
      <div style="padding:24px 32px;background:#16120E;" bgcolor="#16120E"><img src="https://krijilwxhdlzflvnvrtl.supabase.co/storage/v1/object/public/brand/email/logo-on-dark-v1.png" width="170" height="32" alt="Cantia" style="display:block;border:0;height:32px;width:170px;" /></div>
      <div style="padding:32px;">
        <p style="margin:0 0 20px;font-size:22px;font-weight:700;color:#231A12;">${REMIND.title[l]}</p>
        <p style="margin:0 0 28px;font-size:15px;line-height:1.6;color:#231A12;">${REMIND.body[l]}</p>
        <p style="margin:0;text-align:center;"><a href="${APP_URL}/compte/mise-en-route?locale=${l}" style="display:inline-block;background:#A95C30;color:#fff;padding:14px 28px;border-radius:10px;font-weight:700;text-decoration:none;font-size:15px;">${REMIND.cta[l]}</a></p>
      </div>
    </div>
    <p style="max-width:480px;margin:20px auto 0;text-align:center;font-size:12px;color:#6E6151;line-height:1.6;">${REMIND.tagline[l]}<br/><a href="https://cantia.ch" style="color:#A95C30;text-decoration:none;font-weight:600;">cantia.ch</a></p>
  </div>`;
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: 'Cantia <info@cantia.ch>', reply_to: 'info@cantia.ch', to: [email], subject: REMIND.subject[l], html }),
    });
    if (res.ok) {
      sent++;
      await log(admin, o, null, 'reminder', 'Rappel envoyé : formulaire pas encore rempli');
    } else console.error('Resend error', res.status, await res.text());
  }
  return { checked: orders?.length ?? 0, sent };
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
}

// ---------------------------------------------------------------------------
// Sorting everything the customer sent: unpack the zips, give each file a
// chapter, plan the order, then work chapter by chapter.

type Chapter = 'reglages' | 'logo' | Kind | 'ignorer' | 'archive';
const CHAPTERS: Chapter[] = ['reglages', 'logo', 'clients', 'fournisseurs', 'catalogue', 'equipe', 'devis', 'factures', 'ignorer'];
const CHAPTER_HELP: Record<string, string> = {
  reglages: 'informations de l’entreprise : en-tête, adresse, IBAN, IDE, conditions générales, textes de devis ou factures, couleurs',
  logo: 'logo de l’entreprise (image ou fichier vectoriel)',
  clients: 'liste ou export de clients',
  fournisseurs: 'fournisseurs et sous-traitants',
  catalogue: 'catalogue d’articles, de prestations ou de prix',
  equipe: 'liste des employés ou de l’équipe à inviter',
  devis: 'devis ou offres (anciens ou en cours)',
  factures: 'factures (anciennes ou en cours)',
  ignorer: 'rien d’utile pour Cantia (photo de chantier, doublon, fichier vide ou système)',
};
const CONTENT_TYPE: Record<string, string> = {
  pdf: 'application/pdf', heic: 'image/heic', heif: 'image/heif', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml',
  csv: 'text/csv', txt: 'text/plain', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', xls: 'application/vnd.ms-excel',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', zip: 'application/zip', json: 'application/json', xml: 'application/xml',
};

async function orderFiles(admin: SupabaseClient, orderId: string): Promise<Any[]> {
  const out: Any[] = [];
  for (let from = 0; ; from += 1000) {
    const { data } = await admin.from('setup_order_files').select('*').eq('order_id', orderId).order('created_at').range(from, from + 999);
    out.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  return out;
}

const isZip = (name: string) => /\.zip$/i.test(name);
const skipEntry = (path: string) => {
  const base = path.split('/').pop() ?? path;
  return path.endsWith('/') || path.includes('__MACOSX/') || base.startsWith('.') || /^(thumbs\.db|desktop\.ini)$/i.test(base);
};

async function unpack(ctx: Ctx, body: Any) {
  const { admin } = ctx;
  const order = await loadOrder(admin, body.order_id);
  const files = await orderFiles(admin, order.id);
  const zips = files.filter((f) => isZip(f.name) && !f.unpacked_at);
  const BUDGET = 250;
  let created = 0;
  let remaining = 0;
  for (const zip of zips) {
    if (created >= BUDGET) { remaining++; continue; }
    const { data: blob } = await admin.storage.from('setup-files').download(zip.path);
    if (!blob) { remaining++; continue; }
    let entries: Record<string, Uint8Array>;
    try {
      entries = unzipSync(new Uint8Array(await blob.arrayBuffer()), { filter: (f) => !skipEntry(f.name) });
    } catch {
      await admin.from('setup_order_files').update({ unpacked_at: new Date().toISOString(), triage: { chapter: 'archive', summary: 'Archive illisible ou protégée par mot de passe.', error: 'Archive illisible' } }).eq('id', zip.id);
      continue;
    }
    const have = new Set(files.filter((f) => f.parent_id === zip.id).map((f) => f.name));
    const prefix = zip.name.replace(/\.zip$/i, '');
    const todo = Object.keys(entries).map((n) => ({ n, name: `${prefix}/${n}`.slice(-200) })).filter((e) => !have.has(e.name));
    const batch = todo.slice(0, BUDGET - created);
    for (let i = 0; i < batch.length; i += 6) {
      await Promise.all(batch.slice(i, i + 6).map(async (e, j) => {
        const data = entries[e.n];
        const ext = (e.n.split('.').pop() ?? '').toLowerCase();
        const safe = e.n.replace(/[^\w.\-]+/g, '_').slice(-100) || 'fichier';
        const path = `${order.organization_id}/${order.id}/zip-${zip.id.slice(0, 8)}/${Date.now()}-${i + j}-${safe}`;
        const { error } = await admin.storage.from('setup-files').upload(path, data, { contentType: CONTENT_TYPE[ext] ?? 'application/octet-stream', upsert: true });
        if (error) return;
        await admin.from('setup_order_files').insert({ order_id: order.id, organization_id: order.organization_id, kind: 'autre', path, name: e.name, size_bytes: data.length, uploaded_by: ctx.userId, parent_id: zip.id });
        created++;
      }));
    }
    if (batch.length === todo.length) {
      const count = have.size + batch.length;
      await admin.from('setup_order_files').update({ unpacked_at: new Date().toISOString(), triage: { chapter: 'archive', summary: `Archive ouverte : ${count} fichier(s).` } }).eq('id', zip.id);
      await log(admin, order, ctx.userId, 'unpack', `Archive « ${zip.name} » ouverte (${count} fichiers)`);
    } else remaining++;
  }
  return { created, remaining };
}

// A short look at a file for sorting: the first lines of a table, the start
// of a text, or the document or image itself when it is light enough.
async function previewOf(admin: SupabaseClient, order: Any, file: Any): Promise<{ text: string; media?: Source['media']; rows?: number }> {
  const src = await readSource(admin, order, file.id, null, null);
  if (src.table) {
    return { text: `Tableau${src.sheets && src.sheets.length > 1 ? ` (feuilles : ${src.sheets.join(', ')})` : ''}, ${src.table.length} lignes. Début :\n${src.table.slice(0, 12).map((r) => r.slice(0, 20).map((c) => c.slice(0, 40)).join(' | ')).join('\n')}`, rows: src.table.length };
  }
  if (src.media) {
    const heavy = src.media.data.length > 4_000_000;
    return { text: src.text ? src.text.slice(0, 1500) : heavy ? 'Document lourd, non montré : classe-le d’après son nom.' : '', media: heavy ? undefined : src.media };
  }
  return { text: (src.text ?? '').slice(0, 3000) };
}

async function triage(ctx: Ctx, body: Any) {
  const { admin } = ctx;
  const order = await loadOrder(admin, body.order_id);
  const files = await orderFiles(admin, order.id);
  // Several sorters can run side by side: each takes the files whose id
  // falls in its slot, so no file is read twice.
  const slots = Math.max(1, Math.min(8, Number(body.slots) || 1));
  const slot = Math.max(0, Math.min(slots - 1, Number(body.slot) || 0));
  const todo = files.filter((f) => !f.triage && !isZip(f.name) && parseInt(String(f.id).slice(-4), 16) % slots === slot);
  if (files.some((f) => isZip(f.name) && !f.unpacked_at)) throw new Fail('Ouvrez d’abord les archives ZIP (unpack).');
  let failed = 0;

  // A batch: up to 12 files, at most 3 documents or images shown to the AI.
  const batch: { file: Any; preview: { text: string; media?: Source['media']; rows?: number } }[] = [];
  let media = 0;
  for (const file of todo) {
    if (batch.length >= 12) break;
    // No download for a document or image the batch has no room for.
    if (media >= 3 && /\.(pdf|png|jpe?g|jfif|webp|gif|svg|heic|heif)$/i.test(file.name)) continue;
    try {
      const preview = await previewOf(admin, order, file);
      if (preview.media) {
        if (media >= 3) continue;
        media++;
      }
      batch.push({ file, preview });
    } catch (e) {
      await admin.from('setup_order_files').update({ triage: { chapter: 'ignorer', summary: 'Fichier illisible pour l’IA.', error: e instanceof Error ? e.message : String(e) } }).eq('id', file.id);
      failed++;
      if (failed >= 12) break;
    }
  }
  if (batch.length) {
    const system = `${CONTEXT}
Le client a envoyé des fichiers pour sa mise en route. Classe chaque fichier dans UN chapitre :
${CHAPTERS.map((c) => `- "${c}" : ${CHAPTER_HELP[c]}`).join('\n')}
Réponds UNIQUEMENT avec un JSON : {"files":[{"i":<index>,"chapter":"<chapitre>","summary":"<une phrase en français : ce que contient le fichier, combien d'entrées environ>","rows":<nombre d'entrées estimé ou null>,"question":"<une question à poser à l'administrateur si quelque chose est ambigu (colonnes mélangées, plusieurs types de données, doublon probable…), sinon null>"}]}
Un fichier qui mélange plusieurs types : choisis le principal et dis-le dans la question.`;
    const content: Any[] = [{ type: 'text', text: `Informations données par le client : ${JSON.stringify(order.intake ?? {})}` }];
    batch.forEach((b, i) => {
      content.push({ type: 'text', text: `--- Fichier ${i} : « ${b.file.name} » (${Math.round((b.file.size_bytes ?? 0) / 1024)} Ko)\n${b.preview.text}` });
      if (b.preview.media) content.push({ type: b.preview.media.type, source: { type: 'base64', media_type: b.preview.media.mime, data: b.preview.media.data } });
    });
    const out = await claude(system, content, 4000);
    const answers = new Map<number, Any>((Array.isArray(out.files) ? out.files : []).map((f: Any) => [Number(f.i), f]));
    await Promise.all(batch.map((b, i) => {
      const a = answers.get(i) ?? {};
      const chapter = CHAPTERS.includes(a.chapter) ? a.chapter : 'ignorer';
      return admin.from('setup_order_files').update({
        triage: {
          chapter,
          summary: String(a.summary ?? 'Non classé.').slice(0, 400),
          rows: Number.isFinite(Number(a.rows)) ? Number(a.rows) : b.preview.rows ?? null,
          question: a.question ? String(a.question).slice(0, 400) : null,
        },
      }).eq('id', b.file.id);
    }));
  }
  const left = (await orderFiles(admin, order.id)).filter((f) => !f.triage && !isZip(f.name)).length;
  return { done: batch.length + failed, remaining: left };
}

async function buildPlan(ctx: Ctx, body: Any) {
  const { admin } = ctx;
  const order = await loadOrder(admin, body.order_id);
  const files = (await orderFiles(admin, order.id)).filter((f) => f.triage && f.triage.chapter !== 'archive');
  if (!files.length) throw new Fail('Aucun fichier trié pour l’instant.');
  const lines = files.slice(0, 1500).map((f) => `- [${f.triage.chapter}] ${f.name} : ${f.triage.summary}${f.triage.question ? ` (question : ${f.triage.question})` : ''}`).join('\n');
  const system = `${CONTEXT}
Voici tous les fichiers envoyés par le client, déjà classés par chapitre. Prépare le plan de travail de l'administrateur, chapitre par chapitre, dans cet ordre : reglages, logo, clients, fournisseurs, catalogue, equipe, devis, factures (seulement les chapitres qui ont des fichiers).
Réponds UNIQUEMENT avec un JSON : {"overview":"<3 phrases en français : ce que le client a envoyé, ce qui manque, par quoi commencer>","chapters":[{"chapter":"<chapitre>","summary":"<1 à 2 phrases : ce qu'il y a à faire, combien d'entrées environ, les fichiers à fusionner ou en double>","questions":["<question précise à trancher avant l'import, par ex. quelle liste fait foi, doit-on garder les clients sans adresse>"]}]}
Pose seulement les questions utiles (0 à 3 par chapitre). N'invente rien.`;
  const out = await claude(system, [{ type: 'text', text: `Offre : ${order.offer}\nInformations du client : ${JSON.stringify(order.intake ?? {})}\n\nFichiers :\n${lines}` }], 4000);
  const plan = {
    generated_at: new Date().toISOString(),
    overview: String(out.overview ?? ''),
    chapters: (Array.isArray(out.chapters) ? out.chapters : [])
      .filter((c: Any) => CHAPTERS.includes(c.chapter) && c.chapter !== 'ignorer')
      .map((c: Any) => ({ chapter: c.chapter, summary: String(c.summary ?? ''), questions: (Array.isArray(c.questions) ? c.questions : []).map(String).slice(0, 5) })),
    answers: order.plan?.answers ?? {},
  };
  await admin.from('setup_orders').update({ plan }).eq('id', order.id);
  return { plan };
}

async function planAnswers(ctx: Ctx, body: Any) {
  const { admin } = ctx;
  const order = await loadOrder(admin, body.order_id);
  if (!order.plan) throw new Fail('Lancez d’abord l’analyse.');
  const answers: Record<string, string> = {};
  for (const [k, v] of Object.entries(body.answers ?? {})) answers[String(k).slice(0, 40)] = String(v ?? '').slice(0, 2000);
  await admin.from('setup_orders').update({ plan: { ...order.plan, answers } }).eq('id', order.id);
  return { ok: true };
}

async function fileChapter(ctx: Ctx, body: Any) {
  const { admin } = ctx;
  const chapter = String(body.chapter ?? '') as Chapter;
  if (!CHAPTERS.includes(chapter)) throw new Fail('Chapitre inconnu');
  const { data: file } = await admin.from('setup_order_files').select('id, triage').eq('id', String(body.file_id ?? '')).maybeSingle();
  if (!file) throw new Fail('Fichier introuvable');
  await admin.from('setup_order_files').update({ triage: { summary: '', ...(file.triage ?? {}), chapter, manual: true } }).eq('id', file.id);
  return { ok: true };
}

// One draft import per chapter, filled file by file (chapter_add_file), so
// a chapter of a hundred files never runs into the function's time limit.
async function chapterStart(ctx: Ctx, body: Any) {
  const { admin } = ctx;
  const order = await loadOrder(admin, body.order_id);
  const kind = String(body.chapter ?? '') as Kind;
  if (!KINDS.includes(kind)) throw new Fail('Ce chapitre ne s’importe pas en lignes.');
  const files = (await orderFiles(admin, order.id)).filter((f) => f.triage?.chapter === kind && !f.triage?.error);
  if (!files.length) throw new Fail('Aucun fichier dans ce chapitre.');
  const { data: drafts } = await admin.from('setup_imports').select('id, mapping').eq('order_id', order.id).eq('kind', kind).eq('status', 'draft');
  const old = (drafts ?? []).filter((d: Any) => d.mapping?.chapter).map((d: Any) => d.id);
  if (old.length) await admin.from('setup_imports').delete().in('id', old);
  const answer = order.plan?.answers?.[kind];
  const instruction = [body.instruction, answer].filter((x) => x && String(x).trim()).map(String).join('\n').slice(0, 2000) || null;
  const label = KIND_LABEL[kind][1];
  const { data, error } = await admin.from('setup_imports').insert({
    organization_id: order.organization_id,
    order_id: order.id,
    file_id: null,
    source_name: `Chapitre ${label} (${files.length} fichier${files.length > 1 ? 's' : ''})`,
    kind,
    method: 'ai_extract',
    instruction,
    mapping: { chapter: true, files: [] },
    ai_notes: '',
    rows: [],
    result: { summary: summarize([]) },
    created_by: ctx.userId,
  }).select('id').single();
  if (error) throw error;
  return { import_id: data.id, file_ids: files.map((f) => f.id) };
}

async function chapterAddFile(ctx: Ctx, body: Any) {
  const { admin } = ctx;
  const imp = await loadImport(admin, body.import_id);
  if (imp.status !== 'draft' || !imp.mapping?.chapter) throw new Fail('Ce chapitre n’est plus en préparation.');
  const order = await loadOrder(admin, imp.order_id);
  const kind = imp.kind as Kind;
  const fileId = String(body.file_id ?? '');
  const filesDone: Any[] = imp.mapping.files ?? [];
  if (filesDone.some((f) => f.id === fileId)) return { summary: imp.result?.summary };
  const { data: file } = await admin.from('setup_order_files').select('id, name').eq('id', fileId).eq('order_id', order.id).maybeSingle();
  if (!file) throw new Fail('Fichier introuvable');

  let fresh: Row[] = [];
  let note = '';
  try {
    const src = await readSource(admin, order, fileId, null, null);
    if (src.table && src.table.length >= 2) {
      const m = await aiMapTable(kind, src.table, imp.instruction);
      fresh = applyMapping(kind, src.table, m.headerRow, m.mapping);
      note = m.notes;
    } else {
      const x = await aiExtract(kind, src, imp.instruction);
      fresh = x.rows.map((v, i) => ({ n: i + 1, v, skip: false, issues: [] }));
      note = x.notes + (x.truncated ? ' Extraction arrêtée avant la fin (document long).' : '');
    }
  } catch (e) {
    note = `Non lu : ${e instanceof Error ? e.message : String(e)}`;
  }
  const rows: Row[] = [...(imp.rows ?? [])];
  let n = rows.length;
  for (const r of fresh) rows.push({ ...r, n: ++n, src: file.name } as Row);
  const existing = await loadExisting(admin, order.organization_id, kind);
  check(kind, rows, existing, LIMITS[order.offer]?.[kind] ?? 0, true);
  const summary = summarize(rows);
  const files = [...filesDone, { id: file.id, name: file.name, rows: fresh.length, notes: note }];
  await admin.from('setup_imports').update({
    rows,
    mapping: { ...imp.mapping, files },
    ai_notes: files.map((f) => `« ${f.name} » (${f.rows} ligne${f.rows > 1 ? 's' : ''}) : ${f.notes}`).join('\n').slice(0, 20000),
    result: { summary },
    updated_at: new Date().toISOString(),
  }).eq('id', imp.id);
  return { summary, rows: fresh.length, note };
}

async function settingsSuggest(ctx: Ctx, body: Any) {
  const { admin } = ctx;
  const order = await loadOrder(admin, body.order_id);
  const files = await orderFiles(admin, order.id);
  const rank: Record<string, number> = { reglages: 0, devis: 1, factures: 2 };
  const picks = files.filter((f) => f.triage && f.triage.chapter in rank && !f.triage.error).sort((a, b) => rank[a.triage.chapter] - rank[b.triage.chapter]).slice(0, 4);
  if (!picks.length) throw new Fail('Aucun document de réglages, devis ou facture pour lire les informations de l’entreprise.');
  const content: Any[] = [];
  for (const f of picks) {
    try {
      const src = await readSource(admin, order, f.id, null, null);
      content.push({ type: 'text', text: `--- « ${f.name} »` });
      if (src.media) content.push({ type: src.media.type, source: { type: 'base64', media_type: src.media.mime, data: src.media.data } });
      if (src.text) content.push({ type: 'text', text: src.text.slice(0, 20000) });
      if (src.table) content.push({ type: 'text', text: src.table.slice(0, 60).map((r) => r.join(' | ')).join('\n') });
    } catch { /* unreadable: skipped */ }
  }
  const keys = ['name', 'street', 'postal_code', 'locality', 'phone', 'email', 'website', 'ide_number', 'iban', 'brand_color', 'devis_validity_days', 'devis_terms', 'footer_text', 'default_vat_rate'];
  const system = `${CONTEXT}
D'après ces documents de l'entreprise (en-têtes de devis et factures, conditions), relève ses informations. Champs : ${keys.map((k) => `"${k}" (${SETTINGS_LABEL[k]})`).join(', ')}. brand_color : couleur dominante de l'en-tête en hexadécimal #RRGGBB. devis_validity_days et default_vat_rate : nombres.
Réponds UNIQUEMENT avec un JSON : {"patch":{"<champ>":<valeur>}, "notes":"<1 à 3 phrases : d'où viennent les informations, ce qui est douteux>"}. N'inclus que ce qui est écrit clairement, n'invente rien.`;
  const out = await claude(system, content, 2000);
  const patch: Record<string, unknown> = {};
  for (const k of keys) if (out.patch?.[k] !== undefined && out.patch[k] !== null && out.patch[k] !== '') patch[k] = out.patch[k];
  return { patch, notes: String(out.notes ?? ''), files: picks.map((f) => f.name) };
}
