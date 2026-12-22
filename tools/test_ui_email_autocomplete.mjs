// Prueba de interfaz del autocompletado de correo (Chrome headless).
// Verifica sugerencias desde correos escritos antes en este navegador, historial
// local persistente, teclado, mouse/toque, privacidad sin red y borradores.
// Requiere:  npm install playwright-core
// Uso:       node tools/test_ui_email_autocomplete.mjs
// Variables opcionales: CHROME_PATH (ruta a chrome.exe).
import { chromium } from 'playwright-core';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const APP = pathToFileURL(path.join(HERE, '..', 'index.html')).href;
const DRAFT_KEY = 'bx_carga_masiva_borrador_v1';
const EMAIL_KEY = 'bx_carga_masiva_correos_recientes_v1';

let fails = 0;
function check(name, cond, extra) {
  if (!cond) fails++;
  console.log((cond ? 'PASS ' : 'FAIL ') + name + (extra !== undefined ? ' -> ' + JSON.stringify(extra) : ''));
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await chromium.launch({ executablePath: CHROME, headless: true });

/* ====================== 1. Escritorio: historial y teclado ====================== */
const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 }, acceptDownloads: true, locale: 'es-CL' });
const page = await ctx.newPage();
const logs = [];
const externalReqs = [];
page.on('console', (m) => {
  if ((m.type() === 'error' || m.type() === 'warning') && !/Failed to load resource|net::ERR_/.test(m.text())) {
    logs.push(`[console.${m.type()}] ${m.text()}`);
  }
});
page.on('pageerror', (e) => logs.push('[pageerror] ' + e.message));
page.on('request', (req) => {
  if (!req.url().startsWith('file:')) externalReqs.push(req.url());
});

const active = () => page.evaluate(() => (document.activeElement ? (document.activeElement.id || document.activeElement.tagName) : null));
const storedEmails = () => page.evaluate((k) => {
  const raw = localStorage.getItem(k);
  if (!raw) return null;
  try { return JSON.parse(raw); } catch (e) { return 'RAW:' + raw; }
}, EMAIL_KEY);
const draftCorreo = () => page.evaluate((k) => {
  const raw = localStorage.getItem(k);
  if (!raw) return null;
  const d = JSON.parse(raw);
  const s = d.shipments.find((x) => x.id === d.selectedId);
  return s ? s.correo : null;
}, DRAFT_KEY);
const boxState = () => page.evaluate(() => {
  const box = document.querySelector('#email-suggest');
  const input = document.querySelector('#f-correo');
  const wrap = document.querySelector('[data-wrap="correo"]');
  return {
    exists: !!box,
    hidden: box ? box.hidden : null,
    expanded: input ? input.getAttribute('aria-expanded') : null,
    activeDesc: input ? input.getAttribute('aria-activedescendant') : null,
    role: input ? input.getAttribute('role') : null,
    options: Array.from(document.querySelectorAll('#email-suggest .email-option')).map((o, i) => ({
      idx: i,
      text: (o.querySelector('.addr-opt-main') || {}).textContent || '',
      active: o.classList.contains('is-active'),
      selected: o.getAttribute('aria-selected'),
      role: o.getAttribute('role')
    })),
    attrib: box ? (box.querySelector('.addr-attrib') || {}).textContent || '' : '',
    valid: wrap ? wrap.classList.contains('is-valid') : null,
    errorHidden: wrap ? wrap.querySelector('[data-error-for="correo"]').hidden : null
  };
});
const readyDraft = async () => { await wait(380); };

await page.goto(APP);
await wait(350);

let st = await boxState();
check('lista de correo existe y parte oculta con atributos de combobox',
  st.exists && st.hidden === true && st.expanded === 'false' && st.role === 'combobox', st);

/* --- Correo nuevo en envío 1: sin sugerencias, se guarda al salir --- */
await page.fill('#f-correo', 'ana.lopez@correo.cl');
await wait(80);
st = await boxState();
check('primer correo escrito no muestra lista', st.hidden === true && st.options.length === 0, st);
await page.locator('#f-correo').blur();
await wait(120);
check('al salir se guarda el primer correo en el historial local',
  JSON.stringify(await storedEmails()) === JSON.stringify(['ana.lopez@correo.cl']), await storedEmails());
await readyDraft();
check('el historial usa una clave separada del borrador',
  (await storedEmails()) !== null && (await draftCorreo()) === 'ana.lopez@correo.cl', { draft: await draftCorreo() });

await page.fill('#f-correo', 'correo-invalido');
await page.locator('#f-correo').blur();
await wait(120);
check('un correo inválido no se guarda en el historial',
  JSON.stringify(await storedEmails()) === JSON.stringify(['ana.lopez@correo.cl']), await storedEmails());
