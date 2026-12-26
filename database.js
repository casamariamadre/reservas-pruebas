/**
 * Casa María Madre – CAPA DE DATOS DE LA APP (database.js)
 * ---------------------------------------------------------------
 * ÚNICO archivo de la app que sabe dónde están los datos (hoy: Google Sheets,
 * a través del puente de Google Apps Script cuya dirección está en config.js).
 * El resto de la app solo usa estas funciones. Todas son async y devuelven
 * objetos limpios.
 *
 * Para cambiar a otra base de datos: reescribir este archivo con las mismas funciones.
 *
 * Funciones:
 *   DB.conectar({ gestor, clave })        → recuerda quién trabaja
 *   DB.cargarTodo(marca, fresco)          → { reservas, habitaciones, config, ajustes, esAdmin, marca } o { igual: true } si la marca es la última
 *   2.10.1: las funciones que cambian una reserva devuelven { cambio: { id, reserva }, marca, marcaAntes } en vez de «estado»
 *   DB.guardarReserva(reserva, asignaciones) → { id, solapes, estado }
 *     2.38.0: guardarReserva(…, origen, { motivo }, servicios) y guardarServicios(…, { motivo }): cambio con la reserva reabierta
 *   DB.cancelarReserva(id)                → { id, estado }
 *   DB.borrarReserva(id)                  → { id, estado }
 *   DB.guardarServicios(id, servicios, datosGrupo) → { id, lineas, estado }
 *   DB.guardarAjustes(valores)            → { cambios, estado }
 *   DB.probarAviso()                      → { para, via, avisosProgramados, estado? }
 *   DB.regenerarCalendario()              → { eventos, estado }
 *   DB.importarCalendario()               → { importadas, omitidas, estado }
 *   DB.enlaceContrato(id, importe)        → { id, enlace, estado }   (enlace para firmar el contrato desde el móvil)
 *   DB.verContrato(id, importe)           → { firmado, documento, firma?, nombre?, … }
 *   DB.actualizarPresupuesto(id, importe) → { id, enlace, actualizadoEl, version }  (2.8.0: version si ya estaba aceptado)
 *   DB.verComprobante(id)                 → { nombre, tipo, mime, base64, comprobanteEl }
 *   DB.verComprobantePago(id)             → { nombre, tipo, mime, base64, comprobanteEl }
 *   2.10.0 · Documentos emitidos (copias fijas con versión; nunca se sustituyen):
 *   DB.emitirDocumento(id, tipo, { enviado, descontar }) → { emision, datos, enlace, estado }  (tipo: presupuesto | actualizado | liquidacion)
 *   DB.archivarDocumento(idEmision, pdf)  → { nombre, enlace } u { omitido }  (guarda su PDF una sola vez)
 *   DB.verHistorial(id, comprobar)        → { documentos, cambios }
 *   DB.verDocumento(idEmision)            → { tipo, version, el, datos, contrato? }
 *   DB.archivarDatos(ids)                → { archivadas, omitidas, estado }  (2.11.0: la app deja de recibir firma, DNI y alergias)
 *   DB.completarAceptados()               → { completados, sinDatos, estado }  (administración)
 *   DB.leerFirma(enlace) / DB.enviarFirma(enlace, datos) / DB.adjuntarComprobante(enlace, datos)
 *   DB.archivarFirma(enlace, pdf) / DB.adjuntarComprobantePago(enlace, datos) (página pública de firma)
 *   DB.anotar(id, tipo, texto)            → { id, estado }   (bitácora: nota, enlace enviado, presupuesto/contrato/liquidación enviados, señal)
 *   DB.coberturaCocina(fresco)            → { dias: { 'AAAA-MM-DD': [{ turno, estado, cocineras }] } }   (2.14.0: turnos de la app de Menús, solo lectura)
 *   DB.prepararFormulario(id)             → { id, enlace, estado, estado }   (crea el enlace del grupo si no existe)
 *   DB.aplicarFormulario(id, avisoCocina) → { id, estado }   (pasa a la reserva lo que envió el grupo; avisoCocina: horario especial revisado por el gestor)
 *   DB.abrirFormulario(id, abierto)       → { id, estado, estado }
 *   DB.prepararOpinion(id)                → { id, enlace, estado }   (2.24.0: enlace del cuestionario de opinión)
 *   DB.leerOpinion(enlace) / DB.enviarOpinion(enlace, datos) (cuestionario del grupo, sin clave)
 *   Formulario público del grupo (sin clave de gestor, con su enlace):
 *   DB.leerFormulario(enlace)             → { abierto, motivo, reserva, enviado, ajustes, alergenos, salas }
 *   DB.enviarFormulario(enlace, datos)    → { recibido }
 * «estado» es lo mismo que devuelve cargarTodo(), ya actualizado tras el cambio.
 *
 * Errores: se lanza un Error con mensaje en español; err.codigo === 'CLAVE' si la clave
 * no vale y err.red === true si no hay conexión.
 */
