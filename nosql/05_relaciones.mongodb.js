// Relación uno a muchos: una institución y sus ofertas académicas.
use("edubio360");

db.instituciones.aggregate([
    // 1. Buscar la institución.
    { $match: { nombre: { $regex: "^UNIVERSIDAD DE CONCEPCI[OÓ]N$", $options: "i" } } },
    // 2. Buscar las ofertas por su referencia a la institución.
    {
        $lookup: {
            from: "ofertas_academicas",
            localField: "_id",
            foreignField: "institucion_id",
            as: "ofertas"
        }
    },
    // 3. Mostrar el nombre y las ofertas con sus planes anidados.
    {
        $project: {
            _id: 0,
            nombre: 1,
            "ofertas.carrera": 1,
            "ofertas.ubicacion": 1,
            "ofertas.modalidad": 1,
            "ofertas.planes": 1
        }
    }
]);
