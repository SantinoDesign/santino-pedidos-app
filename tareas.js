/* Santino Pedidos · pestaña Otros > Objetivos (antes «Tareas del día»: renombrada el 20-dic-2026 por Harold; la tabla sigue llamándose tarea_dia) (16-nov-2026, migraciones 0106 y 0107).
   Harold (16-nov): para el Black Friday necesita saber cuántas Venecia y estructuras hay en stock, y que Alexis lo cuente
   desde la app: "hazlo tú nomás, piensa en todo lo que conoces porque quítame tiempo".
   Una tarea = texto, fecha, responsable (o cualquiera) y hecha. Cada tarea se despliega. Tipo "conteo_stock": Alexis agrega
   líneas con listas (estructuras, cubiertas en bruto, cubiertas barnizadas) y una cantidad, corrige o borra las suyas y marca
   la tarea hecha; Harold ve el resumen ordenado por grupo, modelo y madera. Las tareas las crea Harold (+ Nueva tarea).
   Se carga antes de app.js y usa sus utilidades (sb, yo, $, $$, esc, aviso, modal, rpc, fecha, fechaHora, hoyISO, barra…). */
'use strict';

const TAR = { pend: 0, abiertas: new Set(), form: {}, verHechas: false, auto: true };
/* Compras del día (Harold 18-nov: "el listado de compras… debería estar ahí en tareas del día para Alexis, y para mí también";
   "cuando son compras como las que vamos a hacer ahora"): cada solicitud de Compras › Por comprar con fecha de hoy o anterior y algo
   pendiente sale sola en Tareas del día, con las mismas casillas de Por comprar (marcar aquí marca allá: una sola vez).
   Harold 18-nov: "es una sola tarea de compras, que se despliega en proveedores, solo las que son de compras hoy": una tarjeta
   «Compras de hoy» con un desplegable por proveedor, solo las solicitudes con fecha de hoy. */
const tarComprasDeHoy = compras => { const h = hoyISO(); return (compras || []).filter(s => s.fecha === h); };
const tarComprasPend = compras => tarComprasDeHoy(compras).some(s => !s.cerrada_en && s.pendientes > 0) ? 1 : 0;
async function tarCargarCompras() { try { return (await rpc('solicitudes_json', { p_cerradas: false })) || []; } catch (e) { return []; } }
const TAR_ALEXIS = 'fcf7fed2-795c-4d95-8878-1219e8311a48';   // perfil de Alexis (operacion)
const TAR_GRUPOS = [['estructura', 'Estructuras'], ['cubierta_bruto', 'Cubiertas en bruto'], ['cubierta_barnizada', 'Cubiertas barnizadas']];
const TAR_MODELOS = ['Venecia', 'Fiorella', 'Praga', 'Mesa lenga exterior', 'Bancas', 'Otro'];
const TAR_COLORES = ['Negra', 'Blanca', 'En bruto'];
const TAR_TONOS = ['1', '2', '3', '4', '5', 'Negro', 'Nogal'];
// Medidas de catálogo de las cubiertas de 4, 6 y 8 personas (motor_precios.js, Venecia rectangular: pino 3,2 y lenga 3,4)
const TAR_MEDIDAS = { Pino: [[4, 120, 80], [6, 160, 90], [8, 190, 90]], Lenga: [[4, 130, 90], [6, 170, 90], [8, 210, 100]] };
TAR_MEDIDAS['Roble Americano'] = TAR_MEDIDAS.Lenga; TAR_MEDIDAS['Roble Chileno'] = TAR_MEDIDAS.Lenga; // 17-nov: mismas medidas de lenga, más Otra medida
const tarAdmin = () => yo && yo.rol === 'admin';
const tarEsMia = t => (!t.responsable && !t.area_taller) || t.responsable === yo.id || tarAdmin();
/* Tareas para el taller (0127, 13-dic-2026): area_taller = «Armado muebles» es para Alex y Amador (equipo Proyectos) o un maestro con su usuario;
   las ven en su tablero (taller.html). A Alexis no se le cuentan como suyas. */
const TAR_NOMBRE_AREA = a => a === 'Armado muebles' ? 'Proyectos' : a;
const tarDeOtro = t => !!t.area_taller || (TAR.maestros || []).some(m => m.id === t.responsable);

/* ---------- datos ---------- */
async function tarCargar() {
  const desde = hoyISO(-30);
  const { data, error } = await sb.from('v_tarea_dia').select('*').or(`fecha.gte.${desde},hecha_en.is.null`).order('fecha').order('hora', { nullsFirst: false }).order('id');
  if (error) throw error;
  const tareas = data || [];
  const conteos = tareas.filter(t => t.tipo === 'conteo_stock').map(t => t.id);
  let lineas = [];
  if (conteos.length) {
    const r = await sb.from('v_stock_conteo').select('*').in('tarea_id', conteos).order('grupo_orden').order('creado_en');
    if (r.error) throw r.error; lineas = r.data || [];
  }
  // 17-nov: medidas de referencia de las estructuras por madera de la cubierta (migración 0110); si falla, el conteo sigue igual
  try { const m = await sb.from('estructura_medida').select('modelo, personas, para_madera, largo_cm'); TAR.estMed = m.data || []; } catch (e) { TAR.estMed = []; }
  if (tarAdmin()) { try { const m = await sb.from('perfil').select('id, nombre, area_taller').eq('rol', 'maestro').eq('activo', true).order('nombre'); TAR.maestros = m.data || []; } catch (e) { TAR.maestros = []; } }
  const compras = await tarCargarCompras();
  try { TAR.comprasOrden = await rpc('tareas_compras_orden', {}); } catch (e) { TAR.comprasOrden = null; }
  if (tarAdmin()) { try { TAR.avisos = await rpc('avisos_estado', {}); } catch (e) { TAR.avisos = null; } }   // qué pasó con el aviso de cada objetivo (0152)
  TAR.pend = tarPendientes(tareas) + tarComprasPend(compras); tarPintarBadge();
  return { tareas, lineas, compras };
}
function tarPendientes(tareas) { const h = hoyISO(); return tareas.filter(t => !t.hecha_en && t.fecha <= h && (tarAdmin() ? !tarDeOtro(t) : ((!t.responsable && !t.area_taller) || t.responsable === yo.id))).length; }
async function tarContarPendientes() {
  try {
    const { data, error } = await sb.from('tarea_dia').select('id, fecha, responsable, hecha_en, area_taller').is('hecha_en', null).lte('fecha', hoyISO());
    if (error) return; TAR.pend = tarPendientes(data || []) + tarComprasPend(await tarCargarCompras()); tarPintarBadge();
  } catch (e) { /* sin módulo o sin permiso: no muestra número */ }
}
function tarPintarBadge() { if (typeof vehPintarBadge === 'function') vehPintarBadge(); }

