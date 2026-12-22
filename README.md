# Carga Masiva Bluexpress — interfaz de llenado

Repositorio: <https://github.com/Kukax/bluexpress-carga-masiva>

Aplicación web local (sin instalación ni servidor) para llenar la planilla oficial de
**Carga Masiva** de Bluexpress de forma guiada: hasta **50 envíos** con entrega a domicilio,
selector de **región → comuna** dependiente, validación en línea y exportación del `.xlsx`
listo para subir a Bluexpress.

## Cómo usarla

1. Haz doble clic en **`Abrir-Carga-Masiva.bat`** (o abre `index.html` con Chrome o Edge).
2. Completa los datos de cada envío en el formulario. El botón **Agregar envío** crea un nuevo
   envío en la lista de la izquierda (máximo 50).
3. Cuando el envío quede **Listo para exportar**, pulsa **Exportar planilla**.
   - Si hay envíos incompletos podrás revisarlos o exportar solo los que están listos.
   - Se descargará un archivo `plantilla-envio-masivo-bx_AAAA-MM-DD_HHMM.xlsx`.
4. Sube ese archivo en **Bluexpress → Carga Masiva**.

> El borrador se guarda automáticamente en este navegador (almacenamiento local). La aplicación
> funciona sin Internet: lo único que se consulta en línea son las **sugerencias de dirección**
> mientras escribes la calle (ver más abajo). El resto de los datos —nombre, teléfono, correo,
> valores, etc.— nunca sale de tu computador. Los correos escritos antes y las últimas direcciones
> que elijas de las sugerencias también se recuerdan solo en este navegador para reutilizarlos
> (el autocompletado de correo funciona sin conexión).

## Obtener una copia (primera vez)

Para usar la actualización automática con `.bat`, necesitas una copia clonada del repositorio:

```powershell
git clone https://github.com/Kukax/bluexpress-carga-masiva.git
```

Luego entra a la carpeta y usa `Abrir-Carga-Masiva.bat`. Si el repositorio es privado, Git te
pedirá iniciar sesión con una cuenta que tenga acceso (o usa `gh repo clone Kukax/bluexpress-carga-masiva`
si tienes GitHub CLI).

También puedes descargar el ZIP desde GitHub (**Code → Download ZIP**) y descomprimirlo; en ese
caso la interfaz funciona igual, pero para actualizar tendrás que descargar el ZIP nuevamente
(o clonar el repositorio para poder usar el `.bat` de actualización).

## Cómo actualizar cuando hay cambios

1. Haz doble clic en **`Actualizar-Carga-Masiva.bat`**.
2. El script descarga la última versión desde GitHub (`git pull --ff-only`) y, si todo sale bien,
   abre la interfaz automáticamente.
3. Tus datos no se pierden: el borrador queda guardado en el navegador, no en la carpeta.

Detalles:

- Requiere **Git** instalado (`https://git-scm.com/download/win`) y que la carpeta sea un clon
  del repositorio (debe existir la carpeta oculta `.git`). Si no lo es, el script muestra las
  instrucciones para clonarlo.
- Solo actualiza si no hay cambios locales que entren en conflicto. Si editaste archivos de la
  aplicación, guarda o revierte tus cambios antes de actualizar.
- También puedes actualizar a mano desde la carpeta del proyecto:

  ```powershell
  git pull --ff-only
  ```

## Qué hace la interfaz

- **Resumen superior**: envíos listos, por completar, valor declarado total y capacidad usada (x/50).
- **Preferencias recordadas**: los envíos nuevos heredan el último **tamaño** y **garantía** que
  elegiste (no así nombre, contacto ni dirección). Se guardan junto con el borrador.
- **Destinatario**: nombre, apellido, teléfono (se normaliza solo: `912345678` → `56912345678`,
  acepta `56999999999`, `99999999`, `+56 9 ...`, `0056 9 ...`) y correo con **autocompletado de
  correos escritos antes** (ver más abajo).
