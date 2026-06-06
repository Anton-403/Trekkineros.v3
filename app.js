// ============================================
//  TREKKINERO - app.js v3
//  Catálogo | Fotos | Admin | Métricas
// ============================================

// ─── CONFIGURACIÓN ─────────────────────────
const CONFIG = {
  whatsappNumero: "59168773185",
  negocio: "Trekkineros",
};

// ─── CREDENCIALES ADMIN (hash SHA-256) ──────────
// Para generar un nuevo hash:
//   1. Abre la consola del navegador (F12)
//   2. Pega: hashearTexto("tu_nueva_contraseña").then(h => console.log(h))
//   3. Copia el hash resultante y reemplaza ADMIN_PASS_HASH
// ⚠️ La contraseña NUNCA se guarda en texto plano aquí.
const ADMIN_USER      = "admin";
const ADMIN_PASS_HASH = "bd24f811b4b5d90ec1032e9102bcad2bcbe3b3f5efa550f5877969577e824a72";
// ^ Hash SHA-256 de "trekkinero2026" — cámbialo por el hash de tu propia contraseña
const SESSION_KEY = "tk_session";
const SESSION_MS  = 2 * 60 * 60 * 1000; // 2 horas

// ─── SEGURIDAD: bloqueo por intentos fallidos ─
const MAX_INTENTOS = 5;
const BLOQUEO_MS   = 15 * 60 * 1000; // 15 minutos
let intentosFallidos = 0;
let bloqueadoHasta   = 0;

// ─── WEB CRYPTO: hash SHA-256 ─────────────────
async function hashearTexto(texto) {
  const encoder = new TextEncoder();
  const data     = encoder.encode(texto);
  const hashBuf  = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hashBuf))
    .map(b => b.toString(16).padStart(2, "0"))
    .join("");
}

// ─── DATOS POR DEFECTO ──────────────────────
const PRODUCTOS_DEFAULT = [
  { id:1,  nombre:"Gorra Clásica",        cat:"gorras",     precio:85,  emoji:"🧢", color:"#d4a96a", talla:"S, M, L, XL",            desc:"Diseño casual con visera rígida. Ajustable, perfecta para el día a día.", fotos:[] },
  { id:2,  nombre:"Gorra Deportiva",      cat:"gorras",     precio:95,  emoji:"🧢", color:"#7a9e7e", talla:"S, M, L, XL",            desc:"Tela transpirable, ideal para deporte y trekking ligero.", fotos:[] },
  { id:3,  nombre:"Sombrero Trekking Pro",cat:"sombreros",  precio:180, emoji:"🎩", color:"#c4a882", talla:"S, M, L",                desc:"Ala ancha con protección UV. Ideal para largas caminatas bajo el sol.", fotos:[] },
  { id:4,  nombre:"Sombrero Plegable",    cat:"sombreros",  precio:150, emoji:"🎩", color:"#8b9e6e", talla:"Talla única",            desc:"Liviano y compacto. Se dobla y cabe en cualquier mochila.", fotos:[] },
  { id:5,  nombre:"Abrigo Montañero",     cat:"abrigos",    precio:450, emoji:"🧥", color:"#5c7a8a", talla:"XS, S, M, L, XL, XXL",   desc:"Cortaviento impermeable, apto para temperaturas bajo cero. Varios colores.", fotos:[] },
  { id:6,  nombre:"Abrigo Urbano",        cat:"abrigos",    precio:380, emoji:"🧥", color:"#8a7060", talla:"XS, S, M, L, XL, XXL",   desc:"Diseño moderno para ciudad. Cálido y estiloso para el invierno.", fotos:[] },
  { id:7,  nombre:"Cinturón Trekking",    cat:"cinturones", precio:120, emoji:"🪢", color:"#a07040", talla:"80cm, 90cm, 100cm, 110cm", desc:"Resistente y ajustable. Con hebilla metálica y porta-herramientas lateral.", fotos:[] },
  { id:8,  nombre:"Cinturón de Guitarra", cat:"cinturones", precio:200, emoji:"🎸", color:"#6e4e8a", talla:"Ajustable",              desc:"Cuero genuino con bordado artesanal. Ancho ajustable. Para músicos con estilo.", fotos:[] },
  { id:9,  nombre:"Mochila Trekking 30L", cat:"otros",      precio:320, emoji:"🎒", color:"#7aabb0", talla:""         ,              desc:"Resistente al agua, con sistema ergonómico de carga. Ideal para rutas largas.", fotos:[] },
  { id:10, nombre:"Bufanda Térmica",      cat:"otros",      precio:75,  emoji:"🧣", color:"#b07a6e", talla:"Talla única",            desc:"Tejido polar suave. Protege del frío en cualquier clima.", fotos:[] },
];

// ─── ESTADO ─────────────────────────────────
let productos  = cargarStorage("tk_productos", PRODUCTOS_DEFAULT);
let ventas     = cargarStorage("tk_ventas", []);
let editandoId = null;
let fotosTemp  = [];           // fotos en base64 durante edición
let chartsInst = {};
let productoSeleccionado = { nombre:"", precio:"" };
let pedidoProductoId = null;
// lightbox
let lbFotos = [];
let lbIdx   = 0;

