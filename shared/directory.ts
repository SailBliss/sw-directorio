import { normalize } from '../supabase/functions/_shared/model.ts';
import type { Brand } from '../supabase/functions/_shared/model.ts';
export const orders = {
  discover: 'Descubrir marcas', recent: 'Añadidas recientemente', name_asc: 'Nombre: A - Z',
  name_desc: 'Nombre: Z - A', price_asc: 'Precio: menor a mayor', price_desc: 'Precio: mayor a menor',
} as const;
export const groups = ['categoria', 'ciudad', 'zona', 'modalidad'] as const;
export type Group = typeof groups[number];
export type Filters = Record<Group, string[]>;
export const getFilters = (params: URLSearchParams): Filters => ({
  categoria: [...new Set(params.getAll('categoria'))], ciudad: [...new Set(params.getAll('ciudad'))],
  zona: [...new Set(params.getAll('zona'))], modalidad: [...new Set(params.getAll('modalidad'))],
});
export function setFilters(params: URLSearchParams, filters: Filters) {
  const result = new URLSearchParams(params);
  for (const group of groups) {
    result.delete(group);
    for (const value of filters[group]) result.append(group, value);
  }
  return result;
}
export function filterBrands(brands: Brand[], q: string, filters: Filters) {
  const terms = normalize(q).split(' ').filter(Boolean);
  return brands.filter(brand => {
    const text = normalize([brand.name, brand.description, ...brand.categories.map(c => c.label),
      ...brand.offerings.map(o => o.name)].join(' '));
    return terms.every(term => text.includes(term)) &&
      (!filters.categoria.length || brand.categories.some(c => filters.categoria.includes(c.id))) &&
      (!(filters.ciudad.length || filters.zona.length) || brand.locations.some(location =>
        (!filters.ciudad.length || filters.ciudad.includes(location.cityId)) &&
        (!filters.zona.length || filters.zona.includes(location.cityId + '.' + location.zoneId)))) &&
      (!filters.modalidad.length || filters.modalidad.some(modality =>
        (modality === 'home_service' || modality === 'delivery') ? brand.usefulInfo.some(info => info.type === modality && info.value === true)
          : modality === brand.modality || (brand.modality === 'both' && ['physical', 'virtual'].includes(modality))));
  });
}
function rank(seed: number, slug: string) {
  let hash = seed;
  for (const char of slug) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return hash >>> 0;
}
const byName = (a: Brand, b: Brand) => a.name.localeCompare(b.name, 'es-CO') || a.slug.localeCompare(b.slug);
export function sortBrands(brands: Brand[], order: string, seed: number) {
  return [...brands].sort((a, b) => {
    switch (order) {
      case 'name_asc': return byName(a, b);
      case 'name_desc': return b.name.localeCompare(a.name, 'es-CO') || a.slug.localeCompare(b.slug);
      case 'recent': return Date.parse(b.publishedAt) - Date.parse(a.publishedAt) || byName(a, b);
      case 'price_asc': case 'price_desc':
        if (a.priceRange === null || b.priceRange === null) return Number(a.priceRange === null) - Number(b.priceRange === null) || byName(a, b);
        return (a.priceRange - b.priceRange) * (order === 'price_desc' ? -1 : 1) || byName(a, b);
      default: return rank(seed, a.slug) - rank(seed, b.slug) || byName(a, b);
    }
  });
}
