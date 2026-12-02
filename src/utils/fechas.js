// Manejo del rango de fechas de los reportes. Si el usuario no indica nada, se usa el mes en curso.
const { ErrorApp } = require('./errores');
const { fecha } = require('./validaciones');

const dosDigitos = (n) => String(n).padStart(2, '0');
const formatear = (d) => `${d.getFullYear()}-${dosDigitos(d.getMonth() + 1)}-${dosDigitos(d.getDate())}`;

const hoy = () => formatear(new Date());
const inicioDeMes = () => {
  const ahora = new Date();
  return formatear(new Date(ahora.getFullYear(), ahora.getMonth(), 1));
};

/** Devuelve { desde, hasta } validados a partir de los parámetros de la URL (?desde=...&hasta=...). */
function rangoDeConsulta(consulta) {
  const desde = fecha(consulta.desde, 'desde') ?? inicioDeMes();
  const hasta = fecha(consulta.hasta, 'hasta') ?? hoy();
  if (desde > hasta) throw new ErrorApp('La fecha "desde" no puede ser posterior a la fecha "hasta".');
  return { desde, hasta };
}

module.exports = { hoy, inicioDeMes, rangoDeConsulta };
