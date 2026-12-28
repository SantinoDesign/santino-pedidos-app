/* Santino Pedidos · service worker SOLO para los avisos (28-dic-2026, migración 0152).
   R-526: aquí no se guarda ninguna página ni se intercepta ninguna carga. No agregar 'fetch' ni caches: la app se quedaría pegada en versiones viejas.
   Lo registra app/avisos.js, únicamente a quien tiene avisos (privado.aviso_persona). */
'use strict';
self.addEventListener('install', () => self.skipWaiting());

const acuse = (d, que) => d.recibo && d.token ? fetch(d.recibo, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ accion: 'recibo', token: d.token, que }) }).catch(() => {}) : null;

self.addEventListener('push', ev => {
  let d = {}; try { d = ev.data.json(); } catch (e) { /* aviso sin contenido: se muestra el genérico */ }
  const urgente = d.tipo === 'urgente' || d.tipo === 'insistir';
  // Mismo tag = reemplaza al anterior en vez de sumarse: un solo resumen a la vista, y un reintento del mismo aviso no sale dos veces
  const tag = d.tipo === 'manana' || d.tipo === 'tarde' ? 'resumen' : 'aviso-' + (d.id || 'x');
  ev.waitUntil(Promise.all([
    self.registration.showNotification(d.titulo || 'Santino', { body: d.cuerpo || 'Abre tus objetivos', icon: 'icono-192.png', tag, renotify: true, requireInteraction: urgente,
      vibrate: urgente ? [300, 120, 300, 120, 300] : [200], lang: 'es', data: d }),
    acuse(d, 'recibido')
  ]));
});

self.addEventListener('notificationclick', ev => {
  ev.notification.close();
  const d = ev.notification.data || {}, destino = new URL(d.pagina || 'index.html#/otros/tareas', self.registration.scope);
  ev.waitUntil((async () => {
    const hoja = p => p.replace(/\/$/, '/index.html');
    const abiertas = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).filter(c => hoja(new URL(c.url).pathname) === hoja(destino.pathname));
    const c = abiertas.find(x => x.focused) || abiertas.find(x => x.visibilityState === 'visible') || abiertas[0];
    if (c) { c.postMessage({ avisoIr: destino.hash }); try { await c.focus(); } catch (e) { await self.clients.openWindow(destino.href); } }
    else await self.clients.openWindow(destino.href);
    await acuse(d, 'tocado');
  })());
});
