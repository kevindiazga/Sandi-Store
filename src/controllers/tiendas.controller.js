// Los controladores son la "capa HTTP": toman datos de la petición, llaman al servicio
// que contiene la lógica y devuelven la respuesta. No contienen reglas de negocio.
const servicio = require('../services/tiendas.service');

exports.listar = async (req, res) => res.json(await servicio.listar());
exports.crear = async (req, res) => res.status(201).json(await servicio.crear(req.body ?? {}));
