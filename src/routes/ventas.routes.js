const { Router } = require('express');
const controlador = require('../controllers/ventas.controller');

const router = Router();
router.get('/', controlador.listar);
router.post('/', controlador.registrar);
router.get('/:id', controlador.obtener);

module.exports = router;
