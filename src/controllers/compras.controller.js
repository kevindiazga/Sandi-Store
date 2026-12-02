const servicio = require('../services/compras.service');
const { entero } = require('../utils/validaciones');

exports.listar = async (req, res) => res.json(await servicio.listar(req.tiendaId, req.query));
exports.obtener = async (req, res) => res.json(await servicio.obtener(req.tiendaId, entero(req.params.id, 'id', { min: 1 })));
exports.registrar = async (req, res) => res.status(201).json(await servicio.registrar(req.tiendaId, req.body ?? {}));
