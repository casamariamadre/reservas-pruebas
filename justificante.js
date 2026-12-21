/* Subir un justificante, con vista previa · Casa María Madre (2.25.0)
   Lo usan la página del contrato (fianza y enlaces de pago antiguos) y la del pago. No se manda nada hasta pulsar «Enviar».
   Una vez enviado, el grupo ya no lo cambia. */
(function () {
  'use strict';
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function tamano(n) { return n >= 1048576 ? (n / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; }

  /** o: { titulo, enviar({ tipo, base64 }) → Promise, hecho(respuesta), aviso(texto) } */
  function elegir(o) {
    var viejo = document.getElementById('fJust'); if (viejo) viejo.remove();
    var inp = document.createElement('input');
    inp.type = 'file'; inp.id = 'fJust'; inp.hidden = true; inp.accept = '.pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png';
    inp.onchange = function () {
      var f = inp.files && inp.files[0]; inp.remove(); if (!f) return;
      var ext = (f.name.split('.').pop() || '').toLowerCase(), mime = (f.type || '').toLowerCase();
      var tipo = ext === 'pdf' || mime === 'application/pdf' ? 'pdf' : ext === 'jpg' || ext === 'jpeg' || mime === 'image/jpeg' ? 'jpg' : ext === 'png' || mime === 'image/png' ? 'png' : '';
      if (!tipo) return o.aviso('Solo se admiten archivos PDF, JPG o PNG.');
      if (f.size > 5 * 1024 * 1024) return o.aviso('El archivo supera el máximo de 5 MB.');
      previa(f, tipo, o);
    };
    document.body.appendChild(inp); inp.click();
  }

  function previa(f, tipo, o) {
    var url = URL.createObjectURL(f.type ? f : new Blob([f], { type: tipo === 'pdf' ? 'application/pdf' : tipo === 'png' ? 'image/png' : 'image/jpeg' })), d = document.createElement('div');
    var ficha = '<div class="just-doc"><b>' + (tipo === 'pdf' ? 'PDF' : 'Imagen') + '</b><span>' + esc(f.name) + '<small>' + tamano(f.size) + '</small></span></div><a class="just-abrir" href="' + url + '" target="_blank" rel="noopener">Abrir para verlo</a>';
    d.className = 'just'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-labelledby', 'justTit');
    d.innerHTML = '<div class="just-cab"><h2 id="justTit" tabindex="-1">' + esc(o.titulo) + '</h2><p>Todavía no se ha enviado.</p></div>' +
      '<div class="just-ver">' + (tipo === 'pdf' ? ficha : '<img alt="Vista previa de ' + esc(f.name) + '" src="' + url + '">') + '</div>' +
      '<div class="just-pie"><p class="just-mal" role="alert"></p><button type="button" class="b-pri" data-j="si">Enviar</button><button type="button" class="b-sec" data-j="no">Eliminar y elegir otro</button></div>';
    var img = d.querySelector('img'), si = d.querySelector('[data-j=si]'), no = d.querySelector('[data-j=no]'), mal = d.querySelector('.just-mal');
    if (img) img.onerror = function () { d.querySelector('.just-ver').innerHTML = ficha; };
    function cerrar() { d.remove(); document.body.classList.remove('con-guia'); setTimeout(function () { URL.revokeObjectURL(url); }, 1000); }
    function fallo(t) { si.disabled = no.disabled = false; si.textContent = 'Enviar'; mal.textContent = t; }
    no.onclick = function () { cerrar(); elegir(o); };
    si.onclick = function () {
      si.disabled = no.disabled = true; si.textContent = 'Enviando…'; mal.textContent = '';
      var rd = new FileReader();
      rd.onerror = function () { fallo('No se pudo leer el archivo.'); };
      rd.onload = function () {
        o.enviar({ tipo: tipo, base64: String(rd.result || '').replace(/^data:[^;]*;base64,/, '') })
          .then(function (r) { cerrar(); o.hecho(r); }, function (e) { fallo((e && e.message) || 'No se pudo enviar. Se puede intentar otra vez.'); });
      };
      rd.readAsDataURL(f);
    };
    document.body.classList.add('con-guia'); document.body.appendChild(d);
    d.querySelector('h2').focus({ preventScroll: true });
  }
  window.JUSTIFICANTE = { elegir: elegir };
})();
