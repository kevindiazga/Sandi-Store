const servicio = require('../services/categorias.service');

exports.listar = async (req, res) => res.json(await servicio.listar(req.tiendaId));
exports.crear = async (req, res) => res.status(201).json(await servicio.crear(req.tiendaId, req.body ?? {}));
