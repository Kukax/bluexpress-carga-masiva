// Prueba de interfaz de las sugerencias de dirección (Chrome headless).
// Simula las respuestas de ArcGIS World Geocoding para probar sin depender de Internet:
// debounce, búsqueda, navegación con teclado, selección con mouse, autocompletado de
// región/comuna, refinamiento asíncrono, errores de red y estado sin resultados.
// Requiere:  npm install playwright-core
// Uso:       node tools/test_ui_autocomplete.mjs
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

const PROV = 'Avenida Providencia 1234, Providencia, Santiago, Metropolitana de Santiago, 7500571, CHL';
const PROV_LC = 'Avenida Providencia 1234, Las Condes, Santiago, Metropolitana de Santiago, 7550000, CHL';
const SUGGESTIONS = {
  'avenida providencia 1234': [
    { text: PROV, magicKey: 'mk-prov' },
    { text: PROV, magicKey: 'mk-dup' }, // duplicado: la interfaz debe mostrarlo una sola vez
    { text: PROV_LC, magicKey: 'mk-lascondes' }
  ],
  'avenida alemania 500': [
    { text: 'Avenida Alemania 500, Temuco, Cautín, La Araucanía, 4810296, CHL', magicKey: 'mk-temuco' }
  ],
  'calle balmaceda': [
    { text: 'Calle Balmaceda, Puerto Montt, Llanquihue, Los Lagos, 552, CHL', magicKey: 'mk-ptomontt' }
  ],
  'ruta costera 10': [
    { text: 'Ruta Costera 10, CHL', magicKey: 'mk-rural' }
  ],
  'ruta lenta 20': [
    { text: 'Ruta Lenta 20, CHL', magicKey: 'mk-slow' }
  ],
  'sin resultados': []
};
const ATTRS = {
  'mk-prov': { Region: 'Metropolitana de Santiago', RegionAbbr: 'RM', City: 'Providencia', StAddr: 'Avenida Providencia 1234', AddNum: '1234' },
  'mk-lascondes': { Region: 'Metropolitana de Santiago', RegionAbbr: 'RM', City: 'Las Condes', StAddr: 'Avenida Providencia 1234', AddNum: '1234' },
  'mk-temuco': { Region: 'La Araucanía', RegionAbbr: 'AR', City: 'Temuco', StAddr: 'Avenida Alemania 500', AddNum: '500' },
  'mk-ptomontt': { Region: 'Los Lagos', RegionAbbr: 'LL', City: 'Puerto Montt', StAddr: 'Calle Balmaceda', AddNum: '' },
  'mk-rural': { Region: 'La Araucanía', RegionAbbr: 'AR', City: 'Saavedra', StAddr: 'Ruta Costera 10', AddNum: '10' },
  'mk-slow': { Region: 'La Araucanía', RegionAbbr: 'AR', City: 'Temuco', StAddr: 'Ruta Lenta 20', AddNum: '20' }
};

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 950 }, acceptDownloads: true, locale: 'es-CL' });
const suggestReqs = [];
const candidateReqs = [];
await context.route('https://geocode.arcgis.com/**', async (route) => {
  const url = new URL(route.request().url());
  if (url.pathname.endsWith('/suggest')) {
    const params = Object.fromEntries(url.searchParams.entries());
    suggestReqs.push(params);
    const q = (params.text || '').toLowerCase();
    if (q === 'fallo') {
      await route.fulfill({ status: 503, contentType: 'application/json', body: '{"error":{"message":"servicio no disponible"}}' });
      return;
    }
    if (q === 'sinred') {
      await route.abort('internetdisconnected');
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({ suggestions: SUGGESTIONS[q] || [] })
    });
    return;
  }
  if (url.pathname.endsWith('/findAddressCandidates')) {
    const params = Object.fromEntries(url.searchParams.entries());
    candidateReqs.push(params);
    const mk = params.magicKey;
    if (mk === 'mk-rural') await new Promise((r) => setTimeout(r, 250));
    if (mk === 'mk-slow') await new Promise((r) => setTimeout(r, 550));
    const attributes = ATTRS[mk];
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify(attributes ? { candidates: [{ address: params.SingleLine, attributes }] } : { candidates: [] })
    });
    return;
  }
  await route.continue();
});

const page = await context.newPage();
const logs = [];
const netLogs = [];
page.on('console', (m) => {
  if (m.type() === 'error' || m.type() === 'warning') {
    if (/Failed to load resource|net::ERR_/.test(m.text())) netLogs.push(m.text());
    else logs.push(`[console.${m.type()}] ${m.text()}`);
  }
});
page.on('pageerror', (e) => logs.push('[pageerror] ' + e.message));