- **Dirección de entrega**:
  - Tipo de entrega fijo en **Domicilio** (único valor de la plantilla).
  - **Región** (16 regiones oficiales ordenadas de norte a sur) y **Comuna** filtrada según la
    región (342 comunas, con los nombres exactos de la hoja `BBDD`, incluidas variantes como
    `O’higgins` en Aysén). Si cambias la región, la comuna se limpia y se vuelve a elegir.
    Al elegir la región, el cursor pasa solo a **Comuna**.
  - **Calle** con **sugerencias de dirección en línea**: al escribir 3 o más caracteres aparecen
    sugerencias de calles (con su comuna y región) a las que puedes llegar con `↑`/`↓` y elegir con
    `Enter`, clic o toque. Al elegir una, se completan automáticamente **Región**, **Comuna**,
    **Calle** y **N° Domicilio** con los nombres oficiales de la plantilla (el número no se
    inventa: si la sugerencia no lo trae, el foco pasa a **N° Domicilio** para que lo escribas).
    Si no hay conexión o el servicio falla, se muestra un aviso y puedes seguir llenando los campos
    a mano como siempre.
  - **N° Domicilio**, **Dpto / Oficina** y **Referencia** (los dos últimos opcionales).
- **Contenido**: descripción, valor en pesos con separador de miles (se puede editar un dígito
  del medio sin que el cursor salte), garantía (No / Sí), N° de boleta o factura (opcional; se
  avisa si eliges garantía y no indicas boleta) y tamaño XS / S / M / L con sus rangos de peso.
  Si eliges garantía **No** con un valor sobre **$85.000**, se muestra un aviso de cobertura
  (informativo: no bloquea la exportación).
- **Validación**: los errores aparecen al salir del campo o al intentar exportar, con foco en el
  primer campo pendiente. La lista lateral muestra el estado de cada envío (listo / incompleto / vacío).
- **Aviso de posible duplicado**: si dos envíos comparten teléfono (normalizado) o correo, la lista
  marca ambos envíos y el editor avisa indicando con qué envío coincide (se actualiza al editar).
  Al exportar se muestra una advertencia con los pares detectados; puedes volver a revisar o
  exportar de todos modos. Útil al usar **Duplicar**, que copia todos los datos del envío.
- **Lista lateral con búsqueda**: con 2 o más envíos aparece un buscador por nombre, comuna,
  región, calle, N° Domicilio, Dpto, referencia, tamaño, garantía, teléfono, correo, descripción,
  boleta o valor (sin distinguir mayúsculas ni tildes). El contador muestra los resultados
  filtrados y tanto la lista como el contador se actualizan al editar aunque haya un filtro activo.
- **Acciones**: duplicar envío, eliminar con **Deshacer**, navegación anterior/siguiente, y
  **Limpiar** para borrar el borrador completo (también se puede **Deshacer** durante unos segundos).
- **En pantallas estrechas (móvil/tablet)**: al tocar un envío de la lista la vista y el foco pasan
  al formulario, y el pie del editor con **Anterior / Siguiente** y **Agregar otro envío** queda
  fijo abajo mientras completas los datos.
- **Al terminar de exportar**: el modal de éxito permite **Descargar de nuevo**, **Entendido**
  (mantiene el borrador) o **Empezar nueva carga** (limpia el borrador para comenzar otro lote,
  con opción de **Deshacer**).

### Autocompletado de correo (solo en este navegador)

- Mientras escribes en **Correo electrónico** (desde 1 carácter) se sugieren correos escritos antes
  en este navegador: los del borrador actual y un historial local de hasta 12 correos válidos, en
  orden de uso reciente. La coincidencia no distingue mayúsculas y busca al inicio o dentro del
  correo; se muestran hasta 6 sugerencias (primero las que empiezan con lo escrito).
- El historial se guarda en una clave aparte del borrador (`bx_carga_masiva_correos_recientes_v1`)
  al salir del campo o elegir una sugerencia, y **no se borra** al usar **Limpiar** (se puede borrar
  limpiando los datos del sitio en el navegador). No se envía ningún dato por Internet.
- Se puede elegir con `↑`/`↓` + `Enter`, clic o toque, o cerrar con `Esc`/`Tab`. Con la lista
  cerrada, `Enter` sigue pasando al siguiente campo y si lo escrito ya coincide exacto con un
  correo no se muestra la lista. Si prefieres otro correo, simplemente escríbelo a mano.

### Sugerencias de dirección (en línea y recientes sin conexión)

