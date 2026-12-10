/* =========================================================
   B²GC BROKERS — SUBASTAS.JS
   Libro de ofertas, tiempos de subasta, tarifa del vendedor,
   favoritos, mercado ordenado, línea de proceso del comprador
   y gráficas SVG del dashboard.

   ⚠ DEMO: el libro de ofertas vive en el navegador. En
   producción debe venir de la API/BD.
   ========================================================= */

const HOUR = 36e5;
const MINUTE = 6e4;

/* Línea de tiempo estándar del proceso, igual para la entidad vendedora y la casa de cobranza */
const PROCESS_PHASES = [
  { name: "Presentación de portafolio", time: "3 días",
    seller: "Envío del formato NDA a los posibles compradores; recepción de la propuesta (presentación general, base de datos, muestra para el data room y formatos en blanco de originación de crédito); envío de la presentación de la cartera a los posibles compradores y validación final.",
    buyer: "Aceptación y envío del NDA y validación final. Recibes la carta de invitación con la presentación de la cartera. Si falta documentación te avisamos; entregarla no garantiza la participación en la subasta." },
  { name: "Análisis de portafolio", time: "20 días",
    seller: "Respondes las preguntas de los compradores, moderadas previamente por la plataforma, y recibes el LOI firmado por los compradores.",
    buyer: "Haces preguntas al asistente o al correo interno de la entidad vendedora (moderado por la plataforma) y consultas el data room y los formatos en blanco de originación de crédito." },
  { name: "Registro de subasta", time: "2 días desde el envío de la póliza",
    seller: "La plataforma valida a los compradores que firmaron el LOI y pagaron la póliza de seriedad de la oferta; tú apruebas a los que pueden ofertar.",
    buyer: "Firmas el LOI y pagas la póliza de seriedad de la oferta; debes adjuntar el recibo de pago para continuar. Quedas autorizado para entrar a la subasta." },
  { name: "Subasta", time: "1 hora",
    seller: "Monitoreas la subasta en vivo.",
    buyer: "Envías ofertas (cada una debe superar la anterior y el precio base) y confirmas antes de enviarlas. Si llega una oferta en los últimos minutos, el cierre se extiende." },
  { name: "Adjudicación y cierre", time: "3 días",
    seller: "La plataforma adjudica sola a la mejor oferta. Firmas el contrato de cesión después del comprador y confirmas la recepción del pago.",
    buyer: "Si ganas, firmas primero el contrato de cesión, pagas la transacción y subes el comprobante." }
];
const PHASES = PROCESS_PHASES.map(p => p.name);

/* Una subasta en vivo dura una hora; una oferta en los últimos minutos la extiende */
const LIVE_DURATION = HOUR;
const EXTENSION_WINDOW = 3 * MINUTE;

// Precio base (% del nominal) con el que abre la subasta; es el precio mínimo de venta del vendedor — DEMO
const lotReserve = { "LOTE-TEST-001": 78, "LOTE-TEST-002": 15, "LOTE-TEST-003": 12, "LOTE-TEST-004": 20, "LOTE-TEST-005": 10, "LOTE-TEST-006-A": 18, "LOTE-TEST-006-B": 14 };

// Ofertas de otros compradores durante la hora en vivo — DEMO. [comprador, %, minutos atrás]
// Cada oferta supera a la anterior y al precio base, como exige la regla de la subasta.
const seedBids = {
  "LOTE-TEST-001": [["Cobranzas Demo Andina", 78.5, 14], ["Recaudos Demo Capital", 79.2, 12], ["Gestión de Cobro Norte Demo", 80.4, 9], ["Cobranzas Demo Andina", 81.1, 6], ["Recaudos Demo Capital", 82, 3]],
  "LOTE-TEST-006-A": [["Recaudos Demo Capital", 19.5, 20], ["Gestión de Cobro Norte Demo", 21, 8]]
};

const demoBids = Object.entries(seedBids).flatMap(([lotId, rows]) =>
  rows.map(([buyer, percent, minutesAgo], i) => ({
    id: `PUJA-${lotId.slice(-3)}-${i + 1}`, lotId, buyer, percent, at: Date.now() - minutesAgo * MINUTE, demo: true
  })));

// Procesos del comprador que no salen de sus ofertas — DEMO
const processDemo = {
  "LOTE-HIST-018": { phase: 5, title: "Cartera de consumo" },
  "LOTE-TEST-003": { phase: 2 },
  "LOTE-TEST-005": { phase: 1 }
};

/* ===== Consultas ===== */
const lotById = id => lots.find(l => l.id === id);
const reserveOf = lotId => lotReserve[lotId] ?? 80;

/* revision: B²GC aún la valida · proxima: publicada, esperando su hora en vivo · vivo · cerrada */
function auctionState(lotId) {
  if (typeof operationForLot === "function" && operationForLot(lotId)) return "cerrada"; // ya adjudicada
  const p = lotProfiles[lotId];
  if (!p) return "cerrada";
  if (p.stage === "revision") return "revision";
  const now = Date.now();
  if (now < p.startsAt) return "proxima";
  return now >= p.endsAt ? "cerrada" : "vivo";
}

