// Último eslabón de la cadena: convierte cualquier error en una respuesta JSON ordenada.
// Los errores esperados (ErrorApp) muestran su mensaje; los inesperados se registran en la consola
// del servidor y al cliente solo se le dice "error interno" (no se filtran detalles técnicos).
const { ErrorApp } = require('../utils/errores');

function rutaNoEncontrada(req, res) {
  res.status(404).json({ error: `Ruta no encontrada: ${req.method} ${req.originalUrl}` });
}

// Express reconoce un manejador de errores porque tiene 4 parámetros (el primero es el error).
// eslint-disable-next-line no-unused-vars
function manejadorErrores(error, req, res, next) {
  if (error instanceof ErrorApp) {
    return res.status(error.estado).json({ error: error.message });
  }
  if (error.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'El cuerpo de la petición no es un JSON válido.' });
  }

  // Errores de MySQL que sí se pueden explicar al usuario
  if (error.code === 'ER_DUP_ENTRY') {
    return res.status(409).json({ error: 'Ya existe un registro con ese valor único (por ejemplo, el código del producto).' });
  }
  if (error.code === 'ER_NO_REFERENCED_ROW_2') {
    return res.status(400).json({ error: 'Uno de los datos hace referencia a un registro que no existe.' });
  }
  if (['ER_CHECK_CONSTRAINT_VIOLATED', 'ER_CONSTRAINT_FAILED'].includes(error.code)) {
    return res.status(400).json({ error: 'Un dato incumple una regla de la base de datos (por ejemplo, valores negativos).' });
  }

  console.error('[ERROR]', error);
  return res.status(500).json({ error: 'Error interno del servidor.' });
}

module.exports = { rutaNoEncontrada, manejadorErrores };
