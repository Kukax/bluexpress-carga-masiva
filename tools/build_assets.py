# -*- coding: utf-8 -*-
"""
Genera los archivos de datos que usa la interfaz web de Carga Masiva Bluexpress
a partir de la plantilla oficial:

    plantilla/plantilla-envio-masivo-bx.xlsx

Salidas:
    assets/js/data.js          -> regiones, comunas y catálogos (extraídos de la hoja BBDD)
    assets/js/template-data.js -> plantilla incrustada (zip + hoja "Carga Masiva") para exportar

Uso:
    python tools/build_assets.py [ruta_a_la_plantilla.xlsx]

Si Bluexpress publica una nueva versión de la plantilla, reemplaza el archivo en
plantilla/ y vuelve a ejecutar este script.
"""
import base64
import io
import json
import os
import re
import sys
import zipfile
import xml.etree.ElementTree as ET

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEFAULT_TEMPLATE = os.path.join(ROOT, "plantilla", "plantilla-envio-masivo-bx.xlsx")
NS = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
SHEET_PATH = "xl/worksheets/sheet1.xml"   # hoja "Carga Masiva"
FIRST_ROW = 6
LAST_ROW = 55

# Orden geográfico (norte -> sur) para el selector de regiones.
GEO_ORDER = ["CL_AP", "CL_TA", "CL_AN", "CL_AT", "CL_CO", "CL_VS", "CL_RM",
             "CL_LI", "CL_ML", "CL_NB", "CL_BI", "CL_AR", "CL_LR", "CL_LL",
             "CL_AI", "CL_MA"]

# Etiquetas cortas solo para mostrar en la interfaz (el valor exportado es el
# nombre oficial que exige la plantilla).
SHORT_NAMES = {
    "CL_AP": "Arica y Parinacota",
    "CL_TA": "Tarapacá",
    "CL_AN": "Antofagasta",
    "CL_AT": "Atacama",
    "CL_CO": "Coquimbo",
    "CL_VS": "Valparaíso",
    "CL_RM": "Región Metropolitana",
    "CL_LI": "O'Higgins",
    "CL_ML": "Maule",
    "CL_NB": "Ñuble",
    "CL_BI": "Biobío",
    "CL_AR": "Araucanía",
    "CL_LR": "Los Ríos",
    "CL_LL": "Los Lagos",
    "CL_AI": "Aysén",
    "CL_MA": "Magallanes",
}


def read_shared_strings(z):
    root = ET.fromstring(z.read("xl/sharedStrings.xml"))
    out = []
    for si in root.findall(NS + "si"):
        out.append("".join(t.text or "" for t in si.iter(NS + "t")))
    return out


def read_sheet_cells(z, sheet_path, shared):
    root = ET.fromstring(z.read(sheet_path))
    cells = {}
    for c in root.iter(NS + "c"):
        v = c.find(NS + "v")
        if v is None:
            continue
        val = v.text
        if c.attrib.get("t") == "s":
            val = shared[int(val)]
        cells[c.attrib["r"]] = val
    return cells


def extract_regions(z):
    shared = read_shared_strings(z)
    wb = ET.fromstring(z.read("xl/workbook.xml"))
    defined = {dn.attrib["name"]: (dn.text or "") for dn in wb.find(NS + "definedNames")}
    cells = read_sheet_cells(z, "xl/worksheets/sheet3.xml", shared)  # hoja BBDD

    regions = []
    for r in range(3, 19):
        name = cells.get("H%d" % r)
        code = cells.get("I%d" % r)
        if not name or not code:
            continue
        comunas = []
        m = re.match(r"BBDD!\$([A-Z]+)\$(\d+):\$([A-Z]+)\$(\d+)", defined.get(code, ""))
        if m:
            col, r1, r2 = m.group(1), int(m.group(2)), int(m.group(4))
            for rr in range(r1, r2 + 1):
                v = cells.get("%s%d" % (col, rr))
                if v and v.strip():
                    comunas.append(v.strip())
        elif code == "CL_RM":
            # CL_RM apunta a la tabla comunas_1[[#All],[Column1]] (columna K)
            for rr in range(4, 56):
                v = cells.get("K%d" % rr)
                if v and v.strip():
                    comunas.append(v.strip())
        # mantener el orden original de la plantilla, sin duplicados
        seen = set()
        comunas = [c for c in comunas if not (c in seen or seen.add(c))]
        regions.append({
            "code": code,
            "name": name.strip(),
            "short": SHORT_NAMES.get(code, name.strip()),
            "comunas": comunas,
        })

    by_code = {reg["code"]: reg for reg in regions}
    missing = [c for c in GEO_ORDER if c not in by_code]
    if missing:
        raise SystemExit("Faltan regiones en la plantilla: %s" % missing)
    ordered = [by_code[c] for c in GEO_ORDER]
    # incluir cualquier región extra que no esté en GEO_ORDER (por robustez)
    ordered += [reg for reg in regions if reg["code"] not in GEO_ORDER]
    return ordered, cells


