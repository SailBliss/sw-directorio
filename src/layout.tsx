import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { Brand, Category } from '../supabase/functions/_shared/model';
import { coverOf } from '../supabase/functions/_shared/model';
import { listBrands } from './api';
import { links } from './editorial';
import logo from './assets/logo.svg';
import logoFooter from './assets/logo-footer.svg';
import menuIcon from './assets/menu.svg';
import search from './assets/search.svg';
import close from './assets/close.svg';
import instagram from './assets/instagram.svg';
import facebook from './assets/facebook.svg';
import whatsapp from './assets/whatsapp.svg';
import external from './assets/external.svg';
import forward from './assets/forward.svg';
import filter from './assets/filter.svg';
import chevron from './assets/chevron.svg';
import location from './assets/location.svg';

export function Logo({ inverse = false, large = false }: { inverse?: boolean; large?: boolean }) {
  return <Link to="/" aria-label="DirectorioSW · Inicio" className="logo"><img className={inverse && !large ? 'inverse-icon' : ''} src={large ? logoFooter : logo} alt="" /></Link>;
}
export function Icon({ type }: { type: 'menu' | 'search' | 'close' | 'external' | 'forward' | 'filter' | 'chevron' | 'location' }) {
  const files = { menu: menuIcon, search, close, external, forward, filter, chevron, location };
  return <img className="icon" src={files[type]} alt="" />;
}
export function Overlay({ title, sheet, onClose, header, children }: {
  title: string; sheet?: boolean; onClose: () => void; header?: ReactNode; children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const el = dialog.current!;
    const opener = document.activeElement;
    const previous = document.body.style.overflow;
    el.showModal();
    document.body.style.overflow = 'hidden';
    return () => {
      el.close();
      document.body.style.overflow = previous;
      if (opener instanceof HTMLElement) requestAnimationFrame(() => {
        if (opener.isConnected && !el.open) opener.focus({ preventScroll: true });
      });
    };
  }, []);
  return <dialog ref={dialog} className={sheet ? 'overlay sheet' : 'overlay fullscreen'} aria-label={title}
    onCancel={event => { event.preventDefault(); onClose(); }} onClick={event => {
      if (event.target !== event.currentTarget || !sheet) return;
      const rect = event.currentTarget.getBoundingClientRect();
      if (event.clientY < rect.top || event.clientX < rect.left || event.clientX > rect.right) onClose();
    }}>
    <div className="overlay-inner">
      {header ?? <div className="overlay-title"><h2>{title}</h2><button type="button" className="icon-button" aria-label="Cerrar" onClick={onClose}><Icon type="close" /></button></div>}
      {children}
    </div>
  </dialog>;
}
function SocialLinks() {
  const social = [[links.instagram, instagram, 'Instagram'], [links.facebook, facebook, 'Facebook'], [links.whatsapp, whatsapp, 'WhatsApp']];
  return <div className="socials">{social.filter(([href]) => href).map(([href, icon, label]) =>
    <a key={label} href={href} aria-label={label} rel="noreferrer" target="_blank"><img src={icon} alt="" /></a>)}</div>;
}
export function Header({ inverse = false, brands, onSearch, searching, back }: {
  inverse?: boolean; brands?: Brand[]; onSearch?: () => void; searching?: boolean; back?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const dismiss = () => setOpen(false);
  async function surprise() {
    dismiss();
    try { navigate(surprisePath(brands ?? await listBrands())); }
    catch { navigate('/directorio'); }
  }
  return <header className={inverse ? 'header inverse' : 'header'}>
    <div className="header-inner">
      {back ? <button className="icon-button" onClick={back} aria-label="Volver">‹</button>
        : <button className="icon-button" onClick={event => { event.currentTarget.focus(); setOpen(true); }} aria-label="Abrir menú"><Icon type="menu" /></button>}
      <Logo inverse={inverse} />
      {back ? <button className="icon-button" onClick={event => { event.currentTarget.focus(); setOpen(true); }} aria-label="Abrir menú"><Icon type="menu" /></button>
        : <button className="icon-button" onClick={onSearch ?? (() => navigate('/directorio?buscar=1'))} aria-label={searching ? 'Cerrar búsqueda' : 'Abrir búsqueda'}><Icon type={searching ? 'close' : 'search'} /></button>}
    </div>
    {open && <Overlay title="Menú" onClose={dismiss} header={<div className="menu-head"><button className="icon-button" onClick={dismiss} aria-label="Cerrar menú"><Icon type="close" /></button><Logo inverse /></div>}>
      <nav className="menu-links" aria-label="Principal">
        <Link to="/" onClick={dismiss}>Inicio <Icon type="external" /></Link>
        <Link to="/directorio" onClick={dismiss}>El directorio <Icon type="external" /></Link>
        <Link to="/directorio#categorias" onClick={dismiss}>Explora por categoría <Icon type="external" /></Link>
        {links.community && <a href={links.community} target="_blank" rel="noreferrer">Sobre nosotras <Icon type="external" /></a>}
      </nav>
      <button className="button light menu-random" onClick={() => void surprise()}>Déjate sorprender ⤨</button>
      <div className="menu-business"><small>PARA EMPRENDEDORAS</small><Link to="/planes" onClick={dismiss}>Haz parte de SW <Icon type="external" /></Link>
        {links.whatsapp && <a href={links.whatsapp} rel="noreferrer" target="_blank">Contáctanos <Icon type="external" /></a>}</div>
      <SocialLinks /><p>Descubrir y conectar,<br />juntas.</p><small>© {new Date().getFullYear()} SW Society</small>
    </Overlay>}
  </header>;
}
export function surprisePath(brands: Brand[]) {
  if (!brands.length) return '/directorio';
  return '/directorio/' + brands[Math.floor(Math.random() * brands.length)].slug;
}
export function Footer() {
  return <footer className="footer inverse"><div className="container">
    <div className="footer-mark"><Logo large /><p>Descubrir. Conectar.<br />Crecer juntas.</p><SocialLinks /></div>
    <div className="footer-links"><nav aria-label="Explora"><strong>Explora</strong><Link to="/">Inicio</Link>
      <Link to="/directorio">Directorio</Link><Link to="/directorio#categorias">Categorías</Link>
      {links.community && <a href={links.community} rel="noreferrer" target="_blank">Nuestra Comunidad</a>}</nav>
      <nav aria-label="Para emprendedoras"><strong>Para emprendedoras</strong><Link to="/planes">Conoce los planes</Link><Link to="/postular">Postula tu marca</Link></nav></div>
    <div className="footer-action"><p><strong>¿Tienes una marca?</strong><br />Haz parte de SW.</p><Link className="button light" to="/planes">Únete a SW</Link></div>
    <div className="footer-legal"><Link to="/privacidad">Privacidad</Link><Link to="/terminos">Términos y condiciones</Link><br />© {new Date().getFullYear()} SW Society</div>
  </div></footer>;
}
export function BusinessCTA({ planComparison = false }: { planComparison?: boolean }) {
  return <section className="container business-cta"><h2>Tu marca también<br />merece ser<br /><em>descubierta.</em></h2>
    <p>Conecta con personas que buscan lo que tú haces.<br />Haz parte de una comunidad que cree en el talento local.</p>
    {planComparison ? <><a className="button compact" href="#planes">Elegir mi plan ↑</a>
      {links.whatsapp && <a className="text-button plan-contact" href={links.whatsapp} target="_blank" rel="noreferrer">¿Tienes dudas? Hablemos.</a>}</>
      : <Link className="button compact" to="/planes">Quiero hacer parte de SW →</Link>}</section>;
}
export function Search({ initial = '', onSubmit, autoFocus }: { initial?: string; onSubmit: (value: string) => void; autoFocus?: boolean }) {
  const [value, setValue] = useState(initial);
  useEffect(() => setValue(initial), [initial]);
  function submit(event: FormEvent) { event.preventDefault(); onSubmit(value.trim()); }
  return <form role="search" className="search" onSubmit={submit}>
    <input type="search" aria-label="Buscar marcas" placeholder="¿Qué estás buscando?" maxLength={150} value={value} onChange={e => setValue(e.target.value)} autoFocus={autoFocus} />
    <button aria-label="Buscar"><Icon type="search" /></button>
  </form>;
}
export function CategoryStrip({ categories, active = [], onToggle }: { categories: Category[]; active?: string[]; onToggle?: (id: string) => void }) {
  return <nav className="category-strip" aria-label="Categorías" id="categorias">{categories.map(category =>
    onToggle ? <button key={category.id} aria-pressed={active.includes(category.id)} onClick={() => onToggle(category.id)}>{category.label}</button>
      : <Link key={category.id} to={'/directorio?categoria=' + encodeURIComponent(category.id)}>{category.label}</Link>)}</nav>;
}
export function BrandCard({ brand }: { brand: Brand }) {
  const cover = coverOf(brand);
  const source = (cover && brand.media[cover]) || (brand.logoPath && brand.media[brand.logoPath]);
  const flags = brand.usefulInfo.filter(info => ['delivery', 'home_service'].includes(info.type) && info.value === true);
  return <article className="brand-card"><Link to={'/directorio/' + brand.slug}>
    <div className="card-photo">{source && <img src={source} alt="" loading="lazy" />}</div>
    <div className="card-body"><div className="eyebrow">{[...brand.categories.map(c => c.label), brand.priceRange && '$'.repeat(brand.priceRange)].filter(Boolean).join(' • ')}</div>
      <h3>{brand.name}</h3><p>{brand.description}</p>
      <div className="card-bottom"><small>{flags.length > 0 && <Icon type="location" />}{flags.map(flag => flag.type === 'delivery' ? 'Domicilios' : 'Atención a domicilio').join(' · ')}</small><Icon type="external" /></div>
    </div>
  </Link></article>;
}
export function DataNotice({ loading, error, retry }: { loading?: boolean; error?: string; retry?: () => void }) {
  if (loading) return <p className="data-notice" role="status">Cargando marcas…</p>;
  if (error) return <div className="data-notice" role="alert"><p>{error}</p>{retry && <button className="button outline compact" onClick={retry}>Reintentar</button>}</div>;
  return null;
}
