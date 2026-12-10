/* =========================================================
   B²GC BROKERS — PUBLICAR.JS
   Flujo de publicación de cartera según la revisión:

   1. Carga y preparación (entidad vendedora): sube la base en
      Excel (sus datos no se editan), indica quién ofrece la
      cartera, su estado, fecha de corte, moneda, tipo de subasta
      y precio mínimo de venta, y sube cada documento del data
      room con su propio botón. Sin todos los documentos no se
      puede enviar.
   2. En revisión: B²GC valida. El vendedor puede corregir o
      eliminar; cada cambio queda en el historial.
   3. Publicación de oferta (B²GC): fija en el calendario la fecha
      y hora de la subasta en vivo (1 hora). Desde ahí la cartera
      ya no se puede modificar ni eliminar.

   También: aprobación de las casas de cobranza que pueden
   ofertar, reglas de la puja, extensión por oferta de último
   minuto, adjudicación automática a la mejor oferta y avisos.

   ⚠ DEMO: todo vive en este navegador (localStorage + IndexedDB).
   En el modo real (Supabase) este flujo requiere las funciones
   nuevas del servidor; ver supabase/schema.sql.
   ========================================================= */

const OFFEROR_OPTIONS = ["Propietario u originador", "Cesionario", "Administrador de cartera", "Mandatario o intermediario"];
const PORTFOLIO_STATES = ["Vencida", "Castigada", "En mora", "Mixta", "Al día"];
const CURRENCIES = [["COP", "Pesos colombianos (COP)"], ["USD", "Dólares (USD)"]];
const AUCTION_TYPES = ["Subasta privada", "Compra directa", "Híbrida"];

/* Documentos del data room: cada uno con su botón de carga */
const DR_DOCS = [
  { key: "base", label: "Base de datos en Excel", hint: "Se carga en el paso 1, sin nombres ni datos de contacto de los deudores.", required: true, fromBase: true },
  { key: "saldos", label: "Certificación de saldos y fecha de corte", hint: "Firmada por el revisor fiscal o el representante legal.", required: true },
  { key: "titularidad", label: "Certificación de titularidad y legitimidad para la comercialización de la cartera", hint: "Acredita que la entidad puede vender la cartera.", required: true },
  { key: "autorizacion", label: "Autorización de venta firmada", hint: "Descarga el formato, fírmalo y súbelo.", required: true, template: true },
  { key: "gestion", label: "Reporte de gestión de cobranza", hint: "Pagos, acuerdos y gestiones de los últimos meses.", required: true },
  { key: "pagares", label: "Muestra de soportes: pagarés", hint: "Anonimizados. Si son muchos, súbelos juntos en un archivo .zip.", required: true },
  { key: "contratos", label: "Muestra de soportes: contratos", hint: "Anonimizados. Si son muchos, súbelos juntos en un archivo .zip.", required: true },
  { key: "cc", label: "Cédula del representante legal", hint: "Tomada de tu registro. Si cambió, actualízala en Mi empresa.", required: true, fromProfile: true },
  { key: "juridico", label: "Estado jurídico", hint: "Obligaciones en proceso judicial o con embargos, si las hay.", required: false }
];

const MORA_BANDS = [["Al día (0 días)", 0, 0], ["1 a 90 días", 1, 90], ["91 a 180 días", 91, 180], ["181 a 360 días", 181, 360], ["361 a 720 días", 361, 720], ["Más de 720 días", 721, Infinity]];

/* Borrador del formulario */
let pubDraft = null;
const newDraft = () => ({ base: null, docs: {} });

/* =========================================================
   FORMULARIO
   ========================================================= */
function renderPublishFormDemo() {
  pubDraft = newDraft();
  return `
    <div class="card page-card publish-v2" id="publish-form">
      <div class="section-kicker">PUBLICAR CARTERA · ${escapeHtml(appState.company)}</div>
      <h2>Publicar una cartera</h2>
      <ol class="pub-stages">
        <li class="current"><b>1</b><div><strong>Carga y preparación</strong><span>Subes la base y los documentos</span></div></li>
        <li><b>2</b><div><strong>Revisión de B²GC</strong><span>Validamos la información; puedes corregirla</span></div></li>
        <li><b>3</b><div><strong>Publicación de oferta</strong><span>B²GC la publica y fija la fecha de la subasta</span></div></li>
      </ol>
      <div class="offer-alert warn"><strong>Protección de datos (Ley 1581)</strong><span>La base y los soportes deben ir anonimizados: sin nombres, cédulas ni datos de contacto de los deudores.</span></div>

      <section class="pub-block">
        <h3>1. Base de datos de la cartera</h3>
        <p>Sube el Excel o CSV con una fila por obligación. De ahí salen el valor nominal, los deudores, las obligaciones y el tipo de cartera; esos datos no se pueden editar.</p>
        <div class="pf-drop" ondragover="event.preventDefault();this.classList.add('over')" ondragleave="this.classList.remove('over')"
             ondrop="event.preventDefault();this.classList.remove('over');loadPublishBase(event.dataTransfer.files[0])">
          <div><strong id="pb-base-name">Arrastra aquí la base o súbela</strong><span>Excel o CSV. Columnas: id_deudor, numero_obligacion, tipo_producto, saldo_capital, dias_mora, ciudad.</span></div>
          <div class="pf-drop-actions">
            <input id="pb-base" type="file" accept=".xlsx,.xls,.csv,.txt" class="hidden-file-input" onchange="loadPublishBase(this.files[0]);this.value=''">
            <button class="btn btn-navy btn-small" type="button" onclick="$('#pb-base').click()">Subir base</button>
            <button class="btn-text" type="button" onclick="downloadPortfolioTemplate()">Descargar plantilla (solo encabezados)</button>
          </div>
        </div>
        <div id="pb-base-result"></div>
      </section>

      <section class="pub-block">
        <h3>2. Datos de la cartera</h3>
        <div class="form-grid publish-grid">
          <div class="field"><label for="pb-offeror">¿Quién ofrece la cartera? *</label><select id="pb-offeror"><option value="">Selecciona…</option>${OFFEROR_OPTIONS.map(o => `<option>${o}</option>`).join("")}</select></div>
          <div class="field"><label for="pb-state">Estado de la cartera *</label><select id="pb-state"><option value="">Selecciona…</option>${PORTFOLIO_STATES.map(o => `<option>${o}</option>`).join("")}</select></div>
          <div class="field"><label for="pb-cut">Fecha de corte de la cartera *</label><input id="pb-cut" type="date" max="${new Date().toISOString().slice(0, 10)}"></div>
          <div class="field"><label for="pb-currency">Moneda *</label><select id="pb-currency">${CURRENCIES.map(([v, l]) => `<option value="${v}">${l}</option>`).join("")}</select></div>
          <div class="field"><label for="pb-modality">Tipo de subasta *</label><select id="pb-modality">${AUCTION_TYPES.map(o => `<option>${o}</option>`).join("")}</select></div>
          <div class="field"><label for="pb-reserve">Precio mínimo de venta (% del nominal) *</label><input id="pb-reserve" type="number" min="0" max="100" step="0.1" value="0">
            <small class="field-hint">En la subasta se llama <strong>precio base</strong>: es el valor con el que abre. Ninguna oferta puede quedar por debajo.</small></div>
        </div>
        <p class="field-hint">El nombre de la cartera, las fechas de la subasta y la división en tramos las define B²GC Brokers al publicarla.</p>
      </section>

      <section class="pub-block">
        <h3>3. Documentos del data room</h3>
        <p>Sube cada documento con su botón. No podrás enviar la cartera mientras falte alguno obligatorio.</p>
        <ul class="dr-checklist" id="pb-docs"></ul>
      </section>

      <section class="pub-block">
        <h3>4. Descripción para las casas de cobranza</h3>
        <div id="pb-desc-preview" class="desc-preview"><span>Se arma sola con los datos de la base.</span></div>
        <div class="field"><label for="pb-notes">Comentarios adicionales <small>(opcional)</small></label><textarea id="pb-notes" class="no-resize" rows="3" maxlength="600" placeholder="Ej.: la cartera incluye acuerdos de pago vigentes…"></textarea></div>
      </section>

      <div id="pb-error" class="offer-alert warn hidden" role="alert"></div>
      <div class="offer-actions" style="justify-content:flex-start">
        <button class="btn btn-navy" id="pb-submit" onclick="submitPublishDemo()">Enviar a revisión de B²GC</button>
        <button class="btn btn-ghost" onclick="navigate(null,'cartera')">Cancelar</button>
      </div>
    </div>`;
}

