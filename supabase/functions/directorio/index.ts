import { amount, slugify } from '../_shared/model.ts';
import { application, array, draftPatch, draftSteps, complete, InputError, mediaPaths, record, requireValue, string, unique, uuid } from '../_shared/validation.ts';
import type { DraftStep } from '../_shared/validation.ts';
import { adminAction, uploadEditMedia } from './review.ts';
import { readFile } from './files.ts';
import { categoriesFor, cleanupRemoved, db, documents, draft, draftColumns, draftSession, env, Failure,
  getPerson, mediaBucket, paymentEnabled, publicBrands, verifyMedia, writeBrand } from './store.ts';
import type { BrandRow } from './store.ts';

const digest = async (value: string) => hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))));
const hex = (value: Uint8Array) => Array.from(value, byte => byte.toString(16).padStart(2, '0')).join('');
const tokenPattern = /^[a-f0-9]{64}$/;
const origins = new Set(env('ALLOWED_ORIGINS').split(',').map(origin => origin.trim()).filter(Boolean));

async function readBody(request: Request, limit: number) {
  if (Number(request.headers.get('content-length')) > limit) throw new Failure(413, 'La solicitud es demasiado grande.');
  if (!request.body) return new Uint8Array();
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.length;
    if (length > limit) { void reader.cancel(); throw new Failure(413, 'La solicitud es demasiado grande.'); }
    chunks.push(value);
  }
  const result = new Uint8Array(length);
  let at = 0;
  for (const chunk of chunks) { result.set(chunk, at); at += chunk.length; }
  return result;
}
async function jsonBody(request: Request) {
  const data = await readBody(request, 64 * 1024);
  try { return data.length ? record(JSON.parse(new TextDecoder().decode(data))) : {}; }
  catch { throw new Failure(400, 'La solicitud no tiene el formato esperado.'); }
}
async function requireAdmin(request: Request) {
  const token = request.headers.get('authorization')?.match(/^Bearer ([^ ]+)$/i)?.[1];
  const uid = env('ADMIN_USER_ID');
  if (!token) throw new Failure(401, 'Inicia sesión para continuar.');
  if (!uuid(uid)) throw new Failure(503, 'SW todavía no ha configurado la revisión.');
  const { data, error } = await db.auth.getUser(token);
  if (error || !data.user) throw new Failure(401, 'Tu sesión expiró. Inicia sesión de nuevo.');
  if (data.user.id !== uid) throw new Failure(403, 'Tu cuenta no tiene acceso a la revisión.');
}
async function apply(body: Record<string, unknown>) {
  const secret = env('TURNSTILE_SECRET_KEY');
  const hostname = env('TURNSTILE_HOSTNAME');
  const consentVersion = env('CONSENT_VERSION');
  if (!secret || !hostname || !consentVersion) throw new Failure(503, 'Las postulaciones aún no están habilitadas.');
  const clean = application(body);
  requireValue(uuid(body.requestKey), 'Falta el identificador de la solicitud.');
  const challenge = string(body.challenge, 2048, 'La verificación');
  const h = await digest(body.requestKey + '|' + challenge);
  const attempt = h.slice(0, 8) + '-' + h.slice(8, 12) + '-4' + h.slice(13, 16) + '-8' + h.slice(17, 20) + '-' + h.slice(20, 32);
  const verified = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST', body: new URLSearchParams({ secret, response: challenge, idempotency_key: attempt }),
    signal: AbortSignal.timeout(10_000),
  }).then(response => response.ok ? response.json() : null).catch(() => null);
  if (!verified) throw new Failure(503, 'No pudimos verificar la solicitud. Intenta de nuevo.');
  requireValue(verified.success && verified.hostname === hostname && verified.action === 'application', 'Completa de nuevo la verificación.');
  const { data, error } = await db.rpc('directorio_apply', {
    request_id: body.requestKey, slug_base: slugify(clean.name).slice(0, 100).replace(/-$/, '') || 'marca',
    person_name: clean.fullName, brand_name: clean.name, whatsapp: clean.phone, facebook: clean.facebookUrl,
    member: clean.member, consent: consentVersion, chosen_plan: clean.plan, reference: clean.referenceUrl, initial: clean.initialDescription,
  });
  if (error) throw error;
  if (data === 'limited') throw new Failure(429, 'Has alcanzado el límite temporal de postulaciones. Intenta más tarde.');
  if (data !== 'ok') throw new Failure(409, 'Ya recibimos una postulación con esta solicitud. Abre una nueva postulación para otra marca.');
  return { ok: true };
}
async function tokenRow(token: unknown, allowSubmitted = false) {
  if (typeof token !== 'string' || !tokenPattern.test(token)) throw new Failure(404, 'Este enlace privado no está disponible.');
  const hash = await digest(token);
  const { data, error } = await db.from('brands').select('*').eq('form_token_hash', hash)
    .gt('form_token_expires_at', new Date().toISOString()).in('status', allowSubmitted ? ['approved', 'submitted'] : ['approved']).maybeSingle();
  if (error) throw error;
  if (!data) throw new Failure(404, 'Este enlace expiró, se revocó o ya se usó. Solicita otro a SW si necesitas corregir tu ficha.');
  return data as BrandRow;
}
function sameRevision(revision: unknown, row: BrandRow) {
  if (revision !== row.updated_at) throw new Failure(409, 'La ficha cambió. Vuelve a intentar con la versión actual.');
}
async function uploadForm(request: Request) {
  const type = request.headers.get('content-type') ?? '';
  if (!type.startsWith('multipart/form-data;')) throw new Failure(400, 'Selecciona un archivo para subir.');
  return new Response(await readBody(request, 10 * 1024 * 1024 + 64 * 1024), { headers: { 'Content-Type': type } })
    .formData().catch(() => { throw new Failure(400, 'No se pudo leer el archivo.'); });
}
async function upload(data: FormData) {
  const row = await tokenRow(data.get('token'));
  const kind = data.get('kind');
  requireValue(kind === 'logo' || kind === 'gallery' || kind === 'offering' || kind === 'receipt', 'Tipo de carga no disponible.');
  const id = data.get('uploadKey');
  requireValue(uuid(id), 'Falta el identificador de la carga.');
  const prefix = row.id + '/' + kind + '-' + id + '.';
  const existing = [...mediaPaths(draft(row)), row.payment_receipt_path].some(path => path?.startsWith(prefix));
  if (existing) return draftSession(row);
  sameRevision(data.get('revision'), row);
  const receipt = kind === 'receipt';
  if (receipt) { paymentEnabled(); requireValue(row.amount_cop !== null, 'Confirma el plan antes de subir el comprobante.'); }
  const file = await readFile(data.get('file'), kind).catch(error => { throw new InputError(error.message); });
  const path = prefix + file.ext;
  const patch: Partial<BrandRow> = {};
  if (kind === 'logo') patch.logo_path = path;
  if (receipt) patch.payment_receipt_path = path;
  if (kind === 'gallery') {
    const raw = data.get('gallery');
    let keep: unknown = [];
    try { if (typeof raw === 'string') keep = JSON.parse(raw); } catch { throw new InputError('Revisa las fotos de la galería.'); }
    const ids = array(keep, 9).map(value => string(value, 70, 'La foto'));
    unique(ids, 'fotos');
    const gallery = ids.map(id => {
      const photo = row.gallery.find(item => item.id === id);
      requireValue(photo, 'Esta foto no pertenece a la ficha.');
      return photo;
    });
    patch.gallery = [...gallery, { id, path }];
    patch.cover_image_id = gallery.find(photo => photo.id === data.get('cover'))?.id ?? gallery[0]?.id ?? id;
  }
  if (kind === 'offering') {
    const position = data.get('index');
    requireValue(typeof position === 'string' && /^[012]$/.test(position), 'Elige un destacado válido.');
    const name = string(data.get('name'), 120, 'El nombre del destacado', true);
    patch.offerings = Array.from({ length: 3 }, (_, i) => i === Number(position) ?
      { imagePath: path, name } : row.offerings[i] ?? { imagePath: '', name: '' });
  }
  const bucket = receipt ? documents : mediaBucket;
  const { error } = await bucket.upload(path, file.bytes, { contentType: file.type, upsert: false, cacheControl: '60' });
  if (error) {
    const latest = await tokenRow(data.get('token'));
    if ([...mediaPaths(draft(latest)), latest.payment_receipt_path].includes(path)) return draftSession(latest);
    throw new Failure(502, 'No se pudo guardar el archivo. Reintenta.');
  }
  let updated: BrandRow;
  try { updated = await writeBrand(row, patch, true); }
  catch (error) {
    // If the database response was lost, keep any file referenced by its committed row.
    const { data: persisted } = await db.from('brands').select('logo_path,gallery,offerings,payment_receipt_path').eq('id', row.id).maybeSingle();
    if (persisted && ![persisted.logo_path, persisted.payment_receipt_path, ...persisted.gallery.map((item: { path: string }) => item.path),
      ...persisted.offerings.map((item: { imagePath: string }) => item.imagePath)].includes(path)) await bucket.remove([path]);
    throw error;
  }
  await cleanupRemoved(row, updated, receipt);
  return draftSession(updated);
}
async function privateAction(action: string, body: Record<string, unknown>) {
  const row = await tokenRow(body.token, action === 'submit');
  if (action === 'draft') return draftSession(row);
  if (row.status === 'submitted') return { ok: true };
  sameRevision(body.revision, row);
  if (action === 'remove-logo') {
    const saved = await writeBrand(row, { logo_path: null }, true);
    await cleanupRemoved(row, saved);
    return draftSession(saved);
  }
  const member = (await getPerson(row.profile_id)).verifiedMember;
  requireValue(member !== null, 'SW aún debe confirmar la membresía.');
  const canonical = await categoriesFor(row);
  if (action === 'save') {
    requireValue(typeof body.step === 'string' && draftSteps.includes(body.step as DraftStep), 'El paso no es válido.');
    const patch = draftPatch(body.step as DraftStep, body.fields, draft(row), canonical);
    const values = draftColumns(patch);
    if (patch.plan) values.amount_cop = amount(patch.plan, member);
    const saved = await writeBrand(row, values, true);
    await cleanupRemoved(row, saved);
    return draftSession(saved, member);
  }
  paymentEnabled();
  complete(draft(row), canonical);
  requireValue(row.amount_cop === amount(row.plan, member), 'Vuelve al paso del plan para confirmar el valor vigente.');
  const path = row.payment_receipt_path;
  requireValue(path?.startsWith(row.id + '/'), 'Sube el comprobante antes de enviar.');
  const [exists] = await Promise.all([documents.exists(path!).then(result => result.data).catch(() => {
    throw new Failure(502, 'No pudimos comprobar el archivo. Reintenta.');
  }), verifyMedia(row)]);
  requireValue(exists, 'Sube de nuevo el comprobante antes de enviar.');
  try { await writeBrand(row, { status: 'submitted', submitted_at: new Date().toISOString() }, true); }
  catch (error) {
    if (!(error instanceof Failure && error.status === 409) || (await tokenRow(body.token, true)).status !== 'submitted') throw error;
  }
  return { ok: true };
}
Deno.serve(async request => {
  const origin = request.headers.get('origin');
  const headers = new Headers({
    'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer', 'Vary': 'Origin', 'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  });
  if (origin && origins.has(origin)) headers.set('Access-Control-Allow-Origin', origin);
  const respond = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status, headers });
  try {
    if (origin && !origins.has(origin)) throw new Failure(403, 'Origen no permitido.');
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    if (request.method !== 'POST') throw new Failure(405, 'Método no disponible.');
    const action = new URL(request.url).searchParams.get('action') ?? '';
    if (action === 'upload') return respond(await upload(await uploadForm(request)));
    if (action.startsWith('admin-')) await requireAdmin(request);
    if (action === 'admin-edit-media') return respond(await uploadEditMedia(await uploadForm(request)));
    const body = await jsonBody(request);
    switch (action) {
      case 'list': return respond(await publicBrands());
      case 'brand': return respond(await publicBrands(string(body.slug, 150, 'La marca')));
      case 'apply': return respond(await apply(body));
      case 'draft': case 'save': case 'submit': case 'remove-logo': return respond(await privateAction(action, body));
      default:
        if (action.startsWith('admin-')) return respond(await adminAction(action, body));
        throw new Failure(404, 'Acción no disponible.');
    }
  } catch (error) {
    if (error instanceof Failure) return respond({ error: error.message }, error.status);
    if (error instanceof InputError) return respond({ error: error.message }, 400);
    return respond({ error: 'No pudimos completar la solicitud. Intenta de nuevo.' }, 500);
  }
});
