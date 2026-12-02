# Anexo de código fuente EP3 — EduBio360

Copia íntegra de los archivos versionados al momento de preparar la entrega. El Excel original se mantiene en la raíz del repositorio. El archivo `.env` y las credenciales nunca se incluyen. Los scripts personales de CloudShell (`iniciar.sh`, `conexion.py`, `verificar.py` y la variante de importación incremental) no se han inspeccionado íntegramente; no se presentan aquí como versiones exactas.

## nosql/ep3.py

Blob SHA: `b6decb8e1887857db8704b3ebea27195da2fe0ee`

````python
"""EduBio360 EP3: importación y demostración reproducible en MongoDB."""
import argparse
import csv
import hashlib
import json
import os
from decimal import Decimal
from pathlib import Path

from openpyxl import load_workbook
from pymongo import MongoClient, ReplaceOne

FIELDS = """id_fuente genero edad rango_edad anio_ingreso semestre_ingreso tipo_institucion nombre_institucion acreditacion_institucional periodo_acreditacion anios_acreditacion nombre_carrera requisito_ingreso via_ingreso modalidad jornada tipo_plan_carrera nivel_estudio_carrera nivel_carrera area_conocimiento duracion_plan duracion_titulacion duracion_total valor_matricula valor_arancel region_sede provincia_sede comuna_sede""".split()
COLLECTIONS = {
    "instituciones": ["nombre", "tipo", "acreditacion"],
    "carreras": ["nombre", "nivel", "area", "nivel_estudio"],
    "ofertas_academicas": ["institucion_id", "carrera_id", "institucion", "carrera", "ubicacion", "modalidad", "jornada", "planes"],
    "matriculas_historicas": ["oferta_id", "plan_id", "id_fuente", "ingreso"],
}

def clean(v):
    return None if v is None or str(v).strip() == "" else str(v).strip()

def integer(v):
    if clean(v) is None:
        return None
    d = Decimal(str(v).strip())
    if not d.is_finite() or d != d.to_integral_value() or d < 0:
        raise ValueError(f"Valor entero no negativo inválido: {v}")
    return int(d)

def key(*parts):
    return hashlib.sha256(json.dumps(parts, ensure_ascii=False, sort_keys=True).encode()).hexdigest()

def source_rows(path):
    if path.suffix.lower() == ".xlsx":
        book = load_workbook(path, read_only=True, data_only=True)
        try:
            rows = book["BASE DE DATOS"].iter_rows(values_only=True)
            yield from read_rows(rows)
        finally:
            book.close()
    else:
        with path.open(encoding="utf-8-sig", newline="") as f:
            sample = f.read(8192)
            f.seek(0)
            yield from read_rows(csv.reader(f, dialect=csv.Sniffer().sniff(sample, delimiters=",;\t")))

def read_rows(rows):
    import unicodedata
    def norm(v):
        s = unicodedata.normalize("NFKD", str(v or "").lower())
        return "".join(c for c in s if c.isalnum() and not unicodedata.combining(c))
    header = next(rows)
    if len(header) != len(FIELDS):
        raise ValueError(f"Se esperaban 28 columnas, se encontraron {len(header)}")
    # Los campos se leen en el orden de STAGING_MATRICULA de EP1.
    # Comprobar anclas para evitar interpretar una hoja equivocada.
    anchors = {0: ("id", "idfuente"), 1: ("genero", "sexo"), 2: ("edad",), 11: ("nombrecarrera",), 24: ("valorarancel", "valorarancelanual"), 27: ("comunasede",)}
    for i, allowed in anchors.items():
        if not any(norm(header[i]).startswith(a) for a in allowed):
            raise ValueError(f"Cabecera inesperada en columna {i+1}: {header[i]!r}. Revisar orden de la fuente.")
    for i, row in enumerate(rows, 2):
        if not any(v is not None and str(v).strip() for v in row):
            continue
        if len(row) != len(FIELDS):
            raise ValueError(f"Fila {i}: número de columnas incorrecto")
        yield dict(zip(FIELDS, row))

