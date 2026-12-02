const { Router } = require('express');
const controlador = require('../controllers/reportes.controller');

const router = Router();
router.get('/resumen', controlador.resumen);
router.get('/rentabilidad-productos', controlador.rentabilidad);
router.get('/alertas', controlador.alertas);

module.exports = router;
