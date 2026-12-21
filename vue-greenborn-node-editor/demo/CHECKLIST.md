# Checklist manual de la demo (`npm run dev`, http://localhost:5175)

- [ ] Zoom con rueda mantiene el punto bajo el cursor.
- [ ] Pan arrastrando el fondo.
- [ ] El nodo HTTP (slot con input y select) no arrastra ni borra nodos al escribir.
- [ ] Arrastre de nodos con mouse y con táctil.
- [ ] Ctrl+Z revierte un arrastre multi-nodo.
- [ ] Crear una conexión entre puertos compatibles.
- [ ] Conexiones inválidas (a sí mismo, duplicada, entrada ocupada) muestran error en la franja y no cambian el grafo.
- [ ] Soltar una conexión en vacío no genera error.
- [ ] Selección por clic, Ctrl+clic y marquesina (Shift+arrastre).
- [ ] Supr borra la selección y Ctrl+Z la restaura.
- [ ] Botones Deshacer y Rehacer se habilitan y deshabilitan según el historial.
- [ ] Exportar JSON, modificar el grafo e importar el archivo devuelve el grafo exportado.
- [ ] Importar un JSON inválido muestra el error en la franja y no cambia el grafo.
- [ ] Navegación por teclado con foco visible y anuncios (aria-live).
- [ ] Solo lectura bloquea la edición pero permite pan, zoom y selección.
- [ ] "Generar carga (200)" se mueve con fluidez (pan, zoom, arrastre).
- [ ] La consola del navegador no muestra errores ni avisos de Vue.
