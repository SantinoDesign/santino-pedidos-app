/* Santino · avisos en el celular o la tablet (28-dic-2026, migración 0152; función Edge «avisos» y app/sw.js).
   Harold: «sería bueno que la aplicación tuviera notificaciones… así Alexis ve cuando hay algo urgente o algo nuevo, o le va recordando cuáles
   son las tareas del día, y el apretarlo lo lleva a las tareas del día». Parte solo con Alexis: quién recibe lo dice privado.aviso_persona.
   A los demás no se les muestra ni se les instala nada. Lo llama tareas.js después de pintar cada pantalla. No depende de app.js (recibe sb y opciones),
   para usarlo igual en taller.html cuando se sumen Alex y Amador. */
'use strict';

const AVISOS_LLAVE = 'BNVdzt4rIUIYlNct8YrimHA_o94MYs6Q4oDJJy_QVF584tayjrT-JRfjvu2XIBTvo4vGN0OWrNX2mlOlrGMKXgU';   // pública (la privada vive en Supabase)
const AVI = { quien: null, mios: null, listo: false };
const aviSoporta = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const aviBytes = b64 => Uint8Array.from(atob(b64.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const aviB64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const aviTope = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('el equipo no respondió; revisa el wifi y prueba de nuevo')), ms))]);
const aviHoy = () => new Date().toDateString();
function aviEquipo() {   // la tablet de Alexis se presenta como «Linux» (Chrome en tablets pide la versión de escritorio)
  const u = navigator.userAgent, tactil = navigator.maxTouchPoints > 1;
  if (/iPhone/.test(u)) return 'iPhone'; if (/iPad/.test(u) || (/Macintosh/.test(u) && tactil)) return 'iPad';
  if (/Android/.test(u) && /Mobile/.test(u)) return 'celular Android'; if (/Android/.test(u) || (/Linux/.test(u) && tactil)) return 'tablet Android';
  return /Macintosh/.test(u) ? 'Mac' : /Windows/.test(u) ? 'PC' : 'otro equipo';
}

/* Anota este equipo (crea la suscripción si falta). Se repite en cada apertura: si el navegador la cambió, queda la nueva. */
async function aviRegistrar(sb) {
  await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
  const reg = await navigator.serviceWorker.ready; let s = await reg.pushManager.getSubscription();
  if (s && s.options.applicationServerKey && aviB64(s.options.applicationServerKey) !== AVISOS_LLAVE) { await s.unsubscribe(); s = null; }
  if (!s) s = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: aviBytes(AVISOS_LLAVE) });
  const { data, error } = await sb.rpc('aviso_activar', { p_endpoint: s.endpoint, p_p256dh: aviB64(s.getKey('p256dh')), p_auth: aviB64(s.getKey('auth')), p_equipo: aviEquipo(), p_agente: navigator.userAgent });
  if (error) throw error; return !!data;
}
async function aviSoltar(sb) {   // entró alguien sin avisos en un equipo que los tenía: ese equipo deja de recibir lo de la otra persona
  const reg = await navigator.serviceWorker.getRegistration(); const s = reg && await reg.pushManager.getSubscription();
  if (s) await sb.rpc('aviso_soltar', { p_endpoint: s.endpoint });
}

