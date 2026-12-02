// Punto de entrada: verifica la conexión con MySQL y pone el servidor a escuchar.
const app = require('./app');
const { pool } = require('./config/db');
const { puerto, db } = require('./config/env');

async function iniciar() {
  try {
    await pool.query('SELECT 1');
  } catch (error) {
    console.error(`No se pudo conectar a MySQL (${db.host}:${db.port}, base "${db.database}").`);
    console.error('Revisa que MySQL esté encendido, que hayas ejecutado database/schema.sql y los datos de tu archivo .env.');
    console.error(`Detalle: ${error.message}`);
    process.exit(1);
  }

  const servidor = app.listen(puerto, () => {
    console.log(`Sandi Store en funcionamiento: http://localhost:${puerto}`);
  });

  // Cierre ordenado con Ctrl+C: primero deja de recibir peticiones y luego cierra las conexiones.
  process.on('SIGINT', () => {
    servidor.close(async () => {
      await pool.end();
      process.exit(0);
    });
  });
}

iniciar();
