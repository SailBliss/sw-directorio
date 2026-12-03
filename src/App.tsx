import { useEffect, useState } from 'react';
import { Route, Routes, useLocation, useNavigationType } from 'react-router-dom';
import type { Brand } from '../shared/model';
import { listBrands } from './api';
import { Application } from './Application';
import { Completion } from './Completion';
import { Confirmation } from './FormLayout';
import { BrandPage } from './BrandProfile';
import { Directory } from './Directory';
import { Home, LegalPage, NotFound, PlansPage } from './PublicPages';

export function App() {
  const [brands, setBrands] = useState<Brand[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const location = useLocation();
  const navigation = useNavigationType();
  useEffect(() => {
    let active = true;
    const read = () => listBrands().then(data => {
      if (active) { setBrands(data); setError(''); }
    }).catch(err => { if (active) setError(err.message); }).finally(() => { if (active) setLoading(false); });
    void read();
    const timer = window.setInterval(read, 8 * 60_000);
    return () => { active = false; window.clearInterval(timer); };
  }, [reload]);
  useEffect(() => {
    if (location.pathname !== '/directorio' && !(location.hash && navigation !== 'POP')) window.scrollTo(0, 0);
  }, [location.pathname, location.hash, navigation]);
  const catalog = { brands, loading, error, retry: () => { setLoading(true); setError(''); setReload(n => n + 1); } };
  return <Routes>
    <Route path="/" element={<Home catalog={catalog} />} />
    <Route path="/directorio" element={<Directory catalog={catalog} />} />
    <Route path="/directorio/:slug" element={<BrandPage catalog={catalog} />} />
    <Route path="/planes" element={<PlansPage catalog={catalog} />} />
    <Route path="/postular" element={<Application />} />
    <Route path="/postular/confirmacion" element={<Confirmation kind="application" />} />
    <Route path="/completar" element={<Completion />} />
    <Route path="/completar/confirmacion" element={<Confirmation kind="completion" />} />
    <Route path="/privacidad" element={<LegalPage privacy />} />
    <Route path="/terminos" element={<LegalPage />} />
    <Route path="*" element={<NotFound brands={brands} />} />
  </Routes>;
}
