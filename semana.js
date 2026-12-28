/* Santino Pedidos · «Mi semana» (20-dic-2026, migración 0135).
   Pedido de Harold: «que todos planifiquen su semana ahí». Una vista corta por día, de lunes a domingo, que junta los Objetivos con fecha,
   los despachos, entregas, instalaciones, retiros y visitas que salen del pedido y de los movimientos, y el trabajo del taller con fecha.
   Cada línea lleva su etiqueta (Despacho Santiago, Despacho región, Instalación, Retiro, Visita, Taller, Objetivo) y se despliega al tocarla.
   Alexis ve el plan completo (lo suyo con rótulo «Tuyo» y trazo azul; lo de los chicos con trazo gris rayado), Alex y Amador solo lo suyo y lo del
   equipo Proyectos, Harold todo con filtro por persona. Nunca muestra montos, saldos ni contactos de clientes; sí la dirección de cada despacho o instalación (Harold, 21-dic-2026).
   Se usa desde la app (index.html, #/otros/semana) y desde la vista Taller (taller.html). Sin dependencias: recibe sb y esc en las opciones.
   Colores del Manual de Marca: azul #0081A6, gris #474747 y blanco. */
'use strict';

const SEMS = { desde: null, filtro: 'todos', abiertas: new Set(), cerradas: new Set() };
const SEM_DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
const SEM_MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const semDate = f => new Date(f + 'T12:00:00');
const semISO = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const semSumar = (f, n) => { const d = semDate(f); d.setDate(d.getDate() + n); return semISO(d); };
const semDiaMes = f => { const d = semDate(f); return `${d.getDate()} ${SEM_MESES[d.getMonth()]}`; };
// Nombre corto de persona: nombre y primer apellido; las empresas quedan enteras
const semCorto = n => { n = (n || '').trim(); if (!n) return ''; if (/spa|ltda|eirl|s\.a\.|estudio|inmobiliaria|constructora|sociedad|empresa/i.test(n)) return n.length > 26 ? n.slice(0, 25) + '…' : n; const t = n.split(/\s+/); return t.slice(0, 2).join(' '); };

