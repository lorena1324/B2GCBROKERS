/* =========================================================
   B²GC BROKERS — CUENTA.JS
   · Mi empresa: datos básicos de la empresa, representante
     legal vigente y anteriores, cuenta bancaria para recibir
     pagos y botón para salir de la plataforma.
   · Avisos: campana con las notificaciones de cada empresa
     (te superaron, vas ganando, adjudicación, pasos del cierre,
     inconvenientes reportados…).

   ⚠ DEMO: los datos viven en este navegador. En el modo real la
   ficha se lee de Supabase y los cambios los aprueba B²GC.
   ========================================================= */

const PROFILES_KEY = "b2gc_profiles_v1";
const NOTIFS_KEY = "b2gc_notifications_v1";

const PROFILE_DEFAULTS = {
  "Banco Demo S.A.": {
    nit: "860.000.001-1", rep: "María Fernanda Ruiz", repId: "52.100.200", email: "vendedor@demo.b2gc.co", phone: "3001234567", city: "Bogotá",
    repHistory: [{ name: "Jorge Andrés Salcedo", until: "2025-06-30T00:00:00.000Z" }],
    bank: { bank: "Banco Davivienda", type: "Corriente empresarial", number: "0045-6999-1234", holderNit: "860.000.001-1" }
  },
  "Casa de Cobranza Demo S.A.S.": {
    nit: "901.000.002-2", rep: "Andrés Felipe Mora", repId: "80.300.400", email: "comprador@demo.b2gc.co", phone: "3109876543", city: "Medellín",
    repHistory: [], bank: null
  }
};

function loadProfiles() {
  try { return JSON.parse(localStorage.getItem(PROFILES_KEY) || "{}"); } catch { return {}; }
}

/* Ficha de una empresa: guardada > empresa registrada en este navegador > ejemplo */
function profileFor(company = appState.company) {
  const saved = loadProfiles()[company];
  if (saved) return saved;
  const local = typeof loadCompanies === "function" && loadCompanies().find(c => c.name === company);
  if (local) return { nit: local.nit, rep: local.contactName, repId: "", email: local.user?.email || local.email, phone: local.phone, city: local.city, repHistory: local.repHistory || [], bank: null };
  if (appState.realMode && real.company?.name === company) {
    const c = real.company;
    return { nit: c.nit, rep: c.contact_name, repId: "", email: c.email, phone: c.phone, city: c.city, repHistory: [], bank: null, readOnly: true };
  }
  return JSON.parse(JSON.stringify(PROFILE_DEFAULTS[company] || { nit: "—", rep: "—", email: appState.userEmail, phone: "", city: "", repHistory: [], bank: null }));
}

function saveProfile(company, profile) {
  const all = loadProfiles();
  all[company] = profile;
  localStorage.setItem(PROFILES_KEY, JSON.stringify(all));
  // Si la empresa se registró en este navegador, su solicitud también refleja el cambio
  if (typeof loadCompanies === "function") {
    const list = loadCompanies();
    const c = list.find(x => x.name === company);
    if (c) { c.contactName = profile.rep; c.phone = profile.phone; c.repHistory = profile.repHistory; saveCompanies(list); }
  }
}

