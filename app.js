(function () {
  const {
    CATEGORIES,
    getCategory,
    loadData,
    saveData,
    createSampleData,
    createEmptyData,
    formatMoney,
    uid
  } = window.DompetKu.Storage;
  const { renderCashflowChart, renderCategoryDonut } = window.DompetKu.Charts;

  const MONTHS_FULL = [
    "Januari", "Februari", "Mac", "April", "Mei", "Jun",
    "Julai", "Ogos", "September", "Oktober", "November", "Disember"
  ];
  const MONTHS_SHORT = ["Jan", "Feb", "Mac", "Apr", "Mei", "Jun", "Jul", "Ogos", "Sep", "Okt", "Nov", "Dis"];

  const VIEW_META = {
    dashboard: {
      title: "Papan Pemuka",
      subtitle: "Gambaran keseluruhan aliran tunai dan kesihatan kewangan anda"
    },
    transactions: {
      title: "Transaksi",
      subtitle: "Rekod pendapatan dan perbelanjaan terperinci bagi bulan terpilih"
    },
    budgets: {
      title: "Bajet Bulanan",
      subtitle: "Pantau had perbelanjaan setiap kategori secara masa nyata"
    },
    goals: {
      title: "Matlamat Simpanan",
      subtitle: "Capai sasaran tabungan dan dana masa depan anda"
    },
    accounts: {
      title: "Akaun & Dompet",
      subtitle: "Urus baki bank, e-dompet, tunai, dan simpanan anda"
    }
  };

  let state = loadData();
  let activeView = "dashboard";
  const now = new Date();
  let selectedYear = now.getFullYear();
  let selectedMonth = now.getMonth(); // 0..11

  const $ = (id) => document.getElementById(id);

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function showToast(msg) {
    const container = $("toastContainer");
    const toast = document.createElement("div");
    toast.className = "toast";
    toast.textContent = msg;
    container.appendChild(toast);
    setTimeout(() => {
      toast.remove();
    }, 2800);
  }

  function monthKey(year, monthIdx) {
    return `${year}-${String(monthIdx + 1).padStart(2, "0")}`;
  }

  function getMonthTransactions(year, monthIdx) {
    const prefix = monthKey(year, monthIdx);
    return state.transactions
      .filter((t) => t.date && t.date.startsWith(prefix))
      .sort((a, b) => (b.date > a.date ? 1 : b.date < a.date ? -1 : 0));
  }

  function computeAccountBalances() {
    const map = {};
    state.accounts.forEach((acc) => {
      map[acc.id] = Number(acc.initialBalance) || 0;
    });
    state.transactions.forEach((tx) => {
      if (!(tx.accountId in map)) return;
      const amt = Number(tx.amount) || 0;
      map[tx.accountId] += tx.type === "income" ? amt : -amt;
    });
    return map;
  }

  function getAccountName(id) {
    const acc = state.accounts.find((a) => a.id === id);
    return acc ? acc.name : "Akaun Dipadam";
  }

  function formatDateDisplay(iso) {
    if (!iso) return "-";
    const [y, m, d] = iso.split("-");
    const mIdx = Number(m) - 1;
    return `${Number(d)} ${MONTHS_SHORT[mIdx] || m} ${y}`;
  }

  function applyTheme() {
    const theme = state.settings.theme === "dark" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", theme);
    $("themeLabel").textContent = theme === "dark" ? "Mod Terang" : "Mod Gelap";
  }

  function updateCurrencyLabels() {
    const cur = state.settings.currency || "RM";
    document.querySelectorAll(".currency-code").forEach((el) => {
      el.textContent = cur;
    });
    $("currencySelect").value = cur;
  }

  function renderAll() {
    applyTheme();
    updateCurrencyLabels();

    const cur = state.settings.currency || "RM";
    $("currentMonthLabel").textContent = `${MONTHS_FULL[selectedMonth]} ${selectedYear}`;
    $("sampleBanner").hidden = !state.isSample;

    const balances = computeAccountBalances();
    const totalNetWorth = Object.values(balances).reduce((a, b) => a + b, 0);
    $("sidebarNetBalance").textContent = formatMoney(totalNetWorth, cur);

    if (activeView === "dashboard") renderDashboard();
    if (activeView === "transactions") renderTransactionsView();
    if (activeView === "budgets") renderBudgetsView();
    if (activeView === "goals") renderGoalsView();
    if (activeView === "accounts") renderAccountsView();
  }

  function renderDashboard() {
    const cur = state.settings.currency || "RM";
    const txs = getMonthTransactions(selectedYear, selectedMonth);

    const prevDate = new Date(selectedYear, selectedMonth - 1, 1);
    const prevTxs = getMonthTransactions(prevDate.getFullYear(), prevDate.getMonth());

    const sumBy = (list, type) =>
      list.filter((t) => t.type === type).reduce((s, t) => s + Number(t.amount || 0), 0);

    const income = sumBy(txs, "income");
    const expense = sumBy(txs, "expense");
    const net = income - expense;
    const savingsRate = income > 0 ? Math.max(0, ((income - expense) / income) * 100) : 0;

    const prevIncome = sumBy(prevTxs, "income");
    const prevExpense = sumBy(prevTxs, "expense");

    $("kpiNetFlow").textContent = (net > 0 ? "+" : "") + formatMoney(net, cur);
    $("kpiNetFlow").className = `kpi-value tabular ${net >= 0 ? "text-income" : "text-expense"}`;
    $("kpiNetNote").textContent =
      net >= 0 ? "Lebihan aliran tunai positif" : "Perbelanjaan melebihi pendapatan";

    $("kpiIncome").textContent = formatMoney(income, cur);
    $("kpiIncomeDelta").textContent = formatDeltaText(income, prevIncome, "berbanding bulan lalu");

    $("kpiExpense").textContent = formatMoney(expense, cur);
    $("kpiExpenseDelta").textContent = formatDeltaText(expense, prevExpense, "berbanding bulan lalu");

    $("kpiSavingsRate").textContent = `${savingsRate.toFixed(0)}%`;
    $("kpiSavingsNote").textContent =
      income === 0
        ? "Tiada rekod pendapatan bulan ini"
        : savingsRate >= 20
        ? "Cemerlang! Melepasi sasaran 20%"
        : "Cuba kurangkan perbelanjaan pilihan";

    // 6-month series ending at selected month
    const series = [];
    for (let i = -5; i <= 0; i++) {
      const d = new Date(selectedYear, selectedMonth + i, 1);
      const list = getMonthTransactions(d.getFullYear(), d.getMonth());
      series.push({
        shortLabel: MONTHS_SHORT[d.getMonth()],
        fullLabel: `${MONTHS_FULL[d.getMonth()]} ${d.getFullYear()}`,
        income: sumBy(list, "income"),
        expense: sumBy(list, "expense")
      });
    }
    renderCashflowChart($("cashflowChartWrap"), series, cur, $("chartTooltip"));

    // Category Donut
    const catTotals = {};
    txs
      .filter((t) => t.type === "expense")
      .forEach((t) => {
        catTotals[t.category] = (catTotals[t.category] || 0) + Number(t.amount || 0);
      });
    const segments = Object.entries(catTotals)
      .map(([catId, total]) => {
        const cat = getCategory("expense", catId);
        return { ...cat, total };
      })
      .sort((a, b) => b.total - a.total);
    renderCategoryDonut($("categoryDonutWrap"), segments, cur, $("chartTooltip"));

    // Recent Transactions (top 5)
    const recentEl = $("recentTxList");
    if (!txs.length) {
      recentEl.innerHTML = `<div class="empty-state" style="padding:24px 8px;"><p>Tiada transaksi untuk ${MONTHS_FULL[selectedMonth]} ${selectedYear}.</p></div>`;
    } else {
      recentEl.innerHTML = txs
        .slice(0, 5)
        .map((t) => {
          const cat = getCategory(t.type, t.category);
          const sign = t.type === "income" ? "+" : "-";
          const cls = t.type === "income" ? "text-income" : "text-expense";
          return `
            <div class="tx-row">
              <div class="tx-row-left">
                <div class="cat-badge">${cat.icon}</div>
                <div style="min-width:0">
                  <div class="tx-note">${escapeHtml(t.note)}</div>
                  <div class="tx-meta">${escapeHtml(cat.name)} · ${formatDateDisplay(t.date)}</div>
                </div>
              </div>
              <div class="tx-amount tabular ${cls}">${sign}${formatMoney(t.amount, cur)}</div>
            </div>
          `;
        })
        .join("");
    }

    // Mini Budgets
    const budgetEl = $("dashboardBudgetList");
    const budgetEntries = Object.entries(state.budgets);
    if (!budgetEntries.length) {
      budgetEl.innerHTML = `<div class="empty-state" style="padding:24px 8px;"><p>Belum ada bajet ditetapkan. Klik "Urus Bajet" untuk mula.</p></div>`;
    } else {
      const items = budgetEntries
        .map(([catId, limit]) => {
          const spent = catTotals[catId] || 0;
          const pct = limit > 0 ? (spent / limit) * 100 : 0;
          return { cat: getCategory("expense", catId), limit, spent, pct };
        })
        .sort((a, b) => b.pct - a.pct)
        .slice(0, 5);

      budgetEl.innerHTML = items
        .map((item) => {
          const fillCls = item.pct >= 100 ? "over" : item.pct >= 75 ? "warn" : "";
          const width = Math.min(100, item.pct).toFixed(1);
          return `
            <div class="budget-progress-item">
              <div class="budget-progress-head">
                <span class="budget-progress-name">${item.cat.icon} ${escapeHtml(item.cat.name)}</span>
                <span class="tabular"><strong>${formatMoney(item.spent, cur)}</strong> / ${formatMoney(item.limit, cur)}</span>
              </div>
              <div class="progress-track">
                <div class="progress-fill ${fillCls}" style="width:${width}%"></div>
              </div>
            </div>
          `;
        })
        .join("");
    }
  }

  function formatDeltaText(current, previous, suffix) {
    if (previous === 0 && current === 0) return "Tiada perubahan berbanding bulan lalu";
    if (previous === 0) return "Baru direkodkan bulan ini";
    const diffPct = ((current - previous) / previous) * 100;
    const sign = diffPct >= 0 ? "+" : "";
    return `${sign}${diffPct.toFixed(1)}% ${suffix}`;
  }

  function populateFilterDropdowns() {
    const catSelect = $("txCategoryFilter");
    const prevCat = catSelect.value || "all";
    const allCats = [...CATEGORIES.expense, ...CATEGORIES.income];
    catSelect.innerHTML =
      `<option value="all">Semua Kategori</option>` +
      allCats.map((c) => `<option value="${c.id}">${c.icon} ${escapeHtml(c.name)}</option>`).join("");
    catSelect.value = prevCat;

    const accSelect = $("txAccountFilter");
    const prevAcc = accSelect.value || "all";
    accSelect.innerHTML =
      `<option value="all">Semua Akaun</option>` +
      state.accounts.map((a) => `<option value="${a.id}">${escapeHtml(a.name)}</option>`).join("");
    accSelect.value = prevAcc;
  }

  function getFilteredTransactions() {
    const monthTxs = getMonthTransactions(selectedYear, selectedMonth);
    const q = ($("txSearchInput").value || "").trim().toLowerCase();
    const typeF = $("txTypeFilter").value;
    const catF = $("txCategoryFilter").value;
    const accF = $("txAccountFilter").value;

    return monthTxs.filter((t) => {
      if (typeF !== "all" && t.type !== typeF) return false;
      if (catF !== "all" && t.category !== catF) return false;
      if (accF !== "all" && t.accountId !== accF) return false;
      if (q) {
        const cat = getCategory(t.type, t.category);
        const hay = `${t.note} ${cat.name} ${t.amount} ${getAccountName(t.accountId)}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function renderTransactionsView() {
    populateFilterDropdowns();
    const cur = state.settings.currency || "RM";
    const list = getFilteredTransactions();

    const totalInc = list.filter((t) => t.type === "income").reduce((s, t) => s + Number(t.amount), 0);
    const totalExp = list.filter((t) => t.type === "expense").reduce((s, t) => s + Number(t.amount), 0);

    $("txSummaryStrip").innerHTML = `
      <span>Bilangan: <strong>${list.length}</strong> transaksi</span>
      <span>Jumlah Masuk: <strong class="text-income tabular">${formatMoney(totalInc, cur)}</strong></span>
      <span>Jumlah Keluar: <strong class="text-expense tabular">${formatMoney(totalExp, cur)}</strong></span>
    `;

    const tbody = $("txTableBody");
    const emptyEl = $("txEmptyState");
    const tableEl = $("txTable");

    if (!list.length) {
      tbody.innerHTML = "";
      tableEl.hidden = true;
      emptyEl.hidden = false;
      return;
    }

    tableEl.hidden = false;
    emptyEl.hidden = true;
    tbody.innerHTML = list
      .map((t) => {
        const cat = getCategory(t.type, t.category);
        const sign = t.type === "income" ? "+" : "-";
        const cls = t.type === "income" ? "text-income" : "text-expense";
        return `
          <tr>
            <td class="tabular">${formatDateDisplay(t.date)}</td>
            <td>
              <div class="table-cat-cell">
                <div class="cat-badge">${cat.icon}</div>
                <div>
                  <div class="tx-note">${escapeHtml(t.note)}</div>
                  <div class="tx-meta">${escapeHtml(cat.name)}</div>
                </div>
              </div>
            </td>
            <td>${escapeHtml(getAccountName(t.accountId))}</td>
            <td class="text-right tabular ${cls}"><strong>${sign}${formatMoney(t.amount, cur)}</strong></td>
            <td class="text-right">
              <div class="table-actions">
                <button class="icon-btn-sm" data-edit-tx="${t.id}" title="Sunting">✏️</button>
                <button class="icon-btn-sm" data-del-tx="${t.id}" title="Padam">🗑️</button>
              </div>
            </td>
          </tr>
        `;
      })
      .join("");
  }

  function renderBudgetsView() {
    const cur = state.settings.currency || "RM";
    const txs = getMonthTransactions(selectedYear, selectedMonth).filter((t) => t.type === "expense");
    const spentByCat = {};
    txs.forEach((t) => {
      spentByCat[t.category] = (spentByCat[t.category] || 0) + Number(t.amount || 0);
    });

    const entries = Object.entries(state.budgets);
    const totalLimit = entries.reduce((s, [, lim]) => s + Number(lim), 0);
    const totalSpent = entries.reduce((s, [catId]) => s + (spentByCat[catId] || 0), 0);
    const totalPct = totalLimit > 0 ? (totalSpent / totalLimit) * 100 : 0;

    $("budgetOverviewCard").innerHTML = `
      <div class="budget-progress-item">
        <div class="budget-progress-head">
          <span class="budget-progress-name">Jumlah Penggunaan Bajet (${MONTHS_FULL[selectedMonth]} ${selectedYear})</span>
          <span class="tabular"><strong>${formatMoney(totalSpent, cur)}</strong> daripada ${formatMoney(totalLimit, cur)} (${totalPct.toFixed(0)}%)</span>
        </div>
        <div class="progress-track">
          <div class="progress-fill ${totalPct >= 100 ? "over" : totalPct >= 75 ? "warn" : ""}" style="width:${Math.min(100, totalPct)}%"></div>
        </div>
      </div>
    `;

    const grid = $("budgetsGrid");
    if (!entries.length) {
      grid.innerHTML = `<div class="card empty-state" style="grid-column:1/-1;"><div class="empty-icon">🎯</div><h3>Tiada bajet ditetapkan</h3><p>Klik "Tetap Bajet Kategori" untuk mula mengawal perbelanjaan bulanan anda.</p></div>`;
      return;
    }

    grid.innerHTML = entries
      .map(([catId, limit]) => {
        const cat = getCategory("expense", catId);
        const spent = spentByCat[catId] || 0;
        const pct = limit > 0 ? (spent / limit) * 100 : 0;
        const remaining = limit - spent;
        const statusCls = pct >= 100 ? "status-over" : pct >= 75 ? "status-warn" : "status-ok";
        const statusText = pct >= 100 ? "Melebihi Had" : pct >= 75 ? "Hampir Had" : "Terkawal";
        const fillCls = pct >= 100 ? "over" : pct >= 75 ? "warn" : "";
        return `
          <article class="entity-card">
            <div class="entity-card-head">
              <div class="entity-title-wrap">
                <div class="entity-emoji">${cat.icon}</div>
                <div>
                  <div class="entity-name">${escapeHtml(cat.name)}</div>
                  <div class="entity-sub">Had: ${formatMoney(limit, cur)}</div>
                </div>
              </div>
              <span class="status-tag ${statusCls}">${statusText}</span>
            </div>
            <div class="entity-amounts">
              <span class="tabular">Dibelanjakan: <strong>${formatMoney(spent, cur)}</strong></span>
              <span class="tabular">${pct.toFixed(0)}%</span>
            </div>
            <div class="progress-track">
              <div class="progress-fill ${fillCls}" style="width:${Math.min(100, pct)}%"></div>
            </div>
            <div class="entity-footer">
              <span class="entity-sub tabular">${
                remaining >= 0 ? `Baki ${formatMoney(remaining, cur)}` : `Lebih ${formatMoney(Math.abs(remaining), cur)}`
              }</span>
              <div class="table-actions">
                <button class="btn-outline btn-sm" data-edit-budget="${catId}">Ubah Had</button>
                <button class="icon-btn-sm" data-del-budget="${catId}" title="Padam bajet">🗑️</button>
              </div>
            </div>
          </article>
        `;
      })
      .join("");
  }

  function renderGoalsView() {
    const cur = state.settings.currency || "RM";
    const grid = $("goalsGrid");
    if (!state.goals.length) {
      grid.innerHTML = `<div class="card empty-state" style="grid-column:1/-1;"><div class="empty-icon">🏦</div><h3>Tiada matlamat simpanan</h3><p>Tambah tabung simpanan untuk dana kecemasan, percutian atau pembelian besar.</p></div>`;
      return;
    }

    grid.innerHTML = state.goals
      .map((g) => {
        const pct = g.target > 0 ? Math.min(100, (g.saved / g.target) * 100) : 0;
        const done = g.saved >= g.target;
        const remaining = Math.max(0, g.target - g.saved);
        return `
          <article class="entity-card">
            <div class="entity-card-head">
              <div class="entity-title-wrap">
                <div class="entity-emoji">${g.icon || "🎯"}</div>
                <div>
                  <div class="entity-name">${escapeHtml(g.name)}</div>
                  <div class="entity-sub">${g.deadline ? `Sasaran: ${formatDateDisplay(g.deadline)}` : "Tiada tarikh sasaran"}</div>
                </div>
              </div>
              <span class="status-tag ${done ? "status-ok" : "status-warn"}">${done ? "Tercapai!" : `${pct.toFixed(0)}%`}</span>
            </div>
            <div class="entity-amounts">
              <span class="entity-big-val tabular">${formatMoney(g.saved, cur)}</span>
              <span class="entity-sub tabular">drpd ${formatMoney(g.target, cur)}</span>
            </div>
            <div class="progress-track">
              <div class="progress-fill" style="width:${pct}%"></div>
            </div>
            <div class="entity-footer">
              <span class="entity-sub tabular">${done ? "Tahniah, sasaran penuh!" : `Baki perlu: ${formatMoney(remaining, cur)}`}</span>
              <div class="table-actions">
                <button class="btn-primary btn-sm" data-deposit-goal="${g.id}">+ Simpan</button>
                <button class="icon-btn-sm" data-edit-goal="${g.id}" title="Sunting">✏️</button>
                <button class="icon-btn-sm" data-del-goal="${g.id}" title="Padam">🗑️</button>
              </div>
            </div>
          </article>
        `;
      })
      .join("");
  }

  function renderAccountsView() {
    const cur = state.settings.currency || "RM";
    const balances = computeAccountBalances();
    const grid = $("accountsGrid");

    const icons = {
      Bank: "🏦",
      "E-Dompet": "📱",
      Tunai: "💵",
      Simpanan: "📈"
    };

    if (!state.accounts.length) {
      grid.innerHTML = `<div class="card empty-state" style="grid-column:1/-1;"><div class="empty-icon">💳</div><h3>Tiada akaun</h3><p>Klik "Tambah Akaun" untuk mula menjejaki baki dompet anda.</p></div>`;
      return;
    }

    grid.innerHTML = state.accounts
      .map((acc) => {
        const bal = balances[acc.id] ?? 0;
        const txCount = state.transactions.filter((t) => t.accountId === acc.id).length;
        return `
          <article class="entity-card">
            <div class="entity-card-head">
              <div class="entity-title-wrap">
                <div class="entity-emoji">${icons[acc.type] || "💳"}</div>
                <div>
                  <div class="entity-name">${escapeHtml(acc.name)}</div>
                  <div class="entity-sub">${escapeHtml(acc.type)} · ${txCount} transaksi</div>
                </div>
              </div>
              <div class="table-actions">
                <button class="icon-btn-sm" data-edit-acc="${acc.id}" title="Sunting">✏️</button>
                <button class="icon-btn-sm" data-del-acc="${acc.id}" title="Padam">🗑️</button>
              </div>
            </div>
            <div>
              <div class="entity-sub">Baki Semasa</div>
              <div class="entity-big-val tabular ${bal < 0 ? "text-expense" : ""}">${formatMoney(bal, cur)}</div>
            </div>
            <div class="entity-sub tabular">Baki permulaan: ${formatMoney(acc.initialBalance, cur)}</div>
          </article>
        `;
      })
      .join("");
  }

  // Modal Helpers
  function openModal(id) {
    $(id).hidden = false;
  }

  function closeModal(id) {
    $(id).hidden = true;
  }

  function switchView(view) {
    activeView = view;
    document.querySelectorAll(".nav-item").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.view === view);
    });
    document.querySelectorAll(".view").forEach((sec) => {
      sec.classList.toggle("active", sec.id === `view-${view}`);
    });
    const meta = VIEW_META[view] || VIEW_META.dashboard;
    $("pageTitle").textContent = meta.title;
    $("pageSubtitle").textContent = meta.subtitle;

    // Close mobile sidebar
    $("sidebar").classList.remove("open");
    $("sidebarBackdrop").classList.remove("open");
    renderAll();
  }

  // Transaction Modal
  function populateTxFormCategories(type, selectedCat) {
    const list = CATEGORIES[type] || CATEGORIES.expense;
    $("txCategory").innerHTML = list
      .map((c) => `<option value="${c.id}">${c.icon} ${escapeHtml(c.name)}</option>`)
      .join("");
    if (selectedCat && list.some((c) => c.id === selectedCat)) {
      $("txCategory").value = selectedCat;
    }
  }

  function populateTxFormAccounts(selectedAcc) {
    $("txAccount").innerHTML = state.accounts
      .map((a) => `<option value="${a.id}">${escapeHtml(a.name)}</option>`)
      .join("");
    if (selectedAcc && state.accounts.some((a) => a.id === selectedAcc)) {
      $("txAccount").value = selectedAcc;
    }
  }

  function setTxModalType(type, selectedCat) {
    $("txType").value = type;
    document.querySelectorAll(".seg-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.txType === type);
    });
    populateTxFormCategories(type, selectedCat);
  }

  function openTxModal(existingTx) {
    if (!state.accounts.length) {
      showToast("Sila tambah sekurang-kurangnya satu akaun dahulu.");
      switchView("accounts");
      return;
    }

    if (existingTx) {
      $("txModalTitle").textContent = "Sunting Transaksi";
      $("txId").value = existingTx.id;
      $("txAmount").value = existingTx.amount;
      $("txDate").value = existingTx.date;
      $("txNote").value = existingTx.note;
      setTxModalType(existingTx.type, existingTx.category);
      populateTxFormAccounts(existingTx.accountId);
    } else {
      $("txModalTitle").textContent = "Tambah Transaksi";
      $("txId").value = "";
      $("txAmount").value = "";
      const todayIso = new Date().toISOString().slice(0, 10);
      const selPrefix = monthKey(selectedYear, selectedMonth);
      $("txDate").value = todayIso.startsWith(selPrefix) ? todayIso : `${selPrefix}-01`;
      $("txNote").value = "";
      setTxModalType("expense");
      populateTxFormAccounts();
    }
    openModal("txModal");
    $("txAmount").focus();
  }

  // Export CSV
  function exportFilteredCsv() {
    const list = getFilteredTransactions();
    if (!list.length) {
      showToast("Tiada transaksi untuk dieksport.");
      return;
    }
    const headers = ["Tarikh", "Jenis", "Kategori", "Akaun", "Catatan", "Jumlah"];
    const rows = list.map((t) => {
      const cat = getCategory(t.type, t.category).name;
      const acc = getAccountName(t.accountId);
      const jenis = t.type === "income" ? "Pendapatan" : "Perbelanjaan";
      return [t.date, jenis, cat, acc, t.note, t.amount]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(",");
    });
    const csv = "\uFEFF" + [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `dompetku-transaksi-${monthKey(selectedYear, selectedMonth)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("Fail CSV berjaya dimuat turun.");
  }

  function bindEvents() {
    // Nav items
    document.querySelectorAll(".nav-item").forEach((btn) => {
      btn.addEventListener("click", () => switchView(btn.dataset.view));
    });
    document.querySelectorAll("[data-goto]").forEach((btn) => {
      btn.addEventListener("click", () => switchView(btn.dataset.goto));
    });

    // Mobile Sidebar
    $("openSidebarBtn").addEventListener("click", () => {
      $("sidebar").classList.add("open");
      $("sidebarBackdrop").classList.add("open");
    });
    const closeSidebar = () => {
      $("sidebar").classList.remove("open");
      $("sidebarBackdrop").classList.remove("open");
    };
    $("closeSidebarBtn").addEventListener("click", closeSidebar);
    $("sidebarBackdrop").addEventListener("click", closeSidebar);

    // Month Picker
    $("prevMonthBtn").addEventListener("click", () => {
      const d = new Date(selectedYear, selectedMonth - 1, 1);
      selectedYear = d.getFullYear();
      selectedMonth = d.getMonth();
      renderAll();
    });
    $("nextMonthBtn").addEventListener("click", () => {
      const d = new Date(selectedYear, selectedMonth + 1, 1);
      selectedYear = d.getFullYear();
      selectedMonth = d.getMonth();
      renderAll();
    });

    // Theme Toggle
    $("themeToggleBtn").addEventListener("click", () => {
      state.settings.theme = state.settings.theme === "dark" ? "light" : "dark";
      saveData(state);
      renderAll();
    });

    // Close modals
    document.querySelectorAll("[data-close-modal]").forEach((btn) => {
      btn.addEventListener("click", () => closeModal(btn.dataset.closeModal));
    });
    document.querySelectorAll(".modal-overlay").forEach((overlay) => {
      overlay.addEventListener("click", (e) => {
        if (e.target === overlay) overlay.hidden = true;
      });
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        document.querySelectorAll(".modal-overlay").forEach((m) => (m.hidden = true));
      }
    });

    // Quick Add Transaction
    $("quickAddTxBtn").addEventListener("click", () => openTxModal(null));
    document.querySelectorAll(".seg-btn").forEach((btn) => {
      btn.addEventListener("click", () => setTxModalType(btn.dataset.txType));
    });

    $("txForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const id = $("txId").value;
      const payload = {
        id: id || uid("tx"),
        type: $("txType").value,
        amount: parseFloat($("txAmount").value),
        date: $("txDate").value,
        category: $("txCategory").value,
        accountId: $("txAccount").value,
        note: $("txNote").value.trim()
      };
      if (!payload.amount || payload.amount <= 0) return;

      if (id) {
        const idx = state.transactions.findIndex((t) => t.id === id);
        if (idx !== -1) state.transactions[idx] = payload;
        showToast("Transaksi berjaya dikemas kini.");
      } else {
        state.transactions.push(payload);
        showToast("Transaksi baharu disimpan.");
      }
      state.isSample = false;
      saveData(state);
      closeModal("txModal");

      // Jump month view to transaction's month if different
      const [y, m] = payload.date.split("-").map(Number);
      if (y && m) {
        selectedYear = y;
        selectedMonth = m - 1;
      }
      renderAll();
    });

    // Transaction filters & table actions
    ["txSearchInput", "txTypeFilter", "txCategoryFilter", "txAccountFilter"].forEach((id) => {
      $(id).addEventListener("input", renderTransactionsView);
      $(id).addEventListener("change", renderTransactionsView);
    });
    $("exportCsvBtn").addEventListener("click", exportFilteredCsv);

    $("txTableBody").addEventListener("click", (e) => {
      const editBtn = e.target.closest("[data-edit-tx]");
      const delBtn = e.target.closest("[data-del-tx]");
      if (editBtn) {
        const tx = state.transactions.find((t) => t.id === editBtn.dataset.editTx);
        if (tx) openTxModal(tx);
      } else if (delBtn) {
        state.transactions = state.transactions.filter((t) => t.id !== delBtn.dataset.delTx);
        saveData(state);
        showToast("Transaksi dipadam.");
        renderAll();
      }
    });

    // Budgets
    const openBudgetModal = (catId) => {
      $("budgetCategory").innerHTML = CATEGORIES.expense
        .map((c) => `<option value="${c.id}">${c.icon} ${escapeHtml(c.name)}</option>`)
        .join("");
      if (catId) {
        $("budgetCategory").value = catId;
        $("budgetLimit").value = state.budgets[catId] || "";
      } else {
        $("budgetLimit").value = "";
      }
      openModal("budgetModal");
    };
    $("addBudgetBtn").addEventListener("click", () => openBudgetModal(null));
    $("budgetForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const cat = $("budgetCategory").value;
      const limit = parseFloat($("budgetLimit").value);
      if (!limit || limit <= 0) return;
      state.budgets[cat] = limit;
      state.isSample = false;
      saveData(state);
      closeModal("budgetModal");
      showToast("Bajet kategori disimpan.");
      renderAll();
    });
    $("budgetsGrid").addEventListener("click", (e) => {
      const editBtn = e.target.closest("[data-edit-budget]");
      const delBtn = e.target.closest("[data-del-budget]");
      if (editBtn) openBudgetModal(editBtn.dataset.editBudget);
      if (delBtn) {
        delete state.budgets[delBtn.dataset.delBudget];
        saveData(state);
        showToast("Bajet dipadam.");
        renderAll();
      }
    });

    // Goals
    const openGoalModal = (goal) => {
      if (goal) {
        $("goalModalTitle").textContent = "Sunting Matlamat";
        $("goalId").value = goal.id;
        $("goalName").value = goal.name;
        $("goalIcon").value = goal.icon || "🛡️";
        $("goalTarget").value = goal.target;
        $("goalSaved").value = goal.saved;
        $("goalDeadline").value = goal.deadline || "";
      } else {
        $("goalModalTitle").textContent = "Tambah Matlamat Simpanan";
        $("goalId").value = "";
        $("goalName").value = "";
        $("goalIcon").value = "🛡️";
        $("goalTarget").value = "";
        $("goalSaved").value = "0";
        $("goalDeadline").value = "";
      }
      openModal("goalModal");
    };
    $("addGoalBtn").addEventListener("click", () => openGoalModal(null));
    $("goalForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const id = $("goalId").value;
      const payload = {
        id: id || uid("goal"),
        name: $("goalName").value.trim(),
        icon: $("goalIcon").value,
        target: parseFloat($("goalTarget").value),
        saved: parseFloat($("goalSaved").value) || 0,
        deadline: $("goalDeadline").value
      };
      if (id) {
        const idx = state.goals.findIndex((g) => g.id === id);
        if (idx !== -1) state.goals[idx] = payload;
        showToast("Matlamat dikemas kini.");
      } else {
        state.goals.push(payload);
        showToast("Matlamat baharu ditambah.");
      }
      state.isSample = false;
      saveData(state);
      closeModal("goalModal");
      renderAll();
    });
    $("goalsGrid").addEventListener("click", (e) => {
      const depBtn = e.target.closest("[data-deposit-goal]");
      const editBtn = e.target.closest("[data-edit-goal]");
      const delBtn = e.target.closest("[data-del-goal]");
      if (depBtn) {
        const g = state.goals.find((item) => item.id === depBtn.dataset.depositGoal);
        if (!g) return;
        $("depositGoalId").value = g.id;
        $("depositGoalLabel").textContent = `Menambah simpanan ke "${g.icon} ${g.name}"`;
        $("depositAmount").value = "";
        openModal("depositModal");
      } else if (editBtn) {
        const g = state.goals.find((item) => item.id === editBtn.dataset.editGoal);
        if (g) openGoalModal(g);
      } else if (delBtn) {
        state.goals = state.goals.filter((item) => item.id !== delBtn.dataset.delGoal);
        saveData(state);
        showToast("Matlamat dipadam.");
        renderAll();
      }
    });
    $("depositForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const id = $("depositGoalId").value;
      const amt = parseFloat($("depositAmount").value);
      const g = state.goals.find((item) => item.id === id);
      if (g && amt > 0) {
        g.saved = Number(g.saved || 0) + amt;
        state.isSample = false;
        saveData(state);
        showToast("Simpanan ditambah ke tabung!");
      }
      closeModal("depositModal");
      renderAll();
    });

    // Accounts
    const openAccountModal = (acc) => {
      if (acc) {
        $("accountModalTitle").textContent = "Sunting Akaun";
        $("accountId").value = acc.id;
        $("accountName").value = acc.name;
        $("accountType").value = acc.type;
        $("accountInitial").value = acc.initialBalance;
      } else {
        $("accountModalTitle").textContent = "Tambah Akaun";
        $("accountId").value = "";
        $("accountName").value = "";
        $("accountType").value = "Bank";
        $("accountInitial").value = "0";
      }
      openModal("accountModal");
    };
    $("addAccountBtn").addEventListener("click", () => openAccountModal(null));
    $("accountForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const id = $("accountId").value;
      const payload = {
        id: id || uid("acc"),
        name: $("accountName").value.trim(),
        type: $("accountType").value,
        initialBalance: parseFloat($("accountInitial").value) || 0
      };
      if (id) {
        const idx = state.accounts.findIndex((a) => a.id === id);
        if (idx !== -1) state.accounts[idx] = payload;
        showToast("Akaun dikemas kini.");
      } else {
        state.accounts.push(payload);
        showToast("Akaun baharu ditambah.");
      }
      state.isSample = false;
      saveData(state);
      closeModal("accountModal");
      renderAll();
    });
    $("accountsGrid").addEventListener("click", (e) => {
      const editBtn = e.target.closest("[data-edit-acc]");
      const delBtn = e.target.closest("[data-del-acc]");
      if (editBtn) {
        const acc = state.accounts.find((a) => a.id === editBtn.dataset.editAcc);
        if (acc) openAccountModal(acc);
      } else if (delBtn) {
        if (state.accounts.length <= 1) {
          showToast("Sekurang-kurangnya satu akaun diperlukan.");
          return;
        }
        state.accounts = state.accounts.filter((a) => a.id !== delBtn.dataset.delAcc);
        saveData(state);
        showToast("Akaun dipadam.");
        renderAll();
      }
    });

    // Settings & Data Management
    $("openSettingsBtn").addEventListener("click", () => openModal("settingsModal"));
    $("currencySelect").addEventListener("change", (e) => {
      state.settings.currency = e.target.value;
      saveData(state);
      renderAll();
      showToast("Mata wang dikemas kini.");
    });

    $("exportJsonBtn").addEventListener("click", () => {
      const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `dompetku-sandaran-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast("Sandaran JSON dimuat turun.");
    });

    $("importJsonInput").addEventListener("change", (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const imported = JSON.parse(reader.result);
          if (!imported || !Array.isArray(imported.transactions) || !Array.isArray(imported.accounts)) {
            throw new Error("Format tidak sah");
          }
          state = imported;
          saveData(state);
          closeModal("settingsModal");
          renderAll();
          showToast("Sandaran berjaya dipulihkan!");
        } catch (_) {
          showToast("Fail sandaran tidak sah.");
        }
      };
      reader.readAsText(file);
      e.target.value = "";
    });

    const resetToEmpty = () => {
      state = createEmptyData(state.settings);
      saveData(state);
      closeModal("settingsModal");
      renderAll();
      showToast("Rekod dikosongkan. Sedia untuk data anda!");
    };

    $("clearSampleBtn").addEventListener("click", resetToEmpty);
    $("wipeAllDataBtn").addEventListener("click", () => {
      if (confirm("Anda pasti mahu memadam semua transaksi, bajet dan matlamat?")) {
        resetToEmpty();
      }
    });
    $("restoreSampleBtn").addEventListener("click", () => {
      const prevSettings = state.settings;
      state = createSampleData();
      state.settings = prevSettings;
      saveData(state);
      closeModal("settingsModal");
      renderAll();
      showToast("Data contoh dimuatkan semula.");
    });
  }

  bindEvents();
  renderAll();
})();