def model(rows):
    institutions, careers, offers, enrollments = {}, {}, {}, {}
    def add_unique(store, doc):
        previous = store.setdefault(doc["_id"], doc)
        if previous != doc:
            raise ValueError(f"Datos contradictorios para {doc['_id']}")
    for raw in rows:
        r = {k: clean(v) for k,v in raw.items()}
        required = ["id_fuente","nombre_institucion","tipo_institucion","nombre_carrera","nivel_carrera","nivel_estudio_carrera","area_conocimiento","region_sede","provincia_sede","comuna_sede","modalidad","jornada","tipo_plan_carrera"]
        if any(r.get(k) is None for k in required):
            raise ValueError(f"Registro {r.get('id_fuente')}: falta un campo obligatorio")
        iid = key(r["nombre_institucion"])
        cid = key(r["nombre_carrera"], r["nivel_carrera"])
        loc = {"region":r["region_sede"],"provincia":r["provincia_sede"],"comuna":r["comuna_sede"]}
        oid = key(iid,cid,loc,r["modalidad"],r["jornada"])
        inst = {"_id":iid,"nombre":r["nombre_institucion"],"tipo":r["tipo_institucion"],"acreditacion":{"anio_referencia":2021,"estado":r["acreditacion_institucional"],"periodo":r["periodo_acreditacion"],"anios":integer(r["anios_acreditacion"])}}
        career = {"_id":cid,"nombre":r["nombre_carrera"],"nivel":r["nivel_carrera"],"nivel_estudio":r["nivel_estudio_carrera"],"area":r["area_conocimiento"]}
        add_unique(institutions,inst)
        add_unique(careers,career)
        offer = offers.setdefault(oid,{"_id":oid,"institucion_id":iid,"carrera_id":cid,"institucion":inst["nombre"],"carrera":career["nombre"],"ubicacion":loc,"modalidad":r["modalidad"],"jornada":r["jornada"],"planes":[]})
        plan = {"tipo":r["tipo_plan_carrera"],"duracion_plan":integer(r["duracion_plan"]),"duracion_titulacion":integer(r["duracion_titulacion"]),"duracion_total":integer(r["duracion_total"]),"valor_matricula":integer(r["valor_matricula"]),"valor_arancel":integer(r["valor_arancel"])}
        if any(plan[k] is None for k in ["valor_matricula","valor_arancel"]):
            raise ValueError("Costo obligatorio ausente")
        plan["_id"] = key(oid,plan)
        if plan not in offer["planes"]:
            offer["planes"].append(plan)
        mid = str(integer(r["id_fuente"]))
        if mid in enrollments:
            raise ValueError(f"Identificador fuente duplicado: {mid}")
        enrollments[mid] = {"_id":mid,"id_fuente":mid,"oferta_id":oid,"plan_id":plan["_id"],"genero":r["genero"],"edad":integer(r["edad"]),"ingreso":{"anio":integer(r["anio_ingreso"]),"semestre":r["semestre_ingreso"],"via":r["via_ingreso"],"requisito":r["requisito_ingreso"]}}
    if not enrollments:
        raise ValueError("No hay datos para importar")
    return dict(zip(COLLECTIONS,[institutions,careers,offers,enrollments]))

def configure(db):
    for name, required in COLLECTIONS.items():
        props = {"_id":{"bsonType":"string"}}
        for field in required:
            props[field] = {"bsonType":"object" if field in ("acreditacion","ubicacion","ingreso") else "array" if field=="planes" else "string"}
        if name == "ofertas_academicas":
            props["planes"] = {"bsonType":"array","minItems":1,"items":{"bsonType":"object","required":["_id","tipo","valor_matricula","valor_arancel"],"properties":{"valor_matricula":{"bsonType":["int","long"],"minimum":0},"valor_arancel":{"bsonType":["int","long"],"minimum":0}}}}
        validator = {"$jsonSchema":{"bsonType":"object","required":["_id",*required],"properties":props}}
        if name not in db.list_collection_names():
            db.create_collection(name,validator=validator)
        else:
            db.command("collMod",name,validator=validator,validationLevel="strict",validationAction="error")
    db.ofertas_academicas.create_index([("carrera",1),("ubicacion.comuna",1)])
    db.ofertas_academicas.create_index("modalidad")
    db.matriculas_historicas.create_index([("oferta_id",1),("plan_id",1)])

