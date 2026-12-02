// Gastos operativos del negocio. Junto con la ganancia bruta de las ventas permiten
// calcular la utilidad neta (ver reportes.service.js).
const { pool } = require('../config/db');
const { texto, dinero, fecha, opcion } = require('../utils/validaciones');
const { hoy, rangoDeConsulta } = require('../utils/fechas');

const CATEGORIAS = ['arriendo', 'servicios', 'nomina', 'transporte', 'otros'];

async function registrar(tiendaId, cuerpo) {
  const concepto = texto(cuerpo.concepto, 'concepto', { max: 100 });
  const categoria = opcion(cuerpo.categoria, 'categoría', CATEGORIAS, 'otros');
  const monto = dinero(cuerpo.monto, 'monto', { min: 0.01 });
  const fechaGasto = fecha(cuerpo.fecha, 'fecha') ?? hoy();

  const [resultado] = await pool.query(
    'INSERT INTO gastos (tienda_id, concepto, categoria, monto, fecha) VALUES (?, ?, ?, ?, ?)',
    [tiendaId, concepto, categoria, monto, fechaGasto],
  );
  return { id: resultado.insertId, concepto, categoria, monto, fecha: fechaGasto };
}

async function listar(tiendaId, consulta = {}) {
  const { desde, hasta } = rangoDeConsulta(consulta);
  const [filas] = await pool.query(
    `SELECT id, concepto, categoria, monto, fecha
       FROM gastos
      WHERE tienda_id = ? AND fecha BETWEEN ? AND ?
      ORDER BY fecha DESC, id DESC`,
    [tiendaId, desde, hasta],
  );
  return filas;
}

module.exports = { registrar, listar };