/* Todas las ofertas del lote, de la más alta a la más baja.
   belowLast: la oferta quedó por debajo de la más alta que existía cuando se hizo. */
function bidsFor(lotId) {
  const own = (appState.offers || []).filter(o => o.lotId === lotId).map(o => ({ ...o, at: o.at || 0, own: o.buyer === appState.company }));
  const chronological = [...demoBids.filter(b => b.lotId === lotId), ...own].sort((a, b) => a.at - b.at);
  let best = 0;
  const enriched = chronological.map(b => {
    const decision = appState.decisions?.[b.id] || null;
    const row = { ...b, decision, prevBest: best, belowLast: best > 0 && b.percent < best };
    if (decision !== "Rechazada") best = Math.max(best, b.percent);
    return row;
  });
  return enriched
    .sort((a, b) => b.percent - a.percent || a.at - b.at)
    .map((b, i) => ({ ...b, rank: i + 1 }));
}

const topBid = lotId => bidsFor(lotId).find(b => b.decision !== "Rechazada") || null;
const bidderCount = lotId => new Set(bidsFor(lotId).map(b => b.buyer)).size;
const popularity = lot => bidsFor(lot.id).length * 10 + profileOf(lot).favs * 2 + profileOf(lot).likes;
// Una cartera se vende una sola vez: ya no se destaca ninguna como "la más vendida"
const topSellerId = () => undefined;

function endKey(lot) {
  const st = auctionState(lot.id);
  return st === "cerrada" ? Infinity : profileOf(lot).endsAt;
}

function soonestId(pool = lots) {
  return pool.filter(l => auctionState(l.id) === "vivo").sort((a, b) => endKey(a) - endKey(b))[0]?.id;
}

function anonymizer(lotId) {
  const order = [];
  bidsFor(lotId).filter(b => !b.own).sort((a, b) => a.at - b.at).forEach(b => { if (!order.includes(b.buyer)) order.push(b.buyer); });
  return name => `Postor anónimo #${order.indexOf(name) + 1}`;
}

/* ===== Piezas de interfaz ===== */
function cdHtml(lotId, cls = "") {
  const op = typeof operationForLot === "function" && operationForLot(lotId);
  if (op) return `<span class="cd ${cls}">${op.status === "Cerrada" ? "Vendida" : "Adjudicada"}</span>`;
  if (auctionState(lotId) === "revision") return `<span class="cd ${cls}">Por publicar</span>`;
  const kind = auctionState(lotId) === "proxima" ? "inicio" : "cierre";
  return `<span class="cd ${cls}" data-cd="${lotId}|${kind}">—</span>`;
}

const cdLabel = lotId => ({ revision: "B²GC la está revisando", proxima: "En vivo en", vivo: "Cierra en", cerrada: "Subasta" })[auctionState(lotId)];

