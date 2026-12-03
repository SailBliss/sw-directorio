import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { contactLabels, plans } from '../supabase/functions/_shared/model';
import type { Contact, Draft } from '../supabase/functions/_shared/model';
import type { ReviewDetail } from '../supabase/functions/_shared/review';
import { complete, draftPatch } from '../supabase/functions/_shared/validation';
import { api } from './api';
import { BrandFields, StoryFields } from './BrandDetailsFields';
import { ImageFields, OfferingFields, preparePhoto } from './BrandMediaFields';
import { FormError } from './FormLayout';

type Props = { row: ReviewDetail; jwt: string; onSave: (row: ReviewDetail) => void; onCancel: () => void };
type PhotoKind = 'logo' | 'gallery' | 'offering';

export function ReviewBrandEditor({ row, jwt, onSave, onCancel }: Props) {
  const [draft, setDraft] = useState(row.draft);
  const [videoUrl, setVideo] = useState(row.videoUrl ?? '');
  const [referenceUrl, setReference] = useState(row.referenceUrl);
  const [initialDescription, setInitialDescription] = useState(row.initialDescription);
  const [media, setMedia] = useState(row.media);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef(new Map<string, { key: string; kind: PhotoKind; file: File }>());
  const lock = useRef(false);
  useEffect(() => {
    const photos = pending.current;
    return () => photos.forEach((_file, url) => URL.revokeObjectURL(url));
  }, []);
  const update = (patch: Partial<Draft>) => setDraft(previous => ({ ...previous, ...patch }));
  const required = ['published', 'archived', 'submitted'].includes(row.status);
  function upload(kind: PhotoKind | 'receipt', file: File, index = 0) {
    if (kind === 'receipt' || lock.current) return;
    const key = crypto.randomUUID();
    const path = URL.createObjectURL(file);
    pending.current.set(path, { key, kind, file });
    setMedia(current => ({ ...current, [path]: path }));
    if (kind === 'logo') update({ logoPath: path });
    if (kind === 'gallery') update({ gallery: [...draft.gallery, { id: key, path }], coverImageId: draft.coverImageId ?? key });
    if (kind === 'offering') update({ offerings: Array.from({ length: 3 }, (_, i) => {
      const item = draft.offerings[i] ?? { name: '', imagePath: '' };
      return i === index ? { ...item, imagePath: path } : item;
    }) });
  }
  async function save(event: FormEvent) {
    event.preventDefault();
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      const offerings = draft.offerings.every(item => !item.name.trim() && !item.imagePath && !item.description?.trim()) ? [] : draft.offerings;
      const candidate = { ...draft, offerings };
      const catalog = [...row.categories, ...draft.categories];
      if (required) complete(candidate, catalog, row.status !== 'submitted');
      else for (const step of ['brand', 'offerings', 'story', 'contacts'] as const) draftPatch(step, candidate, candidate, catalog, true);
      const references = new Set([draft.logoPath, ...draft.gallery.map(i => i.path), ...offerings.map(o => o.imagePath)]);
      const staged = new Map<string, string>();
      for (const [url, { key, kind, file }] of pending.current) {
        if (!references.has(url)) continue;
        const form = new FormData();
        form.set('id', row.id);
        form.set('revision', row.revision);
        form.set('uploadKey', key);
        form.set('kind', kind);
        form.set('file', await preparePhoto(file, kind));
        const result = await api<{ path: string }>('admin-edit-media', form, jwt);
        staged.set(url, result.path);
      }
      const stored = (path: string) => staged.get(path) ?? path;
      const fields = { ...draft, logoPath: draft.logoPath && stored(draft.logoPath),
        gallery: draft.gallery.map(i => ({ ...i, path: stored(i.path) })),
        offerings: offerings.map(o => ({ ...o, imagePath: stored(o.imagePath) })) };
      onSave(await api<ReviewDetail>('admin-edit-brand', { id: row.id, revision: row.revision, fields, videoUrl, referenceUrl, initialDescription }, jwt));
    } catch (err) { setError((err as Error).message); }
    finally { lock.current = false; setBusy(false); }
  }
  const mediaProps = { draft, media, busy, upload, update, removeLogo: () => update({ logoPath: null }) };
  return <form className="form-stack" onSubmit={save} noValidate>
    <h3>Editar ficha</h3>
    {row.status === 'published' && <p>Los cambios se verán en el directorio al guardar.</p>}
    <fieldset className="review-editor" disabled={busy}>
      <details className="edit-box" open><summary>Información de la marca</summary>
        <BrandFields draft={draft} update={update} catalog={row.categories} admin allowIncomplete={!required} />
      </details>
      <details className="edit-box"><summary>Logo y galería</summary><ImageFields {...mediaProps} admin /></details>
      <details className="edit-box"><summary>Destacados</summary><OfferingFields {...mediaProps} editDescriptions />
        {draft.offerings.length > 0 && <button type="button" className="text-button" onClick={() => update({ offerings: [] })}>Quitar todos los destacados</button>}
      </details>
      <details className="edit-box"><summary>Historia, ubicación e información útil</summary>
        <StoryFields draft={draft} update={update} allowIncomplete={!required} />
      </details>
      <details className="edit-box"><summary>Contactos y video</summary>
        <ReviewContacts draft={draft} update={update} />
        <label className="field">Video de Instagram<input type="url" maxLength={2048} value={videoUrl} onChange={e => setVideo(e.target.value)} /></label>
      </details>
      <details className="edit-box"><summary>Datos de la postulación</summary>
        <label className="field">Enlace enviado<input type="url" maxLength={2048} value={referenceUrl} onChange={e => setReference(e.target.value)} /></label>
        <label className="field">Qué ofrece la marca<textarea maxLength={500} value={initialDescription} onChange={e => setInitialDescription(e.target.value)} /></label>
        {row.canChangePlan && <label className="field">Plan<select value={draft.plan} onChange={e => update({ plan: e.target.value as Draft['plan'] })}>
          {Object.entries(plans).map(([id, plan]) => <option value={id} key={id}>{plan.name}</option>)}</select></label>}
      </details>
    </fieldset>
    <FormError error={error} />
    <div className="revision-actions"><button className="button" disabled={busy}>{busy ? 'Guardando…' : 'Guardar ficha'}</button>
      <button type="button" className="button outline" disabled={busy} onClick={onCancel}>Cancelar</button></div>
  </form>;
}