const SEM_CSS = `<style id="sem-css">
.sm{font-size:var(--sm-fs,15px);line-height:1.35;color:#161616}
.sm *{box-sizing:border-box;min-width:0}
.sm-nav{display:flex;align-items:center;gap:6px;margin:0 0 8px}
.sm-nav button{min-height:44px;min-width:44px;border:1.5px solid #0081A6;background:#fff;color:#0081A6;border-radius:10px;font:inherit;font-weight:700;cursor:pointer;padding:0 10px}
.sm-nav button.hoy{background:#0081A6;color:#fff}
.sm-nav .sm-rango{flex:1;text-align:center;font-weight:800;font-size:1.06em}
.sm-nav .sm-rango small{display:block;font-weight:400;color:#474747;font-size:.8em}
.sm-filtro{display:flex;gap:6px;overflow-x:auto;margin:0 0 8px;padding-bottom:2px;-webkit-overflow-scrolling:touch}
.sm-filtro button{flex:none;min-height:38px;border:1.5px solid #474747;background:#fff;color:#474747;border-radius:19px;font:inherit;font-size:.92em;padding:0 13px;cursor:pointer}
.sm-filtro button.on{background:#474747;color:#fff}
.sm-dia{background:#fff;border:1.5px solid #d4d4d4;border-radius:14px;margin:0 0 8px;overflow:hidden}
.sm-dia>summary{list-style:none;display:flex;align-items:center;gap:8px;min-height:46px;padding:6px 12px;cursor:pointer;font-weight:800}
.sm-dia>summary::-webkit-details-marker{display:none}
.sm-dia>summary .n{margin-left:auto;font-weight:700;font-size:.85em;color:#474747;background:#f2f2f2;border-radius:12px;padding:1px 9px}
.sm-dia>summary .h{font-size:.72em;background:#0081A6;color:#fff;border-radius:8px;padding:1px 7px;font-weight:700}
.sm-dia.hoy{border-color:#0081A6;border-width:2px}
.sm-dia.hoy>summary{background:#0081A61a;color:#0081A6}
.sm-dia.pasado>summary{color:#474747;font-weight:600}
.sm-libre{padding:2px 14px 10px;color:#474747;font-size:.9em}
.sm-it{border-top:1px solid #ececec;position:relative}
.sm-it>summary{list-style:none;display:block;padding:7px 12px 8px 15px;cursor:pointer;min-height:48px}
.sm-r1{display:flex;align-items:center;gap:7px;margin:0 0 3px}
.sm-r1 .sm-sub{display:inline;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sm-it>summary::-webkit-details-marker{display:none}
.sm-it::before{content:"";position:absolute;left:0;top:0;bottom:0;width:5px;background:transparent}
.sm-it.a::before{background:#0081A6}
.sm-it.c::before{background:repeating-linear-gradient(135deg,#474747 0 3px,#fff 3px 6px)}
.sm-it.h::before{background:#474747}
.sm-it.o::before{background:#d4d4d4;width:3px}
.sm-etq{font-size:.7em;font-weight:800;text-transform:uppercase;letter-spacing:.02em;border-radius:7px;padding:2px 7px;white-space:nowrap;border:1.5px solid #474747;color:#474747;background:#fff}
.sm-dia .fe{font-size:.75em;font-weight:800;color:#0081A6;margin-left:6px;white-space:nowrap}
.sm-eqp>summary{list-style:none;cursor:pointer;padding:10px 14px;font-weight:700;color:#474747;border-top:1.5px solid #e4e4e4;background:#fafafa}
.sm-eqp>summary::-webkit-details-marker{display:none}
.sm-eqp>summary::after{content:' ▾'}
.sm-eqp[open]>summary::after{content:' ▴'}
.sm-err2{color:#474747;font-weight:600}
.sm-det button[data-sem-hecho]{min-height:48px;padding:0 18px;border:2px solid #0081A6;background:#fff;color:#0081A6;border-radius:10px;font:inherit;font-weight:700;cursor:pointer}
.sm-etq.n{min-width:1.9em;text-align:center;padding:2px 6px}
.sm-etq.d{border-color:#0081A6;color:#0081A6}
.sm-etq.i{background:#0081A6;border-color:#0081A6;color:#fff}
.sm-etq.t{background:#474747;border-color:#474747;color:#fff}
.sm-tx{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-weight:600;overflow-wrap:anywhere}
.sm-it[open] .sm-tx{display:block;-webkit-line-clamp:unset}
.sm-sub{font-weight:400;color:#474747;font-size:.84em}
.sm-rot{font-size:.74em;font-weight:800;color:#474747;border:1.5px solid #474747;border-radius:8px;padding:1px 7px;white-space:nowrap;margin-left:auto}
.sm-rot.tuyo{border-color:#0081A6;color:#0081A6}
.sm-it.hecha .sm-tx{text-decoration:line-through;color:#474747;font-weight:400}
.sm-it.hecha{opacity:.7}
.sm-det{padding:2px 14px 12px 15px;font-size:.92em;color:#161616}
.sm-det dl{display:grid;grid-template-columns:auto 1fr;gap:3px 12px;margin:0 0 6px}
.sm-det dt{color:#474747}
.sm-det dd{margin:0;font-weight:600;overflow-wrap:anywhere}
.sm-det p{margin:6px 0 0;white-space:pre-wrap}
.sm-det button[data-abrir-plano]{min-height:48px;padding:0 16px;border:2px solid #0081A6;background:#0081A6;color:#fff;border-radius:10px;font:inherit;font-weight:700;cursor:pointer}
.sm-det a{display:inline-block;margin-top:8px;color:#0081A6;font-weight:700}
.sm-nom{font-weight:400;color:#474747;font-size:.92em;overflow-wrap:anywhere}
.sn{font-size:1em;line-height:1.4}
.sm-det .sn p,.sn p{margin:7px 0 0;white-space:normal}
.sn .t{font-weight:800;margin-top:11px}
.sn ul{margin:3px 0 0;padding:0 0 0 1.15em}
.sn li{margin:3px 0 0;overflow-wrap:anywhere}
.sn ol{margin:6px 0 0;padding:0 0 0 1.35em}
.sn .dir{margin-top:9px;border:1.5px solid #0081A6;border-radius:12px;padding:9px 11px}
.sn .dir b{display:block;overflow-wrap:anywhere}
.sn .bts{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}
.sn a.bt,.sn button.bt{display:inline-flex;align-items:center;justify-content:center;min-height:46px;margin:0;padding:0 14px;border:2px solid #0081A6;background:#fff;color:#0081A6;border-radius:10px;font:inherit;font-weight:700;text-decoration:none;cursor:pointer}
.sn .dir a.bt{flex:1 1 118px}
.sn a.bt.l,.sn button.bt.l{background:#0081A6;color:#fff}
@media print{#visor-plano .vp-msg{display:none!important}}
.sm-msg{padding:18px;text-align:center;color:#474747}
.sm-err{padding:14px;color:#b3261e;font-weight:700}
</style>`;