// ─── STORAGE ────────────────────────────────
function cargarStorage(key, fallback) {
  try { const d = localStorage.getItem(key); return d ? JSON.parse(d) : fallback; }
  catch { return fallback; }
}
function guardarStorage(key, data) {
  try { localStorage.setItem(key, JSON.stringify(data)); }
  catch(e) { toast("Almacenamiento lleno. Reduce el tamaño de las fotos.", "error"); }
}

// ─── AUTH ────────────────────────────────────
function estaLogueado() {
  try {
    const s = JSON.parse(sessionStorage.getItem(SESSION_KEY));
    return s && s.expira > Date.now();
  } catch { return false; }
}
function iniciarSesion() {
  sessionStorage.setItem(SESSION_KEY, JSON.stringify({ expira: Date.now() + SESSION_MS }));
}
function cerrarSesion() {
  sessionStorage.removeItem(SESSION_KEY);
  actualizarBtnAdmin();
  toast("Sesión cerrada");
}
function actualizarBtnAdmin() {
  const btn = document.getElementById("btnAdminNav");
  if (!btn) return;
  if (estaLogueado()) {
    btn.innerHTML = '<span class="admin-logged"><span class="admin-badge">✔ Admin</span>&nbsp;<button onclick="cerrarSesion()" style="background:none;border:none;cursor:pointer;font-size:0.75rem;color:#e05555;font-family:inherit;">Salir</button></span>';
    btn.onclick = null;
  } else {
    btn.innerHTML = "⚙️ Admin";
    btn.onclick = abrirAdmin;
  }
}

// ─── ADMIN ───────────────────────────────────
function abrirAdmin() {
  if (estaLogueado()) {
    document.getElementById("adminModal").classList.add("open");
    cambiarTab("productos");
  } else {
    document.getElementById("loginUsuario").value = "";
    document.getElementById("loginPassword").value = "";
    document.getElementById("loginPassword").type = "password";
    document.getElementById("togglePassBtn").textContent = "👁";
    document.getElementById("loginError").textContent = "";
    document.getElementById("loginModal").classList.add("open");
    setTimeout(() => document.getElementById("loginUsuario").focus(), 120);
  }
}

function cambiarTab(tab) {
  document.querySelectorAll(".tab-content").forEach(el => el.style.display = "none");
  document.querySelectorAll(".tab").forEach(el => el.classList.remove("active"));
  document.getElementById("tab-" + tab).style.display = "block";
  const idx = ["productos","metricas","ventas"].indexOf(tab);
  document.querySelectorAll(".tab")[idx].classList.add("active");
  if (tab === "productos") renderTablaAdmin();
  if (tab === "metricas")  renderMetricas();
  if (tab === "ventas")    renderTabVentas();
}

// ─── LOGIN ───────────────────────────────────
async function intentarLogin() {
  const user  = document.getElementById("loginUsuario").value.trim();
  const pass  = document.getElementById("loginPassword").value;
  const errEl = document.getElementById("loginError");
  const btnLogin = document.querySelector(".btn-login");

  // Verificar bloqueo
  if (Date.now() < bloqueadoHasta) {
    const mins = Math.ceil((bloqueadoHasta - Date.now()) / 60000);
    errEl.textContent = `Demasiados intentos. Espera ${mins} minuto(s).`;
    return;
  }

  // Validación básica
  if (!user || !pass) { errEl.textContent = "Completa ambos campos."; return; }
  if (user.length > 50 || pass.length > 100) { errEl.textContent = "Datos inválidos."; return; }

  // Mostrar estado de carga
  if (btnLogin) { btnLogin.textContent = "Verificando…"; btnLogin.disabled = true; }

  try {
    const hashIngresado = await hashearTexto(pass);
    const credencialesOk = (user === ADMIN_USER && hashIngresado === ADMIN_PASS_HASH);

    if (credencialesOk) {
      intentosFallidos = 0;
      errEl.textContent = "";
      iniciarSesion();
      cerrarModal("loginModal");
      actualizarBtnAdmin();
      document.getElementById("adminModal").classList.add("open");
      cambiarTab("productos");
      toast("Bienvenido, administrador");
    } else {
      intentosFallidos++;
      document.getElementById("loginPassword").value = "";
      if (intentosFallidos >= MAX_INTENTOS) {
        bloqueadoHasta = Date.now() + BLOQUEO_MS;
        errEl.textContent = `Cuenta bloqueada 15 min. (${MAX_INTENTOS} intentos fallidos).`;
      } else {
        const restantes = MAX_INTENTOS - intentosFallidos;
        errEl.textContent = `Credenciales incorrectas. ${restantes} intento(s) restante(s).`;
      }
      errEl.style.animation = "none";
      void errEl.offsetWidth;
      errEl.style.animation = "shake 0.3s ease";
      document.getElementById("loginPassword").focus();
    }
  } catch (err) {
    errEl.textContent = "Error de seguridad. Intenta de nuevo.";
    console.error("Error al verificar credenciales:", err);
  } finally {
    if (btnLogin) { btnLogin.textContent = "Ingresar →"; btnLogin.disabled = false; }
  }
}
function togglePass() {
  const inp = document.getElementById("loginPassword");
  const btn = document.getElementById("togglePassBtn");
  inp.type = inp.type === "password" ? "text" : "password";
  btn.textContent = inp.type === "password" ? "👁" : "🙈";  //Se verá en el txt de la contraseña
}

