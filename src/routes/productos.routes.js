const { Router } = require('express');
const controlador = require('../controllers/productos.controller');

const router = Router();
router.get('/', controlador.listar);
router.post('/', controlador.crear);
router.get('/:id', controlador.obtener);
router.put('/:id', controlador.actualizar);
router.delete('/:id', controlador.desactivar);
router.post('/:id/ajuste', controlador.ajustarStock);
router.get('/:id/kardex', controlador.kardex);

module.exports = router;
