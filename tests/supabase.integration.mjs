import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createClient } from '@supabase/supabase-js';

const hosted = process.env.SW_TEST_HOSTED_SUPABASE === '1';
const url = hosted ? 'https://pifoyzqifmhrssvtwpxc.supabase.co' : 'http://127.0.0.1:55421';
const {
  SW_TEST_PUBLISHABLE_KEY: key, SW_TEST_SERVICE_ROLE_KEY: serviceKey,
  SW_TEST_ADMIN_EMAIL: email, SW_TEST_ADMIN_PASSWORD: password,
} = process.env;
const enabled = hosted || process.env.SW_TEST_LOCAL_SUPABASE === '1';
const number = '+57300' + String(crypto.getRandomValues(new Uint32Array(1))[0]).slice(-7).padStart(7, '0');
const image = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAIAAAAmkwkpAAAAE0lEQVR4nGNs0rVhgAEmOAsvBwAvMADzOel54QAAAABJRU5ErkJggg==', 'base64');
const client = token => createClient(url, token, { auth: { autoRefreshToken: false, persistSession: false } });

test('flujo con Supabase aislado, JWT, archivos y publicación', { skip: !enabled }, async t => {
  assert.ok(key && serviceKey && email && password, 'Configura las variables SW_TEST_ del stack local.');
  const service = client(serviceKey);
  const fixtures = [];
  let ordinaryId;
  t.after(async () => {
    for (const row of fixtures) {
      for (const bucketName of ['brand-media', 'private-documents']) {
        const bucket = service.storage.from(bucketName);
        const listing = await bucket.list(row.id);
        assert.equal(listing.error, null);
        if (listing.data.length) {
          const result = await bucket.remove(listing.data.map(file => row.id + '/' + file.name));
          assert.equal(result.error, null);
        }
      }
      const removed = await service.from('brands').delete().eq('id', row.id);
      assert.equal(removed.error, null);
      const owner = await service.from('profiles').delete().eq('id', row.profile_id);
      assert.equal(owner.error, null);
    }
    if (ordinaryId) assert.equal((await service.auth.admin.deleteUser(ordinaryId)).error, null);
  });
  const anonymous = client(key);
  const { data: admin, error: loginError } = await anonymous.auth.signInWithPassword({ email, password });
  assert.ok(admin.session && !loginError, 'Usa la cuenta local configurada como ADMIN_USER_ID.');
  const jwt = admin.session.access_token;
  async function call(action, data = {}, expected = 200, auth) {
    const form = data instanceof FormData;
    const headers = { apikey: key };
    if (!form) headers['Content-Type'] = 'application/json';
    if (auth) headers.Authorization = 'Bearer ' + auth;
    const response = await fetch(url + '/functions/v1/directorio?action=' + action, {
      method: 'POST', headers, body: form ? data : JSON.stringify(data),
    });
    assert.equal(response.status, expected, action);
    return response.json();
  }
  async function seed(name) {
    const request = crypto.randomUUID();
    const { data, error } = await service.rpc('directorio_apply', {
      request_id: request, slug_base: 'sintetica-' + request, person_name: 'Persona sintética', brand_name: name,
      whatsapp: number, facebook: null, member: false, consent: 'prueba-local', chosen_plan: 'founder',
      reference: 'https://example.test', initial: 'Fixture local',
    });
    assert.equal(error, null);
    assert.equal(data, 'ok');
    const row = await service.from('brands').select('id,slug,updated_at,profile_id').eq('request_key', request).single();
    assert.equal(row.error, null);
    fixtures.push(row.data);
    return { id: row.data.id, revision: row.data.updated_at, slug: row.data.slug };
  }
  await call('admin-list', { status: 'pending' }, 401);
  assert.ok((await client(key).from('profiles').select('id')).error);
  const bucket = await client(key).storage.from('private-documents').list();
  assert.ok(bucket.error || bucket.data.length === 0);

  const ordinaryEmail = 'user-' + crypto.randomUUID() + '@example.com';
  const ordinaryPassword = crypto.randomUUID();
  const ordinary = await service.auth.admin.createUser({ email: ordinaryEmail, password: ordinaryPassword, email_confirm: true });
  assert.equal(ordinary.error, null);
  ordinaryId = ordinary.data.user.id;
  const ordinarySession = await client(key).auth.signInWithPassword({ email: ordinaryEmail, password: ordinaryPassword });
  assert.equal(ordinarySession.error, null);
  await call('admin-list', { status: 'pending' }, 403, ordinarySession.data.session.access_token);

  const first = await seed('Marca sintética A');
  const second = await seed('Marca sintética B');
  await call('brand', { slug: first.slug }, 404);
  const issued = await call('admin-approve', { ...first, member: true }, 200, jwt);
  const elsewhere = await call('admin-approve', { ...second, member: false }, 200, jwt);
  const token = issued.token;
  assert.match(token, /^[a-f0-9]{64}$/);
  await call('draft', { token: 'e'.repeat(64) }, 404);
  await call('admin-receipt', { id: first.id }, 401);
  const expired = await service.from('brands').update({ form_token_expires_at: '2000-01-01' }).eq('id', second.id);
  assert.equal(expired.error, null);
  await call('draft', { token: elsewhere.token }, 404);

  let draft = await call('draft', { token });
  const auth = () => ({ token, revision: draft.revision });
  const save = async (step, fields) => { draft = await call('save', { ...auth(), step, fields }); };
  const upload = async (kind, file, extra = {}, expected = 200) => {
    const form = new FormData();
    for (const [name, value] of Object.entries({ ...auth(), kind, uploadKey: crypto.randomUUID(), ...extra })) form.set(name, value);
    form.set('file', file);
    return call('upload', form, expected);
  };
  await call('save', { token, revision: elsewhere.detail.revision, step: 'plan', fields: { plan: 'founder_video' } }, 409);
  await save('plan', { plan: 'founder_video', amountCop: 1, status: 'published', profileId: second.id });
  assert.equal(draft.amountCop, 160000);
  await call('brand', { slug: first.slug }, 404);
  await save('brand', { name: 'Marca sintética A', description: 'Descripción pública', categories: [], categoryProposals: ['Joyería de prueba'], priceRange: 3 });
  await upload('logo', new File(['<svg onload="">'], 'fake.png', { type: 'image/png' }), {}, 400);
  const photo = new File([image], 'fixture.png', { type: 'image/png' });
  draft = await upload('logo', photo);
  draft = await upload('gallery', photo, { gallery: '[]' });
  assert.equal(draft.draft.coverImageId, draft.draft.gallery[0].id);
  await save('images', draft.draft);
  await save('offerings', { offerings: [] });
  await save('story', { modality: 'virtual', story: '', locations: [], locationProposals: [], usefulInfo: [] });
  await save('contacts', { contacts: [{ id: 'store', type: 'website', label: 'Sitio web', value: 'https://example.test' }], primaryContactId: 'store' });
  await call('submit', auth(), 400);
  draft = await upload('receipt', photo);
  await Promise.all([call('submit', auth()), call('submit', auth())]);
  await call('draft', { token }, 404);
  await call('save', { ...auth(), step: 'plan', fields: { plan: 'founder' } }, 404);
  await call('brand', { slug: first.slug }, 404);

  let review = await call('admin-detail', { id: first.id }, 200, jwt);
  const adminAction = (action, data = {}, expected = 200) =>
    call('admin-' + action, { id: first.id, revision: review.revision, ...data }, expected, jwt);
  await adminAction('publish', {}, 400);
  const { url: receiptUrl } = await adminAction('receipt');
  const receipt = await fetch(receiptUrl);
  assert.equal(receipt.status, 200);
  assert.match(receipt.headers.get('content-disposition') ?? '', /attachment/i);
  review = await adminAction('normalize', { categories: ['Joyería de prueba'], locations: [] });
  review = await adminAction('verify-payment', { verified: true, amount: 160000 });
  if (review.canDeleteReceipt) {
    const stored = await service.from('brands').select('payment_receipt_path').eq('id', first.id).single();
    assert.equal(stored.error, null);
    const original = stored.data.payment_receipt_path;
    const invalid = await service.from('brands').update({ payment_receipt_path: 'invalid/test-receipt' }).eq('id', first.id);
    assert.equal(invalid.error, null);
    review = await call('admin-detail', { id: first.id }, 200, jwt);
    review = await adminAction('publish');
    assert.equal(review.receipt, true, 'El fallo de limpieza debe conservar la referencia.');
    const restored = await service.from('brands').update({ payment_receipt_path: original }).eq('id', first.id);
    assert.equal(restored.error, null);
    review = await call('admin-detail', { id: first.id }, 200, jwt);
    review = await adminAction('clean-receipt');
    assert.equal(review.receipt, false, 'El reintento debe retirar el archivo y limpiar la referencia.');
  } else {
    review = await adminAction('publish');
    assert.equal(review.receipt, true);
  }
  assert.equal(review.status, 'published');
  const published = await call('brand', { slug: first.slug });
  assert.equal(published.priceRange, 3);
  assert.equal(published.contacts[0].value, 'https://example.test/');
  for (const forbidden of ['profileId', 'amountCop', 'paymentReceiptPath', 'formTokenHash', 'referenceUrl', 'person']) {
    assert.equal(Object.hasOwn(published, forbidden), false, forbidden);
  }
  const beforeEdit = review;
  const editPayload = { fields: review.draft, videoUrl: '', referenceUrl: review.referenceUrl, initialDescription: review.initialDescription };
  await call('admin-edit-brand', { id: first.id, revision: review.revision, ...editPayload }, 401);
  await call('admin-edit-brand', { id: first.id, revision: review.revision, ...editPayload }, 403, ordinarySession.data.session.access_token);
  await adminAction('edit-brand', { ...editPayload, fields: { ...review.draft, logoPath: second.id + '/logo.png' } }, 400);
  const uploadKey = crypto.randomUUID();
  const staged = new FormData();
  for (const [key, value] of Object.entries({ id: first.id, revision: review.revision, kind: 'gallery', uploadKey })) staged.set(key, value);
  staged.set('file', photo);
  await call('admin-edit-media', staged, 401);
  const { path } = await call('admin-edit-media', staged, 200, jwt);
  assert.equal((await call('admin-edit-media', staged, 200, jwt)).path, path);
  assert.equal((await call('brand', { slug: first.slug })).gallery[0].id, published.gallery[0].id);
  const oldPath = published.gallery[0].path;
  const offerings = ['Uno', 'Dos', 'Tres'].map(name => ({ name, imagePath: oldPath, description: 'Destacado de prueba' }));
  const fields = { ...review.draft, name: 'Marca corregida', gallery: [{ id: uploadKey, path }], coverImageId: uploadKey, offerings };
  review = await adminAction('edit-brand', { ...editPayload, fields, status: 'archived', amountCop: 1 });
  assert.equal(review.status, 'published');
  assert.equal(review.amountCop, beforeEdit.amountCop);
  assert.equal(review.paymentVerifiedAt, beforeEdit.paymentVerifiedAt);
  const changed = await call('brand', { slug: first.slug });
  assert.equal(changed.name, fields.name);
  assert.equal(changed.coverImageId, uploadKey);
  assert.ok(changed.media[path]);
  assert.equal(changed.offerings[0].description, offerings[0].description);
  assert.equal((await service.storage.from('brand-media').exists(oldPath)).data, true, 'Conserva la foto reutilizada en destacados.');
  await adminAction('edit-brand', { ...editPayload, revision: beforeEdit.revision }, 409);
  review = await adminAction('edit-brand', { ...editPayload, fields: { ...fields, offerings: [] } });
  assert.equal((await service.storage.from('brand-media').exists(oldPath)).data, false);
  const expected = review.person;
  const privateFields = { ...expected, fullName: 'Responsable corregida', email: 'fixture@example.test', facebookUrl: '' };
  review = await adminAction('edit-person', { fields: privateFields, expected });
  assert.equal(review.person.email, privateFields.email);
  assert.equal(review.person.verifiedMember, expected.verifiedMember);
  await adminAction('edit-person', { fields: privateFields, expected }, 409);
  assert.equal(JSON.stringify(await call('brand', { slug: first.slug })).includes(privateFields.email), false);
  review = await adminAction('archive');
  assert.equal(review.status, 'archived');
  await call('brand', { slug: first.slug }, 404);
});
