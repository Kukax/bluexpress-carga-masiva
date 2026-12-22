// Prueba de interfaz de los arreglos QOL (Chrome headless):
// duplicados globales + aviso al exportar, búsqueda sincronizada y ampliada,
// aviso de cobertura por valor, foco/scroll móvil y direcciones recientes offline.
// Requiere:  npm install playwright-core
// Uso:       node tools/test_ui_qol_fixes.mjs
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

async function fillReady(page, d) {
  await page.fill('#f-nombre', d.nombre);
  await page.fill('#f-apellido', d.apellido || 'Pérez');
  await page.fill('#f-telefono', d.telefono);
  await page.fill('#f-correo', d.correo);
  await page.locator('#f-region').selectOption({ label: d.region || 'Región Metropolitana' });
  await page.waitForTimeout(60);
  await page.locator('#f-comuna').selectOption({ label: d.comuna || 'Providencia' });
  await page.fill('#f-calle', d.calle || 'Av. Providencia');
  await page.fill('#f-numero', d.numero || '1234');
  if (d.dpto) await page.fill('#f-dpto', d.dpto);
  if (d.referencia) await page.fill('#f-referencia', d.referencia);
  await page.fill('#f-descripcion', d.descripcion || 'Ropa');
  await page.fill('#f-valor', d.valor || '10000');
  await page.click(`.seg-opt:has(input[value="${d.garantia || 'No'}"])`);
  if (d.garantia === 'Sí') await page.fill('#f-boleta', d.boleta || 'B-1');
  await page.click(`.size-opt:has(input[value="${d.tamano || 'M'}"])`);
  await page.waitForTimeout(80);
}

/* ====================== 1. Escritorio: hallazgos 1-3 ====================== */
const context = await browser.newContext({ viewport: { width: 1440, height: 950 }, acceptDownloads: true, locale: 'es-CL' });
const page = await context.newPage();
const logs = [];
page.on('console', (m) => { if ((m.type() === 'error' || m.type() === 'warning') && !/Failed to load resource|net::ERR_/.test(m.text())) logs.push(`[console.${m.type()}] ${m.text()}`); });
page.on('pageerror', (e) => logs.push('[pageerror] ' + e.message));
const active = () => page.evaluate(() => (document.activeElement ? (document.activeElement.id || document.activeElement.tagName) : null));
const selectedNum = async () => (await page.textContent('.envio-num')).trim();

await page.goto(APP);
await page.waitForTimeout(350);

await fillReady(page, {
  nombre: 'Ana', apellido: 'Lagos', telefono: '912345678', correo: 'ana@correo.cl',
  dpto: 'Depto 52 B', referencia: 'Frente a la plaza', valor: '120000', garantia: 'No', tamano: 'M'
});

/* --- Hallazgo 3: aviso de cobertura sobre $85.000 --- */
check('aviso de cobertura visible con garantía No y valor > $85.000',
  !(await page.locator('[data-warn-for="valor"]').isHidden()) && (await page.locator('[data-warn-for="valor"]').textContent()).includes('$85.000'),
  await page.locator('[data-warn-for="valor"]').textContent());
check('con aviso de cobertura el envío sigue listo (no bloquea)',
  (await page.textContent('[data-editor-status]')).includes('Listo para exportar') && (await page.textContent('#stat-ready')) === '1');
await page.fill('#f-valor', '85000');
await page.waitForTimeout(120);
check('en $85.000 exactos no hay aviso de cobertura', await page.locator('[data-warn-for="valor"]').isHidden());
await page.fill('#f-valor', '85001');
await page.waitForTimeout(120);
check('en $85.001 vuelve el aviso de cobertura', !(await page.locator('[data-warn-for="valor"]').isHidden()));
await page.click('.seg-opt:has(input[value="Sí"])');
await page.waitForTimeout(120);
check('al activar garantía desaparece aviso de cobertura y aparece aviso de boleta',
  (await page.locator('[data-warn-for="valor"]').isHidden()) && !(await page.locator('[data-warn-for="boleta"]').isHidden()));
await page.fill('#f-boleta', 'B-123');
await page.locator('#f-boleta').blur();
await page.waitForTimeout(120);
check('con boleta tampoco queda aviso de boleta', await page.locator('[data-warn-for="boleta"]').isHidden());
await page.click('.seg-opt:has(input[value="No"])');
await page.fill('#f-valor', '50000');
await page.waitForTimeout(120);
check('sin garantía y valor bajo no hay avisos', (await page.locator('[data-warn-for="valor"]').isHidden()) && (await page.locator('[data-warn-for="boleta"]').isHidden()));

