/* Pago de la estancia · Casa María Madre (2.24.0)
   Página pública: se abre con el enlace propio de cada reserva (pago.html#<enlace>) cuando la liquidación está enviada.
   El grupo ve el importe y la liquidación, copia la cuenta y sube el justificante.
   Al terminar sale la pantalla final, con las gracias y el cuestionario de opinión (opinion.js).
   Los enlaces de pago enviados antes (firma.html) siguen funcionando con su bloque de siempre.
   No usa ninguna clave de gestor: todo va con ese enlace, a través de database.js. */
(function () {
  'use strict';
  var TOKEN = decodeURIComponent((location.hash || '').replace(/^#/, ''));
  var $ = function (s) { return document.querySelector(s); };
  var vista = $('#fgVista'), INFO = null;

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function legible(t) { var p = String(t).slice(0, 10).split('-'); return p[2] + '/' + p[1] + '/' + p[0]; }
  function eur(n) { return (Number(n) || 0).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: 'always' }) + ' €'; }
  function toast(m, error) { var t = $('#fgToast'); t.textContent = m; t.className = 'fg-toast' + (error ? ' error' : ''); t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(function () { t.hidden = true; }, 3500); }
  function copiar(txt, b) {
    (navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(txt) : Promise.reject()).catch(function () {
      var ta = document.createElement('textarea'); ta.value = txt; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select();
      var si = document.execCommand('copy'); ta.remove(); if (!si) throw new Error();
    }).then(function () { b.textContent = '✓ Copiado'; setTimeout(function () { b.textContent = 'Copiar'; }, 2500); })
      .catch(function () { toast('No se pudo copiar. Mantened pulsado el texto.', true); });
  }
  function mensaje(tit, txt, casa) {
    vista.innerHTML = '<div class="card fin"><h2>' + esc(tit) + '</h2><p class="hint">' + esc(txt) + '</p>' + (casa && casa.telefono ? '<p class="hint">Teléfono: <a href="tel:' + esc(String(casa.telefono).replace(/\s+/g, '')) + '">' + esc(casa.telefono) + '</a></p>' : '') + '</div>';
  }

  // ---------------- Infografía «¡Gracias por venir!»: solo la primera vez y si queda algo por pagar ----------------
  var CLAVE_GUIA = 'mmp:guiaPagoVista';
  function guiaVista() { try { return !!localStorage.getItem(CLAVE_GUIA); } catch (e) { return false; } }
  function recordarGuia() { try { localStorage.setItem(CLAVE_GUIA, '1'); } catch (e) {} }
  function verGuia(seguir) {
    var P = [['Copiad la cuenta', 'Con un botón. El concepto, también', '<rect x="18" y="16" width="32" height="36" rx="5" fill="#E6EFE0"/><path d="M12 42 H11 Q7 42 7 37 V11 Q7 6 12 6 H34 Q39 6 39 10"/><path d="M26 28 H42 M26 38 H36" stroke="#D9962E"/>'],
      ['Haced la transferencia', 'Desde vuestro banco, como siempre', '<path d="M6 22 L29 8 L52 22Z" fill="#E6EFE0"/><path d="M14 28 V42 M29 28 V42 M44 28 V42" stroke="#D9962E" stroke-width="5"/><path d="M7 50 H51"/>'],
      ['Subid el justificante', 'Vale una foto, una captura o el PDF', '<path d="M5 18 H17 L22 10 H36 L41 18 H53 V48 H5Z" fill="#E6EFE0"/><path d="M29 42 V26 M22 32 L29 25 L36 32" stroke="#D9962E"/>']];
    var d = document.createElement('div');
    d.className = 'guia prep gracias'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-labelledby', 'gracTit');
    d.innerHTML = '<div class="guia-img"><div class="fg-marca"><img src="icons/icon-192.png" alt=""><span>Casa de Espiritualidad<br><b>María Madre</b></span></div>' +
      '<h1 id="gracTit">¡Gracias por venir!</h1><p class="grac-sub">Ha sido una alegría teneros en casa.<br>Solo queda el pago, y es muy sencillo:</p>' +
      '<div class="grac-pasos">' + P.map(function (x, i) {
        return '<div class="grac-paso"><svg width="58" height="58" viewBox="0 0 58 58" fill="none" stroke="#3F6B45" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + x[2] + '</svg><div><b>' + (i + 1) + '. ' + x[0] + '</b><span>' + x[1] + '</span></div></div>';
      }).join('') + '</div><img class="grac-escena" src="img/casa-grupo.svg" width="600" height="190" alt=""></div>' +
      '<div class="guia-pie"><button type="button" class="b-pri">Ver los datos del pago</button></div>';
    d.querySelector('button').onclick = function () { d.remove(); document.body.classList.remove('con-guia'); seguir(); };
    document.body.classList.add('con-guia'); document.body.appendChild(d);
    d.querySelector('button').focus({ preventScroll: true });
  }

  // ---------------- 2.24.0 · Pantalla final: gracias, cuestionario y «Terminar» ----------------
  function terminado() { var p = INFO.pago; return INFO.cobrado || !!p.comprobanteEl || (p.importe != null && p.importe <= 0); }
  function pantallaFinal() {
    var p = INFO.pago, L = INFO.liquidacion, o = INFO.opinion || {}, nada = p.importe != null && p.importe <= 0;
    $('.fg-paso').textContent = 'Pago de la estancia';
    vista.innerHTML = '<div class="fin pago-fin"><div class="ic" aria-hidden="true">✓</div><h1 tabindex="-1">¡Gracias! Ya está todo</h1>' +
        '<p>' + (INFO.cobrado ? 'La Casa ha recibido vuestro pago.' : nada ? 'No queda nada por pagar.' : 'Hemos recibido vuestro justificante.') + ' No tenéis que hacer nada más.</p></div>' +
      (o.puede ? '<div class="card pago-op"><h2>¿Qué tal estuvisteis?</h2><p>Son 3 preguntas y casi todo es tocar una respuesta.</p><button type="button" class="b-pri b-ancho" id="bOpinar">Contádnoslo en un minuto</button>' +
        '<p class="hint">Si no estuvisteis, podéis pasar este enlace a quien vino.</p></div>' : '') +
      '<button type="button" class="b-sec b-ancho" id="bFin">Terminar</button>' +
      '<div class="pago-mas">' + (L ? '<button type="button" id="bVer" aria-expanded="false">Ver la liquidación</button>' : '') + (!INFO.cobrado && !nada ? '<button type="button" id="bCambiar">Cambiar el justificante</button>' : '') + '</div>' +
      '<div id="boxSubir" hidden><button type="button" id="bSubir">Cambiar el justificante</button>' + SUBIR + '</div>' +
      (L ? '<div id="liq" hidden><button type="button" class="b-sec b-ancho" id="bPdf" style="margin-bottom:10px">Descargar PDF</button>' + DOCS.hoja(L) + '</div>' : '');
    enlazarLiq(); enlazarSubir();
    if ($('#bCambiar')) $('#bCambiar').onclick = function () { $('#bSubir').click(); };
    if ($('#bOpinar')) $('#bOpinar').onclick = function () {
      OPINION.montar(vista, { areas: o.areas, aviso: function (m) { toast(m, true); }, enviar: function (x) { return DB.enviarOpinion(TOKEN, x); } });
    };
    $('#bFin').onclick = function () {
      $('#fgGrupo').textContent = ''; $('.fg-paso').textContent = '';
      vista.innerHTML = '<div class="fin op-fin adios"><h1 tabindex="-1">Gracias por vuestra estancia.<br>¡Hasta pronto!</h1><p class="hint">Ya podéis cerrar esta página.</p>' + OPINION.escena + '</div>';
      window.scrollTo(0, 0);
    };
    window.scrollTo(0, 0);
  }
  var SUBIR = '<input type="file" id="fSubir" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" hidden>';

  // ---------------- Datos del pago ----------------
  function pintar() {
    var p = INFO.pago, L = INFO.liquidacion, fz = (L && L.fianza) || {};
    vista.innerHTML =
      '<div class="card pago-total"><div class="pago-et">A pagar</div>' + (p.importe != null ? '<div class="pago-imp">' + eur(p.importe) + '</div>' : '<p class="hint">El importe está en la liquidación que os envió la Casa.</p>') +
        (L && fz.pagada && fz.descontar ? '<div class="hint">Total ' + eur(L.total) + ' − fianza ya pagada ' + eur(fz.importe) + '</div>' : L && fz.pagada ? '<div class="hint">La fianza no se descuenta: se devuelve después.</div>' : '') +
        (L ? '<div class="pago-liq"><button type="button" class="b-sec" id="bVer" aria-expanded="false">Ver la liquidación</button><button type="button" class="b-sec" id="bPdf">Descargar PDF</button></div>' : '') + '</div>' +
      (L ? '<div id="liq" hidden>' + DOCS.hoja(L) + '</div>' : '') +
      '<div class="card"><div class="card-tit pri">Datos de la transferencia</div>' +
          dato('Cuenta (IBAN)', p.iban, 'iban') + dato('Concepto', p.concepto) +
          '<div class="pago-dato"><div><small>Plazo</small><b>' + (p.dias ? 'En los ' + esc(p.dias) + ' días siguientes a la salida' : 'Después de la salida') + '</b></div></div></div>' +
        '<div class="card" id="boxSubir"><div class="card-tit pri">¿Ya lo habéis pagado?</div><button type="button" class="b-pri b-ancho" id="bSubir">Subir el justificante</button>' +
          '<div class="hint" style="margin-top:8px;text-align:center">Vale una foto, una captura o el PDF (máximo 5 MB).</div>' +
          SUBIR + '</div>';
    enlazarLiq(); enlazarSubir();
  }
  function enlazarLiq() {
    var L = INFO.liquidacion;
    if (L) {
      $('#bVer').onclick = function () { var c = $('#liq'); c.hidden = !c.hidden; this.textContent = c.hidden ? 'Ver la liquidación' : 'Ocultar'; this.setAttribute('aria-expanded', String(!c.hidden)); };
      $('#bPdf').onclick = function () {
        var b = this; b.disabled = true; b.textContent = 'Preparando…';
        DOCS.pdfBlob(DOCS.hoja(L)).then(function (x) { DOCS.bajar(x, 'Liquidación · ' + INFO.reserva.grupo); }).catch(function (e) { toast(e.message || 'No se pudo preparar el PDF.', true); })
          .then(function () { b.disabled = false; b.textContent = 'Descargar PDF'; });
      };
    }
  }
  function dato(t, v, cls) {
    return v ? '<div class="pago-dato"><div><small>' + t + '</small><b' + (cls ? ' class="' + cls + '"' : '') + '>' + esc(v) + '</b></div><button type="button" class="b-copiar" data-copiar="' + esc(cls === 'iban' ? String(v).replace(/\s+/g, '') : v) + '" aria-label="Copiar: ' + t + '">Copiar</button></div>' : '';
  }
  function enlazarSubir() {
    var b = $('#bSubir'), inp = $('#fSubir'), orig = b.textContent;
    b.onclick = function () { inp.value = ''; inp.click(); };
    inp.onchange = function () {
      var f = inp.files && inp.files[0]; if (!f) return;
      var ext = (f.name.split('.').pop() || '').toLowerCase(), mime = (f.type || '').toLowerCase();
      var tipo = ext === 'pdf' || mime === 'application/pdf' ? 'pdf' : ext === 'jpg' || ext === 'jpeg' || mime === 'image/jpeg' ? 'jpg' : ext === 'png' || mime === 'image/png' ? 'png' : '';
      if (!tipo) return toast('Solo se admiten archivos PDF, JPG o PNG.', true);
      if (f.size > 5 * 1024 * 1024) return toast('El archivo supera el máximo de 5 MB.', true);
      function mal(m) { b.disabled = false; b.textContent = orig; toast(m, true); }
      if (terminado()) toast('Subiendo el justificante…');
      b.disabled = true; b.textContent = 'Subiendo…';
      var rd = new FileReader();
      rd.onerror = function () { mal('No se pudo leer el archivo.'); };
      rd.onload = function () {
        DB.adjuntarComprobantePago(TOKEN, { tipo: tipo, base64: String(rd.result || '').replace(/^data:[^;]*;base64,/, '') })
          .then(function (r) { var otra = terminado(); INFO.pago.comprobanteEl = r.comprobanteEl; pantallaFinal(); if (otra) toast('Justificante cambiado'); })
          .catch(function (e) { mal(e.message || 'No se pudo enviar el justificante.'); });
      };
      rd.readAsDataURL(f);
    };
  }
  document.addEventListener('click', function (e) { var b = e.target.closest('[data-copiar]'); if (b) copiar(b.getAttribute('data-copiar') || '', b); });

  if (!TOKEN) return mensaje('Falta el enlace', 'Abrid el pago desde el enlace que os envió la Casa.');
  DB.leerPago(TOKEN).then(function (d) {
    INFO = d;
    if (!d.abierto) return mensaje('Enlace no disponible', d.motivo || 'Para cualquier cosa, contactad con la Casa.', d.casa);
    $('#fgGrupo').textContent = d.reserva.grupo + ' · ' + legible(d.reserva.entrada) + (d.reserva.entrada === d.reserva.salida ? '' : ' a ' + legible(d.reserva.salida));
    if (terminado()) return pantallaFinal();
    pintar();
    if (!guiaVista()) verGuia(recordarGuia);
  }).catch(function (e) { mensaje(e.codigo === 'ENLACE' ? 'Enlace no válido' : 'No se pudo abrir', e.message || 'Intentadlo de nuevo más tarde.'); });
})();
