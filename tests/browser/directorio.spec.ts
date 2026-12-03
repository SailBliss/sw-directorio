import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { emptyContent } from '../../supabase/functions/_shared/model.ts';
import type { Brand, DraftSession } from '../../supabase/functions/_shared/model.ts';
import type { ReviewDetail } from '../../supabase/functions/_shared/review.ts';

const image = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAIAAAAmkwkpAAAAE0lEQVR4nGNs0rVhgAEmOAsvBwAvMADzOel54QAAAABJRU5ErkJggg==';
const sample: Brand = {
  ...emptyContent, slug: 'taller-sintetico', name: 'Taller Sintético', description: 'Cerámica artesanal',
  story: 'Contenido sintético para verificar el perfil.', priceRange: 4, categories: [{ id: 'regalos', label: 'Regalos' }],
  modality: 'both', locations: [{ cityId: 'medellin', zoneId: 'el-poblado' }],
  gallery: [{ id: 'one', path: 'one' }, { id: 'two', path: 'two' }], coverImageId: 'one', logoPath: 'logo',
  offerings: [{ name: 'Vaso', imagePath: 'one' }, { name: 'Taza', imagePath: 'two' }, { name: 'Plato', imagePath: 'two' }],
  usefulInfo: [{ type: 'delivery', value: true }], contacts: [{ id: 'web', type: 'website', label: 'Sitio web', value: 'https://example.test' }],
  primaryContactId: 'web', media: { one: image, two: image, logo: image }, videoUrl: null, publishedAt: '2026-11-01T12:00:00Z',
};
const token = 'a'.repeat(64);
const session: DraftSession = {
  draft: { ...sample, plan: 'founder', categoryProposals: [], locationProposals: [] },
  member: true, amountCop: 60000, media: sample.media, savedReceipt: false, categories: sample.categories,
  payment: { holder: 'Titular sintético', key: 'LLAVE DE PRUEBA' }, revision: 'a',
};