/* Tarjeta en Otros */
async function tarTarjeta() {
  let resumen = '';
  try {
    const { tareas, compras } = await tarCargar(); const h = hoyISO();
    const hoy = tareas.filter(t => t.fecha === h).map(t => t.titulo).concat(tarComprasDeHoy(compras).length ? ['Compras de hoy'] : []), pend = TAR.pend;
    resumen = `<div>${pend ? `<span class="chip urgente">${pend} por hacer</span>` : '<span class="chip ok">todo hecho</span>'}${hoy.length ? ` <span class="gris">${hoy.map(esc).join(' · ')}</span>` : ''}</div>`;
  } catch (e) { resumen = `<div class="gris">${esc(errorDe(e))}</div>`; }
  return `<a class="modulo" href="#/otros/tareas"><div class="modulo-t">✅ Objetivos</div><div class="gris">Lo que hay que lograr hoy. Toca un objetivo para abrirlo.</div>${resumen}</a>`;
}

/* ---------- pantalla ---------- */
async function vTareas() {
  const D = await tarCargar(), h = hoyISO();
  const abiertas = D.tareas.filter(t => !t.hecha_en && t.fecha <= h);
  const hechasHoy = D.tareas.filter(t => t.hecha_en && (t.fecha === h || t.hecha_en.slice(0, 10) === h));   // lo hecho hoy sigue a la vista (Harold ve el resumen)
  const proximas = D.tareas.filter(t => !t.hecha_en && t.fecha > h);
  const hechas = D.tareas.filter(t => t.hecha_en && !hechasHoy.includes(t)).sort((a, b) => b.hecha_en.localeCompare(a.hecha_en));
  const compras = tarComprasDeHoy(D.compras), comprasAbiertas = compras.some(c => !c.cerrada_en);
  const deHoy = abiertas.length ? abiertas : hechasHoy;
  if (TAR.auto && deHoy.length === 1) TAR.abiertas.add(deHoy[0].id);   // la primera vez, si hay una sola, ya viene abierta
  TAR.auto = false;
  app.innerHTML = barra('#/otros') + `<div class="sub"><a href="#/otros">Otros</a> › Objetivos
      <span class="espacio"></span><a class="btn chico borde" href="#/otros/semana">📅 Mi semana</a> ${tarAdmin() ? '<button class="btn chico primario" id="tar-nueva">+ Nuevo objetivo</button>' : ''}</div>
    <div class="contenido tar">
      ${tarAvisosTxt()}<h2 class="tar-h">Hoy · ${fecha(h, true)}</h2>
      <div id="tar-hoy">${tarListaHoy(abiertas, comprasAbiertas).map(e => e.k === 'compras' ? tarComprasHtml(compras) : tarHtml(e.t, D)).join('')}</div>
      ${abiertas.length || comprasAbiertas || hechasHoy.length || compras.length ? '' : '<div class="seccion gris">No hay objetivos pendientes.</div>'}
      ${hechasHoy.map(t => tarHtml(t, D)).join('')}${compras.length && !comprasAbiertas ? tarComprasHtml(compras) : ''}
      ${proximas.length ? `<h2 class="tar-h">Próximas</h2>${proximas.map(t => tarHtml(t, D)).join('')}` : ''}
      ${hechas.length ? `<details class="tar-hechas" ${TAR.verHechas ? 'open' : ''}><summary>Hechos (últimos 30 días) · ${hechas.length}</summary>${hechas.map(t => tarHtml(t, D)).join('')}</details>` : ''}
    </div>`;
  const nueva = $('#tar-nueva'); if (nueva) nueva.onclick = () => tarFormTarea(null);
  const dh = $('.tar-hechas'); if (dh) dh.ontoggle = () => { TAR.verHechas = dh.open; };
  tarEventos(D);
}

/* Prioridad (Harold 18-nov: "las tareas del día se deben poder correr, como para priorizar, y también reagendar"): orden arrastrado
   (tarea_dia.orden; Compras de hoy en config_app vía tareas_compras_orden()), y sin orden por fecha, hora e id. Solo Harold arrastra. */
