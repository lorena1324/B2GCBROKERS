/* =========================================================
   B²GC BROKERS — ADMIN.JS
   Registro de empresas (RUT, Cámara de Comercio, CC del
   representante legal en PDF) + panel de administración
   para aprobar y otorgar usuarios.

   ⚠ PROTOTIPO: todo vive en este navegador (localStorage +
   IndexedDB). Para producción esto debe ir en un backend:
   contraseñas con hash, archivos en almacenamiento privado,
   autenticación en servidor y envío real de correos.
   ========================================================= */

const COMPANIES_KEY = "b2gc_companies_v1";
const FILES_DB = "b2gc_files_v1";
const MAX_PDF = 3 * 1024 * 1024; // 3 MB por archivo

/* Administrador de pruebas — cambiar/eliminar en producción */
const ADMIN_ACCOUNT = { email: "admin@b2gc.co", password: "Admin123!", name: "Administrador B²GC" };

const REQUIRED_DOCS = [
  { key: "rut", label: "RUT", hint: "Registro Único Tributario vigente" },
  { key: "camara", label: "Cámara de Comercio", hint: "Certificado de existencia y representación legal" },
  { key: "cc", label: "Cédula del representante legal", hint: "Documento de identidad, ambas caras" }
];

/* ===== Almacenamiento ===== */
const YEAR = 365 * 864e5;
const REJECTED_TTL = YEAR; // una empresa rechazada puede volver a aplicar durante un año; después la solicitud se elimina

function loadCompanies() {
  try {
    // Migración: el rol "originador" ahora se llama "vendedor"
    const all = JSON.parse(localStorage.getItem(COMPANIES_KEY) || "[]")
      .map(c => c.role === "originador" ? { ...c, role: "vendedor" } : c);
    const now = Date.now();
    const kept = all.filter(c => !(c.status === "rechazada" && c.reviewedAt && now - Date.parse(c.reviewedAt) > REJECTED_TTL));
    if (kept.length !== all.length) localStorage.setItem(COMPANIES_KEY, JSON.stringify(kept));
    return kept;
  } catch { return []; }
}
function saveCompanies(list) {
  localStorage.setItem(COMPANIES_KEY, JSON.stringify(list));
}

function idb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(FILES_DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore("files");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function putFile(key, blob) {
  const db = await idb();
  return new Promise((res, rej) => {
    const tx = db.transaction("files", "readwrite");
    tx.objectStore("files").put(blob, key);
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
  });
}
async function getFile(key) {
  const db = await idb();
  return new Promise((res, rej) => {
    const r = db.transaction("files").objectStore("files").get(key);
    r.onsuccess = () => res(r.result || null);
    r.onerror = () => rej(r.error);
  });
}

/* Abre el login con las credenciales de administrador de pruebas */
function openAdminLogin() {
  openAuth("login");
  const e = $("#auth-email"), p = $("#auth-password");
  if (e) e.value = ADMIN_ACCOUNT.email;
  if (p) p.value = ADMIN_ACCOUNT.password;
  showToast("Credenciales de administrador cargadas. Pulsa “Entrar a la plataforma”.");
}

/* ===== Contraseñas: nunca en texto plano =====
   PBKDF2-SHA256 con sal aleatoria (WebCrypto). En el backend real
   se usará Argon2id o bcrypt; aquí es el equivalente del navegador. */
const toHex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");

async function hashPassword(password, saltHex) {
  const salt = saltHex ? new Uint8Array(saltHex.match(/../g).map(h => parseInt(h, 16))) : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: 120000, hash: "SHA-256" }, key, 256);
  return { hash: toHex(bits), salt: toHex(salt) };
}

async function checkPassword(user, password) {
  if (user.hash && user.salt) return (await hashPassword(password, user.salt)).hash === user.hash;
  return !!user.password && user.password === password; // cuentas creadas antes del cambio
}

/* Token de activación: 32 bytes aleatorios, vence en 48 h y se usa una sola vez */
const ACTIVATION_TTL = 48 * 36e5;
function newActivation() {
  return { token: toHex(crypto.getRandomValues(new Uint8Array(32))), expiresAt: Date.now() + ACTIVATION_TTL, used: false };
}
const activationLink = c => `${location.origin}${location.pathname}#activar=${c.activation?.token || ""}`;

/* ===== Autenticación ===== */
async function authenticate(email, password) {
  if (email === ADMIN_ACCOUNT.email) {
    return password === ADMIN_ACCOUNT.password
      ? { admin: true }
      : { error: "Contraseña de administrador incorrecta." };
  }

  const company = loadCompanies().find(c => c.user && c.user.email === email);
  if (company) {
    if (company.user.status === "pendiente_activacion") return { error: "Tu cuenta aún no está activa. Abre el enlace de activación que te enviamos para crear tu contraseña." };
    if (!await checkPassword(company.user, password)) return { error: "Correo o contraseña incorrectos." };
    if (company.status === "suspendida") return { error: "Tu cuenta está suspendida. Escríbenos a contacto@b2gcbrokers.co." };
    return {
      role: company.role,
      company: company.name,
      avatar: initials(company.name),
      demo: false,
      companyId: company.id,
      email
    };
  }

  const pending = loadCompanies().find(c => (c.email || "").toLowerCase() === email && c.status !== "aprobada");
  if (pending) {
    return {
      error: pending.status === "rechazada"
        ? "Tu solicitud fue rechazada. Revisa tu correo o contáctanos."
        : "Tu solicitud sigue en revisión. Te asignaremos usuario cuando se apruebe."
    };
  }

  // Cuentas demo (entorno de pruebas): el rol sale del correo
  const entry = Object.entries(demoAccounts).find(([, a]) => a.email === email);
  if (entry && password === entry[1].password) {
    const [role, demo] = entry;
    return { role, company: demo.company, avatar: demo.avatar, demo: true, email };
  }
  return { error: entry ? "Contraseña incorrecta para la cuenta demo." : "No encontramos esa cuenta." };
}

function initials(name) {
  return String(name || "?").split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join("").toUpperCase();
}

/* =========================================================
   REGISTRO DE EMPRESA
   ========================================================= */
const ENTITY_OPTIONS = {
  vendedor: [["banco", "Banco"], ["fintech", "Fintech"], ["cooperativa", "Cooperativa"], ["otro", "Otra entidad financiera"]],
  comprador: [["casa_cobranza", "Casa de cobranza"], ["otro", "Otro comprador de cartera"]]
};

