/*
 * Prueba automática del exportador (sin navegador):
 *   node tools/test_export.mjs
 * Genera tools/_salida_prueba.xlsx y luego tools/verify_export.py lo revisa.
 */
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

require(path.join(root, 'assets/js/data.js'));
require(path.join(root, 'assets/js/template-data.js'));
const Zip = require(path.join(root, 'assets/js/zip.js'));
const XlsxExport = require(path.join(root, 'assets/js/xlsx-export.js'));

const data = globalThis.BX_DATA;
const rows = [
  {
    nombre: 'Juan Carlos', apellido: 'Pérez Muñoz', telefono: '56912345678',
    correo: 'juan.perez@example.com', tipoEntrega: 'Domicilio',
    region: data.regiones.find(r => r.code === 'CL_RM').name,
    comuna: 'Providencia', calle: 'Av. Providencia', numero: '1234', dpto: 'Depto 52 B',
    referencia: 'Frente a plaza & farmacia <test>', descripcion: 'Ropa y zapatos',
    valor: 45990, garantia: 'Sí', boleta: 'B-001234', tamano: 'M'
  },
  {
    nombre: 'María José', apellido: "O’Brien", telefono: '22345678',
    correo: 'mj@correo.cl', tipoEntrega: 'Domicilio',
    region: data.regiones.find(r => r.code === 'CL_AI').name,
    comuna: 'O’higgins', calle: 'Calle "Principal"', numero: 'S/N', dpto: '',
    referencia: '', descripcion: 'Documentos', valor: 1000, garantia: 'No', boleta: '', tamano: 'XS'
  },
  {
    nombre: 'Pedro', apellido: 'Soto', telefono: '56988776655',
    correo: 'pedro@empresa.cl', tipoEntrega: 'Domicilio',
    region: data.regiones.find(r => r.code === 'CL_MA').name,
    comuna: 'Punta Arenas', calle: 'Av. España', numero: '0900', dpto: 'Of. 3',
    referencia: 'Edificio azul', descripcion: 'Repuestos electrónicos', valor: 150000,
    garantia: 'Sí', boleta: 'FAC-778899', tamano: 'L'
  }
];

// También prueba que el máximo de 50 se respeta
const bytes = await XlsxExport.buildXlsx(rows);
const out = path.join(__dirname, '_salida_prueba.xlsx');
fs.writeFileSync(out, Buffer.from(bytes));
console.log('Generado:', out, bytes.length, 'bytes');

// Prueba de límites
try {
  await XlsxExport.buildXlsx(new Array(51).fill(rows[0]));
  console.log('ERROR: debería rechazar 51 envíos');
  process.exit(1);
} catch (e) {
  console.log('OK rechaza 51 envíos:', e.message);
}
