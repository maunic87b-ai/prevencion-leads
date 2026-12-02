// Antigüedad de los comentarios: ajustes compartidos y en qué grupo cae cada fecha.
import { sb } from './core.js';

export const AJUSTES_BASE = { semanas_primero: 2, semanas_max: 6, enviar_viejos: false };
const SEMANA = 7 * 864e5;

export async function traerAjustes() {
  const { data } = await sb.from('ajustes').select('*').eq('id', 1).maybeSingle();
  return { ...AJUSTES_BASE, ...(data ?? {}) };
}

export async function guardarAjustes(a) {
  const { error } = await sb.from('ajustes').upsert({ id: 1, ...a });
  if (error) throw error;
}

// 'nuevo' | 'medio' | 'viejo' | 'sin' (sin fecha)
export function grupo(fecha, a) {
  if (!fecha) return 'sin';
  const edad = Date.now() - new Date(fecha).getTime();
  return edad <= a.semanas_primero * SEMANA ? 'nuevo' : edad <= a.semanas_max * SEMANA ? 'medio' : 'viejo';
}

export const nombreGrupo = (g, a) => ({
  nuevo: `Hasta ${a.semanas_primero} semanas`,
  medio: `De ${a.semanas_primero + 1} a ${a.semanas_max} semanas`,
  viejo: `Más de ${a.semanas_max} semanas`,
  sin: 'Sin fecha'
}[g]);

export function haceCuanto(fecha) {
  if (!fecha) return 'sin fecha';
  const d = Math.floor((Date.now() - new Date(fecha).getTime()) / 864e5);
  if (d <= 0) return 'hoy';
  if (d === 1) return 'ayer';
  if (d < 14) return `hace ${d} días`;
  return `hace ${Math.floor(d / 7)} semanas`;
}

// Fecha límite (ISO) de N semanas atrás, para las consultas.
export const haceSemanas = n => new Date(Date.now() - n * SEMANA).toISOString();
