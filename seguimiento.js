// Pantalla 6: seguimiento de a quién ya le escribiste (respondió, cliente, notas, plan).
import { sb, $, esc, registrar, toast, traerCuentas, etiquetaTipo } from './core.js';

const FILTROS = { escrito: 'Escritos', respondio: 'Respondieron', cliente: 'Clientes', descartado: 'Descartados', todos: 'Todos' };
const ESTADOS = { escrito: 'Escrito', respondio: 'Respondió', cliente: 'Es cliente', descartado: 'Descartado', pendiente: 'Volver a la cola' };
const PLANES = ['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'Joven', 'On Demand'];
const corto = iso => (iso ? new Date(iso).toLocaleDateString('es-AR', { day: 'numeric', month: 'numeric' }) : '');

registrar('seguimiento', 'Gente', async el => {
  let filtro = 'escrito', cuentaSel = '', limite = 50, filas = [];
  const cuentas = await traerCuentas(true);
  const colorDe = id => cuentas.find(c => c.id === id)?.color ?? '#999';

  el.innerHTML = `
    <h2>Seguimiento</h2>
    <div class="tabs" id="tabs">${Object.entries(FILTROS).map(([k, v]) => `<button data-f="${k}">${v}</button>`).join('')}</div>
    <div class="fila">
      <select id="cuenta"><option value="">Todas las cuentas</option>${cuentas.map(c => `<option value="${c.id}">${esc(c.nombre)}</option>`).join('')}</select>
      <input id="buscar" placeholder="Buscar usuario o nota">
    </div>
    <p id="conteo" class="mut"></p>
    <div id="lista"></div>
    <button id="mas" class="btn sec grande" hidden>Ver más</button>`;

  async function cargar() {
    el.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.f === filtro));
    const q = $('#buscar', el).value.trim().replace(/[,()%]/g, ' ');
    let consulta = sb.from('contactos').select('id,usuario,comentario,origen,tipo,estado,cuenta_id,plan_interes,notas,escrito_at,respondio_at,cliente_at', { count: 'exact' });
    consulta = filtro === 'todos' ? consulta.neq('estado', 'pendiente') : consulta.eq('estado', filtro);
    if (cuentaSel) consulta = consulta.eq('cuenta_id', cuentaSel);
    if (q) consulta = consulta.or(`usuario.ilike.%${q}%,notas.ilike.%${q}%`);
    const { data, count, error } = await consulta.order('escrito_at', { ascending: false, nullsFirst: false }).limit(limite);
    if (error) { $('#lista', el).innerHTML = `<div class="aviso">${esc(error.message)}</div>`; return; }
    filas = data;
    $('#conteo', el).textContent = `${count} contactos`;
    $('#mas', el).hidden = count <= limite;
    $('#lista', el).innerHTML = data.map(c => `
      <div class="card" data-id="${c.id}">
        <div class="fila entre">
          <span><span class="punto" style="--c:${esc(colorDe(c.cuenta_id))}"></span>
            <a href="https://www.instagram.com/${encodeURIComponent(c.usuario)}/" target="_blank" rel="noopener"><strong>@${esc(c.usuario)}</strong></a></span>
          <span class="mut">${corto(c.escrito_at)}</span></div>
        <p class="mut">${c.tipo ? etiquetaTipo(c.tipo) + ' · ' : ''}${esc(c.origen ?? '')}</p>
        <p class="coment">${esc(c.comentario)}</p>
        <div class="fila">
          <select data-c="estado">${Object.entries(ESTADOS).map(([k, v]) => `<option value="${k}" ${k === c.estado ? 'selected' : ''}>${v}</option>`).join('')}</select>
          <select data-c="plan_interes"><option value="">Plan de interés</option>${PLANES.map(p => `<option ${p === c.plan_interes ? 'selected' : ''}>${p}</option>`).join('')}</select>
        </div>
        <textarea data-c="notas" placeholder="Notas" style="min-height:70px">${esc(c.notas ?? '')}</textarea>
      </div>`).join('') || '<p class="mut">No hay nadie con este filtro.</p>';
  }

  $('#lista', el).addEventListener('change', async e => {
    const campo = e.target.dataset.c; if (!campo) return;
    const id = Number(e.target.closest('.card').dataset.id);
    const fila = filas.find(f => f.id === id);
    const valor = e.target.value;
    let cambios;
    if (campo === 'estado') {
      const ahora = new Date().toISOString();
      cambios = { estado: valor };
      if (valor === 'respondio' || valor === 'cliente') cambios.respondio_at = fila.respondio_at ?? ahora;
      if (valor === 'cliente') cambios.cliente_at = fila.cliente_at ?? ahora;
      if (valor === 'pendiente') Object.assign(cambios, { cuenta_id: null, tomado_at: null, escrito_at: null });
    } else cambios = { [campo]: valor.trim() || null };
    const { error } = await sb.from('contactos').update(cambios).eq('id', id);
    if (error) return toast(error.message);
    Object.assign(fila, cambios);
    if (campo === 'estado') { toast('Guardado'); cargar(); }
  });

  $('#tabs', el).onclick = e => { const b = e.target.closest('button'); if (b) { filtro = b.dataset.f; limite = 50; cargar(); } };
  $('#cuenta', el).onchange = e => { cuentaSel = e.target.value; limite = 50; cargar(); };
  $('#mas', el).onclick = () => { limite += 50; cargar(); };
  let espera;
  $('#buscar', el).oninput = () => { clearTimeout(espera); espera = setTimeout(() => { limite = 50; cargar(); }, 350); };

  cargar();
}, '👥');