// ─── TOAST ───────────────────────────────────
function toast(msg, tipo = "success") {
  let el = document.getElementById("toastEl");
  if (!el) {
    el = document.createElement("div");
    el.id = "toastEl"; el.className = "toast";
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.className = "toast " + tipo + " show";
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove("show"), 3000);
}

// ─── CERRAR MODAL ────────────────────────────
function cerrarModal(id) {
  document.getElementById(id).classList.remove("open");
}

// ─── RENDER CATÁLOGO ─────────────────────────
function renderCatalogo(filtro) {
  filtro = filtro || "todos";
  const grid    = document.getElementById("productosGrid");
  const filtros = document.getElementById("filtrosContainer");

  const cats = ["todos", ...new Set(productos.map(p => p.cat))];
  filtros.innerHTML = cats.map(c =>
    `<button class="filtro ${c === filtro ? "active" : ""}" onclick="renderCatalogo('${c}')">${c === "todos" ? "Todos" : capitalizar(c)}</button>`
  ).join("");

  const lista = filtro === "todos" ? productos : productos.filter(p => p.cat === filtro);
  if (!lista.length) {
    grid.innerHTML = `<p style="color:var(--text-muted);grid-column:1/-1;text-align:center;padding:40px;">No hay productos en esta categoría.</p>`;
    return;
  }
  grid.innerHTML = lista.map(p => {
    const fotos = p.fotos && p.fotos.length ? p.fotos : null;
    const imgHtml = fotos
      ? `<img src="${fotos[0]}" alt="${p.nombre}" loading="lazy"/>
         ${fotos.length > 1 ? `<span class="img-count">+${fotos.length} fotos</span>` : ""}`
      : `<span class="emoji-prod">${p.emoji}</span>`;
    return `
    <div class="producto-card" data-id="${p.id}">
      <div class="card-img" style="${fotos ? "" : "background:" + p.color + ";"}" onclick="${fotos ? "abrirLightbox(" + p.id + ")" : ""}">
        ${imgHtml}
      </div>
      <div class="card-body">
        <span class="badge">${capitalizar(p.cat)}</span>
        <h3>${p.nombre}</h3>
        <p>${p.desc}</p>
        ${p.talla ? `<div class="card-talla"><span>TALLA📏:</span> ${p.talla}</div>` : ""}
        <div class="card-footer">
          <span class="precio">Bs. ${p.precio}</span>
          <button class="btn-wa" onclick="pedirWhatsApp('${esc(p.nombre)}','Bs. ${p.precio}',${p.id})">💬 Pedir</button>
        </div>
      </div>
    </div>`;
  }).join("");
}

// ─── LIGHTBOX ────────────────────────────────
function abrirLightbox(productoId) {
  const p = productos.find(x => x.id === productoId);
  if (!p || !p.fotos || !p.fotos.length) return;
  lbFotos = p.fotos;
  lbIdx   = 0;
  actualizarLightbox();
  document.getElementById("lightboxModal").classList.add("open");
}
function actualizarLightbox() {
  document.getElementById("lbImg").src = lbFotos[lbIdx];
  document.getElementById("lbCounter").textContent = `${lbIdx + 1} / ${lbFotos.length}`;
  const thumbs = document.getElementById("lbThumbs");
  thumbs.innerHTML = lbFotos.map((f, i) =>
    `<img src="${f}" class="${i === lbIdx ? "active" : ""}" onclick="lbGoto(${i})" alt="foto ${i+1}"/>`
  ).join("");
  const prev = document.querySelector(".lb-prev");
  const next = document.querySelector(".lb-next");
  if (prev) prev.style.display = lbFotos.length > 1 ? "flex" : "none";
  if (next) next.style.display = lbFotos.length > 1 ? "flex" : "none";
}
function lbNav(dir) {
  lbIdx = (lbIdx + dir + lbFotos.length) % lbFotos.length;
  actualizarLightbox();
}
function lbGoto(i) { lbIdx = i; actualizarLightbox(); }