async function fixture(page: Page, { failFirstSave = false, emptyMedia = false } = {}) {
  page.on('pageerror', error => { throw error; });
  let state = structuredClone(session);
  if (emptyMedia) state.draft = { ...state.draft, gallery: [], logoPath: null, coverImageId: null, offerings: [] };
  await page.route('https://challenges.cloudflare.com/turnstile/v0/api.js?*', route => route.fulfill({
    contentType: 'application/javascript',
    body: `window.turnstile = {
      render: (host, options) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = 'Completar verificación de prueba';
        button.onclick = () => { options.callback('challenge-fixture'); button.remove(); };
        host.append(button);
        return 'fixture';
      },
      remove: () => document.querySelectorAll('button').forEach(button => {
        if (button.textContent === 'Completar verificación de prueba') button.remove();
      })
    };`,
  }));
  await page.route('**/functions/v1/directorio?*', async route => {
    const action = new URL(route.request().url()).searchParams.get('action');
    if (action === 'list') return route.fulfill({ json: [sample, { ...sample, slug: 'otro', name: 'Café de prueba',
      description: 'Joyas', priceRange: 1, locations: [{ cityId: 'envigado' }] }] });
    if (action === 'upload') {
      state = { ...state, savedReceipt: true, revision: 'upload' };
      return route.fulfill({ json: state });
    }
    const payload = route.request().postDataJSON();
    if (action === 'brand') return payload.slug === sample.slug ? route.fulfill({ json: sample }) :
      route.fulfill({ status: 404, json: { error: 'No encontramos esta marca.' } });
    if (action === 'draft') return payload.token === token ? route.fulfill({ json: state }) :
      route.fulfill({ status: 404, json: { error: 'Este enlace expiró.' } });
    if (action === 'save') {
      if (failFirstSave) { failFirstSave = false; return route.abort(); }
      state = { ...state, revision: payload.step, draft: { ...state.draft, ...payload.fields } };
      return route.fulfill({ json: state });
    }
    if (action === 'submit') return route.fulfill({ json: { ok: true } });
    throw new Error('Solicitud no prevista: ' + action);
  });
}
async function shot(page: Page, name: string, fullPage = true) {
  if (process.env.SW_VISUAL !== '1' || test.info().project.name !== 'chromium') return;
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: 'design/references/render-' + name + '.png', fullPage });
}
test('edición privada de ficha publicada, fotos y responsable', async ({ page }) => {
  const id = 'b0000000-0000-4000-a000-000000000001';
  const jwt = 'fixture-token';
  let detail: ReviewDetail = { id, plan: 'founder', status: 'published', name: sample.name, createdAt: sample.publishedAt,
    revision: 'original', draft: session.draft, media: sample.media, categories: sample.categories, slug: sample.slug,
    referenceUrl: 'https://example.test', initialDescription: 'Postulación de prueba', amountCop: 60000,
    person: { id, fullName: 'Persona sintética', phone: '+573001234567', email: null, facebookUrl: null, declaredMember: false,
      verifiedMember: true, consentAt: sample.publishedAt, consentVersion: 'prueba' },
    matches: [], paymentVerifiedAt: sample.publishedAt, receipt: false, canDeleteReceipt: false, canChangePlan: false,
    tokenExpiresAt: null, publishedAt: sample.publishedAt, videoUrl: null };
  await page.route('**/auth/v1/token?*', route => route.fulfill({ json: { access_token: jwt, refresh_token: 'fixture-refresh',
    expires_in: 3600, token_type: 'bearer', user: { id, aud: 'authenticated', role: 'authenticated' } } }));
  let uploads = 0;
  const uploaded = id + '/foto-nueva.png';
  await page.route('**/functions/v1/directorio?*', async route => {
    const action = new URL(route.request().url()).searchParams.get('action');
    if (action === 'list') return route.fulfill({ json: [] });
    expect(route.request().headers().authorization).toBe('Bearer ' + jwt);
    if (action === 'admin-list') return route.fulfill({ json: [detail] });
    if (action === 'admin-detail') return route.fulfill({ json: detail });
    if (action === 'admin-edit-media') {
      uploads++;
      return route.fulfill({ json: { path: uploaded } });
    }
    const payload = route.request().postDataJSON();
    if (action === 'admin-edit-brand') {
      expect(payload.revision).toBe('original');
      expect(payload.fields.gallery.map(photo => photo.path)).toEqual(['two', uploaded]);
      expect(payload.fields.coverImageId).toBe(payload.fields.gallery[1].id);
      detail = { ...detail, revision: 'editada', draft: payload.fields, name: payload.fields.name, media: { ...detail.media, [uploaded]: image } };
    } else if (action === 'admin-edit-person') {
      expect(payload.expected.fullName).toBe('Persona sintética');
      detail = { ...detail, person: { ...detail.person, ...payload.fields } };
    } else throw new Error('Solicitud no prevista: ' + action);
    return route.fulfill({ json: detail });
  });
  await page.goto('/revision/login');
  await page.getByLabel('Correo').fill('prueba@example.test');
  await page.getByLabel('Contraseña').fill('clave-de-prueba');
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
  await page.getByRole('button', { name: 'Publicadas', exact: true }).click();
  await page.getByRole('button', { name: /Taller Sintético/ }).click();
  await page.getByRole('button', { name: 'Editar ficha' }).click();
  await page.getByLabel(/Nombre de la marca/).fill('Nombre nuevo');
  await shot(page, 'revision-editar');
  const media = page.locator('details').filter({ has: page.getByText('Logo y galería', { exact: true }) });
  await media.locator('summary').click();
  const photo = { name: 'foto.png', mimeType: 'image/png', buffer: Buffer.from(image.split(',')[1], 'base64') };
  await media.getByLabel(/Agregar más fotografías/).setInputFiles(photo);
  await media.getByRole('button', { name: 'Quitar foto', exact: true }).first().click();
  await media.getByRole('button', { name: 'Hacer portada', exact: true }).click();
  await shot(page, 'revision-fotos');
  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
  expect(uploads).toBe(0);
  await page.getByRole('button', { name: 'Guardar ficha' }).click();
  await expect(page.getByText('Ficha guardada.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Nombre nuevo' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Nombre nuevo/ })).toBeVisible();
  expect(uploads).toBe(1);
  await page.getByRole('button', { name: 'Editar responsable' }).click();
  await page.getByLabel('Correo privado').fill('responsable@example.test');
  await page.getByRole('button', { name: 'Guardar responsable' }).click();
  await expect(page.getByText('responsable@example.test')).toBeVisible();
});
test('rutas directas, búsqueda, overlays, vacíos y perfil', async ({ page }) => {
  await fixture(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Hay mucho por descubrir cerca de ti.' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Café de prueba' })).toBeVisible();
  await shot(page, 'home');
  await page.getByRole('button', { name: 'Abrir menú' }).click();
  await shot(page, 'menu', false);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Abrir menú' })).toBeFocused();
  await page.goto('/directorio?q=ceramica');
  await expect(page.getByRole('heading', { name: sample.name, exact: true })).toBeVisible();
  await shot(page, 'list-open');
  await page.getByRole('button', { name: 'Cerrar búsqueda' }).click();
  await expect(page.getByRole('searchbox')).toHaveCount(0);
  await shot(page, 'list-closed');
  await page.getByRole('button', { name: 'Filtrar' }).click();
  await expect(page.getByRole('dialog', { name: 'Filtros' })).toBeVisible();
  await page.getByLabel('Envigado', { exact: true }).check();
  await expect(page).not.toHaveURL(/ciudad/);
  await shot(page, 'filters', false);
  await page.getByRole('button', { name: 'Ver 0 marcas' }).click();
  await expect(page).toHaveURL(/ciudad=envigado/);
  await page.getByRole('button', { name: 'Ordenar por' }).click();
  await shot(page, 'order', false);
  await page.getByRole('button', { name: 'Precio: mayor a menor' }).click();
  await expect(page).toHaveURL(/price_desc/);
  await page.goto('/directorio?q=imposible&categoria=regalos');
  await expect(page.getByText('Esta vez no encontramos lo que buscabas.')).toBeVisible();
  await shot(page, 'empty-filtered');
  await page.getByRole('button', { name: 'Eliminar filtros' }).click();
  await expect(page).toHaveURL(/q=imposible$/);
  await shot(page, 'empty-query');
  await page.getByRole('button', { name: 'Ver todas las marcas' }).click();
  await expect(page).toHaveURL(/\/directorio$/);
  await page.getByRole('link').filter({ has: page.getByRole('heading', { name: sample.name, exact: true }) }).click();
  await expect(page.getByRole('heading', { name: sample.name, exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Foto siguiente' }).click();
  await expect(page.getByText('2/2')).toBeVisible();
  await shot(page, 'profile');
  await page.goBack();
  await expect(page).toHaveURL(/\/directorio$/);
  await page.goto('/directorio/inexistente');
  await expect(page.getByText('404')).toBeVisible();
  await shot(page, '404');
  await page.goto('/revision');
  await expect(page).toHaveURL(/\/revision\/login$/);
});
test('precio, preselección F1, navegación atrás y acceso directo a confirmación', async ({ page }) => {
  await fixture(page);
  await page.goto('/planes');
  await expect(page.getByText('$190.000', { exact: true })).toBeVisible();
  await shot(page, 'plans');
  await page.getByRole('button', { name: 'Sí', exact: true }).click();
  await expect(page.getByText('$160.000', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: /Elegir este plan/ }).last().click();
  await expect(page.getByRole('radio', { name: 'Aliada Fundadora + Video' })).toBeChecked();
  await page.getByRole('button', { name: 'Sí', exact: true }).click();
  await expect(page.getByPlaceholder('https://www.facebook.com/tuperfil')).toBeVisible();
  await shot(page, 'f1-member');
  await page.getByRole('button', { name: 'No', exact: true }).click();
  await expect(page.getByPlaceholder('https://www.facebook.com/tuperfil')).toHaveCount(0);
  await shot(page, 'f1-plan');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByLabel('Nombre completo').fill('Persona sintética');
  await page.getByRole('button', { name: 'Volver', exact: true }).click();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.getByLabel('Nombre completo')).toHaveValue('Persona sintética');
  await expect(page.getByRole('button', { name: 'Enviar postulación' })).toBeDisabled();
  await shot(page, 'f1-data');
  await page.goto('/postular/confirmacion');
  await expect(page).toHaveURL(/\/postular$/);
});
test('F1 confirma una vez y conserva la clave al reintentar', async ({ page }) => {
  await fixture(page);
  const keys: string[] = [];
  await page.route('**/functions/v1/directorio?action=apply', async route => {
    const payload = route.request().postDataJSON();
    keys.push(payload.requestKey);
    expect(payload.plan).toBe('founder_video');
    expect(payload.challenge).toBe('challenge-fixture');
    if (keys.length === 1) return route.abort();
    await new Promise(resolve => setTimeout(resolve, 250));
    return route.fulfill({ json: { ok: true } });
  });
  await page.goto('/postular?plan=founder_video');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByLabel('Nombre completo').fill('Persona sintética');
  await page.getByLabel('Nombre de la marca').fill('Marca de prueba');
  await page.getByLabel('WhatsApp', { exact: false }).first().fill('+573000001111');
  await page.getByLabel('¿Dónde podemos conocer tu marca?').fill('https://example.test');
  await page.getByLabel('¿Qué ofrece tu marca?').fill('Descripción sintética.');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Completar verificación de prueba' }).click();
  const send = page.getByRole('button', { name: 'Enviar postulación' });
  await send.click();
  await expect(page.getByRole('alert')).toBeVisible();
  await send.evaluate(button => { button.click(); button.click(); });
  await expect(page.getByText('Recibimos tu postulación')).toBeVisible();
  expect(keys).toHaveLength(2);
  expect(keys[0]).toBe(keys[1]);
  await shot(page, 'f1-confirmation');
});