function semFiltroOk(i, f) {
  if (f === 'todos') return true;
  if (i.quien === f) return true;
  return i.de === 'chicos' && (f === 'Mueblistas' || ((f === 'Alex' || f === 'Amador') && i.quien === 'Mueblistas'));
}
/* Feriados de Chile que importan al taller (los mismos de 00_Config/scripts/calendario_taller.py; se agregan cuando Harold los confirma) */
const SEM_FERIADOS = { '2026-12-08': 'Inmaculada', '2026-12-25': 'Navidad', '2027-01-01': 'Año Nuevo', '2027-03-26': 'Viernes Santo', '2027-03-27': 'Sábado Santo' };
/* Un objetivo que dice «instalar» al mismo cliente que una instalación del mismo día no se repite: va en UNA sola tarjeta
   (Harold, 20-dic-2026: «instalación, Algarrobo, David Campos, mueble de muro y puerta, salida, todo en una pura tarjeta»). */
const semNorm = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/* Un objetivo con la marca [pedido:W3179] en su detalle es la tarjeta de ese pedido ese día: la que sale sola del pedido (despacho, retiro, instalación) no se
   repite. Lo que va por agencia sin objetivo se junta en UNA tarjeta «Despachos Pullman Cargo» con los nombres de los clientes, sin ciudad (Harold, 21-dic-2026). */
