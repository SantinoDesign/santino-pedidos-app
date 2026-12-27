/* Santino Pedidos · Otros > Gastos (T-376, 27-dic-2026, migración 0147).
   Harold (27-dic): «mejor en la aplicación de Santino ... es más simple y está todo integrado». Los gastos con boleta viven en la
   base. Escáner de boletas y facturas con la cámara del celular (recorte, blanco y negro legible, varias páginas), glosa (el voucher dice el
   monto pero no qué fue) y la foto pegada al mismo gasto. Harold ve todo; Alexis ve y marca SOLO lo suyo (la base lo impone, no esta pantalla).
   Estados: pendiente de clasificar, clasificado, rendido al contador (mes). Clasificar empresa o personal lo decide Harold (R-303).
   Archivos en documentos/gastos/<usuario>/<AAAA-MM>/. Se carga antes de app.js y usa sus utilidades (sb, yo, $, esc, aviso, modal, barra…). */
'use strict';

const GAS = { mes: null, filtro: 'todos', persona: 'todas', datos: [], nombres: {}, urls: {} };
const GAS_CAT = ['Bencina camioneta', 'Taller', 'Insumos taller', 'Herramientas', 'Colación', 'Proyecto a medida', 'Cocina a medida', 'Viaje', 'Suscripción', 'Otro'];
const GAS_MEDIO = ['Por confirmar', 'CMR titular', 'CMR adicional', 'Transferencia', 'Efectivo', 'Otro'];
const GAS_TIPO = ['Boleta', 'Factura', 'Voucher', 'Otro', 'Sin comprobante'];   // «Sin comprobante»: se cuenta, pero no va a la rendición del contador (0148)
// Glosas rápidas: viven en la tabla gasto_glosa (0149) y las edita Harold con «Editar glosas»; tocar una escribe la glosa y su categoría. Estas quedan solo si la tabla no responde
const GAS_GLOSA = ['Colaciones', 'Bencina de la camioneta', 'Insumos del taller', 'Herramientas'].map(texto => ({ texto, categoria: null }));
const gasSinComp = g => g.tipo === 'Sin comprobante';
const gasPorLeer = g => g.monto == null;   // foto sola: Claude lee después el monto y el IVA (scripts/leer_fotos_gastos.js)
const GAS_PERT = [['Empresa', 'Taller o empresa'], ['Personal', 'Personal'], ['Por clasificar', 'No sé']];
const GAS_CUENTA = { 'Colación': 'Colación', 'Bencina camioneta': 'Movilización', 'Viaje': 'Movilización', 'Suscripción': 'Servicios' };   // «Nombre cuenta» de la rendición al contador
const gasEsAdmin = () => yo && yo.rol === 'admin';
const gasMesDe = f => f.slice(0, 7);
const gasMesTxt = m => { const [a, n] = m.split('-'); return MESES_L[+n - 1] + ' ' + a; };
const gasMesMas = (m, d) => { const [a, n] = m.split('-').map(Number); const x = new Date(a, n - 1 + d, 1); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`; };
const gasSigMes = m => { const [a, n] = m.split('-').map(Number); const x = new Date(a, n, 1); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-01`; };
const gasMon = n => n == null ? 'por leer' : (n < 0 ? '−' : '') + pesos(Math.abs(n));
const gasCss = () => {
  if (document.getElementById('gas-css')) return;
  const s = document.createElement('style'); s.id = 'gas-css';
  s.textContent = `.gas-top{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:0 0 10px}.gas-grande{display:flex;width:100%;min-height:58px;font-size:17px;font-weight:700;margin:4px 0 12px}
  .gas-res{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 10px}.gas-res>div{flex:1 1 130px;background:#fff;border:1px solid var(--linea);border-radius:10px;padding:8px 10px}.gas-res b{display:block;font-size:18px;color:var(--azul)}.gas-res span{font-size:12px}
  .gas-fila{display:flex;gap:10px;align-items:flex-start;background:#fff;border:1px solid var(--linea);border-radius:10px;padding:10px 12px;margin:0 0 8px;cursor:pointer}.gas-fila.pend{border-left:4px solid var(--azul)}.gas-fila.rend{background:var(--fondo)}
  .gas-fila .c1{flex:1;min-width:0}.gas-fila .nm{font-weight:600;overflow-wrap:anywhere}.gas-fila .gl{font-size:13px;overflow-wrap:anywhere}.gas-fila .mt{font-weight:700;white-space:nowrap}.gas-chips{display:flex;gap:4px;flex-wrap:wrap;margin-top:4px}
  .gas-sec{margin:16px 0 6px;font-size:13px;font-weight:700;color:var(--azul);text-transform:uppercase;letter-spacing:.03em}.gas-aviso{background:var(--azul-suave);border-radius:10px;padding:10px 12px;margin:0 0 8px;font-size:13px}
  #gf .campo{min-width:0}#gf input,#gf select,#gf textarea{min-width:0;max-width:100%;width:100%}#gf input[type=radio]{width:auto}
  .gas-gl{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1fr) 44px;gap:6px;margin:6px 0}.gas-gl input,.gas-gl select{width:100%;min-width:0;font-size:16px}.gas-gl .btn{padding:0}
  #gf-glosas{flex-wrap:nowrap;overflow-x:auto;gap:6px;padding-bottom:4px}#gf-glosas .btn{flex:none;min-height:38px;padding:0 12px;font-size:13px;white-space:nowrap}
  .gas-fotos{display:flex;gap:8px;flex-wrap:wrap}.gas-fotos .ft{position:relative;width:96px;height:120px;border:1px solid var(--linea);border-radius:8px;overflow:hidden;background:var(--fondo);display:flex;align-items:center;justify-content:center;font-size:12px;text-align:center}
  .gas-fotos img{width:100%;height:100%;object-fit:cover}.gas-fotos .x{position:absolute;top:2px;right:2px;min-height:26px;padding:0 7px}
  .gas-op{display:flex;gap:6px;flex-wrap:wrap}.gas-op label{flex:1 1 90px;display:flex;align-items:center;justify-content:center;border:1px solid #CCD4D8;border-radius:8px;min-height:44px;padding:4px 8px;text-align:center;cursor:pointer;background:#fff;font-size:13px}
  .gas-op input{display:none}.gas-op input:checked+span{font-weight:700;color:#fff}.gas-op label:has(input:checked){background:var(--azul);border-color:var(--azul);color:#fff}
  .gas-crop{position:relative;touch-action:none;max-width:100%;margin:0 auto;line-height:0}.gas-crop canvas{max-width:100%;height:auto;border-radius:6px}`;
  document.head.appendChild(s);
};

