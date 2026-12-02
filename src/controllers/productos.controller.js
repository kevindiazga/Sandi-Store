const servicio = require('../services/productos.service');
const { listarKardex } = require('../services/inventario.service');
const { entero } = require('../utils/validaciones');

const idDeRuta = (req) => entero(req.params.id, 'id', { min: 1 });

exports.listar = async (req, res) => res.json(await servicio.listar(req.tiendaId, req.query));
exports.obtener = async (req, res) => res.json(await servicio.obtener(req.tiendaId, idDeRuta(req)));
exports.crear = async (req, res) => res.status(201).json(await servicio.crear(req.tiendaId, req.body ?? {}));
exports.actualizar = async (req, res) => res.json(await servicio.actualizar(req.tiendaId, idDeRuta(req), req.body ?? {}));
exports.desactivar = async (req, res) => {
  await servicio.desactivar(req.tiendaId, idDeRuta(req));
  res.status(204).end();
};
exports.ajustarStock = async (req, res) => res.json(await servicio.ajustarStock(req.tiendaId, idDeRuta(req), req.body ?? {}));
exports.kardex = async (req, res) => {
  const id = idDeRuta(req);
  await servicio.obtener(req.tiendaId, id); // verifica que el producto exista en esta tienda
  res.json(await listarKardex(req.tiendaId, id));
};