// ─── WHATSAPP ────────────────────────────────
function pedirWhatsApp(nombre, precio, id) {
  pedidoProductoId = id;
  productoSeleccionado = { nombre, precio };
  const p     = productos.find(x => x.id === id);
  const modal = document.getElementById("waModal");
  modal.classList.add("open");
  setTimeout(() => {
    document.getElementById("modalProducto").textContent = nombre;
    document.getElementById("modalPrecio").textContent   = precio;
    document.getElementById("clienteNombre").value    = "";
    document.getElementById("clienteCantidad").value  = 1;
    document.getElementById("clienteMensaje").value   = "";

    // Mostrar miniatura del producto en el modal
    const fotoWrap = document.getElementById("waFotoProducto");
    const fotoImg  = document.getElementById("waFotoImg");
    const fotoEmoji= document.getElementById("waFotoEmoji");
    if (p && p.fotos && p.fotos.length) {
      fotoImg.src            = p.fotos[0];
      fotoImg.style.display  = "block";
      fotoEmoji.style.display= "none";
      fotoWrap.style.display = "flex";
    } else if (p) {
      fotoEmoji.textContent  = p.emoji || "🛍️";
      fotoEmoji.style.display= "block";
      fotoImg.style.display  = "none";
      fotoWrap.style.display = "flex";
    } else {
      fotoWrap.style.display = "none";
    }
    // Limpiar errores de validación previos
    ["clienteNombre","clienteCantidad"].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.classList.remove("campo-invalido");
    });
    const errBox = document.getElementById("waErrorBox");
    if (errBox) errBox.style.display = "none";
  }, 10);
}
/*function enviarWhatsApp() {
  const nombre   = document.getElementById("clienteNombre").value.trim();
  const cantidad = document.getElementById("clienteCantidad").value || "1";
  const mensaje  = document.getElementById("clienteMensaje").value.trim();
  let txt = `Hola ${CONFIG.negocio} 👋\n\nMe interesa hacer un pedido:\n`;
  txt += `📦 Producto: *${productoSeleccionado.nombre}*\n`;
  txt += `💰 Precio: *${productoSeleccionado.precio}*\n`;
  txt += `🔢 Cantidad: *${cantidad}*\n`;
  if (nombre)  txt += `👤 Mi nombre: *${nombre}*\n`;
  if (mensaje) txt += `📝 Nota: ${mensaje}\n`;
  txt += `\n¿Puedes confirmarme disponibilidad? ¡Gracias!`;
  if (pedidoProductoId) {
    const p = productos.find(x => x.id === pedidoProductoId);
    if (p) { p.pedidos = (p.pedidos || 0) + 1; guardarStorage("tk_productos", productos); }
  }
  window.open(`https://wa.me/${CONFIG.whatsappNumero}?text=${encodeURIComponent(txt)}`, "_blank");
  cerrarModal("waModal");
}*/
function enviarWhatsApp() {
  const nombre    = document.getElementById("clienteNombre").value.trim();
  const cantidad  = parseInt(document.getElementById("clienteCantidad").value);
  const mensaje   = document.getElementById("clienteMensaje").value.trim();
  const errBox    = document.getElementById("waErrorBox");
  const errMsg    = document.getElementById("waErrorMsg");

  // Limpiar estado anterior
  ["clienteNombre","clienteCantidad"].forEach(id =>
    document.getElementById(id).classList.remove("campo-invalido")
  );

  // Validar campos obligatorios
  const errores = [];
  if (!nombre) {
    errores.push("Tu nombre es obligatorio.");
    document.getElementById("clienteNombre").classList.add("campo-invalido");
  }
  if (!cantidad || cantidad < 1) {
    errores.push("La cantidad debe ser al menos 1.");
    document.getElementById("clienteCantidad").classList.add("campo-invalido");
  }

  if (errores.length > 0) {
    errMsg.innerHTML = errores.map(e => `• ${e}`).join("<br>");
    errBox.style.display = "flex";
    errBox.scrollIntoView({ behavior: "smooth", block: "nearest" });
    return; // ← No envía hasta que estén completos
  }

  errBox.style.display = "none";

  // Obtener talla del producto si tiene
  const p = pedidoProductoId ? productos.find(x => x.id === pedidoProductoId) : null;

  let txt = `Hola ${CONFIG.negocio} 👋\n\nMe interesa hacer un pedido:\n`;
  txt += `📦 Producto: *${productoSeleccionado.nombre}*\n`;
  txt += `💰 Precio: *${productoSeleccionado.precio}*\n`;
  txt += `🔢 Cantidad: *${cantidad}*\n`;
  if (p && p.talla) txt += `📏 Talla disponible: *${p.talla}*\n`;
  txt += `👤 Mi nombre: *${nombre}*\n`;
  if (mensaje) txt += `📝 Nota: ${mensaje}\n`;
  // Si el producto tiene fotos, invitar a enviarlas por WA
  if (p && p.fotos && p.fotos.length) {
    txt += `\n📸 _(Adjunto la foto del producto que quiero)_\n`;
  }
  txt += `\n¿Puedes confirmarme disponibilidad? ¡Gracias!`;

  if (p) { p.pedidos = (p.pedidos || 0) + 1; guardarStorage("tk_productos", productos); }
  window.open(`https://wa.me/${CONFIG.whatsappNumero}?text=${encodeURIComponent(txt)}`, "_blank");
  cerrarModal("waModal");
}

