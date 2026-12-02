// Pantalla 7: números (escritos, respondieron, clientes) por día y por cuenta.
import { sb, $, esc, registrar, traerTodo, traerCuentas, fechaLocal } from './core.js';

const contar = (lista, campo, fn = x => x) => lista.reduce((m, x) => { if (x[campo]) { const k = fn(x[campo]); m[k] = (m[k] ?? 0) + 1; } return m; }, {});

registrar('stats', 'Números', async el => {
  el.innerHTML = '<h2>Números</h2><p class="mut">Cargando…</p>';
  try {
    const [cuentas, envios, escritos, pend] = await Promise.all([
      traerCuentas(true),
      traerTodo((a, b) => sb.from('envios').select('cuenta_id,enviado_at').order('id').range(a, b)),
      traerTodo((a, b) => sb.from('contactos').select('cuenta_id,respondio_at,cliente_at').not('escrito_at', 'is', null).order('id').range(a, b)),
      sb.from('contactos').select('id', { count: 'exact', head: true }).eq('estado', 'pendiente').eq('es_queja', true)
    ]);
    const hoy = fechaLocal(new Date());
    const escritosHoy = envios.filter(e => fechaLocal(e.enviado_at) === hoy).length;
    const limiteTotal = cuentas.reduce((s, c) => s + c.limite_diario, 0);
    const resp = escritos.filter(c => c.respondio_at).length;
    const clientes = escritos.filter(c => c.cliente_at).length;
    const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);

    // Últimos 7 días
    const porDiaE = contar(envios, 'enviado_at', fechaLocal);
    const porDiaR = contar(escritos, 'respondio_at', fechaLocal);
    const porDiaC = contar(escritos, 'cliente_at', fechaLocal);
    const dias = Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - i); return d; });
    const max = Math.max(1, ...dias.map(d => porDiaE[fechaLocal(d)] ?? 0));

    el.innerHTML = `
      <h2>Números</h2>
      <div class="grid">
        <div class="card"><div class="num">${escritosHoy}<small> / ${limiteTotal}</small></div><div class="mut">Escritos hoy</div></div>
        <div class="card"><div class="num">${pend.count ?? 0}</div><div class="mut">Esperando que les escribas</div></div>
        <div class="card"><div class="num">${resp}</div><div class="mut">Respondieron (${pct(resp, envios.length)}%)</div></div>
        <div class="card"><div class="num">${clientes}</div><div class="mut">Clientes (${pct(clientes, envios.length)}%)</div></div>
      </div>
      <h3>Últimos 7 días</h3>
      <div class="card">${dias.map(d => {
        const k = fechaLocal(d), e = porDiaE[k] ?? 0;
        return `<div style="margin:8px 0"><div class="fila entre"><span>${d.toLocaleDateString('es-AR', { weekday: 'short', day: 'numeric', month: 'numeric' })}</span>
          <span class="mut">${e} escritos · ${porDiaR[k] ?? 0} respondieron · ${porDiaC[k] ?? 0} clientes</span></div>
          <div class="barra" style="width:${(e / max) * 100}%"></div></div>`;
      }).join('')}</div>
      <h3>Por cuenta</h3>
      <div class="card"><table>
        <tr><th>Cuenta</th><th>Hoy</th><th>Total</th><th>Resp.</th><th>Clientes</th></tr>
        ${cuentas.map(c => {
          const mias = envios.filter(e => e.cuenta_id === c.id), suyos = escritos.filter(x => x.cuenta_id === c.id);
          return `<tr><td><span class="punto" style="--c:${esc(c.color)}"></span> ${esc(c.nombre)}</td>
            <td>${mias.filter(e => fechaLocal(e.enviado_at) === hoy).length}/${c.limite_diario}</td><td>${mias.length}</td>
            <td>${suyos.filter(x => x.respondio_at).length}</td><td>${suyos.filter(x => x.cliente_at).length}</td></tr>`;
        }).join('')}
      </table></div>`;
  } catch (err) {
    el.innerHTML = `<h2>Números</h2><div class="aviso">${esc(err.message)}</div>`;
  }
}, '📊');
