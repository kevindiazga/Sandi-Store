# Sandi Store · Sistema de inventario, ventas y finanzas

Aplicación web para gestionar el catálogo, el inventario, las compras, las ventas y la rentabilidad de **Sandi Store** (Bogotá). Está diseñada para crecer de una tienda a varias sedes sin rehacer el sistema.

Proyecto del **Semillero de Investigación — UNIMINUTO** (práctica profesional, Ingeniería de Sistemas).
Autor: Kevin Santiago Diaz Garnica · Tutor del semillero: PhD. Luis Manuel Palmera.

**Versión actual: 0.1.0 — prototipo funcional inicial.**

## Qué hace hoy

- **Catálogo:** productos con código (SKU), talla, color, categoría, costo, precio, margen y stock mínimo.
- **Compras:** suman stock y recalculan el costo promedio ponderado.
- **Ventas:** descuentan stock y guardan el costo del momento para calcular la ganancia real de cada venta.
- **Alertas de reabastecimiento:** productos cuyo stock llegó al mínimo (punto de reorden).
- **Finanzas básicas:** ingresos, costo de ventas, ganancia bruta, gastos, utilidad neta y valor del inventario.
- **Rentabilidad por producto:** qué productos dejan más ganancia.
- **Kardex:** historial de cada entrada y salida de stock.
- **Multi-tienda:** todos los datos pertenecen a una tienda; se puede cambiar de tienda desde la pantalla.

## Tecnologías

| Capa | Tecnología |
|---|---|
| Backend | Node.js + Express 5 |
| Base de datos | MySQL 8 (InnoDB) — compatible con MariaDB 10.5+ |
| Frontend | HTML + CSS + JavaScript (sin frameworks) |
| Pruebas | Ejecutor de pruebas integrado de Node (`node:test`) |

## Instalación

Requisitos: **Node.js 20 o superior** y **MySQL 8** (o MariaDB) en funcionamiento.

```bash
# 1. Instalar dependencias
npm install

# 2. Configurar la conexión (copia el ejemplo y pon tu contraseña de MySQL en DB_PASSWORD)
cp .env.example .env

# 3. Crear la base de datos y cargar los datos de demostración
mysql -u root -p < database/schema.sql
mysql -u root -p < database/seed.sql

# 4. Iniciar
npm start
```

Abre **http://localhost:3000**. Para desarrollo con reinicio automático: `npm run dev`.
Para ejecutar las pruebas: `npm test`.

## Estructura de carpetas

```
sandi-store/
├── database/
│   ├── schema.sql          Modelo de datos (tablas, restricciones, vista de alertas)
│   └── seed.sql            Datos de demostración (no son datos reales)
├── src/
│   ├── server.js           Arranque: conecta a MySQL y abre el puerto
│   ├── app.js              Configuración de Express y mapa de rutas
│   ├── config/             Variables de entorno y pool de conexiones (con transacciones)
│   ├── routes/             URL + método HTTP → controlador
│   ├── controllers/        Capa HTTP: leen la petición y devuelven la respuesta
│   ├── services/           Reglas de negocio y consultas SQL
│   ├── middlewares/        Selección de tienda y manejo central de errores
│   └── utils/              Fórmulas (calculos), validaciones, fechas, errores
├── public/
│   ├── index.html          Estructura de la interfaz
│   ├── css/styles.css      Diseño y colores de la marca
│   └── js/app.js           Lógica del navegador (consume la API)
└── tests/                  Pruebas unitarias
```

**Flujo de una petición:** navegador → `routes` → `controllers` → `services` → MySQL → respuesta JSON.

## API (resumen)

Todas las rutas, salvo `/api/tiendas` y `/api/salud`, usan la cabecera `X-Tienda-Id` (por defecto, tienda 1).

| Método | Ruta | Descripción |
|---|---|---|
| GET / POST | `/api/tiendas` | Listar / crear tiendas |
| GET / POST | `/api/categorias` | Listar / crear categorías |
| GET / POST | `/api/productos` | Listar (`?buscar=`, `?solo_alertas=true`) / crear |
| GET / PUT / DELETE | `/api/productos/:id` | Consultar / editar / retirar del catálogo |
| POST | `/api/productos/:id/ajuste` | Ajuste por conteo físico (`stock_real`, `motivo`) |
| GET | `/api/productos/:id/kardex` | Historial de movimientos |
| GET / POST | `/api/compras` | Listar / registrar compra (`items: [{producto_id, cantidad, costo_unitario}]`) |
| GET / POST | `/api/ventas` | Listar / registrar venta (`items: [{producto_id, cantidad, precio_unitario?}]`) |
| GET / POST | `/api/gastos` | Listar / registrar gastos |
| GET | `/api/reportes/resumen` | Ingresos, costos, ganancia, gastos, utilidad neta, inventario (`?desde=&hasta=`) |
| GET | `/api/reportes/rentabilidad-productos` | Ganancia y margen por producto |
| GET | `/api/reportes/alertas` | Productos por reabastecer |

## Reglas de negocio clave

1. **Una venta es atómica:** encabezado, detalle, stock y kardex se guardan en una sola transacción; si algo falla, no se guarda nada.
2. **No se vende sin stock:** el producto se bloquea (`SELECT … FOR UPDATE`) mientras se valida, por lo que dos ventas simultáneas no pueden vender la misma unidad.
3. **La ganancia histórica no cambia:** cada venta guarda el costo y el precio del momento.
4. **Costo promedio ponderado:** `(stock × costo actual + cantidad × costo nuevo) / (stock + cantidad)`.
5. **Alerta de reabastecimiento:** `stock_actual <= stock_minimo`.
6. **Utilidad neta** = ganancia bruta − gastos del período.

## Limitaciones conocidas (se abordan en el plan semanal)

- Aún no hay inicio de sesión ni roles; la tienda se elige desde la pantalla (autenticación prevista para la semana 6).
- Sin devoluciones, anulación de ventas ni tabla de proveedores.
- Sin ventas a crédito ("fiado"); al incorporar datos de clientes se aplicará la Ley 1581 de 2012.
- El stock mínimo es manual; el cálculo del punto de reorden a partir de la demanda está previsto para el módulo de alertas.
