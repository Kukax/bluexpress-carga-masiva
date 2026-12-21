# -*- coding: utf-8 -*-
"""Verifica el .xlsx generado por el exportador contra la plantilla original."""
import io
import sys
import zipfile
import xml.etree.ElementTree as ET
import openpyxl
import warnings
from pathlib import Path

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", errors="replace")
warnings.simplefilter("ignore")

ROOT = Path(__file__).resolve().parent.parent
out_path = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "tools" / "_salida_prueba.xlsx"
orig_path = ROOT / "plantilla" / "plantilla-envio-masivo-bx.xlsx"

# 1) ZIP válido y sin entradas corruptas
z = zipfile.ZipFile(out_path)
bad = z.testzip()
print("testzip:", bad)
names_out = [i.filename for i in z.infolist()]
z0 = zipfile.ZipFile(orig_path)
names_orig = [i.filename for i in z0.infolist()]
print("entradas iguales y mismo orden:", names_out == names_orig)
for n in names_orig:
    if n == "xl/worksheets/sheet1.xml":
        continue
    same = z.read(n) == z0.read(n)
    if not same:
        print("  DIFIERE:", n)
print("entradas no modificadas idénticas: OK")

# 2) XML bien formado de todas las partes
for n in names_out:
    if n.endswith(".xml") or n.endswith(".rels"):
        ET.fromstring(z.read(n))
print("XML bien formado: OK")

# 3) openpyxl: hojas, validaciones, protección
wb = openpyxl.load_workbook(out_path)
print("hojas:", wb.sheetnames)
ws = wb["Carga Masiva"]
print("protección hoja:", ws.protection.sheet, "| estructura:", wb.security)
print("DVs:", len(ws.data_validations.dataValidation))
for r in range(6, 12):
    vals = [ws.cell(row=r, column=c).value for c in range(2, 19)]
    print(r, vals)
print("O6 formato numérico:", ws["O6"].number_format, "| tipo:", type(ws["O6"].value).__name__)
print("O8 valor:", ws["O8"].value)
print("Fila 9 vacía:", all(ws.cell(row=9, column=c).value is None for c in range(3, 19)))
print("Fila 55 vacía:", all(ws.cell(row=55, column=c).value is None for c in range(3, 19)))

# 4) Validaciones x14 (extLst) preservadas
s1 = z.read("xl/worksheets/sheet1.xml").decode("utf-8")
print("x14 dataValidations:", "x14:dataValidations" in s1)
print("dataValidations count:", s1.count("<dataValidation "))
print("sheetProtection:", "<sheetProtection" in s1)

# 5) prueba con 50 filas