// ─── TABLA ADMIN ─────────────────────────────
function renderTablaAdmin() {
  cancelarForm(); // asegura que el form esté cerrado
  const tbody = document.getElementById("tablaAdminBody");
  if (!productos.length) {
    tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;color:var(--text-muted);padding:28px;">No hay productos. Agrega el primero.</td></tr>`;
    return;
  }
  tbody.innerHTML = productos.map(p => {
    const thumb = p.fotos && p.fotos.length
      ? `<img src="${p.fotos[0]}" class="td-thumb" alt="${p.nombre}"/>`
      : `<div class="td-emoji" style="background:${p.color}20;">${p.emoji}</div>`;
    return `<tr>
      <td>
        <div class="td-nombre">
          ${thumb}
          <div>
            <strong>${p.nombre}</strong>
            <small>${p.desc.substring(0, 40)}…</small>
          </div>
        </div>
      </td>
      <td class="hide-xs"><span class="badge-cat">${capitalizar(p.cat)}</span></td>
      <td>${p.talla ? `<span class="badge-talla">${p.talla}</span>` : "—"}</td>
      <td><strong>Bs. ${p.precio}</strong></td>
      <td class="hide-xs"><span class="pedidos-count">${p.pedidos || 0}</span></td>
      <td>
        <button class="btn-edit" onclick="editarProducto(${p.id})">✏️</button>
        <button class="btn-del"  onclick="eliminarProducto(${p.id})">🗑</button>
      </td>
    </tr>`;
  }).join("");
}

// ─── FOTOS ───────────────────────────────────
const MAX_FOTOS = 5;

function onFotosSelected(event) {
  const archivos = Array.from(event.target.files);
  const libres   = MAX_FOTOS - fotosTemp.length;
  if (libres <= 0) { toast("Máximo 5 fotos por producto", "error"); return; }

  const aCargr = archivos.slice(0, libres);
  let cargadas = 0;

  aCargr.forEach(file => {
    if (!file.type.startsWith("image/")) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      // Comprimir antes de guardar
      comprimirImagen(e.target.result, 800, 0.75, (b64) => {
        fotosTemp.push(b64);
        cargadas++;
        if (cargadas === aCargr.length) renderFotoPreview();
      });
    };
    reader.readAsDataURL(file);
  });

  // Reset input para poder volver a seleccionar el mismo archivo
  event.target.value = "";
}

function comprimirImagen(src, maxSize, quality, cb) {
  const img = new Image();
  img.onload = () => {
    let w = img.width, h = img.height;
    if (w > maxSize || h > maxSize) {
      if (w > h) { h = Math.round(h * maxSize / w); w = maxSize; }
      else       { w = Math.round(w * maxSize / h); h = maxSize; }
    }
    const canvas = document.createElement("canvas");
    canvas.width = w; canvas.height = h;
    canvas.getContext("2d").drawImage(img, 0, 0, w, h);
    cb(canvas.toDataURL("image/jpeg", quality));
  };
  img.src = src;
}

function renderFotoPreview() {
  const grid     = document.getElementById("fotoPreviewGrid");
  const countEl  = document.getElementById("fotoCount");
  const dropArea = document.getElementById("fotoDropArea");

  grid.innerHTML = fotosTemp.map((b64, i) => `
    <div class="foto-thumb-wrap">
      <img src="${b64}" alt="foto ${i+1}"/>
      <button class="foto-thumb-del" onclick="quitarFoto(${i})" title="Quitar">✕</button>
    </div>
  `).join("");

  const n    = fotosTemp.length;
  const max  = n >= MAX_FOTOS;
  countEl.textContent   = `${n} de ${MAX_FOTOS} fotos cargadas`;
  countEl.className     = "foto-count" + (max ? " limite" : "");
  dropArea.style.display = max ? "none" : "flex";
}

function quitarFoto(i) {
  fotosTemp.splice(i, 1);
  renderFotoPreview();
}

// ─── FORM PRODUCTO ───────────────────────────
function abrirFormProducto() {
  editandoId = null;
  fotosTemp  = [];
  document.getElementById("formTitulo").textContent = "➕ Nuevo Producto";
  document.getElementById("fpNombre").value      = "";
  document.getElementById("fpCategoria").value   = "gorras";
  document.getElementById("fpPrecio").value      = "";
  document.getElementById("fpEmoji").value       = "🛍️";
  document.getElementById("fpColor").value       = "#7a9e7e";
  document.getElementById("fpTalla").value       = "";
  document.getElementById("fpDescripcion").value = "";
  renderFotoPreview();
  const form = document.getElementById("formProducto");
  form.style.display = "block";
  form.scrollIntoView({ behavior: "smooth", block: "start" });
  document.getElementById("fpNombre").focus();
}

function editarProducto(id) {
  const p = productos.find(x => x.id === id);
  if (!p) return;
  editandoId = id;
  fotosTemp  = p.fotos ? [...p.fotos] : [];
  document.getElementById("formTitulo").textContent = "✏️ Editar Producto";
  document.getElementById("fpNombre").value      = p.nombre;
  document.getElementById("fpCategoria").value   = p.cat;
  document.getElementById("fpPrecio").value      = p.precio;
  document.getElementById("fpEmoji").value       = p.emoji;
  document.getElementById("fpColor").value       = p.color;
  document.getElementById("fpTalla").value       = p.talla;
  document.getElementById("fpDescripcion").value = p.desc;
  renderFotoPreview();
  const form = document.getElementById("formProducto");
  form.style.display = "block";
  form.scrollIntoView({ behavior: "smooth", block: "start" });
}