/* --- Crear envío 2 listo --- */
await page.click('#btn-add');
await page.waitForTimeout(250);
await fillReady(page, {
  nombre: 'Luis', apellido: 'Soto', telefono: '923456789', correo: 'luis@correo.cl',
  region: 'Valparaíso', comuna: 'Valparaíso', calle: 'Calle Uno', numero: '55',
  dpto: 'Casa 2', descripcion: 'Libros', valor: '25000', garantia: 'Sí', boleta: 'B-2', tamano: 'XS'
});

/* --- Hallazgo 2: búsqueda ampliada y sincronizada --- */
await page.fill('#ship-search', 'depto 52');
await page.waitForTimeout(160);
check('búsqueda encuentra por Dpto', (await page.locator('.ship-item').count()) === 1 && (await page.textContent('.ship-item .ship-name')).trim() === 'Ana Lagos',
  await page.locator('.ship-item').allTextContents());
await page.fill('#ship-search', 'frente a la plaza');
await page.waitForTimeout(160);
check('búsqueda encuentra por Referencia', (await page.locator('.ship-item').count()) === 1 && (await page.textContent('.ship-item .ship-name')).trim() === 'Ana Lagos');
await page.fill('#ship-search', 'xs');
await page.waitForTimeout(160);
check('búsqueda encuentra por Tamaño', (await page.locator('.ship-item').count()) === 1 && (await page.textContent('.ship-item .ship-name')).trim() === 'Luis Soto',
  await page.locator('.ship-item').allTextContents());
await page.fill('#ship-search', 'tamano xs');
await page.waitForTimeout(160);
check('búsqueda encuentra por "tamano xs"', (await page.locator('.ship-item').count()) === 1 && (await page.textContent('.ship-item .ship-name')).trim() === 'Luis Soto');
await page.fill('#ship-search', 'garantia si');
await page.waitForTimeout(160);
check('búsqueda encuentra por Garantía', (await page.locator('.ship-item').count()) === 1 && (await page.textContent('.ship-item .ship-name')).trim() === 'Luis Soto');
await page.fill('#ship-search', 'casa 2');
await page.waitForTimeout(160);
check('búsqueda sigue encontrando por Dpto del envío 2', (await page.locator('.ship-item').count()) === 1);
await page.fill('#ship-search', 'ana lagos');
await page.waitForTimeout(160);
check('búsqueda "ana lagos" muestra 1 de 2', (await page.locator('.ship-item').count()) === 1 && (await page.textContent('#sidebar-count')).trim() === '1 de 2',
  await page.textContent('#sidebar-count'));
await page.click('.ship-item');
await page.waitForTimeout(160);
check('al hacer clic se selecciona el envío filtrado', (await selectedNum()) === 'Envío #01');
await page.fill('#f-nombre', 'Beto');
await page.waitForTimeout(220);
check('al editar con búsqueda activa el que ya no calza desaparece y baja el contador',
  (await page.locator('.ship-item').count()) === 0 && (await page.textContent('#sidebar-count')).trim() === '0 de 2' && (await page.locator('.ship-empty').count()) === 1,
  [await page.locator('.ship-item').count(), await page.textContent('#sidebar-count'), await page.locator('.ship-empty').allTextContents()]);
check('el mensaje de sin resultados aparece al instante', (await page.locator('.ship-empty').textContent()).includes('Sin resultados para'));
await page.click('[data-action="clear-search"]');
await page.waitForTimeout(160);
check('limpiar búsqueda restaura los 2 envíos y contador', (await page.locator('.ship-item').count()) === 2 && (await page.textContent('#sidebar-count')).trim() === '2 de 50' && (await page.inputValue('#ship-search')) === '');
await page.fill('#f-nombre', 'Ana');
await page.waitForTimeout(140);

/* --- Hallazgo 1: duplicados globales y aviso al exportar --- */
await page.click('.ship-item:nth-child(2)');
await page.waitForTimeout(160);
await page.click('[data-action="duplicate"]');
await page.waitForTimeout(300);
check('duplicar crea envío #03', (await page.locator('.ship-item').count()) === 3 && (await selectedNum()) === 'Envío #03');
check('ambos envíos duplicados se marcan en la lista', (await page.locator('.ship-item.has-dup').count()) === 2 && (await page.locator('.ship-item .ship-dup').count()) === 2,
  [await page.locator('.ship-item.has-dup').count(), await page.locator('.ship-item .ship-dup').count()]);