function bindPublishForm() {
  renderPublishDocs();
}

/* ----- Base: se lee y se muestran los datos (no editables) y la tabla por tipo ----- */
async function loadPublishBase(file) {
  const out = $("#pb-base-result");
  if (!file || !out) return;
  out.innerHTML = `<div class="offer-alert ok"><strong>Leyendo ${escapeHtml(file.name)}…</strong></div>`;
  try {
    const XLSX = await loadSheetJS();
    const isText = /\.(csv|txt)$/i.test(file.name);
    const wb = isText ? XLSX.read(await file.text(), { type: "string", raw: true }) : XLSX.read(await file.arrayBuffer(), { type: "array", cellDates: true });
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: "" });
    const result = parseBase(rows);
    if (!result) {
      pubDraft.base = null;
      out.innerHTML = `<div class="offer-alert warn"><strong>No reconocimos la base.</strong><span>Necesitamos al menos una columna de saldo. Descarga la plantilla para ver los encabezados.</span></div>`;
      renderPublishDocs();
      return;
    }
    if (result.pii) {
      pubDraft.base = null;
      out.innerHTML = `<div class="offer-alert warn"><strong>La base tiene columnas con datos personales</strong><span>(nombres, teléfonos, correos o direcciones). Anonimízala y vuelve a subirla (Ley 1581).</span></div>`;
      renderPublishDocs();
      return;
    }
    pubDraft.base = { file, result, summary: summarizeBase(result) };
    $("#pb-base-name").textContent = file.name;
    out.innerHTML = renderBaseSummary(pubDraft.base.summary);
    renderPublishDocs();
    renderDescPreview();
  } catch (e) {
    out.innerHTML = `<div class="offer-alert warn"><strong>No pudimos leer el archivo.</strong><span>${escapeHtml(e.message || String(e))}</span></div>`;
  }
}

/* Resumen de la base: totales, tabla dinámica por tipo, mora, ciudades */
function summarizeBase(result) {
  const { items, factor } = result;
  const money = v => v / factor; // en millones de pesos
  const byType = {};
  items.forEach(x => {
    const t = x.type || "Sin tipo";
    const g = byType[t] || (byType[t] = { obligations: 0, value: 0 });
    g.obligations++; g.value += money(x.balance);
  });
  const types = Object.entries(byType).sort((a, b) => b[1].value - a[1].value).map(([type, g]) => ({ type, ...g, avg: g.value / g.obligations }));
  const withMora = items.filter(x => isFinite(x.mora) && x.mora >= 0);
  const mora = MORA_BANDS.map(([label, lo, hi]) => [label, withMora.filter(x => x.mora >= lo && x.mora <= hi).length]);
  const cityCount = {};
  items.forEach(x => { const c = x.city || "Sin ciudad"; cityCount[c] = (cityCount[c] || 0) + 1; });
  const cities = Object.entries(cityCount).sort((a, b) => b[1] - a[1]);
  const fields = result.fields;
  // Obligaciones por rango de capital (en millones) y por cliente
  const RANGES = [["Menos de $1 M", 0, 1], ["$1 M a $5 M", 1, 5], ["$5 M a $20 M", 5, 20], ["Más de $20 M", 20, Infinity]];
  const ranges = RANGES.map(([label, lo, hi]) => [label, items.filter(x => money(x.balance) >= lo && money(x.balance) < hi).length]);
  const byDebtor = {};
  items.forEach(x => { if (x.debtor) byDebtor[x.debtor] = (byDebtor[x.debtor] || 0) + 1; });
  const counts = Object.values(byDebtor);
  const perClient = counts.length ? [["1 obligación", counts.filter(n => n === 1).length], ["2 obligaciones", counts.filter(n => n === 2).length], ["3 obligaciones", counts.filter(n => n === 3).length], ["4 o más", counts.filter(n => n >= 4).length]] : [];
  return {
    ranges, perClient,
    nominal: fields.nominal, debtors: fields.debtors || 0, obligations: fields.obligations, type: types[0]?.type === "Sin tipo" ? (types[1]?.type || "Otro") : (types[0]?.type || "Otro"),
    types, mora, cities, avgMora: withMora.length ? Math.round(withMora.reduce((s, x) => s + x.mora, 0) / withMora.length) : null,
    heat: typeof buildComposition === "function" ? buildComposition(items) : null
  };
}

function renderBaseSummary(s) {
  return `
    <div class="base-summary">
      <div class="report-kpi-grid">
        <div class="report-kpi"><span>Valor total nominal</span><strong>${fmtM(s.nominal)}</strong><small>Saldo a capital</small></div>
        <div class="report-kpi"><span>Obligaciones</span><strong>${fmtN(s.obligations)}</strong><small>Filas con saldo</small></div>
        <div class="report-kpi"><span>Deudores</span><strong>${s.debtors ? fmtN(s.debtors) : "—"}</strong><small>${s.debtors ? "Identificaciones distintas" : "Falta la columna de identificación"}</small></div>
        <div class="report-kpi"><span>Tipo predominante</span><strong>${escapeHtml(s.type)}</strong><small>${s.avgMora !== null ? `Mora promedio ${s.avgMora} días` : "Sin días de mora"}</small></div>
      </div>
      <div class="section-kicker" style="margin-top:14px">DISTRIBUCIÓN POR TIPO DE CRÉDITO</div>
      <div class="table-wrap"><table class="pivot-table"><thead><tr><th>Tipo</th><th>Obligaciones</th><th>% obligaciones</th><th>Valor</th><th>Promedio de capital</th></tr></thead><tbody>
        ${s.types.map(t => `<tr><td><strong>${escapeHtml(t.type)}</strong></td><td>${fmtN(t.obligations)}</td><td>${Math.round(t.obligations / s.obligations * 100)}%</td><td>${fmtM(t.value)}</td><td>${fmtM(t.avg)}</td></tr>`).join("")}
        <tr class="pivot-total"><td>Total</td><td>${fmtN(s.obligations)}</td><td>100%</td><td>${fmtM(s.nominal)}</td><td>${fmtM(s.nominal / s.obligations)}</td></tr>
      </tbody></table></div>
      <p class="field-hint">Estos datos salen de la base y no se pueden editar. Si algo no cuadra, corrige el archivo y vuelve a subirlo.</p>
    </div>`;
}

