// Pantalla 1: importar el Excel/CSV de ExportComments.
import { sb, $, esc, registrar, toast, traerTodo, cargarPalabras, armarDetector, normalizar } from './core.js';

const ORIGENES = ['OSDE', 'Swiss Medical', 'Apross', 'Sancor Salud', 'Galeno', 'Medifé', 'PAMI', 'Otra'];
const NOMBRES = {
  usuario: ['username', 'user name', 'usuario', 'ownerusername', 'nombre de usuario', 'user', 'author', 'autor'],
  comentario: ['comment', 'comentario', 'text', 'texto', 'message', 'mensaje'],
  fecha: ['date', 'fecha', 'timestamp', 'time', 'created', 'creado'],
  link: ['url', 'link', 'permalink', 'enlace']
};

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

registrar('importar', 'Importar', el => {
  el.innerHTML = `
    <h2>Importar comentarios</h2>
    <p class="mut">Bajá el Excel de ExportComments, elegí de qué cuenta son los comentarios y subilo acá.</p>
    <label>¿De qué cuenta son los comentarios?
      <input id="origen" list="origenes" placeholder="OSDE, Swiss Medical, Apross…" autocomplete="off"></label>
    <datalist id="origenes">${ORIGENES.map(o => `<option value="${o}">`).join('')}</datalist>
    <label>Archivo (.xlsx o .csv)<input id="archivo" type="file" accept=".xlsx,.xls,.csv"></label>
    <div id="resumen"></div>`;

  $('#archivo', el).addEventListener('change', async e => {
    const file = e.target.files[0];
    const origen = $('#origen', el).value.trim();
    const out = $('#resumen', el);
    if (!file) return;
    if (!origen) { toast('Primero escribí de qué cuenta son los comentarios'); e.target.value = ''; return; }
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
      const esQueja = armarDetector(await cargarPalabras());
      const unicos = new Map();
      for (const f of filas) {
        const usuario = limpiarUsuario(f[col.usuario]);
        if (!usuario) continue;
        const fila = {
          usuario, origen,
          comentario: String(f[col.comentario] ?? '').trim(),
          fecha_comentario: col.fecha ? aFecha(f[col.fecha]) : null,
          link: col.link ? String(f[col.link] ?? '') : null
        };
        fila.es_queja = esQueja(fila.comentario);
        const previo = unicos.get(usuario);
        if (!previo || (!previo.es_queja && fila.es_queja)) unicos.set(usuario, fila);
      }
      const yaEstan = new Set((await traerTodo((a, b) => sb.from('contactos').select('usuario').order('id').range(a, b))).map(x => x.usuario));
      const nuevos = [...unicos.values()].filter(f => !yaEstan.has(f.usuario));
      const quejas = nuevos.filter(f => f.es_queja).length;
      out.innerHTML = `
        <div class="card">
          <div class="num">${quejas} <span class="mut">quejas nuevas</span></div>
          <p class="mut">Filas del archivo: ${filas.length} · Usuarios distintos: ${unicos.size} ·
          Ya estaban cargados: ${unicos.size - nuevos.length} · Nuevos a guardar: ${nuevos.length}</p>
          <p class="mut">Columnas usadas: usuario = ${esc(col.usuario)}, comentario = ${esc(col.comentario)}${col.fecha ? ', fecha = ' + esc(col.fecha) : ''}${col.link ? ', link = ' + esc(col.link) : ''}</p>
          <button id="guardar" class="btn" ${nuevos.length ? '' : 'disabled'}>Guardar ${nuevos.length} contactos</button>
        </div>`;
      $('#guardar', out).onclick = async ev => {
        ev.target.disabled = true; ev.target.textContent = 'Guardando…';
        for (let i = 0; i < nuevos.length; i += 500) {
          const { error } = await sb.from('contactos').insert(nuevos.slice(i, i + 500));
          if (error) { toast('Error al guardar: ' + error.message); ev.target.disabled = false; ev.target.textContent = 'Reintentar'; return; }
        }
        out.innerHTML = `<div class="card"><strong>Listo.</strong> Se guardaron ${nuevos.length} contactos (${quejas} con queja). Revisalos en la pestaña Filtro.</div>`;
        e.target.value = '';
      };
    } catch (err) {
      out.innerHTML = `<div class="aviso">No pude leer el archivo: ${esc(err.message)}</div>`;
    }
  });
});