function openRegister(role) {
  $("#register-overlay")?.remove();

  const overlay = document.createElement("div");
  overlay.id = "register-overlay";
  overlay.className = "overlay";
  overlay.innerHTML = `
    <div class="modal modal-wrap register-modal">
      <button type="button" class="modal-close" onclick="closeRegister()">×</button>
      <div class="modal-brand">B<span>2</span>GC</div>
      <h2>Registrar mi empresa</h2>
      <p class="sub">Registra tu empresa. B²GC Brokers revisará la solicitud y podrás entrar a la plataforma cuando quede aprobada.</p>

      <div class="role-pick" id="reg-role-pick">
        <div class="role-opt active" data-role="vendedor" onclick="pickRegRole(this)">
          <strong>Soy entidad vendedora</strong><small>Banco, fintech o cooperativa</small>
        </div>
        <div class="role-opt" data-role="comprador" onclick="pickRegRole(this)">
          <strong>Soy casa de cobranza</strong><small>Compro cartera para cobrarla</small>
        </div>
      </div>

      <div class="form-grid">
        <div class="field"><label for="reg-entity">Tipo de entidad *</label><select id="reg-entity">${ENTITY_OPTIONS.vendedor.map(o => `<option value="${o[0]}">${o[1]}</option>`).join("")}</select></div>
        <div class="field"><label for="reg-name">Razón social *</label><input id="reg-name" type="text" maxlength="120" placeholder="Mi Empresa S.A.S." data-only="razon"></div>
        <div class="field"><label for="reg-nit">NIT *</label><input id="reg-nit" type="text" inputmode="numeric" maxlength="15" placeholder="900.123.456-7" data-only="nit"></div>
        <div class="field"><label for="reg-contact">Representante legal *</label><input id="reg-contact" type="text" maxlength="80" placeholder="Nombre completo" data-only="nombre"></div>
        <div class="field"><label for="reg-city">Ciudad</label><input id="reg-city" type="text" maxlength="60" placeholder="Bogotá" data-only="nombre"></div>
        <div class="field"><label for="reg-phone">Celular / WhatsApp *</label><input id="reg-phone" type="tel" inputmode="numeric" maxlength="10" placeholder="3000000000" data-only="digitos"></div>
        <div class="field"><label for="reg-email">Correo corporativo *</label><input id="reg-email" type="email" maxlength="120" placeholder="nombre@empresa.com" autocomplete="email" data-only="correo"></div>
        <div class="field"><label for="reg-password">Contraseña * <small>(mín. 8 caracteres)</small></label><input id="reg-password" type="password" autocomplete="new-password"></div>
        <div class="field"><label for="reg-password2">Confirmar contraseña *</label><input id="reg-password2" type="password" autocomplete="new-password"></div>
      </div>

      <div class="doc-upload-title">Documentos de la empresa en PDF <span>(máx. 3 MB cada uno)</span></div>
      <div class="doc-upload-list">
        ${REQUIRED_DOCS.map(d => `
          <label class="doc-upload" id="reg-doc-${d.key}">
            <input type="file" accept="application/pdf,.pdf" onchange="pickRegDoc('${d.key}', this)">
            <div class="doc-upload-icon">PDF</div>
            <div class="doc-upload-text"><strong>${d.label} *</strong><span class="doc-upload-hint">${d.hint}</span>
              <span class="doc-upload-file" id="reg-file-${d.key}">Haz clic para seleccionar el archivo</span></div>
            <div class="doc-upload-check">✓</div>
          </label>`).join("")}
      </div>

      <label class="consent">
        <input type="checkbox" id="reg-consent">
        <span>Autorizo el tratamiento de los datos y documentos con fines de verificación (Ley 1581 de 2012).</span>
      </label>

      <div id="reg-error" class="offer-alert warn hidden" role="alert"></div>

      <button type="button" class="btn btn-navy" style="width:100%;" id="reg-submit" onclick="submitRegistration()">Crear cuenta</button>
      <p class="modal-switch">¿Ya tienes cuenta? <button type="button" class="btn-text" onclick="closeRegister();openAuth('login')">Inicia sesión</button></p>
      <div class="modal-foot-actions"><button type="button" class="btn btn-ghost btn-small" onclick="closeRegister()">Cerrar</button></div>
    </div>`;
  // Hacer clic por fuera ya no cierra el registro: así no se pierde lo escrito
  document.body.appendChild(overlay);
  bindStrictInputs(overlay);
  regDocs = {};
  if (role === "comprador") pickRegRole($('#reg-role-pick .role-opt[data-role="comprador"]'));
}