function renderDescPreview() {
  const box = $("#pb-desc-preview");
  if (!box) return;
  const s = pubDraft.base?.summary;
  box.innerHTML = s ? `<ul>${describePortfolio(s).map(t => `<li>${escapeHtml(t)}</li>`).join("")}</ul>` : `<span>Se arma sola con los datos de la base.</span>`;
}

function describePortfolio(s, params = {}) {
  const out = [
    `${fmtN(s.obligations)} obligaciones${s.debtors ? ` de ${fmtN(s.debtors)} deudores` : ""}.`,
    `Valor total nominal: ${fmtM(s.nominal)}.`,
    `Tipo predominante: ${s.type}${s.types.length > 1 ? ` (${s.types.slice(0, 3).map(t => `${t.type} ${Math.round(t.obligations / s.obligations * 100)}%`).join(", ")})` : ""}.`
  ];
  if (s.avgMora !== null) out.push(`Mora promedio de ${s.avgMora} días.`);
  const top = s.cities.filter(c => c[0] !== "Sin ciudad").slice(0, 3);
  if (top.length) out.push(`Ciudades principales: ${top.map(([c, n]) => `${c} (${Math.round(n / s.obligations * 100)}%)`).join(", ")}.`);
  if (params.state) out.push(`Estado de la cartera: ${params.state}.`);
  if (params.cutDate) out.push(`Fecha de corte: ${new Date(params.cutDate + "T12:00").toLocaleDateString("es-CO")}.`);
  return out;
}

/* ----- Documentos: checklist con un botón por documento ----- */
function renderPublishDocs() {
  const list = $("#pb-docs");
  if (!list) return;
  const profileCc = !!profileFor().rep;
  list.innerHTML = DR_DOCS.map(d => {
    const file = d.fromBase ? pubDraft.base?.file : pubDraft.docs[d.key];
    const ok = !!file || (d.fromProfile && profileCc && !pubDraft.docs[d.key]);
    const name = file ? `${file.name} · ${formatFileSize(file.size)}` : d.fromProfile && profileCc ? "Tomada de tu registro" : d.required ? "Falta" : "Opcional";
    return `<li class="${ok ? "ok" : d.required ? "missing" : ""}">
      <span class="dr-mark" aria-hidden="true">${ok ? "✓" : d.required ? "✕" : "○"}</span>
      <div class="dr-text"><strong>${d.label}${d.required ? "" : " <small>(opcional)</small>"}</strong><small>${d.hint}</small><em>${escapeHtml(name)}</em></div>
      <div class="dr-actions">
        ${d.template ? `<button type="button" class="btn-text" onclick="downloadSaleAuthorization()">Descargar formato</button>` : ""}
        ${d.fromBase ? `<button type="button" class="btn btn-ghost btn-small" onclick="$('#pb-base').click()">${file ? "Cambiar" : "Subir"}</button>`
          : `<input type="file" id="pbd-${d.key}" class="hidden-file-input" accept=".pdf,.xlsx,.xls,.csv,.docx,.doc,.zip,.png,.jpg,.jpeg" onchange="pickPublishDoc('${d.key}', this)">
             <button type="button" class="btn btn-ghost btn-small" onclick="$('#pbd-${d.key}').click()">${file ? "Cambiar" : d.fromProfile && profileCc ? "Reemplazar" : "Subir"}</button>`}
      </div>
    </li>`;
  }).join("");
}

function pickPublishDoc(key, input) {
  const file = input.files?.[0];
  if (!file) return;
  if (file.size > 500 * 1024 * 1024) { showToast("El archivo supera 500 MB."); return; }
  pubDraft.docs[key] = file;
  renderPublishDocs();
}

function missingDocs(draft = pubDraft) {
  const profileCc = !!profileFor().rep;
  return DR_DOCS.filter(d => d.required && !(d.fromBase ? draft.base : draft.docs[d.key] || (d.fromProfile && profileCc)));
}

function downloadSaleAuthorization() {
  const p = profileFor();
  const text = [
    "AUTORIZACIÓN DE VENTA DE CARTERA", "",
    `${appState.company}, NIT ${p.nit || "________"}, representada legalmente por ${p.rep || "________________"},`,
    "autoriza a B²GC Brokers a ofrecer en subasta la cartera descrita en la base de datos adjunta,",
    "y declara que es titular de la cartera o que está facultada para comercializarla.", "",
    "Fecha: ____________________", "", "Firma del representante legal: ____________________",
    "Cédula: ____________________", "", "Formato de prueba generado por B²GC Brokers."
  ].join("\n");
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url; a.download = "autorizacion-venta-cartera.txt";
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 500);
}

