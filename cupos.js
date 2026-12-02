// Cuántos mensajes puede mandar una cuenta ahora (límite diario + cupo por franja horaria).
const aMin = h => { const [a, b] = h.split(':').map(Number); return a * 60 + b; };
const minDe = iso => { const d = new Date(iso); return d.getHours() * 60 + d.getMinutes(); };

export const inicioHoy = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };

// enviosHoy: lista de fechas ISO de los mensajes de HOY de esa cuenta.
export function estadoCupo(cuenta, enviosHoy, ahora = new Date()) {
  const franjas = [...(cuenta.franjas ?? [])].sort((a, b) => aMin(a.desde) - aMin(b.desde));
  const min = ahora.getHours() * 60 + ahora.getMinutes();
  const mins = enviosHoy.map(minDe);
  const detalle = franjas.map(f => ({ ...f, usados: mins.filter(m => m >= aMin(f.desde) && m < aMin(f.hasta)).length }));
  const actual = detalle.find(f => min >= aMin(f.desde) && min < aMin(f.hasta));
  const base = { hoy: enviosHoy.length, limite: cuenta.limite_diario, actual, detalle };
  const manana = franjas.length ? `mañana a las ${franjas[0].desde}` : 'mañana';

  if (base.hoy >= cuenta.limite_diario) return { ...base, ok: false, motivo: 'Llegaste al límite de hoy.', retoma: manana };
  if (!franjas.length) return { ...base, ok: true };
  if (!actual) {
    const prox = detalle.find(f => aMin(f.desde) > min);
    return { ...base, ok: false, motivo: 'Ahora no es horario de envío.', retoma: prox ? `hoy a las ${prox.desde}` : manana };
  }
  if (actual.usados >= actual.cupo) {
    const sig = detalle.find(f => aMin(f.desde) >= aMin(actual.hasta));
    return { ...base, ok: false, motivo: `Completaste la franja de ${actual.desde} a ${actual.hasta}.`, retoma: sig ? `hoy a las ${sig.desde}` : manana };
  }
  return { ...base, ok: true };
}
