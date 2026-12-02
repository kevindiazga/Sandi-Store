// Categorías del catálogo (cada tienda maneja las suyas).
const { pool } = require('../config/db');
const { texto } = require('../utils/validaciones');

async function listar(tiendaId) {
  const [filas] = await pool.query(
    'SELECT id, nombre FROM categorias WHERE tienda_id = ? ORDER BY nombre',
    [tiendaId],
  );
  return filas;
}

async function crear(tiendaId, cuerpo) {
  const nombre = texto(cuerpo.nombre, 'nombre', { max: 60 });
  const [resultado] = await pool.query(
    'INSERT INTO categorias (tienda_id, nombre) VALUES (?, ?)',
    [tiendaId, nombre],
  );
  return { id: resultado.insertId, nombre };
}

module.exports = { listar, crear };
