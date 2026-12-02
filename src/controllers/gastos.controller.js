const servicio = require('../services/gastos.service');

exports.listar = async (req, res) => res.json(await servicio.listar(req.tiendaId, req.query));
exports.registrar = async (req, res) => res.status(201).json(await servicio.registrar(req.tiendaId, req.body ?? {}));
