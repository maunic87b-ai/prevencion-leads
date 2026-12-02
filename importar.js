// Pantalla 1: importar el Excel/CSV de ExportComments (solo se guardan los comentarios que sirven).
import { sb, $, esc, registrar, toast, traerTodo, cargarPalabras, armarClasificador, normalizar } from './core.js';
import { traerAjustes, grupo, nombreGrupo } from './antiguedad.js';

const ORIGENES = ['OSDE', 'Swiss Medical', 'Apross', 'Sancor Salud', 'Galeno', 'Medifé', 'PAMI'];
const NOMBRES = {
  usuario: ['username', 'user name', 'usuario', 'ownerusername', 'nombre de usuario', 'user', 'author', 'autor'],
  comentario: ['comment', 'comentario', 'text', 'texto', 'message', 'mensaje'],
  fecha: ['date', 'fecha', 'timestamp', 'time', 'created', 'creado'],
  link: ['url', 'link', 'permalink', 'enlace']
};
const RANGO = { queja: 2, interes: 1 };

let cargandoXLSX;
const cargarXLSX = () => cargandoXLSX ??= new Promise((ok, no) => {
  if (window.XLSX) return ok();
  const s = document.createElement('script');
  s.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
  s.onload = ok; s.onerror = () => { cargandoXLSX = null; no(new Error('No se pudo cargar el lector de Excel')); };
  document.head.append(s);
});

// Busca qué columna del archivo es cada dato (exacta primero, parecida después).
function mapear(columnas) {
  const norm = columnas.map(c => ({ c, n: normalizar(c) }));
  const res = {};
  for (const [campo, lista] of Object.entries(NOMBRES)) {
    res[campo] = lista.map(n => norm.find(x => x.n === n)).find(Boolean)?.c
      ?? norm.find(x => lista.some(n => x.n.includes(n)))?.c ?? null;
  }
  return res;
}

function aFecha(v) {
  if (v === '' || v == null) return null;
  const d = typeof v === 'number' ? new Date(Math.round((v - 25569) * 864e5)) : new Date(v);
  return isNaN(d) ? null : d.toISOString();
}

const limpiarUsuario = v => String(v ?? '').trim().replace(/^@/, '').toLowerCase();

