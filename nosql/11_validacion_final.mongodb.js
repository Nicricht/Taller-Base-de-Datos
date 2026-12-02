// Solo lectura: comprobar referencias y planes del modelo.
use("edubio360");

const ofertas = db.ofertas_academicas.find(
    {}, { institucion_id: 1, carrera_id: 1, "planes._id": 1 }
).toArray();
const instituciones = new Set(db.instituciones.distinct("_id"));
const carreras = new Set(db.carreras.distinct("_id"));
const planesPorOferta = new Map();
let planes = 0;
let planesDuplicados = 0;
let ofertasSinInstitucion = 0;
let ofertasSinCarrera = 0;
let ofertasSinPlanes = 0;

for (const oferta of ofertas) {
    if (!instituciones.has(oferta.institucion_id)) ofertasSinInstitucion++;
    if (!carreras.has(oferta.carrera_id)) ofertasSinCarrera++;
    const ids = (oferta.planes || []).map(p => p._id);
    const unicos = new Set(ids);
    planes += ids.length;
    planesDuplicados += ids.length - unicos.size;
    if (ids.length === 0) ofertasSinPlanes++;
    planesPorOferta.set(oferta._id, unicos);
}

// Agrupar las matrículas por oferta y plan para no descargar 106.555 documentos.
const referencias = db.matriculas_historicas.aggregate([
    { $group: { _id: { oferta: "$oferta_id", plan: "$plan_id" }, cantidad: { $sum: 1 } } }
]).toArray();

let matriculasSinOferta = 0;
let matriculasSinPlan = 0;
for (const ref of referencias) {
    const ids = planesPorOferta.get(ref._id.oferta);
    if (!ids) matriculasSinOferta += ref.cantidad;
    else if (!ids.has(ref._id.plan)) matriculasSinPlan += ref.cantidad;
}

({
    planes,
    planesDuplicados,
    ofertasSinInstitucion,
    ofertasSinCarrera,
    ofertasSinPlanes,
    matriculasSinOferta,
    matriculasSinPlan,
    institucionesDePrueba: db.instituciones.countDocuments({ es_prueba: true }),
    ofertasDePrueba: db.ofertas_academicas.countDocuments({ es_prueba: true })
});
