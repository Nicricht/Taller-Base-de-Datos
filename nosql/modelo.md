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