/* ----- Enviar a revisión ----- */
async function submitPublishDemo() {
  const err = m => { const b = $("#pb-error"); b.classList.remove("hidden"); b.innerHTML = `<strong>${escapeHtml(m)}</strong>`; b.scrollIntoView({ block: "nearest", behavior: "smooth" }); };
  const v = id => ($(id)?.value || "").trim();
  const params = { offeror: v("#pb-offeror"), state: v("#pb-state"), cutDate: v("#pb-cut"), currency: v("#pb-currency") };
  const modality = v("#pb-modality");
  const reserve = Number(v("#pb-reserve"));
  if (!pubDraft.base) return err("Sube la base de datos de la cartera.");
  if (!params.offeror) return err("Indica quién ofrece la cartera.");
  if (!params.state) return err("Indica el estado de la cartera.");
  if (!params.cutDate) return err("Indica la fecha de corte de la cartera.");
  if (!(reserve >= 0 && reserve <= 100)) return err("El precio mínimo de venta debe estar entre 0% y 100%.");
  const missing = missingDocs();
  if (missing.length) { renderPublishDocs(); return err(`Faltan documentos: ${missing.map(d => d.label).join("; ")}.`); }
  if (!confirm("¿Enviar la cartera a revisión?\n\nB²GC Brokers validará la información. Mientras esté en revisión puedes corregirla o eliminarla.\n\nCuando B²GC la publique ya no podrás modificarla ni eliminarla.")) return;

  if (appState.realMode) return realSubmitPublish(params, modality, reserve, v("#pb-notes"));
  const btn = $("#pb-submit");
  btn.disabled = true; btn.textContent = "Enviando…";
  const s = pubDraft.base.summary;
  const id = `LOTE-DEMO-${Date.now()}`;
  const docs = [];
  const save = async (key, label, file) => {
    try { await putFile(`dr:${id}:${key}`, file); } catch { }
    docs.push({ key, label, name: file.name, size: file.size, at: Date.now() });
  };
  await save("base", "Base de datos en Excel", pubDraft.base.file);
  for (const d of DR_DOCS) if (!d.fromBase && pubDraft.docs[d.key]) await save(d.key, d.label, pubDraft.docs[d.key]);
  if (!pubDraft.docs.cc && profileFor().rep) docs.push({ key: "cc", label: "Cédula del representante legal", name: "Cédula del registro", size: 0, fromProfile: true, at: Date.now() });
  const notes = v("#pb-notes");
  const p = {
    id, stage: "revision", createdAt: Date.now(), vendedor: appState.company,
    title: `Cartera de ${s.type.toLowerCase()}`, type: s.type, modality, nominal: s.nominal, debtors: s.debtors || s.obligations, obligations: s.obligations, reserve,
    description: [...describePortfolio(s, params), ...(notes ? [notes] : [])].join("\n"),
    params, docs,
    composition: { ...(s.heat || {}), types: s.types.map(t => [t.type, t.obligations, t.value]), mora: s.mora, cities: s.cities.slice(0, 8), ranges: s.ranges, perClient: s.perClient },
    history: [{ at: Date.now(), by: appState.company, text: "Cartera subida a la plataforma y enviada a revisión." }],
    startsAt: null, endsAt: null
  };
  appState.demoPortfolios = [...(appState.demoPortfolios || []), p];
  addDemoPortfolio(p);
  p.ref = lotRefs[id];
  saveDemoState();
  scopeDemoData();
  notify("admin", `${appState.company} envió ${refOf(id)} a revisión.`, null);
  showToast(`${refOf(id)} enviada a revisión. B²GC Brokers la validará y fijará la fecha de la subasta.`);
  navigate(null, "cartera");
}

/* =========================================================
   CORREGIR O ELIMINAR (vendedor en revisión · admin siempre)
   ========================================================= */
const demoPortfolio = id => appState.realMode ? realPortfolioView(id) : (appState.demoPortfolios || []).find(p => p.id === id);

function openPortfolioEdit(id, asAdmin = false) {
  const p = demoPortfolio(id);
  if (!p) return;
  if (!asAdmin && p.stage !== "revision") { showToast("La cartera ya fue publicada: no se puede modificar ni eliminar."); return; }
  $("#pub-modal")?.remove();
  const el = document.createElement("div");
  el.id = "pub-modal";
  el.className = "offer-overlay";
  el.innerHTML = `
    <div class="offer-modal pub-modal">
      <button class="detail-close" type="button" onclick="$('#pub-modal').remove()">×</button>
      <div class="meta-line">${refOf(id)} · ${p.stage === "revision" ? "En revisión" : "Publicada"}</div>
      <h2>${asAdmin ? "Corregir la publicación" : "Gestionar la cartera"}</h2>
      <p>Los datos de la base (valor, deudores, obligaciones y tipo) no se editan. ${asAdmin ? "Los cambios quedan en el historial y se avisan a la entidad vendedora." : "Cada cambio queda en el historial."}</p>
      <div class="form-grid">
        <div class="field"><label>¿Quién ofrece la cartera?</label><select id="pe-offeror">${OFFEROR_OPTIONS.map(o => `<option ${p.params?.offeror === o ? "selected" : ""}>${o}</option>`).join("")}</select></div>
        <div class="field"><label>Estado de la cartera</label><select id="pe-state">${PORTFOLIO_STATES.map(o => `<option ${p.params?.state === o ? "selected" : ""}>${o}</option>`).join("")}</select></div>
        <div class="field"><label>Fecha de corte</label><input id="pe-cut" type="date" value="${escapeHtml(p.params?.cutDate || "")}"></div>
        <div class="field"><label>Moneda</label><select id="pe-currency">${CURRENCIES.map(([v, l]) => `<option value="${v}" ${p.params?.currency === v ? "selected" : ""}>${l}</option>`).join("")}</select></div>
        <div class="field"><label>Tipo de subasta</label><select id="pe-modality">${AUCTION_TYPES.map(o => `<option ${p.modality === o ? "selected" : ""}>${o}</option>`).join("")}</select></div>
        <div class="field"><label>Precio mínimo de venta (%)</label><input id="pe-reserve" type="number" min="0" max="100" step="0.1" value="${p.reserve}"></div>
      </div>
      <div class="section-kicker">DOCUMENTOS</div>
      <ul class="dr-checklist compact">${DR_DOCS.filter(d => !d.fromBase).map(d => {
        const doc = p.docs?.find(x => x.key === d.key);
        return `<li class="${doc ? "ok" : d.required ? "missing" : ""}"><span class="dr-mark">${doc ? "✓" : d.required ? "✕" : "○"}</span>
          <div class="dr-text"><strong>${d.label}</strong><em>${doc ? escapeHtml(doc.name) : "Falta"}</em></div>
          <div class="dr-actions"><input type="file" id="ped-${d.key}" class="hidden-file-input" onchange="replacePortfolioDoc('${id}','${d.key}',this,${asAdmin})">
            <button type="button" class="btn btn-ghost btn-small" onclick="$('#ped-${d.key}').click()">${doc ? "Reemplazar" : "Subir"}</button></div></li>`;
      }).join("")}</ul>
      <div class="op-log"><div class="meta-line"><strong>Historial de cambios</strong></div>${(p.history || []).slice().reverse().map(h => `<div><small>${new Date(h.at).toLocaleString("es-CO")} · ${escapeHtml(h.by || "")}</small><span>${escapeHtml(h.text)}</span></div>`).join("")}</div>
      <div class="offer-actions" style="justify-content:space-between">
        <button class="btn btn-danger-soft" onclick="deletePortfolio('${id}', ${asAdmin})">${asAdmin ? "Eliminar publicación" : "Cancelar operación y eliminar"}</button>
        <button class="btn btn-navy" onclick="savePortfolioEdit('${id}', ${asAdmin})">Guardar cambios</button>
      </div>
    </div>`;
  document.body.appendChild(el);
}

