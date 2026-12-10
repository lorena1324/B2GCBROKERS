/* =========================================================
   B²GC BROKERS — APP.JS COMPLETO
   Dashboard + Simulador + Gráficas
   ========================================================= */

/* ===== Variables globales ===== */
let currentAuthMode = "login";
let currentRole = "vendedor";
let currentDetail = null;
let toastTimer = null;
let countdownTimer = null;
let currentPage = "dashboard";

/* ===== Estado ===== */
const DEMO_STORAGE_KEY = "b2gc_demo_state_v2";

const demoAccounts = {
  vendedor: { email: "vendedor@demo.b2gc.co", password: "Demo123!", company: "Banco Demo S.A.", avatar: "VD" },
  comprador: { email: "comprador@demo.b2gc.co", password: "Demo123!", company: "Casa de Cobranza Demo S.A.S.", avatar: "CD" }
};

const appState = {
  loggedIn: false,
  demoMode: true,
  company: "Banco Demo S.A.",
  avatar: "VD",
  userEmail: demoAccounts.vendedor.email,
  vendedor: { stats: { cartera: "$18.420 M", operaciones: "126", compradores: "47", cierre: "82%" } },
  comprador: { stats: { oportunidades: "32", ofertas: "14", adjudicadas: "8", cierre: "76%" } },
  offers: [],
  uploadedDocuments: [],
  decisions: {},  // { idOferta: "Aceptada" | "Rechazada" } — decisión del vendedor
  views: {},      // { idCartera: { count, viewers: [empresas] } } — entradas registradas en este navegador (demo)
  favorites: [],  // lotes que el comprador marcó como favoritos
  operations: []  // operaciones en cierre (ver cierre.js)
};

const originatorLots = [
  { id: "LOTE-TEST-001", title: "Cartera de consumo — Demo", vendedor: "Banco Demo S.A.", type: "Consumo", amount: "$4.850 M", discount: "18%", debtors: "2.840", status: "Subasta activa", statusClass: "badge-green", modality: "Subasta privada", deadline: "18 Sep 2026", score: "A+" },
  { id: "LOTE-TEST-002", title: "Cartera libranza — Demo", vendedor: "Banco Demo S.A.", type: "Libranza", amount: "$3.240 M", discount: "15%", debtors: "1.460", status: "En negociación", statusClass: "badge-blue", modality: "Compra directa", deadline: "22 Sep 2026", score: "A" },
  { id: "LOTE-TEST-003", title: "Cartera comercial — Demo", vendedor: "Banco Demo S.A.", type: "Comercial", amount: "$6.780 M", discount: "22%", debtors: "860", status: "Data room abierto", statusClass: "badge-blue", modality: "Híbrida", deadline: "25 Sep 2026", score: "B+" },
  { id: "LOTE-TEST-006-A", parentId: "LOTE-TEST-006", tramo: "A", tramoCount: 2, tramoLabel: "Mora de 0 a 180 días", title: "Cartera de vehículo — Demo · Tramo A", vendedor: "Banco Demo S.A.", type: "Vehículo", amount: "$1.600 M", discount: "20%", debtors: "210", status: "Subasta activa", statusClass: "badge-green", modality: "Subasta privada", deadline: "—", score: "A" },
  { id: "LOTE-TEST-006-B", parentId: "LOTE-TEST-006", tramo: "B", tramoCount: 2, tramoLabel: "Mora de más de 180 días", title: "Cartera de vehículo — Demo · Tramo B", vendedor: "Banco Demo S.A.", type: "Vehículo", amount: "$1.150 M", discount: "35%", debtors: "185", status: "Por abrir", statusClass: "badge-blue", modality: "Subasta privada", deadline: "—", score: "B" }
];

const lots = [
  { id: "LOTE-TEST-001", title: "Cartera de consumo — Demo", vendedor: "Banco Demo S.A.", type: "Consumo", amount: "$4.850 M", discount: "18%", debtors: "2.840", status: "Subasta activa", statusClass: "badge-green", modality: "Subasta privada", deadline: "18 Sep 2026", score: "A+" },
  { id: "LOTE-TEST-002", title: "Cartera libranza — Demo", vendedor: "Banco Demo S.A.", type: "Libranza", amount: "$3.240 M", discount: "15%", debtors: "1.460", status: "En negociación", statusClass: "badge-blue", modality: "Compra directa", deadline: "22 Sep 2026", score: "A" },
  { id: "LOTE-TEST-003", title: "Cartera comercial — Demo", vendedor: "Banco Demo S.A.", type: "Comercial", amount: "$6.780 M", discount: "22%", debtors: "860", status: "Precalificación", statusClass: "badge-gold", modality: "Híbrida", deadline: "25 Sep 2026", score: "B+" },
  { id: "LOTE-TEST-004", title: "Cartera hipotecaria — Demo", vendedor: "Cooperativa Demo Andina", type: "Hipotecaria", amount: "$8.920 M", discount: "12%", debtors: "420", status: "Data room abierto", statusClass: "badge-blue", modality: "Subasta privada", deadline: "30 Sep 2026", score: "A+" },
  { id: "LOTE-TEST-005", title: "Cartera pyme — Demo", vendedor: "Fintech Demo Pacífico", type: "PYME", amount: "$2.160 M", discount: "20%", debtors: "315", status: "Nueva", statusClass: "badge-green", modality: "Compra directa", deadline: "02 Oct 2026", score: "A" },
  { id: "LOTE-TEST-006-A", parentId: "LOTE-TEST-006", tramo: "A", tramoCount: 2, tramoLabel: "Mora de 0 a 180 días", title: "Cartera de vehículo — Demo · Tramo A", vendedor: "Banco Demo S.A.", type: "Vehículo", amount: "$1.600 M", discount: "20%", debtors: "210", status: "Subasta activa", statusClass: "badge-green", modality: "Subasta privada", deadline: "—", score: "A" },
  { id: "LOTE-TEST-006-B", parentId: "LOTE-TEST-006", tramo: "B", tramoCount: 2, tramoLabel: "Mora de más de 180 días", title: "Cartera de vehículo — Demo · Tramo B", vendedor: "Banco Demo S.A.", type: "Vehículo", amount: "$1.150 M", discount: "35%", debtors: "185", status: "Por abrir", statusClass: "badge-blue", modality: "Subasta privada", deadline: "—", score: "B" }
];

const buyerOpportunities = lots.map(lot => ({ ...lot }));

/* Carteras que la casa de cobranza demo ya compró antes (histórico) */
const buyerAcquisitionsDemo = [
  { lotId: "LOTE-HIST-011", title: "Cartera de libranza", vendedor: "Fintech Demo Pacífico", type: "Libranza", nominal: 2100, percent: 85, date: "28/7/2026", status: "Cerrada" },
  { lotId: "LOTE-HIST-018", title: "Cartera de consumo", vendedor: "Cooperativa Demo Andina", type: "Consumo", nominal: 4850, percent: 82, date: "12/9/2026", status: "Cerrada" }
];

/* ===== Referencia del proceso =====
   Iniciales de la entidad que vende + consecutivo de sus procesos.
   Ej.: Banco Santander → BS004. En el modo real la asigna el servidor. */
const REF_SKIP = /^(de|del|la|las|los|el|y|s\.?a\.?s?\.?|ltda\.?|e\.?u\.?)$/i;
const lotRefs = {};
const refOf = id => lotRefs[id] || id;

function refPrefix(name) {
  return String(name || "").split(/\s+/)
    .filter(w => w && !REF_SKIP.test(w) && /^[\p{L}\d]/u.test(w))
    .map(w => w[0].toUpperCase()).join("").slice(0, 4) || "EN";
}

/* Ventas anteriores de la entidad vendedora demo (antecedentes) */
const sellerSalesDemo = [
  { lotId: "LOTE-VTA-001", title: "Cartera de consumo 2024", vendedor: "Banco Demo S.A.", type: "Consumo", nominal: 3600, percent: 17.5, buyer: "Recaudos Demo Capital", date: "14/3/2026" },
  { lotId: "LOTE-VTA-002", title: "Cartera de tarjeta de crédito", vendedor: "Banco Demo S.A.", type: "Tarjeta de crédito", nominal: 2250, percent: 12.8, buyer: "Cobranzas Demo Andina", date: "30/6/2026" }
];

(function assignDemoRefs() {
  const seq = {};
  // Los históricos van primero porque esas ventas y compras son anteriores
  [...sellerSalesDemo.map(h => ({ id: h.lotId, vendedor: h.vendedor })), ...buyerAcquisitionsDemo.map(h => ({ id: h.lotId, vendedor: h.vendedor })), ...lots].forEach(item => {
    if (lotRefs[item.id]) return;
    const p = refPrefix(item.vendedor);
    if (item.parentId) {
      if (!lotRefs[item.parentId]) { seq[p] = (seq[p] || 0) + 1; lotRefs[item.parentId] = p + String(seq[p]).padStart(3, "0"); }
      lotRefs[item.id] = `${lotRefs[item.parentId]}-${item.tramo}`;
      return;
    }
    seq[p] = (seq[p] || 0) + 1;
    lotRefs[item.id] = p + String(seq[p]).padStart(3, "0");
  });
})();

/* ===== TRM y perfil ampliado de cada lote (DEMO: reemplazar por API/BD) ===== */
const TRM_DEMO = 3950; // COP por USD; conectar a la TRM oficial cuando haya backend
const DAY = 864e5;

/* Ventanas de subasta del demo: cada subasta en vivo dura 1 hora. Antes de su hora la cartera
   está "Publicada" (presentación y análisis); después queda "Cerrada" y se adjudica sola. */
const MIN = 6e4;
const lotProfiles = {
  "LOTE-TEST-001": { views: 412, viewers: 38, obligations: 6120, likes: 128, favs: 41, comments: 17, offers: 5, bestPercent: 82, startsAt: Date.now() - 15 * MIN, endsAt: Date.now() + 45 * MIN },
  "LOTE-TEST-002": { views: 236, viewers: 24, obligations: 3010, likes: 76, favs: 22, comments: 9, offers: 0, bestPercent: 0, startsAt: Date.now() + 2 * DAY, endsAt: Date.now() + 2 * DAY + 60 * MIN },
  "LOTE-TEST-003": { views: 168, viewers: 17, obligations: 1930, likes: 54, favs: 15, comments: 6, offers: 0, bestPercent: 0, startsAt: Date.now() + 4 * DAY, endsAt: Date.now() + 4 * DAY + 60 * MIN },
  "LOTE-TEST-004": { views: 96, viewers: 9, obligations: 980, likes: 33, favs: 10, comments: 3, offers: 0, bestPercent: 0, startsAt: Date.now() + 6 * DAY, endsAt: Date.now() + 6 * DAY + 60 * MIN },
  "LOTE-TEST-005": { views: 41, viewers: 6, obligations: 720, likes: 21, favs: 7, comments: 2, offers: 0, bestPercent: 0, startsAt: Date.now() + 8 * DAY, endsAt: Date.now() + 8 * DAY + 60 * MIN },
  "LOTE-TEST-006-A": { views: 133, viewers: 14, obligations: 240, likes: 22, favs: 9, comments: 4, offers: 2, bestPercent: 21, startsAt: Date.now() - 25 * MIN, endsAt: Date.now() + 35 * MIN },
  "LOTE-TEST-006-B": { views: 58, viewers: 8, obligations: 205, likes: 9, favs: 5, comments: 1, offers: 0, bestPercent: 0, startsAt: Date.now() + 35 * MIN, endsAt: Date.now() + 95 * MIN }
};
const profileOf = lot => lotProfiles[lot.id] || lotProfiles["LOTE-TEST-001"] || {};

// Composición de cartera (DEMO, porcentajes). tipos: [nombre, %obligaciones, %valor]
const composition = {
  tipos: [["Consumo", .46, .38], ["Sobregiros", .18, .09], ["Vivienda", .06, .31], ["Tarjeta de crédito", .20, .14], ["Libre inversión", .10, .08]],
  mora: [["Al día (0 días)", .12], ["1 a 90 días", .18], ["91 a 180 días", .2], ["181 a 360 días", .22], ["361 a 720 días", .16], ["Más de 720 días (castigo)", .12]],
  ciudades: [["Bogotá", .34], ["Medellín", .18], ["Cali", .14], ["Barranquilla", .10], ["Otras", .24]],
  rangos: [["< $1 M", .41], ["$1–5 M", .37], ["$5–20 M", .16], ["> $20 M", .06]],
  obligPorCliente: [["1 obligación", .58], ["2 obligaciones", .24], ["3 obligaciones", .12], ["4 o más", .06]],
  tipoCliente: [["Persona natural", .87], ["Persona jurídica", .13]],
  soportes: [["Soportes físicos", 78], ["Soportes digitales", 91], ["Deudores localizados", 64], ["Con celular", 72], ["Con correo", 55], ["Con dirección", 83], ["Obligaciones judicializadas", 18]]
};

const testDocuments = [
  { id: "DOC-TEST-001", name: "Resumen ejecutivo", type: "PDF", size: "320 KB", category: "Comercial", lotId: "LOTE-TEST-001", status: "Disponible", content: "RESUMEN EJECUTIVO — BD001\n\nDocumento ficticio para pruebas de B²GC Brokers.\n\nValor nominal: $4.850 M\nTipo: Consumo\nModalidad: Subasta privada\nCalificación: A+\n\nEste documento no contiene información real y solo debe utilizarse para pruebas." },
  { id: "DOC-TEST-002", name: "Base anonimizada", type: "XLSX", size: "1,2 MB", category: "Datos", lotId: "LOTE-TEST-001", status: "Disponible", content: "BASE ANONIMIZADA — BD001\n\nArchivo de prueba. Registros ficticios: 2.840 deudores anonimizados.\nNo contiene PII real." },
  { id: "DOC-TEST-003", name: "Información de saldos", type: "PDF", size: "540 KB", category: "Financiero", lotId: "LOTE-TEST-002", status: "Disponible", content: "INFORMACIÓN DE SALDOS — BD002\n\nSaldo nominal de prueba: $3.240 M\nDeudores de prueba: 1.460\nTipo: Libranza\n\nInformación ficticia para validar el flujo documental." },
  { id: "DOC-TEST-004", name: "Metodología de valoración", type: "DOCX", size: "210 KB", category: "Valoración", lotId: "LOTE-TEST-003", status: "Disponible", content: "METODOLOGÍA DE VALORACIÓN — DEMO\n\nModelo ilustrativo para pruebas. La valoración utiliza escenarios y porcentajes configurables dentro del simulador." },
  { id: "DOC-TEST-005", name: "Documentación jurídica", type: "PDF", size: "760 KB", category: "Legal", lotId: "LOTE-TEST-004", status: "Disponible", content: "DOCUMENTACIÓN JURÍDICA — DEMO\n\nChecklist jurídico ficticio: contrato, certificaciones y anexos.\nEstado de prueba: documentación disponible para revisión." },
  { id: "DOC-TEST-006", name: "Certificación de cartera", type: "PDF", size: "430 KB", category: "Legal", lotId: "LOTE-TEST-005", status: "Disponible", content: "CERTIFICACIÓN DE CARTERA — FDP002\n\nDocumento ficticio para validar consulta, descarga y trazabilidad." }
];

/* ===== Persistencia demo ===== */
function loadDemoState() {
  try {
    const saved = JSON.parse(localStorage.getItem(DEMO_STORAGE_KEY) || "null");
    appState.wiped = !!saved?.wiped;     // true: el usuario pulsó "Eliminar todo"
    appState.wipedAt = saved?.wipedAt || 0;
    if (saved && Array.isArray(saved.offers)) appState.offers = saved.offers;
    if (saved && Array.isArray(saved.uploadedDocuments)) appState.uploadedDocuments = saved.uploadedDocuments;
    if (saved && Array.isArray(saved.demoPortfolios)) appState.demoPortfolios = saved.demoPortfolios;
    if (saved && saved.decisions && typeof saved.decisions === "object") appState.decisions = saved.decisions;
    if (saved && Array.isArray(saved.favorites)) appState.favorites = saved.favorites;
    if (saved && saved.views && typeof saved.views === "object") appState.views = saved.views;
    if (saved && Array.isArray(saved.operations)) appState.operations = saved.operations;
    appState.auctionEnds = saved?.auctionEnds || {};       // cierres extendidos por ofertas de último minuto
    appState.participation = saved?.participation || {};   // casas de cobranza aprobadas por el vendedor para ofertar
    appState.autoClosed = saved?.autoClosed || {};         // subastas que la plataforma ya cerró y adjudicó sola
    appState.portfolioAudit = saved?.portfolioAudit || []; // rastro de cambios y eliminaciones de carteras
    appState.participationDocs = saved?.participationDocs || {}; // NDA, LOI y póliza de cada solicitud
  } catch (error) {
    console.warn("No fue posible cargar el estado demo.", error);
    appState.offers = [];
  }
}

function saveDemoState() {
  if (appState.qaRunning) return; // las pruebas automáticas no dejan rastro
  if (appState.realMode) { // en modo real los datos viven en Supabase; aquí solo las favoritas
    try { localStorage.setItem(`b2gc_real_favs_${real.user?.id}`, JSON.stringify(appState.favorites || [])); } catch { }
    return;
  }
  localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify({ wiped: !!appState.wiped, wipedAt: appState.wipedAt || 0, offers: appState.offers, uploadedDocuments: appState.uploadedDocuments, decisions: appState.decisions, favorites: appState.favorites, views: appState.views, operations: appState.operations, demoPortfolios: appState.demoPortfolios || [], auctionEnds: appState.auctionEnds || {}, participation: appState.participation || {}, autoClosed: appState.autoClosed || {}, portfolioAudit: appState.portfolioAudit || [], participationDocs: appState.participationDocs || {} }));
}

/* ===== Eliminar todo / Restablecer datos (solo cuentas demo) =====
   Eliminar todo: deja la plataforma vacía para probar desde cero.
   Restablecer datos: vuelve a las carteras y ofertas de ejemplo.
   Ambos recargan la página y conservan el rol con el que se estaba probando. */
const DEMO_RESUME_KEY = "b2gc_demo_resume";

function reloadKeepingSession(toast = "") {
  try {
    if (appState.loggedIn && appState.session?.demo) {
      sessionStorage.setItem(DEMO_RESUME_KEY, JSON.stringify({ role: currentRole, page: currentPage, toast }));
    }
  } catch { }
  location.reload();
}

function clearDemoStorage() {
  [DEMO_STORAGE_KEY, COMPANIES_KEY, "b2gc_notif", "b2gc_notifications_v1", "b2gc_profiles_v1"].forEach(key => localStorage.removeItem(key));
  try { indexedDB.deleteDatabase(FILES_DB); } catch { }
}

function wipeDemoData() {
  if (!confirm("¿Eliminar todo?\n\nSe borran las carteras, ofertas, operaciones, documentos y solicitudes de este navegador, para vendedor y comprador. Podrás recuperar los datos de ejemplo con “Restablecer datos”.")) return;
  clearDemoStorage();
  localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify({ wiped: true, wipedAt: Date.now() }));
  currentPage = "dashboard";
  reloadKeepingSession("Todo eliminado. La plataforma quedó vacía para probar desde cero.");
}

function resetDemoData() {
  if (!confirm("¿Restablecer los datos de ejemplo?\n\nSe pierde lo que hayas creado en las pruebas y vuelven las carteras y ofertas iniciales.")) return;
  clearDemoStorage();
  currentPage = "dashboard";
  reloadKeepingSession("Datos de ejemplo restablecidos.");
}

/* Vacía los datos de ejemplo cargados en memoria */
function applyDemoWipe() {
  if (!appState.wiped) return;
  [lots, originatorLots, buyerOpportunities, buyerAcquisitionsDemo, sellerSalesDemo, testDocuments, demoBids, AUCTION_HISTORY]
    .forEach(list => { list.length = 0; });
  [lotProfiles, lotReserve, lotRefs, processDemo]
    .forEach(map => Object.keys(map).forEach(key => delete map[key]));
}

