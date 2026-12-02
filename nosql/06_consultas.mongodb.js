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