def load(db, docs):
    configure(db)
    # Solo reemplazamos documentos con identificador determinista; no borramos datos.
    for name, records in docs.items():
        batch = []
        for doc in records.values():
            batch.append(ReplaceOne({"_id":doc["_id"]},doc,upsert=True))
            if len(batch)==1000:
                db[name].bulk_write(batch,ordered=True)
                batch.clear()
        if batch:
            db[name].bulk_write(batch,ordered=True)
    return verify(db,docs)

def verify(db, docs):
    counts = {name:db[name].count_documents({}) for name in COLLECTIONS}
    expected = {name:len(records) for name, records in docs.items()}
    assert counts == expected, (counts,expected)
    ids = {name:set(db[name].distinct("_id")) for name in ("instituciones","carreras")}
    plans = {}
    for offer in db.ofertas_academicas.find({},{"institucion_id":1,"carrera_id":1,"planes._id":1}):
        assert offer["institucion_id"] in ids["instituciones"]
        assert offer["carrera_id"] in ids["carreras"]
        plans[offer["_id"]] = {p["_id"] for p in offer["planes"]}
    for record in db.matriculas_historicas.find({},{"oferta_id":1,"plan_id":1}):
        assert record["plan_id"] in plans[record["oferta_id"]]
    return {"conteos":counts,"planes":sum(map(len,plans.values())),"referencias":"OK"}

def demo(db):
    from pymongo.errors import WriteError
    from uuid import uuid4
    coll = db.ofertas_academicas
    original = coll.find_one()
    if original is None:
        raise ValueError("Importar datos antes del CRUD")
    before = coll.count_documents({})
    test = dict(original)
    test["_id"] = "EP3-DEMO-"+uuid4().hex
    test["es_prueba"] = True
    test["planes"] = [dict(original["planes"][0])]
    test["planes"][0]["_id"] = "PLAN-DEMO"
    initial = test["planes"][0]["valor_arancel"]
    query = {"_id":test["_id"],"es_prueba":True}
    try:
        inserted = coll.insert_one(test)
        assert inserted.acknowledged and coll.count_documents({}) == before+1
        print(json.dumps({"CREATE":str(inserted.inserted_id),"conteo":before+1}))
        found = coll.find_one(query)
        assert found and found["planes"][0]["valor_arancel"]==initial
        print(json.dumps({"READ":{"carrera":found["carrera"],"ubicacion":found["ubicacion"],"arancel":initial}},ensure_ascii=False))
        update = coll.update_one(query,{"$set":{"planes.0.valor_arancel":initial+1000}})
        assert update.matched_count==1 and update.modified_count==1
        assert coll.find_one(query)["planes"][0]["valor_arancel"]==initial+1000
        print(json.dumps({"UPDATE":{"matched":update.matched_count,"modified":update.modified_count,"antes":initial,"despues":initial+1000}}))
        try:
            coll.update_one(query,{"$set":{"planes.0.valor_arancel":-1}})
        except WriteError as e:
            assert e.code==121, e
            print('{"VALIDACION":"Arancel negativo rechazado"}')
        else:
            raise AssertionError("La validación aceptó un arancel negativo")
        deleted = coll.delete_one(query)
        assert deleted.deleted_count==1 and coll.find_one(query) is None
        assert coll.count_documents({})==before
        print(json.dumps({"DELETE":{"deleted":deleted.deleted_count,"conteo_final":before}}))
    finally:
        coll.delete_one(query)

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("action",choices=["importar","crud"])
    parser.add_argument("--source",type=Path)
    parser.add_argument("--atlas", action="store_true", help="Conectar a Atlas y usar la base exclusiva edubio360")
    args = parser.parse_args()
    name = "edubio360" if args.atlas else os.getenv("MONGO_DB","edubio360_ep3")
    if not args.atlas and not name.startswith("edubio360_ep3"):
        parser.error("Usar una base exclusiva edubio360_ep3*")
    uri = os.getenv("MONGO_URI")
    if args.atlas:
        from getpass import getpass
        uri = uri or getpass("URI Atlas completa (entrada oculta): ")
        if not uri.startswith("mongodb+srv://"):
            parser.error("Se requiere una URI mongodb+srv:// de Atlas")
    with MongoClient(uri or "mongodb://127.0.0.1:27017",serverSelectionTimeoutMS=10000) as client:
        client.admin.command("ping")
        db = client[name]
        if args.action=="importar":
            if not args.source:
                parser.error("--source es obligatorio")
            docs=model(source_rows(args.source))
            if args.atlas:
                unexpected = set(db.list_collection_names()) - set(COLLECTIONS)
                if unexpected:
                    raise ValueError("Base no exclusiva: colecciones inesperadas")
                for collection, records in docs.items():
                    for existing in db[collection].find({}, {"_id": 1}):
                        if existing["_id"] not in records:
                            raise ValueError(f"Documento ajeno a la fuente en {collection}; revisar sin borrar")
            print(json.dumps(load(db,docs),ensure_ascii=False,indent=2))
        else:
            demo(db)