registrar('importar', 'Importar', async el => {
  const guardados = await traerTodo((a, b) => sb.from('contactos').select('origen').order('id').range(a, b)).catch(() => []);
  const origenes = [...new Set([...ORIGENES, ...guardados.map(f => f.origen).filter(Boolean)])];

  el.innerHTML = `
    <h2>Importar comentarios</h2>
    <p class="mut">Bajá el Excel de ExportComments, elegí de qué cuenta son los comentarios y subilo acá. Solo se guardan los que son quejas o interesados.</p>
    <label>¿De qué cuenta son los comentarios?
      <select id="origen"><option value="">Elegí una…</option>
        ${origenes.map(o => `<option>${esc(o)}</option>`).join('')}
        <option value="__otra">Otra (escribirla)…</option></select></label>
    <label id="otraBox" hidden>Nombre de la cuenta<input id="otra" placeholder="Ej: Medicus" autocomplete="off"></label>
    <label>Archivo (.xlsx o .csv)<input id="archivo" type="file" accept=".xlsx,.xls,.csv"></label>
    <div id="resumen"></div>`;

  const origenElegido = () => ($('#origen', el).value === '__otra' ? $('#otra', el).value.trim() : $('#origen', el).value);
  $('#origen', el).onchange = e => { $('#otraBox', el).hidden = e.target.value !== '__otra'; };

  $('#archivo', el).addEventListener('change', async e => {
    const file = e.target.files[0];
    const origen = origenElegido();
    const out = $('#resumen', el);
    if (!file) return;
    if (!origen) { toast('Primero elegí de qué cuenta son los comentarios'); e.target.value = ''; return; }
    out.innerHTML = '<p class="mut">Leyendo archivo…</p>';
    try {
      await cargarXLSX();
      const libro = /\.csv$/i.test(file.name)
        ? XLSX.read(await file.text(), { type: 'string', cellDates: true })
        : XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true });
      // ExportComments pone unas filas de información arriba: buscamos la fila de títulos.
      const matriz = XLSX.utils.sheet_to_json(libro.Sheets[libro.SheetNames[0]], { header: 1, defval: '' });
      const iTit = matriz.findIndex(r => { const m = mapear(r.map(String)); return m.usuario && m.comentario; });
      if (iTit < 0) {
        out.innerHTML = `<div class="aviso">No encontré las columnas de usuario y comentario.<br>Primera fila: ${esc((matriz[0] || []).join(', '))}</div>`;
        return;
      }
      const titulos = matriz[iTit].map((c, i) => String(c).trim() || `col${i}`);
      const filas = matriz.slice(iTit + 1).map(r => Object.fromEntries(titulos.map((t, i) => [t, r[i] ?? ''])));
      if (!filas.length) { out.innerHTML = '<div class="aviso">El archivo no tiene comentarios.</div>'; return; }
      const col = mapear(titulos);
      const clasificar = armarClasificador(await cargarPalabras());

      // Un comentario por usuario: si escribió varios, nos quedamos con el más útil.
      const unicos = new Map();
      for (const f of filas) {
        const usuario = limpiarUsuario(f[col.usuario]);
        if (!usuario) continue;
        const comentario = String(f[col.comentario] ?? '').trim();
        const tipo = clasificar(comentario);
        const fila = {
          usuario, origen, comentario, tipo, es_queja: tipo !== null,
          fecha_comentario: col.fecha ? aFecha(f[col.fecha]) : null,
          link: col.link ? String(f[col.link] ?? '') : null
        };
        const previo = unicos.get(usuario);
        if (!previo || (RANGO[fila.tipo] ?? 0) > (RANGO[previo.tipo] ?? 0)) unicos.set(usuario, fila);
      }
      const yaEstan = new Set((await traerTodo((a, b) => sb.from('contactos').select('usuario').order('id').range(a, b))).map(x => x.usuario));
      const nuevos = [...unicos.values()].filter(f => !yaEstan.has(f.usuario));
      const cuenta = t => nuevos.filter(f => f.tipo === t).length;
      const quejas = cuenta('queja'), interesados = cuenta('interes'), sirven = quejas + interesados;
      // Cuántos de los que sirven caen en cada grupo de antigüedad (los viejos se guardan igual).
      const aj = await traerAjustes();
      const porGrupo = {};
      for (const f of nuevos) if (f.es_queja) { const g = grupo(f.fecha_comentario, aj); porGrupo[g] = (porGrupo[g] ?? 0) + 1; }
      const lineaGrupos = ['nuevo', 'medio', 'viejo', 'sin'].filter(g => porGrupo[g])
        .map(g => `${porGrupo[g]} ${nombreGrupo(g, aj).toLowerCase()}`).join(' · ');

      out.innerHTML = `
        <div class="card">
          <div class="num">${sirven} <small>contactos que sirven</small></div>
          <p>${quejas} quejas · ${interesados} interesados · ${nuevos.length - sirven} no sirven (se descartan)</p>
          ${lineaGrupos ? `<p class="mut">Antigüedad: ${lineaGrupos}${porGrupo.viejo ? ' (los viejos se guardan, pero no se envían salvo que lo actives en Enviar)' : ''}</p>` : ''}
          <p class="mut">Filas del archivo: ${filas.length} · Usuarios distintos: ${unicos.size} · Ya estaban cargados: ${unicos.size - nuevos.length}</p>
          <p class="mut">Columnas usadas: usuario = ${esc(col.usuario)}, comentario = ${esc(col.comentario)}${col.fecha ? ', fecha = ' + esc(col.fecha) : ''}${col.link ? ', link = ' + esc(col.link) : ''}</p>
          <label class="check"><input type="checkbox" id="todos"> Guardar también los que no sirven</label>
          <button id="guardar" class="btn grande"></button>
        </div>`;
      const aGuardar = () => ($('#todos', out).checked ? nuevos : nuevos.filter(f => f.es_queja));
      const botonTexto = () => {
        const n = aGuardar().length, b = $('#guardar', out);
        b.textContent = `Guardar ${n} contactos`; b.disabled = n === 0;
      };
      $('#todos', out).onchange = botonTexto;
      botonTexto();

      $('#guardar', out).onclick = async ev => {
        const lista = aGuardar();
        ev.target.disabled = true; ev.target.textContent = 'Guardando…';
        for (let i = 0; i < lista.length; i += 500) {
          const { error } = await sb.from('contactos').insert(lista.slice(i, i + 500));
          if (error) { toast('Error al guardar: ' + error.message); ev.target.disabled = false; ev.target.textContent = 'Reintentar'; return; }
        }
        out.innerHTML = `<div class="card"><strong>Listo.</strong> Se guardaron ${lista.length} contactos. Ya podés escribirles desde la pestaña Enviar.</div>`;
        e.target.value = '';
      };
    } catch (err) {
      out.innerHTML = `<div class="aviso">No pude leer el archivo: ${esc(err.message)}</div>`;
    }
  });
}, '📥');
