// Configuración centralizada: lee el archivo .env una sola vez y expone valores ya convertidos.
// Ningún otro módulo lee process.env directamente, así es fácil saber qué se puede configurar.
require('dotenv').config();

function aEntero(valor, porDefecto) {
  const numero = Number.parseInt(valor, 10);
  return Number.isNaN(numero) ? porDefecto : numero;
}

module.exports = {
  puerto: aEntero(process.env.PORT, 3000),
  tiendaPorDefecto: aEntero(process.env.TIENDA_POR_DEFECTO, 1),
  db: {
    host: process.env.DB_HOST || 'localhost',
    port: aEntero(process.env.DB_PORT, 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'sandi_store',
  },
};