function cancelarForm() {
  const form = document.getElementById("formProducto");
  if (form) form.style.display = "none";
  editandoId = null;
  fotosTemp  = [];
}

function guardarProducto() {
  const nombre = document.getElementById("fpNombre").value.trim();
  const cat    = document.getElementById("fpCategoria").value;
  const precio = parseFloat(document.getElementById("fpPrecio").value);
  const emoji  = document.getElementById("fpEmoji").value.trim() || "🛍️";
  const color  = document.getElementById("fpColor").value;
  const talla  = document.getElementById("fpTalla").value;
  const desc   = document.getElementById("fpDescripcion").value.trim();

  if (!nombre)    { toast("El nombre es obligatorio.", "error"); return; }
  if (!precio || precio <= 0) { toast("Ingresa un precio válido.", "error"); return; }
  if (!desc)      { toast("La descripción es obligatoria.", "error"); return; }

  if (editandoId !== null) {
    const idx = productos.findIndex(x => x.id === editandoId);
    if (idx !== -1) {
      productos[idx] = { ...productos[idx], nombre, cat, precio, emoji, color, talla, desc, fotos: [...fotosTemp] };
      toast("✅ Producto actualizado");
    }
  } else {
    const nuevoId = productos.length ? Math.max(...productos.map(p => p.id)) + 1 : 1;
    productos.push({ id: nuevoId, nombre, cat, precio, emoji, color, talla, desc, fotos: [...fotosTemp], pedidos: 0 });
    toast("✅ Producto agregado");
  }

  guardarStorage("tk_productos", productos);
  cancelarForm();
  renderTablaAdmin();
  renderCatalogo();
}

function eliminarProducto(id) {
  const p = productos.find(x => x.id === id);
  if (!p) return;
  if (!confirm(`¿Eliminar "${p.nombre}"? Esta acción no se puede deshacer.`)) return;
  productos = productos.filter(x => x.id !== id);
  guardarStorage("tk_productos", productos);
  renderTablaAdmin();
  renderCatalogo();
  toast("Producto eliminado", "error");
}

// ─── MÉTRICAS ────────────────────────────────
function renderMetricas() {
  const totalProductos = productos.length;
  const totalPedidos   = productos.reduce((s, p) => s + (p.pedidos || 0), 0);
  const totalVentas    = ventas.length;
  const totalIngresos  = ventas.reduce((s, v) => s + (v.total || 0), 0);

  document.getElementById("metricasCards").innerHTML = [
    { icon:"📦", val:totalProductos,  label:"Productos",   c1:"#2d5a3d", c2:"#4a8a5e" },
    { icon:"💬", val:totalPedidos,    label:"Pedidos WA",  c1:"#25a244", c2:"#1ebe5c" },
    { icon:"✅", val:totalVentas,     label:"Ventas",      c1:"#c8843a", c2:"#e09a50" },
    { icon:"💰", val:totalIngresos,   label:"Ingresos Bs.",c1:"#4a5a8a", c2:"#6a7aaa" },
  ].map(c => `
    <div class="metrica-card" style="--c1:${c.c1};--c2:${c.c2};">
      <div class="mc-icon">${c.icon}</div>
      <div class="mc-valor">${c.val}</div>
      <div class="mc-label">${c.label}</div>
    </div>`).join("");

  ["chartPedidos","chartCategorias","chartHistorial"].forEach(id => {
    if (chartsInst[id]) { chartsInst[id].destroy(); delete chartsInst[id]; }
  });

  const top = [...productos].sort((a,b) => (b.pedidos||0)-(a.pedidos||0)).slice(0,8);
  chartsInst.chartPedidos = new Chart(document.getElementById("chartPedidos"), {
    type:"bar",
    data:{ labels:top.map(p => p.nombre.slice(0,14)), datasets:[{ label:"Pedidos", data:top.map(p=>p.pedidos||0), backgroundColor:"#2d5a3d", borderRadius:5 }] },
    options:{ responsive:true, plugins:{legend:{display:false}}, scales:{y:{beginAtZero:true, ticks:{stepSize:1}}} }
  });

  const cats = {};
  ventas.forEach(v => { const p = productos.find(x=>x.id===v.productoId); if(p) cats[p.cat]=(cats[p.cat]||0)+v.total; });
  const ck = Object.keys(cats);
  chartsInst.chartCategorias = new Chart(document.getElementById("chartCategorias"), {
    type:"doughnut",
    data:{ labels:ck.map(capitalizar), datasets:[{ data:ck.map(k=>cats[k]), backgroundColor:["#2d5a3d","#c8843a","#5c7a8a","#6e4e8a","#a07040"], borderWidth:0 }] },
    options:{ responsive:true, plugins:{legend:{position:"bottom"}} }
  });

  const ult = [...ventas].slice(-10);
  chartsInst.chartHistorial = new Chart(document.getElementById("chartHistorial"), {
    type:"line",
    data:{ labels:ult.map(v=>v.fecha), datasets:[{ label:"Bs.", data:ult.map(v=>v.total), borderColor:"#c8843a", backgroundColor:"rgba(200,132,58,0.1)", tension:0.4, fill:true, pointRadius:4 }] },
    options:{ responsive:true, scales:{y:{beginAtZero:true}} }
  });
}

