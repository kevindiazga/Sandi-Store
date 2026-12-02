// Las rutas solo declaran "qué URL + qué método HTTP llama a qué controlador".
const { Router } = require('express');
const controlador = require('../controllers/tiendas.controller');

const router = Router();
router.get('/', controlador.listar);
router.post('/', controlador.crear);

module.exports = router;
