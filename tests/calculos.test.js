// Pruebas unitarias de las fórmulas del negocio. Se ejecutan con:  npm test
// Sirven como evidencia para el Plan de Pruebas (Fase 5): cada fórmula tiene casos con resultado esperado.
const test = require('node:test');
const assert = require('node:assert/strict');
const {
  redondear,
  costoPromedioPonderado,
  gananciaUnitaria,
  margenPorcentaje,
  necesitaReabastecer,
} = require('../src/utils/calculos');

test('redondear elimina residuos de punto flotante', () => {
  assert.equal(redondear(0.1 + 0.2), 0.3);
  assert.equal(redondear(10.005), 10.01);
});

test('costo promedio ponderado: 10 u a 28.000 + 10 u a 32.000 = 30.000', () => {
  assert.equal(costoPromedioPonderado(10, 28000, 10, 32000), 30000);
});

test('costo promedio ponderado: sin stock previo el costo es el de la compra', () => {
  assert.equal(costoPromedioPonderado(0, 0, 10, 60000), 60000);
});

test('costo promedio ponderado: cantidades distintas pesan distinto', () => {
  // (3 × 20.000 + 1 × 40.000) / 4 = 25.000
  assert.equal(costoPromedioPonderado(3, 20000, 1, 40000), 25000);
});

test('ganancia unitaria = precio de venta − costo', () => {
  assert.equal(gananciaUnitaria(65000, 28000), 37000);
});

test('margen porcentual sobre ventas', () => {
  assert.equal(margenPorcentaje(65000, 28000), 56.92);
  assert.equal(margenPorcentaje(100, 100), 0);
});

test('margen porcentual con ingresos en cero devuelve 0 (sin dividir por cero)', () => {
  assert.equal(margenPorcentaje(0, 0), 0);
});

test('alerta de reabastecimiento: stock igual o menor al mínimo', () => {
  assert.equal(necesitaReabastecer(4, 4), true);
  assert.equal(necesitaReabastecer(3, 4), true);
  assert.equal(necesitaReabastecer(5, 4), false);
});
