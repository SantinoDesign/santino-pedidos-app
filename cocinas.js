/* Santino Pedidos · Cocinas (CRM), 05-dic-2026, migración 0117 (T-337).
   Harold: un CRM tipo tablero con estado, prioridad y perfil por cliente, que se actualice solo, en una pestaña propia, y que el
   aviso a Meta sea estricto. Solo Harold (la base entrega las filas solo a admin; la pestaña se esconde a los demás).
   Qué se mueve solo (privado.crm_sincronizar cada 10 min y la función crm-cocinas):
     visita en el calendario de hola@ -> Visita agendada (y Visita hecha cuando pasa la hora) · cotización del mismo teléfono ->
     Cotizado · pedido -> Ganado. Solo hacia adelante. Harold arrastra para todo lo demás.
   Cada cambio de etapa (arrastrado o automático) encola su aviso a Meta en la base: Schedule, Cotizado o Purchase, una vez por
   lead; la franja roja de arriba aparece si alguno no salió.
   Se carga antes de app.js y usa sus utilidades (sb, yo, $, $$, esc, aviso, modal, fecha, pesos, barra, rpc…) en tiempo de ejecución. */
'use strict';

const CRM_ETAPAS = [
  ['nuevo', 'Nuevo', 'var(--panel)', 'var(--gris)'],
  ['contactado', 'Contactado', 'var(--panel)', 'var(--gris)'],
  ['visita_propuesta', 'Visita propuesta', 'var(--azul-suave)', 'var(--azul-osc)'],
  ['visita_agendada', 'Visita agendada', 'var(--azul-claro)', 'var(--azul-osc)'],
  ['visita_hecha', 'Visita hecha', 'var(--azul-claro)', 'var(--azul-osc)'],
  ['cotizado', 'Cotizado', 'var(--azul)', '#fff'],
  ['seguimiento_1', 'Seguimiento 1', 'var(--azul)', '#fff'],
  ['seguimiento_2', 'Seguimiento 2', 'var(--azul-osc)', '#fff'],
  ['cierre_amable', 'Cierre amable', 'var(--azul-osc)', '#fff'],
  ['ganado', 'Ganado', 'var(--verde)', '#fff'],
  ['perdido', 'Perdido', 'var(--gris-3)', '#fff'],
  ['reentrada', 'Reentrada', 'var(--ambar)', 'var(--ambar-txt)'],
];
const CRM_NOTA = { cierre_amable: 'Un solo cierre tras 2 mensajes sin respuesta', reentrada: 'Se retoma a los 60 a 90 días', ganado: 'Con pedido ligado', visita_agendada: 'Llegan solas del calendario', cotizado: 'Llegan solas con la cotización' };
const CRM_EVENTO = { Schedule: 'Visita', Cotizado: 'Cotizado', Purchase: 'Venta' };
const CRM = { filtro: '', agenda: false, sem: 0 };
const crmEtiqueta = k => (CRM_ETAPAS.find(e => e[0] === k) || [k, k])[1];
const crmDias = s => s ? Math.max(0, Math.floor((Date.now() - new Date(s).getTime()) / 864e5)) : null;
function crmRango(r) {
  if (!r) return '';
  if (/persona/i.test(r)) return 'precio en persona';
  const n = (r.match(/\d[\d.]*/g) || []).map(x => Number(x.replace(/\./g, '')) / 1e6).map(x => String(x).replace('.', ','));
  return n.length === 2 ? `$${n[0]} a ${n[1]} M` : r;
}
const crmPlazo = p => !p ? '' : p === 'lo_antes_posible' ? 'apurado' : 'quiere más info';
const crmAnuncio = a => a ? String(a).replace(/^\[|\]$/g, '').replace(/^A-cocina-/, '').replace(/-/g, ' ') : '';
const crmWa = tel => `https://web.whatsapp.com/send?phone=${String(tel || '').replace(/\D/g, '')}`;   // R-354: directo al chat de WhatsApp Web
function crmMillones(n) { return n ? '$' + (n / 1e6).toLocaleString('es-CL', { maximumFractionDigits: 1 }) + ' M' : ''; }
function crmHora(s) { const d = new Date(s); return `${fecha(s, true)} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; }

async function crmCargar() {
  const q = async p => { const { data, error } = await p; if (error) throw error; return data || []; };
  const [leads, visitas] = await Promise.all([
    q(sb.from('crm_v_cocinas').select('*').order('id')),
    q(sb.from('crm_visita_calendario').select('*').order('inicio', { ascending: false }).limit(200)),
  ]);
  return { leads, visitas };
}

async function vCocinas() {
  if (!esHarold() && !(yo && yo.rol === 'admin')) { app.innerHTML = barra('#/cocinas') + `<div class="contenido"><div class="seccion"><h2>Cocinas</h2><p>Esta sección es solo de Harold.</p></div></div>`; return; }
  const D = await crmCargar();
  CRM.datos = D;
  const malos = D.leads.flatMap(l => (l.meta || []).filter(m => m.estado === 'error' || m.estado === 'vencido').map(m => ({ l, m })));
  const sinLead = D.visitas.filter(v => !v.lead_id && v.estado === 'activa');
  const ultimaLectura = D.visitas.reduce((a, v) => v.visto_en > a ? v.visto_en : a, '');
  const calViejo = !ultimaLectura || Date.now() - new Date(ultimaLectura).getTime() > 3 * 3600e3;
  const n = k => D.leads.filter(l => l.etapa === k).length;
  const alertas = [
    malos.length ? `<div class="crm-alerta rojo"><strong>Meta: ${malos.length} aviso${malos.length > 1 ? 's' : ''} sin enviar.</strong> ${malos.map(({ l, m }) => `${esc(CRM_EVENTO[m.evento])} de ${esc(l.nombre)} (${m.estado === 'vencido' ? 'pasó el plazo de 7 días' : esc(m.error || 'error')})`).join(' · ')} <button class="btn chico borde" id="crm-reintentar">Reintentar</button></div>` : '',
    sinLead.length ? `<div class="crm-alerta ambar"><strong>${sinLead.length} visita${sinLead.length > 1 ? 's' : ''} del calendario sin cliente:</strong> ${sinLead.map(v => `${esc(v.nombre || v.titulo)} · ${crmHora(v.inicio)} <button class="btn chico borde" data-ligar-visita="${esc(v.evento_id)}">Ligar</button>`).join(' · ')}</div>` : '',
    calViejo ? `<div class="crm-alerta ambar" title="El Apps Script de hola@ lee el calendario cada 15 minutos">El calendario de visitas ${ultimaLectura ? 'no se lee desde el ' + esc(fechaHora(ultimaLectura)) : 'todavía no se ha leído'}: las visitas nuevas no entran solas.</div>` : '',
  ].join('');
  app.innerHTML = barra('#/cocinas') + `<div class="sub"><span><strong>Cocinas:</strong> ${D.leads.length} clientes · ${n('visita_agendada')} visitas agendadas · ${n('cotizado') + n('seguimiento_1') + n('seguimiento_2')} cotizados en curso · ${n('ganado')} ganados</span>
      <span class="crm-acc"><button class="btn chico ${CRM.agenda ? 'primario' : 'borde'}" id="crm-agenda-btn">Agenda</button><input id="crm-buscar" placeholder="Buscar nombre, comuna o teléfono" value="${esc(CRM.filtro)}" style="min-width:200px"></span></div>
    <div class="contenido">${alertas}<div id="crm-agenda"></div><div class="crm-tablero">${CRM_ETAPAS.map(([k, t, bg, fg]) => {
      const items = D.leads.filter(l => l.etapa === k).filter(crmCoincide).sort(crmOrden);
      return `<div class="crm-col" data-etapa="${k}"><div class="col-cab" style="background:${bg};color:${fg}"><span>${t}</span><span class="n">${items.length}</span></div>${CRM_NOTA[k] ? `<div class="crm-nota">${CRM_NOTA[k]}</div>` : ''}${items.map(crmTarjeta).join('')}</div>`;
    }).join('')}</div></div>`;
  crmActivar();
}

// Agenda de la semana (Harold, 09-dic-2026): lunes a sábado con las visitas por hora y lo que toca cada día; se despliega con el botón Agenda.
const CRM_DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const crmISO = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function crmLunes(off) { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + off * 7); return d; }
function crmAgenda(D) {
  const lun = crmLunes(CRM.sem), hoy = crmISO(new Date());
  const vivos = D.leads.filter(l => !['ganado', 'perdido'].includes(l.etapa));
  const dias = CRM_DIAS.map((nom, i) => {
    const d = new Date(lun); d.setDate(lun.getDate() + i); const iso = crmISO(d);
    const vis = vivos.filter(l => l.visita_en && crmISO(new Date(l.visita_en)) === iso).sort((a, b) => new Date(a.visita_en) - new Date(b.visita_en));
    const pasado = iso < hoy;
    const toca = pasado ? [] : vivos.filter(l => l.proxima_fecha === iso && !vis.includes(l));
    const atras = iso === hoy ? vivos.filter(l => l.proxima_fecha && l.proxima_fecha < hoy && !(l.visita_en && crmISO(new Date(l.visita_en)) >= hoy)) : [];
    const hh = l => { const x = new Date(l.visita_en); return String(x.getHours()).padStart(2, '0') + ':' + String(x.getMinutes()).padStart(2, '0'); };
    return `<div class="ag-dia ${iso === hoy ? 'hoy' : ''} ${pasado ? 'pasado' : ''}"><div class="ag-cab">${nom} ${d.getDate()}</div>
      ${vis.map(l => `<div class="ag-i ag-v" data-id="${l.id}" title="${esc(l.proxima_accion || '')}"><strong>${hh(l)}</strong> ${esc(l.nombre)}${l.comuna ? ` <span class="gris">${esc(l.comuna)}</span>` : ''} <a class="crm-wa" href="${crmWa(l.telefono)}" target="_blank" rel="noopener">WSP</a></div>`).join('')}
      ${toca.map(l => `<div class="ag-i ag-t" data-id="${l.id}" title="${esc(l.proxima_accion || '')}"><strong>${esc(l.nombre)}</strong> <span class="gris">${esc((l.proxima_accion || '').slice(0, 70))}</span></div>`).join('')}
      ${atras.length ? `<details class="ag-atras"><summary>${atras.length} atrasadas</summary>${atras.map(l => `<div class="ag-i ag-t" data-id="${l.id}" title="${esc(l.proxima_accion || '')}"><strong>${esc(l.nombre)}</strong> <span class="gris">${esc((l.proxima_accion || '').slice(0, 60))}</span></div>`).join('')}</details>` : ''}
      ${vis.length || toca.length || atras.length ? '' : '<div class="gris ag-vacio">Libre</div>'}</div>`;
  }).join('');
  const fin = new Date(lun); fin.setDate(lun.getDate() + 5);
  return `<div class="crm-agenda"><div class="ag-barra"><button class="btn chico borde" data-ag="-1">‹</button><strong>Semana del ${lun.getDate()} al ${fin.getDate()} de ${fin.toLocaleDateString('es-CL', { month: 'long' })}</strong><button class="btn chico borde" data-ag="1">›</button>${CRM.sem ? '<button class="btn chico borde" data-ag="0">Esta semana</button>' : ''}</div><div class="ag-dias">${dias}</div></div>`;
}
function crmAgendaPintar() {
  const c = $('#crm-agenda'); if (!c || !CRM.datos) return;
  c.innerHTML = CRM.agenda ? crmAgenda(CRM.datos) : '';
  const bt = $('#crm-agenda-btn'); if (bt) bt.className = 'btn chico ' + (CRM.agenda ? 'primario' : 'borde');
  $$('[data-ag]').forEach(x => x.onclick = () => { CRM.sem = x.dataset.ag === '0' ? 0 : CRM.sem + Number(x.dataset.ag); crmAgendaPintar(); });
  $$('.ag-i').forEach(x => x.onclick = ev => { if (ev.target.closest('a')) return; crmFicha(Number(x.dataset.id)); });
}
function crmCoincide(l) {
  const f = norm0(CRM.filtro); if (!f) return true;
  return [l.nombre, l.comuna, l.telefono, l.cot_numero && 'cot ' + l.cot_numero, l.ped_numero].some(x => norm0(x).includes(f));
}
const norm0 = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const CRM_PRIO = { alta: 0, media: 1, baja: 2 };
function crmOrden(a, b) { return (CRM_PRIO[a.prioridad] ?? 1) - (CRM_PRIO[b.prioridad] ?? 1) || String(a.proxima_fecha || '9').localeCompare(String(b.proxima_fecha || '9')) || b.id - a.id; }

function crmTarjeta(l) {
  // Tarjeta liviana (Harold, 09-dic-2026): solo lo que se necesita de un vistazo (nombre, WhatsApp, visita, qué toca); el resto
  // (formulario, perfil, anuncio, avisos a Meta, cotización completa) vive en la ficha, que se abre con un clic.
  const dias = crmDias(l.ultimo_mensaje_en);
  const teToca = l.ultimo_de === 'cliente' && !['ganado', 'perdido'].includes(l.etapa);
  const alta = l.prioridad === 'alta' ? '<span class="chip urgente">ALTA</span>' : '';
  const vencida = l.proxima_fecha && l.proxima_fecha < hoyISO();
  const prox = l.proxima_accion ? `<div class="crm-prox ${vencida ? 'vencida' : ''}" title="${esc(l.proxima_accion)}">${l.proxima_fecha ? `<strong>${fecha(l.proxima_fecha, true)}</strong> ` : ''}${esc(l.proxima_accion)}</div>` : '';
  const visita = l.visita_en && new Date(l.visita_en) > new Date() ? `<div class="crm-visita">Visita ${crmHora(l.visita_en)}</div>` : '';
  const docs = [l.cot_numero ? `<a href="#/cotizacion/${l.cotizacion_id}" class="cod">Cot ${l.cot_numero}</a>` : '', l.ped_numero ? `<a href="#/pedido/${l.pedido_id}" class="cod">${esc(l.ped_numero)}</a>` : ''].filter(Boolean).join(' ');
  const malo = (l.meta || []).some(m => m.estado === 'error' || m.estado === 'vencido') ? ' <span class="crm-meta error" title="Un aviso a Meta no salió: abre la ficha">Meta ⚠</span>' : '';
  return `<div class="crm-tar ${l.prioridad === 'baja' ? 'baja' : ''}" draggable="true" data-id="${l.id}" data-etapa="${l.etapa}">
    <div class="t1"><span class="nombre">${esc(l.nombre || l.telefono)}</span><a class="crm-wa" href="${crmWa(l.telefono)}" target="_blank" rel="noopener" title="Abrir el chat en WhatsApp Web">WSP</a></div>
    <div class="gris">${[l.comuna ? `<span class="com">${esc(l.comuna)}</span>` : '', dias != null ? `<span title="Último mensaje ${esc(fechaHora(l.ultimo_mensaje_en))}${l.ultimo_de ? ' de ' + (l.ultimo_de === 'cliente' ? 'el cliente' : 'Santino') : ''}">${dias} d</span>` : '', docs].filter(Boolean).join(' · ')}${alta ? ' ' + alta : ''}${teToca ? ' <span class="chip urgente" title="El último mensaje es del cliente">TE TOCA</span>' : ''}${malo}</div>
    ${visita}${prox}
  </div>`;
}

function crmActivar() {
  const ab = $('#crm-agenda-btn'); if (ab) ab.onclick = () => { CRM.agenda = !CRM.agenda; crmAgendaPintar(); };
  crmAgendaPintar();
  const b = $('#crm-buscar'); if (b) b.oninput = () => { CRM.filtro = b.value; const pos = b.selectionStart; vCocinasPintar(); const nb = $('#crm-buscar'); nb.focus(); nb.setSelectionRange(pos, pos); };
  const r = $('#crm-reintentar'); if (r) r.onclick = async () => { try { const n = await rpc('crm_reintentar', {}); aviso(`Reintentando ${n} aviso${n === 1 ? '' : 's'}`); setTimeout(() => vCocinas().catch(() => {}), 4000); } catch (e) { aviso(errorDe(e), true); } };
  $$('[data-ligar-visita]').forEach(x => x.onclick = () => crmLigarVisita(x.dataset.ligarVisita));
  let arr = null;
  $$('.crm-tar').forEach(t => {
    t.ondragstart = ev => { arr = t; t.classList.add('arrastrando'); ev.dataTransfer.effectAllowed = 'move'; };
    t.ondragend = () => { t.classList.remove('arrastrando'); $$('.crm-col').forEach(c => c.classList.remove('sobre')); };
    t.onclick = ev => { if (ev.target.closest('a,button')) return; crmFicha(Number(t.dataset.id)); };
  });
  $$('.crm-col').forEach(col => {
    col.ondragover = ev => { ev.preventDefault(); col.classList.add('sobre'); };
    col.ondragleave = () => col.classList.remove('sobre');
    col.ondrop = async ev => {
      ev.preventDefault(); col.classList.remove('sobre'); if (!arr) return;
      const id = Number(arr.dataset.id), de = arr.dataset.etapa, a = col.dataset.etapa; arr = null;
      if (de === a) return;
      const l = CRM.datos.leads.find(x => x.id === id);
      if (a === 'ganado' && !l.pedido_id) return crmFicha(id, 'Para marcar Ganado liga el pedido: Meta recibe la venta con su total.');
      try { await rpc('crm_mover', { p_lead: id, p_etapa: a }); aviso(`${l.nombre}: ${crmEtiqueta(a)}${crmAvisaMeta(l, a) ? ' · aviso a Meta en camino' : ''}`); }
      catch (e) { aviso(errorDe(e), true); }
      vCocinas().catch(e => aviso(errorDe(e), true));
    };
  });
}
// Repinta sin volver a pedir los datos (al escribir en el buscador)
function vCocinasPintar() { const D = CRM.datos; if (!D) return; $$('.crm-col').forEach(col => { const k = col.dataset.etapa; const items = D.leads.filter(l => l.etapa === k).filter(crmCoincide).sort(crmOrden); col.querySelectorAll('.crm-tar').forEach(x => x.remove()); col.insertAdjacentHTML('beforeend', items.map(crmTarjeta).join('')); col.querySelector('.n').textContent = items.length; }); crmActivar(); }
function crmAvisaMeta(l, a) {
  const ev = ['visita_agendada', 'visita_hecha'].includes(a) ? 'Schedule' : a === 'cotizado' ? 'Cotizado' : a === 'ganado' ? 'Purchase' : null;
  return ev && !(l.meta || []).some(m => m.evento === ev);
}

async function crmFicha(id, avisoTxt) {
  const l = CRM.datos.leads.find(x => x.id === id); if (!l) return;
  const { data: hist } = await sb.from('crm_movimiento').select('*').eq('lead_id', id).order('en', { ascending: false }).limit(20);
  const sel = (nombre, ops, val) => `<select name="${nombre}"><option value="">-</option>${ops.map(([v, t]) => `<option value="${v}" ${v === val ? 'selected' : ''}>${t}</option>`).join('')}</select>`;
  modal(`<h2>${esc(l.nombre)} <small class="gris">${esc(l.comuna || '')}</small></h2>
    ${avisoTxt ? `<div class="crm-alerta ambar">${esc(avisoTxt)}</div>` : ''}
    <p class="gris">${esc(l.telefono)} · <a href="${crmWa(l.telefono)}" target="_blank" rel="noopener">Abrir WhatsApp</a> · llegó ${fecha(l.primer_contacto_en)}${l.anuncio ? ' · anuncio ' + esc(crmAnuncio(l.anuncio)) : ''}</p>
    <p class="gris">Formulario: ${esc([l.rango, l.tamano, l.etapa_formulario, crmPlazo(l.plazo)].filter(Boolean).join(' · ') || '-')}</p>
    <form id="crm-f" class="crm-form">
      <label>Etapa ${sel('etapa', CRM_ETAPAS.map(e => [e[0], e[1]]), l.etapa)}</label>
      <label>Prioridad ${sel('prioridad', [['alta', 'Alta'], ['media', 'Media'], ['baja', 'Baja']], l.prioridad)}</label>
      <label>Perfil ${sel('perfil', [['si', 'Sí'], ['dudoso', 'Dudoso'], ['no', 'No']], l.perfil)}</label>
      <label class="ancho">Próxima acción <input name="proxima_accion" value="${esc(l.proxima_accion || '')}" placeholder="Qué toca y quién"></label>
      <label>Fecha <input type="date" name="proxima_fecha" value="${esc(l.proxima_fecha || '')}"></label>
      <label>Cotización N° <input name="cot" value="${esc(l.cot_numero || '')}" placeholder="3448" inputmode="numeric"></label>
      <label>Pedido <input name="ped" value="${esc(l.ped_numero || '')}" placeholder="P26-021 o W3171"></label>
      <label class="ancho">Nota <textarea name="nota" rows="2">${esc(l.nota || '')}</textarea></label>
      <div class="ancho" style="display:flex;gap:8px;justify-content:flex-end"><button type="button" class="btn" onclick="cerrarModal()">Cerrar</button><button class="btn primario">Guardar</button></div>
    </form>
    <h3>Avisos a Meta</h3>${(l.meta || []).length ? `<table class="lista compacta"><tr><th>Evento</th><th>Estado</th><th>Hora del hecho</th><th>Enviado</th></tr>${l.meta.map(m => `<tr><td>${esc(CRM_EVENTO[m.evento])}</td><td>${esc(m.estado)}${m.error ? ' · ' + esc(m.error) : ''}</td><td>${esc(fechaHora(m.event_time))}</td><td>${esc(fechaHora(m.enviado_en) || '-')}</td></tr>`).join('')}</table>` : '<p class="gris">Ninguno todavía.</p>'}
    <h3>Historial</h3>${(hist || []).length ? `<ul class="crm-hist">${hist.map(h => `<li>${esc(fechaHora(h.en))} · ${esc(h.de ? crmEtiqueta(h.de) + ' → ' : '')}${esc(crmEtiqueta(h.a))} <span class="gris">(${esc(h.origen)}${h.detalle ? ': ' + esc(h.detalle) : ''})</span></li>`).join('')}</ul>` : '<p class="gris">Sin movimientos.</p>'}`, 'ancha');
  $('#crm-f').onsubmit = async ev => {
    ev.preventDefault(); const f = Object.fromEntries(new FormData(ev.target));
    try {
      const cambios = { prioridad: f.prioridad, perfil: f.perfil, proxima_accion: f.proxima_accion, proxima_fecha: f.proxima_fecha, nota: f.nota };
      if (String(f.cot || '') !== String(l.cot_numero || '')) {
        if (!f.cot) cambios.cotizacion_id = '';
        else { const { data } = await sb.from('cotizacion').select('id').eq('numero', Number(f.cot)).maybeSingle(); if (!data) throw new Error('No existe la cotización ' + f.cot); cambios.cotizacion_id = String(data.id); }
      }
      let pedidoId = l.pedido_id;
      if (String(f.ped || '').trim().toUpperCase() !== String(l.ped_numero || '').toUpperCase()) {
        if (!f.ped) { cambios.pedido_id = ''; pedidoId = null; }
        else { const { data } = await sb.from('pedido').select('id').ilike('numero', f.ped.trim()).maybeSingle(); if (!data) throw new Error('No existe el pedido ' + f.ped); cambios.pedido_id = String(data.id); pedidoId = data.id; }
      }
      await rpc('crm_editar', { p_lead: id, p: cambios });
      if (f.etapa && f.etapa !== l.etapa) {
        if (f.etapa === 'ganado' && !pedidoId) throw new Error('Para marcar Ganado liga el pedido');
        await rpc('crm_mover', { p_lead: id, p_etapa: f.etapa });
      }
      cerrarModal(); aviso('Guardado'); vCocinas().catch(e => aviso(errorDe(e), true));
    } catch (e) { aviso(errorDe(e), true); }
  };
}

function crmLigarVisita(evento) {
  const v = CRM.datos.visitas.find(x => x.evento_id === evento); if (!v) return;
  const ops = CRM.datos.leads.slice().sort((a, b) => String(a.nombre).localeCompare(String(b.nombre)));
  modal(`<h2>Ligar visita</h2><p>${esc(v.titulo || '')}<br><span class="gris">${crmHora(v.inicio)} · ${esc(v.telefono || '')} ${esc(v.email || '')} · ${esc(v.direccion || '')}</span></p>
    <form id="crm-lv"><select name="lead" required><option value="">Elige el cliente</option>${ops.map(l => `<option value="${l.id}">${esc(l.nombre)} · ${esc(l.comuna || '')} · ${esc(l.telefono)}</option>`).join('')}</select>
    <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px"><button type="button" class="btn" onclick="cerrarModal()">Cerrar</button><button class="btn primario">Ligar</button></div></form>`);
  $('#crm-lv').onsubmit = async ev => { ev.preventDefault(); try { await rpc('crm_ligar_visita', { p_evento: evento, p_lead: Number(new FormData(ev.target).get('lead')) }); cerrarModal(); aviso('Visita ligada'); vCocinas(); } catch (e) { aviso(errorDe(e), true); } };
}