(function () {
  'use strict';
  var URL_DATOS = (window.CONFIG || {}).API_URL || '';
  var sesion = { gestor: '', clave: '' };

  function llamar(accion, datos, token) {
    if (!URL_DATOS) return Promise.reject(new Error('Falta la dirección de los datos (API_URL en config.js).'));
    var pet = token ? { token: token, accion: accion, datos: datos || {} } : { clave: sesion.clave, gestor: sesion.gestor, accion: accion, datos: datos || {}, parcial: true };
    return fetch(URL_DATOS, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(pet), redirect: 'follow' })
      .then(function (r) { if (!r.ok) throw new Error('El servidor respondió ' + r.status); return r.json(); })
      .catch(function (e) {
        if (e instanceof TypeError) {
          var x = new Error(navigator.onLine === false ? 'Sin conexión. Revisa la cobertura e inténtalo de nuevo.'
            : 'No se pudo conectar con Google. Revisa que API_URL termine en /exec y que el script esté implementado para «Cualquier usuario».');
          x.red = true; throw x;
        }
        if (e instanceof SyntaxError) throw new Error('Google no devolvió datos válidos. Revisa la implementación del script.');
        throw e;
      })
      .then(function (r) {
        if (!r || !r.ok) { var err = new Error((r && r.error) || 'Error desconocido'); err.codigo = r && r.codigo; throw err; }
        return r.datos || {};
      });
  }

  window.DB = {
    conectar: function (s) { sesion.gestor = String((s && s.gestor) || ''); sesion.clave = String((s && s.clave) || ''); },
    cargarTodo: async function (marca, fresco) { return llamar('inicial', { marca: marca || '', fresco: !!fresco }); },
    guardarReserva: async function (reserva, asignaciones, origen, reapertura, servicios) { return llamar('guardarReserva', { reserva: reserva, asignaciones: asignaciones || [], origen: origen || '', reapertura: reapertura || undefined, servicios: servicios || undefined }); },
    cancelarReserva: async function (id) { return llamar('cancelarReserva', { id: id }); },
    borrarReserva: async function (id) { return llamar('borrarReserva', { id: id }); },
    guardarServicios: async function (id, servicios, datosGrupo, reapertura) { return llamar('guardarServicios', { id: id, servicios: servicios || [], grupoDatos: datosGrupo || {}, reapertura: reapertura || undefined }); },
    guardarAjustes: async function (valores) { return llamar('guardarAjustes', { valores: valores || {} }); },
    probarAviso: async function () { return llamar('probarAviso'); },
    regenerarCalendario: async function () { return llamar('regenerarCalendario'); },
    importarCalendario: async function () { return llamar('importarCalendario'); },
    enlaceContrato: async function (id, importe) { return llamar('contratoEnlace', { id: id, importe: importe || 0 }); },
    verContrato: async function (id, importe) { return llamar('contratoVer', { id: id, importe: importe }); },
    actualizarPresupuesto: async function (id, importe) { return llamar('contratoActualizarPresupuesto', { id: id, importe: importe || 0 }); },
    verComprobante: async function (id) { return llamar('comprobanteVer', { id: id }); },
    verComprobantePago: async function (id) { return llamar('comprobantePagoVer', { id: id }); },
    archivarDocumento: async function (eid, pdf) { return llamar('archivarDocumento', { eid: eid, pdf: pdf }); },
    emitirDocumento: async function (id, tipo, opciones) { return llamar('emitir', Object.assign({ id: id, tipo: tipo }, opciones || {})); },
    verHistorial: async function (id, comprobar) { return llamar('historial', { id: id, comprobar: !!comprobar }); },
    verDocumento: async function (eid) { return llamar('emisionVer', { eid: eid }); },
    archivarDatos: async function (ids) { return llamar('archivarDatos', { ids: ids || [] }); },
    completarAceptados: async function () { return llamar('completarAceptados'); },
    leerPago: async function (enlace) { return llamar('firmaPago', {}, String(enlace || '')); },  // 2.23.0: página del pago
    leerOpinion: async function (enlace) { return llamar('opinionLeer', {}, String(enlace || '')); },  // 2.24.0: vale el enlace propio o el del pago
    enviarOpinion: async function (enlace, datos) { return llamar('opinionEnviar', datos || {}, String(enlace || '')); },
    prepararOpinion: async function (id) { return llamar('opinionEnlace', { id: id }); },
    leerFirma: async function (enlace) { return llamar('firmaLeer', {}, String(enlace || '')); },
    enviarFirma: async function (enlace, datos) { return llamar('firmaEnviar', datos || {}, String(enlace || '')); },
    adjuntarComprobante: async function (enlace, datos) { return llamar('firmaComprobante', datos || {}, String(enlace || '')); },
    archivarFirma: async function (enlace, pdf, tipo) { return llamar('firmaArchivo', { pdf: pdf, tipo: tipo || 'condiciones' }, String(enlace || '')); },
    adjuntarComprobantePago: async function (enlace, datos) { return llamar('firmaComprobantePago', datos || {}, String(enlace || '')); },
    anotar: async function (id, tipo, texto) { return llamar('anotar', { id: id, tipo: tipo, texto: texto || '' }); },
    coberturaCocina: async function (fresco) { return llamar('cocina', { fresco: !!fresco }); },
    prepararFormulario: async function (id) { return llamar('formularioEnlace', { id: id }); },
    aplicarFormulario: async function (id, avisoCocina) { return llamar('formularioAplicar', { id: id, avisoCocina: avisoCocina }); },
    abrirFormulario: async function (id, abierto) { return llamar('formularioEstado', { id: id, abierto: !!abierto }); },
    leerFormulario: async function (enlace) { return llamar('formLeer', {}, String(enlace || '')); },
    enviarFormulario: async function (enlace, datos) { return llamar('formEnviar', datos || {}, String(enlace || '')); }
  };
})();
