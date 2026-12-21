// Pruebas de la lógica de validación y normalización (assets/js/core.js).
// Uso:  node tools/test_core.mjs
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const Core = require('../assets/js/core.js');
require('../assets/js/data.js'); // define globalThis.BX_DATA
const DATA = globalThis.BX_DATA;

const GARANTIAS = ['No', 'Sí'];
const TAMANOS = DATA.tamanos.map((t) => t.value);
const val = (s) => Core.validateShipment(s, DATA.regiones, GARANTIAS, TAMANOS);

function base(extra) {
  return Object.assign({
    nombre: 'Juan Carlos', apellido: 'Pérez', telefono: '56912345678', correo: 'juan@correo.cl',
    region: 'Región Metropolitana de Santiago', comuna: 'Providencia', calle: 'Av. Providencia',
    numero: '1234', dpto: '', referencia: '', descripcion: 'Ropa', valor: '45990',
    garantia: 'No', boleta: '', tamano: 'M'
  }, extra || {});
}

let ok = 0;
function t(name, fn) {
  try { fn(); ok++; console.log('PASS ' + name); }
  catch (err) { console.log('FAIL ' + name + ' -> ' + err.message); process.exitCode = 1; }
}

t('envío completo es válido', () => {
  const v = val(base());
  assert.equal(v.valid, true);
  assert.equal(v.errorCount, 0);
  assert.equal(v.empty, false);
});

t('envío vacío se detecta como vacío (no inválido)', () => {
  const v = val({ nombre: '', apellido: '', telefono: '', correo: '', region: '', comuna: '', calle: '', numero: '', dpto: '', referencia: '', descripcion: '', valor: '', garantia: 'No', boleta: '', tamano: '' });
  assert.equal(v.empty, true);
  assert.equal(v.valid, false);
  assert.ok(v.errorCount > 0);
});

t('teléfonos válidos', () => {
  ['56912345678', '912345678', '+56 9 1234 5678', '22345678', '0056 9 1234 5678'].forEach((p) => {
    assert.equal(Core.isValidPhone(p), true, p);
  });
  assert.equal(Core.normalizePhone('912345678'), '56912345678');
  assert.equal(Core.normalizePhone('+56 9 1234 5678'), '56912345678');
  assert.equal(Core.normalizePhone('0056 9 1234 5678'), '56912345678');
  assert.equal(Core.normalizePhone('22345678'), '22345678');
});

t('teléfonos inválidos', () => {
  ['123', '1234567', '5691234567', '56123456789', '5691234567890', 'abcdefgh', ''].forEach((p) => {
    assert.equal(Core.isValidPhone(p), false, p);
  });
});

t('correos', () => {
  assert.equal(Core.isValidEmail('a@b.cl'), true);
  assert.equal(Core.isValidEmail('nombre.apellido+tag@sub.dominio.com'), true);
  assert.equal(Core.isValidEmail('malo'), false);
  assert.equal(Core.isValidEmail('a@b'), false);
  assert.equal(Core.isValidEmail('a b@c.cl'), false);
});

t('comuna debe pertenecer a la región', () => {
  const v = val(base({ comuna: 'Cochrane' }));
  assert.ok(v.errors.comuna);
  assert.equal(val(base({ comuna: 'Cochrane', region: 'Región de Aisén del Gral. Carlos Ibañez del Campo' })).valid, true);
});

t('comuna con apóstrofo tipográfico (O’higgins en Aysén)', () => {
  const reg = DATA.regiones.find((r) => r.short === 'Aysén');
  assert.ok(reg.comunas.includes('O’higgins'), 'Aysén debe incluir O’higgins con apóstrofo tipográfico');
  assert.equal(val(base({ region: reg.name, comuna: 'O’higgins' })).valid, true);
});

t('región sin comuna / comuna sin región', () => {
  assert.ok(val(base({ comuna: '' })).errors.comuna);
  assert.ok(val(base({ region: '', comuna: '' })).errors.region);
  assert.ok(val(base({ region: '' })).errors.region);
});

t('campos obligatorios faltantes', () => {
  const v = val(base({ nombre: ' ', apellido: '', calle: '', numero: '', descripcion: '', valor: '', tamano: '' }));
  ['nombre', 'apellido', 'calle', 'numero', 'descripcion', 'valor', 'tamano'].forEach((f) => assert.ok(v.errors[f], f));
  assert.equal(Core.firstErrorField(v), 'nombre');
});

t('valor: formato, rango y limpieza', () => {
  assert.ok(val(base({ valor: '0' })).errors.valor);
  assert.ok(val(base({ valor: '999999999' })).errors.valor);
  assert.equal(val(base({ valor: '0' })).valid, false);
  assert.equal(Core.toRow(base({ valor: '045990' }), 'Domicilio').valor, '45990');
  assert.equal(Core.toRow(base({ valor: '45.990' }), 'Domicilio').valor, '45990');
  assert.equal(Core.formatMiles('45990'), '45.990');
  assert.equal(Core.formatCLP(45990), '$45.990');
  assert.equal(Core.formatCLP(0), '$0');
});

