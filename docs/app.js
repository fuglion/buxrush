/* ==========================================================================
   BUXRUSH · LOGICA INTERACTIVA MODULAR (VANILLA ES6+)
   Autonoma al 100% (funciona en file://, servidor local y GitHub Pages).
   ========================================================================== */

(() => {
  "use strict";

  const STORAGE_KEY_PAGO = "buxrush_metodo_pago";
  const CODIGO_DEMO = "BUXR-USH2-026X";
  const TOAST_DURATION_MS = 2500;

  // ==========================================================================
  // UTILIDADES DE FORMATO Y ALMACENAMIENTO SEGURO
  // ==========================================================================
  function formatearMiles(numero) {
    const entero = Math.round(Number(numero) || 0);
    return entero.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  }

  function normalizarDigitos(texto) {
    return String(texto || "").replace(/\D+/g, "");
  }

  function leerStorageSeguro(clave) {
    try {
      return window.localStorage.getItem(clave);
    } catch {
      return null;
    }
  }

  function guardarStorageSeguro(clave, valor) {
    try {
      window.localStorage.setItem(clave, valor);
    } catch {
      // Modo privado o almacenamiento bloqueado: continuar sin romper la app.
    }
  }

  function cargarConfiguracionPublica() {
    const script = document.getElementById("buxrush-config");
    if (!script || !script.textContent) {
      return {
        modo_demo: true,
        whatsapp_numero: "573000000000",
        metodo_pago_defecto: "nequi",
        metodos_pago: [],
        paquetes: [],
      };
    }

    try {
      return JSON.parse(script.textContent);
    } catch {
      return {
        modo_demo: true,
        whatsapp_numero: "573000000000",
        metodo_pago_defecto: "nequi",
        metodos_pago: [],
        paquetes: [],
      };
    }
  }

  // ==========================================================================
  // ESTADO CENTRAL DE LA TIENDA
  // ==========================================================================
  const config = cargarConfiguracionPublica();
  const metodosPorId = new Map(
    (config.metodos_pago || []).map((m) => [m.id, m])
  );
  const paquetesPorId = new Map(
    (config.paquetes || []).map((p) => [p.id, p])
  );
  const paquetesPorRobux = new Map(
    (config.paquetes || []).map((p) => [String(p.robux), p])
  );

  const estado = {
    categoriaActiva: "todos",
    busqueda: "",
    paqueteSeleccionadoId: null,
    metodoPagoId: config.metodo_pago_defecto || "nequi",
    modalAbierto: false,
    elementoFocoPrevio: null,
    simPasoActual: 1,
    simTimers: [],
    copiadoTimer: null,
  };

  // ==========================================================================
  // REFERENCIAS AL DOM
  // ==========================================================================
  const dom = {
    navLinks: Array.from(document.querySelectorAll(".nav-link[data-nav-target]")),
    heroRedeemBtn: document.getElementById("hero-redeem-btn"),
    paymentCards: Array.from(document.querySelectorAll(".payment-card[data-payment-id]")),
    modalPaymentPills: Array.from(document.querySelectorAll(".modal-pay-pill[data-modal-payment-id]")),
    filterTabs: Array.from(document.querySelectorAll(".filter-tab[data-filter]")),
    searchInput: document.getElementById("catalog-search"),
    searchClearBtn: document.getElementById("search-clear"),
    liveStatus: document.getElementById("catalog-live-status"),
    packagesGrid: document.getElementById("packages-grid"),
    packageCards: Array.from(document.querySelectorAll(".package-card[data-package-id]")),
    emptyState: document.getElementById("catalog-empty"),
    emptyResetBtn: document.getElementById("empty-reset-btn"),
    stickyBar: document.getElementById("sticky-bar"),
    stickyRobux: document.getElementById("sticky-robux"),
    stickyPrice: document.getElementById("sticky-price"),
    stickyPayment: document.getElementById("sticky-payment"),
    stickyClearBtn: document.getElementById("sticky-clear-btn"),
    stickyOrderBtn: document.getElementById("sticky-order-btn"),
    orderModal: document.getElementById("order-modal"),
    modalCloseBtn: document.getElementById("modal-close-btn"),
    modalPackageSummary: document.getElementById("modal-package-summary"),
    modalMessagePreview: document.getElementById("modal-message-preview"),
    modalCopyBtn: document.getElementById("modal-copy-btn"),
    modalCopyLabel: document.getElementById("modal-copy-label"),
    modalWhatsappLink: document.getElementById("modal-whatsapp-link"),
    redeemAccordion: document.getElementById("redeem-accordion"),
    redeemToggle: document.getElementById("redeem-toggle"),
    redeemPanel: document.getElementById("redeem-panel"),
    simStepPills: Array.from(document.querySelectorAll(".sim-step-pill[data-sim-goto]")),
    simScreens: Array.from(document.querySelectorAll(".sim-screen[data-sim-screen]")),
    simNextTo2Btn: document.getElementById("sim-next-to-2"),
    simCodeInput: document.getElementById("sim-code-input"),
    simRedeemBtn: document.getElementById("sim-redeem-btn"),
    simDemoBtn: document.getElementById("sim-demo-btn"),
    simReplayBtn: document.getElementById("sim-replay-btn"),
    faqTriggers: Array.from(document.querySelectorAll(".faq-trigger")),
    toastContainer: document.getElementById("toast-container"),
  };

  // ==========================================================================
  // SISTEMA DE TOASTS NEONES
  // ==========================================================================
  function mostrarToast(texto, tipo = "info") {
    if (!dom.toastContainer) return;

    const toast = document.createElement("div");
    toast.className = `toast${tipo === "success" ? " toast--success" : ""}`;
    toast.setAttribute("role", "status");

    const punto = document.createElement("span");
    punto.className = "toast-dot";
    punto.setAttribute("aria-hidden", "true");

    const mensaje = document.createElement("span");
    mensaje.textContent = texto;

    toast.append(punto, mensaje);
    dom.toastContainer.appendChild(toast);

    window.setTimeout(() => {
      toast.classList.add("is-leaving");
      window.setTimeout(() => {
        toast.remove();
      }, 260);
    }, TOAST_DURATION_MS);
  }

  // ==========================================================================
  // CONSTRUCCION DEL MENSAJE Y ENLACE DE WHATSAPP
  // ==========================================================================
  function obtenerMetodoPagoActual() {
    return (
      metodosPorId.get(estado.metodoPagoId) ||
      metodosPorId.get("nequi") || { id: "nequi", nombre: "Nequi" }
    );
  }

  function obtenerPaqueteSeleccionado() {
    if (!estado.paqueteSeleccionadoId) return null;
    return paquetesPorId.get(estado.paqueteSeleccionadoId) || null;
  }

  function construirMensajePedido(paquete, metodo) {
    const robuxFormateado = formatearMiles(paquete.robux);
    const precioFormateado = formatearMiles(paquete.precio_cop);

    return (
      `¡Hola, BuxRush! Quiero pedir este paquete:\n\n` +
      `• Paquete: ${robuxFormateado} Robux\n` +
      `• Total: $${precioFormateado} COP\n` +
      `• Medio de pago: ${metodo.nombre}\n\n` +
      `¿Me confirmas disponibilidad y datos para pagar?`
    );
  }

  function construirUrlWhatsApp(mensaje) {
    const numeroLimpio = normalizarDigitos(config.whatsapp_numero) || "573000000000";
    return `https://wa.me/${numeroLimpio}?text=${encodeURIComponent(mensaje)}`;
  }

  // ==========================================================================
  // MEDIOS DE PAGO (LOCALSTORAGE + SINCRONIZACION GLOBAL)
  // ==========================================================================
  function seleccionarMetodoPago(metodoId, options = {}) {
    const { mostrarNotificacion = false, persistir = true } = options;
    if (!metodosPorId.has(metodoId)) return;

    estado.metodoPagoId = metodoId;
    if (persistir) {
      guardarStorageSeguro(STORAGE_KEY_PAGO, metodoId);
    }

    const metodo = obtenerMetodoPagoActual();

    dom.paymentCards.forEach((card) => {
      const activo = card.dataset.paymentId === metodoId;
      card.classList.toggle("is-selected", activo);
      card.setAttribute("aria-checked", String(activo));
    });

    dom.modalPaymentPills.forEach((pill) => {
      const activo = pill.dataset.modalPaymentId === metodoId;
      pill.classList.toggle("is-selected", activo);
      pill.setAttribute("aria-checked", String(activo));
    });

    if (dom.stickyPayment) {
      dom.stickyPayment.textContent = metodo.nombre;
    }

    if (estado.modalAbierto) {
      actualizarContenidoModal();
    }

    if (mostrarNotificacion) {
      mostrarToast(`Medio de pago: ${metodo.nombre}`, "info");
    }
  }

  function inicializarMetodosPago() {
    const guardado = leerStorageSeguro(STORAGE_KEY_PAGO);
    const metodoInicial =
      guardado && metodosPorId.has(guardado)
        ? guardado
        : config.metodo_pago_defecto || "nequi";

    seleccionarMetodoPago(metodoInicial, { persistir: false, mostrarNotificacion: false });

    dom.paymentCards.forEach((card) => {
      card.addEventListener("click", () => {
        const id = card.dataset.paymentId;
        if (id && id !== estado.metodoPagoId) {
          seleccionarMetodoPago(id, { mostrarNotificacion: true });
        }
      });
    });

    dom.modalPaymentPills.forEach((pill) => {
      pill.addEventListener("click", () => {
        const id = pill.dataset.modalPaymentId;
        if (id && id !== estado.metodoPagoId) {
          seleccionarMetodoPago(id, { mostrarNotificacion: true });
        }
      });
    });
  }

  // ==========================================================================
  // SELECCION DE PAQUETES Y BARRA STICKY
  // ==========================================================================
  function actualizarBarraSticky() {
    const paquete = obtenerPaqueteSeleccionado();
    const metodo = obtenerMetodoPagoActual();

    if (!dom.stickyBar) return;

    if (!paquete) {
      dom.stickyBar.classList.remove("is-visible");
      dom.stickyBar.setAttribute("aria-hidden", "true");
      return;
    }

    if (dom.stickyRobux) {
      dom.stickyRobux.textContent = `${formatearMiles(paquete.robux)} Robux`;
    }
    if (dom.stickyPrice) {
      dom.stickyPrice.textContent = `$${formatearMiles(paquete.precio_cop)} COP`;
    }
    if (dom.stickyPayment) {
      dom.stickyPayment.textContent = metodo.nombre;
    }

    dom.stickyBar.classList.add("is-visible");
    dom.stickyBar.setAttribute("aria-hidden", "false");
  }

  function seleccionarPaquete(paqueteId, options = {}) {
    const { toggleSiIgual = true, hacerScroll = false, notificar = false } = options;

    if (toggleSiIgual && estado.paqueteSeleccionadoId === paqueteId) {
      estado.paqueteSeleccionadoId = null;
    } else if (paqueteId && paquetesPorId.has(paqueteId)) {
      estado.paqueteSeleccionadoId = paqueteId;
    } else {
      estado.paqueteSeleccionadoId = null;
    }

    let tarjetaActiva = null;

    dom.packageCards.forEach((card) => {
      const esSeleccionada = card.dataset.packageId === estado.paqueteSeleccionadoId;
      card.classList.toggle("is-selected", esSeleccionada);
      card.setAttribute("aria-pressed", String(esSeleccionada));

      const hint = card.querySelector(".package-action-hint");
      if (hint) {
        hint.textContent = esSeleccionada ? "Seleccionado · Toca para quitar" : "Toca para elegir";
      }

      if (esSeleccionada) {
        tarjetaActiva = card;
      }
    });

    actualizarBarraSticky();

    if (hacerScroll && tarjetaActiva) {
      tarjetaActiva.scrollIntoView({ behavior: "smooth", block: "center" });
    }

    if (notificar && estado.paqueteSeleccionadoId) {
      const paquete = obtenerPaqueteSeleccionado();
      if (paquete) {
        mostrarToast(
          `Paquete listo: ${formatearMiles(paquete.robux)} Robux ($${formatearMiles(paquete.precio_cop)} COP)`,
          "success"
        );
      }
    }
  }

  function inicializarTarjetasPaquetes() {
    dom.packageCards.forEach((card) => {
      card.addEventListener("click", () => {
        const id = card.dataset.packageId;
        if (id) {
          seleccionarPaquete(id, { toggleSiIgual: true });
        }
      });
    });

    // Efecto spotlight radial solo en dispositivos con puntero fino
    const soportaHoverFino =
      window.matchMedia &&
      window.matchMedia("(hover: hover) and (pointer: fine)").matches;

    if (soportaHoverFino) {
      dom.packageCards.forEach((card) => {
        card.addEventListener("pointermove", (event) => {
          const rect = card.getBoundingClientRect();
          const x = event.clientX - rect.left;
          const y = event.clientY - rect.top;
          card.style.setProperty("--mx", `${x}px`);
          card.style.setProperty("--my", `${y}px`);
        });
      });
    }

    if (dom.stickyClearBtn) {
      dom.stickyClearBtn.addEventListener("click", () => {
        seleccionarPaquete(null, { toggleSiIgual: false });
        mostrarToast("Selección limpiada", "info");
      });
    }
  }

  // ==========================================================================
  // FILTROS, BUSCADOR INTELIGENTE Y ESTADO VACIO
  // ==========================================================================
  function actualizarPestanasActivas() {
    dom.filterTabs.forEach((tab) => {
      const activa = tab.dataset.filter === estado.categoriaActiva;
      tab.classList.toggle("is-active", activa);
      tab.setAttribute("aria-selected", String(activa));
    });
  }

  function aplicarFiltrosCatalogo(animar = true) {
    const queryDigitos = normalizarDigitos(estado.busqueda);
    const textoCrudo = estado.busqueda.trim();
    const tieneBusqueda = textoCrudo.length > 0;
    let visibles = 0;

    dom.packageCards.forEach((card) => {
      const categoria = card.dataset.category || "";
      const robuxStr = card.dataset.robux || "";

      const coincideCategoria =
        estado.categoriaActiva === "todos" || categoria === estado.categoriaActiva;

      let coincideBusqueda = true;
      if (tieneBusqueda) {
        coincideBusqueda =
          queryDigitos.length > 0 ? robuxStr.includes(queryDigitos) : false;
      }

      const mostrar = coincideCategoria && coincideBusqueda;
      card.hidden = !mostrar;

      if (mostrar) {
        if (animar) {
          card.classList.remove("is-revealing");
          card.style.setProperty("--stagger-index", String(Math.min(visibles, 10)));
          // Forzar reflow minimo para reiniciar animacion escalonada
          void card.offsetWidth;
          card.classList.add("is-revealing");
        }
        visibles += 1;
      }
    });

    if (dom.emptyState) {
      dom.emptyState.hidden = visibles > 0;
    }
    if (dom.packagesGrid) {
      dom.packagesGrid.hidden = visibles === 0;
    }

    if (dom.liveStatus) {
      if (visibles === 0) {
        dom.liveStatus.textContent = "No se encontraron paquetes para esa búsqueda.";
      } else if (visibles === 1) {
        dom.liveStatus.textContent = "Mostrando 1 paquete disponible";
      } else {
        dom.liveStatus.textContent = `Mostrando ${visibles} paquetes disponibles`;
      }
    }
  }

  function restablecerCatalogo() {
    estado.categoriaActiva = "todos";
    estado.busqueda = "";

    if (dom.searchInput) {
      dom.searchInput.value = "";
    }
    if (dom.searchClearBtn) {
      dom.searchClearBtn.hidden = true;
    }

    actualizarPestanasActivas();
    aplicarFiltrosCatalogo(true);
  }

  function inicializarFiltrosYBuscador() {
    dom.filterTabs.forEach((tab) => {
      tab.addEventListener("click", () => {
        const filtro = tab.dataset.filter || "todos";
        estado.categoriaActiva = filtro;
        actualizarPestanasActivas();
        aplicarFiltrosCatalogo(true);
      });
    });

    if (dom.searchInput) {
      dom.searchInput.addEventListener("input", () => {
        estado.busqueda = dom.searchInput.value;

        if (dom.searchClearBtn) {
          dom.searchClearBtn.hidden = estado.busqueda.length === 0;
        }

        // Al escribir en el buscador, buscar siempre sobre los 27 paquetes
        if (estado.busqueda.trim().length > 0 && estado.categoriaActiva !== "todos") {
          estado.categoriaActiva = "todos";
          actualizarPestanasActivas();
        }

        aplicarFiltrosCatalogo(true);
      });
    }

    if (dom.searchClearBtn) {
      dom.searchClearBtn.addEventListener("click", () => {
        estado.busqueda = "";
        if (dom.searchInput) {
          dom.searchInput.value = "";
          dom.searchInput.focus();
        }
        dom.searchClearBtn.hidden = true;
        aplicarFiltrosCatalogo(true);
      });
    }

    if (dom.emptyResetBtn) {
      dom.emptyResetBtn.addEventListener("click", () => {
        restablecerCatalogo();
        if (dom.searchInput) {
          dom.searchInput.focus();
        }
      });
    }
  }

  // ==========================================================================
  // MODAL DE VISTA PREVIA (MODO DEMO) Y FLUJO WHATSAPP
  // ==========================================================================
  function actualizarContenidoModal() {
    const paquete = obtenerPaqueteSeleccionado();
    if (!paquete) return;

    const metodo = obtenerMetodoPagoActual();
    const mensaje = construirMensajePedido(paquete, metodo);
    const url = construirUrlWhatsApp(mensaje);

    if (dom.modalPackageSummary) {
      dom.modalPackageSummary.textContent =
        `${formatearMiles(paquete.robux)} Robux · $${formatearMiles(paquete.precio_cop)} COP`;
    }
    if (dom.modalMessagePreview) {
      dom.modalMessagePreview.textContent = mensaje;
    }
    if (dom.modalWhatsappLink) {
      dom.modalWhatsappLink.href = url;
    }
  }

  function abrirModalPedido() {
    if (!dom.orderModal || !obtenerPaqueteSeleccionado()) return;

    estado.elementoFocoPrevio = document.activeElement;
    estado.modalAbierto = true;

    actualizarContenidoModal();
    dom.orderModal.hidden = false;
    document.body.classList.add("modal-open");

    if (dom.modalCopyBtn) {
      dom.modalCopyBtn.focus();
    } else if (dom.modalCloseBtn) {
      dom.modalCloseBtn.focus();
    }
  }

  function cerrarModalPedido() {
    if (!dom.orderModal || !estado.modalAbierto) return;

    estado.modalAbierto = false;
    dom.orderModal.hidden = true;
    document.body.classList.remove("modal-open");

    if (
      estado.elementoFocoPrevio &&
      typeof estado.elementoFocoPrevio.focus === "function"
    ) {
      estado.elementoFocoPrevio.focus();
    }
    estado.elementoFocoPrevio = null;
  }

  async function copiarAlPortapapeles(texto) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      try {
        await navigator.clipboard.writeText(texto);
        return true;
      } catch {
        // Fallback para contextos file:// o permisos restringidos
      }
    }

    const area = document.createElement("textarea");
    area.value = texto;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.top = "-9999px";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();

    let exito = false;
    try {
      exito = document.execCommand("copy");
    } catch {
      exito = false;
    }
    area.remove();
    return exito;
  }

  function inicializarFlujoPedido() {
    if (dom.stickyOrderBtn) {
      dom.stickyOrderBtn.addEventListener("click", () => {
        const paquete = obtenerPaqueteSeleccionado();
        if (!paquete) return;

        if (config.modo_demo) {
          abrirModalPedido();
        } else {
          const metodo = obtenerMetodoPagoActual();
          const mensaje = construirMensajePedido(paquete, metodo);
          const url = construirUrlWhatsApp(mensaje);
          window.open(url, "_blank", "noopener,noreferrer");
        }
      });
    }

    if (dom.modalCloseBtn) {
      dom.modalCloseBtn.addEventListener("click", cerrarModalPedido);
    }

    if (dom.orderModal) {
      dom.orderModal.addEventListener("click", (event) => {
        if (event.target === dom.orderModal) {
          cerrarModalPedido();
        }
      });
    }

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && estado.modalAbierto) {
        cerrarModalPedido();
      }
    });

    if (dom.modalCopyBtn) {
      dom.modalCopyBtn.addEventListener("click", async () => {
        const paquete = obtenerPaqueteSeleccionado();
        if (!paquete) return;

        const mensaje = construirMensajePedido(paquete, obtenerMetodoPagoActual());
        const copiado = await copiarAlPortapapeles(mensaje);

        if (copiado) {
          window.clearTimeout(estado.copiadoTimer);
          dom.modalCopyBtn.classList.add("is-copied");
          if (dom.modalCopyLabel) {
            dom.modalCopyLabel.textContent = "¡Copiado! ✓";
          }
          mostrarToast("Mensaje copiado al portapapeles ✓", "success");

          estado.copiadoTimer = window.setTimeout(() => {
            dom.modalCopyBtn.classList.remove("is-copied");
            if (dom.modalCopyLabel) {
              dom.modalCopyLabel.textContent = "Copiar mensaje";
            }
          }, 2000);
        } else {
          mostrarToast("No se pudo copiar automáticamente; selecciona el texto manualmente.", "info");
        }
      });
    }
  }

  // ==========================================================================
  // SIMULADOR INTERACTIVO DE CANJE EN 3 PASOS
  // ==========================================================================
  function limpiarTimersSimulador() {
    estado.simTimers.forEach((id) => window.clearTimeout(id));
    estado.simTimers = [];

    if (dom.simCodeInput) {
      dom.simCodeInput.classList.remove("is-typing");
    }
    if (dom.simRedeemBtn) {
      dom.simRedeemBtn.classList.remove("is-pulsing", "is-ready");
    }
    if (dom.simDemoBtn) {
      dom.simDemoBtn.disabled = false;
    }
  }

  function irAPasoSimulador(paso) {
    limpiarTimersSimulador();
    estado.simPasoActual = paso;

    dom.simStepPills.forEach((pill) => {
      const num = Number(pill.dataset.simGoto);
      const activo = num === paso;
      const completado = num < paso;
      pill.classList.toggle("is-active", activo);
      pill.classList.toggle("is-done", completado);
      pill.setAttribute("aria-selected", String(activo));
    });

    dom.simScreens.forEach((screen) => {
      const num = Number(screen.dataset.simScreen);
      const visible = num === paso;
      screen.hidden = !visible;
      screen.classList.toggle("is-active", visible);
    });
  }

  function ejecutarDemoCodigo() {
    if (!dom.simCodeInput) return;

    limpiarTimersSimulador();
    if (estado.simPasoActual !== 2) {
      irAPasoSimulador(2);
    }

    const reducirMovimiento =
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (dom.simDemoBtn) {
      dom.simDemoBtn.disabled = true;
    }

    dom.simCodeInput.value = "";
    dom.simCodeInput.classList.add("is-typing");

    if (reducirMovimiento) {
      dom.simCodeInput.value = CODIGO_DEMO;
      const idFinal = window.setTimeout(() => {
        irAPasoSimulador(3);
        mostrarToast("¡Código demo canjeado con éxito!", "success");
      }, 260);
      estado.simTimers.push(idFinal);
      return;
    }

    const caracteres = CODIGO_DEMO.split("");
    caracteres.forEach((letra, indice) => {
      const timerLetra = window.setTimeout(() => {
        dom.simCodeInput.value += letra;
        if (indice === 0 && dom.simRedeemBtn) {
          dom.simRedeemBtn.classList.add("is-ready");
        }
      }, (indice + 1) * 75);
      estado.simTimers.push(timerLetra);
    });

    const finEscritura = caracteres.length * 75 + 220;

    const timerPulso = window.setTimeout(() => {
      dom.simCodeInput.classList.remove("is-typing");
      if (dom.simRedeemBtn) {
        dom.simRedeemBtn.classList.add("is-pulsing");
      }
    }, finEscritura);
    estado.simTimers.push(timerPulso);

    const timerExito = window.setTimeout(() => {
      irAPasoSimulador(3);
      mostrarToast("¡Saldo demo acreditado sin contraseñas!", "success");
    }, finEscritura + 540);
    estado.simTimers.push(timerExito);
  }

  function abrirAcordeonCanje(expandir) {
    if (!dom.redeemToggle || !dom.redeemPanel) return;
    dom.redeemToggle.setAttribute("aria-expanded", String(expandir));
    dom.redeemPanel.hidden = !expandir;
  }

  function inicializarSimuladorCanje() {
    if (dom.redeemToggle && dom.redeemPanel) {
      dom.redeemToggle.addEventListener("click", () => {
        const abierto = dom.redeemToggle.getAttribute("aria-expanded") === "true";
        abrirAcordeonCanje(!abierto);
      });
    }

    if (dom.heroRedeemBtn) {
      dom.heroRedeemBtn.addEventListener("click", () => {
        abrirAcordeonCanje(true);
        irAPasoSimulador(1);
        if (dom.redeemAccordion) {
          dom.redeemAccordion.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      });
    }

    dom.simStepPills.forEach((pill) => {
      pill.addEventListener("click", () => {
        const paso = Number(pill.dataset.simGoto);
        if (paso >= 1 && paso <= 3) {
          irAPasoSimulador(paso);
        }
      });
    });

    if (dom.simNextTo2Btn) {
      dom.simNextTo2Btn.addEventListener("click", () => {
        irAPasoSimulador(2);
      });
    }

    if (dom.simDemoBtn) {
      dom.simDemoBtn.addEventListener("click", ejecutarDemoCodigo);
    }

    if (dom.simRedeemBtn) {
      dom.simRedeemBtn.addEventListener("click", () => {
        if (dom.simCodeInput && dom.simCodeInput.value.trim().length > 0) {
          irAPasoSimulador(3);
          mostrarToast("¡Saldo demo acreditado sin contraseñas!", "success");
        } else {
          ejecutarDemoCodigo();
        }
      });
    }

    if (dom.simReplayBtn) {
      dom.simReplayBtn.addEventListener("click", () => {
        if (dom.simCodeInput) {
          dom.simCodeInput.value = "";
        }
        irAPasoSimulador(1);
      });
    }
  }

  // ==========================================================================
  // ACORDEONES FAQ
  // ==========================================================================
  function inicializarFAQ() {
    dom.faqTriggers.forEach((trigger) => {
      trigger.addEventListener("click", () => {
        const panelId = trigger.getAttribute("aria-controls");
        const panel = panelId ? document.getElementById(panelId) : null;
        const item = trigger.closest(".faq-item");
        if (!panel) return;

        const estaAbierto = trigger.getAttribute("aria-expanded") === "true";

        // Cerrar los demas para mantener la lectura limpia
        dom.faqTriggers.forEach((otroTrigger) => {
          if (otroTrigger === trigger) return;
          otroTrigger.setAttribute("aria-expanded", "false");
          const otroId = otroTrigger.getAttribute("aria-controls");
          const otroPanel = otroId ? document.getElementById(otroId) : null;
          if (otroPanel) otroPanel.hidden = true;
          const otroItem = otroTrigger.closest(".faq-item");
          if (otroItem) otroItem.classList.remove("is-open");
        });

        trigger.setAttribute("aria-expanded", String(!estaAbierto));
        panel.hidden = estaAbierto;
        if (item) {
          item.classList.toggle("is-open", !estaAbierto);
        }
      });
    });
  }

  // ==========================================================================
  // NAVEGACION ACTIVA SEGUN SECCION VISIBLE
  // ==========================================================================
  function inicializarNavActiva() {
    if (!dom.navLinks.length || typeof IntersectionObserver === "undefined") return;

    const secciones = dom.navLinks
      .map((link) => document.getElementById(link.dataset.navTarget))
      .filter(Boolean);

    if (!secciones.length) return;

    const marcarActivo = (idActivo) => {
      dom.navLinks.forEach((link) => {
        link.classList.toggle("is-active", link.dataset.navTarget === idActivo);
      });
    };

    const observer = new IntersectionObserver(
      (entries) => {
        const visibles = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);

        if (visibles.length > 0) {
          marcarActivo(visibles[0].target.id);
        }
      },
      {
        rootMargin: "-25% 0px -55% 0px",
        threshold: [0.1, 0.35, 0.6],
      }
    );

    secciones.forEach((sec) => observer.observe(sec));
  }

  // ==========================================================================
  // DEEP-LINK POR URL (?paquete=1000)
  // ==========================================================================
  function procesarDeepLinkUrl() {
    try {
      const params = new URLSearchParams(window.location.search);
      const paramPaquete = params.get("paquete");
      if (!paramPaquete) return;

      const monto = normalizarDigitos(paramPaquete);
      const paquete = paquetesPorRobux.get(monto);
      if (!paquete) return;

      // Asegurar que la tarjeta sea visible antes de enfocarla
      restablecerCatalogo();
      seleccionarPaquete(paquete.id, {
        toggleSiIgual: false,
        hacerScroll: true,
        notificar: true,
      });
    } catch {
      // Ignorar URLs malformadas sin interrumpir el arranque.
    }
  }

  // ==========================================================================
  // ARRANQUE DE LA APLICACION
  // ==========================================================================
  function init() {
    inicializarMetodosPago();
    inicializarTarjetasPaquetes();
    inicializarFiltrosYBuscador();
    inicializarFlujoPedido();
    inicializarSimuladorCanje();
    inicializarFAQ();
    inicializarNavActiva();
    procesarDeepLinkUrl();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
