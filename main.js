// Arranque: login, menú y carga de pantallas.
import { sb, $, vistas, toast, configurado } from './core.js';

const PANTALLAS = ['importar', 'filtro', 'enviar', 'mensajes', 'cuentas', 'seguimiento', 'stats'];
let iniciada = false;

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

function mostrar(id) {
  if (!vistas.has(id)) return;
  document.querySelectorAll('#nav button').forEach(b => b.classList.toggle('on', b.dataset.id === id));
  history.replaceState(null, '', '#' + id);
  const el = $('#vista');
  el.innerHTML = '';
  vistas.get(id).render(el);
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
  nav.innerHTML = [...vistas].map(([id, v]) => `<button data-id="${id}">${v.titulo}</button>`).join('');
  nav.onclick = e => { const b = e.target.closest('button'); if (b) mostrar(b.dataset.id); };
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

$('#loginForm').addEventListener('submit', async e => {
  e.preventDefault();
  const { error } = await sb.auth.signInWithPassword({ email: $('#email').value.trim(), password: $('#clave').value });
  if (error) toast('Email o contraseña incorrectos');
});
$('#salir').addEventListener('click', () => sb.auth.signOut());

sb.auth.onAuthStateChange((_ev, sesion) => { sesion ? iniciar() : pedirLogin(); });
sb.auth.getSession().then(({ data }) => { if (!data.session) pedirLogin(); });
