<script setup>
const secciones = [
  { nombre: 'cuenta', texto: 'Mis datos' },
  { nombre: 'cuenta-pedidos', texto: 'Mis pedidos' },
  { nombre: 'cuenta-domicilios', texto: 'Domicilios' },
  { nombre: 'cuenta-facturacion', texto: 'Facturación' },
  { nombre: 'cuenta-password', texto: 'Contraseña' },
]
</script>

<template>
  <nav aria-label="Mi cuenta" class="mb-3">
    <ul class="nav nav-pills flex-wrap">
      <li v-for="s in secciones" :key="s.nombre" class="nav-item">
        <RouterLink :to="{ name: s.nombre }" class="nav-link" exact-active-class="active">{{ s.texto }}</RouterLink>
      </li>
    </ul>
  </nav>
</template>
