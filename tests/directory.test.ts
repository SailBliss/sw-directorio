import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getFilters, filterBrands, setFilters, sortBrands } from '../shared/directory.ts';
import { emptyContent, amount, contactHref, videoUrl } from '../supabase/functions/_shared/model.ts';
import type { Brand } from '../supabase/functions/_shared/model.ts';
import { application, complete, draftPatch } from '../supabase/functions/_shared/validation.ts';
import { readFile } from '../supabase/functions/directorio/files.ts';

const espresso: Brand = { ...emptyContent, slug: 'espresso', name: 'Café Álamo', description: 'Pan artesanal',
  categories: [{ id: 'gastro', label: 'Gastronomía' }], modality: 'both',
  locations: [{ cityId: 'medellin', zoneId: 'belen' }, { cityId: 'envigado' }],
  priceRange: 4, offerings: [{ name: 'Pastel de limón', imagePath: 'a' }],
  usefulInfo: [{ type: 'delivery', value: true }], publishedAt: '2026-11-30', media: {}, videoUrl: null };
const others: Brand[] = [
  { ...espresso, slug: 'servicio', name: 'Otro servicio', priceRange: 1, modality: 'physical', locations: [{ cityId: 'envigado' }],
    usefulInfo: [{ type: 'home_service', value: true }] },
  { ...espresso, slug: 'desconocida', name: 'Sin precio', priceRange: null, locations: [], usefulInfo: [] },
];
const brands = [espresso, ...others];
const filters = (query: string) => getFilters(new URLSearchParams(query));

test('búsqueda por todos los términos sin tildes y en destacados', () => {
  assert.deepEqual(filterBrands([espresso], '  LIMON   café ', filters('')), [espresso]);
  assert.deepEqual(filterBrands([espresso], 'pan azul', filters('')), []);
});
test('ciudad y zona de una misma ubicación, OR y modalidad combinada', () => {
  assert.deepEqual(filterBrands(brands, '', filters('ciudad=envigado&zona=medellin.belen')), []);
  assert.deepEqual(filterBrands(brands, '', filters('ciudad=medellin&ciudad=bello&zona=medellin.belen&modalidad=virtual')), [espresso]);
  assert.deepEqual(filterBrands(brands, '', filters('categoria=gastro&modalidad=home_service')), [others[0]]);
  const start = new URLSearchParams('q=Algo&ciudad=medellin');
  assert.equal(setFilters(start, filters('')).toString(), 'q=Algo');
  assert.equal(start.get('ciudad'), 'medellin');
});
test('precios en ambas direcciones, desconocidos al final y descubrimiento estable', () => {
  assert.deepEqual(sortBrands(brands, 'price_asc', 12).map(b => b.slug), ['servicio', 'espresso', 'desconocida']);
  assert.deepEqual(sortBrands(brands, 'price_desc', 12).map(b => b.slug), ['espresso', 'servicio', 'desconocida']);
  assert.deepEqual(sortBrands(brands, 'discover', 12), sortBrands(brands.slice().reverse(), 'discover', 12));
});
test('F1 guarda datos normalizados y exige consentimiento y Facebook solo a miembros', () => {
  const input = { fullName: '  Persona Sintética  ', name: 'Marca de prueba', phone: '300 000 1111', member: false,
    consent: true, referenceUrl: 'https://example.test', initialDescription: 'Sirve para pruebas', plan: 'founder' };
  assert.equal(application(input).phone, '+573000001111');
  assert.equal(application(input).facebookUrl, null);
  assert.throws(() => application({ ...input, member: true, facebookUrl: 'https://facebook.com.example.test/' }));
  assert.throws(() => application({ ...input, consent: false }));
  assert.equal(amount('founder', true), 60000);
  assert.equal(amount('founder_video', false), 190000);
});
test('F2 valida completitud, pertenencia de fotos, cero o tres destacados y contacto principal', () => {
  const fixture = { ...espresso, plan: 'founder' as const, categoryProposals: [], locationProposals: [],
    logoPath: 'logo', gallery: [{ id: 'a', path: 'a' }], coverImageId: 'a', offerings: [],
    contacts: [{ id: 'ig', type: 'instagram' as const, label: 'Instagram', value: '@prueba' }], primaryContactId: 'ig' };
  assert.doesNotThrow(() => complete(fixture, fixture.categories, true));
  assert.throws(() => draftPatch('images', { ...fixture, coverImageId: 'b' }, fixture, fixture.categories));
  assert.throws(() => draftPatch('offerings', { offerings: [{ name: 'Uno', imagePath: 'a' }] }, fixture, fixture.categories));
  assert.throws(() => draftPatch('contacts', { ...fixture, primaryContactId: 'whatsapp' }, fixture, fixture.categories));
  assert.throws(() => complete({ ...fixture, locationProposals: [{ city: 'Otra' }] }, fixture.categories, true));
  const output = draftPatch('plan', { plan: 'founder_video', amountCop: 1, status: 'published', profile_id: 'other' }, fixture, fixture.categories);
  assert.deepEqual(output, { plan: 'founder_video' });
  assert.equal(contactHref(fixture.contacts[0]), 'https://www.instagram.com/prueba/');
  assert.equal(videoUrl('https://instagram.com.evil.test/reel/ABC/'), '');
});
test('archivos se validan por contenido, tamaño y destino', async () => {
  const bytes = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR4nGNgAAIAAAUAAen63NgAAAAASUVORK5CYII=', 'base64');
  await assert.rejects(readFile(new File(['<svg onload="">'], 'logo.png', { type: 'image/png' }), 'logo'));
  await assert.rejects(readFile(new File([new Uint8Array(5 * 1024 ** 2 + 1)], 'logo.png'), 'logo'));
  const pdf = new File(['%PDF-1.7\n1 0 obj\n<<>>\nendobj\nstartxref\n9\n%%EOF\n'], 'archivo.png', { type: 'image/png' });
  assert.equal((await readFile(pdf, 'receipt')).type, 'application/pdf');
  await assert.rejects(readFile(pdf, 'offering'));
  await assert.rejects(readFile(new File([bytes.subarray(0, 20)], 'archivo.png'), 'gallery'));
});