/* ---------- datos ---------- */
async function gasCargar() {
  if (!GAS.mes) GAS.mes = hoyISO().slice(0, 7);
  const q = async p => { const { data, error } = await p; if (error) throw error; return data || []; };
  GAS.datos = await q(sb.from('gasto').select('*').gte('fecha', GAS.mes + '-01').lt('fecha', gasSigMes(GAS.mes)).order('fecha', { ascending: false }).order('id', { ascending: false }));
  if (gasEsAdmin()) { try { for (const p of await q(sb.from('perfil').select('id,nombre'))) GAS.nombres[p.id] = p.nombre; } catch (e) { /* sin nombres: se muestra «otro» */ } }
  else GAS.nombres[yo.id] = yo.nombre;
}
const gasQuien = g => GAS.nombres[g.registrado_por] || 'otro';

/* ---------- tarjeta en Otros ---------- */
async function gasTarjeta() {
  try {
    const { data } = await sb.from('gasto').select('estado').eq('estado', 'pendiente');
    const n = (data || []).length;
    return `<a class="modulo" href="#/otros/gastos"><div class="modulo-t">🧾 Gastos</div><div class="gris">Boletas y facturas con foto y glosa${gasEsAdmin() ? ', tarjeta adicional de Liliana y rendición al contador' : ''}</div>${n ? `<div><span class="chip saldo">${n} por clasificar</span></div>` : ''}</a>`;
  } catch (e) { return ''; }
}

