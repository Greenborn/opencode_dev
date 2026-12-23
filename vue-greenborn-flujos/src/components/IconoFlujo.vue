<template>
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
    <path :d="TRAZOS[nombre]" />
  </svg>
</template>

<script setup>
// Íconos propios en SVG para no depender de una fuente de íconos del proyecto anfitrión.
const TRAZOS = {
  configurar: 'M4 6h10M18 6h2M4 12h2M10 12h10M4 18h12M20 18h0M16 4v4M8 10v4M18 16v4',
  agregar: 'M12 5v14M5 12h14',
  deshacer: 'M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3',
  rehacer: 'm15 14 5-5-5-5M20 9H10a6 6 0 0 0 0 12h3',
  quitarSeleccion: 'M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M9 9l6 6M15 9l-6 6',
  editarNodo: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4',
  eliminar: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5',
  alejar: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14M20 20l-4-4M8 11h6',
  acercar: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14M20 20l-4-4M8 11h6M11 8v6',
  ajustar: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
};

defineProps({
  nombre: { type: String, required: true },
});
</script>