await page.fill('#f-correo', 'ana.lopez@correo.cl');
await page.locator('#f-correo').blur();
await wait(120);

/* --- Envío 2 con segundo correo --- */
await page.click('#btn-add');
await wait(300);
check('nuevo envío parte con foco en nombre y correo vacío',
  (await active()) === 'f-nombre' && (await page.inputValue('#f-correo')) === '', await active());
await page.focus('#f-correo');
await wait(80);
st = await boxState();
check('al enfocar vacío no se abre la lista sola', st.hidden === true && st.options.length === 0, st);
await page.keyboard.type('luis.soto@empresa.cl');
await wait(80);
st = await boxState();
check('escribir un correo nuevo no abre sugerencias aunque exista historial', st.hidden === true, st);
await page.locator('#f-correo').blur();
await wait(120);
check('el historial queda ordenado por uso reciente',
  JSON.stringify(await storedEmails()) === JSON.stringify(['luis.soto@empresa.cl', 'ana.lopez@correo.cl']),
  await storedEmails());

/* --- Envío 3: sugerencias, orden, teclado y selección --- */
await page.click('#btn-add');
await wait(300);
await page.focus('#f-correo');
await page.keyboard.type('a');
await wait(80);
st = await boxState();
check('al escribir una letra se abren los correos anteriores coincidentes',
  st.hidden === false && st.expanded === 'true' && st.options.length === 2, st);
check('coincidencia por prefijo se prioriza sobre coincidencia interna',
  st.options[0].text === 'ana.lopez@correo.cl' && st.options[1].text === 'luis.soto@empresa.cl',
  st.options.map((o) => o.text));
check('primera opción activa, aria-activedescendant y rol option',
  st.activeDesc === 'email-opt-0' && st.options[0].active && st.options[0].selected === 'true' &&
  st.options[0].role === 'option', st);
check('la lista indica que los correos se guardan solo en este navegador',
  st.attrib.includes('este navegador'), st.attrib);

await page.fill('#f-correo', 'CORREO.CL');
await wait(80);
st = await boxState();
check('coincide sin distinguir mayúsculas ni posición (subcadena)',
  st.hidden === false && st.options.length === 1 && st.options[0].text === 'ana.lopez@correo.cl', st);
await page.fill('#f-correo', 'ana.lopez@correo.cl');
await wait(80);
st = await boxState();
check('si lo escrito ya es un correo exacto, la lista se cierra (Enter normal no se bloquea)', st.hidden === true, st);

await page.fill('#f-correo', '@');
await wait(80);
st = await boxState();
check('consulta con @ muestra ambos correos en orden de uso reciente',
  st.hidden === false && st.options.map((o) => o.text).join('|') === 'luis.soto@empresa.cl|ana.lopez@correo.cl', st.options);
await page.keyboard.press('ArrowDown');
st = await boxState();
check('ArrowDown baja a la segunda opción', st.activeDesc === 'email-opt-1' && st.options[1].active && st.options[0].selected === 'false', st);
await page.keyboard.press('ArrowUp');
st = await boxState();
check('ArrowUp vuelve a la primera opción', st.activeDesc === 'email-opt-0' && st.options[0].active, st);
await page.keyboard.press('Escape');
st = await boxState();
check('Escape cierra la lista sin cambiar lo escrito',
  st.hidden === true && st.expanded === 'false' && (await page.inputValue('#f-correo')) === '@', st);
await page.keyboard.press('ArrowDown');
await wait(40);
st = await boxState();
check('ArrowDown con la lista cerrada la reabre', st.hidden === false && st.options.length === 2 && st.activeDesc === 'email-opt-0', st);
await page.keyboard.press('ArrowDown');
await page.keyboard.press('Enter');
await wait(180);
st = await boxState();
check('Enter elige la opción activa y cierra la lista',
  st.hidden === true && st.expanded === 'false' && (await page.inputValue('#f-correo')) === 'ana.lopez@correo.cl', st);
check('el correo elegido queda válido y sin error', st.valid === true && st.errorHidden === true, st);
check('el correo elegido se marca en el borrador y en el historial reciente',
  (await page.locator('#f-correo').inputValue()) === 'ana.lopez@correo.cl' &&
  (await storedEmails())[0] === 'ana.lopez@correo.cl', await storedEmails());