/* o = { sb, quien: id de la persona, raiz: elemento bajo el que va la franja, enObjetivos: bool, decir: (texto, esError) } */
async function avisosPintar(o) {
  if (!aviSoporta() && !/iPhone|iPad/.test(navigator.userAgent)) return;
  if (AVI.quien !== o.quien) {
    AVI.quien = o.quien; AVI.listo = false; AVI.mios = null;
    const { data, error } = await o.sb.rpc('avisos_mios', {}); if (error) { AVI.quien = null; return; }
    AVI.mios = data || {};
    if (aviSoporta()) {
      if (!AVI.mios.incluido) await aviSoltar(o.sb).catch(() => {});
      else if (Notification.permission === 'granted') AVI.listo = await aviTope(aviRegistrar(o.sb), 15000).catch(() => false);
    }
  }
  document.querySelectorAll('.avi').forEach(e => e.remove());
  if (!AVI.mios || !AVI.mios.incluido) return;
  const d = document.createElement('div'); d.className = 'avi no-imprimir';
  if (AVI.listo) {
    if (!o.enObjetivos) return;
    d.style.cssText = 'display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:8px 20px;color:#474747;font-size:14px';
    d.innerHTML = '<span>🔔 Avisos activados en este equipo</span><button class="btn chico borde" data-avi="probar">Probar</button>';
  } else {
    let luego = null; try { luego = localStorage.getItem('avi-luego'); } catch (e) { }
    if (luego === aviHoy() && !o.enObjetivos) return;
    const bloqueado = aviSoporta() && Notification.permission === 'denied', sinInstalar = !aviSoporta();
    d.style.cssText = 'display:flex;gap:12px;align-items:center;flex-wrap:wrap;padding:12px 20px;background:#fff;color:#474747;font-size:15px;border-bottom:3px solid #0081A6';
    d.innerHTML = sinInstalar ? '<span style="flex:1">🔔 Para recibir avisos en este iPhone: toca Compartir, «Agregar a inicio», y abre la app desde ese ícono.</span>'
      : bloqueado ? '<span style="flex:1">🔔 <b>Los avisos están bloqueados en este equipo.</b> Mantén apretado el ícono de la app, toca la ⓘ, entra a Notificaciones y déjalas permitidas. Después vuelve a abrir la app.</span>'
      : `<span style="flex:1;min-width:220px">🔔 <b>Activa los avisos en este equipo.</b> Te avisa lo nuevo y lo urgente, tus objetivos a las ${AVI.mios.manana || '8:20'} y lo que falta marcar a las ${AVI.mios.tarde || '16:30'}.</span><button class="btn primario" data-avi="activar">Activar avisos</button>`;
    if (!o.enObjetivos) d.innerHTML += '<button class="btn chico" data-avi="luego">Después</button>';
  }
  const raiz = typeof o.raiz === 'string' ? document.querySelector(o.raiz) : o.raiz; if (!raiz) return;
  document.querySelectorAll('.avi').forEach(e => e.remove()); raiz.after(d);
  const boton = k => d.querySelector(`[data-avi="${k}"]`);
  if (boton('luego')) boton('luego').onclick = () => { try { localStorage.setItem('avi-luego', aviHoy()); } catch (e) { } d.remove(); };
  if (boton('activar')) boton('activar').onclick = async () => {
    const b = boton('activar'); b.disabled = true; b.textContent = 'Activando…';
    try {
      const p = await Notification.requestPermission();
      if (p === 'granted') { AVI.listo = await aviTope(aviRegistrar(o.sb), 30000); if (AVI.listo) { await o.sb.rpc('aviso_prueba', {}); o.decir('Avisos activados. Te va a llegar uno de prueba'); } }
      else o.decir('Falta tocar «Permitir» para que lleguen los avisos', true);
    } catch (e) { o.decir('No se pudieron activar: ' + (e.message || e), true); }
    avisosPintar(o).catch(() => {});
  };
  if (boton('probar')) boton('probar').onclick = async () => { const b = boton('probar'); b.disabled = true; const { error } = await o.sb.rpc('aviso_prueba', {}); o.decir(error ? 'No se pudo: ' + error.message : 'Listo: el aviso de prueba llega en unos segundos', !!error); setTimeout(() => { b.disabled = false; }, 60000); };
}

/* Tocaron un aviso con la app ya abierta: lleva a los objetivos (y los vuelve a cargar si ya estaba ahí) */
if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', ev => {
  const h = ev.data && ev.data.avisoIr; if (!h) return;
  if (typeof cerrarModal === 'function') cerrarModal();
  if (location.hash === h) window.dispatchEvent(new HashChangeEvent('hashchange')); else location.hash = h;
});
