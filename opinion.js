/* Opinión del grupo · Casa María Madre (2.24.0)
   Cuestionario corto que se contesta una vez al terminar la estancia. Sale en dos sitios:
   · opinion.html#<enlace>: enlace propio, cuando la Casa pide la opinión.
   · pago.html, después de subir el justificante (window.OPINION.montar).
   Las preguntas de cada apartado las da el puente (AREAS_OPINION). No usa ninguna clave de gestor. */
(function () {
  'use strict';
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var CARAS = [['Muy bien', '#8CBF86', 'M13 27 Q23 39 33 27'], ['Bien', '#BFD88F', 'M14 28 Q23 35 32 28'], ['Normal', '#F0CF77', 'M15 31 H31'], ['Regular', '#EDAE74', 'M15 33 Q23 27 31 33'], ['Mal', '#E08A7A', 'M14 35 Q23 24 32 35']];
  var ESCENA = '<img class="grac-escena" src="img/casa-grupo.svg" width="600" height="190" alt="">';

  /** o: { areas, enviar(datos) → Promise, aviso(texto) } */
  function montar(caja, o) {
    var s = { p: 1, general: '', notas: {}, fallos: {}, volver: '', llamar: null, comentario: '' }, enviando = false;
    var paso = document.querySelector('.fg-paso');
    function malas() { return o.areas.filter(function (a) { return s.notas[a.id] === 'Regular' || s.notas[a.id] === 'Mal'; }); }
    function ruta() { return malas().length ? [1, 2, 3, 4] : [1, 2, 4]; }
    function ofrecer() { return !!s.volver && (s.volver !== 'Sí' || s.general === 'Regular' || s.general === 'Mal'); }
    function op(k, v, on, cls, txt) { return '<button type="button" class="op-b' + (cls || '') + '" data-k="' + esc(k) + '" data-v="' + esc(v) + '" aria-pressed="' + !!on + '">' + (txt || esc(v)) + '</button>'; }
    function pintar(arriba) {
      var R = ruta(), i = R.indexOf(s.p), h = '';
      if (paso) paso.textContent = (i + 1) + ' de ' + R.length;
      if (s.p === 1) h = '<h1 tabindex="-1">¿Qué tal estuvisteis en la Casa?</h1><p class="op-sub">Tocad una respuesta</p><div class="op-caras">' + CARAS.map(function (c) {
        return op('general', c[0], s.general === c[0], ' op-cara', '<svg width="46" height="46" viewBox="0 0 46 46" fill="none" stroke="#3A2A26" stroke-width="3" stroke-linecap="round" aria-hidden="true"><circle cx="23" cy="23" r="20" fill="' + c[1] + '" stroke="none"/><path d="M16 17 V20 M30 17 V20" stroke-width="4"/><path d="' + c[2] + '"/></svg><span>' + c[0] + '</span>');
      }).join('') + '</div>';
      if (s.p === 2) h = '<h1 tabindex="-1">¿Y cada cosa?</h1><p class="op-sub">Si algo no lo usasteis, dejadlo en blanco</p><button type="button" class="op-todo" data-k="todo">Todo bien</button>' + o.areas.map(function (a) {
        return '<div class="op-area"><b>' + esc(a.nombre) + '</b><div class="op-tres" role="group" aria-label="' + esc(a.nombre) + '">' + ['Bien', 'Regular', 'Mal'].map(function (v) { return op('n:' + a.id, v, s.notas[a.id] === v); }).join('') + '</div></div>';
      }).join('');
      if (s.p === 3) h = '<h1 tabindex="-1">¿Qué podemos mejorar?</h1><p class="op-sub">Marcad lo que os pasó. Podéis elegir varias</p>' + malas().map(function (a) {
        return '<div class="op-area"><b>' + esc(a.nombre) + '</b><div class="op-chips" role="group" aria-label="' + esc(a.nombre) + '">' + a.fallos.map(function (v) { return op('f:' + a.id, v, (s.fallos[a.id] || []).indexOf(v) >= 0, ' op-chip'); }).join('') + '</div></div>';
      }).join('');
      if (s.p === 4) h = '<h1 tabindex="-1">¿Volveríais?</h1><div class="op-tres op-grande" role="group" aria-label="¿Volveríais?">' + ['Sí', 'Quizá', 'No'].map(function (v) { return op('volver', v, s.volver === v); }).join('') + '</div>' +
        (s.volver ? '<label class="op-lab" for="opTxt">' + (ofrecer() || malas().length ? '¿Qué nos falta para que estéis a gusto?' : '¿Qué fue lo que más os gustó?') + '<small>Opcional</small></label><textarea id="opTxt" maxlength="300">' + esc(s.comentario) + '</textarea>' : '') +
        (ofrecer() ? '<div class="op-llamar"><b>¿Queréis que os llamemos para hablarlo?</b><div class="op-dos" role="group" aria-label="¿Queréis que os llamemos?">' + op('llamar', 'Sí, llamadnos', s.llamar === true) + op('llamar', 'No hace falta', s.llamar === false) + '</div></div>' : '');
      var listo = s.p !== 4 || s.volver;
      caja.innerHTML = '<div class="op"><div class="op-barra" aria-hidden="true"><i style="width:' + Math.round((i + 1) / (R.length + 1) * 100) + '%"></i></div>' + h +
        (s.p > 1 ? '<div class="op-pie"><button type="button" class="b-sec" data-k="atras">Atrás</button><button type="button" class="b-pri" data-k="seguir"' + (listo && !enviando ? '' : ' disabled') + '>' + (enviando ? 'Enviando…' : s.p === 4 ? 'Enviar' : 'Siguiente') + '</button></div>' : '') + '</div>';
      if (arriba) { window.scrollTo(0, 0); caja.querySelector('h1').focus({ preventScroll: true }); }
      var t = caja.querySelector('#opTxt'); if (t) t.oninput = function () { s.comentario = t.value; };
    }
    function fin() {
      var mal = malas().length || ofrecer();
      if (paso) paso.textContent = '';
      caja.innerHTML = '<div class="fin op-fin"><div class="ic" aria-hidden="true">✓</div><h1 tabindex="-1">¡Gracias!</h1><p>' +
        (ofrecer() && s.llamar ? 'Sentimos que no todo fuera como esperabais. Os llamaremos para hablarlo.' : mal ? 'Tomamos nota de lo que nos contáis para mejorarlo.' : 'Nos alegra mucho. Aquí tenéis vuestra casa para cuando queráis volver.') +
        '</p><p class="hint">Ya podéis cerrar esta página.</p>' + ESCENA + '</div>';
      window.scrollTo(0, 0); caja.querySelector('h1').focus({ preventScroll: true });
    }
    function enviar() {
      var f = {}; malas().forEach(function (a) { f[a.id] = s.fallos[a.id] || []; });
      enviando = true; pintar();
      o.enviar({ general: s.general, notas: s.notas, fallos: f, volver: s.volver, comentario: s.comentario.trim(), llamar: ofrecer() && s.llamar === true }).then(fin, function (e) {
        enviando = false; if (e && e.codigo === 'HECHA') return fin();
        pintar(); o.aviso((e && e.message) || 'No se pudo enviar. Intentadlo otra vez.');
      });
    }
    caja.onclick = function (e) {
      var b = e.target.closest('.op [data-k]'); if (!b || enviando) return;
      var k = b.getAttribute('data-k'), v = b.getAttribute('data-v'), id = k.slice(2), R = ruta(), i = R.indexOf(s.p);
      if (k === 'atras') { s.p = R[Math.max(0, i - 1)]; return pintar(true); }
      if (k === 'seguir') { if (s.p === 4) return enviar(); s.p = R[i + 1]; return pintar(true); }
      if (k === 'general') { s.general = v; s.p = 2; return pintar(true); }
      if (k === 'todo') o.areas.forEach(function (a) { s.notas[a.id] = 'Bien'; });
      else if (k === 'volver') s.volver = v;
      else if (k === 'llamar') s.llamar = v !== 'No hace falta';
      else if (k.indexOf('n:') === 0) { if (s.notas[id] === v) delete s.notas[id]; else s.notas[id] = v; }
      else if (k.indexOf('f:') === 0) { var l = s.fallos[id] = s.fallos[id] || [], n = l.indexOf(v); if (n < 0) l.push(v); else l.splice(n, 1); }
      pintar();
      var x = [].filter.call(caja.querySelectorAll('[data-k]'), function (q) { return q.getAttribute('data-k') === k && q.getAttribute('data-v') === v; })[0]; if (x) x.focus({ preventScroll: true });
    };
    pintar(true);
  }
  window.OPINION = { montar: montar, escena: ESCENA };

  // ---------------- Página propia (opinion.html) ----------------
  if (document.body.getAttribute('data-pagina') !== 'opinion') return;
  var TOKEN = decodeURIComponent((location.hash || '').replace(/^#/, '')), vista = document.querySelector('#fgVista');
  function aviso(m) { var t = document.querySelector('#fgToast'); t.textContent = m; t.className = 'fg-toast error'; t.hidden = false; clearTimeout(aviso.t); aviso.t = setTimeout(function () { t.hidden = true; }, 4500); }
  function mensaje(tit, txt) { vista.innerHTML = '<div class="fin op-fin"><h1>' + esc(tit) + '</h1><p>' + esc(txt) + '</p>' + ESCENA + '</div>'; }
  if (!TOKEN) return mensaje('Falta el enlace', 'Abrid el cuestionario desde el enlace que os envió la Casa.');
  DB.leerOpinion(TOKEN).then(function (d) {
    if (!d.abierto) return mensaje('Enlace no disponible', d.motivo || 'Para cualquier cosa, contactad con la Casa.');
    document.querySelector('#fgGrupo').textContent = d.reserva.grupo;
    if (d.hecha) return mensaje('¡Gracias!', 'Ya nos habéis contado qué tal estuvisteis. ¡Hasta pronto!');
    montar(vista, { areas: d.areas, aviso: aviso, enviar: function (x) { return DB.enviarOpinion(TOKEN, x); } });
  }).catch(function (e) { mensaje(e.codigo === 'ENLACE' ? 'Enlace no válido' : 'No se pudo abrir', e.message || 'Intentadlo de nuevo más tarde.'); });
})();
