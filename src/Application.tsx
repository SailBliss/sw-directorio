import { useEffect, useRef, useState } from 'react';
import { Icon } from './Icon';
import type { FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { isPlan } from '../supabase/functions/_shared/model';
import type { Plan } from '../supabase/functions/_shared/model';
import { application, uuid } from '../supabase/functions/_shared/validation';
import { api, apiReady } from './api';
import { links } from './editorial';
import { FormError, FormHeading, FormLayout } from './FormLayout';
import { MemberChoice, PlanSelector } from './PlanSelector';

const siteKey = import.meta.env.VITE_TURNSTILE_SITE_KEY;
type Turnstile = {
  render: (target: HTMLElement, options: Record<string, unknown>) => string;
  remove: (id: string) => void;
};
let widgetScript: Promise<Turnstile> | undefined;
function loadChallenge() {
  const globals = window as Window & { turnstile?: Turnstile };
  if (globals.turnstile) return Promise.resolve(globals.turnstile);
  if (!widgetScript) widgetScript = new Promise<Turnstile>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.async = true;
    script.onload = () => globals.turnstile ? resolve(globals.turnstile) : reject(new Error('No se pudo cargar la verificación.'));
    script.onerror = () => reject(new Error('No se pudo cargar la verificación.'));
    document.head.append(script);
  }).catch(error => { widgetScript = undefined; throw error; });
  return widgetScript;
}
function Challenge({ onToken }: { onToken: (token: string) => void }) {
  const host = useRef<HTMLDivElement>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let mounted = true;
    let cleanup: (() => void) | undefined;
    loadChallenge().then(widget => {
      if (!mounted || !host.current) return;
      const id = widget.render(host.current, { sitekey: siteKey, action: 'application', size: 'flexible', language: 'es',
        callback: onToken, 'expired-callback': () => onToken(''),
        'error-callback': () => { onToken(''); setError('Verificación no disponible. Recarga para reintentar.'); } });
      cleanup = () => widget.remove(id);
    }).catch(err => { if (mounted) setError(err.message); });
    return () => { mounted = false; cleanup?.(); };
  }, [onToken]);
  return <><div ref={host} /><FormError error={error} /></>;
}
function requestKey() {
  const previous = sessionStorage.getItem('sw-application-key');
  if (previous && uuid(previous)) return previous;
  const key = crypto.randomUUID();
  sessionStorage.setItem('sw-application-key', key);
  return key;
}
export function Application() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const requestedPlan = params.get('plan');
  const [plan, setPlan] = useState<Plan>(isPlan(requestedPlan) ? requestedPlan : 'founder');
  const [member, setMember] = useState(false);
  const [facebookUrl, setFacebook] = useState('');
  const [form, setForm] = useState({ fullName: '', name: '', phone: '', referenceUrl: '', initialDescription: '', consent: false });
  const [step, setStep] = useState(1);
  const [challenge, setChallenge] = useState('');
  const [challengeRound, setChallengeRound] = useState(0);
  const [retryChallenge, setRetryChallenge] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const ready = apiReady && Boolean(siteKey && links.privacy);
  function back() {
    if (lock.current) return;
    if (step === 1) navigate('/planes');
    else { setStep(1); setError(''); setChallenge(''); setRetryChallenge(''); }
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (step === 1) { setStep(2); return; }
    if (!ready || !(challenge || retryChallenge) || lock.current) return;
    setError('');
    const input = { ...form, plan, member, facebookUrl };
    try { application(input); } catch (err) { setError((err as Error).message); return; }
    lock.current = true;
    setBusy(true);
    const attempt = retryChallenge || challenge;
    try {
      await api('apply', { ...input, requestKey: requestKey(), challenge: attempt });
      sessionStorage.removeItem('sw-application-key');
      navigate('/postular/confirmacion', { replace: true, state: { confirmed: 'application' } });
    } catch (err) {
      setError((err as Error).message);
      if (!(err instanceof TypeError)) { setRetryChallenge(''); setChallenge(''); setChallengeRound(n => n + 1); }
      else setRetryChallenge(attempt);
    } finally { setBusy(false); lock.current = false; }
  }
  return <FormLayout step={step} total={2} back={back}><form className="form-stack" onSubmit={submit}>
    {step === 1 ? <>
      <FormHeading title="Elige tu plan.">Separa tu cupo y haz parte<br />de la próxima edición del directorio.</FormHeading>
      <MemberChoice member={member} onChange={setMember} />
      {member && <label className="field">Link de tu perfil de Facebook <span>*</span><input required type="url" placeholder="https://www.facebook.com/tuperfil"
        value={facebookUrl} onChange={e => setFacebook(e.target.value)} maxLength={2048} /><small>Abre tu perfil de Facebook y copia el enlace.</small></label>}
      <PlanSelector member={member} selected={plan} onChange={setPlan} />
      <p className="form-note"><Icon type="circle-info" /> El pago se realiza únicamente después de la aprobación de tu postulación por parte de SW.</p>
    </> : <>
      <FormHeading title={<>Cuéntanos<br />sobre tu marca.</>}>Solo necesitamos algunos datos<br />para conocerla.</FormHeading>
      <label className="field">Nombre completo <span>*</span><input required autoComplete="name" placeholder="Nombre y apellido" maxLength={120} value={form.fullName} onChange={e => setForm({ ...form, fullName: e.target.value })} /></label>
      <label className="field">Nombre de la marca <span>*</span><input required placeholder="¿Cómo se llama tu marca?" maxLength={120} value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /></label>
      <label className="field">WhatsApp <span>*</span><input required type="tel" autoComplete="tel" placeholder="+57 300 123 4567" maxLength={30} value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} /></label>
      <label className="field">¿Dónde podemos conocer tu marca? <span>*</span><input required type="url" placeholder="Enlace a tus redes o sitio web" maxLength={2048} value={form.referenceUrl} onChange={e => setForm({ ...form, referenceUrl: e.target.value })} /></label>
      <label className="field">¿Qué ofrece tu marca? <span>*</span><textarea required placeholder="Cuéntanos en una frase qué productos o servicios ofreces" maxLength={500} value={form.initialDescription} onChange={e => setForm({ ...form, initialDescription: e.target.value })} /></label>
      <label className="check-field"><input type="checkbox" required checked={form.consent} onChange={e => setForm({ ...form, consent: e.target.checked })} />
        <span>Autorizo a SW para contactarme por WhatsApp y continuar con el proceso de evaluación. <Link to="/privacidad" target="_blank">Política de privacidad</Link></span></label>
      {ready ? <Challenge key={challengeRound} onToken={setChallenge} /> : <p className="form-note">Las postulaciones aún no están habilitadas.</p>}
    </>}
    <FormError error={error} /><div className="form-action"><button className="button" disabled={busy || (step === 2 && (!ready || !(challenge || retryChallenge)))}>
      {busy ? 'Enviando…' : step === 1 ? 'Continuar' : 'Enviar postulación'}{!busy && <Icon type="arrow-right" />}</button></div>
  </form></FormLayout>;
}