/* Campos estrictos: cada campo solo acepta los caracteres que le corresponden */
const ONLY = {
  digitos: /[^0-9]/g,
  nit: /[^0-9.\-]/g,
  nombre: /[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ .'\-]/g,
  razon: /[^A-Za-z0-9ÁÉÍÓÚÜÑáéíóúüñ .,&'\-]/g,
  correo: /[^A-Za-z0-9@._+\-]/g
};
function bindStrictInputs(root) {
  root.querySelectorAll("[data-only]").forEach(input => {
    const re = ONLY[input.dataset.only];
    if (!re) return;
    input.addEventListener("input", () => {
      const clean = input.value.replace(re, "");
      if (clean !== input.value) {
        const pos = input.selectionStart - (input.value.length - clean.length);
        input.value = clean;
        try { input.setSelectionRange(pos, pos); } catch { }
        input.classList.add("input-rejected");
        setTimeout(() => input.classList.remove("input-rejected"), 400);
      }
    });
  });
}

/* Documentos elegidos en el registro (se guardan al enviar) */
let regDocs = {};
function pickRegDoc(key, input) {
  const file = input.files?.[0];
  const label = $(`#reg-file-${key}`);
  const box = $(`#reg-doc-${key}`);
  if (!file) return;
  if (!(file.type === "application/pdf" || /\.pdf$/i.test(file.name))) { label.textContent = "Solo se aceptan archivos PDF."; box.classList.remove("done"); delete regDocs[key]; return; }
  if (file.size > MAX_PDF) { label.textContent = "El archivo supera 3 MB."; box.classList.remove("done"); delete regDocs[key]; return; }
  regDocs[key] = file;
  label.textContent = `${file.name} · ${formatFileSize(file.size)}`;
  box.classList.add("done");
}

function regError(message) {
  const box = $("#reg-error");
  if (box) { box.classList.remove("hidden"); box.innerHTML = `<strong>${escapeHtml(message)}</strong>`; box.scrollIntoView({ block: "nearest", behavior: "smooth" }); }
  showToast(message);
}

function closeRegister() { $("#register-overlay")?.remove(); }

function pickRegRole(el) {
  $$("#reg-role-pick .role-opt").forEach(o => o.classList.remove("active"));
  el.classList.add("active");
  const select = $("#reg-entity");
  if (select) select.innerHTML = ENTITY_OPTIONS[el.dataset.role].map(o => `<option value="${o[0]}">${o[1]}</option>`).join("");
}

async function submitRegistration() {
  const v = id => ($(id)?.value || "").trim();
  const role = $("#reg-role-pick .role-opt.active")?.dataset.role || "vendedor";
  const data = {
    role, entityType: v("#reg-entity"), name: v("#reg-name"), nit: v("#reg-nit"), contactName: v("#reg-contact"),
    city: v("#reg-city"), email: v("#reg-email").toLowerCase(), phone: v("#reg-phone"), password: $("#reg-password")?.value || ""
  };

  $("#reg-error")?.classList.add("hidden");
  if (!data.name || !data.nit || !data.contactName || !data.email || !data.phone) return regError("Completa los campos obligatorios (*).");
  if (!/^\S+@\S+\.\S+$/.test(data.email)) return regError("Revisa el formato del correo.");
  if (data.nit.replace(/\D/g, "").length < 8) return regError("El NIT parece incompleto: debe tener al menos 8 dígitos.");
  if (!/^3\d{9}$/.test(data.phone)) return regError("El celular debe tener 10 dígitos y empezar por 3.");
  if (data.contactName.split(/\s+/).filter(Boolean).length < 2) return regError("Escribe nombre y apellido del representante legal.");
  if (data.password.length < 8) return regError("La contraseña debe tener al menos 8 caracteres.");
  if (data.password !== ($("#reg-password2")?.value || "")) return regError("Las contraseñas no coinciden.");
  const missingDoc = REQUIRED_DOCS.find(d => !regDocs[d.key]);
  if (missingDoc) return regError(`Adjunta el documento: ${missingDoc.label}.`);
  if (!$("#reg-consent")?.checked) return regError("Debes autorizar el tratamiento de datos.");
  const previous = loadCompanies().find(c => (c.email || "").toLowerCase() === data.email);
  if (previous && previous.status !== "rechazada") return regError("Ese correo ya tiene una solicitud registrada.");
  if (isDemoEmail(data.email) && !previous) return regError("Ese correo es de una cuenta demo. Usa el correo real de tu empresa.");

  const btn = $("#reg-submit");
  btn.disabled = true; btn.textContent = "Registrando…";
  // Una empresa rechazada vuelve a aplicar sobre su misma solicitud (tiene un año para hacerlo)
  // Los PDF se guardan antes de crear la cuenta: si Supabase abre la sesión de una vez, se suben en ese mismo momento
  if (!previous) await Promise.all(Object.entries(regDocs).map(([key, file]) => putFile(`pending:${data.email}:${key}`, file).catch(() => null)));
  const res = previous ? { offline: true } : await realSignUp(data); // real.js
  if (res.offline) {
    const company = saveLocalRequest(data, previous?.id);
    await Promise.all(Object.entries(regDocs).map(([key, file]) => putFile(`${company.id}:${key}`, file).catch(() => null)));
    showRegistrationPending(data, company.id, !!previous);
    return;
  }
  if (res.error) { btn.disabled = false; btn.textContent = "Crear cuenta"; regError(res.error); return; }
  // Modo real: si hay que confirmar el correo, los PDF se suben solos al primer ingreso desde este navegador (real.js)
  if (res.session) return;
  showRegistrationPending(data);
}

/* Solicitud guardada en este navegador; la ve el panel de administración */
function saveLocalRequest(data, replaceId = null) {
  const list = loadCompanies();
  const docs = Object.fromEntries(Object.entries(regDocs).map(([k, f]) => [k, { name: f.name, size: f.size }]));
  const old = replaceId && list.find(c => c.id === replaceId);
  if (old) {
    // Nueva aplicación: conserva el radicado y deja rastro del rechazo anterior
    Object.assign(old, {
      role: data.role, entityType: data.entityType, name: data.name, nit: data.nit, nitDigits: data.nit.replace(/\D/g, ""),
      contactName: data.contactName, phone: data.phone, city: data.city, status: "pendiente", docs,
      history: [...(old.history || []), { at: new Date().toISOString(), text: `Volvió a aplicar tras el rechazo: ${old.reviewNote || "sin motivo"}` }],
      reviewNote: "", reviewedAt: null, createdAt: new Date().toISOString()
    });
    saveCompanies(list);
    return old;
  }
  const company = {
    id: "EMP-" + String(list.length + 1).padStart(4, "0"), role: data.role, entityType: data.entityType, name: data.name, nit: data.nit,
    nitDigits: data.nit.replace(/\D/g, ""), contactName: data.contactName, email: data.email, phone: data.phone, city: data.city,
    status: "pendiente", createdAt: new Date().toISOString(), docs, user: null, reviewNote: "", reviewedAt: null
  };
  list.push(company);
  saveCompanies(list);
  return company;
}

/* Alerta final del registro: la empresa debe esperar la aprobación */
function showRegistrationPending(data, radicado = "", reapplied = false) {
  $("#register-overlay .register-modal").innerHTML = `
    <div class="register-success" role="alertdialog" aria-labelledby="reg-ok-title">
      <div class="success-mark">✓</div>
      <h2 id="reg-ok-title">${reapplied ? "Enviaste una nueva solicitud" : "Tu empresa se ha registrado"}</h2>
      <div class="offer-alert warn" style="text-align:left"><strong>Debes esperar la aprobación de B²GC Brokers.</strong><span>Aún no puedes entrar a la plataforma. B²GC Brokers revisará la solicitud de ${escapeHtml(data.name)} antes de darte acceso.</span></div>
      ${radicado
        ? `<p>Número de radicado: <strong>${escapeHtml(radicado)}</strong></p><p class="muted">Cuando se apruebe, te llegará al correo un enlace de activación (válido 48 horas) para que crees tu contraseña.</p>`
        : `<p class="muted">Enviamos un enlace de confirmación a <strong>${escapeHtml(data.email)}</strong>. Ábrelo e inicia sesión: tus documentos se suben solos y quedan para revisión.</p>`}
      <button type="button" class="btn btn-navy" onclick="closeRegister()">Entendido</button>
    </div>`;
}

/* =========================================================
   PANEL DE ADMINISTRACIÓN
   ========================================================= */
let adminFilter = null; // se decide al abrir: pendientes si hay, si no todas
let adminView = "solicitudes"; // "solicitudes" | "subastas"

function setAdminView(view) { adminView = view; renderAdmin(); }

function openAdminPanel() {
  appState.loggedIn = false;
  adminFilter = null;
  adminView = "solicitudes";
  $("#public-site")?.classList.add("hidden");
  $("#app-shell")?.classList.add("hidden");
  let shell = $("#admin-shell");
  if (!shell) {
    shell = document.createElement("div");
    shell.id = "admin-shell";
    document.body.appendChild(shell);
  }
  shell.classList.remove("hidden");
  renderAdmin();
  const pending = loadCompanies().filter(c => c.status === "pendiente").length;
  showToast(pending ? `${pending === 1 ? "1 empresa espera" : `${pending} empresas esperan`} tu aprobación.` : "Panel de administración.");
}

/* Si el panel está abierto en otra pestaña, la solicitud nueva aparece sola */
window.addEventListener("storage", event => {
  if (event.key !== COMPANIES_KEY || $("#admin-shell")?.classList.contains("hidden") || !$("#admin-shell") || appState.realMode) return;
  if (adminView === "solicitudes" && !$("#admin-review")) { adminFilter = "pendiente"; renderAdmin(); }
  showToast("Hay una actualización en las solicitudes de empresas.");
});

function closeAdminPanel() {
  $("#admin-shell")?.classList.add("hidden");
  $("#admin-review")?.remove();
  $("#public-site")?.classList.remove("hidden");
  window.scrollTo({ top: 0 });
}

const STATUS_LABEL = { pendiente: "Pendiente", aprobada: "Aprobada", rechazada: "Rechazada", suspendida: "Suspendida" };
const STATUS_CLASS = { pendiente: "badge-gold", aprobada: "badge-green", rechazada: "badge-red", suspendida: "badge-red" };

function renderAdmin() {
  const shell = $("#admin-shell");
  if (!shell) return;
  if (adminView === "subastas") { renderAdminAnalytics(shell); return; }
  if (adminView === "carteras") { renderAdminPortfolios(shell); return; }
  const all = loadCompanies();
  if (!adminFilter) adminFilter = all.some(c => c.status === "pendiente") ? "pendiente" : "todas";
  const count = s => all.filter(c => c.status === s).length;
  const rows = adminFilter === "todas" ? all : all.filter(c => c.status === adminFilter);
  const tabs = [["pendiente", "Pendientes"], ["aprobada", "Aprobadas"], ["rechazada", "Rechazadas"], ["suspendida", "Suspendidas"], ["todas", "Todas"]];

  shell.innerHTML = `
    ${adminHeader()}

    <main class="admin-main">
      <div class="section-kicker">GESTIÓN DE ACCESOS</div>
      <h2 class="admin-h2">Solicitudes de empresas</h2>
      <p class="admin-sub">Revisa el RUT, la Cámara de Comercio y la cédula del representante legal; luego aprueba y entrega el usuario a la empresa.</p>

      ${count("pendiente") ? `<div class="offer-alert warn" role="alert" style="margin-bottom:18px"><strong>${count("pendiente") === 1 ? "1 empresa espera" : `${count("pendiente")} empresas esperan`} tu aprobación.</strong><span>Abre cada solicitud con “Revisar” para aprobarla o rechazarla.</span></div>` : ""}

      <div class="kpi-grid">
        ${kpiCard("Pendientes de revisión", count("pendiente"), "Requieren tu atención", "up", "setAdminFilter('pendiente')")}
        ${kpiCard("Empresas aprobadas", count("aprobada"), "Con usuario activo", "up", "setAdminFilter('aprobada')")}
        ${kpiCard("Rechazadas", count("rechazada"), "No cumplieron requisitos", "down", "setAdminFilter('rechazada')")}
        ${kpiCard("Total de solicitudes", all.length, "Histórico en este navegador", "up", "setAdminFilter('todas')")}
      </div>

      <div class="admin-tabs">
        ${tabs.map(t => `<button class="${adminFilter === t[0] ? "active" : ""}" onclick="setAdminFilter('${t[0]}')">${t[1]}${t[0] !== "todas" ? ` <b>${count(t[0])}</b>` : ""}</button>`).join("")}
      </div>

      <div class="card">
        ${rows.length ? `
        <div class="table-wrap"><table><thead><tr>
          <th>Radicado</th><th>Empresa</th><th>NIT</th><th>Tipo</th><th>Contacto</th><th>Fecha</th><th>Estado</th><th></th>
        </tr></thead><tbody>
          ${rows.map(c => `<tr>
            <td><strong style="color:var(--navy)">${c.id}</strong></td>
            <td><strong>${escapeHtml(c.name)}</strong><br><small style="color:var(--muted-2)">${escapeHtml(c.city || "—")}</small></td>
            <td>${escapeHtml(c.nit)}</td>
            <td>${c.role === "vendedor" ? "Entidad vendedora" : "Casa de cobranza"}</td>
            <td>${escapeHtml(c.contactName)}<br><small style="color:var(--muted-2)">${escapeHtml(c.email)}</small></td>
            <td>${new Date(c.createdAt).toLocaleDateString("es-CO")}</td>
            <td><span class="badge ${STATUS_CLASS[c.status]}">${STATUS_LABEL[c.status]}</span></td>
            <td><button class="btn btn-ghost btn-small" onclick="openReview('${c.id}')">${c.status === "pendiente" ? "Revisar" : "Ver"}</button></td>
          </tr>`).join("")}
        </tbody></table></div>` : `
        <div class="page-placeholder" style="margin:22px"><strong>No hay solicitudes en esta vista</strong>
          <span>Cuando una empresa se registre desde “Registrar mi empresa”, aparecerá aquí.</span></div>`}
      </div>

      <div class="admin-foot">
        <button class="btn btn-ghost btn-small" onclick="seedDemoRequests()">Cargar solicitudes de ejemplo</button>
        <span>Prototipo: los datos viven solo en este navegador.</span>
      </div>
    </main>`;
}

function setAdminFilter(f) { adminFilter = f; renderAdmin(); }

/* ----- Revisión de una solicitud ----- */
function openReview(id) {
  const c = loadCompanies().find(x => x.id === id);
  if (!c) return;
  $("#admin-review")?.remove();

  const pend = c.status === "pendiente";
  const el = document.createElement("div");
  el.id = "admin-review";
  el.className = "overlay";
  el.innerHTML = `
    <div class="modal modal-wrap review-modal">
      <button type="button" class="modal-close" onclick="closeReview()">×</button>
      <div class="meta-line">${c.id} · ${c.role === "vendedor" ? "Entidad vendedora" : "Casa de cobranza"}</div>
      <h2 style="margin-bottom:4px">${escapeHtml(c.name)}</h2>
      <span class="badge ${STATUS_CLASS[c.status]}">${STATUS_LABEL[c.status]}</span>

      <div class="review-grid">
        <div><span>NIT</span><strong>${escapeHtml(c.nit)}</strong></div>
        <div><span>Representante legal</span><strong>${escapeHtml(c.contactName)}</strong></div>
        <div><span>Correo</span><strong>${escapeHtml(c.email)}</strong></div>
        <div><span>Celular</span><strong>${escapeHtml(c.phone)}</strong></div>
        <div><span>Ciudad</span><strong>${escapeHtml(c.city || "—")}</strong></div>
        <div><span>Radicada</span><strong>${new Date(c.createdAt).toLocaleString("es-CO")}</strong></div>
      </div>

      <div class="doc-upload-title">Documentos</div>
      <div class="review-docs">
        ${REQUIRED_DOCS.map(d => {
          const f = c.docs?.[d.key];
          return `<div class="review-doc">
            <div class="doc-upload-icon">PDF</div>
            <div class="doc-upload-text"><strong>${d.label}</strong><span class="doc-upload-file">${f ? `${escapeHtml(f.name)} · ${formatFileSize(f.size)}` : "No disponible"}</span></div>
            ${f ? `<div class="review-doc-actions">
              <button class="btn btn-ghost btn-small" onclick="viewCompanyDoc('${c.id}','${d.key}')">Ver</button>
              <button class="btn btn-ghost btn-small" onclick="downloadCompanyDoc('${c.id}','${d.key}')">Descargar</button>
            </div>` : ""}
            ${pend && f ? `<label class="review-check" title="Marca cuando verifiques el documento"><input type="checkbox" class="rv-check"><span>Verificado</span></label>` : ""}
          </div>`;
        }).join("")}
      </div>

      ${c.user ? (() => {
        const pendingAct = c.user.status === "pendiente_activacion";
        const expired = pendingAct && c.activation && Date.now() > c.activation.expiresAt;
        return `
        <div class="cred-box">
          <div class="doc-upload-title" style="margin:0 0 8px">Usuario asignado</div>
          <div><span>Usuario</span><strong>${escapeHtml(c.user.email)}</strong></div>
          <div><span>Estado</span><strong>${pendingAct ? (expired ? "Enlace vencido · genera uno nuevo" : `Pendiente de activación · vence ${new Date(c.activation.expiresAt).toLocaleString("es-CO")}`) : "Activa · contraseña creada por la empresa"}</strong></div>
          <p class="cred-note">La contraseña nunca se muestra ni se guarda en texto plano: la empresa la crea desde un enlace de activación de un solo uso.</p>
          ${pendingAct && !expired ? `<div class="activation-link"><input type="text" readonly value="${escapeHtml(activationLink(c))}" onclick="this.select()"></div>` : ""}
          <div class="cred-actions">
            ${pendingAct && !expired ? `<button class="btn btn-ghost btn-small" onclick="copyCredentials('${c.id}')">Copiar enlace</button>
              <a class="btn btn-ghost btn-small" href="${escapeHtml(activationMailto(c))}">Enviar por correo</a>` : ""}
            <button class="btn btn-ghost btn-small" onclick="resetCompanyPassword('${c.id}')">${pendingAct ? "Generar nuevo enlace" : "Restablecer contraseña"}</button>
            ${c.status === "aprobada"
              ? `<button class="btn btn-danger-soft btn-small" onclick="setCompanyStatus('${c.id}','suspendida')">Suspender acceso</button>`
              : `<button class="btn btn-blue-soft btn-small" onclick="setCompanyStatus('${c.id}','aprobada')">Reactivar acceso</button>`}
          </div>
        </div>`;
      })() : ""}

      ${c.reviewNote ? `<div class="page-placeholder" style="margin-top:14px"><strong>Motivo / nota</strong><span>${escapeHtml(c.reviewNote)}</span>${c.status === "rechazada" && c.reviewedAt ? `<small>Puede volver a aplicar hasta el ${new Date(Date.parse(c.reviewedAt) + REJECTED_TTL).toLocaleDateString("es-CO")}; después la solicitud se elimina.</small>` : ""}</div>` : ""}
      ${(c.history || []).length ? `<div class="op-log" style="margin-top:14px"><div class="meta-line"><strong>Historial de la empresa</strong></div>${c.history.slice().reverse().map(h => `<div><small>${new Date(h.at).toLocaleString("es-CO")}</small><span>${escapeHtml(h.text)}</span></div>`).join("")}</div>` : ""}

      <details class="admin-edit">
        <summary>Editar o eliminar la empresa</summary>
        <p class="cred-note">Úsalo con discreción: cada cambio queda en el historial de la empresa.</p>
        <div class="form-grid">
          <div class="field"><label>Razón social</label><input id="ed-name" type="text" value="${escapeHtml(c.name)}" data-only="razon"></div>
          <div class="field"><label>NIT</label><input id="ed-nit" type="text" value="${escapeHtml(c.nit)}" data-only="nit"></div>
          <div class="field"><label>Representante legal</label><input id="ed-contact" type="text" value="${escapeHtml(c.contactName)}" data-only="nombre"></div>
          <div class="field"><label>Celular</label><input id="ed-phone" type="tel" maxlength="10" value="${escapeHtml(String(c.phone || "").replace(/\D/g, ""))}" data-only="digitos"></div>
          <div class="field"><label>Ciudad</label><input id="ed-city" type="text" value="${escapeHtml(c.city || "")}" data-only="nombre"></div>
        </div>
        <div class="offer-actions" style="justify-content:space-between">
          <button class="btn btn-danger-soft btn-small" onclick="deleteCompany('${c.id}')">${c.status === "rechazada" ? "Eliminar del historial" : "Eliminar empresa"}</button>
          <button class="btn btn-navy btn-small" onclick="saveCompanyEdit('${c.id}')">Guardar cambios</button>
        </div>
      </details>

      ${pend ? `
        <div class="field" style="margin-top:18px"><label for="rv-user">Usuario a otorgar</label>
          <input id="rv-user" type="email" value="${escapeHtml(c.email)}"></div>
        <div class="field"><label for="rv-note">Motivo (obligatorio solo si rechazas)</label>
          <textarea id="rv-note" rows="2" placeholder="Ej: RUT ilegible, Cámara de Comercio vencida…"></textarea></div>
        <div class="offer-actions">
          <button class="btn btn-danger-soft" onclick="rejectCompany('${c.id}')">Rechazar</button>
          <button class="btn btn-navy" onclick="approveCompany('${c.id}')">Aprobar y crear usuario</button>
        </div>` : ""}
    </div>`;
  el.addEventListener("click", e => { if (e.target === el) closeReview(); });
  document.body.appendChild(el);
  bindStrictInputs(el);
}

function closeReview() { $("#admin-review")?.remove(); }

function saveCompanyEdit(id) {
  const list = loadCompanies();
  const c = list.find(x => x.id === id);
  if (!c) return;
  const v = sel => ($(sel)?.value || "").trim();
  const next = { name: v("#ed-name"), nit: v("#ed-nit"), contactName: v("#ed-contact"), phone: v("#ed-phone"), city: v("#ed-city") };
  if (!next.name || next.nit.replace(/\D/g, "").length < 8 || !next.contactName) { showToast("Razón social, NIT (8 dígitos o más) y representante son obligatorios."); return; }
  if (next.phone && !/^3\d{9}$/.test(next.phone)) { showToast("El celular debe tener 10 dígitos y empezar por 3."); return; }
  const changed = Object.keys(next).filter(k => String(c[k] || "") !== next[k]);
  if (!changed.length) { showToast("No hay cambios por guardar."); return; }
  if (changed.includes("contactName")) c.repHistory = [...(c.repHistory || []), { name: c.contactName, until: new Date().toISOString() }];
  Object.assign(c, next, { nitDigits: next.nit.replace(/\D/g, "") });
  c.history = [...(c.history || []), { at: new Date().toISOString(), text: `B²GC Brokers editó: ${changed.join(", ")}.` }];
  saveCompanies(list);
  renderAdmin(); openReview(id);
  showToast("Datos de la empresa actualizados.");
}

function deleteCompany(id) {
  const c = loadCompanies().find(x => x.id === id);
  if (!c) return;
  if (!confirm(`¿Eliminar ${c.name} (${c.id})?\n\nSe borran la solicitud, el usuario y sus documentos de este navegador. No se puede deshacer.`)) return;
  saveCompanies(loadCompanies().filter(x => x.id !== id));
  closeReview(); renderAdmin();
  showToast(`${c.name} eliminada.`);
}

function activationMailto(c) {
  const body = `Hola ${c.contactName},\n\nB²GC Brokers aprobó a ${c.name}. Crea tu contraseña en este enlace (vence en 48 horas y sirve una sola vez):\n${activationLink(c)}\n\nTu usuario es ${c.user.email}.`;
  return `mailto:${encodeURIComponent(c.user.email)}?subject=${encodeURIComponent("Activa tu cuenta en B²GC Brokers")}&body=${encodeURIComponent(body)}`;
}

/* ===== Activación de la cuenta: la empresa crea su contraseña ===== */
function openActivation(token) {
  const c = loadCompanies().find(x => x.activation?.token === token);
  $("#activation-overlay")?.remove();
  const el = document.createElement("div");
  el.id = "activation-overlay";
  el.className = "overlay";
  const invalid = !c ? "Este enlace no es válido." : c.activation.used ? "Este enlace ya se usó. Inicia sesión con tu contraseña." : Date.now() > c.activation.expiresAt ? "Este enlace venció. Pide a B²GC Brokers uno nuevo." : "";
  el.innerHTML = `
    <div class="modal modal-wrap">
      <div class="modal-brand">B<span>2</span>GC</div>
      <h2>Activa tu cuenta</h2>
      ${invalid ? `<div class="offer-alert warn"><strong>${invalid}</strong></div>
        <div class="offer-actions"><button class="btn btn-navy" onclick="closeActivation()">Entendido</button></div>` : `
      <p class="sub">${escapeHtml(c.name)} · usuario <strong>${escapeHtml(c.user.email)}</strong></p>
      <div class="field"><label for="act-pass">Crea tu contraseña <small>(mín. 10 caracteres, una mayúscula y un número)</small></label><input id="act-pass" type="password" autocomplete="new-password"></div>
      <div class="field"><label for="act-pass2">Confírmala</label><input id="act-pass2" type="password" autocomplete="new-password"></div>
      <div id="act-error" class="offer-alert warn hidden" role="alert"></div>
      <button class="btn btn-navy" style="width:100%" onclick="submitActivation('${token}')">Activar cuenta</button>`}
      <div class="modal-foot-actions"><button type="button" class="btn btn-ghost btn-small" onclick="closeActivation()">Cerrar</button></div>
    </div>`;
  document.body.appendChild(el);
}

function closeActivation() {
  $("#activation-overlay")?.remove();
  if (location.hash.startsWith("#activar=")) history.replaceState(null, "", location.pathname);
}

async function submitActivation(token) {
  const pass = $("#act-pass")?.value || "", pass2 = $("#act-pass2")?.value || "";
  const fail = m => { const b = $("#act-error"); b.classList.remove("hidden"); b.innerHTML = `<strong>${m}</strong>`; };
  if (pass.length < 10 || !/[A-Z]/.test(pass) || !/\d/.test(pass)) return fail("La contraseña debe tener al menos 10 caracteres, una mayúscula y un número.");
  if (pass !== pass2) return fail("Las contraseñas no coinciden.");
  const list = loadCompanies();
  const c = list.find(x => x.activation?.token === token);
  if (!c || c.activation.used || Date.now() > c.activation.expiresAt) return fail("El enlace ya no es válido.");
  const { hash, salt } = await hashPassword(pass);
  c.user = { email: c.user.email, hash, salt, status: "activa" };
  c.activation.used = true; // el token no se puede reutilizar
  c.history = [...(c.history || []), { at: new Date().toISOString(), text: "La empresa activó su cuenta y creó su contraseña." }];
  saveCompanies(list);
  closeActivation();
  openAuth("login");
  const e = $("#auth-email"); if (e) e.value = c.user.email;
  showToast("Cuenta activada. Ya puedes iniciar sesión.");
}

async function companyDocBlob(id, key) { return getFile(`${id}:${key}`); }

async function viewCompanyDoc(id, key) {
  const blob = await companyDocBlob(id, key);
  if (!blob) { showToast("Archivo no encontrado en este navegador."); return; }
  const url = URL.createObjectURL(new Blob([blob], { type: "application/pdf" }));
  window.open(url, "_blank", "noopener");
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

async function downloadCompanyDoc(id, key) {
  const blob = await companyDocBlob(id, key);
  const c = loadCompanies().find(x => x.id === id);
  if (!blob || !c) { showToast("Archivo no encontrado en este navegador."); return; }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = `${id}-${key}.pdf`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 500);
}

function genPassword() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  const buf = new Uint32Array(10);
  crypto.getRandomValues(buf);
  return Array.from(buf, n => chars[n % chars.length]).join("") + "!";
}

function approveCompany(id) {
  const checks = $$("#admin-review .rv-check");
  if ([...checks].some(c => !c.checked)) { showToast("Marca como verificados los documentos antes de aprobar."); return; }
  const userEmail = ($("#rv-user")?.value || "").trim().toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(userEmail)) { showToast("El usuario debe ser un correo válido."); return; }

  const list = loadCompanies();
  if (list.some(c => c.id !== id && c.user && c.user.email === userEmail) || userEmail === ADMIN_ACCOUNT.email) {
    showToast("Ese usuario ya está en uso."); return;
  }
  const c = list.find(x => x.id === id);
  c.status = "aprobada";
  // Sin contraseña utilizable: la empresa la crea con el enlace de activación
  c.user = { email: userEmail, status: "pendiente_activacion" };
  c.activation = newActivation();
  c.reviewedAt = new Date().toISOString();
  c.reviewNote = ($("#rv-note")?.value || "").trim();
  c.history = [...(c.history || []), { at: c.reviewedAt, text: "Aprobada por B²GC Brokers. Se generó el enlace de activación." }];
  saveCompanies(list);
  renderAdmin();
  openReview(id);
  showToast("Empresa aprobada. Envíale el enlace de activación (vence en 48 h).");
}

