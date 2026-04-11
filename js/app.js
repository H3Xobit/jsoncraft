/**
 * JSONCraft — client-side JSON conversion utilities.
 * No network calls; all work happens in this tab.
 */

const $ = (id) => document.getElementById(id);

const els = {
  jsonInput: $("json-input"),
  output: $("output"),
  formatSelect: $("format-select"),
  parseStatus: $("parse-status"),
};

/** Parse JSON from the input area; throws with a short message on failure. */
function parseInput() {
  const raw = els.jsonInput.value.trim();
  if (!raw) throw new Error("Paste JSON first.");
  return JSON.parse(raw);
}

function setStatus(message, kind) {
  els.parseStatus.textContent = message;
  els.parseStatus.classList.remove("is-error", "is-ok");
  if (kind === "error") els.parseStatus.classList.add("is-error");
  if (kind === "ok") els.parseStatus.classList.add("is-ok");
}

/** Flatten nested objects/arrays into rows for CSV (first-level array of objects works best). */
function toCsv(data) {
  if (Array.isArray(data) && data.length && typeof data[0] === "object" && data[0] !== null) {
    const keys = [...new Set(data.flatMap((row) => (row && typeof row === "object" ? Object.keys(row) : [])))];
    const esc = (v) => {
      if (v === null || v === undefined) return "";
      const s = typeof v === "object" ? JSON.stringify(v) : String(v);
      if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
      return s;
    };
    const lines = [keys.join(",")];
    for (const row of data) {
      lines.push(keys.map((k) => esc(row[k])).join(","));
    }
    return lines.join("\n");
  }
  // Single object or primitive: one column "value"
  return "key,value\n" + walkKeyValue(data, "").map(([k, v]) => `${escCsv(k)},${escCsv(v)}`).join("\n");
}