/* Fecha y hora en que la subasta sale en vivo: hora/día/mes/año */
const fmtStart = lotId => {
  const p = lotProfiles[lotId];
  if (!p || !isFinite(p.startsAt)) return "Por definir";
  return new Date(p.startsAt).toLocaleString("es-CO", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", year: "numeric" });
};

function favButton(lotId) {
  const on = (appState.favorites || []).includes(lotId);
  return `<button type="button" class="fav-btn ${on ? "on" : ""}" title="${on ? "Quitar de favoritas" : "Agregar a favoritas"}" aria-pressed="${on}" onclick="toggleFavorite('${lotId}', event)">${on ? "★" : "☆"}</button>`;
}

function reserveBadge(percent, reserve, verbose = false) {
  const diff = +(percent - reserve).toFixed(1);
  if (diff === 0) return `<span class="chip chip-ok">= ${verbose ? "En tarifa" : "0 pts"}</span>`;
  return diff > 0
    ? `<span class="chip chip-ok">▲ ${verbose ? "Sobre tarifa " : ""}+${diff} pts</span>`
    : `<span class="chip chip-warn">▼ ${verbose ? "Bajo tarifa " : ""}${diff} pts</span>`;
}

function fmtWhen(b) {
  if (!b.at) return escapeHtml(b.date || "—");
  const h = (Date.now() - b.at) / HOUR;
  if (h < 1) return "hace minutos";
  if (h < 24) return `hace ${Math.floor(h)} h`;
  return `hace ${Math.floor(h / 24)} d`;
}

function ownStatusBadge(b) {
  const op = typeof operationForLot === "function" && operationForLot(b.lotId);
  if (op) return op.offerId === b.id
    ? `<span class="badge badge-green">Adjudicada</span> <button class="btn-text" onclick="openOperation('${op.id}')">Ir al cierre</button>`
    : '<span class="badge badge-red">No adjudicada</span>';
  if (b.decision === "Aceptada") return '<span class="badge badge-green">Aceptada por el vendedor</span>';
  if (b.decision === "Rechazada") return '<span class="badge badge-red">Rechazada</span>';
  if (b.belowLast) return '<span class="badge badge-gold">Bajo la última · en revisión</span>';
  return b.rank === 1 ? '<span class="badge badge-green">Vas ganando</span>' : '<span class="badge badge-blue">Superada</span>';
}

const fmtDate = ms => new Date(ms).toLocaleString("es-CO", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

/* ===== Acciones ===== */
function rerenderCurrent() {
  if (!appState.loggedIn) return;
  if (currentPage === "dashboard") renderDashboard();
  else renderPage(currentPage);
}

function toggleFavorite(lotId, event) {
  event?.stopPropagation();
  const favs = new Set(appState.favorites || []);
  const adding = !favs.has(lotId);
  adding ? favs.add(lotId) : favs.delete(lotId);
  appState.favorites = [...favs];
  saveDemoState();
  showToast(adding ? `${refOf(lotId)} agregada a favoritas. Aparecerá arriba.` : `${refOf(lotId)} quitada de favoritas.`);
  rerenderCurrent();
}

function decideOffer(offerId, decision) {
  if (appState.realMode) { realRejectBid(offerId, !decision); return; }
  if (!appState.decisions) appState.decisions = {};
  if (decision) appState.decisions[offerId] = decision;
  else delete appState.decisions[offerId];
  saveDemoState();
  showToast(decision ? `Oferta ${offerId} ${decision.toLowerCase()}.` : "Decisión revertida.");
  rerenderCurrent();
}

/* ===== Banner de subasta dentro del lote ===== */
const pctMoney = (lot, percent) => fmtM(parseLotAmount(lot) * percent / 100);

function renderAuctionBanner(lot) {
  const st = auctionState(lot.id);
  const top = topBid(lot.id);
  const seller = currentRole === "vendedor";
  const title = { revision: "En revisión de B²GC", vivo: "Subasta en vivo", proxima: "Publicada · subasta programada", cerrada: "Subasta cerrada" }[st];
  const bids = bidsFor(lot.id);
  const alias = anonymizer(lot.id);
  return `
    <div class="auction-banner state-${st}">
      <div class="auction-banner-state"><span class="live-dot"></span>${title}</div>
      <div class="auction-banner-timer"><small>${cdLabel(lot.id)}</small>${cdHtml(lot.id, "big")}</div>
      <div><small>Inicio de la subasta</small><strong>${fmtStart(lot.id)}</strong></div>
      <div><small>Precio base</small><strong>${reserveOf(lot.id)}% <em>${pctMoney(lot, reserveOf(lot.id))}</em></strong></div>
      <div><small>Oferta más alta</small><strong>${top ? `${top.percent}% <em>${pctMoney(lot, top.percent)}</em>` : "—"}</strong></div>
      <div><small>Participantes</small><strong>${bidderCount(lot.id)}</strong></div>
      ${lot.tramo ? `<div><small>Tramo</small><strong>${lot.tramo}${lot.tramoCount ? ` de ${lot.tramoCount}` : ""}</strong></div>` : ""}
    </div>
    ${st === "vivo" || (st === "cerrada" && bids.length) ? `
    <div class="live-bids">
      <div class="live-bids-head"><strong>${st === "vivo" ? "Pujas en vivo" : "Pujas de la subasta"}</strong><span>${bids.length} ${bids.length === 1 ? "puja" : "pujas"} · ${bidderCount(lot.id)} participantes</span></div>
      ${bids.length ? `<ol>${bids.slice().sort((a, b) => b.at - a.at).slice(0, 8).map(b => `
        <li class="${b.own ? "own" : ""}"><span>${seller ? escapeHtml(b.buyer) : b.own ? "Tú" : alias(b.buyer)}</span><strong>${b.percent}%</strong><em>${pctMoney(lot, b.percent)}</em><small>${fmtWhen(b)}</small></li>`).join("")}</ol>`
        : `<p>Aún no hay pujas. La primera debe ser igual o mayor al precio base.</p>`}
    </div>` : ""}`;
}

/* ===== Filtros: botón "Filtrar" (y la dona del dashboard, que filtra por tipo) ===== */
let typeFilter = null, modalityFilter = null, stateFilter = null;
let filterPanelOpen = false;
const STATE_LABEL = { proxima: "Publicadas", vivo: "En vivo", cerrada: "Cerradas" };

const passesFilters = l => (!typeFilter || l.type === typeFilter)
  && (!modalityFilter || l.modality === modalityFilter)
  && (!stateFilter || auctionState(l.id) === stateFilter);
const activeFilterCount = () => [typeFilter, modalityFilter, stateFilter].filter(Boolean).length;

function filterByType(type) {
  typeFilter = type;
  navigate(null, currentRole === "vendedor" ? "cartera" : "mercado");
  showToast(`Mostrando carteras de tipo ${type}.`);
}

// Tocar la opción ya elegida la quita
function setFilter(kind, value) {
  if (kind === "type") typeFilter = typeFilter === value ? null : value;
  if (kind === "modality") modalityFilter = modalityFilter === value ? null : value;
  if (kind === "state") stateFilter = stateFilter === value ? null : value;
  rerenderCurrent();
}

function clearFilters() { typeFilter = modalityFilter = stateFilter = null; rerenderCurrent(); }
function resetFilters() { typeFilter = modalityFilter = stateFilter = null; filterPanelOpen = false; }
function toggleFilterPanel() { filterPanelOpen = !filterPanelOpen; rerenderCurrent(); }

function renderFilterBar(pool, withState = true) {
  const n = activeFilterCount();
  const types = [...new Set(pool.map(l => l.type))].sort();
  const modalities = [...new Set(pool.map(l => l.modality))].sort();
  const option = (kind, current, value, label) =>
    `<button type="button" class="${current === value ? "active" : ""}" aria-pressed="${current === value}" onclick="setFilter('${kind}','${escapeHtml(value)}')">${escapeHtml(label)}</button>`;
  const group = (title, kind, current, options) => `
    <div class="filter-group"><span>${title}</span><div>${options.map(([v, l]) => option(kind, current, v, l)).join("")}</div></div>`;
  const chips = [["type", "Tipo", typeFilter], ["modality", "Modalidad", modalityFilter], ["state", "Estado", stateFilter && STATE_LABEL[stateFilter]]]
    .filter(c => c[2])
    .map(([kind, label, value]) => `<span class="filter-chip">${label}: <strong>${escapeHtml(value)}</strong><button type="button" onclick="setFilter('${kind}',null)" aria-label="Quitar filtro de ${label.toLowerCase()}">×</button></span>`)
    .join("");
  return `
    <div class="filter-bar">
      <button type="button" class="filter-btn ${filterPanelOpen ? "open" : ""}" aria-expanded="${filterPanelOpen}" onclick="toggleFilterPanel()">
        <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d="M2 3h12l-4.5 5.5V13l-3 1.5V8.5z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>
        Filtrar${n ? ` <b>${n}</b>` : ""}
      </button>
      ${chips}
      ${n ? `<button type="button" class="filter-clear" onclick="clearFilters()">Limpiar filtros</button>` : ""}
    </div>
    ${filterPanelOpen ? `<div class="filter-panel">
      ${group("Tipo de cartera", "type", typeFilter, types.map(t => [t, t]))}
      ${group("Modalidad", "modality", modalityFilter, modalities.map(m => [m, m]))}
      ${withState ? group("Estado de la subasta", "state", stateFilter, Object.entries(STATE_LABEL)) : ""}
    </div>` : ""}`;
}

const noMatches = what => `<div class="page-placeholder"><strong>Ninguna ${what} cumple los filtros</strong><span>Cambia o quita alguno para ver más.</span>
  <button class="btn btn-ghost btn-small" style="margin-top:12px" onclick="clearFilters()">Limpiar filtros</button></div>`;

function openActivityMonth(month, count) {
  navigate(null, "ofertas");
  showToast(`${month}: ${count} movimientos de compra. Aquí están tus ofertas.`);
}

/* Fila de la línea de proceso: abre la operación, la cartera o el histórico */
function openProcess(id) {
  const op = typeof operationForLot === "function" && operationForLot(id);
  if (op) { navigate(null, "cierre"); openOperation(op.id); return; }
  if (lotById(id)) { openDetail(id); return; }
  navigate(null, "adjudicaciones");
}

/* ===== Mercado del comprador ===== */
let marketSort = "populares";
function setMarketSort(sort) { marketSort = sort; rerenderCurrent(); }

function spotlightCards(pool) {
  const topId = topSellerId();
  const soonId = soonestId(pool);
  if (!topId && !soonId) return "";
  const card = (id, kicker, cls) => {
    const lot = lotById(id);
    if (!lot) return "";
    const top = topBid(id);
    return `
      <div class="spotlight-card ${cls}" onclick="openDetail('${id}')" role="button" tabindex="0">
        <div class="spotlight-kicker">${kicker}</div>
        <h3>${lot.title}</h3>
        <span>${refOf(lot.id)} · ${lot.amount} · ${bidsFor(id).length} ofertas${top ? ` · más alta ${top.percent}%` : ""}</span>
        <div class="spotlight-timer"><small>${cdLabel(id)}</small>${cdHtml(id, "big")}</div>
      </div>`;
  };
  if (topId === soonId) return `<div class="spotlight-grid single">${card(topId, "La más vendida y la que vence más rápido", "urgent")}</div>`;
  return `<div class="spotlight-grid">${card(topId, "La más vendida", "hot")}${card(soonId, "La que vence más rápido", "urgent")}</div>`;
}

function renderMarketPage(title, description) {
  if (!buyerOpportunities.length) {
    return `<div class="card page-card"><div class="section-kicker">MERCADO · COMPRADOR</div><h2>${title}</h2>${emptyState("Aún no hay carteras publicadas", NO_LOTS_BUYER)}</div>`;
  }
  const fav = new Set(appState.favorites || []);
  const topId = topSellerId();
  const soonId = soonestId(buyerOpportunities);
  const sorters = {
    populares: (a, b) => popularity(b) - popularity(a),
    vence: (a, b) => endKey(a) - endKey(b),
    valor: (a, b) => parseLotAmount(b) - parseLotAmount(a),
    favoritas: (a, b) => popularity(b) - popularity(a)
  };
  // Las carteras ya adjudicadas no se muestran en el mercado
  let items = buyerOpportunities.filter(l => passesFilters(l) && !operationForLot(l.id));
  if (marketSort === "favoritas") items = items.filter(l => fav.has(l.id));
  items.sort((a, b) => (fav.has(b.id) - fav.has(a.id)) || sorters[marketSort](a, b));

  const chip = (key, label) => `<button class="${marketSort === key ? "active" : ""}" onclick="setMarketSort('${key}')">${label}</button>`;

  return `
    <div class="card page-card">
      <div class="section-kicker">MERCADO · COMPRADOR</div>
      <h2>${title}</h2>
      <p>${description} Tus favoritas (★) siempre aparecen arriba.</p>
      ${spotlightCards(buyerOpportunities)}
      ${renderFilterBar(buyerOpportunities)}
      <div class="sort-chips">${chip("populares", "Más activas")}${chip("vence", "Vencen primero")}${chip("valor", "Mayor valor")}${chip("favoritas", `Favoritas (${fav.size})`)}</div>
      ${items.length ? `<div class="test-lot-grid market-grid">${items.map(lot => {
        const top = topBid(lot.id);
        return `
          <article class="test-lot-card market-card clickable ${fav.has(lot.id) ? "is-fav" : ""}" role="button" tabindex="0" onclick="openDetail('${lot.id}')">
            <div class="market-card-top"><div class="lot-number">${refOf(lot.id)}</div>${favButton(lot.id)}</div>
            <div class="market-card-tags">
              ${tramoChip(lot)}
              ${lot.id === topId ? '<span class="chip chip-hot">Más vendida</span>' : ""}
              ${lot.id === soonId ? '<span class="chip chip-urgent">Vence primero</span>' : ""}
              ${fav.has(lot.id) ? '<span class="chip chip-fav">Favorita</span>' : ""}
            </div>
            <h3>${lot.title}</h3>
            <span>${lot.type} · ${lot.modality}</span>
            <strong>${lot.amount}</strong>
            <div class="test-lot-timer"><small>${cdLabel(lot.id)}</small>${cdHtml(lot.id)}</div>
            <div class="market-card-stats">
              <div><small>Más alta</small><b>${top ? top.percent + "%" : "—"}</b></div>
              <div><small>Postores</small><b>${bidderCount(lot.id)}</b></div>
              <div><small>Ofertas</small><b>${bidsFor(lot.id).length}</b></div>
            </div>
            <button class="btn btn-navy btn-small" onclick="event.stopPropagation();openDetail('${lot.id}')">Entrar a la subasta</button>
          </article>`;
      }).join("")}</div>` : activeFilterCount() && marketSort !== "favoritas"
        ? noMatches("cartera")
        : `<div class="page-placeholder"><strong>Aún no tienes favoritas</strong><span>Marca una cartera con ☆ para verla aquí y arriba del mercado.</span></div>`}
    </div>`;
}

/* ===== Espacio de carteras en subasta ===== */
function auctionCard(lot, seller) {
  const st = auctionState(lot.id);
  const p = profileOf(lot);
  const elapsed = Math.min(100, Math.max(0, (Date.now() - p.startsAt) / (p.endsAt - p.startsAt) * 100));
  const top = topBid(lot.id);
  const op = typeof operationForLot === "function" && operationForLot(lot.id);
  const mineOp = op && isMyOp(op);
  const myBid = !seller && bidsFor(lot.id).find(b => b.own);
  const winning = myBid && top && top.own;
  const stateLabel = { vivo: "<i></i> En vivo", proxima: "Publicada", cerrada: "Cerrada", revision: "En revisión" }[st];
  return `
    <article class="auction-card state-${st} clickable" role="button" tabindex="0" onclick="openDetail('${lot.id}')">
      <div class="auction-card-head"><span class="state-chip ${st}">${stateLabel}</span>${seller ? "" : favButton(lot.id)}</div>
      <div class="lot-number">${refOf(lot.id)}</div>
      ${tramoChip(lot)}
      ${myBid && st === "vivo" ? `<span class="chip ${winning ? "chip-ok" : "chip-warn"}">${winning ? "Vas ganando" : "Te superaron"}</span>` : ""}
      <h3>${lot.title}</h3>
      <span class="auction-sub">${lot.type} · ${lot.modality} · ${lot.amount}</span>
      <div class="auction-timer"><small>${cdLabel(lot.id)}</small>${cdHtml(lot.id, "big")}</div>
      <div class="auction-progress"><span style="width:${elapsed}%"></span></div>
      <div class="auction-progress-labels"><span>${fmtDate(p.startsAt)}</span><span>${fmtDate(p.endsAt)}</span></div>
      <div class="market-card-stats">
        <div><small>Más alta</small><b>${top ? top.percent + "%" : "—"}</b>${top ? `<em>${pctMoney(lot, top.percent)}</em>` : ""}</div>
        <div><small>Participantes</small><b>${bidderCount(lot.id)}</b></div>
        <div><small>Precio base</small><b>${reserveOf(lot.id)}%</b></div>
      </div>
      <div class="auction-card-actions">
        <button class="btn btn-navy btn-small" onclick="event.stopPropagation();openDetail('${lot.id}')">${seller ? "Ver subasta" : st === "vivo" ? "Entrar a la subasta" : "Ver cartera"}</button>
        ${mineOp ? `<button class="btn btn-gold btn-small" onclick="event.stopPropagation();navigate(null,'cierre');openOperation('${op.id}')">Ir al cierre</button>` : ""}
      </div>
    </article>`;
}

function renderAuctionsPage() {
  const seller = currentRole === "vendedor";
  const pool = seller ? originatorLots : buyerOpportunities;
  const fav = new Set(appState.favorites || []);
  const byFavThenEnd = (a, b) => (seller ? 0 : fav.has(b.id) - fav.has(a.id)) || endKey(a) - endKey(b);
  // Solo se muestran las subastas en vivo (una hora); las demás carteras están publicadas
  const live = pool.filter(l => auctionState(l.id) === "vivo" && passesFilters(l)).sort(byFavThenEnd);
  const closedMine = seller ? pool.filter(l => auctionState(l.id) === "cerrada" && operationForLot(l.id) && passesFilters(l)) : [];
  const nextUp = pool.filter(l => auctionState(l.id) === "proxima").sort((a, b) => profileOf(a).startsAt - profileOf(b).startsAt)[0];

  return `
    <div class="card page-card">
      <div class="section-kicker">${seller ? "TUS SUBASTAS" : "SUBASTAS"}</div>
      <h2>Carteras en subasta · <span class="live-title"><i></i>En vivo</span></h2>
      <p>${seller ? "Cada subasta está en vivo durante una hora, más el tiempo adicional si llega una oferta de último minuto. El resto del tiempo tus carteras están publicadas." : "Entra a la subasta mientras está en vivo (una hora, más el tiempo adicional por ofertas de último minuto). Tus favoritas aparecen primero."}</p>
      ${renderFilterBar(pool, false)}
      ${!pool.length ? emptyState("Aún no hay subastas", seller ? "Publica una cartera para abrir tu primera subasta." : NO_LOTS_BUYER, seller ? publishAction() : "") : ""}
      ${pool.length && !live.length ? `<div class="page-placeholder"><strong>No hay subastas en vivo en este momento</strong>
        <span>${nextUp ? `La próxima sale en vivo el ${fmtStart(nextUp.id)} (${refOf(nextUp.id)}).` : "Cuando B²GC programe una subasta aparecerá aquí."}</span></div>` : ""}
      ${live.length ? `<div class="auction-grid">${live.map(l => auctionCard(l, seller)).join("")}</div>` : ""}
      ${closedMine.length ? `<div class="auction-group-head"><h3>Cerradas y adjudicadas</h3><span>${closedMine.length} · continúa el cierre</span></div>
        <div class="auction-grid">${closedMine.map(l => auctionCard(l, seller)).join("")}</div>` : ""}
      ${seller ? "" : renderParticipationHistory()}
    </div>`;
}

/* ===== Histórico de participación del comprador ===== */
let participationFilter = "todas";
function setParticipationFilter(f) { participationFilter = f; rerenderCurrent(); }

function participationRows() {
  return [...new Set(myOffers().map(o => o.lotId))].map(lotById).filter(Boolean).map(lot => {
    const bids = bidsFor(lot.id);
    const mine = bids.filter(b => b.own).sort((a, b) => b.at - a.at);
    const st = auctionState(lot.id);
    const op = typeof operationForLot === "function" && operationForLot(lot.id);
    const won = op && op.buyer === appState.company;
    const result = st === "vivo" ? (bids[0]?.own ? "Vas ganando" : "Te superaron") : op ? (won ? "Ganaste" : "No ganaste") : st === "cerrada" ? "Cerrada" : "Publicada";
    return { lot, st, last: mine[0], best: mine.reduce((m, b) => Math.max(m, b.percent), 0), result, won, op };
  });
}

function renderParticipationHistory() {
  const rows = participationRows();
  const filtered = rows.filter(r => participationFilter === "todas" || (participationFilter === "activas" ? r.st === "vivo" : participationFilter === "ganadas" ? r.won : r.st === "cerrada" && !r.won));
  const btn = (k, l) => `<button type="button" class="${participationFilter === k ? "active" : ""}" onclick="setParticipationFilter('${k}')">${l}</button>`;
  return `
    <div class="auction-group-head" style="margin-top:28px"><h3>Tu participación</h3><span>Subastas en las que participas y en las que participaste</span></div>
    ${rows.length ? `<div class="sort-chips">${btn("todas", `Todas (${rows.length})`)}${btn("activas", "En vivo")}${btn("ganadas", "Ganadas")}${btn("perdidas", "No ganadas")}</div>
    <div class="table-wrap page-table"><table>
      <thead><tr><th>Referencia del proceso</th><th>Cartera</th><th>Estado</th><th>Tu última puja</th><th>Tu mejor puja</th><th>Resultado</th><th></th></tr></thead>
      <tbody>${filtered.map(r => `<tr class="clickable" onclick="openDetail('${r.lot.id}')">
        <td><strong>${refOf(r.lot.id)}</strong></td><td>${escapeHtml(r.lot.title)}</td>
        <td><span class="state-chip ${r.st}">${AUCTION_STATE_LABEL[r.st]}</span></td>
        <td>${r.last ? `${r.last.percent}% · ${pctMoney(r.lot, r.last.percent)}` : "—"}</td>
        <td>${r.best ? `${r.best}%` : "—"}</td>
        <td><span class="badge ${r.won || r.result === "Vas ganando" ? "badge-green" : r.result === "Publicada" ? "badge-blue" : "badge-red"}">${r.result}</span></td>
        <td>${r.won ? `<button class="btn btn-gold btn-small" onclick="event.stopPropagation();navigate(null,'cierre');openOperation('${r.op.id}')">Ir al cierre</button>` : ""}</td>
      </tr>`).join("") || `<tr><td colspan="7">Ninguna subasta cumple el filtro.</td></tr>`}</tbody>
    </table></div>` : `<div class="page-placeholder"><strong>Aún no participas en subastas</strong><span>Cuando ofertes, aquí verás tu última puja y si ganaste.</span></div>`}`;
}

/* ===== Línea del proceso del comprador (reemplaza "Valor de oportunidades") ===== */
function buyerProcesses() {
  const map = {};
  if (appState.realMode || appState.company === demoAccounts.comprador.company) Object.entries(processDemo).forEach(([id, v]) => { map[id] = { ...v }; });
  (appState.favorites || []).forEach(id => { map[id] = { ...map[id], phase: Math.max(map[id]?.phase || 0, 1) }; });
  // Fases estándar: 1 Presentación · 2 Análisis · 3 Registro de subasta · 4 Subasta · 5 Adjudicación y cierre
  Object.entries(appState.participation || {}).forEach(([lotId, byCompany]) => {
    const st = byCompany[appState.company];
    if (!st || !lotById(lotId)) return;
    const phase = st === "aprobada" ? 3 : 2;
    map[lotId] = { ...map[lotId], phase: Math.max(map[lotId]?.phase || 0, phase) };
  });
  myOffers().forEach(o => {
    map[o.lotId] = { ...map[o.lotId], phase: Math.max(map[o.lotId]?.phase || 0, 4) };
  });
  (appState.operations || []).filter(op => op.status !== "Cancelada" && op.buyer === appState.company).forEach(op => {
    const phase = 5;
    map[op.lotId] = { ...map[op.lotId], phase: Math.max(map[op.lotId]?.phase || 0, phase) };
  });
  return Object.entries(map)
    .map(([id, v]) => ({ id, phase: v.phase, title: v.title || lotById(id)?.title || id }))
    .sort((a, b) => b.phase - a.phase);
}

function renderBuyerProcess() {
  const rows = buyerProcesses();
  const lead = rows[0];
  const last = PHASES.length - 1;
  return `
    <div class="dashboard-chart-header">
      <div><div class="chart-kicker">TU PROCESO</div><h3>¿En qué fase vas?</h3>${phaseGuide("buyer")}
        <p>${lead ? `Tu proceso más avanzado: <strong>${refOf(lead.id)}</strong> · fase ${lead.phase} de ${PHASES.length} (${PHASES[lead.phase - 1]})` : "Marca una cartera como favorita o presenta una oferta para empezar."}</p></div>
      <div class="chart-period">${rows.length} procesos</div>
    </div>
    <div class="process">
      <div class="process-row process-head"><div></div><div class="process-track labels">${PHASES.map((p, i) => `<label style="left:${i / last * 100}%"><b>${i + 1}</b>${p}</label>`).join("")}</div><div></div></div>
      ${rows.map(r => `
        <div class="process-row clickable" role="button" tabindex="0" title="Abrir ${refOf(r.id)}" onclick="openProcess('${r.id}')">
          <div class="process-info"><strong>${refOf(r.id)}</strong><span>${escapeHtml(r.title)}</span></div>
          <div class="process-track">
            <div class="process-fill" style="width:${(r.phase - 1) / last * 100}%"></div>
            ${PHASES.map((p, i) => `<span class="process-step ${i + 1 < r.phase ? "done" : i + 1 === r.phase ? "current" : ""}" style="left:${i / last * 100}%" title="Fase ${i + 1}: ${p}"></span>`).join("")}
          </div>
          <div class="process-extra"><em>Fase ${r.phase} · ${PHASES[r.phase - 1]}</em>${r.phase === 4 && lotProfiles[r.id] ? `<small>${cdLabel(r.id)} ${cdHtml(r.id)}</small>` : ""}</div>
        </div>`).join("")}
    </div>`;
}

/* Explicación de las fases estándar con su duración, para cada rol */
function phaseGuide(role) {
  return `<details class="how-auction"><summary>¿Cómo funciona el proceso?</summary><ol>${PROCESS_PHASES.map(p => `<li><b>${p.name}</b> <em>(${p.time})</em>. ${p[role]}</li>`).join("")}</ol></details>`;
}

/* ===== Gráficas premium ===== */
const CHART_COLORS = [["#60a5fa", "#2563eb"], ["#fcd34d", "#d89b2b"], ["#6ee7b7", "#12b76a"], ["#5b7bc0", "#102a56"], ["#c4b5fd", "#7c3aed"]];

/* Dona en 3D: anillo inclinado con volumen (capas apiladas) y sombra */
function svgDonut(data, centerValue, centerLabel, idp = "d") {
  const total = data.reduce((s, d) => s + d[1], 0);
  const r = 72, C = 2 * Math.PI * r, gap = 3, DEPTH = 14, CY = 64;
  const ring = (cls, colorOf) => {
    let acc = 0;
    return data.map(([label, value, key = label], i) => {
      const len = C * value / total;
      const seg = `<circle class="${cls}" ${cls === "donut-seg" ? `onclick="filterByType('${escapeHtml(key)}')" role="button" aria-label="Ver ${escapeHtml(label)}"` : ""} cx="100" cy="100" r="${r}" stroke="${colorOf(i)}" stroke-dasharray="${Math.max(0, len - gap).toFixed(2)} ${C.toFixed(2)}" stroke-dashoffset="${(-acc).toFixed(2)}" style="animation-delay:${i * .12}s">${cls === "donut-seg" ? `<title>${label}: ${value}%</title>` : ""}</circle>`;
      acc += len;
      return seg;
    }).join("");
  };
  const plane = d => `translate(0 ${d}) translate(100 ${CY}) scale(1 .62) translate(-100 -100)`;
  const depth = ring("donut-depth", i => CHART_COLORS[i % 5][1]);
  const layers = Array.from({ length: DEPTH }, (_, k) => DEPTH - k)
    .map(d => `<g transform="${plane(d)}"><g transform="rotate(-90 100 100)">${depth}</g></g>`).join("");
  return `
    <div class="donut-premium donut-3d">
      <svg viewBox="0 0 200 150" role="img" aria-label="${escapeHtml(centerValue + " " + centerLabel)}">
        <defs>
          ${data.map((_, i) => `<linearGradient id="${idp}${i}" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${CHART_COLORS[i % 5][0]}"/><stop offset="100%" stop-color="${CHART_COLORS[i % 5][1]}"/></linearGradient>`).join("")}
          <radialGradient id="${idp}sh"><stop offset="0%" stop-color="#102a56" stop-opacity=".28"/><stop offset="100%" stop-color="#102a56" stop-opacity="0"/></radialGradient>
        </defs>
        <ellipse cx="100" cy="${CY + DEPTH + 8}" rx="92" ry="54" fill="url(#${idp}sh)"></ellipse>
        <g class="donut-depth-layers">${layers}</g>
        <g transform="${plane(0)}">
          <circle class="donut-track" cx="100" cy="100" r="${r}"></circle>
          <g transform="rotate(-90 100 100)">${ring("donut-seg", i => `url(#${idp}${i})`)}</g>
          <circle class="donut-shine" cx="100" cy="100" r="${r}"></circle>
        </g>
      </svg>
      <div class="donut-premium-center"><strong>${centerValue}</strong><span>${centerLabel}</span></div>
    </div>
    <div class="legend-premium">${data.map(([label, value, key = label], i) => `
      <div class="clickable" role="button" tabindex="0" title="Ver carteras de tipo ${escapeHtml(key)}" onclick="filterByType('${escapeHtml(key)}')"><i style="background:linear-gradient(135deg,${CHART_COLORS[i % 5][0]},${CHART_COLORS[i % 5][1]})"></i><span>${label}</span>
        <div class="legend-bar"><b style="width:${value / Math.max(...data.map(d => d[1])) * 100}%;background:linear-gradient(90deg,${CHART_COLORS[i % 5][0]},${CHART_COLORS[i % 5][1]})"></b></div><strong>${value}%</strong></div>`).join("")}
    </div>`;
}

function renderReserveChart(pool) {
  const lo = 60, hi = 100;
  const x = v => Math.min(100, Math.max(0, (v - lo) / (hi - lo) * 100));
  return `
    <div class="reserve-chart">
      ${pool.map(lot => {
        const top = topBid(lot.id);
        const reserve = reserveOf(lot.id);
        const ok = top && top.percent >= reserve;
        return `
          <div class="reserve-row clickable" role="button" tabindex="0" title="Abrir ${refOf(lot.id)}" onclick="openDetail('${lot.id}')">
            <div class="reserve-label"><strong>${refOf(lot.id)}</strong><span>${lot.type} · ${bidsFor(lot.id).length} ofertas</span></div>
            <div class="reserve-track">
              ${top ? `<div class="reserve-bar ${ok ? "ok" : "low"}" style="width:${x(top.percent)}%"><b>${top.percent}%</b></div>` : ""}
              <i class="reserve-mark" style="left:${x(reserve)}%"><span>Tarifa ${reserve}%</span></i>
            </div>
            <div class="reserve-meta">${top ? reserveBadge(top.percent, reserve) : "Sin ofertas"}</div>
          </div>`;
      }).join("")}
      <div class="reserve-row reserve-axis"><div></div><div class="reserve-ticks">${[60, 70, 80, 90, 100].map(v => `<span style="left:${x(v)}%">${v}%</span>`).join("")}</div><div></div></div>
    </div>`;
}
