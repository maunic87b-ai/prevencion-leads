// Pantalla 3: escribirle a los contactos de a uno, a mano (copia el mensaje y abre su Instagram).
import { sb, $, esc, registrar, toast, traerCuentas, cuentaActivaId, activarCuenta, dispositivo, etiquetaTipo } from './core.js';
import { estadoCupo, inicioHoy } from './cupos.js';

const sortear = lista => lista[Math.floor(Math.random() * lista.length)];

function copiarViejo(texto) {
  const t = document.createElement('textarea');
  t.value = texto; t.style.cssText = 'position:fixed;opacity:0';
  document.body.append(t); t.select();
  let ok = false; try { ok = document.execCommand('copy'); } catch { /* sin permiso */ }
  t.remove(); return ok;
}
const copiar = texto => navigator.clipboard?.writeText
  ? navigator.clipboard.writeText(texto).then(() => true, () => copiarViejo(texto))
  : Promise.resolve(copiarViejo(texto));

registrar('enviar', 'Enviar', async el => {
  let cuenta, estado, contacto, mensaje, mensajes = [];
  const claveConfirma = () => `conf-${cuenta.id}`;

  async function pintar() {
    const id = cuentaActivaId();
    const cuentas = await traerCuentas(true);
    cuenta = cuentas.find(c => c.id === id);
    if (!cuenta) return elegirCuenta(cuentas);
    el.innerHTML = `
      <h2>Enviar</h2>
      <div id="cupo"></div>
      <label class="check"><input type="checkbox" id="confirma">
        <span>Instagram está abierto con la cuenta <strong>${esc(cuenta.nombre)}${cuenta.usuario ? ' (@' + esc(cuenta.usuario) + ')' : ''}</strong></span></label>
      <div id="zona"></div>`;
    $('#confirma', el).checked = sessionStorage.getItem(claveConfirma()) === '1';
    $('#confirma', el).onchange = e => { sessionStorage.setItem(claveConfirma(), e.target.checked ? '1' : '0'); siguiente(); };
    const { data } = await sb.from('mensajes').select('id,texto,tipo').eq('activo', true);
    mensajes = data ?? [];
    await refrescarCupo();
    siguiente();
  }

  function elegirCuenta(cuentas) {
    el.innerHTML = `<h2>Enviar</h2><p>¿Con qué cuenta de Instagram vas a trabajar en este dispositivo?</p>` +
      cuentas.map(c => `<button class="btn grande" data-id="${c.id}" style="background:${esc(c.color)}">${esc(c.nombre)}${c.usuario ? ' (@' + esc(c.usuario) + ')' : ''}</button>`).join('');
    el.onclick = e => { const b = e.target.closest('button[data-id]'); if (b) { el.onclick = null; activarCuenta(Number(b.dataset.id)); pintar(); } };
  }

  async function refrescarCupo() {
    const { data, error } = await sb.from('envios').select('enviado_at').eq('cuenta_id', cuenta.id).gte('enviado_at', inicioHoy().toISOString());
    if (error) { toast(error.message); return; }
    estado = estadoCupo(cuenta, data.map(x => x.enviado_at));
    const a = estado.actual;
    $('#cupo', el).innerHTML = `
      <div class="card"><div class="fila entre">
        <div class="num">${estado.hoy}<small> / ${estado.limite} hoy</small></div>
        ${a ? `<div class="mut">Franja ${esc(a.desde)}–${esc(a.hasta)}: ${a.usados}/${a.cupo}</div>` : ''}</div>
        ${estado.ok ? '' : `<div class="aviso">${esc(estado.motivo)} Retomás ${esc(estado.retoma)}.</div>`}</div>`;
  }

  function elegirMensaje() {
    const delTipo = mensajes.filter(m => m.tipo === (contacto.tipo ?? 'queja'));
    const pool = delTipo.length ? delTipo : mensajes;
    if (!pool.length) { mensaje = null; return; }
    const otros = pool.filter(m => m.id !== mensaje?.id);
    mensaje = sortear(otros.length ? otros : pool);
  }
  const textoFinal = () => mensaje.texto.replaceAll('{usuario}', contacto.usuario);

  async function siguiente() {
    const zona = $('#zona', el);
    contacto = null;
    if (!estado?.ok) { zona.innerHTML = ''; return; }
    if (!$('#confirma', el).checked) { zona.innerHTML = '<p class="mut">Abrí Instagram con esa cuenta y marcá la casilla para empezar.</p>'; return; }
    zona.innerHTML = '<p class="mut">Buscando el próximo…</p>';
    const { data, error } = await sb.rpc('tomar_siguiente', { p_cuenta: cuenta.id });
    if (error) { zona.innerHTML = `<div class="aviso">${esc(error.message)}</div>`; return; }
    if (!data?.id) { zona.innerHTML = '<div class="card">No quedan contactos para escribir. Importá más comentarios.</div>'; return; }
    contacto = data; mensaje = null; elegirMensaje();
    pintarContacto();
  }

  function pintarContacto() {
    $('#zona', el).innerHTML = `
      <div class="card">
        <div class="fila entre"><strong>@${esc(contacto.usuario)}</strong>
          <span class="badge ${contacto.tipo ?? ''}">${etiquetaTipo(contacto.tipo)}</span></div>
        <p class="mut">${esc(contacto.origen ?? '')}</p>
        <p class="coment">${esc(contacto.comentario)}</p>
      </div>
      ${mensaje ? `<div class="card"><div class="mut">Mensaje que se va a copiar</div>
        <p id="msg" class="msg">${esc(textoFinal())}</p>
        <button id="otro" class="btn sec chico">Otro mensaje</button></div>`
        : '<div class="aviso">No hay mensajes activos. Cargalos en la pestaña Mensajes.</div>'}
      <button id="abrir" class="btn grande" ${mensaje ? '' : 'disabled'}>1. Copiar y abrir Instagram</button>
      <button id="hecho" class="btn grande ok">2. Ya lo escribí ✓</button>
      <button id="descartar" class="btn grande sec">No sirve, descartar</button>`;
  }

  el.addEventListener('click', async e => {
    const b = e.target.closest('button[id]');
    if (!b || !contacto) return;
    if (b.id === 'otro') { elegirMensaje(); $('#msg', el).textContent = textoFinal(); return; }
    if (b.id === 'abrir') {
      // Todo en el mismo toque, para que el celular no bloquee la ventana ni el copiado.
      const copiado = copiar(textoFinal());
      window.open(`https://www.instagram.com/${encodeURIComponent(contacto.usuario)}/`, '_blank', 'noopener');
      copiado.then(ok => toast(ok ? 'Mensaje copiado: pegalo en Instagram' : 'No pude copiar: copiá el texto a mano'));
      return;
    }
    if (b.id !== 'hecho' && b.id !== 'descartar') return;
    el.querySelectorAll('#zona button').forEach(x => { x.disabled = true; });
    if (b.id === 'descartar') {
      const { error } = await sb.from('contactos').update({ estado: 'descartado', cuenta_id: null, tomado_at: null }).eq('id', contacto.id);
      if (error) { toast(error.message); return pintarContacto(); }
      return siguiente();
    }
    const { error } = await sb.from('contactos').update({ estado: 'escrito', escrito_at: new Date().toISOString() }).eq('id', contacto.id);
    if (error) { toast(error.message); return pintarContacto(); }
    const r = await sb.from('envios').insert({ contacto_id: contacto.id, cuenta_id: cuenta.id, mensaje_id: mensaje?.id ?? null, dispositivo: dispositivo() });
    if (r.error) toast('Se marcó como escrito pero no se contó: ' + r.error.message);
    await refrescarCupo();
    siguiente();
  });

  await pintar();
}, '📤');
