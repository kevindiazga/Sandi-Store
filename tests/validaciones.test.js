// Pruebas de las validaciones de entrada (lo que llega del navegador nunca se da por bueno).
const test = require('node:test');
const assert = require('node:assert/strict');
const { texto, entero, dinero, fecha, opcion, lista } = require('../src/utils/validaciones');
const { ErrorApp } = require('../src/utils/errores');

test('texto: recorta espacios y rechaza vacíos o demasiado largos', () => {
  assert.equal(texto('  Camiseta ', 'nombre'), 'Camiseta');
  assert.throws(() => texto('   ', 'nombre'), ErrorApp);
  assert.throws(() => texto('x'.repeat(11), 'nombre', { max: 10 }), ErrorApp);
  assert.equal(texto('', 'nota', { obligatorio: false }), null);
});

test('entero: acepta números y textos numéricos enteros dentro del rango', () => {
  assert.equal(entero('5', 'cantidad', { min: 1 }), 5);
  assert.throws(() => entero(1.5, 'cantidad'), ErrorApp);
  assert.throws(() => entero(-1, 'cantidad'), ErrorApp);
  assert.throws(() => entero('abc', 'cantidad'), ErrorApp);
  assert.throws(() => entero(true, 'cantidad'), ErrorApp);
});

test('dinero: redondea a 2 decimales y rechaza negativos', () => {
  assert.equal(dinero('1234.567', 'precio'), 1234.57);
  assert.throws(() => dinero(-5, 'precio'), ErrorApp);
});

test('fecha: exige AAAA-MM-DD y que exista en el calendario', () => {
  assert.equal(fecha('2026-11-20', 'fecha'), '2026-11-20');
  assert.throws(() => fecha('2026-02-31', 'fecha'), ErrorApp);
  assert.throws(() => fecha('20-11-2026', 'fecha'), ErrorApp);
  assert.equal(fecha(undefined, 'fecha'), null);
});

test('opcion y lista', () => {
  assert.equal(opcion(undefined, 'pago', ['efectivo', 'otro'], 'efectivo'), 'efectivo');
  assert.throws(() => opcion('bitcoin', 'pago', ['efectivo', 'otro'], 'efectivo'), ErrorApp);
  assert.throws(() => lista([], 'items'), ErrorApp);
  assert.deepEqual(lista([1], 'items'), [1]);
});
