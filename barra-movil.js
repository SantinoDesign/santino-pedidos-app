/* Barra de arriba en pantallas táctiles bajas (celular en horizontal y tablet), Harold 14-dic-2026: «la barra de arriba
   está muy grande… al bajar que al tiro se desaparezca y no se mantenga… yendo hacia arriba que me dé la opción».
   1. En celular, horizontal (alto de 500 o menos) o vertical (ancho de 600 o menos), la barra va en UNA línea, más baja, con el logo chico y las pestañas
      que se corren con el dedo.
   2. En toda pantalla táctil de 820 de alto o menos, al bajar se esconde y al subir (o al llegar arriba) vuelve.
   Archivo aparte para no tocar app.js ni styles.css (otras sesiones trabajan en ellos). */
(() => {
  const css = document.createElement('style');
  css.textContent = `
@media (pointer:coarse) and (max-height:820px), (pointer:coarse) and (max-width:820px){
  .barra{transition:transform .22s ease}
  body.barra-oculta .barra{transform:translateY(-105%)}
}
@media (pointer:coarse) and (max-height:500px), (pointer:coarse) and (max-width:600px){
  .barra{flex-wrap:nowrap;padding:3px 10px;gap:8px;min-height:0}
  .logo-barra,.tablet .logo-barra{height:20px}
  .barra .nav{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;-webkit-overflow-scrolling:touch;min-width:0;flex:1}
  .barra .nav::-webkit-scrollbar{display:none}
  .barra .nav a,.tablet .barra .nav a{padding:5px 10px;min-height:32px;font-size:13px;white-space:nowrap}
  .barra .espacio{display:none}
  .barra .avatar{width:28px;height:28px;font-size:13px;flex:none}
  #extra-barra{flex-wrap:nowrap!important}
  #extra-barra .btn{min-height:30px;padding:3px 10px;font-size:13px}
}`;
  document.head.appendChild(css);

  const tactil = () => matchMedia('(pointer:coarse) and (max-height:820px), (pointer:coarse) and (max-width:820px)').matches;   // también el celular en vertical (Harold, 14-dic-2026)
  let ultimo = window.scrollY || 0;
  addEventListener('scroll', () => {
    const y = window.scrollY || 0;
    if (!tactil()) { document.body.classList.remove('barra-oculta'); ultimo = y; return; }
    if (y < 40) document.body.classList.remove('barra-oculta');
    else if (y > ultimo + 6) document.body.classList.add('barra-oculta');   // bajando: se va
    else if (y < ultimo - 6) document.body.classList.remove('barra-oculta');   // subiendo: vuelve
    if (Math.abs(y - ultimo) > 6) ultimo = y;
  }, { passive: true });
  // al cambiar de pestaña o de vista, la barra vuelve a verse
  addEventListener('hashchange', () => document.body.classList.remove('barra-oculta'));
})();