function rejectCompany(id) {
  const note = ($("#rv-note")?.value || "").trim();
  if (!note) { showToast("Escribe el motivo del rechazo."); return; }
  const list = loadCompanies();
  const c = list.find(x => x.id === id);
  c.status = "rechazada"; c.reviewNote = note; c.reviewedAt = new Date().toISOString();
  saveCompanies(list);
  closeReview(); renderAdmin();
  showToast("Solicitud rechazada.");
}

function setCompanyStatus(id, status) {
  const list = loadCompanies();
  const c = list.find(x => x.id === id);
  if (!c) return;
  c.status = status;
  saveCompanies(list);
  renderAdmin(); openReview(id);
  showToast(status === "suspendida" ? "Acceso suspendido." : "Acceso reactivado.");
}

function resetCompanyPassword(id) {
  const list = loadCompanies();
  const c = list.find(x => x.id === id);
  if (!c?.user) return;
  if (c.user.status !== "pendiente_activacion" && !confirm("¿Restablecer la contraseña? La actual deja de funcionar y la empresa debe crear una nueva con el enlace.")) return;
  c.user = { email: c.user.email, status: "pendiente_activacion" };
  c.activation = newActivation();
  c.history = [...(c.history || []), { at: new Date().toISOString(), text: "Se generó un nuevo enlace de activación." }];
  saveCompanies(list);
  openReview(id);
  showToast("Nuevo enlace de activación generado (vence en 48 h).");
}

