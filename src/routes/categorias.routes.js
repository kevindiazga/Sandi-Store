const { Router } = require('express');
const controlador = require('../controllers/categorias.controller');

const router = Router();
router.get('/', controlador.listar);
router.post('/', controlador.crear);

module.exports = router;
