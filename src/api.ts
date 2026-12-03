import { createClient } from '@supabase/supabase-js';
import type { Brand, DraftSession } from '../shared/model';
const url = import.meta.env.VITE_SUPABASE_URL?.replace(/\/$/, '');
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const supabase = url && key ? createClient(url, key) : null;
export const apiReady = Boolean(url && key);
export class ApiError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}
export async function api<T>(action: string, data: Record<string, unknown> | FormData = {}, jwt?: string): Promise<T> {
  if (!url || !key) throw new ApiError('El servicio del directorio aún no está configurado.', 503);
  const headers: Record<string, string> = { apikey: key };
  if (jwt) headers.Authorization = 'Bearer ' + jwt;
  const multipart = data instanceof FormData;
  if (!multipart) headers['Content-Type'] = 'application/json';
  const response = await fetch(url + '/functions/v1/directorio?action=' + encodeURIComponent(action), {
    method: 'POST', headers, body: multipart ? data : JSON.stringify(data), cache: 'no-store',
  });
  const result = await response.json().catch(() => null);
  if (!response.ok) throw new ApiError(result?.error ?? 'No pudimos completar la solicitud. Intenta de nuevo.', response.status);
  return result as T;
}
export const listBrands = () => api<Brand[]>('list');
export const getBrand = (slug: string) => api<Brand>('brand', { slug });
export const getDraft = (token: string) => api<DraftSession>('draft', { token });
