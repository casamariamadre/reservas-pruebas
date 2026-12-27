/* Casa María Madre – app de gestión de ocupación (v1.1) */
(function () {
  'use strict';
  var C = window.CONFIG || {};
  var DEMO = !C.API_URL;
  var VERSION = '2.43.0';
  var VERSION_FECHA = '26/12/2026';
  var S = { clave: null, gestor: null, datos: null, mes: null, sinConexion: false, inactiva: false, filtro: 'proximas', verCanceladas: false,
            relModo: 'todas', relPend: false, relDesde: '', relHasta: '', findesTodos: false, buscando: false, busq: '' }; // 2.7.1
  var $ = function (s, el) { return (el || document).querySelector(s); };
  var $$ = function (s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); };
  var vista = $('#vista');
  var TIPOS = ['Alojamiento', 'Día / sala', 'Bloqueo'];

  // ---------------- Almacenamiento local (con protección) ----------------
  function lsGet(k) { try { return JSON.parse(localStorage.getItem('mmp:' + k)); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem('mmp:' + k, JSON.stringify(v)); } catch (e) {} }
  function lsDel(k) { try { localStorage.removeItem('mmp:' + k); } catch (e) {} }

  // ---------------- Utilidades ----------------
  /** «2026-11-09 00:25» (o una fecha en otro formato) → «09/11/2026 00:25». «#####» o vacío → ''. */
function marcaLegible(v) {
  var t = String(v || '').trim();
  if (!t || /^#+$/.test(t)) return '';
  var m = t.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}:\d{2}))?/);
  if (!m) {
    var d = new Date(t.replace(/\s*\(.*\)\s*$/, ''));
    if (isNaN(d)) return '';
    var dos = function (n) { return (n < 10 ? '0' : '') + n; };
    return dos(d.getDate()) + '/' + dos(d.getMonth() + 1) + '/' + d.getFullYear() + ' ' + dos(d.getHours()) + ':' + dos(d.getMinutes());
  }
  return m[3] + '/' + m[2] + '/' + m[1] + (m[4] ? ' ' + m[4] : '');
}
function entreParen(t) { return t ? ' (' + esc(t) + ')' : ''; }

function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function aFecha(s) { var p = String(s).split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function aTexto(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function hoyTxt() { return aTexto(new Date()); }
  function legible(s) { var p = String(s).split('-'); return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : s; }
  function sumaDias(s, n) { var d = aFecha(s); d.setDate(d.getDate() + n); return aTexto(d); }
  function noches(r) { return Math.round((aFecha(r.salida) - aFecha(r.entrada)) / 864e5); }
  function momento(f, h) { return f + 'T' + h; }
  var MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  var MESES_L = ['ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO', 'JULIO', 'AGOSTO', 'SEPTIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE'];
  function nombreMes(d) { var t = d.toLocaleDateString('es-ES', { month: 'long' }); return t.charAt(0).toUpperCase() + t.slice(1) + ' ' + d.getFullYear(); }
  function diaSemana(s) { return aFecha(s).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }); }
  function fechaLargaDia(s) { return s ? aFecha(s).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : '—'; }
  /** 2.21.0: una sola forma de sacar cualquier documento: el PDF que hace la app (documentos.js), igual en todos los aparatos. */
  function sacarPdf(html, nombre) {
    cargando(true);
    return DOCS.pdfBlob(html).then(function (b) { DOCS.bajar(b, nombre); cargando(false); toast('PDF listo: ábrelo para imprimirlo o compartirlo.'); })
      .catch(function (e) { cargando(false); toast(e.message || 'No se pudo hacer el PDF.', true); });
  }
  function casaDoc() { return { nombre: cfg('casa.nombre'), direccion: cfg('casa.direccion'), cp_ciudad: cfg('casa.cp_ciudad'), cif: cfg('casa.cif'), telefono: cfg('casa.telefono'), email: cfg('casa.email') }; }
  function formatoTel(t) {
    var s = String(t || '').trim(); if (!s) return '';
    var pref = '', dig = s.replace(/[^\d+]/g, '');
    var m = dig.match(/^(\+\d{2}|0034)(\d{9})$/);
    if (m) { pref = (m[1] === '0034' ? '+34' : m[1]) + ' '; dig = m[2]; }
    if (/^\d{9}$/.test(dig)) return pref + dig.slice(0, 3) + ' ' + dig.slice(3, 6) + ' ' + dig.slice(6);
    return s;
  }
  function telValido(t) { return /^(\+\d{2} )?\d{3} \d{3} \d{3}$/.test(formatoTel(t)); }

  function toast(msg, error, tipo) {
    if (S.inactiva) return;
    var t = $('#toast');
    t.textContent = msg;
    t.className = 'toast' + (tipo === 'ocre' ? ' ocre' : (error ? ' error' : ''));
    t.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.hidden = true; }, tipo === 'ocre' ? 7500 : (error ? 5500 : 2800));
  }
  // El reloj solo aparece si la espera dura más de medio segundo (para que no parpadee en cada acción).
  var relojT = null;
  function cargando(on) {
    clearTimeout(relojT);
    if (on) relojT = setTimeout(function () { $('#cargando').hidden = false; }, 500);
    else $('#cargando').hidden = true;
  }
  function modal(html, alPulsar) {
    var m = $('#modal');
    m.innerHTML = '<div class="caja">' + html + '</div>';
    m.hidden = false;
    m.onclick = function (e) {
      if (e.target === m) { m.hidden = true; return; }
      if (alPulsar) alPulsar(e, function () { m.hidden = true; });
    };
  }
  function confirmar(texto, boton, peligro) {
    return new Promise(function (ok) {
      modal('<p>' + texto + '</p><div class="fila-btns"><button class="btn borde" data-r="0">Volver</button>' +
        '<button class="btn ' + (peligro ? 'peligro' : '') + '" data-r="1">' + esc(boton) + '</button></div>',
        function (e, cerrar) { var b = e.target.closest('[data-r]'); if (b) { cerrar(); ok(b.dataset.r === '1'); } });
      $('#modal').addEventListener('click', function f(e) { if (e.target === this) { this.removeEventListener('click', f); ok(false); } });
    });
  }

  // ---------------- Datos (todo pasa por database.js) ----------------
  /** Ejecuta una operación de database.js con el gestor actual y guarda el estado actualizado que devuelve. */
  function usarDB(fn) {
    if (S.inactiva) return Promise.reject(new Error(''));
    // 2.10.1: si hay algo guardándose en segundo plano, se espera a que termine (los cambios llegan en orden)
    return (S.cola || Promise.resolve()).then(function () { return llamarDB(fn); });
  }
  function llamarDB(fn) {
    DB.conectar({ gestor: S.gestor, clave: S.clave });
    return fn().then(function (r) {
      var todo = r && r.estado && r.estado.reservas ? r.estado : null;  // algunas acciones devuelven además un «estado» de texto
      if (todo || (r && r.cambio)) S.sec = (S.sec || 0) + 1;
      if (todo) fijarDatos(todo); else if (r && r.cambio) aplicarCambio(r);
      return r;
    });
  }
  /** Pide los datos. Si el móvil ya tiene los últimos, el puente no los vuelve a mandar. fresco: leer la hoja de nuevo. */
  function cargarTodo(fresco) {
    DB.conectar({ gestor: S.gestor, clave: S.clave });
    var sec = S.sec || 0;
    return DB.cargarTodo(S.datos && S.datos.marca, fresco).then(function (d) {
      if ((S.sec || 0) !== sec || S.pend) return { igual: true };  // se ha guardado algo mientras tanto: lo de aquí es más nuevo
      if (d.igual) { S.sinConexion = false; S.ultimaCarga = Date.now(); avisoConexion(); return d; }
      fijarDatos(d); return d;
    });
  }

  function fijarDatos(d) { S.datos = d; S.sinConexion = false; S.ultimaCarga = Date.now(); guardarCache(); avisoConexion(); }
  function guardarCache() { lsSet('cache', { datos: S.datos, cuando: S.ultimaCarga || Date.now() }); }
  /** 2.10.1: el puente devuelve solo la reserva cambiada; se pone en su sitio. */
  function aplicarCambio(r) {
    if (!S.datos) return;
    ponerReserva(r.cambio.id, r.cambio.reserva);
    var alDia = !!r.marca && !!S.datos.marca && r.marcaAntes === S.datos.marca;
    S.datos.marca = alDia ? r.marca : '';
    S.sinConexion = false; guardarCache(); avisoConexion();
    if (!alDia) { clearTimeout(S.tRefresco); S.tRefresco = setTimeout(function () { if (S.clave && !S.pend) recargar(true); }, 1500); }  // otro gestor ha cambiado algo: se pide el resto
  }
  function ponerReserva(id, nueva) {
    var l = S.datos.reservas, k = -1; l.forEach(function (x, n) { if (x.id === id) k = n; });
    if (!nueva) { if (k >= 0) l.splice(k, 1); } else if (k >= 0) l[k] = nueva; else l.push(nueva);
  }
  /**
   * 2.10.1: guardar sin esperar. Aplica el cambio en pantalla al momento y lo manda en segundo plano, en orden.
   * Si falla, se avisa y se puede reintentar o descartar (entonces la reserva vuelve a como estaba).
   */
  function guardarEnSegundoPlano(id, cambiar, accion, titulo) {
    var copia = null;
    function aplicar() { var r = reserva(id); if (!r) return; copia = JSON.stringify(r); cambiar(r); guardarCache(); }
    aplicar();
    S.pend = (S.pend || 0) + 1; S.sec = (S.sec || 0) + 1; pastilla('Guardando…');
    function intento() {
      return llamarDB(accion).then(function () { return true; }, function (e) {
        if (copia && S.datos) { ponerReserva(id, JSON.parse(copia)); guardarCache(); }
        pastilla('');
        return new Promise(function (ok) {
          modal('<p><b>' + esc(titulo) + ': no se ha guardado</b></p><p>' + esc(e.message || 'No se pudo conectar.') + '</p>' +
            '<div class="fila-btns"><button class="btn borde" data-r="0">Descartar el cambio</button><button class="btn" data-r="1">Reintentar</button></div>', function (ev, cerrar) {
            var b = ev.target.closest('[data-r]'); if (!b) return;
            cerrar();
            if (b.dataset.r === '1') { aplicar(); pastilla('Guardando…'); ok(intento()); } else ok(false);
          });
          $('#modal').onclick = (function (antes) { return function (ev) { if (ev.target !== this) antes.call(this, ev); }; })($('#modal').onclick);  // hay que elegir
        });
      });
    }
    S.cola = (S.cola || Promise.resolve()).then(intento).then(function (bien) {
      S.pend--; S.sec++;
      if (!S.pend) pastilla(bien ? 'Guardado' : '', bien ? 1500 : 0);
      repintarSiToca(id);
    });
    return S.cola;
  }
  function pastilla(txt, ms) {
    var p = $('#pastilla');
    if (!p) { p = document.createElement('div'); p.id = 'pastilla'; p.className = 'pastilla'; p.setAttribute('role', 'status'); document.body.appendChild(p); }
    clearTimeout(pastilla.t); p.textContent = txt; p.hidden = !txt; p.classList.toggle('ok', txt === 'Guardado');
    if (ms) pastilla.t = setTimeout(function () { p.hidden = true; }, ms);
  }
  window.addEventListener('beforeunload', function (e) { if (S.pend) { e.preventDefault(); e.returnValue = ''; } });
  /** Vuelve a dibujar la pantalla sin perder el sitio ni lo que estuviera desplegado. */
  function repintarSiToca(id) {
    var v = ruta();
    if (S.inactiva || !S.datos || editando() || !$('#modal').hidden || (id && v.id && v.id !== id)) return;
    var y = window.scrollY, yv = vista.scrollTop, ab = $$('.apartado[open]').map(function (d) { return d.dataset.ap; });
    pintar();
    $$('.apartado').forEach(function (d) { if (d.dataset.ap && ab.indexOf(d.dataset.ap) >= 0 && !d.classList.contains('e-ok')) d.open = true; });
    vista.scrollTop = yv; window.scrollTo(0, y);
  }

  function avisoConexion() {
    var a = $('#aviso');
    if (S.sinConexion) {
      var c = lsGet('cache');
      a.className = 'aviso';
      a.textContent = 'Sin conexión: datos del ' + (c ? new Date(c.cuando).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' }) : '—') + '. No se pueden guardar cambios.';
      a.hidden = false;
    } else if (DEMO) {
      a.className = 'aviso demo'; a.textContent = 'MODO DEMOSTRACIÓN · los datos solo se guardan en este dispositivo'; a.hidden = false;
    } else a.hidden = true;
  }

  /** Pantallas donde se escribe: aquí nunca se redibuja solo (para no perder lo escrito). */
  function editando() { var v = ruta().vista; return v === 'nueva' || v === 'editar' || v === 'servicios' || v === 'admin' || v === 'reparto' || ((v === 'calendario' || v === 'reservas') && S.buscando); } // 2.7.1

  /** Recarga datos. Si se está editando una reserva NO se redibuja (para no perder lo escrito). */
  function recargar(silencioso, forzar, fresco) {
    if (S.inactiva) return Promise.resolve();
    if (!silencioso) cargando(true);
    var v = ruta(), foto = v.id && S.datos ? JSON.stringify(reserva(v.id)) : null, btn = $('#btnRecargar');
    if (btn) btn.classList.add('girando');
    return cargarTodo(fresco).then(function (d) {
      if (!silencioso) { if (forzar || !editando()) pintar(); return; }
      if (d.igual) return;
      // 2.10.1: comprobación de fondo. Solo se redibuja si ha cambiado lo que se está viendo
      var v2 = ruta(), igualAqui = v2.id && v2.id === v.id && foto === JSON.stringify(reserva(v2.id));
      if (igualAqui || v2.vista === 'nueva') return;
      if (!editando()) return repintarSiToca();
      if (typeof S.hayCambios === 'function' && S.hayCambios()) { if (v2.id) toast('Esta reserva ha cambiado desde otro dispositivo. Vuelve atrás y revísala antes de guardar.', true); }
      else if (!S.buscando) pintar();
    })
      .catch(function (e) {
        if (e.codigo === 'CLAVE') return salir('La clave ya no es válida. Vuelve a entrar.');
        var c = lsGet('cache');
        if (c && (e.red || !S.datos)) { var ya = !!S.datos; if (!ya) S.datos = c.datos; S.sinConexion = true; avisoConexion(); if (!ya && (forzar || !editando())) pintar(); }
        else if (!silencioso) toast(e.message, true);
      })
      .then(function () { cargando(false); if (btn) btn.classList.remove('girando'); });
  }

  // ---------------- Datos derivados ----------------
  function habitaciones() { return (S.datos && S.datos.habitaciones) || []; }
  function hab(n) { return habitaciones().filter(function (h) { return h.numero === n; })[0]; }
  function capacidadDisponible() { return habitaciones().reduce(function (s, h) { return s + (h.estado === 'Disponible' ? h.capacidad : 0); }, 0); }
  function reservas() { return (S.datos && S.datos.reservas) || []; }
  function reserva(id) { return reservas().filter(function (r) { return r.id === id; })[0]; }
  function activas() { return reservas().filter(function (r) { return r.estado !== 'Cancelada'; }); }
  function ordenar(a) { return a.slice().sort(function (x, y) { return (x.entrada + x.horaEntrada).localeCompare(y.entrada + y.horaEntrada); }); }
  function tipo(r) { return r.tipo || 'Alojamiento'; }
  // 2.7.0: Día / sala nuevo (con «Comidas» Sí/No: sin condiciones ni fianza) y hora por confirmar
  function diaNuevo(r) { return tipo(r) === 'Día / sala' && (r.comidas === 'Sí' || r.comidas === 'No'); }
  function sinFormulario(r) { return tipo(r) === 'Día / sala' && r.comidas === 'No'; }
  function hE(r) { return r.horaConfirmada === 'No' ? 'hora por confirmar' : (r.horaEntrada || ''); }
  function hS(r) { return r.horaConfirmada === 'No' ? 'hora por confirmar' : (r.horaSalida || ''); }
  /** 2.6.9: precio cerrado por persona y noche de la reserva (solo alojamiento). null = precios de Administración. */
  function precioCerrado(r) {
    if (!r || tipo(r) !== 'Alojamiento') return null;
    var g = r.grupoDatos || {};
    function n(v) { v = String(v == null ? '' : v).replace('€', '').replace(',', '.').trim(); return v === '' || isNaN(+v) ? null : +v; }
    var a = n(g.precioAdulto), b = n(g.precioNino);
    return a == null && b == null ? null : { a: a, n: b };
  }
  function esPasada(r) { return r.salida < hoyTxt(); }
  function pernoctan(r) { return (r.asignaciones || []).reduce(function (s, a) { return s + a.personas; }, 0); }
  /** Clases de color: estado, tipo, pasada y datos que faltan. */
  function clases(r) {
    var c = [];
    if (r.estado === 'Cancelada') c.push('cancelada');
    else if (tipo(r) === 'Bloqueo') c.push('bloqueo');
    else if (r.estado === 'Provisional') c.push('provisional');
    else if (tipo(r) === 'Día / sala') c.push('dia-sala');
    else c.push('confirmada');
    if (esPasada(r)) c.push('pasada');
    if (tipo(r) !== 'Bloqueo') { if (!r.telefono) c.push('sin-tel'); else if (!r.email) c.push('sin-email'); }
    return c.join(' ');
  }
  /** 2.41.0: aviso para la cocina (lo lee la app de Menús). Mientras el formulario está sin aplicar, lo que pide el grupo aún no ha llegado a la cocina. */
  function avisoCocina(r) { return r.estado === 'Cancelada' ? '' : String(r.avisoCocina || '').trim(); }
  function pideHorario(r) { var f = r.formulario; return r.estado !== 'Cancelada' && !!(f && f.estado === 'Recibido' && f.datos && f.datos.horarioEspecial === 'Sí'); }
  function etiquetaHorario(r) { return avisoCocina(r) ? '<span class="etiqueta horario">Horario especial</span> ' : pideHorario(r) ? '<span class="etiqueta horario">Pide horario especial</span> ' : ''; }
  function etiquetas(r) {
    var t = '';
    if (r.estado === 'Cancelada') t += '<span class="etiqueta cancelada">Cancelada</span> ';
    else if (r.estado === 'Provisional' && tipo(r) !== 'Bloqueo') t += '<span class="etiqueta provisional">Provisional</span> ';
    if (r.formulario && r.formulario.estado === 'Recibido' && r.estado !== 'Cancelada') t += '<span class="etiqueta form">Formulario recibido</span> ';
    t += etiquetaHorario(r);  // 2.41.0
    if (tipo(r) !== 'Alojamiento') t += '<span class="etiqueta tipo">' + esc(tipo(r)) + '</span> ';
    if (esPasada(r) && r.estado !== 'Cancelada') t += '<span class="etiqueta pasada">Pasada</span> ';
    if (tipo(r) !== 'Bloqueo') {
      if (!r.telefono) t += '<span class="etiqueta falta-tel">Sin teléfono</span> ';
      if (!r.email) t += '<span class="etiqueta falta-email">Sin email</span> ';
    }
    return t;
  }
  function rangoDias(r) {
    var a = aFecha(r.entrada), b = aFecha(r.salida);
    if (r.entrada === r.salida) return String(a.getDate());
    if (a.getMonth() === b.getMonth()) return a.getDate() + '-' + b.getDate();
    return a.getDate() + ' ' + MESES[a.getMonth()] + '-' + b.getDate() + ' ' + MESES[b.getMonth()];
  }
  function contactos() {
    var resp = {}, mails = {};
    ordenar(reservas()).forEach(function (r) {
      if (r.responsable) resp[r.responsable.trim().toLowerCase()] = { nombre: r.responsable.trim(), telefono: r.telefono || '', email: r.email || '' };
      if (r.email) mails[r.email.trim().toLowerCase()] = { email: r.email.trim(), nombre: r.responsable || '', telefono: r.telefono || '' };
    });
    return { resp: Object.keys(resp).map(function (k) { return resp[k]; }), mails: Object.keys(mails).map(function (k) { return mails[k]; }) };
  }

  // ---------------- Navegación ----------------
  var TITULOS = { calendario: 'Calendario', reservas: 'Reservas', nueva: 'Nueva reserva', editar: 'Editar reserva', reserva: 'Reserva', gestionar: 'Gestionar', ficha: 'Ficha de la reserva', ajustes: 'Ajustes', archivar: 'Archivar datos', opiniones: 'Opiniones', admin: 'Administración', servicios: 'Servicios y datos', hoja: 'Presupuesto', formulario: 'Formulario del grupo', reparto: 'Reparto de habitaciones', habitaciones: 'Hoja de habitaciones', contrato: 'Condiciones', historial: 'Historial y documentos', documento: 'Documento emitido' };
  function ruta() {
    var h = location.hash.replace(/^#\/?/, '');
    var q = {}, partes = h.split('?');
    (partes[1] || '').split('&').forEach(function (kv) { if (kv) { var p = kv.split('='); q[p[0]] = decodeURIComponent(p[1] || ''); } });
    var seg = partes[0].split('/');
    return { vista: seg[0] || 'calendario', id: seg[1] ? decodeURIComponent(seg[1]) : null, q: q, hash: location.hash };
  }
  function ir(h) { if (location.hash === '#/' + h) pintar(); else location.hash = '/' + h; }
  function reemplazar(h) { if (location.hash === '#/' + h) pintar(); else location.replace('#/' + h); }
  var historial = 0, ultimoHash = location.hash;
  function volver() { if (historial > 0 && history.length > 1) history.back(); else ir('calendario'); }
  /** 2.3.4: Pregunta antes de salir si la pantalla actual tiene cambios sin guardar. */
  function salirSiSinCambios(continuar, alSeguir) {
    if (typeof S.hayCambios !== 'function' || !S.hayCambios()) return continuar();
    modal('<p>Hay cambios sin guardar. ¿Salir sin guardar?</p><div class="fila-btns"><button class="btn borde" data-r="0">Seguir editando</button>' +
      '<button class="btn peligro" data-r="1">Salir sin guardar</button></div>',
      function (e, cerrar) {
        var b = e.target.closest('[data-r]'); if (!b) return;
        cerrar();
        if (b.dataset.r === '1') { S.hayCambios = null; continuar(); }
        else if (alSeguir) alSeguir();
      });
    if (alSeguir) $('#modal').addEventListener('click', function f(e) { if (e.target === this) { this.removeEventListener('click', f); alSeguir(); } });
  }
  /** 2.3.3: Destino al que vuelven «‹ Volver» y «Guardar» en las pantallas de trabajo de una reserva. */
  function destinoTrabajo(id, apPorDefecto) {
    var q = ruta().q || {}, idq = encodeURIComponent(id);
    if (q.desde === 'ficha') return 'reserva/' + idq;
    if (q.desde === 'hoja') return 'hoja/' + idq + '?modo=' + encodeURIComponent(q.modo || 'presupuesto') + (q.ap ? '&desde=gestionar&ap=' + encodeURIComponent(q.ap) : '');
    if (q.desde === 'habitaciones') return 'habitaciones/' + idq + (q.ap ? '?desde=gestionar&ap=' + encodeURIComponent(q.ap) : '');
    var ap = q.ap || apPorDefecto || '';
    return 'gestionar/' + idq + (ap ? '?abrir=' + encodeURIComponent(ap) : '');
  }
  // 1.9.0: «Volver» va abajo: en la barra de «Guardar» si la hay; si no, en una barra propia.
  function botonVolver() { return ''; }
  // 2.1.1: la barra de acciones («Volver», «Guardar»…) se ancla encima del menú, fuera de la zona que se desplaza,
  // para que no flote ni tape el contenido. Cada vista la sigue escribiendo dentro de #vista; aquí se mueve.
  (function anclarPie() {
    var app = $('#app'), menu = $('#menu');
    if (!app || !menu || !window.MutationObserver) return;
    new MutationObserver(function (ms) {
      // Solo cuando la vista añade algo (al mover la barra fuera también se produce un aviso, que se ignora)
      if (!ms.some(function (m) { return m.addedNodes.length; })) return;
      var nuevo = vista.querySelector('.pie-form');
      $$('#app > .pie-form').forEach(function (x) { if (x !== nuevo) x.remove(); });
      if (nuevo) app.insertBefore(nuevo, menu);
    }).observe(vista, { childList: true });
  })();
  function enlazarVolver(antes, destino, usarReplace) {
    S.alDescartar = antes || null;
    var pie = vista.querySelector('.pie-form') || $('#app > .pie-form');  // 2.1.1: puede estar ya anclada
    var b = '<button type="button" class="btn borde js-volver">‹ Volver</button>';
    if (pie) { if (!pie.querySelector('.js-volver')) pie.insertAdjacentHTML('afterbegin', b); }
    else vista.insertAdjacentHTML('beforeend', '<div class="pie-form pie-volver">' + b + '</div>');
    $$('.js-volver').forEach(function (x) {
      x.onclick = function () {
        salirSiSinCambios(function () {
          S.alDescartar = null;
          if (antes) antes();
          if (destino) { if (usarReplace) reemplazar(destino); else ir(destino); }
          else volver();
        });
      };
    });
  }

  function aplicarVersion() { if (S.versionNueva && !S.pend && !editando() && $('#modal').hidden) { S.versionNueva = false; location.reload(); } }
  function pintar() {
    if (S.versionNueva) setTimeout(aplicarVersion, 300);
    ultimoHash = location.hash;
    if (!S.clave) return pintarLogin();
    if (!S.datos) return;
    S.hayCambios = null;
    S.alDescartar = null;
    $$('#app > .pie-form').forEach(function (x) { x.remove(); });
    var r = ruta();
    if (r.vista === 'calendario' || r.vista === 'reservas') S.origenFicha = r.vista;
    if (S.reab && !(r.id === S.reab.id && (r.vista === 'editar' || r.vista === 'servicios'))) cerrarReapertura();  // 2.38.0
    $('#menu').hidden = false; $('#btnRecargar').hidden = false;
    var enBusq = r.vista === 'calendario' || r.vista === 'reservas'; // 2.7.1
    if ($('#btnBuscar')) { $('#btnBuscar').hidden = !enBusq; $('#btnBuscar').classList.toggle('activo', !!(enBusq && S.buscando)); } // 2.7.1
    $('#tituloVista').textContent = TITULOS[r.vista] || '';
    document.body.setAttribute('data-vista', r.vista);
    $$('.menu button').forEach(function (b) {
      b.classList.toggle('activo', b.dataset.ir === r.vista || (b.dataset.ir === 'reservas' && (r.vista === 'reserva' || r.vista === 'gestionar' || r.vista === 'ficha' || r.vista === 'servicios' || r.vista === 'hoja' || r.vista === 'formulario' || r.vista === 'reparto' || r.vista === 'habitaciones' || r.vista === 'contrato' || r.vista === 'historial' || r.vista === 'documento')) || (b.dataset.ir === 'ajustes' && r.vista === 'admin'));
    });
    vista.scrollTop = 0; window.scrollTo(0, 0);
    switch (r.vista) {
      case 'reservas': return pintarReservas();
      case 'reserva': return pintarDetalle(r.id);
      case 'gestionar': return pintarGestionar(r.id);
      case 'ficha': return pintarHojaFicha(r.id);
      case 'nueva': return pintarFormulario(null, r.q);
      case 'editar': return pintarFormulario(r.id, r.q);
      case 'ajustes': return pintarAjustes();
      case 'admin': return pintarAdmin();
      case 'archivar': return pintarArchivar();  // 2.11.0
      case 'opiniones': return pintarOpiniones();  // 2.24.0
      case 'servicios': return pintarServicios(r.id);
      case 'hoja': return pintarHoja(r.id, r.q.modo);
      case 'formulario': return pintarFormularioRecibido(r.id);
      case 'reparto': return pintarReparto(r.id);
      case 'habitaciones': return pintarHojaHab(r.id);
      case 'contrato': return pintarContrato(r.id);
      case 'historial': return pintarHistorial(r.id);  // 2.10.0
      case 'documento': return pintarDocumento(r.id, r.q.e);
      default: return pintarCalendario();
    }
  }

  // ---------------- Login ----------------
  function pintarLogin(msg) {
    document.body.setAttribute('data-vista', 'login');
    $('#menu').hidden = true; $('#btnRecargar').hidden = true;
    if ($('#btnBuscar')) $('#btnBuscar').hidden = true; // 2.7.1
    $('#tituloVista').textContent = 'Acceso';
    var gestores = C.GESTORES || [];
    var elegido = lsGet('gestor') || '';
    vista.innerHTML =
      '<div class="login"><img class="logo" src="icons/icon-192.png" alt="">' +
      '<h1>' + esc(C.NOMBRE_CASA || 'Casa') + '</h1><p class="sub">' + esc(C.SUBTITULO || '') + ' · Gestión de ocupación</p>' +
      '<div class="tarjeta"><label class="campo"><span>¿Quién eres?</span></label><div class="chips" id="lGestores">' +
      gestores.map(function (g) { return '<button type="button" class="chip' + (g === elegido ? ' activo' : '') + '">' + esc(g) + '</button>'; }).join('') +
      '</div><label class="campo" style="margin-top:12px"><span>Tu clave</span><input class="entrada" id="lClave" type="password" inputmode="numeric" autocomplete="current-password" placeholder="' + (DEMO ? 'En demostración: demo' : 'Clave personal') + '"></label>' +
      '<p class="error-txt" id="lError">' + esc(msg || '') + '</p>' +
      '<button class="btn ancho" id="lEntrar" style="margin-top:14px">Entrar</button></div>' +
      '<p class="sub" style="text-align:center;font-size:12px;margin-top:14px">Versión ' + VERSION + ' · ' + VERSION_FECHA + '</p></div>';
    $('#lGestores').onclick = function (e) {
      var b = e.target.closest('.chip'); if (!b) return;
      $$('.chip', this).forEach(function (c) { c.classList.remove('activo'); });
      b.classList.add('activo'); elegido = b.textContent;
    };
    if (DEMO) $('#lClave').value = 'demo';
    function entrar() {
      var clave = $('#lClave').value.trim();
      if (!elegido) return ($('#lError').textContent = 'Indica quién eres.');
      if (!clave) return ($('#lError').textContent = 'Escribe tu clave.');
      S.clave = clave; S.gestor = elegido;
      cargando(true);
      cargarTodo().then(function () {
        lsSet('clave', clave); lsSet('gestor', elegido);
        if (!location.hash || location.hash === '#/') location.hash = '/calendario'; else pintar();
      }).catch(function (e) {
        S.clave = null;
        $('#lError').textContent = e.codigo === 'CLAVE' ? 'Clave incorrecta para ' + elegido + '.' : (e.message || 'No se pudo conectar. Revisa la dirección API_URL de config.js.');
      }).then(function () { cargando(false); });
    }
    $('#lEntrar').onclick = entrar;
    $('#lClave').onkeydown = function (e) { if (e.key === 'Enter') entrar(); };
  }
  function salir(msg) { lsDel('clave'); lsDel('cache'); S.clave = null; S.datos = null; S.buscando = false; S.busq = ''; pintarLogin(msg); } // 2.7.1

  // ---------------- 2.7.1 · Buscar reservas (grupo, responsable, teléfono y correo) ----------------
  function normTxt(s) {
    var t = String(s == null ? '' : s).toLowerCase();
    return t.normalize ? t.normalize('NFD').replace(/[\u0300-\u036f]/g, '') : t;
  }
  function soloDig(s) { return String(s == null ? '' : s).replace(/\D/g, ''); }
  function buscarReservas(txt) {
    var q = normTxt(txt).trim(), qDig = soloDig(txt);
    if (!q && !qDig) return [];
    var palabras = q ? q.split(/\s+/) : [], hoy = hoyTxt();
    var res = reservas().filter(function (r) {
      var texto = normTxt([r.grupo, r.responsable, r.email].join(' '));
      var tel = soloDig(r.telefono);
      if (!palabras.length) return qDig && tel.indexOf(qDig) >= 0;
      return palabras.every(function (p) {
        var pd = soloDig(p);
        if (pd && pd === p) return tel.indexOf(pd) >= 0 || texto.indexOf(p) >= 0;
        return texto.indexOf(p) >= 0;
      });
    });
    var prox = ordenar(res.filter(function (r) { return r.salida >= hoy; }));
    var pas = ordenar(res.filter(function (r) { return r.salida < hoy; })).reverse();
    return prox.concat(pas);
  }
  function htmlResultadosBusqueda() {
    var q = String(S.busq || '').trim();
    if (!q) return '<div class="vacio">Escribe para buscar en todas las reservas (también pasadas y canceladas).</div>';
    var lista = buscarReservas(q);
    return '<p class="sub busq-cuenta">' + (lista.length ? (lista.length + (lista.length === 1 ? ' reserva encontrada' : ' reservas encontradas')) : 'Ninguna reserva coincide') + '</p>' +
      (lista.length ? lista.map(tarjetaReserva).join('') : '<div class="vacio">No hay resultados para «' + esc(q) + '».</div>');
  }
  function pintarBuscador() {
    vista.innerHTML =
      '<div class="busq-caja"><div class="busq-fila">' +
      '<input class="entrada" type="search" id="bTexto" value="' + esc(S.busq) + '" placeholder="Grupo, responsable, teléfono o correo…" autocomplete="off">' +
      '<button type="button" class="btn borde busq-cerrar" id="bCerrar">Cerrar</button></div></div>' +
      '<div id="bRes">' + htmlResultadosBusqueda() + '</div>';
    enlazarTarjetas();
    var inp = $('#bTexto');
    inp.oninput = function () {
      S.busq = inp.value;
      $('#bRes').innerHTML = htmlResultadosBusqueda();
      enlazarTarjetas();
    };
    inp.onkeydown = function (e) { if (e.key === 'Escape') { S.buscando = false; S.busq = ''; pintar(); } };
    $('#bCerrar').onclick = function () { S.buscando = false; S.busq = ''; pintar(); };
  }
  function abrirCerrarBuscador() {
    var v = ruta().vista;
    if (v !== 'calendario' && v !== 'reservas') return;
    S.buscando = !S.buscando;
    if (!S.buscando) S.busq = '';
    pintar();
    if (S.buscando && $('#bTexto')) { var el = $('#bTexto'); el.focus(); try { el.setSelectionRange(el.value.length, el.value.length); } catch (e) {} }
  }

  // ---------------- Calendario (franjas por semana) ----------------
  function pintarCalendario() {
    if (S.buscando) return pintarBuscador(); // 2.7.1
    var hoy = new Date();
    if (!S.mes) S.mes = new Date(hoy.getFullYear(), hoy.getMonth(), 1);
    var m = S.mes, primero = new Date(m.getFullYear(), m.getMonth(), 1);
    var inicio = new Date(primero); inicio.setDate(1 - ((primero.getDay() + 6) % 7));
    var hoyT = hoyTxt();
    var acts = ordenar(activas().filter(function (r) { return r.salida >= hoyT; }));
    var canc = reservas().filter(function (r) { return r.estado === 'Cancelada' && r.salida >= hoyT; });
    var semanas = '';
    for (var w = 0; w < 6; w++) {
      var lunes = new Date(inicio); lunes.setDate(inicio.getDate() + w * 7);
      if (w >= 4 && lunes.getMonth() !== m.getMonth() && lunes > primero) break;
      var dias = [];
      for (var i = 0; i < 7; i++) { var d = new Date(lunes); d.setDate(lunes.getDate() + i); dias.push(aTexto(d)); }
      var ini = dias[0], fin = dias[6];
      // Celdas de días
      var celdas = dias.map(function (t, i) {
        var d = aFecha(t);
        var cs = t >= hoyT ? canc.filter(function (r) { return t >= r.entrada && t <= r.salida; }) : [];
        var cls = 'cdia' + (d.getMonth() !== m.getMonth() ? ' fuera' : '') + (t === hoyT ? ' hoy' : '') + (t < hoyT ? ' pasado' : '') + (i >= 5 ? ' fsem' : '');
        return '<button class="' + cls + '" style="grid-column:' + (i + 1) + ';grid-row:1/-1" data-f="' + t + '"' +
          (cs.length ? ' title="Cancelada: ' + esc(cs.map(function (r) { return r.grupo; }).join(', ')) + '"' : '') + '>' +
          '<span class="n">' + d.getDate() + '</span>' + (cs.length ? '<span class="marca-canc" aria-label="Reserva cancelada">✕</span>' : '') + '</button>';
      }).join('');
      // Franjas
      var segs = acts.filter(function (r) { return r.entrada <= fin && r.salida >= ini; }).map(function (r) {
        var a = r.entrada < ini ? 0 : dias.indexOf(r.entrada), b = r.salida > fin ? 6 : dias.indexOf(r.salida);
        return { r: r, a: a, b: b, empieza: r.entrada >= ini, acaba: r.salida <= fin };
      });
      var carriles = [], ocultos = [0, 0, 0, 0, 0, 0, 0];
      segs.forEach(function (s) {
        var c = 0; while (carriles[c] && carriles[c].some(function (o) { return !(s.b < o.a || s.a > o.b); })) c++;
        (carriles[c] = carriles[c] || []).push(s); s.c = c;
      });
      var MAXC = 3;
      var franjas = segs.map(function (s) {
        if (s.c >= MAXC) { for (var k = s.a; k <= s.b; k++) ocultos[k]++; return ''; }
        var r = s.r;
        var corta = s.b - s.a < 1;
        var txt = (s.empieza && !corta && tipo(r) !== 'Bloqueo' ? (r.horaConfirmada === 'No' ? '' : '<b>' + esc(r.horaEntrada) + '</b> ') : '') + esc(r.grupo) +
                  (s.acaba && !corta && tipo(r) !== 'Bloqueo' && r.entrada !== r.salida && r.horaConfirmada !== 'No' ? ' <b>→' + esc(r.horaSalida) + '</b>' : '');
        return '<button class="franja ' + clases(r) + (s.empieza ? ' ini' : '') + (s.acaba ? ' fin' : '') + '" data-id="' + esc(r.id) + '" ' +
          'style="grid-column:' + (s.a + 1) + '/' + (s.b + 2) + ';grid-row:' + (s.c + 2) + '" title="' + esc(r.grupo + ' · ' + legible(r.entrada) + ' ' + hE(r) + ' → ' + legible(r.salida) + ' ' + hS(r)) + '">' +
          '<span class="punto"></span><span class="t">' + txt + '</span></button>';
      }).join('');
      var mas = ocultos.map(function (n, i) { return n ? '<span class="mas" style="grid-column:' + (i + 1) + ';grid-row:' + (MAXC + 2) + '">+' + n + '</span>' : ''; }).join('');
      semanas += '<div class="semana" style="grid-template-rows:22px repeat(' + Math.max(1, Math.min(carriles.length, MAXC)) + ',auto)' + (ocultos.some(Boolean) ? ' 16px' : '') + ' minmax(4px, 1fr)">' + celdas + franjas + mas + '</div>';
    }
    vista.innerHTML =
      '<div class="cal-solo">' +
      '<div class="mes-cab"><div class="mes-nav"><button class="icono" id="cAnt" aria-label="Mes anterior">‹</button>' +
      '<div class="mes-centro"><h2>' + esc(nombreMes(m)) + '</h2>' +
      '<button class="hoy-btn" id="cHoy">Hoy</button></div>' +
      '<button class="icono" id="cSig" aria-label="Mes siguiente">›</button></div></div>' +
      '<div class="dias-sem"><div>L</div><div>M</div><div>X</div><div>J</div><div>V</div><div>S</div><div>D</div></div>' +
      '<div id="rejilla">' + semanas + '</div><p class="coc-aviso" id="cocAviso" hidden></p></div>' +
      '<div class="cal-accesos"><button class="btn sec" data-acc="proximas">Próximas</button><button class="btn sec" data-acc="findes">Fines de semana</button></div>';
    ponerCocina(); pedirCocina();  // 2.13.0
    $$('.cal-accesos [data-acc]').forEach(function (b) { b.onclick = function () { S.filtro = b.dataset.acc; ir('reservas'); }; });
    $('#cAnt').onclick = function () { S.mes = new Date(m.getFullYear(), m.getMonth() - 1, 1); pintarCalendario(); };
    $('#cSig').onclick = function () { S.mes = new Date(m.getFullYear(), m.getMonth() + 1, 1); pintarCalendario(); };
    if ($('#cHoy')) $('#cHoy').onclick = function () { S.mes = null; pintarCalendario(); };
    $('#rejilla').onclick = function (e) {
      var f = e.target.closest('.franja');
      if (f) return ir('reserva/' + encodeURIComponent(f.dataset.id));
      var b = e.target.closest('.cdia'); if (b) hojaDia(b.dataset.f);
    };
    // Deslizar a izquierda/derecha para cambiar de mes
    var x0 = null;
    $('#rejilla').addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; }, { passive: true });
    $('#rejilla').addEventListener('touchend', function (e) {
      if (x0 === null) return; var dx = e.changedTouches[0].clientX - x0; x0 = null;
      if (Math.abs(dx) > 60) (dx < 0 ? $('#cSig') : $('#cAnt')).click();
    }, { passive: true });
  }

  // ---------------- 2.13.0 (D60) · Cobertura de cocina: la da la app de Menús y aquí solo se enseña ----------------
  var COC = {
    ok: ['Cocina cubierta', '<circle cx="8" cy="8" r="8" fill="#1F7A45"/><path d="M4.3 8.3l2.6 2.6 4.8-5.4" fill="none" stroke="#fff" stroke-width="2"/>'],
    parte: ['Cocina cubierta en parte', '<path d="M8 .6L16 15.2H0z" fill="#E8A317"/><path d="M8 5.4v4.8M8 11.6v1.9" stroke="#2B1D00" stroke-width="1.9"/>'],
    no: ['Cocina sin cubrir', '<circle cx="8" cy="8" r="8" fill="#B42318"/><path d="M5 5l6 6M11 5l-6 6" stroke="#fff" stroke-width="2"/>']
  };
  function marcaCocina(c) { return '<span class="coc" role="img" title="' + COC[c][0] + '" aria-label="' + COC[c][0] + '"><svg viewBox="0 0 16 16" aria-hidden="true">' + COC[c][1] + '</svg></span>'; }
  /** ok: todos los servicios con cocinera confirmada · no: ninguno · parte: algunos · '': ese día no hay. */
  function estadoCocina(f) {
    var l = (S.cocina && S.cocina.dias && f >= hoyTxt() && S.cocina.dias[f]) || [], n = l.filter(function (x) { return x.estado === 'confirmado'; }).length;
    return !l.length ? '' : n === l.length ? 'ok' : n ? 'parte' : 'no';
  }
  function ponerCocina() {
    $$('#rejilla .cdia').forEach(function (b) {
      var v = b.querySelector('.coc'), c = estadoCocina(b.dataset.f);
      if (v) v.remove();
      if (c) b.querySelector('.n').insertAdjacentHTML('afterend', marcaCocina(c));
    });
    var a = $('#cocAviso');
    if (a) { a.hidden = !(S.cocina && S.cocina.error); a.textContent = 'Cocina: ahora no se pueden leer los turnos de Menús.'; }
  }
  /** Pide los turnos por detrás, como mucho una vez por minuto. Si falla, el calendario sigue igual, sin marcas. */
  function pedirCocina() {
    if (S.sinConexion || S.pidiendoCocina || (S.cocina && Date.now() - S.cocina.t < 60000)) return;
    var fresco = !S.cocina;
    S.pidiendoCocina = true;
    usarDB(function () { return DB.coberturaCocina(fresco); })
      .then(function (d) { S.cocina = { t: Date.now(), dias: d.dias || {} }; }, function () { S.cocina = { t: Date.now(), error: true }; })
      .then(function () { S.pidiendoCocina = false; ponerCocina(); });
  }
  function htmlCocinaDia(f) {
    if (!estadoCocina(f)) return '';
    return '<div class="coc-dia"><b>Cocina</b>' + S.cocina.dias[f].map(function (x) {
      var n = x.cocineras.map(function (c) { return esc(c || 'Sin nombre'); });
      var t = x.estado === 'libre' ? 'sin cocinera' : x.estado === 'conflicto' ? n.join(' y ') + ' · falta elegir' : x.estado === 'pendiente' ? n[0] + ' · pendiente de confirmar' : n[0];
      return '<p>' + marcaCocina(x.estado === 'confirmado' ? 'ok' : 'no') + '<span>' + (x.turno === 'comida' ? 'Comida' : 'Cena') + ': <b>' + t + '</b></span></p>';
    }).join('') + '</div>';
  }

  /** Hoja con todo lo de un día (también lo cancelado) y botón de nueva reserva. */
  function hojaDia(f) {
    var lista = ordenar(reservas().filter(function (r) { return f >= r.entrada && f <= r.salida; }));
    var tf = diaSemana(f); tf = tf.charAt(0).toUpperCase() + tf.slice(1);
    modal('<p style="margin-bottom:10px"><b>' + esc(tf) + '</b></p>' + htmlCocinaDia(f) +
      (lista.length ? lista.map(function (r) {
        return '<button class="linea-dia ' + clases(r) + '" data-id="' + esc(r.id) + '"><span class="punto"></span><span><b>' + esc(r.grupo) + '</b><br>' +
          '<small>' + (r.horaConfirmada === 'No' ? '' : esc(r.horaEntrada) + ' ') + legible(r.entrada) + ' → ' + (r.horaConfirmada === 'No' ? '' : esc(r.horaSalida) + ' ') + legible(r.salida) + (r.horaConfirmada === 'No' ? ' · hora por confirmar' : '') + (avisoCocina(r) ? '<br>Comidas: <b>' + esc(avisoCocina(r)) + '</b>' : '') + '</small> ' + etiquetas(r) + '</span></button>';
      }).join('') : '<p class="sub">Día libre.</p>') +
      '<div class="fila-btns" style="margin-top:12px"><button class="btn borde" data-r="0">Cerrar</button>' +
      (f >= hoyTxt() ? '<button class="btn" data-r="nueva">Nueva reserva este día</button>' : '') + '</div>',
      function (e, cerrar) {
        var l = e.target.closest('.linea-dia'); if (l) { cerrar(); return ir('reserva/' + encodeURIComponent(l.dataset.id)); }
        var b = e.target.closest('[data-r]'); if (!b) return;
        cerrar(); if (b.dataset.r === 'nueva') ir('nueva?fecha=' + f);
      });
  }

  /** Atajo «✓ Confirmar» (en la ficha) para provisionales futuras: abre la edición ya marcada como Confirmada. */
  function puedeConfirmar(r) { return r.estado === 'Provisional' && tipo(r) !== 'Bloqueo' && !esPasada(r); }

  function tarjetaReserva(r) {
    var f = aFecha(r.entrada);
    return '<button class="reserva ' + clases(r) + '" data-id="' + esc(r.id) + '">' +
      '<div class="fecha"><span class="d">' + f.getDate() + '</span><span class="m">' + MESES[f.getMonth()] + '</span></div>' +
      '<div class="info"><b>' + esc(r.grupo) + '</b>' +
      '<span class="sub">' + legible(r.entrada) + ' → ' + legible(r.salida) + (tipo(r) === 'Alojamiento' ? ' · ' + noches(r) + ' noche' + (noches(r) === 1 ? '' : 's') : '') + '</span><br>' +
      (tipo(r) !== 'Bloqueo' ? '<span class="sub">' + (r.personas || 0) + ' personas' + (r.responsable ? ' · ' + esc(r.responsable) : '') + '</span><br>' : '') +
      etiquetas(r) + '</div></button>';
  }
  function enlazarTarjetas() {
    $$('.reserva[data-id]').forEach(function (b) { b.onclick = function () { ir('reserva/' + encodeURIComponent(b.dataset.id)); }; });
  }

  // ---------------- Reservas: listas, relación y fines de semana ----------------
  function pintarReservas() {
    if (S.buscando) return pintarBuscador(); // 2.7.1
    var seg = '<div class="segmento cuatro" id="lFiltro">' +
      [['proximas', 'Próximas'], ['pasadas', 'Pasadas'], ['relacion', 'Lista reservas'], ['findes', 'Fines de semana']].map(function (x) {
        return '<button data-f="' + x[0] + '" class="' + (S.filtro === x[0] ? 'activo' : '') + '">' + x[1] + '</button>';
      }).join('') + '</div>';
    var cuerpo = S.filtro === 'relacion' ? htmlRelacion() : S.filtro === 'findes' ? htmlFindes() : htmlLista();
    vista.innerHTML = avisoOpinion() + avisoArchivar() + seg + cuerpo;
    enlazarAvisoArchivar();
    $('#lFiltro').onclick = function (e) { var b = e.target.closest('button'); if (b) { S.filtro = b.dataset.f; pintarReservas(); } };
    if ($('#lCanc')) $('#lCanc').onchange = function () { S.verCanceladas = this.checked; pintarReservas(); };
    if ($('#rModo')) $('#rModo').onclick = function (e) { var b = e.target.closest('button'); if (b) { S.relModo = b.dataset.m; pintarReservas(); } };
    if ($('#rPend')) $('#rPend').onclick = function (e) { var b = e.target.closest('button'); if (b) { S.relPend = b.dataset.p === '1'; pintarReservas(); } };  // 2.14.0
    if ($('#rDesde')) $('#rDesde').onchange = function () { S.relDesde = this.value; pintarReservas(); };
    if ($('#rHasta')) $('#rHasta').onchange = function () { S.relHasta = this.value; pintarReservas(); };
    if ($('#fTodos')) $('#fTodos').onchange = function () { S.findesTodos = this.checked; pintarReservas(); };
    if ($('#rPdf')) $('#rPdf').onclick = function () { sacarPdf(htmlRelacionDoc(), tituloRelacion() + ' · Casa María Madre'); };
    if ($('#rCopiar')) $('#rCopiar').onclick = function () { if (S.relPend) avisarCopia(copiarReservas()); else pedirCopia(); };  // 2.14.0: con «Con algo pendiente» se copia justo lo que se ve
    $$('.findes [data-f]').forEach(function (b) { b.onclick = function () { ir('nueva?fecha=' + b.dataset.f + '&salida=' + b.dataset.s); }; });
    $$('.rel-item[data-id]').forEach(function (b) { b.onclick = function () { ir('reserva/' + encodeURIComponent(b.dataset.id)); }; });
    enlazarTarjetas();
  }

  function htmlLista() {
    var hoy = hoyTxt();
    var lista = reservas().filter(function (r) {
      if (r.estado === 'Cancelada' && !S.verCanceladas) return false;
      return S.filtro === 'proximas' ? r.salida >= hoy : r.salida < hoy;
    });
    lista = ordenar(lista); if (S.filtro === 'pasadas') lista.reverse();
    return '<label class="sub check"><input type="checkbox" id="lCanc"' + (S.verCanceladas ? ' checked' : '') + '> Mostrar canceladas</label>' +
      (lista.length ? lista.map(tarjetaReserva).join('') : '<div class="vacio">No hay reservas ' + (S.filtro === 'proximas' ? 'próximas' : 'pasadas') + '.</div>');
  }

  // ---------------- 2.14.0 (D61) · «Con algo pendiente»: retrasos y datos importantes que faltan ----------------
  var DIAS_RETRASO = 7;
  var MESES_CERCA = 3;                    // 2.14.1: personas, servicios y condiciones sin enviar solo cuentan a estos meses o menos de la entrada
  var TERMINADAS_DESDE = '';              // 2.14.2: vacío = las terminadas no salen. Con una fecha (AAAA-MM-DD), salen las que acabaron desde ese día y siguen sin cerrar
  /** Motivos por los que una reserva necesita atención. Vacío = al día (o bloqueo, o cancelada). */
  function motivosPendientes(r) {
    if (r.estado === 'Cancelada' || tipo(r) === 'Bloqueo') return [];
    var M = [], hoy = hoyTxt(), P = {};
    pasosReserva(r).forEach(function (p) { P[p.id] = p; });
    function hace(n) { return 'hace ' + n + (n === 1 ? ' día' : ' días'); }
    function esMarca(m) { return /^\d{4}-\d{2}-\d{2}/.test(String(m || '')); }
    var fi = r.firma, f = r.formulario;

    // Terminada: solo cuenta lo que falta para cerrarla
    if (r.salida < hoy) {
      if (!TERMINADAS_DESDE || r.salida < TERMINADAS_DESDE) return M;
      var liq = marcaDoc(r, 'Liquidación enviada', 'Liquidación: marcada');
      if (!liq.enviado) M.push('Falta la liquidación (terminó ' + hace(diasDesde(r.salida, hoy)) + ')');
      if (P.cobro.comprobar) M.push('Comprobante del pago por revisar');
      else if (!P.cobro.cobrado && liq.enviado) {
        var dL = diasDesde(liq.b.fecha, hoy), plazo = parseInt(cfg('pago.dias_despues'), 10);
        if (dL > (plazo > 0 ? plazo : 5)) M.push('Liquidación enviada ' + hace(dL) + ', sin cobrar');
      }
      if (P.cobro.devolver) M.push('Fianza por devolver');
      return M;
    }

    // Datos
    var lim = aFecha(hoy); lim.setMonth(lim.getMonth() + MESES_CERCA);
    var cerca = r.entrada <= aTexto(lim);
    var comidas = tipo(r) === 'Alojamiento' || r.comidas === 'Sí';
    if (cerca && !(Number(r.personas) > 0) && /^0\b/.test(textoPersonas(r))) M.push('Falta el número de personas');
    if (cerca && comidas && !(r.servicios || []).some(function (x) { return SALAS.indexOf(x.servicio) < 0; })) M.push('Faltan los servicios');
    if (!String(r.responsable || '').trim()) M.push('Falta el responsable');
    if (!String(r.telefono || '').trim()) M.push('Falta el teléfono');

    // Condiciones: se cuenta desde que se creó el enlace (reenviar no pone el plazo a cero)
    if (P.presupuesto && P.presupuesto.conFirma && !P.presupuesto.firmado && (P.presupuesto.enviado || cerca)) {
      var env = P.presupuesto.enviado, cEnv = ultimaNota(r, ['Contrato enviado', 'Contrato: enlace creado']);
      var desde = env ? (esMarca(fi.creadoEl) ? fi.creadoEl : cEnv && cEnv.fecha) : r.creadoEl;
      var dC = diasDesde(desde, hoy);
      if (!esMarca(desde)) M.push(env ? 'Condiciones sin firmar' : 'Condiciones sin enviar');
      else if (dC >= DIAS_RETRASO) M.push(env ? 'Condiciones enviadas ' + hace(dC) + ', sin firmar' : 'Condiciones sin enviar (reserva creada ' + hace(dC) + ')');
    }
    // Fianza
    if (P.fianza && P.fianza.e === 'aviso') M.push(fi && fi.comprobante ? 'Comprobante de la fianza por revisar' : 'Fianza sin pagar, 7 días o más desde la firma');
    // Confirmación
    if (r.estado === 'Provisional') {
      if (P.confirmacion.e === 'aviso') M.push('Falta confirmar la reserva');
      else if (hoy >= fechaAviso(r.entrada)) M.push(hoy >= r.entrada ? 'Ya ha empezado y sigue provisional' : 'Sigue provisional a un mes de la entrada');
    }
    // Formulario
    if (f && f.estado === 'Recibido') M.push('Formulario recibido, sin revisar');
    else if (P.formulario && P.formulario.e !== 'ok' && hoy <= r.entrada) {
      var conForm = comidas || (r.comidas !== 'No' && (r.servicios || []).length);
      if (!f || P.formulario.falta) { if (conForm && r.estado === 'Confirmada' && hoy >= fechaAvisoForm(r.entrada)) M.push('Formulario sin enviar'); }
      else {
        var fEnv = ultimaNota(r, ['Formulario: enlace creado']) || ultimaNota(r, ['Formulario: enlace']);
        var dF = fEnv ? diasDesde(fEnv.fecha, hoy) : 0;
        if (!fEnv) M.push('Formulario sin respuesta');
        else if (dF >= DIAS_RETRASO) M.push('Formulario enviado ' + hace(dF) + ', sin respuesta');
      }
    }
    // Habitaciones
    var H = P.habitaciones;
    if (H && H.e === 'aviso') M.push(H.txt.indexOf('el grupo cambió') >= 0 ? 'El grupo cambió su formulario: revisar habitaciones' : H.txt.replace(' · revisar', ''));
    else if (H && H.e !== 'ok' && ((f && f.estado === 'Aplicado') || hoy >= sumaDias(r.entrada, -7))) M.push('Sin reparto de habitaciones');
    return M;
  }
  function tituloRelacion() { return S.relPend ? 'Reservas con algo pendiente' : 'Lista de reservas'; }

  /** Relación cronológica con el formato habitual de la casa, mejorado. 2.14.3: la misma lista (#relacion) es la que se imprime; no hay otro diseño para el PDF. */
  function datosRelacion(d1, d2) {
    var rango = S.relModo === 'rango';
    // «Próximas y en curso»: las que aún no han terminado (salida hoy o después). «Entre fechas» permite ver las pasadas.
    var desde = rango ? (S.relDesde || '') : hoyTxt(), hasta = rango && S.relHasta ? S.relHasta : '9999-12-31';
    if (d1 != null) { desde = d1; hasta = d2; }
    var hoy = hoyTxt(), pend = S.relPend && d1 == null, cierre = [];
    var lista = ordenar(reservas().filter(function (r) { return (r.salida >= desde || (pend && !rango)) && r.entrada <= hasta; }));
    if (pend) {  // 2.14.0 (D61): solo las que llevan retraso o no tienen algún dato importante; las terminadas sin cerrar, aparte y primero
      lista = lista.filter(function (r) { return motivosPendientes(r).length; });
      cierre = lista.filter(function (r) { return r.salida < hoy; });
      lista = lista.filter(function (r) { return r.salida >= hoy; });
    }
    var grupos = cierre.length ? [{ k: 'cierre', mes: 'Terminadas sin cerrar', anio: '', cierre: true, items: cierre }] : [], actual = null;
    lista.forEach(function (r) {
      var k = r.entrada.slice(0, 7);
      if (!actual || actual.k !== k) { actual = { k: k, mes: MESES_L[+k.slice(5, 7) - 1], anio: k.slice(0, 4), items: [] }; grupos.push(actual); }
      actual.items.push(r);
    });
    return grupos;
  }
  /** 2.14.3: horas, noches, habitaciones y alergias de cada reserva (solo lo que consta). Sale igual en pantalla, en el PDF y al copiar. */
  function estanciaRelacion(r) {
    if (tipo(r) === 'Bloqueo') return '';
    var P = [], aloj = tipo(r) === 'Alojamiento', nHabs = (r.asignaciones || []).length;
    if (r.horaConfirmada === 'No') P.push('Hora por confirmar');
    else {
      if (hE(r)) P.push('Entrada ' + hE(r));
      if (hS(r)) P.push('Salida ' + hS(r));
    }
    if (aloj && noches(r) > 0) P.push(noches(r) + (noches(r) === 1 ? ' noche' : ' noches'));
    if (aloj && nHabs) P.push(nHabs + ' hab.');
    var fDat = r.formulario && r.formulario.datos;
    var aler = (r.alergias && r.alergias.length) ? r.alergias : ((fDat && fDat.alergias) || []);
    if (!r.archivado && aler.length) P.push(aler.length + ' con alergias');
    if (avisoCocina(r)) P.push('Horario especial de comidas: ' + avisoCocina(r));  // 2.41.0
    return P.map(esc).join(' · ');
  }
  function lineaRelacion(r) {
    var partes = [];
    if (tipo(r) !== 'Bloqueo') {
      if (r.responsable) partes.push(esc(r.responsable));
      if (r.personas) partes.push(r.personas + ' pers.');
      partes.push(r.telefono ? esc(r.telefono) : '<span class="falta">sin teléfono</span>');
      partes.push(r.email ? esc(r.email) : '<span class="falta-m">sin email</span>');
    }
    var estado = r.estado === 'Cancelada' ? ' <span class="r-canc">CANCELADA</span>' :
                 (r.estado === 'Provisional' && tipo(r) !== 'Bloqueo') ? ' <span class="r-prov">PROVISIONAL</span>' : '';
    if (etiquetaHorario(r)) estado += ' <span class="r-prov">' + (avisoCocina(r) ? 'HORARIO ESPECIAL' : 'PIDE HORARIO ESPECIAL') + '</span>';  // 2.41.0
    var tipoTxt = tipo(r) === 'Día / sala' ? ' <span class="r-tipo">(sin alojamiento)</span>' : '';
    return { dias: rangoDias(r), titulo: esc(r.grupo), negrita: tipo(r) === 'Bloqueo', estado: estado, tipo: tipoTxt,
             detalle: partes.join(' · '), estancia: estanciaRelacion(r), motivos: S.relPend ? motivosPendientes(r).map(esc).join(' · ') : '', obs: r.observaciones ? esc(r.observaciones) : '', cancelada: r.estado === 'Cancelada', id: r.id };
  }
  function htmlRelacion() {
    var grupos = datosRelacion();
    var cuerpo = grupos.map(function (g) {
      return '<h4 class="rel-mes">' + g.mes + ' <small>' + g.anio + '</small></h4>' + g.items.map(function (r) {
        var l = lineaRelacion(r);
        return '<button class="rel-item' + (l.cancelada ? ' rel-cancelada' : '') + '" data-id="' + esc(l.id) + '">' +
          '<span class="rel-dias">' + l.dias + ':</span> <span class="rel-tit' + (l.negrita ? ' negrita' : '') + '">' + l.titulo + '</span>' + l.tipo + l.estado +
          (l.detalle ? '<br><span class="rel-det">' + l.detalle + '</span>' : '') +
          (l.estancia ? '<br><span class="rel-det">' + l.estancia + '</span>' : '') +
          (l.motivos ? '<br><span class="rel-mot">⚠ ' + l.motivos + '</span>' : '') +
          (l.obs ? '<br><span class="rel-obs">' + l.obs + '</span>' : '') + '</button>';
      }).join('');
    }).join('');
    var rango = S.relModo === 'rango';
    var antes = S.relPend; S.relPend = true;  // 2.14.0: cuántas hay, aunque se estén viendo todas
    var nPend = datosRelacion().reduce(function (n, g) { return n + g.items.length; }, 0);
    S.relPend = antes;
    return '<div class="tarjeta rel-filtro"><div class="segmento" id="rModo">' +
      '<button data-m="todas" class="' + (!rango ? 'activo' : '') + '">Próximas y en curso</button>' +
      '<button data-m="rango" class="' + (rango ? 'activo' : '') + '">Entre fechas</button></div>' +
      (rango ? '<div class="dos" style="margin-top:10px"><label class="campo"><span>Desde</span><input class="entrada" id="rDesde" type="date" value="' + esc(S.relDesde) + '"></label>' +
        '<label class="campo"><span>Hasta</span><input class="entrada" id="rHasta" type="date" value="' + esc(S.relHasta) + '"></label></div>' : '') +
      '<div class="segmento rel-pend" id="rPend"><button data-p="0" class="' + (S.relPend ? '' : 'activo') + '">Todas</button>' +
      '<button data-p="1" class="' + (S.relPend ? 'activo' : '') + '">Con algo pendiente (' + nPend + ')</button></div>' +
      '<div class="fila-btns" style="margin-top:6px"><button class="btn sec" id="rPdf">PDF / Imprimir</button><button class="btn sec" id="rCopiar">Copiar reservas</button></div></div>' +
      '<div class="tarjeta" id="relacion"><div class="rel-cab">' + tituloRelacion() + ' · ' + esc(C.NOMBRE_CASA || '') + '<small>' + esc(textoRango()) + '</small></div>' +
      (cuerpo || '<div class="vacio">' + (S.relPend ? 'Ninguna reserva próxima o en curso con algo pendiente.' : 'No hay reservas.') + '</div>') + '</div>';
  }
  /** 2.21.0: la lista de reservas, con la plantilla única. */
  function htmlRelacionDoc() {
    var n = 0, cuerpo = datosRelacion().map(function (g) {
      return DOCS.h2(esc(g.mes) + ' ' + esc(g.anio)) + g.items.map(function (r) {
        var l = lineaRelacion(r); n++;
        return '<div class="nd-res"><b' + (l.cancelada ? ' class="nd-canc"' : '') + '>' + l.dias + ' · ' + l.titulo + '</b>' + l.tipo + (l.cancelada ? ' · CANCELADA' : /PROVISIONAL/.test(l.estado) ? ' · Provisional' : '') +
          [l.detalle, l.estancia, l.motivos && 'Pendiente: ' + l.motivos, l.obs].filter(Boolean).map(function (x) { return '<small>' + x + '</small>'; }).join('') + '</div>';
      }).join('');
    }).join('');
    return DOCS.marco({ titulo: 'Reservas', pie: 'Lista de reservas · uso interno', casa: casaDoc(), estado: [esc(textoRango()), S.relPend ? 'Solo con algo pendiente' : '', n + (n === 1 ? ' reserva' : ' reservas') + ' · ' + legible(hoyTxt())], cuerpo: cuerpo || '<p style="padding-top:16px">No hay reservas.</p>' });
  }
  function textoRango() {
    if (S.relModo !== 'rango') return 'Próximas y en curso (desde el ' + legible(hoyTxt()) + ')';
    if (!S.relDesde && !S.relHasta) return 'Todas las reservas';
    return (S.relDesde ? 'Desde ' + legible(S.relDesde) : 'Hasta') + (S.relDesde && S.relHasta ? ' hasta ' : ' ') + (S.relHasta ? legible(S.relHasta) : '');
  }
  /** «Copiar reservas»: primero se elige el periodo; luego se copia la lista con formato (para pegar en Word, correo…). */
  function pedirCopia() {
    var rango = S.relModo === 'rango';
    var d1 = rango && S.relDesde ? S.relDesde : hoyTxt();
    var d2 = rango && S.relHasta ? S.relHasta : sumaDias(d1, 90);
    modal('<p style="margin-bottom:8px"><b>Copiar reservas</b></p><p class="sub" style="margin:0 0 10px">Elige el periodo. Después podrás pegar la lista, con su formato, en Word, en un correo o en otro programa.</p>' +
      '<div class="dos"><label class="campo"><span>Desde</span><input class="entrada" id="cDesde" type="date" value="' + esc(d1) + '"></label>' +
      '<label class="campo"><span>Hasta</span><input class="entrada" id="cHasta" type="date" value="' + esc(d2) + '"></label></div>' +
      '<p class="error-txt" id="cError"></p>' +
      '<div class="fila-btns" style="margin-top:8px"><button class="btn borde" data-r="0">Cancelar</button><button class="btn" data-r="1">Copiar</button></div>',
      function (e, cerrar) {
        var b = e.target.closest('[data-r]'); if (!b) return;
        if (b.dataset.r === '0') return cerrar();
        var a = $('#cDesde').value, z = $('#cHasta').value;
        if (!a || !z) { $('#cError').textContent = 'Indica las dos fechas.'; return; }
        if (z < a) { $('#cError').textContent = '«Hasta» debe ser posterior a «Desde».'; return; }
        var n = copiarReservas(a, z);
        cerrar(); avisarCopia(n);
      });
  }
  function avisarCopia(n) {
    if (n === false) toast('Este navegador no deja copiar. Usa «PDF / Imprimir».', true);
    else toast(n ? 'Copiadas ' + n + (n === 1 ? ' reserva' : ' reservas') + '. Ya puedes pegarlas.' : S.relPend ? 'No hay nada pendiente que copiar.' : 'No hay reservas en ese periodo.', !n);
  }
  function copiarReservas(desde, hasta) {
    var grupos = datosRelacion(desde, hasta), n = 0;
    var st = { t: 'font-family:Georgia,serif;color:#85200C;font-size:16pt;font-weight:bold;margin:0 0 4pt',
      m: 'font-family:Calibri,Arial,sans-serif;font-size:12pt;font-weight:bold;color:#89588B;margin:14pt 0 4pt;border-bottom:1px solid #DAD6E4',
      p: 'font-family:Calibri,Arial,sans-serif;font-size:11pt;color:#222;margin:0 0 10pt;line-height:1.35',
      d: 'color:#666;font-size:9.5pt', o: 'color:#666;font-size:9.5pt;font-style:italic' };
    var periodo = desde ? 'Del ' + legible(desde) + ' al ' + legible(hasta) : textoRango();
    var html = '<div><p style="' + st.t + '">' + tituloRelacion() + ' · ' + esc(C.NOMBRE_CASA || '') + '</p><p style="' + st.p + ';' + st.d + '">' + periodo + '</p>';
    var txt = tituloRelacion().toUpperCase() + ' · ' + (C.NOMBRE_CASA || '') + '\n' + periodo + '\n';
    grupos.forEach(function (g) {
      html += '<p style="' + st.m + '">' + g.mes + ' ' + g.anio + '</p>';
      txt += '\n' + g.mes.toUpperCase() + ' ' + g.anio + '\n';
      g.items.forEach(function (r) {
        n++;
        var l = lineaRelacion(r), det = l.detalle.replace(/<[^>]+>/g, '');
        var est = r.estado === 'Cancelada' ? 'CANCELADA' : (r.estado === 'Provisional' && tipo(r) !== 'Bloqueo') ? 'PROVISIONAL' : '';
        html += '<p style="' + st.p + '"><span' + (l.cancelada ? ' style="text-decoration:line-through;color:#999"' : '') + '>&#9632; <b>' + l.dias + ':</b> ' +
          (l.negrita ? '<b>' + l.titulo + '</b>' : l.titulo) + (tipo(r) === 'Día / sala' ? ' (sin alojamiento)' : '') + '</span>' +
          (est ? ' <b style="font-size:8.5pt;color:' + (est === 'CANCELADA' ? '#B42318' : '#B7791F') + '">' + est + '</b>' : '') +
          (det ? '<br><span style="' + st.d + '">' + det + '</span>' : '') + (l.estancia ? '<br><span style="' + st.d + '">' + l.estancia + '</span>' : '') + (l.motivos ? '<br><b style="font-size:10pt;color:#9A5B00">Pendiente: ' + l.motivos + '</b>' : '') + (l.obs ? '<br><span style="' + st.o + '">' + l.obs + '</span>' : '') + '</p>';
        var plano = function (h) { var x = document.createElement('div'); x.innerHTML = h; return x.textContent; };
        txt += '■ ' + l.dias + ': ' + plano(l.titulo) + (tipo(r) === 'Día / sala' ? ' (sin alojamiento)' : '') + (est ? ' · ' + est : '') + '\n' +
          (det ? '   ' + plano(det) + '\n' : '') + (l.estancia ? '   ' + plano(l.estancia) + '\n' : '') + (l.motivos ? '   PENDIENTE: ' + plano(l.motivos) + '\n' : '') + (l.obs ? '   ' + plano(l.obs) + '\n' : '');
      });
    });
    html += '</div>';
    if (!n) return 0;
    try {
      if (navigator.clipboard && window.ClipboardItem) {
        navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([txt], { type: 'text/plain' }) })])
          .catch(function () { if (!copiaAntigua(html)) toast('No se pudo copiar. Usa «PDF / Imprimir».', true); });
        return n;
      }
      return copiaAntigua(html) ? n : false;
    } catch (e) { return copiaAntigua(html) ? n : false; }
  }
  function copiaAntigua(html) {
    var d = document.createElement('div');
    d.contentEditable = 'true'; d.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
    d.innerHTML = html; document.body.appendChild(d);
    var rg = document.createRange(); rg.selectNodeContents(d);
    var sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(rg);
    var ok = false; try { ok = document.execCommand('copy'); } catch (e) {}
    sel.removeAllRanges(); d.remove(); return ok;
  }

  /** Próximos fines de semana: libres, con provisionales, ocupados. */
  function htmlFindes() {
    var hoy = new Date(); var sab = new Date(hoy); sab.setDate(hoy.getDate() + ((6 - hoy.getDay() + 7) % 7));
    var acts = activas(), filas = '';
    for (var i = 0; i < 30; i++) {
      var s = aTexto(sab), d = sumaDias(s, 1), v = sumaDias(s, -1);
      var en = acts.filter(function (r) { return r.entrada <= d && r.salida >= s; });
      var ocupa = en.filter(function (r) { return tipo(r) !== 'Día / sala' && (r.estado === 'Confirmada' || tipo(r) === 'Bloqueo'); });
      var prov = en.filter(function (r) { return tipo(r) !== 'Día / sala' && r.estado === 'Provisional' && tipo(r) !== 'Bloqueo'; });
      var dia = en.filter(function (r) { return tipo(r) === 'Día / sala'; });
      var est = ocupa.length ? 'ocupado' : prov.length ? 'provisional' : 'libre';
      if (est !== 'ocupado' || S.findesTodos) {
        var a = aFecha(s), b = aFecha(d);
        var txt = est === 'libre' ? 'Libre' : est === 'provisional' ? 'Provisional: ' + prov.map(function (r) { return esc(r.grupo); }).join(', ') : 'Ocupado: ' + ocupa.map(function (r) { return esc(r.grupo); }).join(', ');
        filas += '<div class="finde ' + est + '"><div class="fd-fecha"><b>' + a.getDate() + '-' + b.getDate() + '</b><span>' + MESES[b.getMonth()] + ' ' + b.getFullYear() + '</span></div>' +
          '<div class="fd-info"><b>' + txt + '</b>' + (dia.length ? '<br><small>Evento de día: ' + dia.map(function (r) { return esc(r.grupo); }).join(', ') + '</small>' : '') + '</div>' +
          (est !== 'ocupado' ? '<button class="btn sec mini" data-f="' + v + '" data-s="' + d + '">Reservar</button>' : '') + '</div>';
      }
      sab.setDate(sab.getDate() + 7);
    }
    return '<label class="sub check"><input type="checkbox" id="fTodos"' + (S.findesTodos ? ' checked' : '') + '> Mostrar también los ocupados</label>' +
      '<p class="sub" style="margin:0 0 10px">Próximos 30 fines de semana (sábado-domingo). «Reservar» propone entrada el viernes.</p>' +
      '<div class="findes">' + (filas || '<div class="vacio">No hay fines de semana libres.</div>') + '</div>';
  }

  // ---------------- Plano ----------------
  var PLANO_SUP = [11, 12, 'ESCALERAS', 13, 14, 15, 16, 17, 18, 19, 20, 21, 22];
  var PLANO_INF = [10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 'ESC. / ASC.', 25, 24, 23];
  function plano(asig, r) {
    var map = {}, oc = r ? ocupadasPorOtras(r) : {};
    (asig || []).forEach(function (a) { map[a.habitacion] = a.personas; });
    function celda(x) {
      if (typeof x === 'string') {
        var et = x === 'ESCALERAS' ? 'ESCAL.' : 'ESC.';
        return '<div class="hab esc"' + (x === 'ESCALERAS' ? ' style="grid-column:span 2"' : '') + ' title="' + esc(x) + '">' + et + '</div>';
      }
      var h = hab(x); if (!h) return '<div class="hab"></div>';
      var p = map[x] || 0, noDisp = h.estado !== 'Disponible' || !!oc[x];
      var cls = noDisp ? 'cerrada no-disp' : p >= h.capacidad ? 'llena' : p > 0 ? 'usada' : 'vacia';
      return '<div class="hab ' + cls + '"><b>' + x + '</b><span>' + (noDisp ? '—' : p + '/' + h.capacidad) + '</span>' + (noDisp ? '<span class="hab-x" aria-hidden="true">✕</span>' : '') + '</div>';
    }
    return '<div class="plano"><div class="plano-fila">' + PLANO_SUP.map(celda).join('') + '</div>' +
      '<div class="pasillo">PASILLO</div><div class="plano-fila">' + PLANO_INF.map(celda).join('') + '</div></div>' +
      '<div class="leyenda"><span><i style="background:var(--ok-suave);border:1.5px solid var(--ok)"></i>Completa</span><span><i style="background:var(--pri-suave);border:1.5px solid var(--pri-2)"></i>Parcial</span><span><i class="ley-nodisp">✕</i>No disponible</span></div>';
  }

  // ---------------- Detalle ----------------
  // ---------------- 1.9.0 · Ficha de la reserva: evolución, siguiente paso y bitácora ----------------
  /** Última anotación de la bitácora cuya acción empieza por alguno de los textos dados. */
  function ultimaNota(r, acciones) {
    return (r.bitacora || []).filter(function (b) { return acciones.some(function (a) { return b.accion.indexOf(a) === 0; }); })[0] || null;
  }
  function cuandoQuien(b) { return b ? fechaCorta(b.fecha) + ' · ' + b.gestor : ''; }
  function fechaCorta(m) { var t = String(m || ''); return t ? legible(t.slice(0, 10)).slice(0, 5) : ''; }
  /** Estado de un documento según su última marca: { enviado, b } */
  function marcaDoc(r, si, no) { var b = ultimaNota(r, [si, no]); return { enviado: !!(b && b.accion.indexOf(si) === 0), b: b }; }
  /** 2.8.0: ¿aceptó el grupo el presupuesto (firma por enlace o en papel)? Desde entonces el aceptado queda fijo. */
  /** 2.10.0: documentos emitidos de una reserva (de un tipo), del más antiguo al más nuevo. */
  function emisionesDe(r, tipoDoc) { return (r.emisiones || []).filter(function (e) { return !tipoDoc || e.tipo === tipoDoc; }); }
  /** 2.10.0: abre la liquidación enviada para corregirla. Pide el motivo; la enviada se conserva. */
  function corregirLiquidacion(r) {
    modal('<p><b>Corregir la liquidación</b></p><p class="sub">La anterior se conserva. Al validar la corregida se guardará como versión nueva.</p>' +
      '<label class="sub" for="motTxt">Motivo (obligatorio)</label><textarea class="entrada" id="motTxt" maxlength="300" rows="3" placeholder="Por ejemplo: faltaba la cena del viernes."></textarea>' +
      '<div class="fila-btns" style="margin-top:10px"><button class="btn borde" data-r="0">Volver</button><button class="btn" data-r="1">Abrir para corregir</button></div>', function (e, cerrar) {
      var b = e.target.closest('[data-r]'); if (!b) return;
      if (b.dataset.r === '0') return cerrar();
      var t = $('#motTxt').value.trim(); if (t.length < 3) return toast('Escribe el motivo.', true);
      cerrar(); anotar(r, 'liquidacion_no', t, 'Liquidación abierta para corregir');
      ir('hoja/' + encodeURIComponent(r.id) + '?modo=liquidacion&desde=gestionar&ap=liquidacion');  // 2.19.0
    });
  }
  /** 2.16.0: enlace del grupo para subir el justificante (vacío si no tiene página o ya se cerró: 90 días desde la salida). */
  function enlacePago(r) {
    var lim = aFecha(r.salida); lim.setDate(lim.getDate() + 90);
    return r.firma && r.firma.enlace && hoyTxt() <= aTexto(lim) ? r.firma.enlace.replace('firma.html#', 'pago.html#') : '';  // 2.23.0: página propia del pago
  }
  /** 2.16.0: aprobada la liquidación, ¿falta el segundo envío? Las enviadas antes de la 2.16.0 no llevan la marca y no avisan. */
  function faltaEnlacePago(r) {
    var b = ultimaNota(r, ['Enlace de pago: pendiente', 'Enlace de pago enviado']);
    return !!b && b.accion === 'Enlace de pago: pendiente' && !marcaDoc(r, 'Cobrado', 'Cobro: marcado sin cobrar').enviado && !(r.firma && r.firma.comprobantePago);
  }
  /** 2.18.0: copia fija de un documento emitido (no cambia nunca: se pide una vez). */
  var COPIAS = {};
  function leerEmision(eid) {
    return COPIAS[eid] ? Promise.resolve(COPIAS[eid]) : usarDB(function () { return DB.verDocumento(eid); }).then(function (d) { COPIAS[eid] = d; return d; });
  }
  /** 2.18.0: última versión validada (marcada como enviada) de un tipo de documento. */
  function ultValidada(r, tipoDoc) { return emisionesDe(r, tipoDoc).filter(function (e) { return e.enviadoEl; }).pop() || null; }
  /**
   * 2.19.0: «Validar» fija la versión; que se ha enviado lo dice el gestor («¿Ya se lo has enviado al grupo?»). Los dos dejan la misma anotación:
   * la de validar lleva la versión («v1 · …») y la de enviar, el grupo. Lo anotado antes de DESDE_ENVIO cuenta como enviado.
   */
  var DESDE_ENVIO = '2026-12-20 17:00';
  function faltaEnviar(r, accion) { var b = ultimaNota(r, [accion]); return !!b && /^v\d/.test(b.detalle || '') && b.fecha >= DESDE_ENVIO; }
  /** 2.39.0: el presupuesto actualizado también se da por cerrado sin enviarlo («Actualizar sin enviar»). Devuelve esa anotación si es lo último, o null. */
  var MOTIVOS_SIN_ENVIO = ['Ajuste interno', 'Ya lo han aceptado'];
  function cerradoSinEnviar(r) { var b = ultimaNota(r, ['Presupuesto actualizado enviado', 'Presupuesto actualizado sin enviar']); return b && b.accion === 'Presupuesto actualizado sin enviar' ? b : null; }
  function faltaActualizado(r) { return !cerradoSinEnviar(r) && faltaEnviar(r, 'Presupuesto actualizado enviado'); }
  function motivoSinEnvio(b) { return String(b.detalle || '').replace(/^v\d+ · /, ''); }
  /** 2.39.0: deja en verde el presupuesto actualizado sin enviar nada. Queda anotado que no se envió, y por qué. */
  function actualizarSinEnviar(r) {
    if (S.sinConexion) return toast('Sin conexión.', true);
    var u = ultValidada(r, 'actualizado'); if (!u) return;
    modal('<p><b>Actualizar sin enviar · v' + u.version + '</b></p><p class="sub">El paso queda hecho y no se envía nada al grupo. En la bitácora constará que no se ha enviado. Si el grupo abre su enlace, verá el total actualizado.</p>' +
      '<p class="sub" style="margin:10px 0 6px">¿Por qué no se envía?</p><div class="fila-btns">' + MOTIVOS_SIN_ENVIO.map(function (m, i) { return '<button class="btn" data-m="' + i + '">' + esc(m) + '</button>'; }).join('') + '</div>' +
      '<div class="fila-btns" style="margin-top:8px"><button class="btn borde" data-m="no">‹ Volver</button></div>', function (e, cerrar) {
      var b = e.target.closest('[data-m]'); if (!b) return;
      cerrar(); if (b.dataset.m === 'no') return;
      var x = reserva(r.id), n = x && ultValidada(x, 'actualizado');
      if (!n || n.eid !== u.eid || !faltaActualizado(x)) { repintarSiToca(r.id); return toast('La reserva ha cambiado mientras tanto. Revísala otra vez.', true); }
      anotar(x, 'presupuesto_actualizado_sin_envio', 'v' + u.version + ' · ' + MOTIVOS_SIN_ENVIO[+b.dataset.m]);
    });
  }
  function accionEnvio(r) { return diaNuevo(r) ? 'Presupuesto enviado' : 'Contrato enviado'; }
  /** 2.19.0: la última copia que tiene el grupo: la validada o, en enlaces anteriores, la que el grupo vio al abrirlo. */
  function ultEnviada(r, tipoDoc) { return ultValidada(r, tipoDoc) || (tipoDoc === 'presupuesto' && r.firma ? emisionesDe(r, 'presupuesto').pop() : null) || null; }
  /** 2.19.0: enviado antes de que se guardaran copias: no es un borrador. Devuelve '' | 'igual' (mismo importe) | 'otro' (los datos han cambiado después). */
  function enviadoSinCopia(r, tipoDoc) {
    var f = r.firma || {}, imp;
    if (ultEnviada(r, tipoDoc)) return '';
    if (tipoDoc === 'presupuesto') { if (f.estado !== 'Pendiente' || !ultimaNota(r, ['Contrato enviado', 'Contrato: enlace creado'])) return ''; imp = f.importe; }
    else return '';
    return imp !== '' && imp != null && Math.abs(+imp - calcularHoja(r).total) < 0.005 ? 'igual' : 'otro';
  }
  /** 2.19.0: ¿ha cambiado la reserva desde lo último enviado? null = aún no se sabe (falta leer la copia). */
  function cambiosSinValidar(r, tipoDoc) {
    var u = ultEnviada(r, tipoDoc); if (!u) return false;
    var c = COPIAS[u.eid]; return c ? !DOCS.igual(c.datos, hojaViva(r, tipoDoc)) : null;
  }
  /** 2.18.0: «Validar»: una sola confirmación, copia fija con versión y marca de enviado. tipoDoc: presupuesto | liquidacion (2.21.0: ya no hay «actualizado»). */
  function validarHoja(r, tipoDoc, descontar) {
    if (S.sinConexion) return toast('Sin conexión.', true);
    if (tipoDoc !== 'liquidacion' && !(Number(r.personas) > 0) && !(r.servicios || []).some(function (x) { return x.adultos > 0 || x.ninos > 0; }))  // 2.20.0
      return toast('Falta el número de personas: ponlo en «Corregir servicios» antes de validar.', true);
    var liq = tipoDoc === 'liquidacion', d = hojaViva(r, tipoDoc, descontar), total = DOCS.aPagar(d), pc = precioCerrado(r);
    var ninos = (r.servicios || []).some(function (x) { return x.servicio === 'Noche' && x.ninos > 0; });
    function fila(a, b) { return '<div class="dato"><span>' + a + '</span><span><b>' + b + '</b></span></div>'; }
    confirmar('<b>Validar ' + (liq ? 'la liquidación' : 'el presupuesto') + '</b></p>' +
      (tipo(r) === 'Alojamiento' ? fila('Precio', pc ? 'Cerrado' : 'Precios generales') : '') +
      (pc ? fila('Por adulto y noche', pc.a == null ? 'sin indicar' : euros(pc.a)) + (ninos || pc.n != null ? fila('Por niño y noche', pc.n == null ? 'sin indicar' : euros(pc.n)) : '') : '') +
      fila(liq ? 'A pagar' : 'Total', liq || total > 0 ? euros(total) : 'sin importe todavía') +
      (pc && (pc.a == null || (ninos && pc.n == null)) ? '<div class="aviso-suave">Falta un precio por persona y noche.</div>' : '') +
      '<p class="sub">' + (liq && d.fianza.pagada ? (d.fianza.descontar ? 'La fianza de ' + euros(d.fianza.importe) + ' <b>se descuenta</b>. ' : 'La fianza de ' + euros(d.fianza.importe) + ' <b>no se descuenta</b>: quedará pendiente de devolver. ') : '') + (liq ? 'Se guarda esta versión y se bloquean los servicios, las fechas, las personas y la fianza. Después la envías al grupo.' : 'Se guarda esta versión. Después la envías al grupo.'), 'Validar').then(function (ok) {
      if (!ok) return;
      cargando(true);
      usarDB(function () { return DB.emitirDocumento(r.id, tipoDoc, { enviado: true, validar: true, descontar: !!descontar, visto: total, pagoAparte: liq }); }).then(function (x) {
        if (x && x.emision && x.datos) COPIAS[x.emision.eid] = Object.assign({}, x.emision, { datos: x.datos });
        cargando(false); pintar(); toast((liq ? 'Validada' : 'Validado') + (x && x.emision ? ' · v' + x.emision.version : '') + '. Ya puedes enviar' + (liq ? 'la' : 'lo') + '.');
        setTimeout(function () { archivarPendientes(reserva(r.id)); }, 1500);
      }).catch(function (e) { cargando(false); toast(e.message || 'No se pudo validar.', true); recargar(true); });
    });
  }
  /** 2.18.0: envío de un documento ya validado: el mensaje de siempre, con su PDF. */
  function enviarValidado(r, tipoDoc) {
    if (S.sinConexion) return toast('Sin conexión.', true);
    if (tipoDoc === 'liquidacion') return mensajeGrupo(r, 'liquidacion', enlacePago(r));
    if (tipoDoc === 'actualizado') return mensajeGrupo(r, 'presupuesto_actualizado', (r.firma && r.firma.enlace) || '');  // 2.30.0
    if (tipoDoc === 'presupuesto' && diaNuevo(r)) return mensajeGrupo(r, 'presupuesto_dia', '');
    var cual = 'condiciones';
    if (r.firma && r.firma.enlace) return mensajeGrupo(r, cual, r.firma.enlace);
    cargando(true);
    usarDB(function () { return DB.enlaceContrato(r.id, calcularHoja(r).total); }).then(function (d) { cargando(false); mensajeGrupo(reserva(r.id) || r, cual, d.enlace); })
      .catch(function (e) { cargando(false); toast(e.message, true); });
  }
  function esAceptada(r) { return !!((r.firma && r.firma.estado === 'Firmado') || marcaDoc(r, 'Contrato firmado en papel', 'Contrato: marcado sin firmar').enviado); }
  /** 2.8.0: horarios de las comidas de la Casa (09:00 → 9:00). */
  function hCorta(h) { return String(h || '').replace(/^0(\d)/, '$1'); }
  // 2.1.0: «fianza» pasa a llamarse «señal» (se leen también las anotaciones antiguas)
  function senalPagada(r) {
    var b = ultimaNota(r, ['Señal pagada', 'Señal pendiente', 'Fianza pagada', 'Fianza pendiente']);
    if (b) return { pagada: b.accion === 'Señal pagada' || b.accion === 'Fianza pagada', b: b };
    var s = parseFloat(String((r.grupoDatos || {}).senal || '').replace(',', '.'));
    return { pagada: s > 0, b: null };
  }

  /** Lunes de la semana en que falta un mes para la entrada (igual que fechaAviso_ del puente). */
  function fechaAviso(entrada) {
    var p = String(entrada || '').split('-');
    if (p.length < 3) return '';
    var y = +p[0], m = +p[1] - 1, d = +p[2];
    m -= 1; if (m < 0) { m = 11; y -= 1; }
    var ultimo = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    var f = new Date(Date.UTC(y, m, Math.min(d, ultimo)));
    f.setUTCDate(f.getUTCDate() - ((f.getUTCDay() + 6) % 7));
    return f.toISOString().slice(0, 10);
  }
  /** 2.6.10: lunes de la semana en que faltan «formulario.dias_antes» días (15 por defecto) para la entrada (igual que fechaAvisoDias_ del puente). */
  function fechaAvisoForm(entrada) {
    var p = String(entrada || '').split('-');
    if (p.length < 3) return '';
    var n = parseInt(cfg('formulario.dias_antes'), 10); if (!(n > 0)) n = 15;
    var f = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2]));
    f.setUTCDate(f.getUTCDate() - n);
    f.setUTCDate(f.getUTCDate() - ((f.getUTCDay() + 6) % 7));
    return f.toISOString().slice(0, 10);
  }
  function diasDesde(marca, hoy) {
    var f = String(marca || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(f)) return 0;
    return Math.round((aFecha(hoy) - aFecha(f)) / 864e5);
  }

  /**
   * 2.19.0: los pasos de la reserva. Cada uno tiene UN botón principal (main), que cambia según el momento; lo demás va en «Más opciones» (mas).
   * e: ok (hecho) · ahora (toca) · aviso (revisar) · pend (todavía no). sig: texto del «Siguiente paso» (solo si ya se puede hacer).
   * espera: depende del grupo. opc: no hace falta para seguir. ver: botón secundario a la vista.
   */
  function pasosReserva(r, desde) {
    var P = [], hoy = hoyTxt(), aloj = tipo(r) === 'Alojamiento', dia = diaNuevo(r), idq = encodeURIComponent(r.id);
    function q(ap) { return desde === 'ficha' ? 'desde=ficha' : 'desde=gestionar&ap=' + ap; }
    function bIr(txt, h) { return { txt: txt, fn: function () { ir(h); } }; }
    function hoja(txt, modo, ap) { return bIr(txt, 'hoja/' + idq + '?modo=' + modo + '&' + q(ap)); }
    var crea = ultimaNota(r, ['Crear']), conf = r.estado === 'Confirmada';
    // Reserva
    P.push({ id: 'reserva', t: 'Reserva', e: 'ok', txt: 'Hecha', cq: cuandoQuien(crea) || (r.creadoPor ? fechaCorta(r.creadoEl) + ' · ' + r.creadoPor : '') });
    // Presupuesto (y condiciones, salvo en Día / sala)
    var fi = r.firma, papel = marcaDoc(r, 'Contrato firmado en papel', 'Contrato: marcado sin firmar');
    var firmado = !!(fi && fi.estado === 'Firmado') || papel.enviado, conFirma = !dia || firmado || !!(fi && fi.estado === 'Pendiente');
    var tDoc = 'presupuesto', acc = accionEnvio(r), nEnv = ultimaNota(r, conFirma && !firmado ? ['Contrato enviado', 'Contrato: enlace creado'] : [acc]);
    var validado = firmado ? false : conFirma ? !!(fi && fi.estado === 'Pendiente') : !!ultValidada(r, tDoc) || marcaDoc(r, 'Presupuesto enviado', 'Presupuesto: marcado').enviado;
    var falta = validado && faltaEnviar(r, acc), cambios = validado && !falta && cambiosSinValidar(r, tDoc) === true, pasada = hoy > r.entrada;
    var enviar = function (t) { return { txt: t, fn: function () { enviarContrato(r); } }; };
    var pre = { id: 'presupuesto', t: 'Presupuesto', conFirma: conFirma, firmado: firmado, enviado: validado && !falta && !firmado, mas: [] };
    var quien = firmado ? (fi && fi.estado === 'Firmado' ? 'Aceptado por ' + fi.nombre + (fi.observaciones ? ' · con observaciones' : '') : 'Firmado en papel') : '';
    var cqF = firmado ? (fi && fi.estado === 'Firmado' ? fechaCorta(fi.firmadoEl) + ' · ' + fi.nombre : cuandoQuien(papel.b)) : cuandoQuien(nEnv);
    // 2.21.0: firmado, el presupuesto queda fijo; los cambios de la reserva van directos a la liquidación
    if (falta) Object.assign(pre, { e: 'aviso', ocre: true, txt: 'Validado · falta enviarlo', cq: cuandoQuien(nEnv), main: enviar('Enviar al grupo'), sig: 'Enviar el presupuesto al grupo' });
    else if (cambios && !r.liquidada && !pasada) Object.assign(pre, { e: 'aviso', ocre: true, txt: 'Enviado · hay cambios sin validar', cq: cqF, main: bIr('Revisar los cambios', 'hoja/' + idq + '?modo=presupuesto&cambios=1&' + q('presupuesto')), sig: 'Revisar los cambios del presupuesto' });
    else if (firmado && ultValidada(r, 'actualizado')) {  // 2.31.0: rige el presupuesto actualizado (sin firma nueva)
      var uA = ultValidada(r, 'actualizado'), fA = faltaActualizado(r), sE = cerradoSinEnviar(r);
      Object.assign(pre, fA ? { e: 'aviso', ocre: true, txt: 'Presupuesto actualizado v' + uA.version + ' · falta enviarlo', cq: cqF, main: { txt: 'Enviar al grupo', fn: function () { enviarValidado(r, 'actualizado'); } }, ver: [{ txt: 'Actualizar sin enviar', fn: function () { actualizarSinEnviar(r); } }], sig: 'Enviar el presupuesto actualizado' }
        : { e: 'ok', txt: quien + ' · rige la v' + uA.version, cq: cqF + (sE ? ' · v' + uA.version + ' sin enviar: ' + motivoSinEnvio(sE).toLowerCase() : '') });
    }
    else if (firmado) Object.assign(pre, { e: 'ok', txt: quien, cq: cqF });
    else if (validado && !conFirma) Object.assign(pre, { e: 'ok', txt: 'Enviado', cq: cqF });
    else if (validado) Object.assign(pre, { e: 'ahora', txt: 'Enviado · esperando la firma del grupo', cq: cqF, espera: true });
    else if (pasada) Object.assign(pre, { e: 'pend', txt: 'No se envió', cq: '', opc: true });
    else if (dia && conf) Object.assign(pre, { e: 'pend', txt: 'Sin enviar', cq: '', opc: true, main: enviar('Revisar y validar') });
    else Object.assign(pre, { e: 'pend', txt: 'Sin enviar', cq: '', main: enviar('Revisar y validar'), sig: conFirma ? 'Enviar el presupuesto y las condiciones' : 'Enviar el presupuesto' });
    if (firmado) {
      pre.mas.push(bIr('Ver condiciones', 'contrato/' + idq + '?' + q('presupuesto')), hoja('Ver presupuesto aceptado', 'aceptado', 'presupuesto'));
      if (papel.enviado) pre.mas.push({ txt: 'Deshacer: papel', tipo: 'contrato_papel_no' });
    } else if (validado) { pre.mas.push(hoja('Ver presupuesto', 'presupuesto', 'presupuesto')); if (!falta && !cambios && !pasada) pre.mas.push(enviar('Reenviar')); }
    // 2.42.0 (D108): consultar desde el paso 1 el presupuesto que rige y lo firmado. Solo lectura: se cambia con «Editar»
    pre.copia = firmado ? ultValidada(r, 'actualizado') || emisionesDe(r, 'aceptado').pop() || null : validado ? ultEnviada(r, tDoc) : null;
    pre.docs = [];
    if (pre.copia && pre.copia.tipo !== 'aceptado') pre.docs.push(bIr('Ver presupuesto (v' + pre.copia.version + ')', 'documento/' + idq + '?e=' + encodeURIComponent(pre.copia.eid) + '&' + q('presupuesto')));
    else if (validado) pre.docs.push(hoja('Ver presupuesto', 'presupuesto', 'presupuesto'));  // enviado antes de que se guardaran copias
    if (firmado) pre.docs.push(fi && fi.estado === 'Firmado' ? bIr('Ver lo firmado', 'contrato/' + idq + '?todo=1&' + q('presupuesto')) : hoja('Ver lo firmado', 'presupuesto&firmado=1', 'presupuesto'));
    if (validado && !firmado && conFirma && !falta && !cambios && !pasada) pre.docs.push(enviar('Reenviar el enlace'));  // 2.43.0 (D109): el mismo enlace, mientras se espera la firma
    if (r.bloqueada) {  // 2.26.0 (D85): validado: se cambia desde «Editar», reabriendo la reserva
      pre.cq = (pre.cq ? pre.cq + ' · ' : '') + 'bloqueado';
    } else if (!r.liquidada) pre.mas.push(bIr('Corregir servicios', 'servicios/' + idq + '?' + q('presupuesto')));
    P.push(pre);
    // Fianza (solo si el grupo la paga). Pagarla no confirma la reserva
    var sinFz = r.pagaFianza === 'No', fz = senalPagada(r), tieneComp = !!(fi && fi.comprobante);
    if (!sinFz) {
      var fechaFirma = (fi && fi.firmadoEl) || (papel.enviado && papel.b ? papel.b.fecha : '');
      var mas7 = firmado && !fz.pagada && !tieneComp && fechaFirma && diasDesde(fechaFirma, hoy) >= 7;
      var comp = { txt: 'Ver comprobante', fn: function () { verComprobante(r); } }, rec = { txt: 'Recordar la fianza', fn: function () { recordarSenal(r); } }, pag = conf ? { txt: 'Marcar fianza pagada', tipo: 'fianza_pagada' } : { txt: 'Fianza recibida: confirmar la reserva', fn: function () { fianzaYConfirmar(r); } };  // 2.20.0: un solo botón
      P.push(fz.pagada ? { id: 'fianza', t: 'Fianza', e: 'ok', txt: 'Pagada', cq: fz.b ? cuandoQuien(fz.b) : '', docs: r.liquidada ? [] : [{ txt: 'Deshacer: fianza pagada', fn: function () { deshacerFianza(r); } }], mas: tieneComp ? [comp] : [] }
        : tieneComp ? { id: 'fianza', t: 'Fianza', e: 'aviso', comprobar: true, txt: 'Comprobante recibido · comprobar', cq: fi.comprobanteEl ? fechaCorta(fi.comprobanteEl) + ' · Grupo' : '', main: pag, ver: [comp], mas: [rec], sig: 'Comprobar la fianza' }
        : mas7 ? { id: 'fianza', t: 'Fianza', e: 'aviso', txt: 'Pendiente · más de 7 días', cq: '', main: rec, ver: [pag], sig: 'Recordar la fianza', sigFn: rec.fn }
        : { id: 'fianza', t: 'Fianza', e: firmado ? 'ahora' : 'pend', txt: 'Pendiente', cq: '', main: pag, mas: firmado || conFirma && validado ? [rec] : [], espera: firmado });
    }
    // Confirmación: siempre con su botón
    var lista = dia ? pre.e === 'ok' : sinFz ? firmado : fz.pagada, nConf = ultimaNota(r, ['Reserva confirmada']);
    P.push(conf ? { id: 'confirmacion', t: 'Confirmación', e: 'ok', txt: 'Reserva confirmada', cq: cuandoQuien(nConf) }
      : { id: 'confirmacion', t: 'Confirmación', e: lista ? (dia ? 'ahora' : 'aviso') : 'pend', txt: lista ? 'Falta confirmarla' : 'Provisional', cq: '', main: { txt: 'Confirmar la reserva', fn: function () { confirmarReserva(r); } }, sig: lista ? 'Confirmar la reserva' : '' });
    // Formulario del grupo
    if (!sinFormulario(r)) {
      var f = r.formulario, fuera = hoy > r.entrada, envF = { fn: function () { enviarEnlaceForm(r); } };
      var env = ultimaNota(r, ['Formulario: enlace enviado', 'Formulario: enlace compartido', 'Formulario: enlace copiado', 'Formulario: enlace creado']);
      var recF = ultimaNota(r, ['Formulario recibido']), apl = ultimaNota(r, ['Formulario aplicado']);
      var toca = conf && (dia || (sinFz ? firmado : fz.pagada)) && hoy >= fechaAvisoForm(r.entrada);  // a «formulario.dias_antes» días
      var sinEnv = !!(f && env && env.accion.indexOf('Formulario: enlace creado') === 0 && env.fecha >= DESDE_ENVIO && f.estado === 'Pendiente' && !f.datos);
      var verF = bIr('Ver lo recibido', 'formulario/' + idq + '?' + q('formulario')), cerrarF = { txt: f && f.estado === 'Cerrado' ? 'Volver a abrir el formulario' : 'Cerrar el formulario', fn: function () { alternarFormulario(r); } }, reenF = { txt: 'Reenviar el enlace', fn: envF.fn };
      var FM = { id: 'formulario', t: 'Formulario', mas: [] };
      if (!f) Object.assign(FM, fuera ? { e: 'pend', txt: 'No se envió', cq: '', opc: true } : { e: 'pend', txt: 'Sin enviar', cq: '', desde: fechaAvisoForm(r.entrada), main: { txt: 'Enviar al grupo', fn: envF.fn }, sig: toca ? 'Enviar el formulario al grupo' : '' });
      else if (f.estado === 'Recibido') Object.assign(FM, { e: 'aviso', txt: 'Recibido · falta revisar y aplicar', cq: cuandoQuien(recF) || fechaCorta(f.enviadoEl) + ' · Grupo', main: bIr('Revisar y aplicar', 'formulario/' + idq + '?' + q('formulario')), sig: 'Revisar y aplicar el formulario', mas: fuera ? [] : [reenF] });
      else if (f.estado === 'Aplicado' || f.datos) Object.assign(FM, { e: 'ok', txt: f.estado === 'Aplicado' ? 'Recibido y aplicado' : 'Recibido', cq: f.estado === 'Aplicado' ? cuandoQuien(apl) : fechaCorta(f.enviadoEl) + ' · Grupo', mas: [verF].concat(fuera ? [] : f.estado === 'Cerrado' ? [cerrarF] : [reenF]) });
      else if (f.estado === 'Cerrado' || fuera) Object.assign(FM, { e: 'pend', txt: 'Sin respuesta del grupo', cq: '', opc: true, mas: fuera ? [] : [cerrarF] });
      else if (sinEnv) Object.assign(FM, { e: 'ahora', falta: true, txt: 'Falta enviarlo', cq: '', main: { txt: 'Enviar al grupo', fn: envF.fn }, sig: toca ? 'Enviar el formulario al grupo' : '', mas: [] });
      else Object.assign(FM, { e: 'ahora', txt: 'Enviado · esperando al grupo', cq: cuandoQuien(env), espera: true, mas: [reenF] });  // 2.36.0: sin «Cerrar el formulario»
      P.push(FM);
    }
    // Habitaciones (solo con alojamiento)
    if (aloj) {
      var rep = ultimaNota(r, ['Reparto de habitaciones']), n = (r.asignaciones || []).length, erg = estadoRepartoGrupo(r);
      var reenv = r.formulario && r.formulario.enviadoEl && repartoSegun(r) && r.formulario.enviadoEl > repartoSegun(r), aplicado = !!(r.formulario && r.formulario.estado === 'Aplicado');
      var HB = { id: 'habitaciones', t: 'Habitaciones', mas: [] }, irRep = function (t) { return bIr(t, 'reparto/' + idq + '?' + q('habitaciones')); };
      if (reenv) Object.assign(HB, { e: 'aviso', ocre: true, txt: n + ' hab. · ' + pernoctan(r) + ' pers. · el grupo cambió su formulario', cq: cuandoQuien(rep), main: irRep('Revisar el reparto'), sig: 'Revisar el reparto de habitaciones' });
      else if (erg.noLibresNota) Object.assign(HB, { e: 'aviso', ocre: true, txt: (erg.faltan === 1 ? 'Falta 1 persona' : 'Faltan ' + erg.faltan + ' personas') + ' por colocar · revisar', cq: cuandoQuien(erg.noLibresNota), main: irRep('Revisar el reparto'), sig: 'Revisar el reparto de habitaciones' });
      else if (!n) Object.assign(HB, { e: 'pend', txt: 'Sin reparto', cq: '', main: pasada ? null : irRep('Repartir habitaciones'), opc: pasada, mas: pasada ? [irRep('Repartir habitaciones')] : [], sig: !pasada && (aplicado || hoy >= sumaDias(r.entrada, -7)) ? 'Hacer el reparto de habitaciones' : '' });
      else Object.assign(HB, { e: 'ok', verde: !!erg.delGrupo, txt: (erg.delGrupo ? 'Elegidas por el grupo · ' : '') + n + ' hab. · ' + pernoctan(r) + ' pers.', cq: cuandoQuien(rep), mas: [irRep('Cambiar el reparto')] });
      if (n) HB.mas.push(bIr('Hoja de habitaciones', 'habitaciones/' + idq + '?' + q('habitaciones')), { txt: 'Relación para limpieza', fn: function () { mensajeLimpieza(r); } });
      P.push(HB);
    }
    // Liquidación: se valida el borrador y después se envía (PDF y mensaje de pago)
    var liq = marcaDoc(r, 'Liquidación enviada', 'Liquidación: marcada'), empezo = hoy >= r.entrada, emL = emisionesDe(r, 'liquidacion').filter(function (e) { return e.enviadoEl; }).pop();
    var v = emL ? ' · v' + emL.version : '', verL = hoja('Ver la liquidación', 'liquidacion', 'liquidacion'), envL = function (t) { return { txt: t, fn: function () { enviarValidado(r, 'liquidacion'); } }; }, corL = { txt: 'Corregir la liquidación', fn: function () { corregirLiquidacion(r); } };
    var faltaL = liq.enviado && faltaEnlacePago(r);
    P.push(faltaL ? { id: 'liquidacion', t: 'Liquidación', e: 'aviso', ocre: true, txt: 'Validada' + v + ' · falta enviarla', cq: cuandoQuien(liq.b), main: envL('Enviar al grupo'), sig: 'Enviar la liquidación al grupo', mas: [verL, corL] }
      : liq.enviado ? { id: 'liquidacion', t: 'Liquidación', e: 'ok', txt: 'Enviada' + v, cq: cuandoQuien(liq.b), mas: [verL, envL('Reenviar'), corL] }
      : { id: 'liquidacion', t: 'Liquidación', e: empezo ? 'ahora' : 'pend', desde: r.entrada, txt: liq.b ? 'Abierta para corregir' : 'Pendiente', cq: '', main: empezo ? hoja('Revisar y validar', 'liquidacion', 'liquidacion') : null, sig: empezo ? 'Revisar y validar la liquidación' : '' });
    // Cobro, y devolución de la fianza si no se descontó
    var cob = marcaDoc(r, 'Cobrado', 'Cobro: marcado sin cobrar').enviado, nCob = ultimaNota(r, ['Cobrado']), tienePago = !!(fi && fi.comprobantePago);
    var fd = ultimaNota(r, ['Fianza descontada', 'Fianza devuelta', 'Devolver fianza', 'Fianza: marca deshecha', 'Fianza: no llegó']), fdA = fd ? fd.accion : '';
    var devuelta = fdA.indexOf('Fianza devuelta') === 0, descontada = fdA.indexOf('Fianza descontada') === 0, devolver = !sinFz && fz.pagada && liq.enviado && !devuelta && !descontada;
    var bDev = { txt: 'Marcar fianza devuelta', tipo: 'fianza_devuelta' }, bPago = { txt: 'Ver comprobante', fn: function () { verComprobantePago(r); } }, bCob = { txt: 'Marcar cobrado', tipo: 'cobrado' };
    var CB = { id: 'cobro', t: 'Cobro', cobrado: cob, comprobar: !cob && tienePago, devolver: devolver, mas: [] };
    if (cob) Object.assign(CB, devolver ? { e: 'aviso', ocre: true, txt: 'Cobrado · falta devolver la fianza', cq: cuandoQuien(nCob), main: bDev, sig: 'Devolver la fianza' } : { e: 'ok', txt: 'Cobrado' + (devuelta ? ' · fianza devuelta' : descontada ? ' · fianza descontada' : ''), cq: cuandoQuien(nCob) });
    else if (tienePago) Object.assign(CB, { e: 'aviso', txt: 'Comprobante recibido · comprobar', cq: fi.comprobantePagoEl ? fechaCorta(fi.comprobantePagoEl) + ' · Grupo' : '', main: bCob, ver: [bPago], sig: 'Comprobar el pago de la liquidación' });
    else if (liq.enviado && !faltaL) Object.assign(CB, { e: 'ahora', txt: 'Pendiente de cobro' + (devolver ? ' · falta devolver la fianza' : ''), cq: '', espera: !!enlacePago(r), main: bCob, sig: 'Marcar el cobro de la liquidación' });
    else Object.assign(CB, { e: 'pend', txt: 'Después de enviar la liquidación', cq: '' });
    if (cob && tienePago) CB.mas.push(bPago);
    if (devolver && !cob && !faltaL) CB.mas.push(bDev);
    if (devuelta) CB.mas.push({ txt: 'Deshacer: fianza devuelta', tipo: 'fianza_devolucion_no' });
    if (cob) CB.mas.push({ txt: 'Deshacer: cobrado', tipo: 'cobrado_no' });
    P.push(CB);
    return P;
  }
  /** 2.19.0: el paso que toca ahora: el primero que ya se puede hacer. */
  function pasoActual(pasos) { return pasos.filter(function (p) { return p.sig && p.e !== 'ok' && !p.espera; })[0] || null; }
  function pasosPendientes(pasos) { return pasos.filter(function (p) { return p.e !== 'ok' && !p.opc; }); }
  function pulsarBoton(r, b) { if (b.fn) return b.fn(); anotar(r, b.tipo, '', 'Anotado en la bitácora'); }

  /**
   * 2.24.0: los tres pasos que ve el gestor (D71). Cada uno reúne varios de pasosReserva(), que siguen mandando en todo:
   * act = lo que toca dentro del paso; quien = 'casa' | 'grupo' | '' (aún no toca); txt = la frase que lo cuenta.
   */
  var FASES = [{ id: 'f1', t: 'Reserva', ids: ['reserva', 'presupuesto', 'fianza', 'confirmacion'], fin: 'Reserva confirmada' },
    { id: 'f2', t: 'Preparación de la Casa', ids: ['formulario', 'habitaciones'], fin: 'Todo preparado' },
    { id: 'f3', t: 'Salida y pago', ids: ['liquidacion', 'cobro'], fin: 'Cobrado' }];
  var ESPERA = { presupuesto: 'que firme', fianza: 'que pague la fianza', formulario: 'que rellene el formulario', cobro: 'que pague' };
  function fasesReserva(pasos) {
    var F = FASES.map(function (f) {
      var ps = pasos.filter(function (p) { return f.ids.indexOf(p.id) >= 0; }), pend = pasosPendientes(ps), hacer = pasoActual(ps), esp = pend.filter(function (p) { return p.espera; })[0];
      var act = hacer || esp || pend[0] || null, o = { id: f.id, t: f.t, ids: f.ids, pasos: ps, act: act, quien: hacer ? 'casa' : esp ? 'grupo' : '' };
      o.e = !pend.length ? 'ok' : hacer ? (hacer.e === 'aviso' ? 'aviso' : 'ahora') : esp ? 'ahora' : 'pend';
      o.txt = !pend.length ? f.fin : hacer ? 'Toca a la Casa: ' + hacer.sig : esp ? 'Esperando al grupo: ' + ESPERA[esp.id]
        : f.id === 'f3' && act.desde > hoyTxt() ? 'Desde el día de entrada, el ' + legible(act.desde) : act.id === 'formulario' && act.desde > hoyTxt() ? 'El formulario se envía desde el ' + legible(act.desde) : 'Más adelante';
      return o;
    }).filter(function (f) { return f.pasos.length; });
    F.forEach(function (f, i) { f.n = i + 1; });
    var a = pasoActual(pasos);
    F.actual = F.filter(function (f) { return a && f.pasos.indexOf(a) >= 0; })[0] || F.filter(function (f) { return f.quien === 'grupo'; })[0] || F.filter(function (f) { return f.e !== 'ok'; })[0] || null;
    return F;
  }
  /** 2.12.0 (D59): confirmar la reserva a mano, sin abrir la edición. Queda anotado quién y cuándo. */
  function confirmarReserva(r) {
    if (S.sinConexion) return toast('Sin conexión.', true);
    var falta = r.pagaFianza !== 'No' && !senalPagada(r).pagada ? 'La fianza no está marcada como pagada. '
      : r.pagaFianza === 'No' && !diaNuevo(r) && !esAceptada(r) ? 'El grupo aún no ha firmado las condiciones. ' : '';
    confirmar(falta + '¿Confirmar la reserva de <b>' + esc(r.grupo) + '</b>?', 'Confirmar la reserva').then(function (ok) {
      var x = reserva(r.id);
      if (ok && x && x.estado === 'Provisional') anotar(x, 'reserva_confirmada', '');
    });
  }

  /** 2.43.0 (D109): deshacer «Fianza pagada» si se marcó por error. Pide confirmación y no cambia el estado de la reserva. */
  function deshacerFianza(r) {
    if (S.sinConexion) return toast('Sin conexión.', true);
    confirmar('¿La fianza de <b>' + esc(r.grupo) + '</b> se marcó como pagada por error? Volverá a quedar pendiente y constará en la bitácora.' + (r.estado === 'Confirmada' ? ' La reserva sigue confirmada.' : ''), 'Sí, deshacer').then(function (ok) {
      var x = reserva(r.id);
      if (ok && x && !x.liquidada && senalPagada(x).pagada) anotar(x, 'fianza_pendiente', '');
    });
  }
  /** 2.20.0: un solo botón: marca la fianza como pagada y confirma la reserva. Quedan las dos anotaciones. */
  function fianzaYConfirmar(r) {
    if (S.sinConexion) return toast('Sin conexión.', true);
    var imp = importeFianza(r);
    confirmar((!diaNuevo(r) && !esAceptada(r) ? '<b>El grupo aún no ha firmado las condiciones.</b> ' : '') + '¿Has visto en el banco la fianza' + (imp ? ' de <b>' + euros(imp) + '</b>' : '') + '? Se marcará como pagada y la reserva de <b>' + esc(r.grupo) + '</b> quedará confirmada.', 'Sí, confirmar').then(function (ok) {
      var x = reserva(r.id); if (!ok || !x) return;
      if (!senalPagada(x).pagada) anotar(x, 'fianza_pagada', '');
      x = reserva(r.id);
      if (x && x.estado === 'Provisional') anotar(x, 'reserva_confirmada', '');
    });
  }

  function enviarEnlaceForm(r) {
    if (S.sinConexion) return toast('Sin conexión.', true);
    cargando(true);
    usarDB(function () { return DB.prepararFormulario(r.id); })
      .then(function (d) { cargando(false); compartirEnlace(reserva(r.id) || r, d.enlace); })
      .catch(function (e) { cargando(false); toast(e.message, true); });
  }
  /** 2.18.0: solo se envía lo validado. Si no lo está, o hay cambios después, se abre el borrador (que no sale de la app). */
  function enviarContrato(r) {
    if (S.sinConexion) return toast('Sin conexión.', true);
    cargando(true);
    asegurarServicios(r).catch(function () { return r; }).then(function (r2) {  // 2.5.2: si no hay servicios y sí personas, se calculan antes
      r2 = reserva(r.id) || r2;
      if (esAceptada(r2)) { cargando(false); return ir('hoja/' + encodeURIComponent(r.id) + '?modo=aceptado&desde=gestionar&ap=presupuesto'); }  // 2.21.0: aceptado no se vuelve a enviar
      var t = 'presupuesto', ult = ultEnviada(r2, t);
      return (ult ? leerEmision(ult.eid) : Promise.resolve(null)).then(function (c) {
        cargando(false);
        if ((c && DOCS.igual(c.datos, hojaViva(r2, t))) || enviadoSinCopia(r2, t) === 'igual') return enviarValidado(r2, t);
        ir('hoja/' + encodeURIComponent(r.id) + '?modo=presupuesto&desde=gestionar&ap=presupuesto' + (ult ? '&cambios=1' : ''));
        if (ult) toast('Hay cambios sin validar: revísalos antes de enviar.');
      });
    }).catch(function (e) { cargando(false); toast(e.message, true); });
  }
  function recordarSenal(r) {
    if (S.sinConexion) return toast('Sin conexión.', true);
    var h = calcularHoja(r);
    var pedir = (r.firma && r.firma.enlace) ? Promise.resolve({ enlace: r.firma.enlace })
      : usarDB(function () { return DB.enlaceContrato(r.id, h.total); });
    cargando(true);
    pedir.then(function (d) {
      cargando(false);
      compartirEnlace(reserva(r.id) || r, d.enlace, 'recordar_senal');
    }).catch(function (e) { cargando(false); toast(e.message, true); });
  }
  function abrirComprobanteBase(pedir) {
    if (S.sinConexion) return toast('Sin conexión.', true);
    var w = window.open('', '_blank');
    if (w) { try { w.document.title = 'Cargando comprobante…'; w.document.body.innerHTML = '<p style="font:15px Arial,sans-serif;padding:24px;color:#555">Cargando el comprobante…</p>'; } catch (e) {} }
    cargando(true);
    usarDB(pedir).then(function (d) {
      cargando(false);
      var bin = atob(d.base64 || ''), arr = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      var blob = new Blob([arr], { type: d.mime || 'application/pdf' });
      var url = URL.createObjectURL(blob);
      if (w && !w.closed) {
        w.location.replace(url);
      } else {
        var a = document.createElement('a'); a.href = url; a.target = '_blank'; a.download = d.nombre || 'comprobante';
        document.body.appendChild(a); a.click(); a.remove();
      }
      setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
    }).catch(function (e) {
      cargando(false);
      if (w && !w.closed) w.close();
      toast(e.message || 'No se pudo abrir el comprobante.', true);
    });
  }
  function verComprobante(r) { abrirComprobanteBase(function () { return DB.verComprobante(r.id); }); }
  function verComprobantePago(r) { abrirComprobanteBase(function () { return DB.verComprobantePago(r.id); }); }

  // ---------------- 2.0.0 · Contrato (ver / imprimir, firmado o vista previa) ----------------
  function envolverIbanHtml(html, iban) {
    if (!iban) return html;
    var ibEsc = esc(iban);
    return html.split(ibEsc).join('<span class="iban">' + ibEsc + '</span>');
  }
  function htmlContrato(d, r) {
    var doc = d.documento || {}, c = doc.consentimiento || {}, casa = d.casa || {}, gd = (r && r.grupoDatos) || {}, nuevo = doc.diseno === 2;  // 2.21.0
    var hayEnt = !!((gd.entidad || '').trim() || (gd.cif || '').trim() || (gd.direccion || '').trim());
    var dniPrev = String(d.dni || gd.dni || '').trim();
    var repPrev = String(d.nombre || gd.representante || (r && r.responsable) || '').trim();
    function textoDe(b) {
      return envolverIbanHtml(esc(!d.firmado && b.entidad && b.alt && !hayEnt
        ? b.alt.replace(/\{representante\}/g, repPrev || '________').replace(/\{dni_frase\}/g, dniPrev ? ', con DNI ' + dniPrev : '') : b.x), casa.iban || cfg('casa.iban'));
    }
    if (nuevo) return DOCS.contrato({ casa: Object.assign(casaDoc(), casa), ref: r && r.id, estado: d.firmado ? 'Firmadas el ' + legible(String(d.firmadoEl || '').slice(0, 10)) : 'Sin firmar',
      bloques: (doc.bloques || []).map(function (b) { return { t: b.t, html: textoDe(b) }; }), observaciones: doc.observaciones || d.observaciones, consentimiento: c,
      imagenes: d.firmado && d.imagenes, comunicaciones: d.firmado && (d.comunicaciones || doc.comunicaciones), firmante: casa.firmante, cargo: casa.cargo, firma: d.firma, archivada: !!d.archivado,
      nombre: d.nombre, dni: d.dni || (d.archivado ? '(archivado)' : ''), cargoCliente: d.cargo, firmadoEl: d.firmado ? marcaLegible(d.firmadoEl) : '' });
    var cuerpo = (doc.bloques || []).map(function (b) {
      var x = textoDe(b);
      return b.t === 'h' ? '<h3 class="ct-h">' + x + '</h3>' : b.t === 'c' ? '<h4 class="ct-c">' + x + '</h4>' : b.t === 'd' ? '<p class="ct-d">' + x + '</p>' : '<p>' + x + '</p>';
    }).join('');
    // 2.5.3: el presupuesto resumido va al principio (un solo PDF con presupuesto y condiciones)
    var R = doc.presupuesto, pp = R && R.personas, nP = pp ? pp.adultos + pp.ninos + pp.bebes : 0;
    var pre = nP ? '<h3 class="ct-h">PRESUPUESTO</h3><p><b>' + nP + (nP === 1 ? ' persona' : ' personas') + '</b> · ' + pp.adultos + (pp.adultos === 1 ? ' adulto' : ' adultos') + (pp.ninos ? ' · ' + pp.ninos + (pp.ninos === 1 ? ' niño' : ' niños') : '') + (pp.bebes ? ' · ' + pp.bebes + (pp.bebes === 1 ? ' bebé' : ' bebés') : '') + '</p>' +  // 2.6.11: niños solo si hay
      '<table style="width:100%;border-collapse:collapse;margin:4px 0">' + (R.lineas || []).map(function (l) { return '<tr><td style="padding:3px 0">' + esc(l.txt) + '</td><td style="text-align:right">' + (l.incluido ? 'incluido' : euros(l.imp)) + '</td></tr>'; }).join('') + // 2.7.1
      '<tr><td style="padding:3px 0;border-top:1px solid #999"><b>Total previsto</b></td><td style="text-align:right;border-top:1px solid #999"><b>' + euros(R.total) + '</b></td></tr>' +
      '<tr><td style="padding:3px 0">Total por persona' + (R.pagantes !== nP ? ' (entre ' + R.pagantes + ' que pagan)' : '') + '</td><td style="text-align:right">' + (R.pagantes ? euros(R.porPersona) : '—') + '</td></tr></table>' +
      (doc.horarios ? '<p><small>Horarios de la Casa: desayuno ' + esc(hCorta(doc.horarios.desayuno)) + ' · comida ' + esc(hCorta(doc.horarios.comida)) + ' · cena ' + esc(hCorta(doc.horarios.cena)) + '.</small></p>' : '') +  // 2.8.0
      '<p><small>Los cambios posteriores se ajustan en la liquidación.' + (!R.hayEspacios ? ' * Sin incluir el uso de espacios (salón, salas, capilla, garaje).' : (R.consultar ? ' * Sin incluir los conceptos «a consultar».' : '')) + '</small></p>' : ''; // 2.7.1
    // 2.8.1: la firma va como imagen (el PDF archivado no escalaba bien el SVG y la cortaba)
    var firmaSvg = d.firma ? '<div class="ct-firma ct-firma-caja"><img class="ct-firma-img" alt="Firma" src="' + DOCS.srcFirma(d.firma) + '"></div>' : d.archivado ? '<div class="ct-firma archivada">Firma archivada. Está en el PDF firmado de Drive.</div>' : '<div class="ct-firma vacia"></div>';
    if (doc.observaciones || d.observaciones) pre += '<h3 class="ct-h">OBSERVACIONES DEL GRUPO</h3><p>' + esc(doc.observaciones || d.observaciones) + '</p>';  // 2.8.0
    return '<div class="hoja-doc contrato-doc">' + pre + cuerpo +
      '<h3 class="ct-h">INFORMACIÓN ' + (c.basico ? 'COMPLETA ' : '') + 'SOBRE PROTECCIÓN DE DATOS</h3>' + String(c.datos || '').split(/\n+/).map(function (p) { return '<p>' + esc(p) + '</p>'; }).join('') +
      (c.imagenes ? '<p><b>' + (d.firmado && d.imagenes ? '☑' : '☐') + '</b> ' + esc(c.imagenes) + '</p>' : '') +
      (c.comunicaciones ? '<p><b>' + (d.firmado && (d.comunicaciones || doc.comunicaciones) ? '☑' : '☐') + '</b> ' + esc(c.comunicaciones) + '</p>' : '') +
      (c.autorizacion ? '<p><b>Declaración:</b> ' + esc(c.autorizacion) + '</p>' : '') +
      '<div class="ct-firmas"><div><small>Por el prestador del servicio</small><div class="ct-firma ct-firma-caja"><img class="ct-sello" alt="Sello de la Administración diocesana" src="img/sello-economo.png"></div><b>' + esc(casa.firmante || '') + '</b><br>' + esc(casa.cargo || '') + '</div>' +
      '<div><small>Por el cliente</small>' + firmaSvg + '<b>' + esc(d.nombre || '') + '</b>' + (d.dni ? '<br>DNI ' + esc(d.dni) : d.archivado ? '<br>DNI (archivado)' : '') + (d.cargo ? ' · ' + esc(d.cargo) : '') +
      (d.firmado ? '<br><small>Firmado electrónicamente el ' + esc(marcaLegible(d.firmadoEl)) + '</small>' : '') + '</div></div></div>';
  }
  function pintarContrato(id) {
    var r = reserva(id);
    var dest = destinoTrabajo(id, 'presupuesto');
    var pieVolver = '<div class="pie-form pie-volver"><button type="button" class="btn borde js-volver">‹ Volver</button></div>';
    if (!r) { vista.innerHTML = botonVolver() + '<div class="vacio">La reserva no existe.</div>' + pieVolver; enlazarVolver(null, dest, true); return; }
    vista.innerHTML = botonVolver() + '<div class="vacio">Cargando el contrato…</div>' + pieVolver;
    enlazarVolver(null, dest, true);
    cargando(true);
    usarDB(function () { return DB.verContrato(r.id, r.firma && r.firma.importe ? undefined : calcularHoja(r).total); }).then(function (d) {
      cargando(false);
      var htmlDocCt = htmlContrato(d, r), todo = !!(ruta().q || {}).todo && d.firmado && d.aceptado;
      if (todo) {  // 2.42.0: «Ver lo firmado»: el presupuesto aceptado y, detrás, las condiciones
        $('#tituloVista').textContent = 'Lo firmado';
        htmlDocCt = (d.aceptado.sinFijar ? '<p class="hd-aviso">Aceptado antes de la versión 2.10.0: falta fijar su copia (Ajustes › Mantenimiento › «Fijar presupuestos ya aceptados»).</p>' : '') +
          DOCS.hoja(d.aceptado) + '<div class="salto-doc">' + htmlDocCt + '</div>';
      }
      vista.innerHTML = botonVolver() + '<div class="hoja-barra"><div class="fila-btns">' +
        (!d.firmado ? '<button class="btn sec" id="ctEnviar">Enviar para aceptar</button>' : '') +
        (d.firmado ? '<button class="btn" id="ctPdf">Imprimir / PDF</button>' : '') + '</div>' +  // 2.18.0: sin firmar, solo en pantalla
        (d.firmado ? '<p class="sub" style="margin:8px 0 0">Aceptado y firmado por <b>' + esc(d.nombre) + '</b> el ' + esc(marcaLegible(d.firmadoEl)) + '.' + (d.archivado ? '<br>' + textoArchivado(d.archivado) : '') + '</p>'
          : '<p class="sub" style="margin:8px 0 0">Vista previa: el grupo aún no lo ha aceptado.' + (d.incompleto ? ' <b>Falta completar el texto de las condiciones en Administración › Contrato.</b>' : '') + '</p>') + '</div>' +
        '<div class="hoja-marco">' + htmlDocCt + '</div>' + pieVolver;
      enlazarVolver(null, dest, true);
      if ($('#ctEnviar')) $('#ctEnviar').onclick = function () { enviarContrato(r); };
      if ($('#ctPdf')) $('#ctPdf').onclick = function () {
        archivarPendientes(r);  // 2.10.0: solo si aún no tiene PDF
        sacarPdf(htmlDocCt, (todo ? 'Presupuesto aceptado y condiciones · ' : 'Condiciones · ') + r.grupo);
      };
    }).catch(function (e) { cargando(false); vista.innerHTML = botonVolver() + '<div class="vacio">' + esc(e.message) + '</div>' + pieVolver; enlazarVolver(null, dest, true); });
  }

  // ---------- 2.38.0 · Reabrir una reserva ----------
  // Bloqueada (r.candado): 'presupuesto' = validado, no se toca nada; 'confirmada' = fechas y horas. «Reabrir la reserva» (en «Editar») pide el motivo una vez
  // y vale para todos los cambios hasta salir de «Editar» y «Cambiar un día concreto». No se guarda ningún estado «abierta»: el motivo viaja con cada cambio.
  function puedeReabrir() { return !!S.datos.esAdmin || cfg('permiso.reabrir').split(',').some(function (n) { return n.trim() === S.gestor; }); }
  function reabierta(r) { return !!(S.reab && r && S.reab.id === r.id); }
  function motivoReab(r) { return reabierta(r) ? { motivo: S.reab.motivo } : null; }
  /** Al salir de la edición: vuelve a quedar bloqueada y, si se ha cambiado algo, se valida una sola versión nueva del presupuesto. */
  function cerrarReapertura() { var x = S.reab; S.reab = null; if (x && x.guardado) (S.cola || Promise.resolve()).then(function () { return autoValidar(x.id, true); }); }
  function textoCandado(r) {
    return r.candado === 'presupuesto' ? '<b>Presupuesto validado.</b> No se pueden cambiar las fechas, las horas, las personas, los servicios, el precio ni la fianza.' : '<b>Reserva confirmada.</b> No se pueden cambiar las fechas ni las horas.';
  }
  function editarReserva(r) { ir('editar/' + encodeURIComponent(r.id)); }
  function reabrirReserva(r, despues) {
    modal('<h2 style="margin:0 0 6px">Reabrir la reserva</h2><p class="sub" style="margin:0 0 10px">Podrás hacer todos los cambios que hagan falta. Al guardar y salir, se vuelve a bloquear.' +
      (hoyTxt() >= r.entrada ? ' La estancia ya ha empezado o ha terminado: el cambio se tendrá en cuenta en la liquidación.' : esAceptada(r) ? ' El grupo ya ha firmado: lo firmado no cambia y se crea un presupuesto actualizado, que rige sin firma nueva. Comunícaselo al grupo.' : r.candado === 'presupuesto' ? ' Se validará una versión nueva del presupuesto, que habrá que enviar al grupo.' : '') + '</p>' +
      '<label class="campo"><span>Motivo (queda en la bitácora)</span><textarea class="entrada" id="raTxt" rows="3" maxlength="300"></textarea></label>' +
      '<div class="fila-btns" style="margin-top:12px"><button type="button" class="btn borde" data-r="0">Volver</button><button type="button" class="btn" data-r="1">Reabrir</button></div>', function (e, cerrar) {
      var b = e.target.closest('[data-r]'); if (!b) return;
      if (b.dataset.r === '0') return cerrar();
      var t = $('#raTxt').value.trim();
      if (t.length < 3) { $('#raTxt').focus(); return toast('Escribe el motivo.', true); }
      S.reab = { id: r.id, motivo: t }; cerrar(); despues();
    });
    setTimeout(function () { var t = $('#raTxt'); if (t) t.focus(); }, 50);
  }
  /**
   * 2.31.0: si ya había un presupuesto validado (o el firmado) y la reserva ha cambiado, se valida al momento la versión nueva:
   * sin firmar, la siguiente del presupuesto; firmado, el «presupuesto actualizado», que rige sin firma nueva. Después, «Enviar al grupo».
   */
  function autoValidar(id, reab) {  // reab (2.38.0): tras una reapertura, aunque ya esté otra vez bloqueada
    var r = reserva(id); if (!r || r.liquidada || tipo(r) === 'Bloqueo' || r.estado === 'Cancelada' || (r.bloqueada && !reab)) return Promise.resolve();
    var acep = esAceptada(r), tipoDoc = acep ? 'actualizado' : 'presupuesto';
    if (acep && hoyTxt() >= r.entrada) return Promise.resolve();  // durante la estancia, lo que cambie va a la liquidación
    var base = acep ? (ultValidada(r, 'actualizado') || emisionesDe(r, 'aceptado').pop()) : ultValidada(r, 'presupuesto');
    if (!base || diaNuevo(r) && !acep && !ultValidada(r, 'presupuesto')) return Promise.resolve();
    return leerEmision(base.eid).then(function (c) {
      var x = reserva(id) || r, d = hojaViva(x, tipoDoc);
      if (c && c.datos && DOCS.igual(c.datos, d)) return;
      return usarDB(function () { return DB.emitirDocumento(id, tipoDoc, { enviado: true, validar: true, visto: DOCS.aPagar(d) }); }).then(function (e) {
        if (e && e.emision && e.datos) COPIAS[e.emision.eid] = Object.assign({}, e.emision, { datos: e.datos });
        toast((acep ? 'Presupuesto actualizado' : 'Presupuesto') + (e && e.emision ? ' · v' + e.emision.version : '') + ' validado. Falta enviarlo al grupo.');
        setTimeout(function () { archivarPendientes(reserva(id)); }, 1500);
        repintarSiToca(id);
      });
    }).catch(function (e) { toast(e.message || 'No se pudo validar el presupuesto nuevo.', true); });
  }
  /** 2.10.1: las marcas y notas salen en pantalla al momento y se guardan por detrás (los textos son los del puente). */
  var MARCAS = { nota: 'Nota', reserva_confirmada: 'Reserva confirmada', fianza_pagada: 'Fianza pagada', fianza_pendiente: 'Fianza pendiente', cobrado: 'Cobrado', cobrado_no: 'Cobro: marcado sin cobrar',
    fianza_descontada: 'Fianza descontada en la liquidación', fianza_por_devolver: 'Devolver fianza', fianza_devuelta: 'Fianza devuelta', fianza_devolucion_no: 'Fianza: marca deshecha',
    liquidacion_no: 'Liquidación: marcada sin enviar', presupuesto_actualizado_sin_envio: 'Presupuesto actualizado sin enviar' };
  function anotar(r, tipoNota, texto, ok) {
    if (S.sinConexion) return toast('Sin conexión.', true);
    if (MARCAS[tipoNota]) {
      guardarEnSegundoPlano(r.id, function (x) {
        var cuando = new Date(), f = aTexto(cuando) + ' ' + pad(cuando.getHours()) + ':' + pad(cuando.getMinutes());
        function nota(accion, detalle) { x.bitacora = [{ fecha: f, gestor: S.gestor, accion: accion, detalle: detalle }].concat(x.bitacora || []); }
        nota(MARCAS[tipoNota], texto || x.grupo);
        if (tipoNota === 'reserva_confirmada') x.estado = 'Confirmada';
        if (tipoNota === 'liquidacion_no') x.liquidada = false;
      }, function () { return DB.anotar(r.id, tipoNota, texto); }, 'Anotación');
      return tipoNota === 'liquidacion_no' ? pintar() : repintarSiToca(r.id);
    }
    cargando(true);
    usarDB(function () { return DB.anotar(r.id, tipoNota, texto); })
      .then(function () { if (ok) toast(ok); repintarSiToca(r.id); })
      .catch(function (e) { toast(e.message, true); }).then(function () { cargando(false); });
  }

  // ---------- 2.38.0 · Bitácora en palabras claras ----------
  // La hoja guarda siempre los mismos nombres de acción (la app los usa para saber en qué paso está cada reserva). Aquí solo se decide cómo se leen.
  var BIT_CAMPO = /^(grupo|responsable|teléfono|correo|entrada|hora de entrada|salida|hora de salida|personas|Personas|estado|tipo|paga fianza|hora confirmada|comidas|observaciones|aviso para la cocina|entidad|CIF|domicilio|representante|DNI|cargo|fianza pagada \(€\)|precio cerrado adulto \(€\)|precio cerrado niño \(€\)|hab\. \d+|(?:Desayuno|Comida|Cena|Noche|Salón|Salas|Capilla|Garaje) \([^)]*\)): ([\s\S]*)$/;
  var BIT_GRUPO = { grupo: 'nombre', responsable: 'contacto', 'teléfono': 'contacto', correo: 'contacto', entrada: 'fechas', salida: 'fechas', 'hora de entrada': 'fechas', 'hora de salida': 'fechas', personas: 'personas', Personas: 'personas',
    estado: 'estado', tipo: 'tipo', 'paga fianza': 'fianza', 'fianza pagada (€)': 'importe', 'precio cerrado adulto (€)': 'precio', 'precio cerrado niño (€)': 'precio', comidas: 'comidas', observaciones: 'obs', 'aviso para la cocina': 'cocina',
    entidad: 'doc', CIF: 'doc', domicilio: 'doc', representante: 'doc', DNI: 'doc', cargo: 'doc' };
  var BIT_TITULO = { nombre: 'Nombre del grupo cambiado', contacto: 'Contacto cambiado', personas: 'Personas cambiadas', estado: 'Estado cambiado', tipo: 'Tipo de reserva cambiado', fianza: '¿Paga fianza?', importe: 'Importe de la fianza cambiado',
    precio: 'Precio cerrado cambiado', comidas: '¿Necesitan comidas?', obs: 'Observaciones cambiadas', cocina: 'Horario especial de comidas (aviso para la cocina)', doc: 'Datos para los documentos cambiados', hab: 'Habitaciones cambiadas', serv: 'Comidas, noches y salas cambiadas' };
  /** « · entrada: a → b · salida: c → d» → «Fechas cambiadas: entrada a → b, salida c → d». */
  function textoCambios(t) {
    var partes = [], orden = [], por = {};
    String(t || '').split(' · ').forEach(function (p) { if (!p) return; if (BIT_CAMPO.test(p) || !partes.length) partes.push(p); else partes[partes.length - 1] += ' · ' + p; });
    partes.forEach(function (p) {
      var m = p.match(BIT_CAMPO), g, v;
      if (!m) { g = 'otros'; v = p; }
      else if (m[1] === 'hora confirmada') { g = 'hora'; v = /→ No$/.test(m[2]) ? 'Hora pendiente de que la confirme el grupo' : 'Hora ya confirmada'; }
      else if (/^hab\./.test(m[1])) { g = 'hab'; v = m[1] + ' ' + m[2]; }
      else if (/\)$/.test(m[1]) && !BIT_GRUPO[m[1]]) {
        g = 'serv'; var x = m[2].split(' → ');
        v = m[1] + (x[1] === 'no' ? ' se quita' : x[0] === 'no' ? ' se añade' + (x[1] === 'sí' ? '' : ' (' + x[1] + ')') : ' ' + m[2]);
      } else { g = BIT_GRUPO[m[1]]; v = (g === 'fechas' || g === 'contacto' || g === 'doc' || g === 'precio' ? m[1].replace(/ \(€\)$/, '').replace('precio cerrado ', 'por ') + ' ' : '') + m[2]; }
      if (!por[g]) { por[g] = []; orden.push(g); }
      if (g === 'fechas') { por[g].f = por[g].f || !/^hora/.test(m[1]); por[g].h = por[g].h || /^hora/.test(m[1]); }
      por[g].push(v);
    });
    return orden.map(function (g) {
      var l = por[g];
      if (g === 'otros' || g === 'hora') return l.join('; ');
      return (g === 'fechas' ? (l.f && l.h ? 'Fechas y horas cambiadas' : l.f ? 'Fechas cambiadas' : 'Horas cambiadas') : BIT_TITULO[g]) + ': ' + l.join('; ');
    }).join(' · ');
  }
  var BIT_TEXTO = {
    'Reserva confirmada': 'Reserva confirmada', Cancelar: 'Reserva cancelada', Borrar: 'Reserva borrada',
    'Contrato: enlace creado': 'Enlace para firmar creado (aún sin enviar)', 'Contrato: marcado sin enviar': 'Se anula el envío del presupuesto y las condiciones',
    'Presupuesto: marcado sin enviar': 'Se anula el envío del presupuesto', 'Presupuesto actualizado: marcado sin enviar': 'Se anula el envío del presupuesto actualizado',
    'Contrato firmado en papel': 'Condiciones firmadas en papel', 'Contrato: marcado sin firmar': 'Se anula la firma en papel',
    'Presupuesto aceptado: copia completada': 'Copia del presupuesto aceptado completada con los importes firmados',
    'Formulario: enlace creado': 'Enlace del formulario creado (aún sin enviar)', 'Formulario: enlace enviado por WhatsApp': 'Formulario enviado al grupo por WhatsApp', 'Formulario: enlace enviado por correo': 'Formulario enviado al grupo por correo',
    'Formulario: enlace copiado': 'Enlace del formulario copiado para enviarlo', 'Formulario: enlace compartido': 'Enlace del formulario compartido', 'Formulario: reabierto': 'Formulario reabierto: el grupo puede corregirlo', 'Formulario: cerrado': 'Formulario cerrado: el grupo ya no puede cambiarlo',
    'Fianza recordada': 'Recordatorio de la fianza enviado al grupo', 'Señal recordada': 'Recordatorio de la fianza enviado al grupo',
    'Fianza: marca deshecha': 'Se anula lo anotado sobre la devolución de la fianza', 'Fianza: no llegó a pagarse': 'La fianza no llegó a pagarse', 'Cobro: marcado sin cobrar': 'Se anula el cobro anotado',
    'Enlace de pago: pendiente': 'Liquidación pendiente de enviar al grupo', 'Opinión pedida': 'Cuestionario de opinión enviado al grupo',
    'Aviso provisional': 'Correo a la Casa: sigue provisional a un mes de la entrada', 'Aviso señal': 'Correo a la Casa: fianza pendiente', 'Aviso habitaciones': 'Correo a la Casa: habitaciones sin repartir', 'Aviso formulario': 'Correo a la Casa: hay que enviar el formulario',
    'Archivo no actualizado': 'Error: no se pudo mover el documento en Drive', 'Comprobante no archivado': 'Error: no se pudo guardar el comprobante en Drive', 'Copia del documento aceptado no guardada': 'Error: no se pudo guardar la copia del presupuesto aceptado',
    'Aviso de formulario no enviado': 'Error: no salió el correo de «formulario recibido»', 'Aviso de firma no enviado': 'Error: no salió el correo de «condiciones aceptadas»', 'Aviso de comprobante no enviado': 'Error: no salió el correo de «comprobante recibido»', 'Aviso de opinión no enviado': 'Error: no salió el correo con la opinión del grupo',
    'Horas 2.7.0': 'Horas puestas por defecto (18:00 a 16:00), por confirmar'
  };
  // Marcas de dinero: se añade el importe si la anotación lo guardó (las antiguas no lo tienen)
  var BIT_DINERO = { 'Fianza pagada': 'Fianza pagada', 'Señal pagada': 'Fianza pagada', 'Fianza pendiente': 'Fianza marcada como no pagada', 'Señal pendiente': 'Fianza marcada como no pagada', 'Devolver fianza': 'Fianza pendiente de devolver al grupo',
    'Fianza devuelta': 'Fianza devuelta al grupo', 'Fianza descontada en la liquidación': 'Fianza descontada en la liquidación', Cobrado: 'Liquidación cobrada' };
  /** Bitácora: texto para cada anotación. */
  function textoBitacora(b) {
    var a = b.accion, d = String(b.detalle || ''), ver = /^v\d/.test(d) ? ' · ' + d : '', m;
    var cam = /^Cambios · /.test(d) ? textoCambios(d.slice(10)) : '';  // 2.10.0: antes → después
    if (a === 'Nota') return '📝 ' + d;
    if (a === 'Crear') {
      m = d.match(/(\d{4}-\d{2}-\d{2})→(\d{4}-\d{2}-\d{2}) · (\d+) pers\./);
      return 'Reserva creada' + (m ? ': ' + legible(m[1]) + ' → ' + legible(m[2]) + (+m[3] ? ', ' + m[3] + (m[3] === '1' ? ' persona' : ' personas') : '') : '') + ' (' + (d.split(' · ').pop() || '').toLowerCase() + ')';
    }
    if (a === 'Reserva reabierta') { var k = d.indexOf(' · Cambios · '); return 'Reserva reabierta · ' + (k < 0 ? d : d.slice(0, k) + ' · ' + textoCambios(d.slice(k + 13))); }
    if (a === 'Presupuesto reabierto') { m = d.match(/^(v\d+) · ([\s\S]*)$/); return m ? 'Presupuesto ' + m[1] + ' reabierto · Motivo: ' + m[2] : a; }
    if (a === 'Modificar') return cam || 'Datos de la reserva guardados';
    if (a === 'Servicios') return cam || 'Servicios guardados';
    if (a === 'Formulario: cambios al aplicar') return 'Al aplicar el formulario del grupo · ' + cam;
    if (a === 'Formulario: observaciones') return 'Observaciones del grupo en el formulario: ' + d;  // 2.40.0
    if (a === 'Formulario: cambios de habitaciones') return 'Según el formulario del grupo · ' + cam;
    if (cam) return a + ' · ' + cam;
    if (a === 'Presupuesto actualizado sin enviar') return 'Presupuesto actualizado' + (d.match(/^v\d+/) ? ' ' + d.match(/^v\d+/)[0] : '') + ' · sin enviar al grupo · ' + motivoSinEnvio(b);  // 2.39.0
    if (a === 'Liquidación: marcada sin enviar') return 'Liquidación abierta para corregirla' + (d && d.indexOf('→') < 0 ? ' · Motivo: ' + d : '');
    if (b.fecha >= DESDE_ENVIO && ver) {  // 2.19.0: validar y enviar son dos anotaciones
      if (a === 'Contrato enviado' || a === 'Presupuesto enviado') return 'Presupuesto validado' + ver;
      if (a === 'Presupuesto actualizado enviado') return 'Presupuesto actualizado validado' + ver;
      if (a === 'Liquidación enviada') return 'Liquidación validada' + ver;
    }
    var medio = /^(WhatsApp|Correo|Copiado)$/.test(d) ? ' · ' + d : '';
    if (a === 'Enlace de pago enviado') return (b.fecha >= DESDE_ENVIO ? 'Liquidación enviada al grupo' : 'Enlace de pago enviado al grupo') + medio;
    if (a === 'Contrato enviado') return 'Presupuesto y condiciones enviados al grupo' + ver;
    if (a === 'Presupuesto enviado' || a === 'Presupuesto actualizado enviado') return a + ' al grupo' + ver;
    if (a === 'Liquidación enviada') return a + ver;
    if (a === 'Contrato firmado') { m = d.split(' · '); return 'Condiciones firmadas por ' + m[0] + m.slice(1).filter(function (x) { return /€$/.test(x); }).map(function (x) { return ' · ' + x; }).join(''); }
    if (BIT_DINERO[a]) return BIT_DINERO[a] + (/€/.test(d) ? ' · ' + d : '');
    if (a === 'Reparto de habitaciones') { m = d.split(/ · (?=hab\. )/); return 'Reparto de habitaciones guardado: ' + m[0] + (m.length > 1 ? ' · ' + textoCambios(m.slice(1).join(' · ')) : ''); }
    if (a === 'Reparto: habitaciones no libres') return 'Habitaciones elegidas por el grupo que ya no estaban libres: ' + d;
    if (a === 'Formulario recibido') { m = d.match(/v\d+$/); return 'Formulario recibido del grupo' + (m ? ' · ' + m[0] : ''); }
    if (a === 'Formulario aplicado') { m = d.match(/ · \d+ hab\. propuestas/); return 'Formulario del grupo aplicado a la reserva' + (m ? m[0] : ''); }
    if (a === 'Comprobante de señal') return 'Comprobante de la fianza recibido (' + d + ')';
    if (a === 'Comprobante de pago recibido') return a + (d ? ' (' + d + ')' : '');
    if (a === 'Opinión recibida') return 'Opinión del grupo recibida' + (d ? ' · ' + d : '');
    if (a === 'Firma: observaciones') return 'Observaciones del grupo al firmar: ' + d;
    if ((m = a.match(/^Firma: personas (.*)$/))) return 'Personas cambiadas por el grupo al firmar: ' + m[1];
    if ((m = a.match(/^Firma: datos de contacto cambiados: ([\s\S]*)$/))) return 'Contacto cambiado por el grupo al firmar: ' + m[1];
    return BIT_TEXTO[a] || a;
  }

  /** 2.3.0: Día de la semana, fecha y hora (p. ej. «viernes 27/11/2026, 18:00»). */
  function fechaCompleta(f, h) {
    if (!f) return '—';
    var sem = aFecha(f).toLocaleDateString('es-ES', { weekday: 'long' });
    return sem + ' ' + legible(f) + (h ? ', ' + h : '');
  }
  /** 2.3.0 / 2.6.0: Resumen de personas (adultos, niños y bebés) de una reserva. */
  function textoPersonas(r) {
    var adMax = 0, niMax = 0, beMax = 0;
    var fDat = r.formulario && r.formulario.datos;
    (r.servicios || []).forEach(function (x) {
      if (SALAS.indexOf(x.servicio) < 0) {
        adMax = Math.max(adMax, x.adultos || 0);
        niMax = Math.max(niMax, x.ninos || 0);
        beMax = Math.max(beMax, x.bebes || 0);
      }
    });
    if (!adMax && !niMax && !beMax && fDat && fDat.personas) {
      adMax = fDat.personas.adultos || 0;
      niMax = fDat.personas.ninos || 0;
      beMax = fDat.personas.bebes || 0;
    }
    if (adMax || niMax || beMax) {
      var tot = r.personas || (adMax + niMax + beMax);
      var des = [];
      if (adMax || (!niMax && !beMax)) des.push(adMax + ' adulto' + (adMax === 1 ? '' : 's'));
      if (niMax) des.push(niMax + ' niño' + (niMax === 1 ? '' : 's'));
      if (beMax) des.push(beMax + ' bebé' + (beMax === 1 ? '' : 's'));
      return tot + ' (' + des.join(' · ') + ')';
    }
    return (r.personas || 0) + ' persona' + ((r.personas || 0) === 1 ? '' : 's');
  }

  /** 2.4.0: FICHA (reserva/ID): tarjeta de resumen para consultar y barra inferior con Siguiente paso + Volver / Gestionar. */
  function pintarDetalle(id) {
    var r = reserva(id);
    var origen = S.origenFicha || 'calendario';
    if (!r) { vista.innerHTML = botonVolver() + '<div class="vacio">La reserva no existe.</div>'; enlazarVolver(null, origen, true); return; }
    var q = ruta().q || {};
    // Los enlaces con ?abrir=apartado (p. ej. desde los correos de aviso) abren directamente Gestionar con ese apartado desplegado
    if (q.abrir) { location.replace('#/gestionar/' + encodeURIComponent(r.id) + '?abrir=' + encodeURIComponent(q.abrir)); return; }
    archivarPendientes(r);
    $('#tituloVista').textContent = r.grupo;
    var tel = String(r.telefono || '').replace(/[^\d+]/g, '');
    var bloq = tipo(r) === 'Bloqueo', canc = r.estado === 'Cancelada', aloj = tipo(r) === 'Alojamiento';
    var pasos = (bloq || canc) ? [] : pasosReserva(r, 'ficha');
    var sig = pasoActual(pasos);
    var idq = encodeURIComponent(r.id);

    var estHtml = canc ? '<span class="etiqueta cancelada">Cancelada</span>'
      : bloq ? '<span class="etiqueta tipo">Bloqueo</span>'
      : r.estado === 'Provisional' ? '<span class="etiqueta provisional">Provisional</span>'
      : '<span class="etiqueta">Confirmada</span>';

    var nNoches = noches(r);
    var respHtml = String(r.responsable || '').trim() ? esc(r.responsable) : '<b class="hf-rojo">Falta</b>';
    var telHtml = String(r.telefono || '').trim() ? (tel ? '<a href="tel:' + esc(tel) + '">' + esc(r.telefono) + '</a>' : esc(r.telefono)) : '<b class="hf-rojo">Falta</b>';
    var mailHtml = String(r.email || '').trim() ? '<a href="mailto:' + esc(r.email) + '">' + esc(r.email) + '</a>' : '<b class="hf-rojo">Falta</b>';

    var nHabs = (r.asignaciones || []).length;
    var persHabTxt = esc(textoPersonas(r)) + (aloj && nHabs ? ' · ' + nHabs + ' hab. (' + pernoctan(r) + ' pernoctan)' : '');

    var fDat = r.formulario && r.formulario.datos;
    var aler = (r.alergias && r.alergias.length) ? r.alergias : ((fDat && fDat.alergias) || []);
    var alerHtml = r.archivado ? 'Archivadas el ' + esc(legible(r.archivado.slice(0, 10))) : aler.length
      ? '<span class="ficha-ambar">' + aler.length + (aler.length === 1 ? ' persona' : ' personas') + '</span>'
      : 'Sin alergias';

    var fz = senalPagada(r), fi = r.firma;
    var senalHtml = r.pagaFianza === 'No' ? 'No paga' : fz.pagada ? '<span class="ficha-ok">Pagada</span>'
      : (fi && fi.comprobante) ? '<span class="ficha-ambar">Comprobante recibido</span>'
      : 'Pendiente';

    var fases = pasos.length ? fasesReserva(pasos) : [], fA = fases.actual;  // 2.24.0: «Paso 2 de 3 · Esperando al grupo: …»
    var faltaHtml = fA ? '<span class="ficha-ambar">Paso ' + fA.n + ' de ' + fases.length + '</span> · ' + (fA.quien === 'casa' ? 'Toca a la Casa' : esc(fA.txt))
      : '<span class="ficha-ok">Completa</span>';

    vista.innerHTML =
      '<div class="tarjeta ficha-res ' + clases(r) + '">' +
        '<div class="ficha-cab"><h2>' + esc(r.grupo) + '</h2>' + estHtml + '</div>' +
        '<div class="dato"><span>Entrada:</span><span>' + esc(fechaCompleta(r.entrada, hE(r))) + '</span></div>' +
        '<div class="dato"><span>Salida:</span><span>' + esc(fechaCompleta(r.salida, hS(r))) + '</span></div>' +
        (aloj ? '<div class="dato"><span>Noches</span><span>' + nNoches + (nNoches === 1 ? ' noche' : ' noches') + '</span></div>' : '') +
        numerosHtml(r) +  // 2.30.0
        (!bloq ? (
          '<div class="dato"><span>Responsable</span><span>' + respHtml + '</span></div>' +
          '<div class="dato"><span>Teléfono</span><span>' + telHtml + '</span></div>' +
          '<div class="dato"><span>Correo</span><span>' + mailHtml + '</span></div>' +
          '<div class="dato"><span>Personas' + (aloj && nHabs ? ' y hab.' : '') + '</span><span>' + persHabTxt + '</span></div>' +
          '<div class="dato"><span>Alergias</span><span>' + alerHtml + '</span></div>' +
          (avisoCocina(r) ? '<div class="dato"><span>Aviso para la cocina</span><span><span class="etiqueta horario">Horario especial</span><br>' + esc(avisoCocina(r)) + '</span></div>' : '') +  // 2.41.0
          (obsGrupo(r) ? '<div class="dato"><span>Observaciones del grupo</span><span>' + (obsGrupo(r).horario && !avisoCocina(r) ? '<span class="ficha-ambar">Horario especial de comidas</span><br>' : '') + esc(obsGrupo(r).txt) + '</span></div>' : '') +  // 2.40.0
          '<div class="dato"><span>Fianza</span><span>' + senalHtml + '</span></div>' +
          (!canc ? '<div class="dato"><span>Ahora</span><span>' + faltaHtml + '</span></div>' : '')
        ) : '') +
        (r.observaciones ? '<div class="dato"><span>Observaciones</span><span>' + esc(r.observaciones) + '</span></div>' : '') +
      '</div>' +
      '<div class="pie-form pie-ficha">' +
        (!bloq && !canc && sig ? '<button type="button" class="btn ancho pie-ficha-sig" id="dSig">Siguiente paso: ' + esc(sig.sig) + '</button>' : '') +
        '<div class="pie-ficha-nav">' +
          '<button type="button" class="btn borde js-volver">‹ Volver</button>' +
          '<button type="button" class="btn sec" id="dIrGestionar">Gestionar</button>' +
        '</div>' +
      '</div>';

    enlazarVolver(null, origen, true);
    if ($('#dSig')) $('#dSig').onclick = function () {
      if (sig.sigFn) return sig.sigFn();
      if (sig.ver || !sig.main) return ir('gestionar/' + idq + '?abrir=' + sig.id);  // hay que comprobar algo antes
      pulsarBoton(r, sig.main);
    };
    $('#dIrGestionar').onclick = function () { ir('gestionar/' + idq); };
  }

  /** 2.40.0: lo que el grupo escribió en «Observaciones» de su formulario: { txt, horario } o null. */
  function obsGrupo(r) {
    var d = r.formulario && r.formulario.datos, t = String((d && d.habitaciones && d.habitaciones.observaciones) || '').trim(), h = !!d && d.horarioEspecial === 'Sí';
    return t || h ? { txt: t, horario: h } : null;
  }
  // 2.7.1: línea fija con tipo y fechas debajo del título de Gestionar
  /** 2.30.0: números de presupuesto y liquidación (CMM-P-27/001…), si los tiene. */
  function numerosHtml(r) {
    return (r.numPresupuesto ? '<div class="dato"><span>Nº presupuesto</span><span>' + esc(r.numPresupuesto) + '</span></div>' : '') +
      (r.numLiquidacion ? '<div class="dato"><span>Nº liquidación</span><span>' + esc(r.numLiquidacion) + '</span></div>' : '');
  }
  function lineaFechasGestionar(r) {
    var de = aFecha(r.entrada), ds = aFecha(r.salida);
    var fe = de.toLocaleDateString('es-ES', { weekday: 'short' }).replace('.', '') + ' ' + legible(r.entrada);
    var fs = ds.toLocaleDateString('es-ES', { weekday: 'short' }).replace('.', '') + ' ' +
      (de.getFullYear() === ds.getFullYear() ? pad(ds.getDate()) + '/' + pad(ds.getMonth() + 1) : legible(r.salida));
    var he = tipo(r) === 'Bloqueo' ? '' : hE(r), hs = tipo(r) === 'Bloqueo' ? '' : hS(r);
    return tipo(r) + ' · ' + fe + (he ? ' ' + he : '') + ' → ' + fs + (hs ? ' ' + hs : '');
  }

  /** 2.24.0: GESTIONAR (gestionar/ID): tres pasos (fasesReserva), cada uno con un botón principal y «Más opciones», la bitácora y cancelar o borrar. «‹ Volver» regresa a la ficha. */
  function pintarGestionar(id) {
    var r = reserva(id);
    if (!r) { vista.innerHTML = botonVolver() + '<div class="vacio">La reserva no existe.</div>'; enlazarVolver(null, S.origenFicha || 'calendario', true); return; }
    archivarPendientes(r);
    $('#tituloVista').textContent = 'Gestionar · ' + r.grupo;
    var q = ruta().q || {};
    var tel = String(r.telefono || '').replace(/[^\d+]/g, '');
    var bloq = tipo(r) === 'Bloqueo', canc = r.estado === 'Cancelada', aloj = tipo(r) === 'Alojamiento';
    var pasos = (bloq || canc) ? [] : pasosReserva(r, 'gestionar');
    var ICON = { ok: '✓', ahora: '●', aviso: '!', pend: '○' };
    var bit = r.bitacora || [], verTodo = S.bitTodo === r.id, bitAbierta = S.bitAbierta === r.id || q.abrir === 'bitacora';
    var bitHtml = bit.length ? (verTodo ? bit : bit.slice(0, 5)).map(function (b) {
      return '<li><span class="bit-f">' + esc(marcaLegible(b.fecha)) + '</span><span class="bit-q">' + esc(b.gestor) + '</span><span class="bit-t">' + esc(textoBitacora(b)) + '</span></li>';
    }).join('') : '<li class="sub">Aún no hay anotaciones.</li>';
    var datos =
      '<div class="dato"><span>Tipo</span><span>' + esc(tipo(r)) + '</span></div>' +
      (!bloq ? '<div class="dato"><span>Responsable</span><span>' + esc(r.responsable || '—') + '</span></div>' +
        '<div class="dato' + (!r.telefono ? ' falta-tel' : '') + '"><span>Teléfono</span><span>' + (tel ? '<a href="tel:' + esc(tel) + '">' + esc(r.telefono) + '</a>' : 'Sin teléfono') + '</span></div>' +
        '<div class="dato' + (!r.email ? ' falta-email' : '') + '"><span>Email</span><span>' + (r.email ? '<a href="mailto:' + esc(r.email) + '">' + esc(r.email) + '</a>' : 'Sin email') + '</span></div>' : '') +
      (aloj ? '<div class="dato"><span>Personas</span><span>' + (r.personas || 0) + ' · pernoctan ' + pernoctan(r) + '</span></div>' : '') +
      (r.observaciones ? '<div class="dato"><span>Observaciones</span><span>' + esc(r.observaciones) + '</span></div>' : '') +
      (r.archivado ? '<div class="dato"><span>Datos personales</span><span>Archivados el ' + esc(legible(r.archivado.slice(0, 10))) + '</span></div>' : '') +
      numerosHtml(r) +  // 2.30.0
      (r.estado === 'Provisional' && !bloq ? '<div class="dato"><span>Aviso a 1 mes</span><span>' + (r.avisoEnviado ? 'Enviado el ' + esc(r.avisoEnviado) : 'Pendiente') + '</span></div>' : '') +
      '<p class="sub" style="margin:8px 0 0;font-size:12px">Creada por ' + esc(r.creadoPor || '—') + entreParen(marcaLegible(r.creadoEl)) +
      (r.modificadoPor && (marcaLegible(r.modificadoEl) !== marcaLegible(r.creadoEl) || r.modificadoPor !== r.creadoPor)
        ? ' · Modificada por ' + esc(r.modificadoPor) + entreParen(marcaLegible(r.modificadoEl)) : '') + '</p>' +
      '<div class="fila-btns" style="margin-top:10px">' + (tel && !canc ? '<a class="btn sec" href="tel:' + esc(tel) + '">Llamar</a>' : '') +
      (!canc ? '<button class="btn sec" id="dEditar">Editar datos</button>' : '') + '</div>';
    function apartado(clave, titulo, resumen, cuerpo, abierto) {
      return '<details class="apartado" data-ap="' + clave + '"' + (q.abrir === clave || abierto ? ' open' : '') + '><summary><b>' + titulo + '</b><span>' + resumen + '</span></summary><div class="ap-cuerpo">' + cuerpo + '</div></details>';
    }
    var fases = pasos.length ? fasesReserva(pasos) : [], B = [];  // 2.24.0: tres pasos; B = todos los botones de la pantalla
    // 2.19.0: qué se abre. Los correos y las pantallas antiguas usan «condiciones» y «estancia»: llevan al paso que toca de ese grupo
    var ALIAS = { datos: 'f1', condiciones: 'f1', estancia: 'f3', opinion: 'f3' };
    var abrir = ALIAS[q.abrir] || (fases.filter(function (f) { return f.ids.indexOf(q.abrir) >= 0; })[0] || {}).id || (!q.abrir && fases.actual ? fases.actual.id : '');
    function infoPaso(p) {
      if (p.id === 'presupuesto') return '<p class="sub">' + resumenServicios(r) + '</p>' + (p.espera ? '<p class="sub">El grupo tiene su enlace para ver el presupuesto, aceptar las condiciones y firmar.</p>' : '');
      if (p.id === 'confirmacion' && p.main && !p.sig) return '<p class="sub">' + (diaNuevo(r) ? 'Confírmala cuando el grupo haya dado el visto bueno al presupuesto.' : r.pagaFianza === 'No' ? 'Confírmala cuando el grupo haya firmado.' : 'Confírmala cuando veas pagada la fianza.') + '</p>';
      if (p.id === 'formulario' && !r.formulario && p.main && !p.sig) return '<p class="sub">Toca enviarlo desde el ' + esc(legible(p.desde)) + '.</p>';
      if (p.id === 'habitaciones') {
        var er = estadoRepartoGrupo(r);
        return (er.noLibresNota ? '<div class="aviso-ocre"><b>' + esc(p.txt) + '</b><br>' + esc(er.noLibresNota.detalle) + '</div>' : '') + avisoReparto(r);
      }
      if (p.id === 'liquidacion' && !p.main && p.e === 'pend') return '<p class="sub">Se puede hacer desde el día de entrada, el ' + esc(legible(r.entrada)) + '.</p>';
      if (p.id === 'liquidacion' && p.sig && !p.ocre) return '<p class="sub">' + resumenServicios(r) + '</p>';
      return '';
    }
    function btnPaso(b, cls) { B.push(b); return '<button class="btn' + cls + '" data-p="' + (B.length - 1) + '">' + esc(b.txt) + '</button>'; }
    function linea(p) {
      return '<li class="e-' + p.e + '"><i class="paso-i" aria-hidden="true">' + ICON[p.e] + '</i><div class="paso-t"><b>' + esc(p.t) + '</b> <em' + (p.verde ? ' class="ficha-ok"' : p.ocre || p.e === 'aviso' ? ' class="ficha-ambar"' : '') + '>' + esc(p.txt) + '</em>' + (p.copia && p !== actF1 ? '<span class="paso-datos" id="gDatosPres">' + esc(datosCopia(p.copia)) + '</span>' : '') +  // 2.42.0
        (p.cq ? '<small>' + esc(p.cq) + '</small>' : '') + (p.docs && p.docs.length ? '<div class="fila-btns paso-docs">' + p.docs.map(function (b) { return btnPaso(b, ' borde'); }).join('') + '</div>' : '') + '</div></li>';
    }
    /** 2.42.0: personas y noches de la versión guardada (no de los datos de ahora). Vacío mientras no se ha leído. */
    function datosCopia(e) {
      var d = (COPIAS[e.eid] || {}).datos; if (!d) return '';
      if ((d.servicios || []).length) return resumenServicios({ servicios: d.servicios.map(function (x) { return { fecha: x[0], servicio: x[1], adultos: x[2], ninos: x[3], bebes: x[4] }; }) });
      var px = d.pax || {}, n = (px.adultos || 0) + (px.ninos || 0) + (px.bebes || 0);
      return n ? n + (n === 1 ? ' persona' : ' personas') : '';
    }
    var actF1 = (fases[0] || {}).act, pPres = pasos.filter(function (p) { return p.id === 'presupuesto'; })[0];
    function htmlFase(f) {
      var a = f.act, toca = f === fases.actual, op = f.id === 'f3' ? pasoOpinion(r) : null, hab = f.pasos.filter(function (p) { return p.id === 'habitaciones'; })[0];
      var mas = f.pasos.concat(op ? [op] : []).map(function (p) {
        var l = (p.main && p !== a ? [p.main] : []).concat(p !== a && p.ver || [], p.mas || []);
        return l.length ? '<p class="mas-tit">' + esc(p.t) + '</p><div class="fila-btns">' + l.map(function (b) { return btnPaso(b, ' borde'); }).join('') + '</div>' : '';
      }).join('');
      return '<details class="apartado paso-ap fase e-' + f.e + (toca ? ' toca' : '') + '" data-ap="' + f.id + '"' + (abrir === f.id ? ' open' : '') + '><summary><i class="paso-i" aria-hidden="true">' + (f.e === 'ok' ? '✓' : f.n) + '</i>' +
        '<div class="paso-t"><b>' + f.n + '. ' + esc(f.t) + '</b> <em' + (f.quien ? ' class="ficha-ambar"' : f.e === 'ok' ? ' class="ficha-ok"' : '') + '>' + esc(f.txt) + '</em></div>' +
        (f.id === 'f1' && !r.liquidada && r.estado !== 'Cancelada' ? '<button type="button" class="btn sec fase-editar" id="gEditar">Editar</button>' : '') + '</summary><div class="ap-cuerpo">' +  // 2.31.0
        '<ul class="sub-pasos">' + f.pasos.map(linea).join('') + (op ? linea(op) : '') + '</ul>' + (a ? infoPaso(a) : '') +
        (a && a.main ? '<div class="fila-btns paso-main">' + btnPaso(a.main, f.quien === 'casa' && toca ? '' : ' sec') + (a.ver || []).map(function (b) { return btnPaso(b, ' sec'); }).join('') + '</div>' : '') +
        (op && r.opinion && r.opinion.el ? '<div class="opi-caja">' + htmlOpinion(r.opinion, r) + '</div>' : '') +
        (hab ? '<details class="mas-op"' + (a === hab ? ' open' : '') + '><summary>Plano de las habitaciones</summary>' + plano(r.asignaciones, r) + '</details>' : '') +
        // 2.31.0: el paso 1, sin «Datos y contacto» ni «Más opciones»: se cambia todo con «Editar»
        (mas && f.id !== 'f1' ? '<details class="mas-op"><summary>Más opciones</summary>' + mas + '</details>' : '') + '</div></details>';
    }
    // Aviso de la estancia: no es un paso
    var hoyG = hoyTxt(), casa = hoyG < r.entrada ? '' : hoyG <= r.salida ? 'El grupo está en la casa hasta el ' + legible(r.salida) : 'El grupo se fue el ' + legible(r.salida);
    function apartado(clave, titulo, resumen, cuerpo, abierto) {
      return '<details class="apartado" data-ap="' + clave + '"' + (q.abrir === clave || abierto ? ' open' : '') + '><summary><b>' + titulo + '</b><span>' + resumen + '</span></summary><div class="ap-cuerpo">' + cuerpo + '</div></details>';
    }
    vista.innerHTML = botonVolver() +
      '<p class="gest-fechas">' + esc(lineaFechasGestionar(r)) + '</p>' + // 2.7.1
      (avisoCocina(r) ? '<div class="aviso-ocre"><b>Horario especial de comidas</b><br>' + esc(avisoCocina(r)) + '</div>' : pideHorario(r) ? '<div class="aviso-ocre"><b>Piden un horario especial de comidas</b><br>' + esc(obsGrupo(r).txt) + '<br><small>Llegará a la cocina cuando apliques el formulario.</small></div>' : '') +  // 2.41.0
      // 2.19.0: una sola lista, con un botón principal por paso
      (pasos.length ? fases.map(function (f) { return (f.id === 'f3' && casa ? '<p class="paso-casa">' + esc(casa) + '</p>' : '') + htmlFase(f); }).join('') : apartado('datos', 'Datos de la reserva', esc(r.responsable || tipo(r)), datos)) +
      // Bitácora plegada con número de anotaciones
      apartado('bitacora', 'Bitácora (' + bit.length + ')', '', '<ul class="bitacora">' + bitHtml + '</ul>' +
        '<div class="fila-btns" style="margin-top:8px"><button class="btn sec" id="dNota">+ Añadir nota</button>' +
        (bit.length > 5 ? '<button class="btn borde" id="dBitTodo">' + (verTodo ? 'Ver menos' : 'Ver todo (' + bit.length + ')') + '</button>' : '') + '<button class="btn sec" id="dHist">Historial y documentos</button></div>', bitAbierta) +
      // Acciones finales (2.4: Borrar solo en reservas canceladas)
      '<details class="apartado peligro-ap"><summary><b>' + (canc ? 'Borrar la reserva' : 'Cancelar la reserva') + '</b><span></span></summary><div class="ap-cuerpo"><div class="fila-btns">' +
      (!canc ? '<button class="btn peligro" id="dCancelar">Cancelar reserva</button>' : '<button class="btn peligro borde-p" id="dBorrar">Borrar</button>') +
      '</div></div></details>';

    enlazarVolver(null, 'reserva/' + encodeURIComponent(r.id), true);
    // Para saber si hay cambios sin validar hay que leer la última copia enviada (una vez)
    if (pasos.length && !esAceptada(r) && !r.liquidada && hoyTxt() <= r.entrada) {
      var tU = 'presupuesto', uU = ultEnviada(r, tU);
      if (uU && !COPIAS[uU.eid] && !S.sinConexion) leerEmision(uU.eid).then(function () { var x = reserva(r.id); if (ruta().vista === 'gestionar' && x && cambiosSinValidar(x, tU)) repintarSiToca(r.id); }).catch(function () {});
    }
    // 2.42.0: los datos de la versión que rige se leen al abrir el paso 1 (una vez) y se ponen en su sitio, sin repintar
    var dF1 = vista.querySelector('.apartado[data-ap="f1"]');
    if (dF1 && pPres && pPres.copia && $('#gDatosPres') && !COPIAS[pPres.copia.eid]) {
      var leerF1 = function () {
        if (!dF1.open || S.sinConexion) return;
        dF1.removeEventListener('toggle', leerF1);
        leerEmision(pPres.copia.eid).then(function () { var h = $('#gDatosPres'); if (h && dF1.isConnected) h.textContent = datosCopia(pPres.copia); }).catch(function () {});
      };
      dF1.addEventListener('toggle', leerF1); leerF1();
    }
    var dBit = vista.querySelector('.apartado[data-ap="bitacora"]');
    if (dBit) dBit.addEventListener('toggle', function () { S.bitAbierta = dBit.open ? r.id : null; });
    $$('[data-p]', vista).forEach(function (b) { b.onclick = function () { pulsarBoton(r, B[+b.dataset.p]); }; });
    if ($('#gEditar')) $('#gEditar').onclick = function (e) { e.preventDefault(); e.stopPropagation(); editarReserva(r); };  // 2.31.0
    if ($('#dEditar')) $('#dEditar').onclick = function () { ir('editar/' + encodeURIComponent(r.id) + '?desde=gestionar&ap=reserva'); };
    if ($('#dBitTodo')) $('#dBitTodo').onclick = function () { S.bitTodo = verTodo ? null : r.id; S.bitAbierta = r.id; pintarGestionar(r.id); };
    if ($('#dHist')) $('#dHist').onclick = function () { ir('historial/' + encodeURIComponent(r.id)); };  // 2.10.0
    $('#dNota').onclick = function () {
      modal('<p><b>Añadir nota a la bitácora</b></p><textarea class="entrada" id="notaTxt" maxlength="300" rows="3" placeholder="Por ejemplo: llamé al responsable; confirmará el número el lunes."></textarea>' +
        '<div class="fila-btns" style="margin-top:10px"><button class="btn borde" data-r="0">Volver</button><button class="btn" data-r="1">Guardar nota</button></div>', function (e, cerrar) {
        var b = e.target.closest('[data-r]'); if (!b) return;
        if (b.dataset.r === '0') return cerrar();
        var t = $('#notaTxt').value.trim(); if (!t) return toast('Escribe la nota.', true);
        S.bitAbierta = r.id;
        cerrar(); anotar(r, 'nota', t, 'Nota guardada');
      });
      setTimeout(function () { var t = $('#notaTxt'); if (t) t.focus(); }, 50);
    };
    function accion(nombre, texto, boton, ok, alTerminar) {
      return function () {
        if (S.sinConexion) return toast('Sin conexión: no se puede hacer ahora.', true);
        confirmar(texto, boton, true).then(function (si) {
          if (!si) return;
          cargando(true);
          usarDB(function () { return DB[nombre](r.id); }).then(function () { toast(ok); alTerminar(); })
            .catch(function (e) { toast(e.message, true); }).then(function () { cargando(false); });
        });
      };
    }
    if ($('#dCancelar') && r.pagaFianza !== 'No' && senalPagada(r).pagada && !ultimaNota(r, ['Devolver fianza', 'Fianza devuelta', 'Fianza: no llegó'])) $('#dCancelar').onclick = function () {
      // 2.26.0: una sola ventana. Se cancela y se anota la fianza a la vez; cada botón solo responde una vez
      if (S.sinConexion) return toast('Sin conexión: no se puede hacer ahora.', true);
      var hecho = false;
      modal('<p>¿Cancelar la reserva de <b>' + esc(r.grupo) + '</b>? Se quitará del calendario y quedará marcada como cancelada.</p>' +
        '<p style="margin:12px 0 8px"><b>El grupo pagó la fianza. ¿Qué pasa con ella?</b></p>' +
        '<div class="fila-btns"><button class="btn" data-r="fianza_por_devolver">Hay que devolverla</button><button class="btn sec" data-r="fianza_devuelta">Ya está devuelta</button></div>' +
        '<p style="margin:10px 0 0;text-align:center"><button type="button" class="enlace" data-r="fianza_no_pagada">No llegó a pagarla</button></p>' +
        '<div class="fila-btns" style="margin-top:12px"><button class="btn borde" data-r="0">Volver sin cancelar</button></div>', function (e, cerrar) {
        var b = e.target.closest('[data-r]'); if (!b || hecho) return;
        cerrar(); if (b.dataset.r === '0') return;
        hecho = true; cargando(true);
        usarDB(function () { return DB.cancelarReserva(r.id); })
          .then(function () { return usarDB(function () { return DB.anotar(r.id, b.dataset.r, ''); }); })
          .then(function () { cargando(false); toast('Reserva cancelada'); mensajeGrupo(reserva(r.id) || r, 'cancelacion', '', function () { reemplazar('reserva/' + encodeURIComponent(r.id)); }); })
          .catch(function (er) { cargando(false); toast(er.message, true); pintar(); });
      });
    };
    else if ($('#dCancelar')) $('#dCancelar').onclick = accion('cancelarReserva', '¿Cancelar la reserva de <b>' + esc(r.grupo) + '</b>? Se quitará del calendario y quedará marcada como cancelada en la lista de reservas.', 'Sí, cancelar', 'Reserva cancelada', function () {
      var irFicha = function () { reemplazar('reserva/' + encodeURIComponent(r.id)); };
      if (tipo(r) === 'Bloqueo') return irFicha();
      mensajeGrupo(reserva(r.id) || r, 'cancelacion', '', irFicha);  // 2.5.5: avisar al grupo
    });
    if ($('#dBorrar')) $('#dBorrar').onclick = accion('borrarReserva', '¿<b>Borrar</b> definitivamente «' + esc(r.grupo) + '»? Desaparecerá de la lista de reservas y del calendario, y <b>no se puede deshacer</b>. La firma, el formulario, los documentos y la bitácora se conservan en la hoja de datos y en Drive.', 'Sí, borrar', 'Reserva borrada', function () {
      S.origenFicha = 'reservas';
      reemplazar('reservas');
    });
  }

  // ---------------- Formulario ----------------
  /** 2.26.0: las alergias llevan el nombre de pila; las antiguas, una letra. */
  function nomAlergia(p) { return /^[A-Z]{1,2}$/.test(String(p || '')) ? 'Persona ' + p : String(p || ''); }
  function telCifras(t) { return String(t || '').replace(/\D/g, '').length; }
  function personasOk(v) { return /^\d{1,3}$/.test(String(v == null ? '' : v).trim()) && Number(v) > 0; }
  /** 2.20.0: mínimo de personas para crear una reserva (Administración › Datos de la casa; 10 mientras no llegue el ajuste). */
  function minPersonas() { var n = cfgNum('reserva.min_personas'); return n == null ? 10 : Math.max(1, Math.floor(n)); }
  /** 2.20.0: «¿Cuántas personas serán?», antes de empezar una reserva. Sin un número no se sigue. */
  function pedirPersonas(alSeguir, alBloqueo, alVolver) {
    var min = minPersonas();
    modal('<h2 style="margin:0 0 6px">¿Cuántas personas serán?</h2><p class="sub" style="margin:0 0 12px">Vale un número aproximado. Se confirma más adelante.' + (min > 1 ? ' <b>Mínimo: ' + min + ' personas.</b>' : '') + '</p>' +
      '<label class="campo"><span>Personas</span><input class="entrada" id="ppN" type="number" inputmode="numeric" min="' + min + '" max="999" autocomplete="off"></label>' +
      '<p class="error-txt" id="ppErr" role="status" style="margin:6px 0 0"></p>' +
      '<p class="sub" style="margin:10px 0 14px">Si aún no lo saben, que lo consulten y vuelvan a llamar: sin un número no se puede hacer la reserva.</p>' +
      '<div class="fila-btns"><button type="button" class="btn borde" data-r="0">Volver</button><button type="button" class="btn" data-r="1" id="ppSi" disabled>Continuar</button></div>' );  // 2.28.0: sin el enlace del bloqueo; el tipo se elige después
    var m = $('#modal'), n = $('#ppN');
    function vale() { min = minPersonas(); return personasOk(n.value) && Number(n.value) >= min; }  // por si los ajustes llegan con la ventana abierta
    function seguir() { if (!vale()) return; m.hidden = true; alSeguir(Number(n.value)); }
    n.oninput = function () { $('#ppSi').disabled = !vale(); $('#ppErr').textContent = ''; };
    n.onblur = function () { $('#ppErr').textContent = personasOk(n.value) && !vale() ? 'El mínimo para reservar es de ' + min + ' personas.' : ''; };
    n.onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); seguir(); } };
    m.onclick = function (e) {  // tocar fuera no la cierra
      var b = e.target.closest('[data-r]'); if (!b) return;
      if (b.dataset.r === '1') return seguir();
      m.hidden = true; alVolver();
    };
    n.focus();
  }
  function pintarFormulario(id, q) {
    q = q || {};
    var aj = (S.datos && S.datos.ajustes) || {};
    var r = id ? reserva(id) : null;
    var destVolver = id ? destinoTrabajo(id, 'reserva') : (S.origenFicha || 'calendario');
    if (id && !r) { vista.innerHTML = botonVolver() + '<div class="vacio">La reserva no existe.</div>'; enlazarVolver(null, destVolver, true); return; }
    var claveBorrador = 'borrador:' + (id || 'nueva');
    var borrador = lsGet(claveBorrador);
    var fBase = r ? JSON.parse(JSON.stringify(r)) : {
      tipo: 'Alojamiento', grupo: '', responsable: '', telefono: '', email: '', entrada: q.fecha || '', horaEntrada: aj.horaEntrada || '18:00',
      salida: q.salida || (q.fecha ? sumaDias(q.fecha, 2) : ''), horaSalida: aj.horaSalida || '16:00', estado: 'Provisional', observaciones: '', personas: '', asignaciones: []
    };
    var f = JSON.parse(JSON.stringify(fBase));
    var recuperado = false;
    if (borrador && borrador.f && (!q.fecha || borrador.f.entrada === q.fecha)) { f = borrador.f; recuperado = true; }
    if (r && r.candado && !reabierta(r)) ['entrada', 'salida', 'horaEntrada', 'horaSalida', 'tipo', 'estado'].concat(r.candado === 'presupuesto' ? ['personas', 'pagaFianza', 'comidas'] : []).forEach(function (k) { f[k] = fBase[k]; });  // 2.38.0: un borrador antiguo no cambia lo bloqueado
    f.tipo = f.tipo || 'Alojamiento';
    var asig = {}; (f.asignaciones || []).forEach(function (a) { asig[a.habitacion] = a.personas; });
    var habs = habitaciones().slice().sort(function (a, b) { return a.numero - b.numero; });
    // 2.17.0: se confirma solo con «Confirmar la reserva». Aquí, una ya confirmada se puede devolver a provisional.
    var yaConf = !!r && r.estado === 'Confirmada' && tipo(r) !== 'Bloqueo';
    var estado = yaConf && f.estado === 'Confirmada' ? 'Confirmada' : 'Provisional';
    // 2.17.0: precio cerrado desde el alta (después se cambia en «Servicios y datos»)
    var precioCerr = f.precioCerrado === 'Sí' ? 'Sí' : 'No';
    var tipoSel = TIPOS.indexOf(f.tipo) >= 0 ? f.tipo : 'Alojamiento';
    var pagaFianza = f.pagaFianza === 'No' || (!r && f.pagaFianza !== 'Sí') ? 'No' : 'Sí';  // 2.5.0: fianza opcional; 2.26.0: en las nuevas empieza en No
    // 2.7.0: «¿Necesitan comidas?» en Día / sala nuevo y hora por confirmar
    var comidas = f.comidas === 'Sí' || f.comidas === 'No' ? f.comidas : 'Sí';
    var defE = aj.horaEntrada || '18:00', defS = aj.horaSalida || '16:00';
    function nuevoDia() { return tipoSel === 'Día / sala' && !(r && tipo(r) === 'Día / sala' && !r.comidas); }
    function conPrecio() { return !r && tipoSel === 'Alojamiento'; }  // 2.17.0
    function verHoras() { return !!r || tipoSel !== 'Alojamiento'; }  // Día / sala: el gestor pone una hora (con comidas, aproximada: la confirma el grupo)

    function huellaForm(d, asigMap) {
      var t = TIPOS.indexOf(d.tipo) >= 0 ? d.tipo : 'Alojamiento';
      var est = t === 'Bloqueo' ? 'Confirmada' : (d.estado === 'Confirmada' ? 'Confirmada' : 'Provisional');
      var as = t !== 'Alojamiento' ? [] : Object.keys(asigMap).filter(function (k) { return asigMap[k] > 0; }).sort(function (a, b) { return +a - +b; }).map(function (k) { return +k + ':' + asigMap[k]; });
      return JSON.stringify([t, String(d.grupo || '').trim(), String(d.responsable || '').trim(), formatoTel(d.telefono), String(d.email || '').trim(),
        d.entrada || '', d.horaEntrada || '12:00', d.salida || '', d.horaSalida || '16:00', est, String(d.observaciones || '').trim(), String(d.avisoCocina || '').trim(), String(d.personas || ''), as.join(','), d.pagaFianza === 'No' ? 'No' : 'Sí', d.comidas || '', d.precioCerrado === 'Sí' ? [d.precioAdulto || '', d.precioNino || ''] : '']);
    }
    var asigBase = {}; (fBase.asignaciones || []).forEach(function (a) { asigBase[a.habitacion] = a.personas; });
    var huellaBase = huellaForm(fBase, asigBase);

    vista.innerHTML = '<div id="fForm">' + botonVolver() +
      (recuperado ? '<div class="aviso-suave">Se ha recuperado lo que estabas escribiendo. <button class="enlace" id="fDescartar">Descartar</button></div>' : '') +
      '<div class="tarjeta"><h2>Tipo</h2><div class="segmento tres" id="fTipo">' +
      TIPOS.map(function (t) { return '<button type="button" data-t="' + t + '">' + (t === 'Bloqueo' ? 'Bloqueo / descanso' : t) + '</button>'; }).join('') + '</div>' +
      '<p class="sub" id="fTipoAyuda" style="margin:8px 0 0"></p></div>' +
      '<div class="tarjeta"><h2 id="fTitGrupo">Grupo</h2>' +
      '<label class="campo"><span id="fLblGrupo">Nombre del grupo / retiro *</span><input class="entrada" id="fGrupo" value="' + esc(f.grupo) + '" maxlength="80" autocomplete="off"></label>' +
      '<div id="fContacto">' +
      '<label class="campo sug"><span>Responsable' + (r ? '' : ' *') + '</span><input class="entrada" id="fResp" value="' + esc(f.responsable) + '" maxlength="80" autocomplete="off"><div class="sugerencias" id="sResp" hidden></div></label>' +
      '<label class="campo"><span>' + (r ? 'Teléfono del responsable' : 'Móvil del responsable *') + '</span><input class="entrada" id="fTel" type="tel" inputmode="tel" value="' + esc(f.telefono) + '" maxlength="30" autocomplete="off"><small class="ayuda" id="aTel"></small></label>' +
      '<label class="campo sug"><span>Email</span><input class="entrada" id="fEmail" type="email" inputmode="email" value="' + esc(f.email) + '" maxlength="80" autocomplete="off"><div class="sugerencias" id="sEmail" hidden></div><small class="ayuda" id="aEmail"></small></label>' +
      '</div></div>' +
      '<div class="tarjeta"><h2>Fechas</h2>' + (r && r.candado ? '<div class="aviso-ocre" id="fCandado" style="margin-bottom:12px"></div>' : '') +
      '<div class="dos"><label class="campo"><span id="fLblEnt">Entrada *</span><input class="entrada" id="fEnt" type="date" value="' + esc(f.entrada) + '"></label>' +
      '<label class="campo" id="fHEntL"><span>Hora</span><input class="entrada" id="fHEnt" type="time" value="' + esc(f.horaEntrada) + '"></label></div>' +
      '<div class="dos"><label class="campo"><span id="fLblSal">Salida *</span><input class="entrada" id="fSal" type="date" value="' + esc(f.salida) + '"></label>' +
      '<label class="campo" id="fHSalL"><span>Hora</span><input class="entrada" id="fHSal" type="time" value="' + esc(f.horaSalida) + '"></label></div>' +
      '<p class="sub" id="fHoraNota" style="margin:2px 0 6px" hidden></p>' +
      '<p class="error-txt" id="fFechasErr"></p><div class="aviso-suave" id="fSolapes" hidden></div>' +
      '<div id="fEstadoBloque"><label class="campo"><span>Estado</span></label><div class="segmento estado" id="fEstado"><button type="button" data-e="Provisional" class="b-prov">Provisional</button><button type="button" data-e="Confirmada" class="b-conf">Confirmada</button></div></div><p class="sub" id="fEstadoNota" style="margin:6px 0 0">La reserva queda <b>provisional</b>. La confirmas tú después, con «Confirmar la reserva».</p>' +
      '<div id="fFianzaBloque" style="margin-top:12px"><label class="campo"><span>¿Paga fianza?</span></label><div class="segmento" id="fFianza"><button type="button" data-f="Sí">Sí, paga fianza</button><button type="button" data-f="No">No paga</button></div><p class="sub" id="fFianzaAyuda" style="margin:6px 0 0"></p></div>' +
      (r ? '' : '<div id="fPrecioBloque" style="margin-top:12px"><label class="campo"><span>¿Precio cerrado?</span></label><div class="segmento" id="fPrecio"><button type="button" data-v="No">No</button><button type="button" data-v="Sí">Sí</button></div><p class="sub" id="fPrecioAyuda" style="margin:6px 0 0"></p>' +
        '<div class="dos" id="fPrecioImp" style="margin-top:8px" hidden><label class="campo"><span>Por adulto y noche (€) *</span><input class="entrada" id="fPcA" inputmode="decimal" maxlength="12" value="' + esc(f.precioAdulto || '') + '"></label>' +
        '<label class="campo"><span>Por niño y noche (€)</span><input class="entrada" id="fPcN" inputmode="decimal" maxlength="12" placeholder="Si hay niños" value="' + esc(f.precioNino || '') + '"></label></div></div>') +
      '<div id="fComidasBloque" style="margin-top:12px"><label class="campo"><span>¿Necesitan comidas?</span></label><div class="segmento" id="fComidas"><button type="button" data-c="No">No</button><button type="button" data-c="Sí">Sí</button></div><p class="sub" id="fComidasAyuda" style="margin:6px 0 0"></p></div>' +
      '<label class="campo" id="fPersBloque" style="margin-top:12px"><span>Personas (total del grupo) *</span><input class="entrada" id="fPers" type="number" inputmode="numeric" min="1" max="999" value="' + esc(f.personas || '') + '" placeholder="Aproximadas"></label>' +
      '<label class="campo" style="margin-top:12px"><span>Observaciones</span><textarea class="entrada" id="fObs" maxlength="500" placeholder="Notas, peticiones… (más adelante: alergias y dietas)">' + esc(f.observaciones) + '</textarea></label>' +
      '<label class="campo" id="fCocinaBloque" style="margin-top:12px"><span>Horario especial de comidas (aviso para la cocina)</span><textarea class="entrada" id="fCocina" rows="2" maxlength="300" placeholder="Por ejemplo: sábado, cena a las 20:00">' + esc(f.avisoCocina || '') + '</textarea><small class="ayuda">Lo lee la app de Menús. Solo días y horas ya acordados, sin nombres. Vacío: horarios de la Casa.</small></label>' +  // 2.41.0
      '</div>' +
      '<div class="tarjeta" id="fHabsBloque"><h2>Habitaciones</h2><p class="sub" style="margin-top:-6px">Personas que pernoctan en cada habitación.</p>' +
      '<div class="fila-btns" style="margin-bottom:6px"><button type="button" class="btn sec" id="fAuto">Repartir automáticamente</button><button type="button" class="btn borde" id="fVaciar">Vaciar</button></div>' +
      '<div class="lista-hab" id="fHabs"></div></div>' +
      '<div class="form-espacio"></div>' +
      (r && tipo(r) !== 'Bloqueo' && !r.liquidada ? '<div class="tarjeta"><h2>Servicios</h2><p class="sub" style="margin:0 0 10px">Comidas, noches y salas de cada día. Al cambiar las personas arriba, se cambian solas.</p><button type="button" class="btn sec ancho" id="fServDia">Cambiar un día concreto</button></div>' : '') +  // 2.31.0
      '<div class="pie-form"><div class="total" id="fTotal"></div><button class="btn" id="fGuardar">Guardar</button></div></div>';

    function leer() {
      return {
        id: r ? r.id : undefined, tipo: tipoSel, grupo: $('#fGrupo').value.trim(), responsable: $('#fResp').value.trim(),
        telefono: formatoTel($('#fTel').value), email: $('#fEmail').value.trim(), entrada: $('#fEnt').value,
        horaEntrada: verHoras() ? ($('#fHEnt').value || defE) : defE, salida: $('#fSal').value, horaSalida: verHoras() ? ($('#fHSal').value || defS) : defS,
        estado: tipoSel === 'Bloqueo' ? 'Confirmada' : estado, observaciones: $('#fObs').value.trim(), avisoCocina: tipoSel === 'Bloqueo' ? '' : $('#fCocina').value.trim(), personas: $('#fPers').value,
        pagaFianza: tipoSel === 'Bloqueo' || nuevoDia() ? 'No' : pagaFianza,
        comidas: nuevoDia() ? comidas : undefined,
        precioCerrado: conPrecio() ? precioCerr : undefined, precioAdulto: conPrecio() && precioCerr === 'Sí' ? $('#fPcA').value.trim() : undefined, precioNino: conPrecio() && precioCerr === 'Sí' ? $('#fPcN').value.trim() : undefined,  // 2.17.0
        horaConfirmada: horaConfLeer()
      };
    }
    /** 2.7.0: nueva sin horas → por confirmar; nueva con horas (Bloqueo, Día / sala sin comidas) → confirmada;
        al editar, si el gestor cambia las horas → confirmada; si no, se queda como estaba. */
    function horaConfLeer() {
      if (!r) return tipoSel === 'Alojamiento' || (nuevoDia() && comidas === 'Sí') ? 'No' : 'Sí';
      if (nuevoDia() && comidas === 'No') return 'Sí';  // sin comidas no hay formulario: la hora la fija el gestor
      var he = $('#fHEnt').value, hs = $('#fHSal').value;
      return (he && he !== r.horaEntrada) || (hs && hs !== r.horaSalida) ? 'Sí' : undefined;
    }
    S.hayCambios = function () { return huellaForm(leer(), asig) !== huellaBase; };
    function guardarBorrador() {
      var d = leer(); d.asignaciones = Object.keys(asig).filter(function (k) { return asig[k] > 0; }).map(function (k) { return { habitacion: +k, personas: asig[k] }; });
      lsSet(claveBorrador, { f: d, cuando: Date.now() });
    }
    $('#fForm').addEventListener('input', guardarBorrador);
    $('#fForm').addEventListener('change', guardarBorrador);
    if ($('#fDescartar')) $('#fDescartar').onclick = function () { lsDel(claveBorrador); pintarFormulario(id, q); };
    enlazarVolver(function () { lsDel(claveBorrador); }, destVolver, true);

    // Habitaciones ocupadas por otras reservas en las mismas fechas
    function ocupadas() {
      var d = leer(), oc = {};
      if (!d.entrada || !d.salida) return oc;
      activas().forEach(function (x) {
        if (x.id === d.id) return;
        if (momento(d.entrada, d.horaEntrada) < momento(x.salida, x.horaSalida) && momento(d.salida, d.horaSalida) > momento(x.entrada, x.horaEntrada))
          (x.asignaciones || []).forEach(function (a) { oc[a.habitacion] = x.grupo; });
      });
      return oc;
    }
    function filaHab(h, oc) {
      var p = asig[h.numero] || 0, cerrada = h.estado !== 'Disponible', otra = oc[h.numero];
      return '<div class="item' + (cerrada || otra ? ' cerrada' : '') + '" data-n="' + h.numero + '">' +
        '<div class="nom"><b>' + (cerrada || otra ? '<span class="x-nodisp">✕</span> ' : '') + 'Hab. ' + h.numero + '</b><small>' + esc(h.tipo) + ' · ' + esc(h.camas) + (cerrada ? ' · CERRADA' : '') + (otra ? ' · ocupada por «' + esc(otra) + '»' : '') + '</small></div>' +
        (cerrada || otra ? '<span class="sub">No disponible</span>' :
          '<div class="paso"><button type="button" data-d="-1" aria-label="Quitar"' + (p <= 0 ? ' disabled' : '') + '>−</button>' +
          '<output class="' + (p >= h.capacidad ? 'lleno' : '') + '">' + p + '/' + h.capacidad + '</output>' +
          '<button type="button" data-d="1" aria-label="Añadir"' + (p >= h.capacidad ? ' disabled' : '') + '>+</button></div>') + '</div>';
    }
    function pintaHabs() {
      var oc = ocupadas();
      Object.keys(oc).forEach(function (k) { delete asig[k]; });
      $('#fHabs').innerHTML = habs.map(function (h) { return filaHab(h, oc); }).join('');
      pintaTotal();
    }
    function total() { return Object.keys(asig).reduce(function (s, k) { return s + (asig[k] || 0); }, 0); }
    function pintaTotal() {
      var t = total(), manual = +$('#fPers').value || 0;
      if (tipoSel === 'Bloqueo') { $('#fTotal').innerHTML = '<b>Bloqueo</b> de la casa'; return; }
      if (tipoSel === 'Día / sala') { $('#fTotal').innerHTML = '<b>' + (manual || '—') + '</b> pers. · sin aloj.'; return; }
      var p = r && (r.servicios || []).length && manual ? manual : Math.max(t, manual);  // 2.38.1: igual que el puente
      $('#fTotal').innerHTML = '<b>' + p + '</b> pers.' + (manual && manual !== t ? ' (' + t + ' pern.)' : '') + ' · ' + capacidadDisponible() + ' plazas';
    }
    function alPulsar(e) {
      var b = e.target.closest('button[data-d]'); if (!b) return;
      var n = Number(b.closest('.item').dataset.n), h = hab(n);
      asig[n] = Math.max(0, Math.min(h.capacidad, (asig[n] || 0) + Number(b.dataset.d)));
      var el = vista.querySelector('.item[data-n="' + n + '"]'); if (el) el.outerHTML = filaHab(h, ocupadas());
      pintaTotal(); guardarBorrador();
    }
    $('#fHabs').onclick = alPulsar;
    $('#fVaciar').onclick = function () { asig = {}; pintaHabs(); guardarBorrador(); };
    $('#fAuto').onclick = function () {
      modal('<p><b>Repartir automáticamente</b><br><span class="sub">Rellena las habitaciones libres por orden.</span></p>' +
        '<label class="campo"><span>Personas que pernoctan</span><input class="entrada" id="aN" type="number" inputmode="numeric" min="1" value="' + (total() || $('#fPers').value || '') + '"></label>' +
        '<div class="fila-btns"><button class="btn borde" data-r="0">Volver</button><button class="btn" data-r="1">Repartir</button></div>',
        function (e, cerrar) {
          var b = e.target.closest('[data-r]'); if (!b) return;
          if (b.dataset.r === '1') {
            var n = Math.floor(Number($('#aN').value) || 0), oc = ocupadas();
            var libres = habs.filter(function (h) { return h.estado === 'Disponible' && !oc[h.numero]; });
            var cap = libres.reduce(function (s, h) { return s + h.capacidad; }, 0);
            if (n < 1) return;
            if (n > cap) { toast('Solo hay ' + cap + ' plazas libres en esas fechas.', true); return; }
            asig = {}; libres.forEach(function (h) { if (n <= 0) return; var p = Math.min(h.capacidad, n); asig[h.numero] = p; n -= p; });
            pintaHabs(); guardarBorrador();
          }
          cerrar();
        });
      setTimeout(function () { $('#aN') && $('#aN').focus(); }, 50);
    };

    // Tipo y estado
    function pintaTipo() {
      $$('#fTipo button').forEach(function (b) { b.classList.toggle('activo', b.dataset.t === tipoSel); });
      var bloq = tipoSel === 'Bloqueo';
      $('#fContacto').hidden = bloq; $('#fEstadoBloque').hidden = bloq || !yaConf; $('#fEstadoNota').hidden = bloq || yaConf;  // 2.17.0
      if ($('#fPrecioBloque')) $('#fPrecioBloque').hidden = !conPrecio();
      $('#fHabsBloque').hidden = true;  // 2.5.1: el reparto se hace en Gestionar (antes de la llegada); aquí solo las personas
      $('#fPersBloque').hidden = bloq; $('#fCocinaBloque').hidden = bloq; $('#fFianzaBloque').hidden = bloq || nuevoDia();
      $('#fComidasBloque').hidden = !nuevoDia(); pintaHoras();
      $('#fTitGrupo').textContent = bloq ? 'Motivo' : 'Grupo';
      $('#fLblGrupo').textContent = bloq ? 'Motivo del bloqueo (p. ej., DESCANSO)' : 'Nombre del grupo / retiro *';
      $('#fLblEnt').textContent = bloq ? 'Desde *' : 'Entrada *'; $('#fLblSal').textContent = bloq ? 'Hasta *' : 'Salida *';
      $('#fTipoAyuda').textContent = tipoSel === 'Alojamiento' ? 'Grupo que pernocta en la casa.' :
        tipoSel === 'Día / sala' ? 'Evento sin alojamiento (no usa habitaciones).' : 'Días en que la casa no se reserva: descanso, obras, etc.';
      pintaTotal(); revisarContacto();
    }
    $('#fTipo').onclick = function (e) { var b = e.target.closest('button'); if (b) { tipoSel = b.dataset.t; pintaTipo(); guardarBorrador(); } };
    function pintaEstado() { $$('#fEstado button').forEach(function (b) { b.classList.toggle('activo', b.dataset.e === estado); }); }
    $('#fEstado').onclick = function (e) { var b = e.target.closest('button'); if (b) { estado = b.dataset.e; pintaEstado(); guardarBorrador(); } };
    function pintaFianza() {
      $$('#fFianza button').forEach(function (b) { b.classList.toggle('activo', b.dataset.f === pagaFianza); });
      var imp = cfgNum('contrato.senal');
      $('#fFianzaAyuda').textContent = pagaFianza === 'No' ? 'No paga fianza: cuando el grupo acepte las condiciones, la confirmas tú.'
        : 'Fianza' + (imp ? ' de ' + euros(imp) : '') + ': al verla en el banco, un solo botón la marca y confirma la reserva. Se descuenta en la liquidación o se devuelve.';
    }
    $('#fFianza').onclick = function (e) { var b = e.target.closest('button'); if (b) { pagaFianza = b.dataset.f; pintaFianza(); guardarBorrador(); } };
    // 2.17.0: precio cerrado
    function pintaPrecio() {
      if (!$('#fPrecio')) return;
      $$('#fPrecio button').forEach(function (b) { b.classList.toggle('activo', b.dataset.v === precioCerr); });
      $('#fPrecioImp').hidden = precioCerr !== 'Sí';
      $('#fPrecioAyuda').textContent = precioCerr === 'Sí' ? 'Incluye comidas, alojamiento y salas.' : 'Se aplican los precios generales. Se puede cambiar después en «Corregir servicios».';
    }
    if ($('#fPrecio')) $('#fPrecio').onclick = function (e) { var b = e.target.closest('button'); if (b) { precioCerr = b.dataset.v; pintaPrecio(); guardarBorrador(); } };
    // 2.7.0: comidas (Día / sala) y horas visibles o «por confirmar»
    function pintaComidas() {
      $$('#fComidas button').forEach(function (b) { b.classList.toggle('activo', b.dataset.c === comidas); });
      $('#fComidasAyuda').textContent = comidas === 'Sí' ? 'Sin condiciones ni fianza. El grupo rellenará el formulario (confirma las horas, personas, comidas y alergias). La reserva la confirmas tú.'
        : 'Sin condiciones, fianza ni formulario. Indica aquí la hora de llegada y de salida. La reserva la confirmas tú.';
      pintaHoras();
    }
    function pintaHoras() {
      var ver = verHoras();
      $('#fHEntL').hidden = !ver; $('#fHSalL').hidden = !ver;
      var nota = !ver ? 'Hora por confirmar: el grupo la confirma o la cambia en su formulario (por defecto, entrada ' + defE + ' y salida ' + defS + ').'
        : (r && r.horaConfirmada === 'No' ? 'Hora por confirmar (la indicará el grupo en su formulario). Si la cambias aquí, queda confirmada.'
        : (!r && nuevoDia() && comidas === 'Sí' ? 'Hora aproximada: el grupo la confirma o la cambia en su formulario.' : ''));
      // Día / sala nuevo: si siguen las horas de alojamiento, se proponen las de un día (10:00 a 18:00)
      if (!r && tipoSel === 'Día / sala' && $('#fHEnt').value === defE && $('#fHSal').value === defS) { $('#fHEnt').value = '10:00'; $('#fHSal').value = '18:00'; }
      $('#fHoraNota').textContent = nota; $('#fHoraNota').hidden = !nota;
    }
    $('#fComidas').onclick = function (e) { var b = e.target.closest('button'); if (b) { comidas = b.dataset.c; pintaComidas(); revisarFechas(); guardarBorrador(); } };
    $('#fPers').oninput = pintaTotal;
    if ($('#fServDia')) $('#fServDia').onclick = function () { if (S.hayCambios && S.hayCambios()) { if (reabierta(r)) return guardarF('servicios/' + encodeURIComponent(r.id)); return toast('Guarda primero los cambios de esta pantalla.', true); } ir('servicios/' + encodeURIComponent(r.id)); };  // 2.31.0

    // Contacto: formato y avisos (sin bloquear)
    function revisarContacto() {
      if (tipoSel === 'Bloqueo') return;
      var t = $('#fTel').value.trim(), m = $('#fEmail').value.trim();
      $('#aTel').textContent = !t ? 'Sin teléfono de contacto (se puede guardar igualmente).' : !telValido(t) ? 'Revisa el número: el formato habitual es 612 491 985.' : '';
      $('#aTel').className = 'ayuda' + (!t ? ' roja' : !telValido(t) ? ' naranja' : '');
      $('#fTel').classList.toggle('falta-tel', !t);
      $('#aEmail').textContent = !m ? 'Sin email (se puede guardar igualmente).' : !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(m) ? 'Revisa el email.' : '';
      $('#aEmail').className = 'ayuda' + (!m ? ' naranja' : '');
      $('#fEmail').classList.toggle('falta-email', !m);
    }
    $('#fTel').addEventListener('blur', function () { this.value = formatoTel(this.value); revisarContacto(); guardarBorrador(); });
    $('#fTel').addEventListener('input', revisarContacto);
    $('#fEmail').addEventListener('input', revisarContacto);

    // Autocompletar responsable y email
    var cts = contactos();
    function sugerir(input, caja, lista, texto, alElegir) {
      function mostrar() {
        var v = input.value.trim().toLowerCase();
        var ops = v.length < 1 ? [] : lista.filter(function (x) { var t = texto(x).toLowerCase(); return t.indexOf(v) >= 0 && t !== v; }).slice(0, 6);
        if (!ops.length) { caja.hidden = true; return; }
        caja.innerHTML = ops.map(function (x, i) { return '<button type="button" data-i="' + lista.indexOf(x) + '"><b>' + esc(texto(x)) + '</b>' +
          '<small>' + esc([x.telefono, x.email !== texto(x) ? x.email : x.nombre].filter(Boolean).join(' · ')) + '</small></button>'; }).join('');
        caja.hidden = false;
      }
      input.addEventListener('input', mostrar);
      input.addEventListener('focus', mostrar);
      input.addEventListener('blur', function () { setTimeout(function () { caja.hidden = true; }, 200); });
      caja.addEventListener('mousedown', function (e) { e.preventDefault(); });
      caja.addEventListener('click', function (e) {
        var b = e.target.closest('button[data-i]'); if (!b) return;
        alElegir(lista[+b.dataset.i]); caja.hidden = true; revisarContacto(); guardarBorrador();
      });
    }
    sugerir($('#fResp'), $('#sResp'), cts.resp, function (x) { return x.nombre; }, function (x) {
      $('#fResp').value = x.nombre; if (x.telefono) $('#fTel').value = formatoTel(x.telefono); if (x.email) $('#fEmail').value = x.email;
      toast('Teléfono y email copiados de reservas anteriores');
    });
    sugerir($('#fEmail'), $('#sEmail'), cts.mails, function (x) { return x.email; }, function (x) {
      $('#fEmail').value = x.email; if (!$('#fResp').value && x.nombre) $('#fResp').value = x.nombre; if (!$('#fTel').value && x.telefono) $('#fTel').value = formatoTel(x.telefono);
    });

    // Fechas y solapes (aviso, no bloqueo)
    function revisarFechas() {
      var d = leer(), err = '';
      var sol = $('#fSolapes'); sol.hidden = true;
      if (d.entrada && d.salida) {
        if (momento(d.salida, d.horaSalida) <= momento(d.entrada, d.horaEntrada)) err = 'La salida debe ser posterior a la entrada.';
        else {
          var s = activas().filter(function (x) {
            return x.id !== d.id && momento(d.entrada, d.horaEntrada) < momento(x.salida, x.horaSalida) && momento(d.salida, d.horaSalida) > momento(x.entrada, x.horaEntrada);
          });
          if (s.length) {
            sol.innerHTML = '<b>Coincide con:</b> ' + s.map(function (x) { return esc(x.grupo) + ' (' + legible(x.entrada) + ' → ' + legible(x.salida) + ')'; }).join('; ') +
              '. Se puede guardar; solo se bloquean las habitaciones que ya estén asignadas.';
            sol.hidden = false;
          }
        }
      }
      $('#fFechasErr').textContent = err;
      if (tipoSel === 'Alojamiento') pintaHabs();
      return !err;
    }
    $('#fEnt').onchange = function () {
      if (this.value && (!$('#fSal').value || $('#fSal').value < this.value)) $('#fSal').value = tipoSel === 'Alojamiento' ? sumaDias(this.value, 2) : this.value;
      revisarFechas(); guardarBorrador();
    };
    ['#fSal', '#fHEnt', '#fHSal'].forEach(function (s) { $(s).onchange = function () { revisarFechas(); guardarBorrador(); }; });

    pintaTipo(); pintaEstado(); pintaFianza(); pintaPrecio(); pintaComidas(); pintaHabs(); revisarContacto();
    if (f.entrada) revisarFechas();
    // 2.20.0: lo primero de una reserva nueva es el número de personas
    if (!r && tipoSel !== 'Bloqueo' && !(personasOk(f.personas) && Number(f.personas) >= minPersonas())) pedirPersonas(function (n) { $('#fPers').value = n; pintaTotal(); guardarBorrador(); },
      function () { tipoSel = 'Bloqueo'; pintaTipo(); guardarBorrador(); },
      function () { lsDel(claveBorrador); S.hayCambios = null; reemplazar(destVolver); });

    /** 2.38.0: lo bloqueado se ve pero no se cambia; «Reabrir la reserva» lo desbloquea aquí mismo, sin perder lo escrito. */
    function pintaCandado() {
      if (!r || !r.candado) return;
      var ab = reabierta(r), todo = r.candado === 'presupuesto';
      ['#fEnt', '#fSal', '#fHEnt', '#fHSal'].concat(todo ? ['#fPers'] : []).forEach(function (k) { $(k).disabled = !ab; });
      $$('#fTipo button, #fEstado button' + (todo ? ', #fFianza button, #fComidas button' : '')).forEach(function (b) { b.disabled = !ab; });
      $('#fCandado').innerHTML = ab ? '<b>Reserva reabierta.</b> Motivo: ' + esc(S.reab.motivo) + '.<br>Haz todos los cambios y pulsa «Guardar». Al salir se vuelve a bloquear.'
        : textoCandado(r) + (r.liquidada ? '<br>La liquidación ya está validada: primero hay que abrirla con «Corregir la liquidación» (Gestionar › Salida y pago).' : puedeReabrir() ? '<br><button type="button" class="btn sec" id="fReabrir" style="margin-top:10px">Reabrir la reserva</button>' : '<br>Para cambiarlo, habla con un administrador.');
      if ($('#fReabrir')) $('#fReabrir').onclick = function () { reabrirReserva(r, pintaCandado); };
    }
    pintaCandado();
    $('#fGuardar').onclick = function () { guardarF(); };
    function guardarF(luego) {
      if (S.sinConexion) return toast('Sin conexión: no se puede guardar ahora.', true);
      var d = leer();
      if (!d.grupo && tipoSel !== 'Bloqueo') { $('#fGrupo').focus(); return toast('Indica el nombre del grupo.', true); }
      // 2.20.0: sin un número de personas no hay reserva. Las antiguas que se guardaron sin él se pueden seguir editando.
      if (tipoSel !== 'Bloqueo' && !personasOk(d.personas) && !(r && tipo(r) !== 'Bloqueo' && !(Number(r.personas) > 0) && !d.personas)) {
        $('#fPers').focus(); return toast('Indica cuántas personas serán, aunque sea aproximado.', true);
      }
      // el mínimo se pide al crear; una reserva ya hecha puede bajar si el grupo se queda en menos
      if (!r && tipoSel !== 'Bloqueo' && Number(d.personas) < minPersonas()) { $('#fPers').focus(); return toast('El mínimo para reservar es de ' + minPersonas() + ' personas. Se cambia en Administración.', true); }
      if (!r && tipoSel !== 'Bloqueo') {  // 2.26.0: sin persona de contacto ni móvil no se crea
        var fc = [];
        $('#fResp').classList.toggle('falta-tel', !d.responsable); $('#fTel').classList.toggle('falta-tel', telCifras(d.telefono) < 9);
        if (!d.responsable) fc.push('la persona de contacto');
        if (telCifras(d.telefono) < 9) fc.push(d.telefono ? 'un móvil válido (9 cifras, o con prefijo)' : 'el móvil');
        if (fc.length) { (d.responsable ? $('#fTel') : $('#fResp')).focus(); return toast('Para guardar la reserva falta ' + fc.join(' y ') + '.', true); }
      }
      if (!d.entrada || !d.salida) return toast('Indica las fechas.', true);
      if (!revisarFechas()) { $('#fEnt').scrollIntoView({ block: 'center' }); return toast($('#fFechasErr').textContent, true); }
      if (d.precioCerrado === 'Sí') {  // 2.17.0
        var malo = function (v) { return v && !/^\d+([.,]\d{1,2})?$/.test(v.replace('€', '').trim()); };
        if (!d.precioAdulto) { $('#fPcA').focus(); return toast('Indica el precio cerrado por adulto y noche, o elige «No».', true); }
        if (malo(d.precioAdulto) || malo(d.precioNino)) { $('#fPcA').focus(); return toast('El precio cerrado debe ser un número (por ejemplo 95 o 95,50).', true); }
      }
      var asignaciones = tipoSel !== 'Alojamiento' ? [] : Object.keys(asig).filter(function (k) { return asig[k] > 0; }).map(function (k) { return { habitacion: Number(k), personas: asig[k] }; });
      var faltan = [];
      if (tipoSel !== 'Bloqueo') { if (!d.telefono) faltan.push('teléfono'); if (!d.email) faltan.push('email'); }
      var seguir = Promise.resolve(true);  // 2.5.1: se guarda siempre; lo que falte se marca en la ficha
      seguir.then(function (ok) {
        if (!ok) return;
        cargando(true);
        // 2.38.0: reabierta, las comidas se ajustan en el mismo guardado (una sola anotación)
        var re = motivoReab(r), ajuste = re ? ajusteServicios(r, Object.assign({}, r, { entrada: d.entrada, salida: d.salida, horaEntrada: d.horaEntrada, horaSalida: d.horaSalida, tipo: d.tipo, comidas: d.comidas || r.comidas,
          personas: Number(d.personas) || r.personas })) : null;
        usarDB(function () { return DB.guardarReserva(d, asignaciones, '', re, ajuste); })
          .then(function (res) {
            lsDel(claveBorrador);
            S.hayCambios = null;
            toast((r ? 'Cambios guardados' : 'Reserva creada') + (res.solapes && res.solapes.length ? ' · coincide con: ' + res.solapes.join(', ') : ''));
            var seguirA = function () { reemplazar(luego || (r ? destVolver : ('reserva/' + encodeURIComponent(res.id)))); };
            if (re) { if (reabierta(r)) S.reab.guardado = true; return seguirA(); }  // 2.38.0: el presupuesto nuevo se valida al salir
            var nr = reserva(res.id);  // 2.5.2: primer presupuesto con las comidas calculadas; 2.5.4: al editar, se reajustan
            return nr ? (r ? reajustarServicios(r, nr) : asegurarServicios(nr)).catch(function () {}).then(function () { return r ? autoValidar(res.id) : null; }).then(seguirA) : seguirA();  // 2.31.0
          })
          .catch(function (e) { toast(e.message, true); })
          .then(function () { cargando(false); });
      });
    }
  }

  // ---------------- Ajustes ----------------
  // ---------------- 1.5.0 · Servicios por día y hoja de estancia ----------------
  var COMIDAS = [['Desayuno', '09:00'], ['Comida', '14:00'], ['Cena', '21:00']];
  var SALAS = ['Salón', 'Salas', 'Capilla', 'Garaje'];
  function cfg(clave) { var a = ((S.datos && S.datos.config) || []).filter(function (x) { return x.clave === clave; })[0]; return a ? String(a.valor == null ? '' : a.valor) : ''; }
  function cfgNum(clave) { var v = cfg(clave).replace(',', '.').trim(); return v === '' || isNaN(+v) ? null : +v; }
  function euros(n) { return n == null ? 'a consultar' : n.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: 'always' }) + ' €'; }
  function diasDe(r) { var out = [], d = r.entrada; while (d <= r.salida) { out.push(d); d = sumaDias(d, 1); } return out; }
  function diaCorto(t) { var d = aFecha(t); return d.toLocaleDateString('es-ES', { weekday: 'short' }).replace('.', '') + ' ' + pad(d.getDate()) + '/' + pad(d.getMonth() + 1); }
  function mapaServ(r) { var m = {}; (r.servicios || []).forEach(function (x) { m[x.fecha + '|' + x.servicio] = x; }); return m; }
  function resumenServicios(r) {
    var sv = r.servicios || [];
    if (!sv.length) return 'Aún no hay servicios apuntados. Rellénalos para preparar el presupuesto.';
    var c = { Desayuno: 0, Comida: 0, Cena: 0, Noche: 0 };
    sv.forEach(function (x) { if (c[x.servicio] != null) c[x.servicio] += (x.adultos || 0) + (x.ninos || 0) + (x.bebes || 0); });
    // 2.32.0: personas y noches, no sumas de servicios (confundían con el número de personas)
    var pax = 0, noches = {};
    sv.forEach(function (x) { if (c[x.servicio] != null) pax = Math.max(pax, (x.adultos || 0) + (x.ninos || 0) + (x.bebes || 0)); if (x.servicio === 'Noche') noches[x.fecha] = 1; });
    var n = Object.keys(noches).length;
    return pax + (pax === 1 ? ' persona' : ' personas') + (n ? ' · ' + n + (n === 1 ? ' noche' : ' noches') : '');
  }

  function pintarServicios(id) {
    var r = reserva(id);
    var dest = destinoTrabajo(id, ruta().q && ruta().q.modo === 'liquidacion' ? 'liquidacion' : 'presupuesto');
    if (!r) { vista.innerHTML = botonVolver() + '<div class="vacio">La reserva no existe.</div>'; enlazarVolver(null, dest, true); return; }
    if (r.bloqueada && !reabierta(r)) {  // 2.38.0
      vista.innerHTML = '<div class="tarjeta"><h2>Presupuesto validado</h2><p>No se pueden cambiar los servicios. Para cambiarlos, abre «Editar» y pulsa «Reabrir la reserva».</p><button class="btn ancho" id="svEditar">Ir a «Editar»</button></div>' +
        '<div class="form-espacio"></div><div class="pie-form"><button type="button" class="btn borde js-volver">‹ Volver</button></div>';
      enlazarVolver(null, 'gestionar/' + encodeURIComponent(r.id) + '?abrir=presupuesto', true);
      $('#svEditar').onclick = function () { editarReserva(r); };
      return;
    }
    var enReab = reabierta(r); if (enReab) dest = 'editar/' + encodeURIComponent(r.id);  // 2.38.0: vuelve a «Editar» para seguir o terminar
    if (r.liquidada) {  // 2.10.0
      vista.innerHTML = '<div class="tarjeta"><h2>Servicios bloqueados</h2><p>La liquidación ya está validada. Para cambiar los servicios, abre el paso <b>Salida y pago</b> y, en «Más opciones», pulsa «Corregir la liquidación».</p></div>';
      enlazarVolver(null, 'gestionar/' + encodeURIComponent(r.id) + '?abrir=liquidacion', true);
      return;
    }
    var dias = diasDe(r), m = mapaServ(r), g = r.grupoDatos || {};
    var aloj = tipo(r) === 'Alojamiento';
    var maxA = 0, maxN = 0, maxB = 0;
    (r.servicios || []).forEach(function (x) { maxA = Math.max(maxA, x.adultos); maxN = Math.max(maxN, x.ninos); maxB = Math.max(maxB, x.bebes); });
    if (!(r.servicios || []).length) maxA = r.personas || 0;
    function num(idc, v, lbl, cls) { return '<label class="sv-num' + (cls ? ' ' + cls : '') + '"><span>' + lbl + '</span><input class="entrada" type="number" inputmode="numeric" min="0" max="999" id="' + idc + '" value="' + (v ? v : '') + '" placeholder="0"></label>'; }
    function filaComida(t, nombre) {
      var x = m[t + '|' + nombre] || {};
      return '<div class="sv-fila"><b>' + nombre + '</b>' + num('a_' + t + '_' + nombre, x.adultos, 'Adultos') + num('n_' + t + '_' + nombre, x.ninos, 'Niños', 'sv-menor') +
        num('b_' + t + '_' + nombre, x.bebes, '0 a ' + (cfg('edad.gratis_hasta') || 4), 'sv-menor') + '</div>';
    }
    var bloquesDias = dias.map(function (t, i) {
      var ultimo = i === dias.length - 1;
      return '<div class="sv-dia"><h3>' + esc(diaSemana(t)) + '</h3>' +
        COMIDAS.map(function (c) { return filaComida(t, c[0]); }).join('') +
        (aloj && !ultimo ? filaComida(t, 'Noche') : '') +
        '<div class="sv-salas"><span class="sv-salas-lbl">Uso de salas:</span>' + SALAS.map(function (sa) { // 2.7.1
          var on = !!m[t + '|' + sa];
          return '<label class="chip' + (on ? ' activo' : '') + '"><input type="checkbox" id="s_' + t + '_' + sa + '"' + (on ? ' checked' : '') + '> ' + sa + '</label>';
        }).join('') + '</div></div>';
    }).join('');
    function campo(idc, lbl, v, extra) { return '<label class="campo"><span>' + lbl + '</span><input class="entrada" id="' + idc + '" value="' + esc(v || '') + '"' + (extra || '') + ' autocomplete="off"></label>'; }
    vista.innerHTML = botonVolver() +
      '<div class="tarjeta"><h2>' + esc(r.grupo) + '</h2><p class="sub" style="margin:-6px 0 0">' + esc(legible(r.entrada)) + ' ' + esc(r.horaEntrada) + ' → ' + esc(legible(r.salida)) + ' ' + esc(r.horaSalida) + '</p></div>' +
      '<div id="svMenores">' +  // 2.6.11: niños y bebés ocultos tras «¿Hay menores…?»
      '<div class="tarjeta"><h2>Personas</h2>' +
      '<label class="campo"><span>¿Hay menores de ' + (cfg('edad.adulto_desde') || 9) + ' años en el grupo?</span></label><div class="segmento" id="svMen" style="margin-bottom:12px"><button type="button" data-m="No">No</button><button type="button" data-m="Sí">Sí</button></div>' +
      '<div class="sv-pers">' + num('pA', maxA, 'Adultos (desde ' + (cfg('edad.adulto_desde') || 9) + ' años)') + num('pN', maxN, 'Niños de ' + ((+cfg('edad.gratis_hasta') || 4) + 1) + ' a ' + ((+cfg('edad.adulto_desde') || 9) - 1), 'sv-menor') + num('pB', maxB, 'Niños de 0 a ' + (cfg('edad.gratis_hasta') || 4) + ' (gratis)', 'sv-menor') + '</div>' +
      '<p class="sub" style="margin:8px 0 0;font-size:13px">Al cambiar estas personas, se cambian en todas las comidas y noches marcadas. Después puedes corregir cualquier día.</p>' +  // 2.29.0: sin «Rellenar»
      (aloj ? '<h3 style="margin:16px 0 4px">Precio cerrado (opcional)</h3><div class="dos sv-pc">' +
        campo('pcA', 'Por adulto y noche (€)', g.precioAdulto, ' inputmode="decimal" maxlength="12" placeholder="—"') +
        '<div class="sv-menor">' + campo('pcN', 'Por niño y noche (€)', g.precioNino, ' inputmode="decimal" maxlength="12" placeholder="—"') + '</div></div>' +
        '<p class="sub" style="margin:4px 0 0;font-size:13px">Si lo rellenas, sustituye a los precios de cada servicio: incluye comidas, alojamiento y salas. Se multiplica por las personas de cada noche. Vacío: precios normales.</p>' : '') +
      '</div>' +
      '<div class="tarjeta"><h2>Servicios por día</h2>' + bloquesDias + '</div></div>' +
      '<div class="tarjeta"><h2>Datos para los documentos</h2>' +
      campo('gRep', 'Representante que firma', g.representante, ' maxlength="120"') +
      (r.archivado ? campo('gDni', 'DNI (archivado: está en la hoja y en el PDF firmado)', '', ' disabled') : campo('gDni', 'DNI', g.dni, ' maxlength="30"')) +
      '<details class="sv-entidad"' + (((g.entidad || '').trim() || (g.cif || '').trim() || (g.direccion || '').trim() || (g.cargo || '').trim()) ? ' open' : '') + '>' +
        '<summary><span>Datos de la entidad (solo si el documento va a su nombre)</span><span class="sv-ent-flecha" aria-hidden="true">›</span></summary>' +
        '<div class="sv-entidad-cuerpo">' +
          campo('gEnt', 'Entidad (nombre legal)', g.entidad, ' maxlength="120"') +
          '<div class="dos">' + campo('gCif', 'CIF', g.cif, ' maxlength="30"') + campo('gCar', 'Cargo', g.cargo, ' maxlength="60"') + '</div>' +
          campo('gDir', 'Dirección', g.direccion, ' maxlength="160"') +
        '</div>' +
      '</details>' +
      campo('gSen', 'Fianza pagada (€)', g.senal, ' inputmode="decimal" maxlength="12" placeholder="0"') + '</div>' +
      '<div class="pie-form"><div class="total" id="svTotal"></div><button class="btn" id="svGuardar">Guardar</button></div>';
    enlazarVolver(null, dest, true);
    function v(idc) { var e = document.getElementById(idc); return e ? Math.max(0, Math.floor(+e.value || 0)) : 0; }
    function leer() {
      var out = [];
      dias.forEach(function (t) {
        COMIDAS.concat([['Noche']]).forEach(function (c) {
          var a = v('a_' + t + '_' + c[0]), n = v('n_' + t + '_' + c[0]), b = v('b_' + t + '_' + c[0]);
          if (a || n || b) out.push({ fecha: t, servicio: c[0], adultos: a, ninos: n, bebes: b });
        });
        SALAS.forEach(function (sa) { var e = document.getElementById('s_' + t + '_' + sa); if (e && e.checked) out.push({ fecha: t, servicio: sa, adultos: 1, ninos: 0, bebes: 0 }); });
      });
      return out;
    }
    function leerGrupo() {
      return { entidad: $('#gEnt').value.trim(), cif: $('#gCif').value.trim(), direccion: $('#gDir').value.trim(),
        representante: $('#gRep').value.trim(), dni: $('#gDni').value.trim(), cargo: $('#gCar').value.trim(), senal: $('#gSen').value.trim(),
        precioAdulto: aloj ? $('#pcA').value.trim() : undefined, precioNino: aloj ? $('#pcN').value.trim() : undefined };
    }
    var huellaBase = JSON.stringify([leer(), leerGrupo()]);
    S.hayCambios = function () { return JSON.stringify([leer(), leerGrupo()]) !== huellaBase; };
    function total() {
      var c = calcularHoja({ servicios: leer(), tipo: r.tipo, grupoDatos: aloj ? { precioAdulto: $('#pcA').value, precioNino: $('#pcN').value } : {} });
      $('#svTotal').innerHTML = 'Previsto: <b>' + euros(c.total) + '</b>' + (c.consultar ? ' <small>+ a consultar</small>' : '');
    }
    total();
    // 2.6.11: «¿Hay menores…?» Empieza en «Sí» si hay algún niño o bebé (o precio cerrado por niño); al pasar a «No» se ponen a 0.
    var men = !!(maxN || maxB || (aloj && String(g.precioNino || '').trim()));
    function pintaMen() {
      $('#svMenores').classList.toggle('sin-menores', !men);
      $$('#svMen button').forEach(function (b) { b.classList.toggle('activo', (b.dataset.m === 'Sí') === men); });
    }
    pintaMen();
    $('#svMen').onclick = function (e) {
      var b = e.target.closest('button'); if (!b) return;
      var quiere = b.dataset.m === 'Sí';
      if (quiere === men) return;
      if (quiere) { men = true; return pintaMen(); }
      var campos = $$('#svMenores .sv-menor input').filter(function (i) { return String(i.value || '').trim() !== '' && String(i.value).trim() !== '0'; });
      if (!campos.length) { men = false; return pintaMen(); }
      var conPrecio = campos.some(function (i) { return i.id === 'pcN'; });
      confirmar('Se pondrán a 0 los niños de ' + ((+cfg('edad.gratis_hasta') || 4) + 1) + ' a ' + ((+cfg('edad.adulto_desde') || 9) - 1) + ' años y los de 0 a ' + (cfg('edad.gratis_hasta') || 4) + ' de todos los días' + (conPrecio ? ' y se borrará el precio cerrado por niño' : '') + '. ¿Seguro?', 'Poner a 0', true).then(function (si) {
        if (!si) return;
        campos.forEach(function (i) { i.value = ''; });
        men = false; pintaMen(); total();
      });
    };
    vista.oninput = function () { if ($('#svTotal')) total(); };
    $$('.sv-salas input').forEach(function (e) { e.onchange = function () { e.parentNode.classList.toggle('activo', e.checked); total(); }; });
    // 2.29.0: cambiar las personas de arriba cambia al momento todas las comidas y noches marcadas (sin marcadas, según el horario)
    function aplicarPersonas() {
      var a = v('pA'), n = v('pN'), b = v('pB');
      if (!(a || n || b)) return;  // mientras se borra para escribir otro número
      var hay = false;
      dias.forEach(function (t) { COMIDAS.concat([['Noche']]).forEach(function (c) { if (v('a_' + t + '_' + c[0]) || v('n_' + t + '_' + c[0]) || v('b_' + t + '_' + c[0])) hay = true; }); });
      if (hay) {
        dias.forEach(function (t) {
          COMIDAS.concat([['Noche']]).forEach(function (c) {
            var k = '_' + t + '_' + c[0], ea = document.getElementById('a' + k); if (!ea) return;
            if (!(v('a' + k) || v('n' + k) || v('b' + k))) return;
            ea.value = a || ''; document.getElementById('n' + k).value = n || ''; document.getElementById('b' + k).value = b || '';
          });
        });
        return total();
      }
      dias.forEach(function (t, i) {
        COMIDAS.forEach(function (c) {
          var dentro = (t > r.entrada || c[1] >= r.horaEntrada) && (t < r.salida || c[1] < r.horaSalida);
          var ea = document.getElementById('a_' + t + '_' + c[0]), en = document.getElementById('n_' + t + '_' + c[0]), eb = document.getElementById('b_' + t + '_' + c[0]);
          ea.value = dentro && a ? a : ''; en.value = dentro && n ? n : ''; eb.value = dentro && b ? b : '';
        });
        var na = document.getElementById('a_' + t + '_Noche'), nn = document.getElementById('n_' + t + '_Noche'), nb = document.getElementById('b_' + t + '_Noche');
        if (na) { na.value = a || ''; nn.value = n || ''; nb.value = b || ''; }
      });
      total();
    }
    ['#pA', '#pN', '#pB'].forEach(function (k) { if ($(k)) $(k).addEventListener('input', aplicarPersonas); });
    $('#svGuardar').onclick = function () {
      if (S.sinConexion) return toast('Sin conexión.', true);
      var g2 = { entidad: $('#gEnt').value, cif: $('#gCif').value, direccion: $('#gDir').value, representante: $('#gRep').value, dni: $('#gDni').value, cargo: $('#gCar').value, senal: $('#gSen').value };
      if (aloj) {  // 2.6.9: precio cerrado por persona y noche
        var malP = [$('#pcA').value, $('#pcN').value].some(function (v) { v = v.replace('€', '').replace(',', '.').trim(); return v !== '' && !/^\d+(\.\d{1,2})?$/.test(v); });
        if (malP) return toast('El precio cerrado debe ser un número (por ejemplo 95 o 95,50).', true);
        g2.precioAdulto = $('#pcA').value; g2.precioNino = $('#pcN').value;
      }
      var sen = String(g2.senal || '').replace('€', '').replace(',', '.').trim();
      if (sen !== '' && !/^\d+(\.\d{1,2})?$/.test(sen)) return toast('La fianza pagada debe ser un número.', true);
      var lista = leer(), re = motivoReab(r);  // 2.10.1: se vuelve al momento y se guarda por detrás
      if (re) S.reab.guardado = true;
      guardarEnSegundoPlano(r.id, function (x) {
        x.servicios = JSON.parse(JSON.stringify(lista));
        var paxS = 0; lista.forEach(function (y) { if (['Desayuno', 'Comida', 'Cena', 'Noche'].indexOf(y.servicio) >= 0) paxS = Math.max(paxS, y.adultos + y.ninos + y.bebes); });
        if (paxS) x.personas = paxS;  // 2.30.0: igual que el puente
        x.grupoDatos = Object.assign({}, x.grupoDatos);
        Object.keys(g2).forEach(function (k) { x.grupoDatos[k] = ['senal', 'precioAdulto', 'precioNino'].indexOf(k) >= 0 ? String(g2[k] || '').replace('€', '').replace(',', '.').trim() : String(g2[k] || '').trim(); });
      }, function () { return DB.guardarServicios(r.id, lista, g2, re); }, 'Servicios de «' + r.grupo + '»').then(function () { return re ? null : autoValidar(r.id); });  // 2.31.0
      S.hayCambios = null; reemplazar(dest);
    };
  }

  /** 2.5.2: comidas y noches según la hora de entrada y salida (D25). Una comida cuenta si el grupo está en la Casa a su hora. */
  function horaComida(sv) { var def = { Desayuno: '09:00', Comida: '14:00', Cena: '21:00' }[sv]; var v = cfg('hora.' + sv.toLowerCase()); return /^\d{2}:\d{2}$/.test(v) ? v : def; }
  function serviciosCalculados(r, ad, ni, be) {
    var ini = momento(r.entrada, r.horaEntrada || '12:00'), fin = momento(r.salida, r.horaSalida || '16:00'), out = [];
    if (!(ad + ni + be) || !(fin > ini)) return out;
    diasDe(r).forEach(function (d) {
      ['Desayuno', 'Comida', 'Cena'].forEach(function (sv) { var m = momento(d, horaComida(sv)); if (m >= ini && m <= fin) out.push({ fecha: d, servicio: sv, adultos: ad, ninos: ni, bebes: be }); });
      if (tipo(r) === 'Alojamiento' && d < r.salida) out.push({ fecha: d, servicio: 'Noche', adultos: ad, ninos: ni, bebes: be });
    });
    return out;
  }
  /** 2.5.2: si la reserva tiene personas y aún no tiene servicios, se calculan y se guardan (primer presupuesto). */
  function asegurarServicios(r) {
    var p = Number(r.personas) || 0;
    if (!r || (r.servicios || []).length || !p || tipo(r) === 'Bloqueo' || sinFormulario(r) || (r.formulario && r.formulario.estado === 'Aplicado')) return Promise.resolve(r);
    var lista = serviciosCalculados(r, p, 0, 0);
    if (!lista.length) return Promise.resolve(r);
    return usarDB(function () { return DB.guardarServicios(r.id, lista, {}); }).then(function () { return reserva(r.id) || r; });
  }
  /** 2.5.4: al cambiar fechas, horas o personas de una reserva que ya tiene comidas, manda lo último guardado:
      las comidas que ya estaban se quedan como estaban (también las quitadas), las nuevas que entran por las fechas se añaden
      con todo el grupo, las que quedan fuera se borran, y si cambian las personas se suman o restan a los adultos
      en las comidas que tenían a todo el grupo. */
  function reajustarServicios(antes, r) {
    if (!antes || !r || tipo(r) === 'Bloqueo' || sinFormulario(r)) return Promise.resolve(r);
    if (!(r.servicios || []).length) return asegurarServicios(r);
    var lista = ajusteServicios(antes, r);
    return lista ? usarDB(function () { return DB.guardarServicios(r.id, lista, {}); }).then(function () { return reserva(r.id) || r; }) : Promise.resolve(r);
  }
  /** 2.38.0: las comidas y noches que quedan con los datos nuevos, o null si no cambian. */
  function ajusteServicios(antes, r) {
    if (!antes || !r || tipo(r) === 'Bloqueo' || sinFormulario(r)) return null;
    var sv = r.servicios || [];
    if (!sv.length) return null;
    var COM = ['Desayuno', 'Comida', 'Cena', 'Noche'];
    function esComida(x) { return COM.indexOf(x.servicio) >= 0; }
    function tot(x) { return (x.adultos || 0) + (x.ninos || 0) + (x.bebes || 0); }
    var cambiaFechas = antes.entrada !== r.entrada || antes.salida !== r.salida || (antes.horaEntrada || '12:00') !== (r.horaEntrada || '12:00') ||
      (antes.horaSalida || '16:00') !== (r.horaSalida || '16:00') || tipo(antes) !== tipo(r);
    var cambiaPers = (Number(r.personas) || 0) !== (Number(antes.personas) || 0);
    if (!cambiaFechas && !cambiaPers) return null;
    var viejos = {}, nuevos = {};
    serviciosCalculados(antes, 1, 0, 0).forEach(function (h) { viejos[h.fecha + '|' + h.servicio] = true; });
    serviciosCalculados(r, 1, 0, 0).forEach(function (h) { nuevos[h.fecha + '|' + h.servicio] = true; });
    var pax = { a: 0, n: 0, b: 0 };
    sv.filter(esComida).forEach(function (x) { pax.a = Math.max(pax.a, x.adultos || 0); pax.n = Math.max(pax.n, x.ninos || 0); pax.b = Math.max(pax.b, x.bebes || 0); });
    var grupo = pax.a + pax.n + pax.b;
    var dif = cambiaPers ? (Number(r.personas) || 0) - grupo : 0;  // 2.30.0: un único número: las comidas del grupo entero pasan al número nuevo
    if (dif) pax.a = Math.max(0, pax.a + dif);
    var lista = [], hay = {};
    sv.forEach(function (x) {
      var y = { fecha: x.fecha, servicio: x.servicio, adultos: x.adultos || 0, ninos: x.ninos || 0, bebes: x.bebes || 0 };
      if (esComida(x)) {
        if (!nuevos[x.fecha + '|' + x.servicio]) return;  // queda fuera de las fechas nuevas
        if (dif && tot(x) === grupo) y.adultos = Math.max(0, y.adultos + dif);
        if (!tot(y)) return;
        hay[x.fecha + '|' + x.servicio] = true;
      } else if (x.fecha < r.entrada || x.fecha > r.salida) return;
      lista.push(y);
    });
    if (pax.a + pax.n + pax.b) Object.keys(nuevos).forEach(function (k) {
      if (viejos[k] || hay[k]) return;  // las que ya existían (o estaban quitadas) no se tocan
      var p = k.split('|'); lista.push({ fecha: p[0], servicio: p[1], adultos: pax.a, ninos: pax.n, bebes: pax.b });
    });
    return lista;
  }
  function calcularHoja(r) {
    var sv = r.servicios || [], suma = {};
    sv.forEach(function (x) { var k = x.servicio; suma[k] = suma[k] || { a: 0, n: 0, b: 0, dias: 0 }; suma[k].a += x.adultos; suma[k].n += x.ninos; suma[k].b += (x.bebes || 0); suma[k].dias++; });
    var lineas = [], hayEspacios = false; // 2.7.1
    function lin(txt, u, precio, incluido) { // 2.7.1
      if (u > 0) lineas.push({ txt: txt, u: u, p: precio, imp: precio == null ? null : Math.round(u * precio * 100) / 100, incluido: !!incluido });
    }
    var pc = precioCerrado(r);
    if (pc) {  // 2.6.9: precio cerrado por persona y noche (incluye comidas, alojamiento y salas)
      var xn = suma.Noche || { a: 0, n: 0, b: 0 };
      lin('Precio cerrado · adulto (noches)', xn.a, pc.a);
      lin('Precio cerrado · niño (noches)', xn.n, pc.n);
      lin('0 a ' + (cfg('edad.gratis_hasta') || 4) + ' años (noches, gratis)', xn.b, 0);
    } else {
      [['Desayuno', 'desayuno', 'Desayuno'], ['Comida', 'comida', 'Comida'], ['Cena', 'cena', 'Cena'], ['Noche', 'noche', 'Alojamiento (noche)']].forEach(function (c) {
        var x = suma[c[0]] || { a: 0, n: 0 };
        lin(c[2] + ' · adulto', x.a, cfgNum('precio.adulto.' + c[1]));
      });
      [['Desayuno', 'desayuno', 'Desayuno'], ['Comida', 'comida', 'Comida'], ['Cena', 'cena', 'Cena'], ['Noche', 'noche', 'Alojamiento (noche)']].forEach(function (c) {
        var x = suma[c[0]] || { a: 0, n: 0 };
        lin(c[2] + ' · niño', x.n, cfgNum('precio.nino.' + c[1]));
      });
      [['Desayuno', 'Desayuno'], ['Comida', 'Comida'], ['Cena', 'Cena'], ['Noche', 'Alojamiento (noche)']].forEach(function (c) {
        var x = suma[c[0]] || { b: 0 };
        lin(c[1] + ' · 0 a ' + (cfg('edad.gratis_hasta') || 4) + ' años (gratis)', x.b, 0);
      });
    }
    // 2.7.1: espacios (Salón, Salas, Capilla, Garaje): su precio si tiene; «incluido» (0) con precio cerrado; «a consultar» si no tiene precio
    [['Salón', 'salon'], ['Salas', 'salas'], ['Capilla', 'capilla'], ['Garaje', 'garaje']].forEach(function (c) {
      var x = suma[c[0]]; if (!x || !x.dias) return;
      hayEspacios = true;
      var p = cfgNum('precio.' + c[1]);
      if (pc) lin(c[0] + ' (días)', x.dias, 0, true);  // 2.7.1: con precio cerrado, siempre incluido
      else if (p != null) lin(c[0] + ' (días)', x.dias, p);
      else lin(c[0] + ' (días)', x.dias, null);
    });
    var total = lineas.reduce(function (t, l) { return t + (l.imp || 0); }, 0);
    var consultar = lineas.some(function (l) { return l.imp == null; });
    var notaAst = !hayEspacios ? '* Sin incluir el uso de espacios (salón, salas, capilla, garaje).'
      : (consultar ? '* Sin incluir los conceptos «a consultar».' : ''); // 2.7.1
    var senal = +(String((r.grupoDatos || {}).senal || '').replace(',', '.')) || 0;
    return { lineas: lineas, total: Math.round(total * 100) / 100, consultar: consultar, hayEspacios: hayEspacios, notaAst: notaAst, senal: senal, pendiente: Math.round((total - senal) * 100) / 100, cerrado: pc }; // 2.7.1
  }

  function importeFianza(r, c) {
    if (r.pagaFianza === 'No') return 0;
    var s = c ? c.senal : (+(String((r.grupoDatos || {}).senal || '').replace(',', '.')) || 0);
    if (s > 0) return s;
    var def = cfgNum('contrato.senal');
    return def != null ? def : 200;
  }
  function ultimaMarcaFianzaDescontada(r) {
    var b = ultimaNota(r, ['Fianza descontada', 'Fianza devuelta', 'Devolver fianza', 'Fianza: marca deshecha', 'Fianza: no llegó', 'Fianza pagada', 'Fianza pendiente', 'Fianza recordada', 'Señal pagada', 'Señal pendiente', 'Señal recordada']);
    return !!(b && b.accion === 'Fianza descontada en la liquidación');
  }

  /** 2.10.0: lo que saldría en la hoja con los datos de ahora (borrador). Mismos campos que hojaDatos_ del puente. */
  function hojaViva(r, modo, descontarFz) {
    var c = calcularHoja(r), g = r.grupoDatos || {}, px = { adultos: 0, ninos: 0, bebes: 0 }, hay = false, sinH = r.horaConfirmada === 'No', liq = modo === 'liquidacion';
    (r.servicios || []).forEach(function (x) { if (SALAS.indexOf(x.servicio) < 0) { hay = true; px.adultos = Math.max(px.adultos, x.adultos || 0); px.ninos = Math.max(px.ninos, x.ninos || 0); px.bebes = Math.max(px.bebes, x.bebes || 0); } });
    if (!hay) px.adultos = Number(r.personas) || 0;
    return { borrador: true, diseno: 2, avisoHor: modo === 'presupuesto' && !diaNuevo(r) ? 'firma' : 'casa', modo: modo, el: hoyTxt(), ref: r.id, numero: (liq ? r.numLiquidacion : r.numPresupuesto) || '', grupo: r.grupo, responsable: r.responsable, telefono: r.telefono, entidad: g.entidad, cif: g.cif, direccion: g.direccion,
      entrada: r.entrada, salida: r.salida, horaEntrada: sinH ? '' : r.horaEntrada, horaSalida: sinH ? '' : r.horaSalida, horaConfirmada: r.horaConfirmada, pax: px,
      servicios: (r.servicios || []).map(function (x) { return [x.fecha, x.servicio, x.adultos || 0, x.ninos || 0, x.bebes || 0]; }),
      lineas: c.lineas, total: c.total, notaAst: c.notaAst,
      fianza: { paga: r.pagaFianza !== 'No', nota: liq ? '' : r.pagaFianza !== 'No' ? 'Se paga al aceptar. Al recibirla, la Casa confirmará la reserva. Se descuenta en la liquidación o se devuelve después.' : diaNuevo(r) ? 'Sin fianza.' : 'Sin fianza: quedará reservada al recibir las condiciones firmadas.', importe: importeFianza(r, c), pagada: liq && r.pagaFianza !== 'No' && senalPagada(r).pagada, descontar: liq && !!descontarFz },
      cond: { gratis: +cfg('edad.gratis_hasta') || 4, adulto: +cfg('edad.adulto_desde') || 9, soloUso: cfgNum('precio.solo_uso'), cerrado: c.cerrado, texto: cfg('texto.condiciones') },
      piePago: liq ? cfg('texto.pie_pago') : '', diasPago: cfg('pago.dias_despues') || '5', horarios: { desayuno: horaComida('Desayuno'), comida: horaComida('Comida'), cena: horaComida('Cena') },
      casa: { nombre: cfg('casa.nombre'), direccion: cfg('casa.direccion'), cp_ciudad: cfg('casa.cp_ciudad'), cif: cfg('casa.cif'), telefono: cfg('casa.telefono'), email: cfg('casa.email'), iban: cfg('casa.iban') } };
  }

  /**
   * 2.19.0: «Borrador» (con marca de agua) es solo lo que todavía no se ha validado, y no sale de la app. Lo ya enviado, impreso o guardado se ve
   * siempre limpio, aunque después cambien los datos: los cambios se revisan aparte (?cambios=1).
   */
  function pintarHoja(id, modo) {
    var r = reserva(id), q = ruta().q || {}, dest = destinoTrabajo(id, modo === 'liquidacion' ? 'liquidacion' : 'presupuesto');
    if (!r) { vista.innerHTML = botonVolver() + '<div class="vacio">La reserva no existe.</div>'; enlazarVolver(null, dest, true); return; }
    // 2.21.0: un documento por momento, sin pestañas: Presupuesto → Presupuesto aceptado (fijo) → Liquidación (desde el día de entrada)
    var acep = esAceptada(r), idq = encodeURIComponent(r.id), sufOrigen = (q.desde ? '&desde=' + encodeURIComponent(q.desde) : '') + (q.ap ? '&ap=' + encodeURIComponent(q.ap) : '');
    modo = modo === 'liquidacion' && (hoyTxt() >= r.entrada || r.liquidada || emisionesDe(r, 'liquidacion').length) ? 'liquidacion' : acep ? 'aceptado' : 'presupuesto';
    var doc = modo;
    $('#tituloVista').textContent = DOCS.TITULO[modo];
    var puedeFz = modo === 'liquidacion' && !r.liquidada && r.pagaFianza !== 'No' && senalPagada(r).pagada;
    var descontarFz = modo === 'liquidacion' && r.pagaFianza !== 'No' && senalPagada(r).pagada ? ultimaMarcaFianzaDescontada(r) : false, datosFijos = null;
    function aqui() { var x = ruta(); return x.vista === 'hoja' && x.id === r.id && !!$('#hMarco'); }
    function limpia(el) { var d = hojaViva(r, doc, descontarFz); d.borrador = false; if (el) d.el = String(el).slice(0, 10); return d; }

    // Qué hay que enseñar: { tipo: borrador | fijo | cambios | antes | nada, em, datos }
    function situacion() {
      if (modo === 'aceptado') {
        // 2.30.0: firmado el presupuesto, un cambio pedido (reabierto por un administrador) se valida como versión nueva que rige, sin firma nueva
        var emA = ultValidada(r, 'actualizado'), aceA = emisionesDe(r, 'aceptado').pop(), reab = ultimaNota(r, ['Reserva reabierta', 'Presupuesto reabierto']), ultA = emA || aceA;
        var abierto = !r.liquidada && reab && (!ultA || reab.fecha.slice(0, 16) > String(ultA.enviadoEl || ultA.el).slice(0, 16)) && hoyTxt() < r.entrada;  // 2.38.0: cambios de una reapertura que no llegaron a validarse
        if (q.firmado) return usarDB(function () { return DB.verContrato(r.id); }).then(function (d) { return { tipo: 'aceptado', datos: d.aceptado }; });
        return Promise.all([usarDB(function () { return DB.verContrato(r.id); }), emA ? leerEmision(emA.eid) : null]).then(function (x) {
          var cA = x[1], base = cA ? cA.datos : x[0].aceptado;
          if (abierto && !(base && DOCS.igual(base, hojaViva(r, 'actualizado')))) { doc = 'actualizado'; return { tipo: 'borrador', em: emA, nueva: true }; }
          if (cA) { doc = 'actualizado'; return { tipo: 'fijo', em: emA, datos: cA.datos, nueva: true }; }
          return { tipo: 'aceptado', datos: x[0].aceptado };
        });
      }
      if (modo === 'liquidacion') {
        var emL = ultValidada(r, 'liquidacion'), nL = marcaDoc(r, 'Liquidación enviada', 'Liquidación: marcada').b;
        if (!r.liquidada) return Promise.resolve({ tipo: 'borrador', em: emL });
        return emL ? leerEmision(emL.eid).then(function (c) { return { tipo: 'fijo', em: emL, datos: c.datos }; }) : Promise.resolve({ tipo: 'antes', datos: limpia(nL && nL.fecha), fecha: nL && nL.fecha });
      }
      var em = ultEnviada(r, doc), antes = enviadoSinCopia(r, doc), n = ultimaNota(r, ['Contrato enviado', 'Contrato: enlace creado']);
      if (em) return leerEmision(em.eid).then(function (c) {
        if (DOCS.igual(c.datos, hojaViva(r, doc)) || r.liquidada) return { tipo: 'fijo', em: em, datos: c.datos, fecha: n && n.fecha };
        return { tipo: 'borrador', em: em, fecha: n && n.fecha };  // 2.30.0: antes de la firma se ve lo de ahora, para validar la versión siguiente
      });
      if (antes === 'igual') return Promise.resolve({ tipo: 'antes', datos: limpia(n && n.fecha), fecha: n && n.fecha });
      if (antes && r.liquidada) return Promise.resolve({ tipo: 'nada', fecha: n && n.fecha });
      if (r.liquidada) return Promise.resolve({ tipo: 'noenviado' });  // ya liquidada: no hay presupuesto que preparar
      return Promise.resolve({ tipo: 'borrador', antes: antes });
    }
    function dibujar(s) {
      var t = s.tipo, borr = t === 'borrador', em = s.em, liqu = modo === 'liquidacion', v = em ? 'v' + em.version : '', cuando = em && (em.enviadoEl || !s.fecha) ? marcaLegible(em.enviadoEl || em.el) : s.fecha ? marcaLegible(s.fecha) : '';
      var falta = !borr && (liqu ? faltaEnlacePago(r) : (t === 'fijo' || t === 'cambios') && (s.nueva ? faltaActualizado(r) : faltaEnviar(r, accionEnvio(r)))), sinEnv = s.nueva && !borr ? cerradoSinEnviar(r) : null;
      var corregir = !r.liquidada && (borr || (!liqu && (t === 'fijo' || t === 'antes'))) ? '<button class="btn sec" id="hServ">Corregir servicios</button>' : '';
      var imprimir = ['fijo', 'cambios', 'antes', 'aceptado'].indexOf(t) >= 0 ? '<button class="btn sec" id="hPdf">Imprimir / PDF</button>' : '';
      var main = borr ? '<button class="btn" id="hValidar">Validar</button>' : t === 'cambios' && !falta ? '<button class="btn" id="hCambios">Revisar los cambios</button>'
        : t === 'fijo' || t === 'cambios' || t === 'antes' ? '<button class="btn' + (falta ? '' : ' sec') + '" id="hEnviar">' + (falta || sinEnv ? 'Enviar al grupo' : 'Reenviar') + '</button>' + (falta && s.nueva ? '<button class="btn sec" id="hSinEnv">Actualizar sin enviar</button>' : '') : '';
      var nota = s.nueva && borr ? '<b>Borrador de la versión nueva.</b> El presupuesto aceptado no cambia. Al validarla, esta versión será la que rige, sin firma nueva' + (em ? ' (sustituye a la v' + em.version + ')' : '') + '. Hasta que pulses «Validar» no se puede imprimir ni enviar.'
        : s.nueva ? '<b>' + (falta || sinEnv ? 'Validado' : 'Enviado') + ' · v' + em.version + '</b> (' + esc(cuando) + '). Es el presupuesto que rige; el aceptado no cambia.' + (falta ? ' Falta enviarlo al grupo.' : sinEnv ? ' No se ha enviado al grupo: ' + esc(motivoSinEnvio(sinEnv).toLowerCase()) + '.' : '')
        : t === 'aceptado' ? 'Copia fija de lo que aceptó el grupo. Si el grupo pide un cambio, se reabre la reserva («Editar») y se valida una versión nueva, sin firma nueva.'
        : borr ? '<b>Borrador.</b> Solo para revisarlo aquí: hasta que pulses «Validar» no se puede imprimir ni enviar.' + (em && !liqu ? ' El grupo sigue viendo la ' + v + ', del ' + esc(cuando) + '.' : '') + (s.antes === 'otro' ? ' Lo que se envió antes no cambia: su PDF está en Drive.' : '')
        : t === 'nada' ? 'Se envió el ' + esc(cuando) + ', antes de que la app guardara copias. Lo que recibió el grupo es el PDF archivado en Drive.'
        : t === 'noenviado' ? 'No se envió ningún presupuesto desde la app. La reserva ya está liquidada: lo que cuenta es la liquidación.'
        : t === 'antes' ? '<b>' + (liqu ? 'Enviada' : 'Enviado') + ' el ' + esc(cuando) + '</b>, antes de que la app guardara copias. Lo que recibió el grupo es el PDF archivado en Drive; esta hoja se calcula con los datos de ahora.'
        : t === 'cambios' ? '<b>' + (falta ? 'Validado' : 'Enviado') + ' · ' + v + '</b> (' + esc(cuando) + '). Es lo que ve el grupo. Después ha habido cambios en la reserva, sin validar.'
        : t === 'fijo' && !falta && !liqu && r.firma && r.firma.estado === 'Pendiente' ? '<b>Enviado el ' + esc(cuando) + '</b> · ' + v + ' · esperando la firma del grupo.'
        : '<b>' + (falta ? (liqu ? 'Validada' : 'Validado') + ' · ' + v + '.</b> Falta ' + (liqu ? 'enviarla' : 'enviarlo') + ' al grupo.' : (liqu ? 'Enviada' : 'Enviado') + ' · ' + v + '</b> (' + esc(cuando) + ').') + (liqu ? ' Para cambiarla: paso Salida y pago › Más opciones › «Corregir la liquidación».' : '');
      $('#tituloVista').textContent = DOCS.TITULO[doc];  // 2.30.0: puede ser el actualizado
      $('#hBtns').innerHTML = main + corregir + imprimir + (s.nueva ? '<button class="btn sec" id="hAcep">Ver el aceptado</button>' : '');
      $('#hNota').innerHTML = nota; $('#hFz').hidden = !(puedeFz && borr);
      datosFijos = imprimir ? s.datos : null;
      $('#hMarco').innerHTML = borr ? DOCS.hoja(hojaViva(r, doc, descontarFz)) : t === 'nada' || t === 'noenviado' ? '' : s.datos ? (s.datos.sinFijar ? '<p class="hd-aviso">Aceptado antes de la versión 2.10.0: falta fijar su copia (Ajustes › Mantenimiento › «Fijar presupuestos ya aceptados»).</p>' : '') + DOCS.hoja(s.datos)
        : '<p class="hd-aviso">Esta reserva se marcó como firmada en papel (antes de la versión 2.8.0) y no tiene guardada la foto del presupuesto. Su PDF, si se envió, está en Drive (Presupuesto).</p>';
      $('#hNoImp').hidden = !borr;
      if ($('#hEnviar')) $('#hEnviar').onclick = function () { enviarValidado(r, doc); };
      if ($('#hSinEnv')) $('#hSinEnv').onclick = function () { actualizarSinEnviar(r); };  // 2.39.0
      if ($('#hValidar')) $('#hValidar').onclick = function () { validarHoja(r, doc, !!descontarFz); };
      if ($('#hAcep')) $('#hAcep').onclick = function () { ir('hoja/' + idq + '?modo=presupuesto&firmado=1' + sufOrigen); };
      if ($('#hCambios')) $('#hCambios').onclick = function () { reemplazar('hoja/' + idq + '?modo=presupuesto&cambios=1' + sufOrigen); };
      if ($('#hServ')) $('#hServ').onclick = function () { ir('servicios/' + idq + '?desde=hoja&modo=' + modo + (q.ap ? '&ap=' + encodeURIComponent(q.ap) : '')); };
      if ($('#hPdf')) $('#hPdf').onclick = function () {
        if (!datosFijos) return toast('Este documento no tiene copia guardada.', true);
        sacarPdf(DOCS.hoja(datosFijos), DOCS.TITULO[doc] + (modo !== 'aceptado' && datosFijos.version ? ' v' + datosFijos.version : '') + ' · ' + datosFijos.grupo);
      };
    }
    vista.innerHTML = botonVolver() +
      '<div class="hoja-barra"><div class="fila-btns" id="hBtns"></div></div>' +
      '<p class="hint hoja-nota" id="hNota"></p>' +
      '<label class="hoja-switch" for="hDescFz" id="hFz" hidden><input type="checkbox" id="hDescFz" role="switch"' + (descontarFz ? ' checked' : '') + '><span class="hoja-switch-ui" aria-hidden="true"></span><span class="hoja-switch-txt">Descontar la fianza en esta liquidación</span></label>' +
      '<div class="hoja-marco" id="hMarco"><div class="vacio">Cargando…</div></div><p class="borr-noimp" id="hNoImp" hidden>Borrador: no se puede imprimir.</p>';
    enlazarVolver(null, dest, true);
    $('#hDescFz').onchange = function () { descontarFz = this.checked; $('#hMarco').innerHTML = DOCS.hoja(hojaViva(r, doc, descontarFz)); };
    var marco = $('#hMarco');
    situacion().then(function (s) { if (aqui() && $('#hMarco') === marco) dibujar(s); })
      .catch(function (e) { if (aqui() && $('#hMarco') === marco) marco.innerHTML = '<p class="hd-aviso">' + esc(e.message || 'No se pudo cargar el documento.') + '</p>'; });
  }

  // ---------------- 2.10.0 · Historial de la reserva y documentos emitidos ----------------
  var NOMBRE_EMISION = { presupuesto: 'Presupuesto y condiciones', aceptado: 'Presupuesto aceptado', condiciones: 'Condiciones firmadas', actualizado: 'Presupuesto actualizado', liquidacion: 'Liquidación',
    formulario: 'Formulario del grupo', comprobante_fianza: 'Comprobante de la fianza', comprobante_pago: 'Comprobante del pago', reserva_borrada: 'Reserva borrada' };
  function pintarHistorial(id) {
    var r = reserva(id), dest = 'gestionar/' + encodeURIComponent(id) + '?abrir=bitacora';
    if (!r) { vista.innerHTML = '<div class="vacio">La reserva no existe.</div>'; enlazarVolver(null, 'reservas', true); return; }
    vista.innerHTML = '<div class="vacio">Cargando el historial…</div>';
    enlazarVolver(null, dest, true);
    function pedir(comprobar) {
      cargando(true);
      usarDB(function () { return DB.verHistorial(r.id, comprobar); }).then(function (d) {
        cargando(false);
        if (ruta().vista !== 'historial') return;
        var ARCH = { ok: 'PDF sin cambios', cambiado: 'PDF CAMBIADO a mano en Drive', papelera: 'PDF en la PAPELERA de Drive', falta: 'PDF NO ENCONTRADO en Drive', '': 'PDF sin huella guardada' };
        vista.innerHTML = '<div class="tarjeta"><h2>Documentos</h2><p class="sub" style="margin:0 0 10px">Cada documento enviado, visto por el grupo o firmado, con su versión. Son copias fijas.</p>' +
          (d.documentos.length ? d.documentos.map(function (e) {
            var rev = comprobar ? '<small' + (e.copiaOk && ['ok', ''].indexOf(e.pdf ? e.archivoEstado : 'ok') >= 0 ? '>✓ Copia sin cambios' : ' class="doc-mal">' + (e.copiaOk ? 'Copia sin cambios' : 'COPIA CAMBIADA a mano en la hoja')) + (e.pdf ? ' · ' + ARCH[e.archivoEstado] : '') + '</small>' : '';
            return '<button type="button" class="doc-fila" data-e="' + esc(e.eid) + '"><b>' + esc(NOMBRE_EMISION[e.tipo] || e.tipo) + (['aceptado', 'condiciones'].indexOf(e.tipo) < 0 ? ' · v' + e.version : '') + (e.importe !== '' ? ' · ' + euros(+e.importe) : '') + '</b>' +
              '<small>' + esc(marcaLegible(e.el)) + ' · ' + esc(e.por || '—') + (e.motivo ? ' · ' + esc(e.motivo) : '') + (e.enviadoEl && ['presupuesto', 'actualizado', 'liquidacion'].indexOf(e.tipo) >= 0 ? ' · validado' : '') + (e.pdf ? ' · archivo en Drive' : '') + '</small>' + rev + '</button>';
          }).join('') + '<button class="btn borde ancho" id="hiComp">Comprobar que nada se ha cambiado a mano</button>' : '<p class="sub">Todavía no hay documentos emitidos.</p>') + '</div>' +
          '<div class="tarjeta"><h2>Cambios (' + d.cambios.length + ')</h2><ul class="bitacora">' + d.cambios.map(function (b) {
            return '<li><span class="bit-f">' + esc(marcaLegible(b.fecha)) + '</span><span class="bit-q">' + esc(b.gestor) + '</span><span class="bit-t">' + esc(textoBitacora(b)) + '</span></li>';
          }).join('') + '</ul></div><div class="pie-form pie-volver"></div>';  // 2.42.1: la barra propia; si no, «Volver» desaparecía al cargar
        enlazarVolver(null, dest, true);
        $$('.doc-fila').forEach(function (b) { b.onclick = function () { ir('documento/' + encodeURIComponent(r.id) + '?e=' + encodeURIComponent(b.dataset.e)); }; });
        if ($('#hiComp')) $('#hiComp').onclick = function () { pedir(true); };
        if (comprobar) toast('Comprobado');
      }).catch(function (e) { cargando(false); toast(e.message, true); });
    }
    pedir(false);
  }
  /** Contenido de una emisión, dibujado solo con su copia. */
  function htmlEmision(e) {
    if (e.tipo === 'condiciones') return htmlContrato(e.contrato, { id: e.id });
    if (e.tipo === 'formulario') return DOCS.formulario(e.datos);
    if (DOCS.TITULO[e.tipo]) return DOCS.hoja(e.datos) + DOCS.condicionesVistas(e.datos.condiciones, e.datos);
    return '';
  }
  function pintarDocumento(id, eid) {
    var dest = (ruta().q || {}).desde ? destinoTrabajo(id, 'presupuesto') : 'historial/' + encodeURIComponent(id);  // 2.42.0: también desde el paso 1
    vista.innerHTML = '<div class="vacio">Cargando el documento…</div>';
    enlazarVolver(null, dest, true);
    usarDB(function () { return DB.verDocumento(eid); }).then(function (e) {
      if (ruta().vista !== 'documento') return;
      var h = htmlEmision(e), tit = (NOMBRE_EMISION[e.tipo] || e.tipo) + (['aceptado', 'condiciones'].indexOf(e.tipo) < 0 ? ' v' + e.version : '');
      vista.innerHTML = '<div class="hoja-barra">' + (h && !(e.tipo === 'liquidacion' && !e.enviadoEl) ? '<div class="fila-btns"><button class="btn" id="doPdf">Imprimir / PDF</button></div>' : '') +
        '<p class="sub" style="margin:8px 0 0"><b>' + esc(tit) + '</b> · ' + esc(marcaLegible(e.el)) + ' · ' + esc(e.por || '—') + (e.motivo ? ' · ' + esc(e.motivo) : '') + (e.archivo ? '<br>Archivo en Drive: ' + esc(e.archivo) : '') + (e.datos && e.datos.archivado && ['condiciones', 'formulario'].indexOf(e.tipo) >= 0 ? '<br>' + textoArchivado(e.datos.archivado) : '') + '</p></div>' +
        (h ? '<div class="hoja-marco">' + h + '</div>' : '') + '<div class="pie-form pie-volver"></div>';  // 2.42.0: la barra propia; si no, «Volver» desaparecía al cargar
      enlazarVolver(null, dest, true);
      if ($('#doPdf')) $('#doPdf').onclick = function () { sacarPdf(h, tit + ' · ' + ((reserva(id) || {}).grupo || '')); };
    }).catch(function (e) { vista.innerHTML = '<div class="vacio">' + esc(e.message) + '</div>'; enlazarVolver(null, dest, true); });
  }

  // ---------------- 2.6.2 · PDF para el archivo de documentos ----------------
  function generarPdfBase64(htmlStr) { return DOCS.pdfBlob(htmlStr).then(DOCS.base64); }
  /** 2.10.0: hace y guarda en Drive el PDF de una emisión (el puente solo lo acepta una vez). */
  function archivarEmision(e, r) {
    return generarPdfBase64(htmlEmision(e)).then(function (b64) {
      return usarDB(function () { return DB.archivarDocumento(e.eid, b64); }).then(function () {
        (r && r.emisiones || []).forEach(function (x) { if (x.eid === e.eid) x.pdf = true; });
        return b64;
      });
    });
  }
  /** 2.10.0: completa, de uno en uno y en segundo plano, los PDF que falten (por ejemplo, si se cerró el móvil al enviar). */
  var archivando = {};
  function archivarPendientes(r) {
    if (!r || !r.id || S.sinConexion || S.inactiva) return;
    emisionesDe(r).filter(function (e) { return !e.pdf && (DOCS.TITULO[e.tipo] || e.tipo === 'condiciones') && !archivando[e.eid]; }).reduce(function (cola, e) {
      archivando[e.eid] = true;
      return cola.then(function () { return usarDB(function () { return DB.verDocumento(e.eid); }); }).then(function (d) { return archivarEmision(d, r); })
        .catch(function (x) { console.warn('PDF pendiente de ' + e.eid + ':', x); setTimeout(function () { delete archivando[e.eid]; }, 60000); });
    }, Promise.resolve());
  }
  function nombreArchivo(t) { return String(t).replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80); }
  /** 2.10.0: descarga el PDF de un documento emitido (y lo archiva si aún no lo está). */
  function descargarEmision(d, r) {
    cargando(true);
    var e = Object.assign({}, d.emision, { datos: d.datos });
    archivando[e.eid] = true;
    return generarPdfBase64(htmlEmision(e)).then(function (b64) {
      var bin = atob(b64), arr = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([arr], { type: 'application/pdf' }));
      a.download = nombreArchivo(NOMBRE_EMISION[e.tipo] + ' v' + e.version + ' ' + (d.datos.grupo || '')) + '.pdf';
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 60000);
      toast('PDF descargado (v' + e.version + ')');
      if (!e.pdf) usarDB(function () { return DB.archivarDocumento(e.eid, b64); }).catch(function (x) { console.warn(x); delete archivando[e.eid]; });
    }).then(function () { cargando(false); }, function (x) { cargando(false); delete archivando[e.eid]; throw x; });
  }

  // ---------------- 1.7.0 · Formulario del grupo (lado del gestor) ----------------
  function marcaCorta(m) { return m ? legible(String(m).slice(0, 10)) + (String(m).length > 10 ? ' ' + String(m).slice(11, 16) : '') : ''; }
  function alternarFormulario(r) {
    var abrir = r.formulario.estado === 'Cerrado';
    confirmar(abrir ? 'El grupo podrá volver a usar su enlace (hasta el día de entrada).' : 'El grupo ya no podrá usar su enlace. Podrás volver a abrirlo cuando quieras.', abrir ? 'Abrir' : 'Cerrar').then(function (ok) {
      if (!ok) return;
      cargando(true);
      usarDB(function () { return DB.abrirFormulario(r.id, abrir); }).then(function () { toast(abrir ? 'Formulario abierto' : 'Formulario cerrado'); pintar(); })
        .catch(function (e) { toast(e.message, true); }).then(function () { cargando(false); });
    });
  }
  // ---------------- 2.5.5 · Mensajes ya redactados (D14, D19) ----------------
  // La app pone el mensaje que toca según el paso (sin elegir) con los textos de Administración › Mensajes al grupo.
  var MENSAJES = {
    condiciones: { tit: 'enviar el presupuesto y las condiciones', asunto: 'Presupuesto y condiciones', log: 'contrato_enviado' },
    formulario: { tit: 'enviar el formulario', asunto: 'Formulario', log: null },
    recordar_fianza: { tit: 'recordar la fianza', asunto: 'Recordatorio de la fianza', log: 'senal_recordada' },
    presupuesto_actualizado: { tit: 'enviar el presupuesto actualizado', asunto: 'Presupuesto actualizado', log: 'presupuesto_actualizado', nota: 'Si lo envías por correo, descarga el PDF y adjúntalo.' },  // 2.30.0
    presupuesto_dia: { tit: 'enviar el presupuesto', asunto: 'Presupuesto', nota: 'Descarga el PDF y adjúntalo en el WhatsApp o en el correo.' },  // 2.18.0: Día / sala, sin condiciones ni enlace
    liquidacion: { tit: 'enviar la liquidación', asunto: 'Liquidación', nota: 'Descarga el PDF y adjúntalo. Este mensaje lleva los datos de pago: envíalo también.', notaEnlace: 'El grupo ve y descarga la liquidación en el enlace: no hace falta adjuntar el PDF.' },
    opinion: { tit: 'pedir su opinión', asunto: 'Vuestra opinión', log: 'opinion_pedida' },  // 2.24.0
    cancelacion: { tit: 'avisar de la cancelación', asunto: 'Cancelación de la reserva', log: 'cancelacion_avisada' }
  };
  var MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  function fechasTexto(r) {
    function p(t) { var x = String(t).split('-'); return { d: +x[2], m: +x[1] - 1, a: x[0] }; }
    var a = p(r.entrada), b = p(r.salida);
    if (r.entrada === r.salida) return a.d + ' de ' + MESES[a.m] + ' de ' + a.a;
    if (a.a === b.a && a.m === b.m) return a.d + ' al ' + b.d + ' de ' + MESES[b.m] + ' de ' + b.a;
    return a.d + ' de ' + MESES[a.m] + (a.a !== b.a ? ' de ' + a.a : '') + ' al ' + b.d + ' de ' + MESES[b.m] + ' de ' + b.a;
  }
  function textoMensaje(r, cual, enlace) {
    var t = cfg('mensaje.' + cual) || (cual === 'presupuesto_dia' ? 'Hola, {responsable}:\n\nOs adjuntamos el presupuesto de vuestra actividad en la Casa María Madre ({fechas}).\n\nUn saludo,\nCasa María Madre' : '');
    if (cual === 'liquidacion') {  // 2.23.0: sin enlace (grupos de día) va el PDF adjunto; sin nada que pagar, no se pide justificante
      var emLiq = ultValidada(r, 'liquidacion'), reLiq = /Tocad (?:la imagen(?: o el enlace)?|el enlace) para ver (?:la liquidación|el pago)[^\n]*/;  // 2.36.0: también «el enlace»  // 2.28.0: también el texto corto
      if (!enlace) t = t.replace(reLiq, 'Os adjuntamos la liquidación. Podéis pagarla en los {dias_pago} días siguientes en la cuenta {iban}. Cuando hagáis el pago, enviadnos el justificante respondiendo a este mensaje.');
      else if (emLiq && String(emLiq.importe) !== '' && Number(emLiq.importe) <= 0) t = t.replace(reLiq, 'Tocad el enlace para ver la liquidación: no queda nada por pagar.');
    }
    var tieneHuecoEnlace = /\{enlace\}/.test(t);
    var resp = String(r.responsable || '').trim();
    if (!resp) t = t.replace(/,\s*\{responsable\}/g, '');
    if (!enlace && tieneHuecoEnlace) t = t.replace(/\n*\{enlace\}/g, '');
    var v = { responsable: resp, grupo: r.grupo || '', fechas: fechasTexto(r), enlace: enlace || '',
      fianza: euros(cfgNum('contrato.senal') != null ? cfgNum('contrato.senal') : 200), iban: cfg('casa.iban'),
      dias_pago: cfg('pago.dias_despues') || '5', telefono_casa: cfg('casa.telefono') };
    if (cual === 'formulario' && tipo(r) !== 'Alojamiento') t = t.replace('cuántos sois, si hay alergias y cómo os repartís en las habitaciones', 'cuántos sois y si hay alergias');  // 2.22.0: grupos de día
    t = t.replace(/\{([a-z_]+)\}/g, function (m, k) { return Object.prototype.hasOwnProperty.call(v, k) ? v[k] : m; });
    if (!enlace && cual === 'liquidacion' && !/justificante/.test(t)) t += '\n\nCuando hagáis el pago, enviadnos el justificante respondiendo a este mensaje.';  // 2.16.0
    if (enlace && !tieneHuecoEnlace && t.indexOf(enlace) < 0) {
      if (cual === 'liquidacion') t += '\n\nPueden enviarnos el justificante del pago en este enlace:\n' + enlace;
      else t += '\n\n' + enlace;  // por si el texto de Administración no lleva {enlace}
    }
    return t;
  }
  function telWhatsApp(tel) {
    var d = String(tel || '').replace(/[^\d+]/g, '');
    if (!d) return '';
    if (d.indexOf('+') === 0) return d.slice(1);
    if (d.indexOf('00') === 0) return d.slice(2);
    return d.length === 9 ? '34' + d : d;
  }
  /** Pantalla «Enviar al grupo»: el mensaje que toca, editable, y WhatsApp / Correo / Copiar. */
  function mensajeGrupo(r, cual, enlace, alCerrar) {
    var M = MENSAJES[cual] || MENSAJES.formulario;
    // 2.18.0: estos mensajes llevan un documento ya validado (la versión la guarda «Validar»); aquí no se emite nada.
    var TIPO_DOC = { condiciones: 'presupuesto', presupuesto_dia: 'presupuesto', presupuesto_actualizado: 'actualizado', liquidacion: 'liquidacion' }[cual];
    var canal = '', hecho = false;
    /** 2.19.0: se anota solo cuando el gestor dice que ya lo ha enviado. */
    function apuntar() {
      var k = { condiciones: 'contrato_enviado', presupuesto_dia: 'presupuesto_enviado', liquidacion: 'enlace_pago' }[cual] || M.log || canal, x = reserva(r.id) || r;
      if (cual === 'liquidacion' && !faltaEnlacePago(x)) return Promise.resolve();
      return usarDB(function () { return DB.anotar(r.id, k, cual === 'liquidacion' ? { enlace_whatsapp: 'WhatsApp', enlace_correo: 'Correo', enlace_copiado: 'Copiado' }[canal] : undefined); });
    }
    function preguntar(t) { canal = t; $('#msjPreg').hidden = false; $('#msjVolver').hidden = true; setTimeout(function () { if ($('#msjPreg')) $('#msjPreg').scrollIntoView({ block: 'nearest' }); }, 60); }
    function terminar() { if (alCerrar) alCerrar(); else pintar(); }
    var asunto = M.asunto + ' · Casa María Madre · ' + (r.grupo || '');
    modal('<div style="font-size:14px;color:#6F6560;margin-bottom:6px">Enviar al grupo · <b>' + esc(r.grupo || '') + '</b></div>' +
      '<div style="background:#F6E9E4;color:#85200C;border-radius:12px;padding:10px 14px;font-weight:700">Mensaje: ' + esc(M.tit) + '</div>' +
      (M.nota ? '<p class="sub" style="margin:6px 0 0"><b>' + esc(enlace && M.notaEnlace || M.nota) + '</b></p>' : '') +
      '<label class="sub" for="msjTxt" style="display:block;margin:8px 0 4px">Texto (puedes cambiarlo antes de enviar)</label>' +
      '<textarea class="entrada" id="msjTxt" style="min-height:240px;line-height:1.45;font-family:inherit">' + esc(textoMensaje(r, cual, enlace)) + '</textarea>' +
      '<p class="sub" style="margin:6px 0 0;font-size:13px">Los textos base se cambian en Ajustes › Administración › Mensajes al grupo.</p>' +
      '<div class="fila-btns" style="margin-top:10px"><button class="btn" data-r="wa" style="background:#2E7D4F;border-color:#2E7D4F">WhatsApp</button><button class="btn" data-r="mail">Correo</button><button class="btn sec" data-r="copiar">Copiar</button></div>' +
      (TIPO_DOC ? '<div class="fila-btns" style="margin-top:8px"><button class="btn sec" data-r="pdf">Descargar el PDF</button></div>' : '') +
      '<div class="msj-preg" id="msjPreg" hidden><b>¿Ya se lo has enviado al grupo?</b><div class="fila-btns"><button class="btn" data-r="si">Sí, enviado</button><button class="btn borde" data-r="no">Todavía no</button></div></div>' +
      '<div class="fila-btns" id="msjVolver" style="margin-top:8px"><button class="btn borde" data-r="0">‹ Volver</button></div>',
      function (e, cerrar) {
        var b = e.target.closest('[data-r]'); if (!b) return;
        var txt = $('#msjTxt').value;
        if (b.dataset.r === '0' || b.dataset.r === 'no') {
          cerrar(); terminar();
          if (b.dataset.r === 'no' && TIPO_DOC) toast('Queda pendiente de enviar.');
          return;
        }
        if (b.dataset.r === 'si') {
          if (hecho) return; if (S.sinConexion) return toast('Sin conexión: no se puede anotar ahora.', true);
          hecho = true; cargando(true);
          apuntar().then(function () { cargando(false); cerrar(); terminar(); toast('Anotado como enviado.'); }).catch(function (er) { cargando(false); hecho = false; toast(er.message || 'No se pudo anotar.', true); });
          return;
        }
        if (b.dataset.r === 'pdf') {
          var ult = TIPO_DOC === 'liquidacion' ? null : ultEnviada(reserva(r.id) || r, TIPO_DOC);
          if (S.sinConexion) return toast('Sin conexión.', true);
          cargando(true);
          (ult ? leerEmision(ult.eid).then(function (x) { return { emision: Object.assign({}, x, { pdf: x.pdf || !!ult.pdf }), datos: x.datos }; }) : usarDB(function () { return DB.emitirDocumento(r.id, TIPO_DOC, { enviado: false }); }))
            .then(function (d) { return descargarEmision(d, r); }).catch(function (er) { cargando(false); toast(er.message || 'No se pudo preparar el PDF.', true); });
          return;
        }
        if (b.dataset.r === 'wa') { preguntar('enlace_whatsapp'); window.open('https://wa.me/' + telWhatsApp(r.telefono) + '?text=' + encodeURIComponent(txt), '_blank', 'noopener'); return; }
        if (b.dataset.r === 'mail') {
          preguntar('enlace_correo');
          location.href = 'mailto:' + encodeURIComponent(r.email || '').replace(/%40/g, '@') + '?subject=' + encodeURIComponent(asunto) + '&body=' + encodeURIComponent(txt.replace(/la imagen o el enlace/g, 'el enlace'));  // 2.20.0: en el correo no sale la imagen
          return;
        }
        if (b.dataset.r === 'copiar') {
          preguntar('enlace_copiado');
          var i = $('#msjTxt');
          (navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(txt) : Promise.reject()).then(function () { toast('Mensaje copiado'); })
            .catch(function () { try { i.select(); document.execCommand('copy'); toast('Mensaje copiado'); } catch (x) { toast('Mantén pulsado el texto para copiarlo.', true); } });
        }
      });
  }
  /** Antes de la 2.5.5 cada envío tenía su ventana; ahora todos usan el mensaje ya redactado. */
  function compartirEnlace(r, enlace, cual) {
    mensajeGrupo(r, cual === 'recordar_senal' ? 'recordar_fianza' : 'formulario', enlace);
  }

  function pintarFormularioRecibido(id) {
    var r = reserva(id);
    var dest = destinoTrabajo(id, 'formulario');
    if (!r || !r.formulario || !r.formulario.datos) { vista.innerHTML = botonVolver() + '<div class="vacio">No hay ningún formulario recibido para esta reserva.</div>'; enlazarVolver(null, dest, true); return; }
    var f = r.formulario, d = f.datos, p = d.personas || {}, g = d.grupo || {}, c = d.contacto || {}, h = d.habitaciones || {}, gd = r.grupoDatos || {};
    var cambios = [];
    function fila(et, nuevo, actual, nombre, faltaOcre) {
      var limpio = String(nuevo == null ? '' : nuevo).trim();
      var cambia = actual != null && limpio !== String(actual || '').trim() && limpio !== '';
      if (cambia) cambios.push(nombre || et.toLowerCase());
      var valorHtml = limpio ? esc(nuevo) : (faltaOcre ? '<span class="falta-ocre">Falta</span>' : '—');
      return '<div class="dato"><span>' + et + '</span><span>' + valorHtml + (cambia ? '<br><small class="sub cambio">En la reserva pone ' + (esc(actual) || '—') + ' · se cambiará al aplicar</small>' : '') + '</span></div>';
    }
    var pers = (p.adultos || 0) + (p.ninos || 0) + (p.bebes || 0);
    var porSv = {}; (d.servicios || []).forEach(function (x) { (porSv[x.fecha] = porSv[x.fecha] || []).push(x.servicio + ' ' + x.total); });
    var salas = {}; (d.salas || []).forEach(function (x) { (salas[x.fecha] = salas[x.fecha] || []).push(x.sala); });
    var dias = Object.keys(porSv).concat(Object.keys(salas)).filter(function (x, i, a) { return a.indexOf(x) === i; }).sort();
    var gratis = cfg('edad.gratis_hasta') || 4, adulto = cfg('edad.adulto_desde') || 9;
    var hayEntForm = !!((g.entidad || '').trim() || (g.cif || '').trim() || (g.direccion || '').trim() || (g.cargo || '').trim());
    var elecForm = Array.isArray(h.eleccion) ? h.eleccion : [];
    var paxElec = elecForm.reduce(function (s, a) { return s + (a.personas || 0); }, 0);
    var txtElec = elecForm.length
      ? elecForm.map(function (a) { return a.habitacion + ' (' + a.personas + ')'; }).join(', ') + ' · ' + paxElec + (paxElec === 1 ? ' persona' : ' personas')
      : 'No eligieron habitaciones';
    var planoFormHtml = '', avisoNoLibresHtml = '';
    if (tipo(r) === 'Alojamiento' && elecForm.length) {
      var ocForm = ocupadasPorOtras(r), noLibForm = [];
      elecForm.forEach(function (a) {
        var hHab = hab(a.habitacion);
        if (!hHab || hHab.estado !== 'Disponible' || ocForm[a.habitacion]) noLibForm.push(a.habitacion);
      });
      planoFormHtml = '<div class="fr-plano-wrap">' + plano(elecForm, r) + '</div>';
      if (noLibForm.length) {
        var listaHab = noLibForm.length === 1 ? String(noLibForm[0]) : noLibForm.slice(0, -1).join(', ') + ' y ' + noLibForm[noLibForm.length - 1];
        avisoNoLibresHtml = '<div class="aviso-ocre">' + esc(noLibForm.length === 1 ? 'La hab. ' + listaHab + ' ya no está libre' : 'Las hab. ' + listaHab + ' ya no están libres') + '</div>';
      }
    }
    vista.innerHTML = botonVolver() +
      '<div class="tarjeta"><h2>' + esc(r.grupo) + '</h2><p class="sub" style="margin:-6px 0 0">Recibido el ' + marcaCorta(f.enviadoEl) + ' · estado: <b>' + esc(f.estado) + '</b></p>%%RESUMEN%%' +
      (obsGrupo(r) ? '<div class="aviso-ocre" style="margin-bottom:0"><b>' + (obsGrupo(r).horario ? 'Necesitan un horario especial de comidas' : 'Observaciones del grupo') + '</b><br>' + esc(obsGrupo(r).txt) + (obsGrupo(r).horario ? '<br><small>Acordadlo con el grupo. Al aplicar el formulario, revisad el aviso que verá la cocina: la app no cambia los horarios.</small>' : '') + '</div>' : '') + '</div>' +
      (d.horas ? '<div class="tarjeta"><h2>Llegada y salida</h2>' +  // 2.7.0
        fila('Llegada (' + legible(r.entrada) + ')', d.horas.entrada, r.horaEntrada + (r.horaConfirmada === 'No' ? ' (por confirmar)' : ''), 'hora de llegada') +
        fila('Salida (' + legible(r.salida) + ')', d.horas.salida, r.horaSalida + (r.horaConfirmada === 'No' ? ' (por confirmar)' : ''), 'hora de salida') + '</div>' : '') +
      '<div class="tarjeta"><h2>Personas</h2>' +
      fila('Adultos (desde ' + adulto + ')', p.adultos) + (p.ninos ? fila('Niños de ' + (+gratis + 1) + ' a ' + (adulto - 1), p.ninos) : '') + (p.bebes ? fila('Niños de 0 a ' + gratis, p.bebes) : '') +  // 2.6.11
      fila('Total en la reserva', pers, r.personas, 'personas') + '</div>' +
      '<div class="tarjeta"><h2>Contacto y datos para documentos</h2>' +
      fila('Responsable', c.responsable != null ? c.responsable : '', r.responsable, 'responsable', true) +
      fila('Teléfono', c.telefono, r.telefono, 'teléfono', true) + fila('Correo', c.email, r.email, 'correo', true) +
      (esAceptada(r) && !hayEntForm && !g.representante && !g.dni ? '<p class="sub" style="margin:8px 0 0;font-size:13px">Representante, DNI y entidad: los de las condiciones firmadas.</p></div>' :  // 2.22.0
      fila('Representante', g.representante, gd.representante || '', null, true) + (r.archivado ? '<div class="dato"><span>DNI</span><span>Archivado</span></div>' : fila('DNI', g.dni, gd.dni || '', 'DNI', true)) +
      '<details class="sv-entidad fr-entidad"' + (hayEntForm ? ' open' : '') + '>' +
        '<summary><span>Datos de la entidad' + (hayEntForm ? '' : ' <span class="falta-ocre">Sin rellenar</span>') + '</span><span class="sv-ent-flecha" aria-hidden="true">›</span></summary>' +
        '<div class="sv-entidad-cuerpo">' +
          fila('Entidad', g.entidad, gd.entidad || '') + fila('CIF', g.cif, gd.cif || '', 'CIF') +
          fila('Dirección', g.direccion, gd.direccion || '') + fila('Cargo', g.cargo, gd.cargo || '') +
        '</div>' +
      '</details></div>') +
      '<div class="tarjeta"><h2>Servicios y salas</h2><p class="sub" style="margin:-4px 0 8px;font-size:13px">Total de personas en cada servicio' + (p.ninos || p.bebes ? ' (incluidos los de 0 a ' + gratis + '). Al aplicar se reparte: primero los de 0 a ' + gratis + ', luego los niños y el resto, adultos.' : '.') + '</p>' + (dias.length ? dias.map(function (t) {
        return '<div class="dato"><span>' + esc(diaCorto(t)) + '</span><span>' + esc((porSv[t] || []).join(' · ')) + (salas[t] ? '<br><small class="sub">' + esc(salas[t].join(', ')) + '</small>' : '') + '</span></div>';
      }).join('') : '<p class="sub">Sin servicios.</p>') +
      (r.servicios && r.servicios.length ? '<p class="sub" style="margin:8px 0 0;font-size:13px">Al aplicar se sustituyen los servicios que tiene ahora la reserva.</p>' : '') + '</div>' +
      (tipo(r) === 'Alojamiento' ? '<div class="tarjeta' + (elecForm.length ? ' fr-hab-card' : '') + '"><h2>Habitaciones</h2>' +
        planoFormHtml + avisoNoLibresHtml +
        '<div class="dato"><span>Habitaciones que proponen</span><span>' + esc(txtElec) + '</span></div>' +
        '</div>' : '') +
      '<div class="tarjeta"><h2>Alergias</h2>' + (r.archivado ? '<p class="sub">Archivadas el ' + esc(legible(r.archivado.slice(0, 10))) + '.</p>' : (d.alergias || []).length ? d.alergias.map(function (a) {
        return '<div class="dato"><span>' + esc(nomAlergia(a.persona)) + '</span><span>' + esc(a.alergenos.concat(a.otras ? [a.otras] : []).join(', ')) + '</span></div>';
      }).join('') : '<p class="sub">Ninguna.</p>') + '</div>' +
      '<div class="tarjeta"><h2>Protección de datos</h2>' +
      // 2.1.0: el formulario solo informa; las casillas (imágenes, comunicaciones) se marcan al aceptar las condiciones
      (d.consentimientos && d.consentimientos.informado
        ? '<div class="dato"><span>Información</span><span>Recibida</span></div><p class="sub" style="margin:6px 0 0;font-size:13px">Imágenes y comunicaciones: se eligen al aceptar las condiciones.</p>'
        : '<div class="dato"><span>Tratamiento de datos</span><span>' + (d.consentimientos && d.consentimientos.datos ? 'Sí' : 'No') + '</span></div>' +
          '<div class="dato"><span>Imágenes</span><span>' + (d.consentimientos && d.consentimientos.imagenes ? 'Sí' : 'No') + '</span></div>' +
          '<div class="dato"><span>Actúa en nombre del grupo</span><span>' + (d.consentimientos && d.consentimientos.autorizacion ? 'Sí' : 'No') + '</span></div>') +
      (d.consentimientos && d.consentimientos.textos ? '<details class="txt-acep"><summary>Ver los textos que se le mostraron</summary>' +
        ['basico', 'datos', 'imagenes', 'autorizacion'].map(function (k) { var t = d.consentimientos.textos[k]; return t ? '<p>' + esc(t).replace(/\n/g, '<br>') + '</p>' : ''; }).join('') + '</details>' : '') + '</div>' +
      '<div class="form-espacio"></div><div class="pie-form"><div class="total">' + (f.estado === 'Aplicado' ? 'Ya aplicado' : 'Pendiente de aplicar') + '</div>' +
      '<button class="btn" id="frAplicar">' + (f.estado === 'Aplicado' ? 'Aplicar de nuevo' : 'Aplicar a la reserva') + '</button></div>';
    vista.innerHTML = vista.innerHTML.replace('%%RESUMEN%%', cambios.length ?
      '<p class="cambios-res">Al aplicar cambiarán ' + cambios.length + ' dato' + (cambios.length === 1 ? '' : 's') + ': ' + esc(cambios.join(', ')) + '.</p>' :
      '<p class="sub" style="margin:8px 0 0;font-size:13px">Los datos de contacto y personas coinciden con la reserva.</p>');
    enlazarVolver(null, dest, true);
    $('#frAplicar').onclick = function () {
      if (S.sinConexion) return toast('Sin conexión.', true);
      var tieneElec = tipo(r) === 'Alojamiento' && elecForm.length > 0;
      // 2.7.0: con las horas del grupo, ¿coincide con otra reserva?
      var solH = d.horas ? activas().filter(function (x) {
        return x.id !== r.id && momento(r.entrada, d.horas.entrada) < momento(x.salida, x.horaSalida) && momento(r.salida, d.horas.salida) > momento(x.entrada, x.horaEntrada);
      }) : [];
      var avisoSol = solH.length ? '<b>Atención:</b> con las horas del grupo (' + esc(d.horas.entrada) + ' → ' + esc(d.horas.salida) + ') coincide con ' +
        solH.map(function (x) { return '«' + esc(x.grupo) + '» (' + legible(x.entrada) + ' ' + esc(x.horaEntrada) + ' → ' + legible(x.salida) + ' ' + esc(x.horaSalida) + ')'; }).join(', ') + '. Revísalo antes de aplicar.<br><br>' : '';
      // 2.21.0: si el importe previsto cambia, se dice en esta misma ventana (sin documento ni envío)
      var bebesF = p.bebes || 0, ninosF = p.ninos || 0, antesImp = calcularHoja(r).total, despuesImp = calcularHoja(Object.assign({}, r, {
        personas: pers || r.personas, servicios: (d.servicios || []).map(function (x) {
          var b = Math.min(bebesF, x.total), n = Math.min(ninosF, x.total - b);
          return { fecha: x.fecha, servicio: x.servicio, adultos: x.total - b - n, ninos: n, bebes: b };
        }).concat((d.salas || []).map(function (x) { return { fecha: x.fecha, servicio: x.sala, adultos: 1, ninos: 0, bebes: 0 }; })) })).total;
      var avisoImp = antesImp > 0 && Math.abs(antesImp - despuesImp) >= 0.005 ? '<div class="aviso-suave" id="frImporte" style="margin:0 0 10px">El importe previsto pasa de <b>' + euros(antesImp) + '</b> a <b>' + euros(despuesImp) + '</b>. Conviene comentárselo al grupo.</div>' : '';
      // 2.41.0: el aviso para la cocina lo revisa y acepta el gestor aquí mismo (nunca llega sin revisar)
      var og = obsGrupo(r), conAviso = !!(og && og.horario) || !!r.avisoCocina, tCoc = (r.avisoCocina || (og && og.horario ? og.txt : '')).slice(0, 300);
      var cajaCocina = conAviso ? '<div class="aviso-ocre" style="margin:0 0 12px"><b>Horario especial de comidas: aviso para la cocina</b>' +
        (r.avisoCocina && og && og.txt && og.txt !== r.avisoCocina ? '<br><small>El grupo ha escrito: ' + esc(og.txt) + '</small>' : '') +
        '<textarea class="entrada" id="frCocina" rows="3" maxlength="300" style="margin-top:8px" aria-label="Aviso para la cocina">' + esc(tCoc) + '</textarea><small>Deja solo los días y las horas acordados, sin nombres ni otros datos. Vacío: la cocina no recibe ningún aviso.</small></div>' : '';
      confirmar(cajaCocina + avisoImp + avisoSol + 'Se pasarán a la reserva ' + (d.horas ? 'las horas de llegada y salida, ' : '') + 'el teléfono, el correo, el número de personas, los datos para documentos, los servicios por día, las salas y las alergias. Después podrás corregir lo que quieras.' +
        (tieneElec ? ' Las habitaciones que eligió el grupo se guardarán como reparto (sustituyen al que hubiera).' : ''), 'Aplicar').then(function (ok) {
        if (!ok) return;
        var avC = conAviso && $('#frCocina') ? $('#frCocina').value.trim() : undefined;  // 2.41.0
        cargando(true);
        usarDB(function () { return DB.aplicarFormulario(r.id, avC); }).then(function (res) {
          var rep = res && res.reparto;
          if (rep && rep.faltan > 0) {
            var nl = rep.noLibres || [];
            var txtF = rep.faltan === 1 ? 'Falta 1 persona por colocar' : 'Faltan ' + rep.faltan + ' personas por colocar';
            var txtH = nl.length > 1 ? 'las hab. ' + nl.join(', ') + ' ya no estaban libres' : 'la hab. ' + (nl[0] || '') + ' ya no estaba libre';
            toast('Formulario aplicado. ' + txtF + ': ' + txtH + '. Revise el reparto.', false, 'ocre');
          } else if (rep) {
            toast('Formulario aplicado. Reparto guardado: ' + rep.habitaciones + ' hab. · ' + rep.personas + ' pers.');
          } else {
            toast('Formulario aplicado a la reserva');
          }
          // 2.22.0: si queda alguien sin habitación, se abre el reparto; al guardarlo se vuelve a Gestionar
          var x = reserva(r.id) || r, noche = (x.servicios || []).reduce(function (m, s) { return s.servicio === 'Noche' ? Math.max(m, (s.adultos || 0) + (s.ninos || 0)) : m; }, 0);  // los de 0 a 4 no ocupan cama
          var sinCama = tipo(x) === 'Alojamiento' ? noche - pernoctan(x) : 0;
          if (sinCama > 0 && !(rep && rep.faltan > 0)) toast('Formulario aplicado. ' + (sinCama === 1 ? 'Falta 1 persona' : 'Faltan ' + sinCama + ' personas') + ' por colocar.', false, 'ocre');
          reemplazar(sinCama > 0 ? 'reparto/' + encodeURIComponent(r.id) + '?desde=gestionar&ap=habitaciones' : dest);
        }).catch(function (e) { toast(e.message, true); }).then(function () { cargando(false); });
      });
    };
  }

  // ---------------- 1.8.0 · Reparto de habitaciones ----------------
  function esLiteras(h) { return /litera/i.test(h.camas || '') || /cu[aá]druple|qu[ií]ntuple/i.test(h.tipo || ''); }
  /** Habitaciones ocupadas por otras reservas en las fechas de r: { nº: grupo } */
  function ocupadasPorOtras(r) {
    var oc = {};
    activas().forEach(function (x) {
      if (x.id === r.id) return;
      if (momento(r.entrada, r.horaEntrada) < momento(x.salida, x.horaSalida) && momento(r.salida, r.horaSalida) > momento(x.entrada, x.horaEntrada))
        (x.asignaciones || []).forEach(function (a) { oc[a.habitacion] = x.grupo; });
    });
    return oc;
  }
  /** Fecha del formulario en que se basa el reparto guardado ('' si no se basa en ninguno). */
  function repartoSegun(r) { return (r.asignaciones || []).reduce(function (m, a) { return a.segun && a.segun > m ? a.segun : m; }, ''); }
  /** 2.6.4: comprueba si el reparto guardado procede del formulario del grupo o si quedaron habitaciones no libres por resolver. */
  function estadoRepartoGrupo(r) {
    var f = r.formulario, asig = r.asignaciones || [], n = asig.length;
    var ult = ultimaNota(r, ['Reparto: habitaciones no libres', 'Reparto de habitaciones']);
    var noLibresNota = (ult && ult.accion === 'Reparto: habitaciones no libres') ? ult : null;
    var faltan = 0;
    if (noLibresNota) {
      var m = (noLibresNota.detalle || '').match(/faltan (\d+) personas/i);
      faltan = m ? +m[1] : 0;
    }
    var delGrupo = n > 0 && !!(f && f.enviadoEl) && asig.every(function (a) { return a.segun === f.enviadoEl && !a.manual; });
    return { delGrupo: delGrupo, noLibresNota: noLibresNota, faltan: faltan };
  }
  function avisoReparto(r) {
    var f = r.formulario, hay = (r.asignaciones || []).length;
    var elec = !!(f && f.datos && f.datos.habitaciones && Array.isArray(f.datos.habitaciones.eleccion) && f.datos.habitaciones.eleccion.length);
    if (!f || !f.datos || !elec || r.estado === 'Cancelada') return '';
    var seg = repartoSegun(r);
    if (!hay && f.estado !== 'Aplicado') return '<div class="aviso-suave">El grupo eligió sus habitaciones. Pulse «Reparto de habitaciones» para revisarlas y guardarlas.</div>';
    if (seg && f.enviadoEl > seg) return '<div class="aviso-suave">El grupo volvió a enviar su formulario el ' + marcaCorta(f.enviadoEl) + '. Revise el reparto («Cargar la propuesta del grupo»).</div>';
    return '';
  }

  /**
   * Propone un reparto por número de personas buscando habitaciones seguidas (números consecutivos)
   * para que el grupo quede junto. «fijas» son las cambiadas a mano: no se tocan.
   */
  function proponerReparto(r, pide, fijas) {
    var oc = ocupadasPorOtras(r), usadas = {};
    fijas.forEach(function (a) { usadas[a.habitacion] = true; });
    var libres = habitaciones().filter(function (h) { return h.estado === 'Disponible' && !oc[h.numero] && !usadas[h.numero]; })
      .sort(function (a, b) { return a.numero - b.numero; });
    // Lo que falta por repartir (se descuenta lo que ya está fijado a mano)
    var falta = {};
    Object.keys(pide).forEach(function (u) { falta[u] = pide[u]; });
    fijas.forEach(function (a) {
      var rest = a.personas || 0;
      if (a.uso && falta[a.uso] != null) {
        var q = Math.min(falta[a.uso], rest);
        falta[a.uso] -= q; rest -= q;
      }
      ['Compartida', 'Matrimonio', 'Jóvenes', 'Individual'].forEach(function (u) {
        if (rest > 0 && falta[u] > 0) { var d2 = Math.min(falta[u], rest); falta[u] -= d2; rest -= d2; }
      });
    });
    var out = [];
    // Jóvenes: primero las habitaciones de literas
    var jov = falta['Jóvenes'] || 0;
    libres.filter(esLiteras).sort(function (a, b) { return a.capacidad - b.capacidad || a.numero - b.numero; }).forEach(function (h) {
      if (jov <= 0) return;
      var p = Math.min(h.capacidad, jov); out.push({ habitacion: h.numero, personas: p, uso: 'Jóvenes', manual: false }); jov -= p; usadas[h.numero] = true;
    });
    // Unidades para el resto de habitaciones
    var uds = [];
    for (var i = 0; i < Math.floor((falta.Matrimonio || 0) / 2); i++) uds.push({ p: 2, uso: 'Matrimonio', orden: 0 });
    var comp = falta.Compartida || 0;
    for (i = 0; i < Math.floor(comp / 2); i++) uds.push({ p: 2, uso: 'Compartida', orden: 1 });
    for (i = 0; i < Math.floor(jov / 2); i++) uds.push({ p: 2, uso: 'Jóvenes', orden: 2 });
    for (i = 0; i < (falta.Individual || 0); i++) uds.push({ p: 1, uso: 'Individual', orden: 3 });
    if (comp % 2) uds.push({ p: 1, uso: 'Compartida', orden: 4 });
    if (jov % 2) uds.push({ p: 1, uso: 'Jóvenes', orden: 5 });
    var pool = libres.filter(function (h) { return !usadas[h.numero] && !esLiteras(h); });
    pool = pool.concat(libres.filter(function (h) { return !usadas[h.numero] && esLiteras(h); })); // literas libres, al final
    pool.sort(function (a, b) { return a.numero - b.numero; });
    var k = Math.min(uds.length, pool.length), mejor = null;
    // Ventana de k habitaciones seguidas con menos distancia entre la primera y la última (y en la misma fila si se puede)
    for (var s = 0; s + k <= pool.length && k; s++) {
      var v = pool.slice(s, s + k);
      var filas = {}; v.forEach(function (h) { filas[/superior/i.test(h.ubicacion) ? 'S' : 'I'] = 1; });
      var lit = v.filter(esLiteras).length;
      var nota = (v[k - 1].numero - v[0].numero) * 10 + (Object.keys(filas).length - 1) * 5 + lit * 3 +
        v.reduce(function (t, h) { return t + h.capacidad; }, 0) * 0.1;
      if (!mejor || nota < mejor.nota) mejor = { nota: nota, v: v };
    }
    if (mejor) {
      var hs = mejor.v.slice().sort(function (a, b) { return a.capacidad - b.capacidad || a.numero - b.numero; });
      uds.sort(function (a, b) { return a.orden - b.orden; }).slice(0, k).forEach(function (u, j) {
        out.push({ habitacion: hs[j].numero, personas: u.p, uso: u.uso, manual: false });
      });
    }
    var puestas = out.reduce(function (t, a) { return t + a.personas; }, 0);
    var pedidas = Object.keys(falta).reduce(function (t, u) { return t + falta[u]; }, 0);
    return { lista: out, faltan: Math.max(0, pedidas - puestas) };
  }

  function datosReserva(r) {
    return { id: r.id, tipo: tipo(r), grupo: r.grupo, responsable: r.responsable || '', telefono: r.telefono || '', email: r.email || '',
      entrada: r.entrada, horaEntrada: r.horaEntrada, salida: r.salida, horaSalida: r.horaSalida, estado: r.estado,
      observaciones: r.observaciones || '', personas: r.personas || '', pagaFianza: r.pagaFianza === 'No' ? 'No' : 'Sí' };
  }

  function pintarReparto(id) {
    var r = reserva(id);
    var dest = destinoTrabajo(id, 'habitaciones');
    if (!r || tipo(r) !== 'Alojamiento') { vista.innerHTML = botonVolver() + '<div class="vacio">Esta reserva no tiene alojamiento.</div>'; enlazarVolver(null, dest, true); return; }
    var f = r.formulario, erg = estadoRepartoGrupo(r);
    var elecGrupo = (f && f.datos && f.datos.habitaciones && Array.isArray(f.datos.habitaciones.eleccion) && f.datos.habitaciones.eleccion.length) ? f.datos.habitaciones.eleccion : null;
    var lista = (r.asignaciones || []).map(function (a) { return { habitacion: a.habitacion, personas: a.personas, uso: '', manual: !!a.manual, segun: a.segun || '' }; });
    var segun = repartoSegun(r), cambiado = false, aviso = '', habSel = null;
    S.hayCambios = function () { return cambiado; };
    function personasCamaReserva() {
      var be = (r.servicios || []).reduce(function (m, x) { return Math.max(m, x.bebes || 0); }, 0);
      if (!be && f && f.datos && f.datos.personas) be = f.datos.personas.bebes || 0;
      return Math.max(0, (Number(r.personas) || 0) - be);
    }
    function base() {
      return { Matrimonio: 0, Compartida: personasCamaReserva(), Individual: 0, 'Jóvenes': 0 };
    }
    function cargarPropuesta() {
      var oc = ocupadasPorOtras(r), noDisp = [], nueva = [];
      (elecGrupo || []).forEach(function (a) {
        var h = hab(a.habitacion);
        if (!h || h.estado !== 'Disponible' || oc[a.habitacion]) { noDisp.push(a.habitacion); return; }
        var p = Math.max(1, Math.min(h.capacidad, Number(a.personas) || 1));
        nueva.push({ habitacion: a.habitacion, personas: p, uso: '', manual: false, segun: f && f.enviadoEl ? f.enviadoEl : '' });
      });
      segun = f && f.enviadoEl ? f.enviadoEl : '';
      lista = nueva;
      cambiado = true;
      var msgNo = noDisp.length === 1
        ? '<div class="aviso-suave" style="border-color:#B42318">La habitación ' + noDisp[0] + ' que pidió el grupo ya no está disponible.</div>'
        : noDisp.length > 1
          ? '<div class="aviso-suave" style="border-color:#B42318">Las habitaciones ' + noDisp.join(', ') + ' que pidió el grupo ya no están disponibles.</div>'
          : '';
      aviso = msgNo + '<div class="aviso-ok">Este es el reparto que propone el grupo' + (f && f.enviadoEl ? ' (' + marcaCorta(f.enviadoEl) + ')' : '') + '. Puede cambiarlo y pulsar «Guardar reparto».</div>';
    }
    function proponer() {
      var fijas = lista.filter(function (a) { return a.manual && a.personas > 0; });
      var p = proponerReparto(r, base(), fijas);
      segun = f && f.enviadoEl ? f.enviadoEl : '';
      lista = fijas.concat(p.lista);
      cambiado = true;
      aviso = p.faltan ? '<div class="aviso-suave" style="border-color:#B42318">No hay sitio para todos: faltan <b>' + p.faltan + '</b> personas por colocar en esas fechas. Revise otras reservas o añada habitaciones a mano.</div>' :
        '<div class="aviso-ok">La app ha propuesto este reparto con las personas de la reserva. Puede cambiarlo y pulsar «Guardar reparto».</div>';
    }
    if (!lista.length) {
      if (elecGrupo && (!f || f.estado !== 'Aplicado')) cargarPropuesta();
      else if (erg.noLibresNota) aviso = '<div class="aviso-ocre">' + esc(erg.noLibresNota.detalle) + '. Elija otra habitación libre y pulse «Guardar reparto».</div>';
      else proponer();
    } else if (f && f.enviadoEl && segun && f.enviadoEl > segun) {
      aviso = '<div class="aviso-suave">El grupo volvió a enviar su formulario el ' + marcaCorta(f.enviadoEl) + '. Pulse ' + (elecGrupo ? '«Cargar la propuesta del grupo»' : '«Volver a proponer» para rehacer el reparto (lo cambiado a mano se mantiene)') + '.</div>';
    } else if (erg.noLibresNota) {
      aviso = '<div class="aviso-ocre">' + esc(erg.noLibresNota.detalle) + '. Elija otra habitación libre y pulse «Guardar reparto».</div>';
    }

    function itemDe(num) {
      for (var i = 0; i < lista.length; i++) if (lista[i].habitacion === num && lista[i].personas > 0) return lista[i];
      return null;
    }
    function resumen() {
      var tp = personasCamaReserva(), ta = 0, th = 0;
      lista.forEach(function (a) { if (a.personas > 0) { ta += a.personas; th++; } });
      var cuadra = ta === tp;
      return '<div class="tarjeta rep-res"><div class="rep-res-linea' + (cuadra ? '' : ' mal') + '">' +
        '<span><b>Personas:</b> ' + tp + '</span> · <span><b>Asignadas:</b> <span class="' + (cuadra ? 'ok' : 'mal') + '">' + (cuadra ? '✓ ' : '') + ta + ' en ' + th + ' hab.</span></span>' +
        '</div></div>';
    }
    function htmlPlanoReparto(oc) {
      function celda(x) {
        if (typeof x === 'string') {
          var et = x === 'ESCALERAS' ? 'ESCAL.' : 'ESC.';
          return '<div class="hab esc"' + (x === 'ESCALERAS' ? ' style="grid-column:span 2"' : '') + ' title="' + esc(x) + '">' + et + '</div>';
        }
        var h = hab(x); if (!h) return '<div class="hab"></div>';
        var noDisp = h.estado !== 'Disponible' || !!oc[x];
        if (noDisp) {
          return '<button type="button" class="hab cerrada no-disp" disabled aria-label="Habitación ' + x + ' no disponible"><b>' + x + '</b><span>—</span><span class="hab-x" aria-hidden="true">✕</span></button>';
        }
        var it = itemDe(x), p = it ? it.personas : 0;
        var cls = 'hab' + (p >= h.capacidad ? ' llena' : p > 0 ? ' usada' : ' vacia') + (habSel === x ? ' sel' : '');
        return '<button type="button" class="' + cls + '" data-rhab="' + x + '" aria-label="Habitación ' + x + ', ' + p + ' de ' + h.capacidad + ' plazas"><b>' + x + '</b><span>' + p + '/' + h.capacidad + '</span></button>';
      }
      var panel = '<p class="sub" style="margin:10px 0 0;font-size:0.8125rem">Toque una habitación del plano para elegir las personas.</p>';
      var hs = habSel ? hab(habSel) : null;
      if (hs && hs.estado === 'Disponible' && !oc[hs.numero]) {
        var it = itemDe(hs.numero), pAct = it ? it.personas : 0, bPers = [];
        for (var i = 0; i <= hs.capacidad; i++) {
          bPers.push('<button type="button" class="rep-num' + (pAct === i ? ' on' : '') + '" data-rpax="' + i + '">' + i + '</button>');
        }
        panel = '<div class="rep-panel">' +
          '<div class="rep-panel-tit"><b>Hab. ' + hs.numero + '</b> · ' + esc(hs.tipo) + ' · ' + hs.capacidad + (hs.capacidad === 1 ? ' plaza' : ' plazas') +
            (it && it.manual ? ' <span class="tag-man">cambiada a mano</span>' : '') + '</div>' +
          '<div class="rep-panel-blq"><span class="rep-panel-lbl">Personas</span><div class="rep-panel-btns">' + bPers.join('') + '</div></div>' +
          '</div>';
      }
      var asigOrd = lista.filter(function (a) { return a.personas > 0; }).slice().sort(function (a, b) { return a.habitacion - b.habitacion; });
      var lineaAsig = '<div class="rep-asig-linea"><b>Asignadas:</b> ' +
        (asigOrd.length ? asigOrd.map(function (a) { return a.habitacion + ' (' + a.personas + ')'; }).join(' · ') : 'ninguna') + '</div>';
      return '<div class="plano plano-edit"><div class="plano-fila">' + PLANO_SUP.map(celda).join('') + '</div>' +
        '<div class="pasillo">PASILLO</div><div class="plano-fila">' + PLANO_INF.map(celda).join('') + '</div></div>' +
        '<div class="leyenda"><span><i style="background:var(--ok-suave);border:1.5px solid var(--ok)"></i>Completa</span><span><i style="background:var(--pri-suave);border:1.5px solid var(--pri-2)"></i>Parcial</span><span><i class="ley-nodisp">✕</i>No disponible</span></div>' +
        panel + lineaAsig;
    }
    function fijarPersonas(num, p) {
      var h = hab(num); if (!h) return;
      p = Math.max(0, Math.min(h.capacidad, p));
      if (p <= 0) {
        lista = lista.filter(function (a) { return a.habitacion !== num; });
      } else {
        var it = itemDe(num);
        if (!it) { it = { habitacion: num, personas: p, uso: '', manual: true, segun: '' }; lista.push(it); }
        else { it.personas = p; it.uso = ''; it.manual = true; }
      }
      cambiado = true;
    }
    function pinta() {
      lista = lista.filter(function (a) { return a.personas > 0; });
      lista.sort(function (a, b) { return a.habitacion - b.habitacion; });
      var ocAct = ocupadasPorOtras(r);
      var tot = lista.reduce(function (t, a) { return t + a.personas; }, 0);
      vista.innerHTML = botonVolver() +
        '<div class="tarjeta"><h2>' + esc(r.grupo) + '</h2><p class="sub" style="margin:-6px 0 0">' + esc(legible(r.entrada)) + ' → ' + esc(legible(r.salida)) + ' · ' + noches(r) + ' noches</p></div>' +
        aviso + resumen() +
        '<div class="tarjeta rep-plano-card" id="rZonaPlano"><h2>Habitaciones</h2>' + htmlPlanoReparto(ocAct) +
        '<div class="fila-btns" style="margin-top:12px">' +
        (elecGrupo ? '<button type="button" class="btn sec" id="rPropGrupo">Cargar la propuesta del grupo</button>' : '') +
        '<button type="button" class="btn sec" id="rProponer">Volver a proponer</button></div>' +
        '<p class="sub" style="margin:10px 0 0;font-size:0.8125rem">Lo que cambie a mano queda marcado y no se toca al volver a proponer.</p></div>' +
        '<div class="form-espacio"></div><div class="pie-form"><div class="total"><b>' + tot + '</b> pernoctan · ' + lista.length + ' hab.</div>' +
        '<button class="btn" id="rGuardar">Guardar reparto</button></div>';
      enlazarVolver(null, dest, true);
      $('#rZonaPlano').onclick = function (e) {
        var bh = e.target.closest('[data-rhab]');
        if (bh) { habSel = +bh.dataset.rhab; pinta(); return; }
        var bp = e.target.closest('[data-rpax]');
        if (bp && habSel) { fijarPersonas(habSel, +bp.dataset.rpax); pinta(); return; }
      };
      if ($('#rPropGrupo')) $('#rPropGrupo').onclick = function () {
        var pedir = lista.length
          ? confirmar('Se sustituirá el reparto actual por las habitaciones que propuso el grupo en su formulario.', 'Cargar propuesta')
          : Promise.resolve(true);
        pedir.then(function (ok) { if (ok) { cargarPropuesta(); pinta(); } });
      };
      $('#rProponer').onclick = function () {
        var hay = lista.some(function (a) { return a.manual; });
        confirmar('Se rehará el reparto.' + (hay ? ' Las habitaciones cambiadas a mano se mantienen.' : ''), 'Volver a proponer')
          .then(function (ok) { if (ok) { proponer(); pinta(); } });
      };
      $('#rGuardar').onclick = function () {
        if (S.sinConexion) return toast('Sin conexión.', true);
        var asign = lista.filter(function (a) { return a.personas > 0; }).map(function (a) { return { habitacion: a.habitacion, personas: a.personas, uso: '', manual: a.manual, segun: segun }; });
        cargando(true);
        usarDB(function () { return DB.guardarReserva(datosReserva(r), asign, 'reparto'); })
          .then(function () { S.hayCambios = null; toast('Reparto guardado'); reemplazar(dest); })
          .catch(function (e) { toast(e.message, true); }).then(function () { cargando(false); });
      };
    }
    pinta();
  }

  // ---------------- 1.8.0 · Hoja de habitaciones (uso interno) ----------------
  function consumosHab(p, n) {
    var cam = Math.max(1, cfgNum('consumo.cambio_cama') || 7), toa = Math.max(1, cfgNum('consumo.cambio_toallas') || 3);
    var juegosCama = n > 0 ? 1 + Math.floor((n - 1) / cam) : 1, juegosToalla = n > 0 ? 1 + Math.floor((n - 1) / toa) : 1;
    return {
      cama: p * (cfgNum('consumo.persona.cama') || 0) * juegosCama,
      tg: p * (cfgNum('consumo.persona.toalla_grande') || 0) * juegosToalla,
      tp: p * (cfgNum('consumo.persona.toalla_pequena') || 0) * juegosToalla,
      rollos: cfgNum('consumo.hab.rollos') || 0,
      gel: cfgNum('consumo.hab.gel') || 0
    };
  }
  function calcularHojaHab(r) {
    var n = noches(r), lista = (r.asignaciones || []).slice().sort(function (a, b) { return a.habitacion - b.habitacion; });
    var T = { p: 0, cama: 0, tg: 0, tp: 0, rollos: 0, gel: 0 };
    var items = lista.map(function (a) {
      var h = hab(a.habitacion) || {}, c = consumosHab(a.personas, n);
      T.p += a.personas; T.cama += c.cama; T.tg += c.tg; T.tp += c.tp; T.rollos += c.rollos; T.gel += c.gel;
      return { a: a, h: h, c: c };
    });
    return { noches: n, items: items, total: T };
  }
  function diaCortoLimp(t) {
    var d = aFecha(t);
    return d.toLocaleDateString('es-ES', { weekday: 'short' }).replace('.', '') + ' ' + d.getDate() + '/' + (d.getMonth() + 1);
  }
  function usoLimpieza(a, h) {
    if (esLiteras(h)) return 'literas';
    return a.personas === 1 ? '1 cama' : a.personas + ' camas';
  }
  function textoLimpieza(r) {
    var d = calcularHojaHab(r), T = d.total;
    var lineasHab = d.items.map(function (it) {
      return 'Hab. ' + it.a.habitacion + ' · ' + usoLimpieza(it.a, it.h) + ' · ' + it.a.personas + ' pers.';
    });
    var fh = (r.formulario && r.formulario.datos && r.formulario.datos.habitaciones) || {};
    var obs = fh.observaciones && String(fh.observaciones).trim() ? String(fh.observaciones).trim() : '';
    var prep = [
      'PREPARAR',
      'Juegos de cama: ' + T.cama,
      'Toallas: ' + T.tg + ' ' + (T.tg === 1 ? 'grande' : 'grandes') + ' + ' + T.tp + ' ' + (T.tp === 1 ? 'pequeña' : 'pequeñas'),
      'Papel higiénico: ' + T.rollos + ' ' + (T.rollos === 1 ? 'rollo' : 'rollos') + ' · Gel: ' + T.gel
    ];
    if (obs) prep.push('Necesidades especiales: ' + obs);
    return 'HABITACIONES · ' + (r.grupo || '') + '\n' +
      'Entrada ' + diaCortoLimp(r.entrada) + ' · ' + (r.horaEntrada || '12:00') + ' — Salida ' + diaCortoLimp(r.salida) + ' · ' + (r.horaSalida || '16:00') + '\n' +
      T.p + (T.p === 1 ? ' persona' : ' personas') + ' · ' + d.items.length + (d.items.length === 1 ? ' habitación' : ' habitaciones') + '\n\n' +
      lineasHab.join('\n') + '\n\n' +
      prep.join('\n');
  }
  function mensajeLimpieza(r) {
    modal('<div style="font-size:14px;color:#6F6560;margin-bottom:6px">Relación para limpieza · <b>' + esc(r.grupo || '') + '</b></div>' +
      '<label class="sub" for="msjLimpTxt" style="display:block;margin:6px 0 4px">Texto (puedes cambiarlo antes de enviar)</label>' +
      '<textarea class="entrada" id="msjLimpTxt" style="min-height:260px;line-height:1.45;font-family:inherit">' + esc(textoLimpieza(r)) + '</textarea>' +
      '<div class="fila-btns" style="margin-top:10px"><button class="btn" data-r="wa" style="background:#2E7D4F;border-color:#2E7D4F">WhatsApp</button><button class="btn sec" data-r="copiar">Copiar</button></div>' +
      '<div class="fila-btns" style="margin-top:8px"><button class="btn borde" data-r="0">‹ Volver</button></div>',
      function (e, cerrar) {
        var b = e.target.closest('[data-r]'); if (!b) return;
        var txt = $('#msjLimpTxt').value;
        if (b.dataset.r === '0') { cerrar(); return; }
        if (b.dataset.r === 'wa') { window.open('https://wa.me/?text=' + encodeURIComponent(txt), '_blank', 'noopener'); return; }
        if (b.dataset.r === 'copiar') {
          var i = $('#msjLimpTxt');
          (navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(txt) : Promise.reject()).then(function () { toast('Relación copiada'); })
            .catch(function () { try { i.select(); document.execCommand('copy'); toast('Relación copiada'); } catch (x) { toast('Mantén pulsado el texto para copiarlo.', true); } });
        }
      });
  }
  function htmlHojaHab(r) {
    var d = calcularHojaHab(r), n = d.noches, T = d.total;
    var bebes = (r.servicios || []).reduce(function (m, x) { return Math.max(m, x.bebes || 0); }, 0);
    var cam = cfgNum('consumo.cambio_cama') || 7, toa = cfgNum('consumo.cambio_toallas') || 3, D = DOCS;
    // 2.21.0: plantilla única
    return D.marco({ titulo: 'Habitaciones', pie: 'Hoja de habitaciones · uso interno', casa: casaDoc(), estado: ['Uso interno · no se entrega al grupo', legible(hoyTxt()), 'Ref. ' + esc(r.id)],
      cuerpo: D.datos([['Grupo', esc(r.grupo)], ['Responsable', esc(r.responsable)], ['Teléfono', esc(r.telefono)], ['Entrada', esc(diaSemana(r.entrada)) + ' · ' + esc(hE(r))], ['Salida', esc(diaSemana(r.salida)) + ' · ' + esc(hS(r))],
        ['Pernoctan', T.p + (T.p === 1 ? ' persona' : ' personas')], ['Reparto', d.items.length + (d.items.length === 1 ? ' habitación' : ' habitaciones') + ' · ' + n + (n === 1 ? ' noche' : ' noches')], bebes && ['Niños de 0 a ' + (cfg('edad.gratis_hasta') || 4), bebes + ' (no ocupan cama; consultar si necesitan algo)']]) +
        D.h2('Plano') + planoDoc(r.asignaciones, r) + D.h2('Preparación por habitación') +
        D.tabla([['Hab.', 'l'], ['Tipo', 'l'], ['Pers.', ''], ['Juegos de cama', ''], ['Toallas grandes', ''], ['Toallas pequeñas', ''], ['Papel', ''], ['Gel', '']], d.items.length ? d.items.map(function (it) {
          return ['<b>' + it.a.habitacion + '</b>', esc(it.h.tipo || ''), it.a.personas, it.c.cama, it.c.tg, it.c.tp, it.c.rollos, it.c.gel];
        }) : [['—', 'Sin habitaciones asignadas', '', '', '', '', '', '']], ['Total', '', T.p, T.cama, T.tg, T.tp, T.rollos, T.gel]) +
        '<div class="nd-nota">Ropa de cama: un juego por persona' + (n > cam ? ', con cambio cada ' + cam + ' noches (incluido en la cuenta)' : '') +
        '. Toallas: ' + (n > toa ? 'cambio cada ' + toa + ' noches (incluido en la cuenta)' : 'un juego por persona') + '. Reglas en Administración › Consumos.</div>' });
  }
  /** 2.21.0: el plano, en los documentos. */
  function planoDoc(asig, r) {
    var map = {}, oc = ocupadasPorOtras(r); (asig || []).forEach(function (a) { map[a.habitacion] = a.personas; });
    return DOCS.plano([PLANO_SUP, PLANO_INF], function (x) { var h = hab(x); return map[x] ? { cls: 'si', txt: map[x] + ' pers.' } : { cls: 'no', txt: !h || h.estado !== 'Disponible' || oc[x] ? 'ocupada' : 'libre' }; });
  }
  function pintarHojaHab(id) {
    var r = reserva(id);
    var q = ruta().q || {};
    var dest = destinoTrabajo(id, 'habitaciones');
    if (!r) { vista.innerHTML = botonVolver() + '<div class="vacio">La reserva no existe.</div>'; enlazarVolver(null, dest, true); return; }
    vista.innerHTML = botonVolver() +
      '<div class="hoja-barra"><div class="fila-btns">' +
      '<button class="btn" id="hhPdf">Imprimir / PDF</button></div></div>' +
      '<div class="hoja-marco">' + htmlHojaHab(r) + '</div>';
    enlazarVolver(null, dest, true);
    $('#hhPdf').onclick = function () { sacarPdf(htmlHojaHab(r), 'Habitaciones · ' + r.grupo); };
  }

  // ---------------- 2.2.1 · Ficha imprimible de la reserva (uso interno) ----------------
  function textoFaltaPaso(r, p) {
    var fi = r.firma, f = r.formulario;
    if (p.id === 'confirmacion') return 'Confirmar la reserva';
    if (p.id === 'presupuesto') return p.espera ? 'Esperar la aceptación del presupuesto y las condiciones' : p.sig || 'Enviar el presupuesto';
    if (p.id === 'fianza') {
      if (fi && fi.comprobante) return 'Comprobar la fianza (comprobante recibido' + (fi.comprobanteEl ? ' el ' + legible(String(fi.comprobanteEl).slice(0, 10)) : '') + ')';
      if (p.txt.indexOf('más de 7 días') >= 0) return 'Recordar la fianza al grupo (más de 7 días desde la firma)';
      return 'Cobrar o comprobar la fianza';
    }
    if (p.t === 'Formulario') {
      if (f && f.estado === 'Recibido') return 'Aplicar el formulario recibido' + (f.enviadoEl ? ' el ' + legible(String(f.enviadoEl).slice(0, 10)) : '');
      if (p.espera) return 'Recibir y aplicar el formulario del grupo';
      return 'Enviar el formulario al grupo';
    }
    if (p.t === 'Habitaciones') return p.e === 'aviso' ? 'Revisar el reparto de habitaciones' : 'Hacer el reparto de habitaciones';
    if (p.id === 'liquidacion') return p.sig || 'Liquidación (desde el día de entrada)';
    if (p.id === 'cobro') return p.sig || 'Cobrar la liquidación';
    return p.sig || (p.t + ': ' + p.txt);
  }

  function htmlHojaFicha(r) {
    var bloq = tipo(r) === 'Bloqueo', canc = r.estado === 'Cancelada', aloj = tipo(r) === 'Alojamiento';
    var tipoLeg = bloq ? 'Bloqueo / descanso' : aloj ? 'Alojamiento' : 'Jornada (día / sala)';
    var pasos = (bloq || canc) ? [] : pasosReserva(r);
    var g = r.grupoDatos || {}, fi = r.firma, f = r.formulario, fDat = f && f.datos;
    var hoy = legible(hoyTxt());

    // 1. Cabecera
    var estCls = canc ? 'canc' : (r.estado === 'Provisional' && !bloq) ? 'prov' : 'conf';
    var estTxt = canc ? 'Cancelada' : bloq ? 'Bloqueo' : (r.estado || 'Confirmada');
    var cabHtml = DOCS.datos([['Grupo', esc(r.grupo)], ['Tipo', esc(tipoLeg) + (aloj ? ' · ' + noches(r) + ' noche' + (noches(r) === 1 ? '' : 's') : '')], ['Estado', '<span class="hf-est ' + estCls + '">' + esc(estTxt) + '</span>'],
      ['Entrada', esc(diaSemana(r.entrada)) + ' · ' + esc(hE(r))], ['Salida', esc(diaSemana(r.salida)) + ' · ' + esc(hS(r))]]);

    // 2. Recuadro «Falta para concluir (n)» o «Reserva completa» (no sale en bloqueos ni canceladas)
    var faltaBox = '';
    if (!bloq && !canc) {
      var pend = pasosPendientes(pasos);
      var incompletos = [];
      if (!String(r.responsable || '').trim()) incompletos.push('responsable');
      if (!String(r.telefono || '').trim()) incompletos.push('teléfono');
      if (!String(r.email || '').trim()) incompletos.push('correo');
      if (!pend.length && !incompletos.length) {
        faltaBox = '<div class="hf-box ok"><b>✓ Reserva completa</b></div>';
      } else {
        faltaBox = '<div class="hf-box falta"><div class="hf-box-tit">Falta para concluir (' + pend.length + ')</div>' +
          (pend.length ? '<ul class="hf-chk">' + pend.map(function (p) { return '<li>☐ ' + esc(textoFaltaPaso(r, p)) + '</li>'; }).join('') + '</ul>' : '') +
          (incompletos.length ? '<div class="hf-inc"><b>Datos incompletos:</b> falta ' + esc(incompletos.join(', ')) + '.</div>' : '') +
          '</div>';
      }
    }

    // 3. Dos columnas: Datos de la reserva | Presupuesto y fianza
    function valOblig(v) { var t = String(v == null ? '' : v).trim(); return t ? esc(t) : '<b class="hf-rojo">Falta</b>'; }
    function valOpc(v) { var t = String(v == null ? '' : v).trim(); return t ? esc(t) : '—'; }
    var adMax = 0, niMax = 0, beMax = 0;
    (r.servicios || []).forEach(function (x) {
      if (SALAS.indexOf(x.servicio) < 0) {
        adMax = Math.max(adMax, x.adultos || 0);
        niMax = Math.max(niMax, x.ninos || 0);
        beMax = Math.max(beMax, x.bebes || 0);
      }
    });
    if (!adMax && !niMax && !beMax && fDat && fDat.personas) {
      adMax = fDat.personas.adultos || 0;
      niMax = fDat.personas.ninos || 0;
      beMax = fDat.personas.bebes || 0;
    }
    var persTxt = (r.personas || 0) + ' personas';
    if (adMax || niMax || beMax) {
      var des = [adMax + ' adultos'];
      if (niMax) des.push(niMax + ' niños');
      if (beMax) des.push(beMax + ' de 0 a ' + (cfg('edad.gratis_hasta') || 4) + ' años');
      persTxt = (r.personas || (adMax + niMax + beMax)) + ' (' + des.join(' · ') + ')';
    }
    var colDatos = '<div class="hf-col"><h2 class="nd-h">Datos de la reserva</h2>' +
      (bloq ? '<div class="hf-kv"><span>Tipo</span><span>Bloqueo / descanso</span></div>' :
        '<div class="hf-kv"><span>Responsable</span><span>' + valOblig(r.responsable) + '</span></div>' +
        '<div class="hf-kv"><span>Teléfono</span><span>' + valOblig(r.telefono) + '</span></div>' +
        '<div class="hf-kv"><span>Correo</span><span>' + valOblig(r.email) + '</span></div>' +
        '<div class="hf-kv"><span>Entidad</span><span>' + valOpc(g.entidad || (fDat && fDat.grupo && fDat.grupo.entidad)) + '</span></div>' +
        '<div class="hf-kv"><span>CIF</span><span>' + valOpc(g.cif || (fDat && fDat.grupo && fDat.grupo.cif)) + '</span></div>' +
        '<div class="hf-kv"><span>Personas</span><span>' + esc(persTxt) + '</span></div>') +
      (r.observaciones ? '<div class="hf-kv"><span>Observaciones</span><span>' + esc(r.observaciones) + '</span></div>' : '') +
      (avisoCocina(r) ? '<div class="hf-kv"><span>Aviso para la cocina</span><span><b>Horario especial:</b> ' + esc(avisoCocina(r)) + '</span></div>' : '') +  // 2.41.0
      (obsGrupo(r) ? '<div class="hf-kv"><span>Observaciones del grupo</span><span>' + (obsGrupo(r).horario ? '<b>Horario especial de comidas.</b> ' : '') + esc(obsGrupo(r).txt) + '</span></div>' : '') +  // 2.40.0
      '</div>';

    // Columna 2: Presupuesto y señal
    var papel = marcaDoc(r, 'Contrato firmado en papel', 'Contrato: marcado sin firmar');
    var condTxt = (fi && fi.estado === 'Firmado')
      ? 'Firmadas el ' + legible(String(fi.firmadoEl || '').slice(0, 10)) + (fi.nombre ? ' por ' + fi.nombre : '')
      : papel.enviado ? 'Firmadas en papel' + (papel.b ? ' (' + legible(String(papel.b.fecha || '').slice(0, 10)) + ')' : '')
      : (fi && fi.estado === 'Pendiente') ? 'Enviadas (sin firmar)' : 'Sin firmar';
    var hojaCalc = calcularHoja(r);
    var impIni = (fi && fi.aceptadoImporte !== '' && fi.aceptadoImporte != null && !isNaN(+fi.aceptadoImporte)) ? +fi.aceptadoImporte  // 2.8.0: el aceptado
      : (fi && fi.importe !== '' && fi.importe != null && !isNaN(+fi.importe)) ? +fi.importe : (hojaCalc.total || null);
    var preIniTxt = impIni ? euros(impIni) : '—';
    var fz = senalPagada(r);
    var impSenalCfg = cfgNum('contrato.senal') != null ? cfgNum('contrato.senal') : 200;
    var impSenalNum = hojaCalc.senal > 0 ? hojaCalc.senal : impSenalCfg;
    var fechaSenal = fz.b ? legible(String(fz.b.fecha || '').slice(0, 10)) : '';
    var senalTxt = euros(impSenalNum) + ' · ' + (fz.pagada ? 'Pagada' + (fechaSenal ? ' el ' + fechaSenal : '') : 'Pendiente');
    var compTxt = (fi && fi.comprobante)
      ? 'Recibido' + (fi.comprobanteEl ? ' el ' + legible(String(fi.comprobanteEl).slice(0, 10)) : '')
      : 'No';
    var pa = marcaDoc(r, 'Presupuesto actualizado enviado', 'Presupuesto actualizado: marcado');
    var paFecha = pa.enviado && pa.b ? legible(String(pa.b.fecha || '').slice(0, 10))
      : (fi && fi.actualizadoEl ? legible(String(fi.actualizadoEl).slice(0, 10)) : '');
    var impAct = (fi && fi.importeActualizado !== '' && fi.importeActualizado != null && !isNaN(+fi.importeActualizado)) ? +fi.importeActualizado : null;
    var preActTxt = (pa.enviado || paFecha)
      ? (cerradoSinEnviar(r) ? 'Sin enviar al grupo' : 'Enviado') + (fi && fi.version ? ' (v' + fi.version + ')' : '') + (paFecha ? ' el ' + paFecha : '') + (impAct != null ? ' (' + euros(impAct) + ')' : (hojaCalc.total ? ' (' + euros(hojaCalc.total) + ')' : ''))
      : 'Sin enviar';
    var totalVigente = hojaCalc.total || impAct || impIni || 0;  // 2.21.0: lo que hay ahora en la reserva
    var restoNum = Math.max(0, Math.round((totalVigente - impSenalNum) * 100) / 100);
    var restoTxt = totalVigente > 0 ? euros(restoNum) : '—';
    var colPresup = '<div class="hf-col"><h2 class="nd-h">Presupuesto y fianza</h2>' +
      '<div class="hf-kv"><span>Condiciones</span><span>' + esc(condTxt) + '</span></div>' +
      '<div class="hf-kv"><span>' + (fi && fi.aceptadoEl ? 'Presupuesto aceptado' : 'Presupuesto inicial') + '</span><span>' + esc(preIniTxt) + '</span></div>' +  // 2.8.0
      '<div class="hf-kv"><span>Fianza</span><span>' + esc(senalTxt) + '</span></div>' +
      '<div class="hf-kv"><span>Comprobante</span><span>' + esc(compTxt) + '</span></div>' +
      (pa.enviado ? '<div class="hf-kv"><span>Presupuesto actualizado</span><span>' + esc(preActTxt) + '</span></div>' : '') +  // 2.21.0: solo si se envió antes
      (esAceptada(r) && hojaCalc.total && Math.abs(hojaCalc.total - (impIni || 0)) >= 0.005 ? '<div class="hf-kv"><span>Importe previsto ahora</span><span>' + euros(hojaCalc.total) + '</span></div>' : '') +
      '<div class="hf-kv"><span>Resto estimado</span><span><b>' + esc(restoTxt) + '</b></span></div>' +
      '</div>';

    // 4. Servicios previstos por día (desayuno, comida y cena con su número) y salas
    var m = mapaServ(r), dias = diasDe(r), hayServ = (r.servicios || []).length > 0;
    var filasServ = dias.map(function (t) {
      function numSv(sv) { var x = m[t + '|' + sv]; var tot = x ? (x.adultos || 0) + (x.ninos || 0) + (x.bebes || 0) : 0; return tot ? String(tot) : '—'; }
      var salas = SALAS.filter(function (sa) { return m[t + '|' + sa]; }).join(', ');
      return '<tr><td class="l"><b>' + esc(diaCorto(t)) + '</b></td>' +
        '<td>' + numSv('Desayuno') + '</td><td>' + numSv('Comida') + '</td><td>' + numSv('Cena') + '</td>' +
        (aloj ? '<td>' + numSv('Noche') + '</td>' : '') +
        '<td class="l">' + (esc(salas) || '—') + '</td></tr>';
    }).join('');
    var secServ = bloq ? '' : '<h2 class="nd-h">Servicios previstos por día y salas</h2>' +
      (hayServ ? '<table class="nd-tabla"><thead><tr><th class="l">Día</th><th>Desayuno</th><th>Comida</th><th>Cena</th>' + (aloj ? '<th>Noche</th>' : '') + '<th class="l">Salas</th></tr></thead><tbody>' + filasServ + '</tbody></table>'
        : '<p class="hf-sub">Sin servicios apuntados todavía.</p>');

    // 5. Alergias anónimas (A, B, C… con alérgenos y «Otras»)
    var aler = (r.alergias && r.alergias.length) ? r.alergias : ((fDat && fDat.alergias) || []);
    var secAler = bloq ? '' : '<h2 class="nd-h">Alergias e intolerancias (anónimas)</h2>' +
      (r.archivado ? '<p class="hf-sub">Archivadas el ' + esc(legible(r.archivado.slice(0, 10))) + '.</p>' : aler.length ? '<div class="hf-aler">' + aler.map(function (a) {
        var lista = (a.alergenos || []).concat(a.otras ? [a.otras] : []).join(', ');
        return '<span class="hf-chip"><b>' + esc(nomAlergia(a.persona)) + ':</b> ' + esc(lista) + '</span>';
      }).join(' ') + '</div>' : '<p class="hf-sub">Ninguna.</p>');

    // 6. Habitaciones
    var secHab = '';
    if (aloj && !bloq) {
      var asig = (r.asignaciones || []).slice().sort(function (a, b) { return a.habitacion - b.habitacion; });
      if (asig.length) {
        secHab = '<h2 class="nd-h">Habitaciones (' + asig.length + ' hab. · ' + pernoctan(r) + ' personas)</h2>' +
          '<div class="hf-habs">' + asig.map(function (a) {
            return '<span class="hf-chip"><b>Hab. ' + a.habitacion + ':</b> ' + a.personas + ' pers.</span>';
          }).join(' ') + '</div>';
      } else {
        var fh = fDat && fDat.habitaciones;
        var pedido = [];
        if (fh) {
          if (Array.isArray(fh.eleccion) && fh.eleccion.length) {
            pedido.push('Habitaciones propuestas: ' + fh.eleccion.map(function (a) { return a.habitacion + ' (' + a.personas + ')'; }).join(', '));
          }
        }
        secHab = '<h2 class="nd-h">Habitaciones</h2><p class="hf-sub"><b>Sin reparto.</b>' +
          (pedido.length ? ' En el formulario: ' + esc(pedido.join(' · ')) + '.' : '') + '</p>';
      }
    }

    // 7. Evolución: los pasos con ✓, ! u ○, su texto y su fecha y quién
    var secEvo = '';
    if (pasos.length) {
      secEvo = '<h2 class="nd-h">Evolución</h2><div class="hf-evo">' + pasos.map(function (p) {
        var ic = p.e === 'ok' ? '✓' : p.e === 'aviso' ? '!' : '○';
        return '<div class="hf-paso e-' + p.e + '"><span class="hf-ic">' + ic + '</span>' +
          '<b>' + esc(p.t) + ':</b> <span>' + esc(p.txt) + '</span>' +
          (p.cq ? ' <small>(' + esc(p.cq) + ')</small>' : '') + '</div>';
      }).join('') + '</div>';
    }

    // 8. Últimas 5 notas de la bitácora
    var bit5 = (r.bitacora || []).slice(0, 5);
    var secBit = '<h2 class="nd-h">Últimas anotaciones de la bitácora</h2>' +
      (bit5.length ? '<ul class="hf-bit">' + bit5.map(function (b) {
        return '<li><span class="hf-bf">' + esc(marcaLegible(b.fecha)) + '</span> · <b>' + esc(b.gestor) + '</b> · ' + esc(textoBitacora(b)) + '</li>';
      }).join('') + '</ul>' : '<p class="hf-sub">Sin anotaciones.</p>');

    return DOCS.marco({ titulo: 'Ficha', pie: 'Ficha de la reserva · uso interno, sin nombres de ocupantes', casa: casaDoc(), estado: ['Uso interno', 'Impresa el ' + esc(hoy), 'Ref. ' + esc(r.id)],
      cuerpo: cabHtml + faltaBox + '<div class="hf-dos">' + colDatos + colPresup + '</div>' + secServ + secAler + secHab + secEvo + secBit });
  }

  function pintarHojaFicha(id) {
    var r = reserva(id);
    var dest = destinoTrabajo(id, '');
    if (!r) { vista.innerHTML = botonVolver() + '<div class="vacio">La reserva no existe.</div>'; enlazarVolver(null, dest, true); return; }
    vista.innerHTML = botonVolver() +
      '<div class="hoja-barra"><div class="fila-btns"><button class="btn" id="hfPdf">Imprimir / PDF</button></div></div>' +
      '<div class="hoja-marco">' + htmlHojaFicha(r) + '</div>';
    enlazarVolver(null, dest, true);
    $('#hfPdf').onclick = function () {
      sacarPdf(htmlHojaFicha(r), 'Ficha · ' + r.grupo);
    };
  }

  // ---------------- Administración (solo administradores) ----------------
  function pintarAdmin() {
    if (!S.datos.esAdmin) { vista.innerHTML = botonVolver() + '<div class="vacio">Solo los administradores pueden ver esta pantalla.</div>'; enlazarVolver(); return; }
    var cfg = (S.datos.config || []).slice(),  /* 2.30.0: vuelve el mensaje del presupuesto actualizado */ grupos = [], por = {}, orig = {};
    var abiertos = lsGet('adAbiertos') || {};
    cfg.forEach(function (a) { orig[a.clave] = a.valor; if (!por[a.grupo]) { por[a.grupo] = []; grupos.push(a.grupo); } por[a.grupo].push(a); });
    function campo(a) {
      var id = 'ad_' + a.clave.replace(/\W/g, '_');
      var etiqueta = esc(String(a.descripcion || '').replace(/Señal de reserva/g, 'Fianza').replace(/Señal/g, 'Fianza').replace(/señal/g, 'fianza')) + (a.tipo === 'euros' ? ' (€)' : '');
      if (a.clave === 'permiso.reabrir') {  // 2.38.0
        var si = String(a.valor || '').split(',').map(function (n) { return n.trim(); });
        return '<p class="sub" style="margin:0 0 8px">Quién puede <b>reabrir reservas</b> confirmadas o con el presupuesto validado para cambiarlas. Siempre se pide el motivo y queda en la bitácora. No da acceso a Administración.</p>' +
          '<input type="hidden" id="' + id + '" data-k="' + esc(a.clave) + '" value="' + esc(a.valor) + '">' +
          (C.GESTORES || []).map(function (n) {
            var yo = n === S.gestor;
            return '<label class="arch-fila"><input type="checkbox" class="ad-reab" value="' + esc(n) + '"' + (yo || si.indexOf(n) >= 0 ? ' checked' : '') + (yo ? ' disabled' : '') + '><span><b>' + esc(n) + '</b>' + (yo ? '<small>Administrador: siempre puede</small>' : '') + '</span></label>';
          }).join('');
      }
      if (a.tipo === 'largo') return '<label class="campo"><span>' + etiqueta + '</span><textarea class="entrada" id="' + id + '" data-k="' + esc(a.clave) + '" maxlength="' + (a.clave === 'texto.contrato' ? 30000 : 4000) + '"' + (String(a.valor || '').length > 400 ? ' rows="' + (a.clave === 'texto.contrato' ? 20 : 10) + '"' : '') + '>' + esc(a.valor) + '</textarea></label>';
      var extra = a.tipo === 'euros' ? ' inputmode="decimal" placeholder="a consultar"' : a.tipo === 'num' ? ' inputmode="numeric"' : ' maxlength="120"';
      return '<label class="campo"><span>' + etiqueta + '</span><input class="entrada" id="' + id + '" data-k="' + esc(a.clave) + '" value="' + esc(a.valor) + '"' + extra + ' autocomplete="off"></label>';
    }
    vista.innerHTML = botonVolver() +
      '<div class="aviso-suave">Solo para administradores. Los cambios valen para los documentos que se hagan a partir de ahora; los ya enviados no cambian. Un precio vacío sale como «a consultar».</div>' +
      grupos.map(function (g) {
        return '<details class="tarjeta ad-grupo" data-g="' + esc(g) + '"' + (abiertos[g] ? ' open' : '') + '><summary><span class="ad-tit">' + esc(g) + '</span>' +
          '<span class="ad-n">' + por[g].length + '</span><span class="ad-punto" title="Cambios sin guardar"></span></summary>' + por[g].map(campo).join('') + '</details>';
      }).join('') +
      '<div class="form-espacio"></div><div class="pie-form"><div class="total" id="adEstado">Sin cambios</div><button class="btn" id="adGuardar">Guardar cambios</button></div>';
    function cambios() {
      var v = {};
      $$('[data-k]').forEach(function (el) { var k = el.dataset.k; if (String(el.value).trim() !== String(orig[k] == null ? '' : orig[k]).trim()) v[k] = el.value; });
      return v;
    }
    $$('.ad-reab').forEach(function (c) { c.oninput = function () { $('#ad_permiso_reabrir').value = $$('.ad-reab').filter(function (x) { return x.checked && !x.disabled; }).map(function (x) { return x.value; }).join(', '); }; });  // 2.38.0
    S.hayCambios = function () { return Object.keys(cambios()).length > 0; };
    vista.oninput = function () {
      var est = $('#adEstado'); if (!est) return;
      var v = cambios(), n = Object.keys(v).length;
      est.textContent = n ? n + (n === 1 ? ' cambio sin guardar' : ' cambios sin guardar') : 'Sin cambios';
      $$('.ad-grupo').forEach(function (d) { d.classList.toggle('con-cambios', $$('[data-k]', d).some(function (el) { return v.hasOwnProperty(el.dataset.k); })); });
    };
    $$('.ad-grupo').forEach(function (d) { d.addEventListener('toggle', function () { var a = lsGet('adAbiertos') || {}; a[d.dataset.g] = d.open; lsSet('adAbiertos', a); }); });
    enlazarVolver(null, 'ajustes', true);
    $('#adGuardar').onclick = function () {
      var v = cambios(), n = Object.keys(v).length;
      if (!n) return toast('No hay cambios que guardar.');
      if (S.sinConexion) return toast('Sin conexión.', true);
      cargando(true);
      usarDB(function () { return DB.guardarAjustes(v); }).then(function (d) { S.hayCambios = null; toast('Guardado · ' + d.cambios + (d.cambios === 1 ? ' cambio' : ' cambios')); pintarAdmin(); })
        .catch(function (e) { toast(e.message, true); }).then(function () { cargando(false); });
    };
  }

  // ---------------- 2.11.0 · Archivar datos personales (firma, DNI y alergias) ----------------
  function textoArchivado(el) { return 'Firma, DNI y alergias archivados el ' + esc(legible(String(el).slice(0, 10))) + '. Siguen en la hoja y en Drive.'; }
  function porArchivar() { return ordenar(reservas().filter(function (r) { return r.archivable; })); }
  function avisoArchivar() {
    var n = porArchivar().filter(function (r) { return r.archivable === 'si'; }).length;
    return n ? '<button type="button" class="aviso-suave aviso-arch" id="avArch"><b>' + (n === 1 ? '1 reserva terminada lista' : n + ' reservas terminadas listas') + ' para archivar sus datos personales</b><br>Revisar ›</button>' : '';
  }
  function enlazarAvisoArchivar() { if ($('#avOpi')) $('#avOpi').onclick = function () { ir('opiniones'); }; if ($('#avArch')) $('#avArch').onclick = function () { ir('archivar'); }; }
  function pintarArchivar() {
    var l = porArchivar(), hay = l.some(function (r) { return r.archivable === 'si'; });
    vista.innerHTML = '<div class="tarjeta"><h2>Archivar datos personales</h2>' +
      '<p class="sub" style="margin:0 0 8px">Han pasado más de 90 días desde la salida, con la liquidación enviada y cobrada. Al archivar, la app deja de mostrar la <b>firma</b>, el <b>DNI</b> y las <b>alergias</b>.</p>' +
      '<p class="sub" style="margin:0 0 12px">No se borra nada de la hoja ni de Drive. El grupo, las fechas, los importes y las liquidaciones se siguen viendo.</p>' +
      (l.length ? l.map(function (r) {
        var ok = r.archivable === 'si';
        return '<label class="arch-fila"><input type="checkbox" data-arch="' + esc(r.id) + '"' + (ok ? ' checked' : ' disabled') + '><span><b>' + esc(r.grupo) + '</b><small>' + esc(legible(r.entrada)) + ' → ' + esc(legible(r.salida)) +
          (ok ? '' : '<br>Falta su PDF firmado en Drive. Abre la reserva en Gestionar para que se cree y vuelve aquí.') + '</small></span>' +
          '<button type="button" class="enlace" data-ver="' + esc(r.id) + '">Ver</button></label>';
      }).join('') : '<p class="vacio">No hay reservas pendientes de archivar.</p>') + '</div>' +
      '<div class="form-espacio"></div><div class="pie-form"><button type="button" class="btn borde js-volver">‹ Volver</button>' + (hay ? '<button type="button" class="btn" id="arSi">Archivar datos personales</button>' : '') + '</div>';
    enlazarVolver(null, 'reservas', true);
    $$('[data-ver]').forEach(function (b) { b.onclick = function (e) { e.preventDefault(); ir('gestionar/' + encodeURIComponent(b.dataset.ver)); }; });
    if ($('#arSi')) $('#arSi').onclick = function () {
      if (S.sinConexion) return toast('Sin conexión.', true);
      var ids = $$('[data-arch]').filter(function (c) { return c.checked && !c.disabled; }).map(function (c) { return c.dataset.arch; });
      if (!ids.length) return toast('Marca alguna reserva.', true);
      confirmar('La app dejará de mostrar la firma, el DNI y las alergias de <b>' + ids.length + (ids.length === 1 ? ' reserva' : ' reservas') + '</b>. Seguirán en la hoja y en Drive. Desde la app no se puede deshacer.', 'Archivar').then(function (si) {
        if (!si) return;
        cargando(true);
        usarDB(function () { return DB.archivarDatos(ids); }).then(function (d) {
          toast((d.archivadas === 1 ? '1 reserva archivada' : d.archivadas + ' reservas archivadas') + (d.omitidas.length ? ' · no se pudo: ' + d.omitidas.join(', ') : ''), !!d.omitidas.length);
          if (ruta().vista === 'archivar') pintarArchivar();
        }).catch(function (e) { toast(e.message, true); }).then(function () { cargando(false); });
      });
    };
  }

  // ---------------- 2.24.0 · Opinión de los grupos ----------------
  var OPI_DESDE = 2, OPI_HASTA = 15;  // días después de la salida en que la app recuerda pedirla
  var OPI_COLOR = { 'Muy bien': '#8CBF86', Bien: '#BFD88F', Normal: '#F0CF77', Regular: '#EDAE74', Mal: '#E08A7A' };
  function opinionPedida(r) { return ultimaNota(r, ['Opinión pedida']); }
  /** ¿Se puede pedir? Desde el día de salida y hasta 90 días después, si no han contestado. */
  function puedeOpinar(r) { return r.estado === 'Confirmada' && tipo(r) !== 'Bloqueo' && !(r.opinion && r.opinion.el) && hoyTxt() >= r.salida && hoyTxt() <= sumaDias(r.salida, 90); }
  function porOpinar() { var h = hoyTxt(); return ordenar(reservas().filter(function (r) { return puedeOpinar(r) && !opinionPedida(r) && h >= sumaDias(r.salida, OPI_DESDE) && h <= sumaDias(r.salida, OPI_HASTA); })); }
  function avisoOpinion() { var n = porOpinar().length; return n ? '<button type="button" class="aviso-suave aviso-arch" id="avOpi"><b>' + (n === 1 ? '1 grupo' : n + ' grupos') + ' para pedir su opinión</b><br>Ver ›</button>' : ''; }
  function pedirOpinion(r) {
    if (S.sinConexion) return toast('Sin conexión.', true);
    cargando(true);
    usarDB(function () { return DB.prepararOpinion(r.id); }).then(function (d) { cargando(false); mensajeGrupo(reserva(r.id) || r, 'opinion', d.enlace); })
      .catch(function (e) { cargando(false); toast(e.message, true); });
  }
  /** Línea de «Salida y pago». Es informativa: no cuenta como pendiente ni impide cerrar la reserva. */
  function pasoOpinion(r) {
    var o = r.opinion, ped = opinionPedida(r), b = { txt: ped ? 'Volver a pedir su opinión' : 'Pedir su opinión', fn: function () { pedirOpinion(r); } };
    if (o && o.el) return { id: 'opinion', t: 'Opinión del grupo', e: 'ok', txt: o.general + (o.llamar ? ' · piden que les llaméis' : ''), ocre: o.llamar, cq: fechaCorta(o.el) + ' · Grupo' };
    return puedeOpinar(r) ? { id: 'opinion', t: 'Opinión del grupo', e: 'pend', txt: ped ? 'Pedida · sin contestar (opcional)' : 'Sin contestar (opcional)', cq: cuandoQuien(ped), mas: [b] } : null;
  }
  function htmlOpinion(o, r) {
    var tel = String(r.telefono || '').replace(/[^\d+]/g, '');
    return '<p class="opi-g"><i style="background:' + (OPI_COLOR[o.general] || '#ccc') + '"></i><b>' + esc(o.general) + '</b></p>' +
      '<dl class="opi-todo">' + (o.respuestas || []).slice(1).map(function (x) { return '<div' + (x[1] === 'Regular' || x[1] === 'Mal' ? ' class="mal"' : x[1] === 'Sin contestar' ? ' class="nada"' : '') + '><dt>' + esc(x[0]) + '</dt><dd>' + esc(x[1]) + '</dd></div>'; }).join('') + '</dl>' +  // 2.25.0: todas las preguntas
      (o.llamar ? '<p class="opi-llamar"><b>Piden que les llaméis.</b> ' + (tel ? '<a href="tel:' + esc(tel) + '">' + esc(r.telefono) + '</a>' : 'Sin teléfono') + '</p>' : '');
  }
  function pintarOpiniones() {
    var ped = porOpinar(), l = reservas().filter(function (r) { return r.opinion && r.opinion.el; }).sort(function (a, b) { return a.opinion.el < b.opinion.el ? 1 : -1; });
    function n(f) { return l.filter(f).length; }
    var areas = {}; l.forEach(function (r) { var o = r.opinion.notas; Object.keys(o).forEach(function (k) { var a = areas[k] = areas[k] || { Bien: 0, Regular: 0, Mal: 0 }; a[o[k]]++; }); });
    function fechas(r) { return esc(legible(r.entrada)) + (r.entrada === r.salida ? '' : ' → ' + esc(legible(r.salida))); }
    vista.innerHTML =
      (ped.length ? '<div class="tarjeta"><h2>Para pedir su opinión</h2><p class="sub" style="margin:0 0 6px">Terminaron hace entre ' + OPI_DESDE + ' y ' + OPI_HASTA + ' días y no han contestado. Es opcional.</p>' + ped.map(function (r) {
        return '<div class="arch-fila"><span><b>' + esc(r.grupo) + '</b><small>' + fechas(r) + '</small></span><button type="button" class="btn sec" data-pedir="' + esc(r.id) + '">Pedir</button></div>';
      }).join('') + '</div>' : '') +
      '<div class="tarjeta"><h2>Resumen</h2>' + (l.length ? '<p class="sub" style="margin:0 0 8px">' + (l.length === 1 ? '1 grupo ha contestado.' : l.length + ' grupos han contestado.') + ' Volverían: ' + n(function (r) { return r.opinion.volver === 'Sí'; }) + ' sí, ' + n(function (r) { return r.opinion.volver === 'Quizá'; }) + ' quizá, ' + n(function (r) { return r.opinion.volver === 'No'; }) + ' no.</p>' +
        Object.keys(OPI_COLOR).map(function (g) { var x = n(function (r) { return r.opinion.general === g; }); return '<div class="opi-barra"><span>' + g + '</span><i><b style="width:' + Math.round(x / l.length * 100) + '%;background:' + OPI_COLOR[g] + '"></b></i><span>' + x + '</span></div>'; }).join('') +
        '<table class="opi-tab"><thead><tr><th></th><th>Bien</th><th>Regular</th><th>Mal</th></tr></thead><tbody>' + ['Acogida y trato', 'Habitaciones', 'Comidas', 'Limpieza', 'Salas y capilla'].filter(function (k) { return areas[k]; }).map(function (k) { var a = areas[k]; return '<tr><th>' + k + '</th><td>' + a.Bien + '</td><td>' + a.Regular + '</td><td>' + a.Mal + '</td></tr>'; }).join('') + '</tbody></table>'
        : '<p class="vacio">Todavía no ha contestado ningún grupo.</p>') + '</div>' +
      l.map(function (r) { return '<div class="tarjeta opi-caja"><button type="button" class="enlace opi-ir" data-ver="' + esc(r.id) + '">' + esc(r.grupo) + ' ›</button><small class="sub">' + fechas(r) + ' · contestada el ' + esc(legible(r.opinion.el.slice(0, 10))) + '</small>' + htmlOpinion(r.opinion, r) + '</div>'; }).join('') +
      '<div class="form-espacio"></div><div class="pie-form"><button type="button" class="btn borde js-volver">‹ Volver</button></div>';
    enlazarVolver(null, 'ajustes', true);
    $$('[data-pedir]').forEach(function (b) { b.onclick = function () { pedirOpinion(reserva(b.dataset.pedir)); }; });
    $$('[data-ver]').forEach(function (b) { b.onclick = function () { ir('gestionar/' + encodeURIComponent(b.dataset.ver) + '?abrir=opinion'); }; });
  }

  function pintarAjustes() {
    var c = lsGet('cache'), aj = S.datos.ajustes || {};
    vista.innerHTML =
      '<div class="tarjeta"><h2>Sesión</h2><div class="dato"><span>Has entrado como</span><span><b>' + esc(S.gestor || '') + '</b></span></div>' +
      '<p class="sub" style="margin:10px 0 0">Queda anotado en cada reserva que crees o modifiques. Para entrar como otra persona, cierra la sesión y entra con su clave.</p></div>' +
      '<div class="tarjeta"><h2>Casa</h2>' +
      '<div class="dato"><span>Habitaciones disponibles</span><span>' + habitaciones().filter(function (h) { return h.estado === 'Disponible'; }).length + ' de ' + habitaciones().length + '</span></div>' +
      '<div class="dato"><span>Plazas disponibles</span><span>' + capacidadDisponible() + '</span></div>' +
      '<div class="dato"><span>Horario por defecto</span><span>Entrada ' + esc(aj.horaEntrada || '12:00') + ' · Salida ' + esc(aj.horaSalida || '16:00') + '</span></div></div>' +
      (S.datos.esAdmin ? '<div class="tarjeta"><h2>Administración</h2><p class="sub" style="margin:0 0 10px">Precios, edades, datos de la casa, contrato, consumos y textos de los documentos.</p><button class="btn ancho" id="aAdmin">Abrir Administración</button></div>' : '') +
      '<div class="tarjeta"><h2>Opiniones</h2><p class="sub" style="margin:0 0 10px">Qué tal estuvieron los grupos: resumen, comentarios y a quién falta preguntar.</p><button class="btn borde ancho" id="aOpi">Ver las opiniones</button></div>' +
      '<div class="tarjeta"><h2>Datos personales</h2><p class="sub" style="margin:0 0 10px">Pasados 90 días de la salida, con la liquidación enviada y cobrada, se archivan la firma, el DNI y las alergias.' + (porArchivar().length ? ' <b>Pendientes: ' + porArchivar().length + '.</b>' : ' No hay ninguna pendiente.') + '</p><button class="btn borde ancho" id="aArch">Archivar datos personales</button></div>' +
      '<details class="tarjeta mant"><summary>Mantenimiento (solo administración)</summary>' +
      '<p class="sub">Aviso de prueba: comprueba que llegan los avisos de reservas provisionales a ' + esc(aj.avisoPara || 'la cuenta de la casa') + '.</p>' +
      '<button class="btn borde ancho" id="aProbar">Enviar un aviso de prueba</button>' +
      '<p class="sub" style="margin-top:14px">Regenerar: vuelve a crear en Google Calendar todas las citas a partir de las reservas (si alguien ha tocado el calendario a mano).</p>' +
      '<button class="btn borde ancho" id="aRegenerar">Regenerar calendario de Google</button>' +
      (S.datos.esAdmin ? '<p class="sub" style="margin-top:14px">Fijar aceptados: guarda una copia fija de los presupuestos aceptados antes de la 2.10.0, sin cambiar los datos económicos firmados. Solo actúa sobre los que falten.</p><button class="btn borde ancho" id="aFijar">Fijar presupuestos ya aceptados</button>' : '') +
      (DEMO ? '<button class="btn borde ancho" id="aReiniciar" style="margin-top:10px">Reiniciar demostración</button>' : '') +
      '</details>' +
      '<div class="tarjeta"><h2>Versión</h2>' +
      '<div class="dato"><span>App</span><span><b>' + VERSION + '</b> · ' + VERSION_FECHA + '</span></div>' +
      '<div class="dato"><span>Servidor (puente)</span><span><b>' + esc(aj.version || '—') + '</b></span></div>' +
      '<div class="dato"><span>Datos comprobados</span><span>' + (S.ultimaCarga ? new Date(S.ultimaCarga).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' }) : '—') + '</span></div>' +
      '<p class="sub" style="margin:8px 0 0;font-size:11.5px">Pantalla ' + screen.width + '×' + screen.height + ' · ventana ' + window.innerWidth + '×' + window.innerHeight + ' · app ' + Math.round($('#app').getBoundingClientRect().height) + (window.navigator.standalone ? ' · instalada' : '') + '</p></div>' +
      '<button class="btn peligro ancho" id="aSalir">Cerrar sesión en este móvil</button>';
    function accion(nombre, texto, fmt) {
      return function () {
        if (S.sinConexion) return toast('Sin conexión.', true);
        confirmar(texto, 'Continuar').then(function (ok) {
          if (!ok) return;
          cargando(true);
          usarDB(function () { return DB[nombre](); }).then(function (d) { toast(fmt(d)); pintarAjustes(); })
            .catch(function (e) { toast(e.message, true); }).then(function () { cargando(false); });
        });
      };
    }
    $('#aProbar').onclick = accion('probarAviso', 'Se enviará un correo de prueba a la cuenta de la casa con el formato del aviso.',
      function (d) { return 'Aviso de prueba enviado a ' + d.para + (d.avisosProgramados ? '' : ' · ATENCIÓN: los avisos de los lunes aún no están programados'); });
    $('#aRegenerar').onclick = accion('regenerarCalendario', 'Se borrarán los eventos creados por la app y se volverán a crear desde las reservas.',
      function (d) { return d.eventos + ' eventos regenerados'; });
    if ($('#aFijar')) $('#aFijar').onclick = accion('completarAceptados', 'Se guardará la copia fija de los presupuestos ya aceptados. El importe y lo económico serán los firmados.',
      function (d) { return d.completados + ' copias fijadas' + (d.sinDatos.length ? ' · sin datos: ' + d.sinDatos.join(', ') : ''); });
    if ($('#aReiniciar')) $('#aReiniciar').onclick = function () {
      confirmar('Se borrarán los datos de demostración de este dispositivo.', 'Reiniciar', true).then(function (ok) {
        if (!ok) return; window.__GAS_RESET__ && window.__GAS_RESET__(); lsDel('demoIniciada2'); lsDel('cache'); location.reload();
      });
    };
    $('#aArch').onclick = function () { ir('archivar'); };
    $('#aOpi').onclick = function () { ir('opiniones'); };
    if ($('#aAdmin')) $('#aAdmin').onclick = function () { ir('admin'); };
    $('#aSalir').onclick = function () { confirmar('Tendrás que volver a escribir la clave para entrar.', 'Cerrar sesión', true).then(function (ok) { if (ok) salir(); }); };
  }

  // ---------------- Arranque ----------------
  $('#tituloCasa').textContent = C.NOMBRE_CASA || 'Casa';
  $('#menu').onclick = function (e) {
    var b = e.target.closest('button[data-ir]'); if (!b) return;
    salirSiSinCambios(function () {
      S.buscando = false; S.busq = ''; // 2.7.1
      if (b.dataset.ir === 'calendario') S.mes = null;
      ir(b.dataset.ir);
    });
  };
  if ($('#btnBuscar')) $('#btnBuscar').onclick = abrirCerrarBuscador; // 2.7.1
  $('#btnRecargar').onclick = function () { S.cocina = null; (S.cola || Promise.resolve()).then(function () { recargar(false, false, true); }); };  // 2.10.1: lee la hoja de nuevo
  window.addEventListener('hashchange', function () {
    if (!S.inactiva && typeof S.hayCambios === 'function' && S.hayCambios() && location.hash !== ultimoHash) {
      var volverA = ultimoHash || '#/';
      salirSiSinCambios(function () {
        var limpiar = S.alDescartar; S.alDescartar = null;
        if (limpiar) limpiar();
        historial++;
        ultimoHash = location.hash;
        pintar();
      }, function () {
        history.pushState(null, '', volverA);
      });
      return;
    }
    historial++;
    ultimoHash = location.hash;
    pintar();
  });
  // Al volver a la app (si han pasado más de 2 minutos): comprobar con el reloj y luego mostrar.
  // Si se está escribiendo en un formulario, no se toca nada.
  document.addEventListener('visibilitychange', function () {
    if (S.inactiva || document.hidden || !S.clave || !S.datos || editando()) return;
    if (Date.now() - (S.ultimaCarga || 0) < 120000) return;
    recargar(true); // comprobación de fondo: sin reloj
  });
  avisoConexion();

  // 2.5.7 (D33): una sola ventana activa («manda la última»).
  (function controlarVentanaActiva() {
    var idVentana = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 9);
    var canal = null;
    try { if (typeof BroadcastChannel !== 'undefined') canal = new BroadcastChannel('mmp-ventana'); } catch (e) {}
    var capa = null;
    function haySinGuardar() {
      return (typeof S.hayCambios === 'function' ? !!S.hayCambios() : editando()) ||
        (!$('#modal').hidden && !!($('#notaTxt') && $('#notaTxt').value.trim()));
    }
    function avisarActiva() {
      if (canal) { try { canal.postMessage({ activa: idVentana }); } catch (e) {} }
      else { try { localStorage.setItem('mmp:ventanaActiva', JSON.stringify({ activa: idVentana, t: Date.now() })); } catch (e) {} }
    }
    function tapar() {
      S.inactiva = true;
      cargando(false);
      $('#toast').hidden = true;
      if (!capa) {
        capa = document.createElement('div');
        capa.id = 'capaInactiva';
        capa.className = 'capa-inactiva';
        capa.setAttribute('role', 'dialog');
        capa.setAttribute('aria-modal', 'true');
        document.body.appendChild(capa);
      }
      var sinGuardar = haySinGuardar();
      capa.innerHTML = '<div class="capa-inactiva-caja">' +
        '<h2>La app está abierta en otra ventana</h2>' +
        '<p class="sub">Para no mezclar cambios, solo se trabaja en una.</p>' +
        (sinGuardar ? '<p class="aviso-suave" style="margin:12px 0">En esta ventana hay cambios sin guardar. Pulse «Usar aquí» para seguir con ellos.</p>' : '') +
        '<button type="button" class="btn ancho" id="btnUsarAqui">Usar aquí</button>' +
        '</div>';
      capa.hidden = false;
      try { $('#app').inert = true; $('#modal').inert = true; } catch (e) {}
      $('#btnUsarAqui').onclick = activarAqui;
    }
    function activarAqui() {
      var sinGuardar = haySinGuardar();
      S.inactiva = false;
      if (capa) capa.hidden = true;
      try { $('#app').inert = false; $('#modal').inert = false; } catch (e) {}
      avisarActiva();
      if (S.clave && !sinGuardar) recargar(true);
    }
    if (canal) {
      canal.onmessage = function (e) { if (e && e.data && e.data.activa && e.data.activa !== idVentana) tapar(); };
    } else {
      window.addEventListener('storage', function (e) {
        if (e.key !== 'mmp:ventanaActiva' || !e.newValue) return;
        try { var d = JSON.parse(e.newValue); if (d && d.activa && d.activa !== idVentana) tapar(); } catch (x) {}
      });
    }
    avisarActiva();
  })();

  S.clave = lsGet('clave'); S.gestor = lsGet('gestor');
  // Al abrir: primero se comprueban los datos (con el reloj) y luego se muestra la pantalla, una sola vez.
  // Si no hay conexión, se muestran los últimos datos guardados con el aviso de «sin conexión».
  // 2.10.1: si este móvil ya tiene datos, se enseñan al momento y se comprueban por detrás.
  var guardado = S.clave ? lsGet('cache') : null;
  if (guardado && guardado.datos && guardado.datos.reservas) { S.datos = guardado.datos; S.ultimaCarga = guardado.cuando; pintar(); recargar(true); }
  else if (S.clave) recargar(false, true);
  else pintarLogin();

  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    var conSw = !!navigator.serviceWorker.controller;
    // 2.10.1: la app se abre desde el móvil; si hay versión nueva, se instala entera y se recarga una vez
    navigator.serviceWorker.addEventListener('controllerchange', function () { if (!conSw) { conSw = true; return; } S.versionNueva = true; aplicarVersion(); });
    navigator.serviceWorker.register('sw.js').catch(function () {});
  }
})();
