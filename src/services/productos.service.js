// Catálogo de productos: consultar, crear, editar, desactivar y ajustar existencias.
// Regla clave: el stock y el costo NO se editan a mano. Solo cambian a través de compras,
// ventas o ajustes de inventario, y cada cambio queda registrado en el kardex.
const { pool, transaccion } = require('../config/db');
const { ErrorApp, noEncontrado } = require('../utils/errores');
const { texto, entero, dinero } = require('../utils/validaciones');
const { gananciaUnitaria, margenPorcentaje, necesitaReabastecer } = require('../utils/calculos');
const { bloquearProducto, registrarMovimiento } = require('./inventario.service');

const COLUMNAS = `
  p.id, p.codigo, p.nombre, p.descripcion, p.talla, p.color,
  p.categoria_id, c.nombre AS categoria,
  p.costo_promedio, p.precio_venta, p.stock_actual, p.stock_minimo`;

/** Agrega al producto los indicadores calculados que muestra el catálogo. */
function conIndicadores(producto) {
  return {
    ...producto,
    ganancia_unitaria: gananciaUnitaria(producto.precio_venta, producto.costo_promedio),
    margen_pct: margenPorcentaje(producto.precio_venta, producto.costo_promedio),
    en_alerta: necesitaReabastecer(producto.stock_actual, producto.stock_minimo),
  };
}

async function listar(tiendaId, { buscar, categoria_id: categoriaId, solo_alertas: soloAlertas } = {}) {
  const condiciones = ['p.tienda_id = ?', 'p.activo = 1'];
  const parametros = [tiendaId];

  if (buscar) {
    condiciones.push('(p.nombre LIKE ? OR p.codigo LIKE ?)');
    parametros.push(`%${buscar}%`, `%${buscar}%`);
  }
  if (categoriaId) {
    condiciones.push('p.categoria_id = ?');
    parametros.push(entero(categoriaId, 'categoria_id', { min: 1 }));
  }
  if (soloAlertas === 'true' || soloAlertas === '1') {
    condiciones.push('p.stock_actual <= p.stock_minimo');
  }

  const [filas] = await pool.query(
    `SELECT ${COLUMNAS}
       FROM productos p
       LEFT JOIN categorias c ON c.id = p.categoria_id
      WHERE ${condiciones.join(' AND ')}
      ORDER BY p.nombre, p.talla, p.color`,
    parametros,
  );
  return filas.map(conIndicadores);
}

async function obtener(tiendaId, productoId) {
  const [filas] = await pool.query(
    `SELECT ${COLUMNAS}
       FROM productos p
       LEFT JOIN categorias c ON c.id = p.categoria_id
      WHERE p.id = ? AND p.tienda_id = ? AND p.activo = 1`,
    [productoId, tiendaId],
  );
  if (filas.length === 0) throw noEncontrado('El producto no existe.');
  return conIndicadores(filas[0]);
}

/** Valida los campos que el usuario puede editar (comunes a crear y actualizar). */
async function validarCamposEditables(tiendaId, cuerpo) {
  const categoriaId = entero(cuerpo.categoria_id, 'categoría', { min: 1, obligatorio: false });
  if (categoriaId) {
    const [filas] = await pool.query(
      'SELECT id FROM categorias WHERE id = ? AND tienda_id = ?',
      [categoriaId, tiendaId],
    );
    if (filas.length === 0) throw new ErrorApp('La categoría indicada no existe en esta tienda.');
  }
  return {
    nombre: texto(cuerpo.nombre, 'nombre', { max: 120 }),
    descripcion: texto(cuerpo.descripcion, 'descripción', { max: 255, obligatorio: false }),
    talla: texto(cuerpo.talla, 'talla', { max: 20, obligatorio: false }),
    color: texto(cuerpo.color, 'color', { max: 30, obligatorio: false }),
    categoriaId,
    precioVenta: dinero(cuerpo.precio_venta, 'precio de venta'),
    stockMinimo: entero(cuerpo.stock_minimo ?? 0, 'stock mínimo'),
  };
}

async function crear(tiendaId, cuerpo) {
  const codigo = texto(cuerpo.codigo, 'código', { max: 40 });
  const campos = await validarCamposEditables(tiendaId, cuerpo);
  const costo = dinero(cuerpo.costo ?? 0, 'costo');
  const stockInicial = entero(cuerpo.stock_inicial ?? 0, 'stock inicial');

  const productoId = await transaccion(async (cx) => {
    const [resultado] = await cx.query(
      `INSERT INTO productos
         (tienda_id, categoria_id, codigo, nombre, descripcion, talla, color,
          costo_promedio, precio_venta, stock_actual, stock_minimo)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [tiendaId, campos.categoriaId, codigo, campos.nombre, campos.descripcion, campos.talla, campos.color,
        costo, campos.precioVenta, stockInicial, campos.stockMinimo],
    );
    if (stockInicial > 0) {
      await registrarMovimiento(cx, {
        tiendaId,
        productoId: resultado.insertId,
        tipo: 'ajuste',
        cantidad: stockInicial,
        stockResultante: stockInicial,
        nota: 'Inventario inicial al crear el producto',
      });
    }
    return resultado.insertId;
  });

  return obtener(tiendaId, productoId);
}

async function actualizar(tiendaId, productoId, cuerpo) {
  const campos = await validarCamposEditables(tiendaId, cuerpo);
  const [resultado] = await pool.query(
    `UPDATE productos
        SET nombre = ?, descripcion = ?, talla = ?, color = ?,
            categoria_id = ?, precio_venta = ?, stock_minimo = ?
      WHERE id = ? AND tienda_id = ? AND activo = 1`,
    [campos.nombre, campos.descripcion, campos.talla, campos.color,
      campos.categoriaId, campos.precioVenta, campos.stockMinimo, productoId, tiendaId],
  );
  if (resultado.affectedRows === 0) throw noEncontrado('El producto no existe.');
  return obtener(tiendaId, productoId);
}

/** "Eliminar" = desactivar: el producto sale del catálogo pero se conserva su historial. */
async function desactivar(tiendaId, productoId) {
  const [resultado] = await pool.query(
    'UPDATE productos SET activo = 0 WHERE id = ? AND tienda_id = ? AND activo = 1',
    [productoId, tiendaId],
  );
  if (resultado.affectedRows === 0) throw noEncontrado('El producto no existe.');
}

/**
 * Ajuste por conteo físico: el usuario cuenta la mercancía real y el sistema corrige la diferencia
 * (mermas, errores, devoluciones). Queda en el kardex con el motivo.
 */
async function ajustarStock(tiendaId, productoId, cuerpo) {
  const stockReal = entero(cuerpo.stock_real, 'stock real');
  const motivo = texto(cuerpo.motivo, 'motivo', { max: 255 });

  await transaccion(async (cx) => {
    const producto = await bloquearProducto(cx, tiendaId, productoId);
    const diferencia = stockReal - producto.stock_actual;
    if (diferencia === 0) throw new ErrorApp('El stock real coincide con el del sistema; no hay nada que ajustar.');

    await cx.query('UPDATE productos SET stock_actual = ? WHERE id = ?', [stockReal, productoId]);
    await registrarMovimiento(cx, {
      tiendaId,
      productoId,
      tipo: 'ajuste',
      cantidad: diferencia,
      stockResultante: stockReal,
      nota: motivo,
    });
  });

  return obtener(tiendaId, productoId);
}

module.exports = { listar, obtener, crear, actualizar, desactivar, ajustarStock };
