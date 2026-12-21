// Prueba de interfaz de extremo a extremo (Chrome headless).
// Requiere:  npm install playwright-core   (en la carpeta tools o en un directorio superior)
// Uso:       node tools/test_ui.mjs
// Variables opcionales: CHROME_PATH (ruta a chrome.exe) y BX_OUT (carpeta para capturas/descargas).
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const APP = pathToFileURL(path.join(HERE, '..', 'index.html')).href;
const OUT = path.join(process.env.BX_OUT || path.join(os.tmpdir(), 'bx_ui_test'), 'shots');
const DL = path.join(process.env.BX_OUT || path.join(os.tmpdir(), 'bx_ui_test'), 'downloads');
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(DL, { recursive: true });
console.log('App:', APP, '\nSalidas:', OUT);

const results = [];
function check(name, cond, extra) {
  results.push({ name, ok: !!cond, extra });
  console.log((cond ? 'PASS ' : 'FAIL ') + name + (extra !== undefined ? ' -> ' + JSON.stringify(extra) : ''));
}

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 950 }, acceptDownloads: true, locale: 'es-CL' });
const page = await context.newPage();
const logs = [];
page.on('console', msg => { if (msg.type() === 'error' || msg.type() === 'warning') logs.push(`[console.${msg.type()}] ${msg.text()}`); });
page.on('pageerror', err => logs.push(`[pageerror] ${err.message}`));

const shot = async (name, fullPage = true) => page.screenshot({ path: `${OUT}/${name}.png`, fullPage });
const txt = sel => page.locator(sel).first().textContent();
const toastText = async () => (await page.locator('.toast').allTextContents()).join(' | ');

await page.goto(APP);
await page.waitForTimeout(400);

// --- 1. Carga inicial
check('subtitulo con version', (await txt('#app-subtitle')).includes('v1.03'), await txt('#app-subtitle'));
check('titulo pestaña', (await page.title()).includes('Bluexpress'));
check('1 envio inicial seleccionado', (await page.locator('.ship-item').count()) === 1 && (await page.locator('.ship-item.is-selected').count()) === 1);

// --- 2. Exportar vacío
await page.click('#btn-export');
await page.waitForTimeout(150);
check('exportar vacio muestra toast', (await toastText()).includes('al menos un envío'), await toastText());
check('exportar vacio no abre modal', (await page.locator('.modal').count()) === 0);

// --- 3. Parcial + exportar => modal de errores
await page.fill('#f-nombre', 'Juan Carlos');
await page.click('#btn-export');
await page.waitForTimeout(350);
check('modal de errores aparece', (await page.locator('.modal').count()) === 1);
check('modal titulo 1 envío', (await txt('.modal-title')).includes('Hay 1 envío por completar'), await txt('.modal-title'));
check('modal lista errores', (await page.locator('.err-item').count()) === 1, await txt('.err-msgs'));
check('modal sin boton exportar listos', (await page.locator('#modal-export-ready').count()) === 0);
await shot('02-modal-errores');
await page.click('.modal [data-modal-close]');
await page.waitForTimeout(200);
check('modal cerrado', (await page.locator('.modal').count()) === 0);
check('error visible en formulario', (await page.locator('[data-wrap="apellido"]').getAttribute('class')).includes('has-error'));
check('foco en primer campo con error', await page.evaluate(() => document.activeElement && document.activeElement.id), await page.evaluate(() => document.activeElement && document.activeElement.id));

