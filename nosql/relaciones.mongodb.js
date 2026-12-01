// EduBio360 EP3 — consulta de relacion uno a muchos (solo lectura).
// MongoDB for VS Code: ejecutar como Playground conectado a tu propio Atlas.
// mongosh: load("nosql/relaciones.mongodb.js") tras conectar con credenciales privadas.
const base = db.getSiblingDB("edubio360");

base.instituciones.aggregate([
  { $match: { nombre: "UNIVERSIDAD DE CONCEPCION" } },
  { $lookup: {
      from: "ofertas_academicas",
      localField: "_id",
      foreignField: "institucion_id",
      as: "ofertas"
  } },
  { $project: {
      _id: 0,
      nombre: 1,
      "ofertas.carrera": 1,
      "ofertas.modalidad": 1,
      cantidad_ofertas: { $size: "$ofertas" }
  } }
]).toArray();
