import { useEffect } from 'react';
import { Icon } from './Icon';
import type { ReactNode } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { Header, Logo } from './layout';

export function FormLayout({ step, total, back, children }: { step: number; total: number; back: () => void; children: ReactNode }) {
  useEffect(() => { window.scrollTo(0, 0); }, [step]);
  return <div className="form-shell"><div className="form-top"><Header back={back} />
    <div className="progress form-width" aria-label={'Paso ' + step + ' de ' + total} role="progressbar" aria-valuemin={0} aria-valuenow={step} aria-valuemax={total}>
      {Array.from({ length: total }, (_, i) => <span key={i} className={i < step ? 'done' : ''} />)}
    </div></div><main className="form-width form-page">{children}</main></div>;
}
export function FormHeading({ title, children }: { title: ReactNode; children?: ReactNode }) {
  return <div className="form-heading"><h1>{title}</h1>{children && <p>{children}</p>}</div>;
}
export function FormError({ error }: { error: string }) {
  return error ? <p className="form-error" role="alert">{error}</p> : null;
}
export function Confirmation({ kind }: { kind: 'application' | 'completion' }) {
  if (useLocation().state?.confirmed !== kind) return <Navigate to={kind === 'application' ? '/postular' : '/completar/'} replace />;
  return <main className="confirmation inverse"><Logo inverse />
    <div className="confirmation-content form-width"><Icon type="circle-check" size={96} /><h1>¡Listo!</h1>
      <p>{kind === 'application' ? 'Recibimos tu postulación' : 'Recibimos tu ficha y tu comprobante'}</p>
      <p>{kind === 'application' ? 'Revisaremos la información de tu marca y te contactaremos muy pronto para continuar con la creación de tu perfil en el directorio.'
        : 'SW revisará el contenido de tu ficha y verificará tu transferencia. Te avisaremos cuando tu perfil esté activado.'}</p>
      <hr /><Link to="/">Volver al inicio</Link>
    </div></main>;
}
