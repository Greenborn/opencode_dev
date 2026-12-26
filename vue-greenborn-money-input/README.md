# @greenborn/vue-greenborn-money-input

Campo de entrada de moneda para Vue 3. Autoformatea el valor (por defecto en formato
argentino: punto para miles, coma para centavos; configurable por `locale`), bloquea los
caracteres que no corresponden a un monto y emite siempre `Number` o `null`. Es amigable con
dispositivos móviles (`inputmode="decimal"`).

## Instalación

```bash
npm install @greenborn/vue-greenborn-money-input
```

```js
import { GbMoneyInput } from '@greenborn/vue-greenborn-money-input'
import '@greenborn/vue-greenborn-money-input/style.css'
```

## Uso básico

```vue
<template>
  <GbMoneyInput v-model="monto" />
</template>

<script setup>
import { ref } from 'vue'
import { GbMoneyInput } from '@greenborn/vue-greenborn-money-input'

const monto = ref(1234.5) // se muestra como "1.234,50"
</script>
```

`monto` siempre queda como `Number` (por ejemplo `1234.5`), listo para enviar al backend y
guardar en una columna `decimal`/`numeric`.

## Valor (v-model)

- Se emite un `Number` mayor o igual a 0, o `null` cuando el campo queda vacío.
- **No admite negativos.** No tiene `min`/`max`: esas validaciones son del consumidor.
- Si `modelValue` llega como algo distinto de lo que se muestra, se emite la corrección al montar
  o al cambiar: `''` → `null`; `"1234.5"` → `1234.5`; `1.239` → `1.24`; negativos, `NaN`, texto no
  numérico o valores fuera de rango → `null` (con `console.warn`).
- Magnitud máxima: 15 dígitos en total (13 enteros con 2 decimales), para no perder precisión.
- Los valores enteros se muestran sin decimales (`1.500`, no `1.500,00`), para poder seguir
  agregando dígitos.

## Ingreso

Los ejemplos usan `es-AR`; en otros locales rigen sus separadores.

- Los dígitos forman la parte entera (`1500` → `1.500`); la coma abre los decimales.
- **Punto tipeado**: se toma como coma (teclados numéricos y móviles que solo ofrecen punto).
  Si después llega un tercer dígito, se reinterpreta como separador de miles: `1.500` → 1500.
  La coma tipeada nunca se reinterpreta. En general, solo se reinterpreta el separador de miles
  del locale (en `en-US` es la coma: `1,500` → 1500; en locales con espacio como separador, el
  punto queda siempre como decimal). La reinterpretación no se aplica si la parte entera es 0
  ni con `decimales` de 3 o más; con `decimales` 1 no alcanza a producirse.
- Borrar (Backspace/Delete) sobre un separador de miles borra el dígito contiguo.
- Las ediciones no válidas se ignoran sin mover el cursor ni la selección.

## Pegar, soltar y autocompletar

Usan la misma lógica:

| Texto (`es-AR`)        | Resultado |
|------------------------|-----------|
| `1.234,56`, `1,234.56` | 1234.56 (el último separador es el decimal) |
| `1.500`, `USD 1,234`   | 1500, 1234 (un separador seguido de 3 dígitos es de miles) |
| `15.50`, `15,5`        | 15.5 |
| `1.5000`, `12,3456`    | rechazado (ambiguo) |
| `-500`                 | rechazado (negativo) |

También se rechaza lo que dejaría dos decimales separados o más decimales de los permitidos.
La excepción de 3 decimales: con `decimales` 3 o más, un único separador decimal del locale se
toma como decimal (`1,234` → 1.234).

## Localización

`locale` (por defecto `es-AR`) define los separadores de miles y decimal mediante `Intl`;
`separadorMiles`, `separadorDecimal` y `decimales` los ajustan. El símbolo de moneda es `prefijo`
(no se deduce del locale).

```vue
<GbMoneyInput v-model="a" />                                        <!-- $ 1.234,50 -->
<GbMoneyInput v-model="b" locale="en-US" prefijo="US$" />           <!-- US$ 1,234.50 -->
<GbMoneyInput v-model="c" locale="de-DE" prefijo="€" />             <!-- € 1.234,50 -->
<GbMoneyInput v-model="d" locale="es-CL" :decimales="0" />          <!-- $ 1.235 -->
<GbMoneyInput v-model="e" separador-miles=" " />                    <!-- $ 1 234,50 -->
```

- Los miles se agrupan siempre de a 3 (no se replica, por ejemplo, la agrupación de `en-IN`).
- Los dígitos son siempre `0-9`.
- Un locale inválido o no soportado se registra con `console.error` y se usa `es-AR`; lo mismo
  con separadores o `decimales` inválidos.
- No hay configuración global: se pasa por props.

## Props

| Prop               | Tipo                       | Default      | Descripción |
|--------------------|----------------------------|--------------|-------------|
| `modelValue`       | `Number \| String \| null` | `null`       | Valor (v-model). Los strings numéricos se convierten. |
| `id`               | `String`                   | `''`         | `id` del `<input>`, para asociar un `<label for>`. |
| `placeholder`      | `String`                   | `'0'`        | Placeholder. |
| `disabled`         | `Boolean`                  | `false`      | Deshabilita el campo. |
| `prefijo`          | `String`                   | `'$'`        | Símbolo de moneda (vacío para omitirlo). |
| `ariaLabel`        | `String`                   | `''`         | `aria-label`. Sin valor, se usa `Monto` solo si no hay `<label>` asociado ni `aria-labelledby`. |
| `maxEnteros`       | `Number`                   | `0`          | Máximo de dígitos enteros (0 = límite de precisión). Un valor que ya lo excede se puede reducir. |
| `locale`           | `String`                   | `'es-AR'`    | Locale del que salen los separadores. |
| `separadorMiles`   | `String`                   | del locale   | Un carácter, o `''` para no agrupar. |
| `separadorDecimal` | `String`                   | del locale   | Un carácter. |
| `decimales`        | `Number`                   | `2`          | De 0 a 6. |

## Atributos, eventos y métodos

- `class` y `style` van al contenedor; el resto de los atributos (`required`, `name`, `readonly`,
  `data-*`, `aria-*`, `title`, etc.) y los eventos (`@blur`, `@change`, `@focus`, `@keyup.enter`,
  `@input`, ...) van al `<input>`.
- `@input` y `@change` son eventos nativos: `event.target.value` es el texto formateado. Para el
  número usar `v-model`. `@input` también se dispara al pegar; si se pegó, `change` se emite a más
  tardar al salir del campo.
- En un `<form>` nativo, `name` envía el texto formateado, no el número.
- El prefijo se vincula al input con `aria-describedby` (se suma al que pase el consumidor).
  Se admiten `aria-invalid` y `aria-describedby`.
- Método expuesto: `focus()`.

## Desarrollo

```bash
npm test        # funciones puras (node --test) y componente montado (vitest + jsdom)
npm run build
npm run dev     # demo en el puerto 5175
```
