// Configuración de la aplicación Express: qué middlewares usa y a qué módulo envía cada ruta.
// Separado de server.js (que solo arranca el puerto) para poder probar la app sin levantar el servidor.
const path = require('node:path');
const express = require('express');

const { pool } = require('./config/db');
const resolverTienda = require('./middlewares/tienda');
const { rutaNoEncontrada, manejadorErrores } = require('./middlewares/errores');

const app = express();
app.disable('x-powered-by');                 // no anunciar la tecnología del servidor
app.use(express.json({ limit: '100kb' }));   // convierte el cuerpo JSON de las peticiones en req.body
app.use(express.static(path.join(__dirname, '..', 'public'))); // sirve el frontend (HTML, CSS, JS)

// --- Rutas que no dependen de una tienda ---
app.get('/api/salud', async (req, res) => {
  await pool.query('SELECT 1');
  res.json({ estado: 'ok', base_de_datos: 'conectada' });
});
app.use('/api/tiendas', require('./routes/tiendas.routes'));

// --- Desde aquí, toda petición debe indicar la tienda (req.tiendaId) ---
app.use('/api', resolverTienda);
app.use('/api/categorias', require('./routes/categorias.routes'));
app.use('/api/productos', require('./routes/productos.routes'));
app.use('/api/compras', require('./routes/compras.routes'));
app.use('/api/ventas', require('./routes/ventas.routes'));
app.use('/api/gastos', require('./routes/gastos.routes'));
app.use('/api/reportes', require('./routes/reportes.routes'));

app.use('/api', rutaNoEncontrada);
app.use(manejadorErrores);

module.exports = app;
