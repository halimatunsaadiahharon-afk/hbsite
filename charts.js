(function () {
  const { formatMoney } = window.DompetKu.Storage;

  function showTooltip(tooltipEl, x, y, html) {
    if (!tooltipEl) return;
    tooltipEl.innerHTML = html;
    tooltipEl.hidden = false;
    const pad = 12;
    const rect = tooltipEl.getBoundingClientRect();
    let left = x + pad;
    let top = y - rect.height - pad;
    if (left + rect.width > window.innerWidth - 10) {
      left = x - rect.width - pad;
    }
    if (top < 10) {
      top = y + pad;
    }
    tooltipEl.style.left = `${left}px`;
    tooltipEl.style.top = `${top}px`;
  }

  function hideTooltip(tooltipEl) {
    if (tooltipEl) tooltipEl.hidden = true;
  }

  function formatCompact(val) {
    if (val >= 1000) {
      const k = val / 1000;
      return Number.isInteger(k) ? `${k}k` : `${k.toFixed(1)}k`;
    }
    return String(Math.round(val));
  }

  function renderCashflowChart(container, series, currency, tooltipEl) {
    if (!container) return;
    if (!series || series.length === 0) {
      container.innerHTML = `<div class="empty-state"><p>Tiada data aliran tunai.</p></div>`;
      return;
    }

    const width = 560;
    const height = 240;
    const pad = { top: 16, right: 14, bottom: 32, left: 46 };
    const plotW = width - pad.left - pad.right;
    const plotH = height - pad.top - pad.bottom;

    const maxRaw = Math.max(
      100,
      ...series.map((d) => Math.max(d.income, d.expense))
    );
    const stepBase = Math.pow(10, Math.floor(Math.log10(maxRaw)));
    const niceMax = Math.ceil((maxRaw * 1.12) / (stepBase / 2)) * (stepBase / 2);

    const gridSteps = 4;
    let gridSvg = "";
    for (let i = 0; i <= gridSteps; i++) {
      const val = (niceMax / gridSteps) * i;
      const y = pad.top + plotH - (val / niceMax) * plotH;
      gridSvg += `
        <line x1="${pad.left}" y1="${y}" x2="${width - pad.right}" y2="${y}" stroke="var(--border)" stroke-dasharray="${i === 0 ? "" : "3 4"}" />
        <text x="${pad.left - 8}" y="${y + 4}" text-anchor="end" font-size="11" fill="var(--text-soft)">${formatCompact(val)}</text>
      `;
    }

    const groupW = plotW / series.length;
    const barW = Math.min(20, groupW * 0.28);
    const gap = 5;

    let barsSvg = "";
    series.forEach((d, idx) => {
      const cx = pad.left + idx * groupW + groupW / 2;
      const incH = Math.max(2, (d.income / niceMax) * plotH);
      const expH = Math.max(2, (d.expense / niceMax) * plotH);

      const incX = cx - barW - gap / 2;
      const expX = cx + gap / 2;
      const incY = pad.top + plotH - incH;
      const expY = pad.top + plotH - expH;

      barsSvg += `
        <g class="cf-group" data-idx="${idx}">
          <rect x="${cx - groupW / 2}" y="${pad.top}" width="${groupW}" height="${plotH}" fill="transparent" />
          <rect class="cf-bar" x="${incX}" y="${d.income > 0 ? incY : pad.top + plotH - 2}" width="${barW}" height="${d.income > 0 ? incH : 2}" rx="4" fill="var(--income)" />
          <rect class="cf-bar" x="${expX}" y="${d.expense > 0 ? expY : pad.top + plotH - 2}" width="${barW}" height="${d.expense > 0 ? expH : 2}" rx="4" fill="var(--expense)" />
          <text x="${cx}" y="${height - 10}" text-anchor="middle" font-size="11.5" font-weight="600" fill="var(--text-muted)">${d.shortLabel}</text>
        </g>
      `;
    });

    container.innerHTML = `
      <svg viewBox="0 0 ${width} ${height}" width="100%" height="240" role="img" aria-label="Carta aliran tunai 6 bulan">
        ${gridSvg}
        ${barsSvg}
      </svg>
    `;

    container.querySelectorAll(".cf-group").forEach((el) => {
      const idx = Number(el.getAttribute("data-idx"));
      const d = series[idx];
      el.addEventListener("mousemove", (e) => {
        const net = d.income - d.expense;
        const html = `
          <div><strong>${d.fullLabel}</strong></div>
          <div>Pendapatan: ${formatMoney(d.income, currency)}</div>
          <div>Perbelanjaan: ${formatMoney(d.expense, currency)}</div>
          <div>Bersih: ${net >= 0 ? "+" : ""}${formatMoney(net, currency)}</div>
        `;
        showTooltip(tooltipEl, e.clientX, e.clientY, html);
      });
      el.addEventListener("mouseleave", () => hideTooltip(tooltipEl));
    });
  }

  function polarToCartesian(cx, cy, r, angleDeg) {
    const rad = ((angleDeg - 90) * Math.PI) / 180;
    return {
      x: cx + r * Math.cos(rad),
      y: cy + r * Math.sin(rad)
    };
  }

  function describeArc(cx, cy, r, startAngle, endAngle) {
    const start = polarToCartesian(cx, cy, r, endAngle);
    const end = polarToCartesian(cx, cy, r, startAngle);
    const largeArc = endAngle - startAngle <= 180 ? "0" : "1";
    return `M ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 0 ${end.x} ${end.y}`;
  }

  function renderCategoryDonut(container, segments, currency, tooltipEl) {
    if (!container) return;
    const total = segments.reduce((sum, s) => sum + s.total, 0);

    if (!segments.length || total <= 0) {
      container.innerHTML = `
        <div class="empty-state" style="grid-column: 1 / -1; padding: 28px 12px;">
          <div class="empty-icon">🍩</div>
          <p>Tiada rekod perbelanjaan bagi bulan ini.</p>
        </div>
      `;
      return;
    }

    const size = 166;
    const cx = size / 2;
    const cy = size / 2;
    const r = 60;
    const strokeW = 20;

    let angle = 0;
    let arcsSvg = "";

    if (segments.length === 1) {
      const s = segments[0];
      arcsSvg = `<circle class="donut-arc" data-idx="0" cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${s.color}" stroke-width="${strokeW}" />`;
    } else {
      const gapDeg = 2.5;
      segments.forEach((s, idx) => {
        const sweep = (s.total / total) * 360;
        const start = angle + gapDeg / 2;
        const end = angle + sweep - gapDeg / 2;
        if (end > start) {
          arcsSvg += `<path class="donut-arc" data-idx="${idx}" d="${describeArc(cx, cy, r, start, end)}" fill="none" stroke="${s.color}" stroke-width="${strokeW}" stroke-linecap="round" style="cursor:pointer; transition: stroke-width 0.15s ease;" />`;
        }
        angle += sweep;
      });
    }

    const topSegments = segments.slice(0, 6);
    const legendHtml = topSegments
      .map((s, idx) => {
        const pct = ((s.total / total) * 100).toFixed(0);
        return `
          <div class="donut-legend-item" data-idx="${idx}">
            <div class="donut-legend-left">
              <span class="donut-swatch" style="background:${s.color}"></span>
              <span class="donut-cat-name" title="${s.name}">${s.icon} ${s.name}</span>
            </div>
            <span class="donut-cat-val tabular">${pct}%</span>
          </div>
        `;
      })
      .join("");

    container.innerHTML = `
      <svg viewBox="0 0 ${size} ${size}" width="166" height="166" role="img" aria-label="Pecahan perbelanjaan mengikut kategori">
        <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="var(--surface-muted)" stroke-width="${strokeW}" />
        ${arcsSvg}
        <text x="${cx}" y="${cy - 5}" text-anchor="middle" font-size="10.5" font-weight="600" fill="var(--text-muted)">JUMLAH</text>
        <text x="${cx}" y="${cy + 14}" text-anchor="middle" font-size="13.5" font-weight="800" fill="var(--text)">${formatCompactMoney(total, currency)}</text>
      </svg>
      <div class="donut-legend">${legendHtml}</div>
    `;

    container.querySelectorAll(".donut-arc, .donut-legend-item").forEach((el) => {
      const idx = Number(el.getAttribute("data-idx"));
      const s = segments[idx];
      if (!s) return;
      el.addEventListener("mousemove", (e) => {
        const pct = ((s.total / total) * 100).toFixed(1);
        showTooltip(
          tooltipEl,
          e.clientX,
          e.clientY,
          `<div><strong>${s.icon} ${s.name}</strong></div><div>${formatMoney(s.total, currency)} (${pct}%)</div>`
        );
      });
      el.addEventListener("mouseleave", () => hideTooltip(tooltipEl));
    });
  }

  function formatCompactMoney(val, currency) {
    const prefix = currency === "USD" ? "$" : currency === "SGD" ? "S$" : currency === "IDR" ? "Rp" : "RM";
    if (val >= 10000) {
      return `${prefix}${(val / 1000).toFixed(1)}k`;
    }
    return `${prefix}${Math.round(val).toLocaleString("en-MY")}`;
  }

  window.DompetKu = window.DompetKu || {};
  window.DompetKu.Charts = {
    renderCashflowChart,
    renderCategoryDonut
  };
})();
