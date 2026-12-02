// Validaciones de los datos que llegan del navegador. Nunca se confía en lo que envía el cliente:
// cada función revisa el dato y devuelve el valor ya limpio, o lanza un ErrorApp 400 con un
// mensaje claro en español.
const { ErrorApp } = require('./errores');
const { redondear } = require('./calculos');

const estaVacio = (valor) => valor === undefined || valor === null || valor === '';

function texto(valor, campo, { max = 255, obligatorio = true } = {}) {
  const limpio = typeof valor === 'string' ? valor.trim() : '';
  if (!limpio) {
    if (obligatorio) throw new ErrorApp(`El campo "${campo}" es obligatorio.`);
    return null;
  }
  if (limpio.length > max) throw new ErrorApp(`El campo "${campo}" admite máximo ${max} caracteres.`);
  return limpio;
}

function numero(valor, campo) {
  if (typeof valor !== 'number' && typeof valor !== 'string') {
    throw new ErrorApp(`El campo "${campo}" debe ser numérico.`);
  }
  const convertido = Number(valor);
  if (!Number.isFinite(convertido)) throw new ErrorApp(`El campo "${campo}" debe ser numérico.`);
  return convertido;
}

function entero(valor, campo, { min = 0, max = 2_000_000_000, obligatorio = true } = {}) {
  if (estaVacio(valor)) {
    if (obligatorio) throw new ErrorApp(`El campo "${campo}" es obligatorio.`);
    return null;
  }
  const convertido = numero(valor, campo);
  if (!Number.isInteger(convertido) || convertido < min || convertido > max) {
    throw new ErrorApp(`El campo "${campo}" debe ser un número entero entre ${min} y ${max}.`);
  }
  return convertido;
}

function dinero(valor, campo, { min = 0, obligatorio = true } = {}) {
  if (estaVacio(valor)) {
    if (obligatorio) throw new ErrorApp(`El campo "${campo}" es obligatorio.`);
    return null;
  }
  const convertido = redondear(numero(valor, campo));
  if (convertido < min || convertido > 9_999_999_999) {
    throw new ErrorApp(`El campo "${campo}" debe estar entre ${min} y 9.999.999.999.`);
  }
  return convertido;
}

/** Fecha en formato AAAA-MM-DD que además exista en el calendario (rechaza 2026-02-31). */
function fecha(valor, campo, { obligatorio = false } = {}) {
  if (estaVacio(valor)) {
    if (obligatorio) throw new ErrorApp(`El campo "${campo}" es obligatorio.`);
    return null;
  }
  const cumpleFormato = typeof valor === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(valor);
  const existe = cumpleFormato && new Date(`${valor}T00:00:00Z`).toISOString().startsWith(valor);
  if (!existe) throw new ErrorApp(`El campo "${campo}" debe ser una fecha válida (AAAA-MM-DD).`);
  return valor;
}

/** El valor debe estar dentro de una lista de opciones permitidas; si falta, usa `porDefecto`. */
function opcion(valor, campo, permitidas, porDefecto) {
  if (estaVacio(valor)) return porDefecto;
  if (!permitidas.includes(valor)) {
    throw new ErrorApp(`El campo "${campo}" debe ser uno de: ${permitidas.join(', ')}.`);
  }
  return valor;
}

/** Lista no vacía (con tope) de renglones, por ejemplo los productos de una venta. */
function lista(valor, campo, { max = 100 } = {}) {
  if (!Array.isArray(valor) || valor.length === 0) {
    throw new ErrorApp(`Debes enviar al menos un elemento en "${campo}".`);
  }
  if (valor.length > max) throw new ErrorApp(`"${campo}" admite máximo ${max} elementos.`);
  return valor;
}

module.exports = { texto, entero, dinero, fecha, opcion, lista };
