/**
 * Casa María Madre – DOCUMENTOS (documentos.js) · 2.10.0
 * ---------------------------------------------------------------
 * Dibuja las hojas (presupuesto, aceptado, actualizado y liquidación) y el formulario recibido
 * SOLO con los datos de la copia que recibe. No lee la reserva ni los ajustes: así un documento
 * emitido sale siempre igual, aunque después cambie todo lo demás.
 * Lo usan la app de gestores (app.js) y la página del grupo (firma.js).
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
  function condicionesVistas(c) {
    if (!c) return '';
    var con = c.consentimiento || {};
    function p(t) { return esc(t).replace(/\{[a-z_]+\}/g, '________'); }
    return '<div class="hoja-doc contrato-doc salto-doc">' + (c.bloques || []).map(function (b) { return b.t === 'h' ? '<h3 class="ct-h">' + p(b.x) + '</h3>' : b.t === 'c' ? '<h4 class="ct-c">' + p(b.x) + '</h4>' : '<p' + (b.t === 'd' ? ' class="ct-d"' : '') + '>' + p(b.x) + '</p>'; }).join('') +
      '<h3 class="ct-h">INFORMACIÓN SOBRE PROTECCIÓN DE DATOS</h3>' + [con.datos, con.imagenes && '☐ ' + con.imagenes, con.comunicaciones && '☐ ' + con.comunicaciones].filter(Boolean).join('\n').split(/\n+/).map(function (t) { return '<p>' + esc(t) + '</p>'; }).join('') + '</div>';
  }

  /** Formulario tal como lo envió el grupo. */
  function formulario(d) {
    var f = d.formulario || {}, c = f.contacto || {}, g = f.grupo || {}, p = f.personas || {}, h = f.habitaciones || {}, hz = f.horas || {}, por = {};
    (f.servicios || []).forEach(function (x) { (por[x.fecha] = por[x.fecha] || []).push(x.servicio + ' ' + x.total); });
    (f.salas || []).forEach(function (x) { (por[x.fecha] = por[x.fecha] || []).push(x.sala); });
    function kv(k, v) { return '<tr><td class="l"><b>' + k + '</b></td><td class="l">' + (esc(v) || '—') + '</td></tr>'; }
    return '<div class="hoja-doc"><div class="hd-cab"><div class="hd-casa">Formulario del grupo · v' + esc(d.version) + '</div><div class="hd-tit"><small>Recibido el ' + legible(d.el) + ' ' + esc(String(d.el || '').slice(11, 16)) + '</small></div></div>' +
      '<h4>' + esc(d.grupo) + '</h4><table class="hd-tabla">' + kv('Fechas', legible(d.entrada) + ' ' + (hz.entrada || '') + ' → ' + legible(d.salida) + ' ' + (hz.salida || '')) + kv('Contacto', [c.responsable, c.telefono, c.email].filter(Boolean).join(' · ')) +
      kv('Entidad', [g.entidad, g.cif, g.direccion, g.representante, g.cargo].filter(Boolean).join(' · ')) + kv('Personas', (p.adultos || 0) + ' adultos · ' + (p.ninos || 0) + ' niños · ' + (p.bebes || 0) + ' bebés') +
      kv('Habitaciones', [h.matrimonios && h.matrimonios + ' matrimonios', h.comparten && h.comparten + ' compartidas', h.individual && h.individual + ' individuales', h.literas && h.literas + ' en literas', h.movilidad && h.movilidad + ' con movilidad reducida', h.observaciones,
        (h.eleccion || []).length && 'elegidas: ' + h.eleccion.map(function (a) { return a.habitacion + ' (' + a.personas + ')'; }).join(', ')].filter(Boolean).join(' · ')) +
      kv('Alergias (anónimas)', d.archivado ? 'Archivadas el ' + legible(d.archivado) : (f.alergias || []).map(function (a) { return a.persona + ': ' + (a.alergenos || []).concat(a.otras ? [a.otras] : []).join(', '); }).join(' · ')) + '</table>' +
      '<h4>Servicios por día</h4><table class="hd-tabla">' + Object.keys(por).sort().map(function (t) { return kv(corto(t), por[t].join(' · ')); }).join('') + '</table></div>';
  }
  window.DOCS = { hoja: hoja, condicionesVistas: condicionesVistas, formulario: formulario, aPagar: aPagar, igual: igual, TITULO: TITULO };
})();