def build(template_path):
    if not os.path.isfile(template_path):
        raise SystemExit("No se encontró la plantilla: %s" % template_path)

    with open(template_path, "rb") as f:
        zip_bytes = f.read()

    z = zipfile.ZipFile(io.BytesIO(zip_bytes))
    regions, cells = extract_regions(z)

    total_comunas = sum(len(r["comunas"]) for r in regions)
    print("Regiones: %d | Comunas: %d" % (len(regions), total_comunas))
    for r in regions:
        print("  %-6s %-55s %3d comunas" % (r["code"], r["name"], len(r["comunas"])))

    shared = read_shared_strings(z)
    hoja_carga = read_sheet_cells(z, SHEET_PATH, shared)   # hoja "Carga Masiva"
    version = hoja_carga.get("D3") or "1.03"                # celda D3 de "Carga Masiva" = versión de la plantilla
    # Columna "Garantía" de BBDD: D3="Sí", D4="No" -> en la interfaz se muestra "No" primero
    garantias = [g for g in [cells.get("D4"), cells.get("D3")] if g]
    tamanos_cell = [cells.get("F%d" % r) for r in range(3, 7)]
    tamanos_cell = [t for t in tamanos_cell if t]
    orden_tam = ["XS", "S", "M", "L"]
    tamanos = [t for t in orden_tam if t in tamanos_cell]
    tipo_entrega = cells.get("B3") or "Domicilio"

    data = {
        "version": version,
        "maxEnvios": LAST_ROW - FIRST_ROW + 1,
        "tipoEntrega": tipo_entrega,
        "garantias": garantias or ["No", "Sí"],
        "tamanos": [
            {"value": "XS", "rango": "Hasta 500 g"},
            {"value": "S", "rango": "500 g – 3 kg"},
            {"value": "M", "rango": "3 – 6 kg"},
            {"value": "L", "rango": "6 – 16 kg"},
        ],
        "regiones": regions,
    }

    out_data = os.path.join(ROOT, "assets", "js", "data.js")
    with open(out_data, "w", encoding="utf-8", newline="\n") as f:
        f.write("/* Generado automáticamente por tools/build_assets.py a partir de la plantilla oficial. */\n")
        f.write("/* No editar a mano: si cambia la plantilla, vuelve a ejecutar el script. */\n")
        f.write("(function (root) {\n")
        f.write("  root.BX_DATA = ")
        f.write(json.dumps(data, ensure_ascii=False, indent=2))
        f.write(";\n")
        f.write("})(typeof globalThis !== 'undefined' ? globalThis : this);\n")
    print("OK ->", out_data)

    sheet_xml_bytes = z.read(SHEET_PATH)
    template_data = {
        "sourceFile": os.path.basename(template_path),
        "version": version,
        "sheetPath": SHEET_PATH,
        "firstDataRow": FIRST_ROW,
        "lastDataRow": LAST_ROW,
        "zipBase64": base64.b64encode(zip_bytes).decode("ascii"),
        "sheetXmlBase64": base64.b64encode(sheet_xml_bytes).decode("ascii"),
    }
    out_tpl = os.path.join(ROOT, "assets", "js", "template-data.js")
    with open(out_tpl, "w", encoding="utf-8", newline="\n") as f:
        f.write("/* Generado automáticamente por tools/build_assets.py: plantilla oficial incrustada. */\n")
        f.write("(function (root) {\n")
        f.write("  root.BX_TEMPLATE_DATA = ")
        f.write(json.dumps(template_data, ensure_ascii=False, indent=2))
        f.write(";\n")
        f.write("})(typeof globalThis !== 'undefined' ? globalThis : this);\n")
    print("OK ->", out_tpl, "(zip %d bytes, hoja %d bytes)" % (len(zip_bytes), len(sheet_xml_bytes)))

    # Logotipo de la plantilla (xl/media/image1.png) para la cabecera de la interfaz
    try:
        logo = z.read("xl/media/image1.png")
        out_logo = os.path.join(ROOT, "assets", "img", "bluexpress.png")
        os.makedirs(os.path.dirname(out_logo), exist_ok=True)
        with open(out_logo, "wb") as f:
            f.write(logo)
        print("OK ->", out_logo)
    except KeyError:
        pass


if __name__ == "__main__":
    sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", errors="replace")
    tpl = sys.argv[1] if len(sys.argv) > 1 else DEFAULT_TEMPLATE
    build(tpl)