/* ---------- pantalla ---------- */
async function vGastos() {
  gasCss();
  app.innerHTML = barra('#/otros') + `<div class="sub"><a href="#/otros">Otros</a> › Gastos</div><div class="contenido"><div class="cargando">Cargando…</div></div>`;
  await gasCargar();
  const D = GAS.datos, esH = gasEsAdmin();
  const vis = D.filter(g => (GAS.filtro === 'todos' || (GAS.filtro === 'pendiente' && g.estado === 'pendiente') || (GAS.filtro === 'clasificado' && g.estado === 'clasificado') || (GAS.filtro === 'rendido' && g.estado === 'rendido') || (GAS.filtro === 'verificar' && g.verificar && !g.verificado_en) || (GAS.filtro === 'sincomp' && gasSinComp(g)) || (GAS.filtro === 'leer' && gasPorLeer(g)))
    && (GAS.persona === 'todas' || g.registrado_por === GAS.persona));
  const suma = f => D.filter(f).reduce((s, g) => s + g.monto, 0), cuenta = f => D.filter(f).length;
  const pers = [...new Set(D.map(g => g.registrado_por))];
  let adicional = '';
  if (esH) adicional = await gasAdicional();
  const porVerificar = D.filter(g => g.verificar && !g.verificado_en).length;
  $('.contenido').innerHTML = `
    <div class="gas-top"><button class="btn" id="gas-ant" title="Mes anterior">‹</button><b style="font-size:17px;min-width:150px;text-align:center">${esc(gasMesTxt(GAS.mes))}</b><button class="btn" id="gas-sig" title="Mes siguiente">›</button>
      <span class="espacio"></span>${esH ? `<button class="btn borde" id="gas-csv">Descargar para el contador</button><button class="btn borde" id="gas-rendir">Marcar el mes como rendido</button><button class="btn borde" id="gas-glosas">Editar glosas</button>` : ''}</div>
    <button class="btn primario gas-grande" id="gas-nuevo">📷 Escanear boleta o factura</button>
    ${adicional}
    <div class="gas-res"><div><b>${gasMon(suma(() => true))}</b><span>${D.length} gasto${D.length === 1 ? '' : 's'} del mes</span></div>
      <div><b>${gasMon(suma(g => g.pertenece === 'Empresa'))}</b><span>de la empresa${cuenta(g => g.pertenece === 'Empresa' && gasSinComp(g)) ? ` (${gasMon(suma(g => g.pertenece === 'Empresa' && gasSinComp(g)))} sin comprobante)` : ''}</span></div>
      <div><b>${gasMon(suma(g => g.pertenece === 'Personal'))}</b><span>personal</span></div>
      <div><b>${cuenta(g => g.estado === 'pendiente')}</b><span>por clasificar (${gasMon(suma(g => g.estado === 'pendiente'))})</span></div></div>
    ${pers.length > 1 || esH ? `<div class="gas-res">${pers.map(p => `<div><b>${gasMon(suma(g => g.registrado_por === p))}</b><span>${esc(GAS.nombres[p] || 'otro')} · ${cuenta(g => g.registrado_por === p)}</span></div>`).join('')}</div>` : ''}
    <div class="gas-top"><select id="gas-f">${[['todos', 'Todos'], ['pendiente', 'Por clasificar'], ['clasificado', 'Clasificados'], ['rendido', 'Rendidos al contador'], ...(cuenta(gasSinComp) ? [['sincomp', `Sin comprobante (${cuenta(gasSinComp)})`]] : []), ...(cuenta(gasPorLeer) ? [['leer', `Fotos por leer (${cuenta(gasPorLeer)})`]] : []), ...(porVerificar ? [['verificar', `Por verificar (${porVerificar})`]] : [])].map(([v, t]) => `<option value="${v}"${GAS.filtro === v ? ' selected' : ''}>${t}</option>`).join('')}</select>
      ${esH && pers.length > 1 ? `<select id="gas-p"><option value="todas">Todas las personas</option>${pers.map(p => `<option value="${p}"${GAS.persona === p ? ' selected' : ''}>${esc(GAS.nombres[p] || 'otro')}</option>`).join('')}</select>` : ''}</div>
    <div id="gas-lista">${vis.length ? vis.map(g => gasFila(g)).join('') : '<div class="gris" style="padding:20px;text-align:center">No hay gastos con este filtro. Toca «Escanear boleta o factura» para anotar uno.</div>'}</div>`;
  $('#gas-ant').onclick = () => { GAS.mes = gasMesMas(GAS.mes, -1); vGastos(); };
  $('#gas-sig').onclick = () => { GAS.mes = gasMesMas(GAS.mes, 1); vGastos(); };
  $('#gas-nuevo').onclick = () => gasForm(null);
  $('#gas-f').onchange = e => { GAS.filtro = e.target.value; vGastos(); };
  const sp = $('#gas-p'); if (sp) sp.onchange = e => { GAS.persona = e.target.value; vGastos(); };
  $$('.gas-fila').forEach(el => el.onclick = () => gasForm(D.find(g => g.id === Number(el.dataset.id))));
  $$('[data-gas-registrar]').forEach(b => b.onclick = () => gasForm(null, JSON.parse(b.dataset.gasRegistrar)));
  const bc = $('#gas-csv'); if (bc) bc.onclick = () => gasCsv();
  const br = $('#gas-rendir'); if (br) br.onclick = () => gasRendir();
  const bgl = $('#gas-glosas'); if (bgl) bgl.onclick = () => gasGlosas();
}
function gasFila(g) {
  const nf = (g.fotos || []).length;
  const est = g.estado === 'pendiente' ? '<span class="chip saldo">por clasificar</span>' : g.estado === 'rendido' ? `<span class="chip">rendido ${esc(g.rendido_mes || '')}</span>` : '<span class="chip ok">clasificado</span>';
  return `<div class="gas-fila ${g.estado === 'pendiente' ? 'pend' : g.estado === 'rendido' ? 'rend' : ''}" data-id="${g.id}">
    <div class="c1"><div class="nm">${esc(g.proveedor || (gasPorLeer(g) ? 'Foto por leer' : '(sin proveedor)'))}</div><div class="gl">${esc(g.glosa || '')}</div>
      <div class="gas-chips">${est}<span class="chip">${esc(g.pertenece)}</span>${g.categoria ? `<span class="chip">${esc(g.categoria)}</span>` : ''}${g.proyecto ? `<span class="chip inst">${esc(g.proyecto)}</span>` : ''}<span class="chip">${esc(g.tipo)}${g.n_documento ? ' ' + esc(g.n_documento) : ''}</span><span class="chip">${esc(g.medio_pago)}</span>${g.iva ? `<span class="chip">IVA ${pesos(g.iva)}</span>` : ''}${nf ? `<span class="chip ok">📎 ${nf}</span>` : gasSinComp(g) ? '' : '<span class="chip urgente">sin foto</span>'}${g.verificar && !g.verificado_en ? '<span class="chip veh-falta">por verificar</span>' : ''}</div></div>
    <div style="text-align:right"><div class="mt">${gasMon(g.monto)}</div><div class="gris" style="font-size:12px">${fecha(g.fecha)}</div><div class="gris" style="font-size:12px">${esc(gasQuien(g))}</div></div></div>`;
}
/* Harold: cargos de la tarjeta adicional que Liliana marcó «del taller» o «no lo conozco» y todavía no tienen su gasto */
async function gasAdicional() {
  try {
    const [{ data: cg }, { data: ya }] = await Promise.all([sb.from('casa_cargo').select('id,fecha,comercio,monto,estado,nota').in('estado', ['taller', 'nolose']).order('fecha'), sb.from('gasto').select('cargo_casa_id').not('cargo_casa_id', 'is', null)]);
    const hechos = new Set((ya || []).map(x => x.cargo_casa_id)), falta = (cg || []).filter(c => !hechos.has(c.id));
    const { data: pend } = await sb.from('casa_cargo').select('id').eq('estado', 'pendiente').not('pregunta', 'is', null);
    return `<div class="gas-aviso"><b>Tarjeta adicional (Liliana)</b> · ${(pend || []).length} cargo${(pend || []).length === 1 ? '' : 's'} por aclarar · <a href="casa.html">Abrir su pantalla</a>
      ${falta.map(c => `<div style="display:flex;gap:8px;justify-content:space-between;align-items:center;margin-top:6px"><span>${fecha(c.fecha)} · ${esc(c.comercio)} · <b>${pesos(c.monto)}</b> · ${c.estado === 'taller' ? 'del taller: falta su boleta' : '<b>no lo conoce</b>: revisar con el banco'}${c.nota ? ` · «${esc(c.nota)}»` : ''}</span>${c.estado === 'taller' ? `<button class="btn chico primario" data-gas-registrar='${esc(JSON.stringify({ cargo_casa_id: c.id, fecha: c.fecha, monto: c.monto, proveedor: c.comercio, medio_pago: 'CMR adicional' }))}'>Registrar</button>` : ''}</div>`).join('')}</div>`;
  } catch (e) { return ''; }
}

