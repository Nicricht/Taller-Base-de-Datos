use("edubio360");

({
    instituciones: db.instituciones.countDocuments(),
    carreras: db.carreras.countDocuments(),
    ofertas: db.ofertas_academicas.countDocuments(),
    matriculas: db.matriculas_historicas.countDocuments()
});