const SEM_PULLMAN = 'Despachos Pullman Cargo';
function semEnlazar(items) {
  const fuera = new Set(), res = items.map(i => ({ ...i }));
  res.forEach(o => {
    if (o.etq !== 'Objetivo') return;
    const nros = [...String(o.nota || '').matchAll(/\[pedido:([^\]]+)\]/gi)].map(m => m[1].trim().toUpperCase());
    if (!nros.length) return;
    const suyos = nros.map(n => res.findIndex((x, k) => !fuera.has(k) && x.etq !== 'Objetivo' && x.etq !== 'Taller' && String(x.pedido || '').toUpperCase() === n)).filter(k => k >= 0);
    suyos.forEach(k => fuera.add(k));
    if (suyos.length === 1 && res[suyos[0]].etq === 'Instalación') o.etq2 = 'Instalación';
    if (suyos.length > 1) o.nombres = suyos.map(k => semCorto(res[k].cliente));
    if (suyos.length === 1 && res[suyos[0]].etq === 'Despacho región') o.nombres = [semCorto(res[suyos[0]].cliente)];
    o.fusion = true;
  });
  const ag = res.map((x, k) => k).filter(k => !fuera.has(k) && res[k].etq === 'Despacho región');
  if (ag.length) {
    const g = res[ag[0]];
    res[ag[0]] = { ...g, texto: SEM_PULLMAN, pullman: true, nombres: ag.map(k => semCorto(res[k].cliente)), hecha: ag.every(k => res[k].hecha), sub: null, comuna: null, cliente: null, producto: null, pedido: null, estado: null, acordada: null, dir: null,
      nota: ag.map(k => '- ' + res[k].cliente + (res[k].producto ? ' · ' + res[k].producto : '') + ' · ' + res[k].pedido).join('\n') };
    ag.slice(1).forEach(k => fuera.add(k));
  }
  return res.filter((_, k) => !fuera.has(k));
}
function semFusionar(items0) {
  const items = semEnlazar(items0), quitar = new Set(), res = items.map(i => ({ ...i }));
  items.forEach((o, k) => {
    if (o.etq !== 'Objetivo' || o.fusion) return;
    const t = semNorm(o.texto);
    // (1) el mismo texto ya está en la nota de un despacho, retiro o instalación del día; (2) «instalar» al mismo cliente de una Instalación del día
    let j = res.findIndex((x, m) => x.etq !== 'Objetivo' && x.nota && !x.fusion && !quitar.has(m) && t.length > 20 && semNorm(x.nota).includes(t));
    if (j < 0 && /instalar/.test(t)) j = res.findIndex((x, m) => x.etq === 'Instalación' && x.cliente && !x.fusion && !quitar.has(m)
      && semNorm(x.cliente).split(' ')[0].length >= 4 && t.includes(semNorm(x.cliente).split(' ')[0]));
    if (j < 0) return;
    quitar.add(k); res[j].fusion = true; res[j].hora = res[j].hora || o.hora;
    res[j].nota = [semNorm(res[j].nota || '').includes(t) ? null : o.texto, o.nota, res[j].nota].filter(Boolean).join('\n') || null;
  });
  return res.filter((_, k) => !quitar.has(k))
    .map((x, k) => [x, k]).sort((a, b) => ((a[0].hecha ? 1 : 0) - (b[0].hecha ? 1 : 0)) || ((a[0].hora ? 0 : 1) - (b[0].hora ? 0 : 1)) || ((a[0].hora || '') < (b[0].hora || '') ? -1 : (a[0].hora || '') > (b[0].hora || '') ? 1 : 0) || a[1] - b[1]).map(x => x[0]);
}
function semLinea(i) {
  if (i.etq === 'Objetivo' || i.etq === 'Retiro' || !i.cliente) return i.texto;
  return semCorto(i.cliente) + (i.producto ? ' · ' + i.producto : '');
}
function semEtqClase(e) { return e === 'Instalación' ? 'i' : e === 'Taller' ? 't' : e === 'Objetivo' ? '' : 'd'; }
function semRotulo(i, rol) {
  if (rol === 'maestro') return i.quien === 'Mueblistas' ? 'Ambos' : '';   // Harold, 21-dic-2026: lo que es de los dos dice «Ambos» y lo coordinan ellos
  if (rol === 'operacion') return i.de === 'alexis' ? '' : i.de === 'chicos' ? i.quien : i.de === 'harold' ? 'Harold' : '';
  return i.de === 'otros' ? '' : i.quien;
}
/* Marcas del detalle (Harold 04 y 13-dic): [plano:<pedido_id>] y [3d:<pedido_id>] no se muestran como texto, sino como botón.
   Plano: el visor de siempre (data-abrir-plano; en la app lo atiende app.js y en el tablero de los maestros taller.html). */
/* El detalle se dibuja ORDENADO (Harold, 21-dic-2026: «estas notas tienen que ir ordenadas, no como un choclo»). Se escribe así, una cosa por línea:
     «Llevar:» (línea que termina en dos puntos) = subtítulo · «- cosa» = viñeta · «1. paso» = paso numerado
     [mapa:Dirección escrita] o [mapa:Dirección escrita|lo que se busca en el mapa] = dirección con botones de Google Maps y Waze
     [dir:Dirección] = dirección escrita sin botones, cuando el mapa no la reconoce bien
     [pedir:<pedido_id>|N° · Cliente] = botón «Pedir algo que falta» con el proyecto ya elegido, solo en el tablero de los mueblistas
     [llamar:Nombre|+569…] = botón de llamada · [aviso:fragil] = imprime los avisos FRÁGIL · [plano:id] y [3d:id] = visores · [pedido:N°] = une la tarjeta del pedido (no se ve)
   Lo usan «Mi semana», Objetivos (tareas.js) y el tablero de los mueblistas (taller.html). */