/* Vuelve a entrar con el rol que estaba activo antes de recargar */
function resumeDemoSession() {
  let resume = null;
  try {
    resume = JSON.parse(sessionStorage.getItem(DEMO_RESUME_KEY) || "null");
    sessionStorage.removeItem(DEMO_RESUME_KEY);
  } catch { return; }
  const account = resume && demoAccounts[resume.role];
  if (!account) return;
  appState.loggedIn = true;
  appState.demoMode = true;
  appState.userEmail = account.email;
  appState.session = { role: resume.role, company: account.company, avatar: account.avatar, demo: true, email: account.email };
  $("#public-site")?.classList.add("hidden");
  $("#app-shell")?.classList.remove("hidden");
  const toggle = $(".role-toggle");
  if (toggle) toggle.style.display = "";
  setRole(resume.role);
  if (resume.page && resume.page !== "dashboard") {
    navigate(null, resume.page);
    $$("#sidebar-nav a").forEach(link => link.classList.toggle("active", link.getAttribute("onclick")?.includes(`'${resume.page}'`)));
  }
  if (resume.toast) showToast(resume.toast);
}


/* Mensaje para las secciones que todavía no tienen datos */
function emptyState(title, text, action = "") {
  return `<div class="page-placeholder"><strong>${title}</strong><span>${text}</span>${action}</div>`;
}
const publishAction = () => `<button class="btn btn-navy btn-small" style="margin-top:12px" onclick="navigate(null,'publicar')">＋ Publicar cartera</button>`;
const NO_LOTS_BUYER = "Entra como entidad vendedora, publica una cartera y aparecerá aquí.";

loadDemoState();

/* ===== Selectores y utilidades ===== */
const $ = selector => document.querySelector(selector);
const $$ = selector => document.querySelectorAll(selector);

const fmtN = n => Math.round(n).toLocaleString("es-CO");
const fmtM = n => "$" + n.toLocaleString("es-CO", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + " M";

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>'"]/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" }[char]));
}

function parseLotAmount(lot) {
  return Number(String(lot.amount).replace("$", "").replace(/\./g, "").replace(",", ".").replace(" M", ""));
}

/* ===== Cuenta regresiva ===== */
function fmtCountdown(ms) {
  if (ms <= 0) return "Finalizado";
  const d = Math.floor(ms / DAY), h = Math.floor(ms % DAY / 36e5), m = Math.floor(ms % 36e5 / 6e4), s = Math.floor(ms % 6e4 / 1e3);
  const p = n => String(n).padStart(2, "0");
  return `${d}d ${p(h)}h ${p(m)}m ${p(s)}s`;
}

function tickCountdowns() {
  const els = $$("[data-cd]");
  if (!els.length) { clearInterval(countdownTimer); countdownTimer = null; return; }
  els.forEach(el => {
    const [id, kind] = el.dataset.cd.split("|");
    const p = lotProfiles[id];
    if (!p) return;
    const now = Date.now();
    if (kind === "elapsed") { el.textContent = now < p.startsAt ? "aún no inicia" : fmtCountdown(now - p.startsAt); return; }
    if (kind === "since") { el.textContent = fmtCountdown(now - Number(el.dataset.since || now)); return; }
    let ms = (kind === "inicio" ? p.startsAt : p.endsAt) - now;
    if (kind === "inicio" && ms <= 0) { // ya empezó: se muestra de una vez el tiempo para el cierre
      el.dataset.cd = `${id}|cierre`;
      ms = p.endsAt - now;
      if (el.id === "cd-main") { const label = $("#cd-label"); if (label) label.textContent = "Tiempo para el cierre de la subasta"; }
    }
    el.textContent = fmtCountdown(ms);
    el.classList.toggle("cd-urgent", ms > 0 && ms < DAY);
  });
}

function startCountdowns() {
  clearInterval(countdownTimer);
  tickCountdowns();
  countdownTimer = setInterval(tickCountdowns, 1000);
}

function toggleCountdown() {
  const el = $("#cd-main"), label = $("#cd-label");
  if (!el || !label) return;
  const [id, kind] = el.dataset.cd.split("|");
  const next = kind === "inicio" ? "cierre" : "inicio";
  el.dataset.cd = `${id}|${next}`;
  if (next === "inicio" && (lotProfiles[id]?.startsAt || 0) <= Date.now()) { // ya empezó: solo aplica el cierre
    el.dataset.cd = `${id}|cierre`;
    label.textContent = "Tiempo para el cierre de la subasta";
    showToast("Esta subasta ya inició; se muestra el tiempo para el cierre.");
    tickCountdowns();
    return;
  }
  label.textContent = next === "inicio" ? "Tiempo para el inicio de la subasta" : "Tiempo para el cierre de la subasta";
  tickCountdowns();
}

/* ===== Preferencias de aviso (SMS / WhatsApp / Mail) — solo guarda la preferencia ===== */
function getNotif() {
  try { return JSON.parse(localStorage.getItem("b2gc_notif") || "null") || { sms: true, wa: true, mail: true }; }
  catch { return { sms: true, wa: true, mail: true }; }
}

function setNotif(key, value) {
  const n = getNotif();
  n[key] = value;
  try { localStorage.setItem("b2gc_notif", JSON.stringify(n)); } catch { }
  showToast("Preferencia de aviso guardada.");
}

/* =========================================================
   AUTENTICACIÓN
   ========================================================= */
function openAuth(mode = "login") {
  if (mode === "register" && typeof openRegister === "function") { closeAuth(); openRegister(); return; }
  currentAuthMode = mode;
  const overlay = $("#auth-overlay");
  const title = $("#auth-title");
  const subtitle = $("#auth-sub");
  const switchText = $("#auth-switch");
  const rolePick = $("#role-pick");
  if (!overlay) return;
  overlay.classList.remove("hidden");

  if (mode === "register") {
    if (title) title.textContent = "Crear cuenta";
    if (subtitle) subtitle.textContent = "Registra tu empresa y comienza a operar en B²GC Brokers.";
    if (switchText) switchText.innerHTML = '¿Ya tienes una cuenta? <button class="btn-text" onclick="openAuth(\'login\')">Inicia sesión</button>';
  } else {
    if (title) title.textContent = "Iniciar sesión";
    if (subtitle) subtitle.textContent = "Accede a tu cuenta de B²GC Brokers.";
    if (switchText) switchText.innerHTML = '¿Aún no tienes cuenta? <button class="btn-text" onclick="openAuth(\'register\')">Regístrate</button>';
  }
  if (rolePick) rolePick.classList.remove("hidden");
  setTimeout(() => { const email = $("#auth-email"); if (email) email.focus(); }, 150);
}

/* El entorno de pruebas (datos ficticios en este navegador) queda aparte: se abre con ?pruebas */
const MODO_PRUEBAS = (() => {
  try {
    if (new URLSearchParams(location.search).has("pruebas")) sessionStorage.setItem("b2gc_pruebas", "1");
    return sessionStorage.getItem("b2gc_pruebas") === "1";
  } catch { return false; }
})();
document.documentElement.classList.toggle("modo-pruebas", MODO_PRUEBAS);

function fillDemo(role) {
  const account = demoAccounts[role];
  const email = $("#auth-email"), password = $("#auth-password");
  if (email) email.value = account.email;
  if (password) password.value = account.password;
  pickRole($(`.role-opt[data-role="${role}"]`), role);
  showToast("Cuenta demo cargada. Pulsa “Entrar a la plataforma”.");
}

function scrollToId(id) {
  document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
}

/* Cartera del sitio público: abre el demo de casa de cobranza filtrado por ese tipo */
function openPublicPortfolio(type) {
  openAuth("login");
  if (MODO_PRUEBAS) fillDemo("comprador");
  typeFilter = type;
  showToast(`Entra al demo para ver la cartera de ${type.toLowerCase()}, o inicia sesión con tu cuenta.`);
}

const MODALITIES = {
  subasta: {
    title: "Subasta privada", icon: "↗",
    lead: "La entidad vendedora fija una fecha de cierre y una tarifa mínima; las casas de cobranza compiten mejorando su oferta.",
    steps: ["La entidad vendedora publica la cartera anonimizada, la tarifa mínima y la ventana de la subasta.", "Las casas de cobranza aprobadas revisan el data room y ofertan; ven su posición pero no las ofertas ajenas.", "Si alguien oferta por debajo de la última, se le avisa y la entidad vendedora decide.", "Al cierre, la entidad vendedora adjudica y B²GC Brokers acompaña firmas, pago, entrega y paz y salvo."]
  },
  directa: {
    title: "Compra directa", icon: "◇",
    lead: "Negociación uno a uno entre la entidad vendedora y una casa de cobranza, sin ventana competitiva.",
    steps: ["La casa de cobranza presenta una oferta sobre la cartera.", "La entidad vendedora la acepta, la rechaza o espera una mejor.", "Al aceptar, se abre el cierre documental con B²GC Brokers como intermediario."]
  },
  hibrida: {
    title: "Híbrida", icon: "◎",
    lead: "Negociación previa y luego una subasta limitada a las casas de cobranza que la entidad vendedora preselecciona.",
    steps: ["La entidad vendedora conversa con varias casas de cobranza y elige a las finalistas.", "Las finalistas compiten en una subasta corta con fecha límite.", "La mejor oferta se adjudica y se cierra con B²GC Brokers."]
  }
};

function openModality(key) {
  const m = MODALITIES[key];
  if (!m) return;
  $("#modality-overlay")?.remove();
  const el = document.createElement("div");
  el.id = "modality-overlay";
  el.className = "offer-overlay";
  el.innerHTML = `
    <div class="offer-modal">
      <button class="detail-close" type="button" onclick="$('#modality-overlay').remove()">×</button>
      <div class="section-kicker">MODALIDAD DE NEGOCIACIÓN</div>
      <h2>${m.icon} ${m.title}</h2>
      <p>${m.lead}</p>
      <ol class="modality-steps">${m.steps.map(s => `<li>${s}</li>`).join("")}</ol>
      <div class="offer-actions">
        ${MODO_PRUEBAS ? `<button class="btn btn-ghost" onclick="$('#modality-overlay').remove();openAuth('login');fillDemo('comprador')">Probar el demo</button>` : ""}
        <button class="btn btn-navy" onclick="$('#modality-overlay').remove();openRegister()">Registrar mi empresa</button>
      </div>
    </div>`;
  el.addEventListener("click", e => { if (e.target === el) el.remove(); });
  document.body.appendChild(el);
}

function closeAuth() {
  const overlay = $("#auth-overlay");
  if (overlay) overlay.classList.add("hidden");
  $("#auth-error")?.classList.add("hidden");
}

/* El error se muestra dentro del formulario (el aviso flotante queda borroso detrás del fondo) */
function authError(message) {
  const box = $("#auth-error");
  if (box) { box.classList.remove("hidden"); box.innerHTML = `<strong>${escapeHtml(message)}</strong>`; }
  showToast(message);
}

function pickRole(element, role) {
  currentRole = role;
  $$(".role-opt").forEach(item => item.classList.remove("active"));
  if (element) element.classList.add("active");
}

async function enterApp() {
  const email = $("#auth-email");
  const password = $("#auth-password");
  const emailValue = email ? email.value.trim().toLowerCase() : "";
  const passwordValue = password ? password.value : "";

  if (!emailValue) { authError("Ingresa tu correo corporativo."); email?.focus(); return; }
  if (!passwordValue) { authError("Ingresa tu contraseña."); password?.focus(); return; }

  // Las cuentas demo funcionan solo en el entorno de pruebas; las demás son cuentas reales en Supabase
  if (!isDemoEmail(emailValue)) { realSignIn(emailValue, passwordValue); return; }
  if (!MODO_PRUEBAS) {
    authError("Esa es una cuenta del entorno de pruebas. Ábrelo desde el enlace “Entorno de pruebas” al pie de la página.");
    return;
  }

  const picked = currentRole; // rol que eligió en el formulario
  const res = await authenticate(emailValue, passwordValue); // definido en admin.js
  if (res.error) { authError(res.error); return; }
  // Una empresa entra solo con el rol con el que se registró
  if (!res.admin && picked && res.role && picked !== res.role) {
    authError(res.role === "vendedor"
      ? "Tu empresa está registrada como entidad vendedora. Para comprar cartera debe registrarse como casa de cobranza."
      : "Tu empresa está registrada como casa de cobranza. Para vender cartera debe registrarse como entidad vendedora.");
    return;
  }
  $("#auth-error")?.classList.add("hidden");

  closeAuth();
  if (res.admin) { openAdminPanel(); return; }

  appState.loggedIn = true;
  appState.demoMode = !!res.demo;
  appState.userEmail = emailValue;
  appState.session = res;
  appState.company = res.company;
  appState.avatar = res.avatar;
  currentRole = res.role;

  $("#public-site")?.classList.add("hidden");
  $("#app-shell")?.classList.remove("hidden");
  const toggle = $(".role-toggle");
  if (toggle) toggle.style.display = res.demo ? "" : "none"; // solo las cuentas demo cambian de rol
  setRole(currentRole);
  if (typeFilter && currentRole === "comprador") navigate(null, "mercado"); // vino desde una cartera del sitio público
  showToast(`Bienvenido, ${res.company}.`);
}

function exitApp() {
  if (appState.realMode) { realSignOut(); return; }
  appState.loggedIn = false;
  appState.session = null;
  $("#admin-shell")?.classList.add("hidden");
  $("#app-shell")?.classList.add("hidden");
  $("#public-site")?.classList.remove("hidden");
  window.scrollTo({ top: 0, behavior: "smooth" });
  showToast("Has salido de la plataforma.");
}

/* =========================================================
   ROL Y SIDEBAR
   ========================================================= */
function setRole(role) {
  currentRole = role;
  const demoActions = $("#demo-actions");
  if (demoActions) demoActions.hidden = !appState.session?.demo; // las cuentas reales nunca ven estos botones
  if (typeof closeOperation === "function") closeOperation();
  const account = (appState.session && !appState.session.demo) ? appState.session : demoAccounts[role];
  if (account) { appState.company = account.company; appState.avatar = account.avatar; }

  const companyName = $("#company-name");
  const avatar = $(".avatar");
  if (companyName) companyName.textContent = appState.company;
  if (avatar) avatar.textContent = appState.avatar;

  $("#rt-vendedor")?.classList.toggle("active", role === "vendedor");
  $("#rt-comprador")?.classList.toggle("active", role === "comprador");

  const h1 = $("#page-h1");
  if (h1) h1.textContent = "Dashboard";
  currentPage = "dashboard";

  scopeDemoData();
  if (typeof runAuctionAutomation === "function") runAuctionAutomation();
  buildSidebar();
  renderDashboard();
  try { history.replaceState({ app: true, page: "dashboard" }, "", location.pathname + location.search); } catch { }
  if (typeof renderBell === "function") renderBell();
}

/* Cada empresa ve solo sus carteras y sus ofertas: una cuenta nueva no hereda
   las carteras de otra (en el demo todo vive en el mismo navegador). */
function scopeDemoData() {
  if (appState.realMode) return;
  const mine = lots.filter(l => l.vendedor === appState.company);
  const keep = new Map(originatorLots.map(l => [l.id, l]));
  originatorLots.length = 0;
  mine.forEach(l => originatorLots.push(keep.get(l.id) || { ...l, _base: null }));
  buyerOpportunities.length = 0;
  // Al mercado solo llegan las carteras que B²GC ya publicó (no las que están en revisión)
  lots.filter(l => l.vendedor !== appState.company && !l.stage).forEach(l => buyerOpportunities.push({ ...l, _base: null }));
  if (typeof syncLotStatuses === "function") syncLotStatuses();
}

/* Vuelve a armar las carteras publicadas en el demo (por ejemplo, cuando B²GC publica una desde otra pestaña) */
function reloadDemoPortfolios() {
  if (appState.realMode) return;
  const ids = new Set(lots.filter(l => l.id.startsWith("LOTE-DEMO-")).map(l => l.id));
  [lots, originatorLots, buyerOpportunities].forEach(list => {
    for (let i = list.length - 1; i >= 0; i--) if (ids.has(list[i].id)) list.splice(i, 1);
  });
  ids.forEach(id => { delete lotProfiles[id]; delete lotReserve[id]; });
  (appState.demoPortfolios || []).forEach(addDemoPortfolio);
  applyAuctionEnds();
  scopeDemoData();
}

/* Cierres extendidos por ofertas de último minuto */
function applyAuctionEnds() {
  Object.entries(appState.auctionEnds || {}).forEach(([id, end]) => { if (lotProfiles[id] && end > lotProfiles[id].endsAt) lotProfiles[id].endsAt = end; });
}

/* Ofertas que hizo la empresa que está usando la plataforma */
const myOffers = () => (appState.offers || []).filter(o => o.buyer === appState.company);

function buildSidebar() {
  const nav = $("#sidebar-nav");
  if (!nav) return;

  const seller = currentRole === "vendedor";
  const closingCount = typeof allOperations === "function"
    ? allOperations().filter(o => o.status === "En cierre" && isMyOp(o) && nextStep(o)?.role === currentRole).length : 0;
  const link = (page, label) => `<a href="#" data-page="${page}" class="${currentPage === page ? "active" : ""}${page === "cierre" && closingCount ? " nav-attention" : ""}" onclick="navigate(event,'${page}')">${label}${page === "cierre" && closingCount ? ` <b class="nav-badge">${closingCount}</b>` : ""}</a>`;
  // Negociaciones y Reportes del vendedor quedan ocultos por ahora; "Documentos" ahora es el Data room
  const pages = seller
    ? [["dashboard", "Dashboard"], ["cartera", "Mis carteras"], ["publicar", "Publicar cartera"], ["subastas", "Carteras en subasta"], ["ofertas", "Ofertas recibidas"],
      ["oportunidades", "Casas de cobranza interesadas"], ["cierre", "Cierre de operaciones"], ["dataroom", "Data room"], ["perfil", "Mi empresa"]]
    : [["dashboard", "Dashboard"], ["mercado", "Mercado"], ["subastas", "Carteras en subasta"], ["ofertas", "Mis ofertas"], ["cierre", "Cierre de operaciones"],
      ["adjudicaciones", "Carteras adquiridas"], ["dataroom", "Data room"], ...(appState.realMode ? [] : [["reportes", "Reportes"]]), ["perfil", "Mi empresa"]];
  if (!appState.realMode) pages.push(["pruebas", "Pruebas"]);
  const status = appState.realMode
    ? `<div class="sidebar-market-status"><div class="status-title">Conectado · datos reales</div><p>${escapeHtml(appState.company)}</p></div>`
    : appState.wiped ? "" : `<div class="sidebar-market-status"><div class="status-title">Mercado activo</div><p>${seller ? "47 casas de cobranza conectadas" : `${buyerOpportunities.length} oportunidades disponibles`}</p></div>`;
  nav.innerHTML = pages.map(([p, l]) => link(p, l)).join("") + status;
}

const PAGE_TITLES = () => ({
  dashboard: "Dashboard", cartera: "Mis carteras", oportunidades: currentRole === "vendedor" ? "Casas de cobranza interesadas" : "Oportunidades", negociaciones: "Negociaciones",
  documentos: "Data room", reportes: "Reportes", mercado: "Mercado de oportunidades",
  ofertas: currentRole === "vendedor" ? "Ofertas recibidas" : "Mis ofertas",
  adjudicaciones: currentRole === "comprador" ? "Carteras adquiridas" : "Adjudicaciones", dataroom: "Data room", pruebas: "Centro de pruebas",
  subastas: currentRole === "vendedor" ? "Carteras en subasta · En vivo" : "Carteras en subasta", cierre: "Cierre de operaciones", publicar: "Publicar cartera", perfil: "Mi empresa"
});

function navigate(event, page, fromHistory = false) {
  if (event) event.preventDefault();
  if (page === "documentos") page = "dataroom"; // un solo módulo de data room
  const pageTitle = $("#page-h1");
  $$("#sidebar-nav a").forEach(link => link.classList.toggle("active", link.dataset.page === page));

  if (!fromHistory && appState.loggedIn && currentPage !== page) {
    try { history.pushState({ app: true, page }, "", location.pathname + location.search); } catch { }
  }
  currentPage = page;
  if (event) { resetFilters(); offerView.vigentes = false; offerView.cartera = null; offerView.tramo = null; }
  if (pageTitle) pageTitle.textContent = PAGE_TITLES()[page] || "Dashboard";
  window.scrollTo?.({ top: 0 });

  if (page === "dashboard") renderDashboard();
  else renderPage(page);
}

