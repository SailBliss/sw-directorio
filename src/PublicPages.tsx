import { PrivacyPolicy } from './PrivacyPolicy';
import { useEffect, useState } from 'react';
import { Icon } from './Icon';
import { Link, useNavigate } from 'react-router-dom';
import { categoriesOf, coverOf, emptyContent } from '../supabase/functions/_shared/model';
import type { Brand } from '../supabase/functions/_shared/model';
import { BrandProfileContent } from './BrandProfile';
import type { Catalog } from './Directory';
import { getBrand } from './api';
import { editorial, intentions, links } from './editorial';
import { BrandCard, BusinessCTA, CategoryStrip, DataNotice, Footer, Header, Search, surprisePath } from './layout';
import { MemberChoice, PlanSelector } from './PlanSelector';

export function Home({ catalog }: { catalog: Catalog }) {
  const navigate = useNavigate();
  const featured = catalog.brands.find(b => b.slug === editorial.featured);
  const december = editorial.december.flatMap(slug => catalog.brands.filter(b => b.slug === slug));
  const cover = featured && coverOf(featured);
  return <>
    <div className="inverse"><Header inverse brands={catalog.brands} />
      <section className="home-hero"><h1>Hay mucho<br />por descubrir<br />cerca de ti.</h1>
        <div className="container"><Search onSubmit={value => navigate('/directorio?' + new URLSearchParams(value ? { q: value } : {}))} /></div>
        <CategoryStrip categories={categoriesOf(catalog.brands)} />
      </section>
    </div>
    <main>
      {featured && <section className="container featured"><h2>Destacada de la semana</h2>
        {cover && featured.media[cover] && <img src={featured.media[cover]} alt="" />}
        <p className="eyebrow">{featured.categories.map(c => c.label).join(' • ')}</p><h3>{featured.name}</h3><p>{featured.description}</p>
        <Link to={'/directorio/' + featured.slug}>Conoce {featured.name} <Icon type="arrow-up-right" /></Link></section>}
      <section className="intentions"><div className="container"><h2>¿Qué tienes en mente?</h2>
        {intentions.map(([label, query]) => <Link key={query} to={'/directorio?' + new URLSearchParams({ q: query })}>{label}<Icon type="arrow-up-right" /></Link>)}
      </div></section>
      <section className="container projects"><div className="section-row"><h2>Proyectos por descubrir.</h2><Link to="/directorio">Ver todas <Icon type="arrow-right" /></Link></div>
        <DataNotice {...catalog} />
        {!catalog.loading && !catalog.error && (catalog.brands.length ? <div>{catalog.brands.slice(0, 4).map(brand => <BrandCard key={brand.slug} brand={brand} />)}</div>
          : <p>Todavía no hay marcas publicadas.</p>)}
        <Link className="button outline compact" to="/directorio">Explorar el directorio <Icon type="arrow-right" /></Link>
      </section>
      <section className="inverse surprise"><div className="container"><h2>Déjate sorprender</h2>
        <p>No todo lo bueno se encuentra buscándolo.<br />Descubre una marca que todavía no conoces.</p>
        <button className="button light" onClick={() => navigate(surprisePath(catalog.brands))}><Icon type="shuffle" /> Explorar el directorio <Icon type="arrow-right" /></button>
      </div></section>
      {december.length > 0 && <section className="container projects"><p className="eyebrow">La edición de diciembre</p><h2>Regala bonito. Regala local.</h2>
        <div className="december-gallery">{december.slice(0, 3).map(brand => {
          const path = coverOf(brand);
          return path && brand.media[path] ? <Link key={brand.slug} to={'/directorio/' + brand.slug}>
            <img src={brand.media[path]} alt={brand.name} loading="lazy" /></Link> : null;
        })}</div>
        <p>Una selección de pequeños grandes detalles para estas fiestas.</p>
        <Link to="/directorio">Descubre el directorio <Icon type="arrow-right" /></Link></section>}
      <BusinessCTA />
    </main><Footer />
  </>;
}

