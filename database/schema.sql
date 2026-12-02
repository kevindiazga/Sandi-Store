-- =============================================================================
-- SANDI STORE · Esquema de base de datos (MySQL 8 / MariaDB 10.5+)
-- Semillero de Investigación UNIMINUTO · Autor: Kevin Santiago Diaz Garnica
--
-- Cómo ejecutarlo:   mysql -u root -p < database/schema.sql
--
-- Decisiones de diseño (se explican en la justificación del stack):
--   1. Multi-tienda desde el día 1: casi todas las tablas llevan tienda_id.
--      Pasar de una tienda a varias sedes no exige cambiar el modelo.
--   2. El stock vive en productos.stock_actual y cada cambio queda registrado en
--      movimientos_inventario (kardex): se puede auditar de dónde salió cada cifra.
--   3. Las ventas guardan una "foto" del costo y del precio del momento
--      (venta_detalle.costo_unitario / precio_unitario). Así la ganancia histórica
--      no cambia cuando después se modifica un precio o un costo.
--   4. El costo del producto se maneja por costo promedio ponderado.
--   5. Dinero en DECIMAL (nunca FLOAT) para evitar errores de redondeo.
--   6. Las reglas básicas (stock >= 0, precios >= 0) también se imponen con CHECK,
--      como segunda línea de defensa detrás de las validaciones del backend.
-- =============================================================================

SET NAMES utf8mb4;

CREATE DATABASE IF NOT EXISTS sandi_store
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE sandi_store;

-- -----------------------------------------------------------------------------
-- TIENDAS: cada sede o negocio. Hoy existe una (Sandi Store); mañana pueden ser varias.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS tiendas (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  nombre     VARCHAR(100) NOT NULL,
  ciudad     VARCHAR(60)  NOT NULL DEFAULT 'Bogotá',
  direccion  VARCHAR(150) NULL,
  activa     TINYINT(1)   NOT NULL DEFAULT 1,
  creada_en  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_tiendas_nombre (nombre)
) ENGINE=InnoDB;

-- -----------------------------------------------------------------------------
-- CATEGORIAS: agrupan el catálogo (camisetas, conjuntos, pantalones...).
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS categorias (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  tienda_id  INT UNSIGNED NOT NULL,
  nombre     VARCHAR(60)  NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_categorias_tienda_nombre (tienda_id, nombre),
  CONSTRAINT fk_categorias_tienda FOREIGN KEY (tienda_id) REFERENCES tiendas (id)
) ENGINE=InnoDB;

-- -----------------------------------------------------------------------------
-- PRODUCTOS: catálogo + existencias.
-- Cada combinación prenda/talla/color es un producto con su propio código (SKU).
-- stock_minimo funciona como punto de reorden: si stock_actual <= stock_minimo
-- el producto aparece en las alertas de reabastecimiento.
-- No se borra nunca un producto: se desactiva (activo = 0) para conservar el historial.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS productos (
  id             INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  tienda_id      INT UNSIGNED  NOT NULL,
  categoria_id   INT UNSIGNED  NULL,
  codigo         VARCHAR(40)   NOT NULL,
  nombre         VARCHAR(120)  NOT NULL,
  descripcion    VARCHAR(255)  NULL,
  talla          VARCHAR(20)   NULL,
  color          VARCHAR(30)   NULL,
  costo_promedio DECIMAL(12,2) NOT NULL DEFAULT 0,
  precio_venta   DECIMAL(12,2) NOT NULL,
  stock_actual   INT           NOT NULL DEFAULT 0,
  stock_minimo   INT           NOT NULL DEFAULT 0,
  activo         TINYINT(1)    NOT NULL DEFAULT 1,
  creado_en      TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  actualizado_en TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_productos_tienda_codigo (tienda_id, codigo),
  KEY idx_productos_tienda_nombre (tienda_id, nombre),
  CONSTRAINT fk_productos_tienda    FOREIGN KEY (tienda_id)    REFERENCES tiendas (id),
  CONSTRAINT fk_productos_categoria FOREIGN KEY (categoria_id) REFERENCES categorias (id)
    ON DELETE SET NULL,
  CONSTRAINT ck_productos_costo  CHECK (costo_promedio >= 0),
  CONSTRAINT ck_productos_precio CHECK (precio_venta  >= 0),
  CONSTRAINT ck_productos_stock  CHECK (stock_actual  >= 0),
  CONSTRAINT ck_productos_minimo CHECK (stock_minimo  >= 0)
) ENGINE=InnoDB;

