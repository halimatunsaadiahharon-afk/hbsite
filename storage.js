(function () {
  const STORAGE_KEY = "dompetku_data_v1";

  const CATEGORIES = {
    expense: [
      { id: "makanan", name: "Makanan & Minuman", icon: "🍽️", color: "#0f9d58" },
      { id: "rumah", name: "Rumah & Sewa", icon: "🏠", color: "#2563eb" },
      { id: "pengangkutan", name: "Pengangkutan & Petrol", icon: "🚗", color: "#d97706" },
      { id: "bil", name: "Bil & Utiliti", icon: "⚡", color: "#7c3aed" },
      { id: "belibelah", name: "Beli-belah", icon: "🛍️", color: "#e11d48" },
      { id: "kesihatan", name: "Kesihatan", icon: "🩺", color: "#0891b2" },
      { id: "hiburan", name: "Hiburan & Santai", icon: "🎬", color: "#db2777" },
      { id: "lain_belanja", name: "Lain-lain", icon: "📦", color: "#64748b" }
    ],
    income: [
      { id: "gaji", name: "Gaji Bulanan", icon: "💼", color: "#10b981" },
      { id: "sampingan", name: "Kerja Sampingan", icon: "💻", color: "#059669" },
      { id: "dividen", name: "Dividen & Pelaburan", icon: "📈", color: "#0284c7" },
      { id: "bonus", name: "Bonus & Hadiah", icon: "🎁", color: "#8b5cf6" },
      { id: "lain_masuk", name: "Lain-lain", icon: "🪙", color: "#64748b" }
    ]
  };

  function getCategory(type, id) {
    const list = CATEGORIES[type] || [];
    return (
      list.find((c) => c.id === id) ||
      CATEGORIES.expense.find((c) => c.id === id) ||
      CATEGORIES.income.find((c) => c.id === id) ||
      { id, name: id, icon: "📌", color: "#64748b" }
    );
  }

  function pad(n) {
    return String(n).padStart(2, "0");
  }

  function isoDateOffset(monthOffset, day) {
    const now = new Date();
    const target = new Date(now.getFullYear(), now.getMonth() + monthOffset, 1);
    const maxDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
    const safeDay = Math.min(day, maxDay);
    return `${target.getFullYear()}-${pad(target.getMonth() + 1)}-${pad(safeDay)}`;
  }

  function createSampleData() {
    const accounts = [
      { id: "acc_bank", name: "Maybank Utama", type: "Bank", initialBalance: 4200 },
      { id: "acc_ewallet", name: "Touch 'n Go eWallet", type: "E-Dompet", initialBalance: 4850 },
      { id: "acc_cash", name: "Tunai di Tangan", type: "Tunai", initialBalance: 1200 },
      { id: "acc_asb", name: "Simpanan ASB", type: "Simpanan", initialBalance: 8500 }
    ];

    const budgets = {
      makanan: 850,
      rumah: 1300,
      pengangkutan: 400,
      bil: 350,
      belibelah: 450,
      hiburan: 250
    };

    const goals = [
      {
        id: "goal_emergency",
        name: "Dana Kecemasan (6 Bulan)",
        icon: "🛡️",
        target: 18000,
        saved: 11400,
        deadline: isoDateOffset(10, 1)
      },
      {
        id: "goal_travel",
        name: "Percutian Jepun",
        icon: "✈️",
        target: 7500,
        saved: 4250,
        deadline: isoDateOffset(7, 15)
      },
      {
        id: "goal_laptop",
        name: "Naik Taraf Komputer Riba",
        icon: "💻",
        target: 4800,
        saved: 3100,
        deadline: isoDateOffset(4, 28)
      }
    ];

    const transactions = [];
    let seq = 1;
    const addTx = (offset, day, type, category, accountId, amount, note) => {
      transactions.push({
        id: `tx_sample_${seq++}`,
        date: isoDateOffset(offset, day),
        type,
        category,
        accountId,
        amount,
        note
      });
    };

    // Past 5 months + current month realistic cashflow
    for (let m = -5; m <= 0; m++) {
      addTx(m, 1, "income", "gaji", "acc_bank", 4600, "Gaji bulanan");
      if (m % 2 === 0) {
        addTx(m, 12, "income", "sampingan", "acc_bank", 650, "Projek reka bentuk bebas");
      }
      addTx(m, 2, "expense", "rumah", "acc_bank", 1200, "Sewa rumah bulanan");
      addTx(m, 5, "expense", "bil", "acc_bank", 165, "Bil elektrik & internet Unifi");
      addTx(m, 8, "expense", "makanan", "acc_ewallet", 240, "Barangan dapur mingguan");
      addTx(m, 11, "expense", "pengangkutan", "acc_ewallet", 110, "Petrol & tambah nilai RFID");
      addTx(m, 14, "expense", "makanan", "acc_cash", 145, "Makan tengah hari & kopi");
      if (m < 0) {
        addTx(m, 18, "expense", "belibelah", "acc_bank", 220 + Math.abs(m) * 25, "Keperluan peribadi");
        addTx(m, 22, "expense", "hiburan", "acc_ewallet", 95, "Wayang & langganan penstriman");
        addTx(m, 25, "expense", "makanan", "acc_ewallet", 260, "Pasar raya & makan malam");
      }
    }

    // Extra entries for current month up to today
    addTx(0, 15, "expense", "kesihatan", "acc_bank", 85, "Vitamin & farmasi");
    addTx(0, 16, "expense", "belibelah", "acc_ewallet", 310, "Kasut larian baharu");
    addTx(0, 17, "expense", "makanan", "acc_cash", 42.5, "Nasi lemak & kopi pagi");

    return {
      isSample: true,
      settings: {
        currency: "RM",
        theme: "light"
      },
      accounts,
      budgets,
      goals,
      transactions
    };
  }

  function createEmptyData(prevSettings) {
    return {
      isSample: false,
      settings: prevSettings || { currency: "RM", theme: "light" },
      accounts: [
        { id: "acc_main", name: "Akaun Bank Utama", type: "Bank", initialBalance: 0 },
        { id: "acc_cash", name: "Tunai", type: "Tunai", initialBalance: 0 }
      ],
      budgets: {},
      goals: [],
      transactions: []
    };
  }

  function loadData() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const sample = createSampleData();
        saveData(sample);
        return sample;
      }
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.transactions) || !Array.isArray(parsed.accounts)) {
        throw new Error("Struktur data tidak sah");
      }
      parsed.settings = parsed.settings || { currency: "RM", theme: "light" };
      parsed.budgets = parsed.budgets || {};
      parsed.goals = parsed.goals || [];
      return parsed;
    } catch (_) {
      const sample = createSampleData();
      saveData(sample);
      return sample;
    }
  }

  function saveData(data) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (err) {
      console.error("Gagal menyimpan data:", err);
    }
  }

  function formatMoney(amount, currency = "RM") {
    const num = Number(amount) || 0;
    const absStr = Math.abs(num).toLocaleString("en-MY", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
    const prefix = currency === "USD" ? "$" : currency === "SGD" ? "S$" : currency === "IDR" ? "Rp " : "RM ";
    return num < 0 ? `-${prefix}${absStr}` : `${prefix}${absStr}`;
  }

  function uid(prefix) {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  }

  window.DompetKu = window.DompetKu || {};
  window.DompetKu.Storage = {
    CATEGORIES,
    getCategory,
    loadData,
    saveData,
    createSampleData,
    createEmptyData,
    formatMoney,
    uid
  };
})();