function copyCredentials(id) {
  const c = loadCompanies().find(x => x.id === id);
  if (!c?.user || !c.activation) return;
  const text = `B²GC Brokers\nUsuario: ${c.user.email}\nActiva tu cuenta y crea tu contraseña (vence en 48 h, un solo uso):\n${activationLink(c)}`;
  (navigator.clipboard?.writeText(text) || Promise.reject()).then(
    () => showToast("Enlace de activación copiado."),
    () => showToast("No se pudo copiar; selecciónalo manualmente.")
  );
}

/* ----- Datos de ejemplo para probar el flujo sin registrar nada ----- */
function seedDemoRequests() {
  const list = loadCompanies();
  const base = [
    ["Cobranzas Andina S.A.S.", "901234567-1", "comprador", "Laura Gómez", "laura@andina.co", "Bogotá"],
    ["Cooperativa Financiera del Valle", "800765432-9", "vendedor", "Carlos Ruiz", "carlos@fvalle.co", "Cali"],
    ["Cobranzas Capital Norte S.A.S.", "900111222-3", "comprador", "Ana Pérez", "ana@capitalnorte.co", "Medellín"]
  ];
  let added = 0;
  base.forEach(b => {
    if (list.some(c => c.email === b[4])) return;
    list.push({
      id: "EMP-" + String(list.length + 1).padStart(4, "0"), role: b[2], name: b[0], nit: b[1],
      nitDigits: b[1].replace(/\D/g, ""), contactName: b[3], email: b[4], phone: "300 000 0000", city: b[5],
      status: "pendiente", createdAt: new Date().toISOString(),
      docs: { rut: { name: "rut.pdf", size: 0 }, camara: { name: "camara.pdf", size: 0 }, cc: { name: "cc.pdf", size: 0 } },
      user: null, reviewNote: "", reviewedAt: null
    });
    added++;
  });
  saveCompanies(list);
  renderAdmin();
  showToast(added ? `${added} solicitudes de ejemplo cargadas (sin PDF real).` : "Los ejemplos ya estaban cargados.");
}