function semMapaHtml(txt, esc) {
  const [ver, busca] = txt.split('|').map(x => x.trim());
  // En el mapa se busca solo calle, número y comuna: el depto, la casa o el piso confunden al buscador
  const q = encodeURIComponent((busca || ver.split(',').filter(p => !/^\s*(depto|dpto|departamento|casa|piso|galp[oó]n|torre|oficina)\b/i.test(p)).join(',')).trim() + ', Chile');
  return `<div class="dir"><b>📍 ${esc(ver)}</b><div class="bts"><a class="bt l" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${q}">Google Maps</a><a class="bt" target="_blank" rel="noopener" href="https://waze.com/ul?q=${q}&navigate=yes">Waze</a></div></div>`;
}
function semNotaHtml(nota, esc) {
  if (!nota) return '';
  semCss();
  const fin = [], L = [];
  const quitar = (re, f) => { nota = nota.replace(re, (_, x) => { fin.push(f(x)); return ' '; }); };
  nota = nota.replace(/\[pedido:[^\]]+\]/gi, ' ').replace(/\s*(\[(?:mapa|dir|llamar|aviso|pedir):[^\]]+\])\s*/gi, '\n$1\n');
  quitar(/\[plano:(\d+)\]/gi, id => `<button type="button" class="bt l" data-abrir-plano="${id}">📄 Ver e imprimir plano</button>`);
  quitar(/\[3d:(\d+)\]/gi, id => `<button type="button" class="bt" data-abrir-3d="${id}">🧊 Ver 3D</button>`);
  let lista = null; const cerrar = () => { if (lista) { L.push(`</${lista}>`); lista = null; } }, abrir = t => { if (lista !== t) { cerrar(); L.push(`<${t}>`); lista = t; } };
  nota.split('\n').map(x => x.trim()).filter(Boolean).forEach(x => {
    let m;
    if ((m = x.match(/^\[mapa:([^\]]+)\]$/i))) { cerrar(); L.push(semMapaHtml(m[1], esc)); }
    else if ((m = x.match(/^\[dir:([^\]]+)\]$/i))) { cerrar(); L.push(`<div class="dir"><b>📍 ${esc(m[1])}</b></div>`); }
    else if ((m = x.match(/^\[llamar:([^|\]]+)\|([^\]]*)\]$/i))) { cerrar(); if (m[2].trim()) L.push(`<p><a class="bt" href="tel:${esc(m[2].replace(/[^+\d]/g, ''))}">📞 ${esc(m[1].trim())}</a></p>`); }
    else if ((m = x.match(/^\[pedir:(\d+)\|([^\]]+)\]$/i))) { cerrar(); if (window.SEM_PEDIR) L.push(`<p><button type="button" class="bt l" data-pedir="${m[1]}" data-pedir-t="${esc(m[2])}">Pedir algo que falta</button></p>`); }
    else if (/^\[aviso:fragil\]$/i.test(x)) { cerrar(); L.push('<p><button type="button" class="bt l" data-aviso-fragil="1">🖨️ Imprimir avisos FRÁGIL</button></p>'); }
    else if ((m = x.match(/^[-•]\s+(.*)$/))) { abrir('ul'); L.push(`<li>${esc(m[1])}</li>`); }
    else if ((m = x.match(/^\d+[.)]\s+(.*)$/))) { abrir('ol'); L.push(`<li>${esc(m[1])}</li>`); }
    else { cerrar(); L.push(`<p${/:$/.test(x) ? ' class="t"' : ''}>${esc(x)}</p>`); }
  });
  cerrar();
  return `<div class="sn">${L.join('')}${fin.length ? `<div class="bts">${fin.join('')}</div>` : ''}</div>`;
}
function semCss() { if (!document.getElementById('sem-css')) document.head.insertAdjacentHTML('beforeend', SEM_CSS); }
/* Avisos FRÁGIL (R-538, archivo de 00_Config/plantillas/aviso_fragil): un toque arma lo que lleva UNA caja, 3 por cada cara grande (6 hojas) y 1 por cada borde
   (1 hoja con 4 para recortar), y lo imprime. Harold, 21-dic-2026: «el aviso frágil ahí deberías tenerlo tú mismo para imprimir». Usa los estilos del visor de planos. */