/* "Ir atrás" del navegador se mueve dentro de la plataforma en lugar de sacar al usuario */
window.addEventListener("popstate", event => {
  if (!appState.loggedIn || $("#app-shell")?.classList.contains("hidden")) return;
  const state = event.state;
  closeOfferModal(); closeDocumentViewer();
  if (typeof closeOperation === "function") closeOperation();
  if (!$("#detail-overlay")?.classList.contains("hidden") && !state?.detail) { closeDetail(true); }
  if (state?.app) {
    if (state.detail) { if (lotById(state.detail)) openDetail(state.detail, true); return; }
    navigate(null, state.page || "dashboard", true);
    return;
  }
  // Llegó al inicio del historial: se queda en el dashboard
  try { history.pushState({ app: true, page: "dashboard" }, "", location.pathname + location.search); } catch { }
  navigate(null, "dashboard", true);
  showToast("Para volver al sitio público usa “Salir de la plataforma”.");
});

/* =========================================================
   DASHBOARD
   ========================================================= */
/* Banner que lleva a "Cierre de operaciones" cuando hay un paso pendiente de esta empresa */
function closingNudge() {
  const ops = allOperations().filter(o => o.status === "En cierre" && isMyOp(o) && nextStep(o)?.role === currentRole);
  if (!ops.length) return "";
  const op = ops[0];
  return `<div class="closing-banner"><span class="pulse-dot"></span><div>
    <strong>${currentRole === "comprador" && nextStep(op).key === "firmaComprador" ? `¡Ganaste ${refOf(op.lotId)}! Firma el contrato de cesión` : `Tienes ${ops.length === 1 ? "un paso pendiente" : `${ops.length} pasos pendientes`} en el cierre`}</strong>
    <span>${op.id}: ${nextStep(op).label}. Entra a Cierre de operaciones para continuar.</span></div>
    <button class="btn btn-gold btn-small" onclick="navigate(null,'cierre');openOperation('${op.id}')">Ir al cierre</button></div>`;
}

function renderDashboard() {
  const content = $("#content");
  if (!content) return;
  if (appState.realMode) { renderRealDashboard(); return; }

  const isOriginator = currentRole === "vendedor";
  const roleData = isOriginator ? {
    kicker: "VISTA GENERAL · ENTIDAD VENDEDORA",
    title: "Tus carteras y las ofertas que han recibido",
    description: "Publica la cartera de tu banco, fintech o cooperativa; B²GC la lleva a las casas de cobranza, gestiona la subasta y acompaña el cierre."
  } : {
    kicker: "VISTA GENERAL · CASA DE COBRANZA",
    title: "Carteras disponibles y tus ofertas",
    description: "Explora la cartera que bancos, fintech y cooperativas publican a través de B²GC, revisa data rooms, oferta y sigue tus adjudicaciones.",
    kpis: [
      ["Oportunidades disponibles", "32", "↗ 7 nuevas hoy", "navigate(null,'mercado')"],
      ["Ofertas realizadas", "14", "↗ +3 esta semana", "navigate(null,'ofertas')"],
      ["Adjudicaciones", "8", "↗ +2 este mes", "navigate(null,'adjudicaciones')"],
      ["Tasa de cierre", "76%", "↗ +3.8 puntos", "navigate(null,'reportes')"]
    ]
  };

  content.innerHTML = `
    <div class="dashboard-welcome reveal visible">
      <div style="margin-bottom:25px;">
        <div class="section-kicker">${roleData.kicker}</div>
        <div class="dash-title-row">
          <h2 style="font-size:30px;letter-spacing:-1px;color:var(--navy);margin-top:5px;">${roleData.title}</h2>
          ${isOriginator ? `<button class="btn btn-navy" onclick="navigate(null,'publicar')">＋ Publicar cartera</button>` : ""}
        </div>
        <p style="color:var(--muted);font-size:13px;margin-top:5px;">${roleData.description}</p>
      </div>
      ${closingNudge()}
      <div class="kpi-grid">
        ${isOriginator ? renderOriginatorKpis() : buyerKpiCards()}
      </div>
      ${isOriginator ? renderOriginatorCharts() : renderDashboardCharts("comprador")}
      ${isOriginator ? renderSalesHistoryCard() : ""}
      ${renderLotsCard()}
    </div>`;

  initReveal();
  startCountdowns();
}

function kpiCard(label, value, change, direction = "up", action = "") {
  const attrs = action ? ` role="button" tabindex="0" onclick="${action}" title="Ver detalle"` : "";
  return `
    <div class="kpi-card ${action ? "clickable" : ""}"${attrs}>${action ? '<span class="kpi-go" aria-hidden="true">→</span>' : ""}
      <div class="label">${label}</div>
      <div class="value">${value}</div>
      <div class="change ${direction === "down" ? "down" : ""}">${change}</div>
    </div>`;
}

/* ----- Tramos ----- */
const tramoChip = lot => lot?.tramo
  ? `<span class="chip chip-tramo" title="${escapeHtml(lot.tramoLabel || "")}">Tramo ${lot.tramo}${lot.tramoCount ? ` de ${lot.tramoCount}` : ""}${lot.tramoLabel ? ` · ${escapeHtml(lot.tramoLabel)}` : ""}</span>`
  : "";

/* ----- Visualizaciones: veces que una casa de cobranza entra a una cartera ----- */
function viewsOf(lotId) {
  const base = lotProfiles[lotId] || {};
  const tracked = appState.views?.[lotId] || { count: 0, viewers: [] };
  return { views: (base.views || 0) + tracked.count, viewers: (base.viewers || 0) + tracked.viewers.length };
}

function registerView(lot) {
  if (currentRole !== "comprador" || !appState.loggedIn) return;
  if (appState.realMode) { if (typeof realRegisterView === "function") realRegisterView(lot); return; }
  if (!appState.views) appState.views = {};
  const v = appState.views[lot.id] || (appState.views[lot.id] = { count: 0, viewers: [] });
  v.count++;
  if (!v.viewers.includes(appState.company)) v.viewers.push(appState.company);
  saveDemoState();
}

/* Página del vendedor: quién está mirando sus carteras */
function renderInterestPage() {
  const rows = originatorLots.map(l => ({ lot: l, ...viewsOf(l.id), favs: profileOf(l).favs || 0, offers: bidsFor(l.id).length, bidders: bidderCount(l.id) }))
    .sort((a, b) => b.views - a.views);
  const total = rows.reduce((s, r) => s + r.views, 0);
  const viewers = rows.reduce((s, r) => s + r.viewers, 0);
  const bidders = rows.reduce((s, r) => s + r.bidders, 0);
  return `
    <div class="card page-card">
      <h2>Casas de cobranza interesadas</h2>
      <p>Cuántas veces entraron a ver cada cartera, cuántas casas de cobranza distintas lo hicieron y cuántas terminaron ofertando.</p>
      <div class="report-kpi-grid">
        <div class="report-kpi"><span>Visualizaciones</span><strong>${fmtN(total)}</strong><small>Entradas a tus carteras</small></div>
        <div class="report-kpi"><span>Casas de cobranza</span><strong>${fmtN(viewers)}</strong><small>Visitantes distintos, sumados por cartera</small></div>
        <div class="report-kpi"><span>Postores</span><strong>${fmtN(bidders)}</strong><small>Casas que ofertaron</small></div>
        <div class="report-kpi"><span>De visita a oferta</span><strong>${viewers ? Math.round(bidders / viewers * 100) : 0}%</strong><small>Postores sobre visitantes</small></div>
      </div>
      ${rows.length ? `<div class="table-wrap page-table"><table>
        <thead><tr><th>Referencia del proceso</th><th>Cartera</th><th>Visualizaciones</th><th>Casas distintas</th><th>Favoritos</th><th>Ofertas</th><th>De visita a oferta</th></tr></thead>
        <tbody>${rows.map(r => `<tr class="clickable" role="button" tabindex="0" onclick="openDetail('${r.lot.id}')">
          <td><strong>${refOf(r.lot.id)}</strong></td><td>${escapeHtml(r.lot.title)}</td>
          <td><strong>${fmtN(r.views)}</strong></td><td>${fmtN(r.viewers)}</td><td>${fmtN(r.favs)}</td><td>${fmtN(r.offers)}</td>
          <td>${r.viewers ? Math.round(r.bidders / r.viewers * 100) + "%" : "—"}</td>
        </tr>`).join("")}</tbody>
      </table></div>` : `<div class="page-placeholder"><strong>Aún no tienes carteras publicadas</strong></div>`}
    </div>`;
}

/* ----- Carteras publicadas en el demo ----- */
function addDemoPortfolio(p) {
  if (lots.some(l => l.id === p.id)) return;
  const vendedor = p.vendedor || demoAccounts.vendedor.company;
  const now = Date.now();
  const review = p.stage === "revision";
  const [status, statusClass] = review ? ["En revisión", "badge-gold"] : now < p.startsAt ? ["Publicada", "badge-blue"] : now >= p.endsAt ? ["Subasta cerrada", "badge-gold"] : ["En vivo", "badge-green"];
  const lot = {
    id: p.id, title: p.tramo ? `${p.title} · Tramo ${p.tramo}` : p.title, vendedor, type: p.type, amount: fmtM(Number(p.nominal)), discount: "", debtors: fmtN(p.debtors),
    status, statusClass, modality: p.modality, deadline: review ? "—" : new Date(p.endsAt).toLocaleDateString("es-CO"), score: "—", description: p.description || "",
    parentId: p.parentId, tramo: p.tramo, tramoLabel: p.tramoLabel, tramoCount: p.tramoCount, composition: p.composition || null,
    stage: review ? "revision" : undefined, params: p.params || null, docs: p.docs || null, currency: p.params?.currency || "COP"
  };
  lots.push(lot);
  // originatorLots y buyerOpportunities se arman por empresa en scopeDemoData()
  lotProfiles[p.id] = { obligations: p.obligations, likes: 0, favs: 0, comments: 0, offers: 0, bestPercent: 0, stage: lot.stage,
    startsAt: review ? Infinity : p.startsAt, endsAt: review ? Infinity : (appState.auctionEnds?.[p.id] || p.endsAt) };
  lotReserve[p.id] = Number(p.reserve);
  // Siguiente número de la entidad (los tramos comparten el de su cartera)
  const prefix = refPrefix(vendedor);
  const nextRef = () => prefix + String(Math.max(0, ...Object.values(lotRefs)
    .map(r => r.match(new RegExp(`^${prefix}(\\d+)`))).filter(Boolean).map(m => Number(m[1]))) + 1).padStart(3, "0");
  if (p.ref && !lotRefs[p.id]) { lotRefs[p.id] = p.ref; return; } // la referencia se fija al crearla
  if (p.parentId) {
    if (!lotRefs[p.parentId]) lotRefs[p.parentId] = nextRef();
    lotRefs[p.id] = `${lotRefs[p.parentId]}-${p.tramo}`;
  } else if (!lotRefs[p.id]) lotRefs[p.id] = nextRef();
}

/* ----- KPIs de la casa de cobranza (demo y real) ----- */
const fmtPct = n => n.toLocaleString("es-CO", { maximumFractionDigits: 1 }) + "%";
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/* Carteras que la casa de cobranza ganó: histórico demo + operaciones adjudicadas */
function buyerAcquisitions() {
  const fromOps = (appState.operations || [])
    .filter(o => o.status !== "Cancelada" && o.buyer === appState.company)
    .map(o => ({
      lotId: o.lotId, title: o.lotTitle, vendedor: o.seller, type: lotById(o.lotId)?.type || "—",
      nominal: o.nominal, percent: o.percent, value: o.value, paid: o.steps.pago ? Number(o.steps.pago.amount) || o.value : 0,
      date: new Date(o.createdAt).toLocaleDateString("es-CO"), status: o.status, opId: o.id
    }));
  const history = appState.realMode || appState.company !== demoAccounts.comprador.company ? [] : buyerAcquisitionsDemo.map(h => {
    const value = +(h.nominal * h.percent / 100).toFixed(1);
    return { ...h, value, paid: value };
  });
  return [...history, ...fromOps];
}

function buyerKpiCards() {
  // Disponibles: carteras con subasta abierta o por abrir que no se han adjudicado
  const available = buyerOpportunities.filter(l => auctionState(l.id) !== "cerrada");
  const availableNominal = available.reduce((s, l) => s + parseLotAmount(l), 0);

  // Activas: mi mejor oferta vigente en cada cartera cuya subasta sigue abierta
  const myBest = {};
  myOffers().forEach(o => {
    if (appState.decisions?.[o.id] === "Rechazada" || auctionState(o.lotId) === "cerrada") return;
    myBest[o.lotId] = Math.max(myBest[o.lotId] || 0, o.percent);
  });
  const activeIds = Object.keys(myBest).filter(id => lotById(id));
  const offered = activeIds.reduce((s, id) => s + parseLotAmount(lotById(id)) * myBest[id] / 100, 0);

  // Adquiridas y precio promedio (ponderado por valor nominal)
  const acquired = buyerAcquisitions();
  const paid = acquired.reduce((s, a) => s + a.paid, 0);
  const pending = acquired.reduce((s, a) => s + a.value - a.paid, 0);
  const nominal = acquired.reduce((s, a) => s + a.nominal, 0);
  const avgPrice = nominal ? acquired.reduce((s, a) => s + a.value, 0) / nominal * 100 : 0;

  return [
    kpiCard("Oportunidades disponibles", available.length,
      `${available.length === 1 ? "cartera o tramo" : "carteras o tramos"} por ${fmtM(availableNominal)} de valor nominal`, "up", "navigate(null,'subastas')"),
    kpiCard("Ofertas activas", activeIds.length,
      activeIds.length ? `${activeIds.length === 1 ? "cartera o tramo" : "carteras o tramos"} con ${fmtM(offered)} ofertados` : "No tienes ofertas vigentes", "up", "navigate(null,'ofertas')"),
    acquired.length ? kpiCard("Carteras adquiridas", acquired.length,
      `${fmtM(paid)} pagados${pending > 0.05 ? ` y ${fmtM(pending)} por pagar` : ""}`, "up", "navigate(null,'adjudicaciones')") : "",
    acquired.length ? kpiCard("Precio promedio de adquisición", `${fmtPct(avgPrice)} <small class="kpi-unit">del nominal</small>`,
      `Descuento promedio de ${fmtPct(100 - avgPrice)} sobre ${plural(acquired.length, "cartera", "carteras")}`, "up", "navigate(null,'adjudicaciones')") : ""
  ].join("");
}

/* ----- KPIs del vendedor ----- */
function renderOriginatorKpis() {
  if (!originatorLots.length) {
    return [
      kpiCard("Cartera en comercialización · Saldo a capital", fmtM(0), "Publica tu primera cartera para empezar", "up", "navigate(null,'publicar')"),
      kpiCard("Visualizaciones", "0", "Aún nadie ha entrado a tus carteras"),
      kpiCard("Mejor oferta actual", "—", "Aún no has recibido ofertas"),
      kpiCard("Subastas en curso", "0", "Sin subastas abiertas")
    ].join("");
  }
  const active = activeSellerLots();
  const total = active.reduce((s, l) => s + parseLotAmount(l), 0); // M COP: sin las vendidas ni las adjudicadas
  const usd = total * 1e6 / TRM_DEMO;
  // Cartera destacada en el temporizador: la que está en cierre o la que cierra primero
  const featured = originatorLots.find(l => operationForLot(l.id)?.status === "En cierre")
    || [...originatorLots].filter(l => auctionState(l.id) !== "cerrada").sort((a, b) => profileOf(a).endsAt - profileOf(b).endsAt)[0]
    || originatorLots[0];
  const stage = sellerStage(featured);
  // Después de adjudicada, una cartera ya no cuenta en visualizaciones
  const views = active.map(l => ({ lot: l, ...viewsOf(l.id) }));
  const favCount = active.reduce((s, l) => s + (profileOf(l).favs || 0), 0);
  const commentCount = active.reduce((s, l) => s + (profileOf(l).comments || 0), 0);
  const soldOps = (appState.operations || []).filter(o => o.status !== "Cancelada" && originatorLots.some(l => l.id === o.lotId));
  const soldValue = soldOps.reduce((s, o) => s + o.value, 0);
  const totalViews = views.reduce((s, v) => s + v.views, 0);
  const mostViewed = [...views].sort((a, b) => b.views - a.views)[0];
  const nOffers = originatorLots.reduce((s, l) => s + bidsFor(l.id).length, 0);
  const best = (active.length ? active : originatorLots).map(l => ({ lot: l, p: topBid(l.id)?.percent || 0 })).sort((a, b) => b.p - a.p)[0];
  const bestValue = parseLotAmount(best.lot) * best.p / 100;
  const n = getNotif();

  return `
    <div class="kpi-card clickable" role="button" tabindex="0" onclick="navigate(null,'cartera')" title="Ver mis carteras">
      <div class="label">Cartera en comercialización · Saldo a capital</div>
      <div class="value">${fmtM(total)}</div>
      <div class="change">≈ USD ${fmtN(usd)} · TRM $${fmtN(TRM_DEMO)} · ${active.length} ${active.length === 1 ? "cartera activa" : "carteras activas"}</div>
    </div>

    <div class="kpi-card clickable" role="button" tabindex="0" onclick="navigate(null,'oportunidades')" title="Ver casas de cobranza interesadas">
      <div class="label">Visualizaciones</div>
      <div class="value">${fmtN(totalViews)}</div>
      <div class="change" style="color:var(--muted)">${totalViews ? `Veces que casas de cobranza entraron a tus carteras. La más vista: ${refOf(mostViewed.lot.id)} (${fmtN(mostViewed.views)}). ${fmtN(favCount)} favoritos y ${fmtN(commentCount)} comentarios.` : "Aún nadie ha entrado a tus carteras"}</div>
    </div>

    <div class="kpi-card clickable" role="button" tabindex="0" onclick="navigate(null,'ofertas')" title="Ver ofertas recibidas">
      <div class="label">Mejor oferta actual · ${refOf(best.lot.id)}</div>
      <div class="value">${best.p ? `${fmtM(bestValue)} <small style="font-size:13px;color:var(--blue)">${best.p}%</small>` : "Sin ofertas"}</div>
      <div class="change">Vendido o adjudicado: ${fmtM(soldValue)} (${soldOps.length} ${soldOps.length === 1 ? "cartera" : "carteras"}) · ${nOffers} ofertas</div>
    </div>

    <div class="kpi-card clickable" role="button" tabindex="0" onclick="${stage.closing ? `navigate(null,'cierre')` : "toggleCountdown()"}" title="${stage.closing ? "Ver el cierre de la operación" : "Toca para alternar entre el inicio y el cierre de la subasta"}">
      <div class="label"><span id="cd-label">${stage.closing ? `Cierre: ${stage.label}` : auctionState(featured.id) === "proxima" ? "Tiempo para el inicio de la subasta" : "Tiempo para el cierre de la subasta"}</span> · ${refOf(featured.id)} ${stage.closing ? "" : "⇄"}</div>
      ${stage.closing
        ? `<div class="value" style="font-size:20px"><span class="cd" data-cd="${featured.id}|since" data-since="${stage.since}">—</span></div>`
        : `<div class="value" id="cd-main" data-cd="${featured.id}|${auctionState(featured.id) === "proxima" ? "inicio" : "cierre"}" style="font-size:20px">—</div>`}
      <div class="timer-lines">
        <span>1. Proceso completo: <b class="cd" data-cd="${featured.id}|elapsed">—</b> desde el inicio</span>
        <span>2. Etapa actual (${escapeHtml(stage.label)}): ${stage.closing ? `<b class="cd" data-cd="${featured.id}|since" data-since="${stage.since}">—</b> en esta etapa` : `<b>${auctionState(featured.id) === "proxima" ? "por abrir" : "subasta abierta"}</b>`}</span>
      </div>
      <div class="change" style="color:var(--muted)" onclick="event.stopPropagation()">
        Avisar por:
        <label><input type="checkbox" ${n.sms ? "checked" : ""} onchange="setNotif('sms',this.checked)"> SMS</label>
        <label><input type="checkbox" ${n.wa ? "checked" : ""} onchange="setNotif('wa',this.checked)"> WA</label>
        <label><input type="checkbox" ${n.mail ? "checked" : ""} onchange="setNotif('mail',this.checked)"> Mail</label>
      </div>
    </div>`;
}

