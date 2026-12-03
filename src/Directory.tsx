import { useEffect, useState } from 'react';
import { useLocation, useNavigationType, useSearchParams } from 'react-router-dom';
import { cities, zones } from '../supabase/functions/_shared/catalog';
import { filterBrands, getFilters, groups, orders, setFilters, sortBrands } from '../shared/directory';
import type { Filters, Group } from '../shared/directory';
import { categoriesOf } from '../supabase/functions/_shared/model';
import type { Brand } from '../supabase/functions/_shared/model';
import { BrandCard, BusinessCTA, CategoryStrip, DataNotice, Footer, Header, Icon, Overlay, Search } from './layout';

export type Catalog = { brands: Brand[]; loading: boolean; error: string; retry: () => void };
function discoverSeed() {
  const stored = sessionStorage.getItem('sw-discover');
  if (stored) return Number(stored);
  const seed = crypto.getRandomValues(new Uint32Array(1))[0];
  sessionStorage.setItem('sw-discover', String(seed));
  return seed;
}
const toggled = (values: string[], value: string) => values.includes(value) ? values.filter(v => v !== value) : [...values, value];
export function Directory({ catalog }: { catalog: Catalog }) {
  const [params, update] = useSearchParams();
  const location = useLocation();
  const navigation = useNavigationType();
  const [seed] = useState(discoverSeed);
  const [overlay, setOverlay] = useState<'filters' | 'order' | null>(null);
  const [draft, setDraft] = useState<Filters>(() => getFilters(params));
  const q = params.get('q') ?? '';
  const searching = params.get('buscar') === '1' || Boolean(q && params.get('buscar') !== '0');
  const order = params.get('orden') ?? 'discover';
  const active = getFilters(params);
  const categories = categoriesOf(catalog.brands);
  const options: Record<Group, { id: string; label: string }[]> = {
    categoria: categories,
    ciudad: Object.entries(cities).filter(([id]) => catalog.brands.some(b => b.locations.some(l => l.cityId === id))).map(([id, label]) => ({ id, label })),
    zona: Object.entries(zones).flatMap(([city, entries]) => Object.entries(entries)
      .filter(([zone]) => catalog.brands.some(b => b.locations.some(l => l.cityId === city && l.zoneId === zone)))
      .map(([zone, label]) => ({ id: city + '.' + zone, label }))),
    modalidad: [{ id: 'physical', label: 'Lugar físico' }, { id: 'virtual', label: 'Online' }, { id: 'home_service', label: 'Atención a domicilio' }, { id: 'delivery', label: 'Domicilios' }],
  };
  const selected = groups.flatMap(group => active[group].map(id => ({ group, id, label: options[group].find(x => x.id === id)?.label ?? id })));
  const results = sortBrands(filterBrands(catalog.brands, q, active), order, seed);
  const storageKey = 'sw-directory-scroll:' + location.search;
  useEffect(() => {
    if (catalog.loading) return;
    if (location.hash === '#categorias') document.getElementById('categorias')?.scrollIntoView();
    else window.scrollTo(0, navigation === 'POP' ? Number(sessionStorage.getItem(storageKey) ?? 0) : 0);
    const save = () => sessionStorage.setItem(storageKey, String(window.scrollY));
    window.addEventListener('scroll', save, { passive: true });
    return () => window.removeEventListener('scroll', save);
  }, [catalog.loading, location.hash, navigation, storageKey]);
  function change(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value); else next.delete(key);
    update(next);
  }
  function toggle(group: Group, id: string) { update(setFilters(params, { ...active, [group]: toggled(active[group], id) })); }
  const reset = () => update(setFilters(params, getFilters(new URLSearchParams())));
  const close = () => setOverlay(null);
  return <>
    <Header brands={catalog.brands} searching={searching} onSearch={() => change('buscar', searching ? (q ? '0' : '') : '1')} />
    {searching && <div className="container directory-search"><Search initial={q} onSubmit={value => change('q', value)} autoFocus={params.get('buscar') === '1'} /></div>}
    <CategoryStrip categories={categories} active={active.categoria} onToggle={id => toggle('categoria', id)} />
    <main className="container directory">
      {q && <h1>{q}</h1>}
      <div className="directory-tools"><button onClick={event => { event.currentTarget.focus(); setDraft(active); setOverlay('filters'); }}><Icon type="filter" /> {selected.length ? 'Filtros (' + selected.length + ')' : 'Filtrar'}</button>
        <button onClick={event => { event.currentTarget.focus(); setOverlay('order'); }}>Ordenar por <span className="down-chevron"><Icon type="chevron" /></span></button></div>
      {selected.length > 0 && <div className="chips">{selected.map(({ group, id, label }) =>
        <button key={group + id} aria-label={'Quitar ' + label} onClick={() => toggle(group, id)}>{label} <span aria-hidden="true">×</span></button>)}</div>}
      <DataNotice {...catalog} />
      {!catalog.loading && !catalog.error && (results.length ? <div className="cards">{results.map(brand => <BrandCard brand={brand} key={brand.slug} />)}</div> :
        <section className="empty-list">
          <span className="empty-icon" aria-hidden="true">×</span>
          <h2>{catalog.brands.length ? 'Esta vez no encontramos lo que buscabas.' : 'Todavía no hay marcas publicadas.'}</h2>
          <p>{selected.length ? 'Prueba con otras palabras o elimina algunos filtros.' : catalog.brands.length ? 'Prueba con otras palabras o explora nuestras categorías.' : 'Vuelve pronto para descubrir nuevos proyectos.'}</p>
          {selected.length > 0 && <button className="button" onClick={reset}>Eliminar filtros</button>}
          {(q || selected.length > 0) && <button className={selected.length ? 'text-button' : 'button'} onClick={() => update(new URLSearchParams())}>Ver todas las marcas</button>}
        </section>)}
    </main>
    <BusinessCTA /><Footer />
    {overlay === 'filters' && <Overlay title="Filtros" onClose={close} header={<div className="filter-head">
      <button className="icon-button" onClick={close} aria-label="Cerrar filtros"><Icon type="close" /></button><h2>Filtros</h2>
      <button className="text-button" onClick={() => setDraft(getFilters(new URLSearchParams()))}>Limpiar</button></div>}>
      <div className="filter-content">
        {([{ title: 'Categorías', keys: ['categoria'] }, { title: 'Ubicación', keys: ['ciudad', 'zona'] },
          { title: 'Modalidad', keys: ['modalidad'] }] as { title: string; keys: Group[] }[]).map(({ title, keys }) =>
          <details open key={title}><summary>{title}</summary>{keys.flatMap(group => options[group]
            .filter(option => group !== 'zona' || !draft.ciudad.length || draft.ciudad.includes(option.id.split('.')[0]) || draft.zona.includes(option.id))
            .map(option => <label key={group + option.id}><input type="checkbox" checked={draft[group].includes(option.id)}
              onChange={() => setDraft(current => ({ ...current, [group]: toggled(current[group], option.id) }))} />{option.label}</label>))}</details>)}
      </div>
      <div className="filter-action"><p>{groups.reduce((n, key) => n + draft[key].length, 0)} filtros seleccionados</p>
        <button className="button light" onClick={() => { update(setFilters(params, draft)); close(); }}>Ver {filterBrands(catalog.brands, q, draft).length} marcas</button></div>
    </Overlay>}
    {overlay === 'order' && <Overlay title="Ordenar por" sheet onClose={close}>
      <div className="order-options">{Object.entries(orders).map(([id, label]) => <button key={id} aria-pressed={id === order}
        onClick={() => { change('orden', id === 'discover' ? '' : id); close(); }}>{label}<span aria-hidden="true">{order === id ? '⦿' : '○'}</span></button>)}</div>
    </Overlay>}
  </>;
}
