import { reactive as Y, ref as G, openBlock as m, createElementBlock as p, withModifiers as We, toDisplayString as j, createCommentVNode as T, Fragment as R, renderList as Z, unref as d, mergeProps as Xe, createElementVNode as $, createTextVNode as ae, withDirectives as q, vModelCheckbox as we, vModelSelect as oe, vModelText as ke, vModelDynamic as ie, computed as S, watch as $e, createVNode as er } from "vue";
import { BtnConfig as J, TableEditor as rr } from "@greenborn/vue-table-editor";
import { useModal as ye } from "@greenborn/vue-greenborn-modal-manager";
const Oe = ["listar", "crear", "editar", "eliminar"], nr = 4, tr = {
  text: "text",
  number: "number",
  date: "date",
  boolean: "checkbox",
  select: "select",
  multiselect: "multiselect"
}, or = [
  "text",
  "number",
  "date",
  "checkbox",
  "select",
  "multiselect",
  "textarea",
  "markdown",
  "email"
];
function w(e, t) {
  if (e == null || e === "")
    throw new Error(`[crud] Parámetro requerido faltante: ${t}`);
  return e;
}
function ir({ recurso: e, endpoint: t, http: n, permisos: r }) {
  if (w(e, "recurso"), w(t, "endpoint"), w(n, "http"), typeof n.get != "function" || typeof n.post != "function" || typeof n.put != "function" || typeof n.delete != "function")
    throw new Error('[crud] "http" debe exponer get, post, put y delete');
  if (!Array.isArray(r))
    throw new Error('[crud] "permisos" es requerido y debe ser un array de strings');
  return !0;
}
function lr(e) {
  w(e, "recurso");
  const t = {};
  for (const n of Oe)
    t[n] = `${e}.${n}`;
  return t;
}
function Ne(e, t) {
  if (!Array.isArray(e))
    throw new Error('[crud] tienePermiso: "permisos" debe ser un array');
  return e.includes(t);
}
function Fe(e) {
  if (w(e, "campo"), w(e.field, "campo.field"), e.form_type !== void 0) {
    if (!or.includes(e.form_type))
      throw new Error(`[crud] form_type inválido en "${e.field}": ${e.form_type}`);
    return e.form_type;
  }
  const t = tr[e.type];
  return t === void 0 ? "text" : t;
}
function Q(e) {
  if (!Array.isArray(e))
    throw new Error('[crud] camposFormulario: "campos" debe ser un array');
  return e.filter((t) => t.writable !== !1).map((t) => ({ ...t, form_type: Fe(t) }));
}
function ar(e, t) {
  if (!Array.isArray(e))
    throw new Error('[crud] combinarOpciones: "campos" debe ser un array');
  if (t == null) return e;
  if (!Array.isArray(t))
    throw new Error('[crud] combinarOpciones: "fieldsDef" debe ser un array o null');
  return e.map((n) => {
    const r = t.find((i) => i !== null && typeof i == "object" && i.field === n.field);
    if (r === void 0) return n;
    const o = {};
    n.options === void 0 && Array.isArray(r.options) && (o.options = r.options);
    for (const i of ["sortable", "filterable"])
      n[i] === void 0 && r[i] !== void 0 && (o[i] = r[i]);
    return Object.keys(o).length === 0 ? n : { ...n, ...o };
  });
}
function be(e) {
  return w(e, "campo"), Array.isArray(e.options) ? e.options : [];
}
function sr(e) {
  if (w(e, "campo"), e.filas === void 0) return nr;
  if (!Number.isInteger(e.filas) || e.filas < 1)
    throw new Error(`[crud] "filas" inválido en "${e.field}": debe ser un entero >= 1`);
  return e.filas;
}
function Ve(e) {
  return e == null ? !0 : Array.isArray(e) ? e.length === 0 : String(e).trim() === "";
}
function ur(e) {
  if (!Array.isArray(e))
    throw new Error('[crud] fieldsDefDesdeCampos: "campos" debe ser un array');
  return e.map((t) => {
    w(t.field, "campo.field");
    const n = {
      field: t.field,
      headerName: t.headerName === void 0 ? t.field : t.headerName,
      type: t.type,
      // TableEditor toma `sortable` ausente como ordenable y el back como no ordenable: se envía explícito.
      sortable: t.sortable === void 0 ? !1 : t.sortable,
      filterable: t.filterable === void 0 ? !1 : t.filterable,
      form_type: Fe(t)
    };
    return t.css !== void 0 && (n.css = t.css), n;
  });
}
const De = (e) => e === !0 || e === 1 || e === "1" || e === "true", dr = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?\s*(Z|[+-]\d{2}(:?\d{2})?)$/i, cr = /^\d{4}-\d{2}-\d{2}/;
function fr(e) {
  if (e instanceof Date || typeof e == "string" && dr.test(e)) {
    const n = new Date(e);
    if (!Number.isNaN(n.getTime())) {
      const r = (o) => String(o).padStart(2, "0");
      return `${String(n.getFullYear()).padStart(4, "0")}-${r(n.getMonth() + 1)}-${r(n.getDate())}`;
    }
  }
  return typeof e == "string" && cr.test(e) ? e.slice(0, 10) : e;
}
function he(e, t) {
  const n = {};
  for (const r of Q(e)) {
    const o = t == null ? void 0 : t[r.field];
    r.form_type === "checkbox" ? n[r.field] = De(o) : r.form_type === "multiselect" ? n[r.field] = Array.isArray(o) ? o.slice() : [] : o == null ? n[r.field] = "" : n[r.field] = r.form_type === "date" ? fr(o) : o;
  }
  return n;
}
function mr(e, t) {
  const n = {};
  for (const r of Q(e)) {
    const o = t[r.field];
    if (r.form_type === "checkbox") continue;
    const i = Ve(o);
    if (r.required === !0 && i) {
      n[r.field] = `${r.headerName === void 0 ? r.field : r.headerName} es obligatorio`;
      continue;
    }
    if (r.form_type === "number" && !i && Number.isNaN(Number(o))) {
      n[r.field] = "Debe ser un número";
      continue;
    }
    r.maxLength !== void 0 && !i && String(o).length > r.maxLength && (n[r.field] = `Máximo ${r.maxLength} caracteres`);
  }
  return n;
}
function pr(e, t) {
  const n = {};
  for (const r of Q(e)) {
    const o = t[r.field];
    r.form_type === "checkbox" ? n[r.field] = De(o) : r.form_type === "multiselect" ? n[r.field] = Array.isArray(o) ? o.slice() : [] : Ve(o) ? n[r.field] = null : r.form_type === "number" ? n[r.field] = Number(o) : n[r.field] = o;
  }
  return n;
}
const yr = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
function br(e) {
  return String(e).replace(/[&<>"']/g, (t) => yr[t]);
}
function Ee(e, t) {
  const n = be(e).find((r) => String(r.value) === String(t));
  return n === void 0 ? void 0 : n.label;
}
function hr(e, t) {
  w(e, "campo"), w(t, "fila");
  const n = t[e.field], r = `${e.field}_etiqueta`;
  if (t[r] !== void 0 && t[r] !== null)
    return String(t[r]);
  if (e.form_type === "multiselect" || e.type === "multiselect")
    return Array.isArray(n) ? n.map((i) => {
      const a = Ee(e, i);
      return String(a === void 0 ? i : a);
    }).join(", ") : n == null ? "" : String(n);
  if (n == null) return "";
  const o = Ee(e, n);
  return String(o === void 0 ? n : o);
}
function vr(e) {
  if (e == null) return {};
  if (!Array.isArray(e))
    throw new Error('[crud] formateadoresCeldas: "campos" debe ser un array o null');
  const t = {};
  for (const n of e)
    t[n.field] = (r) => hr(n, r);
  return t;
}
function gr(e) {
  if (typeof e != "string")
    throw new Error('[crud] markdownAHtmlSeguro: "texto" debe ser string');
  const t = (i) => i.replace(/`([^`]+)`/g, "<code>$1</code>").replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>").replace(/\*([^*]+)\*/g, "<em>$1</em>"), n = [];
  let r = [];
  const o = () => {
    r.length > 0 && (n.push(`<p>${r.join("<br>")}</p>`), r = []);
  };
  for (const i of br(e).split(/\r?\n/)) {
    const a = /^(#{1,3})\s+(.*)$/.exec(i);
    if (a !== null) {
      o();
      const c = a[1].length;
      n.push(`<h${c}>${t(a[2])}</h${c}>`);
    } else i.trim() === "" ? o() : r.push(t(i));
  }
  return o(), n.join(`
`);
}
function le(e) {
  let t = null;
  e !== null && typeof e == "object" && e.response && typeof e.response == "object" ? t = e.response.data === void 0 ? null : e.response.data : e !== null && typeof e == "object" && e.status === !1 && (t = e);
  const n = t && typeof t.message == "string" ? t.message : e instanceof Error ? e.message : "Error desconocido", r = t && t.errors && typeof t.errors == "object" ? t.errors : {};
  return { message: n, errors: r };
}
function pe(e) {
  return e !== null && typeof e == "object" && e.status === !1;
}
const Pe = {
  igual: "Igual a",
  distinto: "Distinto de",
  contiene: "Contiene",
  en: "En la lista",
  rango: "Entre",
  nulo: "Es nulo"
};
function se(e) {
  return w(e, "campo"), e.filterable !== !0 ? [] : Array.isArray(e.operadores) ? e.operadores.filter((t) => Pe[t] !== void 0 && !(t === "en" && e.type === "boolean")) : [];
}
function te(e, t) {
  if (t == null) return;
  const n = String(t).trim();
  if (n !== "") {
    if (e.type === "number") {
      const r = Number(n);
      if (Number.isNaN(r)) throw new Error(`[crud] "${e.field}": debe ser un número`);
      return r;
    }
    if (e.type === "boolean") {
      if (n === "si") return !0;
      if (n === "no") return !1;
      throw new Error(`[crud] "${e.field}": debe ser si o no`);
    }
    return n;
  }
}
function _r(e, t) {
  if (!Array.isArray(e)) throw new Error('[crud] construirFiltrosAvanzados: "campos" debe ser un array');
  const n = {};
  for (const r of e) {
    const o = t[r.field];
    if (o == null) continue;
    const i = o.op;
    if (!(i === void 0 || i === "" || i === null)) {
      if (!se(r).includes(i))
        throw new Error(`[crud] operador "${i}" no permitido en "${r.field}"`);
      if (i === "rango") {
        const a = te(r, o.desde), c = te(r, o.hasta);
        if (a === void 0 && c === void 0) continue;
        const b = { op: i };
        a !== void 0 && (b.desde = a), c !== void 0 && (b.hasta = c), n[r.field] = b;
      } else if (i === "en") {
        const a = String(o.valor === void 0 || o.valor === null ? "" : o.valor).split(",").map((c) => c.trim()).filter((c) => c !== "").map((c) => te(r, c));
        if (a.length === 0) continue;
        n[r.field] = { op: i, valor: a };
      } else if (i === "nulo")
        (o.valor === "si" || o.valor === "no") && (n[r.field] = { op: i, valor: o.valor === "si" });
      else {
        const a = te(r, o.valor);
        if (a === void 0) continue;
        n[r.field] = { op: i, valor: a };
      }
    }
  }
  return n;
}
function wr(e, t) {
  let n = {};
  if (e != null && e !== "") {
    if (typeof e != "string") throw new Error('[crud] combinarFiltros: "filters" debe ser string JSON');
    const o = JSON.parse(e);
    if (o === null || typeof o != "object" || Array.isArray(o))
      throw new Error('[crud] combinarFiltros: "filters" debe ser un objeto JSON');
    n = o;
  }
  const r = { ...n, ...t ?? {} };
  return Object.keys(r).length === 0 ? void 0 : JSON.stringify(r);
}
function Ue(e) {
  w(e, "paginacion");
  const n = (Array.isArray(e.tamanosPermitidos) ? e.tamanosPermitidos : [10, 25, 50, 100, 200]).filter((r) => r <= e.tamanoMaximo);
  return n.includes(e.tamanoDefecto) || n.push(e.tamanoDefecto), [...new Set(n)].sort((r, o) => r - o);
}
function Ae(e, t) {
  if (t == null) return;
  const n = Ue(t);
  return e !== void 0 && n.includes(Number(e)) ? Number(e) : t.tamanoDefecto;
}
const Se = ["listar", "crear", "editar", "eliminar"];
function kr(e, { recurso: t }) {
  w(t, "recurso");
  const n = { botones: {}, campos: {} };
  for (const a of Se) n.botones[a] = null;
  if (e == null) return n;
  if (typeof e != "object") throw new Error('[crud] "ayuda" debe ser un objeto');
  let r = null;
  if (typeof e.clave == "function") {
    if (r = e.clave({ recurso: t }), typeof r != "string" || r === "") throw new Error("[crud] ayuda.clave(ctx) debe devolver un string no vacío");
  } else if (e.clave !== void 0) {
    if (typeof e.clave != "string" || e.clave === "") throw new Error("[crud] ayuda.clave debe ser string o función");
    r = e.clave;
  }
  const o = e.botones === void 0 ? {} : e.botones;
  for (const a of Se) {
    const c = o[a];
    if (!(c === void 0 || c === !1))
      if (c === !0) {
        if (r === null) throw new Error(`[crud] ayuda.botones.${a}: true requiere ayuda.clave`);
        n.botones[a] = `${r}-${a}`;
      } else if (typeof c == "string" && c !== "")
        n.botones[a] = c;
      else
        throw new Error(`[crud] ayuda.botones.${a} debe ser string, true o false`);
  }
  const i = o.campo === void 0 ? {} : o.campo;
  if (i === null || typeof i != "object") throw new Error("[crud] ayuda.botones.campo debe ser un objeto");
  for (const [a, c] of Object.entries(i))
    if (c === !0) {
      if (r === null) throw new Error(`[crud] ayuda.botones.campo.${a}: true requiere ayuda.clave`);
      n.campos[a] = `${r}-campo-${a}`;
    } else if (typeof c == "string" && c !== "")
      n.campos[a] = c;
    else if (c !== !1 && c !== void 0)
      throw new Error(`[crud] ayuda.botones.campo.${a} debe ser string, true o false`);
  return n;
}
function $r(e) {
  return e == null ? {} : { "data-help": e };
}
function Er(e) {
  return w(e, "recurso"), `te_cfg_${e}`;
}
function kn(e, t = "crud_prefs:") {
  return w(e, "storage"), {
    leer(n) {
      try {
        return e.getItem(`${t}${n}`);
      } catch (r) {
        return console.error("[crud] preferencias locales: error al leer", r), null;
      }
    },
    guardar(n, r) {
      try {
        e.setItem(`${t}${n}`, typeof r == "string" ? r : JSON.stringify(r));
      } catch (o) {
        console.error("[crud] preferencias locales: error al guardar", o);
      }
    }
  };
}
function Ar(e, t) {
  if (e == null) return null;
  if (typeof e.leer != "function" || typeof e.guardar != "function")
    throw new Error('[crud] "preferencias" debe exponer leer(clave) y guardar(clave, valor)');
  const n = Er(t), r = {};
  return {
    get misValores() {
      return r;
    },
    valor(o) {
      const i = r[o];
      return i == null || i === "" ? null : i;
    },
    async fetchMisPreferencias() {
      try {
        const o = await e.leer(n);
        o != null && (r[n] = o);
      } catch (o) {
        console.error("[crud] error al leer preferencias de columnas:", o);
      }
    },
    async guardarValores(o) {
      let i = { status: !0 };
      for (const [a, c] of Object.entries(o)) {
        r[a] = c;
        try {
          await e.guardar(a, c);
        } catch (b) {
          console.error("[crud] error al guardar preferencias de columnas:", b), i = { status: !1, error: String(b && b.message ? b.message : b) };
        }
      }
      return i;
    }
  };
}
const me = ["crear", "editar", "eliminar", "listar"];
function qe(e) {
  if (e == null)
    return { crear: !0, editar: !0, eliminar: !0, listar: !0 };
  if (typeof e != "object" || Array.isArray(e))
    throw new Error('[crud] "acciones" debe ser un objeto { crear, editar, eliminar, listar } con booleanos');
  for (const n of Object.keys(e)) {
    if (!me.includes(n))
      throw new Error(`[crud] "acciones" tiene una clave desconocida: "${n}" (válidas: ${me.join(", ")})`);
    if (typeof e[n] != "boolean")
      throw new Error(`[crud] "acciones.${n}" debe ser booleano`);
  }
  const t = {};
  for (const n of me)
    t[n] = e[n] === void 0 ? !0 : e[n];
  return t;
}
function Sr(e, t, n, r) {
  if (!Oe.includes(r))
    throw new Error(`[crud] acción desconocida: "${r}"`);
  const o = qe(e), i = lr(n)[r];
  return o[r] === !0 && Ne(t, i);
}
const Cr = ["componente", "footer"];
function Ce(e) {
  return typeof e == "function" || e !== null && typeof e == "object" && !Array.isArray(e);
}
function xr(e) {
  if (e == null) return null;
  if (typeof e != "object" || Array.isArray(e))
    throw new Error('[crud] "formulario" debe ser un objeto { componente, footer? }');
  for (const t of Object.keys(e))
    if (!Cr.includes(t))
      throw new Error(`[crud] "formulario" tiene una clave desconocida: "${t}" (válidas: componente, footer)`);
  if (!Ce(e.componente))
    throw new Error('[crud] "formulario.componente" es requerido y debe ser un componente Vue');
  if (e.footer !== void 0 && !Ce(e.footer))
    throw new Error('[crud] "formulario.footer" debe ser un componente Vue');
  return {
    componente: e.componente,
    footer: e.footer === void 0 ? null : e.footer
  };
}
function jr({ modo: e, fila: t, campos: n, valores: r, guardar: o, modalState: i }) {
  if (e !== "crear" && e !== "editar")
    throw new Error(`[crud] modo de formulario inválido: ${e}`);
  if (e === "editar" && (t === null || typeof t != "object"))
    throw new Error('[crud] construirParametrosFormulario: "fila" es requerida en modo editar');
  if (e === "crear" && t !== null)
    throw new Error('[crud] construirParametrosFormulario: "fila" debe ser null en modo crear');
  if (!Array.isArray(n)) throw new Error('[crud] construirParametrosFormulario: "campos" debe ser un array');
  if (r === null || typeof r != "object") throw new Error('[crud] construirParametrosFormulario: "valores" debe ser un objeto');
  if (typeof o != "function") throw new Error('[crud] construirParametrosFormulario: "guardar" debe ser una función');
  if (i === null || typeof i != "object") throw new Error('[crud] construirParametrosFormulario: "modalState" debe ser un objeto');
  return { modo: e, fila: t, campos: n, valores: r, guardar: o, _modalState: i };
}
function xe(e, t) {
  const { message: n, errors: r } = le(e), o = t.map((_) => _.field), i = {};
  for (const _ of Object.keys(r))
    o.includes(_) && (i[_] = r[_]);
  const a = Object.keys(r).filter((_) => !o.includes(_)), c = [n, ...a.map((_) => `${_}: ${r[_]}`)], b = Object.keys(r).length === 0 || a.length > 0 ? c.join(" ") : "";
  return { errores: i, errorGeneral: b };
}
async function Me({ campos: e, valores: t, modo: n, id: r, fila: o, ejecutar: i, alEnviar: a }) {
  const c = mr(e, t);
  if (Object.keys(c).length > 0)
    return { ok: !1, errores: c, errorGeneral: "" };
  a();
  try {
    const b = pr(e, t);
    if (n === "editar" && o !== void 0 && o !== null) {
      const O = he(e, o);
      for (const D of Q(e))
        D.form_type === "date" && t[D.field] === O[D.field] && delete b[D.field];
    }
    const _ = await i(n, r, b);
    return pe(_) ? (console.error("[crud] el servidor rechazó el guardado:", _), { ok: !1, ...xe(_, e) }) : { ok: !0, errores: {}, errorGeneral: "" };
  } catch (b) {
    return console.error("[crud] error al guardar formulario:", b), { ok: !1, ...xe(b, e) };
  }
}
const Or = {
  key: 0,
  class: "crud-error crud-error-general"
}, Nr = ["for"], Fr = {
  key: 0,
  class: "crud-required"
}, Vr = ["id", "onUpdate:modelValue"], Dr = ["id", "onUpdate:modelValue"], Pr = {
  key: 0,
  value: "",
  disabled: ""
}, Ur = {
  key: 1,
  value: ""
}, qr = ["value"], Mr = ["id"], Lr = ["onUpdate:modelValue", "value"], Rr = {
  key: 0,
  class: "crud-help"
}, Tr = ["id", "onUpdate:modelValue", "rows", "maxlength"], Ir = {
  key: 4,
  class: "crud-markdown"
}, zr = ["id", "onUpdate:modelValue", "rows", "maxlength"], Gr = { class: "crud-markdown-barra" }, Hr = ["onClick"], Br = ["innerHTML"], Kr = ["id", "onUpdate:modelValue", "type", "maxlength"], Jr = {
  key: 6,
  class: "crud-error"
}, Yr = {
  __name: "FormCrud",
  props: {
    parametros: { type: Object, required: !0 }
  },
  setup(e) {
    const t = e, { ocultar_modal: n } = ye(), r = t.parametros, o = r.campos, i = Y(he(o, r.fila)), a = Y({}), c = G(""), b = Y({});
    function _(g) {
      return $r(r.ayudaCampos === void 0 ? void 0 : r.ayudaCampos[g.field]);
    }
    function O(g) {
      return `crud-${r.modo}-${g.field}`;
    }
    function D(g) {
      return be(g);
    }
    function H(g) {
      return sr(g);
    }
    function h(g) {
      const E = i[g.field];
      return E == null ? "" : String(E);
    }
    function F(g) {
      b[g.field] = b[g.field] !== !0;
    }
    function I(g) {
      return g.form_type === "date" ? "date" : g.form_type === "number" ? "number" : g.form_type === "email" ? "email" : "text";
    }
    function z() {
      for (const g of Object.keys(a)) delete a[g];
      c.value = "";
    }
    async function P() {
      z();
      const g = r._modalState, E = await Me({
        campos: o,
        valores: i,
        modo: r.modo,
        id: r.id,
        fila: r.fila,
        ejecutar: r.ejecutar,
        alEnviar: () => {
          g.guardando = !0;
        }
      });
      if (g.guardando = !1, E.ok) {
        n(r._modal_cod), r.onGuardado();
        return;
      }
      Object.assign(a, E.errores), c.value = E.errorGeneral;
    }
    return r._modalState.guardar = P, (g, E) => (m(), p("form", {
      class: "crud-form",
      novalidate: "",
      onSubmit: We(P, ["prevent"])
    }, [
      c.value ? (m(), p("div", Or, j(c.value), 1)) : T("", !0),
      (m(!0), p(R, null, Z(d(o), (s) => (m(), p("div", Xe({
        key: s.field,
        class: "crud-field"
      }, { ref_for: !0 }, _(s)), [
        $("label", {
          for: O(s)
        }, [
          ae(j(s.headerName === void 0 ? s.field : s.headerName) + " ", 1),
          s.required === !0 ? (m(), p("span", Fr, "*")) : T("", !0)
        ], 8, Nr),
        s.form_type === "checkbox" ? q((m(), p("input", {
          key: 0,
          id: O(s),
          "onUpdate:modelValue": (y) => i[s.field] = y,
          type: "checkbox",
          class: "crud-checkbox"
        }, null, 8, Vr)), [
          [we, i[s.field]]
        ]) : s.form_type === "select" ? q((m(), p("select", {
          key: 1,
          id: O(s),
          "onUpdate:modelValue": (y) => i[s.field] = y,
          class: "crud-input"
        }, [
          s.required === !0 ? (m(), p("option", Pr, "— Seleccionar —")) : (m(), p("option", Ur, "— Seleccionar —")),
          (m(!0), p(R, null, Z(D(s), (y) => (m(), p("option", {
            key: String(y.value),
            value: y.value
          }, j(y.label), 9, qr))), 128))
        ], 8, Dr)), [
          [oe, i[s.field]]
        ]) : s.form_type === "multiselect" ? (m(), p("div", {
          key: 2,
          id: O(s),
          class: "crud-checks",
          role: "group"
        }, [
          (m(!0), p(R, null, Z(D(s), (y) => (m(), p("label", {
            key: String(y.value),
            class: "crud-check"
          }, [
            q($("input", {
              "onUpdate:modelValue": (C) => i[s.field] = C,
              type: "checkbox",
              class: "crud-checkbox",
              value: y.value
            }, null, 8, Lr), [
              [we, i[s.field]]
            ]),
            ae(" " + j(y.label), 1)
          ]))), 128)),
          D(s).length === 0 ? (m(), p("div", Rr, "Sin opciones disponibles.")) : T("", !0)
        ], 8, Mr)) : s.form_type === "textarea" ? q((m(), p("textarea", {
          key: 3,
          id: O(s),
          "onUpdate:modelValue": (y) => i[s.field] = y,
          rows: H(s),
          maxlength: s.maxLength,
          class: "crud-input"
        }, null, 8, Tr)), [
          [ke, i[s.field]]
        ]) : s.form_type === "markdown" ? (m(), p("div", Ir, [
          q($("textarea", {
            id: O(s),
            "onUpdate:modelValue": (y) => i[s.field] = y,
            rows: H(s),
            maxlength: s.maxLength,
            class: "crud-input"
          }, null, 8, zr), [
            [ke, i[s.field]]
          ]),
          $("div", Gr, [
            E[0] || (E[0] = $("small", { class: "crud-help" }, "Acepta markdown.", -1)),
            $("button", {
              type: "button",
              class: "crud-btn-preview",
              onClick: (y) => F(s)
            }, j(b[s.field] === !0 ? "Editar" : "Vista previa"), 9, Hr)
          ]),
          b[s.field] === !0 ? (m(), p("div", {
            key: 0,
            class: "crud-markdown-preview",
            innerHTML: d(gr)(h(s))
          }, null, 8, Br)) : T("", !0)
        ])) : q((m(), p("input", {
          key: 5,
          id: O(s),
          "onUpdate:modelValue": (y) => i[s.field] = y,
          type: I(s),
          maxlength: s.maxLength,
          class: "crud-input"
        }, null, 8, Kr)), [
          [ie, i[s.field]]
        ]),
        a[s.field] ? (m(), p("div", Jr, j(a[s.field]), 1)) : T("", !0)
      ], 16))), 128))
    ], 32));
  }
}, Zr = { class: "gmm-footer-bar" }, Qr = ["disabled"], je = {
  __name: "FormCrudFooter",
  props: {
    parametros: { type: Object, required: !0 }
  },
  setup(e) {
    const t = e, { ocultar_modal: n } = ye(), r = t.parametros._modalState;
    function o() {
      if (r.guardar === null)
        throw new Error("[crud] el formulario no registró su función guardar");
      return r.guardar();
    }
    function i() {
      n(t.parametros._modal_cod);
    }
    return (a, c) => (m(), p("div", Zr, [
      $("button", {
        type: "button",
        class: "gmm-btn gmm-btn-secondary",
        onClick: i
      }, "Cancelar"),
      $("button", {
        type: "button",
        class: "gmm-btn gmm-btn-success",
        disabled: d(r).guardando,
        onClick: o
      }, j(d(r).guardando ? "Guardando…" : "Guardar"), 9, Qr)
    ]));
  }
};
function Wr(e) {
  ir({ recurso: e.recurso, endpoint: e.endpoint, http: e.http, permisos: d(e.permisos) });
  const t = S(() => qe(d(e.acciones)));
  t.value;
  const n = S(() => xr(d(e.formulario)));
  n.value;
  const r = e.pk === void 0 ? "id" : e.pk, o = Ar(e.preferencias, e.recurso), i = kr(e.ayuda, { recurso: e.recurso }), a = G(null), c = Y({}), b = G({}), _ = G(""), { mostrar_modal: O, ocultar_modal: D, mostrar_alerta: H, mostrar_confirm: h } = ye(), F = (l) => H(l, { texto_plano: !0 }), I = e.http, z = e.endpoint, P = S(() => {
    const l = d(e.elemento);
    return l == null || l.singular === void 0 ? "Registro" : l.singular;
  });
  function g() {
    const l = d(e.accionesExtra);
    return l ?? [];
  }
  const E = G(null), s = G(null), y = S(() => {
    const l = E.value;
    return l === null ? [] : l.filter((u) => se(u).length > 0);
  });
  function C(l) {
    for (const u of l)
      se(u).length !== 0 && c[u.field] === void 0 && (c[u.field] = { op: "", valor: "", desde: "", hasta: "" });
  }
  function f() {
    _.value = "";
    try {
      b.value = _r(y.value, c);
    } catch (l) {
      console.error("[crud] filtros inválidos:", l), _.value = l.message;
      return;
    }
    K();
  }
  function k() {
    for (const l of Object.keys(c))
      c[l] = { op: "", valor: "", desde: "", hasta: "" };
    b.value = {}, _.value = "", K();
  }
  const ue = S(() => d(e.permisos)), L = (l) => Sr(t.value, ue.value, e.recurso, l);
  function Le() {
    const l = d(e.campos);
    return l != null;
  }
  const ee = S(() => Le() ? ar(d(e.campos), E.value) : E.value);
  function K() {
    s.value !== null && s.value.refresh();
  }
  function Re(l) {
    s.value = l;
  }
  function ve(l) {
    const { message: u, errors: v } = le(l), A = Object.values(v);
    return A.length === 0 ? u : `${u}: ${A.join(". ")}`;
  }
  function Te(l, u) {
    console.error(`[crud] ${l}:`, u);
    const { message: v } = le(u);
    F(v);
  }
  const Ie = {
    // `signal` (opcional): TableEditor 2.x la aborta cuando el pedido queda reemplazado.
    list: async (l, u) => {
      const v = () => u != null && u.aborted;
      try {
        w(l, "params");
        const { pageSize: A, filters: x, ...V } = l, M = { ...V }, N = Ae(A, a.value);
        N !== void 0 && (M.pageSize = N);
        const B = wr(x, b.value);
        B !== void 0 && (M.filters = B);
        const re = u == null ? { params: M } : { params: M, signal: u }, U = await I.get(`${z}/list`, re);
        if (v())
          return console.log("[crud] respuesta de un listado obsoleto descartada"), U;
        if (pe(U)) {
          const ne = ve(U);
          return console.error("[crud] el servidor rechazó el listado:", U), F(ne), { ...U, message: ne };
        }
        const X = U.data.fields_def;
        return X !== void 0 && (E.value = X, C(X)), U.data.paginacion !== void 0 && (a.value = U.data.paginacion), U;
      } catch (A) {
        const x = ve(A);
        return v() ? console.log("[crud] listado obsoleto cancelado o fallido:", A) : (console.error("[crud] error al listar:", A), F(x)), { status: !1, message: x };
      }
    }
  };
  async function de(l, u, v) {
    if (l === "crear")
      return I.post(z, v);
    if (l === "editar")
      return w(u, "id"), I.put(`${z}/${encodeURIComponent(u)}`, v);
    throw new Error(`[crud] modo de formulario inválido: ${l}`);
  }
  async function ze(l, u, v, A, x, V, M) {
    const N = await Me({
      campos: A,
      valores: x,
      modo: l,
      id: u,
      fila: v,
      ejecutar: de,
      alEnviar: () => {
        V.guardando = !0;
      }
    });
    return V.guardando = !1, V.errores = N.errores, V.errorGeneral = N.errorGeneral, N.ok && (D(M()), F(`${P.value} guardado correctamente.`), K()), N;
  }
  function ge(l, u) {
    const v = ee.value;
    if (v === null) {
      F("Todavía no hay definición de campos. Actualizá la tabla e intentá de nuevo.");
      return;
    }
    const A = l === "editar" ? u[r] : void 0, x = Y({
      guardar: null,
      guardando: !1,
      errores: {},
      errorGeneral: ""
    }), V = P.value.toLowerCase(), M = l === "crear" ? `Nuevo ${V}` : `Editar ${V}`, N = n.value;
    if (N !== null) {
      Ge(N, l, A, u, v, x, M);
      return;
    }
    const B = {
      campos: Q(v),
      ayudaCampos: i.campos,
      fila: u === void 0 ? null : u,
      modo: l,
      id: A,
      singular: P.value,
      ejecutar: de,
      onGuardado: () => {
        F(`${P.value} guardado correctamente.`), K();
      },
      _modalState: x
    };
    O({ body: Yr, footer: je }, M, B, { size: "md" });
  }
  function Ge(l, u, v, A, x, V, M) {
    const N = Q(x), B = Y(he(N, A));
    let re = null;
    const U = (Qe) => ze(u, v, A, N, Qe, V, () => re);
    V.guardar = () => U(B);
    const X = jr({
      modo: u,
      fila: u === "editar" ? A : null,
      campos: N,
      valores: B,
      guardar: U,
      modalState: V
    }), ne = l.footer === null ? je : l.footer, { code: Ze } = O({ body: l.componente, footer: ne }, M, X, { size: "md" });
    re = Ze;
  }
  function _e() {
    L("crear") && ge("crear");
  }
  function ce(l) {
    L("editar") && (w(l, "fila"), ge("editar", l));
  }
  function fe(l) {
    if (!L("eliminar")) return;
    w(l, "fila");
    const u = w(l[r], `fila.${r}`);
    h({
      title: "Eliminar",
      texto_plano: !0,
      text: `¿Eliminar ${P.value.toLowerCase()} (${r}: ${u})? Esta acción no se puede deshacer.`,
      severity_confirmar: "danger",
      confirmar_accion: async () => {
        try {
          const v = await I.delete(`${z}/${encodeURIComponent(u)}`);
          if (pe(v)) {
            F(le(v).message);
            return;
          }
          F(`${P.value} eliminado.`), K();
        } catch (v) {
          Te("error al eliminar", v);
        }
      }
    });
  }
  const W = G(null);
  function He(l) {
    W.value = Array.isArray(l) || l === void 0 ? null : l;
  }
  const Be = S(() => {
    const l = [];
    return L("crear") && l.push(new J({
      key: "crud-crear",
      icon: "plus",
      severity: "success",
      label: "Nuevo",
      helpKey: i.botones.crear,
      onClick: () => _e()
    })), L("editar") && l.push(new J({
      key: "crud-editar",
      icon: "pencil",
      severity: "warning",
      label: "Editar",
      helpKey: i.botones.editar,
      isDisabled: () => W.value === null,
      onClick: () => ce(W.value)
    })), L("eliminar") && l.push(new J({
      key: "crud-eliminar",
      icon: "trash",
      severity: "danger",
      label: "Eliminar",
      helpKey: i.botones.eliminar,
      isDisabled: () => W.value === null,
      onClick: () => fe(W.value)
    })), l;
  }), Ke = S(() => {
    const l = [];
    L("editar") && l.push(new J({
      key: "crud-fila-editar",
      icon: "pencil",
      severity: "outline-warning",
      label: "Editar",
      helpKey: i.botones.editar,
      onClick: (u) => ce(u)
    })), L("eliminar") && l.push(new J({
      key: "crud-fila-eliminar",
      icon: "trash",
      severity: "outline-danger",
      label: "Eliminar",
      helpKey: i.botones.eliminar,
      onClick: (u) => fe(u)
    }));
    for (const u of g())
      w(u.key, "accionesExtra[].key"), !(u.permiso !== void 0 && !Ne(ue.value, u.permiso)) && l.push(new J({
        key: `extra-${u.key}`,
        icon: u.icon,
        severity: u.severity,
        label: u.label,
        onClick: (v) => u.onClick(v)
      }));
    return l;
  });
  function Je() {
    const l = d(e.elemento);
    return l == null || l.gender === void 0 ? "M" : l.gender;
  }
  const Ye = S(() => {
    const l = {
      lazy: !0,
      infiniteScroll: !1,
      selectionMode: "single",
      elementName: { singular: P.value, gender: Je() },
      dataPipeline: {
        processFields: (u) => {
          const v = ee.value;
          return (v === null ? u : ur(v)).map((x) => i.campos[x.field] === void 0 ? x : { ...x, helpKey: i.campos[x.field] });
        }
      },
      // Lookups (<campo>_etiqueta) y multiselect (labels), en texto plano: CrudModulo activa `escaparHtml`.
      valueFormatters: vr(ee.value),
      buttons: {
        toolbar: Be.value,
        rowActions: Ke.value
      }
    };
    return a.value !== null && (l.pageSize = Ae(void 0, a.value), l.pageSizeOptions = Ue(a.value)), o !== null && (l.preferencesStore = o), l;
  });
  return {
    api: Ie,
    tableConfig: Ye,
    puede: L,
    permisosActuales: ue,
    camposEfectivos: ee,
    puedeListar: S(() => L("listar")),
    accionesActuales: S(() => t.value),
    onRowSelected: He,
    setTabla: Re,
    refresh: K,
    filtrosDisponibles: y,
    filtrosEstado: c,
    errorFiltros: _,
    aplicarFiltros: f,
    limpiarFiltros: k,
    paginacion: a,
    ayudaResuelta: i,
    abrirCrear: _e,
    abrirEditar: ce,
    confirmarEliminar: fe,
    ejecutar: de
  };
}
const Xr = { class: "crud-modulo" }, en = {
  key: 0,
  class: "crud-titulo"
}, rn = {
  key: 1,
  class: "crud-sin-permiso"
}, nn = {
  key: 0,
  class: "crud-filtros"
}, tn = ["aria-expanded"], on = {
  key: 0,
  class: "crud-filtros-panel"
}, ln = ["for"], an = ["id", "onUpdate:modelValue"], sn = ["value"], un = ["onUpdate:modelValue", "type", "aria-label"], dn = ["onUpdate:modelValue", "type", "aria-label"], cn = ["onUpdate:modelValue", "aria-label"], fn = { value: "si" }, mn = { value: "no" }, pn = ["onUpdate:modelValue", "aria-label"], yn = ["value"], bn = ["onUpdate:modelValue", "type", "placeholder", "aria-label"], hn = {
  key: 0,
  class: "crud-error"
}, vn = { class: "crud-filtros-acciones" }, $n = {
  __name: "CrudModulo",
  props: {
    recurso: { type: String, required: !0 },
    endpoint: { type: String, required: !0 },
    http: { type: Object, required: !0 },
    permisos: { type: Array, required: !0 },
    campos: { type: Array, default: null },
    titulo: { type: String, default: "" },
    elemento: { type: Object, default: null },
    accionesExtra: { type: Array, default: () => [] },
    pk: { type: String, default: "id" },
    // Dependencia opcional { leer(clave), guardar(clave, valor) } para preferencias de columnas (sin SSO: ver README).
    preferencias: { type: Object, default: null },
    // Configuración de ayuda contextual: { clave, botones: { listar, crear, editar, eliminar, campo } }.
    ayuda: { type: Object, default: null },
    // Operaciones habilitadas: { crear, editar, eliminar, listar } booleanos. Default: todas true.
    // Un botón se muestra sólo si está habilitado aquí Y el usuario tiene `<recurso>.<accion>`.
    acciones: { type: Object, default: null },
    // Formulario personalizado: { componente, footer? } en lugar de FormCrud (y FormCrudFooter).
    formulario: { type: Object, default: null }
  },
  setup(e, { expose: t }) {
    const n = e, r = G(null), o = G(!1), {
      api: i,
      tableConfig: a,
      puedeListar: c,
      accionesActuales: b,
      onRowSelected: _,
      setTabla: O,
      refresh: D,
      filtrosDisponibles: H,
      filtrosEstado: h,
      errorFiltros: F,
      aplicarFiltros: I,
      limpiarFiltros: z
    } = Wr({
      recurso: n.recurso,
      endpoint: n.endpoint,
      http: n.http,
      permisos: S(() => n.permisos),
      campos: S(() => n.campos),
      pk: n.pk,
      elemento: S(() => n.elemento),
      accionesExtra: S(() => n.accionesExtra),
      preferencias: n.preferencias,
      ayuda: n.ayuda,
      acciones: S(() => n.acciones),
      formulario: S(() => n.formulario)
    });
    function P(y) {
      return se(y);
    }
    function g(y) {
      return Pe[y];
    }
    function E(y) {
      return be(y);
    }
    function s(y) {
      return y.type === "number" ? "number" : y.type === "date" ? "date" : "text";
    }
    return $e(r, (y) => O(y), { immediate: !0 }), $e(a, () => {
      r.value !== null && r.value.applyConfig();
    }), t({ refresh: D }), (y, C) => (m(), p("div", Xr, [
      e.titulo ? (m(), p("h2", en, j(e.titulo), 1)) : T("", !0),
      d(c) ? (m(), p(R, { key: 2 }, [
        d(H).length > 0 ? (m(), p("div", nn, [
          $("button", {
            type: "button",
            class: "btn btn-sm btn-outline-secondary",
            "aria-expanded": o.value ? "true" : "false",
            onClick: C[0] || (C[0] = (f) => o.value = !o.value)
          }, j(o.value ? "Ocultar filtros" : "Filtros avanzados"), 9, tn),
          o.value ? (m(), p("div", on, [
            (m(!0), p(R, null, Z(d(H), (f) => (m(), p("div", {
              key: f.field,
              class: "crud-filtro-fila"
            }, [
              $("label", {
                for: `crud-filtro-op-${e.recurso}-${f.field}`,
                class: "form-label small mb-0"
              }, j(f.headerName), 9, ln),
              q($("select", {
                id: `crud-filtro-op-${e.recurso}-${f.field}`,
                "onUpdate:modelValue": (k) => d(h)[f.field].op = k,
                class: "form-select form-select-sm"
              }, [
                C[3] || (C[3] = $("option", { value: "" }, "Sin filtro", -1)),
                (m(!0), p(R, null, Z(P(f), (k) => (m(), p("option", {
                  key: k,
                  value: k
                }, j(g(k)), 9, sn))), 128))
              ], 8, an), [
                [oe, d(h)[f.field].op]
              ]),
              d(h)[f.field].op === "rango" ? (m(), p(R, { key: 0 }, [
                q($("input", {
                  "onUpdate:modelValue": (k) => d(h)[f.field].desde = k,
                  type: s(f),
                  class: "form-control form-control-sm",
                  placeholder: "Desde",
                  "aria-label": `${f.headerName} desde`
                }, null, 8, un), [
                  [ie, d(h)[f.field].desde]
                ]),
                q($("input", {
                  "onUpdate:modelValue": (k) => d(h)[f.field].hasta = k,
                  type: s(f),
                  class: "form-control form-control-sm",
                  placeholder: "Hasta",
                  "aria-label": `${f.headerName} hasta`
                }, null, 8, dn), [
                  [ie, d(h)[f.field].hasta]
                ])
              ], 64)) : d(h)[f.field].op === "nulo" || f.type === "boolean" && d(h)[f.field].op !== "" && d(h)[f.field].op !== "en" ? q((m(), p("select", {
                key: 1,
                "onUpdate:modelValue": (k) => d(h)[f.field].valor = k,
                class: "form-select form-select-sm",
                "aria-label": `${f.headerName} valor`
              }, [
                C[4] || (C[4] = $("option", { value: "" }, "—", -1)),
                $("option", fn, j(d(h)[f.field].op === "nulo" ? "Sí" : "Sí / verdadero"), 1),
                $("option", mn, j(d(h)[f.field].op === "nulo" ? "No" : "No / falso"), 1)
              ], 8, cn)), [
                [oe, d(h)[f.field].valor]
              ]) : d(h)[f.field].op !== "" && d(h)[f.field].op !== "en" && E(f).length > 0 ? q((m(), p("select", {
                key: 2,
                "onUpdate:modelValue": (k) => d(h)[f.field].valor = k,
                class: "form-select form-select-sm",
                "aria-label": `${f.headerName} valor`
              }, [
                C[5] || (C[5] = $("option", { value: "" }, "—", -1)),
                (m(!0), p(R, null, Z(E(f), (k) => (m(), p("option", {
                  key: String(k.value),
                  value: String(k.value)
                }, j(k.label), 9, yn))), 128))
              ], 8, pn)), [
                [oe, d(h)[f.field].valor]
              ]) : d(h)[f.field].op !== "" ? q((m(), p("input", {
                key: 3,
                "onUpdate:modelValue": (k) => d(h)[f.field].valor = k,
                type: d(h)[f.field].op === "en" ? "text" : s(f),
                class: "form-control form-control-sm",
                placeholder: d(h)[f.field].op === "en" ? "Valores separados por coma" : "Valor",
                "aria-label": `${f.headerName} valor`
              }, null, 8, bn)), [
                [ie, d(h)[f.field].valor]
              ]) : T("", !0)
            ]))), 128)),
            d(F) ? (m(), p("div", hn, j(d(F)), 1)) : T("", !0),
            $("div", vn, [
              $("button", {
                type: "button",
                class: "btn btn-sm btn-primary",
                onClick: C[1] || (C[1] = (...f) => d(I) && d(I)(...f))
              }, "Aplicar filtros"),
              $("button", {
                type: "button",
                class: "btn btn-sm btn-outline-secondary",
                onClick: C[2] || (C[2] = (...f) => d(z) && d(z)(...f))
              }, "Limpiar")
            ])
          ])) : T("", !0)
        ])) : T("", !0),
        er(d(rr), {
          ref_key: "tabla",
          ref: r,
          id: e.recurso,
          api: d(i),
          config: d(a),
          "escapar-html": "",
          onRowSelected: d(_)
        }, null, 8, ["id", "api", "config", "onRowSelected"])
      ], 64)) : (m(), p("div", rn, [
        d(b).listar === !1 ? (m(), p(R, { key: 0 }, [
          ae("Este listado está deshabilitado.")
        ], 64)) : (m(), p(R, { key: 1 }, [
          ae("No tenés permiso para ver este listado (" + j(e.recurso) + ".listar).", 1)
        ], 64))
      ]))
    ]));
  }
};
export {
  Oe as ACCIONES,
  $n as CrudModulo,
  Pe as ETIQUETAS_OPERADOR,
  Sr as accionPermitida,
  $r as atributosAyuda,
  Q as camposFormulario,
  Er as clavePreferenciasTabla,
  wr as combinarFiltros,
  _r as construirFiltrosAvanzados,
  jr as construirParametrosFormulario,
  pr as construirPayload,
  Ar as crearAdaptadorPreferencias,
  kn as crearPreferenciasLocales,
  $n as default,
  xe as erroresDeRespuesta,
  le as extraerError,
  ur as fieldsDefDesdeCampos,
  Fe as formTypeDeCampo,
  qe as normalizarAcciones,
  xr as normalizarFormulario,
  Ue as opcionesTamanoPagina,
  se as operadoresDeFiltro,
  Ae as pageSizeAceptado,
  lr as permisosDeRecurso,
  Me as procesarGuardado,
  kr as resolverAyuda,
  Ne as tienePermiso,
  Wr as useCrud,
  mr as validarFormulario,
  he as valoresIniciales
};
//# sourceMappingURL=vue-greenborn-crud.js.map
