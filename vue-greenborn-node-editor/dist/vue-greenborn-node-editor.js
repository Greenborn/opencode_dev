import { ref as I, computed as N, watch as vo, openBlock as M, createElementBlock as $, createElementVNode as C, normalizeClass as me, toDisplayString as ve, renderSlot as Xe, createCommentVNode as he, Fragment as be, renderList as Se, onMounted as xo, onBeforeUnmount as yo, normalizeStyle as po, createBlock as Te, unref as fe, createSlots as mo, withCtx as bo, mergeProps as go, createVNode as wo } from "vue";
function Ke(e, { limite: o = 50 } = {}) {
  if (!e || typeof e.serializar != "function")
    throw new Error("grafo es requerido (resultado de crearGrafo)");
  if (!Number.isInteger(o) || o < 1)
    throw new Error("limite debe ser un entero mayor que 0");
  const r = [], t = [];
  let a = JSON.stringify(e.serializar());
  function s(v) {
    if (typeof v != "function")
      throw new Error("operacion es requerida y debe ser una función");
    const g = a;
    try {
      v(e);
    } catch (f) {
      throw e.cargar(JSON.parse(g)), f;
    }
    const w = JSON.stringify(e.serializar());
    return w !== g && (r.push(g), r.length > o && r.shift(), t.length = 0, a = w), e;
  }
  function x() {
    const v = r.pop();
    return v === void 0 ? !1 : (t.push(a), e.cargar(JSON.parse(v)), a = v, !0);
  }
  function y() {
    const v = t.pop();
    return v === void 0 ? !1 : (r.push(a), e.cargar(JSON.parse(v)), a = v, !0);
  }
  return {
    ejecutar: s,
    deshacer: x,
    rehacer: y,
    puedeDeshacer: () => r.length > 0,
    puedeRehacer: () => t.length > 0,
    // Devuelve el JSON del estado actual ya serializado, para evitar volver a serializar el grafo.
    estadoJSON: () => a
  };
}
function q(e, o) {
  if (typeof e != "number" || !Number.isFinite(e))
    throw new Error(`${o} debe ser un número finito`);
  return e;
}
function G(e, o) {
  if (e === null || typeof e != "object") throw new Error(`${o} es requerido`);
  return q(e.x, `${o}.x`), q(e.y, `${o}.y`), e;
}
function we(e) {
  if (e === null || typeof e != "object") throw new Error("vista es requerida");
  if (q(e.x, "vista.x"), q(e.y, "vista.y"), q(e.k, "vista.k") <= 0) throw new Error("vista.k debe ser > 0");
  return e;
}
function jo(e) {
  if (e === null || typeof e != "object") throw new Error("config es requerida");
  for (const o of ["ancho", "altoCabecera", "altoFila", "radioPuerto"]) q(e[o], `config.${o}`);
  return e;
}
function _e({ x: e = 0, y: o = 0, k: r = 1 } = {}) {
  return we({ x: e, y: o, k: r });
}
function He(e, o) {
  return G(e, "p"), we(o), { x: (e.x - o.x) / o.k, y: (e.y - o.y) / o.k };
}
function No(e, o, r, t) {
  if (we(e), G(o, "punto"), q(r, "factor") <= 0) throw new Error("factor debe ser > 0");
  if (t === null || typeof t != "object") throw new Error("limites {min,max} es requerido");
  const { min: a, max: s } = t;
  if (q(a, "min"), q(s, "max"), a <= 0 || s < a) throw new Error("límites de zoom inválidos");
  const x = Math.min(s, Math.max(a, e.k * r)), y = He(o, e);
  return { x: o.x - y.x * x, y: o.y - y.y * x, k: x };
}
function Eo(e, o, r) {
  return we(e), q(o, "dx"), q(r, "dy"), { x: e.x + o, y: e.y + r, k: e.k };
}
const Oo = 60;
function Ze() {
  return { ancho: 200, altoCabecera: 32, altoFila: 24, radioPuerto: 6 };
}
function ke(e, o) {
  var s, x;
  if (!e) throw new Error("nodo es requerido");
  jo(o);
  const r = Math.max(e.entradas.length, e.salidas.length), t = Math.max(Oo, o.altoCabecera + r * o.altoFila), a = (x = (s = e.datos) == null ? void 0 : s.ui) == null ? void 0 : x.alto;
  if (a === void 0) return { ancho: o.ancho, alto: t };
  if (typeof a != "number" || !Number.isFinite(a) || a <= 0)
    throw new Error("datos.ui.alto debe ser un número finito positivo");
  return { ancho: o.ancho, alto: Math.max(t, a) };
}
function je(e, o, r, t) {
  if (o !== "entrada" && o !== "salida") throw new Error("lado debe ser 'entrada' o 'salida'");
  const a = o === "entrada" ? e.entradas : e.salidas;
  if (!Number.isInteger(r) || r < 0 || r >= a.length)
    throw new Error("índice de puerto fuera de rango");
  const { ancho: s, alto: x } = ke(e, t), y = x - t.altoCabecera, v = e.y + t.altoCabecera + (r + 0.5) * (y / a.length);
  return { x: o === "entrada" ? e.x : e.x + s, y: v };
}
function Be(e, o, r, t) {
  if (o !== "entrada" && o !== "salida") throw new Error("lado debe ser 'entrada' o 'salida'");
  const s = (o === "entrada" ? e.entradas : e.salidas).findIndex((x) => x.id === r);
  if (s < 0) throw new Error(`No existe el puerto ${r} en el nodo ${e.id}`);
  return je(e, o, s, t);
}
function Co(e, o, r) {
  G(e, "p0"), G(o, "p1");
  const { tension: t = 0.5, minimo: a = 40 } = {};
  q(t, "tension"), q(a, "minimo");
  const s = Math.max(a, Math.abs(o.x - e.x) * t);
  return { c1: { x: e.x + s, y: e.y }, c2: { x: o.x - s, y: o.y } };
}
function ze(e, o, r) {
  const { c1: t, c2: a } = Co(e, o);
  return `M ${e.x} ${e.y} C ${t.x} ${t.y} ${a.x} ${a.y} ${o.x} ${o.y}`;
}
function qe(e, o) {
  if (e === null || typeof e != "object") throw new Error(`${o} es requerido`);
  for (const r of ["x", "y", "ancho", "alto"]) q(e[r], `${o}.${r}`);
  return e;
}
function So(e, o) {
  return qe(e, "a"), qe(o, "b"), e.x <= o.x + o.ancho && o.x <= e.x + e.ancho && e.y <= o.y + o.alto && o.y <= e.y + e.alto;
}
function zo(e, o) {
  return G(e, "p0"), G(o, "p1"), {
    x: Math.min(e.x, o.x),
    y: Math.min(e.y, o.y),
    ancho: Math.abs(o.x - e.x),
    alto: Math.abs(o.y - e.y)
  };
}
function Qe(e, o) {
  const { ancho: r, alto: t } = ke(e, o);
  return { x: e.x, y: e.y, ancho: r, alto: t };
}
function qo(e, o, r, t) {
  G(o, "punto");
  const { radio: a = 10 } = {};
  q(a, "radio");
  for (let s = e.length - 1; s >= 0; s--) {
    const x = e[s];
    for (const y of ["entrada", "salida"]) {
      const v = y === "entrada" ? x.entradas : x.salidas;
      for (let g = 0; g < v.length; g++) {
        const w = je(x, y, g, r);
        if (Math.hypot(w.x - o.x, w.y - o.y) <= a)
          return { nodo: x, lado: y, puerto: v[g] };
      }
    }
  }
  return null;
}
function Mo(e, o, r) {
  return qe(o, "rect"), e.filter((t) => So(o, Qe(t, r))).map((t) => t.id);
}
function ko(e, o) {
  if (e.length === 0) return null;
  let r = 1 / 0, t = 1 / 0, a = -1 / 0, s = -1 / 0;
  for (const x of e) {
    const y = Qe(x, o);
    r = Math.min(r, y.x), t = Math.min(t, y.y), a = Math.max(a, y.x + y.ancho), s = Math.max(s, y.y + y.alto);
  }
  return { x: r, y: t, ancho: a - r, alto: s - t };
}
function $o(e, o, r, t) {
  if (G(e, "inicio"), G(o, "delta"), q(r, "k") <= 0) throw new Error("k debe ser > 0");
  if (q(t, "cuadricula") < 0) throw new Error("cuadricula debe ser >= 0");
  let a = e.x + o.x / r, s = e.y + o.y / r;
  return t > 0 && (a = Math.round(a / t) * t, s = Math.round(s / t) * t), { x: a, y: s };
}
function Je(e, o) {
  if (!e || !o) throw new Error("a y b son requeridos");
  const r = e.nodo !== null && typeof e.nodo == "object" ? e.nodo.id : e.nodo, t = o.nodo !== null && typeof o.nodo == "object" ? o.nodo.id : o.nodo;
  return e.lado !== o.lado && r !== t;
}
const Fe = { nodo: "nodos", conexion: "conexiones" };
function Ne(e) {
  if (!Object.prototype.hasOwnProperty.call(Fe, e))
    throw new Error(`Tipo de selección inválido: ${String(e)} (use 'nodo' o 'conexion')`);
  return Fe[e];
}
function We(e) {
  return { nodos: new Set(e.nodos), conexiones: new Set(e.conexiones) };
}
function Z() {
  return { nodos: /* @__PURE__ */ new Set(), conexiones: /* @__PURE__ */ new Set() };
}
function Oe(e, o, r) {
  const t = Ne(o), a = Z();
  return a[t].add(r), a;
}
function Ce(e, o, r) {
  const t = Ne(o), a = We(e);
  return a[t].has(r) ? a[t].delete(r) : a[t].add(r), a;
}
function Ge(e, o, r, { añadir: t = !1 } = {}) {
  const a = Ne(o);
  if (!Array.isArray(r)) throw new Error("ids debe ser un arreglo");
  const s = t ? We(e) : Z();
  for (const x of r) s[a].add(x);
  return s;
}
function Po(e, o) {
  if (!o) throw new Error("grafo es requerido");
  const r = new Set(o.listarNodos().map((a) => a.id)), t = new Set(o.listarConexiones().map((a) => a.id));
  return {
    nodos: new Set([...e.nodos].filter((a) => r.has(a))),
    conexiones: new Set([...e.conexiones].filter((a) => t.has(a)))
  };
}
function Ye(e, o, r) {
  return e[Ne(o)].has(r);
}
function Me(e) {
  return { nodos: [...e.nodos], conexiones: [...e.conexiones] };
}
function eo({ key: e, ctrlKey: o, metaKey: r, shiftKey: t }) {
  if (typeof e != "string") throw new Error("key es requerido");
  const a = e.toLowerCase();
  if (a === "delete" || a === "backspace") return "borrar";
  if (o || r) {
    if (a === "z") return t ? "rehacer" : "deshacer";
    if (a === "y") return "rehacer";
  }
  return null;
}
function Vo({ grafo: e, historial: o, emit: r, props: t } = {}) {
  if (!e || typeof e.serializar != "function")
    throw console.error("useLienzo: grafo es requerido"), new Error("useLienzo: grafo es requerido (resultado de crearGrafo)");
  if (typeof r != "function")
    throw new Error("useLienzo: emit es requerido");
  const a = o ?? Ke(e);
  if (typeof a.ejecutar != "function" || typeof a.estadoJSON != "function")
    throw new Error("useLienzo: historial inválido (resultado de crearHistorial)");
  const s = t != null && t.dimensiones ? t.dimensiones : Ze(), x = I(0), y = I(_e()), v = I(Z()), g = N(() => (x.value, e.listarNodos())), w = N(() => (x.value, e.listarConexiones()));
  function f(u) {
    return JSON.parse(JSON.stringify(u));
  }
  let K = null;
  function E() {
    return e.serializar();
  }
  function V() {
    x.value++, v.value = Po(v.value, e);
  }
  function _() {
    return typeof process < "u" && process.env && process.env.NODE_ENV !== void 0 ? process.env.NODE_ENV !== "production" : !1;
  }
  function Q() {
    _() && JSON.stringify(e.serializar()) !== a.estadoJSON() && console.warn("useLienzo: el grafo se modificó fuera del historial (sin pasar por ejecutar); deshacer/rehacer pueden no reflejar ese cambio.");
  }
  function Y(u) {
    const b = e.serializar();
    K = a.estadoJSON(), r("cambio", { tipo: u, json: b }), r("update:modelValue", b), R();
  }
  function R() {
    r("historial", { puedeDeshacer: a.puedeDeshacer(), puedeRehacer: a.puedeRehacer() });
  }
  function S(u, b, O) {
    Q();
    try {
      a.ejecutar(u);
    } catch (P) {
      console.error("Operación inválida en el grafo:", P), V();
      const k = O ?? {};
      return r("error-validacion", { mensaje: P.message, origen: k.origen, destino: k.destino }), !1;
    }
    return V(), Y(b), !0;
  }
  function ce() {
    return Q(), a.deshacer() ? (V(), Y("deshacer"), !0) : !1;
  }
  function D() {
    return Q(), a.rehacer() ? (V(), Y("rehacer"), !0) : !1;
  }
  function T(u) {
    return S((b) => b.cargar(u), "cargar");
  }
  function U(u) {
    return S((b) => b.agregarNodo(u), "agregar");
  }
  function W() {
    return Me(v.value);
  }
  function ee() {
    v.value = Z(), r("seleccion", Me(v.value));
  }
  function m(u) {
    if (!u || typeof u.tagName != "string") return !1;
    const b = u.tagName.toLowerCase();
    return b === "input" || b === "textarea" || b === "select" || u.isContentEditable === !0;
  }
  function X(u) {
    if (m(u.target)) return !1;
    let b = null;
    try {
      b = eo(u);
    } catch (O) {
      return console.error("Tecla no interpretable:", O), !1;
    }
    return b === null || B() ? !1 : (u.preventDefault(), b === "borrar" ? ne() : b === "deshacer" ? ce() : D());
  }
  const Ee = N(() => (x.value, a.puedeDeshacer())), oe = N(() => (x.value, a.puedeRehacer()));
  function B() {
    return t != null && t.soloLectura === !0;
  }
  function ne() {
    if (B()) return !1;
    const u = [...v.value.nodos], b = new Set(e.listarConexiones().map((k) => k.id)), O = [...v.value.conexiones].filter((k) => b.has(k));
    if (u.length === 0 && O.length === 0 || !S((k) => {
      for (const A of O) k.desconectar(A);
      for (const A of u) k.eliminarNodo(A);
    }, "eliminar")) return !1;
    v.value = Z(), u.length > 0 && r("nodos-eliminados", { ids: u });
    for (const k of O) r("conexion-eliminada", { id: k });
    return !0;
  }
  function xe() {
    const u = t ?? {};
    return { min: u.zoomMin === void 0 ? 0.25 : u.zoomMin, max: u.zoomMax === void 0 ? 2.5 : u.zoomMax };
  }
  function se() {
    return t != null && t.zoomPaso !== void 0 ? t.zoomPaso : 1.1;
  }
  function J(u) {
    y.value = u, r("vista", { ...u });
  }
  function te(u, b) {
    J(No(y.value, u, b, xe()));
  }
  function re(u, b) {
    const O = se();
    te(b, u < 0 ? O : 1 / O);
  }
  function ye(u, b) {
    J(Eo(y.value, u, b));
  }
  function ae() {
    J(_e());
  }
  function pe(u, b, O = 40) {
    const P = ko(g.value, s);
    if (P === null) {
      ae();
      return;
    }
    const { min: k, max: A } = xe(), F = Math.min(A, Math.max(k, Math.min(
      (u - 2 * O) / P.ancho,
      (b - 2 * O) / P.alto
    )));
    J({
      x: (u - P.ancho * F) / 2 - P.x * F,
      y: (b - P.alto * F) / 2 - P.y * F,
      k: F
    });
  }
  if (t != null && t.modelValue !== void 0 && t.modelValue !== null)
    try {
      a.ejecutar((u) => u.cargar(f(t.modelValue))), K = a.estadoJSON(), V();
    } catch (u) {
      console.error("modelValue inválido:", u);
    }
  return t != null && vo(
    () => t.modelValue,
    (u) => {
      if (u != null && JSON.stringify(u) !== K) {
        Q();
        try {
          a.ejecutar((b) => b.cargar(f(u))), K = a.estadoJSON(), V(), R();
        } catch (b) {
          console.error("modelValue inválido:", b), V(), R();
        }
      }
    }
  ), {
    version: x,
    nodos: g,
    conexiones: w,
    vista: y,
    seleccion: v,
    config: s,
    refrescar: V,
    ejecutar: S,
    borrarSeleccion: ne,
    esSoloLectura: B,
    deshacer: ce,
    rehacer: D,
    puedeDeshacer: Ee,
    puedeRehacer: oe,
    obtenerJSON: E,
    cargarJSON: T,
    agregarNodo: U,
    obtenerSeleccion: W,
    limpiarSeleccion: ee,
    alTecla: X,
    grafo: e,
    historial: a,
    zoomAlPunto: te,
    zoomRueda: re,
    panearVista: ye,
    restablecerVista: ae,
    ajustarVista: pe
  };
}
const Ao = {
  class: "gb-ne-controles",
  role: "group",
  "aria-label": "Controles del lienzo"
}, Lo = ["aria-label", "title"], Io = ["aria-label", "title"], Ro = ["aria-label", "title"], Do = ["aria-label", "title"], To = {
  __name: "ControlesLienzo",
  props: {
    controlesDe: {
      type: Object,
      required: !0,
      validator: (e) => {
        const o = e !== null && typeof e == "object" && typeof e.zoomRueda == "function" && typeof e.ajustarVista == "function" && typeof e.restablecerVista == "function";
        return o || console.error("ControlesLienzo: controlesDe requiere zoomRueda, ajustarVista y restablecerVista"), o;
      }
    },
    // Punto (coordenadas del lienzo) sobre el que se acerca o aleja.
    centro: { type: Object, default: () => ({ x: 0, y: 0 }) },
    etiquetas: { type: Object, default: () => ({}) }
  },
  emits: ["acercar", "alejar", "ajustar", "restablecer"],
  setup(e, { emit: o }) {
    const r = e, t = o, a = {
      acercar: "Acercar",
      alejar: "Alejar",
      ajustar: "Ajustar vista",
      restablecer: "Restablecer vista"
    };
    function s(w) {
      return Object.prototype.hasOwnProperty.call(r.etiquetas, w) ? r.etiquetas[w] : a[w];
    }
    function x() {
      r.controlesDe.zoomRueda(-1, r.centro), t("acercar");
    }
    function y() {
      r.controlesDe.zoomRueda(1, r.centro), t("alejar");
    }
    function v() {
      r.controlesDe.ajustarVista(), t("ajustar");
    }
    function g() {
      r.controlesDe.restablecerVista(), t("restablecer");
    }
    return (w, f) => (M(), $("div", Ao, [
      C("button", {
        type: "button",
        class: "gb-ne-controles__boton",
        "data-accion": "acercar",
        "aria-label": s("acercar"),
        title: s("acercar"),
        onClick: x
      }, "+", 8, Lo),
      C("button", {
        type: "button",
        class: "gb-ne-controles__boton",
        "data-accion": "alejar",
        "aria-label": s("alejar"),
        title: s("alejar"),
        onClick: y
      }, "−", 8, Io),
      C("button", {
        type: "button",
        class: "gb-ne-controles__boton",
        "data-accion": "ajustar",
        "aria-label": s("ajustar"),
        title: s("ajustar"),
        onClick: v
      }, "⤢", 8, Ro),
      C("button", {
        type: "button",
        class: "gb-ne-controles__boton",
        "data-accion": "restablecer",
        "aria-label": s("restablecer"),
        title: s("restablecer"),
        onClick: g
      }, "⟲", 8, Do)
    ]));
  }
}, $e = {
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
function ge(e, o) {
  return String(e).replace(/\{(\w+)\}/g, (r, t) => o[t] === void 0 ? r : String(o[t]));
}
const _o = ["aria-selected", "aria-label", "data-nodo-id"], Bo = ["x", "y", "width", "height"], Jo = ["x", "y", "width", "height"], Fo = ["x", "y"], Go = ["x", "y"], Yo = ["x", "y", "width", "height"], Uo = ["aria-label", "data-nodo-id", "data-puerto-id", "data-lado", "cx", "cy", "r"], Xo = ["x", "y", "text-anchor"], Ko = {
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
    const o = e, r = N(() => ({ ...$e, ...o.etiquetas })), t = N(() => ge(r.value.nodo, { tipo: o.nodo.tipo, titulo: x.value }));
    function a(g) {
      const w = g.lado === "entrada" ? r.value.puertoEntrada : r.value.puertoSalida;
      return ge(w, { nombre: g.nombre, id: o.nodo.id });
    }
    const s = N(() => ke(o.nodo, o.config)), x = N(() => o.nodo.datos && o.nodo.datos.titulo ? o.nodo.datos.titulo : o.nodo.id), y = N(() => {
      const g = o.config.radioPuerto, w = [];
      for (const f of ["entrada", "salida"])
        (f === "entrada" ? o.nodo.entradas : o.nodo.salidas).forEach((E, V) => {
          const _ = je(o.nodo, f, V, o.config);
          w.push({
            ...E,
            lado: f,
            cx: _.x,
            cy: _.y,
            // Los nombres de puerto van por fuera del nodo: entradas a la izquierda, salidas a la derecha.
            tx: f === "entrada" ? _.x - g - 6 : _.x + g + 6,
            ancla: f === "entrada" ? "end" : "start"
          });
        });
      return w;
    });
    function v(g) {
      const w = o.puertoResaltado;
      return w === null || w.puerto !== g.id ? "" : w.ok ? "gb-ne-puerto--ok" : "gb-ne-puerto--error";
    }
    return (g, w) => (M(), $("g", {
      class: me(["gb-ne-nodo", { "gb-ne-nodo--seleccionado": e.seleccionado, "gb-ne-nodo--arrastrable": e.arrastrable }]),
      "aria-selected": e.seleccionado ? "true" : "false",
      role: "group",
      tabindex: "0",
      "aria-label": t.value,
      "data-nodo-id": e.nodo.id
    }, [
      C("rect", {
        class: "gb-ne-nodo-cuerpo",
        x: e.nodo.x,
        y: e.nodo.y,
        width: s.value.ancho,
        height: s.value.alto,
        rx: "6"
      }, null, 8, Bo),
      C("rect", {
        class: "gb-ne-cabecera",
        x: e.nodo.x,
        y: e.nodo.y,
        width: s.value.ancho,
        height: e.config.altoCabecera,
        rx: "6"
      }, null, 8, Jo),
      C("text", {
        class: "gb-ne-titulo",
        x: e.nodo.x + 10,
        y: e.nodo.y + 14
      }, ve(x.value), 9, Fo),
      C("text", {
        class: "gb-ne-tipo",
        x: e.nodo.x + 10,
        y: e.nodo.y + 27
      }, ve(e.nodo.tipo), 9, Go),
      g.$slots.nodo ? (M(), $("foreignObject", {
        key: 0,
        x: e.nodo.x + 10,
        y: e.nodo.y + e.config.altoCabecera + 6,
        width: s.value.ancho - 20,
        height: s.value.alto - e.config.altoCabecera - 12
      }, [
        Xe(g.$slots, "nodo", {
          nodo: e.nodo,
          seleccionado: e.seleccionado
        })
      ], 8, Yo)) : he("", !0),
      (M(!0), $(be, null, Se(y.value, (f) => (M(), $(be, {
        key: f.lado + f.id
      }, [
        C("circle", {
          class: me(["gb-ne-puerto", v(f)]),
          role: "button",
          tabindex: "0",
          "aria-label": a(f),
          "data-nodo-id": e.nodo.id,
          "data-puerto-id": f.id,
          "data-lado": f.lado,
          cx: f.cx,
          cy: f.cy,
          r: e.config.radioPuerto
        }, null, 10, Uo),
        C("text", {
          class: "gb-ne-puerto-etiqueta",
          x: f.tx,
          y: f.cy + 4,
          "text-anchor": f.ancla
        }, ve(f.nombre), 9, Xo)
      ], 64))), 128))
    ], 10, _o));
  }
}, Ho = ["d", "aria-label", "data-conexion-id"], Zo = {
  __name: "ConexionVista",
  props: {
    conexion: { type: Object, required: !0 },
    desde: { type: Object, required: !0 },
    hasta: { type: Object, required: !0 },
    seleccionada: { type: Boolean, default: !1 },
    etiquetas: { type: Object, default: () => ({}) }
  },
  setup(e) {
    const o = e, r = N(() => ge({ ...$e, ...o.etiquetas }.conexion, {
      origenNodo: o.conexion.origen.nodo,
      origenPuerto: o.conexion.origen.puerto,
      destinoNodo: o.conexion.destino.nodo,
      destinoPuerto: o.conexion.destino.puerto
    })), t = N(() => ze(o.desde, o.hasta));
    return (a, s) => (M(), $("path", {
      class: me(["gb-ne-conexion", { "gb-ne-conexion--seleccionada": e.seleccionada }]),
      d: t.value,
      fill: "none",
      role: "img",
      "aria-label": r.value,
      "data-conexion-id": e.conexion.id
    }, null, 10, Ho));
  }
}, Ue = [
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
], hn = Object.freeze({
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
}), vn = Object.freeze({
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
function Qo(e) {
  return `--gb-ne-${e.replace(/[A-Z]/g, (o) => `-${o.toLowerCase()}`)}`;
}
function Wo(e) {
  if (e === null || typeof e != "object" || Array.isArray(e) || Object.getPrototypeOf(e) !== Object.prototype && Object.getPrototypeOf(e) !== null) {
    const r = "GrafoLienzo: tema debe ser un objeto plano { clave: valor }";
    throw console.error(r, e), new Error(r);
  }
  const o = {};
  for (const [r, t] of Object.entries(e)) {
    if (!Ue.includes(r)) {
      console.error(`GrafoLienzo: clave de tema desconocida "${r}" (ignorada). Válidas: ${Ue.join(", ")}`);
      continue;
    }
    o[Qo(r)] = t;
  }
  return o;
}
const en = ["aria-label"], on = ["fill"], nn = ["transform"], tn = { class: "gb-ne-capa-conexiones" }, rn = { class: "gb-ne-capa-nodos" }, an = ["d"], ln = ["x", "y", "width", "height"], cn = {
  class: "gb-ne-solo-lector",
  role: "status",
  "aria-live": "polite",
  x: "0",
  y: "0"
}, sn = {
  key: 0,
  class: "gb-ne-error-texto",
  x: "12",
  y: "24",
  role: "alert",
  "aria-live": "assertive"
}, un = {
  key: 0,
  style: { position: "absolute", top: "8px", right: "8px" }
}, dn = 3, xn = {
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
  setup(e, { expose: o, emit: r }) {
    const t = e, a = r;
    if (!t.grafo)
      throw console.error("GrafoLienzo: grafo es requerido"), new Error("GrafoLienzo: grafo es requerido");
    const s = t.historial === null ? Ke(t.grafo) : t.historial, x = t.dimensiones === null ? Ze() : t.dimensiones, y = Vo({ grafo: t.grafo, historial: s, emit: a, props: t }), { nodos: v, conexiones: g, vista: w, seleccion: f } = y, K = N(() => t.tema === null ? {} : Wo(t.tema)), E = I(null), V = N(() => `translate(${w.value.x} ${w.value.y}) scale(${w.value.k})`), _ = N(() => ({ ...$e, ...t.etiquetas })), Q = N(() => _.value.lienzo), Y = I(""), R = I(null);
    function S(n, i = {}) {
      const l = ge(_.value[n], i);
      Y.value = Y.value === l ? `${l} ` : l;
    }
    function ce(n) {
      n.preventDefault();
      const i = E.value.getBoundingClientRect();
      y.zoomRueda(n.deltaY, { x: n.clientX - i.left, y: n.clientY - i.top });
    }
    const D = I({}), T = I(null), U = I(null), W = I(""), ee = I(!1);
    let m = null, X = null;
    function Ee(n) {
      const i = E.value.getBoundingClientRect();
      return { x: n.clientX - i.left, y: n.clientY - i.top };
    }
    function oe(n) {
      return He(Ee(n), w.value);
    }
    function B() {
      const n = Me(f.value);
      a("seleccion", n), n.nodos.length + n.conexiones.length === 0 ? S("seleccionVacia") : S("seleccion", { nodos: n.nodos.length, conexiones: n.conexiones.length });
    }
    function ne(n) {
      if (typeof E.value.setPointerCapture == "function" && n.pointerId !== void 0)
        try {
          E.value.setPointerCapture(n.pointerId);
        } catch (i) {
          console.error("No se pudo capturar el puntero", i);
        }
    }
    function xe(n) {
      if (typeof E.value.releasePointerCapture == "function" && n.pointerId !== void 0)
        try {
          E.value.releasePointerCapture(n.pointerId);
        } catch (i) {
          console.error("No se pudo liberar la captura del puntero", i);
        }
    }
    function se(n) {
      return n.ctrlKey === !0 || n.metaKey === !0 || n.shiftKey === !0;
    }
    let J = /* @__PURE__ */ new Map(), te = null, re = null, ye = null, ae = [];
    const pe = N(() => {
      const n = D.value, i = Object.keys(n);
      if (i.length > 0 && te === v.value && re !== null) {
        const d = re.slice(), h = /* @__PURE__ */ new Set([...i, ...ae]);
        for (const p of h) {
          const j = ye.get(p);
          if (j === void 0) continue;
          const z = te[j], L = n[p], de = L ? { ...z, x: L.x, y: L.y } : z, ie = JSON.stringify(de), H = J.get(p), le = H !== void 0 && H.clave === ie ? H.valor : de;
          J.set(p, { clave: ie, valor: le }), d[j] = le;
        }
        return ae = i, re = d, d;
      }
      const l = /* @__PURE__ */ new Map(), c = v.value.map((d) => {
        const h = n[d.id], p = h ? { ...d, x: h.x, y: h.y } : d, j = JSON.stringify(p), z = J.get(d.id), L = z !== void 0 && z.clave === j ? z.valor : p;
        return l.set(d.id, { clave: j, valor: L }), L;
      });
      return J = l, te = v.value, re = c, ye = new Map(v.value.map((d, h) => [d.id, h])), ae = i, c;
    }), u = N(() => new Map(v.value.map((n) => [n.id, n]))), b = N(() => new Map(pe.value.map((n) => [n.id, n])));
    let O = /* @__PURE__ */ new Map();
    const P = N(() => {
      const n = b.value, i = /* @__PURE__ */ new Map(), l = [];
      for (const c of g.value) {
        const d = n.get(c.origen.nodo), h = n.get(c.destino.nodo);
        if (!d || !h) continue;
        const p = O.get(c.id);
        if (p !== void 0 && p.c === c && p.o === d && p.d === h) {
          i.set(c.id, p), l.push(p.valor);
          continue;
        }
        const j = JSON.stringify([c.origen, c.destino]);
        if (p !== void 0 && p.clave === j && p.o === d && p.d === h) {
          i.set(c.id, p), l.push(p.valor);
          continue;
        }
        try {
          const z = {
            conexion: c,
            desde: Be(d, "salida", c.origen.puerto, x),
            hasta: Be(h, "entrada", c.destino.puerto, x)
          }, L = { clave: j, c, o: d, d: h, valor: z };
          i.set(c.id, L), l.push(z);
        } catch (z) {
          console.error("No se pudo resolver la conexión", c.id, z);
        }
      }
      return O = i, l;
    }), k = N(() => {
      const n = T.value;
      return n === null ? "" : n.invertida ? ze(n.hasta, n.desde) : ze(n.desde, n.hasta);
    }), A = N(() => {
      const n = U.value;
      return n === null ? null : zo(n.inicio, n.fin);
    });
    function F(n) {
      W.value = n, S("error", { mensaje: n }), X !== null && clearTimeout(X), X = setTimeout(() => {
        W.value = "", X = null;
      }, 3e3);
    }
    function oo(n) {
      if (n.button !== void 0 && n.button !== 0) return;
      E.value && typeof E.value.focus == "function" && E.value.focus({ preventScroll: !0 });
      const i = n.target, l = i.closest ? i.closest("[data-puerto-id]") : null, c = i.closest ? i.closest("[data-nodo-id]") : null, d = i.closest ? i.closest("[data-conexion-id]") : null, h = { x: n.clientX, y: n.clientY };
      if (l !== null) {
        if (t.soloLectura) return;
        ao(n, l);
        return;
      }
      if (c !== null) {
        to(n, c.getAttribute("data-nodo-id"));
        return;
      }
      if (d !== null) {
        const p = d.getAttribute("data-conexion-id");
        f.value = se(n) ? Ce(f.value, "conexion", p) : Oe(f.value, "conexion", p), B();
        return;
      }
      if (ne(n), n.shiftKey === !0 && t.seleccionPorRectangulo) {
        const p = oe(n);
        m = { tipo: "marquesina", inicio: h, pointerId: n.pointerId, movido: !1 }, U.value = { inicio: p, fin: p };
      } else
        m = { tipo: "pan", inicio: h, x: n.clientX, y: n.clientY, pointerId: n.pointerId, movido: !1 };
    }
    function no(n) {
      if (m === null) return;
      const i = n.clientX - m.inicio.x, l = n.clientY - m.inicio.y;
      if (!m.movido && Math.hypot(i, l) > dn && (m.movido = !0), m.tipo === "pan") {
        if (!m.movido) return;
        ee.value = !0, y.panearVista(n.clientX - m.x, n.clientY - m.y), m.x = n.clientX, m.y = n.clientY;
      } else m.tipo === "marquesina" ? U.value = { inicio: U.value.inicio, fin: oe(n) } : m.tipo === "nodos" ? Ve(n) : m.tipo === "conexion" && io(n);
    }
    function Pe(n) {
      if (m === null) return;
      const i = m;
      xe(n), i.tipo === "nodos" ? ro(n) : i.tipo === "conexion" ? lo(n) : i.tipo === "marquesina" ? co() : i.tipo === "pan" && !i.movido && !se(n) && (f.value = Z(), B()), ee.value = !1, m = null;
    }
    function to(n, i) {
      if (n.shiftKey === !0 || n.ctrlKey === !0 || n.metaKey === !0 ? f.value = Ce(f.value, "nodo", i) : f.value.nodos.has(i) || (f.value = Oe(f.value, "nodo", i)), B(), t.soloLectura || !f.value.nodos.has(i)) return;
      ne(n);
      const l = {};
      for (const c of v.value)
        f.value.nodos.has(c.id) && (l[c.id] = { x: c.x, y: c.y });
      m = { tipo: "nodos", inicio: { x: n.clientX, y: n.clientY }, origenes: l, pointerId: n.pointerId, movido: !1 };
    }
    function Ve(n) {
      if (m === null || m.tipo !== "nodos" || !m.movido) return;
      const i = { x: n.clientX - m.inicio.x, y: n.clientY - m.inicio.y }, l = t.cuadricula ? 20 : 0, c = {};
      for (const [d, h] of Object.entries(m.origenes))
        c[d] = $o(h, i, w.value.k, l);
      D.value = c;
    }
    function ro(n) {
      if (m === null || m.tipo !== "nodos") return;
      if (!m.movido) {
        D.value = {};
        return;
      }
      Ve(n);
      const l = D.value;
      D.value = {};
      const c = Object.keys(l);
      if (y.ejecutar((h) => {
        for (const p of c) h.moverNodo(p, l[p].x, l[p].y);
      }, "mover")) for (const h of c)
        a("nodo-movido", { id: h, x: l[h].x, y: l[h].y }), S("nodoMovido", { id: h, x: l[h].x, y: l[h].y });
    }
    function Ae() {
      D.value = {}, T.value = null, U.value = null, m = null, ee.value = !1;
    }
    function Le(n, i) {
      return g.value.some((l) => l.destino.nodo === n && l.destino.puerto === i);
    }
    function ao(n, i) {
      const l = i.getAttribute("data-nodo-id"), c = i.getAttribute("data-puerto-id"), d = i.getAttribute("data-lado");
      if (d === "entrada" && Le(l, c)) return;
      const h = u.value.get(l), p = d === "entrada" ? h.entradas : h.salidas, j = je(h, d, p.findIndex((z) => z.id === c), x);
      ne(n), T.value = { desde: j, hasta: j, valida: null, invertida: d === "entrada" }, m = {
        tipo: "conexion",
        inicio: { x: n.clientX, y: n.clientY },
        pointerId: n.pointerId,
        movido: !1,
        extremo: { nodo: l, puerto: c, lado: d }
      };
    }
    function Ie(n) {
      const i = qo(v.value, oe(n), x);
      return i === null ? { hit: null, valida: null } : { hit: i, valida: Je(m.extremo, { nodo: i.nodo, lado: i.lado }) };
    }
    function io(n) {
      const i = oe(n), { hit: l, valida: c } = Ie(n);
      T.value = { ...T.value, hasta: i, valida: c }, ue.value = l === null ? null : { nodo: l.nodo.id, puerto: l.puerto.id, ok: c };
    }
    function lo(n) {
      const { hit: i, valida: l } = Ie(n), c = m.extremo;
      if (T.value = null, ue.value = null, i === null || !l) {
        i !== null && !l && (console.error("Conexión incompatible entre puertos"), F("Conexión no permitida"), a("error-validacion", { mensaje: "Conexión no permitida", origen: void 0, destino: void 0 }));
        return;
      }
      const d = c.lado === "salida" ? c : { nodo: i.nodo.id, puerto: i.puerto.id }, h = c.lado === "salida" ? { nodo: i.nodo.id, puerto: i.puerto.id } : c, p = { nodo: d.nodo, puerto: d.puerto }, j = { nodo: h.nodo, puerto: h.puerto };
      Re(p, j);
    }
    function Re(n, i) {
      const l = t.generarId(), c = y.ejecutar((d) => d.conectar({ id: l, origen: n, destino: i }), "conectar", { origen: n, destino: i });
      return c ? (a("conexion-creada", { id: l, origen: n, destino: i }), S("conexionCreada", { origenNodo: n.nodo, origenPuerto: n.puerto, destinoNodo: i.nodo, destinoPuerto: i.puerto })) : F("No se pudo crear la conexión"), c;
    }
    const ue = I(null);
    function co() {
      const n = A.value;
      if (U.value = null, n === null) return;
      const i = Mo(v.value, n, x), l = new Set(i), c = g.value.filter((h) => l.has(h.origen.nodo) && l.has(h.destino.nodo)).map((h) => h.id);
      let d = Ge(Z(), "nodo", i);
      d = Ge(d, "conexion", c, { añadir: !0 }), f.value = d, B();
    }
    const so = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    function uo(n) {
      const i = n.getAttribute("data-nodo-id"), l = n.getAttribute("data-puerto-id"), c = n.getAttribute("data-lado"), d = R.value;
      if (d === null) {
        if (c !== "salida") return;
        R.value = { nodo: i, puerto: l, lado: c }, S("conexionIniciada");
        return;
      }
      if (!Je(d, { nodo: i, lado: c }) || Le(i, l)) {
        console.error("Conexión incompatible entre puertos (teclado)"), F("Conexión no permitida"), a("error-validacion", { mensaje: "Conexión no permitida", origen: void 0, destino: void 0 });
        return;
      }
      R.value = null, Re({ nodo: d.nodo, puerto: d.puerto }, { nodo: i, puerto: l });
    }
    function fo(n) {
      if (n.key === "Escape") {
        R.value !== null && (R.value = null, S("conexionCancelada")), Ae();
        return;
      }
      const i = n.target, l = i && i.closest ? i.closest("[data-puerto-id]") : null, c = i && i.closest ? i.closest("[data-nodo-id]") : null, d = n.key === "Enter" || n.key === " ";
      if (l !== null && d) {
        n.preventDefault(), t.soloLectura || uo(l);
        return;
      }
      if (l === null && c !== null) {
        const j = c.getAttribute("data-nodo-id");
        if (d) {
          n.preventDefault(), f.value = se(n) ? Ce(f.value, "nodo", j) : Oe(f.value, "nodo", j), B();
          return;
        }
        const z = so[n.key];
        if (z !== void 0) {
          if (n.preventDefault(), t.soloLectura) return;
          const L = v.value.find((le) => le.id === j);
          if (!L) return;
          const de = n.shiftKey === !0 ? 50 : 10, ie = L.x + z[0] * de, H = L.y + z[1] * de;
          y.ejecutar((le) => le.moverNodo(j, ie, H), "mover") && (a("nodo-movido", { id: j, x: ie, y: H }), S("nodoMovido", { id: j, x: ie, y: H }));
          return;
        }
      }
      let h = null;
      try {
        h = eo(n);
      } catch (j) {
        console.error("Tecla no interpretable:", j);
      }
      const p = { n: v.value.length, c: g.value.length };
      y.alTecla(n) && (h === "deshacer" ? S("deshacer") : h === "rehacer" ? S("rehacer") : h === "borrar" && (v.value.length < p.n ? S("nodosEliminados", { cantidad: p.n - v.value.length }) : S("conexionEliminada")));
    }
    xo(() => E.value.addEventListener("wheel", ce, { passive: !1 })), yo(() => {
      X !== null && clearTimeout(X), E.value && E.value.removeEventListener("wheel", ce);
    });
    function De() {
      const n = E.value.getBoundingClientRect();
      y.ajustarVista(n.width, n.height);
    }
    const ho = {
      zoomRueda(n) {
        const i = E.value.getBoundingClientRect();
        y.zoomRueda(n, { x: i.width / 2, y: i.height / 2 });
      },
      ajustarVista: De,
      restablecerVista: () => y.restablecerVista()
    };
    return o({
      ...y,
      ajustarVista: De,
      cancelarArrastre: Ae,
      conexionTemporal: T,
      posicionesTemporales: D,
      conexionTeclado: R,
      anuncio: Y,
      nodos: v,
      conexiones: g,
      vista: w,
      seleccion: f
    }), (n, i) => (M(), $("div", {
      class: "gb-ne-contenedor",
      style: po([{ position: "relative", width: "100%", height: "100%" }, K.value])
    }, [
      (M(), $("svg", {
        ref_key: "svg",
        ref: E,
        class: me(["gb-ne-lienzo", { "gb-ne-lienzo--panning": ee.value }]),
        role: "application",
        tabindex: "0",
        onPointerdown: oo,
        onPointermove: no,
        onPointerup: Pe,
        onPointercancel: Pe,
        onKeydown: fo,
        "aria-label": Q.value
      }, [
        i[0] || (i[0] = C("defs", null, [
          C("pattern", {
            id: "gb-ne-patron",
            width: "20",
            height: "20",
            patternUnits: "userSpaceOnUse"
          }, [
            C("circle", {
              cx: "1",
              cy: "1",
              r: "1",
              class: "gb-ne-punto"
            })
          ])
        ], -1)),
        C("rect", {
          class: "gb-ne-fondo",
          width: "100%",
          height: "100%",
          fill: e.cuadricula ? "url(#gb-ne-patron)" : "transparent"
        }, null, 8, on),
        C("g", {
          transform: V.value,
          class: "gb-ne-mundo"
        }, [
          C("g", tn, [
            (M(!0), $(be, null, Se(P.value, (l) => (M(), Te(Zo, {
              key: l.conexion.id,
              conexion: l.conexion,
              desde: l.desde,
              hasta: l.hasta,
              seleccionada: fe(Ye)(fe(f), "conexion", l.conexion.id),
              etiquetas: e.etiquetas
            }, null, 8, ["conexion", "desde", "hasta", "seleccionada", "etiquetas"]))), 128))
          ]),
          C("g", rn, [
            (M(!0), $(be, null, Se(pe.value, (l) => (M(), Te(Ko, {
              key: l.id,
              nodo: l,
              config: fe(x),
              seleccionado: fe(Ye)(fe(f), "nodo", l.id),
              arrastrable: !e.soloLectura,
              etiquetas: e.etiquetas,
              "puerto-resaltado": ue.value !== null && ue.value.nodo === l.id ? ue.value : null
            }, mo({ _: 2 }, [
              n.$slots.nodo ? {
                name: "nodo",
                fn: bo((c) => [
                  Xe(n.$slots, "nodo", go({ ref_for: !0 }, c))
                ]),
                key: "0"
              } : void 0
            ]), 1032, ["nodo", "config", "seleccionado", "arrastrable", "etiquetas", "puerto-resaltado"]))), 128))
          ]),
          T.value ? (M(), $("path", {
            key: 0,
            class: "gb-ne-conexion gb-ne-conexion--temporal",
            d: k.value,
            fill: "none"
          }, null, 8, an)) : he("", !0),
          A.value ? (M(), $("rect", {
            key: 1,
            class: "gb-ne-marquesina",
            x: A.value.x,
            y: A.value.y,
            width: A.value.ancho,
            height: A.value.alto
          }, null, 8, ln)) : he("", !0)
        ], 8, nn),
        C("text", cn, ve(Y.value), 1),
        W.value ? (M(), $("text", sn, ve(W.value), 1)) : he("", !0)
      ], 42, en)),
      e.mostrarControles ? (M(), $("div", un, [
        wo(To, {
          controlesDe: ho,
          etiquetas: e.etiquetas
        }, null, 8, ["etiquetas"])
      ])) : he("", !0)
    ], 4));
  }
};
export {
  Ue as CLAVES_TEMA,
  To as ControlesLienzo,
  xn as GrafoLienzo,
  Wo as temaAVariables,
  hn as temaClaro,
  vn as temaOscuro
};
//# sourceMappingURL=vue-greenborn-node-editor.js.map
