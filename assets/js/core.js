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

  /* ------------------------------------------------------------------ */
  /* Direcciones: normalización y cruce con regiones/comunas oficiales  */
  /* ------------------------------------------------------------------ */

  // Minúsculas, sin tildes ni signos, espacios simples. "O’Higgins" -> "o higgins".
  function normalizePlace(value) {
    var s = String(value === null || value === undefined ? '' : value).toLowerCase();
    try {
      s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    } catch (err) {
      s = s.replace(/[áàäâã]/g, 'a').replace(/[éèëê]/g, 'e').replace(/[íìïî]/g, 'i')
        .replace(/[óòöôõ]/g, 'o').replace(/[úùüû]/g, 'u').replace(/ñ/g, 'n');
    }
    return s.replace(/[’'`´]/g, ' ').replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' ').trim();
  }

  // Nombres alternativos que usan los geocodificadores (ArcGIS, OSM, etc.).
  var REGION_ALIASES = {
    CL_AP: ['arica y parinacota', 'arica parinacota', 'xv region'],
    CL_TA: ['tarapaca', 'i region'],
    CL_AN: ['antofagasta', 'ii region'],
    CL_AT: ['atacama', 'iii region'],
    CL_CO: ['coquimbo', 'iv region'],
    CL_VS: ['valparaiso', 'v region'],
    CL_RM: ['region metropolitana', 'region metropolitana de santiago', 'metropolitana de santiago', 'metropolitana', 'rm', 'xiii region'],
    CL_LI: ['ohiggins', 'o higgins', 'libertador general bernardo ohiggins', 'libertador bernardo ohiggins',
      'region del libertador general bernardo ohiggins', 'region del libertador bernardo ohiggins', 'vi region'],
    CL_ML: ['maule', 'vii region'],
    CL_NB: ['nuble', 'xvi region'],
    CL_BI: ['biobio', 'bio bio', 'region del biobio', 'region del bio bio', 'viii region'],
    CL_AR: ['araucania', 'la araucania', 'ix region'],
    CL_LR: ['los rios', 'region de los rios', 'xiv region'],
    CL_LL: ['los lagos', 'region de los lagos', 'x region'],
    CL_AI: ['aysen', 'aisen', 'aysen del general carlos ibanez del campo', 'aisen del general carlos ibanez del campo',
      'region aysen del general carlos ibanez del campo', 'region de aisen del general carlos ibanez del campo',
      'region de aysen del general carlos ibanez del campo', 'region aisen del general carlos ibanez del campo', 'xi region'],
    CL_MA: ['magallanes', 'magallanes y la antartica chilena', 'magallanes y de la antartica chilena',
      'region de magallanes y de la antartica chilena', 'region de magallanes', 'xii region']
  };

  var REGION_ABBRS = {
    AP: 'CL_AP', TA: 'CL_TA', AN: 'CL_AN', AT: 'CL_AT', CO: 'CL_CO', VS: 'CL_VS', RM: 'CL_RM',
    LI: 'CL_LI', ML: 'CL_ML', NB: 'CL_NB', BI: 'CL_BI', AR: 'CL_AR', LR: 'CL_LR', LL: 'CL_LL',
    AI: 'CL_AI', MA: 'CL_MA'
  };

  // Algunos nombres de comuna cambian levemente entre la plantilla y el geocodificador.
  var COMUNA_ALIASES = {
    'til til': 'tiltil',
    'marchigue': 'marchihue',
    'llay llay': 'llaillay',
    'llayllay': 'llaillay',
    'puerto saavedra': 'saavedra',
    'chol chol': 'cholchol',
    'san francisco de mostazal': 'mostazal'
  };

  function regionKeys(region) {
    var keys = [];
    function add(raw) {
      var n = normalizePlace(raw);
      if (n && keys.indexOf(n) === -1) keys.push(n);
      var stripped = n.replace(/^region (de |del |la )?/, '');
      if (stripped && keys.indexOf(stripped) === -1) keys.push(stripped);
      var compact = n.replace(/ /g, '');
      if (compact && keys.indexOf(compact) === -1) keys.push(compact);
    }
    add(region.short);
    add(region.name);
    var aliases = REGION_ALIASES[region.code] || [];
    for (var i = 0; i < aliases.length; i++) add(aliases[i]);
    return keys;
  }

  /**
   * Encuentra la región oficial de la plantilla a partir de un nombre o abreviatura.
   * @returns objeto de región de BX_DATA o null.
   */
  function matchRegion(rawNames, regiones, abbr) {
    if (abbr) {
      var byAbbr = REGION_ABBRS[String(abbr).toUpperCase().trim()];
      if (byAbbr) {
        for (var a = 0; a < regiones.length; a++) {
          if (regiones[a].code === byAbbr) return regiones[a];
        }
      }
    }
    var names = Array.isArray(rawNames) ? rawNames : [rawNames];
    for (var n = 0; n < names.length; n++) {
      var norm = normalizePlace(names[n]);
      if (!norm) continue;
      var compactNorm = norm.replace(/ /g, '');
      for (var i = 0; i < regiones.length; i++) {
        var keys = regionKeys(regiones[i]);
        for (var k = 0; k < keys.length; k++) {
          var key = keys[k];
          if (norm === key || compactNorm === key || (key.length >= 5 && (norm.replace(/ /g, '') === key.replace(/ /g, '')))) {
            return regiones[i];
          }
        }
      }
    }
    return null;
  }

  /**
   * Encuentra una comuna oficial dentro de la región indicada.
   * @param region objeto de región de BX_DATA
   * @param rawNames nombre o lista de nombres candidatos
   * @returns nombre exacto de la comuna (según BX_DATA) o ''.
   */
  function matchComuna(region, rawNames) {
    if (!region || !region.comunas) return '';
    var names = Array.isArray(rawNames) ? rawNames : [rawNames];
    var lookup = {};
    for (var i = 0; i < region.comunas.length; i++) {
      var c = region.comunas[i];
      var key = normalizePlace(c);
      lookup[key] = c;
      lookup[key.replace(/ /g, '')] = c;
    }
    for (var n = 0; n < names.length; n++) {
      var norm = normalizePlace(names[n]);
      if (!norm) continue;
      var canonical = COMUNA_ALIASES[norm] || norm;
      var found = lookup[canonical] || lookup[canonical.replace(/ /g, '')];
      if (found) return found;
    }
    return '';
  }

  var STREET_GENERIC_WORDS = ['calle', 'pasaje', 'avenida', 'av', 'avda', 'pje', 'camino', 'ruta',
    'boulevard', 'blvd', 'autopista', 'carretera', 'pasillo', 'peatonal', 'diagonal', 'circunvalacion',
    'villa', 'poblacion', 'sector', 'parcela'];

  // "Calle 21" es nombre de calle, no calle "Calle" + número 21.
  // Solo se adivina el número final si queda un nombre de calle propiamente tal.
  function looksLikeStreetName(street) {
    var tokens = normalizePlace(street).split(' ').filter(Boolean);
    if (!tokens.length) return false;
    var hasNumber = false;
    for (var i = 0; i < tokens.length; i++) {
      var t = tokens[i];
      if (/[a-z]/.test(t) && STREET_GENERIC_WORDS.indexOf(t) === -1) return true;
      if (/\d/.test(t)) hasNumber = true;
    }
    return hasNumber && tokens.length >= 2;
  }

  // Separa "Avenida Providencia 1234" en calle y número.
  function splitStreetAndNumber(stAddr, addNum) {
    var street = clean(stAddr);
    var num = clean(addNum);
    if (num) {
      var escNum = num.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      var re = new RegExp('(?:^|\\s)' + escNum + '$');
      if (re.test(street)) street = street.replace(re, '').replace(/[\s,]+$/, '');
    } else {
      var m = street.match(/^(.*\S)\s+(\d+[A-Za-z]?)$/);
      if (m && looksLikeStreetName(m[1])) {
        street = m[1];
        num = m[2];
      }
    }
    return { calle: clean(street), numero: num };
  }

  // Interpreta el texto de una sugerencia de ArcGIS sin llamar a la red:
  // "Avenida Providencia 1234, Providencia, Santiago, Metropolitana de Santiago, 7500571, CHL"
  function parseArcGisSuggestion(text, regiones) {
    var parts = clean(text).split(',').map(function (x) { return clean(x); }).filter(Boolean);
    while (parts.length && (/^(chl|chile)$/i.test(parts[parts.length - 1]) || /^\d{4,7}$/.test(parts[parts.length - 1]))) {
      parts.pop();
    }
    var first = parts.shift() || '';
    var region = null;
    for (var i = parts.length - 1; i >= 0 && !region; i--) {
      region = matchRegion(parts[i], regiones);
    }
    var comuna = region ? matchComuna(region, parts) : '';
    var split = splitStreetAndNumber(first, '');
    return {
      region: region ? region.name : '',
      comuna: comuna,
      calle: split.calle,
      numero: split.numero
    };
  }

  // Combina los atributos de findAddressCandidates con el texto de la sugerencia.
  function resolveArcGisAddress(attrs, suggestionText, regiones) {
    attrs = attrs || {};
    var base = parseArcGisSuggestion(suggestionText || '', regiones);
    var region = matchRegion(attrs.Region, regiones, attrs.RegionAbbr);
    if (!region && base.region) region = matchRegion(base.region, regiones);
    var comuna = '';
    if (region) {
      comuna = matchComuna(region, [attrs.City, attrs.District, attrs.Subregion, base.comuna]);
    }
    var split = splitStreetAndNumber(attrs.StAddr || '', attrs.AddNum || '');
    var calle = split.calle || clean(attrs.StName) || base.calle;
    var numero = split.numero || base.numero;
    return {
      region: region ? region.name : '',
      comuna: comuna,
      calle: clean(calle),
      numero: clean(numero)
    };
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
    if (!empty && s.garantia === 'No' && valDigits && parseInt(valDigits, 10) > 85000) {
      warnings.cobertura = 'Sin garantía la cobertura es hasta $85.000. Considera activar la garantía.';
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
    normalizePlace: normalizePlace,
    matchRegion: matchRegion,
    matchComuna: matchComuna,
    splitStreetAndNumber: splitStreetAndNumber,
    parseArcGisSuggestion: parseArcGisSuggestion,
    resolveArcGisAddress: resolveArcGisAddress,
    validateShipment: validateShipment,
    firstErrorField: firstErrorField,
    toRow: toRow,
    buildFileName: buildFileName
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.BXCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
