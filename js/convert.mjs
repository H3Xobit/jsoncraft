/** JSON conversions. No DOM, so the page and the tests share one copy. */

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
    const lines = [keys.map(esc).join(",")];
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
    let t = String(k).replace(/[^a-zA-Z0-9_-]/g, "_");
    if (!t) t = "key";
    if (!/^[A-Za-z_]/.test(t)) t = `_${t}`;
    return t;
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
      // YAML 1.1 still reads yes/no/on/off as booleans. Keep the JSON string.
      if (/^(true|false|null|yes|no|on|off|y|n|~)$/i.test(v)) return JSON.stringify(v);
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
            const parts = block.split("\n");
            const first = parts[0].replace(/^\s*/, "");
            const rest = parts.slice(1).join("\n");
            return `${pad(depth)}- ${first}${rest ? `\n${rest}` : ""}`;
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

/** Nested objects become dotted tables. Arrays of scalars become TOML arrays. */
function toTomlSimple(data) {
  function val(v) {
    if (v === null) return "null";
    if (typeof v === "boolean") return v ? "true" : "false";
    if (typeof v === "number") return String(v);
    if (typeof v === "string") return JSON.stringify(v);
    return JSON.stringify(v);
  }

  function flatten(obj, prefix) {
    const scalars = [];
    const tables = [];
    for (const [k, v] of Object.entries(obj)) {
      const key = /^[a-zA-Z0-9_-]+$/.test(k) ? k : `"${k}"`;
      const path = prefix ? `${prefix}.${key}` : key;
      if (v !== null && typeof v === "object" && !Array.isArray(v)) {
        const nested = flatten(v, path);
        if (nested.scalars.length) {
          tables.push(`[${path}]`, ...nested.scalars);
        }
        tables.push(...nested.tables);
      } else if (Array.isArray(v) && v.every((item) => item === null || typeof item !== "object")) {
        scalars.push(`${key} = [${v.map((item) => val(item)).join(", ")}]`);
      } else {
        scalars.push(`${key} = ${val(v)}`);
      }
    }
    return { scalars, tables };
  }

  if (data === null || typeof data !== "object" || Array.isArray(data)) {
    return "# TOML export works best with a JSON object at the root.\nvalue = " + val(data);
  }
  const root = flatten(data, "");
  return [...root.scalars, ...root.tables].join("\n");
}


export {
  toCsv,
  toXml,
  toYaml,
  toTypeScript,
  toTomlSimple,
};
