// Error "esperado" de la aplicación: lleva el código HTTP que se debe responder.
// Los servicios lo lanzan (throw) y el middleware de errores lo convierte en respuesta JSON.
class ErrorApp extends Error {
  constructor(mensaje, estado = 400) {
    super(mensaje);
    this.name = 'ErrorApp';
    this.estado = estado;
  }
}

module.exports = {
  ErrorApp,
  noEncontrado: (mensaje) => new ErrorApp(mensaje, 404),
  conflicto: (mensaje) => new ErrorApp(mensaje, 409),
};
