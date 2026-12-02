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
