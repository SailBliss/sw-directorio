import { useEffect, useState } from 'react';
import { Icon } from './Icon';
import { useParams } from 'react-router-dom';
import { cities, hourModes, usefulLabels, zones } from '../supabase/functions/_shared/catalog';
import { contactHref, days } from '../supabase/functions/_shared/model';
import type { Brand, BrandContent, UsefulInfo } from '../supabase/functions/_shared/model';
import { ApiError, getBrand } from './api';
import type { Catalog } from './Directory';
import { DataNotice, Footer, Header } from './layout';
import { NotFound } from './PublicPages';

function UsefulValue({ info }: { info: UsefulInfo }) {
  const { value } = info;
  if (typeof value === 'boolean') return value ? usefulLabels[info.type] : null;
  if (typeof value === 'string' || Array.isArray(value)) return <>{usefulLabels[info.type]} · {Array.isArray(value) ? value.join(', ') : value}</>;
  if ('text' in value) return <>{value.label} · {value.text}</>;
  return <>{hourModes[value.mode]}{value.weekly && <ul>{days.filter(day => value.weekly?.[day]).map(day =>
    <li key={day}>{day} · {value.weekly![day]!.map(span => span.start + '–' + span.end).join(', ') || 'Cerrado'}</li>)}</ul>}</>;
}

export function BrandProfileContent({ brand, media, video, preview = false }: {
  brand: BrandContent; media: Record<string, string>; video?: string | null; preview?: boolean;
}) {
  const [current, setCurrent] = useState(0);
  const [embed, setEmbed] = useState(false);
  const gallery = [...brand.gallery].sort((a, b) => Number(b.id === brand.coverImageId) - Number(a.id === brand.coverImageId));
  const image = gallery[current];
  const source = (image && media[image.path]) || (brand.logoPath && media[brand.logoPath]);
  return <article className={'brand-profile' + (preview ? ' profile-preview' : '')}>
    <div className="profile-intro">
      <small>conoce a</small><h1>{brand.name}</h1>
      <p>{[...brand.categories.map(c => c.label), brand.priceRange && '$'.repeat(brand.priceRange)].filter(Boolean).join(' • ')}</p>
    </div>
    {source && <div className="profile-gallery">
      <img src={source} alt={image ? brand.name + ' · Foto ' + (current + 1) : 'Logo de ' + brand.name} />
      {gallery.length > 1 && <>
        <button type="button" aria-label="Foto anterior" onClick={() => setCurrent((current + gallery.length - 1) % gallery.length)}><Icon type="chevron-left" size={24} /></button>
        <button type="button" aria-label="Foto siguiente" onClick={() => setCurrent((current + 1) % gallery.length)}><Icon type="chevron-right" size={24} /></button>
        <span aria-live="polite">{current + 1}/{gallery.length}</span>
      </>}
    </div>}
    {brand.description && <p className="profile-description">{brand.description}</p>}
    {brand.offerings.length > 0 && <section className="profile-section"><h2>Descubre lo que hacemos</h2>
      <div className="offerings">{brand.offerings.map((offering, i) => <figure key={i}>
        {media[offering.imagePath] && <img src={media[offering.imagePath]} alt="" loading="lazy" />}
        <figcaption>{offering.name}{offering.description && <p>{offering.description}</p>}</figcaption>
      </figure>)}</div></section>}
    {video && !preview && <section className="profile-section"><h2>Conoce la marca en video</h2>
      {embed ? <iframe src={video + 'embed/'} title={'Video de ' + brand.name} loading="lazy" sandbox="allow-scripts allow-same-origin allow-popups" referrerPolicy="no-referrer" />
        : <button className="button outline" onClick={() => setEmbed(true)}>Ver video</button>}
      <a href={video} target="_blank" rel="noreferrer">Ver en Instagram <Icon type="arrow-up-right" /></a>
    </section>}
    {brand.story && <section className="profile-section"><h2>Conoce {brand.name}</h2><p>{brand.story}</p></section>}
    {(brand.locations.length > 0 || brand.usefulInfo.some(info => info.value) || brand.modality) &&
      <section className="profile-section"><h2>Información útil</h2>
        {brand.modality && <p>{({ physical: 'Atención presencial', virtual: 'Atención virtual', both: 'Atención presencial y virtual' })[brand.modality]}</p>}
        {brand.locations.map((loc, i) => <p key={i}><Icon type="map-pin" /> {[cities[loc.cityId], loc.zoneId && zones[loc.cityId]?.[loc.zoneId], loc.address].filter(Boolean).join(', ')}</p>)}
        {brand.usefulInfo.filter(info => info.value).map(info => <div key={info.type}><UsefulValue info={info} /></div>)}
      </section>}
    {brand.contacts.length > 0 && <section className="profile-section profile-contacts"><h2>Contacta con nosotros.</h2>
      {brand.contacts.map(contact => preview ? <p key={contact.id}>{contact.label} · {contact.value}</p> :
        <a key={contact.id} href={contactHref(contact)} target="_blank" rel="noreferrer">{contact.label}<Icon type="arrow-up-right" /></a>)}
    </section>}
  </article>;
}
function ContactBar({ brand }: { brand: Brand }) {
  const main = brand.contacts.find(c => c.id === brand.primaryContactId);
  const ig = brand.contacts.find(c => c.type === 'instagram' && c.id !== main?.id);
  const [message, setMessage] = useState('');
  async function share() {
    try {
      if (navigator.share) await navigator.share({ title: brand.name, url: window.location.href });
      else { await navigator.clipboard.writeText(window.location.href); setMessage('Enlace copiado.'); }
    } catch (error) { if (!(error instanceof DOMException && error.name === 'AbortError')) setMessage('No se pudo compartir.'); }
  }
  if (!main) return null;
  return <div className="contact-fixed"><div className="container">
    <button className="button outline" onClick={share} aria-label="Compartir"><Icon type="share" size={24} /></button>
    {ig && <a className="button outline" href={contactHref(ig)} target="_blank" rel="noreferrer" aria-label="Instagram"><Icon type="instagram" size={24} /></a>}
    <a className="button" href={contactHref(main)} target="_blank" rel="noreferrer">Contactar marca</a>
    <span className="sr-only" aria-live="polite">{message}</span>
  </div></div>;
}
export function BrandPage({ catalog }: { catalog: Catalog }) {
  const { slug = '' } = useParams();
  const [state, setState] = useState<{ slug: string; brand?: Brand; error?: string; missing?: boolean }>();
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    const read = () => getBrand(slug).then(brand => { if (active) setState({ slug, brand }); }).catch(error => {
      if (active) setState({ slug, missing: error instanceof ApiError && error.status === 404, error: error.message });
    });
    void read();
    const timer = window.setInterval(read, 8 * 60_000);
    return () => { active = false; window.clearInterval(timer); };
  }, [slug, retry]);
  const visible = state?.slug === slug ? state : undefined;
  if (visible?.missing) return <NotFound brands={catalog.brands} />;
  return <div className={visible?.brand ? 'with-contact-bar' : ''}><Header brands={catalog.brands} />
    <main className="container profile-page">
      {visible?.brand ? <BrandProfileContent key={slug} brand={visible.brand} media={visible.brand.media} video={visible.brand.videoUrl} />
        : <DataNotice loading={!visible} error={visible?.error} retry={() => { setState(undefined); setRetry(n => n + 1); }} />}
    </main>
    <Footer />
    {visible?.brand && <ContactBar brand={visible.brand} />}
  </div>;
}
