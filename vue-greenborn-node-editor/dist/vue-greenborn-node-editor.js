import { ref as R, computed as N, watch as No, openBlock as M, createElementBlock as k, createElementVNode as O, normalizeClass as ge, toDisplayString as pe, renderSlot as eo, createCommentVNode as ye, Fragment as we, renderList as Me, onMounted as Eo, onBeforeUnmount as zo, normalizeStyle as Oo, createBlock as Je, unref as ve, createSlots as Co, withCtx as So, mergeProps as qo, createVNode as Mo } from "vue";
function oo(e, { limite: n = 50 } = {}) {
  if (!e || typeof e.serializar != "function")
    throw new Error("grafo es requerido (resultado de crearGrafo)");
  if (!Number.isInteger(n) || n < 1)
    throw new Error("limite debe ser un entero mayor que 0");
  const r = [], t = [];
  let a = JSON.stringify(e.serializar());
  function s(d) {
    if (typeof d != "function")
      throw new Error("operacion es requerida y debe ser una función");
    const g = a;
    try {
      d(e);
    } catch (v) {
      throw e.cargar(JSON.parse(g)), v;
    }
    const b = JSON.stringify(e.serializar());
    return b !== g && (r.push(g), r.length > n && r.shift(), t.length = 0, a = b), e;
  }
  function u() {
    const d = r.pop();
    return d === void 0 ? !1 : (t.push(a), e.cargar(JSON.parse(d)), a = d, !0);
  }
  function x() {
    const d = t.pop();
    return d === void 0 ? !1 : (r.push(a), e.cargar(JSON.parse(d)), a = d, !0);
  }
  return {
    ejecutar: s,
    deshacer: u,
    rehacer: x,
    puedeDeshacer: () => r.length > 0,
    puedeRehacer: () => t.length > 0,
    // Devuelve el JSON del estado actual ya serializado, para evitar volver a serializar el grafo.
    estadoJSON: () => a
  };
}
function z(e, n) {
  if (typeof e != "number" || !Number.isFinite(e))
    throw new Error(`${n} debe ser un número finito`);
  return e;
}
function T(e, n) {
  if (e === null || typeof e != "object") throw new Error(`${n} es requerido`);
  return z(e.x, `${n}.x`), z(e.y, `${n}.y`), e;
}
function Ne(e) {
  if (e === null || typeof e != "object") throw new Error("vista es requerida");
  if (z(e.x, "vista.x"), z(e.y, "vista.y"), z(e.k, "vista.k") <= 0) throw new Error("vista.k debe ser > 0");
  return e;
}
function Ao(e) {
  if (e === null || typeof e != "object") throw new Error("config es requerida");
  for (const n of ["ancho", "altoCabecera", "altoFila", "radioPuerto"]) z(e[n], `config.${n}`);
  return e;
}
function Fe({ x: e = 0, y: n = 0, k: r = 1 } = {}) {
  return Ne({ x: e, y: n, k: r });
}
function no(e, n) {
  return T(e, "p"), Ne(n), { x: (e.x - n.x) / n.k, y: (e.y - n.y) / n.k };
}
function Po(e, n, r, t) {
  if (Ne(e), T(n, "punto"), z(r, "factor") <= 0) throw new Error("factor debe ser > 0");
  if (t === null || typeof t != "object") throw new Error("limites {min,max} es requerido");
  const { min: a, max: s } = t;
  if (z(a, "min"), z(s, "max"), a <= 0 || s < a) throw new Error("límites de zoom inválidos");
  const u = Math.min(s, Math.max(a, e.k * r)), x = no(n, e);
  return { x: n.x - x.x * u, y: n.y - x.y * u, k: u };
}
function ko(e, n, r) {
  return Ne(e), z(n, "dx"), z(r, "dy"), { x: e.x + n, y: e.y + r, k: e.k };
}
const $o = 60;
function to() {
  return { ancho: 200, altoCabecera: 32, altoFila: 24, radioPuerto: 6 };
}
function $e(e, n) {
  var s, u;
  if (!e) throw new Error("nodo es requerido");
  Ao(n);
  const r = Math.max(e.entradas.length, e.salidas.length), t = Math.max($o, n.altoCabecera + r * n.altoFila), a = (u = (s = e.datos) == null ? void 0 : s.ui) == null ? void 0 : u.alto;
  if (a === void 0) return { ancho: n.ancho, alto: t };
  if (typeof a != "number" || !Number.isFinite(a) || a <= 0)
    throw new Error("datos.ui.alto debe ser un número finito positivo");
  return { ancho: n.ancho, alto: Math.max(t, a) };
}
function Ee(e, n, r, t) {
  if (n !== "entrada" && n !== "salida") throw new Error("lado debe ser 'entrada' o 'salida'");
  const a = n === "entrada" ? e.entradas : e.salidas;
  if (!Number.isInteger(r) || r < 0 || r >= a.length)
    throw new Error("índice de puerto fuera de rango");
  const { ancho: s, alto: u } = $e(e, t), x = u - t.altoCabecera, d = e.y + t.altoCabecera + (r + 0.5) * (x / a.length);
  return { x: n === "entrada" ? e.x : e.x + s, y: d };
}
function Ue(e, n, r, t) {
  if (n !== "entrada" && n !== "salida") throw new Error("lado debe ser 'entrada' o 'salida'");
  const s = (n === "entrada" ? e.entradas : e.salidas).findIndex((u) => u.id === r);
  if (s < 0) throw new Error(`No existe el puerto ${r} en el nodo ${e.id}`);
  return Ee(e, n, s, t);
}
function ro(e, n, r) {
  T(e, "p0"), T(n, "p1");
  const { tension: t = 0.5, minimo: a = 40 } = {};
  z(t, "tension"), z(a, "minimo");
  const s = Math.max(a, Math.abs(n.x - e.x) * t);
  return { c1: { x: e.x + s, y: e.y }, c2: { x: n.x - s, y: n.y } };
}
function Ae(e, n, r) {
  const { c1: t, c2: a } = ro(e, n);
  return `M ${e.x} ${e.y} C ${t.x} ${t.y} ${a.x} ${a.y} ${n.x} ${n.y}`;
}
function Ge(e, n, r, t) {
  z(r, "t");
  const { c1: a, c2: s } = ro(e, n), u = 1 - r, x = u * u * u, d = 3 * u * u * r, g = 3 * u * r * r, b = r * r * r;
  return {
    x: x * e.x + d * a.x + g * s.x + b * n.x,
    y: x * e.y + d * a.y + g * s.y + b * n.y
  };
}
function Pe(e, n) {
  if (e === null || typeof e != "object") throw new Error(`${n} es requerido`);
  for (const r of ["x", "y", "ancho", "alto"]) z(e[r], `${n}.${r}`);
  return e;
}
function Vo(e, n) {
  return Pe(e, "a"), Pe(n, "b"), e.x <= n.x + n.ancho && n.x <= e.x + e.ancho && e.y <= n.y + n.alto && n.y <= e.y + e.alto;
}
function Lo(e, n) {
  return T(e, "p0"), T(n, "p1"), {
    x: Math.min(e.x, n.x),
    y: Math.min(e.y, n.y),
    ancho: Math.abs(n.x - e.x),
    alto: Math.abs(n.y - e.y)
  };
}
function ao(e, n) {
  const { ancho: r, alto: t } = $e(e, n);
  return { x: e.x, y: e.y, ancho: r, alto: t };
}
function Xe(e, n, r, t) {
  T(n, "punto");
  const { radio: a = 10 } = t === void 0 ? {} : t;
  z(a, "radio");
  for (let s = e.length - 1; s >= 0; s--) {
    const u = e[s];
    for (const x of ["entrada", "salida"]) {
      const d = x === "entrada" ? u.entradas : u.salidas;
      for (let g = 0; g < d.length; g++) {
        const b = Ee(u, x, g, r);
        if (Math.hypot(b.x - n.x, b.y - n.y) <= a)
          return { nodo: u, lado: x, puerto: d[g] };
      }
    }
  }
  return null;
}
function Io(e, n, r) {
  return Pe(n, "rect"), e.filter((t) => Vo(n, ao(t, r))).map((t) => t.id);
}
function Ro(e, n, r) {
  const t = r.x - n.x, a = r.y - n.y, s = t * t + a * a;
  let u = s === 0 ? 0 : ((e.x - n.x) * t + (e.y - n.y) * a) / s;
  return u = Math.max(0, Math.min(1, u)), Math.hypot(e.x - (n.x + u * t), e.y - (n.y + u * a));
}
function To(e, n, r, t, a = 24) {
  if (T(r, "punto"), !Number.isInteger(a) || a < 1) throw new Error("muestras debe ser entero >= 1");
  let s = Ge(e, n, 0), u = 1 / 0;
  for (let x = 1; x <= a; x++) {
    const d = Ge(e, n, x / a);
    u = Math.min(u, Ro(r, s, d)), s = d;
  }
  return u;
}
function Do(e, n, r, t) {
  if (typeof n != "function") throw new Error("resolverExtremos es requerido");
  T(r, "punto");
  const { umbral: a = 6 } = t === void 0 ? {} : t;
  z(a, "umbral");
  let s = null, u = 1 / 0;
  for (const x of e) {
    const { p0: d, p1: g } = n(x), b = To(d, g, r);
    b <= a && b < u && (s = x.id, u = b);
  }
  return s;
}
function _o(e, n) {
  if (e.length === 0) return null;
  let r = 1 / 0, t = 1 / 0, a = -1 / 0, s = -1 / 0;
  for (const u of e) {
    const x = ao(u, n);
    r = Math.min(r, x.x), t = Math.min(t, x.y), a = Math.max(a, x.x + x.ancho), s = Math.max(s, x.y + x.alto);
  }
  return { x: r, y: t, ancho: a - r, alto: s - t };
}
function Bo(e, n, r, t) {
  if (T(e, "inicio"), T(n, "delta"), z(r, "k") <= 0) throw new Error("k debe ser > 0");
  if (z(t, "cuadricula") < 0) throw new Error("cuadricula debe ser >= 0");
  let a = e.x + n.x / r, s = e.y + n.y / r;
  return t > 0 && (a = Math.round(a / t) * t, s = Math.round(s / t) * t), { x: a, y: s };
}
function Ye(e, n) {
  if (!e || !n) throw new Error("a y b son requeridos");
  const r = e.nodo !== null && typeof e.nodo == "object" ? e.nodo.id : e.nodo, t = n.nodo !== null && typeof n.nodo == "object" ? n.nodo.id : n.nodo;
  return e.lado !== n.lado && r !== t;
}
const Ke = { nodo: "nodos", conexion: "conexiones" };
function ze(e) {
  if (!Object.prototype.hasOwnProperty.call(Ke, e))
    throw new Error(`Tipo de selección inválido: ${String(e)} (use 'nodo' o 'conexion')`);
  return Ke[e];
}
function io(e) {
  return { nodos: new Set(e.nodos), conexiones: new Set(e.conexiones) };
}
function oe() {
  return { nodos: /* @__PURE__ */ new Set(), conexiones: /* @__PURE__ */ new Set() };
}
function be(e, n, r) {
  const t = ze(n), a = oe();
  return a[t].add(r), a;
}
function qe(e, n, r) {
  const t = ze(n), a = io(e);
  return a[t].has(r) ? a[t].delete(r) : a[t].add(r), a;
}
function He(e, n, r, { añadir: t = !1 } = {}) {
  const a = ze(n);
  if (!Array.isArray(r)) throw new Error("ids debe ser un arreglo");
  const s = t ? io(e) : oe();
  for (const u of r) s[a].add(u);
  return s;
}
function Jo(e, n) {
  if (!n) throw new Error("grafo es requerido");
  const r = new Set(n.listarNodos().map((a) => a.id)), t = new Set(n.listarConexiones().map((a) => a.id));
  return {
    nodos: new Set([...e.nodos].filter((a) => r.has(a))),
    conexiones: new Set([...e.conexiones].filter((a) => t.has(a)))
  };
}
function Ze(e, n, r) {
  return e[ze(n)].has(r);
}
function ke(e) {
  return { nodos: [...e.nodos], conexiones: [...e.conexiones] };
}
function lo({ key: e, ctrlKey: n, metaKey: r, shiftKey: t }) {
  if (typeof e != "string") throw new Error("key es requerido");
  const a = e.toLowerCase();
  if (a === "delete" || a === "backspace") return "borrar";
  if (n || r) {
    if (a === "z") return t ? "rehacer" : "deshacer";
    if (a === "y") return "rehacer";
  }
  return null;
}
function Fo({ grafo: e, historial: n, emit: r, props: t } = {}) {
  if (!e || typeof e.serializar != "function")
    throw console.error("useLienzo: grafo es requerido"), new Error("useLienzo: grafo es requerido (resultado de crearGrafo)");
  if (typeof r != "function")
    throw new Error("useLienzo: emit es requerido");
  const a = n ?? oo(e);
  if (typeof a.ejecutar != "function" || typeof a.estadoJSON != "function")
    throw new Error("useLienzo: historial inválido (resultado de crearHistorial)");
  const s = t != null && t.dimensiones ? t.dimensiones : to(), u = R(0), x = R(Fe()), d = R(oe()), g = N(() => (u.value, e.listarNodos())), b = N(() => (u.value, e.listarConexiones()));
  function v(f) {
    return JSON.parse(JSON.stringify(f));
  }
  let H = null;
  function E() {
    return e.serializar();
  }
  function V() {
    u.value++, d.value = Jo(d.value, e);
  }
  function B() {
    return typeof process < "u" && process.env && process.env.NODE_ENV !== void 0 ? process.env.NODE_ENV !== "production" : !1;
  }
  function ne() {
    B() && JSON.stringify(e.serializar()) !== a.estadoJSON() && console.warn("useLienzo: el grafo se modificó fuera del historial (sin pasar por ejecutar); deshacer/rehacer pueden no reflejar ese cambio.");
  }
  function G(f) {
    const w = e.serializar();
    H = a.estadoJSON(), r("cambio", { tipo: f, json: w }), r("update:modelValue", w), D();
  }
  function D() {
    r("historial", { puedeDeshacer: a.puedeDeshacer(), puedeRehacer: a.puedeRehacer() });
  }
  function C(f, w, S) {
    ne();
    try {
      a.ejecutar(f);
    } catch (P) {
      console.error("Operación inválida en el grafo:", P), V();
      const q = S ?? {};
      return r("error-validacion", { mensaje: P.message, origen: q.origen, destino: q.destino }), !1;
    }
    return V(), G(w), !0;
  }
  function se() {
    return ne(), a.deshacer() ? (V(), G("deshacer"), !0) : !1;
  }
  function $() {
    return ne(), a.rehacer() ? (V(), G("rehacer"), !0) : !1;
  }
  function J(f) {
    return C((w) => w.cargar(f), "cargar");
  }
  function _(f) {
    return C((w) => w.agregarNodo(f), "agregar");
  }
  function X() {
    return ke(d.value);
  }
  function te() {
    d.value = oe(), r("seleccion", ke(d.value));
  }
  function re(f) {
    if (!f || typeof f.tagName != "string") return !1;
    const w = f.tagName.toLowerCase();
    return w === "input" || w === "textarea" || w === "select" || f.isContentEditable === !0;
  }
  function m(f) {
    if (re(f.target)) return !1;
    let w = null;
    try {
      w = lo(f);
    } catch (S) {
      return console.error("Tecla no interpretable:", S), !1;
    }
    return w === null || F() ? !1 : (f.preventDefault(), w === "borrar" ? U() : w === "deshacer" ? se() : $());
  }
  const Y = N(() => (u.value, a.puedeDeshacer())), ue = N(() => (u.value, a.puedeRehacer()));
  function F() {
    return t != null && t.soloLectura === !0;
  }
  function U() {
    if (F()) return !1;
    const f = [...d.value.nodos], w = new Set(e.listarConexiones().map((q) => q.id)), S = [...d.value.conexiones].filter((q) => w.has(q));
    if (f.length === 0 && S.length === 0 || !C((q) => {
      for (const W of S) q.desconectar(W);
      for (const W of f) q.eliminarNodo(W);
    }, "eliminar")) return !1;
    d.value = oe(), f.length > 0 && r("nodos-eliminados", { ids: f });
    for (const q of S) r("conexion-eliminada", { id: q });
    return !0;
  }
  function Z() {
    const f = t ?? {};
    return { min: f.zoomMin === void 0 ? 0.25 : f.zoomMin, max: f.zoomMax === void 0 ? 2.5 : f.zoomMax };
  }
  function me() {
    return t != null && t.zoomPaso !== void 0 ? t.zoomPaso : 1.1;
  }
  function K(f) {
    x.value = f, r("vista", { ...f });
  }
  function Q(f, w) {
    K(Po(x.value, f, w, Z()));
  }
  function de(f, w) {
    const S = me();
    Q(w, f < 0 ? S : 1 / S);
  }
  function ae(f, w) {
    K(ko(x.value, f, w));
  }
  function fe() {
    K(Fe());
  }
  function xe(f, w, S = 40) {
    const P = _o(g.value, s);
    if (P === null) {
      fe();
      return;
    }
    const { min: q, max: W } = Z(), L = Math.min(W, Math.max(q, Math.min(
      (f - 2 * S) / P.ancho,
      (w - 2 * S) / P.alto
    )));
    K({
      x: (f - P.ancho * L) / 2 - P.x * L,
      y: (w - P.alto * L) / 2 - P.y * L,
      k: L
    });
  }
  if (t != null && t.modelValue !== void 0 && t.modelValue !== null)
    try {
      a.ejecutar((f) => f.cargar(v(t.modelValue))), H = a.estadoJSON(), V();
    } catch (f) {
      console.error("modelValue inválido:", f);
    }
  return t != null && No(
    () => t.modelValue,
    (f) => {
      if (f != null && JSON.stringify(f) !== H) {
        ne();
        try {
          a.ejecutar((w) => w.cargar(v(f))), H = a.estadoJSON(), V(), D();
        } catch (w) {
          console.error("modelValue inválido:", w), V(), D();
        }
      }
    }
  ), {
    version: u,
    nodos: g,
    conexiones: b,
    vista: x,
    seleccion: d,
    config: s,
    refrescar: V,
    ejecutar: C,
    borrarSeleccion: U,
    esSoloLectura: F,
    deshacer: se,
    rehacer: $,
    puedeDeshacer: Y,
    puedeRehacer: ue,
    obtenerJSON: E,
    cargarJSON: J,
    agregarNodo: _,
    obtenerSeleccion: X,
    limpiarSeleccion: te,
    alTecla: m,
    grafo: e,
    historial: a,
    zoomAlPunto: Q,
    zoomRueda: de,
    panearVista: ae,
    restablecerVista: fe,
    ajustarVista: xe
  };
}
const Uo = {
  class: "gb-ne-controles",
  role: "group",
  "aria-label": "Controles del lienzo"
}, Go = ["aria-label", "title"], Xo = ["aria-label", "title"], Yo = ["aria-label", "title"], Ko = ["aria-label", "title"], Ho = {
  __name: "ControlesLienzo",
  props: {
    controlesDe: {
      type: Object,
      required: !0,
      validator: (e) => {
        const n = e !== null && typeof e == "object" && typeof e.zoomRueda == "function" && typeof e.ajustarVista == "function" && typeof e.restablecerVista == "function";
        return n || console.error("ControlesLienzo: controlesDe requiere zoomRueda, ajustarVista y restablecerVista"), n;
      }
    },
    // Punto (coordenadas del lienzo) sobre el que se acerca o aleja.
    centro: { type: Object, default: () => ({ x: 0, y: 0 }) },
    etiquetas: { type: Object, default: () => ({}) }
  },
  emits: ["acercar", "alejar", "ajustar", "restablecer"],
  setup(e, { emit: n }) {
    const r = e, t = n, a = {
      acercar: "Acercar",
      alejar: "Alejar",
      ajustar: "Ajustar vista",
      restablecer: "Restablecer vista"
    };
    function s(b) {
      return Object.prototype.hasOwnProperty.call(r.etiquetas, b) ? r.etiquetas[b] : a[b];
    }
    function u() {
      r.controlesDe.zoomRueda(-1, r.centro), t("acercar");
    }
    function x() {
      r.controlesDe.zoomRueda(1, r.centro), t("alejar");
    }
    function d() {
      r.controlesDe.ajustarVista(), t("ajustar");
    }
    function g() {
      r.controlesDe.restablecerVista(), t("restablecer");
    }
    return (b, v) => (M(), k("div", Uo, [
      O("button", {
        type: "button",
        class: "gb-ne-controles__boton",
        "data-accion": "acercar",
        "aria-label": s("acercar"),
        title: s("acercar"),
        onClick: u
      }, "+", 8, Go),
      O("button", {
        type: "button",
        class: "gb-ne-controles__boton",
        "data-accion": "alejar",
        "aria-label": s("alejar"),
        title: s("alejar"),
        onClick: x
      }, "−", 8, Xo),
      O("button", {
        type: "button",
        class: "gb-ne-controles__boton",
        "data-accion": "ajustar",
        "aria-label": s("ajustar"),
        title: s("ajustar"),
        onClick: d
      }, "⤢", 8, Yo),
      O("button", {
        type: "button",
        class: "gb-ne-controles__boton",
        "data-accion": "restablecer",
        "aria-label": s("restablecer"),
        title: s("restablecer"),
        onClick: g
      }, "⟲", 8, Ko)
    ]));
  }
}, Ve = {
  lienzo: "Lienzo de grafo",
  nodo: "Nodo {tipo} {titulo}",
  puertoEntrada: "Entrada {nombre} del nodo {id}",
  puertoSalida: "Salida {nombre} del nodo {id}",
  conexion: "Conexión de {origenNodo}.{origenPuerto} a {destinoNodo}.{destinoPuerto}",
  nodoMovido: "Nodo {id} movido a {x}, {y}",
  conexionCreada: "Conexión creada de {origenNodo}.{origenPuerto} a {destinoNodo}.{destinoPuerto}",
  conexionEliminada: "Conexión eliminada",
  conexionIniciada: "Modo conexión: elija una entrada y pulse Enter. Escape cancela",
  conexionCancelada: "Conexión cancelada",
  seleccion: "Selección: {nodos} nodos, {conexiones} conexiones",
  seleccionVacia: "Sin selección",
  nodosEliminados: "Nodos eliminados: {cantidad}",
  deshacer: "Deshacer",
  rehacer: "Rehacer",
  error: "Error: {mensaje}"
};
function je(e, n) {
  return String(e).replace(/\{(\w+)\}/g, (r, t) => n[t] === void 0 ? r : String(n[t]));
}
const Zo = ["aria-selected", "aria-label", "data-nodo-id"], Qo = ["x", "y", "width", "height"], Wo = ["x", "y", "width", "height"], en = ["x", "y"], on = ["x", "y"], nn = ["x", "y", "width", "height"], tn = ["aria-label", "data-nodo-id", "data-puerto-id", "data-lado", "cx", "cy", "r"], rn = ["x", "y", "text-anchor"], an = {
  __name: "NodoVista",
  props: {
    nodo: { type: Object, required: !0, validator: (e) => !e || typeof e.id != "string" ? (console.error("NodoVista: nodo inválido"), !1) : !0 },
    config: { type: Object, required: !0 },
    seleccionado: { type: Boolean, default: !1 },
    arrastrable: { type: Boolean, default: !1 },
    puertoResaltado: { type: Object, default: null },
    etiquetas: { type: Object, default: () => ({}) }
  },
  setup(e) {
    const n = e, r = N(() => ({ ...Ve, ...n.etiquetas })), t = N(() => je(r.value.nodo, { tipo: n.nodo.tipo, titulo: u.value }));
    function a(g) {
      const b = g.lado === "entrada" ? r.value.puertoEntrada : r.value.puertoSalida;
      return je(b, { nombre: g.nombre, id: n.nodo.id });
    }
    const s = N(() => $e(n.nodo, n.config)), u = N(() => n.nodo.datos && n.nodo.datos.titulo ? n.nodo.datos.titulo : n.nodo.id), x = N(() => {
      const g = n.config.radioPuerto, b = [];
      for (const v of ["entrada", "salida"])
        (v === "entrada" ? n.nodo.entradas : n.nodo.salidas).forEach((E, V) => {
          const B = Ee(n.nodo, v, V, n.config);
          b.push({
            ...E,
            lado: v,
            cx: B.x,
            cy: B.y,
            // Los nombres de puerto van por fuera del nodo: entradas a la izquierda, salidas a la derecha.
            tx: v === "entrada" ? B.x - g - 6 : B.x + g + 6,
            ancla: v === "entrada" ? "end" : "start"
          });
        });
      return b;
    });
    function d(g) {
      const b = n.puertoResaltado;
      return b === null || b.puerto !== g.id ? "" : b.ok ? "gb-ne-puerto--ok" : "gb-ne-puerto--error";
    }
    return (g, b) => (M(), k("g", {
      class: ge(["gb-ne-nodo", { "gb-ne-nodo--seleccionado": e.seleccionado, "gb-ne-nodo--arrastrable": e.arrastrable }]),
      "aria-selected": e.seleccionado ? "true" : "false",
      role: "group",
      tabindex: "0",
      "aria-label": t.value,
      "data-nodo-id": e.nodo.id
    }, [
      O("rect", {
        class: "gb-ne-nodo-cuerpo",
        x: e.nodo.x,
        y: e.nodo.y,
        width: s.value.ancho,
        height: s.value.alto,
        rx: "6"
      }, null, 8, Qo),
      O("rect", {
        class: "gb-ne-cabecera",
        x: e.nodo.x,
        y: e.nodo.y,
        width: s.value.ancho,
        height: e.config.altoCabecera,
        rx: "6"
      }, null, 8, Wo),
      O("text", {
        class: "gb-ne-titulo",
        x: e.nodo.x + 10,
        y: e.nodo.y + 14
      }, pe(u.value), 9, en),
      O("text", {
        class: "gb-ne-tipo",
        x: e.nodo.x + 10,
        y: e.nodo.y + 27
      }, pe(e.nodo.tipo), 9, on),
      g.$slots.nodo ? (M(), k("foreignObject", {
        key: 0,
        x: e.nodo.x + 10,
        y: e.nodo.y + e.config.altoCabecera + 6,
        width: s.value.ancho - 20,
        height: s.value.alto - e.config.altoCabecera - 12
      }, [
        eo(g.$slots, "nodo", {
          nodo: e.nodo,
          seleccionado: e.seleccionado
        })
      ], 8, nn)) : ye("", !0),
      (M(!0), k(we, null, Me(x.value, (v) => (M(), k(we, {
        key: v.lado + v.id
      }, [
        O("circle", {
          class: ge(["gb-ne-puerto", d(v)]),
          role: "button",
          tabindex: "0",
          "aria-label": a(v),
          "data-nodo-id": e.nodo.id,
          "data-puerto-id": v.id,
          "data-lado": v.lado,
          cx: v.cx,
          cy: v.cy,
          r: e.config.radioPuerto
        }, null, 10, tn),
        O("text", {
          class: "gb-ne-puerto-etiqueta",
          x: v.tx,
          y: v.cy + 4,
          "text-anchor": v.ancla
        }, pe(v.nombre), 9, rn)
      ], 64))), 128))
    ], 10, Zo));
  }
}, ln = ["d", "aria-label", "data-conexion-id"], cn = {
  __name: "ConexionVista",
  props: {
    conexion: { type: Object, required: !0 },
    desde: { type: Object, required: !0 },
    hasta: { type: Object, required: !0 },
    seleccionada: { type: Boolean, default: !1 },
    etiquetas: { type: Object, default: () => ({}) }
  },
  setup(e) {
    const n = e, r = N(() => je({ ...Ve, ...n.etiquetas }.conexion, {
      origenNodo: n.conexion.origen.nodo,
      origenPuerto: n.conexion.origen.puerto,
      destinoNodo: n.conexion.destino.nodo,
      destinoPuerto: n.conexion.destino.puerto
    })), t = N(() => Ae(n.desde, n.hasta));
    return (a, s) => (M(), k("path", {
      class: ge(["gb-ne-conexion", { "gb-ne-conexion--seleccionada": e.seleccionada }]),
      d: t.value,
      fill: "none",
      role: "img",
      "aria-label": r.value,
      "data-conexion-id": e.conexion.id
    }, null, 10, ln));
  }
}, Qe = [
  "fondo",
  "cuadricula",
  "nodoFondo",
  "nodoBorde",
  "seleccion",
  "puerto",
  "puertoOk",
  "puertoError",
  "conexion",
  "conexionSeleccionada",
  "texto",
  "marquesina"
], zn = Object.freeze({
  fondo: "#f5f6f8",
  cuadricula: "#d9dce1",
  nodoFondo: "#ffffff",
  nodoBorde: "#8a93a2",
  seleccion: "#2f80ed",
  puerto: "#4b5563",
  puertoOk: "#16a34a",
  puertoError: "#dc2626",
  conexion: "#6b7280",
  conexionSeleccionada: "#2f80ed",
  texto: "#1f2937",
  marquesina: "#2f80ed"
}), On = Object.freeze({
  fondo: "#1b1d22",
  cuadricula: "#343840",
  nodoFondo: "#262a31",
  nodoBorde: "#5b6370",
  seleccion: "#5aa2ff",
  puerto: "#9ca3af",
  puertoOk: "#4ade80",
  puertoError: "#f87171",
  conexion: "#8b93a1",
  conexionSeleccionada: "#5aa2ff",
  texto: "#e5e7eb",
  marquesina: "#5aa2ff"
});
function sn(e) {
  return `--gb-ne-${e.replace(/[A-Z]/g, (n) => `-${n.toLowerCase()}`)}`;
}
function un(e) {
  if (e === null || typeof e != "object" || Array.isArray(e) || Object.getPrototypeOf(e) !== Object.prototype && Object.getPrototypeOf(e) !== null) {
    const r = "GrafoLienzo: tema debe ser un objeto plano { clave: valor }";
    throw console.error(r, e), new Error(r);
  }
  const n = {};
  for (const [r, t] of Object.entries(e)) {
    if (!Qe.includes(r)) {
      console.error(`GrafoLienzo: clave de tema desconocida "${r}" (ignorada). Válidas: ${Qe.join(", ")}`);
      continue;
    }
    n[sn(r)] = t;
  }
  return n;
}
const dn = ["aria-label"], fn = ["fill"], xn = ["transform"], hn = { class: "gb-ne-capa-conexiones" }, vn = { class: "gb-ne-capa-nodos" }, yn = ["d"], pn = ["x", "y", "width", "height"], mn = {
  class: "gb-ne-solo-lector",
  role: "status",
  "aria-live": "polite",
  x: "0",
  y: "0"
}, bn = {
  key: 0,
  class: "gb-ne-error-texto",
  x: "12",
  y: "24",
  role: "alert",
  "aria-live": "assertive"
}, gn = {
  key: 0,
  style: { position: "absolute", top: "8px", right: "8px" }
}, wn = 3, jn = 8, We = 22, Nn = 14, Cn = {
  __name: "GrafoLienzo",
  props: {
    grafo: {
      type: Object,
      required: !0,
      validator: (e) => !e || typeof e.serializar != "function" ? (console.error("GrafoLienzo: grafo es requerido (resultado de crearGrafo)"), !1) : !0
    },
    historial: { type: Object, default: null },
    modelValue: { type: Object, default: null },
    soloLectura: { type: Boolean, default: !1 },
    cuadricula: { type: Boolean, default: !0 },
    zoomMin: { type: Number, default: 0.25 },
    zoomMax: { type: Number, default: 2.5 },
    zoomPaso: { type: Number, default: 1.1 },
    dimensiones: { type: Object, default: null },
    generarId: { type: Function, default: () => crypto.randomUUID() },
    seleccionPorRectangulo: { type: Boolean, default: !0 },
    etiquetas: { type: Object, default: () => ({}) },
    mostrarControles: { type: Boolean, default: !1 },
    tema: { type: Object, default: null }
  },
  emits: [
    "cambio",
    "update:modelValue",
    "error-validacion",
    "vista",
    "nodo-movido",
    "conexion-creada",
    "seleccion",
    "nodos-eliminados",
    "conexion-eliminada",
    "historial"
  ],
  setup(e, { expose: n, emit: r }) {
    const t = e, a = r;
    if (!t.grafo)
      throw console.error("GrafoLienzo: grafo es requerido"), new Error("GrafoLienzo: grafo es requerido");
    const s = t.historial === null ? oo(t.grafo) : t.historial, u = t.dimensiones === null ? to() : t.dimensiones, x = Fo({ grafo: t.grafo, historial: s, emit: a, props: t }), { nodos: d, conexiones: g, vista: b, seleccion: v } = x, H = N(() => t.tema === null ? {} : un(t.tema)), E = R(null), V = N(() => `translate(${b.value.x} ${b.value.y}) scale(${b.value.k})`), B = N(() => ({ ...Ve, ...t.etiquetas })), ne = N(() => B.value.lienzo), G = R(""), D = R(null);
    function C(o, i = {}) {
      const l = je(B.value[o], i);
      G.value = G.value === l ? `${l} ` : l;
    }
    function se(o) {
      o.preventDefault();
      const i = E.value.getBoundingClientRect();
      x.zoomRueda(o.deltaY, { x: o.clientX - i.left, y: o.clientY - i.top });
    }
    const $ = /* @__PURE__ */ new Map(), J = R({}), _ = R(null), X = R(null), te = R(""), re = R(!1);
    let m = null, Y = null;
    function ue(o) {
      const i = E.value.getBoundingClientRect();
      return { x: o.clientX - i.left, y: o.clientY - i.top };
    }
    function F(o) {
      return no(ue(o), b.value);
    }
    function U() {
      const o = ke(v.value);
      a("seleccion", o), o.nodos.length + o.conexiones.length === 0 ? C("seleccionVacia") : C("seleccion", { nodos: o.nodos.length, conexiones: o.conexiones.length });
    }
    function Z(o) {
      if (typeof E.value.setPointerCapture == "function" && o.pointerId !== void 0)
        try {
          E.value.setPointerCapture(o.pointerId);
        } catch (i) {
          console.error("No se pudo capturar el puntero", i);
        }
    }
    function me(o) {
      if (typeof E.value.releasePointerCapture == "function" && o.pointerId !== void 0)
        try {
          E.value.releasePointerCapture(o.pointerId);
        } catch (i) {
          console.error("No se pudo liberar la captura del puntero", i);
        }
    }
    function K(o) {
      return o.ctrlKey === !0 || o.metaKey === !0 || o.shiftKey === !0;
    }
    let Q = /* @__PURE__ */ new Map(), de = null, ae = null, fe = null, xe = [];
    const f = N(() => {
      const o = J.value, i = Object.keys(o);
      if (i.length > 0 && de === d.value && ae !== null) {
        const h = ae.slice(), p = /* @__PURE__ */ new Set([...i, ...xe]);
        for (const y of p) {
          const j = fe.get(y);
          if (j === void 0) continue;
          const A = de[j], I = o[y], he = I ? { ...A, x: I.x, y: I.y } : A, le = JSON.stringify(he), ee = Q.get(y), ce = ee !== void 0 && ee.clave === le ? ee.valor : he;
          Q.set(y, { clave: le, valor: ce }), h[j] = ce;
        }
        return xe = i, ae = h, h;
      }
      const l = /* @__PURE__ */ new Map(), c = d.value.map((h) => {
        const p = o[h.id], y = p ? { ...h, x: p.x, y: p.y } : h, j = JSON.stringify(y), A = Q.get(h.id), I = A !== void 0 && A.clave === j ? A.valor : y;
        return l.set(h.id, { clave: j, valor: I }), I;
      });
      return Q = l, de = d.value, ae = c, fe = new Map(d.value.map((h, p) => [h.id, p])), xe = i, c;
    }), w = N(() => new Map(d.value.map((o) => [o.id, o]))), S = N(() => new Map(f.value.map((o) => [o.id, o])));
    let P = /* @__PURE__ */ new Map();
    const q = N(() => {
      const o = S.value, i = /* @__PURE__ */ new Map(), l = [];
      for (const c of g.value) {
        const h = o.get(c.origen.nodo), p = o.get(c.destino.nodo);
        if (!h || !p) continue;
        const y = P.get(c.id);
        if (y !== void 0 && y.c === c && y.o === h && y.d === p) {
          i.set(c.id, y), l.push(y.valor);
          continue;
        }
        const j = JSON.stringify([c.origen, c.destino]);
        if (y !== void 0 && y.clave === j && y.o === h && y.d === p) {
          i.set(c.id, y), l.push(y.valor);
          continue;
        }
        try {
          const A = {
            conexion: c,
            desde: Ue(h, "salida", c.origen.puerto, u),
            hasta: Ue(p, "entrada", c.destino.puerto, u)
          }, I = { clave: j, c, o: h, d: p, valor: A };
          i.set(c.id, I), l.push(A);
        } catch (A) {
          console.error("No se pudo resolver la conexión", c.id, A);
        }
      }
      return P = i, l;
    }), W = N(() => {
      const o = _.value;
      return o === null ? "" : o.invertida ? Ae(o.hasta, o.desde) : Ae(o.desde, o.hasta);
    }), L = N(() => {
      const o = X.value;
      return o === null ? null : Lo(o.inicio, o.fin);
    });
    function Oe(o) {
      te.value = o, C("error", { mensaje: o }), Y !== null && clearTimeout(Y), Y = setTimeout(() => {
        te.value = "", Y = null;
      }, 3e3);
    }
    function Le() {
      const [o, i] = [...$.values()];
      return { distancia: Math.hypot(i.x - o.x, i.y - o.y), centro: { x: (o.x + i.x) / 2, y: (o.y + i.y) / 2 } };
    }
    function co() {
      const o = Le(), i = m.medida;
      x.panearVista(o.centro.x - i.centro.x, o.centro.y - i.centro.y), i.distancia > 0 && o.distancia > 0 && x.zoomAlPunto(o.centro, o.distancia / i.distancia), m.medida = o;
    }
    function so(o) {
      return o.pointerType !== "touch" || (o.isPrimary === !0 && $.clear(), $.set(o.pointerId, ue(o)), $.size < 2) ? !1 : (Z(o), $.size === 2 && (Ce(), ie.value = null, m = { tipo: "pellizco", medida: Le() }), !0);
    }
    function uo(o, i) {
      const l = F(o), c = Xe(d.value, l, u, { radio: We / b.value.k });
      if (c !== null && !t.soloLectura && !(c.lado === "entrada" && Se(c.nodo.id, c.puerto.id)))
        return Te(o, c.nodo.id, c.puerto.id, c.lado), !0;
      if (i) return !1;
      const h = new Map(q.value.map((y) => [y.conexion.id, { p0: y.desde, p1: y.hasta }])), p = Do(
        q.value.map((y) => y.conexion),
        (y) => h.get(y.id),
        l,
        { umbral: Nn / b.value.k }
      );
      return p === null ? !1 : (v.value = be(v.value, "conexion", p), U(), !0);
    }
    function fo(o) {
      if (o.button !== void 0 && o.button !== 0 || so(o)) return;
      E.value && typeof E.value.focus == "function" && E.value.focus({ preventScroll: !0 });
      const i = o.target, l = i.closest ? i.closest("[data-puerto-id]") : null, c = i.closest ? i.closest("[data-nodo-id]") : null, h = i.closest ? i.closest("[data-conexion-id]") : null, p = { x: o.clientX, y: o.clientY };
      if (l !== null) {
        if (t.soloLectura) return;
        Te(o, l.getAttribute("data-nodo-id"), l.getAttribute("data-puerto-id"), l.getAttribute("data-lado"));
        return;
      }
      if (!(o.pointerType === "touch" && h === null && uo(o, c !== null))) {
        if (c !== null) {
          ho(o, c.getAttribute("data-nodo-id"));
          return;
        }
        if (h !== null) {
          const y = h.getAttribute("data-conexion-id");
          v.value = K(o) ? qe(v.value, "conexion", y) : be(v.value, "conexion", y), U();
          return;
        }
        if (Z(o), o.shiftKey === !0 && t.seleccionPorRectangulo) {
          const y = F(o);
          m = { tipo: "marquesina", inicio: p, pointerId: o.pointerId, movido: !1 }, X.value = { inicio: y, fin: y };
        } else
          m = { tipo: "pan", inicio: p, x: o.clientX, y: o.clientY, pointerId: o.pointerId, movido: !1 };
      }
    }
    function xo(o) {
      if ($.has(o.pointerId) && $.set(o.pointerId, ue(o)), m === null) return;
      if (m.tipo === "pellizco") {
        $.size >= 2 && co();
        return;
      }
      const i = o.clientX - m.inicio.x, l = o.clientY - m.inicio.y, c = o.pointerType === "touch" ? jn : wn;
      if (!m.movido && Math.hypot(i, l) > c && (m.movido = !0), m.tipo === "pan") {
        if (!m.movido) return;
        re.value = !0, x.panearVista(o.clientX - m.x, o.clientY - m.y), m.x = o.clientX, m.y = o.clientY;
      } else m.tipo === "marquesina" ? X.value = { inicio: X.value.inicio, fin: F(o) } : m.tipo === "nodos" ? Re(o) : m.tipo === "conexion" && yo(o);
    }
    function Ie(o) {
      if ($.delete(o.pointerId), m === null) return;
      if (m.tipo === "pellizco") {
        me(o), $.size < 2 && (m = null);
        return;
      }
      const i = m;
      me(o), i.tipo === "nodos" ? vo(o) : i.tipo === "conexion" ? po(o) : i.tipo === "marquesina" ? mo() : i.tipo === "pan" && !i.movido && !K(o) && (v.value = oe(), U()), re.value = !1, m = null;
    }
    function ho(o, i) {
      if (o.shiftKey === !0 || o.ctrlKey === !0 || o.metaKey === !0 ? v.value = qe(v.value, "nodo", i) : v.value.nodos.has(i) || (v.value = be(v.value, "nodo", i)), U(), t.soloLectura || !v.value.nodos.has(i)) return;
      Z(o);
      const l = {};
      for (const c of d.value)
        v.value.nodos.has(c.id) && (l[c.id] = { x: c.x, y: c.y });
      m = { tipo: "nodos", inicio: { x: o.clientX, y: o.clientY }, origenes: l, pointerId: o.pointerId, movido: !1 };
    }
    function Re(o) {
      if (m === null || m.tipo !== "nodos" || !m.movido) return;
      const i = { x: o.clientX - m.inicio.x, y: o.clientY - m.inicio.y }, l = t.cuadricula ? 20 : 0, c = {};
      for (const [h, p] of Object.entries(m.origenes))
        c[h] = Bo(p, i, b.value.k, l);
      J.value = c;
    }
    function vo(o) {
      if (m === null || m.tipo !== "nodos") return;
      if (!m.movido) {
        J.value = {};
        return;
      }
      Re(o);
      const l = J.value;
      J.value = {};
      const c = Object.keys(l);
      if (x.ejecutar((p) => {
        for (const y of c) p.moverNodo(y, l[y].x, l[y].y);
      }, "mover")) for (const p of c)
        a("nodo-movido", { id: p, x: l[p].x, y: l[p].y }), C("nodoMovido", { id: p, x: l[p].x, y: l[p].y });
    }
    function Ce() {
      J.value = {}, _.value = null, X.value = null, m = null, re.value = !1;
    }
    function Se(o, i) {
      return g.value.some((l) => l.destino.nodo === o && l.destino.puerto === i);
    }
    function Te(o, i, l, c) {
      if (c === "entrada" && Se(i, l)) return;
      const h = w.value.get(i), p = c === "entrada" ? h.entradas : h.salidas, y = Ee(h, c, p.findIndex((j) => j.id === l), u);
      Z(o), _.value = { desde: y, hasta: y, valida: null, invertida: c === "entrada" }, m = {
        tipo: "conexion",
        inicio: { x: o.clientX, y: o.clientY },
        pointerId: o.pointerId,
        movido: !1,
        extremo: { nodo: i, puerto: l, lado: c }
      };
    }
    function De(o) {
      const i = o.pointerType === "touch" ? { radio: We / b.value.k } : void 0, l = Xe(d.value, F(o), u, i);
      return l === null ? { hit: null, valida: null } : { hit: l, valida: Ye(m.extremo, { nodo: l.nodo, lado: l.lado }) };
    }
    function yo(o) {
      const i = F(o), { hit: l, valida: c } = De(o);
      _.value = { ..._.value, hasta: i, valida: c }, ie.value = l === null ? null : { nodo: l.nodo.id, puerto: l.puerto.id, ok: c };
    }
    function po(o) {
      const { hit: i, valida: l } = De(o), c = m.extremo;
      if (_.value = null, ie.value = null, i === null || !l) {
        i !== null && !l && (console.error("Conexión incompatible entre puertos"), Oe("Conexión no permitida"), a("error-validacion", { mensaje: "Conexión no permitida", origen: void 0, destino: void 0 }));
        return;
      }
      const h = c.lado === "salida" ? c : { nodo: i.nodo.id, puerto: i.puerto.id }, p = c.lado === "salida" ? { nodo: i.nodo.id, puerto: i.puerto.id } : c, y = { nodo: h.nodo, puerto: h.puerto }, j = { nodo: p.nodo, puerto: p.puerto };
      _e(y, j);
    }
    function _e(o, i) {
      const l = t.generarId(), c = x.ejecutar((h) => h.conectar({ id: l, origen: o, destino: i }), "conectar", { origen: o, destino: i });
      return c ? (a("conexion-creada", { id: l, origen: o, destino: i }), C("conexionCreada", { origenNodo: o.nodo, origenPuerto: o.puerto, destinoNodo: i.nodo, destinoPuerto: i.puerto })) : Oe("No se pudo crear la conexión"), c;
    }
    const ie = R(null);
    function mo() {
      const o = L.value;
      if (X.value = null, o === null) return;
      const i = Io(d.value, o, u), l = new Set(i), c = g.value.filter((p) => l.has(p.origen.nodo) && l.has(p.destino.nodo)).map((p) => p.id);
      let h = He(oe(), "nodo", i);
      h = He(h, "conexion", c, { añadir: !0 }), v.value = h, U();
    }
    const bo = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    function go(o) {
      const i = o.getAttribute("data-nodo-id"), l = o.getAttribute("data-puerto-id"), c = o.getAttribute("data-lado"), h = D.value;
      if (h === null) {
        if (c !== "salida") return;
        D.value = { nodo: i, puerto: l, lado: c }, C("conexionIniciada");
        return;
      }
      if (!Ye(h, { nodo: i, lado: c }) || Se(i, l)) {
        console.error("Conexión incompatible entre puertos (teclado)"), Oe("Conexión no permitida"), a("error-validacion", { mensaje: "Conexión no permitida", origen: void 0, destino: void 0 });
        return;
      }
      D.value = null, _e({ nodo: h.nodo, puerto: h.puerto }, { nodo: i, puerto: l });
    }
    function wo(o) {
      if (o.key === "Escape") {
        D.value !== null && (D.value = null, C("conexionCancelada")), Ce();
        return;
      }
      const i = o.target, l = i && i.closest ? i.closest("[data-puerto-id]") : null, c = i && i.closest ? i.closest("[data-nodo-id]") : null, h = o.key === "Enter" || o.key === " ";
      if (l !== null && h) {
        o.preventDefault(), t.soloLectura || go(l);
        return;
      }
      if (l === null && c !== null) {
        const j = c.getAttribute("data-nodo-id");
        if (h) {
          o.preventDefault(), v.value = K(o) ? qe(v.value, "nodo", j) : be(v.value, "nodo", j), U();
          return;
        }
        const A = bo[o.key];
        if (A !== void 0) {
          if (o.preventDefault(), t.soloLectura) return;
          const I = d.value.find((ce) => ce.id === j);
          if (!I) return;
          const he = o.shiftKey === !0 ? 50 : 10, le = I.x + A[0] * he, ee = I.y + A[1] * he;
          x.ejecutar((ce) => ce.moverNodo(j, le, ee), "mover") && (a("nodo-movido", { id: j, x: le, y: ee }), C("nodoMovido", { id: j, x: le, y: ee }));
          return;
        }
      }
      let p = null;
      try {
        p = lo(o);
      } catch (j) {
        console.error("Tecla no interpretable:", j);
      }
      const y = { n: d.value.length, c: g.value.length };
      x.alTecla(o) && (p === "deshacer" ? C("deshacer") : p === "rehacer" ? C("rehacer") : p === "borrar" && (d.value.length < y.n ? C("nodosEliminados", { cantidad: y.n - d.value.length }) : C("conexionEliminada")));
    }
    Eo(() => E.value.addEventListener("wheel", se, { passive: !1 })), zo(() => {
      Y !== null && clearTimeout(Y), E.value && E.value.removeEventListener("wheel", se);
    });
    function Be() {
      const o = E.value.getBoundingClientRect();
      x.ajustarVista(o.width, o.height);
    }
    const jo = {
      zoomRueda(o) {
        const i = E.value.getBoundingClientRect();
        x.zoomRueda(o, { x: i.width / 2, y: i.height / 2 });
      },
      ajustarVista: Be,
      restablecerVista: () => x.restablecerVista()
    };
    return n({
      ...x,
      ajustarVista: Be,
      cancelarArrastre: Ce,
      conexionTemporal: _,
      posicionesTemporales: J,
      conexionTeclado: D,
      anuncio: G,
      nodos: d,
      conexiones: g,
      vista: b,
      seleccion: v
    }), (o, i) => (M(), k("div", {
      class: "gb-ne-contenedor",
      style: Oo([{ position: "relative", width: "100%", height: "100%" }, H.value])
    }, [
      (M(), k("svg", {
        ref_key: "svg",
        ref: E,
        class: ge(["gb-ne-lienzo", { "gb-ne-lienzo--panning": re.value }]),
        role: "application",
        tabindex: "0",
        onPointerdown: fo,
        onPointermove: xo,
        onPointerup: Ie,
        onPointercancel: Ie,
        onKeydown: wo,
        "aria-label": ne.value
      }, [
        i[0] || (i[0] = O("defs", null, [
          O("pattern", {
            id: "gb-ne-patron",
            width: "20",
            height: "20",
            patternUnits: "userSpaceOnUse"
          }, [
            O("circle", {
              cx: "1",
              cy: "1",
              r: "1",
              class: "gb-ne-punto"
            })
          ])
        ], -1)),
        O("rect", {
          class: "gb-ne-fondo",
          width: "100%",
          height: "100%",
          fill: e.cuadricula ? "url(#gb-ne-patron)" : "transparent"
        }, null, 8, fn),
        O("g", {
          transform: V.value,
          class: "gb-ne-mundo"
        }, [
          O("g", hn, [
            (M(!0), k(we, null, Me(q.value, (l) => (M(), Je(cn, {
              key: l.conexion.id,
              conexion: l.conexion,
              desde: l.desde,
              hasta: l.hasta,
              seleccionada: ve(Ze)(ve(v), "conexion", l.conexion.id),
              etiquetas: e.etiquetas
            }, null, 8, ["conexion", "desde", "hasta", "seleccionada", "etiquetas"]))), 128))
          ]),
          O("g", vn, [
            (M(!0), k(we, null, Me(f.value, (l) => (M(), Je(an, {
              key: l.id,
              nodo: l,
              config: ve(u),
              seleccionado: ve(Ze)(ve(v), "nodo", l.id),
              arrastrable: !e.soloLectura,
              etiquetas: e.etiquetas,
              "puerto-resaltado": ie.value !== null && ie.value.nodo === l.id ? ie.value : null
            }, Co({ _: 2 }, [
              o.$slots.nodo ? {
                name: "nodo",
                fn: So((c) => [
                  eo(o.$slots, "nodo", qo({ ref_for: !0 }, c))
                ]),
                key: "0"
              } : void 0
            ]), 1032, ["nodo", "config", "seleccionado", "arrastrable", "etiquetas", "puerto-resaltado"]))), 128))
          ]),
          _.value ? (M(), k("path", {
            key: 0,
            class: "gb-ne-conexion gb-ne-conexion--temporal",
            d: W.value,
            fill: "none"
          }, null, 8, yn)) : ye("", !0),
          L.value ? (M(), k("rect", {
            key: 1,
            class: "gb-ne-marquesina",
            x: L.value.x,
            y: L.value.y,
            width: L.value.ancho,
            height: L.value.alto
          }, null, 8, pn)) : ye("", !0)
        ], 8, xn),
        O("text", mn, pe(G.value), 1),
        te.value ? (M(), k("text", bn, pe(te.value), 1)) : ye("", !0)
      ], 42, dn)),
      e.mostrarControles ? (M(), k("div", gn, [
        Mo(Ho, {
          controlesDe: jo,
          etiquetas: e.etiquetas
        }, null, 8, ["etiquetas"])
      ])) : ye("", !0)
    ], 4));
  }
};
export {
  Qe as CLAVES_TEMA,
  Ho as ControlesLienzo,
  Cn as GrafoLienzo,
  un as temaAVariables,
  zn as temaClaro,
  On as temaOscuro
};
//# sourceMappingURL=vue-greenborn-node-editor.js.map
