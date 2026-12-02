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