/* ---------- formulario (nuevo y editar) ---------- */
async function gasForm(g, previo) {
  const nuevo = !g; const esH = gasEsAdmin();
  const d = g || { fecha: hoyISO(), monto: '', proveedor: '', glosa: '', tipo: 'Boleta', pertenece: 'Por clasificar', categoria: '', proyecto: '', medio_pago: 'Por confirmar', n_documento: '', estado: 'pendiente', fotos: [], uid: crypto.randomUUID(), ...(previo || {}) };
  const nuevas = [];   // fotos recién tomadas {blob, nombre, url}
  const bloqueado = !nuevo && !esH && d.estado === 'rendido';
  const m = modal(`<h2>${nuevo ? 'Gasto nuevo' : 'Gasto de ' + esc(gasQuien(d)) + ' · ' + fecha(d.fecha)}</h2>
    <div><b style="font-size:13px">Fotos de la boleta o factura</b><div class="gas-fotos" id="gf-fotos"></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px"><button class="btn primario" type="button" id="gf-cam">📷 Sacar foto</button><button class="btn" type="button" id="gf-gal">Elegir de la galería o PDF</button></div></div>
    <form id="gf" class="campos" style="grid-template-columns:minmax(0,1fr) minmax(0,1fr)">
      <label class="campo">Monto $<input name="monto" inputmode="numeric" required value="${d.monto === '' || d.monto == null ? '' : Math.abs(d.monto)}" autocomplete="off"></label>
      <label class="campo">Fecha<input type="date" name="fecha" required value="${esc(d.fecha)}"></label>
      <label class="campo" style="grid-column:1/-1">Proveedor (¿a quién se pagó?)<input name="proveedor" value="${esc(d.proveedor)}" autocomplete="off"></label>
      <label class="campo" style="grid-column:1/-1">Glosa: ¿qué fue? <textarea name="glosa" required rows="2" placeholder="Ej.: bencina de la camioneta, tornillos para la cocina de Bucalemu">${esc(d.glosa)}</textarea><span class="gas-chips" id="gf-glosas"></span></label>
      <div class="campo" style="grid-column:1/-1">¿De quién es?<div class="gas-op">${GAS_PERT.map(([v, t]) => `<label><input type="radio" name="pertenece" value="${v}"${d.pertenece === v ? ' checked' : ''}><span>${t}</span></label>`).join('')}</div></div>
      <label class="campo">Categoría<select name="categoria"><option value="">(sin categoría)</option>${GAS_CAT.map(c => `<option${d.categoria === c ? ' selected' : ''}>${c}</option>`).join('')}</select></label>
      <label class="campo">Pagado con<select name="medio_pago">${GAS_MEDIO.map(c => `<option${d.medio_pago === c ? ' selected' : ''}>${c}</option>`).join('')}</select></label>
      <label class="campo">Documento<select name="tipo">${GAS_TIPO.map(c => `<option${d.tipo === c ? ' selected' : ''}>${c}</option>`).join('')}</select></label>
      <label class="campo">N° del documento<input name="n_documento" value="${esc(d.n_documento || '')}" autocomplete="off"></label>
      <label class="campo" style="grid-column:1/-1">Proyecto o pedido (opcional)<input name="proyecto" value="${esc(d.proyecto || '')}" placeholder="Ej.: P26-020 Cocina Bucalemu" autocomplete="off"></label>
      ${esH && !nuevo ? `<label class="campo">IVA $ (si lo trae)<input name="iva" inputmode="numeric" value="${d.iva || ''}" autocomplete="off"></label><label class="campo">Por verificar (opcional)<input name="verificar" value="${esc(d.verificar || '')}"></label>` : ''}
      ${esH ? `<label class="campo">Estado<select name="estado"><option value="pendiente"${d.estado === 'pendiente' ? ' selected' : ''}>Por clasificar</option><option value="clasificado"${d.estado === 'clasificado' ? ' selected' : ''}>Clasificado</option><option value="rendido"${d.estado === 'rendido' ? ' selected' : ''}>Rendido al contador</option></select></label>
      <label class="campo">Devolución<select name="signo"><option value="1">Es un gasto</option><option value="-1"${d.monto < 0 ? ' selected' : ''}>Es una devolución (abono)</option></select></label>` : ''}
    </form>
    ${g && g.verificar && !g.verificado_en && esH ? `<div class="gas-aviso">Por verificar: ${esc(g.verificar)} <button class="btn chico" id="gf-verif">Ya lo verifiqué</button></div>` : ''}
    <div class="acciones">${!nuevo && (esH || d.estado === 'pendiente') ? '<button class="btn peligro" type="button" id="gf-borrar">Borrar</button>' : ''}<span class="espacio"></span><button class="btn" type="button" id="gf-cerrar">Cerrar</button>${nuevo ? '<button class="btn borde" type="button" id="gf-solo" title="Claude lee después el monto y el IVA">Guardar solo la foto</button>' : ''}${bloqueado ? '' : '<button class="btn primario" type="button" id="gf-guardar">Guardar</button>'}</div>
    <input type="file" id="gf-in-cam" accept="image/*" capture="environment" hidden><input type="file" id="gf-in-gal" accept="image/*,application/pdf" multiple hidden>`);
  const pintarFotos = async () => {
    const cont = $('#gf-fotos', m); cont.innerHTML = '';
    const viejas = d.fotos || [];
    const firmadas = viejas.length ? (await sb.storage.from('documentos').createSignedUrls(viejas.map(f => f.path), 900)).data || [] : [];
    viejas.forEach((f, i) => { const u = firmadas[i] && firmadas[i].signedUrl; const el = document.createElement('div'); el.className = 'ft';
      el.innerHTML = /\.pdf$/i.test(f.path) ? `<a href="${esc(u)}" target="_blank">📄 PDF<br>${esc(f.nombre || '')}</a>` : `<a href="${esc(u)}" target="_blank"><img src="${esc(u)}" alt="foto"></a>`;
      if (!bloqueado) { const x = document.createElement('button'); x.className = 'btn x'; x.type = 'button'; x.textContent = '✕'; x.onclick = () => { if (confirm('¿Quitar esta foto del gasto? (el archivo se conserva en el respaldo)')) { d.fotos = viejas.filter(y => y !== f); pintarFotos(); } }; el.appendChild(x); } cont.appendChild(el); });
    nuevas.forEach((f, i) => { const el = document.createElement('div'); el.className = 'ft'; el.innerHTML = f.url ? `<img src="${f.url}" alt="nueva">` : '📄 PDF'; const x = document.createElement('button'); x.className = 'btn x'; x.type = 'button'; x.textContent = '✕'; x.onclick = () => { nuevas.splice(i, 1); pintarFotos(); }; el.appendChild(x); cont.appendChild(el); });
    if (!viejas.length && !nuevas.length) cont.innerHTML = '<div class="gris" style="font-size:13px">Todavía sin foto. Sácala antes de guardar: así queda pegada a este gasto.</div>';
  };
  pintarFotos();
  (async () => {
    let lista = GAS_GLOSA, usadas = [];
    try { const { data, error } = await sb.from('gasto_glosa').select('texto,categoria').order('orden').order('id'); if (!error) lista = data; } catch (e) { /* quedan las fijas */ }
    try { const { data } = await sb.from('gasto').select('glosa').eq('registrado_por', yo.id).order('id', { ascending: false }).limit(200); const n = {}; for (const { glosa } of data || []) if (glosa && glosa.length <= 32) n[glosa] = (n[glosa] || 0) + 1; usadas = Object.keys(n).filter(k => n[k] > 1).sort((a, b) => n[b] - n[a]).slice(0, 5); } catch (e) { /* sin repetidas */ }
    const c = $('#gf-glosas', m); if (!c || bloqueado) return;
    const estan = new Set(lista.map(x => x.texto.toLowerCase())), sel = $('#gf [name=categoria]', m); let puesta = null;   // categoría que puso una glosa (la que elige la persona no se pisa)
    for (const x of [...lista, ...usadas.filter(t => !estan.has(t.toLowerCase())).map(texto => ({ texto, categoria: null }))]) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'btn chico'; b.textContent = x.texto;
      b.onclick = e => { e.preventDefault(); $('#gf [name=glosa]', m).value = x.texto; if (!sel.value || sel.value === puesta) { sel.value = x.categoria || ''; puesta = sel.value || null; } }; c.appendChild(b);
    }
  })();
  const agregar = async files => { for (const f of files) { try { if (f.type === 'application/pdf') { nuevas.push({ blob: f, nombre: f.name, pdf: true }); } else { const r = await gasEscanear(f); if (r) nuevas.push(r); } } catch (e) { aviso('No se pudo leer la foto: ' + errorDe(e), true); } } pintarFotos(); };
  $('#gf-cam', m).onclick = () => $('#gf-in-cam', m).click(); $('#gf-gal', m).onclick = () => $('#gf-in-gal', m).click();
  $('#gf-in-cam', m).onchange = e => { agregar([...e.target.files]); e.target.value = ''; }; $('#gf-in-gal', m).onchange = e => { agregar([...e.target.files]); e.target.value = ''; };
  $('#gf-cerrar', m).onclick = () => { nuevas.forEach(f => f.url && URL.revokeObjectURL(f.url)); cerrarModal(); };
  const vb = $('#gf-verif', m); if (vb) vb.onclick = async () => { const { error } = await sb.from('gasto').update({ verificado_en: hoyISO() }).eq('id', g.id); if (error) return aviso(errorDe(error), true); cerrarModal(); aviso('Verificado'); vGastos(); };
  const bb = $('#gf-borrar', m); if (bb) bb.onclick = async () => { if (!confirm('¿Borrar este gasto? Las fotos quedan en el respaldo del servidor pero ya no aparecerán.')) return; const { error } = await sb.from('gasto').delete().eq('id', g.id); if (error) return aviso(errorDe(error), true); cerrarModal(); aviso('Gasto borrado'); vGastos(); };
  const bg = $('#gf-guardar', m), bs = $('#gf-solo', m); if (bs) bs.onclick = () => { if (!nuevas.length) return aviso('Primero saca la foto', true); guardar(true); }; if (bg) bg.onclick = () => guardar(false);
  const guardar = async soloFoto => {
    const f = new FormData($('#gf', m)); const monto = Math.round(Number(String(f.get('monto')).replace(/[^0-9]/g, '')));
    if (!soloFoto && !monto) return aviso('Falta el monto (o toca «Guardar solo la foto»)', true); if (!soloFoto && !String(f.get('glosa')).trim()) return aviso('Escribe la glosa: ¿qué fue este gasto?', true);
    const signo = esH && f.get('signo') === '-1' ? -1 : 1;
    const fila = { fecha: f.get('fecha'), monto: monto ? monto * signo : null, proveedor: String(f.get('proveedor') || '').trim(), glosa: String(f.get('glosa')).trim(), tipo: f.get('tipo'), pertenece: f.get('pertenece') || 'Por clasificar', categoria: f.get('categoria') || null,
      proyecto: String(f.get('proyecto') || '').trim() || null, medio_pago: f.get('medio_pago'), n_documento: String(f.get('n_documento') || '').trim() || null };
    if (esH && !nuevo) { fila.estado = f.get('estado'); fila.verificar = String(f.get('verificar') || '').trim() || null; fila.iva = Number(String(f.get('iva') || '').replace(/[^0-9]/g, '')) || null; if (fila.estado === 'rendido' && !d.rendido_mes) fila.rendido_mes = gasMesDe(fila.fecha); if (fila.estado !== 'rendido') fila.rendido_mes = null; }
    if (esH && nuevo && d.cargo_casa_id) fila.cargo_casa_id = d.cargo_casa_id;
    if (esH && nuevo && monto && fila.pertenece !== 'Por clasificar') fila.estado = 'clasificado';
    bg.disabled = true; bg.textContent = 'Guardando…'; if (bs) bs.disabled = true;
    try {
      const fotos = [...(d.fotos || [])];
      for (const [i, n] of nuevas.entries()) {
        const ext = n.pdf ? '.pdf' : '.jpg', ruta = `gastos/${nuevo ? yo.id : d.registrado_por}/${gasMesDe(fila.fecha)}/${d.uid}_${Date.now().toString(36)}${i}${ext}`;
        const { error } = await sb.storage.from('documentos').upload(ruta, n.blob, { contentType: n.pdf ? 'application/pdf' : 'image/jpeg', upsert: false }); if (error) throw error;
        fotos.push({ path: ruta, nombre: n.nombre || 'boleta' + ext });
      }
      fila.fotos = fotos;
      if (nuevo) { fila.uid = d.uid; const { error } = await sb.from('gasto').insert(fila); if (error) throw error; }
      else { const { error } = await sb.from('gasto').update(fila).eq('id', g.id); if (error) throw error; }
      nuevas.forEach(f => f.url && URL.revokeObjectURL(f.url)); cerrarModal(); aviso(nuevo && !monto ? 'Foto guardada: el monto se lee después' : nuevo ? 'Gasto guardado' : 'Gasto actualizado'); vGastos();
    } catch (e) { bg.disabled = false; bg.textContent = 'Guardar'; if (bs) bs.disabled = false; aviso('No se pudo guardar: ' + errorDe(e), true); }
  };
}