await readyDraft();
check('el borrador guarda el correo elegido', (await draftCorreo()) === 'ana.lopez@correo.cl', await draftCorreo());
check('elegir un correo ya usado activa el aviso de posible duplicado',
  (await page.locator('.dup-warn').count()) === 1 && (await page.locator('.dup-warn').textContent()).includes('el mismo correo') &&
  (await page.locator('.dup-warn').textContent()).includes('Envío #01'),
  await page.locator('.dup-warn').allTextContents());
check('el foco permanece en el campo de correo tras elegir con Enter', (await active()) === 'f-correo', await active());
await page.keyboard.press('Enter');
await wait(80);
check('Enter con la lista cerrada pasa al siguiente campo (Región)', (await active()) === 'f-region', await active());

/* --- Envío 4: mouse, clic fuera, Tab y escritura manual --- */
await page.click('#btn-add');
await wait(300);
await page.focus('#f-correo');
await page.keyboard.type('empresa');
await wait(80);
st = await boxState();
check('coincidencia interna abre la lista', st.hidden === false && st.options.length === 1 && st.options[0].text === 'luis.soto@empresa.cl', st);
await page.click('#email-suggest .email-option');
await wait(180);
st = await boxState();
check('clic con mouse elige la sugerencia, cierra la lista y mantiene el foco',
  st.hidden === true && (await page.inputValue('#f-correo')) === 'luis.soto@empresa.cl' && (await active()) === 'f-correo',
  { st, active: await active() });
check('al elegir por mouse también avisa duplicado contra el envío que tenía ese correo',
  (await page.locator('.dup-warn').count()) === 1 && (await page.locator('.dup-warn').textContent()).includes('Envío #02'),
  await page.locator('.dup-warn').allTextContents());

await page.fill('#f-correo', 'ana');
await wait(80);
check('lista abierta antes de probar cierre por clic fuera', (await boxState()).hidden === false);
await page.click('#f-nombre');
await wait(80);
check('clic fuera del campo cierra la lista', (await boxState()).hidden === true);

await page.focus('#f-correo');
await page.fill('#f-correo', 'ana');
await wait(80);
check('lista abierta antes de probar Tab', (await boxState()).hidden === false);
await page.keyboard.press('Tab');
await wait(80);
st = await boxState();
check('Tab cierra la lista y deja continuar al siguiente campo',
  st.hidden === true && (await active()) === 'f-region' && (await page.inputValue('#f-correo')) === 'ana', st);

await page.focus('#f-correo');
await page.fill('#f-correo', 'nuevo.contacto@otro.cl');
await wait(80);
st = await boxState();
check('escribir un correo nuevo manualmente no es interferido', st.hidden === true && (await page.inputValue('#f-correo')) === 'nuevo.contacto@otro.cl', st);
await page.locator('#f-correo').blur();
await wait(120);
check('el correo nuevo se suma al historial al salir',
  JSON.stringify(await storedEmails()) === JSON.stringify(['nuevo.contacto@otro.cl', 'luis.soto@empresa.cl', 'ana.lopez@correo.cl']),
  await storedEmails());
check('el autocompletado de correo no hace ninguna petición de red', externalReqs.length === 0, externalReqs);

/* --- Deduplicación sin distinguir mayúsculas y persistencia al limpiar/recargar --- */
await page.fill('#f-correo', 'NUEVO.Contacto@Otro.cl');
await page.locator('#f-correo').blur();
await wait(120);
let hist = await storedEmails();
check('deduplica sin distinguir mayúsculas y conserva solo la versión más reciente',
  Array.isArray(hist) && hist.length === 3 && hist[0] === 'NUEVO.Contacto@Otro.cl' &&
  hist.filter((x) => x.toLowerCase() === 'nuevo.contacto@otro.cl').length === 1, hist);

await page.click('#btn-clear');
await wait(180);
await page.click('#modal-confirm-clear');
await wait(300);
check('Limpiar borra el borrador pero conserva el historial de correos',
  (await draftCorreo()) === '' && JSON.stringify(await storedEmails()) === JSON.stringify(hist), await storedEmails());
await page.reload();
await wait(450);
check('el historial de correos persiste tras recargar la página',
  JSON.stringify(await storedEmails()) === JSON.stringify(hist), await storedEmails());
await page.focus('#f-correo');
await page.keyboard.type('nuevo');
await wait(80);
st = await boxState();
check('tras recargar se sugieren los correos guardados antes',
  st.hidden === false && st.options.length === 1 && st.options[0].text === 'NUEVO.Contacto@Otro.cl', st);
await page.click('#email-suggest .email-option');
await wait(160);
check('se puede elegir la sugerencia tras recargar', (await page.inputValue('#f-correo')) === 'NUEVO.Contacto@Otro.cl');
check('sin errores de consola en escritorio', logs.length === 0, logs);
await ctx.close();