document.addEventListener("keydown", e => {
  if (e.key === "Escape") { closeRegister(); closeReview(); }
});

/* =========================================================
   ADMIN · SUBASTAS Y CONVERSIÓN
   Vista a fondo de tiempos de subasta, ofertas y conversión,
   con un asistente de IA (modelo de reglas sobre los datos
   demo; en producción conectarlo al histórico real).
   ========================================================= */

function adminHeader() {
  return `
    <header class="admin-top">
      <a class="brand" href="#">B<span class="sup">2</span>GC Brokers <em class="admin-tag">ADMIN</em></a>
      <nav class="admin-nav">
        <button class="${adminView === "solicitudes" ? "active" : ""}" onclick="setAdminView('solicitudes')">Solicitudes de empresas${loadCompanies().some(c => c.status === "pendiente") ? ` <b>${loadCompanies().filter(c => c.status === "pendiente").length}</b>` : ""}</button>
        <button class="${adminView === "carteras" ? "active" : ""}" onclick="setAdminView('carteras')">Carteras por publicar${(appState.demoPortfolios || []).some(p => p.stage === "revision") ? ` <b>${appState.demoPortfolios.filter(p => p.stage === "revision").length}</b>` : ""}</button>
        <button class="${adminView === "subastas" ? "active" : ""}" onclick="setAdminView('subastas')">Subastas y conversión</button>
      </nav>
      <div class="admin-top-right">
        <span class="admin-user">${escapeHtml(ADMIN_ACCOUNT.name)}</span>
        <button class="btn btn-ghost btn-small" onclick="closeAdminPanel()">Salir</button>
      </div>
    </header>`;
}

