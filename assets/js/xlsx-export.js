/*
 * xlsx-export.js — Genera la planilla Bluexpress rellenada.
 *
 * Toma la plantilla oficial incrustada (BX_TEMPLATE_DATA), escribe los datos de
 * cada envío en la hoja "Carga Masiva" (filas 6 a 55, columnas C a R) y vuelve
 * a empaquetar el .xlsx conservando intacto todo lo demás: estilos,
 * validaciones (listas desplegables), protección de hoja, hoja BBDD oculta,
 * instrucciones y logotipo.
 */
(function (root) {
  'use strict';

  var Zip = root.BXZip;
  if (!Zip && typeof require === 'function') {
    try { Zip = require('./zip.js'); } catch (e) { /* sin Zip */ }
  }

  // Columnas de la hoja "Carga Masiva" -> campo del envío
  var COLUMNS = [
    { col: 'C', key: 'nombre', type: 'text' },
    { col: 'D', key: 'apellido', type: 'text' },
    { col: 'E', key: 'telefono', type: 'text' },
    { col: 'F', key: 'correo', type: 'text' },
    { col: 'G', key: 'tipoEntrega', type: 'text' },
    { col: 'H', key: 'region', type: 'text' },
    { col: 'I', key: 'comuna', type: 'text' },
    { col: 'J', key: 'calle', type: 'text' },
    { col: 'K', key: 'numero', type: 'text' },
    { col: 'L', key: 'dpto', type: 'text' },
    { col: 'M', key: 'referencia', type: 'text' },
    { col: 'N', key: 'descripcion', type: 'text' },
    { col: 'O', key: 'valor', type: 'number' },
    { col: 'P', key: 'garantia', type: 'text' },
    { col: 'Q', key: 'boleta', type: 'text' },
    { col: 'R', key: 'tamano', type: 'text' }
  ];

  // Caracteres de control no permitidos en XML 1.0
  var INVALID_XML_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g;

  function cleanText(value) {
    if (value === null || value === undefined) return '';
    return String(value).replace(INVALID_XML_CHARS, '').replace(/\s+/g, ' ').trim();
  }

  function escapeXml(str) {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function cellPattern(ref) {
    // Coincide con <c r="C6" .../> o <c r="C6" ...>...</c> (sin celdas anidadas)
    return new RegExp('<c r="' + ref + '"(?=[\\s/>])[^>]*?(?:\\/>|>[\\s\\S]*?<\\/c>)');
  }

  function replaceCell(xml, ref, buildNew) {
    var re = cellPattern(ref);
    var m = re.exec(xml);
    if (!m) throw new Error('La plantilla no contiene la celda esperada ' + ref + '.');
    var styleMatch = /\ss="(\d+)"/.exec(m[0]);
    var styleAttr = styleMatch ? ' s="' + styleMatch[1] + '"' : '';
    var newCell = buildNew(ref, styleAttr);
    return xml.slice(0, m.index) + newCell + xml.slice(m.index + m[0].length);
  }

  function textCell(value) {
    return function (ref, styleAttr) {
      var text = cleanText(value);
      if (text === '') return '<c r="' + ref + '"' + styleAttr + '/>';
      return '<c r="' + ref + '"' + styleAttr + ' t="inlineStr"><is><t xml:space="preserve">' +
        escapeXml(text) + '</t></is></c>';
    };
  }

  function numberCell(value) {
    return function (ref, styleAttr) {
      var raw = cleanText(value).replace(/[.,\s$]/g, '');
      if (raw === '') return '<c r="' + ref + '"' + styleAttr + '/>';
      if (!/^\d+$/.test(raw)) throw new Error('Valor numérico inválido en ' + ref + ': ' + value);
      var num = parseInt(raw, 10);
      if (!isFinite(num) || num < 0 || num > 9007199254740991) throw new Error('Valor fuera de rango en ' + ref + ': ' + value);
      return '<c r="' + ref + '"' + styleAttr + '><v>' + String(num) + '</v></c>';
    };
  }

  /**
   * Escribe las filas (máx. 50) en el XML de la hoja "Carga Masiva".
   * Las filas sobrantes de la plantilla se dejan vacías.
   */
  function fillSheetXml(xml, rows, firstRow, lastRow) {
    firstRow = firstRow || 6;
    lastRow = lastRow || 55;
    var capacity = lastRow - firstRow + 1;
    if (!rows || !rows.length) throw new Error('No hay envíos para exportar.');
    if (rows.length > capacity) throw new Error('La plantilla admite como máximo ' + capacity + ' envíos.');

    var out = xml;
    for (var i = 0; i < capacity; i++) {
      var excelRow = firstRow + i;
      var row = i < rows.length ? rows[i] : null;
      for (var j = 0; j < COLUMNS.length; j++) {
        var def = COLUMNS[j];
        var ref = def.col + excelRow;
        var builder;
        if (!row) {
          builder = textCell('');
        } else if (def.type === 'number') {
          builder = numberCell(row[def.key]);
        } else {
          builder = textCell(row[def.key]);
        }
        out = replaceCell(out, ref, builder);
      }
    }
    return out;
  }

  /**
   * Devuelve una Promesa con los bytes (Uint8Array) del .xlsx rellenado.
   * Requiere BX_TEMPLATE_DATA (template-data.js).
   */
  function buildXlsx(rows) {
    return Promise.resolve().then(function () {
      if (!Zip) throw new Error('No se cargó el módulo ZIP.');
      var tpl = root.BX_TEMPLATE_DATA;
      if (!tpl) throw new Error('No se cargó la plantilla incrustada (template-data.js).');

      var zipBytes = Zip.base64ToBytes(tpl.zipBase64);
      var entries = Zip.readZip(zipBytes);
      var sheetXml = Zip.utf8Decode(Zip.base64ToBytes(tpl.sheetXmlBase64));
      var patchedXml = fillSheetXml(sheetXml, rows, tpl.firstDataRow, tpl.lastDataRow);
      var newBytes = Zip.utf8Encode(patchedXml);

      return Zip.deflateRaw(newBytes).then(function (deflated) {
        var newEntry = {
          name: tpl.sheetPath,
          method: deflated ? 8 : 0,
          crc: Zip.crc32(newBytes),
          usize: newBytes.length,
          raw: deflated || newBytes,
          extAttr: 0
        };
        var newEntries = entries.map(function (e) {
          if (e.name === tpl.sheetPath) {
            return {
              name: e.name,
              nameBytes: e.nameBytes,
              method: newEntry.method,
              crc: newEntry.crc,
              usize: newEntry.usize,
              raw: newEntry.raw,
              modTime: e.modTime,
              modDate: e.modDate,
              extAttr: e.extAttr
            };
          }
          return {
            name: e.name,
            nameBytes: e.nameBytes,
            method: e.method,
            crc: e.crc,
            usize: e.usize,
            raw: e.raw,
            modTime: e.modTime,
            modDate: e.modDate,
            extAttr: e.extAttr
          };
        });
        return Zip.writeZip(newEntries);
      });
    });
  }

  var api = {
    COLUMNS: COLUMNS,
    cleanText: cleanText,
    escapeXml: escapeXml,
    fillSheetXml: fillSheetXml,
    buildXlsx: buildXlsx
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.BXExport = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
