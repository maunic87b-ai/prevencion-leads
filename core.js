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
export const registrar = (id, titulo, render, icono = '') => vistas.set(id, { titulo, render, icono });

let t;
export function toast(msg) {
  const el = $('#toast');
  el.textContent = msg; el.classList.add('ver');
  clearTimeout(t); t = setTimeout(() => el.classList.remove('ver'), 3200);
}

export const normalizar = s => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
export const etiquetaTipo = t => (t === 'interes' ? 'Interesado' : 'Queja');
export const fechaLocal = d => new Date(d).toLocaleDateString('en-CA'); // AAAA-MM-DD en tu hora

// ---------- Detección de palabras ----------
const literal = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// "turnos" también encuentra "turno", "planes" encuentra "plan"... (singular/plural automático)
const variantes = p => {
  const v = new Set([p]);
  if (p.length > 4 && p.endsWith('es')) v.add(p.slice(0, -2));
  if (p.length > 3 && p.endsWith('s')) v.add(p.slice(0, -1));
  return [...v];
};

// Devuelve una función: texto => ¿contiene alguna palabra clave? (palabra completa, sin tildes)
export function armarDetector(palabras) {
  const res = palabras.map(normalizar).filter(Boolean)
    .map(p => new RegExp(`(^|[^a-z0-9])(${variantes(p).map(literal).join('|')})(s|es)?($|[^a-z0-9])`));
  return texto => { const n = normalizar(texto); return res.some(r => r.test(n)); };
}

// filas = [{palabra, tipo}] => texto => 'queja' | 'interes' | null  (si tiene de las dos, gana queja)
export function armarClasificador(filas) {
  const de = tipo => armarDetector(filas.filter(f => f.tipo === tipo).map(f => f.palabra));
  const q = de('queja'), i = de('interes');
  return texto => (q(texto) ? 'queja' : i(texto) ? 'interes' : null);
}

export async function cargarPalabras() {
  const { data, error } = await sb.from('palabras').select('palabra,tipo').order('palabra');
  if (error) throw error;
  return data;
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

// ---------- Cuentas de Instagram y dispositivo ----------
let cacheCuentas;
export async function traerCuentas(forzar = false) {
  if (!cacheCuentas || forzar) {
    const { data, error } = await sb.from('cuentas').select('*').order('id');
    if (error) throw error;
    cacheCuentas = data;
  }
  return cacheCuentas;
}
// Qué cuenta usa ESTE dispositivo (cada celu / la PC recuerda la suya).
export const cuentaActivaId = () => Number(localStorage.getItem('cuenta')) || null;
export function activarCuenta(id) {
  localStorage.setItem('cuenta', id);
  window.dispatchEvent(new Event('cuenta'));
}
export const dispositivo = () => (/Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) ? 'celular' : 'pc');
