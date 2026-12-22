/* Presupuesto y condiciones · Casa María Madre (2.6.2)
   Página pública: se abre con el enlace propio de cada reserva (firma.html#<enlace>).
   El responsable del grupo ve el presupuesto y las condiciones, revisa sus datos,
   marca una sola casilla obligatoria, firma con el dedo y puede adjuntar el comprobante de la fianza
   o el del pago final de la liquidación.
   No usa ninguna clave de gestor: todo va con ese enlace, a través de database.js. */
(function () {
  'use strict';
  var TOKEN = decodeURIComponent((location.hash || '').replace(/^#/, ''));
  var $ = function (s) { return document.querySelector(s); };
  var vista = $('#fgVista'), pie = $('#fgPie');
  var INFO = null, trazos = [], ED = null;

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function legible(t) { var p = String(t).slice(0, 10).split('-'); return p[2] + '/' + p[1] + '/' + p[0]; }
  function marca(t) { return t ? legible(t) + (String(t).length > 10 ? ' a las ' + String(t).slice(11, 16) : '') : ''; }
  function toast(m, error) { var t = $('#fgToast'); t.textContent = m; t.className = 'fg-toast' + (error ? ' error' : ''); t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(function () { t.hidden = true; }, 3500); }

  function btnCopiar(valor, sinEspacios) {
    var v = sinEspacios ? String(valor || '').replace(/\s+/g, '') : String(valor || '');
    if (!v) return '';
    return ' <button type="button" class="b-copiar" data-copiar="' + esc(v) + '">Copiar</button>';
  }
  function copiarTexto(txt) {
    (navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(txt) : Promise.reject())
      .then(function () { toast('Copiado'); })
      .catch(function () {
        var ta = document.createElement('textarea');
        ta.value = txt; ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select();
        try { document.execCommand('copy'); toast('Copiado'); } catch (err) { toast('No se pudo copiar', true); }
        ta.remove();
      });
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-copiar]');
    if (b) copiarTexto(b.getAttribute('data-copiar') || '');
  });

  if (!TOKEN) return mensaje('Falta el enlace', 'Abra el presupuesto desde el enlace que le envió la Casa.');
  DB.leerFirma(TOKEN).then(function (d) {
    INFO = d;
    if (!d.abierto) {
      if (d.pago) {
        if (d.reserva) $('#fgGrupo').textContent = d.reserva.grupo + ' · ' + legible(d.reserva.entrada) + ' a ' + legible(d.reserva.salida);
        return soloPago();
      }
      return mensaje('Enlace no disponible', d.motivo || 'Para cualquier cosa, contacte con la Casa.', d.casa);
    }
    $('#fgGrupo').textContent = d.reserva.grupo + ' · ' + legible(d.reserva.entrada) + ' a ' + legible(d.reserva.salida);
    if (d.firmado) { INFO.aceptado = d.aceptado || null; return yaFirmado(); }
    // 2.5.3: si el grupo aún no envió el formulario, puede poner sus personas y quitar comidas
    if (d.editable) ED = { pax: Object.assign({ adultos: 0, ninos: 0, bebes: 0 }, d.editable.pax), quitadas: {} };
    if (ED) (d.editable.quitadas || []).forEach(function (k) { ED.quitadas[k] = true; });
    function empezar() { pintar(); avisoInicial(); }  // 2.20.0
    if (guiaVista()) empezar(); else DOCS.tresPasos(1, ['Revisar el presupuesto', 'Leer las condiciones', 'Aceptar y firmar con el dedo'].concat(INFO.sinFianza ? [] : ['Pagar la fianza y subir el justificante']), function () { verGuia(function () { recordarGuia(); empezar(); }); });  // 2.15.0 · 2.27.0: antes, los tres pasos
  }).catch(function (e) {
    mensaje(e.codigo === 'ENLACE' ? 'Enlace no válido' : 'No se pudo abrir', e.message || 'Inténtelo de nuevo más tarde.');
  });

  // ---------------- 2.15.0 (D64) · «¿Qué os toca hacer?»: la infografía, antes del presupuesto y solo la primera vez ----------------
  // «Entendido» solo pasa de pantalla: no acepta ni firma nada. Se recuerda en el dispositivo, sin guardar el enlace.
  var CLAVE_GUIA = 'mmp:guiaVista', GUIA_IMG = 'img/que-os-toca-hacer.svg', guiaYa = false;
  function guiaVista() { try { return guiaYa || !!localStorage.getItem(CLAVE_GUIA); } catch (e) { return guiaYa; } }
  function recordarGuia() { guiaYa = true; try { localStorage.setItem(CLAVE_GUIA, '1'); } catch (e) {} }
  function verGuia(seguir) {  // 2.28.0: solo lo de este paso (antes, la imagen de todo el proceso)
    var P = [['Revisad el presupuesto', 'Las fechas, las personas y las comidas', '<rect x="12" y="6" width="34" height="46" rx="5" fill="#E6EFE0"/><path d="M20 20 H38 M20 30 H38 M20 40 H30" stroke="#D9962E"/>'],
      ['Leed las condiciones', 'Hasta el final: después se puede aceptar', '<path d="M8 12 Q20 6 29 12 Q38 6 50 12 V48 Q38 42 29 48 Q20 42 8 48Z" fill="#E6EFE0"/><path d="M29 12 V48" stroke="#D9962E"/>'],
      ['Aceptad y firmad', 'Con el dedo, en el recuadro', '<path d="M8 44 Q16 30 24 40 T40 36 L50 30" stroke="#D9962E"/><path d="M36 10 L48 22 L26 44 L14 46 L16 34Z" fill="#E6EFE0"/>']];
    if (!INFO.sinFianza) P.push(['Pagad la fianza', 'Y subid el justificante desde aquí', '<rect x="6" y="14" width="46" height="30" rx="5" fill="#E6EFE0"/><path d="M6 24 H52" stroke="#D9962E" stroke-width="5"/><path d="M14 36 H24"/>']);
    var d = document.createElement('div');
    d.className = 'guia prep gracias'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-labelledby', 'resTit');
    d.innerHTML = '<div class="guia-img"><div class="fg-marca"><img src="icons/icon-192.png" alt=""><span>Casa de Espiritualidad<br><b>María Madre</b></span></div>' +
      '<h1 id="resTit">Confirmad vuestra reserva</h1><p class="grac-sub">Es el primer paso, y se hace en unos minutos:</p>' +
      '<div class="grac-pasos">' + P.map(function (x, i) {
        return '<div class="grac-paso"><svg width="58" height="58" viewBox="0 0 58 58" fill="none" stroke="#3F6B45" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + x[2] + '</svg><div><b>' + (i + 1) + '. ' + x[0] + '</b><span>' + x[1] + '</span></div></div>';
      }).join('') + '</div><img class="grac-escena" src="img/casa.svg" width="212" height="124" alt="" style="max-width:212px"></div>' +
      '<div class="guia-pie"><button type="button" class="b-pri">Empezar</button></div>';
    d.querySelector('button').onclick = function () { d.remove(); document.body.classList.remove('con-guia'); if (seguir) seguir(); };
    document.body.classList.add('con-guia'); document.body.appendChild(d);
    d.querySelector('button').focus({ preventScroll: true });
  }

  function mensaje(tit, txt, casa) {
    pie.hidden = true;
    vista.innerHTML = '<div class="card fin"><h2>' + esc(tit) + '</h2><p class="hint">' + esc(txt) + '</p>' +
      (casa && casa.telefono ? '<p class="hint">Teléfono de la Casa: <a href="tel:' + esc(casa.telefono.replace(/\s/g, '')) + '">' + esc(casa.telefono) + '</a></p>' : '') + '</div>';
  }

  // ---------------- El documento ----------------
  function eur(n) { n = Math.round((Number(n) || 0) * 100) / 100; return n.toLocaleString('es-ES', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2, useGrouping: 'always' }) + ' €'; }
  function envolverIban(html, iban) {
    if (!iban) return html;
    var ibEsc = esc(iban);
    return html.split(ibEsc).join('<span class="iban">' + ibEsc + '</span>');
  }
  function rellenarHuecos(txt, datos) {
    return esc(txt).replace(/\{(representante|dni|cargo|domicilio|cif_cliente|entidad)\}/g, function (m, k) {
      var v = datos[k]; return '<span class="hueco" data-h="' + k + '">' + (v ? esc(v) : '________') + '</span>';
    });
  }
  function htmlDoc(doc, datos, firma, imagenes, comunicaciones, suelto) {
    var c = doc.consentimiento || {}, casa = INFO.casa || {}, nuevo = doc.diseno === 2 || suelto;  // 2.21.0: plantilla única; lo firmado antes conserva su dibujo
    var usarEnt = !!(datos.entidadPropia || datos.cif_cliente || datos.domicilio);
    var dniVal = String(datos.dni || '').trim();
    var trozos = (doc.bloques || []).map(function (b) {
      if (b.entidad && b.alt) {
        var conEnt = envolverIban(rellenarHuecos(b.x, datos), casa.iban);
        var sinEnt = envolverIban(esc(b.alt)
          .replace(/\{representante\}/g, '<span class="hueco" data-h="representante">' + (datos.representante ? esc(datos.representante) : '________') + '</span>')
          .replace(/\{dni_frase\}/g, '<span class="hueco-dni-frase">' + (dniVal ? ', con DNI ' + esc(dniVal) : '') + '</span>'), casa.iban);
        return { t: b.t, html: '<span class="frase-con-ent"' + (usarEnt ? '' : ' hidden') + '>' + conEnt + '</span>' +
          '<span class="frase-sin-ent"' + (usarEnt ? ' hidden' : '') + '>' + sinEnt + '</span>' };
      }
      return { t: b.t, html: envolverIban(rellenarHuecos(b.x, datos), casa.iban) };
    });
    if (nuevo) return DOCS.contrato({ casa: (INFO.firmado && (INFO.firmado.documento || {}).casa) || doc.casa || casa, ref: datos.ref, suelto: suelto, estado: datos.firmadoEl ? 'Firmadas el ' + legible(String(datos.firmadoEl).slice(0, 10)) : '', bloques: trozos, observaciones: doc.observaciones, consentimiento: c,
      imagenes: imagenes, comunicaciones: comunicaciones, firmante: casa.firmante, cargo: casa.cargo, firma: firma, nombre: firma ? datos.representante : '', dni: firma ? datos.dni : '', cargoCliente: firma ? datos.cargo : '', firmadoEl: datos.firmadoEl ? marca(datos.firmadoEl) : '' });
    var cuerpo = trozos.map(function (b) {
      var x = b.html;
      return b.t === 'h' ? '<h3 class="ct-h">' + x + '</h3>' : b.t === 'c' ? '<h4 class="ct-c">' + x + '</h4>' : b.t === 'd' ? '<p class="ct-d">' + x + '</p>' : '<p>' + x + '</p>';
    }).join('');
    var hd = doc.horarios || (INFO.firmado ? null : INFO.horarios);  // 2.8.0: horarios y observaciones (lo firmado antes de la 2.8.0 no los lleva)
    var pre = doc.presupuesto ? '<h3 class="ct-h">PRESUPUESTO</h3><div class="ct-pre">' + htmlResumen(doc.presupuesto, true) +
      (hd ? '<p class="ct-d">Horarios de la Casa: desayuno ' + esc(hCorta(hd.desayuno)) + ' · comida ' + esc(hCorta(hd.comida)) + ' · cena ' + esc(hCorta(hd.cena)) + '.</p>' : '') + '</div>' : '';  // 2.5.3: un solo PDF
    if (doc.observaciones) pre += '<h3 class="ct-h">OBSERVACIONES DEL GRUPO</h3><p>' + esc(doc.observaciones) + '</p>';
    return '<div class="contrato-doc">' + pre + cuerpo +
      '<h3 class="ct-h">INFORMACIÓN COMPLETA SOBRE PROTECCIÓN DE DATOS</h3>' + String(c.datos || '').split(/\n+/).map(function (p) { return '<p>' + esc(p) + '</p>'; }).join('') +
      (c.imagenes ? '<p><b>' + (imagenes ? '☑' : '☐') + '</b> ' + esc(c.imagenes) + '</p>' : '') +
      (c.comunicaciones ? '<p><b>' + (comunicaciones ? '☑' : '☐') + '</b> ' + esc(c.comunicaciones) + '</p>' : '') +
      (c.autorizacion ? '<p><b>Declaración:</b> ' + esc(c.autorizacion) + '</p>' : '') +
      // 2.8.1: el sello del ecónomo siempre; la firma del cliente, cuando ya ha firmado
      '<div class="ct-firmas"><div><small>Por el prestador del servicio</small>' + selloCasa() + '<b>' + esc(casa.firmante || '') + '</b><br>' + esc(casa.cargo || '') + '</div>' +
        '<div><small>Por el cliente</small>' + (firma ? svgFirma(firma) : '<div class="ct-firma vacia"></div>') + (firma ? '<b>' + esc(datos.representante) + '</b>' + (datos.dni || datos.cargo ? '<br>' + [datos.dni ? 'DNI ' + esc(datos.dni) : '', esc(datos.cargo || '')].filter(Boolean).join(' · ') : '') : '') +
        (firma && datos.firmadoEl ? '<br><small>Firmado electrónicamente el ' + esc(marca(datos.firmadoEl)) + '</small>' : '') + '</div></div>' +
      '</div>';
  }
  /** 2.8.1: la firma va como imagen (el PDF archivado no escalaba bien el SVG y la cortaba). */
  function svgFirma(d) {
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="200" viewBox="0 0 600 200"><path d="' + esc(d) + '" fill="none" stroke="#123" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    return '<div class="ct-firma ct-firma-caja"><img class="ct-firma-img" alt="Firma" src="data:image/svg+xml;base64,' + btoa(svg) + '"></div>';
  }
  /** 2.8.1: sello del ecónomo (Administración diocesana), apoyado sobre la línea. */
  function selloCasa() { return '<div class="ct-firma ct-firma-caja"><img class="ct-sello" alt="Sello de la Administración diocesana" src="img/sello-economo.png"></div>'; }

  // ---------------- PDF de los documentos firmados (2.21.0: el mismo que se archiva y el que se descarga) ----------------
  var PDFS = {};
  function pdfDe(tipo) {
    if (!PDFS[tipo]) PDFS[tipo] = (tipo === 'aceptado' ? DOCS.pdfBlob(DOCS.hoja(INFO.aceptado)) : DOCS.pdfBlob(copia(), 'pdf-archivo-firma')).catch(function (e) { delete PDFS[tipo]; throw e; });
    return PDFS[tipo];
  }
  /** 2.10.0: archiva los dos documentos: las condiciones firmadas y el presupuesto aceptado (uno detrás de otro). */
  function archivarCopiaFirmada() {
    archivarUno('condiciones').then(function () { if (INFO.aceptado) return archivarUno('aceptado'); });
  }
  function archivarUno(tipo) {
    return pdfDe(tipo).then(DOCS.base64).then(function (b64) { return DB.archivarFirma(TOKEN, b64, tipo); })
      .catch(function (e) { console.warn('No se pudo archivar el PDF (' + tipo + '):', e); });
  }

  // ---------------- Presupuesto (2.5.3: resumido, con total por persona) ----------------
  var DSEM = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
  function corto(t) { var p = t.split('-'), d = new Date(+p[0], +p[1] - 1, +p[2]); return DSEM[d.getDay()] + ' ' + d.getDate(); }
  function pl(n, s, p) { return n + ' ' + (n === 1 ? s : p); }
  function totalPax(p) { return p ? (p.adultos || 0) + (p.ninos || 0) + (p.bebes || 0) : 0; }
  /** Mismo cálculo que la Casa (resumenPresupuesto_): una línea por servicio y total por persona entre los que pagan. */
  function resumenLocal() {
    var e = INFO.editable, pr = e.precios || {}, pax = ED.pax, lista = [];
    if (totalPax(pax)) e.huecos.forEach(function (h) { if (h.servicio !== 'Noche' && ED.quitadas[h.fecha + '|' + h.servicio]) return; lista.push({ servicio: h.servicio, adultos: pax.adultos, ninos: pax.ninos }); });
    function precio(k) { var v = String(pr[k] == null ? '' : pr[k]).replace(',', '.').trim(); return v === '' || isNaN(+v) ? null : +v; }
    function r2(n) { return Math.round(n * 100) / 100; }
    var lineas = [], total = 0, consultar = false, hayEspacios = false; // 2.7.1
    // 2.6.9: precio cerrado por persona y noche (sustituye a comidas, alojamiento y salas)
    var ca = precio('cerrado.adulto'), cn = precio('cerrado.nino'), esCerrado = ca != null || cn != null; // 2.7.1
    if (esCerrado) {
      var na = 0, nn = 0;
      lista.forEach(function (x) { if (x.servicio === 'Noche') { na += x.adultos || 0; nn += x.ninos || 0; } });
      var linC = function (txt, u, p) {
        if (!u) return;
        if (p == null) { consultar = true; lineas.push({ txt: txt + ' (' + pl(u, 'noche', 'noches') + ')', imp: null }); return; }
        lineas.push({ txt: txt + ' (' + pl(u, 'noche', 'noches') + ' × ' + eurosC(p) + ')', imp: r2(u * p) }); total += u * p;
      };
      linC('Precio cerrado · adultos', na, ca);
      linC('Precio cerrado · niños', nn, cn);
    } else {
      [['Desayuno', 'desayuno', 'Desayunos'], ['Comida', 'comida', 'Comidas'], ['Cena', 'cena', 'Cenas'], ['Noche', 'noche', 'Alojamiento']].forEach(function (c) {
        var pa = precio('precio.adulto.' + c[1]), pn = precio('precio.nino.' + c[1]), imp = 0, hay = false;
        lista.forEach(function (x) { if (x.servicio !== c[0]) return; hay = true; if ((x.adultos && pa == null) || (x.ninos && pn == null)) consultar = true; imp += x.adultos * (pa || 0) + x.ninos * (pn || 0); });
        if (hay) { lineas.push({ txt: c[2], imp: r2(imp) }); total += imp; }
      });
    }
    // 2.7.1: espacios marcados (su precio si tiene; «incluido» con precio cerrado; «a consultar» si no tiene precio)
    [['Salón', 'salon'], ['Salas', 'salas'], ['Capilla', 'capilla'], ['Garaje', 'garaje']].forEach(function (c) {
      var dias = (e.fijas || []).filter(function (x) { return x.servicio === c[0]; }).length; if (!dias) return;
      hayEspacios = true;
      var p = precio('precio.' + c[1]), txt = c[0] + ' (' + dias + (dias === 1 ? ' día' : ' días') + ')';
      if (esCerrado) { lineas.push({ txt: txt, imp: 0, incluido: true }); }  // 2.7.1: con precio cerrado, siempre incluido
      else if (p != null) { lineas.push({ txt: txt, imp: r2(dias * p) }); total += dias * p; }
      else { consultar = true; lineas.push({ txt: txt, imp: null }); }
    });
    function paga(edad) { return ['desayuno', 'comida', 'cena', 'noche'].some(function (k) { return (precio('precio.' + edad + '.' + k) || 0) > 0; }); }
    var pagantes = esCerrado ? (((ca || 0) > 0 ? pax.adultos : 0) + ((cn || 0) > 0 ? pax.ninos : 0))
      : ((paga('adulto') ? pax.adultos : 0) + (paga('nino') ? pax.ninos : 0)); // 2.7.1
    total = r2(total);
    return { personas: { adultos: pax.adultos, ninos: pax.ninos, bebes: pax.bebes }, total: total, lineas: lineas, pagantes: pagantes,
      porPersona: pagantes ? r2(total / pagantes) : 0, consultar: consultar, hayEspacios: hayEspacios, gratisHasta: pr['edad.gratis_hasta'] || 4, cerrado: esCerrado || undefined }; // 2.7.1
  }
  /** 2.6.9: mismo formato que euros_ de la Casa («95 €», «50,50 €»). */
  function eurosC(v) {
    var n = Math.round((Number(v) || 0) * 100) / 100, e = Math.floor(n), c = Math.round((n - e) * 100);
    return String(e).replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (c ? ',' + (c < 10 ? '0' : '') + c : '') + ' €';
  }
  function resumenActual() { return ED && ED.tocado ? resumenLocal() : INFO.resumen; }  // 2.10.0: sin tocar nada, el de la Casa (es el que se firma)
  var SIN_PAX = 'Sin número de personas no se puede hacer el presupuesto. Se actualizará al confirmar los detalles, antes de la llegada.';
  /** Las líneas del presupuesto (también para el PDF). */
  function htmlResumen(R, enDoc) {
    var p = R && R.personas;
    if (!R || !totalPax(p)) return '<p class="hint" style="margin:0">' + SIN_PAX + '</p>';
    var notaEsp = !R.hayEspacios ? '* Sin incluir el uso de espacios (salón, salas, capilla, garaje).'
      : (R.consultar ? '* Sin incluir los conceptos «a consultar».' : ''); // 2.7.1
    return '<div class="pre-pers"><b>' + pl(totalPax(p), 'persona', 'personas') + '</b> · ' + pl(p.adultos, 'adulto', 'adultos') + (p.ninos ? ' · ' + pl(p.ninos, 'niño', 'niños') : '') + (p.bebes ? ' · ' + pl(p.bebes, 'bebé', 'bebés') : '') + '</div>' +  // 2.6.11
      (R.lineas || []).map(function (l) { return '<div class="pre-fila"><span>' + esc(l.txt) + '</span><b>' + (l.incluido ? 'incluido' : (l.imp == null ? 'a consultar' : eur(l.imp))) + '</b></div>'; }).join('') + // 2.7.1
      '<div class="pre-fila pre-total"><span><b>Total previsto' + (notaEsp ? '*' : '') + '</b></span><b>' + eur(R.total) + '</b></div>' + // 2.7.1
      '<div class="pre-fila"><span>Total por persona' + (R.pagantes !== totalPax(p) ? ' <span class="hint">(entre ' + R.pagantes + ' que pagan)</span>' : '') + '</span><b>' + (R.pagantes ? eur(R.porPersona) : '—') + '</b></div>' +
      (notaEsp ? '<div class="hint" style="margin:4px 0 0">' + esc(notaEsp) + '</div>' : '') + // 2.7.1
      '<div class="hint" style="margin:4px 0 6px">' + (enDoc || INFO.firmado ? 'Los cambios posteriores se ajustan en la liquidación.' : 'Es una valoración inicial. El importe definitivo será el de la liquidación.') + (p.bebes ? ' Los bebés (0 a ' + esc(R.gratisHasta || 4) + ' años) no pagan.' : '') + '</div>'; // 2.7.1
  }
  function stepper(k, v, tit) {
    var et = tit.replace(/<[^>]+>/g, '').replace(/"/g, '');
    return '<div class="paso-fila"><div class="t">' + tit + '</div><div class="stp"><button type="button" data-px="' + k + '" data-d="-1" aria-label="Quitar uno: ' + et + '">−</button><output>' + v + '</output>' +
      '<button type="button" data-px="' + k + '" data-d="1" aria-label="Añadir uno: ' + et + '">+</button></div></div>';
  }
  function htmlEditar() {
    var e = INFO.editable, pr = e.precios || {}, g = pr['edad.gratis_hasta'] || 4, ad = pr['edad.adulto_desde'] || 9;
    var html = '<div class="pre-edit"><div class="hint" style="margin-bottom:4px">¿Cuántas personas vendrán? Solo el número.</div>' +
      stepper('adultos', ED.pax.adultos, 'Adultos <span class="hint">(desde ' + esc(ad) + ' años)</span>');
    // 2.6.11: niños y bebés solo si hay menores (abierto si ya hay alguno)
    if (ED.pax.ninos || ED.pax.bebes) ED.menores = true; else if (ED.menores == null) ED.menores = false;
    html += '<div style="font-size:14px;margin-top:10px">¿Hay menores de ' + esc(ad) + ' años en el grupo?</div>' +
      '<div class="seg"><button type="button" data-pmen="no" class="' + (ED.menores ? '' : 'on') + '">No</button><button type="button" data-pmen="si" class="' + (ED.menores ? 'on' : '') + '">Sí</button></div>' +
      (ED.menores ? stepper('ninos', ED.pax.ninos, 'Niños <span class="hint">(' + (+g + 1) + ' a ' + (+ad - 1) + ' años)</span>') +
      stepper('bebes', ED.pax.bebes, 'Bebés <span class="hint">(0 a ' + esc(g) + ' años, gratis)</span>') : '');
    var comidas = e.huecos.filter(function (h) { return h.servicio !== 'Noche'; });
    if (totalPax(ED.pax) && comidas.length) {
      var porDia = {}; comidas.forEach(function (h) { (porDia[h.fecha] = porDia[h.fecha] || []).push(h.servicio); });
      html += '<div class="hint" style="margin:10px 0 4px">Comidas previstas. Toque una para quitarla si no la necesitan.</div>' +
        Object.keys(porDia).sort().map(function (f) {
          return '<div class="chips-dia"><span class="chips-f">' + corto(f) + '</span>' + porDia[f].map(function (sv) {
            var k = f + '|' + sv, off = !!ED.quitadas[k];
            return '<button type="button" class="chip' + (off ? ' off' : '') + '" data-cm="' + k + '" aria-pressed="' + !off + '">' + (off ? '' : '✓ ') + sv + '</button>';
          }).join('') + '</div>';
        }).join('');
    }
    return html + '</div>';
  }
  /** 2.8.0: horarios de las comidas de la Casa, resaltados pero discretos. */
  function hCorta(h) { return String(h || '').replace(/^0(\d)/, '$1'); }
  function horariosHtml(firmado) {
    var h = INFO.horarios; if (!h) return '';
    return '<div class="pre-horarios"><b>Horarios de la Casa</b> · Desayuno ' + esc(hCorta(h.desayuno)) + ' · Comida ' + esc(hCorta(h.comida)) + ' · Cena ' + esc(hCorta(h.cena)) +
      '<br><span>' + (firmado ? 'Si necesitan otros horarios, consúltenlo con la Casa.' : 'Si necesitan otros horarios, indíquenlo en «Observaciones» al firmar.') + '</span></div>';
  }
  /** 2.8.0: presupuesto actualizado después de aceptar (versión aparte; el aceptado no cambia). */
  function actualizadoHtml() {
    var a = INFO.actualizado; if (!INFO.firmado || !a) return '';
    return '<div class="card"><div class="card-tit pri">Presupuesto actualizado <span class="hint" style="font-weight:400">· v' + esc(a.version || 2) + (a.el ? ' · ' + esc(legible(a.el)) : '') + '</span></div>' +
      '<div class="pre-fila pre-total"><span><b>Total actualizado</b></span><b>' + eur(a.total) + '</b></div>' +
      '<div class="hint" style="margin-top:6px">El presupuesto aceptado no cambia. La liquidación final se ajusta a los servicios realmente prestados.</div></div>';
  }
  function presupuesto() {
    var p = INFO.presupuesto || {}, casa = INFO.casa || {}, R = resumenActual();
    var fianza = INFO.sinFianza || !p.senal ? '' : '<div class="pre-fila"><span>Fianza, al aceptar</span><b>' + eur(p.senal) + '</b></div>';
    return '<div class="card" id="cPre"><div class="card-tit pri">' + (INFO.firmado ? 'Presupuesto aceptado' : 'Presupuesto') + (p.actualizadoEl ? ' <span class="hint" style="font-weight:400">· Actualizado el ' + esc(legible(p.actualizadoEl)) + '</span>' : '') + '</div>' +
      (ED ? htmlEditar() : '') + htmlResumen(R) + fianza + horariosHtml(!!INFO.firmado) +  // 2.8.0
      '<div class="hint" style="margin-top:6px">El importe se ajusta en la liquidación a los servicios realmente prestados; se paga ' + (p.diasPago ? 'en los ' + esc(p.diasPago) + ' días siguientes a la salida' : 'después de la salida') + '.' + (INFO.sinFianza || !p.senal ? '' : ' La fianza se descuenta en la liquidación o se devuelve después.') + (casa.iban ? ' Cuenta: <span class="iban">' + esc(casa.iban) + '</span>.' : '') + '</div></div>' + actualizadoHtml();  // 2.8.0
  }
  function repintarPresupuesto() {
    var c = $('#cPre'); if (!c) return;
    c.outerHTML = presupuesto(); enlazarPresupuesto();
  }
  /** 2.20.0: para qué es la página, después de la imagen y antes de los datos. Sustituye al aviso que salía al cambiar las personas. */
  function avisoInicial() {
    var m = document.createElement('div'); m.className = 'fg-modal';
    m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true'); m.setAttribute('aria-labelledby', 'avIniTit');
    m.innerHTML = '<div class="fg-modal-caja"><p id="avIniTit" style="font-size:18px"><b>Antes de empezar</b></p><p>Este formulario sirve para <b>confirmar vuestra reserva</b>.</p>' +
      '<p>El importe es una <b>valoración inicial, no vinculante</b>: el definitivo será el de la liquidación, según lo que uséis.</p><button type="button" class="b-pri">Entendido</button></div>';
    document.body.appendChild(m);
    m.querySelector('button').onclick = function () { m.remove(); };
    m.querySelector('button').focus({ preventScroll: true });
  }
  /** 2.6.11: ventana de confirmación (botón / Volver). */
  function preguntar(texto, boton, si) {
    var m = document.createElement('div'); m.className = 'fg-modal';
    m.innerHTML = '<div class="fg-modal-caja"><p>' + esc(texto) + '</p><button type="button" class="b-pri" data-r="1">' + esc(boton) + '</button>' +
      '<button type="button" class="b-sec-modal" data-r="0">Volver</button></div>';
    document.body.appendChild(m);
    m.onclick = function (e) { var b = e.target.closest('[data-r]'); if (!b && e.target !== m) return; m.remove(); if (b && b.dataset.r === '1') si(); };
  }
  function enlazarPresupuesto() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-px]'), function (b) {
      b.onclick = function () { var k = b.dataset.px; ED.tocado = true; ED.pax[k] = Math.max(0, Math.min(999, (ED.pax[k] || 0) + (+b.dataset.d))); repintarPresupuesto(); };
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-pmen]'), function (b) {  // 2.6.11
      b.onclick = function () {
        if (b.dataset.pmen === 'si') { ED.menores = true; return repintarPresupuesto(); }
        if (!ED.pax.ninos && !ED.pax.bebes) { ED.menores = false; return repintarPresupuesto(); }
        preguntar('Se pondrán a 0 los niños y los bebés. ¿Seguro?', 'Poner a 0', function () {
          ED.tocado = true; ED.pax.ninos = 0; ED.pax.bebes = 0; ED.menores = false; repintarPresupuesto();
        });
      };
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-cm]'), function (b) {
      b.onclick = function () { var k = b.dataset.cm; ED.tocado = true; if (ED.quitadas[k]) delete ED.quitadas[k]; else ED.quitadas[k] = true; repintarPresupuesto(); };
    });
  }

  function bloqueSenal(antesDeFirmar) {
    if (INFO.sinFianza) return '';  // 2.5.0: este grupo no paga fianza
    var s = INFO.senal || {}, p = INFO.presupuesto || {}, casa = INFO.casa || {}, r = INFO.reserva || {};
    var imp = s.importe != null ? s.importe : p.senal;
    if (!imp && !s.pagada && !s.comprobanteEl) return '';
    var concepto = 'Fianza – ' + (r.grupo || '') + ' – ' + (r.entrada ? legible(r.entrada) : '');
    if (s.pagada) {
      return '<div class="card senal-box ok"><div class="card-tit">Pago de la fianza</div>' +
        '<p class="senal-msg ok">✓ Fianza recibida. ' + (INFO.confirmada === false ? 'La Casa confirmará su reserva.' : 'Su reserva está confirmada.') + '</p></div>';
    }
    var datosPago =
      (imp ? '<div class="pre-fila"><span>Importe de la fianza</span><b>' + eur(imp) + '</b></div>' : '') +
      (casa.iban ? '<div class="pre-fila pre-copia"><span>Cuenta (IBAN)</span><span class="val-copia"><b class="iban">' + esc(casa.iban) + '</b>' + btnCopiar(casa.iban, true) + '</span></div>' : '') +
      '<div class="pre-fila pre-copia"><span>Concepto</span><span class="val-copia"><b>' + esc(concepto) + '</b>' + btnCopiar(concepto, false) + '</span></div>' +
      '<div class="pre-fila"><span>Plazo</span><b>En los 7 días siguientes a la aceptación</b></div>';
    if (antesDeFirmar) {
      return '<div class="card senal-box" id="boxSenal"><div class="card-tit pri">Pago de la fianza</div>' + datosPago +
        '<div class="hint" style="margin-top:6px">Tras aceptar y firmar podrá adjuntar aquí el comprobante del pago.</div></div>';
    }
    if (s.comprobanteEl) {
      return '<div class="card senal-box" id="boxSenal"><div class="card-tit pri">Pago de la fianza</div>' + datosPago +
        '<div class="senal-est" id="sCompMsg"><p class="senal-msg ok">✓ Comprobante recibido el ' + esc(marca(s.comprobanteEl)) + '. La Casa lo comprobará.</p></div></div>';
    }
    return '<div class="card senal-box" id="boxSenal"><div class="card-tit pri">Pago de la fianza</div>' + datosPago +
      '<div class="senal-est" id="sCompMsg">' +
        '<p class="senal-preg">¿Adjuntar ahora el comprobante de la fianza?</p>' +
        '<div class="senal-btns">' +
          '<button type="button" class="b-pri" id="bAdjuntar">Adjuntar comprobante</button>' +
          '<button type="button" class="b-sec" id="bMasTarde">Lo adjuntaré más tarde</button>' +
        '</div>' +
        '<div class="hint" style="margin-top:6px">Solo PDF, JPG o PNG, de hasta 5 MB.</div>' +
      '</div></div>';
  }

  function enlazarSenal() {
    var bAdj = $('#bAdjuntar'), bMas = $('#bMasTarde'), msg = $('#sCompMsg');
    if (bAdj) bAdj.onclick = function () {  // 2.25.0: se ve antes de enviarlo; una vez enviado, no se cambia
      JUSTIFICANTE.elegir({ titulo: '¿Es este el comprobante de la fianza?', aviso: function (m) { toast(m, true); }, enviar: function (x) { return DB.adjuntarComprobante(TOKEN, x); },
        hecho: function (r) {
          INFO.senal = INFO.senal || {}; INFO.senal.comprobanteEl = r.comprobanteEl;
          msg.innerHTML = '<p class="senal-msg ok">✓ Comprobante recibido. La Casa lo comprobará y confirmará su reserva.</p>';
        } });
    };
    if (bMas) bMas.onclick = function () {
      msg.innerHTML = '<p class="senal-msg">De acuerdo. Puede volver a este mismo enlace cuando quiera para adjuntarlo. Si pasan 7 días sin recibirlo, la Casa se lo recordará.</p>' +
        '<div class="senal-btns"><button type="button" class="b-sec" id="bAdjuntar">Adjuntar comprobante</button></div>';
      enlazarSenal();
    };
  }

  // ---------------- 2.6.2 · Pago final de la liquidación ----------------
  function bloquePago() {
    var pg = INFO && INFO.pago;
    if (!pg) return '';
    var diasTxt = pg.dias ? 'En los ' + esc(pg.dias) + ' días siguientes a la salida' : 'Después de la salida';
    var datos =
      (pg.iban ? '<div class="pre-fila pre-copia"><span>Cuenta (IBAN)</span><span class="val-copia"><b class="iban">' + esc(pg.iban) + '</b>' + btnCopiar(pg.iban, true) + '</span></div>' : '') +
      (pg.concepto ? '<div class="pre-fila pre-copia"><span>Concepto</span><span class="val-copia"><b>' + esc(pg.concepto) + '</b>' + btnCopiar(pg.concepto, false) + '</span></div>' : '') +
      '<div class="pre-fila"><span>Plazo</span><b>' + diasTxt + '</b></div>';
    var est = pg.comprobanteEl
      ? '<p class="senal-msg ok">✓ Comprobante recibido. La Casa lo comprobará.</p>'
      : '<div class="senal-btns"><button type="button" class="b-pri" id="bAdjPago">Adjuntar el comprobante del pago</button></div>' +
        '<div class="hint" style="margin-top:6px">PDF, JPG o PNG (máximo 5 MB).</div>';
    return '<div class="card senal-box" id="boxPago"><div class="card-tit pri">Pago de la liquidación</div>' + datos +
      '<div class="senal-est" id="sPagoMsg">' + est + '</div></div>';
  }
  function enlazarPago() {
    var bAdj = $('#bAdjPago');
    if (bAdj) bAdj.onclick = function () {
      JUSTIFICANTE.elegir({ titulo: '¿Es este el comprobante del pago?', aviso: function (m) { toast(m, true); }, enviar: function (x) { return DB.adjuntarComprobantePago(TOKEN, x); },
        hecho: function (r) {
          INFO.pago = INFO.pago || {}; INFO.pago.comprobanteEl = r.comprobanteEl; INFO.pago.comprobanteTipo = r.comprobanteTipo;
          $('#sPagoMsg').innerHTML = '<p class="senal-msg ok">✓ Comprobante recibido. La Casa lo comprobará.</p>';
        } });
    };
  }
  function soloPago() {
    pie.hidden = true; pie.innerHTML = '';
    var pasoCab = document.querySelector('.fg-paso');
    if (pasoCab) pasoCab.textContent = 'Pago de la liquidación';
    vista.innerHTML = bloquePago();
    enlazarPago();
  }

  // ---------------- Firmar ----------------
  function pintar() {
    var p = INFO.prefill || {}, c = (INFO.documento || {}).consentimiento || {};
    var nomInicial = p.representante || p.responsable || '';
    var tieneDatosEnt = !!((p.cargo || '').trim() || (p.entidad || '').trim() || (p.cif || '').trim() || (p.domicilio || '').trim());
    var hayEntPrevia = tieneDatosEnt && !!((p.entidad || '').trim() || (p.cif || '').trim() || (p.domicilio || '').trim());
    vista.innerHTML =
      '<div><h2>Presupuesto y condiciones</h2><div class="hint">Revíselos. Después marque la casilla y firme con el dedo.</div></div>' +
      bloquePago() +
      presupuesto() +
      bloqueSenal(true) +
      '<div class="zona-firma">' +
        '<div class="zf-tit">✍ Rellene y firme aquí</div>' +
        '<details class="zf-paso" id="dDatos" open>'  /* 2.5.1: datos siempre a la vista */ +
          '<summary><span class="zf-sum-izq" id="sDatos"></span><span class="zf-sum-der">Revisar o corregir ›</span></summary>' +
          '<div class="zf-cuerpo">' +
            '<label class="f" for="fNom">Nombre y apellidos de quien firma * <span class="falta-av" id="avNom" hidden>Falta</span></label><input id="fNom" type="text" autocomplete="name" value="' + esc(nomInicial) + '">' +
            '<label class="f" for="fTel">Teléfono * <span class="falta-av" id="avTel" hidden>Falta</span></label><input id="fTel" type="tel" inputmode="tel" autocomplete="tel" value="' + esc(p.telefono) + '">' +
            '<label class="f" for="fMail">Correo electrónico * <span class="falta-av" id="avMail" hidden>Falta</span></label><input id="fMail" type="email" inputmode="email" autocomplete="email" value="' + esc(p.email) + '">' +
            '<label class="f f-ocre" for="fDni">DNI (recomendado)</label><input id="fDni" class="in-ocre" type="text" autocomplete="off" value="' + esc(p.dni) + '"><div class="ayuda-ocre">Recomendado para el documento</div>' +
            '<details class="ent-plegable" id="dEntidad"' + (tieneDatosEnt ? ' open' : '') + '>' +
              '<summary><span>¿Necesita el documento a nombre de una entidad?</span><span class="ent-flecha" aria-hidden="true">›</span></summary>' +
              '<div class="ent-cuerpo">' +
                '<label class="f" for="fCar">En calidad de / cargo (opcional)</label><input id="fCar" type="text" autocomplete="off" placeholder="Por ejemplo: presidente, responsable del grupo" value="' + esc(p.cargo) + '">' +
                '<label class="f" for="fEnt">Entidad (opcional)</label><input id="fEnt" type="text" autocomplete="organization" value="' + esc(p.entidad) + '">' +
                '<label class="f" for="fCif">CIF de la entidad (opcional)</label><input id="fCif" type="text" autocomplete="off" value="' + esc(p.cif) + '">' +
                '<label class="f" for="fDom">Domicilio social de la entidad (opcional)</label><input id="fDom" type="text" autocomplete="street-address" placeholder="Calle, número, código postal y localidad" value="' + esc(p.domicilio) + '">' +
              '</div>' +
            '</details>' +
          '</div>' +
        '</details>' +
        '<div class="zf-paso zf-obs">' +  // 2.8.0
          '<label class="f" for="fObs">Observaciones (opcional)</label>' +
          '<textarea id="fObs" maxlength="500" rows="3" placeholder="Por ejemplo: otros horarios de comidas, necesidades especiales…"></textarea>' +
        '</div>' +
        '<div class="zf-paso zf-casillas">' +
          '<div class="leer-av" id="avLeer">Antes de aceptar, lea las condiciones. <button type="button" class="b-pri" id="bLeer">Leer las condiciones</button></div>' +  // 2.26.0
          '<label class="chk" id="lAcepto"><input type="checkbox" id="kAcepto" disabled><span>② He leído y acepto el presupuesto y <a href="#doc" id="aCond">las condiciones</a> de la reserva. <b>(obligatorio)</b></span></label>' +
          (c.imagenes ? '<label class="chk chk-opc"><input type="checkbox" id="kImg"><span>' + esc(c.imagenes) + ' (opcional)</span></label>' : '') +
          (c.comunicaciones ? '<label class="chk chk-opc"><input type="checkbox" id="kCom"><span>' + esc(c.comunicaciones) + ' (opcional)</span></label>' : '') +
        '</div>' +
        '<details class="zf-paso" id="dFirma">' +
          '<summary><span class="zf-firma-sum" id="sFirma">③ ✍ Pulse aquí para firmar</span></summary>' +
          '<div class="zf-cuerpo">' +
            '<div class="zf-firma-bar"><span class="hint">Firme con el dedo dentro del recuadro.</span></div>' +
            '<canvas id="pad" class="pad" aria-label="Recuadro para firmar"></canvas>' +
            '<button type="button" class="b-sec b-borrar" id="bBorrar" disabled>Borrar la firma y repetirla</button>' +
          '</div>' +
        '</details>' +
      '</div>' +
      '<details class="card cond-plegable" id="doc" style="padding:0">' +
        '<summary><span>📄 Condiciones de la reserva (leer)</span><span>›</span></summary>' +
        '<div id="docIni"></div>' + htmlDoc(INFO.documento, { representante: nomInicial, dni: p.dni, cargo: p.cargo, domicilio: hayEntPrevia ? p.domicilio : '', cif_cliente: hayEntPrevia ? p.cif : '', entidad: (p.entidad || '').trim() || (INFO.reserva ? INFO.reserva.grupo : ''), entidadPropia: hayEntPrevia ? p.entidad : '' }, null, false, false, true) +
        '<div id="docFin" class="doc-fin">Fin de las condiciones</div><button type="button" class="b-pri doc-leido" id="bLeido" hidden>He leído las condiciones</button>' +
      '</details>';
    pie.hidden = false;
    pie.innerHTML = '<button type="button" class="b-pri" id="bFirmar">Aceptar y firmar</button>';
    ['fNom', 'fTel', 'fMail', 'fDni', 'fCar', 'fEnt', 'fDom', 'fCif'].forEach(function (id) { if ($('#' + id)) $('#' + id).oninput = actualizarHuecos; });
    if ($('#dEntidad')) $('#dEntidad').addEventListener('toggle', actualizarHuecos);
    function abrirCond(e) { if (e) { e.preventDefault(); e.stopPropagation(); } var d = $('#doc'); d.open = true; d.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    $('#aCond').onclick = abrirCond; $('#bLeer').onclick = abrirCond;
    // 2.26.0: no se acepta sin haber abierto las condiciones y llegado al final
    $('#doc').addEventListener('toggle', function () { if (this.open && !leidas) { $('#bLeido').hidden = false; vigilarFin(); } });
    $('#bLeido').onclick = function () { marcarLeidas(); $('#lAcepto').scrollIntoView({ behavior: 'smooth', block: 'center' }); };
    $('#lAcepto').addEventListener('click', function (e) { if (!leidas) { e.preventDefault(); toast('Primero lea las condiciones.', true); abrirCond(); } });
    $('#kAcepto').onchange = function () { if (this.checked && !$('#dFirma').open) $('#dFirma').open = true; };
    actualizarHuecos();
    if (ED) enlazarPresupuesto();
    enlazarPago();
    prepararPad();
    $('#bBorrar').onclick = function () { trazos = []; dibujar(); actualizarResumenFirma(); };
    if (leidas) marcarLeidas();
    $('#bFirmar').onclick = enviar;
  }
  function actualizarHuecos() {
    var nom = $('#fNom').value.trim(), tel = $('#fTel') ? $('#fTel').value.trim() : '', mail = $('#fMail') ? $('#fMail').value.trim() : '';
    var dni = $('#fDni').value.trim();
    var entAbierta = $('#dEntidad') ? $('#dEntidad').open : false;
    var car = entAbierta && $('#fCar') ? $('#fCar').value.trim() : '';
    var ent = entAbierta && $('#fEnt') ? $('#fEnt').value.trim() : '';
    var dom = entAbierta && $('#fDom') ? $('#fDom').value.trim() : '';
    var cif = entAbierta && $('#fCif') ? $('#fCif').value.trim() : '';
    var usarEnt = entAbierta && !!(ent || cif || dom);
    var v = { representante: nom, dni: dni, cargo: car, domicilio: dom, cif_cliente: cif, entidad: ent || (INFO.reserva ? INFO.reserva.grupo : '') };
    Array.prototype.forEach.call(document.querySelectorAll('.hueco'), function (h) { h.textContent = v[h.dataset.h] || '________'; });
    Array.prototype.forEach.call(document.querySelectorAll('.hueco-dni-frase'), function (h) { h.textContent = dni ? ', con DNI ' + dni : ''; });
    Array.prototype.forEach.call(document.querySelectorAll('.frase-con-ent'), function (h) { h.hidden = !usarEnt; });
    Array.prototype.forEach.call(document.querySelectorAll('.frase-sin-ent'), function (h) { h.hidden = usarEnt; });
    if ($('#avNom')) $('#avNom').hidden = nom.length >= 2;
    if ($('#avTel')) $('#avTel').hidden = !!tel;
    if ($('#avMail')) $('#avMail').hidden = !!mail;
    var s = $('#sDatos');
    if (s) {
      var ok = nom.length >= 2;
      var sub = (usarEnt && dom) || tel || mail || '';
      s.textContent = ok ? '① ' + nom + (sub ? ' · ' + sub : '') : '① Sus datos · Falta completar';
      s.className = 'zf-sum-izq' + (ok ? '' : ' falta');
    }
  }
  var leidas = false;
  function marcarLeidas() {
    leidas = true;
    $('#kAcepto').disabled = false; $('#avLeer').hidden = true; $('#bLeido').hidden = true;
  }
  function vigilarFin() {  // cuenta como leído al ver el final del texto
    var fin = $('#docFin');
    if (!('IntersectionObserver' in window)) return;
    var io = new IntersectionObserver(function (es) { if (es[0].isIntersecting) { io.disconnect(); marcarLeidas(); } });
    io.observe(fin);
  }
  function hayFirma() { return trazos.reduce(function (n, t) { return n + t.length; }, 0) >= 8; }
  function actualizarResumenFirma() {
    var s = $('#sFirma'); if (!s) return;
    var ok = hayFirma();
    s.textContent = ok ? '③ ✓ Firmado' : '③ ✍ Pulse aquí para firmar';
    var bb = $('#bBorrar'); if (bb) bb.disabled = !trazos.length;
    s.className = 'zf-firma-sum' + (ok ? ' ok' : '');
  }

  // Recuadro de firma: guarda los trazos en coordenadas de 600 × 200 y los pinta.
  var pad, ctx;
  function prepararPad() {
    pad = $('#pad'); ctx = pad.getContext('2d');
    function medir() {
      var r = pad.getBoundingClientRect(), k = window.devicePixelRatio || 1;
      if (!r.width || !r.height) return;
      pad.width = r.width * k; pad.height = r.height * k; dibujar();
    }
    medir(); window.addEventListener('resize', medir);
    $('#dFirma').addEventListener('toggle', function () { if (this.open) medir(); });
    var actual = null;
    function limitar(v, max) { return Math.max(0, Math.min(max, Math.round(v))); }
    function punto(e) { var r = pad.getBoundingClientRect(); return [limitar((e.clientX - r.left) / r.width * 600, 600), limitar((e.clientY - r.top) / r.height * 200, 200)]; }
    pad.addEventListener('pointerdown', function (e) { e.preventDefault(); pad.setPointerCapture(e.pointerId); actual = [punto(e)]; trazos.push(actual); dibujar(); actualizarResumenFirma(); });
    pad.addEventListener('pointermove', function (e) { if (!actual) return; e.preventDefault(); var p = punto(e), u = actual[actual.length - 1]; if (Math.abs(p[0] - u[0]) + Math.abs(p[1] - u[1]) >= 2) { actual.push(p); dibujar(); actualizarResumenFirma(); } });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (ev) { pad.addEventListener(ev, function () { actual = null; actualizarResumenFirma(); }); });
  }
  function dibujar() {
    if (!ctx || !pad.width) return;
    var k = pad.width / 600;
    ctx.clearRect(0, 0, pad.width, pad.height);
    ctx.lineWidth = 3 * k; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#123';
    trazos.forEach(function (t) {
      ctx.beginPath(); ctx.moveTo(t[0][0] * k, t[0][1] * k);
      if (t.length === 1) ctx.lineTo(t[0][0] * k + 0.5, t[0][1] * k + 0.5);
      t.forEach(function (p, i) { if (i) ctx.lineTo(p[0] * k, p[1] * k); });
      ctx.stroke();
    });
  }
  function rutaFirma() {
    function textoRuta(lista) {
      return lista.map(function (t) {
        var pts = t.length === 1 ? [t[0], [t[0][0] < 600 ? t[0][0] + 1 : 599, t[0][1] < 200 ? t[0][1] + 1 : 199]] : t;
        return pts.map(function (p, i) { return (i ? 'L' : 'M') + p[0] + ' ' + p[1]; }).join(' ');
      }).join(' ');
    }
    var lista = trazos, s = textoRuta(lista);
    while (s.length > 36000 && lista.some(function (t) { return t.length > 2; })) {
      lista = lista.map(function (t) {
        return t.length <= 2 ? t : t.filter(function (p, i) { return i === 0 || i === t.length - 1 || i % 2 === 0; });
      });
      s = textoRuta(lista);
    }
    return s;
  }

  function enviar() {
    var nom = $('#fNom').value.trim(), dni = $('#fDni').value.trim();
    var entAbierta = $('#dEntidad') ? $('#dEntidad').open : false;
    var car = entAbierta && $('#fCar') ? $('#fCar').value.trim() : '';
    var dom = entAbierta && $('#fDom') ? $('#fDom').value.trim() : '';
    var cif = entAbierta && $('#fCif') ? $('#fCif').value.trim() : '';
    var ent = entAbierta && $('#fEnt') ? $('#fEnt').value.trim() : '';
    var tel = $('#fTel') ? $('#fTel').value.trim() : '', mail = $('#fMail') ? $('#fMail').value.trim() : '';
    if (nom.length < 2) { $('#dDatos').open = true; $('#fNom').focus(); return toast('Escriba su nombre para firmar.', true); }
    if (!leidas) { $('#doc').open = true; $('#doc').scrollIntoView({ behavior: 'smooth', block: 'start' }); return toast('Primero lea las condiciones.', true); }
    if (!$('#kAcepto').checked) return toast('Marque la casilla obligatoria para poder firmar.', true);
    if (!hayFirma()) { $('#dFirma').open = true; $('#dFirma').scrollIntoView({ behavior: 'smooth', block: 'center' }); return toast('Firme con el dedo dentro del recuadro.', true); }
    var firma = rutaFirma(), img = !!($('#kImg') && $('#kImg').checked), com = !!($('#kCom') && $('#kCom').checked);
    if (firma.length < 20 || firma.length > 40000 || !/^[ML0-9 .]+$/.test(firma)) { $('#dFirma').open = true; $('#dFirma').scrollIntoView({ behavior: 'smooth', block: 'center' }); return toast('Dibuje su firma en el recuadro.', true); }
    var b = $('#bFirmar'); b.disabled = true; b.textContent = 'Firmando…';
    var obs = $('#fObs') ? $('#fObs').value.trim().slice(0, 500) : '';  // 2.8.0
    var datos = { nombre: nom, telefono: tel, email: mail, entidad: ent, dni: dni, cargo: car, domicilio: dom, cif: cif, acepto: true, imagenes: img, comunicaciones: com, firma: firma, observaciones: obs };
    var R = resumenActual();
    datos.huella = INFO.huella || ''; datos.importeVisto = R && totalPax(R.personas) ? R.total : 0;  // 2.10.0: se firma exactamente lo que hay en pantalla
    if (ED && ED.tocado) { datos.pax = ED.pax; datos.quitadas = Object.keys(ED.quitadas); }
    DB.enviarFirma(TOKEN, datos).then(function (r) {
      INFO.aceptado = r.aceptado || null; INFO.hasta = r.hasta || '';  // 2.10.0
      INFO.resumen = (r.documento && r.documento.presupuesto) || R; ED = null;  // 2.5.3: queda el presupuesto aceptado
      INFO.documento.presupuesto = totalPax(R && R.personas) ? R : null;
      INFO.documento.observaciones = obs; INFO.documento.horarios = INFO.horarios;  // 2.8.0
      INFO.firmado = { firmadoEl: r.recibido || r.firmadoEl, nombre: nom, dni: dni, cargo: car, domicilio: dom, cif: cif, entidad: ent, imagenes: img, comunicaciones: com, firma: firma,
        documento: r.documento || INFO.documento };
      archivarCopiaFirmada();  // 2.6.3: empieza en cuanto el puente confirma la firma, antes de pintar fin()
      fin();
    }).catch(function (e) {
      if (e.codigo === 'CAMBIADO') return recargarCambiado();  // 2.10.0
      b.disabled = false; b.textContent = 'Aceptar y firmar';
      toast(e.message || 'No se pudo firmar. Inténtelo de nuevo.', true);
    });
  }

  /** 2.10.0: el presupuesto o las condiciones cambiaron mientras el grupo leía: se enseña lo nuevo, sin perder sus datos, y vuelve a firmar. */
  function recargarCambiado() {
    var CAMPOS = ['fNom', 'fTel', 'fMail', 'fDni', 'fCar', 'fEnt', 'fCif', 'fDom', 'fObs'], v = {};
    CAMPOS.forEach(function (id) { if ($('#' + id)) v[id] = $('#' + id).value; });
    var entAbierta = $('#dEntidad') && $('#dEntidad').open;
    DB.leerFirma(TOKEN).then(function (d) {
      if (!d.abierto || d.firmado) return location.reload();
      INFO = d; trazos = [];
      ED = d.editable ? { pax: Object.assign({ adultos: 0, ninos: 0, bebes: 0 }, d.editable.pax), quitadas: {} } : null;
      if (ED) (d.editable.quitadas || []).forEach(function (k) { ED.quitadas[k] = true; });
      pintar();
      CAMPOS.forEach(function (id) { if ($('#' + id) && v[id] != null) $('#' + id).value = v[id]; });
      if (entAbierta) $('#dEntidad').open = true;
      actualizarHuecos(); window.scrollTo(0, 0);
      var m = document.createElement('div'); m.className = 'fg-modal';
      m.innerHTML = '<div class="fg-modal-caja"><p><b>El presupuesto o las condiciones han cambiado mientras los leía.</b></p><p>Todavía no se ha firmado nada. Ya tiene en pantalla la versión nueva: revísela y, si está de acuerdo, vuelva a firmar.</p><button type="button" class="b-pri">Revisar la versión nueva</button></div>';
      document.body.appendChild(m); m.querySelector('button').onclick = function () { m.remove(); };
    }).catch(function () { location.reload(); });
  }

  // ---------------- Después de firmar ----------------
  /** 2.10.0: botones para guardar los dos documentos y hasta cuándo están disponibles. */
  function botonesDocs() {
    return '<p class="hint">Sus documentos, tal como se firmaron. Puede guardarlos en PDF' + (INFO.hasta ? ' desde este mismo enlace hasta el ' + esc(legible(INFO.hasta)) : '') + '.</p>' +
      '<button type="button" class="b-sec b-fin" id="bCopia">Condiciones firmadas (PDF)</button>' +
      (INFO.aceptado ? '<button type="button" class="b-sec b-fin" id="bAcep">Presupuesto aceptado (PDF)</button>' : '');
  }
  function enlazarDocs() {
    [['#bCopia', 'condiciones', 'Condiciones'], ['#bAcep', 'aceptado', 'Presupuesto aceptado']].forEach(function (x) {
      var b = $(x[0]); if (!b) return;
      b.onclick = function () {
        var t = b.textContent; b.disabled = true; b.textContent = 'Preparando el PDF…';
        pdfDe(x[1]).then(function (p) { DOCS.bajar(p, x[2] + ' · ' + ((INFO.reserva && INFO.reserva.grupo) || '')); })
          .catch(function (e) { toast(e.message || 'No se pudo preparar el PDF.', true); }).then(function () { b.disabled = false; b.textContent = t; });
      };
    });
  }
  function copia() {
    var f = INFO.firmado;
    return htmlDoc(f.documento || INFO.documento, { representante: f.nombre, dni: f.dni, cargo: f.cargo, domicilio: f.domicilio, cif_cliente: f.cif, entidad: f.entidad || (INFO.reserva && INFO.reserva.grupo) || '', entidadPropia: f.entidad, firmadoEl: f.firmadoEl, ref: INFO.aceptado && INFO.aceptado.ref }, f.firma, f.imagenes, f.comunicaciones);
  }
  function fin() {
    pie.hidden = true; pie.innerHTML = '';
    document.body.classList.add('fg-final');
    $('#fgToast').hidden = true;
    vista.innerHTML = '<div class="fin"><div class="ic" aria-hidden="true">✓</div><h2>¡Gracias! Condiciones aceptadas</h2>' +
      '<p class="hint">La Casa ha recibido su firma.</p></div>' +
      bloquePago() +
      bloqueSenal(false) +
      presupuesto() +
      '<div class="fin" style="padding-top:10px">' +
      botonesDocs() +
      '<button type="button" class="b-pri b-fin" id="bTerminar">Terminar</button></div>';
    window.scrollTo(0, 0);
    enlazarPago();
    enlazarSenal();
    enlazarDocs();
    $('#bTerminar').onclick = function () { $('#fgGrupo').textContent = ''; vista.innerHTML = '<div class="fin adios"><h2>Gracias, le esperamos pronto.</h2></div>'; };
  }
  function yaFirmado() {
    var f = INFO.firmado;
    document.body.classList.add('fg-final');
    vista.innerHTML =
      bloquePago() +
      bloqueSenal(false) +
      presupuesto() +
      '<div class="card fin"><div class="ic" aria-hidden="true">✓</div><h2>Condiciones aceptadas</h2>' +
      '<p class="hint">Aceptadas y firmadas por ' + esc(f.nombre) + ' el ' + esc(marca(f.firmadoEl)) + '.</p>' +
      botonesDocs() + '</div>';
    enlazarPago();
    enlazarSenal();
    enlazarDocs();
  }
})();
