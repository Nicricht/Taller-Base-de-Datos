// DELETE: eliminar solamente la institución temporal.
use("edubio360");

db.instituciones.deleteOne({
    _id: "EP3-DEMO-INSTITUCION",
    es_prueba: true
});