function savePortfolioEdit(id, asAdmin) {
  if (appState.realMode) return realSavePortfolioEdit(id, asAdmin);
  const p = demoPortfolio(id);
  if (!p) return;
  const v = s => ($(s)?.value || "").trim();
  const next = { offeror: v("#pe-offeror"), state: v("#pe-state"), cutDate: v("#pe-cut"), currency: v("#pe-currency") };
  const modality = v("#pe-modality"), reserve = Number(v("#pe-reserve"));
  if (!(reserve >= 0 && reserve <= 100)) { showToast("El precio mínimo debe estar entre 0% y 100%."); return; }
  const labels = { offeror: "quién ofrece", state: "estado", cutDate: "fecha de corte", currency: "moneda" };
  const changes = Object.keys(next).filter(k => (p.params?.[k] || "") !== next[k]).map(k => `${labels[k]}: ${p.params?.[k] || "—"} → ${next[k]}`);
  if (modality !== p.modality) changes.push(`tipo de subasta: ${p.modality} → ${modality}`);
  if (reserve !== Number(p.reserve)) changes.push(`precio mínimo: ${p.reserve}% → ${reserve}%`);
  if (!changes.length) { showToast("No hay cambios por guardar."); return; }
  p.params = next; p.modality = modality; p.reserve = reserve;
  logPortfolio(p, asAdmin ? "B²GC Brokers" : appState.company, `Corrección: ${changes.join("; ")}.`);
  if (asAdmin) notify(p.vendedor, `B²GC Brokers corrigió ${refOf(id)}: ${changes.join("; ")}.`, { page: "cartera" });
  persistPortfolios();
  $("#pub-modal")?.remove();
  showToast("Cambios guardados.");
  asAdmin ? renderAdmin() : rerenderCurrent();
}

async function replacePortfolioDoc(id, key, input, asAdmin) {
  if (appState.realMode) return realReplacePortfolioDoc(id, key, input, asAdmin);
  const p = demoPortfolio(id);
  const file = input.files?.[0];
  if (!p || !file) return;
  try { await putFile(`dr:${id}:${key}`, file); } catch { }
  const d = DR_DOCS.find(x => x.key === key);
  p.docs = [...(p.docs || []).filter(x => x.key !== key), { key, label: d.label, name: file.name, size: file.size, at: Date.now() }];
  logPortfolio(p, asAdmin ? "B²GC Brokers" : appState.company, `Documento ${d.label}: ${file.name}.`);
  persistPortfolios();
  openPortfolioEdit(id, asAdmin);
  showToast("Documento actualizado.");
}

function deletePortfolio(id, asAdmin) {
  if (appState.realMode) return realDeletePortfolio(id, asAdmin);
  const p = demoPortfolio(id);
  if (!p) return;
  if (!asAdmin && p.stage !== "revision") { showToast("La cartera ya fue publicada: no se puede eliminar."); return; }
  if (!confirm(`¿Eliminar ${refOf(id)}?\n\nSe retira de la plataforma. El registro de la eliminación queda en el historial de B²GC Brokers.`)) return;
  appState.portfolioAudit = [...(appState.portfolioAudit || []), { id, ref: refOf(id), vendedor: p.vendedor, at: Date.now(), by: asAdmin ? "B²GC Brokers" : appState.company, text: `Cartera eliminada (${p.stage === "revision" ? "en revisión" : "publicada"}).`, history: p.history }];
  appState.demoPortfolios = appState.demoPortfolios.filter(x => x.id !== id);
  if (asAdmin) notify(p.vendedor, `B²GC Brokers eliminó la publicación ${refOf(id)}.`, { page: "cartera" });
  else notify("admin", `${appState.company} eliminó ${refOf(id)} mientras estaba en revisión.`);
  persistPortfolios();
  $("#pub-modal")?.remove();
  showToast(`${refOf(id)} eliminada.`);
  asAdmin ? renderAdmin() : rerenderCurrent();
}

function logPortfolio(p, by, text) {
  p.history = [...(p.history || []), { at: Date.now(), by, text }];
}

function persistPortfolios() {
  saveDemoState();
  reloadDemoPortfolios();
}

/* =========================================================
   ADMIN: carteras por publicar
   ========================================================= */
function renderAdminPortfolios(shell) {
  const all = appState.demoPortfolios || [];
  const review = all.filter(p => p.stage === "revision");
  const published = all.filter(p => p.stage !== "revision");
  shell.innerHTML = `
    ${adminHeader()}
    <main class="admin-main">
      <div class="section-kicker">PUBLICACIÓN DE OFERTAS</div>
      <h2 class="admin-h2">Carteras por publicar</h2>
      <p class="admin-sub">Valida la información y los documentos que subió la entidad vendedora. Al publicar fijas en el calendario la fecha y hora de la subasta en vivo (1 hora). Desde ese momento la entidad ya no puede modificar ni eliminar la cartera.</p>
      <div class="card">${review.length ? `<div class="table-wrap"><table><thead><tr>
        <th>Referencia</th><th>Entidad vendedora</th><th>Tipo</th><th>Valor nominal</th><th>Estado / corte</th><th>Documentos</th><th>Precio mínimo</th><th></th></tr></thead><tbody>
        ${review.map(p => {
          const missing = DR_DOCS.filter(d => d.required && !p.docs?.some(x => x.key === d.key));
          return `<tr>
            <td><strong>${refOf(p.id)}</strong><br><small style="color:var(--muted-2)">Subida ${new Date(p.createdAt).toLocaleString("es-CO")}</small></td>
            <td>${escapeHtml(p.vendedor)}<br><small style="color:var(--muted-2)">${escapeHtml(p.params?.offeror || "")}</small></td>
            <td>${escapeHtml(p.type)}</td><td>${fmtM(Number(p.nominal))} ${p.params?.currency === "USD" ? "<small>USD</small>" : ""}</td>
            <td>${escapeHtml(p.params?.state || "—")}<br><small>${p.params?.cutDate ? new Date(p.params.cutDate + "T12:00").toLocaleDateString("es-CO") : ""}</small></td>
            <td>${missing.length ? `<span class="badge badge-red">Faltan ${missing.length}</span>` : `<span class="badge badge-green">Completos</span>`} <button class="btn-text" onclick="openPortfolioDocs('${p.id}')">Ver</button></td>
            <td>${p.reserve}%</td>
            <td><div class="decision-actions"><button class="btn btn-ghost btn-small" onclick="openPortfolioEdit('${p.id}', true)">Corregir</button>
              <button class="btn btn-navy btn-small" onclick="openPublishSchedule('${p.id}')">Publicar</button></div></td>
          </tr>`;
        }).join("")}</tbody></table></div>`
        : `<div class="page-placeholder" style="margin:22px"><strong>No hay carteras en revisión</strong><span>Cuando una entidad vendedora envíe una cartera aparecerá aquí.</span></div>`}</div>

      <div class="card" style="margin-top:18px"><div class="card-header"><div><h3>Carteras publicadas</h3><p>Fecha de la subasta en vivo y estado</p></div></div>
        ${published.length ? `<div class="table-wrap"><table><thead><tr><th>Referencia</th><th>Entidad vendedora</th><th>Subasta en vivo</th><th>Estado</th><th></th></tr></thead><tbody>
          ${published.map(p => `<tr><td><strong>${refOf(p.id)}</strong></td><td>${escapeHtml(p.vendedor)}</td><td>${fmtStart(p.id)}</td>
            <td><span class="state-chip ${auctionState(p.id)}">${AUCTION_STATE_LABEL[auctionState(p.id)]}</span></td>
            <td><button class="btn btn-ghost btn-small" onclick="openPortfolioEdit('${p.id}', true)">Corregir o eliminar</button></td></tr>`).join("")}
        </tbody></table></div>` : `<div class="page-placeholder" style="margin:22px"><strong>Aún no hay carteras publicadas desde el demo</strong></div>`}</div>

      ${(appState.portfolioAudit || []).length ? `<div class="card" style="margin-top:18px"><div class="card-header"><div><h3>Carteras eliminadas</h3><p>El historial se conserva para evitar intenciones maliciosas</p></div></div>
        <div class="op-log" style="margin:0 22px 22px">${appState.portfolioAudit.slice().reverse().map(a => `<div><small>${new Date(a.at).toLocaleString("es-CO")} · ${escapeHtml(a.by)}</small><span>${escapeHtml(a.ref)} de ${escapeHtml(a.vendedor)}: ${escapeHtml(a.text)}</span></div>`).join("")}</div></div>` : ""}
      ${renderAdminNotices()}
    </main>`;
  startCountdowns();
}

