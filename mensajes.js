// Pantalla 4: tus mensajes (uno distinto al azar para cada contacto).
import { sb, $, esc, registrar, toast } from './core.js';

registrar('mensajes', 'Mensajes', async el => {
  let tipo = 'queja', editando = null, todos = [];
  el.innerHTML = `
    <h2>Mensajes</h2>
    <p class="mut">Se elige uno al azar. <strong>{usuario}</strong> se reemplaza por el usuario de la persona. Dejá siempre una salida ("si no te interesa, avisame") y no menciones su salud.</p>
    <div class="tabs" id="tabs"><button data-t="queja">Para quejas</button><button data-t="interes">Para interesados</button></div>
    <p id="resumen" class="mut"></p>
    <div id="lista"></div>
    <div class="card">
      <strong>Agregar mensaje</strong>
      <textarea id="nuevo" placeholder="Hola {usuario}, …"></textarea>
      <button id="add" class="btn">Agregar</button>
    </div>`;

  async function cargar() {
    const { data, error } = await sb.from('mensajes').select('*').order('id');
    if (error) return toast(error.message);
    todos = data; pintar();
  }

  function pintar() {
    const lista = todos.filter(m => m.tipo === tipo);
    el.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.t === tipo));
    $('#resumen', el).textContent = `${lista.filter(m => m.activo).length} activos de ${lista.length}`;
    $('#lista', el).innerHTML = lista.map(m => m.id === editando
      ? `<div class="card"><textarea id="ed">${esc(m.texto)}</textarea>
          <div class="fila"><button class="btn chico" data-a="guardar" data-id="${m.id}">Guardar</button>
          <button class="btn sec chico" data-a="cancelar">Cancelar</button></div></div>`
      : `<div class="card" ${m.activo ? '' : 'style="opacity:.55"'}>
          <p style="white-space:pre-wrap">${esc(m.texto)}</p>
          <div class="fila">
            <label class="check" style="margin:0;padding:6px 10px"><input type="checkbox" data-a="activo" data-id="${m.id}" ${m.activo ? 'checked' : ''}> Activo</label>
            <button class="btn sec chico" data-a="editar" data-id="${m.id}">Editar</button>
            <button class="btn sec chico" data-a="borrar" data-id="${m.id}">Borrar</button>
          </div></div>`).join('') || '<p class="mut">Todavía no hay mensajes acá.</p>';
  }

  $('#tabs', el).onclick = e => { const b = e.target.closest('button'); if (b) { tipo = b.dataset.t; editando = null; pintar(); } };

  $('#add', el).onclick = async () => {
    const texto = $('#nuevo', el).value.trim();
    if (!texto) return;
    const { error } = await sb.from('mensajes').insert({ texto, tipo });
    if (error) return toast(error.message);
    $('#nuevo', el).value = ''; cargar();
  };

  $('#lista', el).addEventListener('click', async e => {
    const b = e.target.closest('button[data-a]'); if (!b) return;
    const id = Number(b.dataset.id);
    if (b.dataset.a === 'editar') { editando = id; return pintar(); }
    if (b.dataset.a === 'cancelar') { editando = null; return pintar(); }
    if (b.dataset.a === 'guardar') {
      const texto = $('#ed', el).value.trim();
      if (!texto) return toast('El mensaje no puede quedar vacío');
      const { error } = await sb.from('mensajes').update({ texto }).eq('id', id);
      if (error) return toast(error.message);
      editando = null; return cargar();
    }
    if (b.dataset.a === 'borrar' && confirm('¿Borrar este mensaje?')) {
      const { error } = await sb.from('mensajes').delete().eq('id', id);
      if (error) return toast(error.message);
      cargar();
    }
  });
  $('#lista', el).addEventListener('change', async e => {
    const c = e.target.closest('input[data-a="activo"]'); if (!c) return;
    const { error } = await sb.from('mensajes').update({ activo: c.checked }).eq('id', c.dataset.id);
    if (error) return toast(error.message);
    cargar();
  });

  cargar();
}, '✉️');