// Subastas ya cerradas — DEMO. [lote, tipo, días de duración, ofertas, postores, horas a 1.ª oferta, adjudicada, % final, tarifa %]
const AUCTION_HISTORY = [
  ["LOTE-HIST-011", "Consumo", 5, 7, 4, 6, true, 83, 80],
  ["LOTE-HIST-012", "Libranza", 10, 4, 3, 30, true, 83, 82],
  ["LOTE-HIST-013", "Comercial", 7, 6, 4, 12, true, 75, 72],
  ["LOTE-HIST-014", "Hipotecaria", 14, 3, 2, 52, false, 84, 87],
  ["LOTE-HIST-015", "PYME", 7, 5, 3, 9, true, 81, 78],
  ["LOTE-HIST-016", "Consumo", 3, 4, 3, 4, false, 77, 79],
  ["LOTE-HIST-017", "Libranza", 12, 2, 2, 70, false, 80, 84],
  ["LOTE-HIST-018", "Consumo", 6, 8, 5, 5, true, 84, 80],
  ["LOTE-HIST-019", "PYME", 7, 3, 2, 20, false, 74, 78],
  ["LOTE-HIST-020", "Comercial", 9, 5, 4, 14, true, 76, 73]
].map(([id, type, days, offers, bidders, firstBidH, won, final, reserve]) => ({ id, type, days, offers, bidders, firstBidH, won, final, reserve }));

const avg = arr => arr.length ? arr.reduce((s, v) => s + v, 0) / arr.length : 0;
const winRate = arr => arr.length ? arr.filter(h => h.won).length / arr.length * 100 : 0;

/* Probabilidad de cierre de una subasta en curso (modelo de reglas) */
function closeProbability(lot) {
  const top = topBid(lot.id);
  const reserve = reserveOf(lot.id);
  let score = 25 + Math.min(bidderCount(lot.id), 5) * 8;
  if (top) score += top.percent >= reserve ? 25 : -10 + (top.percent - reserve) * 3;
  if (auctionState(lot.id) === "proxima") score -= 15;
  return Math.round(Math.min(97, Math.max(5, score)));
}

function aiInsights(live) {
  const short = AUCTION_HISTORY.filter(h => h.days <= 7), long = AUCTION_HISTORY.filter(h => h.days > 7);
  const fast = AUCTION_HISTORY.filter(h => h.firstBidH <= 12), slow = AUCTION_HISTORY.filter(h => h.firstBidH > 12);
  const out = !AUCTION_HISTORY.length ? [] : [
    { tone: "ok", title: "Duración ideal de subasta", text: `Las subastas de 7 días o menos convierten ${winRate(short).toFixed(0)}% frente a ${winRate(long).toFixed(0)}% de las más largas. Recomienda ventanas de 5 a 7 días.` },
    { tone: "info", title: "La primera oferta marca el resultado", text: `Cuando la primera oferta llega en menos de 12 h, se adjudica el ${winRate(fast).toFixed(0)}% (vs ${winRate(slow).toFixed(0)}%). Avisa a quienes tienen la cartera en favoritos apenas abra la subasta.` }
  ];
  live.forEach(lot => {
    const top = topBid(lot.id);
    const left = profileOf(lot).endsAt - Date.now();
    if (!top) out.push({ tone: "warn", title: `${refOf(lot.id)} sin ofertas`, text: "Aún no recibe ofertas. Sugerencia: destacarla en el mercado y avisar a quienes la marcaron como favorita." });
    else if (top.percent < reserveOf(lot.id)) out.push({ tone: "warn", title: `${refOf(lot.id)} bajo tarifa`, text: `La mejor oferta (${top.percent}%) está bajo la tarifa del vendedor (${reserveOf(lot.id)}%). Sugerencia: extender 48 h o revisar la tarifa con el vendedor.` });
    else if (left < DAY) out.push({ tone: "ok", title: `${refOf(lot.id)} cierra en menos de 24 h`, text: `Tiene oferta sobre tarifa (${top.percent}%) y ${bidderCount(lot.id)} postores: probabilidad de cierre ${closeProbability(lot)}%.` });
  });
  const pendingBelow = lots.flatMap(l => bidsFor(l.id)).filter(b => b.belowLast && !b.decision).length;
  if (pendingBelow) out.push({ tone: "info", title: "Ofertas bajo la última ofertada", text: `${pendingBelow} ofertas quedaron por debajo de la última y esperan que el vendedor las acepte o rechace.` });
  return out;
}

