// Compras = entradas de mercancía. Cada compra suma stock y recalcula el costo promedio
// del producto, y todo ocurre dentro de una transacción (o se guarda completo o nada).
const { pool, transaccion } = require('../config/db');
const { ErrorApp, noEncontrado } = require('../utils/errores');
const { texto, entero, dinero, lista, fecha } = require('../utils/validaciones');
const { redondear, costoPromedioPonderado } = require('../utils/calculos');
const { bloquearProducto, registrarMovimiento } = require('./inventario.service');

function validarRenglones(items) {
  const renglones = lista(items, 'items').map((item, i) => ({
    productoId: entero(item?.producto_id, `producto del renglón ${i + 1}`, { min: 1 }),
    cantidad: entero(item?.cantidad, `cantidad del renglón ${i + 1}`, { min: 1, max: 100000 }),
    costo: dinero(item?.costo_unitario, `costo unitario del renglón ${i + 1}`),
  }));

  const ids = renglones.map((r) => r.productoId);
  if (new Set(ids).size !== ids.length) {
    throw new ErrorApp('Hay productos repetidos en la compra: suma las cantidades en un solo renglón.');
  }
  // Orden fijo por id: todas las transacciones bloquean los productos en el mismo orden,
  // lo que evita "abrazos mortales" (deadlocks) cuando hay operaciones simultáneas.
  return renglones.sort((a, b) => a.productoId - b.productoId);
}

async function registrar(tiendaId, cuerpo) {
  const proveedor = texto(cuerpo.proveedor, 'proveedor', { max: 100, obligatorio: false });
  const notas = texto(cuerpo.notas, 'notas', { max: 255, obligatorio: false });
  const renglones = validarRenglones(cuerpo.items);
  const total = redondear(renglones.reduce((suma, r) => suma + r.cantidad * r.costo, 0));

  const compraId = await transaccion(async (cx) => {
    const [compra] = await cx.query(
      'INSERT INTO compras (tienda_id, proveedor, total, notas) VALUES (?, ?, ?, ?)',
      [tiendaId, proveedor, total, notas],
    );

    for (const r of renglones) {
      const producto = await bloquearProducto(cx, tiendaId, r.productoId);
      const nuevoStock = producto.stock_actual + r.cantidad;
      const nuevoCosto = costoPromedioPonderado(producto.stock_actual, producto.costo_promedio, r.cantidad, r.costo);

      await cx.query(
        `INSERT INTO compra_detalle (compra_id, producto_id, cantidad, costo_unitario, subtotal)
         VALUES (?, ?, ?, ?, ?)`,
        [compra.insertId, r.productoId, r.cantidad, r.costo, redondear(r.cantidad * r.costo)],
      );
      await cx.query(
        'UPDATE productos SET stock_actual = ?, costo_promedio = ? WHERE id = ?',
        [nuevoStock, nuevoCosto, r.productoId],
      );
      await registrarMovimiento(cx, {
        tiendaId,
        productoId: r.productoId,
        tipo: 'compra',
        cantidad: r.cantidad,
        stockResultante: nuevoStock,
        referenciaId: compra.insertId,
        nota: proveedor ? `Compra a ${proveedor}` : 'Compra',
      });
    }
    return compra.insertId;
  });

  return obtener(tiendaId, compraId);
}

async function obtener(tiendaId, compraId) {
  const [compras] = await pool.query(
    'SELECT id, fecha, proveedor, total, notas FROM compras WHERE id = ? AND tienda_id = ?',
    [compraId, tiendaId],
  );
  if (compras.length === 0) throw noEncontrado('La compra no existe.');

  const [items] = await pool.query(
    `SELECT d.producto_id, p.codigo, p.nombre, p.talla, p.color, d.cantidad, d.costo_unitario, d.subtotal
       FROM compra_detalle d
       JOIN productos p ON p.id = d.producto_id
      WHERE d.compra_id = ?
      ORDER BY d.id`,
    [compraId],
  );
  return { ...compras[0], items };
}

async function listar(tiendaId, consulta = {}) {
  const desde = fecha(consulta.desde, 'desde');
  const hasta = fecha(consulta.hasta, 'hasta');
  const limite = entero(consulta.limite ?? 50, 'limite', { min: 1, max: 200 });

  const condiciones = ['tienda_id = ?'];
  const parametros = [tiendaId];
  if (desde) { condiciones.push('fecha >= ?'); parametros.push(desde); }
  if (hasta) { condiciones.push('fecha < DATE_ADD(?, INTERVAL 1 DAY)'); parametros.push(hasta); }

  const [filas] = await pool.query(
    `SELECT id, fecha, proveedor, total, notas
       FROM compras
      WHERE ${condiciones.join(' AND ')}
      ORDER BY fecha DESC, id DESC
      LIMIT ?`,
    [...parametros, limite],
  );
  return filas;
}

module.exports = { registrar, obtener, listar };