const active = () => page.evaluate(() => (document.activeElement ? (document.activeElement.id || document.activeElement.tagName) : null));
const toastText = async () => (await page.locator('.toast').allTextContents()).join(' | ');
const boxState = () => page.evaluate(() => {
  const box = document.querySelector('#addr-suggest');
  const input = document.querySelector('#f-calle');
  const msg = document.querySelector('[data-addr-msg]');
  return {
    exists: !!box,
    hidden: box ? box.hidden : null,
    expanded: input ? input.getAttribute('aria-expanded') : null,
    activeDesc: input ? input.getAttribute('aria-activedescendant') : null,
    options: Array.from(document.querySelectorAll('.addr-option')).map((o, i) => ({
      idx: i, main: (o.querySelector('.addr-opt-main') || {}).textContent || '', active: o.classList.contains('is-active'),
      selected: o.getAttribute('aria-selected'), role: o.getAttribute('role')
    })),
    msg: msg && !msg.hidden ? msg.textContent.trim() : ''
  };
});
const wait = (ms) => page.waitForTimeout(ms);
const draftCalle = async () => page.evaluate(() => {
  const raw = localStorage.getItem('bx_carga_masiva_borrador_v1');
  if (!raw) return null;
  const d = JSON.parse(raw);
  const sel = d.shipments.find((s) => s.id === d.selectedId);
  return sel ? { region: sel.region, comuna: sel.comuna, calle: sel.calle, numero: sel.numero } : null;
});

await page.goto(APP);
await wait(350);
// Desactivar autocompletado nativo del navegador no afecta: la lista es propia.
check('lista de sugerencias existe y parte oculta', (await boxState()).exists && (await boxState()).hidden === true);

/* ============ 1. Debounce, mínimo de caracteres y parámetros ============ */
await page.focus('#f-calle');
await page.fill('#f-calle', 'av');
await wait(550);
check('menos de 3 caracteres no consulta ni abre la lista', suggestReqs.length === 0 && (await boxState()).hidden === true, { reqs: suggestReqs.length });
check('umask: no hay peticiones antes de escribir suficiente', (await page.locator('.addr-option').count()) === 0);

await page.fill('#f-calle', 'Avenida Providencia 1234');
await wait(150);
check('debounce: todavía no consulta a los 150 ms', suggestReqs.length === 0, suggestReqs.length);
await wait(550);
let st = await boxState();
const reqProv = suggestReqs[suggestReqs.length - 1];
check('una sola consulta tras la pausa', suggestReqs.length === 1, suggestReqs.length);
check('parámetros ArcGIS: Chile, Address, 6 y sesgo Santiago por defecto',
  reqProv && reqProv.f === 'json' && reqProv.countryCode === 'CHL' && reqProv.category === 'Address' &&
  reqProv.maxSuggestions === '6' && reqProv.location === '-70.66,-33.45' && reqProv.searchExtent === '-75.7,-17.5,-66.9,-56.1', reqProv);
check('lista visible con 2 opciones (duplicado omitido)', st.hidden === false && st.expanded === 'true' && st.options.length === 2, st);
check('primera opción activa y anunciada por aria-activedescendant', st.activeDesc === 'addr-opt-0' && st.options[0].active && st.options[0].selected === 'true', st);
check('opción con rol option y texto separado', st.options[0].role === 'option' && st.options[0].main === 'Avenida Providencia 1234', st.options[0]);
check('atribución del servicio visible dentro de la lista', (await page.locator('#addr-suggest .addr-attrib').innerText()).includes('ArcGIS'));
await page.screenshot({ path: path.join(process.env.BX_OUT || path.join(process.env.TEMP || '.', 'bx_ui_autocomplete'), 'addr-dropdown.png'), fullPage: false }).catch(() => {});

/* ============ 2. Teclado: flechas, Escape, reapertura y Enter ============ */
await page.keyboard.press('ArrowDown');
st = await boxState();
check('ArrowDown baja a la segunda opción', st.activeDesc === 'addr-opt-1' && st.options[1].active && st.options[0].selected === 'false', st);
await page.keyboard.press('ArrowUp');
st = await boxState();
check('ArrowUp vuelve a la primera opción', st.activeDesc === 'addr-opt-0' && st.options[0].active, st);
await page.keyboard.press('Escape');
st = await boxState();
check('Escape cierra la lista sin borrar lo escrito', st.hidden === true && st.expanded === 'false' && (await page.inputValue('#f-calle')) === 'Avenida Providencia 1234', st);

