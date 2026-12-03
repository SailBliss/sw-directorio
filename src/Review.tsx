import { useEffect, useRef, useState } from 'react';
import { Icon } from './Icon';
import type { FormEvent } from 'react';
import { createClient } from '@supabase/supabase-js';
import type { Session } from '@supabase/supabase-js';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { cities, zones } from '../supabase/functions/_shared/catalog';
import { money, plans, statuses } from '../supabase/functions/_shared/model';
import type { Location, Status } from '../supabase/functions/_shared/model';
import { statusLabels } from '../supabase/functions/_shared/review';
import type { ReviewDetail, ReviewItem } from '../supabase/functions/_shared/review';
import { api, ApiError, supabaseConfig } from './api';
import { BrandProfileContent } from './BrandProfile';
import { FormError, FormHeading } from './FormLayout';
import { Header } from './layout';
import { ReviewBrandEditor, ReviewPersonEditor } from './ReviewEditor';

const supabase = supabaseConfig ? createClient(supabaseConfig.url, supabaseConfig.key, {
  auth: { detectSessionInUrl: false, storage: window.sessionStorage },
}) : null;

export default function Review({ login = false }: { login?: boolean }) {
  const [session, setSession] = useState<Session | null>();
  useEffect(() => {
    if (!supabase) { setSession(null); return; }
    const { data } = supabase.auth.onAuthStateChange((_event, value) => setSession(value));
    return () => data.subscription.unsubscribe();
  }, []);
  if (session === undefined && supabase) return <><Header /><main className="form-width form-page"><p role="status">Comprobando sesión…</p></main></>;
  if (login) return session ? <Navigate to="/revision" replace /> : <ReviewLogin />;
  return session ? <ReviewQueue jwt={session.access_token} /> : <Navigate to="/revision/login" replace />;
}
function ReviewLogin() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  async function login(event: FormEvent) {
    event.preventDefault();
    if (!supabase || busy) return;
    setBusy(true); setError('');
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) setError('No pudimos iniciar sesión con esos datos.');
      else navigate('/revision', { replace: true });
    } catch { setError('No pudimos iniciar sesión. Comprueba la conexión.'); }
    finally { setBusy(false); }
  }
  return <><Header /><main className="form-width form-page">
    <form className="form-stack review-login" onSubmit={login}>
      <FormHeading title="Revisión SW">Acceso privado para el equipo de SW.</FormHeading>
      <label className="field">Correo<input type="email" autoComplete="username" required value={email} onChange={e => setEmail(e.target.value)} /></label>
      <label className="field">Contraseña<input type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} /></label>
      <FormError error={error || (!supabase ? 'El acceso de revisión aún no está configurado.' : '')} />
      <button className="button" disabled={busy || !supabase}>{busy ? 'Ingresando…' : 'Iniciar sesión'}</button>
    </form></main></>;
}
function ReviewQueue({ jwt }: { jwt: string }) {
  const [params, setParams] = useSearchParams();
  const queryStatus = params.get('estado') as Status;
  const status = statuses.includes(queryStatus) ? queryStatus : 'pending';
  const selected = params.get('marca');
  const selection = useRef(selected);
  selection.current = selected;
  const [list, setList] = useState<ReviewItem[]>();
  const [detail, setDetail] = useState<ReviewDetail>();
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const [token, setToken] = useState('');
  const [notice, setNotice] = useState('');
  useEffect(() => {
    let active = true;
    setList(undefined); setError('');
    api<ReviewItem[]>('admin-list', { status }, jwt).then(rows => { if (active) setList(rows); }).catch(err => {
      if (!active) return;
      if (err instanceof ApiError && err.status === 401) void supabase?.auth.signOut({ scope: 'local' });
      setError(err.message);
    });
    return () => { active = false; };
  }, [status, jwt, reload]);
  useEffect(() => {
    let active = true;
    setDetail(undefined);
    if (selected) api<ReviewDetail>('admin-detail', { id: selected }, jwt)
      .then(row => { if (active) setDetail(row); }).catch(err => { if (active) setError(err.message); });
    return () => { active = false; };
  }, [jwt, selected, reload]);
  function changeTab(value: Status) { setParams({ estado: value }); setToken(''); setNotice(''); }
  function choose(item: ReviewItem) { setParams({ estado: status, marca: item.id }); setToken(''); setNotice(''); }
  function updated(row: ReviewDetail, newToken = '') {
    setList(items => items?.map(item => item.id === row.id ? { ...item, name: row.name, plan: row.plan } : item));
    if (selection.current !== row.id) return;
    setDetail(row); setToken(newToken);
    if (row.status !== status) setParams({ estado: row.status, marca: row.id }, { replace: true });
  }
  return <><Header /><main className="container revision">
    <div className="revision-head"><h1>Revisión SW</h1><button className="text-button" onClick={() => void supabase?.auth.signOut({ scope: 'local' })}>Cerrar sesión</button></div>
    <nav className="chips" aria-label="Estados de revisión">{statuses.map(tab =>
      <button key={tab} onClick={() => changeTab(tab)} aria-pressed={tab === status}>{statusLabels[tab]}</button>)}</nav>
    <FormError error={error} />
    {error && <button className="button outline" onClick={() => setReload(n => n + 1)}>Reintentar</button>}
    {!list && !error && <p role="status">Cargando revisión…</p>}
    {list && !error && <div className="revision-columns"><section className="revision-list" aria-label="Marcas">
      {!list.length ? <p>No hay fichas en este estado.</p> : list.map(row =>
        <button key={row.id} aria-pressed={selected === row.id} onClick={() => choose(row)}><strong>{row.name}</strong><small>{plans[row.plan].name}</small></button>)}</section>
      {selected && (detail?.id === selected ? <div className="revision-detail">
        <p role="status" hidden={!notice}>{notice}</p>
        <ReviewCard key={detail.id + ':' + detail.revision} row={detail} jwt={jwt} token={token}
          updated={updated} edited={(row, message) => {
            updated(row, token);
            if (selection.current === row.id) setNotice(message);
          }} reload={() => setReload(n => n + 1)} />
      </div> : <p role="status">Cargando ficha…</p>)}
    </div>}
  </main></>;
}
function ReviewCard({ row, jwt, token, updated, edited, reload }: {
  row: ReviewDetail; jwt: string; token: string; updated: (row: ReviewDetail, token?: string) => void;
  edited: (row: ReviewDetail, message: string) => void; reload: () => void;
}) {
  const { person, draft } = row;
  const [verified, setVerified] = useState<boolean | null>(person.verifiedMember);
  const [matches, setMatch] = useState('');
  const [editor, setEditor] = useState<'brand' | 'person' | null>(null);
  const [receipt, setReceipt] = useState('');
  const [transferChecked, setTransfer] = useState(false);
  const [categories, setCategories] = useState(draft.categoryProposals);
  const [locations, setLocations] = useState<(Location | null)[]>(() => draft.locationProposals.map(loc => {
    const cityId = Object.keys(cities).find(key => cities[key].toLowerCase() === loc.city.toLowerCase()) ?? '';
    return cityId ? { cityId } : null;
  }));
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const link = token ? window.location.origin + '/completar/#' + token : '';
  async function action(name: string, data: Record<string, unknown> = {}) {
    if (lock.current) return;
    setError(''); setMessage(''); setBusy(true); lock.current = true;
    try {
      const result = await api<ReviewDetail | { detail: ReviewDetail; token: string } | { url: string }>(
        'admin-' + name, { id: row.id, revision: row.revision, ...data }, jwt);
      if ('url' in result) {
        setReceipt(result.url);
        window.setTimeout(() => setReceipt(''), 110_000);
      } else if ('token' in result) updated(result.detail, result.token);
      else updated(result, token);
    } catch (err) { setError((err as Error).message); }
    finally { lock.current = false; setBusy(false); }
  }
  function confirmAction(name: string, question: string) { if (window.confirm(question)) void action(name); }
  if (editor) {
    const Editor = editor === 'brand' ? ReviewBrandEditor : ReviewPersonEditor;
    return <article className="revision-card"><h2>{row.name}</h2><Editor row={row} jwt={jwt} onCancel={() => setEditor(null)}
      onSave={saved => {
        setEditor(null);
        edited(saved, editor === 'brand' ? 'Ficha guardada.' : 'Datos de la responsable guardados.');
      }} /></article>;
  }
  return <article className="revision-card">
    <h2>{row.name}</h2><p>{plans[row.plan].name} · {statusLabels[row.status]}</p>
    <button className="button outline" disabled={busy} onClick={() => setEditor('brand')}>Editar ficha</button>
    <div className="edit-box">
      <h3>Postulación</h3><p><strong>{person.fullName}</strong> · {person.phone}</p>
      {person.email && <p>{person.email}</p>}
      <button className="text-button" disabled={busy} onClick={() => setEditor('person')}>Editar responsable</button>
      <p>Membresía declarada: {person.declaredMember ? 'Sí' : 'No'}</p>
      <p>Membresía verificada: {person.verifiedMember === null ? 'Pendiente' : person.verifiedMember ? 'Sí' : 'No'}</p>
      {person.facebookUrl && <a href={person.facebookUrl} target="_blank" rel="noreferrer">Perfil de Facebook <Icon type="arrow-up-right" /></a>}
      <a href={row.referenceUrl} target="_blank" rel="noreferrer">Enlace enviado con la postulación <Icon type="arrow-up-right" /></a>
      <p>{row.initialDescription}</p><small>Consentimiento {person.consentVersion} · {new Date(person.consentAt).toLocaleString('es-CO')}</small>
    </div>
    {row.status === 'pending' && <div className="edit-box">
      {row.matches.length > 0 && <>
        <label className="field">Perfiles con el mismo número<select value={matches} onChange={e => setMatch(e.target.value)}>
          <option value="">Conservar el perfil de esta postulación</option>{row.matches.map(match =>
            <option key={match.id} value={match.id}>{match.fullName} · {match.phone} · {match.verifiedMember === null ? 'por revisar' : match.verifiedMember ? 'miembro' : 'externa'}</option>)}</select></label>
        <button className="button outline" disabled={!matches || busy} onClick={() => {
          if (window.confirm('¿Confirmaste que se trata de la misma persona?')) void action('link-person', { profileId: matches });
        }}>Vincular persona existente</button>
      </>}
      <label className="field">Decisión de membresía<select value={verified === null ? '' : String(verified)} disabled={person.verifiedMember !== null}
        onChange={e => setVerified(e.target.value ? e.target.value === 'true' : null)}>
        <option value="">Selecciona una decisión</option><option value="true">Miembro verificada</option><option value="false">Externa o sin verificar</option></select></label>
      <button className="button" disabled={verified === null || busy} onClick={() => void action('approve', { member: verified })}>Aprobar y generar enlace</button>
    </div>}
    {row.status === 'approved' && <div className="edit-box"><h3>Enlace privado</h3>
      {row.tokenExpiresAt && <p>Vence el {new Date(row.tokenExpiresAt).toLocaleDateString('es-CO', { timeZone: 'America/Bogota' })}.</p>}
      {link && <><label className="field">Enlace generado<input readOnly value={link} onFocus={e => e.target.select()} /></label>
        <button className="button outline" onClick={async () => {
          try { await navigator.clipboard.writeText(link); setMessage('Enlace copiado.'); } catch { setMessage('Selecciona y copia el enlace.'); }
        }}>Copiar enlace</button>
        <a href={'https://wa.me/' + person.phone.slice(1)} target="_blank" rel="noreferrer">Abrir WhatsApp <Icon type="arrow-up-right" /></a></>}
      <button className="button outline" disabled={busy} onClick={() => confirmAction('regenerate', '¿Generar otro enlace y revocar el anterior?')}>Regenerar enlace</button>
    </div>}
    {row.status === 'submitted' && <div className="edit-box"><h3>Normalizar ficha</h3>
      {draft.categoryProposals.map((proposal, index) => <label className="field" key={index}>{proposal}
        <input list="categorias-canonicas" placeholder="Vacío para descartar" maxLength={80} value={categories[index]}
          onChange={e => setCategories(categories.map((item, i) => i === index ? e.target.value : item))} /></label>)}
      <datalist id="categorias-canonicas">{row.categories.map(c => <option key={c.id} value={c.label} />)}</datalist>
      {draft.locationProposals.map((proposal, index) => <fieldset className="edit-box" key={index}><legend>{[proposal.city, proposal.zone].filter(Boolean).join(', ')}</legend>
        <label className="field">Ciudad confirmada<select value={locations[index]?.cityId ?? ''} onChange={e => {
          const cityId = e.target.value;
          setLocations(locations.map((item, i) => i === index ? (cityId ? { cityId } : null) : item));
        }}><option value="">Descartar propuesta</option>{Object.entries(cities).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
        {locations[index] && <label className="field">Zona confirmada<select value={locations[index]?.zoneId ?? ''} onChange={e => {
          const zoneId = e.target.value || undefined;
          setLocations(locations.map((item, i) => i === index && item ? { ...item, zoneId } : item));
        }}><option value="">Sin zona</option>{Object.entries(zones[locations[index]!.cityId] ?? {}).map(([id, label]) =>
          <option key={id} value={id}>{label}</option>)}</select></label>}
      </fieldset>)}
      <button className="button outline" disabled={busy} onClick={() => void action('normalize', { categories, locations })}>Guardar normalización</button>
    </div>}
    {(['submitted', 'published', 'archived'] as Status[]).includes(row.status) && <div className="edit-box">
      <h3>Transferencia</h3><p>{row.amountCop === null ? 'Monto pendiente' : money(row.amountCop) + ' COP'}</p>
      {row.paymentVerifiedAt && <p>Verificada el {new Date(row.paymentVerifiedAt).toLocaleString('es-CO', { timeZone: 'America/Bogota' })}.</p>}
      {row.receipt && (receipt ? <a href={receipt} target="_blank" rel="noreferrer">Descargar comprobante <Icon type="arrow-up-right" /></a> :
        <button className="button outline" disabled={busy} onClick={() => void action('receipt')}>Preparar descarga privada</button>)}
      {row.status === 'submitted' && !row.paymentVerifiedAt && <>
        <label className="check-field"><input type="checkbox" checked={transferChecked} onChange={e => setTransfer(e.target.checked)} />Verifiqué la transferencia por el monto indicado.</label>
        <button className="button outline" disabled={busy || !transferChecked || !row.receipt}
          onClick={() => void action('verify-payment', { verified: transferChecked, amount: row.amountCop })}>Registrar verificación</button></>}
      {row.status !== 'submitted' && row.receipt && (row.canDeleteReceipt ?
        <button className="button outline" disabled={busy} onClick={() => confirmAction('clean-receipt', '¿Retirar este comprobante privado ya verificado?')}>Reintentar retiro del comprobante</button>
        : <p>El comprobante permanece privado hasta que SW confirme su política de conservación.</p>)}
    </div>}
    {row.status !== 'pending' && <details className="edit-box"><summary>Vista previa de la ficha</summary>
      <BrandProfileContent brand={draft} media={row.media} preview /></details>}
    {row.status === 'submitted' && <div className="revision-actions">
      <button className="button outline" disabled={busy} onClick={() => confirmAction('regenerate', '¿Devolver esta ficha para correcciones y generar un enlace nuevo?')}>Solicitar correcciones</button>
      <button className="button" disabled={busy || !row.paymentVerifiedAt} onClick={() => confirmAction('publish', '¿Publicar esta ficha en el directorio?')}>Publicar ficha</button>
    </div>}
    {row.status === 'published' && <div className="revision-actions"><Link to={'/directorio/' + row.slug}>Ver marca publicada <Icon type="arrow-up-right" /></Link>
      <button className="button outline" disabled={busy} onClick={() => confirmAction('archive', '¿Despublicar esta ficha?')}>Despublicar</button></div>}
    {(['submitted', 'published', 'archived', 'rejected'] as Status[]).includes(row.status) &&
      <button className="text-button" disabled={busy} onClick={() => confirmAction('clean-media', '¿Retirar imágenes descartadas de esta ficha?')}>Retirar imágenes descartadas</button>}
    {(['pending', 'approved', 'submitted'] as Status[]).includes(row.status) &&
      <button className="text-button" disabled={busy} onClick={() => confirmAction('reject', '¿Rechazar esta ficha?')}>Rechazar ficha</button>}
    <p role="status">{busy ? 'Guardando…' : message}</p><FormError error={error} />
    {error && <button className="text-button" onClick={reload}>Actualizar detalle</button>}
  </article>;
}