-- -----------------------------------------------------------------------------
-- COMPRAS (entradas de mercancía) y su detalle.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS compras (
  id         INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  tienda_id  INT UNSIGNED  NOT NULL,
  proveedor  VARCHAR(100)  NULL,
  fecha      DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  total      DECIMAL(12,2) NOT NULL,
  notas      VARCHAR(255)  NULL,
  PRIMARY KEY (id),
  KEY idx_compras_tienda_fecha (tienda_id, fecha),
  CONSTRAINT fk_compras_tienda FOREIGN KEY (tienda_id) REFERENCES tiendas (id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS compra_detalle (
  id             INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  compra_id      INT UNSIGNED  NOT NULL,
  producto_id    INT UNSIGNED  NOT NULL,
  cantidad       INT           NOT NULL,
  costo_unitario DECIMAL(12,2) NOT NULL,
  subtotal       DECIMAL(12,2) NOT NULL,
  PRIMARY KEY (id),
  CONSTRAINT fk_compra_detalle_compra   FOREIGN KEY (compra_id)   REFERENCES compras (id)
    ON DELETE CASCADE,
  CONSTRAINT fk_compra_detalle_producto FOREIGN KEY (producto_id) REFERENCES productos (id),
  CONSTRAINT ck_compra_detalle_cantidad CHECK (cantidad > 0),
  CONSTRAINT ck_compra_detalle_costo    CHECK (costo_unitario >= 0)
) ENGINE=InnoDB;

-- -----------------------------------------------------------------------------
-- VENTAS y su detalle.
-- costo_total y costo_unitario son la "foto" del costo en el momento de vender.
-- Ganancia de una venta = total - costo_total.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS ventas (
  id          INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  tienda_id   INT UNSIGNED  NOT NULL,
  fecha       DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  metodo_pago ENUM('efectivo','transferencia','otro') NOT NULL DEFAULT 'efectivo',
  total       DECIMAL(12,2) NOT NULL,
  costo_total DECIMAL(12,2) NOT NULL,
  notas       VARCHAR(255)  NULL,
  PRIMARY KEY (id),
  KEY idx_ventas_tienda_fecha (tienda_id, fecha),
  CONSTRAINT fk_ventas_tienda FOREIGN KEY (tienda_id) REFERENCES tiendas (id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS venta_detalle (
  id              INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  venta_id        INT UNSIGNED  NOT NULL,
  producto_id     INT UNSIGNED  NOT NULL,
  cantidad        INT           NOT NULL,
  precio_unitario DECIMAL(12,2) NOT NULL,
  costo_unitario  DECIMAL(12,2) NOT NULL,
  subtotal        DECIMAL(12,2) NOT NULL,
  PRIMARY KEY (id),
  KEY idx_venta_detalle_producto (producto_id),
  CONSTRAINT fk_venta_detalle_venta    FOREIGN KEY (venta_id)    REFERENCES ventas (id)
    ON DELETE CASCADE,
  CONSTRAINT fk_venta_detalle_producto FOREIGN KEY (producto_id) REFERENCES productos (id),
  CONSTRAINT ck_venta_detalle_cantidad CHECK (cantidad > 0),
  CONSTRAINT ck_venta_detalle_precio   CHECK (precio_unitario >= 0)
) ENGINE=InnoDB;

-- -----------------------------------------------------------------------------
-- MOVIMIENTOS_INVENTARIO (kardex): bitácora de cada entrada o salida de stock.
-- cantidad es con signo: positiva = entra, negativa = sale.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS movimientos_inventario (
  id              INT UNSIGNED NOT NULL AUTO_INCREMENT,
  tienda_id       INT UNSIGNED NOT NULL,
  producto_id     INT UNSIGNED NOT NULL,
  tipo            ENUM('compra','venta','ajuste') NOT NULL,
  cantidad        INT          NOT NULL,
  stock_resultante INT         NOT NULL,
  referencia_id   INT UNSIGNED NULL,          -- id de la compra o de la venta que lo originó
  nota            VARCHAR(255) NULL,
  fecha           DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_movimientos_producto_fecha (producto_id, fecha),
  CONSTRAINT fk_movimientos_tienda   FOREIGN KEY (tienda_id)   REFERENCES tiendas (id),
  CONSTRAINT fk_movimientos_producto FOREIGN KEY (producto_id) REFERENCES productos (id)
) ENGINE=InnoDB;

-- -----------------------------------------------------------------------------
-- GASTOS operativos (arriendo, servicios, transporte...). Se restan de la ganancia
-- bruta para obtener la utilidad neta.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS gastos (
  id         INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  tienda_id  INT UNSIGNED  NOT NULL,
  concepto   VARCHAR(100)  NOT NULL,
  categoria  ENUM('arriendo','servicios','nomina','transporte','otros') NOT NULL DEFAULT 'otros',
  monto      DECIMAL(12,2) NOT NULL,
  fecha      DATE          NOT NULL,
  PRIMARY KEY (id),
  KEY idx_gastos_tienda_fecha (tienda_id, fecha),
  CONSTRAINT fk_gastos_tienda FOREIGN KEY (tienda_id) REFERENCES tiendas (id),
  CONSTRAINT ck_gastos_monto  CHECK (monto > 0)
) ENGINE=InnoDB;

-- -----------------------------------------------------------------------------
-- VISTA de alertas de reabastecimiento: productos activos cuyo stock llegó al mínimo.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE VIEW v_alertas_reabastecimiento AS
SELECT
  p.id,
  p.tienda_id,
  p.codigo,
  p.nombre,
  p.talla,
  p.color,
  p.stock_actual,
  p.stock_minimo,
  (p.stock_minimo - p.stock_actual)                   AS faltante,
  CASE WHEN p.stock_actual = 0 THEN 'agotado' ELSE 'bajo' END AS nivel
FROM productos p
WHERE p.activo = 1
  AND p.stock_actual <= p.stock_minimo;