function escCsv(s) {
  const t = String(s);
  if (/[",\n\r]/.test(t)) return `"${t.replace(/"/g, '""')}"`;
  return t;
}

function walkKeyValue(obj, prefix) {
  const out = [];
  if (obj === null || typeof obj !== "object") {
    out.push([prefix || "value", JSON.stringify(obj)]);
    return out;
  }
  if (Array.isArray(obj)) {
    obj.forEach((item, i) => {
      out.push(...walkKeyValue(item, `${prefix}[${i}]`));
    });
    return out;
  }
  for (const [k, v] of Object.entries(obj)) {
    const p = prefix ? `${prefix}.${k}` : k;
    if (v !== null && typeof v === "object" && !Array.isArray(v)) {
      out.push(...walkKeyValue(v, p));
    } else if (Array.isArray(v)) {
      out.push(...walkKeyValue(v, p));
    } else {
      out.push([p, v === null ? "null" : typeof v === "string" ? v : JSON.stringify(v)]);
    }
  }
  return out;
}

/** Minimal XML: elements from object keys; arrays use &lt;item&gt; children. */
function toXml(data, rootName = "root") {
  const esc = (s) =>
    String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  function tag(k) {
    const t = String(k).replace(/[^a-zA-Z0-9_-]/g, "_");
    return t || "key";
  }

  function build(name, value) {
    const n = tag(name);
    if (value === null) return `<${n}/>`;
    if (typeof value !== "object") return `<${n}>${esc(value)}</${n}>`;
    if (Array.isArray(value)) {
      return value.map((item) => build("item", item)).join("");
    }
    return Object.entries(value)
      .map(([k, v]) => build(k, v))
      .join("");
  }

  const inner =
    Array.isArray(data)
      ? data.map((item) => build("item", item)).join("")
      : typeof data === "object" && data !== null
        ? Object.entries(data)
            .map(([k, v]) => build(k, v))
            .join("")
        : esc(data);

  return `<?xml version="1.0" encoding="UTF-8"?>\n<${rootName}>${inner}</${rootName}>`;
}

/** Lightweight YAML emitter (readable for typical config-sized JSON). */
function toYaml(data) {
  const pad = (n) => "  ".repeat(n);

  function scalar(v) {
    if (v === null) return "null";
    if (typeof v === "boolean") return v ? "true" : "false";
    if (typeof v === "number") return String(v);
    if (typeof v === "string") {
      if (/[\n:#]|[\s"]|^\s|\s$/.test(v) || v === "") return JSON.stringify(v);
      if (/^(true|false|null)$/i.test(v)) return JSON.stringify(v);
      return v;
    }
    return JSON.stringify(v);
  }

  function lines(val, depth) {
    if (val === null || typeof val !== "object") return scalar(val);
    if (Array.isArray(val)) {
      if (val.length === 0) return "[]";
      return val
        .map((item) => {
          if (item !== null && typeof item === "object" && !Array.isArray(item)) {
            const block = lines(item, depth + 1);
            return `${pad(depth)}-\n${block
              .split("\n")
              .filter(Boolean)
              .map((l) => pad(depth + 1) + l)
              .join("\n")}`;
          }
          return `${pad(depth)}- ${lines(item, depth)}`;
        })
        .join("\n");
    }
    const keys = Object.keys(val);
    if (keys.length === 0) return "{}";
    return keys
      .map((k) => {
        const key = /^[a-zA-Z0-9_]+$/.test(k) ? k : JSON.stringify(k);
        const child = val[k];
        if (child !== null && typeof child === "object" && !Array.isArray(child)) {
          return `${pad(depth)}${key}:\n${lines(child, depth + 1)}`;
        }
        if (Array.isArray(child)) {
          return `${pad(depth)}${key}:\n${lines(child, depth + 1)}`;
        }
        return `${pad(depth)}${key}: ${scalar(child)}`;
      })
      .join("\n");
  }

  return lines(data, 0);
}

/** Generate TypeScript interface(s) for plain JSON objects. */
function toTypeScript(data, name = "Root") {
  function iface(objName, obj) {
    if (obj === null || typeof obj !== "object" || Array.isArray(obj)) {
      return `export type ${objName} = ${tsType(obj)};\n`;
    }
    const lines = Object.entries(obj).map(([k, v]) => {
      const opt = v === undefined;
      const key = /^[a-zA-Z_$][\w$]*$/.test(k) ? k : JSON.stringify(k);
      return `  ${key}${opt ? "?" : ""}: ${tsType(v)};`;
    });
    return `export interface ${objName} {\n${lines.join("\n")}\n}\n`;
  }

  function tsType(v) {
    if (v === null) return "null";
    if (Array.isArray(v)) {
      if (v.length === 0) return "unknown[]";
      const inner = v.map(tsType);
      const uniq = [...new Set(inner)];
      if (uniq.length === 1) return `${uniq[0]}[]`;
      return `(${uniq.join(" | ")})[]`;
    }
    if (typeof v === "object") return "Record<string, unknown>";
    if (typeof v === "string") return "string";
    if (typeof v === "number") return "number";
    if (typeof v === "boolean") return "boolean";
    return "unknown";
  }

  if (Array.isArray(data) && data[0] && typeof data[0] === "object") {
    return iface(`${name}Item`, data[0]) + `\nexport type ${name} = ${name}Item[];\n`;
  }
  return iface(name, data);
}

/** Very small subset: nested objects → dot keys, arrays not fully supported. */
function toTomlSimple(data) {
  function val(v) {
    if (v === null) return "null";
    if (typeof v === "boolean") return v ? "true" : "false";
    if (typeof v === "number") return String(v);
    if (typeof v === "string") return JSON.stringify(v);
    return JSON.stringify(v);
  }

  function flatten(obj, prefix) {
    const lines = [];
    if (obj === null || typeof obj !== "object" || Array.isArray(obj)) {
      lines.push(`${prefix} = ${val(obj)}`);
      return lines;
    }
    for (const [k, v] of Object.entries(obj)) {
      const key = /^[a-zA-Z0-9_-]+$/.test(k) ? k : `"${k}"`;
      if (v !== null && typeof v === "object" && !Array.isArray(v)) {
        lines.push(`[${prefix ? prefix + "." : ""}${key}]`);
        lines.push(...flatten(v, "").filter(Boolean).map((l) => (l.startsWith("[") ? l : l)));
      } else {
        lines.push(`${key} = ${val(v)}`);
      }
    }
    return lines;
  }

  if (data === null || typeof data !== "object" || Array.isArray(data)) {
    return "# TOML export works best with a JSON object at the root.\nvalue = " + val(data);
  }
  return flatten(data, "").join("\n");
}

function convert() {
  let data;
  try {
    data = parseInput();
    setStatus("Valid JSON", "ok");
  } catch (e) {
    els.output.value = "";
    setStatus(e.message || "Invalid JSON", "error");
    return;
  }

  const fmt = els.formatSelect.value;
  try {
    switch (fmt) {
      case "csv":
        els.output.value = toCsv(data);
        break;
      case "xml":
        els.output.value = toXml(data);
        break;
      case "yaml":
        els.output.value = toYaml(data);
        break;
      case "ts":
        els.output.value = toTypeScript(data);
        break;
      case "toml":
        els.output.value = toTomlSimple(data);
        break;
      default:
        els.output.value = "";
    }
  } catch (e) {
    els.output.value = "";
    setStatus(e.message || "Conversion failed", "error");
  }
}

function formatJson(pretty) {
  try {
    const data = parseInput();
    els.jsonInput.value = pretty ? JSON.stringify(data, null, 2) : JSON.stringify(data);
    setStatus(pretty ? "Formatted" : "Minified", "ok");
  } catch (e) {
    setStatus(e.message || "Invalid JSON", "error");
  }
}

async function copyOutput() {
  const text = els.output.value;
  if (!text) {
    setStatus("Nothing to copy", "error");
    return;
  }
  try {
    await navigator.clipboard.writeText(text);
    setStatus("Copied", "ok");
  } catch {
    setStatus("Copy failed", "error");
  }
}

// Wire events
$("btn-convert").addEventListener("click", convert);
$("btn-copy").addEventListener("click", copyOutput);
$("btn-format").addEventListener("click", () => formatJson(true));
$("btn-minify").addEventListener("click", () => formatJson(false));
els.formatSelect.addEventListener("change", () => {
  if (els.output.value) convert();
});