function renderAdminAnalytics(shell) {
  const live = lots.filter(l => auctionState(l.id) === "vivo");
  const upcoming = lots.filter(l => auctionState(l.id) === "proxima");
  const bids = lots.flatMap(l => bidsFor(l.id));
  const bidders = new Set(bids.map(b => b.buyer)).size;
  const accepted = bids.filter(b => b.decision === "Aceptada").length;
  const rejected = bids.filter(b => b.decision === "Rechazada").length;
  const won = AUCTION_HISTORY.filter(h => h.won);

  const views = lots.reduce((s, l) => s + profileOf(l).likes + profileOf(l).favs + profileOf(l).comments, 0);
  const favs = lots.reduce((s, l) => s + profileOf(l).favs, 0);
  const funnel = [["Visualizaciones", views], ["Favoritos", favs], ["Ofertas", bids.length], ["Sobre tarifa", bids.filter(b => b.percent >= reserveOf(b.lotId)).length], ["Adjudicadas", won.length]];

  const buckets = [["3–5 días", h => h.days <= 5], ["6–7 días", h => h.days > 5 && h.days <= 7], ["8–14 días", h => h.days > 7]]
    .map(([label, fn]) => { const g = AUCTION_HISTORY.filter(fn); return { label, conv: winRate(g), n: g.length, firstBid: avg(g.map(h => h.firstBidH)) }; });

  const icon = { ok: "✓", warn: "!", info: "i" };

  shell.innerHTML = `
    ${adminHeader()}
    <main class="admin-main">
      <div class="section-kicker">ANALÍTICA DE SUBASTAS</div>
      <h2 class="admin-h2">Subastas, tiempos y conversión</h2>
      <p class="admin-sub">Todo el detalle de las subastas en curso y del histórico: tiempos, ofertas, tarifas y conversión.</p>

      <div class="kpi-grid">
        ${kpiCard("Subastas en vivo", live.length, `${upcoming.length} próximas`, "up", "scrollToId('admin-live')")}
        ${kpiCard("Ofertas en curso", bids.length, `${bidders} postores únicos`, "up", "scrollToId('admin-live')")}
        ${kpiCard("Conversión histórica", winRate(AUCTION_HISTORY).toFixed(0) + "%", `${won.length} de ${AUCTION_HISTORY.length} subastas adjudicadas`, "up", "scrollToId('admin-history')")}
        ${kpiCard("Duración promedio", avg(AUCTION_HISTORY.map(h => h.days)).toFixed(1) + " días", `1.ª oferta en ${avg(AUCTION_HISTORY.map(h => h.firstBidH)).toFixed(0)} h en promedio`, "up", "scrollToId('admin-history')")}
      </div>

      <div class="ai-card">
        <div class="ai-card-head"><div class="ai-avatar">B²</div><div><strong>Lectura automática de tiempos y conversión</strong><span>Análisis automático del histórico y de las subastas en curso (modelo de reglas sobre datos demo)</span></div></div>
        <div class="ai-insights">${aiInsights(live).map(i => `<div class="ai-insight ${i.tone}"><b>${icon[i.tone]}</b><div><strong>${escapeHtml(i.title)}</strong><span>${escapeHtml(i.text)}</span></div></div>`).join("")}</div>
      </div>

      <div class="dashboard-chart-grid" style="grid-template-columns:repeat(2,minmax(0,1fr))">
        <div class="dashboard-chart-card">
          <div class="dashboard-chart-header"><div><div class="chart-kicker">EMBUDO</div><h3>Conversión del mercado</h3><p>De la visualización a la adjudicación</p></div></div>
          <div class="funnel">${funnel.map(([label, v], i) => `
            <div class="funnel-row"><span>${label}</span><div class="funnel-track"><b style="width:${Math.max(4, v / (funnel[0][1] || 1) * 100)}%"></b></div><strong>${fmtN(v)}</strong>
            <small>${i ? (v / (funnel[i - 1][1] || 1) * 100).toFixed(0) + "%" : ""}</small></div>`).join("")}</div>
        </div>
        <div class="dashboard-chart-card">
          <div class="dashboard-chart-header"><div><div class="chart-kicker">TIEMPOS</div><h3>Conversión según duración</h3><p>Subastas cerradas agrupadas por días de duración</p></div></div>
          <div class="activity-chart" style="grid-template-columns:repeat(3,minmax(0,1fr))">${buckets.map((b, i) => `
            <div class="activity-column ${i === 1 ? "current" : ""}">
              <div class="activity-value" style="height:${Math.max(6, b.conv)}%"><b>${b.conv.toFixed(0)}%</b></div>
              <span>${b.label}<br>${b.n} subastas · 1.ª oferta ${b.firstBid.toFixed(0)} h</span>
            </div>`).join("")}</div>
        </div>
      </div>

      <div class="card" id="admin-live" style="margin-top:18px">
        <div class="card-header"><div><h3>Subastas en curso y próximas</h3><p>Decisiones de los vendedores: ${accepted} aceptadas · ${rejected} rechazadas</p></div></div>
        <div class="table-wrap"><table><thead><tr>
          <th>Referencia del proceso</th><th>Estado</th><th>Tiempo</th><th>Duración</th><th>Ofertas</th><th>Postores</th><th>Más alta</th><th>Tarifa</th><th>Bajo la última</th><th>Prob. de cierre</th>
        </tr></thead><tbody>
          ${[...live, ...upcoming].map(lot => {
            const p = profileOf(lot), top = topBid(lot.id), lb = bidsFor(lot.id);
            const prob = closeProbability(lot);
            const st = auctionState(lot.id);
            return `<tr>
              <td><strong style="color:var(--navy)">${refOf(lot.id)}</strong><br><small style="color:var(--muted-2)">${lot.type} · ${escapeHtml(lot.vendedor)}</small></td>
              <td><span class="state-chip ${st}">${st === "vivo" ? "<i></i> En vivo" : "Próxima"}</span></td>
              <td><small class="cd-label">${cdLabel(lot.id)}</small> ${cdHtml(lot.id)}</td>
              <td>${((p.endsAt - p.startsAt) / DAY).toFixed(1)} días</td>
              <td>${lb.length}</td><td>${bidderCount(lot.id)}</td>
              <td>${top ? top.percent + "%" : "—"}</td>
              <td>${reserveOf(lot.id)}% ${top ? reserveBadge(top.percent, reserveOf(lot.id)) : ""}</td>
              <td>${lb.filter(b => b.belowLast).length}</td>
              <td><div class="prob"><div><b style="width:${prob}%"></b></div><strong>${prob}%</strong></div></td>
            </tr>`;
          }).join("")}
        </tbody></table></div>
      </div>

      <div class="card" style="margin-top:18px">
        <div class="card-header"><div><h3>Operaciones en cierre</h3><p>Seguimiento de firmas, pago, entrega y paz y salvo</p></div></div>
        ${(appState.operations || []).filter(o => o.status !== "Cancelada").length ? `<div class="table-wrap"><table><thead><tr>
          <th>Operación</th><th>Referencia del proceso</th><th>Entidad vendedora</th><th>Casa de cobranza</th><th>Valor</th><th>Avance</th><th>Siguiente paso</th><th>Estado</th>
        </tr></thead><tbody>
          ${(appState.operations || []).filter(o => o.status !== "Cancelada").map(o => {
            const st = nextStep(o);
            return `<tr>
              <td><strong>${o.id}</strong></td><td>${refOf(o.lotId)}</td><td>${escapeHtml(o.seller)}</td><td>${escapeHtml(o.buyer)}</td>
              <td>${fmtM(o.value)}</td>
              <td><div class="prob"><div><b style="width:${stepsDone(o) / CLOSING_STEPS.length * 100}%"></b></div><strong>${stepsDone(o)}/${CLOSING_STEPS.length}</strong></div></td>
              <td>${st ? `${st.label} · ${st.role}` : "—"}</td>
              <td><span class="badge ${o.status === "Cerrada" ? "badge-green" : "badge-gold"}">${o.status}</span></td>
            </tr>`;
          }).join("")}
        </tbody></table></div>` : `<div class="page-placeholder" style="margin:22px"><strong>Sin operaciones en cierre</strong><span>Aparecerán cuando un vendedor adjudique una oferta.</span></div>`}
      </div>

      <div class="card" id="admin-history" style="margin-top:18px">
        <div class="card-header"><div><h3>Histórico de subastas</h3><p>Base del análisis de conversión</p></div></div>
        <div class="table-wrap"><table><thead><tr>
          <th>Referencia del proceso</th><th>Tipo</th><th>Duración</th><th>1.ª oferta</th><th>Ofertas</th><th>Postores</th><th>% final</th><th>Tarifa</th><th>Resultado</th>
        </tr></thead><tbody>
          ${AUCTION_HISTORY.map(h => `<tr>
            <td><strong>${refOf(h.id) === h.id ? h.id.replace("LOTE-", "") : refOf(h.id)}</strong></td><td>${h.type}</td><td>${h.days} días</td><td>${h.firstBidH} h</td><td>${h.offers}</td><td>${h.bidders}</td>
            <td>${h.final}%</td><td>${h.reserve}%</td>
            <td><span class="badge ${h.won ? "badge-green" : "badge-red"}">${h.won ? "Adjudicada" : "Desierta"}</span></td>
          </tr>`).join("")}
        </tbody></table></div>
      </div>
    </main>`;
  startCountdowns();
}
