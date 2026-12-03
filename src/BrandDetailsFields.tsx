import { useState } from 'react';
import { Icon } from './Icon';
import { cities, hourModes, usefulFlags, usefulLabels, zones } from '../supabase/functions/_shared/catalog';
import { contactLabels, days, modalities, slugify } from '../supabase/functions/_shared/model';
import type { BusinessHours, Category, Contact, Draft, Location, LocationProposal, UsefulInfo } from '../supabase/functions/_shared/model';
import { Overlay } from './layout';
import { FormHeading } from './FormLayout';

export function Segmented<T extends string | number>({ label, options, value, onChange }: {
  label: string; options: [T, string][]; value: T | null; onChange: (value: T) => void;
}) {
  return <fieldset><legend>{label}</legend><div className="segmented">{options.map(([key, text]) =>
    <button type="button" key={key} aria-pressed={key === value} onClick={() => onChange(key)}>{text}</button>)}</div></fieldset>;
}
function Chooser({ title, options, onChoose, onClose }: {
  title: string; options: [string, string][]; onChoose: (key: string) => void; onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const matched = options.filter(([, label]) => label.toLocaleLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '')
    .includes(query.toLocaleLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '')));
  return <Overlay title={title} sheet onClose={onClose}><input type="search" placeholder="Buscar" aria-label={'Buscar ' + title.toLowerCase()} value={query} onChange={e => setQuery(e.target.value)} />
    <div className="form-options">{matched.map(([key, label]) => <button type="button" key={key} onClick={() => { onChoose(key); onClose(); }}>{label}</button>)}</div>
    {!matched.length && <p>Sin coincidencias.</p>}
  </Overlay>;
}
type Props = { draft: Draft; update: (patch: Partial<Draft>) => void };
export function BrandFields({ draft, update, catalog, admin = false, allowIncomplete = false }: Props & {
  catalog: Category[]; admin?: boolean; allowIncomplete?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [proposal, setProposal] = useState('');
  const proposalId = slugify(proposal.trim());
  const options = admin ? [...catalog, ...draft.categories.filter(category => !catalog.some(c => c.id === category.id))] : catalog;
  return <>
    {!admin && <FormHeading title="Tu marca">Cuéntanos la información principal que nos ayudará a mostrar tu marca en el directorio.</FormHeading>}
    <label className="field">Nombre de la marca <span>*</span><input required placeholder="Escribe el nombre de tu marca" maxLength={120} value={draft.name} onChange={e => update({ name: e.target.value })} /></label>
    <fieldset><legend>Categoría(s) *</legend>
      <button type="button" className="selector-control" onClick={() => setOpen(true)}>{draft.categories.length ? draft.categories.map(c => c.label).join(', ') : 'Selecciona una o más categorías'} <Icon type="chevron-down" /></button>
      {draft.categoryProposals.length > 0 && <div className="chips">{draft.categoryProposals.map(name =>
        <button type="button" key={name} aria-label={'Quitar ' + name} onClick={() => update({ categoryProposals: draft.categoryProposals.filter(c => c !== name) })}>{name} <Icon type="close" /></button>)}</div>}
      {open && <Overlay title="Categorías" sheet onClose={() => setOpen(false)}>
        <div className="form-options">{options.map(c => <label className="check-field" key={c.id}>
          <input type="checkbox" checked={draft.categories.some(x => c.id === x.id)}
            disabled={admin && draft.categories.length >= 10 && !draft.categories.some(x => c.id === x.id)} onChange={e => update({
            categories: e.target.checked ? [...draft.categories, c] : draft.categories.filter(x => x.id !== c.id),
          })} />{c.label}</label>)}</div>
        <input type="search" aria-label={admin ? 'Nueva categoría' : 'Proponer categoría'} placeholder={admin ? 'Nombre de la categoría' : 'Proponer otra categoría'} maxLength={80} value={proposal} onChange={e => setProposal(e.target.value)} />
        <button type="button" className="button light" disabled={admin ? !proposalId || draft.categories.length >= 10 ||
          draft.categories.some(c => c.id === proposalId) : !proposal.trim() || draft.categoryProposals.includes(proposal.trim())}
          onClick={() => {
            if (admin) update({ categories: [...draft.categories, options.find(c => c.id === proposalId) ?? { id: proposalId, label: proposal.trim() }] });
            else update({ categoryProposals: [...draft.categoryProposals, proposal.trim()] });
            setProposal('');
          }}>{admin ? 'Agregar categoría' : 'Agregar propuesta'}</button>
        <button type="button" className="text-button" onClick={() => setOpen(false)}>Listo</button>
      </Overlay>}
    </fieldset>
    <Segmented label="Rango de precios *" value={draft.priceRange} options={[1, 2, 3, 4, 5].map(n => [n, '$'.repeat(n)])} onChange={priceRange => update({ priceRange })} />
    {allowIncomplete && draft.priceRange !== null && <button type="button" className="text-button" onClick={() => update({ priceRange: null })}>Quitar rango de precios</button>}
    <label className="field">Descripción breve {!allowIncomplete && <span>*</span>}<textarea required={!allowIncomplete} maxLength={400}
      placeholder="Cuéntanos en pocas líneas qué ofrece tu marca, su propuesta, valor o estilo." value={draft.description} onChange={e => update({ description: e.target.value })} />
      <small className="counter">{draft.description.length} / 400</small></label>
  </>;
}
function LocationEditor({ initial, request, onSave, onProposal }: {
  initial?: Location; request?: LocationProposal; onSave: (location: Location) => void; onProposal: (proposal: LocationProposal) => void;
}) {
  const [cityId, setCity] = useState(initial?.cityId ?? (request ? 'other' : ''));
  const [zoneId, setZone] = useState(initial?.zoneId ?? (request?.zone ? 'other' : ''));
  const [city, setCityName] = useState(request?.city ?? '');
  const [zone, setZoneName] = useState(request?.zone ?? '');
  const [address, setAddress] = useState(initial?.address ?? request?.address ?? '');
  const [picker, setPicker] = useState<'city' | 'zone' | null>(null);
  return <div className="edit-box">
    <div className="field">Ciudad <span>*</span><button type="button" className="selector-control" onClick={() => setPicker('city')}>{cityId === 'other' ? 'Otra' : cities[cityId] || 'Selecciona una ciudad'} <Icon type="chevron-down" /></button></div>
    {cityId === 'other' && <label className="field">Otra ciudad<input value={city} onChange={e => setCityName(e.target.value)} maxLength={100} /></label>}
    <div className="field">Barrio o zona<button type="button" className="selector-control" disabled={!cityId} onClick={() => setPicker('zone')}>
      {zoneId === 'other' ? 'Otra' : zones[cityId]?.[zoneId] || 'Selecciona una zona'} <Icon type="chevron-down" /></button></div>
    {zoneId === 'other' && <label className="field">Otro barrio o zona<input value={zone} onChange={e => setZoneName(e.target.value)} maxLength={100} /></label>}
    <label className="field">Dirección comercial (opcional)<input value={address} onChange={e => setAddress(e.target.value)} maxLength={160} /></label>
    <button type="button" className="button outline" disabled={!cityId || (cityId === 'other' && !city.trim()) || (zoneId === 'other' && !zone.trim())} onClick={() => {
      if (cityId === 'other' || zoneId === 'other') onProposal({ city: cityId === 'other' ? city : cities[cityId], zone: zoneId === 'other' ? zone : zones[cityId]?.[zoneId], address });
      else onSave({ cityId, zoneId: zoneId || undefined, address });
    }}>Guardar ubicación</button>
    {picker === 'city' && <Chooser title="Ciudad" options={[...Object.entries(cities), ['other', 'Otra']]}
      onChoose={key => { setCity(key); setZone(''); }} onClose={() => setPicker(null)} />}
    {picker === 'zone' && <Chooser title="Barrio o zona" options={[['', 'Sin zona'], ...Object.entries(zones[cityId] ?? {}), ['other', 'Otra']]}
      onChoose={setZone} onClose={() => setPicker(null)} />}
  </div>;
}
function HoursFields({ value, onChange }: { value: BusinessHours; onChange: (value: BusinessHours) => void }) {
  const weekly = value.weekly ?? {};
  const setDay = (day: typeof days[number], spans: { start: string; end: string }[]) => onChange({ ...value, weekly: { ...weekly, [day]: spans } });
  return <>
    <label className="field">Tipo de horario<select value={value.mode} onChange={e => onChange({ ...value, mode: e.target.value as BusinessHours['mode'] })}>
      {Object.entries(hourModes).map(([key, label]) => <option value={key} key={key}>{label}</option>)}</select></label>
    {(value.mode === 'fixed' || value.mode === 'weekly') && days.map(day => {
      const spans = weekly[day] ?? [];
      return <fieldset key={day}><legend>{day}</legend>{spans.map((span, i) => <div className="hours-row" key={i}>
        <input aria-label={day + ' inicio'} type="time" value={span.start} onChange={e => setDay(day, spans.map((s, n) => n === i ? { ...s, start: e.target.value } : s))} />
        <input aria-label={day + ' fin'} type="time" value={span.end} onChange={e => setDay(day, spans.map((s, n) => n === i ? { ...s, end: e.target.value } : s))} />
        <button type="button" className="text-button" onClick={() => setDay(day, spans.filter((_, n) => n !== i))}>Quitar</button>
      </div>)}{!spans.length && <small>Cerrado</small>}
      {spans.length < 4 && <button type="button" className="text-button" onClick={() => setDay(day, [...spans, { start: '09:00', end: '17:00' }])}>Agregar franja</button>}</fieldset>;
    })}
  </>;
}
function UsefulFields({ info, onChange }: { info: UsefulInfo[]; onChange: (info: UsefulInfo[]) => void }) {
  const [type, setType] = useState('');
  function add() {
    if (!type) return;
    const value = type === 'hours' ? { mode: 'flexible', timezone: 'America/Bogota' } as const :
      type === 'other' ? { label: '', text: '' } : usefulFlags.includes(type) ? true : '';
    onChange([...info, { type, value }]);
    setType('');
  }
  return <details className="edit-box"><summary>Agregar información</summary><div className="useful-list">
    {info.map(entry => {
      const change = (value: UsefulInfo['value']) => onChange(info.map(item => item.type === entry.type ? { ...item, value } : item));
      const { value } = entry;
      return <div className="edit-box" key={entry.type}><strong>{usefulLabels[entry.type]}</strong>
        {typeof value === 'boolean' ? <label className="check-field"><input type="checkbox" checked={value} onChange={e => change(e.target.checked)} /> Aplica a mi marca</label>
          : typeof value === 'string' || Array.isArray(value) ? <label className="field">{usefulLabels[entry.type]}
            <input value={Array.isArray(value) ? value.join(', ') : value} maxLength={240} onChange={e => change(e.target.value)} /></label>
            : 'mode' in value ? <HoursFields value={value} onChange={change} /> : <>
              <label className="field">Título<input value={value.label} maxLength={60} onChange={e => change({ ...value, label: e.target.value })} /></label>
              <label className="field">Información<input value={value.text} maxLength={200} onChange={e => change({ ...value, text: e.target.value })} /></label></>}
        <button type="button" className="text-button" onClick={() => onChange(info.filter(item => item.type !== entry.type))}>Quitar {usefulLabels[entry.type].toLowerCase()}</button>
      </div>;
    })}
    <label className="field">Tipo de información<select value={type} onChange={e => setType(e.target.value)}><option value="">Selecciona una opción</option>
      {Object.entries(usefulLabels).filter(([key]) => !info.some(entry => entry.type === key)).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
    <button type="button" className="button outline" disabled={!type} onClick={add}>Agregar</button>
  </div></details>;
}
export function StoryFields({ draft, update, allowIncomplete = false }: Props & { allowIncomplete?: boolean }) {
  const [edit, setEdit] = useState<{ index: number; proposed: boolean } | null>(null);
  function saveLocation(value: Location | LocationProposal) {
    const locations = [...draft.locations];
    const locationProposals = [...draft.locationProposals];
    if (edit?.proposed) locationProposals.splice(edit.index, 1);
    else if (edit && edit.index < locations.length) locations.splice(edit.index, 1);
    if ('cityId' in value) locations.splice(edit?.proposed ? locations.length : (edit?.index ?? locations.length), 0, value);
    else locationProposals.splice(edit?.proposed ? edit.index : locationProposals.length, 0, value);
    update({ locations, locationProposals }); setEdit(null);
  }
  return <>
    <FormHeading title="Conoce la marca.">Cuéntanos la historia de tu marca y completa la información clave para que te encuentren fácilmente.</FormHeading>
    <label className="field">Historia de la marca<textarea maxLength={1000} placeholder="Cuéntanos cómo nació tu marca, qué te inspira y qué la hace especial"
      value={draft.story} onChange={e => update({ story: e.target.value })} /><small className="counter">{draft.story.length} / 1000</small></label>
    <FormHeading title="¿Cómo te encuentran?">Agrega los detalles que tus clientes deben conocer antes de contactarte.</FormHeading>
    <Segmented label="Modalidad de atención *" options={Object.entries(modalities) as [keyof typeof modalities, string][]} value={draft.modality} onChange={modality => update({ modality })} />
    {allowIncomplete && draft.modality && <button type="button" className="text-button" onClick={() => update({ modality: null })}>Quitar modalidad</button>}
    <div className="locations-list">
      {[...draft.locations.map((loc, index) => ({ label: [cities[loc.cityId], loc.zoneId && zones[loc.cityId]?.[loc.zoneId]].filter(Boolean).join(', '), index, proposed: false })),
        ...draft.locationProposals.map((loc, index) => ({ label: [loc.city, loc.zone].filter(Boolean).join(', ') + ' (propuesta)', index, proposed: true }))].map(item =>
        <div className="media-row" key={String(item.proposed) + item.index}>
          <button type="button" className="text-button" onClick={() => setEdit(item)}>{item.label} <Icon type="chevron-down" /></button>
          <button type="button" className="icon-button" aria-label={'Quitar ' + item.label} onClick={() => {
            update(item.proposed ? { locationProposals: draft.locationProposals.filter((_, i) => i !== item.index) } : { locations: draft.locations.filter((_, i) => i !== item.index) }); setEdit(null);
          }}><Icon type="close" /></button>
        </div>)}
      {edit ? <LocationEditor key={String(edit.proposed) + edit.index} initial={edit.proposed ? undefined : draft.locations[edit.index]}
        request={edit.proposed ? draft.locationProposals[edit.index] : undefined} onSave={saveLocation} onProposal={saveLocation} /> :
        <button type="button" className="selector-control" onClick={() => setEdit({ index: draft.locations.length, proposed: false })}><span><Icon type="plus" /> Agregar ubicación</span></button>}
      {edit && <button type="button" className="text-button" onClick={() => setEdit(null)}>Cerrar ubicación</button>}
    </div>
    <UsefulFields info={draft.usefulInfo} onChange={usefulInfo => update({ usefulInfo })} />
  </>;
}
const contactPlaceholders = { whatsapp: '+57 300 123 4567', instagram: '@tumarca', facebook: 'Tu página de Facebook', website: 'https://tumarca.com' };
export function ContactFields({ draft, update }: Props) {
  const [other, setOther] = useState<Contact[]>(() => draft.contacts.filter(c => c.type === 'other'));
  function change(type: Contact['type'], value: string, id: string, label: string) {
    const contacts = [...draft.contacts.filter(c => c.id !== id), ...(value.trim() ? [{ id, type, label, value }] : [])];
    const primaryContactId = contacts.some(c => c.id === draft.primaryContactId) ? draft.primaryContactId : contacts[0]?.id ?? null;
    update({ contacts, primaryContactId });
  }
  return <>
    <FormHeading title="Contacta con nosotros.">Comparte los canales donde tu comunidad puede escribirte y conocer más de tu marca.</FormHeading>
    <div className="contact-fields">{Object.entries(contactPlaceholders).map(([id, placeholder]) => {
      const type = id as keyof typeof contactPlaceholders;
      const current = draft.contacts.find(c => c.type === type);
      return <label className="field" key={type}>{contactLabels[type]}<input placeholder={placeholder}
        type={type === 'whatsapp' ? 'tel' : 'text'} maxLength={type === 'whatsapp' ? 30 : 2048} value={current?.value ?? ''}
        onChange={e => change(type, e.target.value, current?.id ?? type, contactLabels[type])} /></label>;
    })}
    {other.map(link => <div className="edit-box" key={link.id}>
      <label className="field">Nombre del canal<input maxLength={100} value={link.label} onChange={e => {
        const label = e.target.value; setOther(other.map(item => item.id === link.id ? { ...item, label } : item)); change('other', link.value, link.id, label);
      }} /></label>
      <label className="field">Enlace<input type="url" maxLength={2048} value={link.value} onChange={e => {
        const value = e.target.value; setOther(other.map(item => item.id === link.id ? { ...item, value } : item)); change('other', value, link.id, link.label);
      }} /></label>
      <button type="button" className="text-button" onClick={() => { setOther(other.filter(item => item.id !== link.id)); change('other', '', link.id, ''); }}>Quitar canal</button>
    </div>)}</div>
    {other.length < 6 && <button type="button" className="text-button" onClick={() => setOther([...other, { id: crypto.randomUUID(), type: 'other', label: '', value: '' }])}><Icon type="plus" /> Agregar otro enlace</button>}
    <FormHeading title="Canal principal">Elige el canal por el que prefieres recibir los mensajes.</FormHeading>
    <label className="field">Canal principal<select value={draft.primaryContactId ?? ''} onChange={e => update({ primaryContactId: e.target.value || null })}>
      <option value="">Selecciona un canal</option>{draft.contacts.map(c => <option value={c.id} key={c.id}>{c.label || 'Otro canal'}</option>)}</select></label>
  </>;
}
