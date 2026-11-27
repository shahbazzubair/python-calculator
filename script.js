"use strict";

const MAX_DIGITS = 12;

const calculatorEl = document.getElementById("calculator");
const displayEl = document.getElementById("display");
const expressionEl = document.getElementById("expression");
const keysEl = document.getElementById("keys");

const SYMBOLS = { "+": "+", "-": "\u2212", "*": "\u00D7", "/": "\u00F7" };

const state = {
  current: "0",
  previous: null,
  operator: null,
  overwrite: true,
  error: false,
  lastExpression: null,
  busy: false
};

function trimZeros(text) {
  return text
    .replace(/(\.\d*?)0+(e[+-]?\d+)$/, "$1$2")
    .replace(/\.(e[+-]?\d+)$/, "$1")
    .replace(/(\.\d*?)0+$/, "$1")
    .replace(/\.$/, "");
}

function groupInteger(text) {
  const parts = text.split(".");
  const grouped = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return parts.length > 1 ? grouped + "." + parts[1] : grouped;
}

function formatResult(value) {
  if (!Number.isFinite(value)) return "Error";
  if (value === 0) return "0";
  const magnitude = Math.abs(value);
  if (magnitude >= 1e12 || magnitude < 1e-9) {
    return trimZeros(value.toPrecision(12));
  }
  return groupInteger(trimZeros(String(value)));
}

function groupTyped(raw) {
  if (raw.includes("e")) return raw;
  const negative = raw.startsWith("-");
  const body = negative ? raw.slice(1) : raw;
  return (negative ? "-" : "") + groupInteger(body);
}

function digitCount(raw) {
  return raw.replace(/[^0-9]/g, "").length;
}

function render() {
  if (state.error) return;
  const text = groupTyped(state.current);
  displayEl.textContent = text;
  displayEl.classList.toggle("small", text.length > 14 && text.length <= 18);
  displayEl.classList.toggle("tiny", text.length > 18);

  if (state.operator !== null && state.previous !== null) {
    expressionEl.textContent = formatResult(state.previous) + " " + SYMBOLS[state.operator];
  } else if (state.lastExpression !== null) {
    expressionEl.textContent = state.lastExpression;
  } else {
    expressionEl.textContent = "\u00A0";
  }
}

function clearError() {
  state.error = false;
  displayEl.classList.remove("error", "small", "tiny");
  calculatorEl.classList.remove("shake");
}

function showError(message) {
  state.error = true;
  state.previous = null;
  state.operator = null;
  state.lastExpression = null;
  state.overwrite = true;
  expressionEl.textContent = "\u00A0";
  displayEl.classList.remove("small", "tiny");
  displayEl.classList.add("error");
  displayEl.textContent = message;
  calculatorEl.classList.remove("shake");
  void calculatorEl.offsetWidth;
  calculatorEl.classList.add("shake");
}

function clearAll() {
  state.current = "0";
  state.previous = null;
  state.operator = null;
  state.overwrite = true;
  state.lastExpression = null;
  clearError();
  render();
}

function inputDigit(digit) {
  if (state.busy) return;
  if (state.error) clearAll();
  state.lastExpression = null;
  if (state.overwrite) {
    state.current = digit;
    state.overwrite = false;
  } else if (state.current === "0") {
    state.current = digit;
  } else if (state.current === "-0") {
    state.current = "-" + digit;
  } else if (digitCount(state.current) < MAX_DIGITS) {
    state.current += digit;
  }
  render();
}

function inputDecimal() {
  if (state.busy) return;
  if (state.error) clearAll();
  state.lastExpression = null;
  if (state.overwrite) {
    state.current = "0.";
    state.overwrite = false;
  } else if (!state.current.includes(".") && digitCount(state.current) < MAX_DIGITS) {
    state.current += ".";
  }
  render();
}

async function requestCalculation(left, operator, right) {
  let response;
  try {
    response = await fetch("/api/calculate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ left: left, operator: operator, right: right })
    });
  } catch {
    throw new Error("Cannot reach the calculator server");
  }

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    throw new Error("Unexpected response from the calculator server");
  }

  if (!response.ok) {
    throw new Error(payload && payload.error ? payload.error : "Calculation failed");
  }
  return payload.result;
}

async function calculate(left, operator, right) {
  state.busy = true;
  try {
    return await requestCalculation(left, operator, right);
  } catch (error) {
    showError(error instanceof Error ? error.message : "Calculation failed");
    return null;
  } finally {
    state.busy = false;
  }
}

async function chooseOperator(operator) {
  if (state.error || state.busy) return;
  state.lastExpression = null;
  if (state.operator !== null && !state.overwrite) {
    const result = await calculate(state.previous, state.operator, Number(state.current));
    if (result === null) return;
    state.previous = result;
  } else {
    state.previous = Number(state.current);
  }
  state.operator = operator;
  state.current = String(state.previous);
  state.overwrite = true;
  render();
}

async function equals() {
  if (state.error || state.busy) return;
  if (state.operator === null || state.previous === null) {
    state.overwrite = true;
    return;
  }
  const symbol = SYMBOLS[state.operator];
  const leftText = formatResult(state.previous);
  const rightText = formatResult(Number(state.current));
  const result = await calculate(state.previous, state.operator, Number(state.current));
  if (result === null) return;
  state.current = String(result);
  state.lastExpression = leftText + " " + symbol + " " + rightText + " =";
  state.previous = null;
  state.operator = null;
  state.overwrite = true;
  render();
}

async function percent() {
  if (state.error || state.busy) return;
  state.lastExpression = null;
  const result = await calculate(Number(state.current), "percent");
  if (result === null) return;
  state.current = String(result);
  state.overwrite = true;
  render();
}

function negate() {
  if (state.busy || state.error) return;
  state.lastExpression = null;
  if (state.overwrite) {
    state.current = "-0";
    state.overwrite = false;
  } else if (state.current.startsWith("-")) {
    state.current = state.current.slice(1);
  } else {
    state.current = "-" + state.current;
  }
  render();
}

function backspace() {
  if (state.busy) return;
  if (state.error) {
    clearAll();
    return;
  }
  state.lastExpression = null;
  if (state.overwrite) {
    state.current = "0";
    render();
    return;
  }
  let next = state.current.slice(0, -1);
  if (next === "" || next === "-" || next === "-0") next = "0";
  state.current = next;
  render();
}

function handleAction(action) {
  if (action === "clear") clearAll();
  else if (action === "backspace") backspace();
  else if (action === "percent") percent();
  else if (action === "negate") negate();
  else if (action === "decimal") inputDecimal();
  else if (action === "equals") equals();
}

keysEl.addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (!button) return;
  if (button.dataset.digit !== undefined) {
    inputDigit(button.dataset.digit);
  } else if (button.dataset.op !== undefined) {
    chooseOperator(button.dataset.op);
  } else {
    handleAction(button.dataset.action);
  }
});

document.addEventListener("keydown", (event) => {
  if (event.altKey || event.ctrlKey || event.metaKey) return;
  const key = event.key;
  if (/^[0-9]$/.test(key)) inputDigit(key);
  else if (key === "." || key === ",") inputDecimal();
  else if (key === "+" || key === "-" || key === "*" || key === "/") chooseOperator(key);
  else if (key === "x" || key === "X") chooseOperator("*");
  else if (key === "Enter" || key === "=") equals();
  else if (key === "Backspace") backspace();
  else if (key === "Delete" || key === "Escape" || key === "c" || key === "C") clearAll();
  else if (key === "%") percent();
  else return;
  event.preventDefault();
});

render();
