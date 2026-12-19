import { h } from 'vue'

/** Banner simple (sin dependencias de UI). Props: visible, texto, boton; evento: accion. */
export const GbPwaBanner = {
  name: 'GbPwaBanner',
  props: {
    visible: { type: Boolean, default: false },
    texto: { type: String, default: 'Hay una nueva versión disponible.' },
    boton: { type: String, default: 'Actualizar ahora' },
  },
  emits: ['accion'],
  setup(props, { emit }) {
    return () => props.visible
      ? h('div', { style: 'position:fixed;left:0;right:0;bottom:0;z-index:2000;padding:.75rem 1rem;background:#212529;color:#fff;display:flex;gap:1rem;align-items:center;justify-content:center' }, [
          h('span', props.texto),
          h('button', { type: 'button', style: 'cursor:pointer', onClick: () => emit('accion') }, props.boton),
        ])
      : null
  },
}