t('garantía Sí sin boleta => advertencia, no error', () => {
  const v = val(base({ garantia: 'Sí' }));
  assert.equal(v.valid, true);
  assert.ok(v.warnings.boleta);
  assert.equal(val(base({ garantia: 'Sí', boleta: 'B-1' })).warnings.boleta, undefined);
});

t('garantía o tamaño inválidos', () => {
  assert.ok(val(base({ garantia: 'Quizás' })).errors.garantia);
  assert.ok(val(base({ tamano: 'XL' })).errors.tamano);
});

t('toRow arma la fila con los valores exactos de la plantilla', () => {
  const r = Core.toRow(base({ telefono: '912345678', dpto: '  Depto   52 ', garantia: 'Sí', boleta: ' B-001 ', tamano: 'L', valor: '45990' }), 'Domicilio');
  assert.deepEqual(r, {
    nombre: 'Juan Carlos', apellido: 'Pérez', telefono: '56912345678', correo: 'juan@correo.cl',
    tipoEntrega: 'Domicilio', region: 'Región Metropolitana de Santiago', comuna: 'Providencia',
    calle: 'Av. Providencia', numero: '1234', dpto: 'Depto 52', referencia: '', descripcion: 'Ropa',
    valor: '45990', garantia: 'Sí', boleta: 'B-001', tamano: 'L'
  });
});

t('catálogos y geografía', () => {
  assert.equal(DATA.maxEnvios, 50);
  assert.equal(DATA.tipoEntrega, 'Domicilio');
  assert.deepEqual(DATA.tamanos.map((x) => x.value), ['XS', 'S', 'M', 'L']);
  assert.equal(DATA.regiones.length, 16);
  assert.equal(DATA.regiones.reduce((a, r) => a + r.comunas.length, 0), 342);
  // orden norte -> sur
  assert.equal(DATA.regiones[0].code, 'CL_AP');
  assert.equal(DATA.regiones[DATA.regiones.length - 1].code, 'CL_MA');
});

t('nombre de archivo', () => {
  const n = Core.buildFileName(new Date(2026, 11, 21, 9, 5));
  assert.equal(n, 'plantilla-envio-masivo-bx_2026-12-21_0905.xlsx');
});

t('envío vacío ignora tamaño/garantía preseleccionados', () => {
  const vacio = { nombre: '', apellido: '', telefono: '', correo: '', region: '', comuna: '', calle: '', numero: '', dpto: '', referencia: '', descripcion: '', valor: '', garantia: 'Sí', boleta: '', tamano: 'M' };
  assert.equal(Core.isShipmentEmpty(vacio), true);
  assert.equal(Core.isShipmentEmpty(Object.assign({}, vacio, { tamano: '' })), true);
  assert.equal(Core.isShipmentEmpty(Object.assign({}, vacio, { nombre: 'Ana' })), false);
  assert.equal(Core.isShipmentEmpty(Object.assign({}, vacio, { boleta: 'B-1' })), false);
  assert.equal(Core.isShipmentEmpty(Object.assign({}, vacio, { valor: '1000' })), false);
  assert.equal(Core.isShipmentEmpty(Object.assign({}, vacio, { region: 'Región Metropolitana de Santiago' })), false);
});

t('detección de duplicados por teléfono o correo', () => {
  const a = base({ telefono: '912345678', correo: 'juan@correo.cl' });
  const b = base({ telefono: '56912345678', correo: 'otro@correo.cl' }); // mismo teléfono normalizado
  const c = base({ telefono: '22345678', correo: 'JUAN@correo.cl' });    // mismo correo, mayúsculas
  const d = base({ telefono: '22345678', correo: 'nadie@correo.cl' });   // distinto
  assert.deepEqual(Core.duplicateMatch(a, b), ['telefono']);
  assert.deepEqual(Core.duplicateMatch(a, c), ['correo']);
  assert.deepEqual(Core.duplicateMatch(a, d), []);
  assert.deepEqual(Core.duplicateMatch(base({ telefono: '912345678', correo: 'juan@correo.cl' }), a), ['telefono', 'correo']);
  // sin datos suficientes no se marca duplicado
  assert.deepEqual(Core.duplicateMatch(base({ telefono: '', correo: '' }), base({ telefono: '', correo: '' })), []);
  const pairs = Core.findDuplicatePairs([a, b, d, c]);
  assert.deepEqual(pairs.map((p) => [p.a, p.b]), [[0, 1], [0, 3]]);
  assert.equal(Core.duplicateText(['telefono']), 'el mismo teléfono');
  assert.equal(Core.duplicateText(['correo']), 'el mismo correo');
  assert.equal(Core.duplicateText(['telefono', 'correo']), 'el mismo teléfono y correo');
});

console.log(`\nRESULTADO: ${ok} pruebas OK`);