await page.keyboard.press('ArrowDown');
await wait(120);
st = await boxState();
check('ArrowDown con la lista cerrada la reabre al instante', st.hidden === false && st.options.length === 2 && st.activeDesc === 'addr-opt-0', st);
await page.keyboard.press('ArrowDown');
await page.keyboard.press('Enter');
await wait(250);
st = await boxState();
check('Enter elige la opción activa y cierra la lista', st.hidden === true && st.expanded === 'false', st);
check('autocompleta región, comuna, calle y número (sin tilde en el texto)',
  (await page.inputValue('#f-region')) === 'Región Metropolitana de Santiago' &&
  (await page.inputValue('#f-comuna')) === 'Las Condes' &&
  (await page.inputValue('#f-calle')) === 'Avenida Providencia' &&
  (await page.inputValue('#f-numero')) === '1234',
  await page.evaluate(() => ({ region: document.getElementById('f-region').value, comuna: document.getElementById('f-comuna').value, calle: document.getElementById('f-calle').value, numero: document.getElementById('f-numero').value })));
check('la comuna se filtra a las comunas de la región elegida',
  (await page.locator('#f-comuna option').count()) === 53 && (await page.locator('#f-region').inputValue()) === 'Región Metropolitana de Santiago',
  await page.locator('#f-comuna option').count());
check('foco pasa a Dpto cuando la sugerencia ya trae número', (await active()) === 'f-dpto', await active());
check('aviso de región y comuna completadas', (await toastText()).includes('Región y comuna completadas: Las Condes'), await toastText());
check('se guarda en el borrador', await page.evaluate(async () => {
  await new Promise((r) => setTimeout(r, 50));
  const raw = localStorage.getItem('bx_carga_masiva_borrador_v1');
  const sel = raw ? JSON.parse(raw).shipments.find((s) => s.id === JSON.parse(raw).selectedId) : null;
  return !!sel && sel.comuna === 'Las Condes' && sel.calle === 'Avenida Providencia' && sel.numero === '1234';
}));
check('se consultó el detalle con SingleLine y magicKey', candidateReqs.some((r) => r.magicKey === 'mk-lascondes' && r.SingleLine === PROV_LC && r.countryCode === 'CHL' && r.outFields === '*'), candidateReqs);

/* ============ 3. Selección con mouse y street-only ============ */
await page.click('#btn-add');
await wait(250);
check('nuevo envío queda enfocado en nombre y sin datos de dirección', (await page.inputValue('#f-calle')) === '' && (await page.inputValue('#f-region')) === '' && (await active()) === 'f-nombre');
await page.fill('#f-calle', 'Avenida Alemania 500');
await wait(700);
check('nuevo envío consulta sin sesgo de región previa', suggestReqs[suggestReqs.length - 1].location === '-70.66,-33.45', suggestReqs[suggestReqs.length - 1]);
await page.click('.addr-option');
await wait(200);
check('clic con mouse autocompleta Temuco / La Araucanía',
  (await page.inputValue('#f-region')) === 'Región de la Araucanía' && (await page.inputValue('#f-comuna')) === 'Temuco' &&
  (await page.inputValue('#f-calle')) === 'Avenida Alemania' && (await page.inputValue('#f-numero')) === '500',
  await page.evaluate(() => ({ region: document.getElementById('f-region').value, comuna: document.getElementById('f-comuna').value, calle: document.getElementById('f-calle').value, numero: document.getElementById('f-numero').value })));
check('clic cierra la lista y avisa', (await boxState()).hidden === true && (await page.locator('.toast').last().innerText()).includes('Temuco (Araucanía)'), await toastText());

await page.click('#btn-add');
await wait(250);
await page.fill('#f-calle', 'Calle Balmaceda');
await wait(700);
await page.keyboard.press('Enter');
await wait(250);
check('sugerencia solo de calle completa región y comuna',
  (await page.inputValue('#f-region')) === 'Región de los Lagos' && (await page.inputValue('#f-comuna')) === 'Puerto Montt' &&
  (await page.inputValue('#f-calle')) === 'Calle Balmaceda' && (await page.inputValue('#f-numero')) === '',
  await page.evaluate(() => ({ region: document.getElementById('f-region').value, comuna: document.getElementById('f-comuna').value, calle: document.getElementById('f-calle').value, numero: document.getElementById('f-numero').value })));
check('sin número en la sugerencia, el foco pasa a N° Domicilio', (await active()) === 'f-numero', await active());
check('el detalle sin número no inventa uno', (await page.inputValue('#f-numero')) === '');

/* ============ 4. Refinamiento asíncrono si el texto no bastó ============ */
await page.click('#btn-add');
await wait(250);
await page.fill('#f-calle', 'Ruta Costera 10');
await wait(700);
await page.keyboard.press('Enter');
await wait(60);
check('al elegir, se aplica de inmediato lo que sí se puede leer',
  (await page.inputValue('#f-calle')) === 'Ruta Costera' && (await page.inputValue('#f-numero')) === '10' &&
  (await page.inputValue('#f-region')) === '' && (await toastText()).includes('Calle actualizada'), await toastText());