function tarListaHoy(abiertas, conCompras) {
  const h = hoyISO(), co = TAR.comprasOrden && TAR.comprasOrden.fecha === h ? TAR.comprasOrden.orden : null;
  const lista = abiertas.map(t => ({ k: 't' + t.id, t, orden: t.orden, fecha: t.fecha, hora: t.hora, id: t.id }));
  if (conCompras) lista.push({ k: 'compras', orden: co, fecha: h, hora: null, id: 1e12 });
  const ok = e => e.orden == null ? 1e9 : e.orden;
  return lista.sort((a, b) => ok(a) - ok(b) || a.fecha.localeCompare(b.fecha) || (a.hora || '99').localeCompare(b.hora || '99') || a.id - b.id);
}
const tarAsa = () => tarAdmin() ? '<span class="tar-asa" title="Arrastra para cambiar la prioridad">⠿</span>' : '';
function tarArrastre() {
  const cont = $('#tar-hoy'); if (!cont) return;
  const clave = d => d.dataset.compras ? 'compras' : 't' + d.dataset.tarea;
  cont.querySelectorAll('.tar-asa').forEach(asa => {
    asa.onclick = ev => { ev.preventDefault(); ev.stopPropagation(); };
    asa.onpointerdown = ev => {
      ev.preventDefault(); ev.stopPropagation();
      const yoD = asa.closest('details'); yoD.classList.add('arrastrando');
      let destino = null, antes = true;
      const limpiar = () => cont.querySelectorAll('.drop-antes,.drop-despues').forEach(d => d.classList.remove('drop-antes', 'drop-despues'));
      const mover = e => {
        limpiar(); const d = document.elementFromPoint(e.clientX, e.clientY)?.closest('#tar-hoy > details');
        if (!d || d === yoD) { destino = null; return; }
        const r = d.getBoundingClientRect(); antes = e.clientY < r.top + r.height / 2; destino = d; d.classList.add(antes ? 'drop-antes' : 'drop-despues');
      };
      const soltar = async () => {
        document.removeEventListener('pointermove', mover); document.removeEventListener('pointerup', soltar); document.removeEventListener('pointercancel', soltar);
        limpiar(); yoD.classList.remove('arrastrando'); if (!destino) return;
        const orden = [...cont.children].filter(d => d !== yoD); orden.splice(orden.indexOf(destino) + (antes ? 0 : 1), 0, yoD);
        try {
          for (const [i, d] of orden.entries()) {
            const n = (i + 1) * 10, k = clave(d);
            if (k === 'compras') { const r = await sb.from('config_app').upsert({ clave: 'tareas_compras_orden', valor: { fecha: hoyISO(), orden: n } }); if (r.error) throw r.error; }
            else { const r = await sb.from('tarea_dia').update({ orden: n }).eq('id', Number(d.dataset.tarea)); if (r.error) throw r.error; }
          }
          aviso('Prioridad guardada'); await vTareas();
        } catch (e) { aviso(errorDe(e), true); await vTareas(); }
      };
      document.addEventListener('pointermove', mover); document.addEventListener('pointerup', soltar); document.addEventListener('pointercancel', soltar);
    };
  });
}
function tarReagendar(t) {
  modal(`<h2>Reagendar</h2><p>${esc(t.titulo)}</p><form id="f-reag"><label class="campo">Nueva fecha <input type="date" name="fecha" value="${t.fecha < hoyISO() ? hoyISO() : t.fecha}" required></label>
    <label class="campo">Hora (opcional) <input type="time" name="hora" value="${t.hora ? t.hora.slice(0, 5) : ''}"></label>
    <div class="acciones"><button type="button" class="btn" id="reag-x">Cancelar</button><button class="btn primario">Guardar</button></div></form>`);
  $('#reag-x').onclick = cerrarModal;
  $('#f-reag').onsubmit = async ev => {
    ev.preventDefault(); const f = ev.target;
    const { error } = await sb.from('tarea_dia').update({ fecha: f.fecha.value, hora: f.hora.value || null, orden: null }).eq('id', t.id);
    if (error) return aviso(errorDe(error), true);
    cerrarModal(); aviso('Reagendado para el ' + fecha(f.fecha.value, true)); await vTareas();
  };
}

/* Plano en la tarea (Harold 04-dic-2026: "ponle un link para que vea el PDF y lo pueda imprimir", horizontal por defecto):
   una marca [plano:<pedido_id>] en el detalle se muestra como botón que abre el visor de planos del pedido (el mismo de la ODT, que imprime
   las hojas horizontales sin cambiar nada en la impresora). */
/* 3D en la tarea (Harold 13-dic-2026): [3d:<pedido_id>] en el detalle muestra el botón que abre el visor 3D del pedido (app/visor3d.html). */
const tarDetalleHtml = det => det ? semNotaHtml(det, esc) : '';   // un solo dibujo del detalle para Objetivos y Mi semana (semana.js, 21-dic-2026)
/* Solo Harold: si el aviso de ese objetivo le llegó al equipo de la persona (28-dic-2026) */
function tarAvisado(t) {
  const a = TAR.avisos && TAR.avisos.tareas && TAR.avisos.tareas[t.id]; if (!a || t.leida_responsable_en) return '';
  return a.recibido_en ? ` · le llegó el aviso ${fechaHora(a.recibido_en)}` : ` · aviso enviado ${fechaHora(a.enviado_en)}, aún no llega a su equipo`;
}
function tarAvisosTxt() {
  const ps = (TAR.avisos && TAR.avisos.personas) || []; if (!ps.length) return '';
  return `<div class="gris" style="font-size:13px">🔔 Avisos: ${ps.map(p => `${esc(p.nombre)} ${p.equipos.length ? 'activados (' + p.equipos.map(esc).join(', ') + ')' : '<b>sin activar</b>'}`).join(' · ')}</div>`;
}
function tarHtml(t, D) {
  const h = hoyISO(), hecha = !!t.hecha_en, atrasada = !hecha && t.fecha < h;
  const quien = t.area_taller ? 'equipo ' + esc(TAR_NOMBRE_AREA(t.area_taller)) : t.responsable_nombre ? esc(t.responsable_nombre) : 'cualquiera';
  const estado = (t.urgente && !hecha ? '<span class="chip urgente">URGENTE</span> ' : '') + (hecha ? `<span class="chip ok">HECHO</span>` : atrasada ? `<span class="chip urgente">ATRASADO</span>` : '');
  const cuando = (t.fecha === h ? '' : ` · ${fecha(t.fecha, true)}`) + (t.hora ? ` · ${t.hora.slice(0, 5)}` : '');
  const nueva = tarSinLeer(t) ? '<span class="chip tar-nueva">NUEVO</span>' : '';
  const lectura = tarAdmin() && t.responsable && t.responsable !== yo.id && !hecha ? (t.leida_responsable_en ? ` · leída ${fechaHora(t.leida_responsable_en)}` : ' · <b>sin leer</b>') + tarAvisado(t) : '';
  const n = t.tipo === 'conteo_stock' ? D.lineas.filter(l => l.tarea_id === t.id).reduce((a, l) => a + l.cantidad, 0) : 0;
  return `<details class="seccion tar-tarea ${hecha ? 'hecha' : ''}" data-tarea="${t.id}" ${TAR.abiertas.has(t.id) ? 'open' : ''}>
    <summary>${hecha ? '' : tarAsa()}${nueva}<span class="tar-tit">${esc(t.titulo)}</span> ${estado}<span class="gris">${quien}${cuando}${n ? ` · ${n} contadas` : ''}${lectura}</span></summary>
    <div class="tar-cuerpo">
      ${tarDetalleHtml(t.detalle)}
      ${tarItemsHtml(t)}
      ${t.tipo === 'conteo_stock' ? tarConteoHtml(t, D) : ''}
      <div class="tar-pie">
        ${hecha ? `<span class="gris">Hecho por ${esc(t.hecha_por_nombre || '-')} el ${fechaHora(t.hecha_en)}${t.nota_cierre ? ' · ' + esc(t.nota_cierre) : ''}</span>
            ${tarAdmin() || (t.hecha_por === yo.id && t.hecha_en.slice(0, 10) >= hoyISO(-1)) ? `<button class="btn chico borde" data-reabrir="${t.id}">Reabrir</button>` : ''}`
          : tarEsMia(t) ? `<button class="btn primario" data-hecha="${t.id}">✓ Marcar hecho</button>` : `<span class="gris">Es de ${quien}</span>`}
        <span class="espacio"></span>
        ${tarAdmin() ? `${hecha ? '' : `<button class="btn chico borde" data-reagendar="${t.id}">Reagendar</button> `}<button class="btn chico borde" data-editar="${t.id}">Editar</button> <button class="btn chico borde" data-borrar="${t.id}">Borrar</button>` : ''}
      </div>
    </div></details>`;
}