/* ---------- lista de glosas (solo Harold la edita; la base lo impone) ---------- */
async function gasGlosas() {
  const { data, error } = await sb.from('gasto_glosa').select('*').order('orden').order('id'); if (error) return aviso(errorDe(error), true);
  const fila = g => `<div class="gas-gl" data-id="${g.id || ''}"><input value="${esc(g.texto || '')}" maxlength="60" placeholder="Glosa nueva" aria-label="Glosa"><select aria-label="Categoría"><option value="">(sin categoría)</option>${GAS_CAT.map(c => `<option${g.categoria === c ? ' selected' : ''}>${c}</option>`).join('')}</select><button class="btn" type="button" aria-label="Quitar glosa">✕</button></div>`;
  const m = modal(`<h2>Glosas del escáner</h2><div class="gris" style="font-size:13px">Salen como botones al anotar un gasto. Al tocar una se escribe la glosa y su categoría. Los gastos ya guardados no cambian.</div>
    <div id="gg-l">${data.map(fila).join('')}</div><button class="btn" type="button" id="gg-mas">+ Agregar glosa</button>
    <div class="acciones"><span class="espacio"></span><button class="btn" type="button" id="gg-no">Cancelar</button><button class="btn primario" type="button" id="gg-si">Guardar</button></div>`);
  const l = $('#gg-l', m); l.onclick = e => { if (e.target.closest('button')) e.target.closest('.gas-gl').remove(); };
  $('#gg-mas', m).onclick = () => { l.insertAdjacentHTML('beforeend', fila({})); $('input', l.lastElementChild).focus(); };
  $('#gg-no', m).onclick = () => cerrarModal();
  $('#gg-si', m).onclick = async () => {
    const filas = [...l.children].map((el, i) => ({ id: Number(el.dataset.id) || null, texto: $('input', el).value.trim(), categoria: $('select', el).value || null, orden: (i + 1) * 10 })).filter(x => x.texto || x.id);
    if (filas.some(x => x.texto.length < 2)) return aviso('Hay una glosa vacía: escríbela o quítala con ✕', true);
    if (new Set(filas.map(x => x.texto.toLowerCase())).size < filas.length) return aviso('Hay una glosa repetida', true);
    const b = $('#gg-si', m); b.disabled = true;
    try {
      const listo = async p => { const { error: e } = await p; if (e) throw e; };
      const fuera = data.filter(g => !filas.some(x => x.id === g.id)).map(g => g.id); if (fuera.length) await listo(sb.from('gasto_glosa').delete().in('id', fuera));
      for (const { id, ...x } of filas) { const a = id && data.find(g => g.id === id); if (!a) await listo(sb.from('gasto_glosa').insert(x)); else if (a.texto !== x.texto || a.categoria !== x.categoria || a.orden !== x.orden) await listo(sb.from('gasto_glosa').update(x).eq('id', id)); }
      cerrarModal(); aviso('Glosas guardadas');
    } catch (e) { b.disabled = false; aviso('No se pudo guardar: ' + errorDe(e), true); }
  };
}