/* ----- Gráficas del vendedor ----- */
/* Fases del proceso de venta para la entidad vendedora */
const SELLER_PHASES = ["Presentación de portafolio", "Análisis de portafolio", "Registro de subasta", "Subasta", "Adjudicación y cierre"]; // igual a PROCESS_PHASES (subastas.js)

/* Fase estándar de la cartera: 1 Presentación · 2 Análisis · 3 Registro de subasta · 4 Subasta · 5 Adjudicación y cierre */
function sellerStage(lot) {
  const op = lot && operationForLot(lot.id);
  if (!lot) return { phase: 1, label: SELLER_PHASES[0], closing: false };
  if (!op) {
    const st = auctionState(lot.id);
    if (st === "revision") return { phase: 1, label: "Presentación · en revisión de B²GC", closing: false };
    if (st === "proxima") {
      const left = profileOf(lot).startsAt - Date.now();
      return left <= 2 * DAY ? { phase: 3, label: SELLER_PHASES[2], closing: false } : { phase: 2, label: SELLER_PHASES[1], closing: false };
    }
    if (st === "vivo") return { phase: 4, label: SELLER_PHASES[3], closing: false };
    return { phase: 5, label: appState.autoClosed?.[lot.id] === "desierta" ? "Subasta desierta" : SELLER_PHASES[4], closing: false };
  }
  if (op.status === "Cerrada") return { phase: 5, label: "Cerrada", closing: false, done: true };
  const next = nextStep(op);
  const lastAt = Math.max(op.createdAt || 0, ...Object.values(op.steps).map(s => s.ts || 0));
  return { phase: 5, label: next ? next.label : "Cierre", closing: true, since: lastAt || op.createdAt || Date.now() };
}

function renderSellerTimeline() {
  const last = SELLER_PHASES.length - 1;
  const rows = originatorLots.map(l => ({ lot: l, ...sellerStage(l) })).sort((a, b) => b.phase - a.phase);
  return `
    <div class="dashboard-chart-header"><div><h3>¿En qué fase vas?</h3><p>El avance de cada cartera, desde que la publicas hasta que entregas y firmas el paz y salvo.</p></div>
      <button class="chart-period" onclick="navigate(null,'subastas')">Ver subastas</button></div>
    ${phaseGuide("seller")}
    <div class="process">
      <div class="process-row process-head"><div></div><div class="process-track labels">${SELLER_PHASES.map((p, i) => `<label style="left:${i / last * 100}%"><b>${i + 1}</b>${p}</label>`).join("")}</div><div></div></div>
      ${rows.length ? "" : emptyState("Aún no tienes carteras en proceso", "Publica una cartera y aquí verás cada fase.", publishAction())}
      ${rows.map(r => `
        <div class="process-row clickable" role="button" tabindex="0" title="Abrir ${refOf(r.lot.id)}" onclick="${operationForLot(r.lot.id) ? `navigate(null,'cierre');openOperation('${operationForLot(r.lot.id).id}')` : `openDetail('${r.lot.id}')`}">
          <div class="process-info"><strong>${refOf(r.lot.id)}</strong><span>${escapeHtml(r.lot.title)}</span></div>
          <div class="process-track">
            <div class="process-fill" style="width:${(r.phase - 1) / last * 100}%"></div>
            ${SELLER_PHASES.map((p, i) => `<span class="process-step ${i + 1 < r.phase || r.done ? "done" : i + 1 === r.phase ? "current" : ""}" style="left:${i / last * 100}%" title="Fase ${i + 1}: ${p}"></span>`).join("")}
          </div>
          <div class="process-extra"><em>Fase ${r.phase} · ${escapeHtml(r.done ? "Cerrada" : r.label)}</em>
            <small>${r.closing ? `En esta etapa: <span class="cd" data-cd="${r.lot.id}|since" data-since="${r.since}">—</span>`
              : r.done ? "Operación cerrada" : `${cdLabel(r.lot.id)} ${cdHtml(r.lot.id)}`}</small></div>
        </div>`).join("")}
    </div>`;
}

/* Distribución por tipo contando obligaciones, con la referencia de cada cartera */
let donutLot = ""; // filtro de la distribución por tipo: una cartera o un tramo
function setDonutLot(id) { donutLot = id; const box = $("#donut-box"); if (box) box.innerHTML = renderObligationsDonut(); }

function renderObligationsDonut() {
  const pool = activeSellerLots();
  if (donutLot && !pool.some(l => l.id === donutLot)) donutLot = "";
  const filter = pool.length > 1 ? `<div class="heat-filter"><label>Cartera o tramo
    <select onchange="setDonutLot(this.value)"><option value="">Todas las carteras activas</option>${pool.map(l => `<option value="${l.id}" ${donutLot === l.id ? "selected" : ""}>${refOf(l.id)} · ${escapeHtml(l.title)}</option>`).join("")}</select></label></div>` : "";
  return filter + renderObligationsDonutFor(donutLot ? pool.filter(l => l.id === donutLot) : pool);
}

function renderObligationsDonutFor(lotsShown) {
  const byType = {};
  const add = (type, n, ref) => {
    const t = byType[type] || (byType[type] = { obligations: 0, refs: [] });
    t.obligations += n;
    if (!t.refs.includes(ref)) t.refs.push(ref);
  };
  // Solo carteras que siguen en comercialización (las vendidas o adjudicadas ya no cuentan)
  lotsShown.forEach(l => {
    const total = Number(profileOf(l).obligations || 0);
    if (l.composition?.types?.length) l.composition.types.forEach(([type, n]) => add(type, n, refOf(l.id))); // de la base del vendedor
    else if (!appState.wiped && !l.real) composition.tipos.forEach(([type, share]) => add(type, Math.round(total * share), refOf(l.id)));
    else add(l.type, total, refOf(l.id));
  });
  const total = Object.values(byType).reduce((s, t) => s + t.obligations, 0);
  if (!total) return '<div class="page-placeholder"><strong>Aún no hay obligaciones en comercialización</strong></div>';
  const data = Object.entries(byType).sort((a, b) => b[1].obligations - a[1].obligations)
    .map(([type, t]) => [`${type} (${t.refs.join(", ")})`, Math.round(t.obligations / total * 100), type]);
  return svgDonut(data, fmtN(total), "obligaciones", "dv");
}

/* Carteras del vendedor que siguen en comercialización: sin las vendidas ni las adjudicadas */
const activeSellerLots = () => originatorLots.filter(l => !operationForLot(l.id) && appState.autoClosed?.[l.id] !== "desierta");

/* Mapa de calor: obligaciones por ciudad y altura de mora */
const HEAT_MORA = ["Al día", "1–90 días", "91–180 días", "181–360 días", "Más de 360"];

function lotHeat(lot) {
  if (lot.composition?.cells) return lot.composition; // viene de la base que subió el vendedor
  if (appState.wiped) return null; // desde cero no se inventa la distribución
  const obligations = Number(profileOf(lot).obligations || 0);
  if (!obligations) return null;
  // Demo: reparte las obligaciones según la composición de ejemplo, distinta para cada cartera
  const seed = [...lot.id].reduce((s, c) => s + c.charCodeAt(0), 0);
  const base = [.18, .22, .2, .22, .18];
  const mora = base.map((_, i) => base[(i + seed) % base.length]);
  const cities = composition.ciudades;
  return { rows: cities.map(c => c[0]), cols: HEAT_MORA, cells: cities.map(c => mora.map(m => Math.round(obligations * c[1] * m))) };
}

let heatLot = "";
function setHeatLot(id) { heatLot = id; const box = $("#heatmap-box"); if (box) box.innerHTML = renderHeatmapInner(); }

function renderHeatmap() { return `<div id="heatmap-box">${renderHeatmapInner()}</div>`; }

function renderHeatmapInner() {
  const all = activeSellerLots().map(l => ({ lot: l, heat: lotHeat(l) })).filter(x => x.heat);
  if (heatLot && !all.some(x => x.lot.id === heatLot)) heatLot = "";
  const sources = heatLot ? all.filter(x => x.lot.id === heatLot) : all;
  if (!sources.length) return '<div class="page-placeholder"><strong>Sin datos para el mapa</strong><span>Sube la base de obligaciones al publicar la cartera y el mapa se arma solo.</span></div>';
  const rows = [], grid = {};
  sources.forEach(({ heat }) => heat.rows.forEach((city, i) => {
    if (!rows.includes(city)) rows.push(city);
    heat.cols.forEach((col, j) => {
      const k = `${city}|${col}`;
      grid[k] = (grid[k] || 0) + (heat.cells[i]?.[j] || 0);
    });
  }));
  const max = Math.max(1, ...Object.values(grid));
  const cell = v => {
    const a = v / max;
    return `<td style="background:rgba(20,35,61,${(0.06 + a * 0.85).toFixed(2)});color:${a > .45 ? "#fff" : "var(--navy)"}" title="${fmtN(v)} obligaciones">${fmtN(v)}</td>`;
  };
  const byCity = rows.map(city => [city, HEAT_MORA.reduce((t, col) => t + (grid[`${city}|${col}`] || 0), 0)]);
  return `
    <div class="heat-filter"><label>Cartera
      <select onchange="setHeatLot(this.value)"><option value="">Todas las carteras activas</option>${all.map(x => `<option value="${x.lot.id}" ${heatLot === x.lot.id ? "selected" : ""}>${refOf(x.lot.id)} · ${escapeHtml(x.lot.title)}</option>`).join("")}</select></label></div>
    ${colombiaMap(byCity)}
    <div class="heatmap-wrap"><table class="heatmap">
      <thead><tr><th>Ciudad</th>${HEAT_MORA.map(c => `<th>${c}</th>`).join("")}</tr></thead>
      <tbody>${rows.map(city => `<tr><th>${escapeHtml(city)}</th>${HEAT_MORA.map(col => cell(grid[`${city}|${col}`] || 0)).join("")}</tr>`).join("")}</tbody>
    </table></div>
    <p class="heatmap-note">Carteras incluidas: ${sources.map(s => refOf(s.lot.id)).join(", ")}. Las vendidas o adjudicadas no se cuentan. ${appState.realMode || appState.wiped ? "" : "En el demo la distribución es de ejemplo."}</p>`;
}

/* Mapa de Colombia con burbujas por ciudad (tamaño = obligaciones) */
const CITY_COORDS = {
  "Bogotá": [-74.08, 4.61], "Medellín": [-75.57, 6.24], "Cali": [-76.53, 3.45], "Barranquilla": [-74.8, 10.96], "Cartagena": [-75.51, 10.39],
  "Bucaramanga": [-73.12, 7.12], "Cúcuta": [-72.5, 7.89], "Pereira": [-75.69, 4.81], "Manizales": [-75.51, 5.07], "Ibagué": [-75.23, 4.44],
  "Santa Marta": [-74.2, 11.24], "Villavicencio": [-73.63, 4.14], "Pasto": [-77.28, 1.21], "Montería": [-75.88, 8.75], "Neiva": [-75.28, 2.93],
  "Armenia": [-75.68, 4.53], "Popayán": [-76.61, 2.44], "Valledupar": [-73.25, 10.46], "Sincelejo": [-75.4, 9.3], "Tunja": [-73.36, 5.54],
  "Riohacha": [-72.91, 11.54], "Quibdó": [-76.66, 5.69], "Florencia": [-75.61, 1.61], "Yopal": [-72.4, 5.34], "Leticia": [-69.94, -4.2]
};
const COLOMBIA_OUTLINE = [[-77.9,7.2],[-77.3,8.6],[-76.8,8.6],[-76,9.4],[-75.6,10.5],[-74.8,11.1],[-73.3,11.3],[-72.2,12.4],[-71.3,12.3],[-71.1,11.6],[-72,11],[-72.9,9.1],[-72.4,8.2],[-72.4,7.4],[-71.2,7],[-70.1,7],[-69.4,6.1],[-67.8,6.3],[-67.4,5.5],[-67.8,4.4],[-67.3,3.4],[-67.9,2.8],[-67.2,2.2],[-67.1,1.1],[-69.4,1],[-69.9,1.7],[-69.6,0.6],[-70,-0.2],[-69.4,-1.3],[-69.9,-4.2],[-70.7,-3.8],[-70.1,-2.6],[-71.4,-2.3],[-72.9,-2.4],[-73.6,-1.3],[-74.8,-0.2],[-75.3,-0.1],[-76.4,0.4],[-77.7,0.8],[-78.9,1.4],[-78.6,2.6],[-77.5,3.9],[-77.3,5.6],[-77.9,7.2]];

function colombiaMap(byCity) {
  const W = 260, H = 300, lon0 = -79.2, lon1 = -66.8, lat0 = -4.4, lat1 = 12.6;
  const X = lon => ((lon - lon0) / (lon1 - lon0) * W).toFixed(1);
  const Y = lat => ((lat1 - lat) / (lat1 - lat0) * H).toFixed(1);
  const pts = byCity.filter(([c, n]) => CITY_COORDS[c] && n > 0);
  const others = byCity.filter(([c, n]) => !CITY_COORDS[c] && n > 0).reduce((t, [, n]) => t + n, 0);
  const max = Math.max(1, ...pts.map(p => p[1]));
  return `
    <div class="co-map">
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Mapa de Colombia con obligaciones por ciudad">
        <path d="M${COLOMBIA_OUTLINE.map(([lo, la]) => `${X(lo)},${Y(la)}`).join(" L")}Z" class="co-land"/>
        ${pts.sort((a, b) => b[1] - a[1]).map(([c, n]) => { const [lo, la] = CITY_COORDS[c]; const r = 5 + Math.sqrt(n / max) * 20;
          return `<g class="co-city"><circle cx="${X(lo)}" cy="${Y(la)}" r="${r.toFixed(1)}"><title>${c}: ${fmtN(n)} obligaciones</title></circle><text x="${X(lo)}" y="${(+Y(la) + r + 10).toFixed(1)}">${c}</text></g>`; }).join("")}
      </svg>
      <ul class="co-legend">${pts.map(([c, n]) => `<li><b>${fmtN(n)}</b> ${c}</li>`).join("")}${others ? `<li><b>${fmtN(others)}</b> Otras ciudades</li>` : ""}</ul>
    </div>`;
}

/* Antecedentes de ventas de la entidad vendedora */
function sellerSalesHistory() {
  const fromOps = (appState.operations || []).filter(o => o.status !== "Cancelada" && originatorLots.some(l => l.id === o.lotId))
    .map(o => ({ lotId: o.lotId, title: o.lotTitle, nominal: o.nominal, percent: o.percent, value: o.value, buyer: o.buyer, date: new Date(o.createdAt).toLocaleDateString("es-CO"), status: o.status }));
  const history = appState.realMode || appState.company !== demoAccounts.vendedor.company ? [] : sellerSalesDemo.map(h => ({ ...h, value: +(h.nominal * h.percent / 100).toFixed(1), status: "Cerrada" }));
  return [...history, ...fromOps];
}

function renderSalesHistoryCard() {
  const rows = sellerSalesHistory();
  return `
    <div class="card" style="margin-top:18px">
      <div class="card-header"><div><h3>Antecedentes de ventas</h3><p>Carteras que ya vendiste por la plataforma</p></div></div>
      ${rows.length ? `<div class="table-wrap"><table><thead><tr>
        <th>Referencia del proceso</th><th>Valor total de la cartera</th><th>% vendido del total</th><th>Valor vendido</th><th>Fecha</th><th>Comprador</th><th>Estado</th>
      </tr></thead><tbody>
        ${rows.map(r => `<tr>
          <td><strong>${refOf(r.lotId)}</strong><br><small style="color:var(--muted-2)">${escapeHtml(r.title)}</small></td>
          <td>${fmtM(r.nominal)}</td><td>${fmtPct(r.percent)}</td><td>${fmtM(r.value)}</td>
          <td>${escapeHtml(r.date)}</td><td>${escapeHtml(r.buyer)}</td>
          <td><span class="badge ${r.status === "Cerrada" ? "badge-green" : "badge-gold"}">${r.status === "Cerrada" ? "Vendida" : "En cierre"}</span></td>
        </tr>`).join("")}
      </tbody></table></div>` : '<div class="page-placeholder" style="margin:22px"><strong>Aún no tienes ventas</strong><span>Cuando cierres tu primera operación aparecerá aquí.</span></div>'}
    </div>`;
}

/* Estado de tus operaciones (ahora en Mis carteras) */
function sellerStatusBars() {
  const ops = (appState.operations || []).filter(o => o.status !== "Cancelada" && originatorLots.some(l => l.id === o.lotId));
  return [
    ["En revisión de B²GC", originatorLots.filter(l => auctionState(l.id) === "revision").length, "pending"],
    ["Publicadas o en subasta", originatorLots.filter(l => !operationForLot(l.id) && ["proxima", "vivo"].includes(auctionState(l.id))).length, "active"],
    ["En cierre", ops.filter(o => o.status === "En cierre").length, "negotiation"],
    ["Vendidas", ops.filter(o => o.status === "Cerrada").length + (appState.realMode || appState.company !== demoAccounts.vendedor.company ? 0 : sellerSalesDemo.length), "completed"]
  ];
}

function renderOriginatorCharts() {
  return `
    <div class="dashboard-chart-grid" style="grid-template-columns:repeat(2,minmax(0,1fr))">
      <div class="dashboard-chart-card dashboard-chart-large">
        ${renderSellerTimeline()}
      </div>
      <div class="dashboard-chart-card">
        <div class="dashboard-chart-header"><div><h3>Distribución por tipo</h3><p>Obligaciones por tipo de cartera y de qué carteras salen</p></div><button class="chart-period" onclick="navigate(null,'cartera')">Mis carteras</button></div>
        <div id="donut-box">${renderObligationsDonut()}</div>
      </div>
      <div class="dashboard-chart-card">
        <div class="dashboard-chart-header"><div><h3>Mapa de calor de las obligaciones</h3><p>Ciudad y altura de mora</p></div></div>
        ${renderHeatmap()}
      </div>
    </div>`;
}

/* ----- Gráficas del comprador ----- */
function renderDashboardCharts(role) {
  const wiped = appState.wiped;
  const available = buyerOpportunities.filter(l => auctionState(l.id) !== "cerrada");
  const byType = {};
  available.forEach(l => { byType[l.type] = (byType[l.type] || 0) + 1; });
  const donut = wiped
    ? Object.entries(byType).map(([type, n]) => [type, Math.round(n / available.length * 100)])
    : [["Consumo", 34], ["Libranza", 27], ["Comercial", 23], ["Hipotecaria", 16]];
  const statuses = wiped
    ? [["Disponibles", available.length, "active"], ["Con oferta", new Set(myOffers().map(o => o.lotId)).size, "negotiation"], ["Adjudicadas", buyerAcquisitions().length, "completed"]]
    : [["Disponibles", 32, "active"], ["Con oferta", 14, "negotiation"], ["Adjudicadas", 8, "completed"]];
  return `
    <div class="dashboard-chart-grid">
      <div class="dashboard-chart-card dashboard-chart-large">
        ${renderBuyerProcess()}
      </div>
      <div class="dashboard-chart-card">
        <div class="dashboard-chart-header"><div><div class="chart-kicker">MERCADO DISPONIBLE</div><h3>Tipos de oportunidad</h3></div><button class="chart-period" onclick="navigate(null,'mercado')">Ver mercado</button></div>
        ${donut.length ? svgDonut(donut, wiped ? String(available.length) : "32", "oportunidades", "dc") : emptyState("Aún no hay oportunidades", NO_LOTS_BUYER)}
      </div>
      <div class="dashboard-chart-card">
        <div class="dashboard-chart-header"><div><div class="chart-kicker">ACTIVIDAD</div><h3>Actividad de compras</h3></div><div class="chart-period">${wiped ? "Últimos 7 meses" : "Mar — Sep"}</div></div>
        ${wiped && !myOffers().length ? emptyState("Sin actividad todavía", "Tus ofertas aparecerán aquí por mes.") : `<div class="activity-chart">${renderActivityBars(role)}</div>`}
      </div>
      <div class="dashboard-chart-card">
        <div class="dashboard-chart-header"><div><div class="chart-kicker">SEGUIMIENTO</div><h3>Tu pipeline de compra</h3></div><button class="chart-period" onclick="navigate(null,'ofertas')">Mis ofertas</button></div>
        ${renderStatusBars(statuses)}
      </div>
    </div>`;
}