// --- 4. Llenar envío 1
await page.fill('#f-nombre', 'Juan Carlos');
await page.fill('#f-apellido', 'Pérez Muñoz');
await page.fill('#f-telefono', '912345678');
await page.locator('#f-telefono').blur();
await page.waitForTimeout(100);
check('telefono normalizado a 56912345678', (await page.inputValue('#f-telefono')) === '56912345678', await page.inputValue('#f-telefono'));
check('hint telefono ajustado', (await txt('[data-hint-for="telefono"]')).includes('Ajustado automáticamente'), await txt('[data-hint-for="telefono"]'));
check('marca valido telefono', (await page.locator('[data-wrap="telefono"]').getAttribute('class')).includes('is-valid'));
await page.fill('#f-correo', 'juan.perez@example.com');
await page.locator('#f-region').selectOption({ label: 'Región Metropolitana' });
check('comuna habilitada', !(await page.locator('#f-comuna').isDisabled()));
check('52 comunas RM', (await page.locator('#f-comuna option').count()) === 53, await page.locator('#f-comuna option').count());
await page.locator('#f-comuna').selectOption({ label: 'Providencia' });
check('hint comunas', (await txt('[data-comuna-hint]')).includes('52 comunas disponibles'), await txt('[data-comuna-hint]'));
await page.fill('#f-calle', 'Av. Providencia');
await page.fill('#f-numero', '1234');
await page.fill('#f-dpto', 'Depto 52 B');
await page.fill('#f-referencia', 'Frente a la plaza & farmacia');
await page.fill('#f-descripcion', 'Ropa y zapatos');
await page.fill('#f-valor', '45990');
check('valor formateado', (await page.inputValue('#f-valor')) === '45.990', await page.inputValue('#f-valor'));
await page.click('.seg-opt:has(input[value="Sí"])');
await page.waitForTimeout(100);
check('warning boleta con garantia', !(await page.locator('[data-warn-for="boleta"]').isHidden()), await txt('[data-warn-for="boleta"]'));
check('hint garantia si', (await txt('[data-garantia-hint]')).includes('asegurada'), await txt('[data-garantia-hint]'));
await page.fill('#f-boleta', 'B-001234');
await page.locator('#f-boleta').blur();
await page.waitForTimeout(100);
check('warning boleta oculto al escribir boleta', await page.locator('[data-warn-for="boleta"]').isHidden());
await page.click('.size-opt:has(input[value="M"])');
await page.waitForTimeout(150);
check('chip listo', (await txt('[data-editor-status]')).includes('Listo para exportar'), await txt('[data-editor-status]'));
check('sidebar item listo', (await page.locator('.ship-item .ship-status').first().getAttribute('class')).includes('status-ready'));
check('stat listos 1', (await txt('#stat-ready')) === '1');
check('stat total $45.990', (await txt('#stat-total')) === '$45.990', await txt('#stat-total'));
check('stat por completar 0', (await txt('#stat-pending')) === '0');
check('barra capacidad 2%', (await page.locator('#stat-bar').evaluate(el => el.style.width)) === '2%');
await shot('03-envio1-completo');

// --- 5. Cambio de región resetea comuna
await page.locator('#f-region').selectOption({ label: 'Valparaíso' });
await page.waitForTimeout(150);
check('comuna reseteada al cambiar region', (await page.inputValue('#f-comuna')) === '');
check('comuna Valparaíso 36', (await page.locator('#f-comuna option').count()) === 37, await page.locator('#f-comuna option').count());
check('error comuna visible', (await page.locator('[data-wrap="comuna"]').getAttribute('class')).includes('has-error'));
await page.locator('#f-region').selectOption({ label: 'Región Metropolitana' });
await page.locator('#f-comuna').selectOption({ label: 'Providencia' });
await page.waitForTimeout(150);
check('envio1 vuelve a estar listo', (await txt('[data-editor-status]')).includes('Listo para exportar'));

// --- 6. Agregar envío 2
await page.click('#btn-add');
await page.waitForTimeout(300);
check('2 envios en sidebar', (await page.locator('.ship-item').count()) === 2);
check('envio 2 seleccionado', (await txt('.envio-num')).includes('#02'), await txt('.envio-num'));
check('foco en nombre del nuevo envio', await page.evaluate(() => document.activeElement && document.activeElement.id), await page.evaluate(() => document.activeElement && document.activeElement.id));
await page.fill('#f-nombre', 'María José');
await page.fill('#f-apellido', "O’Brien & Cía");
await page.fill('#f-telefono', '22345678');
await page.fill('#f-correo', 'maria@correo.cl');
await page.locator('#f-region').selectOption({ label: 'Aysén' });
await page.locator('#f-comuna').selectOption({ label: 'Cochrane' });
await page.fill('#f-calle', 'Pasaje "Los Coihues"');
await page.fill('#f-numero', 'S/N');
await page.fill('#f-descripcion', 'Documentos');
await page.fill('#f-valor', '1000');
await page.locator('#f-valor').blur();
await page.click('.size-opt:has(input[value="XS"])');
await page.waitForTimeout(200);
check('envio 2 listo', (await txt('[data-editor-status]')).includes('Listo para exportar'), await txt('[data-editor-status]'));
check('stat listos 2', (await txt('#stat-ready')) === '2');
check('stat total $46.990', (await txt('#stat-total')) === '$46.990', await txt('#stat-total'));
check('nombre sidebar item 2', (await txt('.ship-item.is-selected .ship-name')) === 'María José O’Brien & Cía', await txt('.ship-item.is-selected .ship-name'));
check('sub sidebar comuna', (await txt('.ship-item.is-selected .ship-sub')).includes('Cochrane'), await txt('.ship-item.is-selected .ship-sub'));
await shot('04-dos-envios');

