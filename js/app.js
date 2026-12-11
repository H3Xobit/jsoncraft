/**
 * JSONCraft — client-side JSON conversion utilities.
 * No network calls; all work happens in this tab.
 */

import {
  toCsv,
  toXml,
  toYaml,
  toTypeScript,
  toTomlSimple,
} from "./convert.mjs";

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
