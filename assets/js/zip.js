/*
 * zip.js — Lector/escritor ZIP mínimo (sin dependencias) para parchar la
 * plantilla .xlsx directamente en el navegador.
 *
 * - readZip(bytes)  : lee las entradas de un ZIP (datos crudos, sin descomprimir)
 * - writeZip(entries): arma un ZIP nuevo (método 0 = almacenar, o 8 = deflate)
 * - crc32(bytes)    : CRC-32 estándar de ZIP
 *
 * Las entradas que no se modifican se copian byte a byte (mismo método y datos
 * comprimidos), por lo que el resto de la planilla queda intacto.
 */
(function (root) {
  'use strict';

  var CRC_TABLE = (function () {
    var table = new Uint32Array(256);
    for (var n = 0; n < 256; n++) {
      var c = n;
      for (var k = 0; k < 8; k++) {
        c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      }
      table[n] = c >>> 0;
    }
    return table;
  })();

  function crc32(bytes) {
    var c = 0xFFFFFFFF;
    for (var i = 0; i < bytes.length; i++) {
      c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    }
    return (c ^ 0xFFFFFFFF) >>> 0;
  }

  var textEncoder = new TextEncoder();
  var textDecoder = new TextDecoder('utf-8');

  function utf8Encode(str) {
    return textEncoder.encode(str);
  }

  function utf8Decode(bytes) {
    return textDecoder.decode(bytes);
  }

  function base64ToBytes(b64) {
    var bin = atob(b64);
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  /**
   * Lee un ZIP desde un Uint8Array.
   * Devuelve un arreglo de entradas con sus datos crudos (tal como están en el ZIP).
   */
  function readZip(bytes) {
    var dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    var len = bytes.length;

    // Buscar el End Of Central Directory (firma 0x06054b50) desde el final.
    var eocd = -1;
    var minPos = Math.max(0, len - 22 - 65535);
    for (var i = len - 22; i >= minPos; i--) {
      if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('El archivo no es un ZIP/XLSX válido (no se encontró el directorio central).');

    var total = dv.getUint16(eocd + 10, true);
    var cdOffset = dv.getUint32(eocd + 16, true);
    if (cdOffset === 0xFFFFFFFF) throw new Error('ZIP64 no soportado.');

    var entries = [];
    var p = cdOffset;
    for (var n = 0; n < total; n++) {
      if (dv.getUint32(p, true) !== 0x02014b50) throw new Error('Directorio central ZIP corrupto.');
      var versionMadeBy = dv.getUint16(p + 4, true);
      var versionNeeded = dv.getUint16(p + 6, true);
      var flags = dv.getUint16(p + 8, true);
      var method = dv.getUint16(p + 10, true);
      var modTime = dv.getUint16(p + 12, true);
      var modDate = dv.getUint16(p + 14, true);
      var crc = dv.getUint32(p + 16, true);
      var csize = dv.getUint32(p + 20, true);
      var usize = dv.getUint32(p + 24, true);
      var nameLen = dv.getUint16(p + 28, true);
      var extraLen = dv.getUint16(p + 30, true);
      var commentLen = dv.getUint16(p + 32, true);
      var extAttr = dv.getUint32(p + 38, true);
      var localOffset = dv.getUint32(p + 42, true);
      var nameBytes = bytes.subarray(p + 46, p + 46 + nameLen);
      var name = utf8Decode(nameBytes);

      if (dv.getUint32(localOffset, true) !== 0x04034b50) throw new Error('Cabecera local ZIP corrupta: ' + name);
      var lNameLen = dv.getUint16(localOffset + 26, true);
      var lExtraLen = dv.getUint16(localOffset + 28, true);
      var dataStart = localOffset + 30 + lNameLen + lExtraLen;
      var raw = bytes.slice(dataStart, dataStart + csize);

      entries.push({
        name: name,
        nameBytes: nameBytes,
        method: method,
        flags: flags,
        crc: crc,
        csize: csize,
        usize: usize,
        modTime: modTime,
        modDate: modDate,
        extAttr: extAttr,
        versionMadeBy: versionMadeBy,
        versionNeeded: versionNeeded,
        raw: raw
      });
      p += 46 + nameLen + extraLen + commentLen;
    }
    return entries;
  }

  /**
   * Construye un ZIP con las entradas indicadas.
   * Cada entrada: { name, method, crc, csize, usize, raw (datos tal cual se guardan),
   *                 modTime, modDate, extAttr }
   * method 0 = almacenado, 8 = deflate.
   */
  function writeZip(entries) {
    var now = new Date();
    var dosTime = ((now.getHours() & 31) << 11) | ((now.getMinutes() & 63) << 5) | ((now.getSeconds() >> 1) & 31);
    var dosDate = (((now.getFullYear() - 1980) & 127) << 9) | (((now.getMonth() + 1) & 15) << 5) | (now.getDate() & 31);

    var locals = [];
    var centrals = [];
    var offset = 0;

    for (var i = 0; i < entries.length; i++) {
      var e = entries[i];
      var nameBytes = e.nameBytes || utf8Encode(e.name);
      var method = e.method === 8 ? 8 : 0;
      var time = e.modTime != null ? e.modTime : dosTime;
      var date = e.modDate != null ? e.modDate : dosDate;

      var lh = new Uint8Array(30 + nameBytes.length);
      var ldv = new DataView(lh.buffer);
      ldv.setUint32(0, 0x04034b50, true);
      ldv.setUint16(4, 20, true);            // versión necesaria
      ldv.setUint16(6, 0x0800, true);        // flag: nombres en UTF-8
      ldv.setUint16(8, method, true);
      ldv.setUint16(10, time, true);
      ldv.setUint16(12, date, true);
      ldv.setUint32(14, e.crc >>> 0, true);
      ldv.setUint32(18, e.raw.length, true); // tamaño comprimido
      ldv.setUint32(22, e.usize >>> 0, true);
      ldv.setUint16(26, nameBytes.length, true);
      ldv.setUint16(28, 0, true);
      lh.set(nameBytes, 30);

      locals.push(lh, e.raw);

      var ch = new Uint8Array(46 + nameBytes.length);
      var cdv = new DataView(ch.buffer);
      cdv.setUint32(0, 0x02014b50, true);
      cdv.setUint16(4, 20, true);            // versión que creó
      cdv.setUint16(6, 20, true);            // versión necesaria
      cdv.setUint16(8, 0x0800, true);        // flags
      cdv.setUint16(10, method, true);
      cdv.setUint16(12, time, true);
      cdv.setUint16(14, date, true);
      cdv.setUint32(16, e.crc >>> 0, true);
      cdv.setUint32(20, e.raw.length, true);
      cdv.setUint32(24, e.usize >>> 0, true);
      cdv.setUint16(28, nameBytes.length, true);
      cdv.setUint16(30, 0, true);            // extra
      cdv.setUint16(32, 0, true);            // comentario
      cdv.setUint16(34, 0, true);            // disco
      cdv.setUint16(36, 0, true);            // atributos internos
      cdv.setUint32(38, e.extAttr || 0, true);
      cdv.setUint32(42, offset, true);       // offset cabecera local
      ch.set(nameBytes, 46);
      centrals.push(ch);

      offset += lh.length + e.raw.length;
    }

    var cdSize = 0;
    for (var c = 0; c < centrals.length; c++) cdSize += centrals[c].length;

    var eocdBytes = new Uint8Array(22);
    var edv = new DataView(eocdBytes.buffer);
    edv.setUint32(0, 0x06054b50, true);
    edv.setUint16(4, 0, true);
    edv.setUint16(6, 0, true);
    edv.setUint16(8, entries.length, true);
    edv.setUint16(10, entries.length, true);
    edv.setUint32(12, cdSize, true);
    edv.setUint32(16, offset, true);
    edv.setUint16(20, 0, true);

    var totalLen = offset + cdSize + 22;
    var out = new Uint8Array(totalLen);
    var pos = 0;
    for (var a = 0; a < locals.length; a++) { out.set(locals[a], pos); pos += locals[a].length; }
    for (var b = 0; b < centrals.length; b++) { out.set(centrals[b], pos); pos += centrals[b].length; }
    out.set(eocdBytes, pos);
    return out;
  }

  /**
   * Comprime con deflate "raw" (lo que usa ZIP). Devuelve null si el navegador
   * no soporta CompressionStream('deflate-raw'); en ese caso se guarda sin comprimir.
   */
  function deflateRaw(bytes) {
    return new Promise(function (resolve) {
      if (typeof CompressionStream !== 'function' || typeof Response !== 'function') {
        resolve(null);
        return;
      }
      try {
        var stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'));
        new Response(stream).arrayBuffer().then(function (buf) {
          resolve(new Uint8Array(buf));
        }, function () { resolve(null); });
      } catch (err) {
        resolve(null);
      }
    });
  }

  var api = {
    crc32: crc32,
    utf8Encode: utf8Encode,
    utf8Decode: utf8Decode,
    base64ToBytes: base64ToBytes,
    readZip: readZip,
    writeZip: writeZip,
    deflateRaw: deflateRaw
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.BXZip = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
