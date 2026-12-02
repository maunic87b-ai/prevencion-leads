// Piezas compartidas por todas las pantallas.
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';

export const configurado = !SUPABASE_URL.includes('TU-PROYECTO') && !SUPABASE_ANON_KEY.startsWith('PEGA');
export const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
export const $ = (s, r = document) => r.querySelector(s);

// Evita que un texto de afuera (comentarios, usuarios) se interprete como HTML.
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Cada pantalla se registra acá y main.js arma el menú con ellas.
export const vistas = new Map();
export const registrar = (id, titulo, render) => vistas.set(id, { titulo, render });

let t;
export function toast(msg) {
  const el = $('#toast');
  el.textContent = msg; el.classList.add('ver');
  clearTimeout(t); t = setTimeout(() => el.classList.remove('ver'), 3200);
}

export const normalizar = s => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();

// Devuelve una función: texto => ¿contiene alguna palabra clave? (palabra completa, sin tildes)
export function armarDetector(palabras) {
  const res = palabras.map(normalizar).filter(Boolean)
    .map(p => new RegExp(`(^|[^a-z0-9])${p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^a-z0-9])`));
  return texto => { const n = normalizar(texto); return res.some(r => r.test(n)); };
}

export async function cargarPalabras() {
  const { data, error } = await sb.from('palabras').select('palabra').order('palabra');
  if (error) throw error;
  return data.map(x => x.palabra);
}

// Trae todas las filas aunque sean más de 1000. consulta(desde, hasta) => query de Supabase
export async function traerTodo(consulta) {
  const out = [];
  for (let i = 0; ; i += 1000) {
    const { data, error } = await consulta(i, i + 999);
    if (error) throw error;
    out.push(...data);
    if (data.length < 1000) break;
  }
  return out;
}
