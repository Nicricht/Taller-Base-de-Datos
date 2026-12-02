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