if __name__ == "__main__":
    main()

````

## nosql/test_model.py

Blob SHA: `b7e4ff8f6415a530be3ad79ae94ea2aad25838ee`

````python
import unittest
from ep3 import FIELDS, model, read_rows

def fixture():
    row = ["1","M",20,"20-24",2021,"1","Universidad","Institución de prueba","Acreditada","2021-2025",4,"Informática","Licencia","Regular","Presencial","Diurna","Regular","Pregrado","Profesional","Tecnología",8,1,9,100000,2000000,"Biobío","Concepción","Concepción"]
    return dict(zip(FIELDS,row))

class ModelTests(unittest.TestCase):
    def test_grouping_and_references(self):
        a=fixture()
        b=dict(a,id_fuente="2",valor_arancel=3000000)
        docs=model([a,b])
        self.assertEqual([len(x) for x in docs.values()],[1,1,1,2])
        offer=next(iter(docs["ofertas_academicas"].values()))
        self.assertEqual(len(offer["planes"]),2)
        self.assertEqual({r["plan_id"] for r in docs["matriculas_historicas"].values()},{p["_id"] for p in offer["planes"]})
    def test_duplicate(self):
        with self.assertRaises(ValueError):
            model([fixture(),fixture()])
    def test_invalid_cost(self):
        with self.assertRaises(ValueError):
            model([dict(fixture(),valor_arancel=-1)])
    def test_header(self):
        self.assertEqual(len(list(read_rows(iter([FIELDS,list(fixture().values())])))),1)

if __name__=="__main__":
    unittest.main()

````

## nosql/requirements.txt

Blob SHA: `2890149a523823e05e83d898a0ee560f972c1e33`

````text
pymongo>=4.10,<5
openpyxl>=3.1,<4

````

## nosql/compose.yaml

Blob SHA: `98c92789f45516ecd79ce094915a12b08941563d`

````yaml
services:
  mongo:
    image: mongo:7.0
    ports:
      - "127.0.0.1:27017:27017"
    volumes:
      - ep3_data:/data/db
volumes:
  ep3_data:

````

## nosql/modelo.md

Blob SHA: `0c943366141c926010eb20d387d7a1fba9124de5`

````text
# Modelo documental propuesto
Necesidad: consultar y comparar ofertas académicas por carrera, institución, comuna, modalidad, jornada y costos; generar estadísticas históricas de matrícula sin inventar identificadores de estudiantes.

