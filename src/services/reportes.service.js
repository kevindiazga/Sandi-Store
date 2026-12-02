// Reportes de finanzas y rentabilidad. Solo LEEN datos: no modifican nada.
//
//   Ingresos         = suma de las ventas del período
//   Costo de ventas  = costo (foto del momento) de lo que se vendió
//   Ganancia bruta   = Ingresos − Costo de ventas
//   Utilidad neta    = Ganancia bruta − Gastos
//   Margen bruto %   = Ganancia bruta / Ingresos × 100
const { pool } = require('../config/db');
const { rangoDeConsulta } = require('../utils/fechas');
const { redondear, margenPorcentaje } = require('../utils/calculos');

// Filtro de fechas para columnas DATETIME: incluye todo el día "hasta".
const FILTRO_VENTAS = 'v.tienda_id = ? AND v.fecha >= ? AND v.fecha < DATE_ADD(?, INTERVAL 1 DAY)';

async function resumen(tiendaId, consulta) {
  const { desde, hasta } = rangoDeConsulta(consulta);

  const [[ventas]] = await pool.query(
    `SELECT COUNT(*)                         AS num_ventas,
            COALESCE(SUM(v.total), 0)        AS ingresos,
            COALESCE(SUM(v.costo_total), 0)  AS costo_ventas
       FROM ventas v
      WHERE ${FILTRO_VENTAS}`,
    [tiendaId, desde, hasta],
  );
  const [[gastos]] = await pool.query(
    'SELECT COALESCE(SUM(monto), 0) AS total FROM gastos WHERE tienda_id = ? AND fecha BETWEEN ? AND ?',
    [tiendaId, desde, hasta],
  );
  const [[compras]] = await pool.query(
    `SELECT COALESCE(SUM(c.total), 0) AS total
       FROM compras c
      WHERE c.tienda_id = ? AND c.fecha >= ? AND c.fecha < DATE_ADD(?, INTERVAL 1 DAY)`,
    [tiendaId, desde, hasta],
  );
  const [[inventario]] = await pool.query(
    `SELECT COALESCE(SUM(stock_actual * costo_promedio), 0) AS valor_al_costo,
            COALESCE(SUM(stock_actual * precio_venta), 0)   AS valor_a_precio_venta,
            COALESCE(SUM(stock_actual <= stock_minimo), 0)  AS productos_en_alerta
       FROM productos
      WHERE tienda_id = ? AND activo = 1`,
    [tiendaId],
  );

  const gananciaBruta = redondear(ventas.ingresos - ventas.costo_ventas);
  return {
    periodo: { desde, hasta },
    num_ventas: ventas.num_ventas,
    ingresos: ventas.ingresos,
    costo_ventas: ventas.costo_ventas,
    ganancia_bruta: gananciaBruta,
    margen_bruto_pct: margenPorcentaje(ventas.ingresos, ventas.costo_ventas),
    gastos: gastos.total,
    utilidad_neta: redondear(gananciaBruta - gastos.total),
    compras_del_periodo: compras.total,
    inventario: {
      valor_al_costo: inventario.valor_al_costo,
      valor_a_precio_venta: inventario.valor_a_precio_venta,
      productos_en_alerta: Number(inventario.productos_en_alerta),
    },
  };
}

/** Qué productos dejan más ganancia en el período (rentabilidad por producto). */
async function rentabilidadPorProducto(tiendaId, consulta) {
  const { desde, hasta } = rangoDeConsulta(consulta);

  const [filas] = await pool.query(
    `SELECT p.id, p.codigo, p.nombre, p.talla, p.color,
            SUM(d.cantidad)                                 AS unidades,
            SUM(d.subtotal)                                 AS ingresos,
            SUM(d.cantidad * d.costo_unitario)              AS costo,
            SUM(d.subtotal - d.cantidad * d.costo_unitario) AS ganancia
       FROM venta_detalle d
       JOIN ventas v    ON v.id = d.venta_id
       JOIN productos p ON p.id = d.producto_id
      WHERE ${FILTRO_VENTAS}
      GROUP BY p.id, p.codigo, p.nombre, p.talla, p.color
      ORDER BY ganancia DESC`,
    [tiendaId, desde, hasta],
  );
  return filas.map((fila) => ({ ...fila, margen_pct: margenPorcentaje(fila.ingresos, fila.costo) }));
}

/** Productos que llegaron al punto de reorden (usa la vista v_alertas_reabastecimiento). */
async function alertasReabastecimiento(tiendaId) {
  const [filas] = await pool.query(
    `SELECT id, codigo, nombre, talla, color, stock_actual, stock_minimo, faltante, nivel
       FROM v_alertas_reabastecimiento
      WHERE tienda_id = ?
      ORDER BY stock_actual ASC, nombre`,
    [tiendaId],
  );
  return filas;
}

module.exports = { resumen, rentabilidadPorProducto, alertasReabastecimiento };