// ─── VENTAS ──────────────────────────────────
function renderTabVentas() {
  document.getElementById("ventaProducto").innerHTML =
    productos.map(p => `<option value="${p.id}">${p.nombre} — Bs. ${p.precio}</option>`).join("");
  renderHistorial();
}
function registrarVenta() {
  const productoId = parseInt(document.getElementById("ventaProducto").value);
  const cantidad   = parseInt(document.getElementById("ventaCantidad").value) || 1;
  const cliente    = document.getElementById("ventaCliente").value.trim();
  const fecha      = document.getElementById("ventaFecha").value || new Date().toISOString().slice(0,10);
  const nota       = document.getElementById("ventaNota").value.trim();
  const p = productos.find(x => x.id === productoId);
  if (!p) { toast("Selecciona un producto válido", "error"); return; }
  const total = p.precio * cantidad;
  ventas.push({ id:Date.now(), productoId, productoNombre:p.nombre, cantidad, total, cliente, fecha, nota });
  guardarStorage("tk_ventas", ventas);
  p.pedidos = (p.pedidos || 0) + cantidad;
  guardarStorage("tk_productos", productos);
  document.getElementById("ventaCliente").value = "";
  document.getElementById("ventaCantidad").value = 1;
  document.getElementById("ventaNota").value = "";
  renderHistorial();
  toast(`✅ Venta: Bs. ${total}`);
}
function renderHistorial() {
  const tbody = document.getElementById("historialBody");
  const lista = [...ventas].reverse().slice(0, 20);
  tbody.innerHTML = lista.map(v => `
    <tr>
      <td>${v.fecha}</td>
      <td><strong>${v.productoNombre}</strong></td>
      <td>${v.cantidad}</td>
      <td><strong style="color:var(--accent)">Bs. ${v.total}</strong></td>
      <td class="hide-xs">${v.cliente || "—"}</td>
      <td><button class="btn-del" onclick="eliminarVenta(${v.id})" style="padding:5px 8px;">🗑</button></td>
    </tr>`).join("") ||
    `<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:20px;">No hay ventas registradas.</td></tr>`;
}
function eliminarVenta(id) {
  ventas = ventas.filter(v => v.id !== id);
  guardarStorage("tk_ventas", ventas);
  renderHistorial();
  toast("Venta eliminada", "error");
}
function limpiarHistorial() {
  if (!confirm("¿Eliminar TODO el historial de ventas?")) return;
  ventas = [];
  guardarStorage("tk_ventas", ventas);
  renderHistorial();
  toast("Historial limpiado", "error");
}

// ─── PDF ─────────────────────────────────────
// Convierte una imagen del DOM a base64 para jsPDF
function imgElementABase64(imgElement) {
  return new Promise((resolve) => {
    // Si la imagen ya está cargada y tiene src
    if (!imgElement || !imgElement.src || imgElement.src === window.location.href) {
      resolve(null); return;
    }
    const canvas = document.createElement("canvas");
    // Esperamos que cargue si aún no lo hizo
    const cargar = () => {
      canvas.width  = imgElement.naturalWidth  || imgElement.width  || 300;
      canvas.height = imgElement.naturalHeight || imgElement.height || 100;
      if (canvas.width === 0 || canvas.height === 0) { resolve(null); return; }
      canvas.getContext("2d").drawImage(imgElement, 0, 0);
      resolve(canvas.toDataURL("image/png"));
    };
    if (imgElement.complete && imgElement.naturalWidth > 0) {
      cargar();
    } else {
      imgElement.onload  = cargar;
      imgElement.onerror = () => resolve(null);
    }
  });
}

