import { webUrl } from '../supabase/functions/_shared/model';

export const editorial: { featured: string; december: string[]; planExample: string } = {
  featured: '', december: [], planExample: '',
};
export const intentions = [
  ['Quiero sorprender a alguien', 'regalos'],
  ['Necesito ayuda de un profesional', 'servicios profesionales'],
  ['Quiero renovar mi espacio', 'hogar'],
  ['Quiero consentirme', 'bienestar'],
  ['Estoy organizando un evento', 'eventos'],
];
export const links = {
  community: webUrl(import.meta.env.VITE_SW_COMMUNITY_URL || ''),
  instagram: webUrl(import.meta.env.VITE_SW_INSTAGRAM_URL || ''),
  facebook: webUrl(import.meta.env.VITE_SW_FACEBOOK_URL || ''),
  whatsapp: webUrl(import.meta.env.VITE_SW_CONTACT_URL || ''),
  privacy: webUrl(import.meta.env.VITE_SW_PRIVACY_URL || ''),
  terms: webUrl(import.meta.env.VITE_SW_TERMS_URL || ''),
};
