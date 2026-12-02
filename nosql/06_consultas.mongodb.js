// Consultar ofertas históricas de Concepción con al menos un plan
// cuyo arancel sea menor o igual a $3.000.000 (pesos de 2021).
use("edubio360");

db.ofertas_academicas.find(
    {
        "ubicacion.comuna": { $regex: "^concepci[oó]n$", $options: "i" },
        "planes.valor_arancel": { $lte: 3000000 }
    },
    {
        _id: 0,
        institucion: 1,
        carrera: 1,
        ubicacion: 1,
        "planes.valor_arancel": 1
    }
).limit(10);
// El filtro selecciona ofertas; el arreglo puede incluir otros planes.