/* ====================== 2. Correos del borrador y límites ====================== */
const dctx = await browser.newContext({ viewport: { width: 1440, height: 950 }, locale: 'es-CL' });
const dp = await dctx.newPage();
const dlogs = [];
dp.on('pageerror', (e) => dlogs.push('[pageerror] ' + e.message));
dp.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR_/.test(m.text())) dlogs.push('[console.error] ' + m.text()); });
await dp.goto(APP);
await wait(300);
await dp.evaluate(({ draftKey, emailKey }) => {
  const now = Date.now();
  localStorage.setItem(draftKey, JSON.stringify({
    v: 1, selectedId: 'old2', savedAt: now, prefs: { tamano: '', garantia: 'No' },
    shipments: [
      { id: 'old1', nombre: 'Uno', correo: 'pedido@tienda.cl' },
      { id: 'old2', nombre: 'Dos', correo: 'otro@tienda.cl' }
    ]
  }));
  localStorage.setItem(emailKey, '{corrupto');
}, { draftKey: DRAFT_KEY, emailKey: EMAIL_KEY });
await dp.reload();
await wait(400);
const dstate = () => dp.evaluate(() => {
  const box = document.querySelector('#email-suggest');
  const input = document.querySelector('#f-correo');
  return {
    hidden: box ? box.hidden : null,
    options: Array.from(document.querySelectorAll('#email-suggest .email-option .addr-opt-main')).map((x) => x.textContent),
    expanded: input ? input.getAttribute('aria-expanded') : null
  };
});
await dp.focus('#f-correo');
await wait(60);
let dst = await dstate();
check('un historial corrupto no rompe la app ni abre la lista', dst.hidden === true && dlogs.length === 0, dlogs);
await dp.keyboard.press('ArrowDown');
await wait(60);
dst = await dstate();
check('si lo escrito coincide exacto con el correo actual no se auto-sugiere', dst.hidden === true, dst);
await dp.fill('#f-correo', 'ped');
await wait(80);
dst = await dstate();
check('se sugieren correos escritos en otros envíos del borrador aunque no haya historial local',
  dst.hidden === false && dst.options.join('|') === 'pedido@tienda.cl', dst);
await dp.evaluate((k) => localStorage.setItem(k, JSON.stringify(Array.from({ length: 15 }, (_, i) => 'persona' + i + '@correo.cl'))), EMAIL_KEY);
await dp.reload();
await wait(400);
await dp.fill('#f-correo', '@');
await wait(80);
dst = await dstate();
check('se muestran como máximo 6 sugerencias a la vez', dst.hidden === false && dst.options.length === 6, dst);
check('sin errores de página en el contexto de borrador', dlogs.length === 0, dlogs);
await dctx.close();

/* ====================== 3. Móvil: toque y ancho de la lista ====================== */
const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, locale: 'es-CL' });
const mp = await mctx.newPage();
const mlogs = [];
mp.on('pageerror', (e) => mlogs.push('[pageerror] ' + e.message));
await mp.goto(APP);
await wait(300);
await mp.evaluate((k) => localStorage.setItem(k, JSON.stringify(['tactil@correo.cl', 'otro@correo.cl'])), EMAIL_KEY);
await mp.reload();
await wait(350);
await mp.locator('#f-correo').tap();
await mp.keyboard.type('tac');
await wait(80);
const mstate = await mp.evaluate(() => {
  const box = document.querySelector('#email-suggest');
  const r = box.getBoundingClientRect();
  return {
    hidden: box.hidden,
    options: Array.from(document.querySelectorAll('#email-suggest .email-option .addr-opt-main')).map((x) => x.textContent),
    left: r.left, right: r.right, vw: window.innerWidth, width: r.width
  };
});
check('móvil: escribir muestra la sugerencia de correo dentro de la pantalla',
  mstate.hidden === false && mstate.options.join('|') === 'tactil@correo.cl' &&
  mstate.left >= 0 && mstate.right <= mstate.vw && mstate.width > 0, mstate);
await mp.locator('#email-suggest .email-option').tap();
await wait(160);
check('móvil: tocar la sugerencia completa el correo',
  (await mp.inputValue('#f-correo')) === 'tactil@correo.cl' && (await mp.evaluate(() => document.querySelector('#email-suggest').hidden)) === true,
  await mp.inputValue('#f-correo'));
check('móvil: sin errores de página', mlogs.length === 0, mlogs);
await mctx.close();

await browser.close();
console.log(fails ? `\n${fails} prueba(s) fallaron.` : '\nTodas las pruebas de autocompletado de correo pasaron.');
process.exit(fails ? 1 : 0);