function ReviewContacts({ draft, update }: { draft: Draft; update: (patch: Partial<Draft>) => void }) {
  function changeContact(id: string, patch: Partial<Contact>) {
    update({ contacts: draft.contacts.map(contact => contact.id === id ? { ...contact, ...patch } : contact) });
  }
  return <>
    {draft.contacts.map((contact, index) => <fieldset className="edit-box" key={contact.id}><legend>Contacto {index + 1}</legend>
      <label className="field">Tipo de contacto<select value={contact.type} onChange={e => {
        const type = e.target.value as Contact['type'];
        changeContact(contact.id, { type, label: type === 'other' ? '' : contactLabels[type] });
      }}>{Object.entries(contactLabels).map(([type, label]) => <option key={type} value={type}>{label}</option>)}</select></label>
      {contact.type === 'other' && <label className="field">Nombre del canal<input maxLength={100} value={contact.label} onChange={e => changeContact(contact.id, { label: e.target.value })} /></label>}
      <label className="field">{contact.type === 'whatsapp' ? 'Número de WhatsApp' : contact.type === 'instagram' ? 'Usuario o enlace de Instagram' : 'Enlace'}
        <input type={contact.type === 'whatsapp' ? 'tel' : 'text'} maxLength={contact.type === 'whatsapp' ? 30 : 2048}
          value={contact.value} onChange={e => changeContact(contact.id, { value: e.target.value })} /></label>
      <button type="button" className="text-button" onClick={() => {
        const contacts = draft.contacts.filter(item => item.id !== contact.id);
        update({ contacts, primaryContactId: draft.primaryContactId === contact.id ? contacts[0]?.id ?? null : draft.primaryContactId });
      }}>Quitar contacto {index + 1}</button>
    </fieldset>)}
    {draft.contacts.length < 10 && <button type="button" className="button outline" onClick={() => {
      const contact: Contact = { id: crypto.randomUUID(), type: 'whatsapp', label: contactLabels.whatsapp, value: '' };
      update({ contacts: [...draft.contacts, contact], primaryContactId: draft.primaryContactId ?? contact.id });
    }}>Agregar contacto</button>}
    {draft.contacts.length > 0 && <label className="field">Canal principal<select value={draft.primaryContactId ?? ''} onChange={e => update({ primaryContactId: e.target.value || null })}>
      <option value="">Selecciona un canal</option>{draft.contacts.map((item, index) => <option key={item.id} value={item.id}>{index + 1}. {item.label || 'Otro canal'}</option>)}</select></label>}
  </>;
}

export function ReviewPersonEditor({ row, jwt, onSave, onCancel }: Props) {
  const { person } = row;
  const [fields, setFields] = useState({ fullName: person.fullName, phone: person.phone, email: person.email ?? '',
    facebookUrl: person.facebookUrl ?? '', declaredMember: person.declaredMember });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const lock = useRef(false);
  async function save(event: FormEvent) {
    event.preventDefault();
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      onSave(await api<ReviewDetail>('admin-edit-person', { id: row.id, revision: row.revision, fields, expected: person }, jwt));
    } catch (err) { setError((err as Error).message); }
    finally { lock.current = false; setBusy(false); }
  }
  return <form className="form-stack" onSubmit={save}>
    <h3>Editar responsable</h3>
    <p>Estos datos son privados y se comparten entre las marcas vinculadas a la misma persona.</p>
    <fieldset className="review-editor" disabled={busy}>
      <label className="field">Nombre completo<input required maxLength={120} value={fields.fullName} onChange={e => setFields({ ...fields, fullName: e.target.value })} /></label>
      <label className="field">WhatsApp privado<input required type="tel" maxLength={30} value={fields.phone} onChange={e => setFields({ ...fields, phone: e.target.value })} /></label>
      <label className="field">Correo privado<input type="email" maxLength={254} value={fields.email} onChange={e => setFields({ ...fields, email: e.target.value })} /></label>
      <label className="field">Perfil de Facebook<input type="url" required={fields.declaredMember} maxLength={2048} value={fields.facebookUrl} onChange={e => setFields({ ...fields, facebookUrl: e.target.value })} /></label>
      <label className="check-field"><input type="checkbox" checked={fields.declaredMember} onChange={e => setFields({ ...fields, declaredMember: e.target.checked })} />Declaró ser miembro de SW</label>
    </fieldset>
    <FormError error={error} />
    <div className="revision-actions"><button className="button" disabled={busy}>{busy ? 'Guardando…' : 'Guardar responsable'}</button>
      <button type="button" className="button outline" disabled={busy} onClick={onCancel}>Cancelar</button></div>
  </form>;
}
