const servicio = require('../services/reportes.service');

exports.resumen = async (req, res) => res.json(await servicio.resumen(req.tiendaId, req.query));
exports.rentabilidad = async (req, res) => res.json(await servicio.rentabilidadPorProducto(req.tiendaId, req.query));
exports.alertas = async (req, res) => res.json(await servicio.alertasReabastecimiento(req.tiendaId));
