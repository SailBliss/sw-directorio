import { useEffect, useRef, useState } from 'react';
import { Icon } from './Icon';
import type { FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { draftPatch, draftSteps } from '../supabase/functions/_shared/validation';
import { money, plans } from '../supabase/functions/_shared/model';
import type { Draft, DraftSession } from '../supabase/functions/_shared/model';
import { api, ApiError, getDraft } from './api';
import { BrandProfileContent } from './BrandProfile';
import { BrandFields, ContactFields, StoryFields } from './BrandDetailsFields';
import { ImageFields, OfferingFields, preparePhoto, Upload } from './BrandMediaFields';
import type { UploadKind } from './BrandMediaFields';
import { links } from './editorial';
import { FormError, FormHeading, FormLayout } from './FormLayout';
import { Header } from './layout';
import { PlanSelector } from './PlanSelector';

const editLabels = ['Plan', 'Marca', 'Imágenes', 'Destacados', 'Historia y ubicación', 'Contactos'];
const tokenPattern = /^[a-f0-9]{64}$/;
export function Completion() {
  const token = useLocation().hash.slice(1);
  return <CompletionLoader key={token} token={token} />;
}
function CompletionLoader({ token }: { token: string }) {
  const [session, setSession] = useState<DraftSession>();
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!tokenPattern.test(token)) return;
    let active = true;
    const read = () => getDraft(token).then(data => { if (active) { setSession(data); setError(''); } }).catch(err => {
      if (active) setError(err.message);
    });
    void read();
    return () => { active = false; };
  }, [token, retry]);
  if (!tokenPattern.test(token) || error || !session) return <><Header /><main className="form-width form-page">
    <FormHeading title="Completa tu ficha" />
    {!tokenPattern.test(token) ? <p>Abre el enlace privado que te compartió SW.</p> : error ?
      <><FormError error={error} /><button className="button outline" onClick={() => { setError(''); setRetry(n => n + 1); }}>Reintentar</button></> :
      <p role="status">Cargando tu ficha…</p>}
    {links.whatsapp && <a href={links.whatsapp} rel="noreferrer" target="_blank">Contactar a SW</a>}
  </main></>;
  return <CompletionWizard key={token} token={token} initial={session} />;
}
function CompletionWizard({ token, initial }: { token: string; initial: DraftSession }) {
  const navigate = useNavigate();
  const [session, setSession] = useState(initial);
  const [draft, setDraft] = useState(initial.draft);
  const [step, setStep] = useState(0);
  const [preview, showPreview] = useState(false);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState('');
  const lock = useRef(false);
  useEffect(() => {
    const timer = window.setInterval(() => {
      getDraft(token).then(fresh => setSession(current => current.revision === fresh.revision
        ? { ...current, media: fresh.media, payment: fresh.payment } : current), () => {});
    }, 8 * 60_000);
    return () => window.clearInterval(timer);
  }, [token]);
  const update = (patch: Partial<Draft>) => setDraft(previous => ({ ...previous, ...patch }));
  function go(next: number, show = false) {
    setStep(next); showPreview(show); setError(''); window.scrollTo(0, 0);
  }
  function back() {
    if (lock.current) return;
    if (editing) { setEditing(false); go(5, true); }
    else if (step === 6) go(5, true);
    else if (preview) go(5);
    else if (step > 0) go(step - 1);
    else navigate('/');
  }
  async function run(task: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError('');
    try { await task(); }
    catch (err) { setError(err instanceof Error ? err.message : 'Intenta otra vez.'); }
    finally { lock.current = false; setBusy(false); }
  }
  const credentials = () => ({ token, revision: session.revision });
  async function reconcile(patch: Partial<Draft>) {
    const fresh = await getDraft(token);
    setSession(fresh);
    setDraft({ ...fresh.draft, ...patch });
  }
  async function save(skip = false) {
    await run(async () => {
      const current = skip ? { ...draft, offerings: [] } : draft;
      const stage = draftSteps[step];
      const patch = draftPatch(stage, current, session.draft, session.categories);
      try {
        const saved = await api<DraftSession>('save', { ...credentials(), step: stage, fields: patch });
        setSession(saved);
        setDraft(current => ({ ...current, ...Object.fromEntries(Object.keys(patch).map(key => [key, saved.draft[key as keyof Draft]])) }));
      } catch (err) {
        if (err instanceof ApiError && err.status === 409) await reconcile(patch);
        throw err;
      }
      if (editing || step === 5) { setEditing(false); go(5, true); }
      else go(step + 1);
    });
  }
  function upload(kind: UploadKind, file: File, index?: number) {
    void run(async () => {
      const data = new FormData();
      const image = await preparePhoto(file, kind);
      data.set('file', image); data.set('kind', kind);
      data.set('uploadKey', crypto.randomUUID());
      data.set('token', token); data.set('revision', session.revision);
      if (index !== undefined) data.set('index', String(index));
      if (kind === 'gallery') data.set('gallery', JSON.stringify(draft.gallery.map(p => p.id)));
      if (kind === 'gallery') data.set('cover', draft.coverImageId ?? '');
      if (kind === 'offering') data.set('name', draft.offerings[index!]?.name ?? '');
      let saved: DraftSession;
      try {
        saved = await api<DraftSession>('upload', data).catch(error => {
          if (error instanceof TypeError) return api<DraftSession>('upload', data);
          throw error;
        });
      } catch (error) {
        if (error instanceof ApiError && error.status === 409) {
          const fresh = await getDraft(token);
          setSession(fresh);
          const { gallery, coverImageId, logoPath, offerings } = fresh.draft;
          update({ gallery, coverImageId, logoPath, offerings: offerings.map((item, i) =>
            ({ ...item, name: draft.offerings[i]?.name ?? item.name })) });
        }
        throw error;
      }
      setSession(saved);
      if (kind === 'gallery') update({ gallery: saved.draft.gallery, coverImageId: saved.draft.coverImageId });
      if (kind === 'logo') update({ logoPath: saved.draft.logoPath });
      if (kind === 'offering') {
        const rows = [0, 1, 2].map(i => i === index ? saved.draft.offerings[i] : (draft.offerings[i] ?? { name: '', imagePath: '' }));
        update({ offerings: rows });
      }
    });
  }
  function removeLogo() {
    void run(async () => {
      const saved = await api<DraftSession>('remove-logo', credentials());
      setSession(saved); update({ logoPath: null });
    });
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (step < 6 && !preview) { void save(); return; }
    if (preview) { go(6); return; }
    if (!session.savedReceipt || !session.payment) return;
    void run(async () => {
      await api('submit', credentials());
      navigate('/completar/confirmacion', { replace: true, state: { confirmed: 'completion' } });
    });
  }
  const mediaProps = { draft, update, busy, upload, removeLogo, media: session.media };
  return <FormLayout step={step + 1} total={7} back={back}>
    <form className="form-stack" onSubmit={submit}>
      {step === 0 && <><FormHeading title="Confirma tu plan.">Elige el plan para tu marca. Tu tarifa corresponde a la membresía verificada por SW.</FormHeading>
        <p className="form-note">{session.member ? 'Membresía SW verificada' : 'Tarifa externa'}</p>
        <PlanSelector member={session.member} selected={draft.plan} onChange={plan => update({ plan })} /></>}
      {step === 1 && <BrandFields draft={draft} update={update} catalog={session.categories} />}
      {step === 2 && <ImageFields {...mediaProps} />}
      {step === 3 && <OfferingFields {...mediaProps} />}
      {step === 4 && <StoryFields draft={draft} update={update} />}
      {step === 5 && !preview && <ContactFields draft={draft} update={update} />}
      {preview && <><FormHeading title="Así se verá tu marca.">Revisa tu ficha antes de continuar al pago.</FormHeading>
        <div className="preview-edit">{editLabels.map((label, i) => <button type="button" className="text-button" key={label}
          onClick={() => { setEditing(true); go(i); }}>Editar {label.toLowerCase()}</button>)}</div>
        <div className="preview-frame"><BrandProfileContent brand={session.draft} media={session.media} preview /></div></>}
      {step === 6 && <>
        <div className="payment-heading"><h1>Último paso.</h1><p>Confirma tu plan y realiza el pago</p></div>
        <div className="pay-plan"><small>PLAN SELECCIONADO</small><h2>{plans[session.draft.plan].name}</h2><p>3 meses</p></div>
        <div className="pay-amount"><small>VALOR A PAGAR</small><strong>{money(session.amountCop)}</strong><p>/ 3 meses</p></div>
        {session.payment ? <>
          <div className="pay-key"><p>Titular: {session.payment.holder}<br />Llave de la transferencia<br /><strong>{session.payment.key}</strong></p>
            <button type="button" className="icon-button" aria-label="Copiar llave" onClick={async () => {
              try { await navigator.clipboard.writeText(session.payment!.key); setCopied('Llave copiada.'); }
              catch { setCopied('Selecciona y copia la llave manualmente.'); }
            }}><Icon type="copy" size={22} /></button></div>
          <span role="status">{copied}</span>
          <Upload receipt disabled={busy} onFile={file => upload('receipt', file)}><Icon type="upload" size={32} />
            {session.savedReceipt ? 'Comprobante guardado. Seleccionar otro archivo' : 'Selecciona tu comprobante'}<small>PDF, JPG o PNG. Máximo 10 MB.</small></Upload>
          <p className="form-note"><Icon type="circle-info" /> Realiza la transferencia por el monto exacto y sube tu comprobante. SW verificará tu pago antes de activar tu perfil.</p>
        </> : <p className="form-note">SW todavía no ha habilitado el pago para este enlace. {links.whatsapp ?
          <a href={links.whatsapp} rel="noreferrer" target="_blank">Contacta a SW por WhatsApp.</a> : 'Comunícate por el canal donde recibiste este enlace.'}</p>}
      </>}
      <FormError error={error} />
      <div className="form-action">
        {step === 3 && <button className="text-button" type="button" disabled={busy} onClick={() => void save(true)}>Saltar esta sección</button>}
        <button className="button" disabled={busy || (step === 6 && (!session.savedReceipt || !session.payment))}>
          {busy ? 'Guardando…' : step === 6 ? 'Enviar comprobante' : preview ? 'Continuar al pago' : step === 5 ? 'Ver vista previa' : editing ? 'Guardar cambios' : 'Continuar'}{!busy && <Icon type="arrow-right" />}</button>
      </div>
    </form>
  </FormLayout>;
}
