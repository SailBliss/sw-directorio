import { cities, hourModes, usefulFlags, usefulLabels, zones } from './catalog.ts';
import { contactHref, contactLabels, days, isPlan, normalize, phone, webUrl } from './model.ts';
import type { BrandContent, BusinessHours, Category, Contact, Draft, Location, LocationProposal, Modality, Plan, UsefulInfo } from './model.ts';

export class InputError extends Error {}
export function requireValue(condition: unknown, message: string): asserts condition {
  if (!condition) throw new InputError(message);
}
export function record(value: unknown): Record<string, unknown> {
  requireValue(value && typeof value === 'object' && !Array.isArray(value), 'Los datos no tienen el formato esperado.');
  return value as Record<string, unknown>;
}
export function string(value: unknown, max: number, label: string, optional = false) {
  requireValue(typeof value === 'string', label + ' debe ser texto.');
  const trimmed = value.trim();
  requireValue((optional || trimmed.length > 0) && trimmed.length <= max, label + ' debe tener ' + (optional ? 'hasta ' : 'entre 1 y ') + max + ' caracteres.');
  return trimmed;
}
export function array(value: unknown, max: number) {
  requireValue(Array.isArray(value) && value.length <= max, 'Revisa el número de opciones seleccionadas.');
  return value as unknown[];
}
export function unique(values: string[], label: string) {
  requireValue(new Set(values).size === values.length, 'Evita repetir ' + label + '.');
}
export function uuid(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}
export function website(value: unknown, label: string) {
  const result = webUrl(string(value, 2048, label));
  requireValue(result && result.length <= 2048, 'Escribe un enlace válido para ' + label + '.');
  return result;
}
export function checkedPlan(value: unknown): Plan {
  requireValue(isPlan(value), 'Elige un plan.');
  return value;
}
export function application(value: unknown) {
  const input = record(value);
  const fullName = string(input.fullName, 120, 'El nombre completo');
  const name = string(input.name, 120, 'El nombre de la marca');
  const whatsapp = phone(string(input.phone, 30, 'WhatsApp'));
  requireValue(whatsapp, 'Escribe un número de WhatsApp válido con código de país.');
  requireValue(typeof input.member === 'boolean', 'Indica si perteneces a SW Mujeres.');
  const facebookUrl = input.member ? website(input.facebookUrl, 'Facebook') : null;
  if (facebookUrl) requireValue(/^(www\.|m\.)?facebook\.com$/i.test(new URL(facebookUrl).hostname), 'Usa un enlace de perfil de Facebook.');
  requireValue(input.consent === true, 'Debes autorizar el contacto para enviar tu postulación.');
  return { fullName, name, phone: whatsapp, facebookUrl, member: input.member, plan: checkedPlan(input.plan),
    referenceUrl: website(input.referenceUrl, 'tu marca'), initialDescription: string(input.initialDescription, 500, 'Lo que ofrece tu marca') };
}
export function categories(value: unknown, canonical: Category[]) {
  const result = array(value, 10).map(item => {
    const id = string(record(item).id, 100, 'La categoría');
    const category = canonical.find(c => c.id === id);
    requireValue(category, 'Elige una categoría disponible o propón una nueva.');
    return category;
  });
  unique(result.map(c => c.id), 'categorías');
  return result;
}
export function locations(value: unknown): Location[] {
  const result = array(value, 12).map(item => {
    const loc = record(item);
    const cityId = string(loc.cityId, 100, 'La ciudad');
    requireValue(Object.hasOwn(cities, cityId), 'Selecciona una ciudad del catálogo.');
    const zoneId = loc.zoneId ? string(loc.zoneId, 100, 'La zona') : undefined;
    requireValue(!zoneId || Object.hasOwn(zones[cityId] ?? {}, zoneId), 'Selecciona una zona de la ciudad elegida.');
    const address = loc.address ? string(loc.address, 160, 'La dirección comercial', true) : undefined;
    return { cityId, zoneId, address };
  });
  unique(result.map(l => [l.cityId, l.zoneId, normalize(l.address ?? '')].join('|')), 'ubicaciones');
  return result;
}
export function locationProposals(value: unknown): LocationProposal[] {
  return array(value, 12).map(item => {
    const proposal = record(item);
    return { city: string(proposal.city, 100, 'La ciudad propuesta'), zone: proposal.zone ? string(proposal.zone, 100, 'La zona propuesta') : undefined,
      address: proposal.address ? string(proposal.address, 160, 'La dirección comercial') : undefined };
  });
}
export function contacts(value: unknown): Contact[] {
  const result = array(value, 10).map(item => {
    const contact = record(item);
    requireValue(typeof contact.type === 'string' && Object.hasOwn(contactLabels, contact.type), 'Selecciona un tipo de contacto.');
    const type = contact.type as Contact['type'];
    const label = type === 'other' ? string(contact.label, 100, 'La etiqueta del contacto') : contactLabels[type];
    const parsed = { id: string(contact.id, 70, 'El contacto'), type, label, value: string(contact.value, type === 'whatsapp' ? 30 : 2048, label) };
    const href = contactHref(parsed);
    requireValue(href, 'Revisa el contacto de ' + label + '.');
    if (type === 'facebook') requireValue(/^(www\.|m\.)?facebook\.com$/i.test(new URL(href).hostname), 'Usa un enlace de Facebook.');
    return { ...parsed, value: type === 'whatsapp' ? phone(parsed.value) : href };
  });
  unique(result.map(c => c.id), 'identificadores de contacto');
  unique(result.map(c => c.type + ':' + c.value), 'canales de contacto');
  return result;
}
function hours(value: unknown): BusinessHours {
  const input = record(value);
  requireValue(typeof input.mode === 'string' && Object.hasOwn(hourModes, input.mode), 'Elige un tipo de horario.');
  const mode = input.mode as BusinessHours['mode'];
  const result: BusinessHours = { mode, timezone: 'America/Bogota' };
  if (mode === 'fixed' || mode === 'weekly') {
    const weekly = record(input.weekly);
    requireValue(Object.keys(weekly).every(day => days.includes(day as typeof days[number])), 'Revisa los días del horario.');
    result.weekly = {};
    for (const day of days) {
      if (!(day in weekly)) continue;
      const spans = array(weekly[day], 4).map(item => {
        const span = record(item);
        const start = string(span.start, 5, 'La hora de inicio');
        const end = string(span.end, 5, 'La hora de fin');
        const time = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
        requireValue(time.test(start) && time.test(end) && start < end, 'La hora de fin debe ser posterior a la hora de inicio.');
        return { start, end };
      }).sort((a, b) => a.start.localeCompare(b.start));
      requireValue(spans.every((span, i) => i === 0 || spans[i - 1].end <= span.start), 'Las franjas de un día no pueden superponerse.');
      result.weekly[day] = spans;
    }
    requireValue(Object.values(result.weekly).some(spans => spans.length), 'Agrega al menos una franja al horario.');
  }
  return result;
}
export function usefulInfo(value: unknown): UsefulInfo[] {
  const result = array(value, Object.keys(usefulLabels).length).map(item => {
    const entry = record(item);
    const type = string(entry.type, 40, 'El atributo');
    requireValue(Object.hasOwn(usefulLabels, type), 'El atributo no está disponible.');
    if (type === 'hours') return { type, value: hours(entry.value) };
    if (type === 'other') {
      const value = record(entry.value);
      return { type, value: { label: string(value.label, 60, 'El título'), text: string(value.text, 200, 'La información') } };
    }
    if (usefulFlags.includes(type)) {
      requireValue(typeof entry.value === 'boolean', 'Selecciona sí o no.');
      return { type, value: entry.value };
    }
    return { type, value: Array.isArray(entry.value) ? array(entry.value, 12).map(item => string(item, 80, 'La opción')) : string(entry.value, 240, usefulLabels[type]) };
  });
  unique(result.map(i => i.type), 'atributos');
  return result;
}
export const draftSteps = ['plan', 'brand', 'images', 'offerings', 'story', 'contacts'] as const;
export type DraftStep = typeof draftSteps[number];
export function draftPatch(step: DraftStep, form: unknown, current: Draft, canonical: Category[], allowIncomplete = false): Partial<Draft> {
  const input = record(form);
  switch (step) {
    case 'plan': return { plan: checkedPlan(input.plan) };
    case 'brand': {
      const selected = categories(input.categories, canonical);
      const categoryProposals = array(input.categoryProposals, 10).map(value => string(value, 80, 'La categoría propuesta'));
      unique(categoryProposals.map(normalize), 'propuestas de categoría');
      requireValue(allowIncomplete || selected.length + categoryProposals.length > 0, 'Selecciona o propone al menos una categoría.');
      requireValue((allowIncomplete && input.priceRange === null) ||
        (typeof input.priceRange === 'number' && Number.isInteger(input.priceRange) && input.priceRange >= 1 && input.priceRange <= 5), 'Selecciona un rango de precios.');
      return { name: string(input.name, 120, 'El nombre de la marca'), categories: selected, categoryProposals,
        priceRange: input.priceRange, description: string(input.description, 400, 'La descripción', allowIncomplete) };
    }
    case 'images': {
      const gallery = array(input.gallery, 10).map(item => {
        const image = current.gallery.find(x => x.id === record(item).id);
        requireValue(image, 'La foto no pertenece a esta galería.');
        return image;
      });
      unique(gallery.map(i => i.id), 'fotos');
      requireValue(current.logoPath && gallery.length > 0 && gallery.some(i => i.id === input.coverImageId), 'Agrega un logo y al menos una foto. Elige una portada.');
      return { gallery, logoPath: current.logoPath, coverImageId: input.coverImageId as string };
    }
    case 'offerings': {
      const rows = array(input.offerings, 3);
      requireValue(allowIncomplete || rows.length === 0 || rows.length === 3, 'Completa tres destacados o salta esta sección.');
      const validPaths = new Set([...current.offerings.map(o => o.imagePath), ...current.gallery.map(i => i.path)]);
      return { offerings: rows.map(item => {
        const value = record(item);
        const path = value.imagePath;
        requireValue(typeof path === 'string' && (path ? validPaths.has(path) : allowIncomplete), 'Agrega una imagen a cada destacado.');
        const name = string(value.name, 120, 'El nombre del destacado', allowIncomplete);
        const description = current.offerings.find(offer => offer.imagePath === path && offer.name === name)?.description;
        return { name, imagePath: path, ...(description && { description }) };
      }) };
    }
    case 'story': {
      const modality = input.modality;
      requireValue((allowIncomplete && modality === null) || modality === 'physical' || modality === 'virtual' || modality === 'both', 'Selecciona una modalidad de atención.');
      const selected = locations(input.locations);
      const proposals = locationProposals(input.locationProposals);
      requireValue(allowIncomplete || modality === 'virtual' || selected.length + proposals.length > 0, 'Agrega una ubicación para atención presencial.');
      return { story: string(input.story, 1000, 'La historia', true), modality: modality as Modality | null, locations: selected,
        locationProposals: proposals, usefulInfo: usefulInfo(input.usefulInfo) };
    }
    case 'contacts': {
      const selected = contacts(input.contacts);
      requireValue((allowIncomplete && !selected.length && input.primaryContactId === null) ||
        selected.some(c => c.id === input.primaryContactId), 'Agrega un contacto válido y elige el canal principal.');
      return { contacts: selected, primaryContactId: input.primaryContactId as string | null };
    }
  }
}
export function complete(draft: Draft, canonical: Category[], publish = false) {
  for (const step of draftSteps) draftPatch(step, draft, draft, canonical);
  if (publish) requireValue(draft.categories.length && !draft.categoryProposals.length && !draft.locationProposals.length, 'Resuelve las propuestas de categorías y ubicaciones antes de publicar.');
}
export function mediaPaths(brand: BrandContent) {
  return [...new Set([brand.logoPath, ...brand.gallery.map(i => i.path), ...brand.offerings.map(o => o.imagePath)].filter((p): p is string => Boolean(p)))];
}