check('el título del ítem avisa posible duplicado', (await page.locator('.ship-item.has-dup').nth(0).getAttribute('title')).includes('Posible duplicado'));
check('el editor muestra aviso con envío original, teléfono y correo',
  (await page.locator('.dup-warn').count()) === 1 && (await page.locator('.dup-warn').textContent()).includes('Envío #02') && (await page.locator('.dup-warn').textContent()).includes('el mismo teléfono y correo'),
  await page.locator('.dup-warn').allTextContents());
await page.fill('#f-correo', 'copia@correo.cl');
await page.waitForTimeout(180);
check('al cambiar solo correo sigue duplicado por teléfono', (await page.locator('.dup-warn').count()) === 1 && (await page.locator('.dup-warn').textContent()).includes('el mismo teléfono') && !(await page.locator('.dup-warn').textContent()).includes('el mismo teléfono y correo'));
await page.fill('#f-telefono', '934567890');
await page.locator('#f-telefono').blur();
await page.waitForTimeout(220);
check('al cambiar correo y teléfono desaparece el aviso y las marcas de ambos', (await page.locator('.dup-warn').count()) === 0 && (await page.locator('.ship-item.has-dup').count()) === 0 && (await page.locator('.ship-item .ship-dup').count()) === 0,
  [await page.locator('.dup-warn').count(), await page.locator('.ship-item.has-dup').count()]);
await page.fill('#f-correo', 'luis@correo.cl');
await page.fill('#f-telefono', '923456789');
await page.locator('#f-telefono').blur();
await page.waitForTimeout(240);
check('al restaurar datos vuelven las marcas y el aviso actual', (await page.locator('.ship-item.has-dup').count()) === 2 && (await page.locator('.dup-warn').count()) === 1 && (await page.locator('.dup-warn').textContent()).includes('Envío #02'),
  await page.locator('.dup-warn').allTextContents());
await page.click('.ship-item:nth-child(2)');
await page.waitForTimeout(200);
check('el envío original también muestra el aviso actualizado hacia el #03', (await page.locator('.dup-warn').count()) === 1 && (await page.locator('.dup-warn').textContent()).includes('Envío #03'),
  await page.locator('.dup-warn').allTextContents());
await page.click('#btn-export');
await page.waitForTimeout(350);
check('exportar con duplicados abre modal de advertencia', (await page.locator('.modal').count()) === 1 && (await page.locator('.modal-title').textContent()).includes('posible duplicado'),
  await page.locator('.modal-title').allTextContents());
check('el modal de duplicados lista el par y sus datos compartidos',
  (await page.locator('.modal .err-item').count()) === 1 && (await page.locator('.modal .err-item').textContent()).includes('Envío #02') && (await page.locator('.modal .err-item').textContent()).includes('Envío #03') && (await page.locator('.modal .err-item').textContent()).includes('el mismo teléfono y correo'),
  await page.locator('.modal .err-item').allTextContents());
await page.click('.modal [data-modal-close]');
await page.waitForTimeout(200);
check('volver a revisar cierra el modal sin exportar', (await page.locator('.modal').count()) === 0);
await page.click('#btn-export');
await page.waitForTimeout(350);
const [dupDownload] = await Promise.all([page.waitForEvent('download'), page.click('#modal-export-dup')]);
await page.waitForTimeout(450);
check('exportar de todos modos descarga la planilla', /^plantilla-envio-masivo-bx_\d{4}-\d{2}-\d{2}_\d{4}\.xlsx$/.test(dupDownload.suggestedFilename()), dupDownload.suggestedFilename());
check('tras exportar aparece el modal de éxito con 3 envíos', (await page.locator('.modal-title').textContent()).includes('Planilla lista') && (await page.locator('.summary-box').textContent()).includes('Envíos exportados3'),
  await page.locator('.summary-box').allTextContents());
await page.click('.modal [data-modal-close]');
await page.waitForTimeout(200);
check('sin errores de consola en escritorio', logs.length === 0, logs);
await context.close();