/* ---------- compras del día (Por comprar) ---------- */
function tarComprasHtml(compras) {
  const items = compras.flatMap(c => (c.items || []).filter(i => !i.descartado)), faltan = items.filter(i => i.pendiente).length;
  const provFaltan = compras.filter(c => !c.cerrada_en && c.pendientes > 0).length, hecha = !faltan;
  return `<details class="seccion tar-tarea tar-compras ${hecha ? 'hecha' : ''}" data-compras="1" ${TAR.abiertas.has('compras') ? 'open' : ''}>
    <summary>${hecha ? '' : tarAsa()}<span class="tar-tit">🛒 Compras de hoy</span> ${hecha ? '<span class="chip ok">TODO COMPRADO</span>' : ''}<span class="gris">Alexis · ${compras.length} proveedor${compras.length === 1 ? '' : 'es'}${hecha ? '' : ` · ${faltan} por comprar`}</span></summary>
    <div class="tar-cuerpo">${compras.map(tarCompraHtml).join('')}</div></details>`;
}
function tarCompraHtml(c) {
  const hecha = !!c.cerrada_en, k = 'c' + c.id;
  const items = (c.items || []).filter(i => !i.descartado), faltan = items.filter(i => i.pendiente).length;
  const estado = hecha || !faltan ? '<span class="chip ok">COMPRADO</span>' : '';
  const fila = i => {
    const parcial = i.cantidad_comprada > 0 && i.pendiente, para = i.numero ? `${i.numero} ${corto(i.cliente || '')}` : 'Stock del taller';
    const extra = (i.ambiente ? ' · ' + esc(i.ambiente) : '') + (i.nota ? ' · ' + esc(i.nota) : '') + (parcial ? ` · compradas ${esc(cantTxt(i.cantidad_comprada, i.unidad))}` : '')
      + (!i.pendiente ? ` · comprado${i.comprado_por ? ' por ' + esc(i.comprado_por) : ''} ${fechaHora(i.comprado_en)}` : '');
    return `<li class="${i.pendiente ? '' : 'hecho'}"><label><input type="checkbox" data-compra-item="${i.id}" ${i.pendiente ? '' : 'checked'}>
        <span>${esc(cantTxt(i.cantidad, i.unidad))} · ${esc(i.descripcion)}</span><span class="l2">${esc(para)}${extra}</span></label></li>`;
  };
  const dir = c.proveedor_direccion && !(c.nota || '').includes(c.proveedor_direccion) ? `<p class="gris">${esc(c.proveedor_direccion)}</p>` : '';
  return `<details class="tar-tarea tar-compra ${hecha || !faltan ? 'hecha' : ''}" data-compra="${c.id}" ${TAR.abiertas.has(k) ? 'open' : ''}>
    <summary><span class="tar-tit">${esc(c.proveedor || 'Proveedor por definir')}</span> ${estado}<span class="gris">${hecha || !faltan ? '' : `${faltan} de ${items.length} por comprar`}</span></summary>
    <div class="tar-cuerpo">
      ${c.nota ? `<p class="tar-detalle">${esc(c.nota)}</p>` : ''}${dir}
      <ul class="tar-items">${items.map(fila).join('')}</ul>
      <div class="tar-pie">${!hecha && faltan ? `<button class="btn primario" data-compra-todo="${c.id}">✓ Compré todo en ${esc(corto(c.proveedor || ''))}</button>` : ''}
        <span class="espacio"></span><a class="btn chico borde" href="#/compras/solicitudes">Ver en Por comprar</a></div>
    </div></details>`;
}

/* ---------- casillas y lectura (migración 0108) ---------- */
// Sin leer = no la creé yo, es mía o de cualquiera, no está hecha y no la he abierto
const tarSinLeer = t => !t.hecha_en && !t.leida_en && t.creada_por !== yo.id && ((!t.responsable && !t.area_taller) || t.responsable === yo.id);
function tarItemsHtml(t) {
  const items = t.items || []; if (!items.length) return '';
  const puede = tarAdmin() || (tarEsMia(t) && !t.hecha_en);
  return `<ul class="tar-items">${items.map(i => `<li class="${i.hecho_en ? 'hecho' : ''}"><label><input type="checkbox" data-item="${i.id}" ${i.hecho_en ? 'checked' : ''} ${puede ? '' : 'disabled'}>
    <span>${esc(i.texto)}</span>${i.hecho_en ? `<span class="l2">${esc(i.hecho_por || '')} ${fechaHora(i.hecho_en)}</span>` : ''}</label></li>`).join('')}</ul>`;
}
async function tarMarcarLeida(t) {
  if (!tarSinLeer(t)) return;
  t.leida_en = new Date().toISOString();
  try { await sb.rpc('tarea_leer', { p_id: t.id }); } catch (e) { /* si falla, vuelve a salir como nueva */ }
  const d = $(`details[data-tarea="${t.id}"] .tar-nueva`); if (d) d.remove();
  tarAvisoSinLeer(location.hash.split('?')[0]).catch(() => {});
}

/* Aviso a quien tiene tareas sin leer (Harold 16-nov: "cada vez que no haya leído alguna tarea, que le salga un mensaje… que le
   tome atención"): una franja azul fija bajo la barra en todas las pantallas y, una vez por sesión, una ventana con la lista.
   La primera vez (nunca ha leído una tarea) la ventana explica cómo funcionan las tareas. */