function renderAdminNotices() {
  const list = loadNotifs().filter(n => n.to === "admin").sort((a, b) => b.at - a.at).slice(0, 15);
  if (!list.length) return "";
  return `<div class="card" style="margin-top:18px"><div class="card-header"><div><h3>Avisos para B²GC Brokers</h3><p>Envíos a revisión, cambios de representante e inconvenientes reportados</p></div></div>
    <div class="op-log" style="margin:0 22px 22px">${list.map(n => `<div><small>${new Date(n.at).toLocaleString("es-CO")}</small><span>${escapeHtml(n.text)}</span></div>`).join("")}</div></div>`;
}

async function openPortfolioDocs(id) {
  const p = demoPortfolio(id);
  if (!p) return;
  $("#pub-modal")?.remove();
  const el = document.createElement("div");
  el.id = "pub-modal";
  el.className = "offer-overlay";
  el.innerHTML = `
    <div class="offer-modal pub-modal">
      <button class="detail-close" type="button" onclick="$('#pub-modal').remove()">×</button>
      <div class="meta-line">${refOf(id)} · ${escapeHtml(p.vendedor)}</div>
      <h2>Documentos de la cartera</h2>
      <ul class="dr-checklist compact">${DR_DOCS.map(d => {
        const doc = p.docs?.find(x => x.key === d.key);
        return `<li class="${doc ? "ok" : d.required ? "missing" : ""}"><span class="dr-mark">${doc ? "✓" : d.required ? "✕" : "○"}</span>
          <div class="dr-text"><strong>${d.label}</strong><em>${doc ? escapeHtml(doc.name) : "Falta"}</em></div>
          <div class="dr-actions">${doc && !doc.fromProfile ? `<button class="btn btn-ghost btn-small" onclick="downloadStoredDoc('${id}','${d.key}')">Descargar</button>` : ""}</div></li>`;
      }).join("")}</ul>
      <div class="summary-block"><div class="meta-line">Descripción</div><ul class="desc-list">${String(p.description || "").split("\n").filter(Boolean).map(t => `<li>${escapeHtml(t)}</li>`).join("")}</ul></div>
    </div>`;
  document.body.appendChild(el);
}

async function downloadStoredDoc(lotId, key) {
  const lot = lotById(lotId);
  const doc = (lot?.docs || demoPortfolio(lotId)?.docs || []).find(d => d.key === key);
  let blob = null;
  try { blob = await getFile(`dr:${lotId}:${key}`); } catch { }
  if (!blob) { showToast("Este archivo no está guardado en este navegador."); return; }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = doc?.name || `${key}`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast(`Descarga preparada: ${doc?.name || key}`);
}

function openPublishSchedule(id) {
  const p = demoPortfolio(id);
  if (!p) return;
  const missing = DR_DOCS.filter(d => d.required && !p.docs?.some(x => x.key === d.key));
  const local = d => new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
  const tomorrow = new Date(Date.now() + DAY); tomorrow.setHours(10, 0, 0, 0);
  $("#pub-modal")?.remove();
  const el = document.createElement("div");
  el.id = "pub-modal";
  el.className = "offer-overlay";
  el.innerHTML = `
    <div class="offer-modal pub-modal">
      <button class="detail-close" type="button" onclick="$('#pub-modal').remove()">×</button>
      <div class="meta-line">${refOf(id)} · ${escapeHtml(p.vendedor)}</div>
      <h2>Publicar y programar la subasta</h2>
      <p>${escapeHtml(p.title)} · ${fmtM(Number(p.nominal))} · precio base ${p.reserve}%</p>
      ${missing.length ? `<div class="offer-alert warn"><strong>Faltan documentos obligatorios</strong><span>${missing.map(d => d.label).join("; ")}. No se puede publicar sin ellos.</span></div>` : ""}
      <label class="offer-field"><span>Fecha y hora de la subasta en vivo</span><input id="ps-start" type="datetime-local" value="${local(tomorrow)}" min="${local(new Date())}"></label>
      <div class="ps-quick">Atajos para pruebas:
        <button type="button" class="btn-text" onclick="$('#ps-start').value='${local(new Date(Date.now() + 2 * 6e4))}'">en 2 minutos</button> ·
        <button type="button" class="btn-text" onclick="$('#ps-start').value='${local(new Date(Date.now() + 60 * 6e4))}'">en 1 hora</button></div>
      <div class="offer-alert ok"><strong>La subasta dura 1 hora</strong><span>Si entra una oferta en los últimos 3 minutos, el cierre se extiende 3 minutos más. Antes de esa hora la cartera queda publicada para presentación y análisis.</span></div>
      <div class="offer-alert warn"><strong>Al publicarla</strong><span>Avisamos a ${escapeHtml(p.vendedor)} que la cartera ya no se puede modificar ni eliminar.</span></div>
      <div class="offer-actions">
        <button class="btn btn-ghost" onclick="$('#pub-modal').remove()">Cancelar</button>
        <button class="btn btn-navy" ${missing.length ? "disabled" : ""} onclick="publishPortfolio('${id}')">Publicar cartera</button>
      </div>
    </div>`;
  document.body.appendChild(el);
}

function publishPortfolio(id) {
  if (appState.realMode) return realPublishPortfolio(id);
  const p = demoPortfolio(id);
  const start = Date.parse($("#ps-start")?.value || "");
  if (!p || !isFinite(start)) { showToast("Elige la fecha y hora de la subasta."); return; }
  if (start < Date.now() - 6e4) { showToast("La fecha de la subasta debe ser futura."); return; }
  p.stage = "publicada";
  p.startsAt = start;
  p.endsAt = start + LIVE_DURATION;
  p.publishedAt = Date.now();
  logPortfolio(p, "B²GC Brokers", `Publicada. Subasta en vivo: ${new Date(start).toLocaleString("es-CO")} (1 hora).`);
  notify(p.vendedor, `B²GC Brokers publicó ${refOf(id)}. Subasta en vivo: ${fmtStart(id)}. Desde ahora la cartera no se puede modificar ni eliminar.`, { page: "cartera", lot: id });
  persistPortfolios();
  $("#pub-modal")?.remove();
  showToast(`${refOf(id)} publicada. Ya la ven las casas de cobranza.`);
  renderAdmin();
}