| Colección | Grano | Atributos / documentos anidados |
|---|---|---|
| instituciones | Una institución | nombre, tipo, acreditación 2021 |
| carreras | Una denominación + nivel | nombre, área, nivel de estudio y nivel de carrera |
| ofertas_academicas | Institución + carrera + territorio + modalidad + jornada | referencias a institución/carrera, nombres como snapshot, ubicación, planes con duración y costos |
| matriculas_historicas | Un registro fuente | referencia a oferta y plan, género, edad, ingreso (año, semestre, vía y requisito) |

```mermaid
flowchart TD
I[instituciones] --> O[ofertas_academicas]
C[carreras] --> O
O --> P[planes anidados]
O --> M[matriculas_historicas]
P --> M
```

Los planes se embeben porque normalmente se consultan junto con la oferta; su cantidad es acotada en esta fuente. Las matrículas se separan para evitar arreglos crecientes. Los nombres repetidos son snapshots del dataset 2021 y permiten filtrar sin hacer JOIN en lecturas comunes; si se actualiza un catálogo vivo, deben sincronizarse explícitamente. MongoDB no aplica claves foráneas automáticamente, por eso se verifican referencias tras la carga. Los IDs estables derivan de claves de negocio y los IDs de matrícula corresponden al registro de origen, no a personas.

## Comparación
Oracle ofrece claves foráneas, normalización, SQL, integridad y consultas relacionales; a cambio, las consultas de catálogo pueden necesitar múltiples JOIN. MongoDB permite documentos BSON, esquemas flexibles con validación opcional, operaciones atómicas por documento, índices y escalado horizontal; la duplicación y referencias requieren cuidado. Ambos admiten transacciones e índices, pero no se debe afirmar superioridad de rendimiento sin medir. Oracle es adecuado para integridad transaccional y datos relacionados; MongoDB es adecuado para catálogos documentales, estructuras variables y lecturas agrupadas. Otros tipos NoSQL: clave-valor (caché), columnas anchas (datos distribuidos), grafos (relaciones y recorridos). Se selecciona documental porque oferta y planes forman una unidad de lectura natural.

## Ejemplo de documento ilustrativo (no resultado real)
```json
{"_id":"<id determinista>","institucion_id":"<ref>","carrera_id":"<ref>","institucion":"Institución de ejemplo","carrera":"Informática","ubicacion":{"region":"Biobío","provincia":"Concepción","comuna":"Concepción"},"modalidad":"Presencial","jornada":"Diurna","planes":[{"_id":"<id plan>","tipo":"Regular","valor_matricula":100000,"valor_arancel":2000000}]}
```

````

## nosql/pauta.md

Blob SHA: `dcbd7c3c9089c70f7698cae6867ae62fc74ce852`

````text
# EP3: matriz de cumplimiento

| Indicador | Puntos | Evidencia requerida |
|---|---:|---|
| IE3.1.1 | 10 | Informe: definiciones, ventajas, desventajas, casos y aplicación a EduBio360 |
| IE3.2.1 | 15 | Modelo documental, colecciones implementadas, validaciones y justificación |
| IE3.3.1 | 15 | CREATE, READ, UPDATE, DELETE ejecutados y comprobados |
| IE3.1.2 | 20 | Presentación: comparación de Oracle y MongoDB |
| IE3.2.2 | 20 | Presentación: justificar documentos anidados, referencias y alternativas |
| IE3.3.2 | 20 | Presentación: explicar comandos, resultados y manejo de errores |

Informe (40%): introducción con descripción, alcance y tecnologías; contexto de negocio, datos e información requerida; comparación relacional/NoSQL y casos de industria; tipos de NoSQL y modelo escogido; CRUD con código, pruebas y desafíos reales; conclusión con impacto y recomendaciones; anexos con código completo y diagramas.
Presentación individual (60%): problema, relevancia, datos e información, comparación, diseño y justificación, CRUD, conclusión. La EP3 pesa 30% de la asignatura.

Pendiente: evidencia real, informe completo y presentación. No afirmar ejecución ni resultados antes de comprobarlos. El documento oficial no exige nube, API nueva, número de colecciones ni cantidad mínima de registros.

