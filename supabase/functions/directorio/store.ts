import { createClient } from 'npm:@supabase/supabase-js@2.120.0';
import { amount, categoriesOf, coverOf } from '../_shared/model.ts';
import type { Brand, BrandContent, Draft, DraftSession, Status } from '../_shared/model.ts';
import type { Person, ReviewItem } from '../_shared/review.ts';
import { InputError, mediaPaths } from '../_shared/validation.ts';

export class Failure extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}
export const env = (name: string) => Deno.env.get(name)?.trim() ?? '';
export const connection = env('SUPABASE_URL');
export const db = createClient(connection, env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false, autoRefreshToken: false } });
export const mediaBucket = db.storage.from('brand-media');
export const documents = db.storage.from('private-documents');
export const payment = () => {
  const holder = env('PAYMENT_HOLDER');
  const key = env('PAYMENT_KEY');
  return holder && key ? { holder, key } : null;
};
export const paymentEnabled = () => {
  const data = payment();
  if (!data) throw new Failure(503, 'SW todavía no ha configurado el pago para este enlace.');
  return data;
};
export const deletionEnabled = () => env('DELETE_VERIFIED_RECEIPTS') === 'true';

type ContentRow = {
  name: string; description: string | null; story: string | null; price_range: Draft['priceRange'];
  categories: Draft['categories']; locations: Draft['locations']; modality: Draft['modality'];
  logo_path: Draft['logoPath']; gallery: Draft['gallery']; cover_image_id: Draft['coverImageId'];
  offerings: Draft['offerings']; useful_info: Draft['usefulInfo']; contacts: Draft['contacts']; primary_contact_id: Draft['primaryContactId'];
};
export type BrandRow = ContentRow & {
  id: string; profile_id: string; slug: string; status: Status; plan: Draft['plan']; amount_cop: number | null;
  reference_url: string; initial_description: string; category_proposals: string[]; location_proposals: Draft['locationProposals'];
  form_token_hash: string | null; form_token_expires_at: string | null; payment_receipt_path: string | null;
  payment_verified_at: string | null; published_at: string | null; video_url: string | null; created_at: string; updated_at: string; submitted_at: string | null;
};
type PersonRow = {
  id: string; full_name: string; phone: string; email: string | null; facebook_url: string | null; is_sw_member: boolean;
  membership_verified: boolean | null; consent_at: string; consent_version: string;
};
type PublicRow = ContentRow & Pick<BrandRow, 'slug' | 'published_at' | 'video_url'>;
const publicFields = 'slug,published_at,video_url,name,description,story,price_range,categories,locations,modality,logo_path,gallery,cover_image_id,offerings,useful_info,contacts,primary_contact_id';
const compactFields = 'slug,published_at,name,description,price_range,categories,locations,modality,logo_path,gallery,cover_image_id,offerings,useful_info';
const personFields = 'id,full_name,phone,email,facebook_url,is_sw_member,membership_verified,consent_at,consent_version';
export const issueFields = 'id,name,status,created_at,plan';

export function content(row: Partial<ContentRow> & Pick<ContentRow, 'name'>): BrandContent {
  return {
    name: row.name, description: row.description ?? '', story: row.story ?? '', priceRange: row.price_range ?? null,
    categories: row.categories ?? [], locations: row.locations ?? [], modality: row.modality ?? null,
    logoPath: row.logo_path ?? null, gallery: row.gallery ?? [], coverImageId: row.cover_image_id ?? null,
    offerings: row.offerings ?? [], usefulInfo: row.useful_info ?? [], contacts: row.contacts ?? [], primaryContactId: row.primary_contact_id ?? null,
  };
}
export function draft(row: BrandRow): Draft {
  return { ...content(row), plan: row.plan, categoryProposals: row.category_proposals, locationProposals: row.location_proposals };
}
export function draftColumns(patch: Partial<Draft>): Partial<BrandRow> {
  const { plan, name, description, story, priceRange, categories, locations, modality, gallery, offerings, contacts } = patch;
  return Object.fromEntries(Object.entries({ plan, name, description, story, price_range: priceRange, categories, locations,
    modality, logo_path: patch.logoPath, gallery, cover_image_id: patch.coverImageId, offerings, useful_info: patch.usefulInfo,
    contacts, primary_contact_id: patch.primaryContactId, category_proposals: patch.categoryProposals,
    location_proposals: patch.locationProposals }).filter(([, value]) => value !== undefined));
}
export const reviewItem = (b: Pick<BrandRow, 'id' | 'name' | 'status' | 'created_at' | 'plan'>): ReviewItem =>
  ({ id: b.id, name: b.name, status: b.status, createdAt: b.created_at, plan: b.plan });