function renderProfilePage() {
  const p = profileFor();
  const seller = currentRole === "vendedor";
  const ro = p.readOnly;
  return `
    <div class="card page-card profile-page">
      <div class="profile-head">
        <div class="avatar avatar-lg">${escapeHtml(appState.avatar || "")}</div>
        <div><div class="section-kicker">${seller ? "ENTIDAD VENDEDORA" : "CASA DE COBRANZA"}</div><h2>${escapeHtml(appState.company)}</h2>
          <p>Los datos con los que tu empresa quedó inscrita en B²GC Brokers.</p></div>
        <button class="btn btn-danger-soft" onclick="exitApp()">Salir de la plataforma</button>
      </div>
      ${ro ? `<div class="offer-alert ok"><span>Para cambiar estos datos escríbenos a <a href="mailto:contacto@b2gcbrokers.co">contacto@b2gcbrokers.co</a>; B²GC Brokers valida y actualiza la ficha.</span></div>` : ""}
      <dl class="profile-grid">
        <div><dt>NIT</dt><dd>${escapeHtml(p.nit || "—")}</dd></div>
        <div><dt>Correo</dt><dd>${escapeHtml(p.email || "—")}</dd></div>
        <div><dt>Celular</dt><dd>${escapeHtml(p.phone || "—")}</dd></div>
        <div><dt>Ciudad</dt><dd>${escapeHtml(p.city || "—")}</dd></div>
      </dl>

      <section class="profile-section">
        <div class="profile-section-head"><h3>Representante legal</h3>
          ${ro ? "" : `<button class="btn btn-ghost btn-small" onclick="toggleRepForm(true)">Actualizar representante</button>`}</div>
        <div class="rep-current"><span class="badge badge-green">Vigente</span><strong>${escapeHtml(p.rep || "—")}</strong>${p.repId ? `<small>CC ${escapeHtml(p.repId)}</small>` : ""}</div>
        <div id="rep-form" class="op-form hidden">
          <div class="offer-alert warn"><span>Si el representante cambió desde que te registraste, actualízalo aquí con su cédula. B²GC Brokers recibe un aviso para validarlo; el anterior queda en el historial.</span></div>
          <div class="form-grid">
            <div class="field"><label for="rep-name">Nombre completo *</label><input id="rep-name" type="text" data-only="nombre" maxlength="80"></div>
            <div class="field"><label for="rep-id">Cédula *</label><input id="rep-id" type="text" inputmode="numeric" data-only="nit" maxlength="15"></div>
          </div>
          <label class="offer-field"><span>Cédula del representante (PDF) *</span><input id="rep-cc" type="file" accept="application/pdf,.pdf"></label>
          <div class="offer-actions" style="justify-content:flex-start">
            <button class="btn btn-navy btn-small" onclick="saveRepresentative()">Guardar representante</button>
            <button class="btn btn-ghost btn-small" onclick="toggleRepForm(false)">Cancelar</button>
          </div>
        </div>
        ${(p.repHistory || []).length ? `<div class="rep-history"><div class="meta-line">Representantes anteriores</div>
          ${p.repHistory.slice().reverse().map(r => `<div><strong>${escapeHtml(r.name)}</strong><small>Hasta ${new Date(r.until).toLocaleDateString("es-CO")}</small></div>`).join("")}</div>` : ""}
      </section>

      ${seller ? `
      <section class="profile-section">
        <div class="profile-section-head"><h3>Cuenta para recibir pagos</h3>
          ${ro ? "" : `<button class="btn btn-ghost btn-small" onclick="$('#bank-form').classList.toggle('hidden')">${p.bank ? "Cambiar cuenta" : "Agregar cuenta"}</button>`}</div>
        <p class="profile-hint">Al adjudicar una cartera, la casa de cobranza ve estos datos en el paso de pago del cierre.</p>
        ${p.bank ? `<dl class="profile-grid">
          <div><dt>Banco</dt><dd>${escapeHtml(p.bank.bank)}</dd></div><div><dt>Tipo de cuenta</dt><dd>${escapeHtml(p.bank.type)}</dd></div>
          <div><dt>Número</dt><dd>${escapeHtml(p.bank.number)}</dd></div><div><dt>NIT del titular</dt><dd>${escapeHtml(p.bank.holderNit)}</dd></div></dl>`
          : `<div class="page-placeholder"><strong>Aún no registras una cuenta</strong><span>Agrégala para que la casa de cobranza sepa a dónde pagar.</span></div>`}
        <div id="bank-form" class="op-form hidden">
          <div class="form-grid">
            <div class="field"><label for="bk-bank">Banco *</label><input id="bk-bank" type="text" value="${escapeHtml(p.bank?.bank || "")}" data-only="razon"></div>
            <div class="field"><label for="bk-type">Tipo de cuenta *</label><select id="bk-type">${["Corriente empresarial", "Ahorros empresarial"].map(t => `<option ${p.bank?.type === t ? "selected" : ""}>${t}</option>`).join("")}</select></div>
            <div class="field"><label for="bk-number">Número de cuenta *</label><input id="bk-number" type="text" inputmode="numeric" value="${escapeHtml(p.bank?.number || "")}" data-only="nit"></div>
            <div class="field"><label for="bk-nit">NIT del titular *</label><input id="bk-nit" type="text" value="${escapeHtml(p.bank?.holderNit || p.nit || "")}" data-only="nit"></div>
          </div>
          <button class="btn btn-navy btn-small" onclick="saveBank()">Guardar cuenta</button>
        </div>
      </section>` : ""}
    </div>`;
}

function toggleRepForm(on) { $("#rep-form")?.classList.toggle("hidden", !on); }

async function saveRepresentative() {
  const name = ($("#rep-name")?.value || "").trim();
  const id = ($("#rep-id")?.value || "").trim();
  const file = $("#rep-cc")?.files?.[0];
  if (name.split(/\s+/).filter(Boolean).length < 2) { showToast("Escribe nombre y apellido."); return; }
  if (id.replace(/\D/g, "").length < 6) { showToast("Revisa el número de cédula."); return; }
  if (!file || !/\.pdf$/i.test(file.name)) { showToast("Adjunta la cédula en PDF."); return; }
  const p = profileFor();
  if (p.rep === name) { showToast("Ese ya es el representante vigente."); return; }
  try { await putFile(`profile:${appState.company}:cc`, file); } catch { }
  p.repHistory = [...(p.repHistory || []), { name: p.rep, until: new Date().toISOString() }];
  p.rep = name; p.repId = id;
  saveProfile(appState.company, p);
  notify("admin", `${appState.company} actualizó su representante legal a ${name}. Valida la cédula.`, null);
  showToast("Representante actualizado. B²GC Brokers lo validará.");
  renderPage("perfil");
}