const faq = [
  ['¿Necesito tener una página web?', 'Puedes compartir el enlace de tu marca en redes o tu sitio web.'],
  ['¿Puedo participar si ofrezco servicios?', 'Sí. SW está pensado para negocios, servicios y profesionales.'],
  ['¿Cuándo debo pagar?', 'El pago se realiza después de que SW apruebe tu postulación.'],
  ['¿Tengo que pertenecer al grupo de Facebook?', 'Puedes postularte como externa. Las miembros verificadas tienen una tarifa especial.'],
];
export function PlansPage({ catalog }: { catalog: Catalog }) {
  const [member, setMember] = useState(false);
  const [example, setExample] = useState<Brand>();
  useEffect(() => {
    if (!editorial.planExample) return;
    let active = true;
    getBrand(editorial.planExample).then(brand => { if (active) setExample(brand); }, () => {});
    return () => { active = false; };
  }, []);
  return <>
    <div className="inverse plan-header"><Header inverse brands={catalog.brands} />
      <div className="container"><p className="eyebrow">Haz parte de SW</p><h1>Haces cosas increíbles.<br />Que más personas<br />las descubran.</h1>
        <p>Un espacio para dar visibilidad a tu negocio y conectar con personas que quieren descubrir y apoyar marcas locales.</p>
        <a className="button light" href="#planes">Conoce nuestros planes <Icon type="arrow-down" /></a></div>
    </div>
    <main>
      <section className="container plan-intro"><h2><strong>Tu marca.</strong> <em>Más oportunidades.</em></h2>
        <div>{([['Sé descubierta', 'Tu propio perfil en el directorio.', 'search'], ['Llega a más personas', 'Visibilidad en nuestra comunidad.', 'users'],
          ['Muestra lo que haces', 'Difusión en nuestros canales.', 'megaphone'], ['Conecta directamente', 'Sin intermediarios entre ti y el cliente.', 'chat-circle']] as const).map(([title, detail, icon]) =>
          <article key={title}><Icon type={icon} size={24} /><h3>{title}</h3><p>{detail}</p></article>)}</div>
      </section>
      <section id="planes" className="plan-selection"><div className="container"><h2>Elige tu plan.</h2><p>Dale visibilidad a tu negocio.</p>
        <MemberChoice member={member} onChange={setMember} /><PlanSelector member={member} />
        <p className="plan-note"><Icon type="circle-info" /> Postularte es gratis. Pagas una vez aprobada.</p></div></section>
      <section className="container plan-intro"><h2>Así te descubrirán.</h2><p>Tu negocio tendrá su propio espacio dentro de SW.</p>
        <div className="plan-example">{example ? <><BrandCard brand={example} /><BrandProfileContent brand={example} media={example.media} preview />
          <Link to={'/directorio/' + example.slug}>Explorar un perfil de ejemplo <Icon type="arrow-up-right" /></Link></> :
          <><p className="eyebrow">Ejemplo de presentación</p><BrandProfileContent brand={{ ...emptyContent, name: 'El nombre de tu marca', description: 'Aquí aparecerá la descripción de tu negocio.', priceRange: 2 }} media={{}} preview /></>}</div>
      </section>
      <section className="container plan-steps"><h2>Tres pasos para empezar.</h2>
        <ol>{[['Postúlate', 'Danos a conocer tu negocio.'], ['Recibe nuestra aprobación', 'Te contactaremos para continuar.'],
          ['Activa tu plan', 'Preparamos tu perfil y empezamos.']].map(([title, description], i) =>
          <li key={title}><span aria-hidden="true">0{i + 1}</span><p><strong>{title}</strong><br />{description}</p></li>)}</ol></section>
      <section className="container faq"><h2>Lo que quizás te preguntas.</h2>
        {faq.map(([question, answer]) => <details key={question}><summary>{question}</summary><p>{answer}</p></details>)}</section>
      <div className="plan-selection"><BusinessCTA planComparison /></div>
    </main><Footer />
  </>;
}
export function NotFound({ brands = [] }: { brands?: Brand[] }) {
  return <><Header brands={brands} /><main className="container missing">
    <strong>404</strong><h1>No todo está por descubrir.</h1><p>La página que buscas no está disponible,<br />pero todavía hay mucho por explorar.</p>
    <Link className="button" to="/directorio">Explorar directorio</Link>
    <Link className="text-button" to="/">Volver al inicio</Link>
  </main></>;
}
export function LegalPage({ privacy }: { privacy?: boolean }) {
  const title = privacy ? 'Privacidad' : 'Términos y condiciones';
  const url = privacy ? links.privacy : links.terms;
  return <><Header /><main className="container legal-page"><h1>{title}</h1>
    {privacy ? <PrivacyPolicy /> : url ? <a className="button outline" href={url} rel="noreferrer" target="_blank">Consultar documento oficial</a>
      : <p>SW aún no ha publicado este documento.</p>}</main><Footer /></>;
}