/* ---------- escáner: recorte simple y blanco y negro legible ---------- */
function gasEscanear(file) {
  return new Promise(async (resolve, reject) => {
    let bmp; try { bmp = await createImageBitmap(file); } catch (e) { return reject(e); }
    const MAX = 2000, esc0 = Math.min(1, MAX / Math.max(bmp.width, bmp.height));
    let fuente = document.createElement('canvas'); fuente.width = Math.round(bmp.width * esc0); fuente.height = Math.round(bmp.height * esc0); fuente.getContext('2d').drawImage(bmp, 0, 0, fuente.width, fuente.height); bmp.close && bmp.close();
    let caja = gasDetectar(fuente), bn = true;
    const m = document.createElement('div'); m.className = 'modal'; m.style.zIndex = 40; const cerrarCapa = () => m.remove();
    m.innerHTML = `<div class="caja"><h2>Recorta la boleta</h2><div class="gris" style="font-size:13px">Arrastra los bordes azules hasta que quede solo el papel.</div><div class="gas-crop" id="sc-caja"><canvas id="sc-c"></canvas></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" type="button" id="sc-girar">↻ Girar</button><button class="btn" type="button" id="sc-todo">Sin recorte</button><label class="btn" style="gap:6px"><input type="checkbox" id="sc-bn" checked> Blanco y negro (más legible)</label></div>
      <div class="acciones"><button class="btn" type="button" id="sc-cancel">Cancelar</button><button class="btn primario" type="button" id="sc-ok">Usar esta foto</button></div></div>`; document.body.appendChild(m);
    const cv = $('#sc-c', m), ctx = cv.getContext('2d');
    const dibujar = () => { const w = Math.min(520, fuente.width), k = w / fuente.width; cv.width = w; cv.height = Math.round(fuente.height * k); ctx.drawImage(fuente, 0, 0, cv.width, cv.height);
      const r = { x: caja.x * k, y: caja.y * k, w: caja.w * k, h: caja.h * k }; ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(0, 0, cv.width, r.y); ctx.fillRect(0, r.y + r.h, cv.width, cv.height - r.y - r.h); ctx.fillRect(0, r.y, r.x, r.h); ctx.fillRect(r.x + r.w, r.y, cv.width - r.x - r.w, r.h);
      ctx.strokeStyle = '#0081A6'; ctx.lineWidth = 3; ctx.strokeRect(r.x, r.y, r.w, r.h); ctx.fillStyle = '#0081A6'; for (const [px, py] of [[r.x, r.y], [r.x + r.w, r.y], [r.x, r.y + r.h], [r.x + r.w, r.y + r.h]]) ctx.fillRect(px - 7, py - 7, 14, 14); };
    dibujar();
    let arr = null;   // qué bordes se arrastran
    const pos = ev => { const b = cv.getBoundingClientRect(), k = fuente.width / b.width; return { x: (ev.clientX - b.left) * k, y: (ev.clientY - b.top) * k, k }; };
    cv.onpointerdown = ev => { const p = pos(ev), t = 28 * p.k; arr = { l: Math.abs(p.x - caja.x) < t, r: Math.abs(p.x - (caja.x + caja.w)) < t, t: Math.abs(p.y - caja.y) < t, b: Math.abs(p.y - (caja.y + caja.h)) < t };
      if (!arr.l && !arr.r && !arr.t && !arr.b) arr = null; else cv.setPointerCapture(ev.pointerId); };
    cv.onpointermove = ev => { if (!arr) return; const p = pos(ev), mn = 60; let { x, y, w, h } = caja;
      if (arr.l) { const nx = Math.max(0, Math.min(p.x, x + w - mn)); w += x - nx; x = nx; } if (arr.r) w = Math.max(mn, Math.min(p.x - x, fuente.width - x));
      if (arr.t) { const ny = Math.max(0, Math.min(p.y, y + h - mn)); h += y - ny; y = ny; } if (arr.b) h = Math.max(mn, Math.min(p.y - y, fuente.height - y)); caja = { x, y, w, h }; dibujar(); };
    cv.onpointerup = () => { arr = null; };
    $('#sc-girar', m).onclick = () => { const c = document.createElement('canvas'); c.width = fuente.height; c.height = fuente.width; const x = c.getContext('2d'); x.translate(c.width, 0); x.rotate(Math.PI / 2); x.drawImage(fuente, 0, 0); fuente = c; caja = gasDetectar(fuente); dibujar(); };
    $('#sc-todo', m).onclick = () => { caja = { x: 0, y: 0, w: fuente.width, h: fuente.height }; dibujar(); };
    $('#sc-bn', m).onchange = e => { bn = e.target.checked; };
    $('#sc-cancel', m).onclick = () => { cerrarCapa(); resolve(null); };
    $('#sc-ok', m).onclick = () => {
      const out = document.createElement('canvas'); out.width = Math.round(caja.w); out.height = Math.round(caja.h); const o = out.getContext('2d'); o.drawImage(fuente, caja.x, caja.y, caja.w, caja.h, 0, 0, out.width, out.height);
      if (bn) gasBlancoNegro(out);
      out.toBlob(blob => { cerrarCapa(); resolve({ blob, nombre: 'boleta.jpg', url: URL.createObjectURL(blob) }); }, 'image/jpeg', 0.84);
    };
  });
}
/* Papel claro sobre fondo oscuro: caja de los píxeles más claros que el umbral de Otsu; si no calza, toda la foto */
function gasDetectar(c) {
  const k = 160 / Math.max(c.width, c.height), w = Math.max(8, Math.round(c.width * k)), h = Math.max(8, Math.round(c.height * k));
  const t = document.createElement('canvas'); t.width = w; t.height = h; const x = t.getContext('2d'); x.drawImage(c, 0, 0, w, h); const d = x.getImageData(0, 0, w, h).data, g = new Uint8Array(w * h), hist = new Array(256).fill(0);
  for (let i = 0; i < w * h; i++) { g[i] = (d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11) | 0; hist[g[i]]++; }
  let sum = 0; for (let i = 0; i < 256; i++) sum += i * hist[i]; let sb2 = 0, wb = 0, mx = 0, umbral = 128;
  for (let i = 0; i < 256; i++) { wb += hist[i]; if (!wb) continue; const wf = w * h - wb; if (!wf) break; sb2 += i * hist[i]; const mb = sb2 / wb, mf = (sum - sb2) / wf, v = wb * wf * (mb - mf) ** 2; if (v > mx) { mx = v; umbral = i; } }
  let x0 = w, x1 = -1, y0 = h, y1 = -1; const fila = new Array(h).fill(0), col = new Array(w).fill(0);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (g[j * w + i] > umbral) { fila[j]++; col[i]++; }
  for (let j = 0; j < h; j++) if (fila[j] > w * 0.15) { y0 = Math.min(y0, j); y1 = Math.max(y1, j); }
  for (let i = 0; i < w; i++) if (col[i] > h * 0.15) { x0 = Math.min(x0, i); x1 = Math.max(x1, i); }
  const full = { x: 0, y: 0, w: c.width, h: c.height };
  if (x1 < 0 || y1 < 0 || (x1 - x0) * (y1 - y0) < w * h * 0.25 || (x1 - x0) * (y1 - y0) > w * h * 0.95) return full;
  const m = 2, X = Math.max(0, x0 - m) / w, Y = Math.max(0, y0 - m) / h, X2 = Math.min(w, x1 + m + 1) / w, Y2 = Math.min(h, y1 + m + 1) / h;
  return { x: X * c.width, y: Y * c.height, w: (X2 - X) * c.width, h: (Y2 - Y) * c.height };
}
/* Escala de grises con el negro y el blanco estirados (percentiles 3 y 97): la tinta térmica de las boletas se lee mucho mejor */
function gasBlancoNegro(c) {
  const x = c.getContext('2d'), im = x.getImageData(0, 0, c.width, c.height), d = im.data, hist = new Array(256).fill(0), n = c.width * c.height;
  for (let i = 0; i < n; i++) { const v = (d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11) | 0; d[i * 4] = v; hist[v]++; }
  let a = 0, lo = 0, hi = 255; for (let i = 0; i < 256; i++) { a += hist[i]; if (a >= n * 0.03) { lo = i; break; } } a = 0; for (let i = 255; i >= 0; i--) { a += hist[i]; if (a >= n * 0.03) { hi = i; break; } }
  const r = Math.max(1, hi - lo);
  for (let i = 0; i < n; i++) { const v = Math.max(0, Math.min(255, ((d[i * 4] - lo) / r) * 255)) | 0; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; }
  x.putImageData(im, 0, 0);
}

