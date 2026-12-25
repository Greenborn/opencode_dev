/** Transferencia, efectivo y WhatsApp: no hay un tercero; el comercio confirma y devuelve por fuera. */
export function crearProveedorManual() {
  return {
    async iniciar() {
      return { url_pago: null };
    },
    async consultar() {
      return null;
    },
    async cancelar() {
      return undefined;
    },
    async reembolsar() {
      return { externo_id: null };
    },
  };
}
