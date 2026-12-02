// Gestión de tiendas (sedes). Es lo que permite crecer de una tienda de barrio a varias sedes.
const { pool } = require('../config/db');
const { texto } = require('../utils/validaciones');

async function listar() {
  const [filas] = await pool.query(
    'SELECT id, nombre, ciudad, direccion FROM tiendas WHERE activa = 1 ORDER BY nombre',
  );
  return filas;
}

async function crear(cuerpo) {
  const nombre = texto(cuerpo.nombre, 'nombre', { max: 100 });
  const ciudad = texto(cuerpo.ciudad, 'ciudad', { max: 60, obligatorio: false }) ?? 'Bogotá';
  const direccion = texto(cuerpo.direccion, 'dirección', { max: 150, obligatorio: false });

  const [resultado] = await pool.query(
    'INSERT INTO tiendas (nombre, ciudad, direccion) VALUES (?, ?, ?)',
    [nombre, ciudad, direccion],
  );
  return { id: resultado.insertId, nombre, ciudad, direccion };
}

module.exports = { listar, crear };