/* ---------- rendición al contador (Harold) ---------- */
const gasCuenta = g => GAS_CUENTA[g.categoria] || 'Otros';
function gasCsv() {
  const F = GAS.datos.filter(g => g.pertenece === 'Empresa' && g.estado !== 'pendiente' && !gasSinComp(g)).sort((a, b) => a.fecha.localeCompare(b.fecha));
  if (!F.length) return aviso('No hay gastos de la empresa clasificados en este mes', true);
  const cel = v => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`;
  const filas = [['N°', 'Detalle', 'Tipo Documento', 'N° Documento', 'Fecha Documento', 'Medio de pago', 'Observación del gasto', 'Valor', 'Nombre cuenta', 'Respaldo'], ...F.map((g, i) => [i + 1, (g.proveedor + (g.glosa ? ': ' + g.glosa : '')).trim(), g.tipo, g.n_documento || '', g.fecha, g.medio_pago, g.proyecto || '', g.monto, gasCuenta(g), (g.fotos || []).length ? 'sí' : 'no'])];
  const blob = new Blob(['\uFEFF' + filas.map(r => r.map(cel).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `Rendicion_Gastos_${GAS.mes}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  aviso(`Descargados ${F.length} gastos. El Excel con los respaldos lo arma Claude con «exportar_gastos.py ${GAS.mes}».`);
}
async function gasRendir() {
  const C = GAS.datos.filter(g => g.pertenece === 'Empresa' && g.estado === 'clasificado'), L = C.filter(g => !gasSinComp(g)), N = C.length - L.length, P = GAS.datos.filter(g => g.estado === 'pendiente'), S = L.filter(g => !(g.fotos || []).length);
  if (!L.length) return aviso('No hay gastos de la empresa «clasificados» para rendir en ' + gasMesTxt(GAS.mes), true);
  const t = L.reduce((s, g) => s + g.monto, 0);
  if (!confirm(`Marcar como RENDIDOS ${L.length} gastos de la empresa de ${gasMesTxt(GAS.mes)} por ${pesos(t)}.\n${S.length ? `\nOJO: ${S.length} no tienen foto de respaldo.` : ''}${P.length ? `\n${P.length} gasto(s) por clasificar quedan fuera.` : ''}${N ? `\n${N} sin comprobante no se rinde(n).` : ''}\n\nRendido significa que ya se lo mandaste al contador. ¿Seguir?`)) return;
  const { error } = await sb.from('gasto').update({ estado: 'rendido', rendido_mes: GAS.mes }).in('id', L.map(g => g.id)); if (error) return aviso(errorDe(error), true);
  aviso(L.length + ' gastos rendidos'); vGastos();
}