/* =========================================================
   CASAS DE COBRANZA APROBADAS PARA OFERTAR
   ========================================================= */
const participationOf = lotId => (appState.participation || {})[lotId] || {};

/* Los postores de los datos de ejemplo ya fueron aprobados por el vendedor */
function participationStatus(lotId, company = appState.company) {
  if (appState.realMode) return realParticipation(lotId, company)?.status || null; // el servidor lo vuelve a validar al ofertar
  const st = participationOf(lotId)[company];
  if (st) return st;
  if (demoBids.some(b => b.lotId === lotId && b.buyer === company)) return "aprobada";
  return null;
}

/* Para participar: aceptar el NDA, subir el LOI firmado y el recibo de pago de la póliza de seriedad */
function requestParticipation(lotId) {
  const lot = lotById(lotId);
  if (!lot) return;
  closeOfferModal();
  $("#pub-modal")?.remove();
  const el = document.createElement("div");
  el.id = "pub-modal";
  el.className = "offer-overlay";
  el.innerHTML = `
    <div class="offer-modal pub-modal">
      <button class="detail-close" type="button" onclick="$('#pub-modal').remove()">×</button>
      <div class="meta-line">${refOf(lotId)} · ${escapeHtml(lot.title)}</div>
      <h2>Solicitar participar en la subasta</h2>
      <p>La entidad vendedora revisa tu solicitud y te aprueba para ofertar. Entregar estos documentos no garantiza la participación.</p>
      <label class="consent"><input type="checkbox" id="rp-nda"><span>Acepto el acuerdo de confidencialidad (NDA) sobre la información de esta cartera.</span></label>
      <ul class="dr-checklist compact">
        <li><span class="dr-mark">1</span><div class="dr-text"><strong>Carta de intención (LOI) firmada *</strong><small>Descarga el formato, fírmalo y súbelo.</small><em id="rp-loi-name">Falta</em></div>
          <div class="dr-actions"><button type="button" class="btn-text" onclick="downloadLoiTemplate('${lotId}')">Formato</button>
          <input type="file" id="rp-loi" class="hidden-file-input" accept=".pdf,.png,.jpg,.jpeg" onchange="$('#rp-loi-name').textContent=this.files[0]?.name||'Falta'">
          <button type="button" class="btn btn-ghost btn-small" onclick="$('#rp-loi').click()">Subir</button></div></li>
        <li><span class="dr-mark">2</span><div class="dr-text"><strong>Recibo de pago de la póliza de seriedad de la oferta *</strong><small>Sin el recibo no puedes continuar.</small><em id="rp-pol-name">Falta</em></div>
          <div class="dr-actions"><input type="file" id="rp-pol" class="hidden-file-input" accept=".pdf,.png,.jpg,.jpeg" onchange="$('#rp-pol-name').textContent=this.files[0]?.name||'Falta'">
          <button type="button" class="btn btn-ghost btn-small" onclick="$('#rp-pol').click()">Subir</button></div></li>
      </ul>
      <div id="rp-error" class="offer-alert warn hidden" role="alert"></div>
      <div class="offer-actions">
        <button class="btn btn-ghost" onclick="$('#pub-modal').remove()">Cancelar</button>
        <button class="btn btn-navy" onclick="submitParticipation('${lotId}')">Enviar solicitud</button>
      </div>
    </div>`;
  document.body.appendChild(el);
}

function downloadLoiTemplate(lotId) {
  const text = ["CARTA DE INTENCIÓN (LOI)", "", `${appState.company} manifiesta su intención de participar en la subasta de la cartera ${refOf(lotId)}`,
    "publicada a través de B²GC Brokers, y se compromete a ofertar de buena fe.", "", "Firma del representante legal: ____________________", "Fecha: ____________", "", "Formato de prueba generado por B²GC Brokers."].join("\n");
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url; a.download = `LOI-${refOf(lotId)}.txt`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 500);
}

async function submitParticipation(lotId) {
  const lot = lotById(lotId);
  const err = m => { const b = $("#rp-error"); b.classList.remove("hidden"); b.innerHTML = `<strong>${escapeHtml(m)}</strong>`; };
  const loi = $("#rp-loi")?.files?.[0], pol = $("#rp-pol")?.files?.[0];
  if (!$("#rp-nda")?.checked) return err("Debes aceptar el acuerdo de confidencialidad (NDA).");
  if (!loi) return err("Sube la carta de intención (LOI) firmada.");
  if (!pol) return err("Adjunta el recibo de pago de la póliza de seriedad de la oferta.");
  if (appState.realMode) return realSubmitParticipation(lotId, loi, pol);
  const base = `part:${lotId}:${appState.company}`;
  try { await putFile(`${base}:loi`, loi); await putFile(`${base}:poliza`, pol); } catch { }
  appState.participation = appState.participation || {};
  appState.participation[lotId] = { ...participationOf(lotId), [appState.company]: "pendiente" };
  appState.participationDocs = { ...(appState.participationDocs || {}), [`${lotId}|${appState.company}`]: { nda: Date.now(), loi: loi.name, poliza: pol.name } };
  saveDemoState();
  notify(lot.vendedor, `${appState.company} pidió autorización para ofertar en ${refOf(lotId)} (NDA aceptado, LOI y póliza adjuntos).`, { page: "oportunidades" });
  $("#pub-modal")?.remove();
  showToast("Solicitud enviada. La entidad vendedora debe aprobarte antes de que puedas ofertar.");
}