async function descargarPDF() {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit:"mm", format:"a4" });
  const W = 210, M = 18;

  // ── Cabecera verde formato RGB──
  //doc.setFillColor(45,90,61);
  // ── Cabecera Tan formato RGB──
  doc.setFillColor(210,190,140);
  doc.rect(0, 0, W, 44, "F");

  // ── Logo PNG (reemplaza el texto "TREKKINERO") ──
  const logoEl  = document.getElementById("LogoTrekk");
  const logoB64 = logoEl ? await imgElementABase64(logoEl) : null;

  if (logoB64) {
    // Calcular dimensiones manteniendo proporción, máx 50mm de ancho, 22mm de alto
    const nw = logoEl.naturalWidth  || 300;
    const nh = logoEl.naturalHeight || 100;
    //Se ajusta la imagen automatico
    const maxW = 202, maxH = 62;
    let lw = maxW, lh = Math.round(nh * maxW / nw);
    if (lh > maxH) { lh = maxH; lw = Math.round(nw * maxH / nh); }
    // (..,..,-15,..,..)para subir el logo en la franja
    doc.addImage(logoB64, "PNG", M, -15, lw, lh);
  } else {
    // Fallback: texto si el logo no cargó
    doc.setTextColor(255,255,255);
    doc.setFontSize(26); doc.setFont("helvetica","bold");
    doc.text("TREKKINEROS", M, 22);
  }

  // ── Subtítulo y fecha ──
  doc.setTextColor(255,255,255);
  doc.setFontSize(11); doc.setFont("helvetica","normal");
  doc.text("Catálogo de Productos 2026", M, 36);
  doc.setFontSize(9);
  const hoy = new Date().toLocaleDateString("es-BO",{year:"numeric",month:"long",day:"numeric"});
  doc.text(`Generado: ${hoy}`, W-M, 36, {align:"right"});

  // ── Tabla de productos ──
  let y = 56;
  // Columnas: PRODUCTO | CATEGORÍA | TALLA | PRECIO | CONTACTO
  const cN=M, cC=95, cT=124, cP=150;
  doc.setFillColor(240,236,230); doc.rect(M-2,y-7,W-M*2+4,10,"F");
  doc.setFontSize(9); doc.setFont("helvetica","bold"); doc.setTextColor(45,90,61);
  doc.text("PRODUCTO",cN,y); doc.text("CATEGORÍA",cC,y);
  doc.text("TALLA",cT,y);    doc.text("PRECIO",cP,y);   doc.text("CONTACTO",170,y);
  y+=6; doc.setDrawColor(200,190,180); doc.line(M,y,W-M,y); y+=6;
  doc.setFont("helvetica","normal"); doc.setTextColor(50,50,50); doc.setFontSize(9.5);

  productos.forEach((p,i) => {
    if (y>270){ doc.addPage(); y=20; }
    if (i%2===0){doc.setFillColor(250,248,244);doc.rect(M-2,y-6,W-M*2+4,18,"F");}
    doc.setFont("helvetica","bold"); doc.setFontSize(9.5); doc.setTextColor(50,50,50);
    doc.text(p.nombre.slice(0,38), cN, y);
    doc.setFont("helvetica","normal"); doc.setFontSize(8.5);
    const d = p.desc.length>60 ? p.desc.slice(0,58)+"..." : p.desc;
    doc.setTextColor(110,110,110); doc.text(d, cN, y+5.5);
    doc.setTextColor(50,50,50); doc.text(capitalizar(p.cat), cC, y);
    // Talla: si existe la muestra, si no pone "—"
    const tallaTexto = (p.talla && p.talla.trim()) ? p.talla.slice(0,18) : "—";
    doc.setTextColor(45,90,61); doc.setFont("helvetica","bold");
    doc.text(tallaTexto, cT, y);
    doc.setFont("helvetica","bold"); doc.setTextColor(45,90,61);
    doc.text(`Bs. ${p.precio}`, cP, y);
    doc.setTextColor(50,50,50); doc.setFont("helvetica","normal"); doc.setFontSize(8);
    doc.text("WhatsApp", 170, y);
    y+=18;
  });

  doc.setDrawColor(200,190,180); doc.line(M,y,W-M,y); y+=8;
  doc.setTextColor(100,100,100); doc.setFontSize(9);
  doc.text("Para pedir, escríbenos por WhatsApp.", M, y);

  // ── Pie de página ──
  doc.setFillColor(45,90,61); doc.rect(0,285,W,12,"F");
  doc.setTextColor(255,255,255); doc.setFontSize(8.5);
  doc.text("Trekkinero · SCZ, Bolivia · WhatsApp: +591 68773185 · trekstyle@email.com", W/2, 292, {align:"center"});

  doc.save("catalogo-trekkinero.pdf");
}

// ─── UTILS ───────────────────────────────────
function capitalizar(s) { return s ? s[0].toUpperCase() + s.slice(1) : ""; }
function esc(s) { return s.replace(/'/g, "\\'"); }

// ─── INIT ────────────────────────────────────
document.addEventListener("DOMContentLoaded", () => {
  // Cerrar modales al click fuera
  ["waModal","adminModal","loginModal","lightboxModal"].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.addEventListener("click", e => { if (e.target === e.currentTarget) cerrarModal(id); });
  });

  // Enter en login
  ["loginUsuario","loginPassword"].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.addEventListener("keydown", e => {
      if (e.key === "Enter") {
        if (id === "loginUsuario") document.getElementById("loginPassword").focus();
        else intentarLogin();
      }
    });
  });

  // Teclado lightbox
  document.addEventListener("keydown", e => {
    if (!document.getElementById("lightboxModal").classList.contains("open")) return;
    if (e.key === "ArrowRight") lbNav(1);
    if (e.key === "ArrowLeft")  lbNav(-1);
    if (e.key === "Escape")     cerrarModal("lightboxModal");
  });

  document.getElementById("ventaFecha").value = new Date().toISOString().slice(0,10);
  actualizarBtnAdmin();
  renderCatalogo();
});
