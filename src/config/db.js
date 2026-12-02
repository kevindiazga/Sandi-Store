// Conexión a MySQL mediante un "pool": un grupo de conexiones reutilizables.
// Evita abrir y cerrar una conexión en cada petición y limita la carga sobre la base de datos.
const mysql = require('mysql2/promise');
const { db } = require('./env');

const pool = mysql.createPool({
  ...db,
  charset: 'utf8mb4',
  waitForConnections: true,
  connectionLimit: 10,
  decimalNumbers: true, // los DECIMAL llegan como número (si no, mysql2 los entrega como texto)
  dateStrings: true,    // las fechas llegan como texto 'AAAA-MM-DD HH:MM:SS' (sin conversiones de zona horaria)
});

/**
 * Ejecuta `trabajo` dentro de una transacción.
 * Si todo sale bien se confirma (COMMIT); si algo falla se deshace todo (ROLLBACK).
 * Es lo que garantiza que una venta nunca quede "a medias": o se guarda completa
 * (encabezado, detalle, stock y kardex) o no se guarda nada.
 */
async function transaccion(trabajo) {
  const conexion = await pool.getConnection();
  try {
    await conexion.beginTransaction();
    const resultado = await trabajo(conexion);
    await conexion.commit();
    return resultado;
  } catch (error) {
    await conexion.rollback();
    throw error;
  } finally {
    conexion.release();
  }
}

module.exports = { pool, transaccion };
