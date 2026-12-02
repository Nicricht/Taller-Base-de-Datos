# EP3 — EduBio360 con MongoDB

## Propósito
Comparar el catálogo relacional de EP1 (Oracle, 19 tablas) con una representación documental que agrupa los datos requeridos para comparar carreras. No se sustituye Oracle ni se modifica la aplicación principal. La fuente es el Excel del repositorio (2021), no un registro actual de aranceles.

## Evaluación: MongoDB for VS Code (método de clase)

Conectar la extensión MongoDB for VS Code al propio Atlas con la cadena de conexión, sin guardar credenciales en Git. Autorizar únicamente la IP necesaria. Seleccionar la conexión y comprobar la base edubio360. Si ya están cargados los datos, no reimportar.

Abrir cada archivo .mongodb.js y presionar Run Playground (triángulo superior derecho). Ejecutar en este orden y capturar código y resultado juntos, sin ejecutar todos los pasos CRUD a la vez.

| Captura | Archivo | Qué debe verse |
|---|---|---|
| 01 | Panel MongoDB de VS Code | Conexión activa, base edubio360 y cuatro colecciones |
| 02 | 00_colecciones.mongodb.js | Código y lista de colecciones |
| 03 | 01_create.mongodb.js | acknowledged: true, insertedId |
| 04 | 02_read.mongodb.js | Documento temporal recién creado |
| 05 | 03_update.mongodb.js | matchedCount: 1, modifiedCount: 1 |
| 06 | 02_read.mongodb.js (repetir) | Nombre actualizado |
| 07 | 04_delete.mongodb.js | deletedCount: 1 |
| 08 | 02_read.mongodb.js (repetir) | Resultado vacío |
| 09 | 05_relaciones.mongodb.js | $match, $lookup, $project y ofertas relacionadas |
| 10 | 06_consultas.mongodb.js | Filtro por comuna/arancel y resultados |
| 11 | Atlas Data Explorer | Colecciones, conteos reales y ejemplo de oferta con planes anidados |

El CRUD usa una institución temporal con ID fijo y marca es_prueba. Si CREATE indica clave duplicada, consultar primero el ID y verificar la marca de prueba antes de continuar. No reimportar mientras exista ese documento. Los identificadores del dataset son cadenas de texto, no ObjectId. Los datos de prueba son ficticios; la fuente histórica corresponde a 2021. Los resultados indicados son criterios esperados, no evidencias ejecutadas.

Python permanece como herramienta auxiliar para importar y probar el modelo; no se necesita un entorno virtual para los Playgrounds. Se conserva relaciones.mongodb.js; 05_relaciones.mongodb.js es el Playground recomendado para la evaluación.

## Ejecución local (alternativa técnica)
Instalar Python, MongoDB Community y Compass; alternativamente, si ya se dispone de Docker, ejecutar desde la raíz:
```powershell
docker compose -f nosql/compose.yaml up -d
python -m pip install -r nosql/requirements.txt
python nosql/ep3.py importar --source "11_MATRICULAS_ED_SUPERIOR_BIOBIO_2021 (1).xlsx"
python nosql/ep3.py crud
python -m unittest discover -s nosql -p "test_*.py"
```
Compass: conectar a mongodb://127.0.0.1:27017 y abrir edubio360_ep3. Sin Docker, iniciar el servicio MongoDB local y omitir el primer comando. También se admite CSV UTF-8 de EP1 en el mismo orden de las 28 columnas.
El script valida cabeceras ancla y datos antes de cargar, no elimina colecciones y exige base exclusiva con prefijo edubio360_ep3. Si la fuente cambia, crear otra base de pruebas; no mezclar versiones. No exponer el puerto públicamente ni usar la configuración local en producción.

## Evidencia
Guardar las salidas reales de importación y CRUD y las capturas de Compass; no anticipar resultados. Los conteos esperados de EP1 son 30 instituciones, 830 carreras, 1544 ofertas, 1634 planes y 106555 matrículas; comparar con los resultados reales y explicar discrepancias. El CRUD usa copia temporal marcada como prueba y elimina solamente esa copia. No modifica aranceles históricos originales.

## Archivos
- ep3.py: modelo, validación, importación, verificación y CRUD.
- test_model.py: pruebas de agrupación, referencias, duplicados, costo y cabecera.
- modelo.md: diseño y justificación.
- pauta.md: informe, presentación y criterios de aceptación.
- .github/workflows/ep3-nosql.yml: ejecución de pruebas y base real en CI.

Estado inicial: implementación preparada, ejecución y evidencias pendientes de resultados verificables.