function semAvisoFragil() {
  semCss();
  const v = document.createElement('div'); v.id = 'visor-plano';
  const hoja = (f, n) => Array.from({ length: n }, (_, k) => `${k ? '' : `<img class="vp-pant" src="${f}.png" alt="Aviso frágil">`}<img class="vp-imp" src="${f}_imp.png" alt="">`).join('');
  v.innerHTML = `<div class="vp-barra"><b>Avisos FRÁGIL · 1 caja: 7 hojas</b><span class="vp-esp"></span><button type="button" class="btn primario" id="af-imp">Imprimir</button><button type="button" class="btn" id="af-x">Cerrar</button></div>
    <div class="vp-paginas"><div class="vp-msg" style="padding:10px">6 hojas grandes: 3 en cada cara grande. 1 hoja con 4 chicos: recortar y pegar 1 en cada borde.</div>${hoja('aviso_fragil_cara', 6)}${hoja('aviso_fragil_borde', 1)}</div>`;
  document.body.appendChild(v);
  v.querySelector('#af-x').onclick = () => v.remove();
  v.querySelector('#af-imp').onclick = async () => { await Promise.all([...v.querySelectorAll('img')].map(i => i.decode ? i.decode().catch(() => {}) : 0)); window.print(); };
}
document.addEventListener('click', ev => { const b = ev.target.closest && ev.target.closest('[data-aviso-fragil]'); if (!b) return; ev.preventDefault(); semAvisoFragil(); });
function semItemHtml(i, clave, o, num) {
  const esc = o.esc, rot = semRotulo(i, o.rol), cls = o.rol === 'maestro' ? '' : i.de === 'alexis' ? 'a' : i.de === 'chicos' ? 'c' : i.de === 'harold' ? 'h' : 'o';   // al maestro todo le es del equipo: sin trazos
  const sub = [i.hora, i.sub].filter(Boolean).join(' · ');
  const det = [];
  const linea = semLinea(i);   // lo que la línea ya dice no se repite al abrirla
  if (i.cliente && !linea.includes(semCorto(i.cliente))) det.push(['Cliente', i.cliente]);
  if (i.producto && !linea.includes(i.producto)) det.push(['Producto', i.producto]);
  const dir = i.dir && !/\[(mapa|dir):/i.test(i.nota || '') ? i.dir.split(',').map(x => x.trim()).filter((x, k, a) => x && a.indexOf(x) === k).join(', ') : '';
  if (i.comuna && !dir && !sub.includes(i.comuna)) det.push(['Comuna', i.comuna]);
  if (i.pedido) det.push(['Pedido', i.pedido + (i.estado ? ' · ' + i.estado.toLowerCase() : '')]);
  if (i.acordada) det.push(['Acordado con el cliente', semDiaMes(i.acordada)]);
  return `<details class="sm-it ${cls} ${i.hecha ? 'hecha' : ''}" data-k="${esc(clave)}" ${SEMS.abiertas.has(clave) ? 'open' : ''}>
    <summary><div class="sm-r1"><span class="sm-etq ${semEtqClase(i.etq)}${num ? ' n' : ''}" ${num ? `aria-label="Objetivo ${num}"` : ''}>${num ? num : esc(i.pullman ? 'Pullman Cargo' : i.etq)}</span>${i.etq2 ? `<span class="sm-etq ${semEtqClase(i.etq2)}">${esc(i.etq2)}</span>` : ''}${sub ? `<span class="sm-sub">${esc(sub)}</span>` : ''}${rot ? `<span class="sm-rot ${rot === 'Tuyo' ? 'tuyo' : ''}">${esc(rot)}</span>` : ''}</div><div class="sm-tx">${esc(semLinea(i))}</div>${i.nombres && i.nombres.length ? `<div class="sm-nom">${esc(i.nombres.join(' · '))}</div>` : ''}</summary>
    <div class="sm-det">${det.length ? `<dl>${det.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>` : ''}${dir ? `<div class="sn">${semMapaHtml(dir, esc)}</div>` : ''}${semNotaHtml(i.nota, esc)}${i.etq === 'Objetivo' && i.id && i.puede && !i.hecha ? `<p><button type="button" class="btn primario" data-sem-hecho="${i.id}">✓ Hecho</button></p>` : ''}</div>
  </details>`;
}
function semDiaHtml(d, data, o) {
  const esc = o.esc, hoy = d.fecha === data.hoy, pasado = d.fecha < data.hoy;
  let items = semFusionar((d.items || []).filter(i => (!o.soloEquipo || i.de === 'chicos') && semFiltroOk(i, SEMS.filtro)));
  // Alexis: su día completo arriba y, plegado debajo, lo de los modelistas (Harold, 21-dic-2026: «la lista de Alexis…»); sus números cuentan solo lo suyo
  let otros = [];
  if (o.rol === 'operacion') { otros = items.filter(x => x.de !== 'alexis'); items = items.filter(x => x.de === 'alexis'); }
  const dia = SEM_DIAS[(semDate(d.fecha).getDay() + 6) % 7];
  const abierta = pasado ? SEMS.abiertas.has('d' + d.fecha) : !SEMS.cerradas.has(d.fecha);   // lo pasado va plegado
  return `<details class="sm-dia ${hoy ? 'hoy' : pasado ? 'pasado' : ''}" data-d="${d.fecha}" ${abierta ? 'open' : ''}>
    <summary>${esc(dia)} ${semDate(d.fecha).getDate()}${hoy ? ' <span class="h">HOY</span>' : ''}${SEM_FERIADOS[d.fecha] ? ` <span class="fe">Feriado · ${esc(SEM_FERIADOS[d.fecha])}</span>` : ''}<span class="n">${items.length || '–'}</span></summary>
    ${items.length ? (() => { let n = 0; return items.map((i, k) => semItemHtml(i, d.fecha + '|' + k + '|' + i.etq + '|' + (i.pedido || i.texto).slice(0, 20), o, i.etq === 'Objetivo' ? ++n : 0)).join(''); })() : otros.length ? '' : '<div class="sm-libre">Nada agendado</div>'}
    ${otros.length ? `<details class="sm-eqp" data-g="${d.fecha}" ${SEMS.abiertas.has('g' + d.fecha) ? 'open' : ''}><summary>Mueblistas · ${otros.length}</summary>${(() => { let n = 0; return otros.map((i, k) => semItemHtml(i, d.fecha + '|m' + k + '|' + i.etq + '|' + (i.pedido || i.texto).slice(0, 20), o, i.etq === 'Objetivo' ? ++n : 0)).join(''); })()}</details>` : ''}
  </details>`;
}
async function semanaMontar(el, o) {
  if (!el) return;
  semCss();
  if (o.grande) el.style.setProperty('--sm-fs', '18px');
  const esc = o.esc;
  const res = await o.sb.rpc('semana_plan', { p_desde: SEMS.desde });
  if (res.error) { el.innerHTML = `<div class="sm"><div class="sm-err">${esc(res.error.message || 'No se pudo cargar la semana')}</div></div>`; return; }
  const data = res.data, esAct = data.desde <= data.hoy && data.hoy <= data.hasta;
  const personas = o.soloEquipo ? ['todos', 'Alex', 'Amador'] : ['todos', 'Alexis', 'Mueblistas', 'Alex', 'Amador', 'Harold'];
  const total = (data.dias || []).reduce((a, d) => a + d.items.filter(i => !o.soloEquipo || i.de === 'chicos').length, 0);
  el.innerHTML = `<div class="sm">
    <div class="sm-nav"><button type="button" data-sem="-7" aria-label="Semana anterior">‹</button>
      <div class="sm-rango">${semDiaMes(data.desde)} – ${semDiaMes(data.hasta)}<small>${esAct ? 'Esta semana' : data.desde > data.hoy ? 'Semana siguiente' : 'Semana pasada'}</small></div>
      ${esAct ? '' : '<button type="button" class="hoy" data-sem="hoy">Hoy</button>'}<button type="button" data-sem="7" aria-label="Semana siguiente">›</button></div>
    ${data.rol === 'admin' && !o.espejo ? `<div class="sm-filtro">${personas.map(p => `<button type="button" data-f="${p}" class="${SEMS.filtro === p ? 'on' : ''}">${p === 'todos' ? 'Todos' : p}</button>`).join('')}</div>` : ''}
    ${total ? (data.dias || []).map(d => semDiaHtml(d, data, o)).join('') : '<div class="sm-msg">No hay nada agendado esta semana.</div>'}
  </div>`;
  el.querySelectorAll('[data-sem]').forEach(b => b.onclick = () => { SEMS.desde = b.dataset.sem === 'hoy' ? null : semSumar(data.desde, Number(b.dataset.sem)); semanaMontar(el, o); });
  el.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { SEMS.filtro = b.dataset.f; semanaMontar(el, o); });
  el.querySelectorAll('details.sm-eqp').forEach(d => d.ontoggle = () => { d.open ? SEMS.abiertas.add('g' + d.dataset.g) : SEMS.abiertas.delete('g' + d.dataset.g); });
  el.querySelectorAll('details.sm-it').forEach(d => d.ontoggle = () => { d.open ? SEMS.abiertas.add(d.dataset.k) : SEMS.abiertas.delete(d.dataset.k); });
  el.querySelectorAll('details.sm-dia').forEach(d => d.ontoggle = () => {
    const f = d.dataset.d, pasado = f < data.hoy;
    if (pasado) { d.open ? SEMS.abiertas.add('d' + f) : SEMS.abiertas.delete('d' + f); } else { d.open ? SEMS.cerradas.delete(f) : SEMS.cerradas.add(f); }
  });
  // «Hecho» se marca ahí mismo, en la tarjeta (Harold, 21-dic-2026: «Marcar hechos» llevaba a otra pantalla sin sentido)
  el.querySelectorAll('[data-sem-hecho]').forEach(b => b.onclick = async () => {
    b.disabled = true; const t0 = b.textContent; b.textContent = 'Guardando…';
    const { error } = await o.sb.rpc(data.rol === 'maestro' ? 'maestro_tarea_marcar' : 'tarea_marcar', data.rol === 'maestro' ? { p_id: Number(b.dataset.semHecho), p_hecha: true } : { p_id: Number(b.dataset.semHecho), p_hecha: true, p_nota: null });
    if (error) { b.disabled = false; b.textContent = t0; b.insertAdjacentHTML('afterend', `<span class="sm-err2"> ${esc(error.message)}</span>`); return; }
    if (o.alMarcar) o.alMarcar(); else semanaMontar(el, o);
  });
}
/* Tarjeta de Otros: cuántas cosas hay hoy */
async function semTarjeta(sb, esc) {
  let resumen = '';
  try {
    const { data, error } = await sb.rpc('semana_plan', { p_desde: null }); if (error) throw error;
    const hoy = (data.dias || []).find(d => d.fecha === data.hoy), n = hoy ? hoy.items.filter(i => !i.hecha).length : 0;
    const sem = (data.dias || []).reduce((a, d) => a + d.items.filter(i => !i.hecha).length, 0);
    resumen = hoy ? `<div><span class="chip ${n ? 'urgente' : 'ok'}">${n ? n + ' hoy' : 'hoy libre'}</span> <span class="gris">${sem} esta semana</span></div>`
      : `<div><span class="chip ok">domingo libre</span> <span class="gris">${sem} la semana que viene</span></div>`;   // el domingo la función abre la semana siguiente
  } catch (e) { resumen = ''; }
  return `<a class="modulo" href="#/otros/semana"><div class="modulo-t">📅 Mi semana</div><div class="gris">Objetivos, despachos, instalaciones y retiros, día por día.</div>${resumen}</a>`;
}
