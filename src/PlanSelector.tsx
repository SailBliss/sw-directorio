import { Link } from 'react-router-dom';
import { Icon } from './Icon';
import { amount, benefits, money, planCodes, plans, videoBenefits } from '../supabase/functions/_shared/model';
import type { Plan } from '../supabase/functions/_shared/model';

export function MemberChoice({ member, onChange }: { member: boolean; onChange: (member: boolean) => void }) {
  return <div className="member-choice"><div><strong>¿Haces parte de SW Mujeres?</strong><p>Los planes tienen un precio especial para miembros del grupo.</p></div>
    <div role="group" aria-label="Membresía SW"><button type="button" aria-pressed={member} onClick={() => onChange(true)}>Sí</button>
      <button type="button" aria-pressed={!member} onClick={() => onChange(false)}>No</button></div></div>;
}
export function PlanSelector({ member, selected, onChange }: { member: boolean; selected?: Plan; onChange?: (plan: Plan) => void }) {
  return <div className={onChange ? 'plans-grid form-plans' : 'plans-grid public-plans'}>
    {planCodes.map(plan => <section key={plan} className={'plan-card' + (plan === 'founder_video' ? ' video-plan' : '') + (selected === plan ? ' chosen' : '')}>
      <h3>{onChange ? <label><input type="radio" name="plan" checked={selected === plan} value={plan} onChange={() => onChange(plan)} />{plans[plan].name}</label> : plans[plan].name}</h3>
      <p className="plan-price">{member && <del>{money(plans[plan].external)}</del>} <strong>{money(amount(plan, member))}</strong> <small>/ 3 meses</small></p>
      {!onChange && plan === 'founder' && <small>Equivalente a {money(amount(plan, member) / 3)} al mes</small>}
      <ul>{(plan === 'founder' ? benefits : videoBenefits).map(item => <li key={item}><Icon type="check" />{item}</li>)}</ul>
      {!onChange && <Link className="button outline" to={'/postular?plan=' + plan}>Elegir este plan <Icon type="arrow-right" /></Link>}
    </section>)}
  </div>;
}
