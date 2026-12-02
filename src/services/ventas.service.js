// Ventas: descuentan stock, guardan la "foto" del costo y calculan la ganancia de cada venta.
// Todo el registro ocurre en UNA transacción: encabezado + detalle + stock + kardex.
const { pool, transaccion } = require('../config/db');
const { ErrorApp, conflicto, noEncontrado } = require('../utils/errores');
const { texto, entero, dinero, opcion, lista, fecha } = require('../utils/validaciones');
const { redondear } = require('../utils/calculos');
const { bloquearProducto, registrarMovimiento } = require('./inventario.service');

const METODOS_PAGO = ['efectivo', 'transferencia', 'otro'];

function validarRenglones(items) {
  const renglones = lista(items, 'items').map((item, i) => ({
    productoId: entero(item?.producto_id, `producto del renglón ${i + 1}`, { min: 1 }),
    cantidad: entero(item?.cantidad, `cantidad del renglón ${i + 1}`, { min: 1, max: 100000 }),
    // El precio es opcional: si no llega se usa el precio del catálogo (permite aplicar descuentos).
    precio: dinero(item?.precio_unitario, `precio del renglón ${i + 1}`, { obligatorio: false }),
  }));

  const ids = renglones.map((r) => r.productoId);
  if (new Set(ids).size !== ids.length) {
    throw new ErrorApp('Hay productos repetidos en la venta: suma las cantidades en un solo renglón.');
  }
  return renglones.sort((a, b) => a.productoId - b.productoId); // orden fijo de bloqueo (ver compras)
}

async function registrar(tiendaId, cuerpo) {
  const metodoPago = opcion(cuerpo.metodo_pago, 'método de pago', METODOS_PAGO, 'efectivo');
  const notas = texto(cuerpo.notas, 'notas', { max: 255, obligatorio: false });
  const renglones = validarRenglones(cuerpo.items);

  const ventaId = await transaccion(async (cx) => {
    // Paso 1: bloquear cada producto, verificar que alcance el stock y calcular los totales.
    let total = 0;
    let costoTotal = 0;
    for (const r of renglones) {
      const producto = await bloquearProducto(cx, tiendaId, r.productoId);
      if (producto.stock_actual < r.cantidad) {
        throw conflicto(
          `Stock insuficiente de "${producto.nombre}" (${producto.codigo}): disponible ${producto.stock_actual}, solicitado ${r.cantidad}.`,
        );
      }
      r.producto = producto;
      r.precio = r.precio ?? producto.precio_venta;
      r.subtotal = redondear(r.precio * r.cantidad);
      total += r.subtotal;
      costoTotal += redondear(producto.costo_promedio * r.cantidad);
    }

    // Paso 2: encabezado de la venta.
    const [venta] = await cx.query(
      'INSERT INTO ventas (tienda_id, metodo_pago, total, costo_total, notas) VALUES (?, ?, ?, ?, ?)',
      [tiendaId, metodoPago, redondear(total), redondear(costoTotal), notas],
    );

    // Paso 3: detalle (con la foto del costo), descuento de stock y kardex.
    for (const r of renglones) {
      const nuevoStock = r.producto.stock_actual - r.cantidad;
      await cx.query(
        `INSERT INTO venta_detalle (venta_id, producto_id, cantidad, precio_unitario, costo_unitario, subtotal)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [venta.insertId, r.productoId, r.cantidad, r.precio, r.producto.costo_promedio, r.subtotal],
      );
      await cx.query('UPDATE productos SET stock_actual = ? WHERE id = ?', [nuevoStock, r.productoId]);
      await registrarMovimiento(cx, {
        tiendaId,
        productoId: r.productoId,
        tipo: 'venta',
        cantidad: -r.cantidad,
        stockResultante: nuevoStock,
        referenciaId: venta.insertId,
      });
    }
    return venta.insertId;
  });

  return obtener(tiendaId, ventaId);
}

async function obtener(tiendaId, ventaId) {
  const [ventas] = await pool.query(
    `SELECT id, fecha, metodo_pago, total, costo_total, (total - costo_total) AS ganancia, notas
       FROM ventas
      WHERE id = ? AND tienda_id = ?`,
    [ventaId, tiendaId],
  );
  if (ventas.length === 0) throw noEncontrado('La venta no existe.');

  const [items] = await pool.query(
    `SELECT d.producto_id, p.codigo, p.nombre, p.talla, p.color,
            d.cantidad, d.precio_unitario, d.costo_unitario, d.subtotal
       FROM venta_detalle d
       JOIN productos p ON p.id = d.producto_id
      WHERE d.venta_id = ?
      ORDER BY d.id`,
    [ventaId],
  );
  return { ...ventas[0], items };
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
    `SELECT id, fecha, metodo_pago, total, costo_total, (total - costo_total) AS ganancia
       FROM ventas
      WHERE ${condiciones.join(' AND ')}
      ORDER BY fecha DESC, id DESC
      LIMIT ?`,
    [...parametros, limite],
  );
  return filas;
}

module.exports = { registrar, obtener, listar };