test('F2 reintenta y guarda, cambia portada, salta destacados y termina desde vista previa', async ({ page }) => {
  await fixture(page, { failFirstSave: true });
  await page.goto('/completar/#' + 'b'.repeat(64));
  await expect(page.getByRole('alert')).toHaveText('Este enlace expiró.');
  await page.goto('/completar/#' + token);
  await expect(page.getByText('$60.000', { exact: true })).toBeVisible();
  await shot(page, 'f2-plan');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.getByRole('heading', { name: 'Tu marca', exact: true })).toBeVisible();
  await shot(page, 'f2-brand');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.getByRole('heading', { name: 'Imágenes', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Hacer portada' }).click();
  await shot(page, 'f2-images');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.getByRole('heading', { name: 'Destacados', exact: true })).toBeVisible();
  await shot(page, 'f2-offerings');
  await page.getByRole('button', { name: 'Saltar esta sección' }).click();
  await expect(page.getByRole('heading', { name: 'Conoce la marca.' })).toBeVisible();
  await shot(page, 'f2-story');
  await page.getByRole('button', { name: 'Agregar ubicación' }).click();
  await page.getByRole('button', { name: 'Selecciona una ciudad' }).click();
  await shot(page, 'f2-city', false);
  await page.getByRole('dialog').getByRole('button', { name: 'Medellín' }).click();
  await page.getByRole('button', { name: 'Selecciona una zona' }).click();
  await shot(page, 'f2-zone', false);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Cerrar ubicación' }).click();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.getByRole('heading', { name: 'Canal principal' })).toBeVisible();
  await shot(page, 'f2-contact');
  await page.getByRole('button', { name: 'Ver vista previa' }).click();
  await expect(page.getByRole('heading', { name: sample.name, exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Foto siguiente' }).click();
  await expect(page.getByRole('button', { name: 'Continuar al pago' })).toBeVisible();
  await shot(page, 'f2-preview');
  await page.getByRole('button', { name: 'Continuar al pago' }).click();
  await expect(page.getByRole('button', { name: 'Enviar comprobante' })).toBeDisabled();
  await shot(page, 'f2-payment');
  await page.locator('input[type=file]').setInputFiles({ name: 'fixture.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.7') });
  await page.getByRole('button', { name: 'Enviar comprobante' }).click();
  await expect(page.getByText('Recibimos tu ficha y tu comprobante')).toBeVisible();
  await shot(page, 'f2-confirmation');
});
test('F2 explica el estado de imágenes vacías y exige una portada', async ({ page }) => {
  await fixture(page, { emptyMedia: true });
  await page.goto('/completar/#' + token);
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuemax', '7');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.getByRole('heading', { name: 'Tu marca', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.getByRole('heading', { name: 'Imágenes', exact: true })).toBeVisible();
  await expect(page.getByText('(0/10)')).toBeVisible();
  await shot(page, 'f2-images-empty');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.getByRole('alert')).toContainText('Elige una portada');
});
for (const width of [320, 375, 440, 768, 1440]) {
  test('rutas críticas sin desborde a ' + width + ' px', async ({ page }) => {
    await fixture(page);
    await page.setViewportSize({ width, height: 844 });
    for (const path of ['/', '/directorio', '/directorio/taller-sintetico', '/planes', '/postular?plan=founder_video']) {
      await page.goto(path);
      await expect(page.getByRole('main')).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), path).toBe(false);
    }
  });
}
