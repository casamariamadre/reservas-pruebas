/**
 * Casa María Madre – DOCUMENTOS (documentos.js) · 2.21.0
 * ---------------------------------------------------------------
 * Dibuja las hojas (presupuesto, aceptado, actualizado y liquidación) y el formulario recibido
 * SOLO con los datos de la copia que recibe. No lee la reserva ni los ajustes: así un documento
 * emitido sale siempre igual, aunque después cambie todo lo demás.
 * 2.21.0: plantilla única (plantilla.css) y un solo PDF para todos. Lo emitido antes no lleva «diseno: 2» y conserva su dibujo antiguo.
 * Lo usan la app de gestores (app.js) y las páginas del grupo (firma.js y formulario.js).
 */
(function () {
  'use strict';
  var COMIDAS = ['Desayuno', 'Comida', 'Cena'], SALAS = ['Salón', 'Salas', 'Capilla', 'Garaje'];
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function fecha(s) { var p = String(s).split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function legible(s) { var p = String(s || '').slice(0, 10).split('-'); return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : String(s || ''); }
  function larga(s) { return s ? fecha(s).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : '—'; }
  function corto(t) { var d = fecha(t); return d.toLocaleDateString('es-ES', { weekday: 'short' }).replace('.', '') + ' ' + pad(d.getDate()) + '/' + pad(d.getMonth() + 1); }
  function euros(n) { return n == null ? 'a consultar' : Number(n).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: 'always' }) + ' €'; }
  function hCorta(h) { return String(h || '').replace(/^0(\d)/, '$1'); }
  function pl(n, s, p) { return n + ' ' + (n === 1 ? s : p); }
  function dias(a, b) { var out = [], d = fecha(a), f = fecha(b); while (d <= f) { out.push(d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())); d.setDate(d.getDate() + 1); } return out; }
  function aPagar(d) { var f = d.fianza || {}; return f.pagada && f.descontar ? Math.max(0, Math.round((d.total - f.importe) * 100) / 100) : d.total; }
  var TITULO = { presupuesto: 'Presupuesto', aceptado: 'Presupuesto aceptado', actualizado: 'Presupuesto actualizado', liquidacion: 'Liquidación' };

  /** d: copia completa de la hoja (hojaDatos_ del puente). d.borrador = todavía sin emitir. */
  function hoja(d) {
    if (d.diseno === 2) return hojaNueva(d);
    var liq = d.modo === 'liquidacion', ace = d.modo === 'aceptado', act = d.modo === 'actualizado', casa = d.casa || {}, cond = d.cond || {}, fz = d.fianza || {}, px = d.pax || {};
    var conVer = !d.borrador && d.version && (liq || act || d.modo === 'presupuesto') ? ' · V' + d.version : '';
    var m = {}; (d.servicios || []).forEach(function (x) { m[x[0] + '|' + x[1]] = x; });
    var g = cond.gratis || 4, menores = !!(px.ninos || px.bebes);
    function celda(t, sv) { var x = m[t + '|' + sv]; return x && (x[2] || x[3] || x[4]) ? x[2] + (x[3] ? ' <small>+ ' + x[3] + ' niños</small>' : '') + (x[4] ? ' <small>+ ' + x[4] + ' de 0-' + g + '</small>' : '') : '—'; }
    var filas = dias(d.entrada, d.salida).map(function (t) {
      return '<tr><td class="l"><b>' + esc(corto(t)) + '</b></td>' + COMIDAS.concat(['Noche']).map(function (s) { return '<td>' + celda(t, s) + '</td>'; }).join('') +
        '<td class="l">' + (SALAS.filter(function (s) { return m[t + '|' + s]; }).join(', ') || '—') + '</td></tr>';
    }).join('');
    var pers = [];
    if (px.adultos || !menores) pers.push(pl(px.adultos || 0, 'adulto', 'adultos'));
    if (px.ninos) pers.push(pl(px.ninos, 'niño', 'niños'));
    if (px.bebes) pers.push(pl(px.bebes, 'bebé', 'bebés'));
    var nombreCasa = casa.nombre || 'Casa de Espiritualidad María Madre', iban = casa.iban ? '<b class="iban">' + esc(casa.iban) + '</b>' : '';
    var dir1 = [casa.direccion, casa.cp_ciudad, casa.cif ? 'CIF ' + casa.cif : ''].filter(Boolean).map(esc).join(' · '), dir2 = [casa.telefono, casa.email].filter(Boolean).map(esc).join(' · ');
    var condHtml = '<div class="hd-cond"><b>Condiciones</b><br>' + (cond.noConsta
      ? 'Las de las condiciones firmadas. Los precios generales de aquel día que no figuran en ellas no constan.'
      : (menores ? 'Niños de 0 a ' + g + ' años: gratis. De ' + (+g + 1) + ' a ' + (cond.adulto - 1) + ' años: precio de niño. A partir de ' + cond.adulto + ' años: como adulto.<br>' : '') +
        (cond.soloUso != null ? 'Solo uso de la casa (calefacción, luz, agua…): ' + euros(cond.soloUso) + ' por persona.<br>' : '') +
        (cond.cerrado ? 'Precio cerrado por persona y noche (incluye comidas, alojamiento y salas): adulto ' + euros(cond.cerrado.a) + (menores ? '; niño ' + euros(cond.cerrado.n) : '') + '.<br>' : '') +
        (cond.texto ? esc(cond.texto) + (liq ? '' : '<br>') : '')) +
      (liq ? '' : (cond.noConsta ? '<br>' : '') + 'Las cantidades se ajustan en la liquidación a los servicios realmente prestados.') + '</div>';
    var ast = d.notaAst ? '*' : '', nota = d.notaAst ? '<small class="hd-tot-ast">' + esc(d.notaAst) + '</small>' : '', tot;
    if (!liq) {
      tot = '<div class="hd-tot-prin"><b>' + (ace ? 'Total aceptado' : 'Total previsto') + ast + '</b><b>' + euros(d.total) + '</b></div>' +
        (fz.paga ? '<div class="hd-tot-fz"><span>Fianza</span><b>' + euros(fz.importe) + '</b></div><small class="hd-tot-nota">' + esc(fz.nota || 'Se paga al aceptar y confirma la reserva. Se descuenta en la liquidación o se devuelve después.') + '</small>'
          : fz.paga == null ? '<small class="hd-tot-nota">Fianza: no consta.</small>' : '<small class="hd-tot-nota">' + esc(fz.nota || 'Sin fianza: la reserva queda confirmada al aceptar.') + '</small>');
    } else {
      tot = '<div><span>Total servicios' + ast + '</span><b>' + euros(d.total) + '</b></div>' +
        (fz.pagada && fz.descontar ? '<div><span>Fianza ya pagada</span><span>− ' + euros(fz.importe) + '</span></div>' : '') +
        '<div class="hd-pend"><b>A pagar</b><b>' + euros(aPagar(d)) + '</b></div>' +
        (fz.pagada && !fz.descontar ? '<small class="hd-tot-nota">La fianza no se descuenta: se devuelve después.</small>' : '');
    }
    var pie = '';
    if (liq) pie = '<div class="hd-pie">' + (d.piePago ? esc(d.piePago).replace('{dias}', esc(d.diasPago)).replace('{casa}', esc(nombreCasa)).replace('{iban}', iban)
      : 'Ingreso en los ' + esc(d.diasPago) + ' días siguientes al evento, en la cuenta ' + iban + '.') + '<br><span>Cantidades realmente servidas, revisadas por el gestor.</span></div>';
    else if (fz.paga && iban) pie = '<div class="hd-pie">Fianza: ingreso en los 7 días siguientes a la aceptación, en la cuenta ' + iban + ', concepto «Fianza – ' + esc(d.grupo) + ' – ' + legible(d.entrada) + '».</div>';
    var ent = [d.entidad, d.cif].filter(Boolean).map(esc).join(' · ') || '—'; if (d.direccion) ent += '<br>' + esc(d.direccion);
    function hora(h) { return d.horaConfirmada === 'No' ? ', hora por confirmar' : h ? ', ' + esc(h) : ''; }
    var sello = TITULO[d.modo].toUpperCase() + conVer + (d.borrador ? ' · BORRADOR' : '');
    var ref = ace ? 'aceptado el ' + legible(d.el) + (d.nombre ? ' por ' + esc(d.nombre) : '') : d.borrador ? 'sin emitir · ' + legible(d.el) : 'emitido el ' + legible(d.el);
    return '<div class="hoja-doc' + (d.borrador ? ' borrador' : '') + '">' + (d.borrador ? '<div class="hd-agua" aria-hidden="true"></div>' : '') +  // 2.16.0: marca de agua
      '<div class="hd-cab"><div><div class="hd-casa">' + esc(nombreCasa) + '</div>' + (dir1 ? '<div class="hd-dir">' + dir1 + '</div>' : '') + (dir2 ? '<div class="hd-dir">' + dir2 + '</div>' : '') + '</div>' +
      '<div class="hd-tit"><div>Hoja de estancia</div><span class="hd-sello' + (d.borrador ? ' borr' : liq ? ' liq' : ace ? ' acep' : act ? ' act' : '') + '">' + sello + '</span><small>Ref. ' + esc(d.ref) + ' · ' + ref + '</small>' +
      (d.sustituye && !ace ? '<small>Sustituye a la versión ' + esc(d.sustituye.version) + ' del ' + legible(d.sustituye.el) + '</small>' : '') + '</div></div>' +
      '<div class="hd-datos"><div><small>Grupo</small><b>' + esc(d.grupo) + '</b></div>' +
      '<div><small>Responsable</small>' + (esc([d.responsable, d.telefono].filter(Boolean).join(' · ')) || '—') + '</div>' +
      '<div><small>Entrada</small>' + esc(larga(d.entrada)) + hora(d.horaEntrada) + '</div><div><small>Salida</small>' + esc(larga(d.salida)) + hora(d.horaSalida) + '</div>' +
      '<div><small>Personas</small>' + esc(pers.join(' · ')) + '</div><div><small>Entidad, CIF y domicilio</small>' + ent + '</div></div>' +
      (!liq && d.horarios ? '<div class="hd-horarios"><b>Horarios de la Casa:</b> desayuno ' + esc(hCorta(d.horarios.desayuno)) + ' · comida ' + esc(hCorta(d.horarios.comida)) + ' · cena ' + esc(hCorta(d.horarios.cena)) + '. <span>Si el grupo necesita otros horarios, indíquelo en observaciones.</span></div>' : '') +
      (d.completado ? '<p class="hd-aviso">Copia completada después. El importe y lo económico son lo firmado; el grupo, el contacto y la entidad se añadieron al completarla' + (d.antiguo ? ', igual que las fechas y los servicios por día (orientativos)' : '') + '.</p>' : '') +
      ((d.servicios || []).length ? '' : '<p class="hd-aviso">Todavía no hay servicios apuntados para esta reserva.</p>') +
      '<h4>' + (liq ? 'Servicios por día' : 'Servicios previstos por día') + '</h4><table class="hd-tabla"><tr><th class="l">Día</th>' + COMIDAS.map(function (c) { return '<th>' + c + '</th>'; }).join('') + '<th>Noche</th><th class="l">Salas</th></tr>' + filas + '</table>' +
      '<h4>' + (liq ? 'Importe' : ace ? 'Importe aceptado' : 'Importe previsto') + '</h4><table class="hd-tabla"><tr><th class="l">Concepto</th><th class="r">Unidades</th><th class="r">Precio</th><th class="r">Importe</th></tr>' +
      (d.lineas || []).map(function (l) {
        var imp = l.incluido ? 'incluido' : l.imp == null ? (l.soloImporte ? 'a consultar' : '—') : euros(l.imp);
        return l.soloImporte ? '<tr><td class="l" colspan="3">' + esc(l.txt) + '</td><td class="r">' + imp + '</td></tr>'
          : '<tr><td class="l">' + esc(l.txt) + '</td><td class="r">' + esc(l.u) + '</td><td class="r">' + (l.incluido ? 'incluido' : euros(l.p)) + '</td><td class="r">' + imp + '</td></tr>';
      }).join('') + ((d.lineas || []).length ? '' : '<tr><td class="l" colspan="4">—</td></tr>') + '</table>' +
      '<div class="hd-fin">' + condHtml + '<div class="hd-tot">' + tot + nota + '</div></div>' + pie +
      '<div class="hd-doc-nombre">Hoja de estancia · ' + TITULO[d.modo] + (conVer ? ' v' + d.version : '') + ' · ' + esc(nombreCasa) + '</div></div>';
  }

  /** 2.18.0: ¿dicen lo mismo dos hojas? Fechas, horas, personas, servicios, precios y fianza (no cuentan contacto, entidad ni textos). Igual que claveHoja_ del puente. */
  function clave(d) {
    var px = d.pax || {}, fz = d.fianza || {};
    return JSON.stringify([d.entrada, d.salida, d.horaConfirmada === 'No' ? 'No' : (d.horaEntrada || '') + '-' + (d.horaSalida || ''), [px.adultos || 0, px.ninos || 0, px.bebes || 0],
      (d.servicios || []).map(function (x) { return x.join('|'); }).sort(), (d.lineas || []).map(function (l) { return [l.txt, l.u, l.p == null ? null : +l.p, l.imp == null ? null : +l.imp]; }), +d.total || 0, fz.paga ? +fz.importe || 0 : 'No']);
  }
  function igual(a, b) { return !!a && !!b && clave(a) === clave(b); }

  /** Condiciones que acompañaban a un presupuesto enviado (sin firmar). */
  function condicionesVistas(c, d) {
    if (!c) return '';
    if (d && d.diseno === 2) return contrato({ casa: d.casa, ref: d.ref, estado: 'Enviadas con el presupuesto' + (d.version ? ' · versión ' + d.version : ''), consentimiento: c.consentimiento, soloLeer: true,
      bloques: (c.bloques || []).map(function (b) { return { t: b.t, html: esc(b.x).replace(/\{[a-z_]+\}/g, '________') }; }) });
    var con = c.consentimiento || {};
    function p(t) { return esc(t).replace(/\{[a-z_]+\}/g, '________'); }
    return '<div class="hoja-doc contrato-doc salto-doc">' + (c.bloques || []).map(function (b) { return b.t === 'h' ? '<h3 class="ct-h">' + p(b.x) + '</h3>' : b.t === 'c' ? '<h4 class="ct-c">' + p(b.x) + '</h4>' : '<p' + (b.t === 'd' ? ' class="ct-d"' : '') + '>' + p(b.x) + '</p>'; }).join('') +
      '<h3 class="ct-h">INFORMACIÓN SOBRE PROTECCIÓN DE DATOS</h3>' + [con.datos, con.imagenes && '☐ ' + con.imagenes, con.comunicaciones && '☐ ' + con.comunicaciones].filter(Boolean).join('\n').split(/\n+/).map(function (t) { return '<p>' + esc(t) + '</p>'; }).join('') + '</div>';
  }

  /** Formulario tal como lo envió el grupo. */
  function formulario(d) {
    if (d.diseno === 2) return formularioNuevo(d);
    var f = d.formulario || {}, c = f.contacto || {}, g = f.grupo || {}, p = f.personas || {}, h = f.habitaciones || {}, hz = f.horas || {}, por = {};
    (f.servicios || []).forEach(function (x) { (por[x.fecha] = por[x.fecha] || []).push(x.servicio + ' ' + x.total); });
    (f.salas || []).forEach(function (x) { (por[x.fecha] = por[x.fecha] || []).push(x.sala); });
    function kv(k, v) { return '<tr><td class="l"><b>' + k + '</b></td><td class="l">' + (esc(v) || '—') + '</td></tr>'; }
    return '<div class="hoja-doc"><div class="hd-cab"><div class="hd-casa">Formulario del grupo · v' + esc(d.version) + '</div><div class="hd-tit"><small>Recibido el ' + legible(d.el) + ' ' + esc(String(d.el || '').slice(11, 16)) + '</small></div></div>' +
      '<h4>' + esc(d.grupo) + '</h4><table class="hd-tabla">' + kv('Fechas', legible(d.entrada) + ' ' + (hz.entrada || '') + ' → ' + legible(d.salida) + ' ' + (hz.salida || '')) + kv('Contacto', [c.responsable, c.telefono, c.email].filter(Boolean).join(' · ')) +
      kv('Entidad', [g.entidad, g.cif, g.direccion, g.representante, g.cargo].filter(Boolean).join(' · ')) + kv('Personas', (p.adultos || 0) + ' adultos · ' + (p.ninos || 0) + ' niños · ' + (p.bebes || 0) + ' bebés') +
      kv('Habitaciones', [h.matrimonios && h.matrimonios + ' matrimonios', h.comparten && h.comparten + ' compartidas', h.individual && h.individual + ' individuales', h.literas && h.literas + ' en literas', h.movilidad && h.movilidad + ' con movilidad reducida', h.observaciones,
        (h.eleccion || []).length && 'elegidas: ' + h.eleccion.map(function (a) { return a.habitacion + ' (' + a.personas + ')'; }).join(', ')].filter(Boolean).join(' · ')) +
      kv(/^[A-Z]{1,2}$/.test(((f.alergias || [])[0] || {}).persona || 'A') ? 'Alergias (anónimas)' : 'Alergias', d.archivado ? 'Archivadas el ' + legible(d.archivado) : (f.alergias || []).map(function (a) { return a.persona + ': ' + (a.alergenos || []).concat(a.otras ? [a.otras] : []).join(', '); }).join(' · ')) + '</table>' +
      '<h4>Servicios por día</h4><table class="hd-tabla">' + Object.keys(por).sort().map(function (t) { return kv(corto(t), por[t].join(' · ')); }).join('') + '</table></div>';
  }
  // ================= 2.21.0 · PLANTILLA ÚNICA =================
  /** Cabecera, cuerpo y pie iguales en todos los documentos. o: { titulo, estado (líneas ya en HTML), casa, cuerpo, pie, borrador }. Cada hijo del cuerpo es un bloque que no se parte (salvo las tablas, por filas). */
  function marco(o) {
    var c = o.casa || {}, nom = c.nombre || 'Casa de Espiritualidad María Madre', m = /^(.+?)\s+(María Madre)$/.exec(nom);
    var dir = [[c.direccion, c.cp_ciudad], [c.telefono, c.cif && 'CIF ' + c.cif], [c.email]].map(function (l) { return l.filter(Boolean).map(esc).join(' · '); }).filter(Boolean).join('<br>');
    return '<div class="nd">' + (o.borrador ? '<div class="nd-agua" aria-hidden="true"></div>' : '') +
      '<div class="nd-cab"><div class="nd-marca"><img src="icons/icon-192.png" alt=""><div>' + (m ? '<div class="nd-casa1">' + esc(m[1]) + '</div><div class="nd-casa2">' + esc(m[2]) + '</div>' : '<div class="nd-casa2">' + esc(nom) + '</div>') +
      (dir ? '<div class="nd-dir">' + dir + '</div>' : '') + '</div></div><div class="nd-tit"><h1 class="nd-t">' + esc(o.titulo) + '</h1><div class="nd-estado">' + (o.estado || []).filter(Boolean).join('<br>') + '</div></div></div>' +
      '<div class="nd-cuerpo">' + o.cuerpo + '</div><div class="nd-pie"><span>' + esc(nom + ' · ' + (o.pie || o.titulo)) + '</span><span class="nd-num"></span></div></div>';
  }
  function h2(t) { return '<h2 class="nd-h">' + t + '</h2>'; }
  /** Datos de la cabecera: [[etiqueta, valor en HTML, ancho]]. */
  function datos(l) { return '<div class="nd-datos">' + l.filter(Boolean).map(function (x) { return '<div' + (x[2] ? ' class="nd-ancho"' : '') + '><small>' + x[0] + '</small><b>' + (x[1] || '—') + '</b></div>'; }).join('') + '</div>'; }
  /** cab: [[texto, 'l' | 'r' | '']]; filas: [[celdas en HTML]]. */
  function tabla(cab, filas, total) {
    function cl(i) { return cab[i][1] ? ' class="' + cab[i][1] + '"' : ''; }
    function fila(f, t) { return '<tr' + (t ? ' class="nd-total"' : '') + '>' + f.map(function (x, i) { return '<td' + cl(i) + '>' + x + '</td>'; }).join('') + '</tr>'; }
    return '<table class="nd-tabla"><thead><tr>' + cab.map(function (c, i) { return '<th' + cl(i) + '>' + c[0] + '</th>'; }).join('') + '</tr></thead><tbody>' + filas.map(function (f) { return fila(f); }).join('') + (total ? fila(total, true) : '') + '</tbody></table>';
  }
  function kv(filas) { return '<table class="nd-tabla nd-kv"><tbody>' + filas.filter(function (f) { return f && f[1]; }).map(function (f) { return '<tr><td class="l">' + f[0] + '</td><td class="l">' + f[1] + '</td></tr>'; }).join('') + '</tbody></table>'; }

  /** 2.40.0: dónde pedir otros horarios de comida. Antes de firmar, en la firma; en lo demás, a la Casa. Sin la marca «avisoHor» (lo emitido antes), la frase de siempre. */
  function otrosHorarios(d) {
    return !d.avisoHor ? 'Si necesitáis otros, indicadlo en observaciones.' : d.avisoHor === 'firma' && d.modo === 'presupuesto' ? 'Si necesitáis otros, indicadlo en observaciones al firmar.' : 'Si necesitáis otros, avisad a la Casa.';
  }
  /** 2.28.0: fila «Total» de los servicios, por columnas. Solo en los documentos hechos desde esta versión (lo emitido antes no cambia). */
  var DESDE_TOTALES = '2026-12-22 21:00';
  function totalServicios(d, m) {
    if (!d.borrador && !(String(d.el || '') >= DESDE_TOTALES)) return null;
    var dd = dias(d.entrada, d.salida);
    if (dd.length < 2) return null;
    return ['<b>Total</b>'].concat(COMIDAS.concat(['Noche']).map(function (sv) {
      var a = 0, n = 0, b = 0;
      dd.forEach(function (t) { var x = m[t + '|' + sv]; if (x) { a += +x[2] || 0; n += +x[3] || 0; b += +x[4] || 0; } });
      return a || n || b ? '<b>' + a + '</b>' + (n ? ' <small>+ ' + pl(n, 'niño', 'niños') + '</small>' : '') + (b ? ' <small>+ ' + pl(b, 'bebé', 'bebés') + '</small>' : '') : '—';
    }), [(function () { var k = dd.filter(function (t) { return SALAS.some(function (s) { return m[t + '|' + s]; }); }).length; return k ? pl(k, 'día', 'días') : '—'; })()]);
  }
  /** Presupuesto, presupuesto aceptado y liquidación. */
  function hojaNueva(d) {
    var liq = d.modo === 'liquidacion', ace = d.modo === 'aceptado', cond = d.cond || {}, fz = d.fianza || {}, px = d.pax || {}, casa = d.casa || {}, g = cond.gratis || 4, menores = !!(px.ninos || px.bebes);
    var m = {}; (d.servicios || []).forEach(function (x) { m[x[0] + '|' + x[1]] = x; });
    function celda(t, sv) { var x = m[t + '|' + sv]; return x && (x[2] || x[3] || x[4]) ? x[2] + (x[3] ? ' <small>+ ' + pl(x[3], 'niño', 'niños') + '</small>' : '') + (x[4] ? ' <small>+ ' + pl(x[4], 'bebé', 'bebés') + '</small>' : '') : '—'; }
    var pers = []; if (px.adultos || !menores) pers.push(pl(px.adultos || 0, 'adulto', 'adultos')); if (px.ninos) pers.push(pl(px.ninos, 'niño', 'niños')); if (px.bebes) pers.push(pl(px.bebes, 'bebé', 'bebés'));
    var iban = casa.iban ? '<b class="iban">' + esc(casa.iban) + '</b>' : '', concepto = ' – ' + esc(d.grupo) + ' – ' + legible(d.entrada) + '».';
    function dia(t, h) { return esc(corto(t) + '/' + String(t).slice(0, 4)) + (d.horaConfirmada === 'No' ? ' · hora por confirmar' : h ? ' · ' + esc(h) : ''); }
    var ent = [d.entidad, d.cif && 'CIF ' + d.cif, d.direccion].filter(Boolean).map(esc).join(' · ');
    var cuando = d.borrador ? 'Borrador · sin validar' : (ace ? 'Aceptado' : liq ? 'Emitida' : 'Emitido') + ' el ' + legible(d.el) + (ace ? (d.nombre ? '<br>por ' + esc(d.nombre) : '') : d.version ? ' · versión ' + esc(d.version) : '');
    var cuerpo = datos([['Grupo', esc(d.grupo)], ['Responsable', esc(d.responsable)], ['Teléfono', esc(d.telefono)], ['Entrada', dia(d.entrada, d.horaEntrada)], ['Salida', dia(d.salida, d.horaSalida)], ['Personas', pers.map(function (x) { return '<span class="nd-nw">' + esc(x) + '</span>'; }).join(' · ')], ent && ['Entidad', ent, 1]]) +
      (d.servicios && d.servicios.length ? '' : '<div class="nd-aviso">Todavía no hay servicios apuntados para esta reserva.</div>') +
      h2(liq ? 'Servicios prestados' : 'Servicios previstos') +
      tabla([['Día', 'l']].concat(COMIDAS.map(function (c) { return [c, '']; }), [['Noche', ''], ['Salas', 'l']]), dias(d.entrada, d.salida).map(function (t) {
        return ['<b class="nd-nw">' + esc(corto(t)) + '</b>'].concat(COMIDAS.concat(['Noche']).map(function (s) { return celda(t, s); }), [SALAS.filter(function (s) { return m[t + '|' + s]; }).join(', ') || '—']);
      }), totalServicios(d, m)) +
      (!liq && d.horarios ? '<div class="nd-nota">Horarios de la Casa: desayuno ' + esc(hCorta(d.horarios.desayuno)) + ' · comida ' + esc(hCorta(d.horarios.comida)) + ' · cena ' + esc(hCorta(d.horarios.cena)) + '. ' + otrosHorarios(d) + '</div>' : '') +
      h2(liq ? 'Importe' : 'Importe previsto') +
      tabla([['Concepto', 'l'], ['Unidades', 'r'], ['Precio', 'r'], ['Importe', 'r']], (d.lineas || []).length ? d.lineas.map(function (l) {
        return [esc(l.txt), esc(l.u), l.incluido ? 'incluido' : euros(l.p), l.incluido ? 'incluido' : l.imp == null ? '—' : euros(l.imp)];
      }) : [['—', '', '', '']]);
    var txt = [liq ? 'Cantidades realmente servidas, revisadas por la Casa.' : 'Es una valoración inicial. El importe definitivo será el de la liquidación, según los servicios realmente prestados.',
      menores && 'Niños de 0 a ' + g + ' años: gratis. De ' + (+g + 1) + ' a ' + (cond.adulto - 1) + ' años: precio de niño. A partir de ' + cond.adulto + ' años: como adulto.',
      cond.soloUso != null && 'Solo uso de la casa (calefacción, luz, agua…): ' + euros(cond.soloUso) + ' por persona.',
      cond.cerrado && 'Precio cerrado por persona y noche (incluye comidas, alojamiento y salas): adulto ' + euros(cond.cerrado.a) + (menores ? '; niño ' + euros(cond.cerrado.n) : '') + '.',
      cond.texto && esc(cond.texto)].filter(Boolean).join('<br>');
    var ast = d.notaAst ? '*' : '', nota = d.notaAst ? '<small>' + esc(d.notaAst) + '</small>' : '', tot;
    function fila(a, b, c) { return '<div' + (c ? ' class="' + c + '"' : '') + '><span>' + a + '</span><span>' + b + '</span></div>'; }
    if (liq) tot = fila('Total servicios' + ast, euros(d.total)) + (fz.pagada && fz.descontar ? fila('Fianza ya pagada', '− ' + euros(fz.importe)) : '') + fila('A pagar', euros(aPagar(d)), 'nd-gordo nd-raya') + (fz.pagada && !fz.descontar ? '<small>La fianza no se descuenta: se devuelve después.</small>' : '');
    else tot = fila((ace ? 'Total aceptado' : 'Total previsto') + ast, euros(d.total), 'nd-gordo') + (fz.paga ? fila('Fianza', euros(fz.importe)) : '<small>' + esc(fz.nota || 'Sin fianza.') + '</small>');
    cuerpo += '<div class="nd-fin' + (liq ? ' nd-fin-solo' : '') + '">' + (liq ? '' : '<div class="nd-caja"><b>Condiciones</b>' + txt + '</div>') + '<div class="nd-tot">' + tot + nota + '</div></div>';  // 2.37.0: la liquidación sin «Condiciones»
    if (liq) cuerpo += '<div class="nd-pago"><b>Cómo pagar</b>' + (aPagar(d) > 0 ? (d.piePago ? esc(d.piePago).replace('{dias}', esc(d.diasPago)).replace('{casa}', esc(casa.nombre || 'la Casa')).replace('{iban}', iban)
      : 'Ingreso en los ' + esc(d.diasPago) + ' días siguientes al evento, en la cuenta ' + iban + '.') + ' Concepto: «Liquidación' + concepto + ' Cuando hagáis el ingreso, enviadnos el justificante por el enlace del pago o respondiendo a nuestro mensaje.' : 'No queda nada por pagar.') + '</div><div class="nd-gracias">Gracias por vuestra estancia. ¡Hasta pronto!</div>';
    else if (fz.paga && iban) cuerpo += '<div class="nd-pago"><b>Fianza: ' + euros(fz.importe) + '</b>Ingreso en los 7 días siguientes a la aceptación, en la cuenta ' + iban + '. Concepto: «Fianza' + concepto + ' ' + esc(String(fz.nota || '').replace(/^Se paga al aceptar\.\s*/, '')) + '</div>';
    return marco({ titulo: TITULO[d.modo], casa: casa, borrador: d.borrador, cuerpo: cuerpo,
      estado: [cuando, d.sustituye && !ace && !d.borrador ? 'Sustituye a la versión ' + esc(d.sustituye.version) + ' del ' + legible(d.sustituye.el) : '', d.numero ? 'Nº ' + esc(d.numero) + (d.version > 1 && !d.borrador ? '-v' + esc(d.version) : '') : 'Ref. ' + esc(d.ref)] });  // 2.30.0: numeración
  }

  /**
   * Condiciones. o: { casa, ref, estado, bloques: [{ t, html }], observaciones, consentimiento, imagenes, comunicaciones (true/false), firmante, cargo,
   * firma (trazo), archivada, nombre, dni, cargoCliente, firmadoEl (ya legible), suelto (dentro de otra pantalla), soloLeer (sin firmas) }.
   */
  function contrato(o) {
    var c = o.consentimiento || {}, fechaDoc = '', cuerpo = '';
    (o.bloques || []).forEach(function (b, i) {
      if (b.t === 'h' && i === 0 && !o.suelto) return;  // el título ya va en la cabecera
      if (b.t === 'd' && !o.suelto && !fechaDoc) { fechaDoc = b.html; return; }
      cuerpo += b.t === 'h' ? h2(b.html) : b.t === 'c' ? '<h2 class="nd-h nd-art">' + b.html + '</h2>' : b.t === 'd' ? '<p style="text-align:right">' + b.html + '</p>' : '<p>' + b.html + '</p>';
    });
    if (o.observaciones) cuerpo += '<h2 class="nd-h nd-art">Observaciones del grupo</h2><p>' + esc(o.observaciones) + '</p>';
    if (!o.soloLeer) {
      var img = o.firma ? '<img alt="Firma" src="' + srcFirma(o.firma) + '">'
        : o.archivada ? 'Firma archivada. Está en el PDF firmado de Drive.' : '';
      cuerpo += '<div class="nd-firmas"><div><small>Por la Casa</small><div class="nd-firma"><img alt="Sello de la Administración diocesana" src="img/sello-economo.png"></div><b>' + esc(o.firmante || '') + '</b><br>' + esc(o.cargo || '') + '</div>' +
        '<div><small>Por el grupo</small><div class="nd-firma">' + img + '</div>' + (o.nombre ? '<b>' + esc(o.nombre) + '</b>' : '') + ([o.dni && 'DNI ' + o.dni, o.cargoCliente].some(Boolean) ? '<br>' + [o.dni && 'DNI ' + o.dni, o.cargoCliente].filter(Boolean).map(esc).join(' · ') : '') +
        (o.firmadoEl ? '<br>Firmado en línea el ' + esc(o.firmadoEl) : '') + '</div></div>';
    }
    cuerpo += h2('Información completa sobre protección de datos') + String(c.datos || '').split(/\n+/).filter(Boolean).map(function (p) { return '<p class="nd-prot">' + esc(p).replace(/^([^:.]{3,28}:)/, '<b>$1</b>') + '</p>'; }).join('');
    function casilla(t, si) { return t ? '<div class="nd-casilla"><i' + (si ? ' class="si"' : '') + '></i><span>' + esc(t) + (o.firmadoEl ? ' <b>' + (si ? 'Sí' : 'No') + '.</b>' : '') + '</span></div>' : ''; }
    if (c.imagenes || c.comunicaciones) cuerpo += h2('Autorizaciones') + casilla(c.imagenes, o.imagenes) + casilla(c.comunicaciones, o.comunicaciones);
    if (c.autorizacion) cuerpo += '<p style="margin-top:8px"><b>Declaración:</b> ' + esc(c.autorizacion) + '</p>';
    if (o.suelto) return '<div class="nd nd-suelto">' + cuerpo + '</div>';
    return marco({ titulo: 'Condiciones', pie: 'Condiciones de la reserva', casa: o.casa, estado: [esc(o.estado || ''), fechaDoc, o.ref ? 'Ref. ' + esc(o.ref) : ''], cuerpo: cuerpo });
  }

  /** Plano de habitaciones. celda(x) → { cls, txt } para el número x. */
  function planoDoc(filas, celda) {
    function c(x) {
      if (typeof x === 'string') return '<div class="esc"' + (x === 'ESCALERAS' ? ' style="grid-column:span 2"' : '') + '>' + (x === 'ESCALERAS' ? 'ESCAL.' : 'ESC.') + '</div>';
      var z = celda(x); return '<div class="' + (z.cls || '') + '"><b>' + x + '</b><span>' + (z.txt || '&nbsp;') + '</span></div>';
    }
    return '<div class="nd-plano"><div class="nd-fila">' + filas[0].map(c).join('') + '</div><div class="nd-pas">PASILLO</div><div class="nd-fila">' + filas[1].map(c).join('') + '</div></div>';
  }

  /**
   * Formulario tal como lo envió el grupo: la misma hoja para su copia y para el historial de la Casa.
   * extra (solo en la copia del grupo): { plano, presupuesto (HTML), nota, estado, dni }.
   */
  function formularioNuevo(d, extra) {
    extra = extra || {};
    var f = d.formulario || {}, c = f.contacto || {}, g = f.grupo || {}, p = f.personas || {}, h = f.habitaciones || {}, hz = f.horas || {}, por = {}, el = (h.eleccion || []).slice().sort(function (a, b) { return a.habitacion - b.habitacion; });
    (f.servicios || []).forEach(function (x) { (por[x.fecha] = por[x.fecha] || {})[x.servicio] = x.total; });
    (f.salas || []).forEach(function (x) { var o = por[x.fecha] = por[x.fecha] || {}; (o.salas = o.salas || []).push(x.sala); });
    var pers = [pl(p.adultos || 0, 'adulto', 'adultos')]; if (p.ninos) pers.push(pl(p.ninos, 'niño', 'niños')); if (p.bebes) pers.push(pl(p.bebes, 'bebé', 'bebés'));
    var al = (f.alergias || []).filter(function (a) { return (a.alergenos || []).length || a.otras; }), n = el.reduce(function (s, a) { return s + a.personas; }, 0);
    var cuerpo = datos([['Grupo', esc(d.grupo)], ['Responsable', esc(c.responsable)], ['Teléfono', esc(c.telefono)], ['Entrada', esc(corto(d.entrada) + '/' + d.entrada.slice(0, 4)) + (hz.entrada ? ' · ' + esc(hz.entrada) : '')], ['Salida', esc(corto(d.salida) + '/' + d.salida.slice(0, 4)) + (hz.salida ? ' · ' + esc(hz.salida) : '')], ['Personas', pers.map(function (x) { return '<span class="nd-nw">' + esc(x) + '</span>'; }).join(' · ')]]) +
      kv([['Correo', esc(c.email)], ['Representante', esc([g.representante, g.cargo].filter(Boolean).join(' · '))], extra.dni && ['DNI', extra.dni], ['Entidad', esc([g.entidad, g.cif && 'CIF ' + g.cif, g.direccion].filter(Boolean).join(' · '))]]) +
      h2('Servicios y salas') + tabla([['Día', 'l']].concat(COMIDAS.map(function (x) { return [x, '']; }), [['Noche', ''], ['Salas', 'l']]), dias(d.entrada, d.salida).map(function (t) {
        var o = por[t] || {}; return ['<b class="nd-nw">' + esc(corto(t)) + '</b>'].concat(COMIDAS.concat(['Noche']).map(function (s) { return o[s] ? esc(o[s]) : '—'; }), [esc((o.salas || []).join(', ')) || '—']);
      })) +
      h2('Alergias e intolerancias') + (d.archivado ? '<p>Archivadas el ' + legible(d.archivado) + '.</p>' : al.length ? al.map(function (a) { return '<div><b>' + (/^[A-Z]{1,2}$/.test(a.persona) ? 'Persona ' : '') + esc(a.persona) + ':</b> ' + esc((a.alergenos || []).concat(a.otras ? [a.otras] : []).join(', ')) + '</div>'; }).join('') : '<p>Ninguna.</p>');
    if (f.servicios && f.servicios.some(function (x) { return x.servicio === 'Noche'; }) || el.length || h.observaciones && !f.horarioEspecial) {
      cuerpo += h2('Habitaciones') + '<p>' + (el.length ? el.map(function (a) { return '<b>' + a.habitacion + '</b> (' + a.personas + ')'; }).join(' · ') + ' — ' + pl(n, 'persona', 'personas') + ' en ' + pl(el.length, 'habitación', 'habitaciones') + '. Es una propuesta: la Casa la revisa y confirma.' : 'Sin indicar: reparte la Casa.') + '</p>' + (extra.plano || '') +
        (h.observaciones && !f.horarioEspecial ? '<p><b>Observaciones:</b> ' + esc(h.observaciones) + '</p>' : '');
    }
    // 2.40.0: apartado propio, también en Día / sala (lo recibido antes conserva su sitio)
    if (f.horarioEspecial && (h.observaciones || f.horarioEspecial === 'Sí')) cuerpo += h2('Observaciones') + '<p>' + (f.horarioEspecial === 'Sí' ? '<b>Necesitan un horario especial de comidas.</b> ' : '') + esc(h.observaciones) + '</p>';
    cuerpo += extra.presupuesto || '';
    if (extra.nota) cuerpo += '<div class="nd-nota">' + extra.nota + '</div>';
    return marco({ titulo: 'Formulario', pie: 'Formulario del grupo', casa: d.casa, cuerpo: cuerpo, estado: extra.estado || ['Recibido el ' + legible(d.el) + ' ' + esc(String(d.el || '').slice(11, 16)), 'Versión ' + esc(d.version)] });
  }

  // ================= 2.21.0 · UN SOLO PDF =================
  var HTML2PDF_URL = 'https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js', carga = null;
  function cargarPdf() {
    if (window.html2pdf) return Promise.resolve(window.html2pdf);
    if (carga) return carga;
    carga = new Promise(function (ok, mal) {
      var s = document.createElement('script');
      s.src = HTML2PDF_URL; s.crossOrigin = 'anonymous';
      s.onload = function () { window.html2pdf ? ok(window.html2pdf) : mal(new Error('No se pudo preparar el PDF.')); };
      s.onerror = function () { carga = null; s.remove(); mal(new Error('No se pudo cargar el programa de PDF. Comprueba la conexión.')); };
      document.head.appendChild(s);
    });
    return carga;
  }
  function letras() {  // las letras tienen que estar antes de medir las páginas
    if (!document.fonts || !document.fonts.load) return Promise.resolve();
    return Promise.all(['400 15px "MM Texto"', '700 15px "MM Texto"', '400 15px "MM Titulo"', '700 15px "MM Titulo"'].map(function (f) { return document.fonts.load(f, 'áñ€'); })).catch(function () {});
  }
  /** Reparte un documento en páginas A4: cabecera y pie en todas; una tabla larga sigue en la siguiente con sus títulos; un título nunca se queda solo al final. */
  function repartir(nd, taller, junto) {
    var cab = nd.querySelector('.nd-cab'), pie = nd.querySelector('.nd-pie'), agua = nd.querySelector('.nd-agua'), pags = [], C = null;
    function nueva() {
      var p = document.createElement('div'); p.className = 'nd nd-pag' + (junto ? ' nd-junto' : '') + (pags.length ? ' nd-sigue' : ''); if (agua) p.appendChild(agua.cloneNode(true)); p.appendChild(cab.cloneNode(true));
      C = document.createElement('div'); C.className = 'nd-cuerpo'; p.appendChild(C); p.appendChild(pie.cloneNode(true)); taller.appendChild(p); pags.push(p);
    }
    function lleno() { return C.scrollHeight > C.clientHeight + 0.5; }
    function saltar() {  // a otra página, llevándose los títulos que se quedarían solos
      var tit = []; while (C.lastElementChild && C.lastElementChild.classList.contains('nd-h') && C.children.length > 1) { tit.unshift(C.lastElementChild); C.removeChild(C.lastElementChild); }
      nueva(); tit.forEach(function (t) { C.appendChild(t); });
    }
    nueva();
    Array.prototype.slice.call(nd.querySelector('.nd-cuerpo').cloneNode(true).children).forEach(function (b) {
      C.appendChild(b); if (!lleno()) return;
      C.removeChild(b);
      if (b.tagName === 'TABLE') {
        var filas = Array.prototype.slice.call(b.tBodies[0].rows), t = null;
        var abrir = function () { t = b.cloneNode(false); if (b.tHead) t.appendChild(b.tHead.cloneNode(true)); t.appendChild(document.createElement('tbody')); C.appendChild(t); };
        abrir();
        filas.forEach(function (f) {
          var tb = t.tBodies[0]; tb.appendChild(f); if (!lleno()) return;
          tb.removeChild(f); if (!tb.rows.length) C.removeChild(t);
          saltar(); abrir(); t.tBodies[0].appendChild(f);
        });
      } else { if (C.children.length) saltar(); C.appendChild(b); }
    });
    pags.forEach(function (p, i) { p.querySelector('.nd-num').textContent = 'Página ' + (i + 1) + ' de ' + pags.length; });
    return pags;
  }
  /** Si por poco no cabe, se aprietan los espacios (nunca la letra) cuando así se ahorra una página. */
  function paginar(nd, taller) {
    var a = repartir(nd, taller), b;
    if (a.length === 1) return a;
    b = repartir(nd, taller, true);
    (b.length < a.length ? a : b).forEach(function (p) { p.remove(); });
    return b.length < a.length ? b : a;
  }
  /** Hace el PDF de uno o varios documentos seguidos. Lo emitido con el diseño anterior sale con aquel diseño (clase: su maquetación). Devuelve el objeto jsPDF. */
  function pdf(html, clase) {
    return Promise.all([cargarPdf(), letras()]).then(function (x) {
      var html2pdf = x[0], cont = document.createElement('div'); cont.innerHTML = html;
      var opt = { margin: 0, image: { type: 'jpeg', quality: 0.9 }, html2canvas: { scale: 2, useCORS: true, backgroundColor: '#ffffff', logging: false, scrollX: 0, scrollY: 0 }, jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }, pagebreak: { mode: [] } };
      if (!cont.querySelector('.nd')) {
        cont.className = clase || 'pdf-archivo';
        opt.margin = [14, 14, 14, 14]; opt.html2canvas.scale = 1.5;
        opt.pagebreak = { mode: ['css', 'legacy'], avoid: ['.hd-fin', '.ct-firmas', '.hd-pie', '.hd-tabla tr', '.pre-fila', '.cp-junto', '.cp tr'] };
        return html2pdf().set(opt).from(cont).toPdf().get('pdf');
      }
      var taller = document.createElement('div'); taller.className = 'nd-taller'; document.body.appendChild(taller);
      var pags = [];
      try { Array.prototype.forEach.call(cont.querySelectorAll('.nd'), function (nd) { pags = pags.concat(paginar(nd, taller)); }); } catch (e) { taller.remove(); throw e; }
      var w = html2pdf().set(opt).from(pags[0]).toPdf();
      pags.slice(1).forEach(function (p) { w = w.get('pdf').then(function (doc) { doc.addPage(); }).from(p).toContainer().toCanvas().toPdf(); });
      return w.get('pdf').then(function (doc) { taller.remove(); return doc; }, function (e) { taller.remove(); throw e; });
    });
  }
  function pdfBlob(html, clase) { return pdf(html, clase).then(function (doc) { return doc.output('blob'); }); }
  function base64(blob) { return new Promise(function (ok, mal) { var r = new FileReader(); r.onload = function () { var s = String(r.result), b = s.slice(s.indexOf(',') + 1); b ? ok(b) : mal(new Error('PDF vacío')); }; r.onerror = mal; r.readAsDataURL(blob); }); }
  function bajar(blob, nombre) {
    var u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = String(nombre).replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 90) + '.pdf';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 60000);
  }
  // ---------------- 2.27.0 · Los tres pasos, con «Estáis aquí» (modelo B). Sale antes de la infografía de cada enlace. ----------------
  var PASOS3 = ['Reserva', 'Preparación de la Casa', 'Salida y pago'];
  function tresPasos(n, tareas, seguir) {
    var d = document.createElement('div');
    d.className = 'guia tp'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-labelledby', 'tpTit');
    d.innerHTML = '<div class="guia-img"><div class="fg-marca"><img src="icons/icon-192.png" alt=""><span>Casa de Espiritualidad<br><b>María Madre</b></span></div>' +
      '<h1 id="tpTit">Vuestra estancia, en 3 pasos</h1>' +
      '<ol class="tp-barra">' + PASOS3.map(function (t, i) {
        var e = i + 1 < n ? 'hecho' : i + 1 === n ? 'aqui' : 'luego';
        return '<li class="tp-' + e + '"' + (e === 'aqui' ? ' aria-current="step"' : '') + '><span class="tp-num">' + (e === 'hecho' ? '✓' : i + 1) + '</span><span class="tp-txt">' + esc(t) + '</span>' +
          (e === 'aqui' ? '<span class="tp-marca">▲ Estáis aquí</span>' : '') + '</li>';
      }).join('') + '</ol>' +
      '<div class="tp-ahora"><b>Ahora os toca</b><ul>' + tareas.map(function (t) { return '<li>' + (t && t.h ? t.h : esc(t)) + '</li>'; })  /* 2.29.0: {h} = con negritas */.join('') + '</ul></div></div>' +
      '<div class="guia-pie"><button type="button" class="b-pri">Entendido</button></div>';
    var b = d.querySelector('button');
    b.onclick = function () { d.remove(); document.body.classList.remove('con-guia'); if (seguir) seguir(); };
    document.body.classList.add('con-guia'); document.body.appendChild(d);
    b.focus({ preventScroll: true });
  }

  /** 2.35.0: la firma como imagen, recortada a lo dibujado (con margen) para que salga centrada y entera. */
  function srcFirma(d) {
    var n = String(d || '').match(/-?\d+(\.\d+)?/g) || [], x0 = 600, y0 = 200, x1 = 0, y1 = 0;
    for (var i = 0; i + 1 < n.length; i += 2) { var x = +n[i], y = +n[i + 1]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < x0) { x0 = 0; y0 = 0; x1 = 600; y1 = 200; }
    var m = 8, w = Math.max(x1 - x0, 30) + 2 * m, h = Math.max(y1 - y0, 30) + 2 * m;
    var vx = (x0 + x1) / 2 - w / 2, vy = (y0 + y1) / 2 - h / 2;
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + Math.round(w) + '" height="' + Math.round(h) + '" viewBox="' + vx + ' ' + vy + ' ' + w + ' ' + h + '"><path d="' + esc(d) + '" fill="none" stroke="#123" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    return 'data:image/svg+xml;base64,' + btoa(svg);
  }
  window.DOCS = { srcFirma: srcFirma, hoja: hoja, condicionesVistas: condicionesVistas, formulario: formulario, formularioNuevo: formularioNuevo, contrato: contrato, marco: marco, h2: h2, datos: datos, tabla: tabla, kv: kv, plano: planoDoc,
    cargarPdf: cargarPdf, pdfBlob: pdfBlob, base64: base64, bajar: bajar, aPagar: aPagar, igual: igual, TITULO: TITULO, tresPasos: tresPasos };
})();