await wait(450);
check('el detalle de ArcGIS completa región y comuna después',
  (await page.inputValue('#f-region')) === 'Región de la Araucanía' && (await page.inputValue('#f-comuna')) === 'Saavedra',
  await page.evaluate(() => ({ region: document.getElementById('f-region').value, comuna: document.getElementById('f-comuna').value, calle: document.getElementById('f-calle').value, numero: document.getElementById('f-numero').value })));
check('el refinamiento avisa cuando completa región y comuna', (await toastText()).includes('Saavedra (Araucanía)'), await toastText());

await page.click('#btn-add');
await wait(250);
await page.fill('#f-calle', 'Ruta Lenta 20');
await wait(700);
await page.keyboard.press('Enter');
check('selección aplicada antes de que llegue el detalle lento', (await page.inputValue('#f-calle')) === 'Ruta Lenta' && (await page.inputValue('#f-numero')) === '20');
await page.fill('#f-calle', 'Calle Editada');
await wait(750);
check('si el usuario edita la calle antes del detalle, no se pisa su texto',
  (await page.inputValue('#f-calle')) === 'Calle Editada' && (await page.inputValue('#f-region')) === '' && (await page.inputValue('#f-comuna')) === '',
  await page.evaluate(() => ({ region: document.getElementById('f-region').value, comuna: document.getElementById('f-comuna').value, calle: document.getElementById('f-calle').value, numero: document.getElementById('f-numero').value })));
check('el refinamiento tardío no aplica región/comuna si el usuario ya cambió la calle',
  (await page.inputValue('#f-region')) === '', [await page.inputValue('#f-region'), await page.inputValue('#f-comuna')]);

await page.click('#btn-add');
await wait(250);
await page.fill('#f-calle', 'Ruta Costera 10');
await wait(700);
await page.keyboard.press('Enter');
await page.locator('#f-region').selectOption({ label: 'Valparaíso' });
await wait(450);
check('si el usuario elige otra región antes del detalle, no se cuela la comuna de la sugerencia',
  (await page.inputValue('#f-region')) === 'Región de Valparaíso' && (await page.inputValue('#f-comuna')) === '',
  await page.evaluate(() => ({ region: document.getElementById('f-region').value, comuna: document.getElementById('f-comuna').value })));

/* ============ 5. Estado sin resultados, error de red y 503 ============ */
await page.fill('#f-calle', 'sin resultados');
await wait(700);
st = await boxState();
check('sin resultados muestra mensaje útil y no una lista vacía', st.hidden === false && st.options.length === 0 && st.msg.includes('Sin coincidencias'), st);

await page.fill('#f-calle', 'sinred');
await wait(700);
st = await boxState();
check('sin conexión muestra aviso y permite seguir llenando a mano', st.hidden === false && st.msg.includes('Revisa tu conexión') && st.options.length === 0 && (await page.inputValue('#f-calle')) === 'sinred', st);
check('el error de red no queda como error de JavaScript', logs.length === 0, logs);
await page.keyboard.press('Escape');
check('Escape cierra también el aviso de error', (await boxState()).hidden === true && (await boxState()).expanded === 'false');

await page.fill('#f-calle', 'fallo');
await wait(700);
st = await boxState();
check('un 503 del servicio también muestra el aviso de conexión', st.hidden === false && st.msg.includes('Revisa tu conexión'), st);
await page.focus('#f-numero');
await page.fill('#f-numero', '77');
check('al salir de calle se cierra el aviso', (await boxState()).hidden === true);

await page.click('#btn-add');
await wait(250);
await page.locator('#f-region').selectOption({ label: 'Valparaíso' });
await wait(100);
await page.fill('#f-calle', 'Avenida Alemania 500');
await wait(700);
const reqValpo = suggestReqs[suggestReqs.length - 1];
check('con región elegida, las sugerencias se sesgan a esa región', reqValpo.location === '-71.62,-33.05', reqValpo.location);
await page.keyboard.press('Escape');

/* ============ 6. Sin errores de consola propios ============ */
check('sin errores ni advertencias de JavaScript', logs.length === 0, logs);
console.log('Peticiones simulate:', suggestReqs.length, 'suggest /', candidateReqs.length, 'candidates', netLogs.length ? '| net logs: ' + netLogs.length : '');

await browser.close();
console.log(fails ? `\nFALLAS: ${fails}` : '\nTODO OK');
process.exit(fails ? 1 : 0);