````

## nosql/README.md

Blob SHA: `d3f55a8cdff570f7898824c21fd8d8c5d64e42e1`

````text
# EP3 — EduBio360 con MongoDB

## Propósito
Comparar el catálogo relacional de EP1 (Oracle, 19 tablas) con una representación documental que agrupa los datos requeridos para comparar carreras. No se sustituye Oracle ni se modifica la aplicación principal. La fuente es el Excel del repositorio (2021), no un registro actual de aranceles.

## Ejecución local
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

````

## nosql/relaciones.mongodb.js

Blob SHA: `47ca9fa3eff71c3a0d4fa208ae6d18d201fd7bff`

````javascript
// EduBio360 EP3 — consulta de relacion uno a muchos (solo lectura).
// MongoDB for VS Code: ejecutar como Playground conectado a tu propio Atlas.
// mongosh: load("nosql/relaciones.mongodb.js") tras conectar con credenciales privadas.
const base = db.getSiblingDB("edubio360");

base.instituciones.aggregate([
  { $match: { nombre: "UNIVERSIDAD DE CONCEPCION" } },
  { $lookup: {
      from: "ofertas_academicas",
      localField: "_id",
      foreignField: "institucion_id",
      as: "ofertas"
  } },
  { $project: {
      _id: 0,
      nombre: 1,
      "ofertas.carrera": 1,
      "ofertas.modalidad": 1,
      cantidad_ofertas: { $size: "$ofertas" }
  } }
]).toArray();

````


# Playgrounds usados para la demostración y cierre

Las evidencias 01–15 fueron ejecutadas por el estudiante en Atlas. El script 10 añade una comprobación preventiva respecto al comando ejecutado en la evidencia 14. El script 11 es solo lectura y aún requiere ejecución real.

## nosql/00_colecciones.mongodb.js

```javascript
// Verificar la base y sus colecciones antes de modificar datos.
use("edubio360");
db.getCollectionNames();

```

## nosql/01_create.mongodb.js

```javascript
// CREATE: registrar una institución temporal para la evaluación.
use("edubio360");

db.instituciones.insertOne({
    _id: "EP3-DEMO-INSTITUCION",
    nombre: "Institución de prueba",
    tipo: "Universidad",
    acreditacion: {
        anio_referencia: 2021,
        estado: "Acreditada",
        periodo: "2021-2025",
        anios: 4
    },
    es_prueba: true
});

```

## nosql/02_read.mongodb.js

```javascript
// READ: consultar únicamente el documento de prueba.
// Ejecutar también después de UPDATE y DELETE para comprobar el resultado.
use("edubio360");

db.instituciones.find({
    _id: "EP3-DEMO-INSTITUCION",
    es_prueba: true
});

```

## nosql/03_update.mongodb.js

```javascript
// UPDATE: modificar solamente la institución temporal.
use("edubio360");

db.instituciones.updateOne(
    {
        _id: "EP3-DEMO-INSTITUCION",
        es_prueba: true
    },
    {
        $set: { nombre: "Institución de prueba actualizada" }
    }
);

```

## nosql/04_delete.mongodb.js

```javascript
// DELETE: eliminar solamente la institución temporal.
use("edubio360");

db.instituciones.deleteOne({
    _id: "EP3-DEMO-INSTITUCION",
    es_prueba: true
});

```

## nosql/05_relaciones.mongodb.js

```javascript
// Relación uno a muchos: evidencia 09, ejecutada en clase.
use("edubio360");

db.instituciones.aggregate([
    // 1. Buscar la institución
    { $match: { nombre: "UNIVERSIDAD DE CONCEPCION" } },
    // 2. Buscar sus ofertas académicas
    {
        $lookup: {
            from: "ofertas_academicas",
            localField: "_id",
            foreignField: "institucion_id",
            as: "ofertas"
        }
    },
    // 3. Mostrar los resultados
    { $project: { _id: 0, nombre: 1, ofertas: 1 } }
]);

```