// --- 7. Duplicar / Eliminar / Deshacer
await page.click('[data-action="duplicate"]');
await page.waitForTimeout(300);
check('duplicar crea envio 3', (await page.locator('.ship-item').count()) === 3 && (await txt('.envio-num')).includes('#03'), await txt('.envio-num'));
check('duplicado listo', (await txt('[data-editor-status]')).includes('Listo para exportar'));
check('toast duplicado', (await toastText()).includes('duplicado'), await toastText());
await page.click('[data-action="delete"]');
await page.waitForTimeout(250);
check('eliminar deja 2', (await page.locator('.ship-item').count()) === 2);
check('selecciona envio 2 tras eliminar', (await txt('.envio-num')).includes('#02'), await txt('.envio-num'));
await page.click('.toast-action');
await page.waitForTimeout(300);
check('deshacer restaura 3', (await page.locator('.ship-item').count()) === 3);
check('deshacer selecciona restaurado', (await txt('.envio-num')).includes('#03'), await txt('.envio-num'));
await page.click('[data-action="delete"]');
await page.waitForTimeout(250);
check('eliminar de nuevo deja 2', (await page.locator('.ship-item').count()) === 2);

// --- 8. Navegacion anterior/siguiente
await page.click('.ship-item >> nth=0');
await page.waitForTimeout(200);
check('click sidebar selecciona envio 1', (await txt('.envio-num')).includes('#01'));
await page.click('[data-action="next"]');
await page.waitForTimeout(200);
check('boton siguiente va a envio 2', (await txt('.envio-num')).includes('#02'));

// --- 9. Persistencia tras recargar
await page.waitForTimeout(500);
await page.reload();
await page.waitForTimeout(700);
check('recarga conserva 2 envios', (await page.locator('.ship-item').count()) === 2);
check('recarga conserva datos', (await page.inputValue('#f-nombre')) === 'María José', await page.inputValue('#f-nombre'));
check('recarga conserva comuna', (await page.inputValue('#f-comuna')) === 'Cochrane');
check('recarga muestra toast borrador', (await toastText()).includes('Borrador restaurado'), await toastText());
check('stat listos 2 tras recarga', (await txt('#stat-ready')) === '2');

// --- 10. Exportar todo
const [download1] = await Promise.all([page.waitForEvent('download'), page.click('#btn-export')]);
const dlPath1 = path.join(DL, download1.suggestedFilename());
await download1.saveAs(dlPath1);
await page.waitForTimeout(400);
check('descarga nombre con fecha', /^plantilla-envio-masivo-bx_\d{4}-\d{2}-\d{2}_\d{4}\.xlsx$/.test(download1.suggestedFilename()), download1.suggestedFilename());
check('modal exito visible', (await page.locator('.modal').count()) === 1 && (await txt('.modal-title')).includes('Planilla lista'), await txt('.modal-title'));
check('resumen 2 envios', (await page.locator('.summary-box').textContent()).includes('Envíos exportados2'), await page.locator('.summary-box').textContent());
await shot('05-modal-exito');
const [download2] = await Promise.all([page.waitForEvent('download'), page.click('#modal-redownload')]);
check('descargar de nuevo funciona', download2.suggestedFilename() === download1.suggestedFilename());
await page.click('.modal [data-modal-close]');
await page.waitForTimeout(200);

