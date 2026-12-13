(() => {
  const expressionEl = document.querySelector("#expression");
  const resultEl = document.querySelector("#result");
  const statusEl = document.querySelector("#memory-label");
  let expression = "";
  let justEvaluated = false;

  const render = (preview = null) => {
    expressionEl.textContent = expression;
    resultEl.textContent = preview ?? (expression ? expression : "0");
    resultEl.classList.remove("is-error");
    statusEl.textContent = justEvaluated ? "RESULT" : "READY";
  };
  const showError = () => {
    resultEl.textContent = "Invalid expression";
    resultEl.classList.add("is-error");
    statusEl.textContent = "ERROR";
  };
  const isOperator = (char) => ["+", "−", "×", "÷"].includes(char);

  function tokenize(input) {
    const tokens = input.replace(/−/g, "-").replace(/×/g, "*").replace(/÷/g, "/").match(/(?:\d+\.?\d*|\.\d+)|[()+\-*/]/g);
    if (!tokens || tokens.join("") !== input.replace(/−/g, "-").replace(/×/g, "*").replace(/÷/g, "/").replace(/\s/g, "")) {
      throw new Error("Invalid characters");
    }
    return tokens;
  }
  function calculate(input) {
    const tokens = tokenize(input);
    const values = [], ops = [];
    const precedence = (op) => (op === "+" || op === "-") ? 1 : 2;
    let expectValue = true;
    const apply = () => {
      const op = ops.pop();
      if (op === "u-") { if (!values.length) throw new Error("Missing value"); values.push(-values.pop()); return; }
      const b = values.pop(), a = values.pop();
      if (a === undefined || b === undefined) throw new Error("Missing value");
      const result = op === "+" ? a + b : op === "-" ? a - b : op === "*" ? a * b : a / b;
      if (!Number.isFinite(result)) throw new Error("Math error");
      values.push(result);
    };
    for (const token of tokens) {
      if (/^(?:\d+\.?\d*|\.\d+)$/.test(token)) {
        if (!expectValue) throw new Error("Missing operator");
        values.push(Number(token)); expectValue = false;
      } else if (token === "(") {
        if (!expectValue) throw new Error("Missing operator");
        ops.push(token);
      } else if (token === ")") {
        if (expectValue) throw new Error("Missing value");
        while (ops.length && ops.at(-1) !== "(") apply();
        if (ops.pop() !== "(") throw new Error("Mismatched brackets");
        expectValue = false;
      } else {
        let op = token;
        if (expectValue) {
          if (op !== "-") throw new Error("Unexpected operator");
          op = "u-";
        } else {
          while (ops.length && ops.at(-1) !== "(" && ops.at(-1) !== "u-" && precedence(ops.at(-1)) >= precedence(op)) apply();
          expectValue = true;
        }
        ops.push(op);
      }
    }
    if (expectValue) throw new Error("Incomplete expression");
    while (ops.length) { if (ops.at(-1) === "(") throw new Error("Mismatched brackets"); apply(); }
    if (values.length !== 1 || !Number.isFinite(values[0])) throw new Error("Invalid result");
    return Number(values[0].toPrecision(12));
  }
  function append(value) {
    if (justEvaluated && /[0-9.]/.test(value)) expression = "";
    justEvaluated = false;
    const last = expression.at(-1) || "";
    if (/[0-9]/.test(value)) {
      if (last === ")") expression += "×";
      expression += value;
    } else if (value === ".") {
      const current = expression.split(/[+−×÷()]/).at(-1);
      if (current.includes(".")) return;
      expression += current ? "." : "0.";
    } else if (isOperator(value)) {
      if (!expression && value !== "−") return;
      if (isOperator(last)) expression = expression.slice(0, -1) + value;
      else if (last === ".") return;
      else expression += value;
    }
    render();
  }
  function clear() { expression = ""; justEvaluated = false; render(); }
  function backspace() { expression = expression.slice(0, -1); justEvaluated = false; render(); }
  function percent() {
    const match = expression.match(/(\d+(?:\.\d*)?|\.\d+)$/);
    if (!match) return;
    const value = String(Number(match[0]) / 100);
    expression = expression.slice(0, -match[0].length) + value;
    justEvaluated = false; render();
  }
  function equals() {
    if (!expression) return;
    try {
      const answer = calculate(expression);
      const formatted = new Intl.NumberFormat("en-US", { maximumFractionDigits: 10 }).format(answer);
      expressionEl.textContent = expression + " =";
      resultEl.textContent = formatted;
      resultEl.classList.remove("is-error");
      statusEl.textContent = "RESULT";
      expression = String(answer);
      justEvaluated = true;
    } catch { showError(); }
  }
  document.querySelector(".keypad").addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    const action = button.dataset.action;
    if (action === "clear") clear();
    else if (action === "backspace") backspace();
    else if (action === "percent") percent();
    else if (action === "equals") equals();
    else if (button.dataset.value) append(button.dataset.value);
  });
  document.addEventListener("keydown", (event) => {
    if (/^[0-9.]$/.test(event.key)) append(event.key);
    else if (event.key === "+") append("+");
    else if (event.key === "-") append("−");
    else if (event.key === "*") append("×");
    else if (event.key === "/") { event.preventDefault(); append("÷"); }
    else if (event.key === "Enter" || event.key === "=") { event.preventDefault(); equals(); }
    else if (event.key === "Backspace") backspace();
    else if (event.key === "Escape") clear();
    else if (event.key === "%") percent();
  });
  render();
})();
