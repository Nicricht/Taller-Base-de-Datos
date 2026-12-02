// READ: consultar únicamente el documento de prueba.
// Ejecutar también después de UPDATE y DELETE para comprobar el resultado.
use("edubio360");

db.instituciones.find({
    _id: "EP3-DEMO-INSTITUCION",
    es_prueba: true
});
