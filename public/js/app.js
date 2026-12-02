/* =============================================================================
   SANDI STORE · Lógica del navegador
   Organización del archivo:
     1. Estado y utilidades        4. Catálogo (productos)
     2. Comunicación con la API    5. Ventas y compras (carritos)
     3. Resumen y reportes         6. Gastos y arranque
   El navegador NUNCA habla con la base de datos: solo llama a la API (/api/...) y
   dibuja las respuestas. Las reglas de negocio viven en el servidor.
   ============================================================================= */
'use strict';

/* ---------------------------------------------------------------------------
   1. ESTADO Y UTILIDADES
   --------------------------------------------------------------------------- */
const estado = {
  tiendaId: 1,
  productos: [],
  categorias: [],
  carritoVenta: [],
  carritoCompra: [],
  productoEnEdicion: null,
  productoEnAjuste: null,
};

const $ = (id) => document.getElementById(id);

const formatoMoneda = new Intl.NumberFormat('es-CO', {
  style: 'currency', currency: 'COP', maximumFractionDigits: 0,
});
const moneda = (valor) => formatoMoneda.format(valor ?? 0);

/** Escapa texto antes de ponerlo en el HTML: evita que un nombre con "<" rompa la página (XSS). */
function esc(valor) {
  return String(valor ?? '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

const dosDigitos = (n) => String(n).padStart(2, '0');
const aISO = (d) => `${d.getFullYear()}-${dosDigitos(d.getMonth() + 1)}-${dosDigitos(d.getDate())}`;
const hoyISO = () => aISO(new Date());
const inicioMesISO = () => { const h = new Date(); return aISO(new Date(h.getFullYear(), h.getMonth(), 1)); };

const nombreCompleto = (p) => [p.nombre, p.talla, p.color].filter(Boolean).join(' · ');
const claseSigno = (n) => (n < 0 ? 'negativo' : 'positivo');

function mostrarMensaje(texto, esError = false) {
  const aviso = document.createElement('div');
  aviso.className = `mensaje${esError ? ' mensaje--error' : ''}`;
  aviso.textContent = texto;
  $('mensajes').appendChild(aviso);
  setTimeout(() => aviso.remove(), esError ? 6000 : 3500);
}

/* ---------------------------------------------------------------------------
   2. COMUNICACIÓN CON LA API
   --------------------------------------------------------------------------- */
async function api(ruta, { metodo = 'GET', cuerpo } = {}) {
  const respuesta = await fetch(`/api${ruta}`, {
    method: metodo,
    headers: { 'Content-Type': 'application/json', 'X-Tienda-Id': String(estado.tiendaId) },
    body: cuerpo ? JSON.stringify(cuerpo) : undefined,
  });
  const datos = await respuesta.json().catch(() => ({})); // un 204 no trae cuerpo
  if (!respuesta.ok) throw new Error(datos.error || 'Ocurrió un error inesperado.');
  return datos;
}

/** Ejecuta una acción y, si falla, muestra el mensaje de error del servidor al usuario. */
async function conAviso(accion) {
  try {
    await accion();
  } catch (error) {
    mostrarMensaje(error.message, true);
  }
}

/* ---------------------------------------------------------------------------
   3. RESUMEN Y REPORTES
   --------------------------------------------------------------------------- */
function tarjeta(titulo, valor, nota = '', extra = '') {
  return `<div class="tarjeta ${extra}">
    <div class="tarjeta__titulo">${esc(titulo)}</div>
    <div class="tarjeta__valor">${valor}</div>
    <div class="tarjeta__nota">${esc(nota)}</div>
  </div>`;
}

async function cargarResumen() {
  const consulta = `desde=${$('resumen-desde').value}&hasta=${$('resumen-hasta').value}`;
  const [resumen, alertas, rentabilidad] = await Promise.all([
    api(`/reportes/resumen?${consulta}`),
    api('/reportes/alertas'),
    api(`/reportes/rentabilidad-productos?${consulta}`),
  ]);

  $('tarjetas-resumen').innerHTML = [
    tarjeta('Ingresos por ventas', moneda(resumen.ingresos), `${resumen.num_ventas} ${resumen.num_ventas === 1 ? 'venta' : 'ventas'}`),
    tarjeta('Costo de lo vendido', moneda(resumen.costo_ventas)),
    tarjeta('Ganancia bruta', moneda(resumen.ganancia_bruta), `Margen ${resumen.margen_bruto_pct} %`),
    tarjeta('Gastos', moneda(resumen.gastos)),
    tarjeta('Utilidad neta',
      `<span class="${claseSigno(resumen.utilidad_neta)}">${moneda(resumen.utilidad_neta)}</span>`,
      'Ganancia bruta − gastos', 'tarjeta--destacada'),
    tarjeta('Compras del período', moneda(resumen.compras_del_periodo)),
    tarjeta('Inventario al costo', moneda(resumen.inventario.valor_al_costo),
      `A precio de venta: ${moneda(resumen.inventario.valor_a_precio_venta)}`),
    tarjeta('Productos en alerta', String(resumen.inventario.productos_en_alerta), 'Por reabastecer'),
  ].join('');

  $('lista-alertas').innerHTML = alertas.length === 0
    ? '<li class="suave">Sin alertas: todo el inventario está sobre su mínimo.</li>'
    : alertas.map((a) => `<li>
        <span>${esc(nombreCompleto(a))} <span class="suave">(${esc(a.codigo)})</span></span>
        <span><span class="insignia insignia--${a.nivel}">${a.nivel === 'agotado' ? 'Agotado' : 'Bajo'}</span>
          · stock ${a.stock_actual} / mín. ${a.stock_minimo}</span>
      </li>`).join('');

  $('tabla-rentabilidad').innerHTML = rentabilidad.length === 0
    ? '<tr><td colspan="5" class="vacio">No hay ventas en este período.</td></tr>'
    : rentabilidad.map((r) => `<tr>
        <td>${esc(nombreCompleto(r))}</td>
        <td class="num">${r.unidades}</td>
        <td class="num">${moneda(r.ingresos)}</td>
        <td class="num ${claseSigno(r.ganancia)}">${moneda(r.ganancia)}</td>
        <td class="num">${r.margen_pct} %</td>
      </tr>`).join('');
}

/* ---------------------------------------------------------------------------
   4. CATÁLOGO
   --------------------------------------------------------------------------- */
async function cargarCategorias() {
  estado.categorias = await api('/categorias');
  $('prod-categoria').innerHTML = '<option value="">Sin categoría</option>'
    + estado.categorias.map((c) => `<option value="${c.id}">${esc(c.nombre)}</option>`).join('');
}

async function cargarProductos() {
  const buscar = $('buscar-producto').value.trim();
  estado.productos = await api(`/productos${buscar ? `?buscar=${encodeURIComponent(buscar)}` : ''}`);
  dibujarCatalogo();
  llenarSelectoresDeProducto();
}

function insigniaStock(p) {
  if (p.stock_actual === 0) return '<span class="insignia insignia--agotado">Agotado</span>';
  if (p.en_alerta) return '<span class="insignia insignia--bajo">Bajo</span>';
  return '<span class="insignia insignia--ok">Disponible</span>';
}

function dibujarCatalogo() {
  $('tabla-productos').innerHTML = estado.productos.length === 0
    ? '<tr><td colspan="10" class="vacio">No hay productos. Crea el primero con "+ Nuevo producto".</td></tr>'
    : estado.productos.map((p) => `<tr>
        <td>${esc(p.codigo)}</td>
        <td>${esc(nombreCompleto(p))}</td>
        <td>${esc(p.categoria ?? '—')}</td>
        <td class="num">${moneda(p.costo_promedio)}</td>
        <td class="num">${moneda(p.precio_venta)}</td>
        <td class="num">${p.margen_pct} %</td>
        <td class="num">${p.stock_actual}</td>
        <td class="num">${p.stock_minimo}</td>
        <td>${insigniaStock(p)}</td>
        <td><div class="acciones">
          <button class="btn btn--mini" data-accion="editar" data-id="${p.id}">Editar</button>
          <button class="btn btn--mini" data-accion="ajustar" data-id="${p.id}">Ajustar stock</button>
          <button class="btn btn--mini btn--peligro" data-accion="eliminar" data-id="${p.id}">Quitar</button>
        </div></td>
      </tr>`).join('');
}

function abrirDialogoProducto(producto = null) {
  estado.productoEnEdicion = producto;
  const editando = producto !== null;

  $('dlg-producto-titulo').textContent = editando ? 'Editar producto' : 'Nuevo producto';
  $('prod-codigo').value = producto?.codigo ?? '';
  $('prod-codigo').disabled = editando;           // el código identifica al producto: no se cambia
  $('prod-nombre').value = producto?.nombre ?? '';
  $('prod-categoria').value = producto?.categoria_id ?? '';
  $('prod-talla').value = producto?.talla ?? '';
  $('prod-color').value = producto?.color ?? '';
  $('prod-precio').value = producto?.precio_venta ?? '';
  $('prod-minimo').value = producto?.stock_minimo ?? 0;
  $('prod-costo').value = 0;
  $('prod-stock').value = 0;
  // Costo y stock iniciales solo se piden al crear; después cambian con compras, ventas y ajustes.
  $('grupo-costo').hidden = editando;
  $('grupo-stock').hidden = editando;
  $('dlg-producto').showModal();
}

async function guardarProducto(evento) {
  evento.preventDefault();
  const datos = {
    nombre: $('prod-nombre').value,
    categoria_id: $('prod-categoria').value || null,
    talla: $('prod-talla').value,
    color: $('prod-color').value,
    precio_venta: $('prod-precio').value,
    stock_minimo: $('prod-minimo').value,
  };

  await conAviso(async () => {
    if (estado.productoEnEdicion) {
      await api(`/productos/${estado.productoEnEdicion.id}`, { metodo: 'PUT', cuerpo: datos });
      mostrarMensaje('Producto actualizado.');
    } else {
      await api('/productos', {
        metodo: 'POST',
        cuerpo: { ...datos, codigo: $('prod-codigo').value, costo: $('prod-costo').value, stock_inicial: $('prod-stock').value },
      });
      mostrarMensaje('Producto creado.');
    }
    $('dlg-producto').close();
    await cargarProductos();
  });
}

function abrirDialogoAjuste(producto) {
  estado.productoEnAjuste = producto;
  $('ajuste-producto').textContent = `${nombreCompleto(producto)} — stock en el sistema: ${producto.stock_actual}`;
  $('ajuste-real').value = producto.stock_actual;
  $('ajuste-motivo').value = '';
  $('dlg-ajuste').showModal();
}

async function guardarAjuste(evento) {
  evento.preventDefault();
  await conAviso(async () => {
    await api(`/productos/${estado.productoEnAjuste.id}/ajuste`, {
      metodo: 'POST',
      cuerpo: { stock_real: $('ajuste-real').value, motivo: $('ajuste-motivo').value },
    });
    $('dlg-ajuste').close();
    mostrarMensaje('Stock ajustado.');
    await cargarProductos();
  });
}

async function accionesCatalogo(evento) {
  const boton = evento.target.closest('button[data-accion]');
  if (!boton) return;
  const producto = estado.productos.find((p) => p.id === Number(boton.dataset.id));
  if (!producto) return;

  if (boton.dataset.accion === 'editar') abrirDialogoProducto(producto);
  if (boton.dataset.accion === 'ajustar') abrirDialogoAjuste(producto);
  if (boton.dataset.accion === 'eliminar' && confirm(`¿Quitar "${nombreCompleto(producto)}" del catálogo?`)) {
    await conAviso(async () => {
      await api(`/productos/${producto.id}`, { metodo: 'DELETE' });
      mostrarMensaje('Producto retirado del catálogo (su historial se conserva).');
      await cargarProductos();
    });
  }
}

/* ---------------------------------------------------------------------------
   5. VENTAS Y COMPRAS (carritos)
   --------------------------------------------------------------------------- */
function llenarSelectoresDeProducto() {
  const opciones = (lista) => lista
    .map((p) => `<option value="${p.id}">${esc(p.codigo)} · ${esc(nombreCompleto(p))} (stock ${p.stock_actual})</option>`)
    .join('');

  $('venta-producto').innerHTML = opciones(estado.productos.filter((p) => p.stock_actual > 0))
    || '<option value="">No hay productos con stock</option>';
  $('compra-producto').innerHTML = opciones(estado.productos) || '<option value="">No hay productos</option>';
  sugerirPrecioVenta();
  sugerirCostoCompra();
}

const productoSeleccionado = (idSelector) => estado.productos.find((p) => p.id === Number($(idSelector).value));

function sugerirPrecioVenta() {
  const producto = productoSeleccionado('venta-producto');
  if (producto) $('venta-precio').value = producto.precio_venta;
}
function sugerirCostoCompra() {
  const producto = productoSeleccionado('compra-producto');
  if (producto) $('compra-costo').value = producto.costo_promedio;
}

/* --- Venta --- */
function agregarAVenta() {
  const producto = productoSeleccionado('venta-producto');
  const cantidad = Number($('venta-cantidad').value);
  const precio = Number($('venta-precio').value);
  if (!producto) return mostrarMensaje('Selecciona un producto.', true);
  if (!Number.isInteger(cantidad) || cantidad < 1) return mostrarMensaje('La cantidad debe ser un entero mayor a 0.', true);
  if (!(precio >= 0)) return mostrarMensaje('El precio no es válido.', true);

  const renglon = estado.carritoVenta.find((r) => r.productoId === producto.id);
  const yaEnCarrito = renglon ? renglon.cantidad : 0;
  if (yaEnCarrito + cantidad > producto.stock_actual) {
    return mostrarMensaje(`Solo hay ${producto.stock_actual} unidades disponibles de este producto.`, true);
  }

  if (renglon) {
    renglon.cantidad += cantidad;
    renglon.precio = precio;
  } else {
    estado.carritoVenta.push({
      productoId: producto.id, nombre: nombreCompleto(producto), cantidad, precio, costo: producto.costo_promedio,
    });
  }
  dibujarCarritoVenta();
}

function dibujarCarritoVenta() {
  const carrito = estado.carritoVenta;
  $('carrito-venta').innerHTML = carrito.length === 0
    ? '<tr><td colspan="5" class="vacio">Aún no has agregado productos.</td></tr>'
    : carrito.map((r, i) => `<tr>
        <td>${esc(r.nombre)}</td>
        <td class="num">${r.cantidad}</td>
        <td class="num">${moneda(r.precio)}</td>
        <td class="num">${moneda(r.cantidad * r.precio)}</td>
        <td><button class="btn btn--mini btn--peligro" data-quitar="${i}">✕</button></td>
      </tr>`).join('');

  const total = carrito.reduce((suma, r) => suma + r.cantidad * r.precio, 0);
  const costo = carrito.reduce((suma, r) => suma + r.cantidad * r.costo, 0);
  $('venta-total').textContent = moneda(total);
  $('venta-ganancia').textContent = moneda(total - costo);
}

async function registrarVenta() {
  if (estado.carritoVenta.length === 0) return mostrarMensaje('Agrega al menos un producto.', true);
  await conAviso(async () => {
    const venta = await api('/ventas', {
      metodo: 'POST',
      cuerpo: {
        metodo_pago: $('venta-pago').value,
        items: estado.carritoVenta.map((r) => ({ producto_id: r.productoId, cantidad: r.cantidad, precio_unitario: r.precio })),
      },
    });
    estado.carritoVenta = [];
    dibujarCarritoVenta();
    mostrarMensaje(`Venta #${venta.id} registrada. Ganancia: ${moneda(venta.ganancia)}`);
    await Promise.all([cargarProductos(), cargarVentas()]);
  });
}

async function cargarVentas() {
  const ventas = await api('/ventas?limite=15');
  $('tabla-ventas').innerHTML = ventas.length === 0
    ? '<tr><td colspan="5" class="vacio">Todavía no hay ventas.</td></tr>'
    : ventas.map((v) => `<tr>
        <td>${v.id}</td><td>${esc(v.fecha)}</td><td>${esc(v.metodo_pago)}</td>
        <td class="num">${moneda(v.total)}</td>
        <td class="num ${claseSigno(v.ganancia)}">${moneda(v.ganancia)}</td>
      </tr>`).join('');
}

/* --- Compra --- */
function agregarACompra() {
  const producto = productoSeleccionado('compra-producto');
  const cantidad = Number($('compra-cantidad').value);
  const costo = Number($('compra-costo').value);
  if (!producto) return mostrarMensaje('Selecciona un producto.', true);
  if (!Number.isInteger(cantidad) || cantidad < 1) return mostrarMensaje('La cantidad debe ser un entero mayor a 0.', true);
  if (!(costo >= 0)) return mostrarMensaje('El costo no es válido.', true);

  const renglon = estado.carritoCompra.find((r) => r.productoId === producto.id);
  if (renglon) {
    renglon.cantidad += cantidad;
    renglon.costo = costo;
  } else {
    estado.carritoCompra.push({ productoId: producto.id, nombre: nombreCompleto(producto), cantidad, costo });
  }
  dibujarCarritoCompra();
}

function dibujarCarritoCompra() {
  const carrito = estado.carritoCompra;
  $('carrito-compra').innerHTML = carrito.length === 0
    ? '<tr><td colspan="5" class="vacio">Aún no has agregado productos.</td></tr>'
    : carrito.map((r, i) => `<tr>
        <td>${esc(r.nombre)}</td>
        <td class="num">${r.cantidad}</td>
        <td class="num">${moneda(r.costo)}</td>
        <td class="num">${moneda(r.cantidad * r.costo)}</td>
        <td><button class="btn btn--mini btn--peligro" data-quitar="${i}">✕</button></td>
      </tr>`).join('');
  $('compra-total').textContent = moneda(carrito.reduce((suma, r) => suma + r.cantidad * r.costo, 0));
}

async function registrarCompra() {
  if (estado.carritoCompra.length === 0) return mostrarMensaje('Agrega al menos un producto.', true);
  await conAviso(async () => {
    const compra = await api('/compras', {
      metodo: 'POST',
      cuerpo: {
        proveedor: $('compra-proveedor').value,
        items: estado.carritoCompra.map((r) => ({ producto_id: r.productoId, cantidad: r.cantidad, costo_unitario: r.costo })),
      },
    });
    estado.carritoCompra = [];
    $('compra-proveedor').value = '';
    dibujarCarritoCompra();
    mostrarMensaje(`Compra #${compra.id} registrada por ${moneda(compra.total)}. El stock y el costo promedio se actualizaron.`);
    await Promise.all([cargarProductos(), cargarCompras()]);
  });
}

async function cargarCompras() {
  const compras = await api('/compras?limite=15');
  $('tabla-compras').innerHTML = compras.length === 0
    ? '<tr><td colspan="4" class="vacio">Todavía no hay compras.</td></tr>'
    : compras.map((c) => `<tr>
        <td>${c.id}</td><td>${esc(c.fecha)}</td><td>${esc(c.proveedor ?? '—')}</td>
        <td class="num">${moneda(c.total)}</td>
      </tr>`).join('');
}

/* ---------------------------------------------------------------------------
   6. GASTOS Y ARRANQUE
   --------------------------------------------------------------------------- */
async function cargarGastos() {
  const gastos = await api(`/gastos?desde=${inicioMesISO()}&hasta=${hoyISO()}`);
  $('tabla-gastos').innerHTML = gastos.length === 0
    ? '<tr><td colspan="4" class="vacio">No hay gastos este mes.</td></tr>'
    : gastos.map((g) => `<tr>
        <td>${esc(g.fecha)}</td><td>${esc(g.concepto)}</td><td>${esc(g.categoria)}</td>
        <td class="num">${moneda(g.monto)}</td>
      </tr>`).join('');
  $('gastos-total').textContent = moneda(gastos.reduce((suma, g) => suma + g.monto, 0));
}

async function guardarGasto(evento) {
  evento.preventDefault();
  await conAviso(async () => {
    await api('/gastos', {
      metodo: 'POST',
      cuerpo: {
        concepto: $('gasto-concepto').value,
        categoria: $('gasto-categoria').value,
        monto: $('gasto-monto').value,
        fecha: $('gasto-fecha').value,
      },
    });
    $('form-gasto').reset();
    $('gasto-fecha').value = hoyISO();
    mostrarMensaje('Gasto registrado.');
    await cargarGastos();
  });
}

/* --- Navegación entre secciones --- */
async function cambiarVista(nombre) {
  document.querySelectorAll('.pestana').forEach((b) => b.classList.toggle('activa', b.dataset.vista === nombre));
  document.querySelectorAll('.vista').forEach((s) => s.classList.toggle('activa', s.id === `vista-${nombre}`));

  await conAviso(async () => {
    if (nombre === 'resumen') await cargarResumen();
    if (nombre === 'catalogo') await cargarProductos();
    if (nombre === 'ventas') await Promise.all([cargarProductos(), cargarVentas()]);
    if (nombre === 'compras') await Promise.all([cargarProductos(), cargarCompras()]);
    if (nombre === 'gastos') await cargarGastos();
  });
}

/* --- Tiendas --- */
async function cargarTiendas() {
  const tiendas = await api('/tiendas');
  $('selector-tienda').innerHTML = tiendas
    .map((t) => `<option value="${t.id}">${esc(t.nombre)}</option>`).join('');
  if (!tiendas.some((t) => t.id === estado.tiendaId) && tiendas.length > 0) estado.tiendaId = tiendas[0].id;
  $('selector-tienda').value = String(estado.tiendaId);
}

async function nuevaTienda() {
  const nombre = prompt('Nombre de la nueva tienda o sede:');
  if (!nombre) return;
  await conAviso(async () => {
    const tienda = await api('/tiendas', { metodo: 'POST', cuerpo: { nombre } });
    await cargarTiendas();
    $('selector-tienda').value = String(tienda.id);
    await cambiarTienda(tienda.id);
    mostrarMensaje(`Tienda "${tienda.nombre}" creada.`);
  });
}

async function cambiarTienda(id) {
  estado.tiendaId = Number(id);
  try { localStorage.setItem('sandi_tienda', String(estado.tiendaId)); } catch { /* almacenamiento no disponible */ }
  estado.carritoVenta = [];
  estado.carritoCompra = [];
  dibujarCarritoVenta();
  dibujarCarritoCompra();
  await conAviso(async () => {
    await cargarCategorias();
    await cambiarVista(document.querySelector('.pestana.activa').dataset.vista);
  });
}

/* --- Arranque: conecta cada elemento de la página con su función --- */
function iniciar() {
  let guardada = null;
  try { guardada = localStorage.getItem('sandi_tienda'); } catch { /* sin almacenamiento */ }
  estado.tiendaId = Number(guardada) || 1;

  $('resumen-desde').value = inicioMesISO();
  $('resumen-hasta').value = hoyISO();
  $('gasto-fecha').value = hoyISO();

  $('pestanas').addEventListener('click', (e) => {
    const boton = e.target.closest('.pestana');
    if (boton) cambiarVista(boton.dataset.vista);
  });
  $('selector-tienda').addEventListener('change', (e) => cambiarTienda(e.target.value));
  $('btn-nueva-tienda').addEventListener('click', nuevaTienda);
  $('btn-resumen').addEventListener('click', () => conAviso(cargarResumen));

  $('btn-nuevo-producto').addEventListener('click', () => abrirDialogoProducto());
  $('tabla-productos').addEventListener('click', accionesCatalogo);
  $('form-producto').addEventListener('submit', guardarProducto);
  $('form-ajuste').addEventListener('submit', guardarAjuste);
  document.querySelectorAll('[data-cerrar]').forEach((b) => b.addEventListener('click', () => $(b.dataset.cerrar).close()));

  // Búsqueda con pausa de 300 ms para no llamar a la API en cada tecla
  let temporizador;
  $('buscar-producto').addEventListener('input', () => {
    clearTimeout(temporizador);
    temporizador = setTimeout(() => conAviso(cargarProductos), 300);
  });

  $('venta-producto').addEventListener('change', sugerirPrecioVenta);
  $('btn-agregar-venta').addEventListener('click', agregarAVenta);
  $('btn-registrar-venta').addEventListener('click', registrarVenta);
  $('carrito-venta').addEventListener('click', (e) => {
    const boton = e.target.closest('[data-quitar]');
    if (boton) { estado.carritoVenta.splice(Number(boton.dataset.quitar), 1); dibujarCarritoVenta(); }
  });

  $('compra-producto').addEventListener('change', sugerirCostoCompra);
  $('btn-agregar-compra').addEventListener('click', agregarACompra);
  $('btn-registrar-compra').addEventListener('click', registrarCompra);
  $('carrito-compra').addEventListener('click', (e) => {
    const boton = e.target.closest('[data-quitar]');
    if (boton) { estado.carritoCompra.splice(Number(boton.dataset.quitar), 1); dibujarCarritoCompra(); }
  });

  $('form-gasto').addEventListener('submit', guardarGasto);

  dibujarCarritoVenta();
  dibujarCarritoCompra();
  conAviso(async () => {
    await cargarTiendas();
    await cargarCategorias();
    await cargarProductos();
    await cargarResumen();
  });
}

document.addEventListener('DOMContentLoaded', iniciar);
