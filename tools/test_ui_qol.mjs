// Prueba de interfaz de las mejoras de velocidad (Chrome headless):
// preferencias de tamaño/garantía, atajos de teclado, búsqueda y flechas en la
// lista lateral, aviso de duplicados y "Empezar nueva carga" en el modal de éxito.
// Requiere:  npm install playwright-core
// Uso:       node tools/test_ui_qol.mjs
// Variables opcionales: CHROME_PATH (ruta a chrome.exe).
import { chromium } from 'playwright-core';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const APP = pathToFileURL(path.join(HERE, '..', 'index.html')).href;

let fails = 0;
function check(name, cond, extra) {
  if (!cond) fails++;
  console.log((cond ? 'PASS ' : 'FAIL ') + name + (extra !== undefined ? ' -> ' + JSON.stringify(extra) : ''));
}

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 950 }, acceptDownloads: true, locale: 'es-CL' });
const page = await context.newPage();
const logs = [];
page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') logs.push(`[console.${m.type()}] ${m.text()}`); });
page.on('pageerror', e => logs.push('[pageerror] ' + e.message));
const active = () => page.evaluate(() => {
  const el = document.activeElement;
  if (!el) return null;
  return el.id || el.className || el.tagName;
});
const activeText = () => page.evaluate(() => document.activeElement ? document.activeElement.textContent.trim() : '');
const toastText = async () => (await page.locator('.toast').allTextContents()).join(' | ');
const selectedNum = async () => (await page.textContent('.envio-num')).trim();
const warns = async () => (await page.locator('.dup-warn').allTextContents()).join(' | ');

await page.goto(APP);
await page.waitForTimeout(400);

/* ================= FASE 1: preferencias ================= */
await page.fill('#f-nombre', 'Ana');
await page.fill('#f-apellido', 'Lagos');
await page.fill('#f-telefono', '912345678');
await page.fill('#f-correo', 'ana@correo.cl');
await page.locator('#f-region').selectOption({ label: 'Región Metropolitana' });
check('auto-foco en comuna tras elegir región', (await active()) === 'f-comuna', await active());
await page.locator('#f-comuna').selectOption({ label: 'Providencia' });
await page.fill('#f-calle', 'Av. Providencia');
await page.fill('#f-numero', '1234');
await page.fill('#f-descripcion', 'Ropa');
await page.fill('#f-valor', '10000');
await page.click('.seg-opt:has(input[value="Sí"])');
await page.click('.size-opt:has(input[value="L"])');
await page.waitForTimeout(150);
check('envío 1 listo', (await page.textContent('[data-editor-status]')).includes('Listo para exportar'));
await page.click('#btn-add');
await page.waitForTimeout(250);
check('envío 2 creado', (await page.locator('.ship-item').count()) === 2);
check('envío 2 hereda tamaño L', await page.locator('input[name="tamano"][value="L"]').isChecked());
check('envío 2 hereda garantía Sí', await page.locator('input[name="garantia"][value="Sí"]').isChecked());
check('envío 2 no hereda nombre', (await page.inputValue('#f-nombre')) === '');
check('envío 2 no hereda región', (await page.inputValue('#f-region')) === '');
check('envío 2 no hereda calle', (await page.inputValue('#f-calle')) === '');
check('envío 2 vacío sigue siendo vacío', (await page.locator('.ship-item.is-selected .status-empty').count()) === 1);
check('stat: 1 listo y 0 pendientes', (await page.textContent('#stat-ready')) === '1' && (await page.textContent('#stat-pending')) === '0');
await page.waitForTimeout(450);
await page.reload();
await page.waitForTimeout(450);
check('recarga conserva 2 envíos', (await page.locator('.ship-item').count()) === 2, await page.locator('.ship-item').count());
check('envío vacío guardado conserva L/Sí', (await page.locator('input[name="tamano"][value="L"]').isChecked()) && (await page.locator('input[name="garantia"][value="Sí"]').isChecked()));
await page.keyboard.press('Alt+ArrowUp');
await page.waitForTimeout(200);
check('Alt+↑ desde envío 2 va al 1', (await selectedNum()) === 'Envío #01', await selectedNum());
await page.focus('#f-nombre');
await page.keyboard.press('Control+Enter');
await page.waitForTimeout(250);
check('Ctrl+Enter agrega envío 3', (await page.locator('.ship-item').count()) === 3 && (await selectedNum()) === 'Envío #03', [await page.locator('.ship-item').count(), await selectedNum()]);
check('envío 3 nuevo hereda L/Sí y está vacío', (await page.locator('input[name="tamano"][value="L"]').isChecked()) && (await page.locator('input[name="garantia"][value="Sí"]').isChecked()) && (await page.inputValue('#f-nombre')) === '');
check('foco en nombre del nuevo envío', (await active()) === 'f-nombre', await active());

