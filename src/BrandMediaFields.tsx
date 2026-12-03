import type { ReactNode } from 'react';
import { Icon } from './Icon';
import type { Draft, Offering } from '../supabase/functions/_shared/model';
import { FormHeading } from './FormLayout';
export type UploadKind = 'logo' | 'gallery' | 'offering' | 'receipt';
const acceptImages = 'image/png,image/jpeg';
export function Upload({ children, onFile, disabled, receipt = false }: {
  children: ReactNode; onFile: (file: File) => void; disabled?: boolean; receipt?: boolean;
}) {
  return <label className={'upload' + (receipt ? ' pay-upload' : '')}>{children}<input type="file"
    accept={acceptImages + (receipt ? ',application/pdf' : '')} disabled={disabled} onChange={e => {
      const file = e.target.files?.[0]; e.target.value = ''; if (file) onFile(file);
    }} /></label>;
}
type MediaProps = {
  draft: Draft; media: Record<string, string>; busy: boolean; update: (patch: Partial<Draft>) => void;
  upload: (kind: UploadKind, file: File, index?: number) => void; removeLogo: () => void;
};
export function ImageFields({ draft, media, busy, upload, update, removeLogo, admin = false }: MediaProps & { admin?: boolean }) {
  const shift = (index: number, dir: number) => {
    const gallery = [...draft.gallery];
    [gallery[index], gallery[index + dir]] = [gallery[index + dir], gallery[index]];
    update({ gallery });
  };
  return <>
    {!admin && <FormHeading title="Imágenes">Sube el logo de tu marca y una galería de fotografías de tus productos, servicios o espacio.</FormHeading>}
    <fieldset><legend>Logo de tu marca *</legend>
      {draft.logoPath ? <div className="media-row"><img src={media[draft.logoPath]} alt="Logo" /><span>Logo cargado</span>
        <button type="button" className="icon-button" disabled={busy} onClick={removeLogo} aria-label="Quitar logo"><Icon type="close" /></button></div> :
        <Upload disabled={busy} onFile={file => upload('logo', file)}><Icon type="plus" /> Agregar logo<small>PNG o JPG. Máximo 5 MB.</small></Upload>}
      {draft.logoPath && admin && <Upload disabled={busy} onFile={file => upload('logo', file)}>Cambiar logo<small>PNG o JPG. Máximo 5 MB.</small></Upload>}
    </fieldset>
    <fieldset><legend>Galería de fotos * <small>({draft.gallery.length}/10)</small></legend>
      {draft.gallery.length > 0 && <div className="gallery-edit">{draft.gallery.map((photo, index) => <article className={draft.coverImageId === photo.id ? 'chosen' : ''} key={photo.id}>
        <img src={media[photo.path]} alt={'Foto ' + (index + 1)} />
        <div className="photo-actions">
          <button type="button" aria-pressed={draft.coverImageId === photo.id} disabled={busy} onClick={() => update({ coverImageId: photo.id })}>{draft.coverImageId === photo.id ? <>Portada <Icon type="check" /></> : 'Hacer portada'}</button>
          <button type="button" aria-label="Mover foto a la izquierda" disabled={busy || index === 0} onClick={() => shift(index, -1)}><Icon type="arrow-left" /></button>
          <button type="button" aria-label="Mover foto a la derecha" disabled={busy || index === draft.gallery.length - 1} onClick={() => shift(index, 1)}><Icon type="arrow-right" /></button>
          <button type="button" aria-label="Quitar foto" disabled={busy} onClick={() => {
            const gallery = draft.gallery.filter(p => p.id !== photo.id);
            update({ gallery, coverImageId: draft.coverImageId === photo.id ? gallery[0]?.id ?? null : draft.coverImageId });
          }}><Icon type="close" /></button>
        </div>
      </article>)}</div>}
      {draft.gallery.length < 10 && <Upload disabled={busy} onFile={file => upload('gallery', file)}><Icon type="plus" /> Agregar {draft.gallery.length ? 'más fotografías' : 'fotografías'}<small>PNG o JPG. Máximo 10 MB por foto.</small></Upload>}
    </fieldset>
  </>;
}
const emptyOffering = () => ({ name: '', imagePath: '' });
export function OfferingFields({ draft, media, busy, upload, update, editDescriptions = false }: MediaProps & { editDescriptions?: boolean }) {
  const rows = [0, 1, 2].map(i => draft.offerings[i] ?? emptyOffering());
  function change(index: number, patch: Partial<Offering>) {
    update({ offerings: rows.map((row, i) => i === index ? { ...row, ...patch } : row) });
  }
  return <>
    <FormHeading title="Destacados">Muestra tres productos o servicios que representen tu marca. Puedes saltar esta sección.</FormHeading>
    {rows.map((row, i) => <fieldset className="edit-box" key={i}><legend>Destacado {i + 1}</legend>
      {row.imagePath && <div className="media-row">{media[row.imagePath] && <img src={media[row.imagePath]} alt="" />}
        <button type="button" className="text-button" disabled={busy} onClick={() => change(i, { imagePath: '' })}>Quitar imagen</button></div>}
      <Upload disabled={busy} onFile={file => upload('offering', file, i)}>{row.imagePath ? 'Cambiar imagen' : <><Icon type="plus" /> Agregar imagen</>}</Upload>
      {draft.gallery.length > 0 && <label className="field">O elige una foto de la galería<select value={draft.gallery.some(p => p.path === row.imagePath) ? row.imagePath : ''}
        onChange={e => change(i, { imagePath: e.target.value })} disabled={busy}>
        <option value="">Seleccionar foto</option>{draft.gallery.map((photo, n) => <option key={photo.id} value={photo.path}>Foto {n + 1}</option>)}</select></label>}
      <label className="field">Nombre<input maxLength={120} value={row.name} onChange={e => change(i, { name: e.target.value })} placeholder="Nombre del producto o servicio" /></label>
      {editDescriptions && <label className="field">Descripción del destacado<textarea maxLength={400} value={row.description ?? ''}
        onChange={e => change(i, { description: e.target.value })} /></label>}
    </fieldset>)}
  </>;
}
export async function preparePhoto(file: File, kind: UploadKind) {
  if (kind === 'receipt') return file;
  if (!['image/jpeg', 'image/png'].includes(file.type)) throw new Error('Elige una imagen PNG o JPG.');
  const max = (kind === 'logo' ? 5 : 10) * 1024 * 1024;
  if (file.size > max) throw new Error('El archivo supera el tamaño máximo permitido.');
  if (kind === 'logo' || file.type === 'image/png' || file.size < 750_000 || typeof createImageBitmap !== 'function') return file;
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 1800 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d');
    if (!context) return file;
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', .86));
    return blob && blob.size < file.size ? new File([blob], file.name, { type: blob.type }) : file;
  } finally { bitmap.close(); }
}