## nosql/06_consultas.mongodb.js

```javascript
// Evidencia 10: ofertas de Concepción con al menos un plan de hasta $3.000.000 (2021).
use("edubio360");

db.ofertas_academicas.find(
    {
        "ubicacion.comuna": "Concepcion",
        "planes.valor_arancel": { $lte: 3000000 }
    },
    {
        _id: 0,
        institucion: 1,
        carrera: 1,
        "planes.valor_arancel": 1
    }
).limit(10);
// El filtro selecciona ofertas; el arreglo puede incluir otros planes.

```

## nosql/07_conteos.mongodb.js

```javascript
use("edubio360");

({
    instituciones: db.instituciones.countDocuments(),
    carreras: db.carreras.countDocuments(),
    ofertas: db.ofertas_academicas.countDocuments(),
    matriculas: db.matriculas_historicas.countDocuments()
});

```

## nosql/08_detectar_pruebas.mongodb.js

```javascript
use("edubio360");

db.ofertas_academicas.find({ es_prueba: true });

```

## nosql/09_referencias_prueba.mongodb.js

```javascript
use("edubio360");

db.matriculas_historicas.countDocuments({
    oferta_id: "EP3-OFERTA-PRUEBA"
});

```

## nosql/10_limpiar_prueba.mongodb.js

```javascript
// Registro del paso de limpieza realizado el 02-12-2026.
// No es necesario volver a ejecutar. Solo borra el ID de prueba
// si no existe ninguna matrícula que lo referencie.
use("edubio360");

if (db.matriculas_historicas.countDocuments({
    oferta_id: "EP3-OFERTA-PRUEBA"
}) !== 0) {
    throw new Error("La oferta tiene referencias; no eliminar.");
}

db.ofertas_academicas.deleteOne({
    _id: "EP3-OFERTA-PRUEBA",
    es_prueba: true
});

```

## nosql/11_validacion_final.mongodb.js

```javascript
// Solo lectura: comprobar referencias y planes del modelo.
use("edubio360");

const ofertas = db.ofertas_academicas.find(
    {}, { institucion_id: 1, carrera_id: 1, "planes._id": 1 }
).toArray();
const instituciones = new Set(db.instituciones.distinct("_id"));
const carreras = new Set(db.carreras.distinct("_id"));
const planesPorOferta = new Map();
let planes = 0;
let planesDuplicados = 0;
let ofertasSinInstitucion = 0;
let ofertasSinCarrera = 0;
let ofertasSinPlanes = 0;

for (const oferta of ofertas) {
    if (!instituciones.has(oferta.institucion_id)) ofertasSinInstitucion++;
    if (!carreras.has(oferta.carrera_id)) ofertasSinCarrera++;
    const ids = (oferta.planes || []).map(p => p._id);
    const unicos = new Set(ids);
    planes += ids.length;
    planesDuplicados += ids.length - unicos.size;
    if (ids.length === 0) ofertasSinPlanes++;
    planesPorOferta.set(oferta._id, unicos);
}

// Agrupar las matrículas por oferta y plan para no descargar 106.555 documentos.
const referencias = db.matriculas_historicas.aggregate([
    { $group: { _id: { oferta: "$oferta_id", plan: "$plan_id" }, cantidad: { $sum: 1 } } }
]).toArray();

let matriculasSinOferta = 0;
let matriculasSinPlan = 0;
for (const ref of referencias) {
    const ids = planesPorOferta.get(ref._id.oferta);
    if (!ids) matriculasSinOferta += ref.cantidad;
    else if (!ids.has(ref._id.plan)) matriculasSinPlan += ref.cantidad;
}

({
    planes,
    planesDuplicados,
    ofertasSinInstitucion,
    ofertasSinCarrera,
    ofertasSinPlanes,
    matriculasSinOferta,
    matriculasSinPlan,
    institucionesDePrueba: db.instituciones.countDocuments({ es_prueba: true }),
    ofertasDePrueba: db.ofertas_academicas.countDocuments({ es_prueba: true })
});

```