/* ================= FASE 2: teclado ================= */
await page.click('.ship-item:nth-child(2)');
await page.waitForTimeout(200);
check('click en sidebar selecciona envío 2', (await selectedNum()) === 'Envío #02', await selectedNum());
check('click deja foco en item de lista', (await active()).includes('ship-item'), await active());

await page.focus('#f-nombre');
await page.keyboard.type('Luis');
await page.keyboard.press('Enter');
check('Enter en nombre pasa a apellido', (await active()) === 'f-apellido', await active());
await page.keyboard.type('Soto');
await page.keyboard.press('Enter');
check('Enter en apellido pasa a teléfono', (await active()) === 'f-telefono', await active());
await page.keyboard.type('923456789');
await page.keyboard.press('Enter');
await page.waitForTimeout(150);
check('Enter en teléfono normaliza al salir y pasa a correo', (await page.inputValue('#f-telefono')) === '56923456789' && (await active()) === 'f-correo', [await page.inputValue('#f-telefono'), await active()]);
await page.keyboard.type('luis@correo.cl');
await page.keyboard.press('Enter');
check('Enter en correo pasa a región', (await active()) === 'f-region', await active());
await page.locator('#f-region').selectOption({ label: 'Valparaíso' });
await page.waitForTimeout(150);
check('elegir región pasa foco a comuna', (await active()) === 'f-comuna', await active());
await page.locator('#f-comuna').selectOption({ label: 'Valparaíso' });
await page.focus('#f-valor');
await page.keyboard.type('25000');
check('valor formateado al escribir', (await page.inputValue('#f-valor')) === '25.000', await page.inputValue('#f-valor'));
await page.keyboard.press('Enter');
check('Enter en valor pasa a boleta', (await active()) === 'f-boleta', await active());
await page.fill('#f-calle', 'Calle Uno');
await page.fill('#f-numero', '55');
await page.fill('#f-descripcion', 'Libros');
await page.click('.seg-opt:has(input[value="No"])');
await page.click('.size-opt:has(input[value="S"])');
await page.waitForTimeout(200);
check('envío 2 (Luis) listo', (await page.textContent('[data-editor-status]')).includes('Listo para exportar'), await page.textContent('[data-editor-status]'));

await page.focus('#f-calle');
await page.keyboard.press('Control+Enter');
await page.waitForTimeout(250);
check('Ctrl+Enter agrega envío 4', (await page.locator('.ship-item').count()) === 4 && (await selectedNum()) === 'Envío #04', [await page.locator('.ship-item').count(), await selectedNum()]);
check('foco en nombre del envío 4', (await active()) === 'f-nombre', await active());
check('envío 4 hereda últimas preferencias S/No', (await page.locator('input[name="tamano"][value="S"]').isChecked()) && (await page.locator('input[name="garantia"][value="No"]').isChecked()));
await page.keyboard.press('Control+Enter');
await page.waitForTimeout(200);
check('Ctrl+Enter con envío vacío no agrega', (await page.locator('.ship-item').count()) === 4);
check('aviso de completar envío actual', (await toastText()).includes('Completa el envío actual'), await toastText());
await page.fill('#f-nombre', 'Pedro');
await page.focus('#f-nombre');
await page.keyboard.press('Control+Enter');
await page.waitForTimeout(250);
check('Ctrl+Enter con envío incompleto no agrega', (await page.locator('.ship-item').count()) === 4);
check('Ctrl+Enter con incompleto enfoca primer error', (await active()) === 'f-apellido', await active());
check('aviso de campos marcados', (await toastText()).includes('Completa los campos marcados'), await toastText());

await page.keyboard.press('Alt+ArrowUp');
await page.waitForTimeout(180);
check('Alt+↑ va de #04 a #03', (await selectedNum()) === 'Envío #03', await selectedNum());
await page.keyboard.press('Alt+ArrowUp');
await page.waitForTimeout(180);
check('Alt+↑ va de #03 a #02', (await selectedNum()) === 'Envío #02', await selectedNum());
await page.keyboard.press('Alt+ArrowUp');
await page.waitForTimeout(180);
check('Alt+↑ va de #02 a #01', (await selectedNum()) === 'Envío #01', await selectedNum());
await page.keyboard.press('Alt+ArrowUp');
await page.waitForTimeout(180);
check('Alt+↑ en el primero se mantiene', (await selectedNum()) === 'Envío #01', await selectedNum());
await page.keyboard.press('Alt+ArrowDown');
await page.waitForTimeout(180);
check('Alt+↓ va de #01 a #02', (await selectedNum()) === 'Envío #02', await selectedNum());

