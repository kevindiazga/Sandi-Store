// Fórmulas del negocio como funciones puras (sin base de datos ni HTTP).
// Al ser puras se pueden probar fácilmente (ver tests/calculos.test.js).

/** Redondea a 2 decimales para evitar residuos como 0.1 + 0.2 = 0.30000000000000004. */
function redondear(valor) {
  return Math.round((valor + Number.EPSILON) * 100) / 100;
}

/**
 * Costo promedio ponderado: al comprar más unidades a otro costo, el costo del producto
 * pasa a ser el promedio entre lo que ya había y lo nuevo, ponderado por las cantidades.
 *   nuevoCosto = (stock × costoActual + cantidadNueva × costoNuevo) / (stock + cantidadNueva)
 */
function costoPromedioPonderado(stockActual, costoActual, cantidadNueva, costoNuevo) {
  const unidades = stockActual + cantidadNueva;
  if (unidades <= 0) return redondear(costoNuevo);
  return redondear((stockActual * costoActual + cantidadNueva * costoNuevo) / unidades);
}

/** Ganancia por unidad = precio de venta − costo (el margen bruto unitario del marco teórico). */
function gananciaUnitaria(precioVenta, costo) {
  return redondear(precioVenta - costo);
}

/** Margen porcentual sobre las ventas = (ingresos − costo) / ingresos × 100. */
function margenPorcentaje(ingresos, costo) {
  if (!ingresos) return 0;
  return redondear(((ingresos - costo) / ingresos) * 100);
}

/** Regla de la alerta de reabastecimiento: stock en el punto de reorden o por debajo. */
function necesitaReabastecer(stockActual, stockMinimo) {
  return stockActual <= stockMinimo;
}

module.exports = {
  redondear,
  costoPromedioPonderado,
  gananciaUnitaria,
  margenPorcentaje,
  necesitaReabastecer,
};