// --- 11. Exportar solo listos con uno incompleto
await page.click('#btn-add');
await page.waitForTimeout(250);
await page.fill('#f-nombre', 'Pedro');
await page.locator('#f-nombre').blur();
await page.waitForTimeout(150);
check('envio 3 incompleto', (await page.locator('.ship-item').count()) === 3 && (await page.locator('.ship-item .ship-status').nth(2).getAttribute('class')).includes('status-invalid'));
await page.click('#btn-export');
await page.waitForTimeout(350);
check('modal errores parciales', (await txt('.modal-title')).includes('Hay 1 envío por completar'), await txt('.modal-title'));
check('boton exportar solo listos', (await txt('#modal-export-ready')).includes('Exportar solo los 2 envíos listos'), await txt('#modal-export-ready'));
await shot('06-modal-errores-parcial');
const [download3] = await Promise.all([page.waitForEvent('download'), page.click('#modal-export-ready')]);
const dlPath3 = path.join(DL, 'parcial_' + download3.suggestedFilename());
await download3.saveAs(dlPath3);
await page.waitForTimeout(400);
check('modal exito con omitidos', (await page.locator('.summary-box').textContent()).includes('Envíos omitidos1'), await page.locator('.summary-box').textContent());
check('resumen exportados 2', (await page.locator('.summary-box').textContent()).includes('Envíos exportados2'));
await shot('07-modal-exito-parcial');
await page.click('.modal [data-modal-close]');
await page.waitForTimeout(200);

// --- 12. Ir a envio con error desde modal
await page.click('#btn-export');
await page.waitForTimeout(300);
await page.click('.modal [data-goto]');
await page.waitForTimeout(400);
check('revisar lleva al envio 3', (await page.locator('.modal').count()) === 0 && (await txt('.envio-num')).includes('#03'), await txt('.envio-num'));
check('foco en primer campo con error (apellido)', await page.evaluate(() => document.activeElement && document.activeElement.id), await page.evaluate(() => document.activeElement && document.activeElement.id));
check('errores visibles en envio 3', (await page.locator('.field.has-error').count()) >= 5, await page.locator('.field.has-error').count());

// --- 13. Limpiar todo
await page.click('#btn-clear');
await page.waitForTimeout(300);
check('modal confirmar borrado', (await txt('.modal-title')).includes('¿Borrar todos los envíos?'));
await shot('08-modal-confirmar-borrado');
await page.click('.modal [data-modal-close]');
await page.waitForTimeout(200);
check('cancelar conserva 3', (await page.locator('.ship-item').count()) === 3);
await page.click('#btn-clear');
await page.waitForTimeout(250);
await page.click('#modal-confirm-clear');
await page.waitForTimeout(400);
check('borrar todo deja 1 vacio', (await page.locator('.ship-item').count()) === 1 && (await txt('#stat-ready')) === '0');
await page.reload();
await page.waitForTimeout(500);
check('tras borrar y recargar sigue vacio', (await page.locator('.ship-item').count()) === 1 && (await page.inputValue('#f-nombre')) === '');

// --- 14. Limite 50
for (let i = 1; i <= 50; i++) {
  await page.fill('#f-nombre', 'Test ' + i);
  await page.locator('#f-nombre').blur();
  if (i < 50) await page.click('#btn-add');
}
await page.waitForTimeout(300);
check('50 envios', (await page.locator('.ship-item').count()) === 50, await page.locator('.ship-item').count());
check('boton agregar deshabilitado', await page.locator('#btn-add').isDisabled());
check('boton agregar otro deshabilitado', await page.locator('[data-action="add"]').isDisabled());
check('boton duplicar deshabilitado', await page.locator('[data-action="duplicate"]').isDisabled());
check('capacidad 50 / 50', (await txt('#stat-capacity')) === '50 / 50' && (await txt('#stat-capacity-sub')).includes('Límite'));
check('barra capacidad 100%', (await page.locator('#stat-bar').evaluate(el => el.style.width)) === '100%');
await shot('09-limite-50');

console.log('LOGS:', logs);
const failed = results.filter(r => !r.ok);
console.log(`\nRESULTADO: ${results.length - failed.length}/${results.length} OK`);
if (failed.length) { console.log('FALLAS:', failed); }
fs.writeFileSync(path.join(DL, '_paths.json'), JSON.stringify({ dlPath1, dlPath3 }));
await browser.close();
process.exit(failed.length ? 1 : 0);