- Se consultan a **ArcGIS World Geocoding** de Esri (`geocode.arcgis.com`) mientras escribes en
  **Calle**, después de una pausa breve (~350 ms) y desde 3 caracteres. La consulta se limita a
  Chile y sesga los resultados hacia la región ya elegida (o hacia Santiago si aún no eliges una).
- **Qué se envía**: solo el texto escrito en **Calle** (y la región/coordenada aproximada de
  sesgo). Al elegir una sugerencia se envía además su identificador para obtener el detalle de
  comuna/región si hace falta. Las peticiones no llevan cookies ni otros datos del formulario.
- **Direcciones recientes sin conexión**: las últimas direcciones elegidas desde las sugerencias
  (hasta 8) se guardan solo en este navegador, en una clave aparte del borrador. Si no hay
  conexión, el servicio falla o no devuelve coincidencias para lo escrito, se ofrecen con la
  etiqueta **Reciente** las que coincidan; al elegirlas se completan Región, Comuna, Calle y
  N° Domicilio sin consultar Internet. No se mezclan con los resultados en línea normales y se
  pueden borrar limpiando los datos del sitio en el navegador.
- Si el servicio no responde (sin Internet, error o tiempo de espera agotado), la lista muestra
  un aviso y la aplicación sigue funcionando igual: Región, Comuna, Calle y N° Domicilio se
  pueden completar y corregir manualmente (o reutilizar desde las direcciones recientes), y la
  exportación funciona sin conexión.
- Los resultados sugeridos son referenciales; revisa que calle y número correspondan a la
  dirección real antes de exportar.
- La lista se puede usar con teclado (`↑`/`↓`, `Enter`, `Esc`, `Tab`), mouse o pantalla táctil.
  Para evitar consultas innecesarias, las respuestas en línea se reutilizan durante unos minutos
  en memoria.

### Atajos de teclado

| Atajo | Dónde | Acción |
|---|---|---|
| `Enter` | Campo de texto del formulario | Pasa al siguiente campo (en selectores y radios se mantiene el comportamiento normal) |
| `Enter` | Correo con sugerencias abiertas | Elige el correo activo y cierra la lista |
| `↑` / `↓` | Correo con sugerencias | Recorre los correos anteriores (con la lista cerrada y texto escrito, `↓` la abre) |
| `Esc` | Correo con sugerencias | Cierra la lista sin cambiar lo escrito |
| `Enter` | Calle con sugerencias abiertas | Elige la sugerencia activa y completa región/comuna; con la lista cerrada, pasa al siguiente campo |
| `↑` / `↓` | Calle con sugerencias | Recorre las sugerencias (con la lista cerrada y 3+ caracteres, `↓` la abre) |
| `Esc` | Calle con sugerencias | Cierra la lista sin borrar lo escrito |
| `Ctrl+Enter` | En cualquier parte del formulario | Agrega otro envío. Si el actual está vacío lo enfoca; si está incompleto, marca los errores y lleva al primero |
| `Alt+↑` / `Alt+↓` | En cualquier parte | Envío anterior / siguiente (si hay búsqueda activa, recorre solo los resultados visibles) |
| `/` | Fuera de un campo de texto | Va al buscador de la lista lateral |
| `↑` / `↓` | Lista lateral o buscador | Recorre y selecciona los envíos visibles |
| `Inicio` / `Fin` | Lista lateral | Va al primer / último envío visible |
| `Esc` | Buscador | Limpia la búsqueda (si ya está vacío, sale del buscador) |
| `Esc` | Ventanas modales | Cierra el modal |

Los atajos principales también aparecen como ayuda en el pie del formulario (en pantallas anchas).

## La planilla exportada

El archivo generado es la **misma plantilla oficial** (`Carga Masiva`, fila de encabezado 5,
filas 6 a 55), rellenando únicamente las celdas de datos C a R:

| Columna | Campo | Detalle |
|---|---|---|
| C | Nombre | texto |
| D | Apellido | texto |
| E | Teléfono | texto normalizado (`56` + 9 dígitos, o 8 dígitos) |
| F | Correo | texto |
| G | Tipo de entrega | siempre `Domicilio` |
| H | Región | nombre oficial de la hoja `BBDD` |
| I | Comuna | nombre oficial de la hoja `BBDD` |
| J | Calle | texto |
| K | N° Domicilio | texto (admite `S/N`, etc.) |
| L | Dpto / Oficina | texto |
| M | Referencia | texto |
| N | Descripción | texto |
| O | Valor | número entero (formato `#,##0`) |
| P | Garantía | `Sí` / `No` |
| Q | N° Boleta / Factura | texto |
| R | Tamaño | `XS`, `S`, `M` o `L` |