/* ================= FASE 3: búsqueda y flechas ================= */
check('buscador visible con 4 envíos', !(await page.locator('#ship-search-wrap').isHidden()));
await page.evaluate(() => { if (document.activeElement) document.activeElement.blur(); });
await page.keyboard.press('/');
check('tecla / enfoca el buscador', (await active()) === 'ship-search', await active());
await page.keyboard.type('valpara');
await page.waitForTimeout(200);
check('búsqueda filtra por región (sin tilde)', (await page.locator('.ship-item').count()) === 1 && (await page.textContent('.ship-item .ship-name')).trim() === 'Luis Soto', await page.locator('.ship-item').allTextContents());
check('contador muestra 1 de 4', (await page.textContent('#sidebar-count')).trim() === '1 de 4', await page.textContent('#sidebar-count'));
await page.keyboard.press('Escape');
await page.waitForTimeout(200);
check('Escape limpia la búsqueda', (await page.inputValue('#ship-search')) === '' && (await page.locator('.ship-item').count()) === 4, [await page.inputValue('#ship-search'), await page.locator('.ship-item').count()]);
check('foco sigue en buscador tras Escape', (await active()) === 'ship-search', await active());
await page.keyboard.type('zzzz');
await page.waitForTimeout(200);
check('sin resultados muestra mensaje y botón', (await page.locator('.ship-empty').count()) === 1 && (await page.locator('[data-action="clear-search"]').count()) === 1, await page.locator('.ship-empty').textContent());
await page.click('[data-action="clear-search"]');
await page.waitForTimeout(200);
check('Limpiar búsqueda restaura lista y foco', (await page.locator('.ship-item').count()) === 4 && (await active()) === 'ship-search', await active());

await page.locator('#ship-search').blur();
await page.click('.ship-item:nth-child(1)');
await page.waitForTimeout(180);
check('click selecciona #01 con foco en lista', (await selectedNum()) === 'Envío #01' && (await active()).includes('ship-item'), [await selectedNum(), await active()]);
await page.keyboard.press('ArrowDown');
await page.waitForTimeout(200);
check('ArrowDown selecciona #02 y mantiene foco', (await selectedNum()) === 'Envío #02' && (await active()).includes('ship-item'), [await selectedNum(), await active()]);
await page.keyboard.press('ArrowDown');
await page.waitForTimeout(180);
check('ArrowDown selecciona #03', (await selectedNum()) === 'Envío #03', await selectedNum());
await page.keyboard.press('ArrowDown');
await page.waitForTimeout(180);
check('ArrowDown selecciona #04', (await selectedNum()) === 'Envío #04', await selectedNum());
await page.keyboard.press('ArrowDown');
await page.waitForTimeout(180);
check('ArrowDown en el último se mantiene', (await selectedNum()) === 'Envío #04', await selectedNum());
await page.keyboard.press('ArrowUp');
await page.waitForTimeout(180);
check('ArrowUp sube a #03', (await selectedNum()) === 'Envío #03', await selectedNum());
await page.keyboard.press('End');
await page.waitForTimeout(180);
check('End va al último (#04)', (await selectedNum()) === 'Envío #04', await selectedNum());
await page.keyboard.press('Home');
await page.waitForTimeout(180);
check('Home va al primero (#01)', (await selectedNum()) === 'Envío #01', await selectedNum());

await page.fill('#ship-search', 'luis');
await page.waitForTimeout(200);
check('filtro luis deja 1 visible', (await page.locator('.ship-item').count()) === 1, await page.locator('.ship-item').count());
await page.focus('#ship-search');
await page.keyboard.press('ArrowDown');
await page.waitForTimeout(200);
check('ArrowDown en buscador selecciona el resultado visible (#02)', (await selectedNum()) === 'Envío #02', await selectedNum());
await page.fill('#ship-search', '');
await page.waitForTimeout(150);
await page.click('.ship-item:nth-child(1)');
await page.waitForTimeout(150);

