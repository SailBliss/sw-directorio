import { categoriesOf, slugify, statuses, videoUrl } from '../_shared/model.ts';
import type { Draft, Status } from '../_shared/model.ts';
import type { ReviewDetail } from '../_shared/review.ts';
import { array, complete, locations, mediaPaths, record, requireValue, string, uuid } from '../_shared/validation.ts';
import { categoriesFor, db, deletionEnabled, documents, draft, draftColumns, Failure, findPeople, getBrandRow,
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
    tokenExpiresAt: row.status === 'approved' ? row.form_token_expires_at : null, publishedAt: row.published_at, videoUrl: row.video_url };
}
function requireStatus(row: BrandRow, ...statuses: Status[]) {
  if (!statuses.includes(row.status)) throw new Failure(409, 'Esta acción no está disponible en el estado actual.');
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
      const raw = string(body.url, 2048, 'El enlace de video', true);
      const url = raw ? videoUrl(raw) : null;
      requireValue(!raw || url, 'Usa el enlace de una publicación o reel de Instagram.');
      return detail(await writeBrand(row, { video_url: url }));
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
      const stale = data.filter(file => file.id && Date.parse(file.created_at ?? '') < older && !keep.has(row.id + '/' + file.name))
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
