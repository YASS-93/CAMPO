const STORES = ['clientes', 'visitas', 'fotos', 'manuales', 'pendientes', 'partes'];
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------- Base de datos local (IndexedDB) ---------- */
let db;
const openDB = () => new Promise((res, rej) => {
  const r = indexedDB.open('campo', 1);
  r.onupgradeneeded = () => STORES.forEach(s => {
    if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s, { keyPath: 'id', autoIncrement: true });
  });
  r.onsuccess = () => res(r.result);
  r.onerror = () => rej(r.error);
});
const tx = (store, mode, fn) => new Promise((res, rej) => {
  const t = db.transaction(store, mode);
  const req = fn(t.objectStore(store));
  t.oncomplete = () => res(req.result);
  t.onerror = () => rej(t.error);
});
const getAll = s => tx(s, 'readonly', st => st.getAll());
const save = (s, o) => tx(s, 'readwrite', st => st.put(o));
const remove = (s, id) => tx(s, 'readwrite', st => st.delete(id));

/* ---------- Secciones ---------- */
const SECTIONS = {
  clientes: { label: 'Clientes', render: renderClientes, add: () => editCliente() },
  visitas: { label: 'Visitas', empty: 'Aquí registrarás cada visita: fecha, qué hiciste y qué queda pendiente.' },
  fotos: { label: 'Fotos', empty: 'Aquí se guardarán las fotos, ordenadas por cliente y visita.' },
  manuales: { label: 'Manuales', empty: 'Aquí guardarás los manuales por modelo de central, disponibles sin conexión.' },
  pendientes: { label: 'Pendientes', empty: 'Aquí apuntarás tareas y recordatorios por cliente.' },
  partes: { label: 'Partes', empty: 'Aquí crearás partes de trabajo en PDF.' }
};

async function show() {
  const key = SECTIONS[location.hash.slice(1)] ? location.hash.slice(1) : 'clientes';
  const sec = SECTIONS[key];
  document.querySelectorAll('#tabs a').forEach(a =>
    a.toggleAttribute('aria-current', a.dataset.key === key) || a.removeAttribute('aria-current'));
  document.querySelectorAll('#tabs a').forEach(a => {
    if (a.dataset.key === key) a.setAttribute('aria-current', 'page');
  });
  $('#fab').hidden = !sec.add;
  $('#fab').onclick = sec.add || null;
  const view = $('#view');
  if (sec.render) await sec.render(view);
  else view.innerHTML = `<p class="empty">${esc(sec.empty)}</p>`;
}

/* ---------- Clientes ---------- */
async function renderClientes(view) {
  const items = (await getAll('clientes')).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  view.innerHTML = `<input type="search" id="q" placeholder="Buscar cliente" aria-label="Buscar cliente"><ul class="list" id="list"></ul>`;
  const list = $('#list', view);
  const draw = (q = '') => {
    const f = items.filter(c => [c.nombre, c.direccion, c.contacto, c.central].join(' ').toLowerCase().includes(q.toLowerCase()));
    list.innerHTML = f.length
      ? f.map(c => `<li><button class="row" data-id="${c.id}"><strong>${esc(c.nombre)}</strong>${c.direccion ? `<span>${esc(c.direccion)}</span>` : ''}${c.central ? `<em>${esc(c.central)}</em>` : ''}</button></li>`).join('')
      : `<li class="empty">${items.length ? 'Ningún cliente coincide con la búsqueda.' : 'Aún no hay clientes. Pulsa + para añadir el primero.'}</li>`;
  };
  draw();
  $('#q', view).oninput = e => draw(e.target.value);
  list.onclick = e => {
    const b = e.target.closest('.row');
    if (b) editCliente(items.find(c => c.id == b.dataset.id));
  };
}

const FIELDS = ['nombre', 'direccion', 'contacto', 'telefono', 'central', 'notas'];
function editCliente(c = {}) {
  const f = $('#form');
  f.reset();
  FIELDS.forEach(k => { f.elements[k].value = c[k] ?? ''; });
  f.dataset.id = c.id ?? '';
  $('#del').hidden = !c.id;
  $('#dlg-title').textContent = c.id ? 'Editar cliente' : 'Nuevo cliente';
  $('#dlg').showModal();
}
$('#form').onsubmit = async e => {
  e.preventDefault();
  const f = e.target;
  const o = Object.fromEntries(new FormData(f));
  if (f.dataset.id) o.id = Number(f.dataset.id);
  await save('clientes', o);
  $('#dlg').close();
  show();
};
$('#cancel').onclick = () => $('#dlg').close();
$('#del').onclick = async () => {
  const id = Number($('#form').dataset.id);
  if (id && confirm('¿Eliminar este cliente?')) {
    await remove('clientes', id);
    $('#dlg').close();
    show();
  }
};

/* ---------- Exportar ---------- */
$('#export').onclick = async () => {
  const data = {};
  for (const s of STORES) data[s] = await getAll(s);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
  a.download = `campo-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
};

/* ---------- Arranque ---------- */
(async () => {
  db = await openDB();
  navigator.storage?.persist?.();
  $('#tabs').innerHTML = Object.entries(SECTIONS).map(([k, s]) => `<a href="#${k}" data-key="${k}">${s.label}</a>`).join('');
  window.onhashchange = show;
  show();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
})();