// A dónde lleva cada etapa del pipeline al hacer clic
const STATUS_TARGET = {
  "Disponibles": "mercado", "Con oferta": "ofertas", "Adjudicadas": "cierre",
  "En mercado": "subastas", "En subasta": "subastas", "En revisión de B²GC": "cartera", "Publicadas o en subasta": "cartera", "En negociación": "ofertas", "En cierre": "cierre", "Cerradas": "cierre", "Vendidas": "cierre"
};

function renderStatusBars(statuses) {
  const total = statuses.reduce((s, x) => s + x[1], 0) || 1;
  return `<div class="status-summary premium">${statuses.map(([name, value, cls]) => `
    <div class="status-item clickable" role="button" tabindex="0" title="Ver ${name.toLowerCase()}" onclick="navigate(null,'${STATUS_TARGET[name] || "dashboard"}')">
      <div class="status-row"><div class="status-name"><span class="status-dot ${cls}"></span>${name}</div><strong>${value}<small>${Math.round(value / total * 100)}%</small></strong></div>
      <div class="status-progress ${cls}"><span style="width:${value / total * 100}%"></span></div>
    </div>`).join("")}
    <div class="status-total"><span>Total</span><strong>${statuses.reduce((s, x) => s + x[1], 0)}</strong></div>
  </div>`;
}

function renderActivityBars(role) {
  let values = role === "vendedor" ? [48, 55, 62, 70, 66, 81, 88] : [38, 46, 58, 52, 70, 64, 84];
  let labels = ["Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep"];
  let scale = 1;
  if (appState.wiped) { // desde cero: ofertas reales de los últimos 7 meses
    const now = new Date();
    const months = Array.from({ length: 7 }, (_, i) => new Date(now.getFullYear(), now.getMonth() - 6 + i, 1));
    labels = months.map(m => m.toLocaleDateString("es-CO", { month: "short" }).replace(".", ""));
    values = months.map(m => myOffers().filter(o => {
      const at = new Date(o.at || 0);
      return at.getFullYear() === m.getFullYear() && at.getMonth() === m.getMonth();
    }).length);
    scale = 100 / Math.max(1, ...values);
  }
  return values.map((value, index) => `
    <div class="activity-column clickable ${index === values.length - 1 ? "current" : ""}" role="button" tabindex="0" title="Ver ofertas de ${labels[index]}" onclick="openActivityMonth('${labels[index]}', ${value})">
      <div class="activity-value" style="height:${value * scale}%"><b>${value}</b></div>
      <span>${labels[index]}</span>
    </div>`).join("");
}

/* ----- Tabla de lotes ----- */
function renderLotsCard() {
  if (currentRole === "vendedor") return renderOriginatorLotsCard();
  if (!buyerOpportunities.length) {
    return `<div class="card"><div class="card-header"><div><h3>Oportunidades disponibles</h3></div></div>${emptyState("Aún no hay carteras publicadas", NO_LOTS_BUYER)}</div>`;
  }

  const fav = new Set(appState.favorites);
  const items = buyerOpportunities.filter(l => !operationForLot(l.id)).sort((a, b) => (fav.has(b.id) - fav.has(a.id)) || endKey(a) - endKey(b));
  return `
    <div class="card">
      <div class="card-header"><div><h3>Oportunidades disponibles</h3><p>Tus favoritas primero, luego las que cierran antes</p></div>
        <button class="btn btn-ghost btn-small" onclick="navigate(event,'mercado')">Ver todo</button>
      </div>
      <div class="table-wrap"><table><thead><tr>
        <th></th><th>Entidad</th><th>Referencia del proceso</th><th>Tipo predominante</th><th>Valor total nominal</th><th>Oferta más alta</th><th>Tiempo de subasta</th><th>Estado</th>
      </tr></thead><tbody>
        ${items.map(lot => {
          const top = topBid(lot.id);
          return `<tr class="clickable" role="button" tabindex="0" onclick="openDetail('${lot.id}')" title="Abrir ${refOf(lot.id)}">
            <td onclick="event.stopPropagation()">${favButton(lot.id)}</td>
            <td>${escapeHtml(lot.vendedor || "—")}</td>
            <td><strong style="color:var(--navy);">${refOf(lot.id)}</strong></td>
            <td>${lot.type}</td><td><strong>${lot.amount}</strong></td>
            <td>${top ? `${top.percent}% <small>${pctMoney(lot, top.percent)}</small>` : "—"}</td>
            <td><small class="cd-label">${cdLabel(lot.id)}</small> ${cdHtml(lot.id)}</td>
            <td><span class="badge ${lot.statusClass}">${lot.status}</span></td>
          </tr>`;
        }).join("")}
      </tbody></table></div>
    </div>`;
}

function renderOriginatorLotsCard() {
  if (!originatorLots.length) {
    return `<div class="card"><div class="card-header"><div><h3>Mis portafolios y operaciones</h3></div></div>${emptyState("Aún no has publicado carteras", "Publica la primera para empezar la prueba.", publishAction())}</div>`;
  }
  return `
    <div class="card">
      <div class="card-header"><div><h3>Mis portafolios y operaciones</h3><p>Abre cada cartera para ver el detalle completo</p></div>
        <button class="btn btn-ghost btn-small" onclick="navigate(event,'cartera')">Ver todo</button>
      </div>
      <div class="table-wrap"><table><thead><tr>
        <th>Referencia del proceso</th><th>Valor nominal</th><th>Precio base</th><th>Mejor oferta</th><th>Cuenta regresiva</th><th>Modalidad</th><th>Estado de subasta</th><th></th>
      </tr></thead><tbody>
        ${originatorLots.map(lot => {
          const top = topBid(lot.id);
          const reserve = reserveOf(lot.id);
          return `<tr>
            <td><strong style="color:var(--navy);">${refOf(lot.id)}</strong></td>
            <td><strong>${lot.amount}</strong></td>
            <td>${reserve}%</td>
            <td>${top ? `${fmtM(parseLotAmount(lot) * top.percent / 100)} · ${top.percent}% ${reserveBadge(top.percent, reserve)}` : "Sin ofertas"}</td>
            <td>${cdHtml(lot.id)}</td>
            <td>${lot.modality}</td>
            <td><span class="badge ${lot.statusClass}">${lot.status}</span></td>
            <td><button class="btn btn-ghost btn-small" onclick="openDetail('${lot.id}')">Ver</button></td>
          </tr>`;
        }).join("")}
      </tbody></table></div>
    </div>`;
}

/* =========================================================
   PÁGINAS INTERNAS
   ========================================================= */
function renderPage(page) {
  const content = $("#content");
  if (!content) return;

  const isOrig = currentRole === "vendedor";
  const data = {
    cartera: { title: "Mis carteras", description: "Tus carteras, desde la revisión de B²GC hasta la subasta y el cierre. Mientras una está en revisión puedes corregirla o eliminarla." },
    oportunidades: { title: isOrig ? "Casas de cobranza interesadas" : "Oportunidades", description: isOrig ? "Casas de cobranza demo que han mostrado interés en tus portafolios." : "Oportunidades disponibles para analizar y ofertar." },
    negociaciones: { title: isOrig ? "Negociaciones con casas de cobranza" : "Mis negociaciones", description: isOrig ? "Seguimiento a propuestas recibidas y contrapropuestas de tus portafolios." : "Seguimiento a tus propuestas y contrapropuestas." },
    mercado: { title: "Mercado de oportunidades", description: "Carteras de ejemplo disponibles para revisar y ofertar." },
    reportes: { title: "Reportes", description: "Indicadores simulados para validar visualizaciones." },
    pruebas: { title: "Centro de pruebas", description: "Herramientas para validar el prototipo sin usar datos reales." }
  };
  const current = data[page] || data.reportes;

  if (page === "perfil") { content.innerHTML = renderProfilePage(); bindStrictInputs(content); return; }
  if (page === "pruebas") { content.innerHTML = renderTestCenter(); runSelfTests(false); return; }
  if (page === "ofertas") { content.innerHTML = renderOffersPage(); startCountdowns(); return; }
  if (page === "publicar") {
    if (appState.realMode) { content.innerHTML = renderPublishForm(); return; }
    content.innerHTML = renderPublishFormDemo(); bindPublishForm(); return;
  }
  if (page === "cierre") { content.innerHTML = renderClosingPage(); return; }
  if (isOrig && page === "oportunidades") { content.innerHTML = renderInterestPage() + (appState.realMode ? "" : renderParticipationRequests()); return; }
  if (page === "subastas") { content.innerHTML = renderAuctionsPage(); startCountdowns(); return; }
  if (!isOrig && ["oportunidades", "mercado"].includes(page)) { content.innerHTML = renderMarketPage(current.title, current.description); startCountdowns(); return; }

  if (["cartera", "oportunidades", "mercado"].includes(page)) {
    const pool = isOrig ? originatorLots : buyerOpportunities;
    const items = pool.filter(passesFilters);
    if (!pool.length) {
      content.innerHTML = `<div class="card page-card"><div class="section-kicker">MIS CARTERAS</div><h2>Mis carteras</h2>
        <div class="page-placeholder"><strong>Aún no has publicado carteras</strong><span>Publica la primera y B²GC Brokers la llevará a las casas de cobranza aprobadas.</span>
        <button class="btn btn-navy btn-small" style="margin-top:12px" onclick="navigate(null,'publicar')">＋ Publicar cartera</button></div></div>`;
      return;
    }
    content.innerHTML = `
      <div class="card page-card">
        <div class="section-kicker">${appState.realMode ? "DATOS REALES" : "DATOS DE PRUEBA"} · ${isOrig ? "VENDEDOR" : "COMPRADOR"}</div>
        ${isOrig ? `<button class="btn btn-navy btn-small" style="float:right" onclick="navigate(null,'publicar')">＋ Publicar cartera</button>` : ""}
        <h2>${current.title}</h2>
        <p>${current.description}</p>
        ${isOrig ? `<div class="dashboard-chart-card" style="margin-top:18px"><div class="dashboard-chart-header"><div><h3>Estado de tus operaciones</h3></div><button class="chart-period" onclick="navigate(null,'cierre')">Cierre</button></div>${renderStatusBars(sellerStatusBars())}</div>` : ""}
        ${renderFilterBar(pool)}
        ${!items.length ? noMatches("cartera") : ""}
        <div class="test-lot-grid">
          ${items.map(lot => `
            <article class="test-lot-card clickable" role="button" tabindex="0" onclick="openDetail('${lot.id}')">
              <div class="lot-number">${refOf(lot.id)}</div>
              <h3>${lot.title}</h3>
              <span>${lot.type} · ${lot.modality}</span>
              <strong>${lot.amount}</strong>
              <div class="test-lot-timer"><small>${cdLabel(lot.id)}</small>${cdHtml(lot.id)}</div>
              <div class="lot-start"><small>Inicio de la subasta</small><strong>${fmtStart(lot.id)}</strong></div>
              <div class="test-lot-meta">
                <span>Estado de subasta: <span class="badge ${lot.statusClass}">${lot.status}</span></span>
                <span>${fmtN(profileOf(lot).obligations)} obligaciones</span>
              </div>
              <div class="test-lot-actions">
                <button class="btn btn-ghost btn-small" onclick="event.stopPropagation();openDetail('${lot.id}')">Ver lote</button>
                <button class="btn btn-ghost btn-small" onclick="event.stopPropagation();openDetail('${lot.id}', false, 'dataroom')">Data room</button>
                ${isOrig && lot.stage === "revision" && !appState.realMode ? `<button class="btn btn-navy btn-small" onclick="event.stopPropagation();openPortfolioEdit('${lot.id}')">Corregir o eliminar</button>` : ""}
              </div>
            </article>`).join("")}
        </div>
      </div>`;
    startCountdowns();
    return;
  }

  if (page === "negociaciones") {
    const rows = appState.wiped
      ? appState.offers
        .filter(o => !isOrig || originatorLots.some(l => l.id === o.lotId))
        .map(o => ({ ...o, counterparty: isOrig ? o.buyer : lotById(o.lotId)?.vendedor, status: appState.decisions?.[o.id] || o.status }))
      : !isOrig && appState.offers.length
      ? appState.offers
      : isOrig
        ? [
          { id: "NEG-ORIG-001", lotId: "LOTE-TEST-002", amount: "$2.754 M", status: "En revisión", date: "16 Sep 2026", counterparty: "Cobranzas Demo Andina" },
          { id: "NEG-ORIG-002", lotId: "LOTE-TEST-003", amount: "$5.220 M", status: "Contrapropuesta", date: "15 Sep 2026", counterparty: "Recaudos Demo Capital" }
        ]
        : [
          { id: "NEG-COMP-001", lotId: "LOTE-TEST-002", amount: "$2.754 M", status: "En revisión", date: "16 Sep 2026", counterparty: "Banco Demo S.A." },
          { id: "NEG-COMP-002", lotId: "LOTE-TEST-003", amount: "$5.017 M", status: "Contrapropuesta", date: "15 Sep 2026", counterparty: "Cooperativa Demo C" }
        ];

    if (!rows.length) {
      content.innerHTML = `<div class="card page-card"><h2>${current.title}</h2>${emptyState("Aún no hay negociaciones", "Aparecerán cuando se presente la primera oferta.")}</div>`;
      return;
    }

    content.innerHTML = `
      <div class="card page-card">
        <div class="section-kicker">PIPELINE DEMO</div>
        <h2>${current.title}</h2>
        <p>${current.description}</p>
        <div class="table-wrap page-table"><table>
          <thead><tr><th>Proceso</th><th>Referencia del proceso</th><th>Contraparte</th><th>Valor</th><th>Estado</th><th>Fecha</th></tr></thead>
          <tbody>${rows.map(row => `<tr><td><strong>${row.id}</strong></td><td>${refOf(row.lotId)}</td><td>${row.counterparty || "Contraparte demo"}</td><td>${row.amount}</td><td><span class="badge badge-blue">${row.status}</span></td><td>${row.date}</td></tr>`).join("")}</tbody>
        </table></div>
      </div>`;
    return;
  }

  if (page === "documentos" || page === "dataroom") { content.innerHTML = renderDocumentsPage(page); return; }
  if (page === "adjudicaciones") { content.innerHTML = renderAdjudicationsPage(); return; }
  if (page === "reportes") { content.innerHTML = renderReportsPage(); return; }

  content.innerHTML = `
    <div class="card page-card">
      <div class="section-kicker">B²GC BROKERS · DEMO</div>
      <h2>${current.title}</h2>
      <p>${current.description}</p>
      <div class="page-placeholder"><strong>Módulo funcional de prueba</strong><span>Los datos mostrados son ficticios y están almacenados únicamente en este navegador.</span></div>
    </div>`;
}

/* =========================================================
   DOCUMENTOS
   ========================================================= */
function renderDocumentsPage() {
  const seller = currentRole === "vendedor";
  const pool = (seller ? originatorLots : buyerOpportunities).filter(l => !l.tramo || l.tramo === "A" || l.docs?.length);
  const groups = pool.map(lot => ({ lot, docs: lotDataRoomDocs(lot) })).filter(g => g.docs.length);
  return `
    <div class="card page-card">
      <div class="section-kicker">DATA ROOM</div>
      <h2>Data room</h2>
      <p>${seller ? "Documentos de cada cartera que publicaste. Es de solo consulta: para cambiar un documento usa “Solicitar cambio” y B²GC Brokers lo gestiona." : "Documentos de cada cartera para tu análisis. Puedes consultarlos y descargarlos."}</p>
      ${groups.length ? groups.map(({ lot, docs }) => `
        <section class="dr-group">
          <div class="dr-group-head">
            <div><div class="lot-number">${refOf(lot.id)}</div><h3>${escapeHtml(lot.title)}</h3><span>${lot.type} · ${lot.amount} · ${docs.length} ${docs.length === 1 ? "documento" : "documentos"}</span></div>
            <div class="decision-actions">
              <button class="btn btn-ghost btn-small" onclick="openDetail('${lot.id}', false, 'dataroom')">Ver cartera</button>
              ${seller ? `<button class="btn btn-ghost btn-small" onclick="requestDocChange('${lot.id}')">Solicitar cambio</button>` : ""}
            </div>
          </div>
          <div class="document-list">${dataRoomRows(lot, docs)}</div>
        </section>`).join("")
      : emptyState("Aún no hay documentos", seller ? "Los documentos se suben al publicar una cartera." : "Cuando una cartera publicada tenga documentos, aparecerán aquí.", seller ? publishAction() : "")}
    </div>`;
}

function triggerDocumentUpload(replaceId = null, lotId = null) {
  pendingDocumentReplacementId = replaceId;
  pendingDocumentLotId = lotId;
  const input = $("#document-upload-input");
  if (input) { input.value = ""; input.click(); }
  else showToast("Abre primero la sección Documentos.");
}

function handleDocumentUpload(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  if (file.size > 2 * 1024 * 1024) { showToast("El archivo supera el límite demo de 2 MB."); return; }

  const reader = new FileReader();
  reader.onload = () => {
    const dataUrl = String(reader.result || "");
    const extension = file.name.includes(".") ? file.name.split(".").pop().toUpperCase() : "FILE";
    const id = pendingDocumentReplacementId || `UPLOAD-TEST-${Date.now()}`;
    const existingIndex = appState.uploadedDocuments.findIndex(doc => doc.id === id);
    const uploaded = {
      id, name: file.name, type: extension, size: formatFileSize(file.size), category: "Cargado por usuario",
      lotId: pendingDocumentLotId || "", status: "Cargado", source: "upload",
      mimeType: file.type || "application/octet-stream", dataUrl, uploadedAt: new Date().toLocaleString("es-CO")
    };
    try {
      if (existingIndex >= 0) appState.uploadedDocuments[existingIndex] = uploaded;
      else appState.uploadedDocuments.unshift(uploaded);
      saveDemoState();
      showToast(`Archivo ${file.name} cargado correctamente.`);
      if (currentDetail) renderDataRoom(currentDetail);
      else renderPage(document.querySelector("#page-h1")?.textContent === "Data room" ? "dataroom" : "documentos");
    } catch (error) {
      console.error(error);
      showToast("No fue posible guardar el archivo. Prueba con un archivo más pequeño.");
    } finally {
      pendingDocumentReplacementId = null;
      pendingDocumentLotId = null;
    }
  };
  reader.onerror = () => showToast("No fue posible leer el archivo.");
  reader.readAsDataURL(file);
}

function formatFileSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function findDocument(documentId) {
  return [...testDocuments, ...(appState.uploadedDocuments || [])].find(doc => doc.id === documentId);
}

function openDocumentViewer(documentId) {
  const doc = findDocument(documentId);
  if (!doc) return;
  $("#document-viewer-overlay")?.remove();

  const content = doc.source === "upload"
    ? `<p><strong>Archivo:</strong> ${escapeHtml(doc.name)}</p><p><strong>Tipo:</strong> ${escapeHtml(doc.type)}</p><p><strong>Tamaño:</strong> ${escapeHtml(doc.size)}</p><p><strong>Fecha de carga:</strong> ${escapeHtml(doc.uploadedAt)}</p><p>El archivo fue guardado localmente en este navegador para las pruebas.</p>`
    : `<pre class="document-preview-text">${escapeHtml(doc.content)}</pre>`;

  const overlay = document.createElement("div");
  overlay.id = "document-viewer-overlay";
  overlay.className = "document-viewer-overlay";
  overlay.innerHTML = `
    <div class="document-viewer-modal">
      <button class="detail-close" type="button" onclick="closeDocumentViewer()">×</button>
      <div class="section-kicker">${doc.source === "upload" ? "ARCHIVO CARGADO" : "DOCUMENTO DE PRUEBA"}</div>
      <h2>${escapeHtml(doc.name)}</h2>
      <p>${escapeHtml(doc.lotId || "Documento general")} · ${escapeHtml(doc.type || "DOC")} · ${escapeHtml(doc.size || "")}</p>
      <div class="document-viewer-content">${content}</div>
      <div class="offer-actions">
        <button class="btn btn-ghost" type="button" onclick="closeDocumentViewer()">Cerrar</button>
        <button class="btn btn-navy" type="button" onclick="downloadDocument('${doc.id}')">Descargar</button>
      </div>
    </div>`;
  document.body.appendChild(overlay);
}