async function tarAvisoSinLeer(h) {
  if (typeof avisosPintar === 'function') avisosPintar({ sb, quien: yo.id, raiz: h === '#/otros/tareas' ? '.sub' : '.barra', enObjetivos: h === '#/otros/tareas', decir: aviso }).catch(() => {});   // avisos en la tablet (avisos.js, 28-dic-2026)
  const { data, error } = await sb.from('v_tarea_dia').select('id, titulo, fecha, hora, responsable, creada_por, hecha_en, leida_en').is('hecha_en', null).is('leida_en', null).order('fecha').order('hora', { nullsFirst: false });
  const viejo = $('.aviso-tareas'); if (viejo) viejo.remove();
  if (error) return;
  const sin = (data || []).filter(tarSinLeer); if (!sin.length) return;
  const n = sin.length, txtN = `${n} objetivo${n > 1 ? 's' : ''} sin leer`;
  const cuando = t => (t.fecha === hoyISO() ? 'hoy' : fecha(t.fecha, true)) + (t.hora ? ' ' + t.hora.slice(0, 5) : '');
  if (h !== '#/otros/tareas') {
    const d = document.createElement('div'); d.className = 'aviso-tareas no-imprimir';
    d.innerHTML = `<span class="tar-campana">📋</span><span><b>Tienes ${txtN}</b> · ${sin.slice(0, 3).map(t => `${esc(t.titulo)} (${cuando(t)})`).join(' · ')}${n > 3 ? ' …' : ''}</span><button class="btn" id="b-ver-tareas">Ver mis objetivos</button>`;
    const barraEl = $('.barra'); if (barraEl) barraEl.after(d); else app.prepend(d);
    $('#b-ver-tareas', d).onclick = () => { location.hash = '#/otros/tareas'; };
  }
  const clave = 'tar-ventana-' + sin.map(t => t.id).join(',');
  let vista = false; try { vista = !!sessionStorage.getItem(clave); } catch (e) { }
  if (vista || h === '#/otros/tareas' || !$('#modal').classList.contains('oculto')) return;
  try { sessionStorage.setItem(clave, '1'); } catch (e) { }
  const { count } = await sb.from('tarea_lectura').select('tarea_id', { count: 'exact', head: true }).eq('perfil_id', yo.id);
  const primeraVez = !count;
  modal(`<div class="tar-ventana"><div class="tar-ventana-ico">📋</div><h2>Tienes ${txtN}</h2>
    ${primeraVez ? `<p>Desde ahora, en <b>Otros › Objetivos</b> vas a tener objetivos asignados. Cada uno tiene su día, y a veces su hora, para lograrlo.</p>
      <ol><li>Ábrelo para leerlo completo.</li><li>Si tiene casillas, márcalas a medida que avanzas.</li><li>Al terminar, toca <b>Marcar hecho</b>.</li></ol>
      <p class="gris">Si no puedes lograrlo ese día, avísale a Harold.</p>` : ''}
    <ul class="tar-ventana-lista">${sin.map(t => `<li><b>${esc(t.titulo)}</b><span>${cuando(t)}</span></li>`).join('')}</ul>
    <div class="acciones"><button class="btn" id="tv-despues">Después</button><button class="btn primario" id="tv-ver">Ver mis objetivos</button></div></div>`);
  $('#tv-despues').onclick = cerrarModal;
  $('#tv-ver').onclick = () => { cerrarModal(); location.hash = '#/otros/tareas'; };
}

/* ---------- conteo de stock ---------- */
const tarPuedeLinea = (l, t) => tarAdmin() || (!t.hecha_en && l.contado_por === yo.nombre.split(' ')[0]);
const tarMedidaTxt = l => l.largo ? `${l.largo} x ${l.ancho}` : '';
// Largo de la estructura según su madera (Venecia 6: pino 142, lenga 152), si Harold ya lo dio
const tarEstMedidaTxt = l => { const m = (TAR.estMed || []).find(x => x.modelo === l.modelo && x.personas === l.personas && x.para_madera === l.madera); return m && m.largo_cm ? `<span class="l2"> · ${esc(m.largo_cm)} de largo</span>` : ''; };
const tarPersonasTxt = l => l.personas ? `${l.personas} personas` : '';

function tarConteoHtml(t, D) {
  const lineas = D.lineas.filter(l => l.tarea_id === t.id);
  const abierta = !t.hecha_en;
  const puedeAgregar = abierta && (tarAdmin() || tarEsMia(t));
  const grupos = TAR_GRUPOS.map(([g, nombre]) => {
    let ls = lineas.filter(l => l.grupo === g);
    if (!ls.length) return '';
    // Hecha: líneas iguales se suman (resumen para Harold). Abierta: cada línea con su ✎ para corregir.
    if (!abierta) { const m = new Map(); ls.forEach(l => { const k = [l.modelo, l.personas, l.color, l.madera, l.largo, l.ancho, l.tono, l.nota].join('|'); m.has(k) ? (m.get(k).cantidad += l.cantidad) : m.set(k, { ...l }); }); ls = [...m.values()]; }
    ls.sort((a, b) => String(a.modelo || a.madera).localeCompare(String(b.modelo || b.madera)) || (a.personas || 99) - (b.personas || 99) || (a.largo || 0) - (b.largo || 0) || String(a.color || a.tono).localeCompare(String(b.color || b.tono)));
    const total = ls.reduce((a, l) => a + l.cantidad, 0), est = g === 'estructura', barn = g === 'cubierta_barnizada';
    const cab = est ? '<th>Modelo</th><th>Personas</th><th>Color</th><th>Para cubierta de</th>' : `<th>Madera</th><th>Medida (cm)</th>${barn ? '<th>Tono</th>' : ''}`;
    const fila = l => `<tr><td><b>${esc(est ? l.modelo : l.madera)}</b>${l.nota ? `<div class="l2">${esc(l.nota)}</div>` : ''}</td>
      ${est ? `<td>${esc(l.personas || '-')}</td><td>${esc(l.color)}</td><td>${l.madera ? esc(l.madera) + tarEstMedidaTxt(l) : '<span class="rojo">sin dato</span>'}</td>` : `<td class="nw">${esc(tarMedidaTxt(l))}${l.personas ? `<span class="l2"> · ${l.personas} p.</span>` : ''}</td>${barn ? `<td>${esc(l.tono)}</td>` : ''}`}
      <td class="num"><b>${l.cantidad}</b></td>
      <td class="nw">${abierta && tarPuedeLinea(l, t) ? `<button class="btn chico borde" data-linea="${l.id}" title="Corregir o borrar">✎</button>` : ''}</td></tr>`;
    return `<h3 class="tar-grupo">${nombre} <span class="gris">· ${total}</span></h3>
      <div class="tabla-env"><table class="lista tar-tabla"><thead><tr>${cab}<th class="num">Cantidad</th><th></th></tr></thead><tbody>${ls.map(fila).join('')}</tbody></table></div>`;
  }).join('');
  return `${puedeAgregar ? tarFormLineaHtml(t.id) : ''}
    ${grupos || `<div class="gris">${abierta ? 'Todavía no hay nada contado.' : 'No se contó nada.'}</div>`}`;
}

