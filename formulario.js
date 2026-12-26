/* Formulario del grupo · Casa María Madre
   Página pública: se abre con el enlace propio de cada reserva (formulario.html#<enlace>).
   No usa ninguna clave de gestor: los datos van y vienen solo con ese enlace, a través de database.js. */
(function () {
  'use strict';
  var TOKEN = decodeURIComponent((location.hash || '').replace(/^#/, ''));
  var $ = function (s) { return document.querySelector(s); };
  var $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };
  var vista = $('#fgVista'), pie = $('#fgPie');
  // 2.5.3: las horas vienen de Administración › Horarios de las comidas
  function hora(sv, def) { var v = aj('hora.' + sv.toLowerCase()).trim(); if (/^\d:\d{2}$/.test(v)) v = '0' + v; return /^\d{2}:\d{2}$/.test(v) ? v : def; }
  function comidas() { return [['Desayuno', hora('Desayuno', '09:00')], ['Comida', hora('Comida', '14:00')], ['Cena', hora('Cena', '21:00')]]; }
  var DSEM = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
  var PLANO_SUP = [11, 12, 'ESCALERAS', 13, 14, 15, 16, 17, 18, 19, 20, 21, 22];
  var PLANO_INF = [10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 'ESC. / ASC.', 25, 24, 23];
  var INFO = null, F = null, paso = 1, habSel = null;

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function aFecha(t) { var p = t.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function suma(t, n) { var d = aFecha(t); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function legible(t) { var p = t.split('-'); return p[2] + '/' + p[1] + '/' + p[0]; }
  function corto(t) { var d = aFecha(t); return DSEM[d.getDay()] + ' ' + d.getDate(); }
  function toast(m, error) { var t = $('#fgToast'); t.textContent = m; t.className = 'fg-toast' + (error ? ' error' : ''); t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(function () { t.hidden = true; }, 3500); }
  function num(v) { return Math.max(0, Math.min(999, Math.floor(+v || 0))); }
  function aj(k) { return (INFO && INFO.ajustes && INFO.ajustes[k] != null) ? String(INFO.ajustes[k]) : ''; }
  function precio(k) { var v = aj(k).replace(',', '.'); return v === '' || isNaN(+v) ? null : +v; }

  // ---------------- Carga ----------------
  if (!TOKEN) return mensaje('Falta el enlace', 'Abrid el formulario desde el enlace que os envió la Casa.');
  DB.leerFormulario(TOKEN).then(function (d) {
    INFO = d;
    if (!d.abierto) return mensaje('Formulario no disponible', d.motivo || 'Para cualquier cambio, contactad con la Casa.');
    var r = d.reserva;
    if (!r) return mensaje('Enlace no válido', 'Pedid a la Casa un enlace nuevo.');
    $('#fgGrupo').textContent = r.grupo + ' · ' + legible(r.entrada) + ' a ' + legible(r.salida);
    preparar();
    if (INFO.firmado) F.grupo = {};  // 2.22.0: valen los de las condiciones firmadas
    if (INFO.enviado) pintar(); else DOCS.tresPasos(2, ['Decirnos a qué hora llegáis y os vais', 'Cuántos sois y si hay alergias'].concat(aloj() ? ['Cómo os repartís en las habitaciones'] : []), function () { if (guiaVista()) pintar(); else verGuia(function () { recordarGuia(); pintar(); }); });  // 2.22.0 · 2.29.0: los tres pasos, siempre hasta enviarlo
  }).catch(function (e) {
    mensaje(e.codigo === 'ENLACE' ? 'Enlace no válido' : 'No se pudo abrir', e.message || 'Intentadlo de nuevo más tarde.');
  });

  // ---------------- 2.22.0 · Infografía «Estamos preparando la Casa para vosotros»: antes del formulario y solo la primera vez ----------------
  // Se recuerda en el dispositivo, sin guardar el enlace. Con el formulario ya enviado no sale.
  var CLAVE_GUIA = 'mmp:guiaFormVista', guiaYa = false;
  function guiaVista() { try { return guiaYa || !!localStorage.getItem(CLAVE_GUIA); } catch (e) { return guiaYa; } }
  function recordarGuia() { guiaYa = true; try { localStorage.setItem(CLAVE_GUIA, '1'); } catch (e) {} }
  function verGuia(seguir) {
    var d = document.createElement('div');
    d.className = 'guia prep'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-labelledby', 'prepTit');
    d.innerHTML = '<div class="guia-img"><div class="prep-cab"><div class="fg-marca"><img src="icons/icon-192.png" alt=""><span>Casa de Espiritualidad<br><b>María Madre</b></span></div>' +
      '<h1 id="prepTit">Estamos preparando la Casa para vosotros</h1><img class="prep-casa" src="img/casa.svg" width="212" height="124" alt=""></div>' +
      '<div class="prep-filas"><div class="prep-fila prep-tit"><span>Si nos decís…</span><i></i><span>preparamos…</span></div>' +
      [['las horas', 'la bienvenida'], ['cuántos sois', 'la mesa'], ['las alergias', 'los menús']].concat(aloj() ? [['cómo dormís', 'las camas']] : []).map(function (x) {
        return '<div class="prep-fila"><b>' + x[0] + '</b><i aria-hidden="true"><svg width="30" height="20" viewBox="0 0 30 20" fill="none" stroke="#A48D82" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M6 10 H24 M18 4 L24 10 L18 16"/></svg></i><b class="ok">' + x[1] + '</b></div>';
      }).join('') + '<p>Podéis corregirlo hasta el día de entrada.</p></div></div>' +
      '<div class="guia-pie"><button type="button" class="b-pri">Contádnoslo</button></div>';
    var b = d.querySelector('button');
    b.onclick = function () { d.remove(); document.body.classList.remove('con-guia'); seguir(); };
    document.body.classList.add('con-guia'); document.body.appendChild(d);
    b.focus({ preventScroll: true });
  }

  function mensaje(tit, txt) {
    $('#fgBarra').hidden = true; pie.hidden = true; $('#fgPaso').textContent = '';
    vista.innerHTML = '<div class="card fin"><h2>' + esc(tit) + '</h2><p class="hint">' + esc(txt) + '</p>' +
      (aj('casa.telefono') ? '<p class="hint">Teléfono de la Casa: <a href="tel:' + esc(aj('casa.telefono').replace(/\s/g, '')) + '">' + esc(aj('casa.telefono')) + '</a></p>' : '') + '</div>';
  }

  // ---------------- Estado del formulario ----------------
  function dias() { var r = INFO.reserva, out = [], t = r.entrada; while (t <= r.salida) { out.push(t); t = suma(t, 1); } return out; }
  function aloj() { return INFO.reserva.tipo === 'Alojamiento'; }
  /** Servicios que caen dentro del horario de la estancia: { 'fecha|servicio': true } */
  function serviciosPosibles() {
    var r = INFO.reserva, ds = dias(), out = {}, he = (F && F.horas && F.horas.entrada) || r.horaEntrada || '18:00', hs = (F && F.horas && F.horas.salida) || r.horaSalida || '16:00';  // 2.7.0
    ds.forEach(function (t, i) {
      comidas().forEach(function (c) { if ((t > r.entrada || c[1] >= he) && (t < r.salida || c[1] <= hs)) out[t + '|' + c[0]] = true; });
      if (aloj() && i < ds.length - 1) out[t + '|Noche'] = true;
    });
    return out;
  }
  function preparar() {
    var r = INFO.reserva, e = INFO.enviado, g = r.grupoDatos || {};
    if (e) { F = JSON.parse(JSON.stringify(e)); (F.alergias || []).forEach(function (x) { if (!x.nombre && x.persona && !/^[A-Z]{1,2}$/.test(x.persona)) x.nombre = x.persona; });  /* 2.26.0 */ prepararHoras(e); F.servMap = {}; (e.servicios || []).forEach(function (x) { F.servMap[x.fecha + '|' + x.servicio] = x.total; }); F.salaSet = {}; (e.salas || []).forEach(function (x) { F.salaSet[x.fecha + '|' + x.sala] = true; }); F.hayAlergias = (e.alergias || []).length > 0; F.alergias = F.alergias || [];
      F.contacto = Object.assign({ responsable: r.responsable || '', telefono: r.telefono || '', email: r.email || '' }, F.contacto || {});
      F.habitaciones = { observaciones: (F.habitaciones && F.habitaciones.observaciones) || '', eleccion: [] };
      F.consentimientos = F.consentimientos || { datos: false, imagenes: false, autorizacion: false };
      iniciarEleccion(e);
      usarGuardado();  // 2.5.4: si ya se aplicó, manda lo guardado después (comidas quitadas, cambios del gestor)
      return; }
    F = {
      contacto: { responsable: r.responsable || '', telefono: r.telefono || '', email: r.email || '' },
      grupo: { entidad: g.entidad || '', cif: g.cif || '', direccion: g.direccion || '', representante: g.representante || '', dni: g.dni || '', cargo: g.cargo || '' },
      personas: { adultos: r.personas || 0, ninos: 0, bebes: 0 },
      servMap: {}, salaSet: {},
      habitaciones: { observaciones: '', eleccion: [] },
      eleccionMap: {},
      hayAlergias: null, alergias: [],
      consentimientos: { datos: false, imagenes: false, autorizacion: false }
    };
    prepararHoras(null);
    iniciarEleccion(null);
    (r.servicios || []).forEach(function (x) { if (INFO.salas.indexOf(x.servicio) >= 0) F.salaSet[x.fecha + '|' + x.servicio] = true; });
    if (!usarGuardado()) rellenarServicios();
  }
  /** 2.7.0: hora de llegada y de salida. Salen las de la reserva (o las que ya envió el grupo); hay que confirmarlas o cambiarlas. */
  function prepararHoras(e) {
    var r = INFO.reserva, h = e && e.horas;
    F.horas = { entrada: (h && h.entrada) || r.horaEntrada || '18:00', salida: (h && h.salida) || r.horaSalida || '16:00' };
    F.horasOk = !!(h && h.entrada && h.salida);
  }
  function horaOk(v) { return /^([01]\d|2[0-3]):[0-5]\d$/.test(String(v || '')); }
  function horasValidas() {
    var r = INFO.reserva, h = F.horas;
    return horaOk(h.entrada) && horaOk(h.salida) && (r.salida + 'T' + h.salida) > (r.entrada + 'T' + h.entrada);
  }
  /** 2.22.0: solo si falta algo; ya no sale al entrar en el paso. */
  function avisoHoras(extra) {
    var m = document.createElement('div'); m.className = 'fg-modal';
    m.innerHTML = '<div class="fg-modal-caja"><p><b>Hora de llegada y de salida</b></p><p>Es <b>totalmente necesario</b> indicar la hora de llegada y la de salida, porque <b>determinan las comidas</b> que se preparan.</p>' +
      '<p>' + esc(extra) + '</p>' + '<button type="button" class="b-pri">Entendido</button></div>';
    document.body.appendChild(m);
    m.querySelector('button').onclick = function () { m.remove(); var x = $('#hLleg'); if (x) x.focus(); };
  }
  /**
   * 2.40.0: horarios de las comidas. Sale al confirmar (o cambiar) las horas, una vez cada vez que se abre el formulario, y hay que elegir.
   * Con «Necesitamos otro horario», al final no se puede enviar con «Observaciones» en blanco. seguir: qué hacer después de elegir.
   */
  var avisadoHor = false;
  function avisoHorarios(seguir) {
    if (avisadoHor) return;
    avisadoHor = true;
    var m = document.createElement('div'); m.className = 'fg-modal';
    m.innerHTML = '<div class="fg-modal-caja" role="dialog" aria-modal="true" aria-labelledby="horTit"><p id="horTit"><b>Horarios de las comidas</b></p><p>' + comidas().map(function (c) { return '<span style="white-space:nowrap">' + c[0] + ' <b>' + esc(c[1].replace(/^0/, '')) + '</b></span>'; }).join(' · ') + '</p>' +
      '<p>Si necesitáis otro horario algún día, <b>tenéis que avisarnos</b>: escribidlo en «Observaciones», al final del formulario.</p>' +
      '<button type="button" class="b-pri" data-h="No">Nos van bien</button><button type="button" class="b-sec-modal" data-h="Sí">Necesitamos otro horario</button></div>';
    document.body.appendChild(m);
    m.querySelector('.b-pri').focus();
    m.onclick = function (e) { var b = e.target.closest('[data-h]'); if (!b) return; F.horarioEspecial = b.dataset.h; m.remove(); if (seguir) seguir(); };
  }
  var avisadoHab = false;
  function avisoSinHab(n) {
    var m = document.createElement('div'); m.className = 'fg-modal';
    m.innerHTML = '<div class="fg-modal-caja"><p><b>' + (n === 1 ? 'Queda 1 persona' : 'Quedan ' + n + ' personas') + ' sin habitación</b></p><p>Si seguís así, la Casa ' + (n === 1 ? 'la colocará' : 'las colocará') + '.</p>' +
      '<button type="button" class="b-pri" data-s="1">Seguir: que las coloque la Casa</button><button type="button" class="b-sec" data-s="0" style="margin-top:8px;width:100%">Colocarlas yo</button></div>';
    document.body.appendChild(m);
    m.onclick = function (e) { var b = e.target.closest('[data-s]'); if (!b) return; m.remove(); if (b.dataset.s === '1') { avisadoHab = true; $('#bSig').click(); avisadoHab = false; } };
  }
  /** 2.7.0: pasos que se ven (sin alojamiento no hay paso de habitaciones). */
  function pasosVisibles() { return aloj() ? [1, 2, 3, 4] : [1, 2, 4]; }

  function tienePlano() { return !!(aloj() && INFO && INFO.plano && Array.isArray(INFO.plano.habitaciones) && INFO.plano.habitaciones.length); }
  function habPlano(n) {
    if (!tienePlano()) return null;
    for (var i = 0; i < INFO.plano.habitaciones.length; i++) if (INFO.plano.habitaciones[i].numero === n) return INFO.plano.habitaciones[i];
    return null;
  }
  function iniciarEleccion(enviado) {
    F.eleccionMap = {};
    if (!tienePlano()) { F.habitaciones.eleccion = []; return; }
    var base = (enviado && enviado.habitaciones && Array.isArray(enviado.habitaciones.eleccion) && enviado.habitaciones.eleccion.length)
      ? enviado.habitaciones.eleccion
      : ((INFO.plano.asignadas && INFO.plano.asignadas.length) ? INFO.plano.asignadas : []);
    base.forEach(function (a) {
      var n = Math.floor(Number(a && a.habitacion) || 0), p = Math.floor(Number(a && a.personas) || 0), hp = habPlano(n);
      if (hp && !hp.cerrada && !hp.ocupada && p >= 1) F.eleccionMap[n] = Math.min(hp.capacidad, p);
    });
    F.habitaciones.eleccion = listaEleccion();
  }
  function listaEleccion() {
    if (!tienePlano() || !F || !F.eleccionMap) return [];
    return Object.keys(F.eleccionMap).map(Number).filter(function (n) {
      var hp = habPlano(n);
      return hp && !hp.cerrada && !hp.ocupada && F.eleccionMap[n] >= 1;
    }).sort(function (a, b) { return a - b; }).map(function (n) { return { habitacion: n, personas: F.eleccionMap[n] }; });
  }
  /** 2.5.4: manda lo último que se actualizó. Si la reserva ya tiene comidas guardadas (y no hay un formulario enviado
      sin aplicar), la tabla sale con ellas: una comida quitada sale a 0 y no se vuelve a llenar. */
  function usarGuardado() {
    var sv = (INFO.reserva.servicios || []).filter(function (x) { return ['Desayuno', 'Comida', 'Cena', 'Noche'].indexOf(x.servicio) >= 0; });
    if (!sv.length || (INFO.enviado && INFO.estado !== 'Aplicado')) return false;
    var p = { adultos: 0, ninos: 0, bebes: 0 };
    sv.forEach(function (x) { p.adultos = Math.max(p.adultos, x.adultos || 0); p.ninos = Math.max(p.ninos, x.ninos || 0); p.bebes = Math.max(p.bebes, x.bebes || 0); });
    F.personas = p; F.servMap = {};
    Object.keys(serviciosPosibles()).forEach(function (k) { F.servMap[k] = 0; });
    sv.forEach(function (x) { F.servMap[x.fecha + '|' + x.servicio] = (x.adultos || 0) + (x.ninos || 0) + (x.bebes || 0); });
    return true;
  }
  /** Todos los que comen y duermen (también los de 0 a 4, que son gratis). */
  function totalPersonas() { return F.personas.adultos + F.personas.ninos + F.personas.bebes; }
  /** Los que necesitan cama (los de 0 a 4 no cuentan para el reparto de habitaciones). */
  function personasCama() { return F.personas.adultos + F.personas.ninos; }
  var AVISO_BEBES = 'Si tenéis alguna necesidad para los bebés, consultadnos.';
  function rellenarServicios(anterior) {
    var pos = serviciosPosibles(), tot = totalPersonas();
    Object.keys(pos).forEach(function (k) { if (anterior == null || F.servMap[k] == null || F.servMap[k] === anterior) F.servMap[k] = tot; });
  }

  // ---------------- Pintar ----------------
  function stepper(id, valor, titulo, ayuda) {
    return '<div class="paso-fila"><div><div class="t">' + titulo + '</div>' + (ayuda ? '<div class="hint">' + ayuda + '</div>' : '') + '</div>' +
      '<div class="stp"><button type="button" data-st="' + id + '" data-d="-1" aria-label="Quitar uno: ' + esc(titulo) + '">−</button><output id="o_' + id + '">' + valor + '</output>' +
      '<button type="button" data-st="' + id + '" data-d="1" aria-label="Añadir uno: ' + esc(titulo) + '">+</button></div></div>';
  }
  function campo(id, etiqueta, valor, tipo, ro, ob) {
    var v = String(valor == null ? '' : valor).trim();
    return '<label class="f" for="' + id + '">' + etiqueta + (ob ? ' * <span class="falta-av" id="av_' + id + '"' + (v ? ' hidden' : '') + '>Falta</span>' : '') + '</label>' +
      '<input id="' + id + '" type="' + (tipo || 'text') + '" value="' + esc(valor) + '"' + (ro ? ' readonly' : ' autocomplete="off"') + '>';
  }
  function eur(n) { n = Math.round((Number(n) || 0) * 100) / 100; return n.toLocaleString('es-ES', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2, useGrouping: 'always' }) + ' €'; }
  function avisoSenal() {
    var s = INFO.senal;
    if (!s || s.pagada || s.comprobante) return '';
    var r = INFO.reserva || {};
    var concepto = 'Fianza – ' + (r.grupo || '') + ' – ' + (r.entrada ? legible(r.entrada) : '');
    return '<div class="card senal-aviso"><div class="card-tit pri">Fianza pendiente</div>' +
      '<div class="hint" style="margin-bottom:6px">Para que la Casa pueda confirmar la reserva, recordad abonar la fianza' + (s.enlaceFirma ? ' y adjuntar el comprobante' : '') + ':</div>' +
      (s.importe ? '<div class="pre-fila"><span>Importe</span><b>' + eur(s.importe) + '</b></div>' : '') +
      (s.iban ? '<div class="pre-fila"><span>Cuenta (IBAN)</span><b class="iban">' + esc(s.iban) + '</b></div>' : '') +
      '<div class="pre-fila"><span>Concepto</span><b>' + esc(concepto) + '</b></div>' +
      (s.enlaceFirma ? '<div style="margin-top:8px"><a class="b-enl-firma" href="' + esc(s.enlaceFirma) + '">Ir a la página de presupuesto y condiciones para adjuntar el comprobante ›</a></div>' : '') +
      '</div>';
  }

  function pintar() {
    var pv = pasosVisibles(), iv = pv.indexOf(paso);  // 2.7.0
    $('#fgPaso').textContent = 'Paso ' + (iv + 1) + ' de ' + pv.length;
    $('#fgBarra').hidden = false;
    $$('#fgBarra span').forEach(function (s, i) { s.hidden = i >= pv.length; s.classList.toggle('on', i <= iv); });
    vista.innerHTML = [null, paso1, paso2, paso3, paso4][paso]();
    pie.hidden = false;
    pie.innerHTML = (paso > 1 ? '<button type="button" class="b-sec" id="bAtras">Atrás</button>' : '') +
      '<button type="button" class="b-pri" id="bSig">' + (paso < 4 ? 'Siguiente' : 'Enviar a la Casa') + '</button>';
    if ($('#bAtras')) $('#bAtras').onclick = function () { leer(); paso = pv[Math.max(0, iv - 1)]; pintar(); window.scrollTo(0, 0); };
    $('#bSig').onclick = function () {
      leer();
      if (paso === 2) {  // 2.7.0: horas obligatorias y confirmadas
        if (!horasValidas()) return avisoHoras('La hora de salida debe ser posterior a la de llegada.');
        if (!F.horasOk) return avisoHoras('Marcad «Confirmamos la hora de llegada y la de salida» o cambiadlas.');
        var sinNom = F.hayAlergias ? F.alergias.filter(function (a) { return (a.alergenos.length || a.otras) && !a.nombre; }).length : 0;  // 2.26.0
        if (sinNom) { var x = $('[data-anom]:placeholder-shown'); if (x) x.focus(); return toast('Poned el nombre de cada persona con alergias.', true); }
        if (!F.horarioEspecial && !avisadoHor) return avisoHorarios(function () { $('#bSig').click(); });  // 2.40.0: formularios de antes, con las horas ya confirmadas
      }
      if (paso === 3 && tienePlano() && !avisadoHab) {  // 2.26.0: se puede seguir, pero sabiendo que coloca la Casa
        var col = listaEleccion().reduce(function (s, a) { return s + a.personas; }, 0), tc = personasCama();
        if (col > 0 && col < tc) return avisoSinHab(tc - col);
      }
      if (paso === 4 && F.horarioEspecial === 'Sí' && !F.habitaciones.observaciones) {  // 2.40.0
        var ob = $('#hObs'); if (ob) { ob.scrollIntoView({ block: 'center' }); ob.focus(); }
        return toast('Escribid en «Observaciones» el día y la hora que necesitáis.', true);
      }
      if (paso < 4) { paso = pv[iv + 1]; pintar(); window.scrollTo(0, 0); } else enviar();
    };
    enlazar();
  }

  function paso1() {
    var r = INFO.reserva, g = F.grupo, c = F.contacto;
    var hayEnt = !!((g.entidad || '').trim() || (g.cif || '').trim() || (g.direccion || '').trim() || (g.cargo || '').trim());
    return avisoSenal() + avisoCopia() +
      '<div><h2>Datos del grupo</h2><div class="hint">Los datos en gris ya los tiene la Casa. Revisad y completad el resto.</div></div>' +
      '<div class="card">' + campo('cGrupo', 'Grupo', r.grupo, 'text', true) +
      campo('cResp', 'Responsable', c.responsable != null ? c.responsable : (r.responsable || ''), 'text', false, true) +
      campo('cTel', 'Teléfono', c.telefono, 'tel', false, true) +
      campo('cEmail', 'Correo electrónico', c.email, 'email', false, true) + '</div>' + (INFO.firmado ? '' :  // 2.22.0: firmadas las condiciones, no se vuelven a pedir
      '<div class="card"><div class="card-tit pri">Para el contrato (opcional)</div>' +
      campo('gRep', 'Representante que firma', g.representante) +
      '<label class="f f-ocre" for="gDni">DNI (recomendado)</label><input id="gDni" class="in-ocre" type="text" autocomplete="off" value="' + esc(g.dni) + '"><div class="ayuda-ocre">Recomendado para el documento</div>' +
      '<details class="ent-plegable" id="dFormEnt"' + (hayEnt ? ' open' : '') + '>' +
      '<summary><span>Datos de la entidad (opcional) <span class="ocre-av" id="avSinEnt"' + (hayEnt ? ' hidden' : '') + '>Sin rellenar</span></span><span class="ent-flecha" aria-hidden="true">›</span></summary>' +
      '<div class="ent-cuerpo">' +
      campo('gEnt', 'Entidad (nombre legal)', g.entidad) + campo('gCif', 'CIF', g.cif) + campo('gDir', 'Dirección', g.direccion) + campo('gCar', 'Cargo', g.cargo) +
      '</div></details></div>');
  }

  /** 2.36.0: total de un servicio en toda la estancia (como en «Servicios previstos»). */
  function totalSv(sv) { var n = 0; Object.keys(F.servMap).forEach(function (k) { if (k.split('|')[1] === sv) n += +F.servMap[k] || 0; }); return n ? '<b>' + n + '</b>' : '—'; }
  function paso2() {
    var ds = dias(), pos = serviciosPosibles();
    var filas = comidas().map(function (c) { return c[0]; }).concat(aloj() ? ['Noche'] : []).map(function (sv) {
      return '<tr><th class="l">' + sv + '</th>' + ds.map(function (t) {
        var k = t + '|' + sv;
        return '<td>' + (pos[k] ? '<input type="text" inputmode="numeric" data-sv="' + k + '" aria-label="' + sv + ' ' + corto(t) + '" value="' + (F.servMap[k] || 0) + '">' : '—') + '</td>';
      }).join('') + '<td class="sv-tot" data-tot="' + sv + '">' + totalSv(sv) + '</td></tr>';  // 2.36.0
    }).join('');
    var salas = INFO.salas.map(function (sa) {
      return '<tr><th class="l">' + sa + '</th>' + ds.map(function (t) { var k = t + '|' + sa; return '<td><input type="checkbox" data-sala="' + k + '" aria-label="' + sa + ' ' + corto(t) + '"' + (F.salaSet[k] ? ' checked' : '') + '></td>'; }).join('') + '</tr>';
    }).join('');
    var cab = '<tr><th></th>' + ds.map(function (t) { return '<th>' + corto(t) + '</th>'; }).join('') + '</tr>';
    var cabS = cab.replace('</tr>', '<th class="sv-tot">Total</th></tr>');  // 2.36.0
    var gratis = aj('edad.gratis_hasta') || '4', adulto = aj('edad.adulto_desde') || '9';
    // 2.6.11: niños y bebés solo si el grupo dice que hay menores (abierto si ya hay alguno)
    if (F.personas.ninos || F.personas.bebes) F.menores = true; else if (F.menores == null) F.menores = false;
    var rr = INFO.reserva;
    return '<div><h2>Personas y servicios</h2><div class="hint">Solo el número de personas: no necesitamos la lista de nombres ni edades.</div></div>' +
      '<div class="card card-horas"><div class="card-tit pri">Llegada y salida *</div>' +  // 2.7.0
      '<div class="hint" style="margin-bottom:6px">Imprescindible: según estas horas se preparan las comidas.</div>' +
      '<div class="horas-fila"><label class="f" for="hLleg">Llegada · ' + corto(rr.entrada) + '</label><label class="hora-cambiar"><span aria-hidden="true">🕒</span><input id="hLleg" type="time" value="' + esc(F.horas.entrada) + '"><em>Cambiar</em></label></div>' +  // 2.36.0
      '<div class="horas-fila"><label class="f" for="hSal">Salida · ' + corto(rr.salida) + '</label><label class="hora-cambiar"><span aria-hidden="true">🕒</span><input id="hSal" type="time" value="' + esc(F.horas.salida) + '"><em>Cambiar</em></label></div>' +
      '<label class="conf-horas"><input type="checkbox" id="hConf"' + (F.horasOk ? ' checked' : '') + '> Confirmamos la hora de llegada y la de salida</label></div>' +
      '<div class="card">' + stepper('adultos', F.personas.adultos, 'Adultos', 'Desde ' + adulto + ' años') +
      '<div style="font-size:14px;margin-top:12px">¿Hay menores de ' + adulto + ' años en el grupo?</div>' +
      '<div class="seg"><button type="button" data-men="no" class="' + (F.menores ? '' : 'on') + '">No</button><button type="button" data-men="si" class="' + (F.menores ? 'on' : '') + '">Sí</button></div>' +
      (F.menores ? stepper('ninos', F.personas.ninos, 'Niños de ' + (+gratis + 1) + ' a ' + (+adulto - 1) + ' años') +
      stepper('bebes', F.personas.bebes, 'Niños de 0 a ' + gratis + ' años', 'Gratis') : '') +
      (F.personas.bebes ? '<div class="hint" style="padding:8px 0 2px">' + AVISO_BEBES + '</div>' : '') + '</div>' +
      '<div class="card"><div class="card-tit">¿Cuántos en cada servicio?</div><div class="hint" style="margin-bottom:6px">Ya está rellenado con el total de personas según el horario' + (F.personas.bebes ? ', <b>incluidos los niños de 0 a ' + gratis + ' años</b>' : '') + '. Cambiad solo lo que no sea así.</div>' +
      '<div class="tabla-wrap"><table class="g">' + cabS + filas + '</table></div></div>' +
      '<div class="card"><div class="card-tit">Salas</div><div class="hint" style="margin-bottom:6px">Marcad los días que necesitáis cada espacio.</div><div class="tabla-wrap"><table class="g">' + cab + salas + '</table></div></div>' +
      '<div class="card"><div class="card-tit">Alergias e intolerancias</div><div class="hint">Para la cocina. Poned solo el nombre de pila de cada persona, sin apellidos: así distinguimos bien su plato.</div>' +
      '<div style="font-size:14px;margin-top:10px">¿Alguna persona del grupo tiene alergias?</div>' +
      '<div class="seg"><button type="button" data-al="no" class="' + (F.hayAlergias === false ? 'on' : '') + '">No</button><button type="button" data-al="si" class="' + (F.hayAlergias ? 'on' : '') + '">Sí</button></div>' +
      (F.hayAlergias ? stepper('nAler', F.alergias.length, 'Personas con alergias', 'Aparece una ficha por persona') + F.alergias.map(fichaAlergia).join('') : '') + '</div>';
  }
  function letra(i) { var s = ''; i++; while (i > 0) { var k = (i - 1) % 26; s = String.fromCharCode(65 + k) + s; i = Math.floor((i - 1) / 26); } return s; }
  function fichaAlergia(a, i) {
    return '<div class="per"><div class="per-cab"><div class="t" style="font-size:15px;font-weight:700">' + esc(a.nombre || 'Persona ' + (i + 1)) + '</div><span class="hint">' + (a.alergenos.length ? a.alergenos.length + ' marcada' + (a.alergenos.length === 1 ? '' : 's') : '') + '</span></div>' +
      '<label class="f" for="an' + i + '" style="margin-top:0">Nombre, sin apellidos *</label><input id="an' + i + '" type="text" data-anom="' + i + '" maxlength="30" autocomplete="off" value="' + esc(a.nombre || '') + '" placeholder="Por ejemplo: Lucía">' +  // 2.26.0
      '<div class="algrid">' + INFO.alergenos.map(function (x) {
        var on = a.alergenos.indexOf(x) >= 0;
        return '<label class="al' + (on ? ' on' : '') + '"><input type="checkbox" data-aler="' + i + '" value="' + esc(x) + '"' + (on ? ' checked' : '') + '><span>' + esc(x) + '</span></label>';
      }).join('') + '</div>' +
      '<label class="f" for="ot' + i + '">Otras alergias o intolerancias</label><input id="ot' + i + '" type="text" data-otras="' + i + '" value="' + esc(a.otras || '') + '" placeholder="Por ejemplo: miel, kiwi…"></div>';
  }

  function descCamasHab(hp) {
    if (hp.camas) return hp.camas;
    if (hp.capacidad === 4) return '2 literas';
    if (hp.capacidad === 5) return '2 literas + 1 cama';
    return hp.capacidad + (hp.capacidad === 1 ? ' cama' : ' camas');
  }
  function htmlPlanoGrupo() {
    if (!tienePlano()) return '';
    function celda(x) {
      if (typeof x === 'string') {
        var et = x === 'ESCALERAS' ? 'ESCAL.' : 'ESC.';
        return '<div class="fp-hab fp-esc"' + (x === 'ESCALERAS' ? ' style="grid-column:span 2"' : '') + ' title="' + esc(x) + '">' + et + '</div>';
      }
      var hp = habPlano(x);
      if (!hp) return '<div class="fp-hab"></div>';
      if (hp.cerrada || hp.ocupada) {
        return '<button type="button" class="fp-hab fp-nodisp" disabled aria-label="Habitación ' + x + ' no disponible"><b>' + x + '</b><span>—</span><i class="fp-x" aria-hidden="true">✕</i></button>';
      }
      var p = (F.eleccionMap && F.eleccionMap[x]) || 0;
      var cls = 'fp-hab' + (p > 0 ? ' fp-elegida' : '') + (habSel === x ? ' fp-sel' : '');
      return '<button type="button" class="' + cls + '" data-fhab="' + x + '" aria-label="Habitación ' + x + ', ' + p + ' de ' + hp.capacidad + ' plazas"><b>' + x + '</b><span>' + p + '/' + hp.capacidad + '</span></button>';
    }
    var selHtml = '';
    var hpSel = habSel ? habPlano(habSel) : null;
    if (hpSel && !hpSel.cerrada && !hpSel.ocupada) {
      var pAct = (F.eleccionMap && F.eleccionMap[hpSel.numero]) || 0, btns = [], libres = personasCama() - listaEleccion().reduce(function (s, a) { return s + a.personas; }, 0) + pAct;
      for (var i = 0; i <= hpSel.capacidad; i++) {  // 2.26.0: no más de las que sois
        btns.push('<button type="button" class="fp-num' + (pAct === i ? ' on' : '') + '" data-fpax="' + i + '"' + (i > Math.max(libres, pAct) ? ' disabled' : '') + '>' + i + '</button>');
      }
      selHtml = '<div class="fp-selector"><div class="fp-sel-tit">Habitación ' + hpSel.numero + ' · ' + esc(descCamasHab(hpSel)) + ' · ¿cuántos?</div><div class="fp-sel-btns">' + btns.join('') + '</div></div>';
    }
    var elec = listaEleccion(), colocadas = elec.reduce(function (s, a) { return s + a.personas; }, 0), nHab = elec.length, t = personasCama();
    var recHtml = colocadas === t && (t > 0 || nHab > 0)
      ? '<div class="ok-box fp-rec">✓ ' + colocadas + ' de ' + t + ' personas colocadas en ' + nHab + ' hab.</div>'
      : colocadas > t
        ? '<div class="err-box fp-rec">' + colocadas + ' de ' + t + ' personas colocadas · sobran ' + (colocadas - t) + '</div>'
        : '<div class="gris-box fp-rec">' + colocadas + ' de ' + t + ' personas colocadas en ' + nHab + ' hab.' + (t > colocadas ? ' · faltan ' + (t - colocadas) : '') + '</div>';
    return '<div class="card plano-card" id="cardPlano">' +
      '<div class="card-tit pri">Elegid vuestras habitaciones (opcional)</div>' +
      '<div class="hint" style="margin-bottom:8px">Tocad una habitación e indicad cuántos dormiréis en ella. Con ✕: no disponibles.</div>' +
      '<div class="fp-plano"><div class="fp-fila">' + PLANO_SUP.map(celda).join('') + '</div>' +
      '<div class="fp-pasillo">PASILLO</div><div class="fp-fila">' + PLANO_INF.map(celda).join('') + '</div></div>' +
      selHtml + recHtml +
      '<div class="hint" style="margin-top:6px">Es una propuesta: la Casa la revisa y confirma. Si no elegís, la Casa reparte.</div></div>';
  }
  function paso3() {
    if (!aloj()) return '<div><h2>Habitaciones</h2></div><div class="card"><p class="hint" style="margin:0">Esta reserva es sin alojamiento: no hace falta indicar habitaciones. Pulsad «Siguiente».</p></div>';
    return '<div><h2>Habitaciones</h2></div>' +
      '<div id="bloquePlano">' + htmlPlanoGrupo() + '</div>' +
      '<div class="hint">Matrimonios, movilidad reducida u otras necesidades: escribidlo en «Observaciones», en el paso siguiente.</div>';
  }
  /** 2.40.0: «Observaciones», en el último paso y para todos los grupos (también Día / sala). */
  function htmlObservaciones() {
    var si = F.horarioEspecial === 'Sí';
    return '<div class="card" id="cObs"><label class="f" for="hObs" style="margin-top:0">Observaciones' + (si ? ' *' : ' (opcional)') + '</label>' +
      (si ? '<div class="err-box" style="margin-bottom:8px">Habéis dicho que necesitáis otro horario de comidas: escribid aquí el día y la hora.</div>' : '') +
      '<div class="hint" style="margin-bottom:6px"><b>Si necesitáis horarios especiales de comida, indicad aquí el día y la hora.</b> También matrimonios, personas con movilidad reducida u otras necesidades.' + (F.personas.bebes ? ' ' + AVISO_BEBES : '') + '</div>' +
      '<textarea id="hObs" maxlength="500" rows="4"' + (si ? ' placeholder="Por ejemplo: sábado, cena a las 20:00"' : '') + '>' + esc(F.habitaciones.observaciones || '') + '</textarea>' +
      (si ? '<button type="button" class="b-copiar" id="bHorNo" style="margin-top:8px">Al final nos van bien los horarios</button>' : '') + '</div>';
  }

  function precioCerradoForm() { // 2.7.1: precio cerrado de la reserva (solo alojamiento)
    if (!aloj()) return null;
    var g = (INFO && INFO.reserva && INFO.reserva.grupoDatos) || {};
    function n(v) { v = String(v == null ? '' : v).replace('€', '').replace(',', '.').trim(); return v === '' || isNaN(+v) ? null : +v; }
    var a = n(g.precioAdulto), b = n(g.precioNino);
    return a == null && b == null ? null : { a: a, n: b };
  }
  function eurosC(v) { // 2.7.1
    var n = Math.round((Number(v) || 0) * 100) / 100, e = Math.floor(n), c = Math.round((n - e) * 100);
    return String(e).replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (c ? ',' + (c < 10 ? '0' : '') + c : '') + ' €';
  }
  function calculo() {
    var total = 0, falta = false, lineas = [], hayEspacios = false; // 2.7.1
    // Cada casilla es el total; se reparte igual que lo hará la Casa: primero los de 0 a 4 (gratis), luego los niños, el resto adultos.
    var pos = serviciosPosibles();
    var tot = {}; Object.keys(F.servMap).forEach(function (k) { if (!pos[k]) return; var sv = k.split('|')[1]; var v = F.servMap[k] || 0; var be = Math.min(F.personas.bebes, v); var ni = Math.min(F.personas.ninos, v - be);
      tot[sv] = tot[sv] || { a: 0, n: 0, b: 0 }; tot[sv].a += v - be - ni; tot[sv].n += ni; tot[sv].b += be; });
    var pc = precioCerradoForm(); // 2.7.1
    if (pc) {
      var xn = tot.Noche || { a: 0, n: 0 };
      [['Precio cerrado · adultos', xn.a, pc.a], ['Precio cerrado · niños', xn.n, pc.n]].forEach(function (row) {
        if (!row[1]) return;
        if (row[2] == null) { falta = true; lineas.push({ txt: row[0] + ' (' + pl(row[1], 'noche', 'noches') + ')', imp: null }); }
        else { var imp = Math.round(row[1] * row[2] * 100) / 100; lineas.push({ txt: row[0] + ' (' + pl(row[1], 'noche', 'noches') + ' × ' + eurosC(row[2]) + ')', imp: imp }); total += imp; }
      });
    } else {
      [['Desayuno', 'desayuno', 'Desayunos'], ['Comida', 'comida', 'Comidas'], ['Cena', 'cena', 'Cenas'], ['Noche', 'noche', 'Alojamiento']].forEach(function (c) {
        var x = tot[c[0]]; if (!x || !(x.a + x.n + x.b)) return;
        var pa = precio('precio.adulto.' + c[1]), pn = precio('precio.nino.' + c[1]);
        if ((x.a && pa == null) || (x.n && pn == null)) falta = true;
        var imp = Math.round((x.a * (pa || 0) + x.n * (pn || 0)) * 100) / 100;
        lineas.push({ txt: c[2], imp: imp });
        total += imp;
      });
    }
    // 2.7.1: espacios marcados en el formulario (su precio si tiene; «incluido» con precio cerrado; «a consultar» si no tiene precio)
    var dsSet = {}; dias().forEach(function (d) { dsSet[d] = true; });
    [['Salón', 'salon'], ['Salas', 'salas'], ['Capilla', 'capilla'], ['Garaje', 'garaje']].forEach(function (c) {
      var nDias = 0;
      Object.keys(F.salaSet || {}).forEach(function (k) {
        if (!F.salaSet[k]) return;
        var x = k.split('|');
        if (x[1] === c[0] && dsSet[x[0]]) nDias++;
      });
      if (!nDias) return;
      hayEspacios = true;
      var pEsp = precio('precio.' + c[1]), txt = c[0] + ' (' + nDias + (nDias === 1 ? ' día' : ' días') + ')';
      if (pc) { lineas.push({ txt: txt, imp: 0, incluido: true }); }  // 2.7.1: con precio cerrado, siempre incluido
      else if (pEsp != null) { var impE = Math.round(nDias * pEsp * 100) / 100; lineas.push({ txt: txt, imp: impE }); total += impE; }
      else { falta = true; lineas.push({ txt: txt, imp: null }); }
    });
    return { total: Math.round(total * 100) / 100, falta: falta, hayEspacios: hayEspacios, lineas: lineas, cerrado: pc, tot: tot }; // 2.7.1
  }
  /** 2.5.3: presupuesto resumido (una línea por servicio, total y total por persona entre los que pagan). */
  function pl(n, s, p) { return n + ' ' + (n === 1 ? s : p); }
  function htmlPresupuesto() {
    var p = F.personas, c = calculo(), n = totalPersonas();
    if (!n) return '<div class="card"><div class="card-tit pri">Presupuesto estimado</div><p class="hint" style="margin:0">Sin número de personas no se puede hacer el presupuesto.</p></div>';
    var filas = c.lineas.map(function (l) { // 2.7.1
      return '<div class="pre-fila"><span>' + esc(l.txt) + '</span><b>' + (l.incluido ? 'incluido' : (l.imp == null ? 'a consultar' : eur(l.imp))) + '</b></div>';
    }).join('');
    function paga(edad) { return ['desayuno', 'comida', 'cena', 'noche'].some(function (k) { return (precio('precio.' + edad + '.' + k) || 0) > 0; }); }
    var pagan = c.cerrado ? (((c.cerrado.a || 0) > 0 ? p.adultos : 0) + ((c.cerrado.n || 0) > 0 ? p.ninos : 0))
      : ((paga('adulto') ? p.adultos : 0) + (paga('nino') ? p.ninos : 0)); // 2.7.1
    var notaEsp = !c.hayEspacios ? '* Sin incluir el uso de espacios (salón, salas, capilla, garaje).'
      : (c.falta ? '* Sin incluir los conceptos «a consultar».' : ''); // 2.7.1
    return '<div class="card"><div class="card-tit pri">Presupuesto estimado</div>' +
      '<div class="pre-pers"><b>' + pl(n, 'persona', 'personas') + '</b> · ' + pl(p.adultos, 'adulto', 'adultos') + (p.ninos ? ' · ' + pl(p.ninos, 'niño', 'niños') : '') + (p.bebes ? ' · ' + pl(p.bebes, 'bebé', 'bebés') : '') + '</div>' + filas +
      '<div class="pre-fila pre-total"><span><b>Total previsto' + (notaEsp ? '*' : '') + '</b></span><b>' + eur(c.total) + '</b></div>' + // 2.7.1
      '<div class="pre-fila"><span>Total por persona' + (pagan !== n ? ' <span class="hint">(entre ' + pagan + ' que pagan)</span>' : '') + '</span><b>' + (pagan ? eur(c.total / pagan) : '—') + '</b></div>' +
      (notaEsp ? '<div class="hint" style="margin-top:4px">' + esc(notaEsp) + '</div>' : '') + // 2.7.1
      '<div class="hint" style="margin-top:6px">Es una estimación. El importe definitivo será el de la liquidación.' + (p.bebes ? ' Los bebés (0 a ' + (aj('edad.gratis_hasta') || 4) + ' años) no pagan.' : '') + '</div></div>'; // 2.7.1
  }
  function paso4() {
    var p = F.personas, c = calculo(), t = c.tot;
    var serv = [];
    if (t.Noche) serv.push((t.Noche.a + t.Noche.n + t.Noche.b) + ' pernoctaciones');
    ['Desayuno', 'Comida', 'Cena'].forEach(function (k) { if (t[k]) serv.push((t[k].a + t[k].n + t[k].b) + ' ' + k.toLowerCase() + 's'); });
    var salas = {}; Object.keys(F.salaSet).forEach(function (k) { if (!F.salaSet[k]) return; var x = k.split('|'); (salas[x[1]] = salas[x[1]] || []).push(corto(x[0])); });
    var h = F.habitaciones, elec = listaEleccion();
    var al = F.hayAlergias ? F.alergias.filter(function (a) { return a.alergenos.length || a.otras; }) : [];
    var euros = c.total.toLocaleString('es-ES', { minimumFractionDigits: 0, maximumFractionDigits: 2, useGrouping: 'always' }) + ' €';
    var cs = F.consentimientos, TX = INFO.textos || {};
    function leerMas(tit, txt) {
      if (!txt) return '';
      return '<details class="leer"><summary>' + tit + '</summary><div class="leer-txt">' +
        String(txt).split(/\n+/).map(function (pp) { return '<p>' + esc(pp) + '</p>'; }).join('') + '</div></details>';
    }
    return '<div><h2>Revisar y enviar</h2><div class="hint">Comprobad el resumen. Podréis corregirlo con este mismo enlace hasta el día de entrada.</div></div>' + htmlObservaciones() +
      '<div class="card resumen">' +
      '<b>Llegada:</b> ' + legible(INFO.reserva.entrada) + ' · ' + esc(F.horas.entrada) + '<br><b>Salida:</b> ' + legible(INFO.reserva.salida) + ' · ' + esc(F.horas.salida) + '<br>' +  // 2.7.0
      '<b>Personas:</b> ' + p.adultos + ' adultos' + (p.ninos ? ' · ' + p.ninos + ' niños' : '') + (p.bebes ? ' · ' + p.bebes + ' de 0 a ' + (aj('edad.gratis_hasta') || 4) + ' años' : '') + '<br>' +
      '<b>Servicios:</b> ' + (serv.join(' · ') || '—') + '<br>' +
      '<b>Salas:</b> ' + (Object.keys(salas).map(function (k) { return k.toLowerCase() + ' (' + salas[k].join(', ') + ')'; }).join(', ') || '—') + '<br>' +
      (aloj() ? '<b>Habitaciones:</b> ' + (elec.length ? elec.map(function (a) { return a.habitacion + ' (' + a.personas + ')'; }).join(', ') : 'sin indicar (reparte la Casa)') + '<br>' : '') +
      '<b>Horarios de las comidas:</b> ' + (F.horarioEspecial === 'Sí' ? 'especiales (en observaciones)' : 'los de la Casa') + '<br>' +
      '<b>Alergias:</b> ' + (al.length ? al.map(function (a, i) { return (a.nombre || letra(i)) + ': ' + a.alergenos.concat(a.otras ? [a.otras] : []).join(', '); }).join(' · ') : 'ninguna') + '<br>' +
      '</div>' + htmlPresupuesto() +
      // 2.1.0: sin casillas; solo la información básica de protección de datos y un enlace a la completa
      (INFO.firmado ? '' :  // 2.36.0: firmadas las condiciones, la protección de datos ya está aceptada
      '<div class="card"><div class="card-tit">Protección de datos</div>' +
      '<div class="hint" style="margin-bottom:4px">' + esc(TX.basico || 'Los datos se usan solo para gestionar vuestra estancia en la Casa.') + '</div>' +
      leerMas('Leer la información completa', TX.datos) +
      (TX.autorizacion ? '<div class="hint" style="margin-top:6px">' + esc(TX.autorizacion) + '</div>' : '') + '</div>') +
      '<div class="hint" style="text-align:center">' + (INFO.firmado || !aloj() ? 'Al enviar, la Casa recibe los datos y lo prepara todo.' : 'Al enviar, la Casa recibe los datos. Después os enviará el presupuesto y las condiciones para aceptarlos.') + '</div>';
  }

  // ---------------- Leer lo escrito ----------------
  function val(id) { var e = document.getElementById(id); return e ? e.value.trim() : null; }
  function leer() {
    if (paso === 1) {
      F.contacto.responsable = val('cResp'); F.contacto.telefono = val('cTel'); F.contacto.email = val('cEmail');
      if (!INFO.firmado) F.grupo = { entidad: val('gEnt'), cif: val('gCif'), direccion: val('gDir'), representante: val('gRep'), dni: val('gDni'), cargo: val('gCar') };
    }
    if (paso === 2) {
      if ($('#hLleg')) { F.horas.entrada = $('#hLleg').value; F.horas.salida = $('#hSal').value; }  // 2.7.0
      $$('[data-sv]').forEach(function (e) { F.servMap[e.dataset.sv] = num(e.value); });
      $$('[data-sala]').forEach(function (e) { F.salaSet[e.dataset.sala] = e.checked; });
      $$('[data-otras]').forEach(function (e) { F.alergias[+e.dataset.otras].otras = e.value.trim(); });
      $$('[data-anom]').forEach(function (e) { F.alergias[+e.dataset.anom].nombre = e.value.trim().replace(/\s+/g, ' ').slice(0, 30); });
    }
    if (paso === 3) F.habitaciones.eleccion = listaEleccion();
    if (paso === 4 && $('#hObs')) F.habitaciones.observaciones = $('#hObs').value.trim();  // 2.40.0
  }

  function enlazarPlano() {
    var bp = $('#bloquePlano');
    if (!bp) return;
    bp.onclick = function (e) {
      var bh = e.target.closest('[data-fhab]');
      if (bh) {
        habSel = +bh.dataset.fhab;
        bp.innerHTML = htmlPlanoGrupo();
        return;
      }
      var bpax = e.target.closest('[data-fpax]');
      if (bpax && habSel) {
        var n = +bpax.dataset.fpax, hp = habPlano(habSel);
        if (hp && !hp.cerrada && !hp.ocupada) {
          var otras = listaEleccion().reduce(function (s, a) { return s + (a.habitacion === habSel ? 0 : a.personas); }, 0);
          if (n > 0 && otras + n > personasCama()) return toast('Sois ' + personasCama() + ': no podéis colocar a más personas.', true);
          if (n <= 0) delete F.eleccionMap[habSel];
          else F.eleccionMap[habSel] = Math.min(hp.capacidad, n);
          F.habitaciones.eleccion = listaEleccion();
          bp.innerHTML = htmlPlanoGrupo();
        }
      }
    };
  }

  function enlazar() {
    enlazarPlano();
    if ($('#bVerCopia')) $('#bVerCopia').onclick = function () { leer(); verCopia(); };  // 2.9.0
    ['cResp', 'cTel', 'cEmail'].forEach(function (id) {
      var el = $('#' + id), av = $('#av_' + id);
      if (el && av) el.oninput = function () { av.hidden = !!el.value.trim(); };
    });
    function actSinEnt() {
      var av = $('#avSinEnt');
      if (!av) return;
      av.hidden = ['gEnt', 'gCif', 'gDir', 'gCar'].some(function (id) { return !!(val(id) || '').length; });
    }
    ['gEnt', 'gCif', 'gDir', 'gCar'].forEach(function (id) {
      var el = $('#' + id);
      if (el) el.oninput = actSinEnt;
    });
    $$('[data-st]').forEach(function (b) {
      b.onclick = function () {
        var k = b.dataset.st, d = +b.dataset.d;
        if (k === 'adultos' || k === 'ninos' || k === 'bebes') {
          leer();
          var antes = totalPersonas();
          F.personas[k] = num(F.personas[k] + d);
          rellenarServicios(antes);
          return pintar();
        }
        if (k === 'nAler') {
          leer();
          if (d > 0) F.alergias.push({ nombre: '', alergenos: [], otras: '' });
          else if (F.alergias.length > 1) F.alergias.pop();
          return pintar();
        }
      };
    });
    // 2.7.0: al cambiar una hora queda confirmada y se rehace la tabla de comidas (las casillas nuevas, con todo el grupo)
    ['hLleg', 'hSal'].forEach(function (idh) {
      var el = $('#' + idh); if (!el) return;
      el.onchange = function () {
        var antes = serviciosPosibles();  // con las horas de antes
        leer();
        F.horasOk = true;
        if (!horasValidas()) { pintar(); return avisoHoras('La hora de salida debe ser posterior a la de llegada.'); }
        var tot = totalPersonas(), ahora = serviciosPosibles();
        Object.keys(ahora).forEach(function (k) { if (!antes[k] && !F.servMap[k]) F.servMap[k] = tot; });
        pintar(); avisoHorarios();
      };
    });
    if ($('#hConf')) $('#hConf').onchange = function () { leer(); F.horasOk = this.checked; if (this.checked && horasValidas()) avisoHorarios(); };
    $$('[data-sv]').forEach(function (e) { e.addEventListener('input', function () { F.servMap[e.dataset.sv] = num(e.value); var sv = e.dataset.sv.split('|')[1], c = document.querySelector('[data-tot="' + sv + '"]'); if (c) c.innerHTML = totalSv(sv); }); });  // 2.36.0
    if ($('#bHorNo')) $('#bHorNo').onclick = function () { leer(); F.horarioEspecial = 'No'; pintar(); };  // 2.40.0
    $$('[data-men]').forEach(function (b) {  // 2.6.11
      b.onclick = function () {
        leer();
        if (b.dataset.men === 'si') { F.menores = true; return pintar(); }
        if (!F.personas.ninos && !F.personas.bebes) { F.menores = false; return pintar(); }
        preguntar('Se pondrán a 0 los niños de ' + ((+aj('edad.gratis_hasta') || 4) + 1) + ' a ' + ((+aj('edad.adulto_desde') || 9) - 1) + ' años y los de 0 a ' + (aj('edad.gratis_hasta') || 4) + '. ¿Seguro?', 'Poner a 0', function () {
          leer();
          var antes = totalPersonas();
          F.personas.ninos = 0; F.personas.bebes = 0; F.menores = false;
          rellenarServicios(antes);
          pintar();
        });
      };
    });
    $$('[data-al]').forEach(function (b) {
      b.onclick = function () {
        leer();
        F.hayAlergias = b.dataset.al === 'si';
        if (F.hayAlergias && !F.alergias.length) F.alergias.push({ nombre: '', alergenos: [], otras: '' });
        pintar();
      };
    });
    $$('[data-aler]').forEach(function (e) {
      e.onchange = function () {
        var a = F.alergias[+e.dataset.aler], x = e.value, i = a.alergenos.indexOf(x);
        if (e.checked && i < 0) a.alergenos.push(x); if (!e.checked && i >= 0) a.alergenos.splice(i, 1);
        e.parentNode.classList.toggle('on', e.checked);
        var n = e.closest('.per').querySelector('.per-cab .hint'); n.textContent = a.alergenos.length ? a.alergenos.length + ' marcada' + (a.alergenos.length === 1 ? '' : 's') : '';
      };
    });
  }

  /** 2.6.11: ventana de confirmación (Volver / botón). */
  function preguntar(texto, boton, si) {
    var m = document.createElement('div'); m.className = 'fg-modal';
    m.innerHTML = '<div class="fg-modal-caja"><p>' + esc(texto) + '</p><button type="button" class="b-pri" data-r="1">' + esc(boton) + '</button>' +
      '<button type="button" class="b-sec-modal" data-r="0">Volver</button></div>';
    document.body.appendChild(m);
    m.onclick = function (e) { var b = e.target.closest('[data-r]'); if (!b && e.target !== m) return; m.remove(); if (b && b.dataset.r === '1') si(); };
  }

  // ---------------- 2.9.0 · Copia del formulario para el grupo (guardar, compartir, imprimir) ----------------
  // Todo se hace en el navegador del grupo, con lo que acaba de enviar (o lo último enviado, al reabrir el enlace).
  var copiaN = 0;
  function marcaLegible(m) { var x = String(m || '').split(' '); return /^\d{4}-\d{2}-\d{2}$/.test(x[0]) ? legible(x[0]) + (x[1] ? ' · ' + x[1] : '') : ''; }
  function ahoraLegible() { var d = new Date(), z = function (n) { return ('0' + n).slice(-2); }; return z(d.getDate()) + '/' + z(d.getMonth() + 1) + '/' + d.getFullYear() + ' · ' + z(d.getHours()) + ':' + z(d.getMinutes()); }
  function pantallaLimpia() {
    $('#fgBarra').hidden = true; pie.hidden = true; pie.innerHTML = ''; $('#fgPaso').textContent = '';
    document.body.classList.add('fg-final');
    $('#fgToast').hidden = true;
  }
  function avisoCopia() {
    if (!INFO.enviado) return '';
    var m = marcaLegible(INFO.enviadoEl);
    return '<div class="card copia-aviso"><div><div class="card-tit pri">Ya nos habéis enviado este formulario</div><div class="hint">' + (m ? 'Último envío: ' + esc(m) + '. ' : '') + 'Podéis guardar, compartir o imprimir vuestra copia.</div></div>' +
      '<button type="button" class="b-copiar" id="bVerCopia">Ver mi copia</button></div>';
  }
  function htmlBotonesCopia() {
    return '<div class="copia-caja"><div class="card-tit pri">Vuestra copia del formulario</div>' +
      '<div class="copia-btns"><button type="button" id="bPdf" disabled>Guardar PDF</button>' +
      '<button type="button" id="bComp" disabled hidden>Compartir</button>' +
      '<button type="button" id="bImp" disabled>Imprimir</button></div>' +
      '<p class="hint" id="copiaEst" role="status">Preparando el PDF…</p></div>';
  }
  /** Al reabrir el enlace: la copia de lo último que se envió, sin tocar lo que se esté corrigiendo. */
  function verCopia() {
    pantallaLimpia();
    vista.innerHTML = '<div class="fin copia-vista"><h2>Copia de lo que enviasteis</h2>' + htmlBotonesCopia() +
      '<button type="button" class="b-sec b-fin" id="bVolverForm">Volver al formulario</button></div>';
    $('#bVolverForm').onclick = function () { copiaN++; document.body.classList.remove('fg-final'); pintar(); window.scrollTo(0, 0); };
    activarCopia(INFO.enviado, marcaLegible(INFO.enviadoEl));
    window.scrollTo(0, 0);
  }
  function nombreCopia() {
    var g = String(INFO.reserva.grupo || 'Grupo').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 50) || 'Grupo';
    return 'Formulario_' + g + '_' + INFO.reserva.entrada + '.pdf';
  }
  /** Deja lista la versión para imprimir y prepara el PDF (antes de pulsar: el móvil solo deja compartir al momento del toque). */
  function activarCopia(datos, marca) {
    var n = ++copiaN, html = htmlCopia(datos, marca), archivo = null;
    var bI = $('#bImp'), est = $('#copiaEst'), bP = $('#bPdf'), bC = $('#bComp');
    function preparar1() {
      est.textContent = 'Preparando el PDF…'; bP.disabled = true; bP.textContent = 'Guardar PDF';
      crearPdfCopia(html).then(function (blob) {
        if (n !== copiaN) return;
        archivo = new File([blob], nombreCopia(), { type: 'application/pdf' });
        est.textContent = 'Incluye los datos del grupo: compartidla solo con quien la necesite.';
        bP.disabled = false; bP.onclick = guardar;
        bI.disabled = false; bI.onclick = function () { window.open(URL.createObjectURL(archivo), '_blank'); };  // 2.21.0: se imprime el mismo PDF
        var puede = false; try { puede = !!(navigator.share && navigator.canShare && navigator.canShare({ files: [archivo] })); } catch (e) {}
        if (puede) { bC.hidden = false; bC.disabled = false; bC.onclick = compartir; }
      }).catch(function (e) {
        console.warn('No se pudo preparar el PDF:', e);
        if (n !== copiaN) return;
        est.textContent = 'El formulario está enviado, pero no se pudo preparar el PDF. Podéis reintentarlo.';
        bP.disabled = false; bP.textContent = 'Reintentar PDF'; bP.onclick = preparar1;
      });
    }
    function guardar() {
      var u = URL.createObjectURL(archivo), a = document.createElement('a');
      a.href = u; a.download = archivo.name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(u); }, 60000);
    }
    function compartir() {
      navigator.share({ files: [archivo], title: 'Formulario · ' + INFO.reserva.grupo }).catch(function (e) {
        if (e && e.name !== 'AbortError') toast('No se pudo compartir. Usad «Guardar PDF».', true);
      });
    }
    preparar1();
  }
  function crearPdfCopia(html) { return DOCS.pdfBlob(html, 'pdf-copia'); }
  /** 2.21.0: el importe previsto, con la tabla y el recuadro de la plantilla. */
  function presupuestoDoc(p, sv, sa, ho) {
    var antes = F, c;
    F = { personas: p, servMap: sv, salaSet: sa, horas: { entrada: ho.entrada || INFO.reserva.horaEntrada, salida: ho.salida || INFO.reserva.horaSalida } };
    try { c = calculo(); if (!totalPersonas()) return ''; } finally { F = antes; }
    return DOCS.h2('Importe previsto') + DOCS.tabla([['Concepto', 'l'], ['Importe', 'r']], c.lineas.map(function (l) { return [esc(l.txt), l.incluido ? 'incluido' : l.imp == null ? 'a consultar' : eur(l.imp)]; }), ['Total previsto' + (!c.hayEspacios || c.falta ? '*' : ''), eur(c.total)]) +
      '<div class="nd-nota">' + (!c.hayEspacios ? '* Sin incluir el uso de espacios (salón, salas, capilla, garaje). ' : c.falta ? '* Sin incluir los conceptos «a consultar». ' : '') + 'Es una estimación. El importe definitivo será el de la liquidación.</div>';
  }
  /** Contenido de la copia. El DNI no se escribe, porque la copia se comparte. */
  function htmlCopia(d, marca) {
    var r = INFO.reserva, c = d.contacto || {}, g = d.grupo || {}, p = d.personas || {}, h = d.habitaciones || {}, ho = d.horas || {};
    var sv = {}, sa = {}, gratis = aj('edad.gratis_hasta') || '4', adulto = aj('edad.adulto_desde') || '9';
    p = { adultos: p.adultos || 0, ninos: p.ninos || 0, bebes: p.bebes || 0 };
    (d.servicios || []).forEach(function (x) { sv[x.fecha + '|' + x.servicio] = x.total; });
    (d.salas || []).forEach(function (x) { sa[x.fecha + '|' + x.sala] = true; });
    // El presupuesto se calcula con lo enviado, no con lo que se esté corrigiendo en pantalla.
    var antes = F, pre;
    F = { personas: p, servMap: sv, salaSet: sa, horas: { entrada: ho.entrada || r.horaEntrada, salida: ho.salida || r.horaSalida } };
    try { pre = htmlPresupuesto(); } finally { F = antes; }
    function fila(t, v) { return v ? '<tr><th>' + t + '</th><td>' + esc(v) + '</td></tr>' : ''; }
    function bloque(t, x) { return '<div class="cp-bloque cp-junto"><h3>' + t + '</h3>' + x + '</div>'; }
    var cols = ['Desayuno', 'Comida', 'Cena'].concat(aloj() ? ['Noche'] : []);
    var tabla = '<table class="cp-dias"><thead><tr><th>Día</th>' + cols.concat(INFO.salas).map(function (x) { return '<th>' + esc(x) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      dias().map(function (t) {
        return '<tr><th>' + corto(t) + '/' + t.slice(5, 7) + '</th>' + cols.map(function (x) { return '<td>' + (sv[t + '|' + x] || '—') + '</td>'; }).join('') +
          INFO.salas.map(function (x) { return '<td>' + (sa[t + '|' + x] ? 'Sí' : '—') + '</td>'; }).join('') + '</tr>';
      }).join('') + '</tbody></table>';
    var al = (d.alergias || []).filter(function (a) { return (a.alergenos || []).length || a.otras; });
    var el = (h.eleccion || []).slice().sort(function (a, b) { return a.habitacion - b.habitacion; }), mapa = {}, nCama = 0;
    el.forEach(function (a) { mapa[a.habitacion] = a.personas; nCama += a.personas; });
    function celda(x) {
      if (typeof x === 'string') return '<div class="cp-esc"' + (x === 'ESCALERAS' ? ' style="grid-column:span 2"' : '') + '>' + (x === 'ESCALERAS' ? 'ESCAL.' : 'ESC.') + '</div>';
      return '<div class="' + (mapa[x] ? 'cp-si' : '') + '"><b>' + x + '</b><span>' + (mapa[x] ? mapa[x] + ' pers.' : '&nbsp;') + '</span></div>';
    }
    var plano = el.length ? '<div class="cp-plano"><div class="cp-fila">' + PLANO_SUP.map(celda).join('') + '</div><div class="cp-pas">PASILLO</div><div class="cp-fila">' + PLANO_INF.map(celda).join('') + '</div></div>' : '';
    if (d.diseno === 2) return DOCS.formularioNuevo({ grupo: r.grupo, entrada: r.entrada, salida: r.salida, formulario: d, casa: { nombre: aj('casa.nombre'), direccion: aj('casa.direccion'), cp_ciudad: aj('casa.cp_ciudad'), cif: aj('casa.cif'), telefono: aj('casa.telefono'), email: aj('casa.email') } },
      { estado: ['Copia para el grupo', marca ? 'Enviado el ' + esc(marca) : ''], dni: g.dni ? 'Facilitado a la Casa (no se muestra en esta copia)' : '',  // 2.21.0: plantilla única
        plano: el.length ? DOCS.plano([PLANO_SUP, PLANO_INF], function (x) { return mapa[x] ? { cls: 'si', txt: mapa[x] + ' pers.' } : { cls: 'no' }; }) : '', presupuesto: presupuestoDoc(p, sv, sa, ho),
        nota: 'Copia de los datos enviados por el grupo. No es una confirmación de la reserva.' });
    return '<div class="cp"><div class="cp-cab"><img src="icons/icon-192.png" alt=""><div><small>' + esc(aj('casa.nombre') || 'Casa de Espiritualidad María Madre') + '</small><b>Formulario del grupo</b></div>' +
      '<div class="cp-marca">Copia para el grupo' + (marca ? '<br>Enviado: ' + esc(marca) : '') + '</div></div>' +
      '<h2>' + esc(r.grupo) + '</h2>' +
      '<table class="cp-datos cp-junto"><tbody>' +
      fila('Llegada', legible(r.entrada) + (ho.entrada ? ' · ' + ho.entrada : '')) + fila('Salida', legible(r.salida) + (ho.salida ? ' · ' + ho.salida : '')) +
      fila('Personas', [pl(p.adultos, 'adulto', 'adultos')].concat(p.ninos ? [p.ninos + ' de ' + (+gratis + 1) + ' a ' + (+adulto - 1) + ' años'] : [], p.bebes ? [p.bebes + ' de 0 a ' + gratis + ' años'] : []).join(' · ')) +
      fila('Responsable', c.responsable) + fila('Teléfono', c.telefono) + fila('Correo', c.email) +
      fila('Representante', g.representante) + fila('DNI', g.dni ? 'Facilitado a la Casa (no se muestra en esta copia)' : '') + fila('Cargo', g.cargo) +
      fila('Entidad', g.entidad) + fila('CIF', g.cif) + fila('Dirección', g.direccion) + '</tbody></table>' +
      '<div class="cp-bloque"><h3>Servicios y salas por día</h3>' + tabla + '</div>' +
      bloque('Alergias e intolerancias', al.length ? '<ul>' + al.map(function (a, i) { return '<li><b>' + esc(a.persona && a.persona.length > 2 ? a.persona : a.nombre || 'Persona ' + letra(i)) + ':</b> ' + esc((a.alergenos || []).concat(a.otras ? [a.otras] : []).join(', ')) + '</li>'; }).join('') + '</ul>' : '<p>Ninguna.</p>') +
      (aloj() ? bloque('Habitaciones', el.length
        ? '<p>' + el.map(function (a) { return '<b>' + a.habitacion + '</b> (' + a.personas + ')'; }).join(' · ') + ' — ' + pl(nCama, 'persona', 'personas') + ' en ' + pl(el.length, 'habitación', 'habitaciones') + '</p>' + plano + '<p class="cp-nota">Es una propuesta: la Casa la revisa y confirma.</p>'
        : '<p>Sin indicar: reparte la Casa.</p>') +
        (h.observaciones ? bloque('Observaciones', '<p class="cp-obs">' + esc(h.observaciones) + '</p>') : '') : '') +
      '<div class="cp-bloque cp-pre cp-junto">' + pre + '</div>' +
      '<p class="cp-nota cp-pie">Copia de los datos enviados por el grupo. No es una confirmación de la reserva.' + (aj('casa.telefono') ? ' Teléfono de la Casa: ' + esc(aj('casa.telefono')) + '.' : '') + '</p></div>';
  }

  // ---------------- Enviar ----------------
  function enviar() {
    var cs = { informado: true };
    var pos = serviciosPosibles(), servicios = [], salas = [];
    Object.keys(F.servMap).forEach(function (k) { if (!pos[k]) return; var x = k.split('|'); if (F.servMap[k]) servicios.push({ fecha: x[0], servicio: x[1], total: F.servMap[k] }); });
    Object.keys(F.salaSet).forEach(function (k) { if (F.salaSet[k]) { var x = k.split('|'); salas.push({ fecha: x[0], sala: x[1] }); } });
    if (aloj()) {
      F.habitaciones.eleccion = listaEleccion();
    }
    var datos = { contacto: F.contacto, grupo: F.grupo, personas: F.personas, servicios: servicios, salas: salas, horas: F.horas,  // 2.7.0
      habitaciones: aloj() ? F.habitaciones : { observaciones: F.habitaciones.observaciones || '' }, horarioEspecial: F.horarioEspecial || 'No', alergias: F.hayAlergias ? F.alergias : [], consentimientos: cs };
    var b = $('#bSig'); b.disabled = true; b.textContent = 'Enviando…';
    datos.diseno = 2; DOCS.cargarPdf().catch(function () {});  // 2.9.0: se adelanta la descarga del programa de PDF
    DB.enviarFormulario(TOKEN, datos).then(function () {
      pantallaLimpia();
      vista.innerHTML = '<div class="fin"><div class="ic" aria-hidden="true">✓</div><h2>¡Gracias!</h2>' +
        '<p class="hint"><b>Ya tenemos todo para preparar la Casa.</b>' + (INFO.firmado || !aloj() ? '' : ' Os enviaremos el presupuesto y las condiciones para aceptarlos.') + '</p>' +
        '<p class="hint">Si necesitáis corregir algo, podéis volver a abrir este mismo enlace hasta el día de entrada.</p>' +
        htmlBotonesCopia() +  // 2.9.0
        '<button type="button" class="b-pri b-fin" id="bTerminar">Terminar</button></div>';
      activarCopia(datos, ahoraLegible());
      $('#bTerminar').onclick = function () {
        $('#fgGrupo').textContent = '';
        vista.innerHTML = '<div class="fin adios"><h2>¡Os esperamos!</h2></div>';
        window.scrollTo(0, 0);
      };
      window.scrollTo(0, 0);
    }).catch(function (e) {
      b.disabled = false; b.textContent = 'Enviar a la Casa';
      toast(e.message || 'No se pudo enviar. Intentadlo de nuevo.', true);
    });
  }
})();
