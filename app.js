const STORES = ['clientes', 'visitas', 'fotos', 'manuales', 'pendientes', 'partes'];
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const hoy = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const fmt = f => f ? new Date(f + 'T00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
const porNombre = (a, b) => a.nombre.localeCompare(b.nombre, 'es');
const nombreDe = (m, id) => m.get(id)?.nombre ?? 'Cliente eliminado';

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
  visitas: { label: 'Visitas', render: renderVisitas, add: () => editVisita() },
  fotos: { label: 'Fotos', render: renderFotos },
  manuales: { label: 'Manuales', empty: 'Aquí guardarás los manuales por modelo de central, disponibles sin conexión.' },
  pendientes: { label: 'Pendientes', empty: 'Aquí apuntarás tareas y recordatorios por cliente.' },
  partes: { label: 'Partes', empty: 'Aquí crearás partes de trabajo en PDF.' }
};

const DECOR = {
  clientes: { led: '#3DDC84', icon: '<path d="M12 3l8 3v6c0 4.5-3.2 8-8 9-4.8-1-8-4.5-8-9V6l8-3z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>' },
  visitas: { led: '#4CC3FF', icon: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>' },
  fotos: { led: '#F6B02A', icon: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>' },
  manuales: { led: '#4CC3FF', icon: '<path d="M5 4h10a3 3 0 013 3v13H8a3 3 0 01-3-3V4z"/><path d="M8 17h10"/>' },
  pendientes: { led: '#FF4B2B', icon: '<path d="M6 17v-6a6 6 0 1112 0v6l2 2H4l2-2z"/><path d="M10 21h4"/>' },
  partes: { led: '#3DDC84', icon: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h6"/>' }
};

async function show() {
  const key = SECTIONS[location.hash.slice(1)] ? location.hash.slice(1) : 'clientes';
  const sec = SECTIONS[key];
  document.querySelectorAll('#tabs a').forEach(a => {
    if (a.dataset.key === key) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  $('#fab').hidden = !sec.add;
  $('#fab').onclick = sec.add || null;
  const view = $('#view');
  view.style.setProperty('--led', DECOR[key].led);
  if (sec.render) await sec.render(view);
  else view.innerHTML = `<p class="empty">${esc(sec.empty)}</p>`;
}

/* ---------- Clientes ---------- */
async function renderClientes(view) {
  const items = (await getAll('clientes')).sort(porNombre);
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

/* ---------- Fotos: reducir tamaño antes de guardar ---------- */
async function reducir(file, max = 1600) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * k);
    c.height = Math.round(img.naturalHeight * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return await new Promise(r => c.toBlob(b => r(b || file), 'image/jpeg', 0.82));
  } catch { return file; }
  finally { URL.revokeObjectURL(url); }
}

/* ---------- Visitas ---------- */
async function renderVisitas(view) {
  const [visitas, clientes, fotos] = await Promise.all([getAll('visitas'), getAll('clientes'), getAll('fotos')]);
  const cl = new Map(clientes.map(c => [c.id, c]));
  const n = {};
  fotos.forEach(p => { n[p.visitaId] = (n[p.visitaId] || 0) + 1; });
  visitas.sort((a, b) => (b.fecha || '').localeCompare(a.fecha || '') || b.id - a.id);
  view.innerHTML = `<input type="search" id="q" placeholder="Buscar visita" aria-label="Buscar visita"><ul class="list" id="list"></ul>`;
  const list = $('#list', view);
  const draw = (q = '') => {
    const f = visitas.filter(v => [nombreDe(cl, v.clienteId), v.motivo, v.trabajo, v.pendiente].join(' ').toLowerCase().includes(q.toLowerCase()));
    list.innerHTML = f.length
      ? f.map(v => `<li><button class="row" data-id="${v.id}"><strong>${esc(nombreDe(cl, v.clienteId))}</strong><span class="fecha">${esc(fmt(v.fecha))}</span>${v.motivo ? `<span>${esc(v.motivo)}</span>` : ''}${v.pendiente ? `<em class="warn">Pendiente: ${esc(v.pendiente)}</em>` : ''}${n[v.id] ? `<span>${n[v.id]} ${n[v.id] === 1 ? 'foto' : 'fotos'}</span>` : ''}</button></li>`).join('')
      : `<li class="empty">${visitas.length ? 'Ninguna visita coincide con la búsqueda.' : 'Aún no hay visitas. Pulsa + para registrar la primera.'}</li>`;
  };
  draw();
  $('#q', view).oninput = e => draw(e.target.value);
  list.onclick = e => {
    const b = e.target.closest('.row');
    if (b) editVisita(visitas.find(v => v.id == b.dataset.id));
  };
}

let existentes = [], nuevas = [], quitar = new Set(), urlsMini = [];
function dibujarMiniaturas() {
  urlsMini.forEach(u => URL.revokeObjectURL(u));
  urlsMini = [];
  const u = b => { const x = URL.createObjectURL(b); urlsMini.push(x); return x; };
  const html = [
    ...existentes.filter(p => !quitar.has(p.id)).map(p => `<div class="thumb"><img src="${u(p.blob)}" alt=""><button type="button" data-k="e${p.id}" aria-label="Quitar foto">×</button></div>`),
    ...nuevas.map((b, i) => `<div class="thumb"><img src="${u(b)}" alt=""><button type="button" data-k="n${i}" aria-label="Quitar foto">×</button></div>`)
  ];
  $('#thumbs').innerHTML = html.join('');
}
$('#thumbs').onclick = e => {
  const b = e.target.closest('button');
  if (!b) return;
  const k = b.dataset.k;
  if (k[0] === 'e') quitar.add(Number(k.slice(1))); else nuevas.splice(Number(k.slice(1)), 1);
  dibujarMiniaturas();
};
$('#fotos-input').onchange = async e => {
  for (const file of e.target.files) nuevas.push(await reducir(file));
  e.target.value = '';
  dibujarMiniaturas();
};

async function editVisita(v = {}) {
  const clientes = (await getAll('clientes')).sort(porNombre);
  if (!clientes.length) { alert('Primero crea un cliente en la pestaña Clientes.'); return; }
  const f = $('#form-visita');
  f.reset();
  f.elements.clienteId.innerHTML = clientes.map(c => `<option value="${c.id}">${esc(c.nombre)}</option>`).join('');
  f.elements.clienteId.value = v.clienteId ?? clientes[0].id;
  f.elements.fecha.value = v.fecha ?? hoy();
  ['motivo', 'trabajo', 'pendiente'].forEach(k => { f.elements[k].value = v[k] ?? ''; });
  f.dataset.id = v.id ?? '';
  nuevas = []; quitar = new Set();
  existentes = v.id ? (await getAll('fotos')).filter(p => p.visitaId === v.id) : [];
  dibujarMiniaturas();
  $('#del-visita').hidden = !v.id;
  $('#dlg-visita-title').textContent = v.id ? 'Editar visita' : 'Nueva visita';
  $('#dlg-visita').showModal();
}
$('#form-visita').onsubmit = async e => {
  e.preventDefault();
  const f = e.target;
  const o = { clienteId: Number(f.elements.clienteId.value), fecha: f.elements.fecha.value };
  ['motivo', 'trabajo', 'pendiente'].forEach(k => { o[k] = f.elements[k].value; });
  if (f.dataset.id) o.id = Number(f.dataset.id);
  const key = await save('visitas', o);
  const vid = o.id ?? key;
  for (const id of quitar) await remove('fotos', id);
  for (const p of existentes) {
    if (!quitar.has(p.id) && p.clienteId !== o.clienteId) await save('fotos', { ...p, clienteId: o.clienteId });
  }
  for (const blob of nuevas) await save('fotos', { clienteId: o.clienteId, visitaId: vid, fecha: o.fecha, blob });
  $('#dlg-visita').close();
  show();
};
$('#cancel-visita').onclick = () => $('#dlg-visita').close();
$('#del-visita').onclick = async () => {
  const id = Number($('#form-visita').dataset.id);
  if (id && confirm('¿Eliminar esta visita y sus fotos?')) {
    for (const p of (await getAll('fotos')).filter(p => p.visitaId === id)) await remove('fotos', p.id);
    await remove('visitas', id);
    $('#dlg-visita').close();
    show();
  }
};

/* ---------- Fotos (galería) ---------- */
let urlsGrid = [], fotoAbierta = null;
async function renderFotos(view) {
  const [fotos, clientes] = await Promise.all([getAll('fotos'), getAll('clientes')]);
  const cl = new Map(clientes.map(c => [c.id, c]));
  const conFotos = clientes.filter(c => fotos.some(p => p.clienteId === c.id)).sort(porNombre);
  view.innerHTML = fotos.length
    ? `<select id="fcl" aria-label="Filtrar por cliente"><option value="">Todos los clientes</option>${conFotos.map(c => `<option value="${c.id}">${esc(c.nombre)}</option>`).join('')}</select><div class="grid" id="grid"></div>`
    : `<p class="empty">Aún no hay fotos. Se añaden al registrar o editar una visita.</p>`;
  if (!fotos.length) return;
  const draw = () => {
    urlsGrid.forEach(u => URL.revokeObjectURL(u));
    urlsGrid = [];
    const q = $('#fcl').value;
    const f = fotos.filter(p => !q || p.clienteId == q).sort((a, b) => (b.fecha || '').localeCompare(a.fecha || '') || b.id - a.id);
    $('#grid').innerHTML = f.map(p => {
      const u = URL.createObjectURL(p.blob);
      urlsGrid.push(u);
      return `<button class="th" data-id="${p.id}" aria-label="Ver foto"><img src="${u}" alt="Foto de ${esc(nombreDe(cl, p.clienteId))}"></button>`;
    }).join('');
  };
  draw();
  $('#fcl').onchange = draw;
  $('#grid').onclick = e => {
    const b = e.target.closest('.th');
    if (!b) return;
    fotoAbierta = fotos.find(p => p.id == b.dataset.id);
    $('#vimg').src = b.querySelector('img').src;
    $('#vinfo').textContent = `${nombreDe(cl, fotoAbierta.clienteId)}, ${fmt(fotoAbierta.fecha)}`;
    $('#viewer').showModal();
  };
}
$('#vclose').onclick = () => $('#viewer').close();
$('#vdel').onclick = async () => {
  if (fotoAbierta && confirm('¿Eliminar esta foto?')) {
    await remove('fotos', fotoAbierta.id);
    $('#viewer').close();
    show();
  }
};

/* ---------- Exportar ---------- */
const aDataURL = b => new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(b); });
$('#export').onclick = async () => {
  const data = {};
  for (const s of STORES) {
    let rows = await getAll(s);
    if (s === 'fotos') rows = await Promise.all(rows.map(async p => ({ ...p, blob: await aDataURL(p.blob) })));
    data[s] = rows;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
  a.download = `campo-${hoy()}.json`;
  a.click();
};

/* ---------- Arranque ---------- */
(async () => {
  db = await openDB();
  navigator.storage?.persist?.();
  $('#tabs').innerHTML = Object.entries(SECTIONS).map(([k, s]) => `<a href="#${k}" data-key="${k}" style="--led:${DECOR[k].led}"><svg viewBox="0 0 24 24" aria-hidden="true">${DECOR[k].icon}</svg>${s.label}</a>`).join('');
  window.onhashchange = show;
  show();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
})();
