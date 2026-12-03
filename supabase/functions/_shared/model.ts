export const plans = {
  founder: { name: 'Aliada Fundadora', member: 60000, external: 90000 },
  founder_video: { name: 'Aliada Fundadora + Video', member: 160000, external: 190000 },
} as const;
export type Plan = keyof typeof plans;
export const planCodes = ['founder', 'founder_video'] as const;
export const isPlan = (x: unknown): x is Plan => x === 'founder' || x === 'founder_video';
export const amount = (plan: Plan, member: boolean) => plans[plan][member ? 'member' : 'external'];
export const money = (value: number) => '$' + new Intl.NumberFormat('es-CO', { useGrouping: true }).format(value);
export const benefits = [
  'Perfil propio en DirectorioSW',
  'Derecho a una publicación comercial semanal en Facebook',
  'Publicaciones sin aprobación previa',
  'Presentación de tu marca en Instagram, TikTok, YouTube y Facebook',
];
export const videoBenefits = [
  'Todo lo incluido en Aliada Fundadora',
  'Video promocional personalizado',
  'Grabación, edición y subtítulos',
  'Publicación en Instagram Reels, Facebook, Shorts y TikTok',
  'Publicidad paga en TikTok',
  'Entrega del video final',
];
export const statuses = ['pending', 'approved', 'submitted', 'published', 'rejected', 'archived'] as const;
export type Status = typeof statuses[number];
export type Category = { id: string; label: string };
export type Location = { cityId: string; zoneId?: string; address?: string };
export type LocationProposal = { city: string; zone?: string; address?: string };
export const modalities = { physical: 'Presencial', virtual: 'Virtual', both: 'Presencial y virtual' } as const;
export type Modality = keyof typeof modalities;
export type Image = { id: string; path: string };
export type Offering = { name: string; imagePath: string; description?: string };
export const contactLabels = { whatsapp: 'WhatsApp', instagram: 'Instagram', facebook: 'Facebook', website: 'Sitio web', other: 'Otro' } as const;
export type Contact = { id: string; type: keyof typeof contactLabels; label: string; value: string };
export const days = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'] as const;
export type BusinessHours = {
  mode: 'fixed' | 'weekly' | 'appointment' | 'flexible';
  timezone: 'America/Bogota';
  weekly?: Partial<Record<typeof days[number], { start: string; end: string }[]>>;
};
export type UsefulInfo = { type: string; value: boolean | string | string[] | BusinessHours | { label: string; text: string } };
export type BrandContent = {
  name: string; description: string; story: string; priceRange: number | null;
  categories: Category[]; locations: Location[]; modality: Modality | null;
  logoPath: string | null; gallery: Image[]; coverImageId: string | null;
  offerings: Offering[]; usefulInfo: UsefulInfo[]; contacts: Contact[];
  primaryContactId: string | null;
};
export type Brand = BrandContent & { slug: string; publishedAt: string; videoUrl: string | null; media: Record<string, string> };
export type Draft = BrandContent & { plan: Plan; categoryProposals: string[]; locationProposals: LocationProposal[] };
export const emptyContent: BrandContent = {
  name: '', description: '', story: '', priceRange: null, categories: [], locations: [],
  modality: null, logoPath: null, gallery: [], coverImageId: null, offerings: [], usefulInfo: [],
  contacts: [], primaryContactId: null,
};
export type DraftSession = {
  draft: Draft; member: boolean; amountCop: number; media: Record<string, string>; savedReceipt: boolean;
  categories: Category[]; payment: { holder: string; key: string } | null; revision: string;
};
export const normalize = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim().replace(/\s+/g, ' ');
export const slugify = (s: string) => normalize(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export function webUrl(value: string): string {
  try {
    const url = new URL(value.trim());
    if (['http:', 'https:'].includes(url.protocol) && !url.username && !url.password) return url.href;
  } catch { /* invalid URL */ }
  return '';
}
export function phone(value: string): string {
  const cleaned = value.trim().replace(/[\s().-]/g, '');
  const local = /^3\d{9}$/.test(cleaned) ? '+57' + cleaned : cleaned;
  return /^\+[1-9]\d{7,14}$/.test(local) ? local : '';
}
export function instagram(value: string): string {
  const input = value.trim();
  if (/^@?[a-z\d_.]{1,30}$/i.test(input)) return 'https://www.instagram.com/' + input.replace(/^@/, '') + '/';
  const safe = webUrl(input);
  if (!safe) return '';
  const url = new URL(safe);
  return /^(www\.)?instagram\.com$/.test(url.hostname) && !url.port ? 'https://www.instagram.com' + url.pathname : '';
}
export function videoUrl(value: string): string {
  const safe = webUrl(value);
  if (!safe) return '';
  const url = new URL(safe);
  return /^(www\.)?instagram\.com$/.test(url.hostname) && !url.port && /^\/(p|reel)\/[\w-]+\/?$/.test(url.pathname)
    ? 'https://www.instagram.com' + url.pathname.replace(/\/?$/, '/') : '';
}
export function contactHref(contact: Contact): string {
  if (contact.type === 'whatsapp') {
    const number = phone(contact.value);
    return number ? 'https://wa.me/' + number.slice(1) : '';
  }
  return contact.type === 'instagram' ? instagram(contact.value) : webUrl(contact.value);
}
export const categoriesOf = (brands: { categories: Category[] }[]) => [...new Map(brands.flatMap(brand =>
  brand.categories.map(category => [category.id, category] as const))).values()]
  .sort((a, b) => a.label.localeCompare(b.label, 'es-CO'));
export const coverOf = (brand: BrandContent) => brand.gallery.find(image => image.id === brand.coverImageId)?.path;