function closeDocumentViewer() { $("#document-viewer-overlay")?.remove(); }

function downloadDocument(documentId) {
  const doc = findDocument(documentId);
  if (!doc) return;

  if (doc.source === "upload" && doc.dataUrl) {
    const link = document.createElement("a");
    link.href = doc.dataUrl;
    link.download = doc.name;
    document.body.appendChild(link);
    link.click();
    link.remove();
  } else {
    const blob = new Blob([doc.content || `Documento de prueba: ${doc.name}`], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${doc.id}.txt`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 500);
  }
  showToast(`Descarga preparada: ${doc.name}`);
}

function removeUploadedDocument(documentId) {
  const doc = findDocument(documentId);
  if (!doc || doc.source !== "upload") return;
  if (!confirm(`¿Eliminar el archivo de prueba "${doc.name}"?`)) return;
  appState.uploadedDocuments = appState.uploadedDocuments.filter(item => item.id !== documentId);
  saveDemoState();
  showToast("Archivo eliminado del entorno demo.");
  renderPage(document.querySelector("#page-h1")?.textContent === "Data room" ? "dataroom" : "documentos");
}

/* =========================================================
   ADJUDICACIONES, REPORTES, OFERTAS, PRUEBAS
   ========================================================= */
function renderAdjudicationsPage() {
  if (currentRole === "comprador") return renderBuyerAcquisitionsPage();
  const adjudications = appState.wiped ? [] : [
    { id: "ADJ-ORIG-001", lot: "LOTE-TEST-001", buyer: "Casa de Cobranza Demo S.A.S.", value: "$3.977 M", status: "Adjudicada", date: "12 Sep 2026" },
    { id: "ADJ-ORIG-002", lot: "LOTE-TEST-002", buyer: "Cobranzas Demo Andina", value: "$2.754 M", status: "En cierre", date: "15 Sep 2026" },
    { id: "ADJ-ORIG-003", lot: "LOTE-TEST-003", buyer: "Recaudos Demo Capital", value: "$5.220 M", status: "Documental", date: "16 Sep 2026" }
  ];
  return `
    <div class="card page-card">
      <h2>Cierres de mis portafolios</h2>
      <p>Operaciones de tus portafolios que avanzan hacia cierre.</p>
      ${renderOpsMiniTable() || (adjudications.length ? "" : emptyState("Aún no hay adjudicaciones", "Adjudica una oferta para abrir el cierre."))}
      <div class="table-wrap page-table" ${adjudications.length ? "" : "hidden"}><table><thead><tr><th>Adjudicación</th><th>Referencia del proceso</th><th>Casa de cobranza</th><th>Valor</th><th>Estado</th><th>Fecha</th></tr></thead><tbody>
        ${adjudications.map(item => `<tr><td><strong>${item.id}</strong></td><td>${refOf(item.lot)}</td><td>${item.buyer}</td><td>${item.value}</td><td><span class="badge badge-green">${item.status}</span></td><td>${item.date}</td></tr>`).join("")}
      </tbody></table></div>
    </div>`;
}

/* Histórico de carteras adquiridas por la casa de cobranza */
function renderBuyerAcquisitionsPage() {
  const rows = buyerAcquisitions();
  const nominal = rows.reduce((s, r) => s + r.nominal, 0);
  const value = rows.reduce((s, r) => s + r.value, 0);
  const avgPrice = nominal ? value / nominal * 100 : 0;
  return `
    <div class="card page-card">
      <h2>Carteras adquiridas</h2>
      <p>Todas las carteras que has ganado: cuánto valían, qué porcentaje del nominal pagaste y el descuento que obtuviste.</p>
      ${rows.length ? `
      <div class="report-kpi-grid">
        <div class="report-kpi"><span>Carteras adquiridas</span><strong>${rows.length}</strong><small>${fmtM(nominal)} de valor nominal</small></div>
        <div class="report-kpi"><span>Valor pagado</span><strong>${fmtM(rows.reduce((s, r) => s + r.paid, 0))}</strong><small>${fmtM(value)} adjudicados</small></div>
        <div class="report-kpi"><span>Precio promedio</span><strong>${fmtPct(avgPrice)}</strong><small>del valor nominal</small></div>
        <div class="report-kpi"><span>Descuento promedio</span><strong>${fmtPct(100 - avgPrice)}</strong><small>100% menos el precio pagado</small></div>
      </div>
      <div class="table-wrap page-table"><table>
        <thead><tr><th>Referencia del proceso</th><th>Entidad vendedora</th><th>Tipo</th><th>Valor nominal</th><th>Precio pagado</th><th>Descuento</th><th>Valor</th><th>Estado</th><th>Fecha</th></tr></thead>
        <tbody>${rows.map(r => `<tr ${r.opId ? `class="clickable" role="button" tabindex="0" onclick="navigate(null,'cierre');openOperation('${r.opId}')"` : ""}>
          <td><strong>${refOf(r.lotId)}</strong><br><small style="color:var(--muted-2)">${escapeHtml(r.title)}</small></td>
          <td>${escapeHtml(r.vendedor)}</td><td>${escapeHtml(r.type)}</td><td>${fmtM(r.nominal)}</td>
          <td>${fmtPct(r.percent)}</td><td>${fmtPct(100 - r.percent)}</td><td>${fmtM(r.value)}</td>
          <td><span class="badge ${r.status === "Cerrada" ? "badge-green" : "badge-gold"}">${r.paid ? (r.status === "Cerrada" ? "Pagada y recibida" : "Pagada") : "Por pagar"}</span></td>
          <td>${r.date}</td>
        </tr>`).join("")}</tbody>
      </table></div>` : `
      <div class="page-placeholder"><strong>Aún no has adquirido carteras</strong><span>Cuando una entidad vendedora te adjudique una oferta, la verás aquí con su precio y su descuento.</span>
        <button class="btn btn-navy btn-small" style="margin-top:12px" onclick="navigate(null,'subastas')">Ver carteras en subasta</button></div>`}
    </div>`;
}

function renderReportsPage() {
  const isOriginator = currentRole === "vendedor";
  const items = isOriginator ? originatorLots : buyerOpportunities;
  const totalNominal = items.reduce((sum, lot) => sum + parseLotAmount(lot), 0);
  const active = items.filter(lot => /activa|nueva|abierto/i.test(lot.status)).length;
  const negotiations = items.filter(lot => /negociación/i.test(lot.status)).length;
  return `
    <div class="card page-card">
      <div class="section-kicker">REPORTES · ${isOriginator ? "VENDEDOR" : "COMPRADOR"}</div>
      <h2>${isOriginator ? "Reportes de cartera" : "Reportes de inversión"}</h2>
      <p>${isOriginator ? "Indicadores calculados sobre tus portafolios ficticios y su actividad comercial." : "Indicadores calculados sobre oportunidades, ofertas y adjudicaciones ficticias."}</p>
      <div class="report-kpi-grid">
        <div class="report-kpi"><span>${isOriginator ? "Valor de cartera propia" : "Valor de oportunidades"}</span><strong>${fmtM(totalNominal)}</strong><small>${items.length} registros demo</small></div>
        <div class="report-kpi"><span>${isOriginator ? "Portafolios activos" : "Oportunidades activas"}</span><strong>${active}</strong><small>Escenario actual</small></div>
        <div class="report-kpi"><span>${isOriginator ? "Negociaciones" : "Ofertas"}</span><strong>${isOriginator ? (appState.wiped ? originatorLots.reduce((s, l) => s + bidsFor(l.id).length, 0) : negotiations) : myOffers().length}</strong><small>${isOriginator ? "Con casas de cobranza demo" : "Registradas en este navegador"}</small></div>
        <div class="report-kpi"><span>${isOriginator ? "Casas de cobranza interesadas" : "Adjudicaciones"}</span><strong>${appState.wiped ? (isOriginator ? originatorLots.reduce((s, l) => s + viewsOf(l.id).viewers, 0) : buyerAcquisitions().length) : (isOriginator ? "47" : "8")}</strong><small>${appState.wiped ? "Según tus pruebas" : "Dato ficticio de prueba"}</small></div>
      </div>
      <div class="report-bars">
        ${items.map(lot => `<div class="report-bar-row"><span>${refOf(lot.id)}</span><div><i style="width:${Math.min(100, parseLotAmount(lot) / 89.5 * 100)}%"></i></div><strong>${lot.amount}</strong></div>`).join("")}
      </div>
    </div>`;
}

/* ----- Mis ofertas / Ofertas recibidas: segmentadas por lote, de la más alta a la más baja ----- */
function renderOffersPage() {
  return currentRole === "comprador" ? renderBuyerOffersPage() : renderSellerOffersPage();
}

/* Filtros de "Ofertas recibidas": vigentes, cartera y tramo */
const offerView = { vigentes: false, cartera: null, tramo: null };
const parentRef = lot => refOf(lot.parentId || lot.id);
const isLiveBid = (lot, b) => auctionState(lot.id) === "vivo" && b.decision !== "Rechazada";

function setOfferView(key, value) {
  offerView[key] = key === "vigentes" ? !offerView.vigentes : (offerView[key] === value ? null : value);
  rerenderCurrent();
}

function renderOfferFilters() {
  const carteras = [...new Set(originatorLots.map(parentRef))];
  const tramos = [...new Set(originatorLots.map(l => l.tramo).filter(Boolean))].sort();
  const btn = (key, value, label, active) => `<button type="button" class="${active ? "active" : ""}" aria-pressed="${active}" onclick="setOfferView('${key}','${escapeHtml(value)}')">${escapeHtml(label)}</button>`;
  const n = [offerView.vigentes, offerView.cartera, offerView.tramo].filter(Boolean).length;
  return `
    <div class="filter-panel offer-filters">
      <div class="filter-group"><span>Ofertas</span><div>${btn("vigentes", "1", "Solo vigentes", offerView.vigentes)}</div></div>
      <div class="filter-group"><span>Cartera</span><div>${carteras.map(c => btn("cartera", c, c, offerView.cartera === c)).join("")}</div></div>
      ${tramos.length ? `<div class="filter-group"><span>Tramo</span><div>${tramos.map(t => btn("tramo", t, `Tramo ${t}`, offerView.tramo === t)).join("")}</div></div>` : ""}
      ${n ? `<div><button type="button" class="filter-clear" onclick="offerView.vigentes=false;offerView.cartera=null;offerView.tramo=null;rerenderCurrent()">Limpiar filtros</button></div>` : ""}
    </div>`;
}

function renderSellerOffersPage() {
  const lotsShown = originatorLots.filter(l =>
    (!offerView.cartera || parentRef(l) === offerView.cartera) &&
    (!offerView.tramo || l.tramo === offerView.tramo) &&
    (!offerView.vigentes || auctionState(l.id) === "vivo"));
  const groups = lotsShown.map(lot => ({ lot, bids: bidsFor(lot.id).filter(b => !offerView.vigentes || isLiveBid(lot, b)), reserve: reserveOf(lot.id) }));
  const all = groups.flatMap(g => g.bids.map(b => ({ ...b, reserve: g.reserve })));
  const above = all.filter(b => b.percent >= b.reserve).length;
    
  return `
    <div class="card page-card">
      <div class="section-kicker">ACTIVIDAD DEL VENDEDOR</div>
      <h2>Ofertas recibidas</h2>
      <p>Todas las ofertas con el detalle de cada casa de cobranza, de la más alta a la más baja. Al cerrar la subasta, la plataforma adjudica sola la mejor oferta y te avisa.</p>
      <div class="report-kpi-grid">
        <div class="report-kpi"><span>Ofertas recibidas</span><strong>${all.length}</strong><small>${originatorLots.length} carteras</small></div>
        <div class="report-kpi"><span>Sobre el precio base</span><strong>${above}</strong><small>${all.length ? Math.round(above / all.length * 100) : 0}% del total</small></div>
        <div class="report-kpi"><span>Participantes</span><strong>${new Set(all.map(b => b.buyer)).size}</strong><small>Casas de cobranza que ofertaron</small></div>
        <div class="report-kpi"><span>En vivo ahora</span><strong>${originatorLots.filter(l => auctionState(l.id) === "vivo").length}</strong><small>Subastas abiertas</small></div>
      </div>
      ${renderOfferFilters()}
      ${!originatorLots.length ? emptyState("Aún no has publicado carteras", "Publica una y aquí verás las ofertas que reciba.", publishAction())
        : !groups.length ? `<div class="page-placeholder"><strong>Ninguna cartera cumple los filtros</strong><span>Cambia o quita alguno para ver más ofertas.</span></div>` : ""}
      ${groups.map(({ lot, bids, reserve, op = operationForLot(lot.id) }) => `
        <section class="offer-group">
          <div class="offer-group-head">
            <div><div class="lot-number">${refOf(lot.id)} ${op ? `<span class="badge ${lot.statusClass}">${lot.status}</span>` : ""} ${tramoChip(lot)}</div><h3>${lot.title}</h3><span>${lot.amount} · ${lot.modality} · Precio base ${reserve}%</span></div>
            <div class="offer-group-timer"><small>${cdLabel(lot.id)}</small>${cdHtml(lot.id, "big")}</div>
          </div>
          ${bids.length ? `<div class="table-wrap page-table"><table>
            <thead><tr><th>#</th><th>Casa de cobranza</th><th>Oferta</th><th>Valor</th><th>vs. precio base</th><th>Fecha</th><th>Resultado</th></tr></thead>
            <tbody>${bids.map((b, i) => `<tr class="${b.decision === "Rechazada" ? "row-muted" : ""}">
              <td><span class="rank ${i === 0 ? "first" : ""}">${i + 1}</span></td>
              <td><strong>${escapeHtml(b.buyer)}</strong>${b.note ? `<br><small style="color:var(--muted-2)">“${escapeHtml(b.note)}”</small>` : ""}</td>
              <td><strong>${b.percent}%</strong></td>
              <td>${fmtM(parseLotAmount(lot) * b.percent / 100)}</td>
              <td>${reserveBadge(b.percent, reserve, true)}</td>
              <td>${fmtWhen(b)}</td>
              <td>${op
                ? (op.offerId === b.id
                  ? `<span class="badge badge-green">Adjudicada · ${op.id}</span> <button class="btn-text" onclick="openOperation('${op.id}')">Ver cierre</button>`
                  : '<span class="badge">No adjudicada</span>')
                : auctionState(lot.id) === "vivo" ? (i === 0 ? '<span class="badge badge-green">Va ganando</span>' : '<span class="badge">Superada</span>')
                  : appState.autoClosed?.[lot.id] === "desierta" ? '<span class="badge badge-red">Desierta</span>' : '<span class="badge badge-blue">Se adjudica al cierre</span>'}</td>
            </tr>`).join("")}</tbody>
          </table></div>` : `<div class="page-placeholder"><strong>Sin ofertas todavía</strong><span>Cuando una casa de cobranza oferte, aparecerá aquí.</span></div>`}
        </section>`).join("")}
    </div>`;
}

function renderBuyerOffersPage() {
  const myLots = [...new Set(myOffers().map(o => o.lotId))].map(lotById).filter(Boolean);
  if (!myLots.length) {
    return `
      <div class="card page-card">
        <div class="section-kicker">ACTIVIDAD DEL COMPRADOR</div>
        <h2>Mis ofertas</h2>
        <div class="page-placeholder"><strong>Aún no has ofertado</strong><span>Entra a una cartera en subasta y usa “Presentar oferta”. Aquí verás todas las ofertas de la cartera, de la más alta a la más baja, con los demás postores en anónimo.</span>
          <button class="btn btn-navy btn-small" style="margin-top:12px" onclick="navigate(null,'subastas')">Ver carteras en subasta</button></div>
      </div>`;
  }

  return `
    <div class="card page-card">
      <div class="section-kicker">ACTIVIDAD DEL COMPRADOR</div>
      <h2>Mis ofertas</h2>
      <p>Todas las ofertas de cada subasta en la que participas, de la más alta a la más baja. Los demás postores aparecen en anónimo.</p>
      ${myLots.map(lot => {
        const bids = bidsFor(lot.id);
        const alias = anonymizer(lot.id);
        const myBest = bids.findIndex(b => b.own) + 1;
        return `
        <section class="offer-group">
          <div class="offer-group-head">
            <div><div class="lot-number">${refOf(lot.id)}</div><h3>${lot.title}</h3>
              <span>Tu mejor posición: <strong>${myBest} de ${bids.length}</strong> · ${bidderCount(lot.id)} postores</span></div>
            <div class="offer-group-timer"><small>${cdLabel(lot.id)}</small>${cdHtml(lot.id, "big")}</div>
          </div>
          <div class="table-wrap page-table"><table>
            <thead><tr><th>#</th><th>Postor</th><th>Oferta</th><th>Valor</th><th>Fecha</th><th>Estado</th></tr></thead>
            <tbody>${bids.map((b, i) => `<tr class="${b.own ? "row-own" : ""}">
              <td><span class="rank ${i === 0 ? "first" : ""}">${i + 1}</span></td>
              <td>${b.own ? "<strong>Tú</strong>" : alias(b.buyer)}</td>
              <td><strong>${b.percent}%</strong></td>
              <td>${fmtM(parseLotAmount(lot) * b.percent / 100)}</td>
              <td>${fmtWhen(b)}</td>
              <td>${b.own ? ownStatusBadge(b) : '<span style="color:var(--muted-2)">—</span>'}</td>
            </tr>`).join("")}</tbody>
          </table></div>
        </section>`;
      }).join("")}
    </div>`;
}

function renderTestCenter() {
  return `
    <div class="card page-card">
      <div class="section-kicker">QA · ENTORNO CONTROLADO</div>
      <h2>Centro de pruebas</h2>
      <p>Todo lo que aparece aquí es información ficticia. Usa <strong>Eliminar todo</strong> para probar desde cero como vendedor y comprador, y <strong>Restablecer datos</strong> para volver a los datos de ejemplo.</p>
      <div class="test-banner">
        <div><strong>Modo demo activo</strong><span>Sin conexión a base de datos, pagos ni información real.</span></div>
        <span class="badge badge-gold">TEST DATA</span>
      </div>
      <div class="test-actions">
        <button class="btn btn-navy" onclick="runSelfTests(true)">Ejecutar pruebas</button>
        <button class="btn btn-gold" onclick="runClosingFlowTest(true)">Simular operación completa</button>
        <button class="btn btn-danger-soft" onclick="wipeDemoData()">Eliminar todo</button>
        <button class="btn btn-ghost" onclick="resetDemoData()">Restablecer datos</button>
        <button class="btn btn-ghost" onclick="showToast('Estado guardado en localStorage.')">Ver persistencia</button>
      </div>
      <div id="test-results" class="test-results"></div>
      <div class="test-credentials">
        <div><strong>Entidad vendedora demo</strong><span>vendedor@demo.b2gc.co</span><span>Demo123!</span></div>
        <div><strong>Casa de cobranza demo</strong><span>comprador@demo.b2gc.co</span><span>Demo123!</span></div>
      </div>
    </div>`;
}

function runSelfTests(showFeedback = true) {
  const results = [];
  const assert = (name, condition) => results.push({ name, ok: Boolean(condition) });

  if (appState.wiped) {
    assert("Sin datos de ejemplo: solo quedan las carteras creadas en las pruebas", lots.every(l => l.id.startsWith("LOTE-DEMO-")));
  } else {
    assert("Existen las carteras y tramos de prueba de base", lots.filter(l => !l.id.startsWith("LOTE-DEMO-")).length === 7);
    assert("Los tramos se subastan uno detrás del otro", lotProfiles["LOTE-TEST-006-B"].startsAt >= lotProfiles["LOTE-TEST-006-A"].endsAt);
    assert("Existen documentos demo consultables", testDocuments.length >= 5);
  }
  assert("Todas las carteras tienen referencia única", new Set(lots.map(lot => lot.id)).size === lots.length);
  assert("Todas las carteras tienen valor nominal", lots.every(lot => lot.amount.includes("$")));
  assert("Todas las carteras tienen modalidad", lots.every(lot => lot.modality));
  assert("Simulador puede calcular un valor", parseLotAmount({ amount: fmtM(1500) }) === 1500);
  assert("El estado de ofertas es un arreglo", Array.isArray(appState.offers));
  assert("Las cuentas demo están configuradas", Object.values(demoAccounts).every(account => account.password));
  assert("Los documentos demo tienen contenido", testDocuments.every(doc => doc.name && doc.content));
  assert("Los archivos cargados se manejan como arreglo", Array.isArray(appState.uploadedDocuments));
  assert("Cada cartera tiene obligaciones y cuenta regresiva", lots.every(lot => lotProfiles[lot.id]));
  assert("La composición de tipos suma 100%", Math.abs(composition.tipos.reduce((s, t) => s + t[1], 0) - 1) < 0.001 && Math.abs(composition.tipos.reduce((s, t) => s + t[2], 0) - 1) < 0.001);

  assert("Una operación completa cierra de punta a punta", runClosingFlowTest(false).ok);

  const target = $("#test-results");
  if (target) {
    target.innerHTML = results.map(result => `
      <div class="test-result ${result.ok ? "pass" : "fail"}">
        <span>${result.ok ? "✓" : "×"}</span><strong>${result.name}</strong><small>${result.ok ? "OK" : "REVISAR"}</small>
      </div>`).join("");
  }

  const passed = results.filter(item => item.ok).length;
  if (showFeedback) showToast(`${passed}/${results.length} pruebas automáticas pasaron.`);
  return results;
}

/* =========================================================
   DETALLE DEL LOTE
   ========================================================= */
function openDetail(lotId, fromHistory = false, tab = "resumen") {
  const lot = lots.find(item => item.id === lotId);
  if (!lot) return;
  const wasOpen = !!currentDetail;
  currentDetail = lot;
  registerView(lot);

  const overlay = $("#detail-overlay");
  if (!overlay) return;
  overlay.classList.remove("hidden");
  if (!fromHistory && appState.loggedIn) {
    try { history[wasOpen ? "replaceState" : "pushState"]({ app: true, page: currentPage, detail: lot.id }, "", location.pathname + location.search); } catch { }
  }

  if ($("#d-lot")) $("#d-lot").textContent = refOf(lot.id);
  if ($("#d-title")) $("#d-title").textContent = lot.title;

  // El vendedor no usa el simulador de oferta
  const seller = currentRole === "vendedor";
  $('.tab[data-tab="simulador"]')?.classList.toggle("hidden", seller);
  renderDetailSummary(lot);
  if (!seller) renderSimulator(lot);
  if (lot.real) renderRealDataRoom(lot); else renderDataRoom(lot);
  showTab(seller && tab === "simulador" ? "resumen" : tab);
  startCountdowns();
}

function closeDetail(fromHistory = false) {
  const overlay = $("#detail-overlay");
  if (!overlay || overlay.classList.contains("hidden")) { currentDetail = null; return; }
  overlay.classList.add("hidden");
  currentDetail = null;
  if (!fromHistory && history.state?.detail) {
    try { history.replaceState({ app: true, page: currentPage }, "", location.pathname + location.search); } catch { }
  }
}

/* Resumen de una cartera subida por el vendedor: todo sale de su base */
function renderUploadedSummary(lot, panel) {
  const p = profileOf(lot);
  const c = lot.composition;
  const nObl = Number(p.obligations || 0);
  const nClients = (c.perClient || []).reduce((s, r) => s + r[1], 0);
  const barsClients = rows => rows.filter(r => r[1] > 0).map(([label, n]) => `
    <div class="report-bar-row"><span>${escapeHtml(label)}</span><div><i style="width:${nClients ? n / nClients * 100 : 0}%"></i></div><strong>${fmtN(n)} clientes · ${nClients ? Math.round(n / nClients * 100) : 0}%</strong></div>`).join("");
  const bars = (rows, unit) => rows.filter(r => r[1] > 0).map(([label, n]) => `
    <div class="report-bar-row"><span>${escapeHtml(label)}</span><div><i style="width:${nObl ? n / nObl * 100 : 0}%"></i></div><strong>${fmtN(n)} ${unit} · ${nObl ? Math.round(n / nObl * 100) : 0}%</strong></div>`).join("");
  panel.innerHTML = `
    ${renderAuctionBanner(lot)}
    <div class="summary-metrics">
      ${detailMetric("Valor nominal", lot.amount)}
      ${detailMetric("Número de deudores", lot.debtors)}
      ${detailMetric("Número de obligaciones", fmtN(nObl))}
      ${detailMetric("Tipo de subasta", lot.modality)}
    </div>
    ${lot.params ? `<div class="summary-metrics" style="margin-top:10px">
      ${detailMetric("Quién la ofrece", escapeHtml(lot.params.offeror || "—"))}
      ${detailMetric("Estado de la cartera", escapeHtml(lot.params.state || "—"))}
      ${detailMetric("Fecha de corte", lot.params.cutDate ? new Date(lot.params.cutDate + "T12:00").toLocaleDateString("es-CO") : "—")}
      ${detailMetric("Moneda", escapeHtml(lot.params.currency || "COP"))}
    </div>` : ""}
    <div style="margin-top:22px">
      <div class="section-kicker">DISTRIBUCIÓN POR TIPO DE CRÉDITO</div>
      <div class="table-wrap"><table><thead><tr><th>Tipo</th><th># Obligaciones</th><th>Valor</th><th>Promedio de capital</th></tr></thead><tbody>
        ${c.types.map(([t, n, v]) => `<tr><td><strong>${escapeHtml(t)}</strong></td><td>${fmtN(n)}</td><td>${fmtM(v)}</td><td>${fmtM(v / n)}</td></tr>`).join("")}
      </tbody></table></div>
    </div>
    <div class="summary-blocks">
      ${c.mora?.length ? `<div class="summary-block"><div class="section-kicker">RANGOS DE MORA (0 A 360 DÍAS)</div><div class="report-bars">${bars(c.mora.slice(0, 4), "oblig.")}</div></div>
        <div class="summary-block"><div class="section-kicker">CARTERA CASTIGADA (MÁS DE 360 DÍAS)</div><div class="report-bars">${bars(c.mora.slice(4), "oblig.") || "<p class='field-hint'>Sin obligaciones castigadas.</p>"}</div></div>` : ""}
      ${c.ranges?.length ? `<div class="summary-block"><div class="section-kicker">OBLIGACIONES POR RANGO DE CAPITAL</div><div class="report-bars">${bars(c.ranges, "oblig.")}</div></div>` : ""}
      ${c.perClient?.length ? `<div class="summary-block"><div class="section-kicker">OBLIGACIONES POR CLIENTE</div><div class="report-bars">${barsClients(c.perClient)}</div></div>` : ""}
      ${c.cities?.length ? `<div class="summary-block"><div class="section-kicker">UBICACIÓN GEOGRÁFICA (CIUDAD)</div><div class="report-bars">${bars(c.cities, "oblig.")}</div></div>` : ""}
    </div>
    <div class="summary-block" style="margin-top:14px"><div class="meta-line">Publicada por</div><p style="margin-top:6px;color:var(--navy);font-weight:700">${escapeHtml(lot.vendedor)} · vía B²GC Brokers</p></div>
    ${lot.description ? `<div class="summary-block" style="margin-top:14px"><div class="meta-line">Descripción</div><ul class="desc-list">${lot.description.split("\n").filter(Boolean).map(t => `<li>${escapeHtml(t)}</li>`).join("")}</ul></div>` : ""}
    <div style="margin-top:25px;display:flex;gap:10px;flex-wrap:wrap">
      <button class="btn btn-navy" onclick="makeOffer('${lot.id}')">${currentRole === "comprador" ? "Presentar oferta" : "Ver ofertas recibidas"}</button>
      <button class="btn btn-ghost" onclick="showTab('dataroom')">Data room</button>
      ${currentRole === "vendedor" && lot.vendedor === appState.company ? (lot.stage === "revision"
        ? `<button class="btn btn-gold" onclick="openPortfolioEdit('${lot.id}')">Gestionar operación</button>`
        : `<span class="field-hint" style="align-self:center">Parámetros fijados al publicar: tipo de subasta ${escapeHtml(lot.modality)}, precio base ${reserveOf(lot.id)}%. Ya no se pueden modificar.</span>`) : ""}
    </div>`;
}

function renderDetailSummary(lot) {
  const panel = $("#tab-resumen");
  if (!panel) return;

  const p = profileOf(lot);
  const nominal = parseLotAmount(lot);
  const debtors = Number(String(lot.debtors).replace(/\./g, ""));
  const c = composition;

  if (lot.composition?.types?.length && !lot.real) { renderUploadedSummary(lot, panel); return; }
  if (lot.real || appState.wiped) { // sin composición ficticia
    const mine = currentRole === "vendedor" && originatorLots.some(l => l.id === lot.id);
    panel.innerHTML = `
      ${renderAuctionBanner(lot)}
      <div class="summary-metrics">
        ${detailMetric("Valor nominal", lot.amount)}
        ${detailMetric("Número de deudores", lot.debtors)}
        ${detailMetric("Número de obligaciones", fmtN(p.obligations))}
        ${detailMetric("Modalidad", lot.modality)}
      </div>
      <div class="summary-block" style="margin-top:22px"><div class="meta-line">Publicada por</div><p style="margin-top:6px;color:var(--navy);font-weight:700">${escapeHtml(lot.vendedor)} · vía B²GC Brokers</p></div>
      ${lot.description ? `<div class="summary-block" style="margin-top:14px"><div class="meta-line">Descripción</div><p style="margin-top:6px;color:var(--ink-2);font-size:13px;line-height:1.6;white-space:pre-line">${escapeHtml(lot.description)}</p></div>` : ""}
      <p style="margin-top:14px;color:var(--muted);font-size:12px">Revisa la pestaña <strong>Data room</strong> para descargar la base anonimizada y los soportes.</p>
      <div style="margin-top:25px;display:flex;gap:10px;flex-wrap:wrap">
        <button class="btn btn-navy" onclick="makeOffer('${lot.id}')">${mine ? "Ver ofertas recibidas" : "Presentar oferta"}</button>
        ${mine && lot.dbStatus === "publicada" ? `<button class="btn btn-danger-soft" onclick="cancelPortfolio('${lot.id}')">Retirar del mercado</button>` : ""}
      </div>`;
    return;
  }

  const bars = (rows, total, unit) => rows.map(r => `
    <div class="report-bar-row">
      <span>${r[0]}</span>
      <div><i style="width:${r[1] * 100}%"></i></div>
      <strong>${fmtN(total * r[1])} ${unit} · ${(r[1] * 100).toFixed(0)}%</strong>
    </div>`).join("");

  const block = (title, body) => `
    <div class="summary-block">
      <div class="section-kicker">${title}</div>
      <div class="report-bars">${body}</div>
    </div>`;

  panel.innerHTML = `
    ${renderAuctionBanner(lot)}
    <div class="summary-metrics">
      ${detailMetric("Valor nominal", lot.amount)}
      ${detailMetric("Número de deudores", lot.debtors)}
      ${detailMetric("Número de obligaciones", fmtN(p.obligations))}
      ${detailMetric("Modalidad", lot.modality)}
    </div>

    <div style="margin-top:22px">
      <div class="section-kicker">DISTRIBUCIÓN POR TIPO DE CRÉDITO</div>
      <div class="table-wrap"><table><thead><tr>
        <th>Tipo</th><th># Obligaciones</th><th>Valor</th><th>Promedio de capital</th>
      </tr></thead><tbody>
        ${c.tipos.map(t => {
          const n = p.obligations * t[1], v = nominal * t[2];
          return `<tr><td><strong>${t[0]}</strong></td><td>${fmtN(n)}</td><td>${fmtM(v)}</td><td>${fmtM(v / n)}</td></tr>`;
        }).join("")}
      </tbody></table></div>
    </div>

    <div class="summary-blocks">
    ${block("RANGOS DE MORA (0 A 360 DÍAS)", bars(c.mora.slice(0, 4), p.obligations, "oblig."))}
    ${block("CARTERA CASTIGADA (MÁS DE 360 DÍAS)", bars(c.mora.slice(4), p.obligations, "oblig."))}
    ${block("UBICACIÓN GEOGRÁFICA (CIUDAD)", bars(c.ciudades, p.obligations, "oblig."))}
    ${block("OBLIGACIONES POR RANGO DE CAPITAL", bars(c.rangos, p.obligations, "oblig."))}
    ${block("OBLIGACIONES POR CLIENTE", bars(c.obligPorCliente, debtors, "clientes"))}
    ${block("TIPO DE CLIENTE", bars(c.tipoCliente, debtors, "clientes"))}
    ${block("ESTADO DE SOPORTES Y LOCALIZACIÓN", c.soportes.map(s => `<div class="report-bar-row"><span>${s[0]}</span><div><i style="width:${s[1]}%"></i></div><strong>${s[1]}%</strong></div>`).join(""))}
    </div>

    <div style="margin-top:25px;">
      <button class="btn btn-navy" onclick="makeOffer('${lot.id}')">
        ${currentRole === "comprador" ? "Presentar oferta" : "Ver ofertas recibidas"}
      </button>
    </div>`;
}

function detailMetric(label, value) {
  return `
    <div style="padding:20px;border-radius:15px;background:white;border:1px solid var(--line);">
      <div style="color:var(--muted-2);font-size:9px;text-transform:uppercase;font-family:'IBM Plex Mono';">${label}</div>
      <div style="margin-top:5px;color:var(--navy);font-size:20px;font-weight:800;">${value}</div>
    </div>`;
}

/* =========================================================
   SIMULADOR (acepta decimales, paso 0,1)
   ========================================================= */
function renderSimulator(lot) {
  const panel = $("#tab-simulador");
  if (!panel) return;

  panel.innerHTML = `
    <div class="simulator-container">
      <div class="simulator-header">
        <div>
          <div class="section-kicker">ANÁLISIS FINANCIERO</div>
          <h3>Simulador de oferta</h3>
          <p>Analiza diferentes escenarios de compra y visualiza cómo cambia el valor de tu oferta.</p>
        </div>
        <div class="simulator-lot"><span>${refOf(lot.id)}</span><strong>${lot.type}</strong></div>
      </div>

      <div class="simulator-top">
        <div class="simulator-control-card">
          <div class="simulator-label">Porcentaje sobre valor nominal</div>
          <div class="percent-input-row">
            <input id="offer-percent" type="range" min="0.1" max="100" step="0.1" value="82" oninput="updateSimulator('${lot.id}')">
            <div class="percent-number">
              <input id="offer-percent-number" type="number" min="0.1" max="100" step="0.1" value="82" oninput="updateSimulator('${lot.id}')">
              <span>%</span>
            </div>
          </div>
          <div class="range-labels"><span>0,1%</span><span>50%</span><span>100%</span></div>
          <div class="simulator-label" style="margin-top:14px">O escribe el valor de la oferta (millones de pesos)</div>
          <div class="percent-number value-number"><span>$</span><input id="offer-value-number" type="number" min="0" step="0.1" oninput="simulateFromValue('${lot.id}')"><span>M</span></div>
        </div>

        <div class="simulator-main-value">
          <div class="metric-caption">Valor estimado de la oferta</div>
          <div class="simulator-price" id="simulated-value">$0 M</div>
          <div class="simulator-price-sub" id="simulated-discount">Calculando...</div>
        </div>
      </div>

      <div class="simulator-kpis">
        <div class="simulator-kpi"><div class="simulator-kpi-icon">◈</div><div><span>Valor nominal</span><strong id="sim-nominal">$0 M</strong></div></div>
        <div class="simulator-kpi"><div class="simulator-kpi-icon">↘</div><div><span>Descuento</span><strong id="sim-discount">0%</strong></div></div>
        <div class="simulator-kpi"><div class="simulator-kpi-icon">◎</div><div><span>Ahorro estimado</span><strong id="sim-saving">$0 M</strong></div></div>
        <div class="simulator-kpi"><div class="simulator-kpi-icon">%</div><div><span>Precio de compra</span><strong id="sim-price-percent">82%</strong></div></div>
      </div>

      <div class="simulator-charts">
        <div class="chart-card simulator-chart-main">
          <div class="chart-card-header">
            <div><div class="chart-kicker">VALOR DE OPERACIÓN</div><h4>Nominal vs. oferta</h4></div>
            <div class="chart-legend">
              <span><i class="legend-dot nominal"></i> Nominal</span>
              <span><i class="legend-dot offer"></i> Oferta</span>
            </div>
          </div>
          <div class="comparison-chart">
            <div class="comparison-grid"><div class="grid-line"></div><div class="grid-line"></div><div class="grid-line"></div><div class="grid-line"></div><div class="grid-line"></div></div>
            <div class="comparison-bars">
              <div class="comparison-column">
                <div class="bar-value" id="nominal-bar-value">$0 M</div>
                <div class="comparison-bar nominal-bar" style="height:100%"></div>
                <span>Valor nominal</span>
              </div>
              <div class="comparison-column">
                <div class="bar-value" id="offer-bar-value">$0 M</div>
                <div class="comparison-bar offer-bar" id="offer-bar" style="height:82%"></div>
                <span>Tu oferta</span>
              </div>
            </div>
          </div>
        </div>

        <div class="chart-card simulator-chart-side">
          <div class="chart-card-header"><div><div class="chart-kicker">ESTRUCTURA</div><h4>Precio de compra</h4></div></div>
          <div class="donut-wrapper">
            <div class="donut-chart" id="sim-donut">
              <div class="donut-center"><strong id="donut-percent">82%</strong><span>del nominal</span></div>
            </div>
          </div>
          <div class="donut-info">
            <div><span class="donut-indicator offer"></span><span>Precio de compra</span><strong id="donut-offer">$0 M</strong></div>
            <div><span class="donut-indicator remaining"></span><span>Diferencia</span><strong id="donut-saving">$0 M</strong></div>
          </div>
        </div>
      </div>

      <div class="chart-card sensitivity-card">
        <div class="chart-card-header">
          <div>
            <div class="chart-kicker">ANÁLISIS DE ESCENARIOS</div>
            <h4>Sensibilidad de la oferta</h4>
            <p>Compara rápidamente cuánto pagarías según diferentes porcentajes de adquisición.</p>
          </div>
        </div>
        <div class="sensitivity-chart" id="sensitivity-chart"></div>
      </div>
    </div>`;

  updateSimulator(lot.id);
}

/* El simulador también se ajusta escribiendo el valor de la oferta */
function simulateFromValue(lotId) {
  const lot = lotById(lotId);
  const value = Number($("#offer-value-number")?.value);
  if (!lot || !(value > 0)) return;
  const percent = Math.min(100, Math.max(0.1, value / parseLotAmount(lot) * 100));
  $("#offer-percent").value = percent.toFixed(1);
  $("#offer-percent-number").value = percent.toFixed(1);
  updateSimulator(lotId, true);
}

function updateSimulator(lotId, fromValue = false) {
  const lot = lots.find(item => item.id === lotId);
  if (!lot) return;

  const range = $("#offer-percent");
  const number = $("#offer-percent-number");
  if (!range || !number) return;

  const typing = document.activeElement === number;
  let percentage = Number(typing ? number.value : range.value);
  if (!percentage || percentage < 0.1) percentage = 0.1;
  if (percentage > 100) percentage = 100;

  range.value = percentage;
  if (!typing) number.value = percentage; // no pisar lo que la persona está escribiendo (ej. "82.")

  const shown = +percentage.toFixed(1);
  const numericValue = parseLotAmount(lot);
  const offerValue = numericValue * (percentage / 100);
  const saving = numericValue - offerValue;
  const discount = 100 - percentage;
  const discountText = +discount.toFixed(1);

  const setText = (sel, text) => { const el = $(sel); if (el) el.textContent = text; };

  setText("#simulated-value", fmtM(offerValue));
  const valueInput = $("#offer-value-number");
  if (valueInput && !fromValue && document.activeElement !== valueInput) valueInput.value = offerValue.toFixed(1);
  setText("#simulated-discount", `${discountText}% por debajo del valor nominal`);
  setText("#sim-nominal", fmtM(numericValue));
  setText("#sim-discount", `${discountText}%`);
  setText("#sim-saving", fmtM(saving));
  setText("#sim-price-percent", `${shown}%`);
  setText("#nominal-bar-value", fmtM(numericValue));
  setText("#offer-bar-value", fmtM(offerValue));
  setText("#donut-percent", `${shown}%`);
  setText("#donut-offer", fmtM(offerValue));
  setText("#donut-saving", fmtM(saving));

  const offerBar = $("#offer-bar");
  if (offerBar) offerBar.style.height = `${percentage}%`;

  const donut = $("#sim-donut");
  if (donut) {
    const angle = percentage * 3.6;
    donut.style.background = `conic-gradient(var(--blue) 0deg ${angle}deg, #e8edf5 ${angle}deg 360deg)`;
  }

  renderSensitivityChart(numericValue, percentage);
}

function renderSensitivityChart(nominalValue, selectedPercentage) {
  const container = $("#sensitivity-chart");
  if (!container) return;

  const scenarios = [60, 65, 70, 75, 80, 85, 90, 95];
  container.innerHTML = scenarios.map(percent => {
    const selected = Math.abs(percent - selectedPercentage) < 0.05;
    return `
      <div class="sensitivity-column ${selected ? "selected" : ""}" onclick="selectSensitivity(${percent})">
        <div class="sensitivity-value">${percent}%</div>
        <div class="sensitivity-track"><div class="sensitivity-bar" style="height:${percent}%"></div></div>
        <div class="sensitivity-label">${percent}%</div>
      </div>`;
  }).join("");
}

function selectSensitivity(percent) {
  const range = $("#offer-percent");
  const number = $("#offer-percent-number");
  if (range) range.value = percent;
  if (number) number.value = percent;
  if (currentDetail) updateSimulator(currentDetail.id);
}

/* =========================================================
   DATA ROOM
   ========================================================= */
/* Documentos del data room de una cartera: los que subió la entidad vendedora al publicarla.
   Es de solo consulta; los cambios los pide B²GC Brokers ("Solicitar cambio"). */
function lotDataRoomDocs(lot) {
  if (!lot) return [];
  if (lot.docs?.length) return lot.docs.map(d => ({ id: `${lot.id}:${d.key}`, stored: true, key: d.key, name: d.name, category: d.label, size: d.size ? formatFileSize(d.size) : "Del registro", type: (d.name.split(".").pop() || "DOC").toUpperCase().slice(0, 4), fromProfile: d.fromProfile }));
  // Carteras de ejemplo: documentos ficticios de esa misma cartera
  return [...testDocuments, ...(appState.uploadedDocuments || [])].filter(doc => doc.lotId === lot.id);
}

function dataRoomRows(lot, docs) {
  return docs.map(doc => `
    <div class="document-row document-row-enhanced">
      <div class="document-main">
        <div class="document-icon test">${escapeHtml(doc.type)}</div>
        <div class="document-info"><strong>${escapeHtml(doc.category)}</strong><span>${escapeHtml(doc.name)} · ${escapeHtml(doc.size)}</span></div>
      </div>
      <div class="document-actions">
        ${doc.stored ? (doc.fromProfile ? `<span class="badge badge-blue">Del registro</span>` : `<button class="btn btn-blue-soft btn-small" type="button" onclick="downloadStoredDoc('${lot.id}','${doc.key}')">Descargar</button>`)
          : `<button class="btn btn-ghost btn-small" type="button" onclick="openDocumentViewer('${doc.id}')">Ver</button>
             <button class="btn btn-blue-soft btn-small" type="button" onclick="downloadDocument('${doc.id}')">Descargar</button>`}
      </div>
    </div>`).join("");
}

function renderDataRoom(lot) {
  const panel = $("#tab-dataroom");
  if (!panel) return;
  const docs = lotDataRoomDocs(lot);
  panel.innerHTML = `
    <div class="dataroom-panel-head">
      <div>
        <div class="section-kicker">DATA ROOM · ${lot ? refOf(lot.id) : "DEMO"}</div>
        <h3>Documentos de la cartera</h3>
        <p>${currentRole === "vendedor" ? "Los documentos que subiste al publicar. Si necesitas cambiar uno, B²GC Brokers lo gestiona." : "Consulta y descarga los documentos para tu análisis."}</p>
      </div>
      ${currentRole === "vendedor" ? `<div class="documents-head-actions"><button class="btn btn-ghost btn-small" type="button" onclick="requestDocChange('${lot?.id || ""}')">Solicitar cambio</button></div>` : ""}
    </div>
    <div class="document-list">
      ${docs.length ? dataRoomRows(lot, docs) : emptyState("Aún no hay documentos", "Esta cartera no tiene documentos en el data room.")}
    </div>`;
}

function requestDocChange(lotId) {
  const reason = prompt("¿Qué documento necesitas cambiar y por qué? B²GC Brokers revisará la solicitud.");
  if (!reason || !reason.trim()) return;
  notify("admin", `${appState.company} solicita cambiar un documento de ${refOf(lotId)}: ${reason.trim()}`);
  showToast("Solicitud enviada a B²GC Brokers.");
}

function showTab(tabName) {
  $$(".tab").forEach(tab => tab.classList.toggle("active", tab.dataset.tab === tabName));
  $$(".tab-panel").forEach(panel => panel.classList.add("hidden"));
  const selected = $(`#tab-${tabName}`);
  if (selected) selected.classList.remove("hidden");
}

/* =========================================================
   OFERTAS (acepta decimales)
   ========================================================= */
let offerMode = "percent"; // la puja se puede escribir en % o en valor ($ M)

function makeOffer(lotId) {
  const lot = lots.find(item => item.id === lotId);
  if (!lot) return;

  if (currentRole !== "comprador") {
    closeDetail();
    navigate(null, "ofertas");
    return;
  }

  $("#offer-overlay")?.remove();
  const nominal = parseLotAmount(lot);
  const top = topBid(lot.id);
  const st = auctionState(lot.id);
  const base = reserveOf(lot.id);
  const participation = participationStatus(lot.id);
  const blocked = st !== "vivo" || participation !== "aprobada";
  const start = top ? Math.min(100, +(top.percent + 0.5).toFixed(1)) : Math.max(base, 0.1);

  const overlay = document.createElement("div");
  overlay.id = "offer-overlay";
  overlay.className = "offer-overlay";
  const gate = participation !== "aprobada"
    ? `<div class="offer-alert warn"><strong>${participation === "pendiente" ? "Tu solicitud está pendiente" : participation === "rechazada" ? "La entidad vendedora no aprobó tu participación" : "Necesitas la aprobación de la entidad vendedora"}</strong>
        <span>${participation === "pendiente" ? "Te avisaremos cuando la entidad vendedora te apruebe." : participation === "rechazada" ? "No puedes ofertar en esta subasta." : "Solo las casas de cobranza aprobadas pueden ofertar en esta subasta."}</span>
        ${!participation ? `<button class="btn btn-navy btn-small" style="margin-top:8px" onclick="requestParticipation('${lot.id}')">Solicitar participar</button>` : ""}</div>`
    : st !== "vivo" ? `<div class="offer-alert warn"><strong>${st === "cerrada" ? "La subasta ya cerró" : `La subasta sale en vivo el ${fmtStart(lot.id)}`}</strong><span>Solo se puede ofertar mientras la subasta está en vivo.</span></div>` : "";
  overlay.innerHTML = `
    <div class="offer-modal">
      <button class="detail-close" type="button" aria-label="Cerrar" onclick="closeOfferModal()">×</button>
      <div class="section-kicker">NUEVA OFERTA · ${lot.modality.toUpperCase()}</div>
      <h2>Presentar oferta</h2>
      <p>${refOf(lot.id)} · ${lot.title}</p>
      <div class="offer-auction-strip">
        <div><small>${cdLabel(lot.id)}</small>${cdHtml(lot.id)}</div>
        <div><small>Oferta más alta</small><strong>${top ? `${top.percent}%` : "Sin ofertas"}</strong>${top ? `<em>${pctMoney(lot, top.percent)}</em>` : ""}</div>
        <div><small>Precio base</small><strong>${base}%</strong><em>${pctMoney(lot, base)}</em></div>
        <div><small>Participantes</small><strong>${bidderCount(lot.id)}</strong></div>
      </div>
      ${gate}
      <div class="offer-summary"><span>Valor nominal</span><strong>${lot.amount}</strong></div>
      <div class="seg-toggle" role="tablist">
        <button type="button" class="${offerMode === "percent" ? "active" : ""}" onclick="setOfferMode('percent','${lot.id}')">Ofertar en %</button>
        <button type="button" class="${offerMode === "value" ? "active" : ""}" onclick="setOfferMode('value','${lot.id}')">Ofertar en valor ($ M)</button>
      </div>
      <label class="offer-field"><span id="offer-input-label">${offerMode === "percent" ? "Porcentaje de compra (%)" : "Valor ofrecido (millones de pesos)"}</span>
        <input id="offer-form-input" type="number" step="${offerMode === "percent" ? "0.1" : "0.1"}" min="0" value="${offerMode === "percent" ? start : (nominal * start / 100).toFixed(1)}" ${blocked ? "disabled" : ""}>
      </label>
      <div id="offer-alert" class="offer-alert hidden" role="alert"></div>
      <label class="offer-field"><span>Comentario</span>
        <textarea id="offer-form-note" class="no-resize" rows="2" placeholder="Comentario opcional"></textarea>
      </label>
      <div class="offer-preview"><span id="offer-preview-label">${offerMode === "percent" ? "Equivale a" : "Equivale a"}</span><strong id="offer-form-value">—</strong></div>
      <div class="offer-actions">
        <button class="btn btn-ghost" onclick="closeOfferModal()">Cancelar</button>
        <button class="btn btn-navy" id="offer-submit" onclick="submitOffer('${lot.id}')" ${blocked ? "disabled" : ""}>${st === "cerrada" ? "Subasta cerrada" : "Enviar oferta"}</button>
      </div>
    </div>`;
  document.body.appendChild(overlay);
  startCountdowns();

  const input = $("#offer-form-input");
  const updatePreview = () => {
    const percent = offerPercent(lot);
    const output = $("#offer-form-value");
    if (output) output.textContent = offerMode === "percent" ? fmtM(nominal * percent / 100) : `${percent}% del nominal`;
    const alertBox = $("#offer-alert");
    if (!alertBox || blocked) return;
    const error = bidRuleError(lot, percent);
    alertBox.classList.remove("hidden", "warn", "ok");
    alertBox.classList.add(error ? "warn" : "ok");
    alertBox.innerHTML = error ? `<strong>${escapeHtml(error)}</strong>`
      : top ? `<strong>✓ Superas la última oferta (${top.percent}%).</strong><span>Quedarías en el primer lugar de la subasta.</span>`
      : `<strong>✓ Serías la primera oferta de esta subasta.</strong>`;
  };
  input?.addEventListener("input", updatePreview);
  updatePreview();
  input?.focus();
}

/* Convierte lo que escribió el comprador (en % o en valor) a porcentaje del nominal */
function offerPercent(lot) {
  const raw = Number(String($("#offer-form-input")?.value ?? "").replace(",", "."));
  if (!Number.isFinite(raw)) return 0;
  const percent = offerMode === "percent" ? raw : raw / parseLotAmount(lot) * 100;
  return +percent.toFixed(2);
}

function setOfferMode(mode, lotId) {
  offerMode = mode;
  makeOffer(lotId);
}

function submitOffer(lotId) {
  const lot = lots.find(item => item.id === lotId);
  const percent = lot ? offerPercent(lot) : 0;
  const note = ($("#offer-form-note")?.value || "").trim();
  const showError = msg => {
    const box = $("#offer-alert");
    if (!box) { showToast(msg); return; }
    box.classList.remove("hidden", "ok"); box.classList.add("warn");
    box.innerHTML = `<strong>${escapeHtml(msg)}</strong>`; // el modal sigue abierto para corregir
  };

  if (!lot) return;
  if (auctionState(lot.id) !== "vivo") { showError("Solo se puede ofertar mientras la subasta está en vivo."); return; }
  if (!lot.real && participationStatus(lot.id) !== "aprobada") { showError("La entidad vendedora debe aprobarte antes de ofertar."); return; }
  const error = bidRuleError(lot, percent);
  if (error) { showError(error); return; }
  if (!confirm(`¿Confirmas tu oferta de ${percent}% (${pctMoney(lot, percent)}) por ${refOf(lot.id)}?\n\nUna vez enviada no se puede retirar.`)) return;
  if (lot.real) { realPlaceBid(lot, +percent.toFixed(1), note); return; }

  const offerValue = parseLotAmount(lot) * percent / 100;
  const nextNumber = appState.offers.reduce((max, o) => Math.max(max, Number(String(o.id).split("-").pop()) || 0), 0) + 1;
  const offer = {
    id: `OF-TEST-${String(nextNumber).padStart(3, "0")}`,
    lotId: lot.id,
    amount: fmtM(offerValue),
    percent: +percent.toFixed(2),
    note,
    status: "Enviada",
    date: new Date().toLocaleDateString("es-CO"),
    at: Date.now(),
    buyer: appState.company || "Casa de Cobranza Demo S.A.S.",
    submittedByRole: currentRole
  };

  appState.offers.unshift(offer);
  const extended = extendIfLastMinute(lot);
  saveDemoState();
  notifyOutbid(lot, offer.buyer);
  notify(lot.vendedor, `Nueva puja en ${refOf(lot.id)}: ${offer.percent}% (${offer.amount}).`, { lot: lot.id });
  closeOfferModal();
  showToast(`Oferta ${offer.id} enviada. Vas ganando.${extended ? " El cierre se extendió 3 minutos por ser de último minuto." : ""}`);
  if (currentDetail?.id === lot.id) openDetail(lot.id, true);
  if (currentPage === "ofertas" || currentPage === "subastas") renderPage(currentPage);
}

function closeOfferModal() { $("#offer-overlay")?.remove(); }

/* =========================================================
   TOAST Y ANIMACIONES
   ========================================================= */
function showToast(message) {
  const toast = $("#toast");
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 3000);
}

function initReveal() {
  const elements = $$(".reveal");
  if (!elements.length) return;

  if (!("IntersectionObserver" in window)) {
    elements.forEach(element => element.classList.add("visible"));
    return;
  }

  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add("visible");
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: .12 });

  elements.forEach(element => observer.observe(element));
}


