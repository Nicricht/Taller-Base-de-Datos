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