/* ====================== 2. Móvil: hallazgo 4 ====================== */
const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'es-CL' });
const mp = await mctx.newPage();
const mlogs = [];
mp.on('pageerror', (e) => mlogs.push('[pageerror] ' + e.message));
await mp.goto(APP);
await mp.waitForTimeout(350);
await fillReady(mp, { nombre: 'Móvil', apellido: 'Uno', telefono: '911111111', correo: 'uno@correo.cl', calle: 'Calle Uno', numero: '10' });
await mp.click('#btn-add');
await mp.waitForTimeout(250);
await fillReady(mp, { nombre: 'Móvil', apellido: 'Dos', telefono: '922222222', correo: 'dos@correo.cl', calle: 'Calle Dos', numero: '20' });
await mp.evaluate(() => window.scrollTo(0, 0));
await mp.waitForTimeout(150);
await mp.click('.ship-item:nth-child(1)');
await mp.waitForTimeout(800);
const mobileState = await mp.evaluate(() => {
  const editor = document.getElementById('editor');
  const foot = document.querySelector('.editor-foot');
  const er = editor.getBoundingClientRect();
  const fr = foot.getBoundingClientRect();
  return {
    active: document.activeElement ? document.activeElement.id : null,
    selected: document.querySelector('.envio-num').textContent.trim(),
    editorTop: er.top,
    footPosition: getComputedStyle(foot).position,
    footTop: fr.top,
    footBottom: fr.bottom,
    vh: window.innerHeight,
    scrollY: window.scrollY
  };
});
check('móvil: tocar envío en la lista selecciona el #01', mobileState.selected === 'Envío #01', mobileState);
check('móvil: el foco pasa al editor', mobileState.active === 'editor', mobileState);
check('móvil: la vista se desplaza hasta el editor', mobileState.editorTop >= -12 && mobileState.editorTop < 150 && mobileState.scrollY > 100, mobileState);
check('móvil: pie de navegación queda sticky y visible abajo',
  mobileState.footPosition === 'sticky' && mobileState.footBottom <= mobileState.vh + 2 && mobileState.footTop < mobileState.vh, mobileState);
check('móvil: sin errores de página', mlogs.length === 0, mlogs);
await mctx.close();

/* ====================== 3. Direcciones recientes offline (hallazgo 5) ====================== */
const rctx = await browser.newContext({ viewport: { width: 1440, height: 950 }, locale: 'es-CL' });
let offline = false;
let emptyOnline = false;
const PROV = 'Avenida Providencia 1234, Providencia, Santiago, Metropolitana de Santiago, 7500571, CHL';
await rctx.route('https://geocode.arcgis.com/**', async (route) => {
  const url = new URL(route.request().url());
  if (offline) { await route.abort('internetdisconnected'); return; }
  if (url.pathname.endsWith('/suggest')) {
    const q = (url.searchParams.get('text') || '').toLowerCase();
    const suggestions = (!emptyOnline && q.includes('providencia')) ? [{ text: PROV, magicKey: 'mk-prov' }] : [];
    await route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ suggestions }) });
    return;
  }
  if (url.pathname.endsWith('/findAddressCandidates')) {
    const attrs = { Region: 'Metropolitana de Santiago', RegionAbbr: 'RM', City: 'Providencia', StAddr: 'Avenida Providencia 1234', AddNum: '1234' };
    await route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ candidates: [{ attributes: attrs }] }) });
    return;
  }
  await route.continue();
});
const rp = await rctx.newPage();
const rlogs = [];
rp.on('pageerror', (e) => rlogs.push('[pageerror] ' + e.message));
await rp.goto(APP);
await rp.waitForTimeout(350);
await rp.fill('#f-calle', 'Avenida Providencia 1234');
await rp.waitForTimeout(750);
await rp.click('.addr-option');
await rp.waitForTimeout(400);
const storedRecent = await rp.evaluate(() => {
  const raw = localStorage.getItem('bx_carga_masiva_direcciones_recientes_v1');
  return raw ? JSON.parse(raw) : null;
});
check('al elegir una sugerencia se guarda en direcciones recientes',
  Array.isArray(storedRecent) && storedRecent.length === 1 && storedRecent[0].calle === 'Avenida Providencia' &&
  storedRecent[0].comuna === 'Providencia' && storedRecent[0].numero === '1234' &&
  storedRecent[0].region === 'Región Metropolitana de Santiago', storedRecent);
