# Pendientes de los paquetes de tienda

Inconsistencias detectadas el 2026-12-25 en `@greenborn/express-greenborn-tienda` y `@greenborn/vue-greenborn-tienda` (0.1.0). Ninguna está resuelta.

Alcance de la revisión: rutas, permisos, dependencias y algunos cuerpos de petición (checkout, promociones). No se revisaron todos los formularios ni la lógica de precios, stock o pagos, y no se probó en el navegador. Estado de los tests: back 169/169, front 122/122.

## Publicación

- [ ] **1. Dependencias sin publicar en npm.** Las dos tiendas 0.1.0 están publicadas (2026-12-25, 20:14 UTC) y exigen versiones que npm no tiene. Con `legacy-peer-deps` se instalarían las viejas; `vue-table-editor` 1.5.0 no tiene `escapar-html` (corrección de XSS en las celdas del panel). En el monorepo no se nota porque se usa por `file:`.

  | Dependencia | Exige | En npm | Local | Workflow |
  |---|---|---|---|---|
  | `express-greenborn-mercado-pago` | >=1.1.0 | 1.0.1 | 1.1.0 | no se encontró |
  | `express-greenborn-sso-back` | >=1.17.1 | 1.17.0 | 1.18.0 | `publish-sso-back.yml` |
  | `vue-greenborn-crud` | ^0.4.1 | 0.4.0 | 0.4.1 | no se encontró |
  | `vue-table-editor` | ^1.6.0 | 1.5.0 | 1.6.0 | no se encontró |
  | `vue-greenborn-image-editor` | ^0.2.0 | 0.1.4 | 0.2.0 | existe |
  | `vue-greenborn-pwa` (opcional) | ^0.3.0 | 0.2.1 | 0.3.0 | no se encontró |

  Antes de publicar: consultar por los proyectos consumidores (`PROYECTOS_PAQUETES_GREENBORN.md`).

- [ ] **2. La documentación dice «sin publicar».** `PAQUETES.md`, `PROYECTOS_PAQUETES_GREENBORN.md`, `docs/PUBLICACION.md` (se regenera con `node scripts/publicaciones.mjs doc`) y el README del front. El contenido publicado coincide con el local (`src` del back, `dist` del front y ambos `package.json`).

## Código

- [ ] **3. Modo catálogo monta las rutas de pagos.** `src/index.js` registra siempre `registrarPagos` (`/pedidos/:codigo/pago`, comprobante, confirmar pago, reembolsos); el contrato dice que carrito, checkout y pedidos no se montan.
- [ ] **4. Permisos de imágenes.** Marcas y categorías: subir exige además `tienda_productos.editar` (`POST /admin/imagenes`). Banners: subir exige `tienda_contenidos.crear`; con solo `editar` se abre el panel «Imágenes» sin poder subir. Afecta sobre todo a roles a medida.
- [ ] **5. Menú del panel en modo catálogo.** `vue-greenborn-tienda/src/admin/menu.js` oculta «Medios de pago» pero muestra «Envíos» y «Cupones», sin uso aparente en ese modo.
- [ ] **6. Listas de precios sin ABM en el panel.** El back permite alta, edición y baja (`/admin/listas-precios`); el panel solo las lee. Ya figuraba en `PLAN_TIENDA_GENERICA.md` (pendiente 4).

## Textos

- [ ] **7. `express-greenborn-tienda/CONTRATO.md` habla de construcción en curso** («los dominios se completan en paralelo», dueños por agente, stubs `NO_IMPLEMENTADO` sin uso). Se distribuye en el paquete. Revisar lo mismo en el del front.
- [ ] **8. El README del back dice «En desarrollo».**
- [ ] **9. Tabla de rutas partida** en el contrato del back: la línea en blanco 108 deja fuera las filas de stock y tablero.
- [ ] **10. Códigos de error sin documentar:** `PAGO_NO_EN_LINEA` y `COMPROBANTE_NO_CORRESPONDE`.

Los cambios 3 a 5 y 7 a 10 tocan archivos de paquetes publicados: requieren subir versión y publicar.
