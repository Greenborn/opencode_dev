# @greenborn/vue-greenborn-cuit-input

Campo de CUIT argentino para Vue 3. Aplica la máscara `XX-XXXXXXXX-X` mientras se escribe,
valida largo, prefijo y dígito verificador, y emite solo valores válidos: los 11 dígitos sin
guiones, o `''` si el campo queda vacío.

## Instalación

```bash
npm install @greenborn/vue-greenborn-cuit-input
```

El paquete no trae CSS: usa las clases `form-control`, `is-invalid` e `invalid-feedback` de
Bootstrap 5, que debe estar cargado en el proyecto.

## Uso

```vue
<template>
  <label for="cuit">CUIT</label>
  <GbCuitInput id="cuit" v-model="cuit" />
</template>

<script setup>
import { ref } from 'vue'
import { GbCuitInput } from '@greenborn/vue-greenborn-cuit-input'

const cuit = ref('') // p. ej. '20123456786'
</script>
```

Mientras el valor está incompleto o es inválido se muestra el error debajo y no se emite
`update:modelValue`. La validación del front no reemplaza la del backend.

## Props

| Prop          | Tipo      | Default           | Descripción                                  |
|---------------|-----------|-------------------|----------------------------------------------|
| `modelValue`  | `String`  | `''`              | CUIT (v-model). Admite con o sin guiones.    |
| `id`          | `String`  | `''`              | `id` del `<input>`, para asociar un `<label>`. |
| `placeholder` | `String`  | `'XX-XXXXXXXX-X'` | Placeholder.                                 |
| `disabled`    | `Boolean` | `false`           | Deshabilita el campo.                        |

Los demás atributos (`class`, `data-*`) se aplican al `<div>` contenedor.

## Utilidades

También se exportan `formatearCuit`, `normalizarCuit`, `validarCuit` (devuelve `null` si es
válido o vacío; si no, el mensaje de error) y `soloDigitos`.

## Desarrollo

```bash
npm run dev    # demo en el puerto 5175
npm test
npm run build
```
