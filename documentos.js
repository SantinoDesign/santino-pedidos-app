/* Santino Pedidos · Otros > Boletas y facturas (28-dic-2026, pedido de Harold tras la reunión con App Auditores).
   Solo lectura y solo Harold (la base entrega los pedidos completos únicamente al admin). Muestra TODAS las ventas del mes con su
   documento; qué se emite y cuándo lo decide Harold. El N° se anota en la ficha del pedido, como siempre.
   El pago con tarjeta (Webpay, MercadoPago, Getnet, Shopify) vale con su comprobante electrónico; si además hay factura, hay que revisar
   la nota de crédito. El mes de una venta es el de su ENTREGA (ahí se debe el IVA); lo aún no entregado sale en el mes de su compra, con el
   chip «Por entregar» (corregido el 28-dic-2026: por fecha de compra se perdían las entregas de pedidos de meses anteriores). Es lo anotado en la app, no lo que dice el SII. Se carga antes de app.js y usa sus utilidades. */
'use strict';

const DTR = { mes: null, filtro: 'todas' };
const DTR_TARJETA = ['Webpay', 'MercadoPago', 'Getnet', 'Shopify'];
const DTR_TIPOS = {
  sin: ['Sin documento', 'saldo'], parte: ['Falta una parte', 'saldo'], doble: ['Factura y tarjeta: revisar nota de crédito', 'urgente'],
  medio: ['Falta anotar cómo pagó', ''], tarjeta: ['Comprobante de tarjeta', 'ok'], doc: ['Con documento', 'ok'], nada: ['Sin pagos anotados', ''],
};
/* Clasifica una venta con lo que dice la app. Devuelve también cuánto de lo cobrado no tiene documento. */
function dtrClasificar(p) {
  const ab = (p.abono || []).filter(a => a.monto > 0), suma = f => ab.filter(f).reduce((s, a) => s + a.monto, 0);
  const tarjeta = suma(a => DTR_TARJETA.includes(a.medio_pago)), sinMedio = suma(a => !a.medio_pago), otros = suma(a => a.medio_pago && !DTR_TARJETA.includes(a.medio_pago));
  const cobrado = tarjeta + sinMedio + otros, emitido = !!p.documento_tributario && p.documento_tributario !== 'Pendiente';
  if (emitido) return { tipo: p.documento_tributario === 'Factura emitida' && tarjeta ? 'doble' : 'doc', cobrado, falta: 0 };
  if (!cobrado) return { tipo: 'nada', cobrado, falta: 0 };
  if (otros) return { tipo: tarjeta ? 'parte' : 'sin', cobrado, falta: otros };
  if (sinMedio) return { tipo: 'medio', cobrado, falta: 0 };
  return { tipo: 'tarjeta', cobrado, falta: 0 };
}
const dtrMesTxt = m => { const [a, n] = m.split('-'); return MESES_L[+n - 1] + ' ' + a; };
const dtrMesMas = (m, d) => { const [a, n] = m.split('-').map(Number), x = new Date(a, n - 1 + d, 1); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`; };

const dtrFiltroMes = mes => { const d = mes + '-01', h = dtrMesMas(mes, 1) + '-01'; return `and(entregado_en.gte.${d},entregado_en.lt.${h}),and(entregado_en.is.null,fecha_compra.gte.${d},fecha_compra.lt.${h})`; };
async function dtrCargar(mes) {
  const { data, error } = await sb.from('pedido').select('id,numero,estado,fecha_compra,entregado_en,total,documento_tributario,documento_numero,cliente!pedido_cliente_id_fkey(nombre),abono(monto,medio_pago)')
    .or(dtrFiltroMes(mes)).neq('estado', 'CANCELADO').order('fecha_compra', { ascending: false }).order('id', { ascending: false });
  if (error) throw error;
  return (data || []).map(p => ({ ...p, ...dtrClasificar(p) }));
}

/* Tarjeta en Otros: solo Harold */
async function dtrTarjeta() {
  if (!yo || yo.rol !== 'admin') return '';
  let n = '';
  try { const q = (await dtrCargar(hoyISO().slice(0, 7))).filter(v => v.falta); if (q.length) n = `<div><span class="chip saldo">${q.length} sin documento este mes</span></div>`; } catch (e) { /* la tarjeta igual abre la pantalla */ }
  return `<a class="modulo" href="#/otros/documentos"><div class="modulo-t">📄 Boletas y facturas</div><div class="gris">Cada venta del mes y si tiene su documento</div>${n}</a>`;
}

function dtrFila(v) {
  const [txt, cl] = DTR_TIPOS[v.tipo];
  return `<a class="dtr-fila" href="#/pedido/${encodeURIComponent(v.numero)}"><div class="c1"><b>${esc(v.numero)}</b> ${esc((v.cliente && v.cliente.nombre) || '')}
    <div class="gris">${v.entregado_en ? 'Entregado ' + esc(fecha(v.entregado_en.slice(0, 10))) : 'Compra ' + esc(fecha(v.fecha_compra))}</div><span class="chip ${cl}">${esc(v.tipo === 'doc' ? v.documento_tributario : txt)}${v.documento_numero ? ' ' + esc(v.documento_numero) : ''}</span>${v.entregado_en ? '' : ' <span class="chip">Por entregar</span>'}</div>
    <div class="mt"><b>${pesos(v.total)}</b>${v.falta ? `<div class="gris">sin documento ${pesos(v.falta)}</div>` : ''}</div></a>`;
}

async function vDocumentos() {
  if (yo.rol !== 'admin') { location.hash = '#/otros'; return; }
  if (!document.getElementById('dtr-css')) {
    const s = document.createElement('style'); s.id = 'dtr-css';
    s.textContent = `.dtr-top{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:0 0 10px}.dtr-top b{font-size:17px;min-width:140px;text-align:center}.dtr-res{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 10px}
    .dtr-res>div{flex:1 1 130px;background:#fff;border:1px solid var(--linea);border-radius:10px;padding:8px 10px;font-size:12px}.dtr-res b{display:block;font-size:18px;color:var(--azul)}
    .dtr-fila{display:flex;gap:10px;background:#fff;border:1px solid var(--linea);border-radius:10px;padding:10px 12px;margin:0 0 8px;color:inherit;text-decoration:none}.dtr-fila .c1{flex:1;min-width:0;overflow-wrap:anywhere}.dtr-fila .chip{margin-top:4px;white-space:normal}.dtr-fila .mt{text-align:right;font-size:13px}`;
    document.head.appendChild(s);
  }
  if (!DTR.mes) DTR.mes = hoyISO().slice(0, 7);
  app.innerHTML = barra('#/otros') + `<div class="sub"><a href="#/otros">Otros</a> › Boletas y facturas</div><div class="contenido"><div class="cargando">Cargando…</div></div>`;
  const V = await dtrCargar(DTR.mes), n = t => V.filter(v => v.tipo === t).length;
  if (DTR.filtro !== 'todas' && !n(DTR.filtro)) DTR.filtro = 'todas';
  const vis = V.filter(v => DTR.filtro === 'todas' || v.tipo === DTR.filtro), falta = V.reduce((s, v) => s + v.falta, 0);
  $('.contenido').innerHTML = `<div class="dtr-top"><button class="btn" id="dtr-ant" title="Mes anterior">‹</button><b>${esc(dtrMesTxt(DTR.mes))}</b><button class="btn" id="dtr-sig" title="Mes siguiente">›</button>
      <select id="dtr-f"><option value="todas">Todas (${V.length})</option>${Object.keys(DTR_TIPOS).filter(n).map(t => `<option value="${t}"${DTR.filtro === t ? ' selected' : ''}>${esc(DTR_TIPOS[t][0])} (${n(t)})</option>`).join('')}</select></div>
    <div class="dtr-res"><div><b>${pesos(V.reduce((s, v) => s + (v.total || 0), 0)) || '$0'}</b>${V.length} ventas del mes</div><div><b>${pesos(falta)}</b>cobrado sin documento</div><div><b>${pesos(falta - falta / 1.19)}</b>IVA de eso</div></div>
    <div class="gris" style="font-size:12px;margin:0 0 10px">Según lo anotado en la app, no el SII. Toca una venta para anotar su documento en la ficha.</div>
    ${vis.map(dtrFila).join('') || '<div class="gris" style="padding:20px;text-align:center">No hay ventas en este mes.</div>'}`;
  $('#dtr-ant').onclick = () => { DTR.mes = dtrMesMas(DTR.mes, -1); vDocumentos(); };
  $('#dtr-sig').onclick = () => { DTR.mes = dtrMesMas(DTR.mes, 1); vDocumentos(); };
  $('#dtr-f').onchange = e => { DTR.filtro = e.target.value; vDocumentos(); };
}
if (typeof module !== 'undefined') module.exports = { dtrClasificar, dtrMesMas };
