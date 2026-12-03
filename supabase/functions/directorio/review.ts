import { amount, categoriesOf, phone, slugify, statuses, videoUrl } from '../_shared/model.ts';
import type { Draft, Status } from '../_shared/model.ts';
import type { ReviewDetail } from '../_shared/review.ts';
import { array, checkedPlan, complete, draftPatch, InputError, locations, mediaPaths, record, requireValue, string, unique, uuid, website } from '../_shared/validation.ts';
import { readFile } from './files.ts';
import { categoriesFor, cleanupRemoved, db, deletionEnabled, documents, draft, draftColumns, Failure, findPeople, getBrandRow,
  getPerson, issueFields, mediaBucket, publishedCategories, reviewItem, signedUrl, signMedia, verifyMedia, writeBrand } from './store.ts';
import type { BrandRow } from './store.ts';

async function newLink() {
  const hex = (bytes: Uint8Array) => Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
  const token = hex(crypto.getRandomValues(new Uint8Array(32)));
  const hash = hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))));
  return { token, hash, expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString() };
}
async function detail(row: BrandRow): Promise<ReviewDetail> {
  const owner = await getPerson(row.profile_id);
  const form = draft(row);
  const [matches, media, categories] = await Promise.all([findPeople(owner), signMedia(mediaPaths(form)), categoriesFor(row)]);
  return { ...reviewItem(row), revision: row.updated_at, person: owner, matches, draft: form, media, categories, slug: row.slug,
    referenceUrl: row.reference_url, initialDescription: row.initial_description, amountCop: row.amount_cop,
    paymentVerifiedAt: row.payment_verified_at, receipt: Boolean(row.payment_receipt_path), canDeleteReceipt: deletionEnabled(),
    canChangePlan: canChangePlan(row), tokenExpiresAt: row.status === 'approved' ? row.form_token_expires_at : null,
    publishedAt: row.published_at, videoUrl: row.video_url };
}
function requireStatus(row: BrandRow, ...statuses: Status[]) {
  if (!statuses.includes(row.status)) throw new Failure(409, 'Esta acción no está disponible en el estado actual.');
}
function canChangePlan(row: BrandRow) {
  return (row.status === 'pending' || row.status === 'approved') && !row.submitted_at && !row.payment_receipt_path;
}
// A staged image belongs to one brand revision and stays private until that revision is saved.
function editPrefix(row: BrandRow) {
  return row.id + '/edit-' + row.updated_at.replace(/\D/g, '') + '-';
}
function editPath(row: BrandRow, kind: string, id: string, path: unknown): path is string {
  const base = editPrefix(row) + kind + '-' + id;
  return path === base + '.jpg' || path === base + '.png';
}
function stagedPath(row: BrandRow, kind: string, path: string) {
  const prefix = editPrefix(row) + kind + '-';
  const id = path.slice(prefix.length, -4);
  return path.startsWith(prefix) && uuid(id) && editPath(row, kind, id, path);
}
export async function uploadEditMedia(form: FormData) {
  const id = form.get('id');
  const kind = form.get('kind');
  const key = form.get('uploadKey');
  requireValue(uuid(id) && uuid(key), 'Selecciona una ficha y una imagen válidas.');
  requireValue(kind === 'logo' || kind === 'gallery' || kind === 'offering', 'Tipo de imagen no disponible.');
  const row = await getBrandRow(id);
  if (form.get('revision') !== row.updated_at) throw new Failure(409, 'La ficha cambió. Actualiza el detalle.');
  const file = await readFile(form.get('file'), kind).catch(error => { throw new InputError(error.message); });
  const path = editPrefix(row) + kind + '-' + key + '.' + file.ext;
  const { error } = await mediaBucket.upload(path, file.bytes, { contentType: file.type, upsert: false, cacheControl: '60' });
  if (error && !(await mediaBucket.exists(path)).data) {
    throw new Failure(502, 'No se pudo guardar la imagen. Reintenta.');
  }
  return { path };
}
function changedVideo(value: unknown) {
  const raw = string(value, 2048, 'El enlace de video', true);
  const url = raw ? videoUrl(raw) : null;
  requireValue(!raw || url, 'Usa el enlace de una publicación o reel de Instagram.');
  return url;
}
async function editBrand(row: BrandRow, body: Record<string, unknown>) {
  const fields = record(body.fields);
  const live = row.status === 'published' || row.status === 'archived';
  const allowIncomplete = !live && row.status !== 'submitted';
  const current = draft(row);
  const canonical = new Map((await publishedCategories()).map(category => [category.id, category]));
  for (const category of current.categories) if (!canonical.has(category.id)) canonical.set(category.id, category);
  for (const value of array(fields.categories, 10)) {
    const category = record(value);
    if (typeof category.id === 'string' && canonical.has(category.id)) continue;
    const label = string(category.label, 80, 'La categoría');
    const id = slugify(label);
    requireValue(id && id.length <= 100 && category.id === id, 'Escribe un nombre válido para la categoría.');
    canonical.set(id, { id, label });
  }
  const catalog = [...canonical.values()];
  const plan = checkedPlan(fields.plan);
  const updatePlan = plan !== row.plan;
  requireValue(!updatePlan || canChangePlan(row), 'El plan ya tiene un comprobante o un envío registrado.');
  const gallery = array(fields.gallery, 10).map(value => {
    const item = record(value);
    const id = string(item.id, 70, 'La foto');
    const saved = current.gallery.find(image => image.id === id && image.path === item.path);
    if (saved) return saved;
    requireValue(uuid(id) && editPath(row, 'gallery', id, item.path), 'La foto no pertenece a esta ficha.');
    return { id, path: item.path };
  });
  unique(gallery.map(photo => photo.id), 'fotos');
  const logoPath = fields.logoPath === null ? null : string(fields.logoPath, 250, 'El logo');
  requireValue(!logoPath || logoPath === current.logoPath || stagedPath(row, 'logo', logoPath), 'El logo no pertenece a esta ficha.');
  const coverImageId = gallery.length ? string(fields.coverImageId, 70, 'La portada') : null;
  requireValue(!gallery.length || gallery.some(image => image.id === coverImageId), 'Elige una portada de la galería.');
  const offeringInputs = array(fields.offerings, 3).map(record);
  const stagedOfferings = offeringInputs.flatMap(item => typeof item.imagePath === 'string' &&
    stagedPath(row, 'offering', item.imagePath) ? [{ name: '', imagePath: item.imagePath }] : []);
  const offerings = draftPatch('offerings', fields, { ...current, gallery: [...current.gallery, ...gallery],
    offerings: [...current.offerings, ...stagedOfferings] }, catalog, allowIncomplete).offerings!.map((offering, index) => {
    const value = offeringInputs[index].description;
    const description = value === undefined ? '' : string(value, 400, 'La descripción del destacado', true);
    return { name: offering.name, imagePath: offering.imagePath, ...(description && { description }) };
  });
  const form: Draft = {
    ...current, ...draftPatch('brand', fields, current, catalog, allowIncomplete),
    ...draftPatch('story', fields, current, catalog, allowIncomplete),
    ...draftPatch('contacts', fields, current, catalog, allowIncomplete),
    plan, logoPath, gallery, coverImageId, offerings,
  };
  if (!allowIncomplete) complete(form, catalog, live);
  const owner = updatePlan ? await getPerson(row.profile_id) : null;
  const next = { ...draftColumns(form), video_url: changedVideo(body.videoUrl), reference_url: website(body.referenceUrl, 'la marca'),
    initial_description: string(body.initialDescription, 500, 'Lo que ofrece la marca'),
    ...(owner?.verifiedMember != null && { amount_cop: amount(plan, owner.verifiedMember) }) };
  await verifyMedia({ ...row, ...next });
  const saved = await writeBrand(row, next);
  await cleanupRemoved(row, saved).catch(() => false);
  return saved;
}
async function editPerson(row: BrandRow, body: Record<string, unknown>) {
  const before = await getPerson(row.profile_id);
  const expected = record(body.expected);
  const editable = ['id', 'fullName', 'phone', 'email', 'facebookUrl', 'declaredMember'] as const;
  if (editable.some(key => before[key] !== expected[key])) throw new Failure(409, 'Los datos de la responsable cambiaron. Actualiza el detalle.');
  const fields = record(body.fields);
  const whatsapp = phone(string(fields.phone, 30, 'El WhatsApp privado'));
  requireValue(whatsapp, 'Escribe un WhatsApp válido con código de país.');
  const email = string(fields.email, 254, 'El correo', true);
  requireValue(!email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), 'Escribe un correo válido.');
  requireValue(typeof fields.declaredMember === 'boolean', 'Indica la membresía declarada.');
  const raw = string(fields.facebookUrl, 2048, 'El enlace de Facebook', true);
  const facebook = raw ? website(raw, 'Facebook') : null;
  requireValue(!fields.declaredMember || facebook, 'Agrega el perfil de Facebook para la membresía declarada.');
  requireValue(!facebook || /^(www\.|m\.)?facebook\.com$/i.test(new URL(facebook).hostname), 'Usa un enlace de perfil de Facebook.');
  let query = db.from('profiles').update({ full_name: string(fields.fullName, 120, 'El nombre de la responsable'), phone: whatsapp,
    email: email || null, facebook_url: facebook, is_sw_member: fields.declaredMember })
    .eq('id', before.id).eq('full_name', before.fullName).eq('phone', before.phone).eq('is_sw_member', before.declaredMember);
  query = before.email === null ? query.is('email', null) : query.eq('email', before.email);
  query = before.facebookUrl === null ? query.is('facebook_url', null) : query.eq('facebook_url', before.facebookUrl);
  const { data, error } = await query.select('id').maybeSingle();
  if (error) throw error;
  if (!data) throw new Failure(409, 'Los datos de la responsable cambiaron. Actualiza el detalle.');
  return getBrandRow(row.id);
}
async function removeReceipt(row: BrandRow) {
  if (!deletionEnabled()) throw new Failure(409, 'SW todavía debe confirmar la política de conservación de comprobantes.');
  const path = row.payment_receipt_path;
  if (!path) return row;
  if (!path.startsWith(row.id + '/')) throw new Failure(409, 'El comprobante no pertenece a esta ficha.');
  const { error } = await documents.remove([path]);
  if (error) throw new Failure(502, 'No se pudo retirar el comprobante. Se conserva su referencia para reintentar.');
  const exists = await documents.exists(path).then(result => result.data).catch(() => true);
  if (exists) throw new Failure(502, 'No se confirmó la eliminación. Reintenta desde revisión.');
  return writeBrand(row, { payment_receipt_path: null });
}
async function normalizeProposals(row: BrandRow, body: Record<string, unknown>) {
  requireStatus(row, 'submitted');
  const canonical = await publishedCategories();
  const edits = array(body.categories, 10);
  requireValue(edits.length === row.category_proposals.length, 'Revisa todas las propuestas de categoría.');
  const categories = new Map(row.categories.map(c => [c.id, canonical.find(item => item.id === c.id) ?? c]));
  for (const value of edits) {
    const label = string(value, 80, 'La categoría', true);
    if (!label) continue;
    const id = slugify(label);
    requireValue(id, 'Escribe un nombre válido para la categoría.');
    categories.set(id, canonical.find(c => c.id === id) ?? categories.get(id) ?? { id, label });
  }
  requireValue(categories.size > 0 && categories.size <= 10, 'Elige entre una y diez categorías normalizadas.');
  const editsLocations = array(body.locations, 12);
  requireValue(editsLocations.length === row.location_proposals.length, 'Revisa todas las propuestas de ubicación.');
  const resolved = editsLocations.flatMap((value, i) => {
    if (value === null) return [];
    const loc = record(value);
    return [{ cityId: loc.cityId, zoneId: loc.zoneId, address: row.location_proposals[i].address }];
  });
  const normalized = locations([...row.locations, ...resolved]);
  requireValue(row.modality === 'virtual' || normalized.length, 'Conserva al menos una ubicación para atención presencial.');
  return writeBrand(row, draftColumns({ categories: categoriesOf([{ categories: [...categories.values()] }]), categoryProposals: [],
    locations: normalized, locationProposals: [] }));
}
export async function adminAction(action: string, body: Record<string, unknown>) {
  if (action === 'admin-list') {
    requireValue(typeof body.status === 'string' && statuses.includes(body.status as Status), 'Selecciona un estado válido.');
    const { data, error } = await db.from('brands').select(issueFields).eq('status', body.status).order('created_at', { ascending: false });
    if (error) throw error;
    return data.map(item => reviewItem(item as BrandRow));
  }
  requireValue(uuid(body.id), 'Selecciona una ficha válida.');
  const row = await getBrandRow(body.id);
  if (action === 'admin-detail') return detail(row);
  if (action === 'admin-receipt') {
    const path = row.payment_receipt_path;
    requireValue(path && path.startsWith(row.id + '/'), 'No hay un comprobante disponible.');
    const { data, error } = await documents.createSignedUrl(path, 120, { download: true });
    if (error) throw new Failure(404, 'El comprobante no está disponible.');
    return { url: signedUrl(data.signedUrl) };
  }
  if (body.revision !== row.updated_at) throw new Failure(409, 'La ficha cambió. Actualiza el detalle.');
  switch (action) {
    case 'admin-edit-brand': return detail(await editBrand(row, body));
    case 'admin-edit-person': return detail(await editPerson(row, body));
    case 'admin-link-person': {
      requireStatus(row, 'pending');
      const candidates = await findPeople(await getPerson(row.profile_id));
      const selection = candidates.find(p => p.id === body.profileId);
      requireValue(selection, 'Selecciona una coincidencia revisada de esta persona.');
      return detail(await writeBrand(row, { profile_id: selection.id }));
    }
    case 'admin-approve': {
      requireStatus(row, 'pending');
      requireValue(typeof body.member === 'boolean', 'Confirma si la persona es miembro.');
      const link = await newLink();
      const { data, error } = await db.rpc('directorio_approve', { brand_id: row.id, expected_revision: row.updated_at,
        member: body.member, token_hash: link.hash, expires_at: link.expiresAt });
      if (error) throw error;
      if (!data) throw new Failure(409, 'La ficha cambió o la persona ya tiene una decisión de membresía vigente.');
      return { token: link.token, detail: await detail(await getBrandRow(row.id)) };
    }
    case 'admin-regenerate': {
      requireStatus(row, 'approved', 'submitted');
      const link = await newLink();
      const updated = await writeBrand(row, { status: 'approved', form_token_hash: link.hash, form_token_expires_at: link.expiresAt, payment_verified_at: null });
      return { token: link.token, detail: await detail(updated) };
    }
    case 'admin-reject': {
      requireStatus(row, 'pending', 'approved', 'submitted');
      return detail(await writeBrand(row, { status: 'rejected', form_token_hash: null, form_token_expires_at: null }));
    }
    case 'admin-video': {
      requireStatus(row, 'submitted', 'published');
      return detail(await writeBrand(row, { video_url: changedVideo(body.url) }));
    }
    case 'admin-normalize': return detail(await normalizeProposals(row, body));
    case 'admin-verify-payment': {
      requireStatus(row, 'submitted');
      requireValue(body.verified === true && row.amount_cop !== null && body.amount === row.amount_cop, 'Confirma el monto verificado con la transferencia.');
      requireValue(row.payment_receipt_path?.startsWith(row.id + '/'), 'La ficha no tiene comprobante.');
      const exists = await documents.exists(row.payment_receipt_path!).then(result => result.data).catch(() => false);
      if (!exists) throw new Failure(409, 'No se pudo comprobar el archivo guardado.');
      return detail(await writeBrand(row, { payment_verified_at: row.payment_verified_at ?? new Date().toISOString() }));
    }
    case 'admin-publish': {
      requireStatus(row, 'submitted');
      requireValue(row.payment_verified_at && row.amount_cop !== null, 'Primero verifica la transferencia.');
      const canonical = await publishedCategories();
      const form: Draft = { ...draft(row), categories: row.categories.map(c => canonical.find(n => n.id === c.id) ?? c) };
      complete(form, categoriesOf([{ categories: form.categories }, { categories: canonical }]), true);
      requireValue(form.categories.every((c, i) => c.label === row.categories[i].label), 'Actualiza las categorías normalizadas.');
      await verifyMedia(row);
      const { data, error } = await db.rpc('directorio_publish', { brand_id: row.id, expected_revision: row.updated_at });
      if (error) throw error;
      if (data !== 'ok') throw new Failure(409, data === 'categories' ? 'Cambió el catálogo. Normaliza las categorías otra vez.' : 'La ficha cambió. Actualiza el detalle.');
      let published = await getBrandRow(row.id);
      if (deletionEnabled() && published.payment_receipt_path) {
        try { published = await removeReceipt(published); } catch { /* The published detail preserves the path and offers a retry. */ }
      }
      return detail(published);
    }
    case 'admin-archive': requireStatus(row, 'published'); return detail(await writeBrand(row, { status: 'archived' }));
    case 'admin-clean-receipt': {
      requireStatus(row, 'published', 'archived');
      requireValue(row.payment_verified_at, 'Primero verifica la transferencia.');
      return detail(await removeReceipt(row));
    }
    case 'admin-clean-media': {
      requireStatus(row, 'submitted', 'published', 'archived', 'rejected');
      const keep = new Set(mediaPaths(draft(row)));
      const { data, error } = await mediaBucket.list(row.id, { limit: 1000 });
      if (error) throw error;
      const older = Date.now() - 300_000;
      const stale = data.filter(file => {
        const created = Date.parse(file.created_at ?? '');
        return file.id && created < older && !keep.has(row.id + '/' + file.name) &&
          (!file.name.startsWith('edit-') || created < Date.parse(row.updated_at) - 1);
      })
        .map(file => row.id + '/' + file.name);
      if (stale.length) {
        const { error } = await mediaBucket.remove(stale);
        if (error) throw new Failure(502, 'No pudimos retirar las imágenes descartadas. Reintenta.');
      }
      return detail(row);
    }
    default: throw new Failure(404, 'Acción no disponible.');
  }
}
