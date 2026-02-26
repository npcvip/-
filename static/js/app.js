(() => {
  "use strict";

  const els = {
    loanAmount: document.getElementById("loanAmount"),
    loanAmountRange: document.getElementById("loanAmountRange"),
    downPaymentValue: document.getElementById("downPaymentValue"),
    downPaymentMode: document.getElementById("downPaymentMode"),
    downPaymentRange: document.getElementById("downPaymentRange"),
    downPaymentHint: document.getElementById("downPaymentHint"),
    years: document.getElementById("years"),
    yearsRange: document.getElementById("yearsRange"),
    annualRate: document.getElementById("annualRate"),
    annualRateRange: document.getElementById("annualRateRange"),
    calcBtn: document.getElementById("calcBtn"),
    errorBox: document.getElementById("errorBox"),
    rPrincipal: document.getElementById("rPrincipal"),
    rOverpayment: document.getElementById("rOverpayment"),
    rPayment: document.getElementById("rPayment"),
    rIncome: document.getElementById("rIncome"),
    rDown: document.getElementById("rDown"),
    rTotalPaid: document.getElementById("rTotalPaid"),
    scheduleBody: document.getElementById("scheduleBody"),
    pieChart: document.getElementById("pieChart"),
  };

  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

  function sanitizeNumberString(s) {
    const raw = String(s ?? "");
    let out = "";
    let seenSep = false;
    for (const ch of raw) {
      if (ch >= "0" && ch <= "9") {
        out += ch;
        continue;
      }
      if ((ch === "." || ch === ",") && !seenSep) {
        out += ch;
        seenSep = true;
      }
    }
    return out;
  }

  function formatWithSpaces(intDigits) {
    if (!intDigits) return "";
    const digits = intDigits.replace(/^0+(?=\d)/, "");
    return digits.replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  }

  function formatInputPreserveFraction(s) {
    const cleaned = sanitizeNumberString(s).replace(/\s+/g, "");
    const sepMatch = cleaned.match(/[.,]/);
    if (!sepMatch) return formatWithSpaces(cleaned);
    const sep = sepMatch[0];
    const parts = cleaned.split(sep);
    const intPart = parts[0] ?? "";
    const fracPart = parts.slice(1).join("") ?? "";
    return `${formatWithSpaces(intPart)}${sep}${fracPart}`;
  }

  function parseToNumber(s) {
    const cleaned = sanitizeNumberString(s).replace(/\s+/g, "");
    if (!cleaned) return NaN;
    const normalized = cleaned.replace(",", ".");
    const n = Number(normalized);
    return Number.isFinite(n) ? n : NaN;
  }

  function roundToStep(v, step) {
    if (!Number.isFinite(v) || !Number.isFinite(step) || step <= 0) return v;
    return Math.round(v / step) * step;
  }

  function formatResultNumber(n) {
    if (!Number.isFinite(n)) return "—";
    const fixed = n.toFixed(2);
    const [intPart, frac] = fixed.split(".");
    const spaced = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, " ");
    return `${spaced},${frac}`;
  }

  function formatRub(n) {
    return `${formatResultNumber(n)} ₽`;
  }

  function formatPercent(n) {
    if (!Number.isFinite(n)) return "—";
    return `${n.toFixed(2).replace(".", ",")} %`;
  }

  function showError(msg) {
    if (!msg) {
      els.errorBox.hidden = true;
      els.errorBox.textContent = "";
      return;
    }
    els.errorBox.hidden = false;
    els.errorBox.textContent = msg;
  }

  function setInputValue(el, formatted) {
    // Simpler UX: keep caret at end after formatting.
    el.value = formatted;
  }

  function setupDownPaymentRange() {
    const mode = els.downPaymentMode.value;
    if (mode === "percent") {
      els.downPaymentRange.min = "0";
      els.downPaymentRange.max = "50";
      els.downPaymentRange.step = "1";
    } else {
      els.downPaymentRange.min = "0";
      els.downPaymentRange.max = "25000000";
      els.downPaymentRange.step = "500000";
    }
  }

  function currentLoanAmount() {
    const v = parseToNumber(els.loanAmount.value);
    return Number.isFinite(v) ? v : Number(els.loanAmountRange.value);
  }

  function updateDownPaymentHint() {
    const loan = currentLoanAmount();
    const mode = els.downPaymentMode.value;
    const v = parseToNumber(els.downPaymentValue.value);
    const safeLoan = Number.isFinite(loan) && loan > 0 ? loan : 0;

    if (mode === "percent") {
      const pct = Number.isFinite(v) ? clamp(v, 0, 50) : 0;
      const rub = safeLoan * pct / 100;
      els.downPaymentHint.textContent = `Это примерно ${formatRub(rub)} из ${formatRub(safeLoan)}.`;
    } else {
      const rub = Number.isFinite(v) ? clamp(v, 0, 25000000) : 0;
      const pct = safeLoan > 0 ? (rub / safeLoan) * 100 : 0;
      els.downPaymentHint.textContent = `Это примерно ${formatPercent(pct)} от суммы кредита.`;
    }
  }

  function syncLoanFromRange() {
    const v = Number(els.loanAmountRange.value);
    setInputValue(els.loanAmount, formatInputPreserveFraction(String(Math.trunc(v))));
    updateDownPaymentRangeMaxByLoan();
    updateDownPaymentHint();
  }

  function updateDownPaymentRangeMaxByLoan() {
    const mode = els.downPaymentMode.value;
    const loan = currentLoanAmount();
    if (mode === "rub") {
      const max = clamp(Number.isFinite(loan) ? loan : 25000000, 0, 25000000);
      els.downPaymentRange.max = String(max);
      const curr = Number(els.downPaymentRange.value);
      if (curr > max) {
        els.downPaymentRange.value = String(max);
        setInputValue(els.downPaymentValue, formatInputPreserveFraction(String(Math.trunc(max))));
      }
    }
  }

  function syncLoanFromInput() {
    const raw = els.loanAmount.value;
    const formatted = formatInputPreserveFraction(raw);
    setInputValue(els.loanAmount, formatted);

    const num = parseToNumber(formatted);
    if (Number.isFinite(num)) {
      const v = clamp(roundToStep(num, 100000), 500000, 50000000);
      els.loanAmountRange.value = String(v);
    }
    updateDownPaymentRangeMaxByLoan();
    updateDownPaymentHint();
  }

  function syncYearsFromRange() {
    const v = Number(els.yearsRange.value);
    setInputValue(els.years, String(v));
  }
  function syncYearsFromInput() {
    const v = parseToNumber(els.years.value);
    if (Number.isFinite(v)) {
      const vv = clamp(Math.round(v), 1, 30);
      els.yearsRange.value = String(vv);
      setInputValue(els.years, String(vv));
    } else {
      setInputValue(els.years, "");
    }
  }

  function syncRateFromRange() {
    const v = Number(els.annualRateRange.value);
    setInputValue(els.annualRate, String(v).replace(".", ","));
  }
  function syncRateFromInput() {
    const formatted = formatInputPreserveFraction(els.annualRate.value);
    setInputValue(els.annualRate, formatted);
    const n = parseToNumber(formatted);
    if (Number.isFinite(n)) {
      const v = clamp(roundToStep(n, 0.1), 1, 20);
      els.annualRateRange.value = String(v);
    }
  }

  function syncDownFromRange() {
    const mode = els.downPaymentMode.value;
    const v = Number(els.downPaymentRange.value);
    if (mode === "percent") {
      setInputValue(els.downPaymentValue, formatInputPreserveFraction(String(v)));
    } else {
      setInputValue(els.downPaymentValue, formatInputPreserveFraction(String(Math.trunc(v))));
    }
    updateDownPaymentHint();
  }

  function syncDownFromInput() {
    const mode = els.downPaymentMode.value;
    const formatted = formatInputPreserveFraction(els.downPaymentValue.value);
    setInputValue(els.downPaymentValue, formatted);
    const n = parseToNumber(formatted);
    if (Number.isFinite(n)) {
      if (mode === "percent") {
        const v = clamp(Math.round(n), 0, 50);
        els.downPaymentRange.value = String(v);
        setInputValue(els.downPaymentValue, String(v));
      } else {
        const loan = currentLoanAmount();
        const max = clamp(Number.isFinite(loan) ? loan : 25000000, 0, 25000000);
        const v = clamp(roundToStep(n, 500000), 0, max);
        els.downPaymentRange.value = String(v);
        setInputValue(els.downPaymentValue, formatInputPreserveFraction(String(Math.trunc(v))));
      }
    }
    updateDownPaymentHint();
  }

  let pie;
  function ensureChart() {
    if (pie) return pie;
    const ctx = els.pieChart.getContext("2d");
    pie = new Chart(ctx, {
      type: "doughnut",
      data: {
        labels: ["Проценты", "Основной долг"],
        datasets: [
          {
            data: [0, 0],
            backgroundColor: ["rgba(91,27,42,.85)", "rgba(214,177,95,.78)"],
            borderColor: ["rgba(241,212,141,.28)", "rgba(241,212,141,.28)"],
            borderWidth: 2,
            hoverOffset: 6,
          },
        ],
      },
      options: {
        responsive: true,
        plugins: {
          legend: {
            position: "bottom",
            labels: { color: "rgba(233,237,246,.88)" },
          },
          tooltip: {
            callbacks: {
              label: (ctx2) => `${ctx2.label}: ${formatRub(Number(ctx2.raw))}`,
            },
          },
        },
      },
    });
    return pie;
  }

  function renderSchedule(schedule) {
    const tbody = els.scheduleBody;
    tbody.textContent = "";
    const frag = document.createDocumentFragment();
    for (const row of schedule) {
      const tr = document.createElement("tr");
      const cells = [
        String(row.month),
        formatResultNumber(Number(row.payment)),
        formatResultNumber(Number(row.interest)),
        formatResultNumber(Number(row.principal)),
        formatResultNumber(Number(row.balance)),
      ];
      for (const c of cells) {
        const td = document.createElement("td");
        td.textContent = c;
        tr.appendChild(td);
      }
      frag.appendChild(tr);
    }
    tbody.appendChild(frag);
  }

  async function calculate() {
    showError("");

    const loan = Number(els.loanAmountRange.value);
    const years = Number(els.yearsRange.value);
    const rate = Number(els.annualRateRange.value);
    const mode = els.downPaymentMode.value;

    let downValue;
    if (mode === "percent") {
      downValue = Number(els.downPaymentRange.value);
    } else {
      downValue = Number(els.downPaymentRange.value);
    }

    try {
      els.calcBtn.disabled = true;
      const res = await fetch("/api/calculate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          loan_amount: loan,
          down_payment_mode: mode,
          down_payment_value: downValue,
          years,
          annual_rate: rate,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showError(data?.error || "Ошибка расчёта.");
        return;
      }

      els.rPrincipal.textContent = formatRub(Number(data.principal));
      els.rOverpayment.textContent = formatRub(Number(data.overpayment));
      els.rPayment.textContent = formatRub(Number(data.payment));
      els.rIncome.textContent = formatRub(Number(data.required_income));
      els.rDown.textContent = formatRub(Number(data.down_payment_rub));
      els.rTotalPaid.textContent = formatRub(Number(data.total_paid));

      const chart = ensureChart();
      chart.data.datasets[0].data = [Number(data.total_interest), Number(data.principal)];
      chart.update();

      renderSchedule(Array.isArray(data.schedule) ? data.schedule : []);
    } catch (e) {
      showError("Не удалось выполнить запрос. Проверьте, что сервер запущен.");
    } finally {
      els.calcBtn.disabled = false;
    }
  }

  function initDefaults() {
    els.loanAmountRange.value = "5000000";
    els.yearsRange.value = "20";
    els.annualRateRange.value = "12.5";
    els.downPaymentMode.value = "percent";

    setupDownPaymentRange();
    els.downPaymentRange.value = "20";

    syncLoanFromRange();
    syncYearsFromRange();
    syncRateFromRange();
    syncDownFromRange();
    updateDownPaymentHint();
  }

  // Wiring
  els.loanAmountRange.addEventListener("input", () => syncLoanFromRange());
  els.loanAmount.addEventListener("input", () => syncLoanFromInput());

  els.yearsRange.addEventListener("input", () => syncYearsFromRange());
  els.years.addEventListener("input", () => syncYearsFromInput());

  els.annualRateRange.addEventListener("input", () => syncRateFromRange());
  els.annualRate.addEventListener("input", () => syncRateFromInput());

  els.downPaymentRange.addEventListener("input", () => syncDownFromRange());
  els.downPaymentValue.addEventListener("input", () => syncDownFromInput());
  let lastDownMode = "percent";
  els.downPaymentMode.addEventListener("change", () => {
    setupDownPaymentRange();
    updateDownPaymentRangeMaxByLoan();

    const loan = currentLoanAmount();
    const nextMode = els.downPaymentMode.value;
    const curr = parseToNumber(els.downPaymentValue.value);

    let pct = 0;
    let rub = 0;
    if (lastDownMode === "percent") pct = Number.isFinite(curr) ? curr : 0;
    if (lastDownMode === "rub") rub = Number.isFinite(curr) ? curr : 0;

    if (lastDownMode === "percent" && nextMode === "rub") {
      rub = (Number.isFinite(loan) && loan > 0) ? (loan * pct / 100) : 0;
    }
    if (lastDownMode === "rub" && nextMode === "percent") {
      pct = (Number.isFinite(loan) && loan > 0) ? (rub / loan) * 100 : 0;
    }

    if (nextMode === "percent") {
      const v = clamp(Math.round(pct), 0, 50);
      els.downPaymentRange.value = String(v);
      setInputValue(els.downPaymentValue, String(v));
    } else {
      const max = clamp(Number.isFinite(loan) ? loan : 25000000, 0, 25000000);
      const v = clamp(roundToStep(rub, 500000), 0, max);
      els.downPaymentRange.value = String(v);
      setInputValue(els.downPaymentValue, formatInputPreserveFraction(String(Math.trunc(v))));
    }

    lastDownMode = nextMode;
    syncDownFromRange();
    updateDownPaymentHint();
  });

  els.calcBtn.addEventListener("click", calculate);

  initDefaults();
  lastDownMode = els.downPaymentMode.value;
})();
