// Pantalla 5: tus cuentas de Instagram (nombre, usuario, color, límite y horarios).
import { sb, $, esc, registrar, toast, traerCuentas, cuentaActivaId, activarCuenta } from './core.js';
import { inicioHoy } from './cupos.js';

const COLORES = ['#1d4ed8', '#15803d', '#c2410c', '#6d28d9', '#0e7490', '#a16207', '#475569'];

registrar('cuentas', 'Cuentas', async el => {
  let editando = null;

  async function pintar() {
    const [cuentas, hoy] = await Promise.all([
      traerCuentas(true),
      sb.from('envios').select('cuenta_id').gte('enviado_at', inicioHoy().toISOString()).then(r => r.data ?? [])
    ]);
    const activa = cuentaActivaId();
    el.innerHTML = `<h2>Cuentas</h2>
      <p class="mut">Elegí con cuál trabajás en <strong>este</strong> dispositivo. Cada celular y la PC recuerdan la suya. El lápiz cambia nombre, usuario, color y horarios.</p>` +
      cuentas.map(c => {
        const usados = hoy.filter(x => x.cuenta_id === c.id).length;
        return `<div class="card" style="border-left:8px solid ${esc(c.color)}" data-id="${c.id}">
          <div class="fila entre">
            <div><strong>${esc(c.nombre)}</strong> <span class="mut">${c.usuario ? '@' + esc(c.usuario) : 'sin usuario cargado'}</span></div>
            <button class="lapiz" data-a="editar" aria-label="Editar ${esc(c.nombre)}">✏️</button></div>
          <p class="mut">Hoy ${usados} de ${c.limite_diario} · ${(c.franjas ?? []).map(f => `${esc(f.desde)}–${esc(f.hasta)} (${f.cupo})`).join(' · ')}</p>
          ${activa === c.id ? '<span class="badge">✓ En uso en este dispositivo</span>'
            : `<button class="btn sec chico" data-a="usar">Usar en este dispositivo</button>`}
          ${editando === c.id ? formulario(c) : ''}
        </div>`;
      }).join('');
  }

  const formulario = c => `
    <hr style="border:0;border-top:1px solid var(--line);margin:14px 0">
    <label>Nombre<input data-f="nombre" value="${esc(c.nombre)}"></label>
    <label>Usuario de Instagram (sin @)<input data-f="usuario" value="${esc(c.usuario)}" autocapitalize="none" autocorrect="off"></label>
    <label>Límite por día<input data-f="limite" type="number" min="1" max="100" value="${c.limite_diario}"></label>
    <div class="mut">Color</div>
    <div class="swatches">${COLORES.map(col => `<label><input type="radio" name="col${c.id}" value="${col}" ${col === c.color ? 'checked' : ''}><span style="--c:${col}"></span></label>`).join('')}</div>
    <div class="mut">Horarios (desde, hasta y cuántos en esa franja)</div>
    ${(c.franjas ?? []).map((f, i) => `<div class="fila" style="margin:6px 0" data-fr="${i}">
      <input type="time" data-k="desde" value="${esc(f.desde)}"><input type="time" data-k="hasta" value="${esc(f.hasta)}">
      <input type="number" data-k="cupo" min="0" max="100" value="${f.cupo}"></div>`).join('')}
    <div class="fila" style="margin-top:12px"><button class="btn" data-a="guardar">Guardar</button>
      <button class="btn sec" data-a="cancelar">Cancelar</button></div>`;

  el.onclick = async e => {
    const b = e.target.closest('button[data-a]'); if (!b) return;
    const card = b.closest('.card'), id = Number(card.dataset.id);
    if (b.dataset.a === 'usar') { activarCuenta(id); return pintar(); }
    if (b.dataset.a === 'editar') { editando = editando === id ? null : id; return pintar(); }
    if (b.dataset.a === 'cancelar') { editando = null; return pintar(); }
    if (b.dataset.a !== 'guardar') return;

    const campo = k => $(`[data-f="${k}"]`, card).value.trim();
    const franjas = [...card.querySelectorAll('[data-fr]')].map(r => ({
      desde: $('[data-k=desde]', r).value, hasta: $('[data-k=hasta]', r).value, cupo: Number($('[data-k=cupo]', r).value) || 0
    }));
    const limite = Number(campo('limite'));
    if (!campo('nombre')) return toast('Poné un nombre');
    if (!(limite >= 1)) return toast('El límite por día tiene que ser 1 o más');
    if (franjas.some(f => !f.desde || !f.hasta || f.desde >= f.hasta)) return toast('En cada horario, "desde" tiene que ser antes que "hasta"');
    const { error } = await sb.from('cuentas').update({
      nombre: campo('nombre'), usuario: campo('usuario').replace(/^@/, '').toLowerCase(), limite_diario: limite,
      color: card.querySelector('input[type=radio]:checked')?.value, franjas
    }).eq('id', id);
    if (error) return toast(error.message);
    editando = null;
    await pintar();
    window.dispatchEvent(new Event('cuenta')); // actualiza el cartel de arriba
    toast('Guardado');
  };

  pintar();
}, '👤');
