/*
 * core.js — Lógica pura de la Carga Masiva Bluexpress (sin DOM).
 * Helpers de formato, normalización y validaciones basadas en las
 * instrucciones de la plantilla oficial (hoja "Instrucciones Carga Masiva").
 */
(function (root) {
  'use strict';

  var MIME_XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

  var FIELD_ORDER = [
    'nombre', 'apellido', 'telefono', 'correo', 'region', 'comuna', 'calle', 'numero',
    'dpto', 'referencia', 'descripcion', 'valor', 'garantia', 'boleta', 'tamano'
  ];

  var FIELD_LABELS = {
    nombre: 'Nombre', apellido: 'Apellido', telefono: 'Teléfono', correo: 'Correo',
    region: 'Región', comuna: 'Comuna', calle: 'Calle', numero: 'N° de domicilio',
    dpto: 'Dpto / Oficina', referencia: 'Referencia', descripcion: 'Descripción',
    valor: 'Valor del contenido', garantia: 'Garantía', boleta: 'N° Boleta / Factura', tamano: 'Tamaño'
  };

  function clean(value) {
    return String(value === null || value === undefined ? '' : value).replace(/\s+/g, ' ').trim();
  }

  function digits(value) {
    return String(value === null || value === undefined ? '' : value).replace(/\D/g, '');
  }

  function pad2(n) {
    return (n < 10 ? '0' : '') + n;
  }

  function formatMiles(digitsStr) {
    if (!digitsStr) return '';
    return String(digitsStr).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  }

  function formatCLP(n) {
    var num = Math.round(Number(n) || 0);
    var sign = num < 0 ? '-' : '';
    return sign + '$' + formatMiles(String(Math.abs(num)));
  }

  // 00569... -> 569..., 9XXXXXXXX (9 dígitos) -> 569XXXXXXXX
  function normalizePhone(raw) {
    var d = digits(raw);
    if (d.indexOf('0056') === 0) d = d.slice(2);
    if (d.length === 9 && d.charAt(0) === '9') d = '56' + d;
    return d;
  }

  function isValidPhone(raw) {
    var d = normalizePhone(raw);
    return /^56\d{9}$/.test(d) || /^\d{8}$/.test(d);
  }

  function isValidEmail(value) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean(value));
  }

  // Un envío está vacío si no tiene datos propios del destinatario/domicilio/contenido.
  // Garantía y tamaño son preferencias que pueden venir preseleccionadas y no cuentan.
  function isShipmentEmpty(s) {
    return !clean(s.nombre) && !clean(s.apellido) && !clean(s.telefono) && !clean(s.correo) &&
      !s.region && !s.comuna && !clean(s.calle) && !clean(s.numero) && !clean(s.dpto) &&
      !clean(s.referencia) && !clean(s.descripcion) && !digits(s.valor) && !clean(s.boleta);
  }

  /**
   * Indica qué datos comparten dos envíos (teléfono normalizado o correo).
   * Devuelve un arreglo con "telefono" y/o "correo".
   */
  function duplicateMatch(a, b) {
    var fields = [];
    var ta = normalizePhone(a.telefono), tb = normalizePhone(b.telefono);
    if (ta.length >= 8 && ta === tb) fields.push('telefono');
    var ma = clean(a.correo).toLowerCase(), mb = clean(b.correo).toLowerCase();
    if (ma.length >= 5 && ma.indexOf('@') > 0 && ma === mb) fields.push('correo');
    return fields;
  }

  /** Pares de envíos que comparten teléfono o correo: [{ a, b, fields }] con a < b. */
  function findDuplicatePairs(shipments) {
    var pairs = [];
    for (var i = 0; i < shipments.length; i++) {
      for (var j = i + 1; j < shipments.length; j++) {
        var fields = duplicateMatch(shipments[i], shipments[j]);
        if (fields.length) pairs.push({ a: i, b: j, fields: fields });
      }
    }
    return pairs;
  }

  function duplicateText(fields) {
    var tel = fields.indexOf('telefono') !== -1;
    var mail = fields.indexOf('correo') !== -1;
    if (tel && mail) return 'el mismo teléfono y correo';
    if (tel) return 'el mismo teléfono';
    return 'el mismo correo';
  }

  /**
   * Valida un envío contra las reglas de la plantilla.
   * @param s        envío
   * @param regiones lista de regiones de BX_DATA (con name y comunas)
   * @param garantias valores permitidos de garantía (p. ej. ["No","Sí"])
   * @param tamanos   valores permitidos de tamaño (p. ej. ["XS","S","M","L"])
   */
  function validateShipment(s, regiones, garantias, tamanos) {
    var errors = {};
    var warnings = {};
    var reg = null;
    if (s.region) {
      for (var i = 0; i < regiones.length; i++) {
        if (regiones[i].name === s.region) { reg = regiones[i]; break; }
      }
    }

    var nom = clean(s.nombre), ape = clean(s.apellido), tel = String(s.telefono || '').trim();
    var mail = clean(s.correo), calle = clean(s.calle), num = clean(s.numero), desc = clean(s.descripcion);
    var valDigits = digits(s.valor);

    if (!nom) errors.nombre = 'Ingresa el nombre del destinatario.';
    if (!ape) errors.apellido = 'Ingresa el apellido del destinatario.';
    if (!tel) errors.telefono = 'Ingresa el teléfono del destinatario.';
    else if (!isValidPhone(tel)) errors.telefono = 'Formato inválido. Usa 56999999999 o 99999999.';

    if (!mail) errors.correo = 'Ingresa el correo del destinatario.';
    else if (!isValidEmail(mail)) errors.correo = 'Correo inválido. Ejemplo: nombre@correo.com';

    if (!s.region) errors.region = 'Selecciona la región.';
    else if (!reg) errors.region = 'La región seleccionada no es válida.';

    if (!s.comuna) errors.comuna = reg ? 'Selecciona la comuna.' : 'Selecciona primero la región.';
    else if (reg && reg.comunas.indexOf(s.comuna) === -1) errors.comuna = 'La comuna no pertenece a la región seleccionada.';

    if (!calle) errors.calle = 'Ingresa el nombre de la calle.';
    if (!num) errors.numero = 'Ingresa el número de domicilio.';
    if (!desc) errors.descripcion = 'Describe el contenido del envío.';

    if (!valDigits) {
      errors.valor = 'Ingresa el valor del contenido.';
    } else {
      var monto = parseInt(valDigits, 10);
      if (!(monto > 0)) errors.valor = 'El valor debe ser mayor a $0.';
      else if (monto > 99999999) errors.valor = 'El monto máximo es $99.999.999.';
    }

    if (garantias.indexOf(s.garantia) === -1) errors.garantia = 'Selecciona si incluyes garantía.';

    if (!s.tamano) errors.tamano = 'Selecciona el tamaño del envío.';
    else if (tamanos.indexOf(s.tamano) === -1) errors.tamano = 'Tamaño no válido.';

    var empty = isShipmentEmpty(s);
    if (!empty && s.garantia === 'Sí' && !clean(s.boleta)) {
      warnings.boleta = 'Con garantía, indica el N° de boleta o factura.';
    }

    return {
      errors: errors,
      warnings: warnings,
      empty: empty,
      errorCount: Object.keys(errors).length,
      valid: !empty && Object.keys(errors).length === 0
    };
  }

  function firstErrorField(v) {
    for (var i = 0; i < FIELD_ORDER.length; i++) {
      if (v.errors[FIELD_ORDER[i]]) return FIELD_ORDER[i];
    }
    return null;
  }

  // Convierte un envío de la interfaz a la fila que espera la planilla.
  function toRow(s, tipoEntrega) {
    return {
      nombre: clean(s.nombre),
      apellido: clean(s.apellido),
      telefono: normalizePhone(s.telefono),
      correo: clean(s.correo),
      tipoEntrega: tipoEntrega,
      region: s.region,
      comuna: s.comuna,
      calle: clean(s.calle),
      numero: clean(s.numero),
      dpto: clean(s.dpto),
      referencia: clean(s.referencia),
      descripcion: clean(s.descripcion),
      valor: digits(s.valor).replace(/^0+(?=\d)/, ''),
      garantia: s.garantia,
      boleta: clean(s.boleta),
      tamano: s.tamano
    };
  }

  function buildFileName(date) {
    var d = date || new Date();
    return 'plantilla-envio-masivo-bx_' + d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) +
      '_' + pad2(d.getHours()) + pad2(d.getMinutes()) + '.xlsx';
  }

  var api = {
    MIME_XLSX: MIME_XLSX,
    FIELD_ORDER: FIELD_ORDER,
    FIELD_LABELS: FIELD_LABELS,
    clean: clean,
    digits: digits,
    pad2: pad2,
    formatMiles: formatMiles,
    formatCLP: formatCLP,
    normalizePhone: normalizePhone,
    isValidPhone: isValidPhone,
    isValidEmail: isValidEmail,
    isShipmentEmpty: isShipmentEmpty,
    duplicateMatch: duplicateMatch,
    findDuplicatePairs: findDuplicatePairs,
    duplicateText: duplicateText,
    validateShipment: validateShipment,
    firstErrorField: firstErrorField,
    toRow: toRow,
    buildFileName: buildFileName
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.BXCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