/* =========================================================
   GRÁFICA DE TENDENCIA (HERO) CON LÍNEA DE TIEMPO
   ========================================================= */
const HERO_SERIES = [ // [mes, valor publicado en M COP] — DEMO
  ["Nov 25", 9200], ["Dic 25", 9800], ["Ene 26", 10400], ["Feb 26", 11000], ["Mar 26", 11600], ["Abr 26", 12400],
  ["May 26", 13200], ["Jun 26", 14800], ["Jul 26", 15600], ["Ago 26", 16900], ["Sep 26", 17500], ["Oct 26", 18420]
];

function renderHeroChart(range = 6) {
  const box = $("#hero-chart");
  if (!box) return;
  const data = HERO_SERIES.slice(-range);
  const vals = data.map(d => d[1]);
  const step = 2500;
  const lo = Math.floor(Math.min(...vals) / step) * step;
  const hi = Math.ceil(Math.max(...vals) / step) * step;
  const pos = data.map((d, i) => [i / (data.length - 1) * 100, 100 - (d[1] - lo) / (hi - lo) * 100]);
  const line = pos.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(2)},${y.toFixed(2)}`).join(" ");
  const ticks = []; for (let v = hi; v >= lo; v -= step) ticks.push(v);
  const fmt = v => "$" + v.toLocaleString("es-CO") + " M";
  const first = vals[0], last = vals[vals.length - 1];

  $$("#trend-range button").forEach(b => b.classList.toggle("active", Number(b.dataset.range) === range));
  const tv = $("#trend-value"), tc = $("#trend-change");
  if (tv) tv.textContent = fmt(last);
  if (tc) tc.textContent = `↗ +${((last / first - 1) * 100).toFixed(1)}% en ${range} meses`;

  box.innerHTML = `
    <div class="trend-y">${ticks.map(t => `<span>${(t / 1000).toLocaleString("es-CO", { maximumFractionDigits: 1 })}k M</span>`).join("")}</div>
    <div class="trend-plot">
      <div class="trend-grid">${ticks.map(() => "<i></i>").join("")}</div>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <path class="trend-area" d="${line} L100,100 L0,100 Z"></path>
        <path class="trend-line" d="${line}"></path>
      </svg>
      ${pos.map(([x, y], i) => `
        <button type="button" class="trend-dot ${i === pos.length - 1 ? "last" : ""}" style="left:${x}%;top:${y}%"
          aria-label="${data[i][0]}: ${fmt(data[i][1])}">
          <span class="trend-tip"><b>${data[i][0]}</b>${fmt(data[i][1])}</span>
        </button>`).join("")}
    </div>
    <div class="trend-x">${data.map((d, i) => `<span style="left:${pos[i][0]}%">${d[0]}</span>`).join("")}</div>`;
}

/* =========================================================
   EVENTOS GLOBALES
   ========================================================= */
/* Un clic "por fuera" solo cuenta si empezó por fuera: seleccionar texto dentro del
   formulario y soltar el mouse sobre el fondo ya no cierra la ventana.
   El inicio de sesión y el registro solo se cierran con su botón. */
let pointerDownTarget = null;
document.addEventListener("mousedown", event => { pointerDownTarget = event.target; }, true);
document.addEventListener("click", event => {
  if (pointerDownTarget !== event.target) return;

  const detailOverlay = $("#detail-overlay");
  if (detailOverlay && event.target === detailOverlay) closeDetail();

  const offerOverlay = $("#offer-overlay");
  if (offerOverlay && event.target === offerOverlay) closeOfferModal();

  const documentViewer = $("#document-viewer-overlay");
  if (documentViewer && event.target === documentViewer) closeDocumentViewer();
});

document.addEventListener("keydown", event => {
  if ((event.key === "Enter" || event.key === " ") && event.target?.matches?.('[role="button"][onclick]')) {
    event.preventDefault();
    event.target.click();
    return;
  }
  if (event.key !== "Escape") return;
  closeAuth();
  closeDetail();
  closeOfferModal();
  closeDocumentViewer();
  $("#modality-overlay")?.remove();
});

/* Dos pestañas (una por rol) se mantienen al día entre sí */
window.addEventListener("storage", event => {
  if (event.key !== DEMO_STORAGE_KEY || appState.realMode) return;
  let saved = null;
  try { saved = JSON.parse(event.newValue || "null"); } catch { }
  if (!saved || (saved.wipedAt || 0) !== (appState.wipedAt || 0)) { reloadKeepingSession(); return; } // otra pestaña eliminó o restableció
  loadDemoState();
  reloadDemoPortfolios(); // también recoge carteras corregidas o publicadas desde la otra pestaña
  if (typeof runAuctionAutomation === "function") runAuctionAutomation();
  if (typeof notifyBidChanges === "function") notifyBidChanges();
  if (!$("#admin-shell")?.classList.contains("hidden") && $("#admin-shell") && typeof renderAdmin === "function" && !$("#admin-review, #pub-modal")) renderAdmin();
  const detailOpen = !$("#detail-overlay")?.classList.contains("hidden");
  const busy = currentPage === "publicar" || detailOpen || $("#offer-overlay, #op-overlay, #op-confirm-overlay, #document-viewer-overlay, #pub-modal");
  if (appState.loggedIn && !busy) { buildSidebar(); rerenderCurrent(); }
});

document.addEventListener("DOMContentLoaded", () => {
  applyDemoWipe();
  (appState.demoPortfolios || []).forEach(addDemoPortfolio);
  applyAuctionEnds();
  scopeDemoData();
  buildSidebar();
  renderHeroChart(6);
  if (location.hash === "#admin" && MODO_PRUEBAS && typeof openAdminLogin === "function") openAdminLogin();
  if (MODO_PRUEBAS && !$("#pruebas-banner")) document.body.insertAdjacentHTML("afterbegin",
    `<div id="pruebas-banner" class="pruebas-banner">Entorno de pruebas · datos ficticios guardados solo en este navegador · <a href="?" onclick="sessionStorage.removeItem('b2gc_pruebas')">Salir del entorno de pruebas</a></div>`);
  if (location.hash.startsWith("#activar=") && typeof openActivation === "function") openActivation(location.hash.slice(9));
  initReveal();

  if (appState.loggedIn) {
    $("#public-site")?.classList.add("hidden");
    $("#app-shell")?.classList.remove("hidden");
    setRole(currentRole);
  }
  if (MODO_PRUEBAS) resumeDemoSession(); // fuera del entorno de pruebas no se retoma una sesión demo
});