Se conservan la estructura, estilos, protección de la hoja y del libro, las validaciones de
datos (incluidas las `x14`), la hoja oculta `BBDD` y la hoja de instrucciones; el resto de las
partes del archivo se copian sin cambios. Las filas no usadas quedan vacías y la columna B
(numeración 1–50) no se toca.

## Estructura del proyecto

```
index.html                      Interfaz
Abrir-Carga-Masiva.bat          Abre la interfaz en el navegador
Actualizar-Carga-Masiva.bat     Descarga cambios desde GitHub (git pull) y abre la interfaz
README.md                       Este documento
assets/css/styles.css           Estilos
assets/img/bluexpress.png       Logo
assets/js/zip.js                Lector/escritor ZIP (sin dependencias)
assets/js/xlsx-export.js        Rellena la plantilla y arma el .xlsx
assets/js/core.js               Reglas de validación, normalización, duplicados y cruce de direcciones
assets/js/app.js                Interfaz, estado, borrador, eventos y sugerencias de dirección
assets/js/data.js               Regiones/comunas/catálogos (generado)
assets/js/template-data.js      Plantilla incrustada en base64 (generado)
plantilla/plantilla-envio-masivo-bx.xlsx   Copia de la plantilla original
tools/build_assets.py           Regenera data.js y template-data.js desde la plantilla
tools/test_core.mjs             Pruebas de validaciones y de direcciones (node tools/test_core.mjs)
tools/test_export.mjs           Pruebas de exportación (node tools/test_export.mjs)
tools/verify_export.py          Verificación del .xlsx generado (requiere openpyxl)
tools/test_ui.mjs               Prueba de interfaz en Chrome (requiere playwright-core)
tools/test_ui_qol.mjs           Prueba de atajos, búsqueda, duplicados y preferencias
tools/test_ui_qol_fixes.mjs     Prueba de duplicados globales, búsqueda, cobertura, móvil y recientes
tools/test_ui_autocomplete.mjs  Prueba de sugerencias de dirección con respuestas simuladas
tools/test_ui_email_autocomplete.mjs  Prueba de autocompletado de correo (historial, teclado, táctil)
```

## Pruebas

Desde la raíz del proyecto:

```powershell
node tools/test_core.mjs
node tools/test_export.mjs
python tools/verify_export.py tools/_salida_prueba.xlsx
```

Las pruebas de interfaz usan Chrome headless y `playwright-core` (las de autocompletado y arreglos
QOL simulan las respuestas de ArcGIS, por lo que no necesitan Internet):

```powershell
npm install --no-save playwright-core
node tools/test_ui.mjs
node tools/test_ui_qol.mjs
node tools/test_ui_qol_fixes.mjs
node tools/test_ui_autocomplete.mjs
node tools/test_ui_email_autocomplete.mjs
```

Variables opcionales: `CHROME_PATH` (ruta a `chrome.exe` si no está en la ubicación habitual) y
`BX_OUT` (carpeta para capturas y descargas de `test_ui.mjs`). `verify_export.py` requiere Python 3
con `openpyxl`.

## Si Bluexpress actualiza la plantilla

1. Reemplaza `plantilla/plantilla-envio-masivo-bx.xlsx` por la nueva versión.
2. Ejecuta `python tools/build_assets.py` (requiere Python 3 y `openpyxl`).
3. (Opcional) Verifica con las pruebas de la sección anterior.

## Publicar cambios en GitHub (mantenedor)

```powershell
git add -A
git commit -m "Descripcion del cambio"
git push
```

Quienes tengan el repositorio clonado solo necesitan ejecutar `Actualizar-Carga-Masiva.bat`
para recibir los cambios.

## Navegadores

Probado en Chrome/Edge de escritorio (también funciona en tablet y móvil). La exportación usa
`CompressionStream` del navegador con respaldo sin compresión, por lo que no necesita conexión
a Internet ni librerías externas. Solo las sugerencias de dirección requieren conexión.