offline = true;
await rp.reload();
await rp.waitForTimeout(450);
await rp.click('#btn-add');
await rp.waitForTimeout(250);
check('nuevo envío tras recargar está vacío', (await rp.inputValue('#f-calle')) === '' && (await rp.inputValue('#f-region')) === '');
await rp.fill('#f-calle', 'Avenida Providencia 1234');
await rp.waitForTimeout(750);
const offlineBox = await rp.evaluate(() => {
  const box = document.querySelector('#addr-suggest');
  const msg = document.querySelector('[data-addr-msg]');
  return {
    hidden: box ? box.hidden : true,
    options: Array.from(document.querySelectorAll('.addr-option')).map((o) => ({
      main: o.querySelector('.addr-opt-main') ? o.querySelector('.addr-opt-main').textContent.trim() : '',
      recent: o.classList.contains('is-recent'),
      tag: o.querySelector('.addr-opt-tag') ? o.querySelector('.addr-opt-tag').textContent.trim() : ''
    })),
    msg: msg && !msg.hidden ? msg.textContent.trim() : ''
  };
});
check('sin conexión aparecen las direcciones recientes que calzan',
  offlineBox.hidden === false && offlineBox.options.length === 1 && offlineBox.options[0].recent &&
  offlineBox.options[0].tag === 'Reciente' && offlineBox.options[0].main === 'Avenida Providencia 1234', offlineBox);
check('el desplegable explica que no hay conexión y muestra recientes', offlineBox.msg.includes('Sin conexión') && offlineBox.msg.includes('recientes'), offlineBox.msg);
await rp.click('.addr-option');
await rp.waitForTimeout(250);
const appliedOffline = await rp.evaluate(() => ({
  region: document.getElementById('f-region').value,
  comuna: document.getElementById('f-comuna').value,
  calle: document.getElementById('f-calle').value,
  numero: document.getElementById('f-numero').value
}));
check('elegir una reciente sin conexión completa región, comuna, calle y número',
  appliedOffline.region === 'Región Metropolitana de Santiago' && appliedOffline.comuna === 'Providencia' &&
  appliedOffline.calle === 'Avenida Providencia' && appliedOffline.numero === '1234', appliedOffline);
offline = false;
await rp.fill('#f-calle', 'Avenida Providencia 12');
await rp.waitForTimeout(750);
const onlineBox = await rp.evaluate(() => Array.from(document.querySelectorAll('.addr-option')).map((o) => ({
  recent: o.classList.contains('is-recent'),
  tag: o.querySelector('.addr-opt-tag') ? o.querySelector('.addr-opt-tag').textContent.trim() : ''
})));
check('con conexión y resultados en línea no se mezclan direcciones recientes',
  onlineBox.length === 1 && !onlineBox[0].recent && onlineBox[0].tag === '', onlineBox);
emptyOnline = true;
await rp.fill('#f-calle', 'Avenida Providencia 1234');
await rp.waitForTimeout(750);
const emptyOnlineBox = await rp.evaluate(() => {
  const msg = document.querySelector('[data-addr-msg]');
  return {
    options: Array.from(document.querySelectorAll('.addr-option')).map((o) => ({
      recent: o.classList.contains('is-recent'),
      tag: o.querySelector('.addr-opt-tag') ? o.querySelector('.addr-opt-tag').textContent.trim() : ''
    })),
    msg: msg && !msg.hidden ? msg.textContent.trim() : ''
  };
});
check('si en línea no hay coincidencias ofrece la dirección reciente guardada',
  emptyOnlineBox.options.length === 1 && emptyOnlineBox.options[0].recent && emptyOnlineBox.options[0].tag === 'Reciente' &&
  emptyOnlineBox.msg.includes('Sin coincidencias en línea') && emptyOnlineBox.msg.includes('recientes'), emptyOnlineBox);
await rp.fill('#f-calle', 'Camino Sin Resultados');
await rp.waitForTimeout(650);
await rp.fill('#f-calle', 'Avenida Providencia 1234');
await rp.waitForTimeout(300);
const cachedBox = await rp.evaluate(() => {
  const msg = document.querySelector('[data-addr-msg]');
  return {
    recent: Array.from(document.querySelectorAll('.addr-option')).some((o) => o.classList.contains('is-recent')),
    msg: msg && !msg.hidden ? msg.textContent.trim() : '',
    boxHidden: document.querySelector('#addr-suggest').hidden
  };
});
check('la repetición desde caché vacía también ofrece recientes y no falla',
  cachedBox.boxHidden === false && cachedBox.recent && cachedBox.msg.includes('Sin coincidencias en línea'), cachedBox);
check('sin errores de página en recientes offline', rlogs.length === 0, rlogs);
await rctx.close();

await browser.close();
console.log(fails ? `\nFALLAS: ${fails}` : '\nTODO OK');
process.exit(fails ? 1 : 0);