/* ================= FASE 4: duplicados ================= */
check('sin aviso de duplicado en envío normal', (await page.locator('.dup-warn').count()) === 0);
await page.click('[data-action="duplicate"]');
await page.waitForTimeout(300);
check('duplicar crea envío #02', (await page.locator('.ship-item').count()) === 5 && (await selectedNum()) === 'Envío #02', [await page.locator('.ship-item').count(), await selectedNum()]);
check('duplicado muestra aviso de posible duplicado', (await page.locator('.dup-warn').count()) === 1, await warns());
check('aviso menciona envío original, teléfono y correo', (await warns()).includes('Envío #01') && (await warns()).includes('el mismo teléfono y correo'), await warns());
check('duplicado sigue listo para exportar (no bloquea)', (await page.textContent('[data-editor-status]')).includes('Listo para exportar'));
await page.fill('#f-correo', 'copia@correo.cl');
await page.waitForTimeout(200);
check('al cambiar solo correo aún comparte teléfono', (await page.locator('.dup-warn').count()) === 1 && (await warns()).includes('el mismo teléfono'), await warns());
await page.fill('#f-telefono', '934567890');
await page.locator('#f-telefono').blur();
await page.waitForTimeout(200);
check('al cambiar teléfono desaparece el aviso', (await page.locator('.dup-warn').count()) === 0, await warns());
await page.fill('#f-telefono', '912345678');
await page.locator('#f-telefono').blur();
await page.waitForTimeout(200);
check('teléfono normalizado al salir detecta duplicado', (await page.locator('.dup-warn').count()) === 1 && (await warns()).includes('el mismo teléfono'), await warns());
await page.click('[data-action="delete"]');
await page.waitForTimeout(250);
check('eliminar el duplicado deja 4 y sin avisos', (await page.locator('.ship-item').count()) === 4 && (await page.locator('.dup-warn').count()) === 0, [await page.locator('.ship-item').count(), await warns()]);

/* ================= FASE 5: modal de éxito ================= */
await page.click('.ship-item:nth-child(4)');
await page.waitForTimeout(200);
check('envío #04 (Pedro) incompleto', (await page.textContent('[data-editor-status]')).includes('Falta'), await page.textContent('[data-editor-status]'));
await page.click('[data-action="delete"]');
await page.waitForTimeout(250);
check('quedan 3 envíos con 2 listos', (await page.locator('.ship-item').count()) === 3 && (await page.textContent('#stat-ready')) === '2', [await page.locator('.ship-item').count(), await page.textContent('#stat-ready')]);
await page.click('#btn-export');
await page.waitForTimeout(1000);
check('modal de éxito aparece', (await page.locator('.modal').count()) === 1 && (await page.textContent('.modal-title')).includes('Planilla lista'), await page.locator('.modal-title').allTextContents());
check('botón Empezar nueva carga presente', (await page.locator('#modal-start-new').count()) === 1);
check('foco inicial en Entendido', (await activeText()).includes('Entendido'), await activeText());
await page.click('#modal-start-new');
await page.waitForTimeout(350);
check('Empezar nueva carga cierra modal y deja 1 envío vacío', (await page.locator('.modal').count()) === 0 && (await page.locator('.ship-item').count()) === 1 && (await page.inputValue('#f-nombre')) === '', [await page.locator('.ship-item').count(), await page.inputValue('#f-nombre')]);
check('nuevo envío conserva últimas preferencias S/No', (await page.locator('input[name="tamano"][value="S"]').isChecked()) && (await page.locator('input[name="garantia"][value="No"]').isChecked()));
check('foco en nombre tras nueva carga', (await active()) === 'f-nombre', await active());
check('toast con Deshacer tras nueva carga', (await page.locator('.toast-action').count()) >= 1 && (await toastText()).includes('Borrador borrado'), await toastText());
await page.locator('.toast-action').last().click();
await page.waitForTimeout(300);
check('Deshacer restaura los 3 envíos (2 listos)', (await page.locator('.ship-item').count()) === 3 && (await page.textContent('#stat-ready')) === '2', [await page.locator('.ship-item').count(), await page.textContent('#stat-ready')]);

/* ================= FASE 6: persistencia ================= */
await page.waitForTimeout(450);
await page.reload();
await page.waitForTimeout(450);
check('recarga conserva 3 envíos', (await page.locator('.ship-item').count()) === 3, await page.locator('.ship-item').count());
check('buscador visible tras recarga', !(await page.locator('#ship-search-wrap').isHidden()));
await page.fill('#ship-search', 'ana');
await page.waitForTimeout(200);
check('filtro ana deja 1 de 3', (await page.locator('.ship-item').count()) === 1 && (await page.textContent('#sidebar-count')).trim() === '1 de 3', [await page.locator('.ship-item').count(), await page.textContent('#sidebar-count')]);
await page.waitForTimeout(450);
await page.reload();
await page.waitForTimeout(450);
check('la búsqueda no persiste al recargar', (await page.inputValue('#ship-search')) === '' && (await page.locator('.ship-item').count()) === 3, [await page.inputValue('#ship-search'), await page.locator('.ship-item').count()]);

console.log('LOGS:', JSON.stringify(logs));
console.log(fails ? `FALLAS: ${fails}` : 'TODO OK');
await browser.close();
process.exit(fails ? 1 : 0);