function saveBank() {
  const v = s => ($(s)?.value || "").trim();
  const bank = { bank: v("#bk-bank"), type: v("#bk-type"), number: v("#bk-number"), holderNit: v("#bk-nit") };
  if (!bank.bank || bank.number.replace(/\D/g, "").length < 6 || bank.holderNit.replace(/\D/g, "").length < 8) { showToast("Completa banco, número de cuenta y NIT del titular."); return; }
  const p = profileFor();
  p.bank = bank;
  saveProfile(appState.company, p);
  showToast("Cuenta guardada.");
  renderPage("perfil");
}

/* =========================================================
   AVISOS (notificaciones dentro de la plataforma)
   ========================================================= */
function loadNotifs() {
  try { return JSON.parse(localStorage.getItem(NOTIFS_KEY) || "[]"); } catch { return []; }
}
function saveNotifs(list) {
  if (appState.qaRunning) return;
  localStorage.setItem(NOTIFS_KEY, JSON.stringify(list.slice(-200)));
}

/* to: nombre de la empresa o "admin". link: { page, op, lot } */
function notify(to, text, link = null, key = null) {
  if (appState.qaRunning || !to) return;
  if (appState.realMode) { realSendNotif(to, text, link, key); return; } // llega a la empresa en cualquier computador
  const list = loadNotifs();
  if (key && list.some(n => n.key === key)) return; // el mismo aviso no se repite
  list.push({ id: `N-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, to, text, link, key, at: Date.now(), read: false });
  saveNotifs(list);
  renderBell();
}

const myNotifs = () => (appState.realMode ? real.notifs : loadNotifs()).filter(n => n.to === appState.company).sort((a, b) => b.at - a.at);

function renderBell() {
  const host = $("#notif-bell");
  if (!host) return;
  host.hidden = !appState.loggedIn;
  const unread = myNotifs().filter(n => !n.read).length;
  host.querySelector("b").textContent = unread || "";
  host.querySelector("b").hidden = !unread;
  host.classList.toggle("has-unread", unread > 0);
}

function toggleNotifPanel(event) {
  event?.stopPropagation();
  const open = $("#notif-panel");
  if (open) { open.remove(); return; }
  const list = myNotifs();
  const el = document.createElement("div");
  el.id = "notif-panel";
  el.className = "notif-panel";
  el.innerHTML = `
    <div class="notif-head"><strong>Avisos</strong>${list.some(n => !n.read) ? `<button class="btn-text" onclick="markNotifsRead()">Marcar todo como leído</button>` : ""}</div>
    ${list.length ? list.slice(0, 30).map(n => `
      <button type="button" class="notif-item ${n.read ? "" : "unread"}" onclick="openNotif('${n.id}')">
        <span>${escapeHtml(n.text)}</span><small>${fmtWhen({ at: n.at })}</small></button>`).join("")
      : `<div class="page-placeholder"><strong>Sin avisos</strong><span>Aquí te avisamos cuando te superen en una subasta, te adjudiquen una cartera o tengas un paso pendiente.</span></div>`}`;
  document.body.appendChild(el);
  el.addEventListener("click", e => e.stopPropagation());
  setTimeout(() => document.addEventListener("click", () => $("#notif-panel")?.remove(), { once: true }), 0);
}

function markNotifsRead() {
  if (appState.realMode) { realMarkRead(myNotifs().filter(n => !n.read).map(n => n.id)); $("#notif-panel")?.remove(); renderBell(); return; }
  const list = loadNotifs();
  list.forEach(n => { if (n.to === appState.company) n.read = true; });
  saveNotifs(list);
  $("#notif-panel")?.remove();
  renderBell();
}

function openNotif(id) {
  const list = appState.realMode ? real.notifs : loadNotifs();
  const n = list.find(x => x.id === id);
  if (!n) return;
  if (appState.realMode) realMarkRead([id]);
  n.read = true;
  if (!appState.realMode) saveNotifs(list);
  $("#notif-panel")?.remove();
  renderBell();
  if (n.link?.page) navigate(null, n.link.page);
  if (n.link?.op && typeof openOperation === "function") openOperation(n.link.op);
  else if (n.link?.lot && lotById(n.link.lot)) openDetail(n.link.lot);
}

/* Avisos nuevos que llegan desde otra pestaña (el otro rol) */
let lastNotifSeen = Date.now();
window.addEventListener("storage", event => {
  if (event.key !== NOTIFS_KEY || !appState.loggedIn) return;
  renderBell();
  const fresh = myNotifs().filter(n => !n.read && n.at > lastNotifSeen);
  if (fresh.length) showToast(fresh[0].text);
  lastNotifSeen = Date.now();
});