export const person = (p: PersonRow): Person => ({
  id: p.id, fullName: p.full_name, phone: p.phone, email: p.email, facebookUrl: p.facebook_url,
  declaredMember: p.is_sw_member, verifiedMember: p.membership_verified, consentAt: p.consent_at, consentVersion: p.consent_version,
});
export async function getPerson(id: string) {
  const { data, error } = await db.from('profiles').select(personFields).eq('id', id).single();
  if (error) throw error;
  return person(data as PersonRow);
}
export async function findPeople(owner: Person) {
  const { data, error } = await db.from('profiles').select('id,full_name,phone,membership_verified').eq('phone', owner.phone).neq('id', owner.id).limit(25);
  if (error) throw error;
  return data.map(p => ({ id: p.id as string, fullName: p.full_name as string, phone: p.phone as string, verifiedMember: p.membership_verified as boolean | null }));
}
export async function publishedCategories() {
  const { data, error } = await db.from('brands').select('categories').eq('status', 'published').order('published_at');
  if (error) throw error;
  return categoriesOf(data as Pick<Brand,'categories'>[]);
}
export async function categoriesFor(row: BrandRow) {
  return categoriesOf([{ categories: row.categories }, { categories: await publishedCategories() }]);
}
export function signedUrl(value: string) {
  const base = env('PUBLIC_SUPABASE_URL');
  return base ? new URL(new URL(value).pathname + new URL(value).search, base).href : value;
}
export async function signMedia(paths: string[]) {
  if (!paths.length) return {};
  const { data, error } = await mediaBucket.createSignedUrls(paths, 600);
  if (error) throw error;
  return Object.fromEntries(data.flatMap(item => item.path && item.signedUrl ? [[item.path, signedUrl(item.signedUrl)]] : []));
}
export async function publicBrands(slug?: string) {
  const selection: string = slug ? publicFields : compactFields;
  let query = db.from('brands').select(selection).eq('status', 'published');
  if (slug) query = query.eq('slug', slug).limit(1);
  const { data, error } = await query.order('published_at', { ascending: false });
  if (error) throw error;
  const brands = (data as unknown as PublicRow[]).map(row => {
    const brand = content(row);
    if (!slug) {
      brand.gallery = brand.gallery.filter(i => i.id === brand.coverImageId);
      brand.offerings = brand.offerings.map(o => ({ name: o.name, imagePath: '' }));
      brand.usefulInfo = brand.usefulInfo.filter(info => ['delivery', 'home_service'].includes(info.type));
    }
    return { ...brand, slug: row.slug, publishedAt: row.published_at!, videoUrl: row.video_url ?? null };
  });
  if (slug && !brands.length) throw new Failure(404, 'No encontramos esta marca.');
  const paths = (brand: BrandContent) => slug ? mediaPaths(brand) : [coverOf(brand), brand.logoPath].filter((x): x is string => Boolean(x));
  const media = await signMedia([...new Set(brands.flatMap(paths))]);
  const result = brands.map(brand => ({ ...brand, media: Object.fromEntries(paths(brand).flatMap(path => media[path] ? [[path, media[path]]] : [])) }));
  return slug ? result[0] : result;
}
export async function writeBrand(row: BrandRow, patch: Partial<BrandRow>, tokenGuard = false) {
  let query = db.from('brands').update(patch).eq('id', row.id).eq('updated_at', row.updated_at).eq('status', row.status);
  if (tokenGuard) query = query.eq('form_token_hash', row.form_token_hash).gt('form_token_expires_at', new Date().toISOString());
  const { data, error } = await query.select('*').maybeSingle();
  if (error) throw error;
  if (!data) throw new Failure(409, 'La ficha cambió. Vuelve a intentar con la versión actual.');
  return data as BrandRow;
}
export async function getBrandRow(id: string) {
  const { data, error } = await db.from('brands').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  if (!data) throw new Failure(404, 'No encontramos esta ficha.');
  return data as BrandRow;
}
export async function draftSession(row: BrandRow, verified?: boolean): Promise<DraftSession> {
  const member = verified ?? (await getPerson(row.profile_id)).verifiedMember;
  if (member === null) throw new InputError('SW aún debe confirmar la membresía.');
  const [media, categories] = await Promise.all([signMedia(mediaPaths(content(row))), categoriesFor(row)]);
  return { draft: draft(row), member, amountCop: row.amount_cop ?? amount(row.plan, member), media, categories,
    savedReceipt: Boolean(row.payment_receipt_path), payment: payment(), revision: row.updated_at };
}
export async function cleanupRemoved(before: BrandRow, after: BrandRow, transient = false) {
  const retained = new Set(mediaPaths(content(after)));
  const removed = mediaPaths(content(before)).filter(path => path.startsWith(before.id + '/') && !retained.has(path));
  const receipt = before.payment_receipt_path;
  const results = await Promise.all([
    removed.length ? mediaBucket.remove(removed) : null,
    transient && receipt?.startsWith(before.id + '/') && receipt !== after.payment_receipt_path ? documents.remove([receipt]) : null,
  ]);
  return results.every(result => !result?.error);
}
export async function verifyMedia(row: BrandRow) {
  const paths = mediaPaths(content(row));
  if (paths.some(path => !path.startsWith(row.id + '/'))) throw new InputError('Hay imágenes que no pertenecen a la ficha.');
  const signed = await signMedia(paths);
  if (paths.some(path => !signed[path])) throw new InputError('Faltan imágenes guardadas. Revisa logo, galería y destacados.');
}
