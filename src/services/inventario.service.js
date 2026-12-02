// Operaciones de bajo nivel sobre el inventario que comparten productos, compras y ventas.
// Todas reciben `cx`: la conexión de la transacción en curso (ver transaccion() en config/db.js).
const { pool } = require('../config/db');
const { noEncontrado } = require('../utils/errores');

/**
 * Lee un producto y lo BLOQUEA hasta que termine la transacción (SELECT ... FOR UPDATE).
 * Así, si dos ventas del mismo producto llegan al tiempo, la segunda espera a que la primera
 * termine y ve el stock ya descontado: no se puede vender dos veces la misma unidad.
 */
async function bloquearProducto(cx, tiendaId, productoId) {
  const [filas] = await cx.query(
    `SELECT id, codigo, nombre, stock_actual, costo_promedio, precio_venta
       FROM productos
      WHERE id = ? AND tienda_id = ? AND activo = 1
        FOR UPDATE`,
    [productoId, tiendaId],
  );
  if (filas.length === 0) throw noEncontrado(`El producto con id ${productoId} no existe en esta tienda.`);
  return filas[0];
}

/** Escribe una línea en el kardex. `cantidad` es positiva si entra mercancía y negativa si sale. */
async function registrarMovimiento(cx, { tiendaId, productoId, tipo, cantidad, stockResultante, referenciaId = null, nota = null }) {
  await cx.query(
    `INSERT INTO movimientos_inventario
       (tienda_id, producto_id, tipo, cantidad, stock_resultante, referencia_id, nota)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [tiendaId, productoId, tipo, cantidad, stockResultante, referenciaId, nota],
  );
}

/** Historial (kardex) de un producto, del más reciente al más antiguo. */
async function listarKardex(tiendaId, productoId) {
  const [filas] = await pool.query(
    `SELECT id, fecha, tipo, cantidad, stock_resultante, referencia_id, nota
       FROM movimientos_inventario
      WHERE tienda_id = ? AND producto_id = ?
      ORDER BY fecha DESC, id DESC
      LIMIT 200`,
    [tiendaId, productoId],
  );
  return filas;
}

module.exports = { bloquearProducto, registrarMovimiento, listarKardex };
