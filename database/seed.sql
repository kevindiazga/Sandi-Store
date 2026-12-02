-- =============================================================================
-- SANDI STORE · Datos de demostración (NO son datos reales del negocio)
-- Ejecutar DESPUÉS de schema.sql:   mysql -u root -p < database/seed.sql
-- Los precios y costos son ilustrativos; el inventario real se carga en el diagnóstico.
-- =============================================================================

SET NAMES utf8mb4;

USE sandi_store;

INSERT INTO tiendas (id, nombre, ciudad) VALUES (1, 'Sandi Store', 'Bogotá')
  ON DUPLICATE KEY UPDATE nombre = nombre;

INSERT IGNORE INTO categorias (tienda_id, nombre) VALUES
  (1, 'Camisetas'), (1, 'Conjuntos'), (1, 'Pantalones'), (1, 'Accesorios');

INSERT IGNORE INTO productos
  (tienda_id, categoria_id, codigo, nombre, talla, color, costo_promedio, precio_venta, stock_actual, stock_minimo)
VALUES
  (1, (SELECT id FROM categorias WHERE tienda_id = 1 AND nombre = 'Camisetas'),
      'CAM-001-M-NEG', 'Camiseta oversize', 'M', 'Negro', 28000, 65000, 12, 4),
  (1, (SELECT id FROM categorias WHERE tienda_id = 1 AND nombre = 'Camisetas'),
      'CAM-001-L-NEG', 'Camiseta oversize', 'L', 'Negro', 28000, 65000,  3, 4),
  (1, (SELECT id FROM categorias WHERE tienda_id = 1 AND nombre = 'Camisetas'),
      'CAM-002-M-MOR', 'Camiseta estampada', 'M', 'Morado', 25000, 59000,  8, 3),
  (1, (SELECT id FROM categorias WHERE tienda_id = 1 AND nombre = 'Conjuntos'),
      'CON-001-M-NEG', 'Conjunto deportivo', 'M', 'Negro', 70000, 149000, 5, 2),
  (1, (SELECT id FROM categorias WHERE tienda_id = 1 AND nombre = 'Pantalones'),
      'PAN-001-32-AZU', 'Jean recto', '32', 'Azul', 55000, 119000, 0, 2),
  (1, (SELECT id FROM categorias WHERE tienda_id = 1 AND nombre = 'Accesorios'),
      'ACC-001-UN-NEG', 'Gorra bordada', 'Única', 'Negro', 15000, 39000, 10, 3);

-- El inventario inicial queda registrado en el kardex como un ajuste.
INSERT INTO movimientos_inventario
  (tienda_id, producto_id, tipo, cantidad, stock_resultante, nota)
SELECT p.tienda_id, p.id, 'ajuste', p.stock_actual, p.stock_actual, 'Inventario inicial (datos de demostración)'
FROM productos p
WHERE p.tienda_id = 1
  AND p.stock_actual > 0
  AND NOT EXISTS (SELECT 1 FROM movimientos_inventario m WHERE m.producto_id = p.id);
