// Determina sobre qué tienda opera cada petición. El navegador la envía en la cabecera
// "X-Tienda-Id"; si no llega, se usa la tienda por defecto (Sandi Store).
// Todos los servicios filtran por req.tiendaId, así los datos de una sede nunca se mezclan con otra.
//
// NOTA: por ahora no hay inicio de sesión. Cuando exista (semana 6 del plan), la tienda saldrá
// de los permisos del usuario autenticado y no de una cabecera que el cliente pueda cambiar.
const { pool } = require('../config/db');
const { tiendaPorDefecto } = require('../config/env');
const { entero } = require('../utils/validaciones');
const { noEncontrado } = require('../utils/errores');

async function resolverTienda(req, res, next) {
  const bruto = req.get('X-Tienda-Id') ?? req.query.tienda_id ?? tiendaPorDefecto;
  const tiendaId = entero(bruto, 'tienda_id', { min: 1 });

  const [filas] = await pool.query('SELECT id FROM tiendas WHERE id = ? AND activa = 1', [tiendaId]);
  if (filas.length === 0) throw noEncontrado('La tienda indicada no existe o está inactiva.');

  req.tiendaId = tiendaId;
  next();
}

module.exports = resolverTienda;
