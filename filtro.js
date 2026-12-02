// Pantalla 2: palabras clave y lista de quejas.
import { sb, $, esc, registrar, toast, traerTodo, cargarPalabras, armarDetector } from './core.js';

const MAX = 100;

registrar('filtro', 'Filtro', async el => {
  el.innerHTML = `
    <h2>Filtro de quejas</h2>
    <div class="card">
      <strong>Palabras clave</strong>
      <p class="mut">Si el comentario tiene alguna de estas palabras, se marca como queja.</p>
      <div id="chips" class="chips"></div>
      <div class="fila"><input id="nueva" placeholder="Agregar palabra o frase" autocomplete="off"><button id="add" class="btn">Agregar</button></div>
      <p><button id="refiltrar" class="btn sec chico">Volver a filtrar todos los pendientes</button></p>
    </div>
    <div class="fila">
      <select id="ver"><option value="q">Solo quejas pendientes</option><option value="p">Todos los pendientes</option><option value="d">Descartados</option></select>
      <select id="origen"><option value="">Todas las cuentas de origen</option></select>
      <input id="buscar" placeholder="Buscar usuario o texto">
    </div>
    <p id="conteo" class="mut"></p>
    <div id="lista"></div>`;

  async function pintarPalabras() {
    const ps = await cargarPalabras();
    $('#chips', el).innerHTML = ps.map(p => `<span class="chip">${esc(p)}<button data-p="${esc(p)}" aria-label="Quitar ${esc(p)}">×</button></span>`).join('') || '<span class="mut">Sin palabras</span>';
  }

  async function pintarLista() {
    const ver = $('#ver', el).value, origen = $('#origen', el).value, q = $('#buscar', el).value.trim();
    let consulta = sb.from('contactos').select('id,usuario,comentario,origen,estado,es_queja', { count: 'exact' });
    consulta = ver === 'd' ? consulta.eq('estado', 'descartado') : consulta.eq('estado', 'pendiente');
    if (ver === 'q') consulta = consulta.eq('es_queja', true);
    if (origen) consulta = consulta.eq('origen', origen);
    if (q) consulta = consulta.or(`usuario.ilike.%${q.replace(/[,()%]/g, ' ')}%,comentario.ilike.%${q.replace(/[,()%]/g, ' ')}%`);
    const { data, count, error } = await consulta.order('fecha_comentario', { ascending: false, nullsFirst: false }).limit(MAX);
    if (error) { $('#lista', el).innerHTML = `<div class="aviso">${esc(error.message)}</div>`; return; }
    $('#conteo', el).textContent = `${count} contactos${count > MAX ? ` (mostrando los primeros ${MAX})` : ''}`;
    $('#lista', el).innerHTML = data.map(c => `
      <div class="card">
        <div class="fila"><strong>@${esc(c.usuario)}</strong><span class="mut">${esc(c.origen ?? '')}</span></div>
        <p>${esc(c.comentario)}</p>
        <button class="btn sec chico" data-id="${c.id}" data-a="${c.estado === 'descartado' ? 'pendiente' : 'descartado'}">${c.estado === 'descartado' ? 'Volver a pendientes' : 'Descartar'}</button>
      </div>`).join('') || '<p class="mut">No hay contactos con este filtro.</p>';
  }

  async function llenarOrigenes() {
    const filas = await traerTodo((a, b) => sb.from('contactos').select('origen').order('id').range(a, b));
    const lista = [...new Set(filas.map(f => f.origen).filter(Boolean))].sort();
    $('#origen', el).innerHTML += lista.map(o => `<option>${esc(o)}</option>`).join('');
  }

  $('#add', el).onclick = async () => {
    const p = $('#nueva', el).value.trim();
    if (!p) return;
    const { error } = await sb.from('palabras').insert({ palabra: p.toLowerCase() });
    if (error) return toast(error.code === '23505' ? 'Esa palabra ya está' : error.message);
    $('#nueva', el).value = ''; pintarPalabras();
  };
  $('#chips', el).onclick = async e => {
    const b = e.target.closest('button'); if (!b) return;
    await sb.from('palabras').delete().eq('palabra', b.dataset.p);
    pintarPalabras();
  };
  $('#refiltrar', el).onclick = async e => {
    e.target.disabled = true; e.target.textContent = 'Filtrando…';
    try {
      const esQueja = armarDetector(await cargarPalabras());
      const todos = await traerTodo((a, b) => sb.from('contactos').select('id,comentario,es_queja').eq('estado', 'pendiente').order('id').range(a, b));
      const cambian = { true: [], false: [] };
      for (const c of todos) { const q = esQueja(c.comentario); if (q !== c.es_queja) cambian[q].push(c.id); }
      for (const q of [true, false])
        for (let i = 0; i < cambian[q].length; i += 200)
          await sb.from('contactos').update({ es_queja: q }).in('id', cambian[q].slice(i, i + 200));
      toast(`Listo: ${cambian.true.length} pasaron a queja, ${cambian.false.length} dejaron de serlo`);
      pintarLista();
    } catch (err) { toast(err.message); }
    e.target.disabled = false; e.target.textContent = 'Volver a filtrar todos los pendientes';
  };
  $('#lista', el).onclick = async e => {
    const b = e.target.closest('button[data-id]'); if (!b) return;
    await sb.from('contactos').update({ estado: b.dataset.a, cuenta_id: null, tomado_at: null }).eq('id', b.dataset.id);
    pintarLista();
  };
  let espera;
  $('#buscar', el).oninput = () => { clearTimeout(espera); espera = setTimeout(pintarLista, 350); };
  $('#ver', el).onchange = $('#origen', el).onchange = pintarLista;

  await Promise.all([pintarPalabras(), llenarOrigenes()]);
  pintarLista();
});