/* Formulario de una línea. En la tarea va abierto y recuerda lo último elegido, para cargar rápido varias parecidas. */
function tarCamposLinea(v) {
  const g = v.grupo || 'estructura', est = g === 'estructura';
  const sel = (name, ops, actual, vacio) => `<select name="${name}">${vacio ? `<option value="">${vacio}</option>` : ''}${ops.map(o => { const [val, txt] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(val)}" ${String(actual) === String(val) ? 'selected' : ''}>${esc(txt)}</option>`; }).join('')}</select>`;
  const madera = v.madera || 'Pino';
  const medOps = TAR_MEDIDAS[madera].map(([p, l, a]) => [`${p}|${l}|${a}`, `${p} personas · ${l} x ${a}`]).concat([['otra', 'Otra medida']]);
  const medAct = v.medida || (v.largo ? (TAR_MEDIDAS[madera].some(([p, l, a]) => p === v.personas && l === v.largo && a === v.ancho) ? `${v.personas}|${v.largo}|${v.ancho}` : 'otra') : medOps[1][0]);
  const modeloAct = v.modelo && !TAR_MODELOS.includes(v.modelo) ? 'Otro' : (v.modelo || 'Venecia');
  return `<div class="tar-segm">${TAR_GRUPOS.map(([k, t]) => `<button type="button" class="btn ${g === k ? 'primario' : 'borde'}" data-grupo="${k}">${t}</button>`).join('')}</div>
    <div class="tar-campos">
      ${est ? `<label>Modelo ${sel('modelo', TAR_MODELOS, modeloAct)}</label>
        <label class="tar-otro ${modeloAct === 'Otro' ? '' : 'oculto'}">¿Cuál? <input name="modelo_otro" value="${esc(modeloAct === 'Otro' ? (v.modelo === 'Otro' ? '' : v.modelo || '') : '')}" placeholder="Ej. Roma"></label>
        <label>Personas ${sel('personas', [4, 6, 8], v.personas ?? (modeloAct === 'Bancas' ? '' : 6), '—')}</label>
        <label>Color ${sel('color', TAR_COLORES, v.color || 'Negra')}</label>
        <label title="La de lenga es más larga (cubierta estándar más grande)">Para cubierta de ${sel('madera_est', ['Pino', 'Lenga'], v.madera_est || (['Pino', 'Lenga'].includes(v.madera) ? v.madera : 'Pino'))}</label>`
      : `<label>Madera ${sel('madera', ['Pino', 'Lenga', 'Roble Americano', 'Roble Chileno'], madera)}</label>
        <label class="tar-med">Medida ${sel('medida', medOps, medAct)}</label>
        <label class="tar-otra ${medAct === 'otra' ? '' : 'oculto'}">Largo x ancho (cm) <span class="tar-lxa"><input type="number" name="largo" min="20" max="400" value="${esc(medAct === 'otra' ? v.largo || '' : '')}" placeholder="170"> x <input type="number" name="ancho" min="20" max="300" value="${esc(medAct === 'otra' ? v.ancho || '' : '')}" placeholder="90"></span></label>
        ${g === 'cubierta_barnizada' ? `<label>Tono ${sel('tono', TAR_TONOS, v.tono || '1')}</label>` : ''}`}
      <label>Cantidad <input type="number" name="cantidad" min="1" max="500" inputmode="numeric" value="${esc(v.cantidad || '')}" required></label>
      <label class="tar-nota">Nota (opcional) <input name="nota" value="${esc(v.nota || '')}" placeholder="Ej. cuadrada, con un detalle"></label>
    </div>`;
}
function tarFormLineaHtml(tareaId) {
  const v = TAR.form[tareaId] || {};
  return `<form class="tar-form" data-form="${tareaId}">${tarCamposLinea(v)}<div class="acciones"><button class="btn primario" type="submit">+ Agregar</button></div></form>`;
}
// Lee el formulario y devuelve la fila para la base (o lanza un error claro)
function tarLeerLinea(f, grupo) {
  const val = n => f.elements[n] ? f.elements[n].value.trim() : '';
  const fila = { grupo, cantidad: Number(val('cantidad')), nota: val('nota') || null, modelo: null, personas: null, color: null, madera: null, largo: null, ancho: null, tono: null };
  if (!(fila.cantidad >= 1)) throw new Error('Falta la cantidad');
  if (grupo === 'estructura') {
    fila.modelo = val('modelo') === 'Otro' ? val('modelo_otro') : val('modelo');
    if (!fila.modelo) throw new Error('Escribe cuál es el modelo');
    fila.personas = val('personas') ? Number(val('personas')) : null; fila.color = val('color');
    fila.madera = val('madera_est') || null;   // 17-nov: para qué cubierta es la estructura (la de lenga es más larga)
  } else {
    fila.madera = val('madera');
    if (val('medida') === 'otra') { fila.largo = Number(val('largo')); fila.ancho = Number(val('ancho')); if (!fila.largo || !fila.ancho) throw new Error('Falta el largo y el ancho'); }
    else { const [p, l, a] = val('medida').split('|').map(Number); fila.personas = p; fila.largo = l; fila.ancho = a; }
    if (fila.largo < fila.ancho) [fila.largo, fila.ancho] = [fila.ancho, fila.largo];
    if (grupo === 'cubierta_barnizada') fila.tono = val('tono');
  }
  return fila;
}
// Recordar lo elegido (sin la cantidad ni la nota) para la siguiente línea
function tarRecordar(f, grupo) {
  const val = n => f.elements[n] ? f.elements[n].value : undefined;
  const v = { grupo };
  ['modelo', 'personas', 'color', 'madera', 'madera_est', 'medida', 'tono'].forEach(n => { if (val(n) !== undefined) v[n] = val(n); });
  if (v.modelo === 'Otro') v.modelo = val('modelo_otro') || 'Otro';
  if (v.personas !== undefined) v.personas = v.personas ? Number(v.personas) : '';
  if (v.medida === 'otra') { v.largo = Number(val('largo')) || ''; v.ancho = Number(val('ancho')) || ''; }
  return v;
}
// Cambios dentro del formulario (grupo, modelo Otro, madera, otra medida) sin perder lo escrito
function tarActivarCampos(cont, getV, setV) {
  $$('[data-grupo]', cont).forEach(b => b.onclick = () => { const v = getV(); setV({ ...v, grupo: b.dataset.grupo, medida: undefined }); });
  const f = cont.closest('form') || cont;
  const m = f.elements && f.elements.modelo; if (m) m.onchange = () => { $('.tar-otro', f).classList.toggle('oculto', m.value !== 'Otro'); if (m.value === 'Bancas') f.elements.personas.value = ''; };
  const md = f.elements && f.elements.madera; if (md) md.onchange = () => { const v = getV(); setV({ ...v, madera: md.value, medida: undefined, largo: undefined, ancho: undefined }); };
  const me = f.elements && f.elements.medida; if (me) me.onchange = () => $('.tar-otra', f).classList.toggle('oculto', me.value !== 'otra');
}

/* ---------- eventos ---------- */
function tarEventos(D) {
  const tarea = id => D.tareas.find(t => t.id === Number(id));
  $$('details.tar-compra, details.tar-compras').forEach(d => { d.ontoggle = ev => { ev.stopPropagation(); const k = d.dataset.compras ? 'compras' : 'c' + d.dataset.compra; if (d.open) TAR.abiertas.add(k); else TAR.abiertas.delete(k); }; });
  $$('[data-compra-item]').forEach(c => c.onchange = async () => {
    c.disabled = true;
    try { await rpc('marcar_item_comprado', { p_item_id: Number(c.dataset.compraItem), p_cantidad: c.checked ? null : 0 }); await vTareas(); }
    catch (e) { aviso(errorDe(e), true); c.checked = !c.checked; c.disabled = false; }
  });
  $$('[data-compra-todo]').forEach(b => b.onclick = async () => {
    b.disabled = true;
    try { await rpc('marcar_solicitud_comprada', { p_id: Number(b.dataset.compraTodo) }); aviso('Todo marcado como comprado'); await vTareas(); }
    catch (e) { aviso(errorDe(e), true); b.disabled = false; }
  });
  tarArrastre();
  $$('[data-reagendar]').forEach(b => b.onclick = () => tarReagendar(tarea(b.dataset.reagendar)));
  $$('details.tar-tarea[data-tarea]').forEach(d => {
    d.ontoggle = () => { const id = Number(d.dataset.tarea); if (d.open) { TAR.abiertas.add(id); tarMarcarLeida(tarea(id)); } else TAR.abiertas.delete(id); };
    if (d.open) tarMarcarLeida(tarea(d.dataset.tarea));   // la que se abre sola también cuenta como leída
  });
  $$('[data-item]').forEach(c => c.onchange = async () => {
    c.disabled = true;
    try { await rpc('tarea_item_marcar', { p_id: Number(c.dataset.item), p_hecho: c.checked }); await vTareas(); }
    catch (e) { aviso(errorDe(e), true); c.checked = !c.checked; c.disabled = false; }
  });
  $$('form.tar-form').forEach(f => {
    const id = Number(f.dataset.form);
    const getV = () => ({ ...tarRecordar(f, (TAR.form[id] || {}).grupo || 'estructura'), cantidad: f.elements.cantidad.value, nota: f.elements.nota.value });
    const pintar = v => { TAR.form[id] = v; f.innerHTML = tarCamposLinea(v) + '<div class="acciones"><button class="btn primario" type="submit">+ Agregar</button></div>'; tarActivarCampos(f, getV, pintar); };
    tarActivarCampos(f, getV, pintar);
    f.onsubmit = async ev => {
      ev.preventDefault(); const btn = $('button[type=submit]', f); btn.disabled = true;
      const grupo = (TAR.form[id] || {}).grupo || 'estructura';
      try {
        const fila = tarLeerLinea(f, grupo);
        const { error } = await sb.from('stock_conteo_linea').insert({ ...fila, tarea_id: id }); if (error) throw error;
        TAR.form[id] = tarRecordar(f, grupo); TAR.abiertas.add(id);
        aviso('Agregado'); await vTareas();
        const nf = $(`form.tar-form[data-form="${id}"]`); if (nf) nf.elements.cantidad.focus();
      } catch (e) { aviso(errorDe(e), true); btn.disabled = false; }
    };
  });
  $$('[data-linea]').forEach(b => b.onclick = () => { const l = D.lineas.find(x => x.id === Number(b.dataset.linea)); tarFormLinea(l); });
  $$('[data-hecha]').forEach(b => b.onclick = async () => {
    const t = tarea(b.dataset.hecha);
    if (t.tipo === 'conteo_stock' && !t.lineas && !D.lineas.some(l => l.tarea_id === t.id) && !confirm('No hay nada contado. ¿Marcarlo hecho igual?')) return;
    const faltan = (t.items || []).filter(i => !i.hecho_en).length;
    if (faltan && !confirm(`Quedan ${faltan} casilla${faltan > 1 ? 's' : ''} sin marcar. ¿Marcarlo hecho igual?`)) return;
    b.disabled = true;
    try { await rpc('tarea_marcar', { p_id: t.id, p_hecha: true, p_nota: null }); TAR.abiertas.delete(t.id); aviso('Objetivo hecho. Gracias'); await vTareas(); }
    catch (e) { aviso(errorDe(e), true); b.disabled = false; }
  });
  $$('[data-reabrir]').forEach(b => b.onclick = async () => {
    try { await rpc('tarea_marcar', { p_id: Number(b.dataset.reabrir), p_hecha: false, p_nota: null }); TAR.abiertas.add(Number(b.dataset.reabrir)); await vTareas(); }
    catch (e) { aviso(errorDe(e), true); }
  });
  $$('[data-editar]').forEach(b => b.onclick = () => tarFormTarea(tarea(b.dataset.editar)));
  $$('[data-borrar]').forEach(b => b.onclick = async () => {
    const t = tarea(b.dataset.borrar), n = D.lineas.filter(l => l.tarea_id === t.id).length;
    if (!confirm(`¿Borrar el objetivo «${t.titulo}»?${n ? ` Se borran también sus ${n} líneas contadas.` : ''}`)) return;
    const { error } = await sb.from('tarea_dia').delete().eq('id', t.id); if (error) return aviso(errorDe(error), true);
    aviso('Objetivo borrado'); await vTareas(); tarContarPendientes();
  });
}

/* Corregir o borrar una línea del conteo */
function tarFormLinea(l) {
  let v = { ...l, medida: undefined };
  const pintar = nv => {
    v = nv;
    modal(`<h2>Corregir lo contado</h2><form id="f-tlin">${tarCamposLinea(v)}
      <div class="acciones"><button type="button" class="btn tar-borrar" id="tl-borrar">Borrar</button><span class="espacio"></span><button type="button" class="btn" id="tl-cerrar">Cancelar</button><button class="btn primario" type="submit">Guardar</button></div></form>`, 'ancha');
    const f = $('#f-tlin');
    const getV = () => ({ ...tarRecordar(f, v.grupo), cantidad: f.elements.cantidad.value, nota: f.elements.nota.value });
    tarActivarCampos(f, getV, pintar);
    $('#tl-cerrar').onclick = cerrarModal;
    $('#tl-borrar').onclick = async () => {
      if (!confirm('¿Borrar esta línea?')) return;
      const { error } = await sb.from('stock_conteo_linea').delete().eq('id', l.id); if (error) return aviso(errorDe(error), true);
      cerrarModal(); aviso('Línea borrada'); vTareas();
    };
    f.onsubmit = async ev => {
      ev.preventDefault();
      try {
        const fila = tarLeerLinea(f, v.grupo);
        const { data, error } = await sb.from('stock_conteo_linea').update(fila).eq('id', l.id).select('id'); if (error) throw error;
        if (!data || !data.length) throw new Error('No se pudo guardar: el objetivo ya está hecho o la línea es de otra persona');
        cerrarModal(); aviso('Corregido'); vTareas();
      } catch (e) { aviso(errorDe(e), true); }
    };
  };
  pintar(v);
}

/* Nueva tarea o editar (solo Harold) */
function tarFormTarea(t) {
  const areas = [...new Set((TAR.maestros || []).map(m => m.area_taller).filter(Boolean))];
  const PERSONAS = [['', 'Cualquiera'], [yo.id, yo.nombre.split(' ')[0]], [TAR_ALEXIS, 'Alexis'],
    ...areas.map(a => ['area:' + a, 'Equipo ' + TAR_NOMBRE_AREA(a) + ' (todos)']), ...(TAR.maestros || []).map(m => [m.id, m.nombre.split(' ')[0] + ' (' + TAR_NOMBRE_AREA(m.area_taller) + ')'])];
  const x = t ? { ...t, responsable: t.area_taller ? 'area:' + t.area_taller : t.responsable } : { fecha: hoyISO(), tipo: 'texto', responsable: PERSONAS[2][0] };
  modal(`<h2>${t ? 'Editar objetivo' : 'Nuevo objetivo'}</h2><form id="f-tarea" class="campos tar-campos-tarea">
    <label class="campo ancho">Qué hay que hacer <input name="titulo" value="${esc(x.titulo || '')}" required placeholder="Ej. Ordenar las cubiertas de pino"></label>
    <label class="campo ancho">Detalle (opcional) <textarea name="detalle" placeholder="Cómo hacerlo, para qué es">${esc(x.detalle || '')}</textarea></label>
    <label class="campo ancho">Casillas para marcar (opcional, una por línea) <textarea name="items" placeholder="Vesto Morel 18 mm&#10;Durolac">${esc((x.items || []).map(i => i.texto).join('\n'))}</textarea></label>
    <label class="campo">Día <input type="date" name="fecha" value="${esc(x.fecha)}" required></label>
    <label class="campo">Hora (opcional) <input type="time" name="hora" value="${esc((x.hora || '').slice(0, 5))}"></label>
    <label class="campo">Quién <select name="responsable">${PERSONAS.map(([id, n]) => `<option value="${id}" ${String(x.responsable || '') === id ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>
    <label class="campo">Tipo <select name="tipo"><option value="texto" ${x.tipo === 'texto' ? 'selected' : ''}>Objetivo simple</option><option value="conteo_stock" ${x.tipo === 'conteo_stock' ? 'selected' : ''}>Conteo de stock de mesas</option></select></label>
    <label class="campo ancho" style="display:flex;flex-direction:row;gap:8px;align-items:center"><input type="checkbox" name="urgente" style="width:auto" ${x.urgente ? 'checked' : ''}> Urgente: le avisa al tiro y le insiste una vez si no lo abre</label>
    <div class="acciones ancho"><button type="button" class="btn" id="tt-cerrar">Cancelar</button><button class="btn primario" type="submit">Guardar</button></div></form>`, 'ancha');
  const f = $('#f-tarea');
  f.tipo.onchange = () => { if (f.tipo.value === 'conteo_stock' && !f.titulo.value) f.titulo.value = 'Conteo de stock de mesas'; };
  $('#tt-cerrar').onclick = cerrarModal;
  f.onsubmit = async ev => {
    ev.preventDefault();
    const fila = { titulo: f.titulo.value.trim(), detalle: f.detalle.value.trim() || null, fecha: f.fecha.value, hora: f.hora.value || null, responsable: f.responsable.value.startsWith('area:') ? null : (f.responsable.value || null), area_taller: f.responsable.value.startsWith('area:') ? f.responsable.value.slice(5) : null, tipo: f.tipo.value, urgente: f.urgente.checked };
    const r = t ? await sb.from('tarea_dia').update(fila).eq('id', t.id).select('id') : await sb.from('tarea_dia').insert(fila).select('id');
    if (r.error) return aviso(errorDe(r.error), true);
    // Casillas: las que siguen igual se mantienen (con su marca), las quitadas se borran y las nuevas se agregan
    const id = t ? t.id : r.data[0].id, nuevas = f.items.value.split('\n').map(x => x.trim()).filter(Boolean), antes = (t && t.items) || [];
    const borrar = antes.filter(i => !nuevas.includes(i.texto)).map(i => i.id);
    if (borrar.length) { const e = await sb.from('tarea_item').delete().in('id', borrar); if (e.error) return aviso(errorDe(e.error), true); }
    const agregar = nuevas.map((texto, k) => ({ tarea_id: id, texto, orden: k + 1 })).filter(x => !antes.some(i => i.texto === x.texto));
    if (agregar.length) { const e = await sb.from('tarea_item').insert(agregar); if (e.error) return aviso(errorDe(e.error), true); }
    cerrarModal(); aviso(t ? 'Objetivo guardado' : 'Objetivo creado'); await vTareas(); tarContarPendientes();
  };
}
