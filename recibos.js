/* Santino Pedidos · Recibo de abono (17-dic-2026, aprobado por Harold: «dale con esas mejoras»).
   Un botón «Recibo» por cada abono de la ficha (solo Harold) arma el PDF con el formato del recibo de P26-024: clientes, proyecto,
   lugar solo con calle y comuna (R-467), monto, medio, fecha y código, lo que falta para la etapa de pago que corre y el saldo.
   Se guarda en los documentos del pedido (tipo Comprobante, que Alexis y los maestros no ven). NO se envía a nadie.
   Las etapas (20/40/30/10, 60/30/10) se leen de los términos de la cotización; sin cotización en la base no se inventan.
   Se carga antes de app.js y usa sus utilidades (sb, $, esc, aviso, modal, pesos) y las de cotizador.js (tycDe, fechaLarga, firmaDataUrl). */
'use strict';

/* Calle y comuna, sin número, depto ni casa. Es solo la propuesta: Harold la puede corregir antes de generar. */
function lugarRecibo(p) {
  const comuna = String(p.comuna_entrega || p.comuna || '').trim();
  let calle = String(p.direccion_entrega || p.direccion || '').split(',')[0].trim();
  if (/confirmar|pendiente|por definir/i.test(calle)) calle = '';
  calle = calle.replace(/\s+(depto|dpto|departamento|casa|torre|block|of\.?|oficina|parcela|lote|sitio|km|edificio|condominio)\b.*$/i, '').trim();
  calle = calle.replace(/\s+(n[°ºo]\.?\s*|#\s*)?\d[\d.\-]*\s*[a-z]?\.?$/i, '').trim();          // «Las Torcazas 200» → «Las Torcazas»
  calle = calle.replace(/^\d{2,}\s+/, '').replace(/\s+\d{3,}.*$/, '').trim();                     // «1001 Rengo» → «Rengo»; cualquier número largo que quede
  if (/retiro/i.test(p.tipo_entrega || '')) return '';
  return [calle, comuna].filter(Boolean).filter((x, i, a) => a.findIndex(y => y.toLowerCase() === x.toLowerCase()) === i).join(', ');
}
/* La referencia del abono es nota interna (a veces con nombres o dudas): al cliente solo pasa el código de la operación, si se reconoce. */
function codigoRecibo(ref) {
  const m = String(ref || '').match(/(?:[Cc][óo]d(?:igo)?\.?\s*(?:de transacci[óo]n|aut\.?)?|[Oo]peraci[óo]n|\bop\.|orden(?: Shopify)?|\bN[°º]?)\s*:?\s*([A-Za-z0-9][A-Za-z0-9-]{4,})/);
  return m && /\d/.test(m[1]) ? m[1] : '';
}
function detalleRecibo(a) {
  const banco = { SANTANDER: 'Banco Santander', BCI: 'Banco BCI', FALABELLA: 'Banco Falabella' }[String(a.cuenta || '').split('.').pop()];
  const medio = { Transferencia: 'Transferencia' + (banco ? ' a ' + banco : ''), Webpay: 'Pago con tarjeta por Webpay', Getnet: 'Pago con tarjeta por Getnet', MercadoPago: 'Pago por Mercado Pago', Shopify: 'Pago en la tienda web', Efectivo: 'Pago en efectivo' }[a.medio_pago] || a.medio_pago || 'Pago';
  const cod = codigoRecibo(a.referencia);
  return `${medio}, ${fechaLarga(a.fecha)}.${cod ? ` Código de ${a.medio_pago === 'Transferencia' ? 'transacción' : 'la operación'} ${cod}.` : ''}`;
}
/* «Forma de pago: 20% para iniciar el proyecto, …, 40% con los planos aprobados, …» → [{pct, txt}]. Solo si los porcentajes suman 100. */
function etapasPago(c) {
  if (!c) return [];
  const t = [c.forma_pago, ...tycDe(c)].find(x => /\d+\s*%/.test(x || '') && /pago|agendar|iniciar|anticipo/i.test(x)); if (!t) return [];
  const et = []; const re = /(\d{1,3})\s*%\s*([^%]*?)(?=(?:,|;|\sy)?\s*\d{1,3}\s*%|$)/g; let m;
  while ((m = re.exec(t))) et.push({ pct: Number(m[1]), txt: m[2].replace(/\(.*?\)/g, '').split(/[,;.(]/)[0].replace(/\s+/g, ' ').trim() });
  return et.reduce((s, e) => s + e.pct, 0) === 100 ? et : [];
}
/* Para pedidos cuya cotización no está en la app: Harold elige, nunca se supone */
const ETAPAS_RECIBO = {
  'Cocina 20/40/30/10': 'Forma de pago: 20% para iniciar el proyecto, 40% con los planos aprobados, 30% con la cocina terminada en taller y 10% contra instalación terminada.',
  'Mueble 60/30/10': TYC_COT.pagoMueble
};
/* Cuentas del recibo hasta ese abono inclusive: si después entran más pagos, regenerar un recibo antiguo no lo cambia. */
function cuentasRecibo(p, abonos, a, etapas) {
  const orden = abonos.slice().sort((x, y) => String(x.fecha).localeCompare(String(y.fecha)) || x.id - y.id);
  const n = orden.findIndex(x => x.id === a.id), total = Math.round(Number(p.total) || 0);
  const recibido = orden.slice(0, n + 1).reduce((s, x) => s + Number(x.monto || 0), 0), saldo = total - recibido;
  let acum = 0, etapa = null, antes = 0;
  for (let i = 0; i < etapas.length; i++) {
    acum += etapas[i].pct; const meta = acum === 100 ? total : Math.round(total * acum / 100);
    if (recibido < meta - 5) { etapa = { ...etapas[i], acum, meta, falta: meta - recibido, primera: i === 0, sinEmpezar: i > 0 && recibido <= antes + 5 }; break; }   // 5 pesos de tolerancia por redondeo
    antes = meta;
  }
  return { n: orden.slice(0, n + 1).filter(x => Number(x.monto) > 1).length, total, recibido, saldo, etapa };
}
/* Filas de «Estado del pago»: [texto, monto, destacada]. Si el pago completó una etapa, la siguiente va como «Próximo pago», no como deuda. */
function filasRecibo(k, fechaFalta, palabra) {
  const f = [[`Total del ${palabra}`, k.total]]; const e = k.etapa, dia = fechaFalta ? ', ' + diaLargo(fechaFalta) : '';
  if (e && e.primera) f.push([`${e.pct}% ${e.txt}`, e.meta]);
  f.push(['Recibido a la fecha', k.recibido]);
  if (e) f.push([e.primera ? `Falta para completar el ${e.pct}%${dia}` : `${e.sinEmpezar ? 'Próximo pago:' : 'Falta para completar el'} ${e.pct}% ${e.txt}${dia}`, e.falta, true]);
  if (k.saldo <= 5) f.push([`${palabra[0].toUpperCase() + palabra.slice(1)} pagado por completo`, null, true]);
  else if (!e || e.falta !== k.saldo) f.push([`Saldo total del ${palabra} después de este pago`, k.saldo, !e]);
  return f;
}
const diaLargo = s => { const d = new Date(s + 'T12:00:00'); return `${['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'][d.getDay()]} ${d.getDate()} de ${MESES_L[d.getMonth()]}`; };
const limpiaRecibo = s => String(s || '').replace(/\*\*/g, '').replace(/\s+/g, ' ').trim();
/* Qué compró: las líneas con precio de la cotización; sin cotización, las piezas del pedido (la base repite el modelo de la cubierta) */
function proyectoRecibo(p, cot, lineas) {
  const L = (lineas || []).filter(l => l.rol === 'producto' && Number(l.precio) > 0 && Number(l.cantidad) > 0).map(l => limpiaRecibo(l.descripcion));
  if (L.length === 1) return L[0];
  if (L.length === 2 && (L[0] + L[1]).length < 190) return `${L[0]} y ${L[1][0].toLowerCase() + L[1].slice(1)}`;
  if (L.length && limpiaRecibo(cot.proyecto)) return limpiaRecibo(cot.proyecto);
  const pz = [...new Set((p.piezas || []).filter(x => x.tipo !== 'Base' && x.tipo !== 'Servicio').map(x => limpiaRecibo([x.tipo === 'Cubierta' ? 'Mesa' : '', nombreModelo(x.modelo_cubierta) && x.modelo_cubierta !== 'ESPECIAL' ? nombreModelo(x.modelo_cubierta) : (x.tipo_mueble || ''), x.largo_cm && x.ancho_cm ? `${x.largo_cm} x ${x.ancho_cm} cm` : ''].filter(Boolean).join(' '))).filter(Boolean))];
  return pz.slice(0, 3).join(', ') || L[0] || '';
}
function nombreArchivoRecibo(p, k, clientes) {
  const c = String(clientes || '').replace(/[\\/:*?"<>|]/g, '').trim().split(/\s+/).slice(0, 5).join(' ').replace(/\s+y$/i, '');
  return `Recibo ${k.n > 1 ? k.n + ' ' : ''}${p.numero}${c ? ' ' + c : ''}.pdf`;
}

async function pdfRecibo(d) {
  await cargarJsPDF(); const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: 'mm', format: 'a4' }), W = 210, M = 15.5, A = W - 2 * M, AZUL = [0, 129, 166], TXT = [71, 71, 71], LIN = [217, 227, 231]; let y = 14;
  const fuente = (b, t, c = TXT) => { doc.setFont('helvetica', b ? 'bold' : 'normal'); doc.setFontSize(t); doc.setTextColor(...c); };
  const linea = yy => { doc.setDrawColor(...LIN); doc.setLineWidth(0.25); doc.line(M, yy, W - M, yy); };
  const cabe = h => { if (y + h > 282) { doc.addPage(); y = 18; } };
  try { const pr = doc.getImageProperties(await logoDataUrl()), h = 15; doc.addImage(await logoDataUrl(), 'PNG', M, y, h * pr.width / pr.height, h, 'logo', 'MEDIUM'); } catch (e) { }
  fuente(true, 20, AZUL); doc.text('Recibo de pago', W - M, y + 6, { align: 'right' });
  fuente(false, 9.8); doc.text(`Pedido ${d.numero}${d.cotizacion ? ' · Cotización N° ' + d.cotizacion : ''}`, W - M, y + 12, { align: 'right' }); doc.text(fechaLarga(d.fecha), W - M, y + 17.2, { align: 'right' });
  y += 24; linea(y); y += 9;
  for (const [l, v] of [[/\sy\s/.test(d.clientes) && !d.empresa ? 'Clientes' : 'Cliente', d.clientes], [d.palabra === 'pedido' ? 'Pedido' : 'Proyecto', d.proyecto], ['Lugar', d.lugar]]) {
    if (!v) continue; fuente(true, 10.6); doc.text(l, M, y); fuente(false, 10.6); const t = doc.splitTextToSize(v, A - 34); doc.text(t, M + 34, y, { lineHeightFactor: 1.45 }); y += 5.5 * t.length + 1;
  }
  y += 3; doc.setFillColor(...AZUL); doc.rect(M, y, A, 22, 'F'); fuente(false, 13, [255, 255, 255]); doc.text('Pago recibido', M + 6.5, y + 12.6); fuente(true, 23, [255, 255, 255]); doc.text(pesos(d.monto), W - M - 6.5, y + 14, { align: 'right' }); y += 28;
  fuente(false, 9.6); { const t = doc.splitTextToSize(d.detalle, A); doc.text(t, M, y, { lineHeightFactor: 1.4 }); y += 4.8 * t.length; }
  y += 7; fuente(true, 11.5, AZUL); doc.text('Estado del pago', M, y); y += 4;
  for (const [t, m, f] of d.filas) {
    fuente(f, f ? 11.6 : 10.6, f ? AZUL : TXT); const tt = doc.splitTextToSize(t, A - 50), h = 6 + 5 * tt.length;
    if (f) { doc.setFillColor(233, 244, 247); doc.rect(M, y, A, h, 'F'); }
    doc.text(tt, M + 3.2, y + 6.8); doc.text(pesos(m), W - M - 3.2, y + 6.8, { align: 'right' }); y += h; linea(y);
  }
  const ac = String(d.acordado || '').split('\n').map(x => x.trim()).filter(Boolean);
  if (ac.length) { cabe(24); y += 10; fuente(true, 11.5, AZUL); doc.text('Lo acordado', M, y); y += 7; fuente(false, 10.4); for (const x of ac) { const t = doc.splitTextToSize(x, A); cabe(5.3 * t.length); fuente(false, 10.4); doc.text(t, M, y, { lineHeightFactor: 1.45 }); y += 5.3 * t.length + 1.8; } }
  cabe(50); y += 8; const fw = 53, cx = W - M - fw / 2;
  try { doc.addImage(await firmaDataUrl(), 'PNG', cx - fw / 2, y, fw, fw * 234 / 900, 'firma', 'MEDIUM'); } catch (e) { }
  y += fw * 234 / 900 + 4; fuente(true, 9.6); doc.text('Harold Ahumada', cx, y, { align: 'center' }); fuente(false, 9.6); doc.text('Fundador, Santino Design', cx, y + 5, { align: 'center' }); y += 14;
  linea(y); y += 5.5; fuente(false, 8.4, [138, 138, 138]); doc.text('Santino Design SpA · RUT 77.551.022-6 · hola@santinodesign.cl · +56 9 5531 6124', M, y); doc.text('Este recibo confirma el pago recibido. No reemplaza a un documento tributario.', M, y + 4.6);
  return doc.output('blob');
}

async function cotizacionDePedido(p) {
  let q = sb.from('cotizacion').select('*').eq('pedido_id', p.id).order('id', { ascending: false }); let { data, error } = await q; if (error) throw error;
  const num = Number(String(p.cotizacion_numero || '').replace(/\D/g, '')) || null;
  if (num && !(data || []).some(c => Number(c.numero) === num)) { const r = await sb.from('cotizacion').select('*').eq('numero', num).limit(1); if (r.error) throw r.error; data = [...(r.data || []), ...(data || [])]; }
  const c = (data || []).find(x => num && Number(x.numero) === num) || (data || [])[0] || null; if (!c) return { cot: null, lineas: [] };
  const l = await sb.from('cotizacion_linea').select('*').eq('cotizacion_id', c.id).order('orden'); if (l.error) throw l.error;
  return { cot: c, lineas: l.data || [] };
}

/* Ventana del recibo: todo viene lleno; Harold mira, corrige si quiere y genera. */
async function formRecibo(p, abonos, a, despues) {
  const { cot, lineas } = await cotizacionDePedido(p); const deCot = etapasPago(cot); let k = cuentasRecibo(p, abonos, a, deCot);
  const palabra = ['Proyecto', 'Mueble a medida', 'Mesa a medida'].includes(p.tipo_pedido) ? 'proyecto' : 'pedido', path = `pedidos/${p.id}/recibo_abono_${a.id}.pdf`;
  const tabla = ff => filasRecibo(k, ff, palabra).map(([t, m, f]) => `<tr${f ? ' style="font-weight:700;color:#0081A6"' : ''}><td>${esc(t)}</td><td class="mono" style="text-align:right">${pesos(m)}</td></tr>`).join('');
  modal(`<h2>Recibo · ${esc(p.numero)} · ${pesos(a.monto)}</h2><form id="f">
    <div class="campos">
    <label class="campo">Clientes <input name="clientes" required value="${esc(p.cliente_empresa || p.cliente || '')}"></label>
    <label class="campo">Lugar (solo calle y comuna) <input name="lugar" value="${esc(lugarRecibo(p))}"></label></div>
    <label class="campo">${palabra === 'pedido' ? 'Pedido' : 'Proyecto'} <input name="proyecto" value="${esc(proyectoRecibo(p, cot, lineas))}"></label>
    <label class="campo">Detalle del pago <input name="detalle" required value="${esc(detalleRecibo(a))}"></label>
    <div class="campos">${deCot.length ? '' : `<label class="campo">Etapas de pago (la cotización no las trae en la app) <select name="etapas"><option value="">Sin etapas: solo total y saldo</option>${Object.keys(ETAPAS_RECIBO).map(x => `<option>${x}</option>`).join('')}</select></label>`}
    <label class="campo">Fecha acordada para lo que falta (opcional) <input name="fechafalta" type="date"></label></div>
    <label class="campo">Lo acordado (opcional, una línea por punto) <textarea name="acordado" rows="3" placeholder="Visita técnica: lunes 21 de diciembre, 12:00 hrs."></textarea></label>
    <table class="lista" id="rec-tabla"><tbody>${tabla('')}</tbody></table>
    <p class="gris" style="font-size:12px;margin:8px 0 0">Se guarda en los documentos del pedido. No se envía a nadie.</p>
    <div class="acciones" id="rec-acc"><button type="button" class="btn" onclick="cerrarModal()">Cancelar</button><button class="btn primario" id="rec-ok">Generar recibo</button></div></form>`);
  const ff = $('input[name=fechafalta]'), fe = $('select[name=etapas]'), repintar = () => { if (fe) k = cuentasRecibo(p, abonos, a, fe.value ? etapasPago({ forma_pago: ETAPAS_RECIBO[fe.value], tyc: ['-'] }) : []); $('#rec-tabla').innerHTML = `<tbody>${tabla(ff.value)}</tbody>`; };
  if (ff) ff.onchange = repintar; if (fe) fe.onchange = repintar;
  $('#f').onsubmit = async ev => {
    ev.preventDefault(); const f = new FormData(ev.target), v = n => String(f.get(n) || '').trim(), ok = $('#rec-ok'); ok.disabled = true; ok.textContent = 'Generando…';
    try {
      const blob = await pdfRecibo({ numero: p.numero, cotizacion: cot && cot.numero, fecha: a.fecha, clientes: v('clientes'), empresa: !!p.cliente_empresa, proyecto: v('proyecto'), lugar: v('lugar'), monto: a.monto, detalle: v('detalle'), filas: filasRecibo(k, v('fechafalta'), palabra), acordado: v('acordado'), palabra });
      const nombre = nombreArchivoRecibo(p, k, v('clientes'));
      const { error } = await sb.storage.from('documentos').upload(path, blob, { contentType: 'application/pdf', upsert: true }); if (error) throw error;
      const ya = await sb.from('documento').select('id').eq('pedido_id', p.id).eq('storage_path', path).limit(1); if (ya.error) throw ya.error;
      const r = ya.data && ya.data.length ? await sb.from('documento').update({ nombre, subido_por: yo.nombre, subido_en: new Date().toISOString() }).eq('id', ya.data[0].id) : await sb.from('documento').insert({ pedido_id: p.id, tipo: 'Comprobante', nombre, storage_path: path, subido_por: yo.nombre });
      if (r.error) throw r.error;
      const url = URL.createObjectURL(blob); $('#rec-acc').previousElementSibling.innerHTML = `Guardado: <b>${esc(nombre)}</b>. No se envió a nadie.`; aviso('Recibo guardado en los documentos del pedido');
      $('#rec-acc').innerHTML = `<button type="button" class="btn" id="rec-fin">Cerrar</button><a class="btn" href="${url}" download="${esc(nombre)}">Descargar</a><a class="btn primario" href="${url}" target="_blank">Ver recibo</a>`;
      $('#rec-fin').onclick = () => { URL.revokeObjectURL(url); cerrarModal(); despues(); };
    } catch (e) { ok.disabled = false; ok.textContent = 'Generar recibo'; aviso(errorDe(e), true); }
  };
}
/* Botón de la fila del abono (solo Harold; una devolución no lleva recibo) */
const botonRecibo = a => yo.rol === 'admin' && Number(a.monto) > 1 ? `<button class="btn chico borde" data-recibo="${a.id}" title="Genera el recibo en PDF y lo guarda en los documentos del pedido; no se envía a nadie">Recibo</button>` : '';
function activarRecibos(p, abonos, despues) {
  if (yo.rol !== 'admin') return;
  $$('[data-recibo]').forEach(b => b.onclick = async () => { const a = (abonos || []).find(x => x.id === Number(b.dataset.recibo)); if (!a) return; b.disabled = true; try { await formRecibo(p, abonos, a, despues); } catch (e) { aviso(errorDe(e), true); } finally { b.disabled = false; } });
}
