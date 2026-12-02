// Arranque: login, menú, cartel de cuenta y carga de pantallas.
import { sb, $, esc, vistas, toast, configurado, traerCuentas, cuentaActivaId } from './core.js';

const PANTALLAS = ['importar', 'filtro', 'enviar', 'mensajes', 'cuentas', 'seguimiento', 'stats'];
let iniciada = false;

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

function mostrar(id) {
  if (!vistas.has(id)) return;
  document.querySelectorAll('#nav button').forEach(b => b.classList.toggle('on', b.dataset.id === id));
  history.replaceState(null, '', '#' + id);
  // Cada pantalla se dibuja en un contenedor nuevo, así no arrastra eventos de la anterior.
  const cont = document.createElement('div');
  const vista = $('#vista');
  vista.replaceChildren(cont);
  vista.scrollTop = 0;
  vistas.get(id).render(cont);
}

// Cartel de arriba: con qué cuenta de Instagram trabaja este dispositivo.
async function pintarBarra() {
  const barra = $('#barra');
  try {
    const c = (await traerCuentas()).find(x => x.id === cuentaActivaId());
    barra.innerHTML = c
      ? `<button class="banner" style="--c:${esc(c.color)}">Trabajando con <strong>${esc(c.nombre)}</strong>${c.usuario ? ` (@${esc(c.usuario)})` : ''}<span>cambiar</span></button>`
      : '<button class="banner vacio">Elegí con qué cuenta vas a trabajar<span>elegir</span></button>';
    $('.banner', barra).onclick = () => mostrar('cuentas');
  } catch { barra.innerHTML = ''; }
}

async function iniciar() {
  $('#login').hidden = true;
  $('#app').hidden = false;
  if (iniciada) return;
  iniciada = true;
  for (const p of PANTALLAS) {
    try { await import(`./${p}.js`); } catch (e) { console.debug('pantalla no disponible:', p, e); }
  }
  const nav = $('#nav');
  nav.innerHTML = [...vistas].map(([id, v]) => `<button data-id="${id}"><span class="ic">${v.icono}</span><span>${esc(v.titulo)}</span></button>`).join('');
  nav.onclick = e => { const b = e.target.closest('button'); if (b) mostrar(b.dataset.id); };
  window.addEventListener('cuenta', pintarBarra);
  pintarBarra();
  const inicial = location.hash.slice(1);
  mostrar(vistas.has(inicial) ? inicial : [...vistas.keys()][0]);
}

function pedirLogin() {
  iniciada = false;
  $('#app').hidden = true;
  $('#login').hidden = false;
  const aviso = $('#aviso');
  aviso.hidden = configurado;
  aviso.textContent = 'Falta pegar la URL y la clave de Supabase en config.js';
}

// Con el teclado abierto se esconde el menú de abajo (así no tapa lo que escribís).
const escribible = el => el.matches?.('textarea, input:not([type=checkbox]):not([type=radio]):not([type=file]):not([type=color])');
document.addEventListener('focusin', e => { if (escribible(e.target)) document.body.classList.add('tecleando'); });
document.addEventListener('focusout', () => setTimeout(() => {
  if (!escribible(document.activeElement ?? document.body)) document.body.classList.remove('tecleando');
}, 120));

$('#loginForm').addEventListener('submit', async e => {
  e.preventDefault();
  const { error } = await sb.auth.signInWithPassword({ email: $('#email').value.trim(), password: $('#clave').value });
  if (error) toast('Email o contraseña incorrectos');
});
$('#salir').addEventListener('click', () => sb.auth.signOut());

sb.auth.onAuthStateChange((_ev, sesion) => { sesion ? iniciar() : pedirLogin(); });
sb.auth.getSession().then(({ data }) => { if (!data.session) pedirLogin(); });
