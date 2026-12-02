// Pantalla 2: palabras clave (quejas e interesados) y lista de contactos.
import { sb, $, esc, registrar, toast, traerTodo, cargarPalabras, armarClasificador, etiquetaTipo } from './core.js';

const MAX = 100;
const TITULOS = { queja: 'Quejas', interes: 'Interesados' };

registrar('filtro', 'Filtro', async el => {
  el.innerHTML = `
    <h2>Filtro</h2>
    <div class="card">
      <strong>Palabras clave</strong>
      <p class="mut">Entiende singular y plural solo (turno = turnos). Si hay de las dos, gana "queja".</p>
      <div id="chips"></div>
      <div class="fila">
        <select id="tipoNueva"><option value="queja">Queja</option><option value="interes">Interesado</option></select>
        <input id="nueva" placeholder="Agregar palabra o frase" autocomplete="off">
        <button id="add" class="btn">Agregar</button>
      </div>
      <p><button id="refiltrar" class="btn sec chico">Volver a filtrar todos los pendientes</button>
         <button id="limpiar" class="btn sec chico">Borrar pendientes que no sirven</button></p>
    </div>
    <div class="fila">
      <select id="ver">
        <option value="q">Quejas pendientes</option><option value="i">Interesados pendientes</option>
        <option value="p">Todos los pendientes</option><option value="d">Descartados</option></select>
      <select id="origen"><option value="">Todas las cuentas de origen</option></select>
      <input id="buscar" placeholder="Buscar usuario o texto">
    </div>
    <p id="conteo" class="mut"></p>
    <div id="lista"></div>`;

  async function pintarPalabras() {
    const filas = await cargarPalabras();
    $('#chips', el).innerHTML = ['queja', 'interes'].map(t => `
      <h3>${TITULOS[t]}</h3>
      <div class="chips">${filas.filter(f => f.tipo === t).map(f =>
        `<span class="chip">${esc(f.palabra)}<button data-p="${esc(f.palabra)}" aria-label="Quitar ${esc(f.palabra)}">×</button></span>`).join('') || '<span class="mut">Sin palabras</span>'}</div>`).join('');
  }

  async function pintarLista() {
    const ver = $('#ver', el).value, origen = $('#origen', el).value;
    const q = $('#buscar', el).value.trim().replace(/[,()%]/g, ' ');
    let consulta = sb.from('contactos').select('id,usuario,comentario,origen,estado,tipo', { count: 'exact' });
    consulta = ver === 'd' ? consulta.eq('estado', 'descartado') : consulta.eq('estado', 'pendiente');
    if (ver === 'q') consulta = consulta.eq('tipo', 'queja');
    if (ver === 'i') consulta = consulta.eq('tipo', 'interes');
    if (origen) consulta = consulta.eq('origen', origen);
    if (q) consulta = consulta.or(`usuario.ilike.%${q}%,comentario.ilike.%${q}%`);
    const { data, count, error } = await consulta.order('fecha_comentario', { ascending: false, nullsFirst: false }).limit(MAX);
    if (error) { $('#lista', el).innerHTML = `<div class="aviso">${esc(error.message)}</div>`; return; }
    $('#conteo', el).textContent = `${count} contactos${count > MAX ? ` (mostrando los primeros ${MAX})` : ''}`;
    $('#lista', el).innerHTML = data.map(c => `
      <div class="card">
        <div class="fila entre"><strong>@${esc(c.usuario)}</strong>
          ${c.tipo ? `<span class="badge ${c.tipo}">${etiquetaTipo(c.tipo)}</span>` : ''}</div>
        <p class="mut">${esc(c.origen ?? '')}</p>
        <p class="coment">${esc(c.comentario)}</p>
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
    const { error } = await sb.from('palabras').insert({ palabra: p.toLowerCase(), tipo: $('#tipoNueva', el).value });
    if (error) return toast(error.code === '23505' ? 'Esa palabra ya está' : error.message);
    $('#nueva', el).value = ''; pintarPalabras();
  };
  $('#chips', el).onclick = async e => {
    const b = e.target.closest('button'); if (!b) return;
    await sb.from('palabras').delete().eq('palabra', b.dataset.p);
    pintarPalabras();
  };

  // Vuelve a clasificar los pendientes con las palabras actuales.
  $('#refiltrar', el).onclick = async e => {
    const b = e.target; b.disabled = true; b.textContent = 'Filtrando…';
    try {
      const clasificar = armarClasificador(await cargarPalabras());
      const todos = await traerTodo((a, z) => sb.from('contactos').select('id,comentario,tipo').eq('estado', 'pendiente').order('id').range(a, z));
      const cambian = { queja: [], interes: [], ninguno: [] };
      for (const c of todos) {
        const t = clasificar(c.comentario);
        if (t !== c.tipo) cambian[t ?? 'ninguno'].push(c.id);
      }
      for (const [t, ids] of Object.entries(cambian))
        for (let i = 0; i < ids.length; i += 200) {
          const tipo = t === 'ninguno' ? null : t;
          await sb.from('contactos').update({ tipo, es_queja: tipo !== null }).in('id', ids.slice(i, i + 200));
        }
      toast(`Listo: ${cambian.queja.length} quejas, ${cambian.interes.length} interesados, ${cambian.ninguno.length} dejaron de servir`);
      pintarLista();
    } catch (err) { toast(err.message); }
    b.disabled = false; b.textContent = 'Volver a filtrar todos los pendientes';
  };

  // Borra los pendientes que no son ni queja ni interesado (los descartados no se tocan).
  $('#limpiar', el).onclick = async () => {
    const { count } = await sb.from('contactos').select('id', { count: 'exact', head: true }).eq('estado', 'pendiente').eq('es_queja', false);
    if (!count) return toast('No hay pendientes que no sirvan');
    if (!confirm(`Se van a borrar ${count} contactos pendientes que no son quejas ni interesados. No se puede deshacer. ¿Seguro?`)) return;
    const { error } = await sb.from('contactos').delete().eq('estado', 'pendiente').eq('es_queja', false);
    toast(error ? error.message : `Se borraron ${count}`);
    pintarLista();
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
}, '🔎');
