/*
 * app.js — Interfaz de Carga Masiva Bluexpress
 * Permite llenar los datos de hasta 50 envíos de forma guiada (con selector de
 * región y comuna dependiente), guarda un borrador en el navegador y exporta
 * la planilla oficial rellenada.
 */
(function () {
  'use strict';

  var DATA = window.BX_DATA;
  var CORE = window.BXCore;
  var XLSX = window.BXExport;

  function showFatal() {
    var ed = document.getElementById('editor');
    if (ed) {
      ed.innerHTML = '<div class="empty-state"><h2>No se pudieron cargar los datos de la aplicación</h2>' +
        '<p>Revisa que la carpeta <code>assets</code> esté completa y junto a <code>index.html</code>.</p></div>';
    }
  }
  if (!DATA || !CORE || !XLSX) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', showFatal); else showFatal();
    return;
  }

  var MAX_ENVIOS = DATA.maxEnvios;
  var STORAGE_KEY = 'bx_carga_masiva_borrador_v1';
  var RECENT_ADDR_KEY = 'bx_carga_masiva_direcciones_recientes_v1';
  var RECENT_EMAIL_KEY = 'bx_carga_masiva_correos_recientes_v1';
  var RECENT_EMAIL_MAX = 12;
  var EMAIL_MATCH_MAX = 6;
  var PHONE_HINT_DEFAULT = 'Acepta 56999999999 o 99999999 (8 dígitos).';

  var REGION_BY_NAME = new Map(DATA.regiones.map(function (r) { return [r.name, r]; }));
  var TAMANO_VALUES = DATA.tamanos.map(function (t) { return t.value; });
  var GARANTIA_VALUES = ['No', 'Sí'];

  function $(sel, ctx) { return (ctx || document).querySelector(sel); }
  function $$(sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); }
  function esc(value) {
    return String(value === null || value === undefined ? '' : value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  var clean = CORE.clean, digits = CORE.digits, pad2 = CORE.pad2;

  /* ------------------------------------------------------------------ */
  /* Iconos (SVG en línea)                                              */
  /* ------------------------------------------------------------------ */
  var ICONS = {
    plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
    trash: '<polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/>',
    copy: '<rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    check: '<polyline points="20 6 9 17 4 12"/>',
    checkCircle: '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>',
    alertTriangle: '<path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
    alertCircle: '<circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>',
    info: '<circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/>',
    user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    mapPin: '<path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>',
    package: '<path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/>',
    truck: '<rect x="1" y="3" width="15" height="13"/><polygon points="16 8 20 8 23 11 23 16 16 16 16 8"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/>',
    lock: '<rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    arrowLeft: '<line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/>',
    arrowRight: '<line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/>',
    circle: '<circle cx="12" cy="12" r="8"/>',
    dot: '<circle cx="12" cy="12" r="4.5" fill="currentColor" stroke="none"/>',
    fileText: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
    clock: '<circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 14"/>'
  };

  function icon(name) {
    return '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">' + (ICONS[name] || '') + '</svg>';
  }

  /* ------------------------------------------------------------------ */
  /* Estado                                                             */
  /* ------------------------------------------------------------------ */
  var state = {
    shipments: [],
    selectedId: null,
    prefs: { tamano: '', garantia: 'No' },   // últimos tamaño/garantía usados (para envíos nuevos)
    query: ''                                 // filtro de la lista lateral (no se guarda en el borrador)
  };
  var saveTimer = null;
  var idCounter = 0;
  var modalCtx = null;
  var exporting = false;
  var regionKeyAt = 0;                        // evita robar el foco al recorrer regiones con el teclado

  /* ------------------------------------------------------------------ */
  /* Sugerencias de dirección (ArcGIS World Geocoding, en línea)        */
  /* ------------------------------------------------------------------ */
  var ADDRESS_SUGGEST_URL = 'https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/suggest';
  var ADDRESS_CANDIDATES_URL = 'https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/findAddressCandidates';
  var ADDR_MIN_CHARS = 3;
  var ADDR_DEBOUNCE_MS = 350;
  var ADDR_CACHE_TTL = 5 * 60 * 1000;
  var ADDR_MAX = 6;
  var RECENT_ADDR_MAX = 8;
  var RECENT_MATCH_MAX = 3;
  var recentAddrs = [];                       // direcciones elegidas, guardadas en este navegador
  var recentEmails = [];                      // correos escritos antes, guardados en este navegador
  // Centro aproximado de cada región (x, y) para sesgar las sugerencias.
  var REGION_BIAS = {
    CL_AP: [-70.30, -18.48], CL_TA: [-69.80, -20.20], CL_AN: [-69.50, -23.60],
    CL_AT: [-70.00, -27.10], CL_CO: [-71.00, -31.00], CL_VS: [-71.62, -33.05],
    CL_RM: [-70.66, -33.45], CL_LI: [-71.20, -34.60], CL_ML: [-71.50, -35.60],
    CL_NB: [-72.00, -36.60], CL_BI: [-72.50, -37.50], CL_AR: [-72.50, -38.80],
    CL_LR: [-73.00, -39.80], CL_LL: [-73.00, -41.50], CL_AI: [-73.00, -46.00],
    CL_MA: [-72.00, -52.50]
  };
  var addr = {
    timer: null,
    ctrl: null,
    resolveCtrl: null,
    resolveSeq: 0,
    token: 0,
    open: false,
    shipId: null,
    query: '',
    items: [],
    active: -1,
    cache: {},          // sugerencias por consulta + sesgo
    resolveCache: {}    // candidato resuelto por magicKey
  };
  var emailBox = {
    open: false,
    shipId: null,
    query: '',
    items: [],
    active: -1
  };

  function makeId() {
    idCounter++;
    return 's' + Date.now().toString(36) + '_' + idCounter.toString(36) + Math.random().toString(36).slice(2, 6);
  }

  function newShipment(seed) {
    // Los envíos nuevos heredan el último tamaño y garantía usados (no así datos
    // de contacto ni dirección). Si viene "seed", sus valores siempre mandan.
    var prefs = state.prefs || { tamano: '', garantia: 'No' };
    var s = {
      id: makeId(),
      tipoEntrega: DATA.tipoEntrega,
      nombre: '', apellido: '', telefono: '', correo: '', region: '', comuna: '',
      calle: '', numero: '', dpto: '', referencia: '', descripcion: '', valor: '',
      garantia: GARANTIA_VALUES.indexOf(prefs.garantia) !== -1 ? prefs.garantia : 'No',
      boleta: '',
      tamano: TAMANO_VALUES.indexOf(prefs.tamano) !== -1 ? prefs.tamano : '',
      _touched: {}, _showAll: false
    };
    if (seed && typeof seed === 'object') {
      s.nombre = clean(seed.nombre).slice(0, 80);
      s.apellido = clean(seed.apellido).slice(0, 80);
      s.telefono = String(seed.telefono || '').trim().slice(0, 20);
      s.correo = clean(seed.correo).slice(0, 120);
      s.calle = clean(seed.calle).slice(0, 120);
      s.numero = clean(seed.numero).slice(0, 20);
      s.dpto = clean(seed.dpto).slice(0, 40);
      s.referencia = clean(seed.referencia).slice(0, 160);
      s.descripcion = clean(seed.descripcion).slice(0, 200);
      s.boleta = clean(seed.boleta).slice(0, 40);
      s.valor = digits(seed.valor).replace(/^0+(?=\d)/, '').slice(0, 8);
      s.garantia = GARANTIA_VALUES.indexOf(seed.garantia) !== -1 ? seed.garantia : 'No';
      s.tamano = TAMANO_VALUES.indexOf(seed.tamano) !== -1 ? seed.tamano : '';
      var reg = seed.region ? REGION_BY_NAME.get(seed.region) : null;
      s.region = reg ? reg.name : '';
      s.comuna = reg && reg.comunas.indexOf(seed.comuna) !== -1 ? seed.comuna : '';
    }
    return s;
  }

  function stripShipment(s) {
    var out = { id: s.id };
    CORE.FIELD_ORDER.forEach(function (k) { out[k] = s[k]; });
    return out;
  }

  function validate(s) {
    return CORE.validateShipment(s, DATA.regiones, GARANTIA_VALUES, TAMANO_VALUES);
  }

  function currentIndex() {
    for (var i = 0; i < state.shipments.length; i++) {
      if (state.shipments[i].id === state.selectedId) return i;
    }
    return -1;
  }

  function current() {
    var i = currentIndex();
    return i >= 0 ? state.shipments[i] : null;
  }

  function statusFromValidation(v) {
    if (v.empty) {
      return { key: 'empty', label: 'Vacío', chipClass: 'chip-muted', chipIcon: icon('circle'), chipLabel: 'Envío vacío' };
    }
    if (v.valid) {
      return { key: 'ready', label: 'Listo para exportar', chipClass: 'chip-ready', chipIcon: icon('check'), chipLabel: 'Listo para exportar' };
    }
    var label = v.errorCount === 1 ? 'Falta 1 campo' : 'Faltan ' + v.errorCount + ' campos';
    return { key: 'invalid', label: label, chipClass: 'chip-warn', chipIcon: icon('alertTriangle'), chipLabel: label };
  }

  /* ------------------------------------------------------------------ */
  /* Borrador (localStorage)                                            */
  /* ------------------------------------------------------------------ */
  function buildPayload() {
    return {
      v: 1,
      selectedId: state.selectedId,
      savedAt: Date.now(),
      prefs: { tamano: state.prefs.tamano, garantia: state.prefs.garantia },
      shipments: state.shipments.map(stripShipment)
    };
  }

  function writeNow() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(buildPayload()));
      return true;
    } catch (err) {
      return false;
    }
  }

  function setAutosave(mode) {
    var box = $('#autosave');
    var text = $('#autosave-text');
    if (!box || !text) return;
    box.classList.toggle('is-saving', mode === 'saving');
    box.classList.toggle('is-error', mode === 'error');
    if (mode === 'saving') text.textContent = 'Guardando…';
    else if (mode === 'error') text.textContent = 'No se pudo guardar el borrador';
    else if (mode === 'idle') text.textContent = 'Guardado automático';
    else {
      var d = new Date();
      text.textContent = 'Borrador guardado · ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
    }
  }

  function saveDraft(immediate) {
    setAutosave('saving');
    clearTimeout(saveTimer);
    if (immediate) {
      setAutosave(writeNow() ? 'saved' : 'error');
      return;
    }
    saveTimer = setTimeout(function () {
      saveTimer = null;
      setAutosave(writeNow() ? 'saved' : 'error');
    }, 300);
  }

  // Reconstruye un envío guardado (borrador o "Deshacer" de Limpiar) conservando su id.
  function shipmentFromStored(item, seen) {
    var s = newShipment(item);
    if (item && typeof item.id === 'string' && item.id && !(seen && seen[item.id])) {
      s.id = item.id;
    }
    if (seen) seen[s.id] = true;
    return s;
  }

  function loadState() {
    var raw = null;
    try { raw = localStorage.getItem(STORAGE_KEY); } catch (err) { raw = null; }
    if (raw) {
      try {
        var obj = JSON.parse(raw);
        if (obj && Array.isArray(obj.shipments)) {
          var pr = obj.prefs && typeof obj.prefs === 'object' ? obj.prefs : {};
          state.prefs = {
            tamano: TAMANO_VALUES.indexOf(pr.tamano) !== -1 ? pr.tamano : '',
            garantia: GARANTIA_VALUES.indexOf(pr.garantia) !== -1 ? pr.garantia : 'No'
          };
          var seen = {};
          var list = obj.shipments.slice(0, MAX_ENVIOS).map(function (item) {
            return shipmentFromStored(item, seen);
          });
          state.shipments = list;
          var selected = null;
          for (var i = 0; i < list.length; i++) {
            if (list[i].id === obj.selectedId) { selected = list[i]; break; }
          }
          state.selectedId = selected ? selected.id : (list[0] ? list[0].id : null);
          return true;
        }
      } catch (err) { /* borrador corrupto: se ignora */ }
    }
    var first = newShipment();
    state.shipments = [first];
    state.selectedId = first.id;
    return false;
  }

  /* ------------------------------------------------------------------ */
  /* Render: barra lateral                                              */
  /* ------------------------------------------------------------------ */
  function shipItemView(s, i, dupMap) {
    var v = validate(s);
    var st = statusFromValidation(v);
    var name = clean((s.nombre || '') + ' ' + (s.apellido || '')) || 'Envío sin datos';
    var reg = s.region ? REGION_BY_NAME.get(s.region) : null;
    var sub;
    if (st.key === 'empty') {
      sub = 'Sin completar';
    } else {
      var parts = [];
      if (s.comuna) parts.push(s.comuna);
      if (reg) parts.push(reg.short);
      sub = parts.length ? parts.join(', ') : st.label;
    }
    var selected = s.id === state.selectedId;
    var dups = dupMap && dupMap[i];
    var hasDup = !!(dups && dups.length);
    var statusIcon = st.key === 'ready' ? icon('check') : st.key === 'invalid' ? icon('alertTriangle') : icon('dot');
    var title = name + ' · ' + st.label + (hasDup ? ' · Posible duplicado' : '');
    return {
      selected: selected, hasDup: hasDup, name: name, sub: sub, title: title,
      className: 'ship-item' + (selected ? ' is-selected' : '') + (hasDup ? ' has-dup' : ''),
      indexText: pad2(i + 1),
      statusClass: 'ship-status status-' + st.key,
      statusIcon: statusIcon,
      dupTitle: hasDup ? 'Posible duplicado: comparte ' + CORE.duplicateText(dups[0].fields) +
        ' con el Envío #' + pad2(dups[0].index + 1) : ''
    };
  }

  function shipItemHTML(s, i, dupMap) {
    var d = shipItemView(s, i, dupMap);
    return '<button type="button" class="' + d.className + '" data-id="' + esc(s.id) + '"' +
      (d.selected ? ' aria-current="true"' : '') + ' title="' + esc(d.title) + '">' +
      '<span class="ship-index">' + d.indexText + '</span>' +
      '<span class="ship-info"><span class="ship-name">' + esc(d.name) + '</span><span class="ship-sub">' + esc(d.sub) + '</span></span>' +
      (d.hasDup ? '<span class="ship-dup" title="' + esc(d.dupTitle) + '" aria-hidden="true">' + icon('alertTriangle') + '</span>' : '') +
      '<span class="' + d.statusClass + '">' + d.statusIcon + '</span>' +
      '</button>';
  }

  // Actualiza un ítem existente sin reemplazar sus nodos internos (mantiene clics y foco).
  function updateShipItemNode(el, d) {
    if (el.className !== d.className) el.className = d.className;
    if (el.title !== d.title) el.title = d.title;
    if (d.selected) {
      if (el.getAttribute('aria-current') !== 'true') el.setAttribute('aria-current', 'true');
    } else if (el.hasAttribute('aria-current')) el.removeAttribute('aria-current');
    var idxEl = el.querySelector('.ship-index');
    if (idxEl && idxEl.textContent !== d.indexText) idxEl.textContent = d.indexText;
    var nameEl = el.querySelector('.ship-name');
    if (nameEl && nameEl.textContent !== d.name) nameEl.textContent = d.name;
    var subEl = el.querySelector('.ship-sub');
    if (subEl && subEl.textContent !== d.sub) subEl.textContent = d.sub;
    var dupEl = el.querySelector('.ship-dup');
    if (d.hasDup) {
      if (!dupEl) {
        dupEl = document.createElement('span');
        dupEl.className = 'ship-dup';
        dupEl.setAttribute('aria-hidden', 'true');
        dupEl.innerHTML = icon('alertTriangle');
        var statusBefore = el.querySelector('.ship-status');
        el.insertBefore(dupEl, statusBefore);
      }
      if (dupEl.title !== d.dupTitle) dupEl.title = d.dupTitle;
    } else if (dupEl && dupEl.parentNode) {
      dupEl.parentNode.removeChild(dupEl);
    }
    var statusEl = el.querySelector('.ship-status');
    if (statusEl) {
      if (statusEl.className !== d.statusClass) statusEl.className = d.statusClass;
      if (statusEl.innerHTML !== d.statusIcon) statusEl.innerHTML = d.statusIcon;
    }
  }

  function buildDuplicateMap() {
    var map = {};
    var pairs = CORE.findDuplicatePairs(state.shipments);
    for (var i = 0; i < pairs.length; i++) {
      var p = pairs[i];
      if (!map[p.a]) map[p.a] = [];
      if (!map[p.b]) map[p.b] = [];
      map[p.a].push({ index: p.b, fields: p.fields });
      map[p.b].push({ index: p.a, fields: p.fields });
    }
    return map;
  }

  // Normaliza texto para buscar sin distinguir mayúsculas, tildes ni apóstrofos tipográficos.
  function norm(value) {
    var s = String(value === null || value === undefined ? '' : value);
    if (s.normalize) s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    return s.toLowerCase().replace(/[\u2018\u2019`\u00B4]/g, "'");
  }

  function shipMatchesQuery(s, q) {
    if (!q) return true;
    var reg = s.region ? REGION_BY_NAME.get(s.region) : null;
    var hay = [s.nombre, s.apellido, s.comuna, reg ? reg.short : '', s.region, s.calle, s.numero,
      s.dpto, s.referencia, s.telefono, s.correo, s.descripcion, s.boleta, s.valor,
      CORE.formatMiles(digits(s.valor))].join(' ');
    if (norm(hay).indexOf(q) !== -1) return true;
    if (s.tamano) {
      var t = norm(s.tamano);
      if (q === t || q === 'tamano ' + t || q === 'talla ' + t) return true;
    }
    if (s.garantia) {
      var g = norm(s.garantia);
      if (q === g || q === 'garantia ' + g || q === (g === 'si' ? 'con garantia' : 'sin garantia')) return true;
    }
    return false;
  }

  function activeQuery() {
    return norm(state.query || '').trim();
  }

  function setQuery(value) {
    state.query = String(value === null || value === undefined ? '' : value);
    var input = $('#ship-search');
    if (input && input.value !== state.query) input.value = state.query;
    renderSidebar();
  }

  function resetQuery() {
    state.query = '';
    var input = $('#ship-search');
    if (input) input.value = '';
  }

  function renderSidebar(opts) {
    opts = opts || {};
    var list = $('#ship-list');
    if (!list) return;
    var prevScroll = list.scrollTop;
    var total = state.shipments.length;
    var q = activeQuery();
    var shown = 0;
    var dupMap = buildDuplicateMap();
    var existing = {};
    $$('.ship-item', list).forEach(function (el) { existing[el.getAttribute('data-id')] = el; });
    var desired = [];
    state.shipments.forEach(function (s, i) {
      if (q && !shipMatchesQuery(s, q)) return;
      shown++;
      var view = shipItemView(s, i, dupMap);
      var node = existing[s.id];
      if (!node) {
        var tmp = document.createElement('div');
        tmp.innerHTML = shipItemHTML(s, i, dupMap);
        node = tmp.firstElementChild;
      } else {
        updateShipItemNode(node, view);
      }
      desired.push(node);
    });
    if (!shown) {
      var emptyHtml = q
        ? '<span>Sin resultados para “' + esc(clean(state.query)) + '”.</span>' +
          '<button type="button" class="btn btn-ghost btn-sm" data-action="clear-search">Limpiar búsqueda</button>'
        : '<span>No hay envíos en el borrador.</span>';
      var emptyEl = list.querySelector('.ship-empty');
      if (!emptyEl) {
        var wrap = document.createElement('div');
        wrap.innerHTML = '<div class="ship-empty">' + emptyHtml + '</div>';
        emptyEl = wrap.firstElementChild;
      } else if (emptyEl.innerHTML !== emptyHtml) {
        emptyEl.innerHTML = emptyHtml;
      }
      desired.push(emptyEl);
    }
    for (var k = 0; k < desired.length; k++) {
      var child = list.children[k] || null;
      if (child !== desired[k]) list.insertBefore(desired[k], child);
    }
    while (list.children.length > desired.length) list.removeChild(list.lastElementChild);
    list.scrollTop = opts.preserveScroll ? prevScroll : (q ? 0 : prevScroll);

    var searchWrap = $('#ship-search-wrap');
    if (searchWrap) searchWrap.hidden = total < 2 && !q;

    var count = $('#sidebar-count');
    if (count) {
      count.textContent = q ? shown + ' de ' + total : total + ' de ' + MAX_ENVIOS;
      count.title = q ? 'Resultados de la búsqueda' : 'Envíos en el borrador';
    }
    var add = $('#btn-add');
    if (add) {
      add.disabled = total >= MAX_ENVIOS;
      add.title = total >= MAX_ENVIOS
        ? 'La plantilla admite hasta ' + MAX_ENVIOS + ' envíos'
        : 'Agregar un nuevo envío (Ctrl+Enter)';
    }
  }

  // Tras editar un envío se refresca la lista completa (estado, duplicados y filtro de búsqueda).
  function refreshSidebarItem() {
    renderSidebar({ preserveScroll: true });
  }

  function scrollSelectedIntoView() {
    var list = $('#ship-list');
    if (!list) return;
    var item = list.querySelector('.ship-item.is-selected');
    if (!item) return;
    var lr = list.getBoundingClientRect();
    var ir = item.getBoundingClientRect();
    if (ir.top < lr.top + 4) list.scrollTop -= (lr.top + 4 - ir.top);
    else if (ir.bottom > lr.bottom - 4) list.scrollTop += (ir.bottom - lr.bottom + 4);
  }

  /* ------------------------------------------------------------------ */
  /* Render: resumen                                                    */
  /* ------------------------------------------------------------------ */
  function refreshStats() {
    var ready = 0, invalid = 0, totalValor = 0, nonEmpty = 0, anyData = false;
    state.shipments.forEach(function (s) {
      var v = validate(s);
      if (v.empty) return;
      anyData = true;
      nonEmpty++;
      if (v.valid) {
        ready++;
        totalValor += parseInt(digits(s.valor) || '0', 10);
      } else {
        invalid++;
      }
    });

    $('#stat-ready').textContent = String(ready);
    $('#stat-ready-sub').textContent = nonEmpty
      ? 'de ' + nonEmpty + (nonEmpty === 1 ? ' envío ingresado' : ' envíos ingresados')
      : 'Agrega tu primer envío';
    $('#stat-pending').textContent = String(invalid);
    $('#stat-pending-sub').textContent = invalid
      ? 'Revisa los campos marcados'
      : (nonEmpty ? 'Todo en orden' : 'Sin envíos ingresados');
    $('#stat-total').textContent = CORE.formatCLP(totalValor);

    var total = state.shipments.length;
    $('#stat-capacity').textContent = total + ' / ' + MAX_ENVIOS;
    $('#stat-capacity-sub').textContent = total >= MAX_ENVIOS ? 'Límite de la plantilla alcanzado' : 'de ' + MAX_ENVIOS + ' permitidos';
    $('#stat-bar').style.width = Math.min(100, (total / MAX_ENVIOS) * 100) + '%';

    var clearBtn = $('#btn-clear');
    if (clearBtn) clearBtn.disabled = total === 0 || (total === 1 && !anyData);
  }

  /* ------------------------------------------------------------------ */
  /* Render: editor                                                     */
  /* ------------------------------------------------------------------ */
  function wrapField(cfg) {
    var label = '<label class="field-label" for="f-' + cfg.name + '">' + esc(cfg.label) +
      (cfg.required ? ' <span class="req" aria-hidden="true">*</span>' : '') +
      (cfg.optional ? '<span class="pill-tag">Opcional</span>' : '') + '</label>';
    return '<div class="field span-' + cfg.span + '" data-wrap="' + cfg.name + '">' +
      label +
      '<div class="control">' + cfg.control + (cfg.validMark ? '<span class="valid-mark" aria-hidden="true">' + icon('check') + '</span>' : '') + '</div>' +
      (cfg.hint ? '<p class="field-hint"' + (cfg.hintAttr || '') + '>' + cfg.hint + '</p>' : '') +
      (cfg.warn ? '<p class="field-warn" data-warn-for="' + cfg.name + '" hidden></p>' : '') +
      '<p class="field-error" id="err-' + cfg.name + '" data-error-for="' + cfg.name + '" role="alert" hidden></p>' +
      '</div>';
  }

  function inputHTML(cfg) {
    var attrs = [
      'type="' + (cfg.type || 'text') + '"',
      'class="input' + (cfg.extraClass ? ' ' + cfg.extraClass : '') + '"',
      'id="f-' + cfg.name + '"',
      'data-field="' + cfg.name + '"',
      'value="' + esc(cfg.value || '') + '"',
      'placeholder="' + esc(cfg.placeholder || '') + '"',
      'autocomplete="' + (cfg.autocomplete || 'off') + '"',
      'aria-describedby="err-' + cfg.name + '"'
    ];
    if (cfg.inputmode) attrs.push('inputmode="' + cfg.inputmode + '"');
    if (cfg.maxlength) attrs.push('maxlength="' + cfg.maxlength + '"');
    if (cfg.required) attrs.push('aria-required="true"');
    if (cfg.spellcheck === false) attrs.push('spellcheck="false"');
    if (cfg.extraAttrs) attrs.push(cfg.extraAttrs);
    return '<input ' + attrs.join(' ') + '>';
  }

  function addressSuggestHTML() {
    return '<div class="addr-suggest" id="addr-suggest" data-addr-suggest hidden>' +
      '<div class="addr-options" id="addr-suggest-list" role="listbox" aria-label="Sugerencias de dirección"></div>' +
      '<div class="addr-msg" data-addr-msg role="status" hidden></div>' +
      '<div class="addr-attrib">Sugerencias: ArcGIS World Geocoding</div>' +
      '</div>';
  }

  function emailSuggestHTML() {
    return '<div class="addr-suggest email-suggest" id="email-suggest" data-email-suggest hidden>' +
      '<div class="addr-options" id="email-suggest-list" role="listbox" aria-label="Correos escritos anteriormente"></div>' +
      '<div class="addr-attrib">Correos anteriores guardados solo en este navegador</div>' +
      '</div>';
  }

  function emptyStateHTML() {
    return '<div class="empty-state">' +
      '<div class="empty-illustration">' + icon('package') + '</div>' +
      '<h2>No hay envíos en este borrador</h2>' +
      '<p>Agrega tu primer envío para comenzar a llenar la planilla. Puedes ingresar hasta ' + MAX_ENVIOS + ' envíos con entrega a domicilio.</p>' +
      '<button type="button" class="btn btn-primary" data-action="add-first">' + icon('plus') + '<span>Agregar primer envío</span></button>' +
      '</div>';
  }

  function editorHTML() {
    var idx = currentIndex();
    var total = state.shipments.length;
    if (idx < 0) return emptyStateHTML();
    var s = state.shipments[idx];
    var st = statusFromValidation(validate(s));
    var reg = s.region ? REGION_BY_NAME.get(s.region) : null;

    /* --- Cabecera --- */
    var head = '<div class="editor-head">' +
      '<div class="editor-title">' +
      '<span class="envio-num">Envío #' + pad2(idx + 1) + '</span>' +
      '<span class="chip ' + st.chipClass + '" data-editor-status>' + st.chipIcon + '<span>' + esc(st.chipLabel) + '</span></span>' +
      '</div>' +
      '<div class="editor-actions">' +
      '<button type="button" class="btn btn-ghost btn-sm" data-action="duplicate"' + (total >= MAX_ENVIOS ? ' disabled title="Límite de ' + MAX_ENVIOS + ' envíos alcanzado"' : ' title="Crear una copia de este envío"') + '>' + icon('copy') + '<span>Duplicar</span></button>' +
      '<button type="button" class="btn btn-danger-ghost btn-sm" data-action="delete" title="Eliminar este envío">' + icon('trash') + '<span>Eliminar</span></button>' +
      '</div>' +
      '</div>';

    /* --- Sección 1: Destinatario --- */
    var sec1 = '<section class="form-section">' +
      '<div class="section-head"><div class="section-icon tone-blue">' + icon('user') + '</div>' +
      '<div class="section-titles"><h3>Datos del destinatario</h3><p>Quién recibe el envío y cómo contactarlo.</p></div></div>' +
      '<div class="form-grid">' +
      wrapField({
        name: 'nombre', span: 3, label: 'Nombre', required: true,
        control: inputHTML({ name: 'nombre', value: s.nombre, placeholder: 'Ej: Juan Carlos', maxlength: 80, autocomplete: 'off', required: true }),
      }) +
      wrapField({
        name: 'apellido', span: 3, label: 'Apellido', required: true,
        control: inputHTML({ name: 'apellido', value: s.apellido, placeholder: 'Ej: Pérez Muñoz', maxlength: 80, autocomplete: 'off', required: true }),
      }) +
      wrapField({
        name: 'telefono', span: 3, label: 'Teléfono', required: true, validMark: true,
        control: inputHTML({ name: 'telefono', value: s.telefono, placeholder: 'Ej: 912345678', type: 'tel', inputmode: 'tel', maxlength: 20, required: true }),
        hint: PHONE_HINT_DEFAULT, hintAttr: ' data-hint-for="telefono"'
      }) +
      wrapField({
        name: 'correo', span: 3, label: 'Correo electrónico', required: true, validMark: true,
        control: '<div class="addr-control email-control">' + inputHTML({
          name: 'correo', value: s.correo, placeholder: 'Ej: nombre@correo.com', type: 'email', inputmode: 'email',
          maxlength: 120, required: true, spellcheck: false,
          extraAttrs: 'role="combobox" aria-autocomplete="list" aria-expanded="false" aria-haspopup="listbox" aria-controls="email-suggest-list" data-email-input'
        }) + emailSuggestHTML() + '</div>',
      }) +
      '</div></section>';

    /* --- Sección 2: Dirección de entrega --- */
    var regionOpts = DATA.regiones.map(function (r) {
      return '<option value="' + esc(r.name) + '"' + (r.name === s.region ? ' selected' : '') + ' title="' + esc(r.name) + '">' + esc(r.short) + '</option>';
    }).join('');
    var regionSelect = '<select class="select" id="f-region" data-field="region" autocomplete="off" aria-required="true" aria-describedby="err-region">' +
      '<option value="">Selecciona una región…</option>' + regionOpts + '</select>';

    var comunaOpts = reg ? reg.comunas.map(function (c) {
      return '<option value="' + esc(c) + '"' + (c === s.comuna ? ' selected' : '') + '>' + esc(c) + '</option>';
    }).join('') : '';
    var comunaSelect = '<select class="select" id="f-comuna" data-field="comuna" autocomplete="off" aria-required="true" aria-describedby="err-comuna"' + (reg ? '' : ' disabled') + '>' +
      '<option value="">' + (reg ? 'Selecciona una comuna…' : 'Selecciona una región primero') + '</option>' + comunaOpts + '</select>';
    var comunaHint = reg
      ? reg.comunas.length + ' comunas disponibles en ' + esc(reg.short) + '.'
      : 'Se habilita al elegir la región.';

    var sec2 = '<section class="form-section">' +
      '<div class="section-head"><div class="section-icon tone-cyan">' + icon('mapPin') + '</div>' +
      '<div class="section-titles"><h3>Dirección de entrega</h3><p>Dónde llegará el envío. La comuna se filtra según la región.</p></div></div>' +
      '<div class="form-grid">' +
      '<div class="field span-2">' +
      '<label class="field-label" for="f-tipoEntrega">Tipo de entrega <span class="req" aria-hidden="true">*</span><span class="pill-tag">Fijo</span></label>' +
      '<div class="readonly-control" id="f-tipoEntrega" tabindex="-1" aria-readonly="true" title="Único tipo de entrega disponible para carga masiva">' + icon('truck') + '<span>Domicilio</span><span class="ro-lock">' + icon('lock') + '</span></div>' +
      '<p class="field-hint">Único tipo disponible en carga masiva.</p>' +
      '</div>' +
      wrapField({
        name: 'region', span: 2, label: 'Región', required: true,
        control: regionSelect
      }) +
      wrapField({
        name: 'comuna', span: 2, label: 'Comuna', required: true,
        control: comunaSelect,
        hint: comunaHint, hintAttr: ' data-comuna-hint'
      }) +
      wrapField({
        name: 'calle', span: 3, label: 'Nombre de la calle', required: true,
        control: '<div class="addr-control">' + inputHTML({
          name: 'calle', value: s.calle, placeholder: 'Ej: Av. Providencia 1234', maxlength: 120, required: true,
          spellcheck: false,
          extraAttrs: 'role="combobox" aria-autocomplete="list" aria-expanded="false" aria-haspopup="listbox" aria-controls="addr-suggest-list" data-addr-input'
        }) + addressSuggestHTML() + '</div>',
        hint: 'Escribe calle y número; elige una sugerencia para completar región y comuna (requiere conexión).',
      }) +
      wrapField({
        name: 'numero', span: 1, label: 'N° Domicilio', required: true,
        control: inputHTML({ name: 'numero', value: s.numero, placeholder: '1234', maxlength: 20, required: true }),
      }) +
      wrapField({
        name: 'dpto', span: 2, label: 'Dpto / Oficina', optional: true,
        control: inputHTML({ name: 'dpto', value: s.dpto, placeholder: 'Ej: Depto 52 B', maxlength: 40 }),
      }) +
      wrapField({
        name: 'referencia', span: 6, label: 'Referencia para la entrega', optional: true,
        control: inputHTML({ name: 'referencia', value: s.referencia, placeholder: 'Ej: Frente a la plaza, edificio azul', maxlength: 160 }),
        hint: 'Ayuda al courier a ubicar la dirección.'
      }) +
      '</div></section>';

    /* --- Sección 3: Contenido --- */
    var valorFormatted = CORE.formatMiles(s.valor);
    var garantiaSeg = '<div class="seg" role="radiogroup" aria-labelledby="lbl-garantia">' +
      GARANTIA_VALUES.map(function (g) {
        return '<label class="seg-opt"><input type="radio" name="garantia" value="' + g + '" data-field="garantia"' + (s.garantia === g ? ' checked' : '') + '><span>' + g + '</span></label>';
      }).join('') + '</div>';
    var garantiaHint = s.garantia === 'Sí'
      ? 'Carga asegurada con cobro adicional (tope 50 UF).'
      : 'Cobertura sin costo hasta $85.000.';

    var sizeCards = '<div class="size-grid" role="radiogroup" aria-labelledby="lbl-tamano">' +
      DATA.tamanos.map(function (t) {
        return '<label class="size-opt">' +
          '<input type="radio" name="tamano" value="' + esc(t.value) + '" data-field="tamano"' + (s.tamano === t.value ? ' checked' : '') + '>' +
          '<span class="size-box"><span class="size-letter">' + esc(t.value) + '</span><span class="size-range">' + esc(t.rango) + '</span><span class="size-tick">' + icon('check') + '</span></span>' +
          '</label>';
      }).join('') + '</div>';

    var sec3 = '<section class="form-section">' +
      '<div class="section-head"><div class="section-icon tone-green">' + icon('package') + '</div>' +
      '<div class="section-titles"><h3>Contenido del envío</h3><p>Qué estás enviando y cuánto valor declaras.</p></div></div>' +
      '<div class="form-grid">' +
      wrapField({
        name: 'descripcion', span: 6, label: 'Descripción del contenido', required: true,
        control: inputHTML({ name: 'descripcion', value: s.descripcion, placeholder: 'Ej: 2 poleras y un par de zapatillas', maxlength: 200, required: true }),
      }) +
      wrapField({
        name: 'valor', span: 2, label: 'Valor del contenido', required: true,
        control: '<div class="input-affix"><span class="affix" aria-hidden="true">$</span>' +
          inputHTML({ name: 'valor', value: valorFormatted, placeholder: '0', inputmode: 'numeric', maxlength: 10, required: true, extraClass: '' }) + '</div>',
        hint: 'Monto en pesos, sin decimales.',
        warn: true
      }) +
      wrapField({
        name: 'boleta', span: 2, label: 'N° Boleta / Factura', optional: true,
        control: inputHTML({ name: 'boleta', value: s.boleta, placeholder: 'Ej: 123456', maxlength: 40 }),
        warn: true
      }) +
      '<div class="field span-2" data-wrap="garantia">' +
      '<span class="field-label" id="lbl-garantia">Garantía <span class="req" aria-hidden="true">*</span></span>' +
      '<div class="control">' + garantiaSeg + '</div>' +
      '<p class="field-hint" data-garantia-hint>' + garantiaHint + '</p>' +
      '<p class="field-error" id="err-garantia" data-error-for="garantia" role="alert" hidden></p>' +
      '</div>' +
      '<div class="field span-6" data-wrap="tamano">' +
      '<span class="field-label" id="lbl-tamano">Tamaño del envío <span class="req" aria-hidden="true">*</span></span>' +
      '<div class="control">' + sizeCards + '</div>' +
      '<p class="field-hint">Elige considerando el mayor valor entre el peso físico y el volumétrico (largo × ancho × alto ÷ 4000).</p>' +
      '<p class="field-error" id="err-tamano" data-error-for="tamano" role="alert" hidden></p>' +
      '</div>' +
      '</div></section>';

    /* --- Pie --- */
    var navPair = total > 1
      ? '<div class="nav-pair">' +
        '<button type="button" class="btn btn-ghost btn-sm" data-action="prev" title="Envío anterior (Alt+↑)"' + (idx === 0 ? ' disabled' : '') + '>' + icon('arrowLeft') + '<span>Anterior</span></button>' +
        '<button type="button" class="btn btn-ghost btn-sm" data-action="next" title="Envío siguiente (Alt+↓)"' + (idx === total - 1 ? ' disabled' : '') + '><span>Siguiente</span>' + icon('arrowRight') + '</button>' +
        '</div>'
      : '<span></span>';
    var kbdHint = '<div class="kbd-hint">' +
      '<span><kbd>Enter</kbd> siguiente campo</span>' +
      '<span><kbd>Ctrl</kbd>+<kbd>Enter</kbd> agregar otro</span>' +
      '<span><kbd>Alt</kbd>+<kbd>↑</kbd>/<kbd>↓</kbd> cambiar envío</span>' +
      '</div>';
    var foot = '<div class="editor-foot">' + navPair + kbdHint +
      '<button type="button" class="btn btn-soft" data-action="add"' + (total >= MAX_ENVIOS ? ' disabled title="Límite de ' + MAX_ENVIOS + ' envíos alcanzado"' : ' title="Agregar otro envío (Ctrl+Enter)"') + '>' + icon('plus') + '<span>Agregar otro envío</span></button>' +
      '</div>';

    return head + '<div data-dup-slot></div>' + '<div class="editor-body">' + sec1 + sec2 + sec3 + '</div>' + foot;
  }

  /* ------------------------------------------------------------------ */
  /* Actualización fina del editor (sin re-renderizar inputs)           */
  /* ------------------------------------------------------------------ */
  function updateFieldUI(s, field, v) {
    var wrap = document.querySelector('#editor [data-wrap="' + field + '"]');
    if (!wrap) return;
    v = v || validate(s);
    var msg = v.errors[field] || '';
    var show = !!msg && (s._showAll || !!s._touched[field]);
    wrap.classList.toggle('has-error', show);
    $$('[data-field="' + field + '"]', wrap).forEach(function (ctrl) {
      if (show) ctrl.setAttribute('aria-invalid', 'true');
      else ctrl.removeAttribute('aria-invalid');
    });
    var errEl = wrap.querySelector('[data-error-for="' + field + '"]');
    if (errEl) {
      errEl.textContent = show ? msg : '';
      errEl.hidden = !show;
    }
    if (wrap.querySelector('.valid-mark')) {
      var val = String(s[field] === null || s[field] === undefined ? '' : s[field]).trim();
      wrap.classList.toggle('is-valid', !!val && !msg);
    }
  }

  function updateGarantiaHint(s) {
    var hint = document.querySelector('#editor [data-garantia-hint]');
    if (!hint) return;
    hint.textContent = s.garantia === 'Sí'
      ? 'Carga asegurada con cobro adicional (tope 50 UF).'
      : 'Cobertura sin costo hasta $85.000.';
  }

  function updateBoletaWarning(s, v) {
    var wrap = document.querySelector('#editor [data-wrap="boleta"]');
    if (!wrap) return;
    var el = wrap.querySelector('[data-warn-for="boleta"]');
    v = v || validate(s);
    var show = !!v.warnings.boleta;
    if (el) {
      el.textContent = show ? v.warnings.boleta : '';
      el.hidden = !show;
    }
    wrap.classList.toggle('has-warn', show);
  }

  function updateValorWarning(s, v) {
    var wrap = document.querySelector('#editor [data-wrap="valor"]');
    if (!wrap) return;
    var el = wrap.querySelector('[data-warn-for="valor"]');
    v = v || validate(s);
    var show = !!v.warnings.cobertura;
    if (el) {
      el.textContent = show ? v.warnings.cobertura : '';
      el.hidden = !show;
    }
    wrap.classList.toggle('has-warn', show);
  }

  function updateComunaHint(s) {
    var hint = document.querySelector('#editor [data-comuna-hint]');
    if (!hint) return;
    var reg = s.region ? REGION_BY_NAME.get(s.region) : null;
    hint.textContent = reg
      ? reg.comunas.length + ' comunas disponibles en ' + reg.short + '.'
      : 'Se habilita al elegir la región.';
  }

  function updateEditorStatus(s, v) {
    var chip = document.querySelector('#editor [data-editor-status]');
    if (!chip) return;
    var st = statusFromValidation(v || validate(s));
    chip.className = 'chip ' + st.chipClass;
    chip.innerHTML = st.chipIcon + '<span>' + esc(st.chipLabel) + '</span>';
  }

  /* ------------------------------------------------------------------ */
  /* Aviso de posible duplicado                                         */
  /* ------------------------------------------------------------------ */
  function findDupFor(s) {
    var idx = state.shipments.indexOf(s);
    if (idx < 0) return null;
    for (var i = 0; i < state.shipments.length; i++) {
      if (i === idx) continue;
      var fields = CORE.duplicateMatch(s, state.shipments[i]);
      if (fields.length) return { index: i, shipment: state.shipments[i], fields: fields };
    }
    return null;
  }

  function duplicateWarningHTML(s) {
    var dup = findDupFor(s);
    if (!dup) return '';
    var name = clean((dup.shipment.nombre || '') + ' ' + (dup.shipment.apellido || '')) || 'sin nombre';
    return '<div class="dup-warn" role="status">' + icon('alertTriangle') +
      '<span><strong>Posible duplicado:</strong> comparte ' + CORE.duplicateText(dup.fields) +
      ' con el <strong>Envío #' + pad2(dup.index + 1) + '</strong> (' + esc(name) + '). Revisa si es el mismo destinatario.</span></div>';
  }

  function updateDuplicateWarning(s) {
    var slot = document.querySelector('#editor [data-dup-slot]');
    if (!slot) return;
    slot.innerHTML = duplicateWarningHTML(s);
  }

  function syncEditorState(s) {
    var v = validate(s);
    CORE.FIELD_ORDER.forEach(function (f) { updateFieldUI(s, f, v); });
    updateGarantiaHint(s);
    updateBoletaWarning(s, v);
    updateValorWarning(s, v);
    updateComunaHint(s);
    updateEditorStatus(s, v);
    updateDuplicateWarning(s);
  }

  /* ------------------------------------------------------------------ */
  /* Sugerencias de dirección en línea                                  */
  /* ------------------------------------------------------------------ */
  function findShipmentById(id) {
    for (var i = 0; i < state.shipments.length; i++) {
      if (state.shipments[i].id === id) return state.shipments[i];
    }
    return null;
  }

  function addrDom() {
    var input = $('#f-calle');
    if (!input) return null;
    var wrap = input.closest('[data-wrap="calle"]');
    if (!wrap) return null;
    return {
      input: input,
      wrap: wrap,
      box: wrap.querySelector('[data-addr-suggest]'),
      list: wrap.querySelector('#addr-suggest-list'),
      msg: wrap.querySelector('[data-addr-msg]')
    };
  }

  /* --- Direcciones recientes guardadas en este navegador (respaldo sin conexión) --- */
  function loadRecentAddresses() {
    try {
      var raw = localStorage.getItem(RECENT_ADDR_KEY);
      if (!raw) return [];
      var list = JSON.parse(raw);
      if (!Array.isArray(list)) return [];
      var out = [];
      for (var i = 0; i < list.length && out.length < RECENT_ADDR_MAX; i++) {
        var it = list[i];
        if (!it || typeof it !== 'object') continue;
        var region = it.region && REGION_BY_NAME.has(it.region) ? it.region : '';
        var reg = region ? REGION_BY_NAME.get(region) : null;
        var comuna = reg && it.comuna && reg.comunas.indexOf(it.comuna) !== -1 ? it.comuna : '';
        var calle = clean(it.calle).slice(0, 120);
        var numero = clean(it.numero).slice(0, 20);
        var text = clean(it.text).slice(0, 240);
        if (!text && !calle) continue;
        out.push({
          text: text || (calle + (numero ? ' ' + numero : '')),
          region: region,
          comuna: comuna,
          calle: calle,
          numero: numero
        });
      }
      return out;
    } catch (err) { return []; }
  }

  function persistRecentAddresses() {
    try { localStorage.setItem(RECENT_ADDR_KEY, JSON.stringify(recentAddrs)); } catch (err) { /* sin almacenamiento */ }
  }

  function recentAddressKey(r) {
    return [r.region, r.comuna, r.calle, r.numero].map(function (x) { return norm(clean(x)); }).join('|');
  }

  function rememberRecentAddress(text, data) {
    data = data || {};
    var region = data.region && REGION_BY_NAME.has(data.region) ? data.region : '';
    var reg = region ? REGION_BY_NAME.get(region) : null;
    var comuna = reg && data.comuna && reg.comunas.indexOf(data.comuna) !== -1 ? data.comuna : '';
    var entry = {
      text: clean(text).slice(0, 240),
      region: region,
      comuna: comuna,
      calle: clean(data.calle).slice(0, 120),
      numero: clean(data.numero).slice(0, 20)
    };
    if (!entry.text && !entry.calle) return;
    var textKey = norm(entry.text);
    var addrKey = entry.calle ? recentAddressKey(entry) : '';
    recentAddrs = recentAddrs.filter(function (r) {
      if (textKey && norm(r.text) === textKey) return false;
      if (addrKey && recentAddressKey(r) === addrKey) return false;
      return true;
    });
    recentAddrs.unshift(entry);
    if (recentAddrs.length > RECENT_ADDR_MAX) recentAddrs.length = RECENT_ADDR_MAX;
    persistRecentAddresses();
  }

  function updateRecentAddress(text, data) {
    if (!text || !data) return;
    var textKey = norm(clean(text));
    for (var i = 0; i < recentAddrs.length; i++) {
      var r = recentAddrs[i];
      if (norm(r.text) !== textKey) continue;
      var changed = false;
      var region = data.region && REGION_BY_NAME.has(data.region) ? data.region : r.region;
      var reg = region ? REGION_BY_NAME.get(region) : null;
      var comuna = reg && data.comuna && reg.comunas.indexOf(data.comuna) !== -1 ? data.comuna
        : (region === r.region ? r.comuna : '');
      var calle = clean(data.calle) || r.calle;
      var numero = clean(data.numero) || r.numero;
      if (region !== r.region) { r.region = region; changed = true; }
      if (comuna !== r.comuna) { r.comuna = comuna; changed = true; }
      if (calle !== r.calle) { r.calle = calle; changed = true; }
      if (numero !== r.numero) { r.numero = numero; changed = true; }
      if (changed) persistRecentAddresses();
      return;
    }
  }

  function recentAddressItem(r) {
    return {
      text: r.text,
      recent: true,
      data: { region: r.region, comuna: r.comuna, calle: r.calle, numero: r.numero }
    };
  }

  function matchingRecentAddresses(rawQuery) {
    var q = norm(clean(rawQuery));
    if (q.length < ADDR_MIN_CHARS) return [];
    var out = [];
    for (var i = 0; i < recentAddrs.length && out.length < RECENT_MATCH_MAX; i++) {
      var r = recentAddrs[i];
      var hay = [r.text, r.region, r.comuna, r.calle, r.numero].join(' ');
      if (norm(hay).indexOf(q) !== -1) out.push(recentAddressItem(r));
    }
    return out;
  }

  function showRecentAddresses(rawQuery, note) {
    var items = matchingRecentAddresses(rawQuery);
    if (!items.length) return false;
    renderAddressItems(items, { message: note });
    return true;
  }

  function cancelAddressFetch() {
    if (addr.timer) {
      clearTimeout(addr.timer);
      addr.timer = null;
    }
    addr.token++;
    if (addr.ctrl) {
      try { addr.ctrl.abort(); } catch (err) { /* nada */ }
      addr.ctrl = null;
    }
  }

  function closeAddressSuggest() {
    cancelAddressFetch();
    addr.open = false;
    addr.shipId = null;
    addr.query = '';
    addr.items = [];
    addr.active = -1;
    var d = addrDom();
    if (!d) return;
    if (d.box) d.box.hidden = true;
    if (d.list) d.list.innerHTML = '';
    if (d.msg) {
      d.msg.hidden = true;
      d.msg.innerHTML = '';
      d.msg.className = 'addr-msg';
    }
    d.input.setAttribute('aria-expanded', 'false');
    d.input.removeAttribute('aria-activedescendant');
  }

  function cancelAddressResolve() {
    addr.resolveSeq++;
    if (addr.resolveCtrl) {
      try { addr.resolveCtrl.abort(); } catch (err) { /* nada */ }
      addr.resolveCtrl = null;
    }
  }

  // Cierre completo: también descarta la consulta de detalle en curso (al cambiar de envío).
  function resetAddressSuggest() {
    closeAddressSuggest();
    cancelAddressResolve();
  }

  function showAddressMessage(kind, text) {
    var d = addrDom();
    if (!d || !d.box) return;
    addr.open = true;
    addr.items = [];
    addr.active = -1;
    d.box.hidden = false;
    d.input.setAttribute('aria-expanded', 'true');
    d.input.removeAttribute('aria-activedescendant');
    if (d.list) d.list.innerHTML = '';
    if (d.msg) {
      d.msg.className = 'addr-msg' + (kind ? ' addr-msg-' + kind : '');
      d.msg.innerHTML = (kind === 'loading' ? '<span class="addr-spinner" aria-hidden="true"></span>' : '') +
        '<span>' + esc(text) + '</span>';
      d.msg.hidden = false;
    }
  }

  function renderAddressItems(items, opts) {
    opts = opts || {};
    var d = addrDom();
    if (!d || !d.box) return;
    addr.open = true;
    addr.items = items;
    addr.active = items.length ? 0 : -1;
    d.box.hidden = false;
    d.input.setAttribute('aria-expanded', 'true');
    if (d.msg) {
      if (opts.message) {
        d.msg.className = 'addr-msg addr-msg-info';
        d.msg.innerHTML = '<span>' + esc(opts.message) + '</span>';
        d.msg.hidden = false;
      } else {
        d.msg.hidden = true;
        d.msg.innerHTML = '';
        d.msg.className = 'addr-msg';
      }
    }
    if (d.list) {
      d.list.innerHTML = items.map(function (item, idx) {
        var parts = item.text.split(',').map(function (x) { return clean(x); }).filter(Boolean);
        var main = parts.shift() || item.text;
        if (parts.length && /^(chl|chile)$/i.test(parts[parts.length - 1])) parts.pop();
        var sub = parts.join(', ');
        return '<div class="addr-option' + (idx === 0 ? ' is-active' : '') + (item.recent ? ' is-recent' : '') + '" id="addr-opt-' + idx +
          '" role="option" aria-selected="' + (idx === 0 ? 'true' : 'false') + '" data-addr-idx="' + idx + '">' +
          icon(item.recent ? 'clock' : 'mapPin') +
          '<span class="addr-opt-text"><span class="addr-opt-title"><span class="addr-opt-main">' + esc(main) + '</span>' +
          (item.recent ? '<span class="addr-opt-tag">Reciente</span>' : '') + '</span>' +
          (sub ? '<span class="addr-opt-sub">' + esc(sub) + '</span>' : '') + '</span></div>';
      }).join('');
    }
    if (addr.active >= 0) d.input.setAttribute('aria-activedescendant', 'addr-opt-' + addr.active);
    else d.input.removeAttribute('aria-activedescendant');
  }

  function setActiveAddress(idx) {
    if (!addr.items.length) return;
    idx = ((idx % addr.items.length) + addr.items.length) % addr.items.length;
    addr.active = idx;
    var d = addrDom();
    if (!d) return;
    $$('.addr-option', d.list).forEach(function (el) {
      var on = Number(el.getAttribute('data-addr-idx')) === idx;
      el.classList.toggle('is-active', on);
      el.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    var activeEl = d.list.querySelector('#addr-opt-' + idx);
    if (activeEl && activeEl.scrollIntoView) activeEl.scrollIntoView({ block: 'nearest' });
    d.input.setAttribute('aria-activedescendant', 'addr-opt-' + idx);
  }

  function addressBias(s) {
    var reg = s && s.region ? REGION_BY_NAME.get(s.region) : null;
    return REGION_BIAS[reg && reg.code] || [-70.66, -33.45];
  }

  function buildAddressSuggestUrl(query, s) {
    var bias = addressBias(s);
    return ADDRESS_SUGGEST_URL + '?f=json' +
      '&text=' + encodeURIComponent(query) +
      '&countryCode=CHL&category=Address' +
      '&maxSuggestions=' + ADDR_MAX +
      '&searchExtent=' + encodeURIComponent('-75.7,-17.5,-66.9,-56.1') +
      '&location=' + encodeURIComponent(bias[0] + ',' + bias[1]);
  }

  function queueAddressSuggest(s, el) {
    cancelAddressFetch();
    var raw = clean(el.value);
    if (raw.length < ADDR_MIN_CHARS) {
      closeAddressSuggest();
      return;
    }
    if (!s || state.selectedId !== s.id) return;
    var queryKey = raw.toLowerCase();
    var cacheKey = queryKey + '|' + addressBias(s).join(',');
    var cached = addr.cache[cacheKey];
    addr.shipId = s.id;
    addr.query = queryKey;
    if (cached && Date.now() - cached.at < ADDR_CACHE_TTL) {
      addr.timer = setTimeout(function () {
        addr.timer = null;
        var d = addrDom();
        if (!d || state.selectedId !== s.id || !liveEditorShipment(d.input)) return;
        if (clean(d.input.value).toLowerCase() !== queryKey) return;
        if (cached.items.length) renderAddressItems(cached.items);
        else if (!showRecentAddresses(raw, 'Sin coincidencias en línea. Mostrando direcciones recientes guardadas en este navegador.')) {
          showAddressMessage('empty', 'Sin coincidencias. Puedes escribir la dirección manualmente.');
        }
      }, 80);
      return;
    }
    addr.timer = setTimeout(function () {
      addr.timer = null;
      fetchAddressSuggestions(s.id, raw, cacheKey);
    }, ADDR_DEBOUNCE_MS);
  }

  function fetchAddressSuggestions(shipId, rawQuery, cacheKey) {
    var s = findShipmentById(shipId);
    if (!s || state.selectedId !== shipId) return;
    var d = addrDom();
    if (!d || !liveEditorShipment(d.input)) return;
    if (clean(d.input.value).toLowerCase() !== rawQuery.toLowerCase()) return;
    cancelAddressFetch();
    var token = addr.token;
    var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    addr.ctrl = ctrl;
    addr.shipId = shipId;
    addr.query = rawQuery.toLowerCase();
    var timedOut = false;
    var timeoutId = setTimeout(function () {
      timedOut = true;
      if (ctrl) ctrl.abort();
    }, 8000);
    showAddressMessage('loading', 'Buscando direcciones…');
    var opts = { credentials: 'omit', referrerPolicy: 'no-referrer' };
    if (ctrl) opts.signal = ctrl.signal;
    fetch(buildAddressSuggestUrl(rawQuery, s), opts)
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(function (data) {
        clearTimeout(timeoutId);
        if (token !== addr.token) return;
        if (data && data.error) throw new Error((data.error && data.error.message) || 'Error de geocodificación');
        var list = data && Array.isArray(data.suggestions) ? data.suggestions : [];
        var seen = {};
        var items = [];
        for (var i = 0; i < list.length && items.length < ADDR_MAX; i++) {
          var it = list[i];
          var text = it && it.text ? clean(it.text) : '';
          if (!text || !it.magicKey || it.isCollection) continue;
          if (seen[text]) continue;
          seen[text] = true;
          items.push({ text: text, magicKey: it.magicKey });
        }
        addr.cache[cacheKey] = { at: Date.now(), items: items };
        var cur = addrDom();
        if (!cur || state.selectedId !== shipId || !liveEditorShipment(cur.input)) return;
        if (clean(cur.input.value).toLowerCase() !== rawQuery.toLowerCase()) return;
        if (items.length) renderAddressItems(items);
        else if (!showRecentAddresses(rawQuery, 'Sin coincidencias en línea. Mostrando direcciones recientes guardadas en este navegador.')) {
          showAddressMessage('empty', 'Sin coincidencias. Puedes escribir la dirección manualmente.');
        }
      })
      .catch(function (err) {
        clearTimeout(timeoutId);
        if (token !== addr.token) return;
        if (err && err.name === 'AbortError' && !timedOut) return;
        if (addr.ctrl === ctrl) addr.ctrl = null;
        var cur = addrDom();
        if (!cur || state.selectedId !== shipId || !liveEditorShipment(cur.input)) return;
        if (!showRecentAddresses(rawQuery, 'Sin conexión. Mostrando direcciones recientes guardadas en este navegador.')) {
          showAddressMessage('error', 'No se pudieron obtener sugerencias. Revisa tu conexión o completa región y comuna manualmente.');
        }
      });
  }

  function showAddressResultToast(snap) {
    var reg = snap.region ? REGION_BY_NAME.get(snap.region) : null;
    if (reg && snap.comuna) {
      showToast('Región y comuna completadas: ' + snap.comuna + ' (' + reg.short + ').', { type: 'success', duration: 2600 });
    } else if (reg) {
      showToast('Región completada. Elige la comuna manualmente.', { type: 'info', duration: 3000 });
    } else {
      showToast('Calle actualizada. Elige región y comuna manualmente.', { type: 'info', duration: 3000 });
    }
  }

  // Vuelca los datos de una dirección elegida al envío. Si se pasa "snapshot",
  // solo actualiza los campos que el usuario no haya cambiado desde ese momento
  // (se usa al refinar con el detalle que llega después de la sugerencia).
  function applyAddressData(s, data, snapshot, opts) {
    opts = opts || {};
    data = data || {};
    var newRegion = data.region && REGION_BY_NAME.has(data.region) ? data.region : '';
    var newReg = newRegion ? REGION_BY_NAME.get(newRegion) : null;
    var newComuna = newReg && data.comuna && newReg.comunas.indexOf(data.comuna) !== -1 ? data.comuna : '';
    var newCalle = clean(data.calle).slice(0, 120);
    var newNum = clean(data.numero).slice(0, 20);

    var canRegion = !snapshot || s.region === snapshot.region;
    var canComuna = !snapshot || s.comuna === snapshot.comuna;
    var canCalle = !snapshot || clean(s.calle) === snapshot.calle;
    var canNum = !snapshot || clean(s.numero) === snapshot.numero;

    var changed = { region: false, comuna: false, calle: false, numero: false };
    if (newRegion && canRegion && s.region !== newRegion) {
      s.region = newRegion;
      changed.region = true;
    }
    if (newReg && canComuna && s.region === newRegion) {
      if (newComuna && s.comuna !== newComuna) {
        s.comuna = newComuna;
        changed.comuna = true;
      } else if (!newComuna && s.region === newRegion && s.comuna && newReg.comunas.indexOf(s.comuna) === -1) {
        s.comuna = '';
        changed.comuna = true;
      }
    }
    if (newCalle && canCalle && clean(s.calle) !== newCalle) {
      s.calle = newCalle;
      changed.calle = true;
    }
    if (newNum && canNum && clean(s.numero) !== newNum) {
      s.numero = newNum;
      changed.numero = true;
    }

    if (opts.initial) {
      s._touched.calle = true;
      if (newRegion) s._touched.region = true;
      if (newComuna) s._touched.comuna = true;
      if (changed.numero || clean(s.numero)) s._touched.numero = true;
    } else {
      if (changed.region) s._touched.region = true;
      if (changed.comuna) s._touched.comuna = true;
      if (changed.calle) s._touched.calle = true;
      if (changed.numero) s._touched.numero = true;
    }

    var editor = $('#editor');
    var displayed = !!(editor && state.selectedId === s.id && editor.getAttribute('data-ship-id') === s.id);
    if (displayed && (changed.region || changed.comuna)) {
      var regionSel = $('#f-region');
      if (regionSel) regionSel.value = s.region || '';
      rebuildComunaSelect(s);
    }
    if (displayed && changed.calle) {
      var calleEl = $('#f-calle');
      if (calleEl) calleEl.value = s.calle;
    }
    if (displayed && changed.numero) {
      var numEl = $('#f-numero');
      if (numEl) numEl.value = s.numero;
    }

    var snap = {
      region: s.region || '',
      comuna: s.comuna || '',
      calle: clean(s.calle),
      numero: clean(s.numero)
    };
    if (changed.region || changed.comuna || changed.calle || changed.numero || opts.initial) {
      if (displayed) syncEditorState(s);
      refreshSidebarItem(s.id);
      refreshStats();
      saveDraft();
    }
    return snap;
  }

  function finishAddressResolve(shipId, data, snapshot, parsed, itemText) {
    var s = findShipmentById(shipId);
    if (!s || state.selectedId !== shipId) return;
    // Si el usuario ya cambió la calle, el detalle que llega tarde pertenece a
    // otra dirección: no se debe completar región, comuna ni número con él.
    if (!snapshot || clean(s.calle) !== snapshot.calle) return;
    var beforeRegion = s.region, beforeComuna = s.comuna;
    var result = applyAddressData(s, data, snapshot, { initial: false });
    if (itemText) updateRecentAddress(itemText, result);
    var gained = (result.region && result.region !== beforeRegion) || (result.comuna && result.comuna !== beforeComuna);
    if (gained && result.region && result.comuna) {
      var reg = REGION_BY_NAME.get(result.region);
      showToast('Región y comuna completadas: ' + result.comuna + ' (' + reg.short + ').', { type: 'success', duration: 2600 });
    } else if ((!parsed.region || !parsed.comuna) && !(result.region && result.comuna)) {
      showToast('No se pudo determinar la comuna automáticamente. Elígela manualmente.', { type: 'info', duration: 3000 });
    }
  }

  function resolveAddressCandidate(shipId, item, snapshot, parsed) {
    if (!item || !item.magicKey) {
      if (parsed && (!parsed.region || !parsed.comuna)) finishAddressResolve(shipId, parsed || {}, snapshot, parsed || {}, item && item.text);
      return;
    }
    var seq = ++addr.resolveSeq;
    if (addr.resolveCtrl) {
      try { addr.resolveCtrl.abort(); } catch (err) { /* nada */ }
      addr.resolveCtrl = null;
    }
    var cached = addr.resolveCache[item.magicKey];
    if (cached) {
      setTimeout(function () {
        if (seq !== addr.resolveSeq) return;
        finishAddressResolve(shipId, cached, snapshot, parsed, item.text);
      }, 0);
      return;
    }
    var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    addr.resolveCtrl = ctrl;
    var url = ADDRESS_CANDIDATES_URL + '?f=json' +
      '&SingleLine=' + encodeURIComponent(item.text) +
      '&magicKey=' + encodeURIComponent(item.magicKey) +
      '&outFields=*&countryCode=CHL&maxLocations=1';
    var timedOut = false;
    var timeoutId = setTimeout(function () {
      timedOut = true;
      if (ctrl) ctrl.abort();
    }, 8000);
    var opts = { credentials: 'omit', referrerPolicy: 'no-referrer' };
    if (ctrl) opts.signal = ctrl.signal;
    fetch(url, opts)
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(function (data) {
        clearTimeout(timeoutId);
        if (seq !== addr.resolveSeq) return;
        var cand = data && data.candidates && data.candidates[0];
        if (!cand || !cand.attributes) throw new Error('Sin resultado');
        var resolved = CORE.resolveArcGisAddress(cand.attributes, item.text, DATA.regiones);
        addr.resolveCache[item.magicKey] = resolved;
        if (addr.resolveCtrl === ctrl) addr.resolveCtrl = null;
        finishAddressResolve(shipId, resolved, snapshot, parsed, item.text);
      })
      .catch(function (err) {
        clearTimeout(timeoutId);
        if (seq !== addr.resolveSeq) return;
        if (err && err.name === 'AbortError' && !timedOut) return;
        if (addr.resolveCtrl === ctrl) addr.resolveCtrl = null;
        if (!parsed || !parsed.region || !parsed.comuna) {
          showToast('No se pudo completar región y comuna automáticamente. Elígela manualmente.', { type: 'info', duration: 3000 });
        }
      });
  }

  function chooseAddressSuggestion(s, item) {
    if (!s || !item || !item.text) return;
    var shipId = s.id;
    closeAddressSuggest();
    if (item.recent && item.data) {
      cancelAddressResolve();
      var snapRecent = applyAddressData(s, item.data, null, { initial: true });
      var regRecent = snapRecent.region ? REGION_BY_NAME.get(snapRecent.region) : null;
      if (regRecent && snapRecent.comuna) {
        showToast('Dirección reciente aplicada: ' + snapRecent.comuna + ' (' + regRecent.short + ').', { type: 'success', duration: 2600 });
      } else {
        showAddressResultToast(snapRecent);
      }
      focusField(clean(s.numero) ? 'dpto' : 'numero');
      return;
    }
    var parsed = CORE.parseArcGisSuggestion(item.text, DATA.regiones);
    var snap = applyAddressData(s, parsed, null, { initial: true });
    rememberRecentAddress(item.text, snap);
    showAddressResultToast(snap);
    focusField(clean(s.numero) ? 'dpto' : 'numero');
    resolveAddressCandidate(shipId, item, snap, parsed);
  }

  function selectAddressIndex(idx) {
    var s = current();
    if (!s || addr.shipId !== s.id) return;
    var item = addr.items[idx];
    if (!item) return;
    chooseAddressSuggestion(s, item);
  }

  /* ------------------------------------------------------------------ */
  /* Correos anteriores (autocompletado local)                          */
  /* ------------------------------------------------------------------ */
  function emailDom() {
    var input = $('#f-correo');
    if (!input) return null;
    var wrap = input.closest('[data-wrap="correo"]');
    if (!wrap) return null;
    return {
      input: input,
      wrap: wrap,
      box: wrap.querySelector('[data-email-suggest]'),
      list: wrap.querySelector('#email-suggest-list')
    };
  }

  function loadRecentEmails() {
    try {
      var raw = localStorage.getItem(RECENT_EMAIL_KEY);
      if (!raw) return [];
      var list = JSON.parse(raw);
      if (!Array.isArray(list)) return [];
      var out = [];
      var seen = {};
      for (var i = 0; i < list.length && out.length < RECENT_EMAIL_MAX; i++) {
        var mail = clean(list[i]).replace(/\s+/g, '').slice(0, 120);
        if (!mail || !CORE.isValidEmail(mail)) continue;
        var key = mail.toLowerCase();
        if (seen[key]) continue;
        seen[key] = true;
        out.push(mail);
      }
      return out;
    } catch (err) { return []; }
  }

  function persistRecentEmails() {
    try { localStorage.setItem(RECENT_EMAIL_KEY, JSON.stringify(recentEmails)); } catch (err) { /* sin almacenamiento */ }
  }

  function rememberRecentEmail(raw) {
    var mail = clean(raw).replace(/\s+/g, '').slice(0, 120);
    if (!mail || !CORE.isValidEmail(mail)) return;
    var key = mail.toLowerCase();
    recentEmails = recentEmails.filter(function (m) { return m.toLowerCase() !== key; });
    recentEmails.unshift(mail);
    if (recentEmails.length > RECENT_EMAIL_MAX) recentEmails.length = RECENT_EMAIL_MAX;
    persistRecentEmails();
  }

  function allEmailCandidates() {
    var out = [];
    var seen = {};
    function add(raw) {
      var mail = clean(raw).replace(/\s+/g, '').slice(0, 120);
      if (!mail || !CORE.isValidEmail(mail)) return;
      var key = mail.toLowerCase();
      if (seen[key]) return;
      seen[key] = true;
      out.push(mail);
    }
    recentEmails.forEach(add);
    for (var i = state.shipments.length - 1; i >= 0; i--) add(state.shipments[i].correo);
    return out;
  }

  function matchingEmailSuggestions(rawQuery) {
    var query = clean(rawQuery).replace(/\s+/g, '');
    if (!query) return [];
    var q = query.toLowerCase();
    var prefix = [];
    var rest = [];
    allEmailCandidates().forEach(function (mail) {
      var key = mail.toLowerCase();
      if (key === q) return;
      var pos = key.indexOf(q);
      if (pos === -1) return;
      if (pos === 0) prefix.push(mail);
      else rest.push(mail);
    });
    return prefix.concat(rest).slice(0, EMAIL_MATCH_MAX);
  }

  function closeEmailSuggest() {
    emailBox.open = false;
    emailBox.shipId = null;
    emailBox.query = '';
    emailBox.items = [];
    emailBox.active = -1;
    var d = emailDom();
    if (!d) return;
    if (d.box) d.box.hidden = true;
    if (d.list) d.list.innerHTML = '';
    d.input.setAttribute('aria-expanded', 'false');
    d.input.removeAttribute('aria-activedescendant');
  }

  function renderEmailItems(items) {
    var d = emailDom();
    if (!d || !d.box) return;
    emailBox.open = true;
    emailBox.items = items;
    emailBox.active = items.length ? 0 : -1;
    d.box.hidden = false;
    d.input.setAttribute('aria-expanded', 'true');
    if (d.list) {
      d.list.innerHTML = items.map(function (mail, idx) {
        return '<div class="addr-option email-option' + (idx === 0 ? ' is-active' : '') + '" id="email-opt-' + idx +
          '" role="option" aria-selected="' + (idx === 0 ? 'true' : 'false') + '" data-email-idx="' + idx + '">' +
          icon('clock') +
          '<span class="addr-opt-text"><span class="addr-opt-title"><span class="addr-opt-main">' + esc(mail) + '</span></span></span></div>';
      }).join('');
    }
    if (emailBox.active >= 0) d.input.setAttribute('aria-activedescendant', 'email-opt-' + emailBox.active);
    else d.input.removeAttribute('aria-activedescendant');
  }

  function setActiveEmail(idx) {
    if (!emailBox.items.length) return;
    idx = ((idx % emailBox.items.length) + emailBox.items.length) % emailBox.items.length;
    emailBox.active = idx;
    var d = emailDom();
    if (!d) return;
    $$('.email-option', d.list).forEach(function (el) {
      var on = Number(el.getAttribute('data-email-idx')) === idx;
      el.classList.toggle('is-active', on);
      el.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    var activeEl = d.list.querySelector('#email-opt-' + idx);
    if (activeEl && activeEl.scrollIntoView) activeEl.scrollIntoView({ block: 'nearest' });
    d.input.setAttribute('aria-activedescendant', 'email-opt-' + idx);
  }

  function openEmailSuggestFor(s, el) {
    if (!s || !el || state.selectedId !== s.id) { closeEmailSuggest(); return; }
    var query = clean(el.value).replace(/\s+/g, '');
    if (!query) { closeEmailSuggest(); return; }
    var items = matchingEmailSuggestions(el.value);
    if (!items.length) { closeEmailSuggest(); return; }
    emailBox.shipId = s.id;
    emailBox.query = query.toLowerCase();
    renderEmailItems(items);
  }

  function chooseEmailSuggestion(s, mail) {
    if (!s || !mail) return;
    var el = $('#f-correo');
    closeEmailSuggest();
    s.correo = mail;
    s._touched.correo = true;
    if (el && liveEditorShipment(el) === s) {
      el.value = mail;
      try { el.setSelectionRange(mail.length, mail.length); } catch (err) { /* sin selección */ }
    }
    rememberRecentEmail(mail);
    onShipmentEdited(s, 'correo');
  }

  function selectEmailIndex(idx) {
    var s = current();
    if (!s || emailBox.shipId !== s.id) return;
    var mail = emailBox.items[idx];
    if (!mail) return;
    chooseEmailSuggestion(s, mail);
  }

  function rebuildComunaSelect(s) {
    var sel = document.getElementById('f-comuna');
    if (!sel) return;
    var reg = s.region ? REGION_BY_NAME.get(s.region) : null;
    var html = '<option value="">' + (reg ? 'Selecciona una comuna…' : 'Selecciona una región primero') + '</option>';
    if (reg) {
      html += reg.comunas.map(function (c) {
        return '<option value="' + esc(c) + '"' + (c === s.comuna ? ' selected' : '') + '>' + esc(c) + '</option>';
      }).join('');
    }
    sel.innerHTML = html;
    sel.disabled = !reg;
    sel.value = s.comuna || '';
  }

  /* ------------------------------------------------------------------ */
  /* Render principal                                                   */
  /* ------------------------------------------------------------------ */
  function renderEditor(opts) {
    opts = opts || {};
    var editor = $('#editor');
    if (!editor) return;
    // Cancela sugerencias/avisos pendientes del envío anterior antes de reemplazar el HTML.
    resetAddressSuggest();
    closeEmailSuggest();
    // Mientras se reemplaza el HTML, si había un campo enfocado el navegador
    // dispara focusout de forma síncrona. El atributo data-ship-id permite saber
    // a qué envío pertenecía ese campo (el anterior) y no confundirlo con el nuevo.
    editor.innerHTML = editorHTML();
    var rendered = current();
    if (rendered) editor.setAttribute('data-ship-id', rendered.id);
    else editor.removeAttribute('data-ship-id');
    if (opts.animate) {
      editor.classList.remove('swap-in');
      void editor.offsetWidth;
      editor.classList.add('swap-in');
    }
    var s = current();
    if (s) {
      syncEditorState(s);
      if (opts.focusField) focusField(opts.focusField);
      else if (opts.focusFirst) focusField('nombre');
    }
  }

  function renderAll(opts) {
    renderSidebar();
    renderEditor(opts);
    refreshStats();
  }

  function focusElement(el) {
    if (!el) return;
    try { el.focus({ preventScroll: true }); } catch (err) { el.focus(); }
    var wrap = el.closest('.field') || el;
    if (wrap.scrollIntoView) wrap.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  function focusField(field) {
    if (!field) return;
    var editor = $('#editor');
    if (!editor) return;
    var el = editor.querySelector('[data-field="' + field + '"]');
    if (el && el.type === 'radio') {
      el = editor.querySelector('[data-field="' + field + '"]:checked') || el;
    }
    focusElement(el);
  }

  // Controles del formulario en orden de tabulación (en cada grupo de radios solo el marcado).
  function editorFocusables() {
    var editor = $('#editor');
    if (!editor) return [];
    var els = $$('input:not([disabled]):not([type="hidden"]), select:not([disabled])', editor);
    var out = [];
    var group = null;
    var groupName = null;
    els.forEach(function (el) {
      if (el.type === 'radio') {
        if (el.name !== groupName) {
          groupName = el.name;
          group = { first: el, checked: el.checked ? el : null };
          out.push(group);
        } else if (el.checked) {
          group.checked = el;
        }
      } else {
        groupName = null;
        group = null;
        out.push(el);
      }
    });
    return out.map(function (x) {
      return x && x.first ? (x.checked || x.first) : x;
    });
  }

  function focusNextFrom(el) {
    var list = editorFocusables();
    var i = list.indexOf(el);
    if (i < 0 || i >= list.length - 1) return;
    var next = list[i + 1];
    if (!next) return;
    focusElement(next);
    if (next.tagName === 'INPUT' && next.type !== 'radio' && next.select) {
      // Enter en un campo de texto deja el cursor listo para escribir en el siguiente.
      var len = next.value.length;
      try { next.setSelectionRange(len, len); } catch (err) { /* sin selección */ }
    }
  }

  function focusSelectedShipItem() {
    var item = document.querySelector('#ship-list .ship-item.is-selected');
    if (!item) return;
    try { item.focus({ preventScroll: true }); } catch (err) { item.focus(); }
    scrollSelectedIntoView();
  }

  function isNarrowLayout() {
    if (window.matchMedia) return window.matchMedia('(max-width: 960px)').matches;
    return (window.innerWidth || 0) <= 960;
  }

  // En pantallas estrechas la lista queda sobre el formulario: al tocar un envío
  // se lleva el foco y la vista al editor para seguir llenando sin buscar hacia abajo.
  function focusEditorFromList() {
    var editor = $('#editor');
    if (!editor) return;
    try { editor.focus({ preventScroll: true }); } catch (err) { editor.focus(); }
    if (editor.scrollIntoView) {
      var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      editor.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' });
    }
  }

  function onShipmentEdited(s, field) {
    // Recordar último tamaño/garantía para los próximos envíos nuevos.
    if (field === 'tamano' && TAMANO_VALUES.indexOf(s.tamano) !== -1) state.prefs.tamano = s.tamano;
    if (field === 'garantia' && GARANTIA_VALUES.indexOf(s.garantia) !== -1) state.prefs.garantia = s.garantia;
    var v = validate(s);
    updateFieldUI(s, field, v);
    if (field === 'garantia') {
      updateGarantiaHint(s);
      updateFieldUI(s, 'boleta', v);
      updateBoletaWarning(s, v);
    } else if (field === 'boleta') {
      updateBoletaWarning(s, v);
    }
    updateEditorStatus(s, v);
    updateValorWarning(s, v);
    updateDuplicateWarning(s);
    refreshSidebarItem(s.id);
    refreshStats();
    saveDraft();
  }

  /* ------------------------------------------------------------------ */
  /* Acciones sobre envíos                                              */
  /* ------------------------------------------------------------------ */
  function selectShipment(id, opts) {
    opts = opts || {};
    if (state.selectedId === id) {
      if (opts.focusField) focusField(opts.focusField);
      return;
    }
    state.selectedId = id;
    renderSidebar();
    renderEditor({ animate: true, focusField: opts.focusField });
    refreshStats();
    scrollSelectedIntoView();
    saveDraft(true);
  }

  function addShipment() {
    if (state.shipments.length >= MAX_ENVIOS) {
      showToast('La plantilla admite hasta ' + MAX_ENVIOS + ' envíos.', { type: 'warning' });
      return;
    }
    var cur = current();
    if (cur && validate(cur).empty) {
      // Reutiliza el envío vacío que ya está seleccionado
      focusField('nombre');
      showToast('Completa el envío actual antes de agregar otro.', { type: 'info', duration: 2400 });
      return;
    }
    var s = newShipment();
    state.shipments.push(s);
    state.selectedId = s.id;
    renderAll({ animate: true, focusFirst: true });
    var list = $('#ship-list');
    if (list) list.scrollTop = list.scrollHeight;
    saveDraft(true);
  }

  function duplicateCurrent() {
    var idx = currentIndex();
    if (idx < 0) return;
    if (state.shipments.length >= MAX_ENVIOS) {
      showToast('La plantilla admite hasta ' + MAX_ENVIOS + ' envíos.', { type: 'warning' });
      return;
    }
    var copy = newShipment(stripShipment(state.shipments[idx]));
    state.shipments.splice(idx + 1, 0, copy);
    state.selectedId = copy.id;
    renderAll({ animate: true });
    scrollSelectedIntoView();
    saveDraft(true);
    showToast('Envío duplicado. Ajusta los datos si es necesario.', { type: 'success', duration: 2600 });
  }

  function deleteCurrent() {
    var idx = currentIndex();
    if (idx < 0) return;
    var removed = state.shipments.splice(idx, 1)[0];
    var nextIdx = Math.min(idx, state.shipments.length - 1);
    state.selectedId = nextIdx >= 0 ? state.shipments[nextIdx].id : null;
    renderAll({ animate: true });
    scrollSelectedIntoView();
    saveDraft(true);
    showToast('Envío #' + pad2(idx + 1) + ' eliminado.', {
      type: 'info', duration: 6000, actionLabel: 'Deshacer',
      onAction: function () {
        if (state.shipments.length >= MAX_ENVIOS) {
          showToast('No se pudo deshacer: la lista ya tiene ' + MAX_ENVIOS + ' envíos.', { type: 'warning', duration: 3000 });
          return;
        }
        var at = Math.min(idx, state.shipments.length);
        state.shipments.splice(at, 0, removed);
        state.selectedId = removed.id;
        renderAll({ animate: true });
        scrollSelectedIntoView();
        saveDraft(true);
      }
    });
  }

  function selectRelative(delta) {
    // Si hay una búsqueda activa, se navega solo entre los envíos visibles.
    if (activeQuery()) {
      var items = $$('#ship-list .ship-item');
      var ids = items.map(function (el) { return el.getAttribute('data-id'); });
      if (!ids.length) return;
      var pos = ids.indexOf(state.selectedId);
      var targetPos;
      if (pos < 0) targetPos = delta >= 0 ? 0 : ids.length - 1;
      else {
        targetPos = pos + delta;
        if (targetPos < 0 || targetPos >= ids.length) return;
      }
      selectShipment(ids[targetPos]);
      return;
    }
    var idx = currentIndex();
    if (idx < 0) return;
    var next = idx + delta;
    if (next < 0 || next >= state.shipments.length) return;
    selectShipment(state.shipments[next].id);
  }

  function clearAll() {
    // Respaldo para poder deshacer desde el aviso inferior.
    var snapshot = {
      selectedId: state.selectedId,
      shipments: state.shipments.map(stripShipment)
    };
    resetQuery();
    var fresh = newShipment();
    state.shipments = [fresh];
    state.selectedId = fresh.id;
    closeModal();
    renderAll({ animate: true });
    scrollSelectedIntoView();
    try { localStorage.removeItem(STORAGE_KEY); } catch (err) { /* sin almacenamiento */ }
    saveDraft(true);
    showToast('Borrador borrado. Puedes empezar de nuevo.', {
      type: 'info', duration: 7000, actionLabel: 'Deshacer',
      onAction: function () {
        if (!snapshot.shipments.length) return;
        var seen = {};
        var list = snapshot.shipments.map(function (item) { return shipmentFromStored(item, seen); });
        state.shipments = list;
        var sel = null;
        for (var i = 0; i < list.length; i++) {
          if (list[i].id === snapshot.selectedId) { sel = list[i]; break; }
        }
        state.selectedId = sel ? sel.id : (list[0] ? list[0].id : null);
        renderAll({ animate: true });
        scrollSelectedIntoView();
        saveDraft(true);
      }
    });
  }

  /* ------------------------------------------------------------------ */
  /* Exportación                                                        */
  /* ------------------------------------------------------------------ */
  function setExportBusy(busy) {
    var btn = $('#btn-export');
    if (!btn) return;
    btn.disabled = busy;
    btn.classList.toggle('is-busy', busy);
    var label = btn.querySelector('span');
    if (label) label.textContent = busy ? 'Generando planilla…' : 'Exportar planilla';
  }

  function downloadBytes(bytes, filename) {
    var blob = new Blob([bytes], { type: CORE.MIME_XLSX });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.rel = 'noopener';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
  }

  function buildRows(list) {
    return list.map(function (s) { return CORE.toRow(s, DATA.tipoEntrega); });
  }

  function exportShipments(list, omittedCount) {
    if (exporting) return;
    exporting = true;
    setExportBusy(true);
    var rows = buildRows(list);
    XLSX.buildXlsx(rows).then(function (bytes) {
      var filename = CORE.buildFileName(new Date());
      downloadBytes(bytes, filename);
      var total = rows.reduce(function (acc, r) { return acc + (parseInt(r.valor, 10) || 0); }, 0);
      openSuccessModal({
        name: filename,
        bytes: bytes,
        count: rows.length,
        total: total,
        omitted: omittedCount || 0
      });
    }).catch(function (err) {
      console.error(err);
      openFailureModal(err && err.message ? err.message : String(err));
    }).then(function () {
      exporting = false;
      setExportBusy(false);
    });
  }

  function handleExportClick() {
    if (exporting) return;
    var results = state.shipments.map(function (s) { return { s: s, v: validate(s) }; });
    var emptyList = results.filter(function (r) { return r.v.empty; });
    var invalid = results.filter(function (r) { return !r.v.empty && !r.v.valid; });
    var ready = results.filter(function (r) { return r.v.valid; });

    if (!ready.length && !invalid.length) {
      showToast('Agrega al menos un envío para poder exportar la planilla.', { type: 'warning' });
      if (current()) focusField('nombre'); else addShipment();
      return;
    }
    if (invalid.length) {
      invalid.forEach(function (r) { r.s._showAll = true; });
      renderSidebar();
      renderEditor({});
      refreshStats();
      scrollSelectedIntoView();
      openExportErrorsModal(invalid, ready, emptyList);
      return;
    }
    requestExport(ready.map(function (r) { return r.s; }), emptyList.length);
  }

  // Antes de exportar revisa si hay envíos que comparten teléfono o correo.
  function requestExport(list, omittedCount) {
    var pairs = CORE.findDuplicatePairs(list);
    if (pairs.length) {
      openDuplicateExportModal(list, pairs, omittedCount || 0);
      return;
    }
    exportShipments(list, omittedCount);
  }

  function openDuplicateExportModal(list, pairs, omittedCount) {
    var items = pairs.map(function (p) {
      var a = list[p.a], b = list[p.b];
      var ia = state.shipments.indexOf(a), ib = state.shipments.indexOf(b);
      var na = clean((a.nombre || '') + ' ' + (a.apellido || '')) || 'Sin nombre';
      var nb = clean((b.nombre || '') + ' ' + (b.apellido || '')) || 'Sin nombre';
      return '<div class="err-item">' +
        '<span class="err-num">' + pad2(ia + 1) + '</span>' +
        '<div class="err-info"><p class="err-name">Envío #' + pad2(ia + 1) + ' · ' + esc(na) + '</p>' +
        '<p class="err-msgs">Comparte ' + esc(CORE.duplicateText(p.fields)) + ' con el Envío #' + pad2(ib + 1) + ' · ' + esc(nb) + '</p></div>' +
        '</div>';
    }).join('');
    var title = pairs.length === 1 ? 'Hay un posible duplicado' : 'Hay ' + pairs.length + ' posibles duplicados';
    var html = '<div class="modal modal-wide" role="dialog" aria-modal="true" aria-labelledby="modal-title">' +
      '<div class="modal-head"><div class="modal-icon tone-amber">' + icon('alertTriangle') + '</div>' +
      '<div class="modal-heading"><h2 class="modal-title" id="modal-title">' + title + '</h2>' +
      '<p class="modal-text">Estos envíos comparten teléfono o correo. Revisa si son destinatarios distintos antes de exportar la planilla.</p></div></div>' +
      '<div class="modal-body">' +
      '<div class="err-list">' + items + '</div>' +
      '<p class="modal-note warn">' + icon('info') + '<span>Si son envíos distintos para el mismo destinatario, puedes exportar de todos modos.</span></p>' +
      '</div>' +
      '<div class="modal-foot">' +
      '<button type="button" class="btn btn-ghost" data-modal-close data-autofocus><span>Volver a revisar</span></button>' +
      '<button type="button" class="btn btn-primary" id="modal-export-dup">' + icon('download') + '<span>Exportar de todos modos</span></button>' +
      '</div></div>';
    openModal(html);
    modalRoot.querySelector('[data-modal-close]').addEventListener('click', closeModal);
    modalRoot.querySelector('#modal-export-dup').addEventListener('click', function () {
      closeModal();
      exportShipments(list, omittedCount);
    });
  }

  /* ------------------------------------------------------------------ */
  /* Modales                                                            */
  /* ------------------------------------------------------------------ */
  var modalRoot = null;

  function onModalKeydown(e) {
    if (!modalCtx) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      closeModal();
      return;
    }
    if (e.key === 'Tab') {
      var modal = modalRoot ? modalRoot.querySelector('.modal') : null;
      if (!modal) return;
      var focusables = $$('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])', modal)
        .filter(function (el) { return el.offsetParent !== null || el === document.activeElement; });
      if (!focusables.length) return;
      var first = focusables[0];
      var last = focusables[focusables.length - 1];
      if (e.shiftKey && (document.activeElement === first || !modal.contains(document.activeElement))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (document.activeElement === last || !modal.contains(document.activeElement))) {
        e.preventDefault();
        first.focus();
      }
    }
  }

  function openModal(html) {
    modalRoot = $('#modal-root');
    modalCtx = { lastFocus: document.activeElement };
    modalRoot.innerHTML = '<div class="modal-backdrop" data-backdrop>' + html + '</div>';
    document.body.classList.add('modal-open');
    var backdrop = modalRoot.querySelector('[data-backdrop]');
    backdrop.addEventListener('mousedown', function (e) {
      if (e.target === backdrop && modalCtx) closeModal();
    });
    document.addEventListener('keydown', onModalKeydown, true);
    var target = modalRoot.querySelector('[data-autofocus]') || modalRoot.querySelector('.modal button');
    if (target) setTimeout(function () { if (document.contains(target)) { try { target.focus(); } catch (err) { /* nada */ } } }, 40);
  }

  function closeModal() {
    if (!modalCtx) return;
    var lf = modalCtx.lastFocus;
    modalCtx = null;
    document.removeEventListener('keydown', onModalKeydown, true);
    if (modalRoot) modalRoot.innerHTML = '';
    document.body.classList.remove('modal-open');
    if (lf && typeof lf.focus === 'function' && document.contains(lf)) {
      try { lf.focus({ preventScroll: true }); } catch (err) { /* nada */ }
    }
  }

  function openConfirmClear() {
    var total = state.shipments.length;
    var dataCount = 0;
    state.shipments.forEach(function (s) { if (!validate(s).empty) dataCount++; });
    var detail = dataCount
      ? 'los <strong>' + dataCount + '</strong> ' + (dataCount === 1 ? 'envío ingresado' : 'envíos ingresados')
      : (total === 1 ? 'el envío' : 'los ' + total + ' envíos');
    var html = '<div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">' +
      '<div class="modal-head"><div class="modal-icon tone-red">' + icon('trash') + '</div>' +
      '<div class="modal-heading"><h2 class="modal-title" id="modal-title">¿Borrar todos los envíos?</h2>' +
      '<p class="modal-text">Se eliminarán ' + detail + ' y el borrador guardado en este navegador.</p></div></div>' +
      '<div class="modal-body"><div class="confirm-box">Si solo quieres corregir un dato, cierra este aviso y edita el envío. Si borras, tendrás unos segundos para deshacerlo desde el aviso inferior.</div></div>' +
      '<div class="modal-foot">' +
      '<button type="button" class="btn btn-ghost" data-modal-close data-autofocus><span>Cancelar</span></button>' +
      '<button type="button" class="btn btn-danger" id="modal-confirm-clear">' + icon('trash') + '<span>Sí, borrar todo</span></button>' +
      '</div></div>';
    openModal(html);
    modalRoot.querySelector('[data-modal-close]').addEventListener('click', closeModal);
    modalRoot.querySelector('#modal-confirm-clear').addEventListener('click', clearAll);
  }

  function openExportErrorsModal(invalid, ready, emptyList) {
    var items = invalid.map(function (r) {
      var s = r.s;
      var v = r.v;
      var idx = state.shipments.indexOf(s);
      var nm = clean((s.nombre || '') + ' ' + (s.apellido || '')) || 'Sin nombre';
      var msgs = Object.keys(r.v.errors).map(function (k) { return r.v.errors[k]; });
      var shown = msgs.slice(0, 3).join(' · ') + (msgs.length > 3 ? ' · +' + (msgs.length - 3) + ' más' : '');
      return '<div class="err-item">' +
        '<span class="err-num">' + pad2(idx + 1) + '</span>' +
        '<div class="err-info"><p class="err-name">' + esc(nm) + '</p><p class="err-msgs">' + esc(shown) + '</p></div>' +
        '<button type="button" class="btn btn-ghost btn-sm" data-goto="' + esc(s.id) + '"><span>Revisar</span></button>' +
        '</div>';
    }).join('');

    var notes = [];
    if (emptyList.length) {
      notes.push(emptyList.length === 1
        ? '1 envío vacío no se incluirá en la planilla.'
        : emptyList.length + ' envíos vacíos no se incluirán en la planilla.');
    }
    var totalReady = ready.length;
    var countText = invalid.length === 1 ? 'Hay 1 envío por completar' : 'Hay ' + invalid.length + ' envíos por completar';
    var lead = totalReady
      ? 'Estos envíos tienen campos pendientes o con formato inválido. Los otros <strong>' + totalReady + '</strong> ' + (totalReady === 1 ? 'ya está listo' : 'ya están listos') + ' para exportar.'
      : 'Estos envíos tienen campos pendientes o con formato inválido. Completa al menos uno para poder exportar la planilla.';
    var readyLabel = totalReady === 1 ? 'Exportar el envío listo' : 'Exportar solo los ' + totalReady + ' envíos listos';

    var html = '<div class="modal modal-wide" role="dialog" aria-modal="true" aria-labelledby="modal-title">' +
      '<div class="modal-head"><div class="modal-icon tone-amber">' + icon('alertTriangle') + '</div>' +
      '<div class="modal-heading"><h2 class="modal-title" id="modal-title">' + countText + '</h2>' +
      '<p class="modal-text">' + lead + '</p></div></div>' +
      '<div class="modal-body">' +
      '<div class="err-list">' + items + '</div>' +
      (notes.length ? '<p class="modal-note warn">' + icon('info') + '<span>' + esc(notes.join(' ')) + '</span></p>' : '') +
      '</div>' +
      '<div class="modal-foot">' +
      '<button type="button" class="btn btn-ghost" data-modal-close' + (totalReady ? '' : ' data-autofocus') + '><span>Volver a revisar</span></button>' +
      (totalReady ? '<button type="button" class="btn btn-primary" id="modal-export-ready" data-autofocus>' + icon('download') + '<span>' + readyLabel + '</span></button>' : '') +
      '</div></div>';

    openModal(html);

    function goToShipment(target) {
      if (!target) { closeModal(); return; }
      var id = target.id;
      var firstInvalid = CORE.firstErrorField(validate(target));
      closeModal();
      if (state.selectedId !== id) selectShipment(id, { focusField: firstInvalid });
      else focusField(firstInvalid);
    }

    // "Volver a revisar": cierra y lleva al primer envío con errores
    modalRoot.querySelector('[data-modal-close]').addEventListener('click', function () {
      goToShipment(invalid[0] ? invalid[0].s : null);
    });
    $$('[data-goto]', modalRoot).forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-goto');
        var target = null;
        state.shipments.forEach(function (s) { if (s.id === id) target = s; });
        goToShipment(target);
      });
    });
    var exp = modalRoot.querySelector('#modal-export-ready');
    if (exp) {
      exp.addEventListener('click', function () {
        var omitted = invalid.length + emptyList.length;
        closeModal();
        requestExport(ready.map(function (r) { return r.s; }), omitted);
      });
    }
  }

  function openSuccessModal(info) {
    var html = '<div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">' +
      '<div class="modal-head"><div class="modal-icon tone-green">' + icon('checkCircle') + '</div>' +
      '<div class="modal-heading"><h2 class="modal-title" id="modal-title">¡Planilla lista para subir!</h2>' +
      '<p class="modal-text">Se descargó el archivo con la plantilla oficial de Bluexpress ya rellenada.</p></div></div>' +
      '<div class="modal-body">' +
      '<div class="file-chip">' + icon('fileText') + '<span>' + esc(info.name) + '</span></div>' +
      '<div class="summary-box">' +
      '<div class="summary-row"><span>Envíos exportados</span><span>' + info.count + '</span></div>' +
      '<div class="summary-row"><span>Valor declarado total</span><span>' + CORE.formatCLP(info.total) + '</span></div>' +
      (info.omitted ? '<div class="summary-row"><span>Envíos omitidos</span><span>' + info.omitted + '</span></div>' : '') +
      '</div>' +
      '<div class="next-step">' + icon('arrowRight') + '<span>Ahora ingresa a <strong>Bluexpress → Carga Masiva</strong> y sube este archivo para cargar tus envíos.</span></div>' +
      '</div>' +
      '<div class="modal-foot">' +
      '<button type="button" class="btn btn-ghost push-left" id="modal-start-new" title="Borra el borrador actual para comenzar una carga nueva">' + icon('plus') + '<span>Empezar nueva carga</span></button>' +
      '<button type="button" class="btn btn-ghost" id="modal-redownload">' + icon('download') + '<span>Descargar de nuevo</span></button>' +
      '<button type="button" class="btn btn-primary" data-modal-close data-autofocus><span>Entendido</span></button>' +
      '</div></div>';
    openModal(html);
    modalRoot.querySelector('[data-modal-close]').addEventListener('click', closeModal);
    modalRoot.querySelector('#modal-redownload').addEventListener('click', function () {
      downloadBytes(info.bytes, info.name);
      showToast('Archivo descargado nuevamente.', { type: 'success', duration: 2200 });
    });
    modalRoot.querySelector('#modal-start-new').addEventListener('click', function () {
      // Limpia el borrador (con opción de Deshacer en el aviso inferior).
      clearAll();
      focusField('nombre');
    });
  }

  function openFailureModal(message) {
    var html = '<div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">' +
      '<div class="modal-head"><div class="modal-icon tone-red">' + icon('alertCircle') + '</div>' +
      '<div class="modal-heading"><h2 class="modal-title" id="modal-title">No se pudo generar la planilla</h2>' +
      '<p class="modal-text">Ocurrió un problema al armar el archivo. Vuelve a intentarlo; si el problema continúa, revisa que la plantilla no haya sido modificada.</p></div></div>' +
      '<div class="modal-body"><div class="confirm-box"><strong>Detalle:</strong> ' + esc(message) + '</div></div>' +
      '<div class="modal-foot"><button type="button" class="btn btn-primary" data-modal-close data-autofocus><span>Entendido</span></button></div>' +
      '</div>';
    openModal(html);
    modalRoot.querySelector('[data-modal-close]').addEventListener('click', closeModal);
  }

  /* ------------------------------------------------------------------ */
  /* Avisos flotantes (toasts)                                          */
  /* ------------------------------------------------------------------ */
  function showToast(message, opts) {
    opts = opts || {};
    var root = $('#toast-root');
    if (!root) return;
    var type = opts.type || 'success';
    var ic = type === 'success' ? 'checkCircle' : type === 'warning' ? 'alertTriangle' : type === 'error' ? 'alertCircle' : 'info';
    var el = document.createElement('div');
    el.className = 'toast toast-' + type;
    el.setAttribute('role', type === 'warning' || type === 'error' ? 'alert' : 'status');
    el.innerHTML = '<span class="toast-ic">' + icon(ic) + '</span><span class="toast-msg"></span>';
    el.querySelector('.toast-msg').textContent = message;
    var timer = null;
    function remove() {
      clearTimeout(timer);
      el.classList.remove('show');
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 260);
    }
    if (opts.actionLabel && typeof opts.onAction === 'function') {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'toast-action';
      btn.textContent = opts.actionLabel;
      btn.addEventListener('click', function () {
        try { opts.onAction(); } finally { remove(); }
      });
      el.appendChild(btn);
    }
    while (root.children.length >= 3) root.removeChild(root.firstElementChild);
    root.appendChild(el);
    requestAnimationFrame(function () { el.classList.add('show'); });
    timer = setTimeout(remove, opts.duration || 3200);
  }

  /* ------------------------------------------------------------------ */
  /* Eventos                                                            */
  /* ------------------------------------------------------------------ */
  function closestField(target) {
    return target && target.closest ? target.closest('[data-field]') : null;
  }

  // Devuelve el envío al que pertenece el editor renderizado. Si el foco se pierde
  // justo al re-renderizar (p. ej. al cambiar de envío o agregar otro con un atajo
  // de teclado), el atributo data-ship-id todavía apunta al envío anterior: así no
  // se escriben datos del envío anterior en el envío recién seleccionado.
  function editorOwnerShipment() {
    var editor = $('#editor');
    var id = editor ? editor.getAttribute('data-ship-id') : null;
    if (id) {
      for (var i = 0; i < state.shipments.length; i++) {
        if (state.shipments[i].id === id) return state.shipments[i];
      }
    }
    return current();
  }

  // Para eventos de edición en vivo: debe ser el control que está en el DOM y
  // pertenecer al envío mostrado actualmente.
  function liveEditorShipment(el) {
    if (el && el.id) {
      var live = document.getElementById(el.id);
      if (live !== el) return null;
    }
    var owner = editorOwnerShipment();
    if (!owner) return null;
    return owner.id === state.selectedId ? owner : null;
  }

  function onEditorInput(e) {
    var el = closestField(e.target);
    if (!el || el.type === 'radio' || el.tagName === 'SELECT') return;
    var s = liveEditorShipment(el);
    if (!s) return;
    var field = el.getAttribute('data-field');

    if (field === 'valor') {
      // Se reformatea con separador de miles manteniendo el cursor en su lugar
      // (si no, al editar un dígito del medio lo escrito se iba al final).
      var rawVal = el.value;
      var caret = el.selectionStart;
      var rawDigits = digits(rawVal);
      var beforeCaret = (caret === null || caret === undefined) ? rawDigits.length : digits(rawVal.slice(0, caret)).length;
      var trimmedDigits = rawDigits.replace(/^0+(?=\d)/, '');
      var leadingZeros = rawDigits.length - trimmedDigits.length;
      var d = trimmedDigits.slice(0, 8);
      s.valor = d;
      var formatted = CORE.formatMiles(d);
      if (el.value !== formatted) {
        el.value = formatted;
        if (caret !== null && caret !== undefined) {
          var target = Math.max(0, Math.min(beforeCaret - leadingZeros, d.length));
          var pos = 0, seenDigits = 0;
          while (pos < formatted.length && seenDigits < target) {
            if (formatted.charAt(pos) >= '0' && formatted.charAt(pos) <= '9') seenDigits++;
            pos++;
          }
          try { el.setSelectionRange(pos, pos); } catch (err) { /* sin selección de texto */ }
        }
      }
    } else if (field === 'telefono') {
      var cleaned = el.value.replace(/[^\d\s+\-().]/g, '').slice(0, 20);
      if (el.value !== cleaned) el.value = cleaned;
      s.telefono = cleaned;
      var hint = document.querySelector('#editor [data-hint-for="telefono"]');
      if (hint) hint.textContent = PHONE_HINT_DEFAULT;
    } else {
      s[field] = el.value;
    }
    onShipmentEdited(s, field);
    if (field === 'calle') queueAddressSuggest(s, el);
    else if (field === 'correo') openEmailSuggestFor(s, el);
  }

  function onEditorChange(e) {
    var el = closestField(e.target);
    if (!el) return;
    var s = liveEditorShipment(el);
    if (!s) return;
    var field = el.getAttribute('data-field');

    if (el.type === 'radio') {
      s[field] = el.value;
      s._touched[field] = true;
      onShipmentEdited(s, field);
      return;
    }
    if (field === 'region') {
      var prevComuna = s.comuna;
      s.region = el.value;
      s._touched.region = true;
      var reg = s.region ? REGION_BY_NAME.get(s.region) : null;
      if (s.comuna && (!reg || reg.comunas.indexOf(s.comuna) === -1)) {
        s.comuna = '';
        if (prevComuna) {
          s._touched.comuna = true;
          if (reg) showToast('La comuna anterior no está en ' + reg.short + '. Elígela nuevamente.', { type: 'info', duration: 2800 });
        }
      }
      rebuildComunaSelect(s);
      updateComunaHint(s);
      onShipmentEdited(s, 'region');
      var v = validate(s);
      updateFieldUI(s, 'comuna', v);
      updateEditorStatus(s, v);
      // Al elegir una región con el mouse (o confirmando con Enter), el foco pasa
      // a Comuna para seguir llenando sin tocar el mouse. Si se está recorriendo
      // el selector con flechas, se respeta el foco para no cambiar la comuna sin querer.
      if (reg && !s.comuna && Date.now() - regionKeyAt > 500) {
        focusField('comuna');
      }
      return;
    }
    if (field === 'comuna') {
      s.comuna = el.value;
      s._touched.comuna = true;
      onShipmentEdited(s, 'comuna');
      return;
    }
    s[field] = el.value;
    s._touched[field] = true;
    onShipmentEdited(s, field);
  }

  function onEditorFocusOut(e) {
    var el = closestField(e.target);
    if (!el || el.type === 'radio' || el.tagName === 'SELECT') return;
    var s = editorOwnerShipment();
    if (!s) return;
    // Si el control ya fue reemplazado (cambio de envío en curso), se guardan los
    // datos normalizados en su envío original sin tocar la interfaz del nuevo.
    var displayed = s.id === state.selectedId && (!el.id || document.getElementById(el.id) === el);
    var field = el.getAttribute('data-field');
    var raw = el.value;

    if (field === 'calle') closeAddressSuggest();
    if (field === 'correo') closeEmailSuggest();

    if (field === 'telefono') {
      var trimmed = raw.trim();
      if (trimmed) {
        var normalized = CORE.normalizePhone(trimmed);
        if (CORE.isValidPhone(trimmed) && normalized !== trimmed) {
          s.telefono = normalized;
          el.value = normalized;
          var hint = document.querySelector('#editor [data-hint-for="telefono"]');
          if (hint) hint.textContent = 'Ajustado automáticamente a ' + normalized + ' para Bluexpress.';
        } else {
          s.telefono = trimmed;
          if (trimmed !== raw) el.value = trimmed;
        }
      } else {
        s.telefono = '';
      }
    } else if (field === 'valor') {
      s.valor = digits(raw).replace(/^0+(?=\d)/, '').slice(0, 8);
      el.value = CORE.formatMiles(s.valor);
    } else if (field === 'correo') {
      var mail = raw.replace(/\s+/g, '').trim();
      if (mail !== raw) el.value = mail;
      s.correo = mail;
      if (CORE.isValidEmail(mail)) rememberRecentEmail(mail);
    } else {
      var t = raw.replace(/\s+/g, ' ').trim();
      if (t !== raw) el.value = t;
      s[field] = t;
    }

    s._touched[field] = true;
    if (!displayed) {
      saveDraft();
      return;
    }
    var v = validate(s);
    updateFieldUI(s, field, v);
    if (field === 'boleta') updateBoletaWarning(s, v);
    updateEditorStatus(s, v);
    updateValorWarning(s, v);
    updateDuplicateWarning(s);
    refreshSidebarItem(s.id);
    refreshStats();
    saveDraft();
  }

  function onEditorClick(e) {
    var emailOption = e.target && e.target.closest ? e.target.closest('[data-email-idx]') : null;
    if (emailOption) {
      selectEmailIndex(Number(emailOption.getAttribute('data-email-idx')));
      return;
    }
    var addrOption = e.target && e.target.closest ? e.target.closest('[data-addr-idx]') : null;
    if (addrOption) {
      selectAddressIndex(Number(addrOption.getAttribute('data-addr-idx')));
      return;
    }
    var btn = e.target && e.target.closest ? e.target.closest('[data-action]') : null;
    if (!btn || btn.disabled) return;
    var action = btn.getAttribute('data-action');
    if (action === 'prev') selectRelative(-1);
    else if (action === 'next') selectRelative(1);
    else if (action === 'duplicate') duplicateCurrent();
    else if (action === 'delete') deleteCurrent();
    else if (action === 'add' || action === 'add-first') addShipment();
  }

  // En las opciones se usa pointerdown para elegir antes de que el foco salga del
  // campo (en táctil y mouse); así la lista no se cierra antes del clic.
  function onEditorPointerDown(e) {
    var emailOption = e.target && e.target.closest ? e.target.closest('[data-email-idx]') : null;
    if (emailOption) {
      e.preventDefault();
      selectEmailIndex(Number(emailOption.getAttribute('data-email-idx')));
      return;
    }
    var addrOption = e.target && e.target.closest ? e.target.closest('[data-addr-idx]') : null;
    if (!addrOption) return;
    e.preventDefault();
    selectAddressIndex(Number(addrOption.getAttribute('data-addr-idx')));
  }

  function onEditorEmailKeydown(e, el) {
    var s = liveEditorShipment(el);
    if (!s) return;
    var key = e.key;
    var open = emailBox.open && emailBox.shipId === s.id;
    var plain = !e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey;

    if (open && key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closeEmailSuggest();
      return;
    }
    if (open && emailBox.items.length) {
      if (plain && key === 'ArrowDown') {
        e.preventDefault();
        e.stopPropagation();
        setActiveEmail(emailBox.active + 1);
        return;
      }
      if (plain && key === 'ArrowUp') {
        e.preventDefault();
        e.stopPropagation();
        setActiveEmail(emailBox.active - 1);
        return;
      }
      if (plain && key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        selectEmailIndex(emailBox.active >= 0 ? emailBox.active : 0);
        return;
      }
      if (key === 'Tab') {
        closeEmailSuggest();
        return;
      }
    }
    if (!open && plain && key === 'ArrowDown' && clean(el.value)) {
      e.preventDefault();
      e.stopPropagation();
      openEmailSuggestFor(s, el);
    }
  }

  function onEditorKeydown(e) {
    var el = closestField(e.target);
    if (!el || e.isComposing) return;
    if (el.id === 'f-correo') {
      onEditorEmailKeydown(e, el);
      return;
    }
    if (el.id !== 'f-calle') return;
    var s = liveEditorShipment(el);
    if (!s) return;
    var key = e.key;
    var open = addr.open && addr.shipId === s.id;
    var plain = !e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey;

    if (open && key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closeAddressSuggest();
      return;
    }
    if (open && addr.items.length) {
      if (plain && key === 'ArrowDown') {
        e.preventDefault();
        e.stopPropagation();
        setActiveAddress(addr.active + 1);
        return;
      }
      if (plain && key === 'ArrowUp') {
        e.preventDefault();
        e.stopPropagation();
        setActiveAddress(addr.active - 1);
        return;
      }
      if (plain && key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        selectAddressIndex(addr.active >= 0 ? addr.active : 0);
        return;
      }
      if (key === 'Tab') {
        closeAddressSuggest();
        return;
      }
    }
    if (!open && plain && key === 'ArrowDown' && clean(el.value).length >= ADDR_MIN_CHARS) {
      e.preventDefault();
      e.stopPropagation();
      cancelAddressFetch();
      addr.shipId = s.id;
      addr.query = clean(el.value).toLowerCase();
      fetchAddressSuggestions(s.id, clean(el.value), addr.query + '|' + addressBias(s).join(','));
    }
  }

  function onShipListClick(e) {
    var clearBtn = e.target && e.target.closest ? e.target.closest('[data-action="clear-search"]') : null;
    if (clearBtn) {
      resetQuery();
      renderSidebar();
      var si = $('#ship-search');
      if (si) si.focus();
      return;
    }
    var item = e.target && e.target.closest ? e.target.closest('.ship-item') : null;
    if (!item) return;
    var id = item.getAttribute('data-id');
    selectShipment(id);
    if (isNarrowLayout()) focusEditorFromList();
    else focusSelectedShipItem();
  }

  function onShipListKeydown(e) {
    var item = e.target && e.target.closest ? e.target.closest('.ship-item') : null;
    if (!item) return;
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    var key = e.key;
    if (key === 'ArrowDown') {
      e.preventDefault();
      selectRelative(1);
      focusSelectedShipItem();
    } else if (key === 'ArrowUp') {
      e.preventDefault();
      selectRelative(-1);
      focusSelectedShipItem();
    } else if (key === 'Home' || key === 'End') {
      e.preventDefault();
      var items = $$('#ship-list .ship-item');
      if (!items.length) return;
      var target = key === 'Home' ? items[0] : items[items.length - 1];
      selectShipment(target.getAttribute('data-id'));
      focusSelectedShipItem();
    } else if (key === 'Escape' && activeQuery()) {
      e.preventDefault();
      resetQuery();
      renderSidebar();
      var si = $('#ship-search');
      if (si) si.focus();
    }
  }

  function onSearchKeydown(e) {
    if (e.key === 'Escape') {
      var input = e.target;
      if (input.value) {
        e.preventDefault();
        e.stopPropagation();
        resetQuery();
        renderSidebar();
      } else {
        input.blur();
      }
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      selectRelative(1);
      focusSelectedShipItem();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      selectRelative(-1);
      focusSelectedShipItem();
    } else if (e.key === 'Enter') {
      var items = $$('#ship-list .ship-item');
      if (items.length === 1) {
        e.preventDefault();
        selectShipment(items[0].getAttribute('data-id'));
        var first = $('#editor [data-field="nombre"]');
        if (first) focusElement(first);
      }
    }
  }

  function isTextEntry(el) {
    if (!el || !el.tagName) return false;
    if (el.isContentEditable) return true;
    var tag = el.tagName;
    return tag === 'TEXTAREA' || tag === 'SELECT' ||
      (tag === 'INPUT' && ['radio', 'checkbox', 'button', 'submit', 'reset', 'file'].indexOf(String(el.type || '').toLowerCase()) === -1);
  }

  function isPlainTextInput(el) {
    if (!el || el.tagName !== 'INPUT') return false;
    return ['radio', 'checkbox', 'button', 'submit', 'reset', 'file'].indexOf(String(el.type || 'text').toLowerCase()) === -1;
  }

  function addShipmentFromShortcut() {
    var cur = current();
    if (cur) {
      var v = validate(cur);
      if (v.empty) { addShipment(); return; }
      if (!v.valid) {
        cur._showAll = true;
        syncEditorState(cur);
        refreshSidebarItem(cur.id);
        refreshStats();
        scrollSelectedIntoView();
        focusField(CORE.firstErrorField(v));
        showToast('Completa los campos marcados antes de agregar otro envío.', { type: 'warning', duration: 3000 });
        return;
      }
    }
    addShipment();
  }

  function onGlobalKeydown(e) {
    if (modalCtx || e.defaultPrevented || e.isComposing) return;
    var target = e.target;
    var tag = target && target.tagName ? target.tagName : '';
    var key = e.key;
    var mod = e.ctrlKey || e.metaKey;
    var editor = $('#editor');
    var inEditor = !!(editor && target && typeof editor.contains === 'function' && editor.contains(target));

    // Recorrer el selector de región con teclado no debe robar el foco a Comuna.
    if (target && target.id === 'f-region' &&
        (key === 'ArrowUp' || key === 'ArrowDown' || key === 'ArrowLeft' || key === 'ArrowRight' ||
         key === 'Home' || key === 'End' || key === 'PageUp' || key === 'PageDown')) {
      regionKeyAt = Date.now();
    }

    // Ctrl+Enter (o Cmd+Enter): agregar otro envío.
    if (mod && !e.altKey && key === 'Enter') {
      if (target && target.id === 'ship-search') return;
      e.preventDefault();
      addShipmentFromShortcut();
      return;
    }

    // Alt+↑ / Alt+↓: envío anterior / siguiente.
    if (e.altKey && !mod && (key === 'ArrowUp' || key === 'ArrowDown')) {
      e.preventDefault();
      selectRelative(key === 'ArrowDown' ? 1 : -1);
      return;
    }

    // "/" fuera de un campo: ir al buscador de la lista.
    if (key === '/' && !mod && !e.altKey && !isTextEntry(target)) {
      var wrap = $('#ship-search-wrap');
      var search = $('#ship-search');
      if (wrap && !wrap.hidden && search) {
        e.preventDefault();
        search.focus();
        search.select();
      }
      return;
    }

    // Enter en un campo de texto del editor: pasar al siguiente control.
    // (En selectores y radios se conserva el comportamiento nativo.)
    if (key === 'Enter' && !mod && !e.altKey && !e.shiftKey && inEditor && isPlainTextInput(target)) {
      e.preventDefault();
      focusNextFrom(target);
    }
  }

  function flushDraft() {
    if (!saveTimer) return;
    clearTimeout(saveTimer);
    saveTimer = null;
    setAutosave(writeNow() ? 'saved' : 'error');
  }

  function bindEvents() {
    $('#btn-add').addEventListener('click', addShipment);
    $('#btn-clear').addEventListener('click', openConfirmClear);
    $('#btn-export').addEventListener('click', handleExportClick);
    $('#ship-list').addEventListener('click', onShipListClick);
    $('#ship-list').addEventListener('keydown', onShipListKeydown);

    var search = $('#ship-search');
    if (search) {
      search.addEventListener('input', function () { setQuery(search.value); });
      search.addEventListener('keydown', onSearchKeydown);
    }

    var editor = $('#editor');
    editor.addEventListener('input', onEditorInput);
    editor.addEventListener('change', onEditorChange);
    editor.addEventListener('focusout', onEditorFocusOut);
    editor.addEventListener('click', onEditorClick);
    editor.addEventListener('keydown', onEditorKeydown);
    editor.addEventListener('pointerdown', onEditorPointerDown);

    document.addEventListener('pointerdown', function (e) {
      if (addr.open) {
        var insideAddr = e.target && e.target.closest ? e.target.closest('[data-wrap="calle"]') : null;
        if (!insideAddr) closeAddressSuggest();
      }
      if (emailBox.open) {
        var insideEmail = e.target && e.target.closest ? e.target.closest('[data-wrap="correo"]') : null;
        if (!insideEmail) closeEmailSuggest();
      }
    }, true);

    document.addEventListener('keydown', onGlobalKeydown);
    window.addEventListener('pagehide', flushDraft);
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') flushDraft();
    });
  }

  function init() {
    var restored = loadState();
    recentAddrs = loadRecentAddresses();
    recentEmails = loadRecentEmails();
    var subtitle = $('#app-subtitle');
    if (subtitle) {
      subtitle.textContent = 'Prepago · Plantilla Bluexpress v' + DATA.version + ' · Entrega a domicilio';
    }
    bindEvents();
    renderAll({ animate: false });
    setAutosave('idle');

    if (restored) {
      var dataCount = 0;
      state.shipments.forEach(function (s) { if (!validate(s).empty) dataCount++; });
      if (dataCount > 0) {
        setTimeout(function () {
          showToast('Borrador restaurado: ' + dataCount + (dataCount === 1 ? ' envío guardado' : ' envíos guardados') + ' en este navegador.', { type: 'info', duration: 3600 });
        }, 400);
      }
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