async function downloadParticipationDoc(lotId, company, key) {
  let blob = null;
  try { blob = await getFile(`part:${lotId}:${company}:${key}`); } catch { }
  if (!blob) { showToast("El archivo no está guardado en este navegador."); return; }
  const docs = (appState.participationDocs || {})[`${lotId}|${company}`] || {};
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = docs[key] || key;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function decideParticipation(lotId, company, status) {
  appState.participation = appState.participation || {};
  appState.participation[lotId] = { ...participationOf(lotId), [company]: status };
  saveDemoState();
  notify(company, status === "aprobada"
    ? `${appState.company} te aprobó para ofertar en ${refOf(lotId)}.`
    : `${appState.company} no aprobó tu participación en ${refOf(lotId)}.`, { lot: lotId });
  showToast(status === "aprobada" ? `${company} aprobada para ofertar.` : `${company} no fue aprobada.`);
  rerenderCurrent();
}

function renderParticipationRequests() {
  if (appState.realMode) return renderRealParticipationRequests();
  const rows = originatorLots.flatMap(l => Object.entries(participationOf(l.id)).map(([company, status]) => ({ lot: l, company, status })));
  return `
    <div class="card page-card" style="margin-top:18px">
      <h2>Solicitudes para ofertar</h2>
      <p>Las casas de cobranza solo pueden ofertar en tus subastas después de que las apruebes.</p>
      ${rows.length ? `<div class="table-wrap page-table"><table>
        <thead><tr><th>Referencia del proceso</th><th>Casa de cobranza</th><th>NDA, LOI y póliza</th><th>Estado</th><th></th></tr></thead>
        <tbody>${rows.map(r => { const d = (appState.participationDocs || {})[`${r.lot.id}|${r.company}`]; return `<tr>
          <td><strong>${refOf(r.lot.id)}</strong></td><td>${escapeHtml(r.company)}</td>
          <td>${d ? `<span class="badge badge-green">NDA aceptado</span> <button class="btn-text" onclick="downloadParticipationDoc('${r.lot.id}','${escapeHtml(r.company)}','loi')">LOI</button> · <button class="btn-text" onclick="downloadParticipationDoc('${r.lot.id}','${escapeHtml(r.company)}','poliza')">Póliza</button>` : "—"}</td>
          <td><span class="badge ${r.status === "aprobada" ? "badge-green" : r.status === "rechazada" ? "badge-red" : "badge-gold"}">${{ aprobada: "Aprobada", rechazada: "No aprobada", pendiente: "Pendiente" }[r.status]}</span></td>
          <td>${r.status === "pendiente" ? `<div class="decision-actions"><button class="btn btn-blue-soft btn-small" onclick="decideParticipation('${r.lot.id}','${escapeHtml(r.company)}','aprobada')">Aprobar</button>
            <button class="btn btn-danger-soft btn-small" onclick="decideParticipation('${r.lot.id}','${escapeHtml(r.company)}','rechazada')">No aprobar</button></div>` : ""}</td>
        </tr>`; }).join("")}</tbody></table></div>`
        : `<div class="page-placeholder"><strong>Sin solicitudes por ahora</strong><span>Cuando una casa de cobranza pida participar en una de tus subastas, la apruebas aquí.</span></div>`}
    </div>`;
}

/* =========================================================
   REGLAS DE LA PUJA, EXTENSIÓN Y ADJUDICACIÓN AUTOMÁTICA
   ========================================================= */
/* Devuelve el error o null. La puja debe ser ≥ precio base y mayor que la última. */
function bidRuleError(lot, percent) {
  const base = reserveOf(lot.id);
  const top = topBid(lot.id);
  if (!(percent >= 0.1 && percent <= 100)) return "El porcentaje debe estar entre 0,1% y 100%.";
  if (percent < base) return `Tu oferta (${percent}%) está por debajo del precio base de ${base}% (${pctMoney(lot, base)}). Súbela e intenta de nuevo.`;
  if (top && percent <= top.percent) return `Tu oferta debe superar la última puja (${top.percent}% · ${pctMoney(lot, top.percent)}). No se aceptan ofertas iguales ni menores.`;
  return null;
}

/* Oferta de último minuto: el cierre se corre para que los demás puedan responder */
function extendIfLastMinute(lot) {
  const p = lotProfiles[lot.id];
  if (!p) return false;
  const left = p.endsAt - Date.now();
  if (left > 0 && left < EXTENSION_WINDOW) {
    p.endsAt = Date.now() + EXTENSION_WINDOW;
    appState.auctionEnds = { ...(appState.auctionEnds || {}), [lot.id]: p.endsAt };
    return true;
  }
  return false;
}

/* Al cerrar la subasta, la plataforma adjudica sola la mejor oferta y avisa a las dos partes */
function runAuctionAutomation() {
  if (appState.realMode || appState.qaRunning) return;
  appState.autoClosed = appState.autoClosed || {};
  let changed = false;
  lots.forEach(lot => {
    if (appState.autoClosed[lot.id] || lot.stage) return;
    const p = lotProfiles[lot.id];
    if (!p || !isFinite(p.endsAt) || Date.now() < p.endsAt || operationForLot(lot.id)) return;
    const best = bidsFor(lot.id).find(b => b.decision !== "Rechazada" && b.percent >= reserveOf(lot.id));
    // Reporte para la plataforma: casas de cobranza aprobadas que no pujaron
    const bidders = new Set(bidsFor(lot.id).map(b => b.buyer));
    const silent = Object.entries(participationOf(lot.id)).filter(([c, st]) => st === "aprobada" && !bidders.has(c)).map(([c]) => c);
    if (silent.length) notify("admin", `Subasta ${refOf(lot.id)} cerrada: ${silent.length} ${silent.length === 1 ? "casa de cobranza aprobada no pujó" : "casas de cobranza aprobadas no pujaron"} (${silent.join(", ")}).`, null, `silent:${lot.id}`);
    if (!best) {
      appState.autoClosed[lot.id] = "desierta";
      notify(lot.vendedor, `La subasta de ${refOf(lot.id)} cerró sin ofertas válidas (desierta).`, { lot: lot.id }, `desierta:${lot.id}`);
      changed = true;
      return;
    }
    const res = adjudicateOffer(best.id, true);
    if (res.ok) {
      appState.autoClosed[lot.id] = res.op.id;
      notify(lot.vendedor, `${refOf(lot.id)} se adjudicó automáticamente a ${best.buyer} por ${best.percent}% (${pctMoney(lot, best.percent)}). Sigue el cierre.`, { page: "cierre", op: res.op.id }, `adj-v:${lot.id}`);
      notify(best.buyer, `¡Ganaste la subasta de ${refOf(lot.id)} con ${best.percent}%! Entra a Cierre de operaciones: te toca firmar el contrato de cesión.`, { page: "cierre", op: res.op.id }, `adj-c:${lot.id}`);
      bidsFor(lot.id).filter(b => b.buyer !== best.buyer && !b.demo).map(b => b.buyer).filter((v, i, a) => a.indexOf(v) === i)
        .forEach(buyer => notify(buyer, `La subasta de ${refOf(lot.id)} cerró y se adjudicó a otra oferta.`, { lot: lot.id }, `adj-x:${lot.id}:${buyer}`));
      changed = true;
    }
  });
  if (changed) { saveDemoState(); syncLotStatuses(); }
  return changed;
}

/* Revisa cada pocos segundos si alguna subasta terminó */
setInterval(() => {
  if (!appState.loggedIn || appState.realMode) return;
  if (runAuctionAutomation()) { buildSidebar(); if (!$("#offer-overlay, #op-overlay, #pub-modal")) rerenderCurrent(); }
}, 5000);

/* Avisos de "te superaron" para la casa de cobranza */
function notifyOutbid(lot, newBuyer) {
  const prevOwners = [...new Set(bidsFor(lot.id).filter(b => b.buyer !== newBuyer).map(b => b.buyer))];
  prevOwners.forEach(buyer => notify(buyer, `Te superaron en ${refOf(lot.id)}: la oferta más alta ahora es ${topBid(lot.id)?.percent}%.`, { page: "subastas", lot: lot.id }));
}
function notifyBidChanges() { renderBell?.(); }
