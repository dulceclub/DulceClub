const SUPABASE_URL = "https://iexzdzfgnkjdoncofiky.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_QeJZcHKSjX4vQEDKBMrhVg_ynmhBRxc";
const sb = window.supabase
    ? window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY)
    : null;

const CART_STORAGE_KEY = "dulce_club_cart_v2";
const EXTRAS_STORAGE_KEY = "dulce_club_extras_v1";
const DEFAULT_LOGO = "LogoDulce.png";
const DEFAULT_WHATSAPP = "5493454961661";
const DEFAULT_INSTAGRAM = "https://www.instagram.com/dulce_club_/";
const DEFAULT_RIBBON = "Pedidos con anticipación · Retiro y entregas coordinadas por WhatsApp";

const BUSINESS_HOURS_MIN = "08:30";
const BUSINESS_HOURS_MAX = "18:30";
const CAKE_LEAD_DAYS = 5;

const MAX_IMAGE_DIMENSION = 1000;
const IMAGE_JPEG_QUALITY = 0.78;
const LONG_PRESS_MS = 650;

const DEFAULT_CAKE_OPTIONS = {
    maxTiers: 4,
    extraTierPrice: 3000,
    fillings: [
        { id: "fill-ddl", name: "Dulce de leche", price: 0 },
        { id: "fill-choc", name: "Ganache de chocolate", price: 2500 },
        { id: "fill-frut", name: "Crema con frutillas", price: 3000 }
    ],
    toppers: [
        { id: "top-perlas", name: "Perlas comestibles", price: 1500 },
        { id: "top-mariposas", name: "Mariposas doradas", price: 3500 },
        { id: "top-frase", name: "Topper con frase personalizada", price: 4000 }
    ]
};

const DEFAULT_LAYOUT = {
    catalogCols: "auto",
    sections: [
        { id: "banners", label: "Banners", visible: true, spacing: "md" },
        { id: "catalogo", label: "Catálogo", visible: true, spacing: "md" },
        { id: "nosotros", label: "Nosotros", visible: true, spacing: "md" },
        { id: "contacto", label: "Contacto", visible: true, spacing: "md" }
    ]
};

const DEFAULT_PAGE_CANVASES = {
    index: [],
    nosotros: [
        {
            id: "nos-txt-1",
            type: "text",
            text: "Dulce Club nació con la idea de hornear cosas simples, lindas y hechas con calma.",
            x: 36,
            y: 36,
            w: 440,
            h: 190,
            z: 10
        }
    ]
};

const defaultState = {
    config: {
        brandName: "Dulce Club",
        ribbonText: DEFAULT_RIBBON,
        whatsapp: DEFAULT_WHATSAPP,
        instagram: DEFAULT_INSTAGRAM,
        logo: DEFAULT_LOGO
    },
    cakeOptions: structuredClone(DEFAULT_CAKE_OPTIONS),
    layout: structuredClone(DEFAULT_LAYOUT),
    customBlocks: [],
    pageCanvases: structuredClone(DEFAULT_PAGE_CANVASES),
    banners: [
        {
            id: 1,
            title: "Pedidos con anticipación",
            text: "Horneamos cada pedido a demanda. Reservá tu fecha y hora desde el carrito.",
            image: ""
        },
        {
            id: 2,
            title: "Opciones dulces, saladas y temáticas",
            text: "Budines, medialunas, alfajores de maicena y preparaciones especiales.",
            image: ""
        }
    ],
    categories: ["Dulce", "Salados", "Temáticos", "Cumpleaños", "Tortas", "Porciones"],
    products: [
        { id: 1, category: "Porciones", categories: ["Porciones", "Dulce"], name: "Budín de chocolate", price: 6500, desc: "Húmedo, con chips de chocolate", images: [], isCustomizable: false, cakeConfig: { allowTiers: true, allowFillings: true, allowToppers: true } },
        { id: 2, category: "Salados", categories: ["Salados"], name: "Medialunas x6", price: 4800, desc: "Recién horneadas con almíbar", images: [], isCustomizable: false, cakeConfig: { allowTiers: true, allowFillings: true, allowToppers: true } },
        { id: 3, category: "Dulce", categories: ["Dulce"], name: "Alfajores de maicena x6", price: 5200, desc: "Rellenos con dulce de leche y coco", images: [], isCustomizable: false, cakeConfig: { allowTiers: true, allowFillings: true, allowToppers: true } }
    ],
    cart: loadCartFromStorage()
};

let state = structuredClone(defaultState);
let categoryIdByName = new Map();
let activeCategory = "Todos";
let activeBannerIndex = 0;
let editingBannerId = null;
let editingBannerImage = "";
let logoTapCount = 0;
let logoTapTimer = null;
let editingProductId = null;
let editingImagesBuffer = [];
let isAdminAuthenticated = false;
let isLiveEditorActive = false;
let draggedSectionId = null;
let activeCanvasPage = document.body.dataset.page === "nosotros" ? "nosotros" : "index";
let selectedStoryItemId = null;
let hasUnsavedCanvasChanges = false;
const carouselIndices = {};

// Estado temporal del modal de "Hacé tu propia torta"
let activeCakeProductId = null;
let cakeBuilderTiers = 1;
let cakeBuilderFillings = new Set();
let cakeBuilderToppers = new Set();

/* --------------------------------------------------------------------------
   Validación de fecha mínima (hoy / +5 días tortas) y horario (08:30-18:30)
   -------------------------------------------------------------------------- */
function getLocalIsoDateWithOffset(offsetDays = 0) {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() + Number(offsetDays || 0));
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}

function isCakeCartItem(item) {
    if (!item || item.qty <= 0) return false;
    if (item.custom) return true;
    const prod = state.products.find((p) => String(p.id) === String(item.productId));
    if (!prod) return false;
    if (prod.isCustomizable) return true;
    const cats = getProductCategories(prod).map((c) => c.toLowerCase());
    if (cats.some((c) => c.includes("torta"))) return true;
    return String(prod.name || "").toLowerCase().includes("torta");
}

function cartHasCakeOrder() {
    return state.cart.some(isCakeCartItem);
}

function getRequiredLeadDays() {
    return cartHasCakeOrder() ? CAKE_LEAD_DAYS : 0;
}

function getMinDeliveryDateIso() {
    return getLocalIsoDateWithOffset(getRequiredLeadDays());
}

function isWithinBusinessHours(timeStr) {
    if (!/^\d{2}:\d{2}$/.test(timeStr || "")) return false;
    return timeStr >= BUSINESS_HOURS_MIN && timeStr <= BUSINESS_HOURS_MAX;
}

function formatIsoDateForAlert(isoDate) {
    const parts = String(isoDate || "").split("-");
    if (parts.length !== 3) return isoDate;
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function updateScheduleHintText(minDate, leadDays) {
    const hintEl = document.getElementById("delivery-schedule-hint");
    if (!hintEl) return;
    if (leadDays > 0) {
        hintEl.textContent = `Tu carrito incluye torta: requiere al menos ${leadDays} días de anticipación (desde el ${formatIsoDateForAlert(minDate)}), de ${BUSINESS_HOURS_MIN} a ${BUSINESS_HOURS_MAX} hs.`;
    } else {
        hintEl.textContent = `Pedidos desde hoy (${formatIsoDateForAlert(minDate)}), en horario laboral de ${BUSINESS_HOURS_MIN} a ${BUSINESS_HOURS_MAX} hs.`;
    }
}

function setupDeliveryScheduleConstraints({ notifyIfAdjusted = false } = {}) {
    const dateInput = document.getElementById("delivery-date");
    const timeInput = document.getElementById("delivery-time");
    const leadDays = getRequiredLeadDays();
    const minDate = getLocalIsoDateWithOffset(leadDays);

    updateScheduleHintText(minDate, leadDays);

    if (dateInput) {
        dateInput.min = minDate;
        if (dateInput.value && dateInput.value < minDate) {
            if (notifyIfAdjusted) {
                alert(
                    leadDays > 0
                        ? `Las tortas requieren al menos ${leadDays} días de anticipación. Se ajustó la fecha mínima al ${formatIsoDateForAlert(minDate)}.`
                        : "Solo podés elegir fechas desde hoy en adelante."
                );
            }
            dateInput.value = minDate;
        }
        if (!dateInput.dataset.scheduleBound) {
            dateInput.dataset.scheduleBound = "1";
            dateInput.addEventListener("change", () => {
                const currentLead = getRequiredLeadDays();
                const currentMin = getLocalIsoDateWithOffset(currentLead);
                dateInput.min = currentMin;
                if (dateInput.value && dateInput.value < currentMin) {
                    alert(
                        currentLead > 0
                            ? `Las tortas requieren al menos ${currentLead} días de anticipación (desde el ${formatIsoDateForAlert(currentMin)}).`
                            : "Solo podés elegir fechas desde hoy en adelante."
                    );
                    dateInput.value = currentMin;
                }
            });
        }
    }

    if (timeInput) {
        timeInput.min = BUSINESS_HOURS_MIN;
        timeInput.max = BUSINESS_HOURS_MAX;
        if (!timeInput.step) timeInput.step = "900";
        if (timeInput.value && !isWithinBusinessHours(timeInput.value)) {
            timeInput.value = "";
        }
        if (!timeInput.dataset.scheduleBound) {
            timeInput.dataset.scheduleBound = "1";
            timeInput.addEventListener("change", () => {
                if (!timeInput.value) return;
                if (!isWithinBusinessHours(timeInput.value)) {
                    alert(`El horario de pedidos es de ${BUSINESS_HOURS_MIN} a ${BUSINESS_HOURS_MAX} hs.`);
                    timeInput.value = "";
                }
            });
        }
    }
}

/* --------------------------------------------------------------------------
   Control de cambios pendientes del lienzo (guardado manual)
   -------------------------------------------------------------------------- */
function markCanvasDirty() {
    hasUnsavedCanvasChanges = true;
    const saveBtn = document.getElementById("save-canvas-btn");
    if (saveBtn) {
        saveBtn.classList.remove("hidden");
        saveBtn.textContent = "Guardar lienzo *";
    }
    const storySaveBtn = document.getElementById("story-save-canvas-btn");
    if (storySaveBtn) {
        storySaveBtn.textContent = "Guardar lienzo *";
    }
}

function clearCanvasDirty() {
    hasUnsavedCanvasChanges = false;
    const saveBtn = document.getElementById("save-canvas-btn");
    if (saveBtn) {
        saveBtn.textContent = "Guardar lienzo";
        saveBtn.classList.add("hidden");
    }
    const storySaveBtn = document.getElementById("story-save-canvas-btn");
    if (storySaveBtn) {
        storySaveBtn.textContent = "Guardar lienzo";
    }
}

/* --------------------------------------------------------------------------
   Pantalla de carga (Loading Overlay)
   -------------------------------------------------------------------------- */
function showLoading(message = "Cargando Dulce Club...") {
    const el = document.getElementById("loading-overlay");
    const txt = document.getElementById("loading-text");
    if (txt) txt.textContent = message;
    el?.classList.remove("is-hidden");
}

function hideLoading(delayMs = 140) {
    const el = document.getElementById("loading-overlay");
    if (!el) return;
    setTimeout(() => {
        el.classList.add("is-hidden");
    }, delayMs);
}

/* --------------------------------------------------------------------------
   Utilidades de almacenamiento local
   -------------------------------------------------------------------------- */
function loadCartFromStorage() {
    try {
        const raw = localStorage.getItem(CART_STORAGE_KEY);
        const parsed = raw ? JSON.parse(raw) : [];
        if (Array.isArray(parsed)) return parsed;
        if (parsed && typeof parsed === "object") {
            return Object.entries(parsed)
                .filter(([, q]) => q > 0)
                .map(([id, qty]) => ({ key: String(id), productId: id, qty: Number(qty), custom: null }));
        }
        return [];
    } catch {
        return [];
    }
}

function saveCartToStorage() {
    try {
        localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(state.cart));
    } catch {
        // Ignorar si localStorage no está disponible
    }
}

function loadExtrasFallback() {
    try {
        const raw = localStorage.getItem(EXTRAS_STORAGE_KEY);
        return raw ? JSON.parse(raw) : {};
    } catch {
        return {};
    }
}

function saveExtrasFallback() {
    try {
        const byProduct = {};
        state.products.forEach((p) => {
            byProduct[String(p.id)] = {
                categories: getProductCategories(p),
                isCustomizable: Boolean(p.isCustomizable),
                cakeConfig: p.cakeConfig || { allowTiers: true, allowFillings: true, allowToppers: true }
            };
        });
        localStorage.setItem(EXTRAS_STORAGE_KEY, JSON.stringify({
            cakeOptions: state.cakeOptions,
            byProduct
        }));
    } catch {
        // Ignorar
    }
}

function getProductCategories(prod) {
    if (Array.isArray(prod?.categories) && prod.categories.length) {
        return prod.categories.filter(Boolean);
    }
    return prod?.category ? [prod.category] : [];
}

function normalizeLayout(rawLayout) {
    const base = structuredClone(DEFAULT_LAYOUT.sections);
    const incoming = Array.isArray(rawLayout?.sections) ? rawLayout.sections : [];
    const byId = new Map(incoming.map((s) => [s.id, s]));
    const ordered = [];

    incoming.forEach((s) => {
        if (s.id && s.id.startsWith("spacer-")) {
            if (!ordered.some((o) => o.id === s.id)) {
                ordered.push({
                    id: s.id,
                    label: s.label || "Espacio en blanco",
                    isSpacer: true,
                    visible: typeof s.visible === "boolean" ? s.visible : true,
                    spacing: ["sm", "md", "lg"].includes(s.spacing) ? s.spacing : "md",
                    width: typeof s.width === "number" ? s.width : 1080,
                    height: typeof s.height === "number" ? s.height : 120,
                    contentType: s.contentType || "blank",
                    text: s.text || "",
                    src: s.src || ""
                });
            }
            return;
        }
        const def = base.find((d) => d.id === s.id);
        if (def && !ordered.some((o) => o.id === s.id)) {
            ordered.push({
                id: def.id,
                label: def.label,
                visible: typeof s.visible === "boolean" ? s.visible : true,
                spacing: ["sm", "md", "lg"].includes(s.spacing) ? s.spacing : "md"
            });
        }
    });

    base.forEach((def) => {
        if (!byId.has(def.id) && !ordered.some((o) => o.id === def.id)) {
            ordered.push(def);
        }
    });

    const cols = ["auto", "2", "3", "4"].includes(String(rawLayout?.catalogCols))
        ? String(rawLayout.catalogCols)
        : "auto";
    return { catalogCols: cols, sections: ordered };
}

function updateNosotrosAdminVisibility() {
    const toolbar = document.getElementById("story-admin-toolbar");
    if (!toolbar) return;
    if (isAdminAuthenticated) {
        toolbar.hidden = false;
        toolbar.classList.remove("hidden");
    } else {
        toolbar.hidden = true;
        toolbar.classList.add("hidden");
    }
}

async function loadStateFromSupabase() {
    const fallback = loadExtrasFallback();
    if (fallback.cakeOptions) {
        state.cakeOptions = {
            ...structuredClone(DEFAULT_CAKE_OPTIONS),
            ...fallback.cakeOptions
        };
    }

    if (!sb) {
        updateNosotrosAdminVisibility();
        return;
    }

    try {
        const [
            cfgRes,
            catRes,
            prodRes,
            banRes,
            secRes,
            blkRes,
            canvRes,
            sessionRes
        ] = await Promise.all([
            sb.from("site_config").select("*").eq("id", 1).maybeSingle(),
            sb.from("categories").select("*").order("sort_order", { ascending: true }).order("id", { ascending: true }),
            sb.from("products").select("*").order("id", { ascending: true }),
            sb.from("banners").select("*").order("sort_order", { ascending: true }).order("id", { ascending: true }),
            sb.from("layout_sections").select("*").order("sort_order", { ascending: true }),
            sb.from("custom_blocks").select("*").order("z", { ascending: true }),
            sb.from("canvas_items").select("*").order("z", { ascending: true }),
            sb.auth.getSession()
        ]);

        isAdminAuthenticated = Boolean(sessionRes?.data?.session);
        updateNosotrosAdminVisibility();

        if (cfgRes?.data) {
            state.config = {
                brandName: cfgRes.data.brand_name || "Dulce Club",
                ribbonText: cfgRes.data.ribbon_text ?? DEFAULT_RIBBON,
                whatsapp: cfgRes.data.whatsapp || DEFAULT_WHATSAPP,
                instagram: cfgRes.data.instagram || DEFAULT_INSTAGRAM,
                logo: cfgRes.data.logo || DEFAULT_LOGO
            };
            state.layout.catalogCols = cfgRes.data.catalog_cols || "auto";
            if (cfgRes.data.cake_options && Object.keys(cfgRes.data.cake_options).length) {
                state.cakeOptions = {
                    ...structuredClone(DEFAULT_CAKE_OPTIONS),
                    ...cfgRes.data.cake_options
                };
            }
        }

        const catNameById = new Map();
        categoryIdByName = new Map();
        if (Array.isArray(catRes?.data) && catRes.data.length) {
            state.categories = catRes.data.map((c) => {
                catNameById.set(c.id, c.name);
                categoryIdByName.set(c.name, c.id);
                return c.name;
            });
        }

        if (Array.isArray(prodRes?.data)) {
            state.products = prodRes.data.map((p) => {
                const fbProd = fallback.byProduct?.[String(p.id)];
                const baseCat = catNameById.get(p.category_id) || state.categories[0] || "Dulce";
                const multiCats = Array.isArray(p.categories) && p.categories.length
                    ? p.categories
                    : (Array.isArray(fbProd?.categories) && fbProd.categories.length ? fbProd.categories : [baseCat]);
                return {
                    id: p.id,
                    category: baseCat,
                    categories: multiCats,
                    name: p.name || "",
                    price: Number(p.price) || 0,
                    desc: p.description || "",
                    images: Array.isArray(p.images) ? p.images : [],
                    isCustomizable: typeof p.is_customizable === "boolean" ? p.is_customizable : Boolean(fbProd?.isCustomizable),
                    cakeConfig: (p.cake_config && Object.keys(p.cake_config).length)
                        ? p.cake_config
                        : (fbProd?.cakeConfig || { allowTiers: true, allowFillings: true, allowToppers: true })
                };
            });
        }

        if (Array.isArray(banRes?.data)) {
            state.banners = banRes.data.map((b) => ({
                id: b.id,
                title: b.title || "",
                text: b.text || "",
                image: b.image || ""
            }));
        }

        if (Array.isArray(secRes?.data) && secRes.data.length) {
            state.layout = normalizeLayout({
                catalogCols: cfgRes?.data?.catalog_cols || state.layout.catalogCols,
                sections: secRes.data.map((s) => ({
                    id: s.id,
                    label: s.label,
                    isSpacer: Boolean(s.is_spacer),
                    visible: Boolean(s.visible),
                    spacing: s.spacing || "md",
                    width: s.width ?? 1080,
                    height: s.height ?? 120,
                    contentType: s.content_type || "blank",
                    text: s.text || "",
                    src: s.src || ""
                }))
            });
        }

        if (Array.isArray(blkRes?.data)) {
            state.customBlocks = blkRes.data.map((b) => ({
                id: b.id,
                type: b.type || "text",
                text: b.text || "",
                src: b.src || "",
                size: b.size || "sm",
                shape: b.shape || "rounded",
                x: Number(b.x) || 40,
                y: Number(b.y) || 40,
                z: Number(b.z) || 10,
                customW: b.custom_w ?? null,
                customH: b.custom_h ?? null
            }));
        }

        if (Array.isArray(canvRes?.data)) {
            const indexItems = [];
            const nosotrosItems = [];
            canvRes.data.forEach((it) => {
                const mapped = {
                    id: it.id,
                    type: it.type || "text",
                    text: it.text || "",
                    src: it.src || "",
                    x: Number(it.x) || 36,
                    y: Number(it.y) || 36,
                    w: Number(it.w) || 360,
                    h: Number(it.h) || 165,
                    z: Number(it.z) || 10
                };
                if (it.page_key === "index") indexItems.push(mapped);
                else nosotrosItems.push(mapped);
            });
            state.pageCanvases = {
                index: indexItems,
                nosotros: nosotrosItems
            };
        }
    } catch (err) {
        console.error("Error cargando datos desde Supabase:", err);
    }
}

async function syncAllToSupabase() {
    saveExtrasFallback();
    if (!sb || !isAdminAuthenticated) return false;
    showLoading("Guardando cambios...");
    try {
        const cfgPayload = {
            id: 1,
            brand_name: state.config.brandName,
            ribbon_text: state.config.ribbonText ?? "",
            whatsapp: state.config.whatsapp,
            instagram: state.config.instagram,
            logo: state.config.logo,
            catalog_cols: state.layout.catalogCols || "auto",
            cake_options: state.cakeOptions,
            updated_at: new Date().toISOString()
        };
        let { error: cfgErr } = await sb.from("site_config").upsert(cfgPayload);
        if (cfgErr && String(cfgErr.message || "").includes("cake_options")) {
            delete cfgPayload.cake_options;
            ({ error: cfgErr } = await sb.from("site_config").upsert(cfgPayload));
        }
        if (cfgErr) throw cfgErr;

        const { data: existingCats } = await sb.from("categories").select("id,name");
        const currentCatNames = new Set(state.categories);

        const catUpserts = state.categories.map((name, idx) => ({
            name,
            sort_order: idx
        }));
        if (catUpserts.length) {
            const { error } = await sb.from("categories").upsert(catUpserts, { onConflict: "name" });
            if (error) throw error;
        }
        for (const old of existingCats || []) {
            if (!currentCatNames.has(old.name)) {
                await sb.from("categories").delete().eq("id", old.id);
            }
        }
        const { data: refreshedCats } = await sb.from("categories").select("id,name");
        categoryIdByName = new Map((refreshedCats || []).map((c) => [c.name, c.id]));

        const { data: existingProds } = await sb.from("products").select("id");
        const keepProdIds = new Set();
        for (const p of state.products) {
            const cats = getProductCategories(p);
            const mainCat = cats[0] || p.category || state.categories[0];
            const fullPayload = {
                category_id: categoryIdByName.get(mainCat) || null,
                name: p.name,
                price: Number(p.price) || 0,
                description: p.desc || "",
                images: Array.isArray(p.images) ? p.images : [],
                categories: cats,
                is_customizable: Boolean(p.isCustomizable),
                cake_config: p.cakeConfig || { allowTiers: true, allowFillings: true, allowToppers: true },
                updated_at: new Date().toISOString()
            };
            const basePayload = {
                category_id: fullPayload.category_id,
                name: fullPayload.name,
                price: fullPayload.price,
                description: fullPayload.description,
                images: fullPayload.images,
                updated_at: fullPayload.updated_at
            };

            if (typeof p.id === "number" && p.id < 1000000000000) {
                let { error } = await sb.from("products").upsert({ id: p.id, ...fullPayload });
                if (error && (String(error.message).includes("categories") || String(error.message).includes("is_customizable") || String(error.message).includes("cake_config"))) {
                    ({ error } = await sb.from("products").upsert({ id: p.id, ...basePayload }));
                }
                if (error) throw error;
                keepProdIds.add(p.id);
            } else {
                let { data: inserted, error } = await sb.from("products").insert(fullPayload).select("id").single();
                if (error && (String(error.message).includes("categories") || String(error.message).includes("is_customizable") || String(error.message).includes("cake_config"))) {
                    ({ data: inserted, error } = await sb.from("products").insert(basePayload).select("id").single());
                }
                if (error) throw error;
                p.id = inserted.id;
                keepProdIds.add(inserted.id);
            }
        }
        for (const old of existingProds || []) {
            if (!keepProdIds.has(old.id)) {
                await sb.from("products").delete().eq("id", old.id);
            }
        }
        saveExtrasFallback();

        const { data: existingBanners } = await sb.from("banners").select("id");
        const keepBannerIds = new Set();
        for (let i = 0; i < state.banners.length; i++) {
            const b = state.banners[i];
            const payload = {
                title: b.title || "",
                text: b.text || "",
                image: b.image || "",
                sort_order: i
            };
            if (typeof b.id === "number" && b.id < 1000000000000) {
                const { error } = await sb.from("banners").upsert({ id: b.id, ...payload });
                if (error) throw error;
                keepBannerIds.add(b.id);
            } else {
                const { data: inserted, error } = await sb.from("banners").insert(payload).select("id").single();
                if (error) throw error;
                b.id = inserted.id;
                keepBannerIds.add(inserted.id);
            }
        }
        for (const old of existingBanners || []) {
            if (!keepBannerIds.has(old.id)) {
                await sb.from("banners").delete().eq("id", old.id);
            }
        }

        const { data: existingSecs } = await sb.from("layout_sections").select("id");
        const keepSecIds = new Set(state.layout.sections.map((s) => s.id));
        const secUpserts = state.layout.sections.map((s, idx) => ({
            id: s.id,
            label: s.label || "Sección",
            is_spacer: Boolean(s.isSpacer),
            visible: Boolean(s.visible),
            spacing: ["sm", "md", "lg"].includes(s.spacing) ? s.spacing : "md",
            sort_order: idx,
            width: s.width ?? 1080,
            height: s.height ?? 120,
            content_type: s.contentType || "blank",
            text: s.text || "",
            src: s.src || ""
        }));
        if (secUpserts.length) {
            const { error } = await sb.from("layout_sections").upsert(secUpserts);
            if (error) throw error;
        }
        for (const old of existingSecs || []) {
            if (!keepSecIds.has(old.id)) {
                await sb.from("layout_sections").delete().eq("id", old.id);
            }
        }

        const { data: existingBlks } = await sb.from("custom_blocks").select("id");
        const keepBlkIds = new Set(state.customBlocks.map((b) => b.id));
        if (state.customBlocks.length) {
            const blkUpserts = state.customBlocks.map((b) => ({
                id: b.id,
                type: b.type || "text",
                text: b.text || "",
                src: b.src || "",
                size: b.size || "sm",
                shape: b.shape || "rounded",
                x: Math.round(Number(b.x) || 0),
                y: Math.round(Number(b.y) || 0),
                z: Math.round(Number(b.z) || 10),
                custom_w: b.customW ? Math.round(Number(b.customW)) : null,
                custom_h: b.customH ? Math.round(Number(b.customH)) : null
            }));
            const { error } = await sb.from("custom_blocks").upsert(blkUpserts);
            if (error) throw error;
        }
        for (const old of existingBlks || []) {
            if (!keepBlkIds.has(old.id)) {
                await sb.from("custom_blocks").delete().eq("id", old.id);
            }
        }

        const { data: existingCanvas } = await sb.from("canvas_items").select("id");
        const allCanvasItems = [
            ...(state.pageCanvases.index || []).map((it) => ({ ...it, page_key: "index" })),
            ...(state.pageCanvases.nosotros || []).map((it) => ({ ...it, page_key: "nosotros" }))
        ];
        const keepCanvasIds = new Set(allCanvasItems.map((it) => it.id));
        if (allCanvasItems.length) {
            const canvasUpserts = allCanvasItems.map((it) => ({
                id: it.id,
                page_key: it.page_key,
                type: it.type || "text",
                text: it.text || "",
                src: it.src || "",
                x: Math.round(Number(it.x) || 0),
                y: Math.round(Number(it.y) || 0),
                w: Math.round(Number(it.w) || 320),
                h: Math.round(Number(it.h) || 160),
                z: Math.round(Number(it.z) || 10)
            }));
            const { error } = await sb.from("canvas_items").upsert(canvasUpserts);
            if (error) throw error;
        }
        for (const old of existingCanvas || []) {
            if (!keepCanvasIds.has(old.id)) {
                await sb.from("canvas_items").delete().eq("id", old.id);
            }
        }

        clearCanvasDirty();
        return true;
    } catch (err) {
        console.error("Error guardando en Supabase:", err);
        alert("No se pudo guardar en Supabase. Revisá que tu sesión esté activa.");
        return false;
    } finally {
        hideLoading(120);
    }
}

function saveState() {
    saveCartToStorage();
    saveExtrasFallback();
    if (!isAdminAuthenticated || !sb) return true;
    markCanvasDirty();
    return true;
}

function formatPrice(amount) {
    return new Intl.NumberFormat("es-AR", {
        style: "currency",
        currency: "ARS",
        maximumFractionDigits: 0
    }).format(amount);
}

function escapeHtml(str) {
    return String(str)
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;");
}

function escapeAttr(str) {
    return String(str).replaceAll('"', "&quot;");
}

function getInstagramUrl(raw) {
    const val = (raw || DEFAULT_INSTAGRAM).trim();
    if (val.startsWith("http://") || val.startsWith("https://")) return val;
    return `https://www.instagram.com/${val.replace(/^@/, "")}/`;
}

function getInstagramHandle(url) {
    const last = url.replace(/\/+$/, "").split("/").pop() || "dulce_club_";
    return last.startsWith("@") ? last : `@${last}`;
}

function attachSwipeListener(element, onPrev, onNext) {
    if (!element) return;
    let startX = 0;
    let startY = 0;
    let tracking = false;

    element.addEventListener("touchstart", (e) => {
        if (e.target.closest("button")) return;
        const t = e.touches[0];
        startX = t.clientX;
        startY = t.clientY;
        tracking = true;
    }, { passive: true });

    element.addEventListener("touchend", (e) => {
        if (!tracking) return;
        tracking = false;
        const t = e.changedTouches[0];
        const dx = t.clientX - startX;
        const dy = t.clientY - startY;
        if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
            if (dx < 0) onNext();
            else onPrev();
        }
    }, { passive: true });
}

function attachLongPressDelete(element, onConfirmDelete) {
    let timer = null;
    let startX = 0;
    let startY = 0;

    const cancel = () => {
        if (timer) {
            clearTimeout(timer);
            timer = null;
        }
        element.classList.remove("is-long-pressing");
    };

    element.addEventListener("pointerdown", (e) => {
        if (e.target.closest(".block-resize-handle, .free-resize-handle, .free-item-drag, .section-editor-toolbar, .blank-slot-actions")) return;
        startX = e.clientX;
        startY = e.clientY;
        timer = setTimeout(() => {
            element.classList.add("is-long-pressing");
            if (confirm("¿Eliminar este elemento?")) {
                onConfirmDelete();
            } else {
                element.classList.remove("is-long-pressing");
            }
        }, LONG_PRESS_MS);
    });

    element.addEventListener("pointermove", (e) => {
        if (!timer) return;
        if (Math.hypot(e.clientX - startX, e.clientY - startY) > 10) cancel();
    });

    element.addEventListener("pointerup", cancel);
    element.addEventListener("pointercancel", cancel);
    element.addEventListener("pointerleave", cancel);
}

function initTreatRain() {
    const container = document.getElementById("treat-rain");
    if (container) container.innerHTML = "";
}

function renderHeaderAndAdminInputs() {
    document.title = activeCanvasPage === "nosotros"
        ? `Nosotros · ${state.config.brandName}`
        : state.config.brandName;

    const ribbonEl = document.getElementById("editorial-ribbon");
    if (ribbonEl) {
        const txt = (state.config.ribbonText || "").trim();
        ribbonEl.textContent = txt;
        ribbonEl.classList.toggle("hidden", !txt);
    }

    const cfgBrand = document.getElementById("cfg-brand");
    if (cfgBrand) cfgBrand.value = state.config.brandName;
    const cfgRibbon = document.getElementById("cfg-ribbon");
    if (cfgRibbon) cfgRibbon.value = state.config.ribbonText ?? DEFAULT_RIBBON;
    const cfgWa = document.getElementById("cfg-whatsapp");
    if (cfgWa) cfgWa.value = state.config.whatsapp;

    const igUrl = getInstagramUrl(state.config.instagram);
    const cfgIg = document.getElementById("cfg-instagram");
    if (cfgIg) cfgIg.value = igUrl;

    const igLink = document.getElementById("contact-ig-link");
    if (igLink) igLink.href = igUrl;
    const igHandle = document.getElementById("contact-ig-handle");
    if (igHandle) igHandle.textContent = getInstagramHandle(igUrl);

    const waPhone = (state.config.whatsapp || DEFAULT_WHATSAPP).replace(/\D/g, "");
    const waLink = document.getElementById("contact-wa-link");
    if (waLink) waLink.href = `https://wa.me/${waPhone}`;
    const waDisp = document.getElementById("contact-wa-display");
    if (waDisp) waDisp.textContent = `+${waPhone}`;

    const logoEl = document.getElementById("brand-logo");
    if (logoEl) {
        logoEl.src = state.config.logo || DEFAULT_LOGO;
        logoEl.alt = state.config.brandName;
    }
}

function renderAboutTeaser() {
    const box = document.getElementById("about-display");
    if (!box) return;
    box.innerHTML = `
        <div class="about-teaser">
            <div>
                <p class="editorial-kicker">Historia</p>
                <h2>Conocé el universo de ${escapeHtml(state.config.brandName)}</h2>
                <p>Explorá la página dedicada a nuestra historia y preparaciones.</p>
            </div>
            <a class="btn-secondary" href="nosotros.html">Ir a Nosotros →</a>
        </div>
    `;
}

function renderBannerCarousel() {
    const box = document.getElementById("banner-carousel-display");
    if (!box) return;
    const banners = state.banners || [];
    if (!banners.length) {
        box.innerHTML = "";
        return;
    }
    if (activeBannerIndex >= banners.length) activeBannerIndex = 0;

    const slidesHtml = banners.map((b) => `
        <div class="banner-slide ${b.image ? "has-image" : ""}">
            ${b.image ? `<img src="${escapeAttr(b.image)}" alt="${escapeAttr(b.title || "Banner")}" class="banner-slide-img" />` : ""}
            <div class="banner-slide-content">
                ${b.title ? `<h2>${escapeHtml(b.title)}</h2>` : ""}
                ${b.text ? `<p>${escapeHtml(b.text)}</p>` : ""}
            </div>
        </div>
    `).join("");

    const controlsHtml = banners.length > 1 ? `
        <button class="banner-nav-btn prev" type="button" id="banner-prev-btn" aria-label="Banner anterior">‹</button>
        <button class="banner-nav-btn next" type="button" id="banner-next-btn" aria-label="Siguiente banner">›</button>
        <div class="banner-dots">
            ${banners.map((_, idx) => `
                <button class="banner-dot ${idx === activeBannerIndex ? "active" : ""}" type="button" data-banner-dot="${idx}" aria-label="Ir al banner ${idx + 1}"></button>
            `).join("")}
        </div>
    ` : "";

    box.innerHTML = `
        <div class="banner-carousel-track" style="transform: translateX(-${activeBannerIndex * 100}%);">${slidesHtml}</div>
        ${controlsHtml}
    `;
}

function setActiveBannerSlide(nextIndex) {
    const banners = state.banners || [];
    if (banners.length <= 1) return;
    activeBannerIndex = ((nextIndex % banners.length) + banners.length) % banners.length;
    renderBannerCarousel();
}

function renderCategories() {
    const bar = document.getElementById("category-bar");
    const checkBoxWrap = document.getElementById("prod-categories-checkboxes");
    const adminList = document.getElementById("admin-categories");

    if (activeCategory !== "Todos" && !state.categories.includes(activeCategory)) activeCategory = "Todos";

    if (bar) {
        bar.innerHTML = ["Todos", ...state.categories].map((cat) => `
            <button type="button" class="cat-pill ${activeCategory === cat ? "active" : ""}" data-cat-filter="${escapeAttr(cat)}">
                ${escapeHtml(cat)}
            </button>
        `).join("");
    }

    if (checkBoxWrap) {
        const previouslyChecked = new Set(
            Array.from(checkBoxWrap.querySelectorAll("input:checked")).map((i) => i.value)
        );
        checkBoxWrap.innerHTML = state.categories.map((cat) => `
            <label class="multi-check-chip">
                <input type="checkbox" value="${escapeAttr(cat)}" ${previouslyChecked.has(cat) ? "checked" : ""} />
                <span>${escapeHtml(cat)}</span>
            </label>
        `).join("");
    }

    if (adminList) {
        adminList.innerHTML = state.categories.map((cat, idx) => `
            <div class="cat-manage-row">
                <strong>${escapeHtml(cat)}</strong>
                <div class="cat-manage-actions">
                    <button class="btn-secondary mini-btn" type="button" data-cat-up="${idx}" ${idx === 0 ? "disabled" : ""}>↑</button>
                    <button class="btn-secondary mini-btn" type="button" data-cat-down="${idx}" ${idx === state.categories.length - 1 ? "disabled" : ""}>↓</button>
                    <button class="btn-secondary mini-btn" type="button" data-cat-del="${idx}">×</button>
                </div>
            </div>
        `).join("");
    }
}

function renderCarouselHtml(prod) {
    const imgs = (prod.images || []).filter(Boolean);
    if (!imgs.length) return "";
    const cur = Math.min(carouselIndices[prod.id] || 0, imgs.length - 1);
    carouselIndices[prod.id] = cur;
    return `
        <div class="carousel" data-carousel-id="${prod.id}">
            <div class="carousel-track" style="transform: translateX(-${cur * 100}%);">
                ${imgs.map((src, i) => `
                    <div class="carousel-slide">
                        <img src="${escapeAttr(src)}" alt="${escapeHtml(prod.name)} ${i + 1}" loading="lazy" />
                    </div>
                `).join("")}
            </div>
            ${imgs.length > 1 ? `
                <button class="carousel-btn prev" type="button" data-prev-id="${prod.id}" aria-label="Foto anterior">‹</button>
                <button class="carousel-btn next" type="button" data-next-id="${prod.id}" aria-label="Siguiente foto">›</button>
                <div class="carousel-dots">
                    ${imgs.map((_, i) => `
                        <button class="carousel-dot ${i === cur ? "active" : ""}" type="button" data-dot-id="${prod.id}" data-dot-index="${i}" aria-label="Foto ${i + 1}"></button>
                    `).join("")}
                </div>
            ` : ""}
        </div>
    `;
}

function updateCarouselSlide(prodId, nextIndex) {
    const prod = state.products.find((p) => String(p.id) === String(prodId));
    if (!prod?.images?.length) return;
    const total = prod.images.length;
    const normalized = ((nextIndex % total) + total) % total;
    carouselIndices[prod.id] = normalized;
    const el = document.querySelector(`[data-carousel-id="${prod.id}"]`);
    if (!el) return;
    const track = el.querySelector(".carousel-track");
    if (track) track.style.transform = `translateX(-${normalized * 100}%)`;
    el.querySelectorAll(".carousel-dot").forEach((dot, i) => dot.classList.toggle("active", i === normalized));
}

function renderCatalog() {
    const listEl = document.getElementById("product-list");
    if (!listEl) return;
    const filtered = activeCategory === "Todos"
        ? state.products
        : state.products.filter((p) => getProductCategories(p).includes(activeCategory));

    if (!filtered.length) {
        listEl.innerHTML = `<p>No hay productos cargados en "${escapeHtml(activeCategory)}".</p>`;
        return;
    }
    listEl.innerHTML = filtered.map((prod) => {
        const cats = getProductCategories(prod);
        const btnHtml = prod.isCustomizable
            ? `<button class="btn-primary" type="button" data-customize-id="${prod.id}">Hacé tu propia torta</button>`
            : `<button class="btn-primary" type="button" data-add-id="${prod.id}">Agregar al carrito</button>`;
        return `
            <article class="card">
                ${renderCarouselHtml(prod)}
                <div class="prod-tags-wrap">
                    ${cats.map((c) => `<span class="prod-cat-tag">${escapeHtml(c)}</span>`).join("")}
                </div>
                <h3>${escapeHtml(prod.name)}</h3>
                <p>${escapeHtml(prod.desc || "")}</p>
                <span class="price">${prod.isCustomizable ? `Desde ${formatPrice(prod.price)}` : formatPrice(prod.price)}</span>
                ${btnHtml}
            </article>
        `;
    }).join("");

    listEl.querySelectorAll(".carousel[data-carousel-id]").forEach((carEl) => {
        const id = carEl.dataset.carouselId;
        attachSwipeListener(
            carEl,
            () => updateCarouselSlide(id, (carouselIndices[id] || 0) - 1),
            () => updateCarouselSlide(id, (carouselIndices[id] || 0) + 1)
        );
    });
}

function openCakeBuilder(prodId) {
    const prod = state.products.find((p) => String(p.id) === String(prodId));
    if (!prod) return;

    showLoading("Abriendo personalizador...");
    activeCakeProductId = prod.id;
    cakeBuilderTiers = 1;
    cakeBuilderFillings = new Set();
    cakeBuilderToppers = new Set();

    const cfg = prod.cakeConfig || { allowTiers: true, allowFillings: true, allowToppers: true };
    const opts = state.cakeOptions || DEFAULT_CAKE_OPTIONS;

    document.getElementById("cake-base-name").textContent = prod.name;
    document.getElementById("cake-base-desc").textContent = prod.desc || "";
    document.getElementById("cake-base-price").textContent = `Base: ${formatPrice(prod.price)}`;

    const tiersSec = document.getElementById("cake-tiers-section");
    tiersSec?.classList.toggle("hidden", !cfg.allowTiers);
    const tierExtraEl = document.getElementById("cake-tier-extra-label");
    if (tierExtraEl) {
        tierExtraEl.textContent = opts.extraTierPrice > 0
            ? `(+${formatPrice(opts.extraTierPrice)} por piso extra · máx. ${opts.maxTiers})`
            : `(Máx. ${opts.maxTiers} pisos)`;
    }

    const fillingsSec = document.getElementById("cake-fillings-section");
    const fillingsList = document.getElementById("cake-fillings-list");
    fillingsSec?.classList.toggle("hidden", !cfg.allowFillings || !(opts.fillings || []).length);
    if (fillingsList) {
        fillingsList.innerHTML = (opts.fillings || []).map((f) => `
            <label class="cake-option-card">
                <span class="cake-option-left">
                    <input type="checkbox" data-cake-filling="${escapeAttr(f.id)}" />
                    <span>${escapeHtml(f.name)}</span>
                </span>
                <span class="cake-option-price">${f.price > 0 ? `+${formatPrice(f.price)}` : "Incluido"}</span>
            </label>
        `).join("");
    }

    const toppersSec = document.getElementById("cake-toppers-section");
    const toppersList = document.getElementById("cake-toppers-list");
    toppersSec?.classList.toggle("hidden", !cfg.allowToppers || !(opts.toppers || []).length);
    if (toppersList) {
        toppersList.innerHTML = (opts.toppers || []).map((t) => `
            <label class="cake-option-card">
                <span class="cake-option-left">
                    <input type="checkbox" data-cake-topper="${escapeAttr(t.id)}" />
                    <span>${escapeHtml(t.name)}</span>
                </span>
                <span class="cake-option-price">${t.price > 0 ? `+${formatPrice(t.price)}` : "Incluido"}</span>
            </label>
        `).join("");
    }

    updateCakeBuilderTotal();

    document.getElementById("cake-modal-backdrop")?.classList.remove("hidden");
    document.getElementById("cake-builder-modal")?.classList.remove("hidden");
    hideLoading(180);
}

function closeCakeBuilder() {
    document.getElementById("cake-modal-backdrop")?.classList.add("hidden");
    document.getElementById("cake-builder-modal")?.classList.add("hidden");
    activeCakeProductId = null;
}

function updateCakeBuilderTotal() {
    const prod = state.products.find((p) => String(p.id) === String(activeCakeProductId));
    if (!prod) return;
    const opts = state.cakeOptions || DEFAULT_CAKE_OPTIONS;
    let total = Number(prod.price) || 0;

    document.getElementById("cake-tier-count").textContent = String(cakeBuilderTiers);
    if (cakeBuilderTiers > 1) {
        total += (cakeBuilderTiers - 1) * (Number(opts.extraTierPrice) || 0);
    }

    (opts.fillings || []).forEach((f) => {
        if (cakeBuilderFillings.has(f.id)) total += Number(f.price) || 0;
    });
    (opts.toppers || []).forEach((t) => {
        if (cakeBuilderToppers.has(t.id)) total += Number(t.price) || 0;
    });

    const totalEl = document.getElementById("cake-builder-total");
    if (totalEl) totalEl.textContent = formatPrice(total);
    return total;
}

function renderAdminCakeOptions() {
    const opts = state.cakeOptions || DEFAULT_CAKE_OPTIONS;
    const maxEl = document.getElementById("cake-cfg-max-tiers");
    const priceEl = document.getElementById("cake-cfg-tier-price");
    if (maxEl) maxEl.value = opts.maxTiers || 4;
    if (priceEl) priceEl.value = opts.extraTierPrice ?? 3000;

    const fillingsWrap = document.getElementById("admin-fillings-list");
    if (fillingsWrap) {
        fillingsWrap.innerHTML = (opts.fillings || []).map((f, idx) => `
            <div class="cat-manage-row">
                <span><strong>${escapeHtml(f.name)}</strong> — ${formatPrice(f.price || 0)}</span>
                <button class="btn-secondary mini-btn" type="button" data-del-filling="${idx}">×</button>
            </div>
        `).join("");
    }

    const toppersWrap = document.getElementById("admin-toppers-list");
    if (toppersWrap) {
        toppersWrap.innerHTML = (opts.toppers || []).map((t, idx) => `
            <div class="cat-manage-row">
                <span><strong>${escapeHtml(t.name)}</strong> — ${formatPrice(t.price || 0)}</span>
                <button class="btn-secondary mini-btn" type="button" data-del-topper="${idx}">×</button>
            </div>
        `).join("");
    }
}

function renderCart() {
    const itemsEl = document.getElementById("cart-items");
    const totalEl = document.getElementById("cart-total-amount");
    const countEl = document.getElementById("header-cart-count");
    const clearBtn = document.getElementById("clear-cart-btn");
    if (!itemsEl || !totalEl) return;

    let total = 0;
    let count = 0;
    const entries = state.cart.filter((item) => item && item.qty > 0);

    if (!entries.length) {
        itemsEl.innerHTML = '<li class="cart-item">Todavía no agregaste productos.</li>';
        totalEl.textContent = formatPrice(0);
        if (countEl) countEl.textContent = "0";
        clearBtn?.classList.add("hidden");
        setupDeliveryScheduleConstraints();
        return;
    }

    clearBtn?.classList.remove("hidden");
    itemsEl.innerHTML = entries.map((item) => {
        const prod = state.products.find((p) => String(p.id) === String(item.productId));
        if (!prod && !item.custom) return "";
        const unitPrice = item.custom ? Number(item.custom.unitPrice) : Number(prod.price);
        const name = item.custom ? item.custom.name : prod.name;
        const sub = unitPrice * item.qty;
        total += sub;
        count += item.qty;
        return `
            <li class="cart-item">
                <div>
                    <strong>${escapeHtml(name)}</strong>
                    ${item.custom?.summary ? `<span class="cart-item-details">${escapeHtml(item.custom.summary)}</span>` : ""}
                    <small>${formatPrice(unitPrice)} c/u · Subtotal: ${formatPrice(sub)}</small>
                </div>
                <div class="qty-controls">
                    <button class="qty-btn" type="button" data-dec-key="${escapeAttr(item.key)}">-</button>
                    <span>${item.qty}</span>
                    <button class="qty-btn" type="button" data-inc-key="${escapeAttr(item.key)}">+</button>
                    <button class="qty-remove" type="button" data-remove-key="${escapeAttr(item.key)}">×</button>
                </div>
            </li>
        `;
    }).join("");

    totalEl.textContent = formatPrice(total);
    if (countEl) countEl.textContent = String(count);
    setupDeliveryScheduleConstraints();
}

function addStandardToCart(prodId) {
    const key = String(prodId);
    const existing = state.cart.find((i) => i.key === key && !i.custom);
    if (existing) existing.qty += 1;
    else state.cart.push({ key, productId: prodId, qty: 1, custom: null });
    saveCartToStorage();
    renderCart();
}

function renderAdminBanners() {
    const el = document.getElementById("admin-banners");
    if (!el) return;
    el.innerHTML = (state.banners || []).map((b, i) => `
        <div class="admin-row">
            <span>
                <strong>${escapeHtml(b.title || "Banner sin título")}</strong>
                ${b.text ? `<br /><small>${escapeHtml(b.text)}</small>` : ""}
            </span>
            <div class="admin-row-actions">
                <button class="btn-secondary mini-btn" type="button" data-banner-up="${i}" ${i === 0 ? "disabled" : ""}>↑</button>
                <button class="btn-secondary mini-btn" type="button" data-banner-down="${i}" ${i === state.banners.length - 1 ? "disabled" : ""}>↓</button>
                <button class="btn-secondary" type="button" data-banner-edit="${b.id}">Editar</button>
                <button class="btn-secondary" type="button" data-banner-del="${b.id}">Eliminar</button>
            </div>
        </div>
    `).join("");
}

function resetBannerForm() {
    editingBannerId = null;
    editingBannerImage = "";
    const titleEl = document.getElementById("banner-form-title");
    if (titleEl) titleEl.textContent = "Nuevo / editar banner";
    const btn = document.getElementById("save-banner-btn");
    if (btn) btn.textContent = "Guardar banner";
    document.getElementById("cancel-banner-edit-btn")?.classList.add("hidden");
    document.getElementById("banner-title").value = "";
    document.getElementById("banner-text").value = "";
    document.getElementById("banner-image-file").value = "";
    document.getElementById("banner-image-url").value = "";
}

function renderEditImagesPreview() {
    const section = document.getElementById("edit-images-section");
    const grid = document.getElementById("edit-images-grid");
    if (!section || !grid) return;
    if (editingProductId === null || !editingImagesBuffer.length) {
        section.classList.add("hidden");
        grid.innerHTML = "";
        return;
    }
    section.classList.remove("hidden");
    grid.innerHTML = editingImagesBuffer.map((src, idx) => `
        <div class="edit-img-thumb">
            <img src="${escapeAttr(src)}" alt="Foto ${idx + 1}" />
            <button class="edit-img-remove" type="button" data-remove-img-idx="${idx}">×</button>
        </div>
    `).join("");
}

function resetProductForm() {
    editingProductId = null;
    editingImagesBuffer = [];
    document.getElementById("form-title").textContent = "Agregar producto";
    document.getElementById("add-product-btn").textContent = "Guardar producto";
    document.getElementById("cancel-edit-btn")?.classList.add("hidden");
    document.getElementById("prod-name").value = "";
    document.getElementById("prod-price").value = "";
    document.getElementById("prod-desc").value = "";
    document.getElementById("prod-files").value = "";
    document.getElementById("prod-urls").value = "";
    const custEl = document.getElementById("prod-customizable");
    if (custEl) custEl.checked = false;
    document.getElementById("prod-cake-toggles")?.classList.add("hidden");
    document.getElementById("prod-allow-tiers").checked = true;
    document.getElementById("prod-allow-fillings").checked = true;
    document.getElementById("prod-allow-toppers").checked = true;
    document.querySelectorAll("#prod-categories-checkboxes input").forEach((inp) => {
        inp.checked = false;
    });
    renderEditImagesPreview();
}

function renderAdminProducts() {
    const el = document.getElementById("admin-products");
    if (!el) return;
    el.innerHTML = state.products.map((p) => {
        const count = Array.isArray(p.images) ? p.images.length : 0;
        const cats = getProductCategories(p).join(", ");
        const customBadge = p.isCustomizable ? " · Personalizable" : "";
        return `
            <div class="admin-row">
                <span>
                    <strong>${escapeHtml(p.name)}</strong> — ${formatPrice(p.price)}
                    <small>[${escapeHtml(cats)}] · (${count} ${count === 1 ? "foto" : "fotos"})${customBadge}</small>
                </span>
                <div class="admin-row-actions">
                    <button class="btn-secondary" type="button" data-edit-id="${p.id}">Editar</button>
                    <button class="btn-secondary" type="button" data-del-id="${p.id}">Eliminar</button>
                </div>
            </div>
        `;
    }).join("");
}

function getCanvasItems(pageKey = activeCanvasPage) {
    if (!state.pageCanvases[pageKey]) state.pageCanvases[pageKey] = [];
    return state.pageCanvases[pageKey];
}

function updateCanvasHeight(canvas, items, canEdit) {
    if (!items.length) {
        canvas.style.minHeight = canEdit ? "420px" : "220px";
        return;
    }
    const maxBottom = Math.max(...items.map((it) => (Number(it.y) || 0) + (Number(it.h) || 0)));
    const extraSpace = canEdit ? 240 : 60;
    canvas.style.minHeight = `${Math.max(canEdit ? 460 : 220, maxBottom + extraSpace)}px`;
}

function renderPageCanvases() {
    document.querySelectorAll(".free-canvas[data-canvas-page]").forEach((canvas) => {
        const pageKey = canvas.dataset.canvasPage;
        if (pageKey === "index") return;

        const items = getCanvasItems(pageKey);
        const canEdit = isAdminAuthenticated && pageKey === "nosotros";
        canvas.classList.toggle("is-canvas-editable", canEdit);

        canvas.innerHTML = "";
        items.forEach((item) => {
            const box = document.createElement("div");
            box.className = `free-item ${canEdit && item.id === selectedStoryItemId ? "is-selected" : ""}`;
            box.style.left = `${item.x}px`;
            box.style.top = `${item.y}px`;
            box.style.width = `${item.w}px`;
            box.style.height = `${item.h}px`;
            box.style.zIndex = String(item.z || 10);

            if (canEdit) {
                const drag = document.createElement("span");
                drag.className = "free-item-drag";
                drag.textContent = "⋮⋮ Mover";
                box.appendChild(drag);

                const resize = document.createElement("span");
                resize.className = "free-resize-handle";
                resize.title = "Arrastrar para cambiar ancho y alto";
                box.appendChild(resize);

                attachLongPressDelete(box, () => {
                    state.pageCanvases[pageKey] = getCanvasItems(pageKey).filter((i) => i.id !== item.id);
                    selectedStoryItemId = state.pageCanvases[pageKey][0]?.id || null;
                    saveState();
                    renderPageCanvases();
                    renderStoryInspector();
                });
            }

            if (item.type === "image") {
                const img = document.createElement("img");
                img.src = item.src;
                img.alt = "Imagen libre";
                img.className = "free-item-img";
                box.appendChild(img);
            } else {
                const txt = document.createElement("div");
                txt.className = "free-item-text";
                txt.contentEditable = canEdit ? "true" : "false";
                txt.textContent = item.text || "";
                if (canEdit) {
                    txt.addEventListener("input", () => {
                        item.text = txt.textContent;
                        markCanvasDirty();
                        if (item.id === selectedStoryItemId) {
                            const ta = document.getElementById("story-item-text");
                            if (ta) ta.value = item.text;
                        }
                    });
                }
                box.appendChild(txt);
            }

            box.addEventListener("pointerdown", (e) => {
                if (!canEdit) return;
                e.stopPropagation();

                activeCanvasPage = pageKey;
                selectedStoryItemId = item.id;
                renderStoryInspector();
                document.querySelectorAll(".free-item").forEach((n) => n.classList.remove("is-selected"));
                box.classList.add("is-selected");

                const isResize = e.target.closest(".free-resize-handle");
                const isDrag = e.target.closest(".free-item-drag");
                if (!isResize && !isDrag) return;
                e.preventDefault();

                const sx = e.clientX, sy = e.clientY;
                const ox = item.x, oy = item.y, ow = item.w, oh = item.h;

                const onMove = (ev) => {
                    const dx = ev.clientX - sx, dy = ev.clientY - sy;
                    if (isResize) {
                        item.w = Math.max(80, Math.round(ow + dx));
                        item.h = Math.max(60, Math.round(oh + dy));
                        box.style.width = `${item.w}px`;
                        box.style.height = `${item.h}px`;
                    } else {
                        item.x = Math.max(0, Math.round(ox + dx));
                        item.y = Math.max(0, Math.round(oy + dy));
                        box.style.left = `${item.x}px`;
                        box.style.top = `${item.y}px`;
                    }
                    updateCanvasHeight(canvas, items, canEdit);
                };
                const onUp = () => {
                    window.removeEventListener("pointermove", onMove);
                    window.removeEventListener("pointerup", onUp);
                    markCanvasDirty();
                    renderStoryInspector();
                };
                window.addEventListener("pointermove", onMove);
                window.addEventListener("pointerup", onUp);
            });

            canvas.appendChild(box);
        });

        updateCanvasHeight(canvas, items, canEdit);
    });
}

function renderStoryInspector() {
    const pageSel = document.getElementById("canvas-page-select");
    const itemSel = document.getElementById("story-item-select");
    if (!itemSel) return;

    const pageKey = pageSel?.value || activeCanvasPage;
    const items = getCanvasItems(pageKey);
    itemSel.innerHTML = items.map((it, i) => `
        <option value="${it.id}">${i + 1}. ${it.type === "image" ? "Imagen" : "Párrafo"}</option>
    `).join("");

    const cur = items.find((i) => i.id === selectedStoryItemId) || items[0];
    if (!cur) return;
    selectedStoryItemId = cur.id;
    itemSel.value = cur.id;

    document.getElementById("story-pos-x").value = cur.x;
    document.getElementById("story-pos-y").value = cur.y;
    document.getElementById("story-width").value = cur.w;
    document.getElementById("story-height").value = cur.h;

    const wrap = document.getElementById("story-text-editor-wrap");
    if (cur.type === "text") {
        wrap?.classList.remove("hidden");
        document.getElementById("story-item-text").value = cur.text || "";
    } else {
        wrap?.classList.add("hidden");
    }
}

function compressImageFile(file, maxDim = MAX_IMAGE_DIMENSION, quality = IMAGE_JPEG_QUALITY) {
    return new Promise((resolve, reject) => {
        if (!file || !(file instanceof Blob)) return reject(new Error("Archivo inválido"));
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
            URL.revokeObjectURL(url);
            let { width, height } = img;
            if (width > maxDim || height > maxDim) {
                if (width >= height) {
                    height = Math.round((height * maxDim) / width);
                    width = maxDim;
                } else {
                    width = Math.round((width * maxDim) / height);
                    height = maxDim;
                }
            }
            const canvas = document.createElement("canvas");
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext("2d");
            ctx.fillStyle = "#ffffff";
            ctx.fillRect(0, 0, width, height);
            ctx.drawImage(img, 0, 0, width, height);
            resolve(canvas.toDataURL("image/jpeg", quality));
        };
        img.onerror = reject;
        img.src = url;
    });
}

async function addCanvasText(pageKey = activeCanvasPage) {
    const items = getCanvasItems(pageKey);
    const z = Math.max(10, ...items.map((i) => Number(i.z) || 10)) + 1;
    const item = { id: `txt-${Date.now()}`, type: "text", text: "Nuevo cuadro de texto...", x: 40, y: 40, w: 360, h: 165, z };
    items.push(item);
    selectedStoryItemId = item.id;
    markCanvasDirty();
    renderPageCanvases();
    renderStoryInspector();
}

async function addCanvasImages(files, pageKey = activeCanvasPage) {
    const items = getCanvasItems(pageKey);
    const imgs = await Promise.all(Array.from(files).map((f) => compressImageFile(f)));
    imgs.forEach((src, i) => {
        const z = Math.max(10, ...items.map((n) => Number(n.z) || 10)) + 1;
        const item = { id: `img-${Date.now()}-${i}`, type: "image", src, x: 60 + i * 24, y: 200 + i * 24, w: 320, h: 230, z };
        items.push(item);
        selectedStoryItemId = item.id;
    });
    markCanvasDirty();
    renderPageCanvases();
    renderStoryInspector();
}

function getNextBlockZ() {
    const maxZ = state.customBlocks.reduce((acc, b) => Math.max(acc, Number(b.z) || 10), 10);
    return maxZ + 1;
}

function bringBlockToFront(blockId) {
    const blk = state.customBlocks.find((b) => b.id === blockId);
    if (!blk) return;
    blk.z = getNextBlockZ();
    markCanvasDirty();
    applyLayoutToStorefront();
}

function sendBlockToBack(blockId) {
    const blk = state.customBlocks.find((b) => b.id === blockId);
    if (!blk) return;
    blk.z = 1;
    markCanvasDirty();
    applyLayoutToStorefront();
}

function getDefaultSpawnPosition() {
    const container = document.getElementById("storefront-sections");
    if (!container) return { x: 40, y: 40 };

    let bottomY = 0;
    container.querySelectorAll(":scope > [data-section-id]:not(.custom-block-section)").forEach((sec) => {
        const end = sec.offsetTop + sec.offsetHeight;
        if (end > bottomY) bottomY = end;
    });

    state.customBlocks.forEach((b) => {
        const el = container.querySelector(`[data-section-id="${b.id}"]`);
        const h = el ? el.offsetHeight : (b.customH || 180);
        const by = (typeof b.y === "number" ? b.y : 0) + h;
        if (by > bottomY) bottomY = by;
    });

    return { x: 24, y: Math.max(20, Math.round(bottomY + 16)) };
}

function updateStorefrontMinHeight() {
    const container = document.getElementById("storefront-sections");
    if (!container) return;
    let maxBottom = 0;
    state.customBlocks.forEach((b) => {
        const el = container.querySelector(`[data-section-id="${b.id}"]`);
        if (el) {
            const end = (Number(b.y) || 0) + el.offsetHeight;
            if (end > maxBottom) maxBottom = end;
        }
    });
    container.style.minHeight = maxBottom > 0 ? `${Math.round(maxBottom + 120)}px` : "";
}

function addCustomTextBlock() {
    const pos = getDefaultSpawnPosition();
    const id = `blk-txt-${Date.now()}`;
    state.customBlocks.push({
        id,
        type: "text",
        text: "Escribí acá tu texto...",
        size: "sm",
        shape: "rounded",
        x: pos.x,
        y: pos.y,
        z: getNextBlockZ(),
        customW: null,
        customH: null
    });
    markCanvasDirty();
    applyLayoutToStorefront();
    const newEl = document.querySelector(`[data-section-id="${id}"] .custom-block-text`);
    newEl?.focus();
    newEl?.scrollIntoView({ behavior: "smooth", block: "center" });
}

function addCustomBlankBlock() {
    const id = `spacer-${Date.now()}`;
    state.layout.sections.push({
        id,
        label: "Espacio en blanco",
        isSpacer: true,
        visible: true,
        spacing: "sm",
        width: 1080,
        height: 120,
        contentType: "blank",
        text: "",
        src: ""
    });
    markCanvasDirty();
    applyLayoutToStorefront();
    document.querySelector(`[data-section-id="${id}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" });
}

async function addCustomImageBlocks(files) {
    const imgs = await Promise.all(Array.from(files).map((f) => compressImageFile(f)));
    let lastId = null;
    imgs.forEach((src, i) => {
        const pos = getDefaultSpawnPosition();
        const id = `blk-img-${Date.now()}-${i}`;
        lastId = id;
        state.customBlocks.push({
            id,
            type: "image",
            src,
            size: "sm",
            shape: "rounded",
            x: pos.x + i * 24,
            y: pos.y + i * 24,
            z: getNextBlockZ(),
            customW: null,
            customH: null
        });
    });
    markCanvasDirty();
    applyLayoutToStorefront();
    if (lastId) {
        document.querySelector(`[data-section-id="${lastId}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
}

function deleteCustomBlock(blockId) {
    state.customBlocks = state.customBlocks.filter((b) => b.id !== blockId);
    document.querySelector(`[data-section-id="${blockId}"]`)?.remove();
    markCanvasDirty();
    applyLayoutToStorefront();
}

function ensureLiveBlankButton() {
    const bar = document.getElementById("live-editor-bar");
    if (!bar || document.getElementById("live-add-blank-btn")) return;

    const addTextBtn = document.getElementById("live-add-text-btn");
    const blankBtn = document.createElement("button");
    blankBtn.className = "live-pill-btn";
    blankBtn.type = "button";
    blankBtn.id = "live-add-blank-btn";
    blankBtn.textContent = "+ Recuadro en blanco";
    blankBtn.addEventListener("click", addCustomBlankBlock);

    if (addTextBtn && addTextBtn.parentElement) {
        addTextBtn.parentElement.insertBefore(blankBtn, addTextBtn.nextSibling);
    } else {
        bar.querySelector(".live-editor-left")?.appendChild(blankBtn);
    }
}

function createFloatingBlockElement(block, editingSections) {
    const el = document.createElement("div");
    el.className = "custom-block-section";
    el.dataset.sectionId = block.id;

    const size = block.size || "sm";
    const shape = block.shape || "rounded";
    el.classList.add(`block-size-${size}`, `block-shape-${shape}`, `block-type-${block.type || "text"}`);

    el.style.left = `${typeof block.x === "number" ? block.x : 40}px`;
    el.style.top = `${typeof block.y === "number" ? block.y : 40}px`;
    el.style.zIndex = String(typeof block.z === "number" ? block.z : 10);

    if (editingSections) {
        const bar = document.createElement("div");
        bar.className = "section-editor-toolbar";
        bar.innerHTML = `
            <span class="section-drag-handle" title="Arrastrar a cualquier lugar">⋮⋮ Mover</span>
            <select class="section-tool-select" data-sec-size="${block.id}" title="Ancho">
                <option value="sm" ${size === "sm" ? "selected" : ""}>Angosto</option>
                <option value="md" ${size === "md" ? "selected" : ""}>Medio</option>
                <option value="full" ${size === "full" ? "selected" : ""}>Ancho</option>
            </select>
            <select class="section-tool-select" data-sec-shape="${block.id}" title="Forma">
                <option value="rounded" ${shape === "rounded" ? "selected" : ""}>Redondeada</option>
                <option value="rect" ${shape === "rect" ? "selected" : ""}>Recta</option>
                <option value="arch" ${shape === "arch" ? "selected" : ""}>Arco</option>
                <option value="circle" ${shape === "circle" ? "selected" : ""}>Círculo</option>
            </select>
            <button class="section-tool-btn" type="button" data-sec-front="${block.id}" title="Mandar al frente">Al frente</button>
            <button class="section-tool-btn" type="button" data-sec-back="${block.id}" title="Mandar atrás de los banners y secciones">Al fondo</button>
            <button class="section-tool-btn danger" type="button" data-sec-del="${block.id}" title="Eliminar">×</button>
        `;
        el.appendChild(bar);

        const handle = bar.querySelector(".section-drag-handle");
        handle.addEventListener("pointerdown", (e) => {
            e.preventDefault();
            e.stopPropagation();
            const sx = e.clientX;
            const sy = e.clientY;
            const ox = typeof block.x === "number" ? block.x : 40;
            const oy = typeof block.y === "number" ? block.y : 40;

            const onMove = (ev) => {
                block.x = Math.max(0, Math.round(ox + (ev.clientX - sx)));
                block.y = Math.max(0, Math.round(oy + (ev.clientY - sy)));
                el.style.left = `${block.x}px`;
                el.style.top = `${block.y}px`;
                updateStorefrontMinHeight();
            };

            const onUp = () => {
                window.removeEventListener("pointermove", onMove);
                window.removeEventListener("pointerup", onUp);
                markCanvasDirty();
            };

            window.addEventListener("pointermove", onMove);
            window.addEventListener("pointerup", onUp);
        });
    }

    const card = document.createElement("div");
    card.className = "custom-block-card";
    if (block.customW) card.style.width = `${block.customW}px`;
    if (block.customH) card.style.height = `${block.customH}px`;
    if (block.customW) card.style.maxWidth = "100%";

    if (block.type === "image") {
        card.innerHTML = `
            <div class="custom-block-img-wrap">
                <img src="${escapeAttr(block.src)}" alt="Imagen" class="custom-block-img" />
            </div>
            ${editingSections ? `<span class="block-resize-handle" title="Arrastrar para cambiar tamaño"></span>` : ""}
        `;
    } else {
        card.innerHTML = `
            <div class="custom-block-text" contenteditable="${editingSections ? "true" : "false"}">${escapeHtml(block.text || "")}</div>
            ${editingSections ? `<span class="block-resize-handle" title="Arrastrar para cambiar tamaño"></span>` : ""}
        `;
        const txtEl = card.querySelector(".custom-block-text");
        if (editingSections && txtEl) {
            txtEl.addEventListener("input", () => {
                block.text = txtEl.textContent;
                markCanvasDirty();
            });
        }
    }

    if (editingSections) {
        attachLongPressDelete(card, () => deleteCustomBlock(block.id));

        const resizeHandle = card.querySelector(".block-resize-handle");
        if (resizeHandle) {
            resizeHandle.addEventListener("pointerdown", (e) => {
                e.stopPropagation();
                e.preventDefault();
                const rect = card.getBoundingClientRect();
                const sx = e.clientX;
                const sy = e.clientY;
                const ow = rect.width;
                const oh = rect.height;

                const onMove = (ev) => {
                    block.customW = Math.max(120, Math.round(ow + (ev.clientX - sx)));
                    block.customH = Math.max(70, Math.round(oh + (ev.clientY - sy)));
                    card.style.width = `${block.customW}px`;
                    card.style.height = `${block.customH}px`;
                    card.style.maxWidth = "100%";
                    updateStorefrontMinHeight();
                };

                const onUp = () => {
                    window.removeEventListener("pointermove", onMove);
                    window.removeEventListener("pointerup", onUp);
                    markCanvasDirty();
                };

                window.addEventListener("pointermove", onMove);
                window.addEventListener("pointerup", onUp);
            });
        }
    }

    el.appendChild(card);
    return el;
}

function applyLayoutToStorefront() {
    const container = document.getElementById("storefront-sections");
    if (!container) return;

    const colsMap = {
        auto: "repeat(auto-fill, minmax(245px, 1fr))",
        "2": "repeat(2, minmax(0, 1fr))",
        "3": "repeat(3, minmax(0, 1fr))",
        "4": "repeat(4, minmax(0, 1fr))"
    };
    document.documentElement.style.setProperty("--catalog-cols", colsMap[state.layout.catalogCols] || colsMap.auto);

    document.querySelectorAll(".section-editor-toolbar").forEach((el) => el.remove());

    const editingSections = isAdminAuthenticated && isLiveEditorActive;

    container.querySelectorAll(":scope > .spacer-section-item").forEach((el) => el.remove());

    state.layout.sections.forEach((sec, idx) => {
        let el;

        if (sec.isSpacer) {
            el = document.createElement("section");
            el.className = "spacer-section-item";
            el.dataset.sectionId = sec.id;

            const card = document.createElement("div");
            card.className = "spacer-card";
            card.style.width = sec.width ? `${sec.width}px` : "100%";
            card.style.height = `${sec.height || 120}px`;

            if (sec.contentType === "image" && sec.src) {
                card.innerHTML = `<img src="${escapeAttr(sec.src)}" alt="Imagen" class="custom-block-img" />`;
            } else if (sec.contentType === "text") {
                const txt = document.createElement("div");
                txt.className = "custom-block-text";
                txt.contentEditable = editingSections ? "true" : "false";
                txt.textContent = sec.text || "";
                if (editingSections) {
                    txt.addEventListener("input", () => {
                        sec.text = txt.textContent;
                        markCanvasDirty();
                    });
                }
                card.appendChild(txt);
            } else if (editingSections) {
                card.innerHTML = `
                    <div class="blank-slot-actions">
                        <button type="button" class="section-tool-btn" data-spacer-text="${sec.id}">Escribir texto</button>
                        <label class="section-tool-btn" style="cursor:pointer;">
                            Subir imagen
                            <input type="file" accept="image/*" hidden data-spacer-img="${sec.id}" />
                        </label>
                    </div>
                `;
            }

            if (editingSections) {
                const rh = document.createElement("span");
                rh.className = "block-resize-handle";
                rh.title = "Arrastrar para cambiar ancho y alto";
                rh.addEventListener("pointerdown", (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    const rect = card.getBoundingClientRect();
                    const sx = e.clientX;
                    const sy = e.clientY;
                    const ow = rect.width;
                    const oh = rect.height;

                    const onMove = (ev) => {
                        sec.width = Math.max(120, Math.round(ow + (ev.clientX - sx)));
                        sec.height = Math.max(40, Math.round(oh + (ev.clientY - sy)));
                        card.style.width = `${sec.width}px`;
                        card.style.height = `${sec.height}px`;
                        updateStorefrontMinHeight();
                    };

                    const onUp = () => {
                        window.removeEventListener("pointermove", onMove);
                        window.removeEventListener("pointerup", onUp);
                        markCanvasDirty();
                    };

                    window.addEventListener("pointermove", onMove);
                    window.addEventListener("pointerup", onUp);
                });
                card.appendChild(rh);
            }

            el.appendChild(card);
        } else {
            el = container.querySelector(`:scope > [data-section-id="${sec.id}"]`);
            if (!el) return;
        }

        el.classList.remove("spacing-sm", "spacing-md", "spacing-lg", "is-hidden-section");
        el.classList.add(`spacing-${sec.spacing || "md"}`);
        if (!sec.visible) {
            el.classList.add("is-hidden-section");
            el.classList.toggle("hidden", !editingSections);
        } else {
            el.classList.remove("hidden");
        }
        el.setAttribute("draggable", editingSections ? "true" : "false");
        container.appendChild(el);

        if (editingSections) {
            const bar = document.createElement("div");
            bar.className = "section-editor-toolbar";
            bar.innerHTML = `
                <span class="section-drag-handle">⋮⋮</span>
                <span class="section-editor-label">${escapeHtml(sec.label)}</span>
                <button class="section-tool-btn" type="button" data-sec-up="${idx}" ${idx === 0 ? "disabled" : ""}>↑</button>
                <button class="section-tool-btn" type="button" data-sec-down="${idx}" ${idx === state.layout.sections.length - 1 ? "disabled" : ""}>↓</button>
                <select class="section-tool-select" data-sec-spacing="${sec.id}" title="Espaciado">
                    <option value="sm" ${sec.spacing === "sm" ? "selected" : ""}>Chico</option>
                    <option value="md" ${sec.spacing === "md" ? "selected" : ""}>Medio</option>
                    <option value="lg" ${sec.spacing === "lg" ? "selected" : ""}>Amplio</option>
                </select>
                <button class="section-tool-btn" type="button" data-sec-toggle="${sec.id}">${sec.visible ? "Ocultar" : "Mostrar"}</button>
                ${sec.isSpacer ? `<button class="section-tool-btn danger" type="button" data-spacer-del="${sec.id}" title="Eliminar espacio">×</button>` : ""}
            `;
            el.prepend(bar);
        }
    });

    container.querySelectorAll(".custom-block-section").forEach((el) => el.remove());
    state.customBlocks.forEach((block) => {
        container.appendChild(createFloatingBlockElement(block, editingSections));
    });

    updateStorefrontMinHeight();

    document.body.classList.toggle("is-editing-layout", editingSections);
    document.getElementById("live-editor-bar")?.classList.toggle("hidden", !editingSections);
    ensureLiveBlankButton();
    const liveCols = document.getElementById("live-catalog-cols");
    if (liveCols) liveCols.value = state.layout.catalogCols;
    renderPageCanvases();
}

async function requireAdminAuth(onSuccess) {
    if (isAdminAuthenticated) {
        updateNosotrosAdminVisibility();
        onSuccess();
        return;
    }
    if (!sb) {
        alert("Supabase no está cargado.");
        return;
    }
    const { data: sessionData } = await sb.auth.getSession();
    if (sessionData?.session) {
        isAdminAuthenticated = true;
        updateNosotrosAdminVisibility();
        onSuccess();
        return;
    }
    const email = prompt("Ingresá tu email de administrador:");
    if (!email) return;
    const password = prompt("Ingresá tu contraseña:");
    if (!password) return;

    showLoading("Verificando acceso...");
    const { error } = await sb.auth.signInWithPassword({
        email: email.trim(),
        password
    });
    hideLoading(100);
    if (error) {
        alert("Credenciales incorrectas: " + error.message);
        return;
    }
    isAdminAuthenticated = true;
    updateNosotrosAdminVisibility();
    onSuccess();
}

function setLiveEditorMode(active) {
    if (active && !isAdminAuthenticated) {
        requireAdminAuth(() => setLiveEditorMode(true));
        return;
    }
    isLiveEditorActive = Boolean(active);
    if (isLiveEditorActive) {
        document.getElementById("admin-panel")?.classList.add("hidden");
        document.getElementById("storefront-view")?.classList.remove("hidden");
    }
    applyLayoutToStorefront();
}

function showAdminView() {
    if (!isAdminAuthenticated) {
        requireAdminAuth(showAdminView);
        return;
    }
    isLiveEditorActive = false;
    applyLayoutToStorefront();
    document.getElementById("storefront-view")?.classList.add("hidden");
    document.getElementById("admin-panel")?.classList.remove("hidden");
    renderAdminCakeOptions();
    renderStoryInspector();
    window.scrollTo({ top: 0, behavior: "smooth" });
}

/* Eventos */
const sectionsContainer = document.getElementById("storefront-sections");
sectionsContainer?.addEventListener("dragstart", (e) => {
    if (!isAdminAuthenticated || !isLiveEditorActive) return;
    if (e.target.closest(".custom-block-section")) return;
    draggedSectionId = e.target.closest(":scope > [data-section-id]")?.dataset.sectionId || null;
});
sectionsContainer?.addEventListener("dragover", (e) => {
    if (!isAdminAuthenticated || !isLiveEditorActive || !draggedSectionId) return;
    e.preventDefault();
    const target = e.target.closest(":scope > [data-section-id]:not(.custom-block-section)");
    document.querySelectorAll(".drag-over").forEach((n) => n.classList.remove("drag-over"));
    if (target && target.dataset.sectionId !== draggedSectionId) target.classList.add("drag-over");
});
sectionsContainer?.addEventListener("drop", (e) => {
    if (!isAdminAuthenticated || !isLiveEditorActive || !draggedSectionId) return;
    e.preventDefault();
    document.querySelectorAll(".drag-over").forEach((n) => n.classList.remove("drag-over"));
    const targetId = e.target.closest(":scope > [data-section-id]:not(.custom-block-section)")?.dataset.sectionId;
    if (!targetId || targetId === draggedSectionId) return;
    const secs = state.layout.sections;
    const from = secs.findIndex((s) => s.id === draggedSectionId);
    const to = secs.findIndex((s) => s.id === targetId);
    if (from !== -1 && to !== -1) {
        const [moved] = secs.splice(from, 1);
        secs.splice(to, 0, moved);
        markCanvasDirty();
        applyLayoutToStorefront();
    }
    draggedSectionId = null;
});
sectionsContainer?.addEventListener("click", (e) => {
    if (!isAdminAuthenticated || !isLiveEditorActive) return;
    const spText = e.target.closest("[data-spacer-text]");
    if (spText) {
        const sec = state.layout.sections.find((s) => s.id === spText.dataset.spacerText);
        if (sec) {
            sec.contentType = "text";
            sec.text = "Escribí acá...";
            markCanvasDirty();
            applyLayoutToStorefront();
            document.querySelector(`[data-section-id="${sec.id}"] .custom-block-text`)?.focus();
        }
        return;
    }
    const spDel = e.target.closest("[data-spacer-del]");
    if (spDel) {
        state.layout.sections = state.layout.sections.filter((s) => s.id !== spDel.dataset.spacerDel);
        markCanvasDirty();
        applyLayoutToStorefront();
        return;
    }
    const front = e.target.closest("[data-sec-front]");
    if (front) { bringBlockToFront(front.dataset.secFront); return; }
    const back = e.target.closest("[data-sec-back]");
    if (back) { sendBlockToBack(back.dataset.secBack); return; }
    const del = e.target.closest("[data-sec-del]");
    if (del) { deleteCustomBlock(del.dataset.secDel); return; }
    const up = e.target.closest("[data-sec-up]");
    if (up) { const i = Number(up.dataset.secUp); [state.layout.sections[i - 1], state.layout.sections[i]] = [state.layout.sections[i], state.layout.sections[i - 1]]; markCanvasDirty(); applyLayoutToStorefront(); return; }
    const down = e.target.closest("[data-sec-down]");
    if (down) { const i = Number(down.dataset.secDown); [state.layout.sections[i + 1], state.layout.sections[i]] = [state.layout.sections[i], state.layout.sections[i + 1]]; markCanvasDirty(); applyLayoutToStorefront(); return; }
    const tog = e.target.closest("[data-sec-toggle]");
    if (tog) { const sec = state.layout.sections.find((s) => s.id === tog.dataset.secToggle); if (sec) { sec.visible = !sec.visible; markCanvasDirty(); applyLayoutToStorefront(); } }
});
sectionsContainer?.addEventListener("change", (e) => {
    if (!isAdminAuthenticated || !isLiveEditorActive) return;

    const spImg = e.target.closest("[data-spacer-img]");
    if (spImg && spImg.files?.length) {
        const sec = state.layout.sections.find((s) => s.id === spImg.dataset.spacerImg);
        if (sec) {
            compressImageFile(spImg.files[0]).then((src) => {
                sec.contentType = "image";
                sec.src = src;
                markCanvasDirty();
                applyLayoutToStorefront();
            });
        }
        return;
    }

    const sp = e.target.closest("[data-sec-spacing]");
    if (sp) {
        const sec = state.layout.sections.find((s) => s.id === sp.dataset.secSpacing);
        if (sec) { sec.spacing = sp.value; markCanvasDirty(); applyLayoutToStorefront(); }
        return;
    }

    const sz = e.target.closest("[data-sec-size]");
    if (sz) {
        const blk = state.customBlocks.find((b) => b.id === sz.dataset.secSize);
        if (blk) {
            blk.size = sz.value;
            blk.customW = null;
            markCanvasDirty();
            applyLayoutToStorefront();
        }
        return;
    }

    const sh = e.target.closest("[data-sec-shape]");
    if (sh) {
        const blk = state.customBlocks.find((b) => b.id === sh.dataset.secShape);
        if (blk) { blk.shape = sh.value; markCanvasDirty(); applyLayoutToStorefront(); }
    }
});

// Botón manual "Guardar lienzo" en la barra del editor en vivo
document.getElementById("save-canvas-btn")?.addEventListener("click", async () => {
    const btn = document.getElementById("save-canvas-btn");
    if (btn) {
        btn.disabled = true;
        btn.textContent = "Guardando...";
    }
    const ok = await syncAllToSupabase();
    if (btn) btn.disabled = false;
    if (ok) alert("Lienzo guardado en Supabase.");
});

document.addEventListener("click", (e) => {
    const link = e.target.closest("a[href]");
    if (!link) return;
    const href = link.getAttribute("href") || "";
    if (href.startsWith("http") || href.startsWith("#") || link.target === "_blank") return;
    if (href.includes("nosotros.html")) {
        showLoading("Cargando Nosotros...");
    } else if (href.includes("index.html")) {
        showLoading("Cargando Inicio...");
    }
});

document.getElementById("menu-toggle-btn")?.addEventListener("click", () => {
    const nav = document.getElementById("drawer-nav");
    const backdrop = document.getElementById("nav-backdrop");
    const isHidden = nav?.classList.toggle("hidden");
    backdrop?.classList.toggle("hidden", isHidden);
    document.getElementById("menu-toggle-btn")?.setAttribute("aria-expanded", String(!isHidden));
});
document.getElementById("close-nav-btn")?.addEventListener("click", () => {
    document.getElementById("drawer-nav")?.classList.add("hidden");
    document.getElementById("nav-backdrop")?.classList.add("hidden");
});
document.getElementById("nav-backdrop")?.addEventListener("click", () => {
    document.getElementById("drawer-nav")?.classList.add("hidden");
    document.getElementById("nav-backdrop")?.classList.add("hidden");
});
document.getElementById("drawer-nav")?.addEventListener("click", (e) => {
    if (!e.target.closest("[data-nav-target]")) return;
    document.getElementById("drawer-nav")?.classList.add("hidden");
    document.getElementById("nav-backdrop")?.classList.add("hidden");
});

const bannerCarouselEl = document.getElementById("banner-carousel-display");
bannerCarouselEl?.addEventListener("click", (e) => {
    if (e.target.closest("#banner-prev-btn")) return setActiveBannerSlide(activeBannerIndex - 1);
    if (e.target.closest("#banner-next-btn")) return setActiveBannerSlide(activeBannerIndex + 1);
    const dot = e.target.closest("[data-banner-dot]");
    if (dot) setActiveBannerSlide(Number(dot.dataset.bannerDot));
});
attachSwipeListener(
    bannerCarouselEl,
    () => setActiveBannerSlide(activeBannerIndex - 1),
    () => setActiveBannerSlide(activeBannerIndex + 1)
);

document.getElementById("header-cart-btn")?.addEventListener("click", (e) => {
    if (e.currentTarget.tagName === "A") return;
    setupDeliveryScheduleConstraints();
    document.getElementById("cart-backdrop")?.classList.remove("hidden");
    document.getElementById("cart-drawer")?.classList.remove("hidden");
});
document.getElementById("close-cart-btn")?.addEventListener("click", () => {
    document.getElementById("cart-backdrop")?.classList.add("hidden");
    document.getElementById("cart-drawer")?.classList.add("hidden");
});
document.getElementById("cart-backdrop")?.addEventListener("click", () => {
    document.getElementById("cart-backdrop")?.classList.add("hidden");
    document.getElementById("cart-drawer")?.classList.add("hidden");
});

document.getElementById("category-bar")?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-cat-filter]");
    if (!btn) return;
    activeCategory = btn.dataset.catFilter;
    renderCategories();
    renderCatalog();
});

document.getElementById("product-list")?.addEventListener("click", (e) => {
    const customBtn = e.target.closest("[data-customize-id]");
    if (customBtn) {
        openCakeBuilder(customBtn.dataset.customizeId);
        return;
    }
    const add = e.target.closest("[data-add-id]");
    if (add) {
        addStandardToCart(add.dataset.addId);
        return;
    }
    const prev = e.target.closest("[data-prev-id]");
    if (prev) return updateCarouselSlide(prev.dataset.prevId, (carouselIndices[prev.dataset.prevId] || 0) - 1);
    const next = e.target.closest("[data-next-id]");
    if (next) return updateCarouselSlide(next.dataset.nextId, (carouselIndices[next.dataset.nextId] || 0) + 1);
    const dot = e.target.closest("[data-dot-id]");
    if (dot) return updateCarouselSlide(dot.dataset.dotId, Number(dot.dataset.dotIndex));
});

document.getElementById("close-cake-modal-btn")?.addEventListener("click", closeCakeBuilder);
document.getElementById("cake-modal-backdrop")?.addEventListener("click", closeCakeBuilder);
document.getElementById("cake-tier-dec")?.addEventListener("click", () => {
    if (cakeBuilderTiers > 1) {
        cakeBuilderTiers -= 1;
        updateCakeBuilderTotal();
    }
});
document.getElementById("cake-tier-inc")?.addEventListener("click", () => {
    const maxTiers = Number(state.cakeOptions?.maxTiers) || 4;
    if (cakeBuilderTiers < maxTiers) {
        cakeBuilderTiers += 1;
        updateCakeBuilderTotal();
    }
});
document.getElementById("cake-fillings-list")?.addEventListener("change", (e) => {
    const inp = e.target.closest("[data-cake-filling]");
    if (!inp) return;
    if (inp.checked) cakeBuilderFillings.add(inp.dataset.cakeFilling);
    else cakeBuilderFillings.delete(inp.dataset.cakeFilling);
    updateCakeBuilderTotal();
});
document.getElementById("cake-toppers-list")?.addEventListener("change", (e) => {
    const inp = e.target.closest("[data-cake-topper]");
    if (!inp) return;
    if (inp.checked) cakeBuilderToppers.add(inp.dataset.cakeTopper);
    else cakeBuilderToppers.delete(inp.dataset.cakeTopper);
    updateCakeBuilderTotal();
});
document.getElementById("cake-add-to-cart-btn")?.addEventListener("click", () => {
    const prod = state.products.find((p) => String(p.id) === String(activeCakeProductId));
    if (!prod) return;
    const opts = state.cakeOptions || DEFAULT_CAKE_OPTIONS;
    const unitPrice = updateCakeBuilderTotal();

    const parts = [];
    if (prod.cakeConfig?.allowTiers !== false) {
        parts.push(`${cakeBuilderTiers} ${cakeBuilderTiers === 1 ? "piso" : "pisos"}`);
    }
    const selFillings = (opts.fillings || []).filter((f) => cakeBuilderFillings.has(f.id)).map((f) => f.name);
    if (selFillings.length) parts.push(`Rellenos: ${selFillings.join(", ")}`);
    const selToppers = (opts.toppers || []).filter((t) => cakeBuilderToppers.has(t.id)).map((t) => t.name);
    if (selToppers.length) parts.push(`Toppers: ${selToppers.join(", ")}`);

    const summary = parts.join(" · ");
    const key = `custom-${prod.id}-${Date.now()}`;
    state.cart.push({
        key,
        productId: prod.id,
        qty: 1,
        custom: {
            name: `${prod.name} (Personalizada)`,
            summary,
            unitPrice
        }
    });
    saveCartToStorage();
    renderCart();
    closeCakeBuilder();
    setupDeliveryScheduleConstraints({ notifyIfAdjusted: true });
    document.getElementById("cart-backdrop")?.classList.remove("hidden");
    document.getElementById("cart-drawer")?.classList.remove("hidden");
});

document.getElementById("cart-items")?.addEventListener("click", (e) => {
    const inc = e.target.closest("[data-inc-key]");
    const dec = e.target.closest("[data-dec-key]");
    const rem = e.target.closest("[data-remove-key]");
    const key = inc?.dataset.incKey || dec?.dataset.decKey || rem?.dataset.removeKey;
    if (!key) return;
    const idx = state.cart.findIndex((i) => i.key === key);
    if (idx === -1) return;
    if (inc) state.cart[idx].qty += 1;
    if (dec) {
        state.cart[idx].qty -= 1;
        if (state.cart[idx].qty <= 0) state.cart.splice(idx, 1);
    }
    if (rem) state.cart.splice(idx, 1);
    saveCartToStorage();
    renderCart();
});

document.getElementById("clear-cart-btn")?.addEventListener("click", () => {
    state.cart = [];
    saveCartToStorage();
    renderCart();
});

document.getElementById("send-whatsapp-btn")?.addEventListener("click", () => {
    const entries = state.cart.filter((i) => i && i.qty > 0);
    if (!entries.length) { alert("Agregá al menos un producto."); return; }
    const dateInput = document.getElementById("delivery-date");
    const timeInput = document.getElementById("delivery-time");
    const date = dateInput.value;
    const time = timeInput.value;
    const leadDays = getRequiredLeadDays();
    const minDate = getLocalIsoDateWithOffset(leadDays);

    dateInput.min = minDate;
    timeInput.min = BUSINESS_HOURS_MIN;
    timeInput.max = BUSINESS_HOURS_MAX;

    if (!date || !time) { alert("Indicá fecha y hora."); return; }
    if (date < minDate) {
        alert(
            leadDays > 0
                ? `Las tortas requieren al menos ${leadDays} días de anticipación. Elegí una fecha desde el ${formatIsoDateForAlert(minDate)}.`
                : "No podés elegir una fecha anterior a hoy."
        );
        dateInput.value = minDate;
        return;
    }
    if (!isWithinBusinessHours(time)) {
        alert(`Solo podés pedir dentro del horario laboral (${BUSINESS_HOURS_MIN} a ${BUSINESS_HOURS_MAX} hs).`);
        return;
    }
    const phone = (state.config.whatsapp || DEFAULT_WHATSAPP).replace(/\D/g, "");
    let total = 0;
    const lines = [`Hola! Quiero confirmar un pedido en *${state.config.brandName}*:`, ""];
    entries.forEach((item) => {
        const p = state.products.find((x) => String(x.id) === String(item.productId));
        if (!p && !item.custom) return;
        const unit = item.custom ? Number(item.custom.unitPrice) : Number(p.price);
        const name = item.custom ? item.custom.name : p.name;
        total += unit * item.qty;
        lines.push(`- ${item.qty}x ${name} (${formatPrice(unit * item.qty)})`);
        if (item.custom?.summary) lines.push(`  (${item.custom.summary})`);
    });
    lines.push("", `*Total: ${formatPrice(total)}*`, `Fecha: ${date}`, `Hora: ${time}`);
    const name = document.getElementById("customer-name").value.trim();
    const note = document.getElementById("customer-note").value.trim();
    if (name) lines.push(`Nombre: ${name}`);
    if (note) lines.push(`Aclaraciones: ${note}`);
    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(lines.join("\n"))}`, "_blank", "noopener,noreferrer");
});

document.getElementById("floating-whatsapp-btn")?.addEventListener("click", () => {
    const phone = (state.config.whatsapp || DEFAULT_WHATSAPP).replace(/\D/g, "");
    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(`Hola *${state.config.brandName}*! Quisiera hacer una consulta.`)}`, "_blank", "noopener,noreferrer");
});

document.getElementById("exit-admin-btn")?.addEventListener("click", () => {
    document.getElementById("admin-panel")?.classList.add("hidden");
    document.getElementById("storefront-view")?.classList.remove("hidden");
});
document.getElementById("admin-to-live-editor-btn")?.addEventListener("click", () => setLiveEditorMode(true));
document.getElementById("story-open-admin-btn")?.addEventListener("click", () => requireAdminAuth(showAdminView));
document.getElementById("live-open-admin-btn")?.addEventListener("click", () => requireAdminAuth(showAdminView));
document.getElementById("live-exit-editor-btn")?.addEventListener("click", () => {
    if (hasUnsavedCanvasChanges) {
        const go = confirm("Tenés cambios sin guardar en el lienzo. ¿Salir igual?");
        if (!go) return;
    }
    setLiveEditorMode(false);
});
document.getElementById("live-catalog-cols")?.addEventListener("change", (e) => { state.layout.catalogCols = e.target.value; markCanvasDirty(); applyLayoutToStorefront(); });
document.getElementById("live-reset-layout-btn")?.addEventListener("click", () => { state.layout = normalizeLayout(DEFAULT_LAYOUT); markCanvasDirty(); applyLayoutToStorefront(); });

document.getElementById("live-add-text-btn")?.addEventListener("click", addCustomTextBlock);
document.getElementById("live-upload-img-input")?.addEventListener("change", (e) => {
    if (e.target.files?.length) addCustomImageBlocks(e.target.files);
    e.target.value = "";
});

document.getElementById("admin-section-nav")?.addEventListener("change", (e) => {
    const target = document.getElementById(e.target.value);
    if (!target) return;
    if (target.tagName === "DETAILS") target.open = true;
    target.scrollIntoView({ behavior: "smooth", block: "start" });
});

document.getElementById("prod-customizable")?.addEventListener("change", (e) => {
    document.getElementById("prod-cake-toggles")?.classList.toggle("hidden", !e.target.checked);
});

document.getElementById("save-cake-tiers-btn")?.addEventListener("click", async () => {
    state.cakeOptions.maxTiers = Math.max(1, Number(document.getElementById("cake-cfg-max-tiers").value) || 4);
    state.cakeOptions.extraTierPrice = Math.max(0, Number(document.getElementById("cake-cfg-tier-price").value) || 0);
    await syncAllToSupabase();
    alert("Configuración de pisos guardada.");
});
document.getElementById("add-filling-btn")?.addEventListener("click", async () => {
    const name = document.getElementById("new-filling-name").value.trim();
    const price = Math.max(0, Number(document.getElementById("new-filling-price").value) || 0);
    if (!name) return;
    state.cakeOptions.fillings.push({ id: `fill-${Date.now()}`, name, price });
    document.getElementById("new-filling-name").value = "";
    document.getElementById("new-filling-price").value = "";
    await syncAllToSupabase();
    renderAdminCakeOptions();
});
document.getElementById("admin-fillings-list")?.addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-del-filling]");
    if (!btn) return;
    state.cakeOptions.fillings.splice(Number(btn.dataset.delFilling), 1);
    await syncAllToSupabase();
    renderAdminCakeOptions();
});
document.getElementById("add-topper-btn")?.addEventListener("click", async () => {
    const name = document.getElementById("new-topper-name").value.trim();
    const price = Math.max(0, Number(document.getElementById("new-topper-price").value) || 0);
    if (!name) return;
    state.cakeOptions.toppers.push({ id: `top-${Date.now()}`, name, price });
    document.getElementById("new-topper-name").value = "";
    document.getElementById("new-topper-price").value = "";
    await syncAllToSupabase();
    renderAdminCakeOptions();
});
document.getElementById("admin-toppers-list")?.addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-del-topper]");
    if (!btn) return;
    state.cakeOptions.toppers.splice(Number(btn.dataset.delTopper), 1);
    await syncAllToSupabase();
    renderAdminCakeOptions();
});

document.getElementById("save-config-btn")?.addEventListener("click", async () => {
    state.config.brandName = document.getElementById("cfg-brand").value.trim() || state.config.brandName;
    state.config.ribbonText = document.getElementById("cfg-ribbon").value.trim();
    state.config.whatsapp = document.getElementById("cfg-whatsapp").value.trim() || state.config.whatsapp;
    state.config.instagram = document.getElementById("cfg-instagram").value.trim() || state.config.instagram;
    const f = document.getElementById("cfg-logo-file");
    const u = document.getElementById("cfg-logo-url").value.trim();
    if (f.files?.length) state.config.logo = await compressImageFile(f.files[0], 600, 0.85);
    else if (u) state.config.logo = u;
    const ok = await syncAllToSupabase();
    renderHeaderAndAdminInputs();
    renderAboutTeaser();
    if (ok) alert("Configuración guardada en Supabase.");
});

document.getElementById("reset-logo-btn")?.addEventListener("click", async () => {
    state.config.logo = DEFAULT_LOGO;
    await syncAllToSupabase();
    renderHeaderAndAdminInputs();
});

document.getElementById("cancel-banner-edit-btn")?.addEventListener("click", resetBannerForm);

document.getElementById("save-banner-btn")?.addEventListener("click", async () => {
    const title = document.getElementById("banner-title").value.trim();
    const text = document.getElementById("banner-text").value.trim();
    const f = document.getElementById("banner-image-file");
    const u = document.getElementById("banner-image-url").value.trim();
    let image = editingBannerImage || "";
    if (f.files?.length) image = await compressImageFile(f.files[0], 1200, 0.78);
    else if (u) image = u;
    if (!title && !text && !image) {
        alert("Completá al menos un título, texto o imagen.");
        return;
    }
    if (editingBannerId !== null) {
        const idx = state.banners.findIndex((b) => String(b.id) === String(editingBannerId));
        if (idx !== -1) state.banners[idx] = { ...state.banners[idx], title, text, image };
    } else {
        state.banners.push({ id: Date.now(), title, text, image });
    }
    await syncAllToSupabase();
    renderBannerCarousel();
    renderAdminBanners();
    resetBannerForm();
});

document.getElementById("admin-banners")?.addEventListener("click", async (e) => {
    const up = e.target.closest("[data-banner-up]");
    if (up) { const i = Number(up.dataset.bannerUp); [state.banners[i - 1], state.banners[i]] = [state.banners[i], state.banners[i - 1]]; await syncAllToSupabase(); renderBannerCarousel(); renderAdminBanners(); return; }
    const down = e.target.closest("[data-banner-down]");
    if (down) { const i = Number(down.dataset.bannerDown); [state.banners[i + 1], state.banners[i]] = [state.banners[i], state.banners[i + 1]]; await syncAllToSupabase(); renderBannerCarousel(); renderAdminBanners(); return; }
    const edit = e.target.closest("[data-banner-edit]");
    if (edit) {
        const b = state.banners.find((x) => String(x.id) === String(edit.dataset.bannerEdit));
        if (!b) return;
        editingBannerId = b.id;
        editingBannerImage = b.image || "";
        document.getElementById("banner-form-title").textContent = `Editando banner: ${b.title || "Sin título"}`;
        document.getElementById("save-banner-btn").textContent = "Actualizar banner";
        document.getElementById("cancel-banner-edit-btn")?.classList.remove("hidden");
        document.getElementById("banner-title").value = b.title || "";
        document.getElementById("banner-text").value = b.text || "";
        document.getElementById("banner-image-url").value = b.image?.startsWith("data:") ? "" : (b.image || "");
    }
    const del = e.target.closest("[data-banner-del]");
    if (del) { state.banners = state.banners.filter((b) => String(b.id) !== String(del.dataset.bannerDel)); await syncAllToSupabase(); renderBannerCarousel(); renderAdminBanners(); }
});

document.getElementById("add-category-btn")?.addEventListener("click", async () => {
    const inp = document.getElementById("new-category-name");
    const name = inp.value.trim();
    if (!name || state.categories.some((c) => c.toLowerCase() === name.toLowerCase())) return;
    state.categories.push(name);
    inp.value = "";
    await syncAllToSupabase();
    renderCategories();
});

document.getElementById("admin-categories")?.addEventListener("click", async (e) => {
    const up = e.target.closest("[data-cat-up]");
    if (up) { const i = Number(up.dataset.catUp); [state.categories[i - 1], state.categories[i]] = [state.categories[i], state.categories[i - 1]]; await syncAllToSupabase(); renderCategories(); renderCatalog(); return; }
    const down = e.target.closest("[data-cat-down]");
    if (down) { const i = Number(down.dataset.catDown); [state.categories[i + 1], state.categories[i]] = [state.categories[i], state.categories[i + 1]]; await syncAllToSupabase(); renderCategories(); renderCatalog(); return; }
    const del = e.target.closest("[data-cat-del]");
    if (del && state.categories.length > 1) {
        const removed = state.categories.splice(Number(del.dataset.catDel), 1)[0];
        state.products.forEach((p) => {
            p.categories = getProductCategories(p).filter((c) => c !== removed);
            if (!p.categories.length) p.categories = [state.categories[0]];
            p.category = p.categories[0];
        });
        await syncAllToSupabase();
        renderCategories();
        renderCatalog();
        renderAdminProducts();
    }
});

document.getElementById("edit-images-grid")?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-remove-img-idx]");
    if (!btn) return;
    editingImagesBuffer.splice(Number(btn.dataset.removeImgIdx), 1);
    renderEditImagesPreview();
});

document.getElementById("cancel-edit-btn")?.addEventListener("click", resetProductForm);

document.getElementById("add-product-btn")?.addEventListener("click", async () => {
    const selectedCats = Array.from(document.querySelectorAll("#prod-categories-checkboxes input:checked")).map((i) => i.value);
    const categories = selectedCats.length ? selectedCats : [state.categories[0]];
    const category = categories[0];
    const name = document.getElementById("prod-name").value.trim();
    const price = Number(document.getElementById("prod-price").value);
    const desc = document.getElementById("prod-desc").value.trim();
    const isCustomizable = Boolean(document.getElementById("prod-customizable")?.checked);
    const cakeConfig = {
        allowTiers: Boolean(document.getElementById("prod-allow-tiers")?.checked),
        allowFillings: Boolean(document.getElementById("prod-allow-fillings")?.checked),
        allowToppers: Boolean(document.getElementById("prod-allow-toppers")?.checked)
    };

    if (!name || Number.isNaN(price) || price < 0) {
        alert("Completá nombre y precio.");
        return;
    }
    const files = document.getElementById("prod-files").files;
    const uploaded = files?.length ? await Promise.all(Array.from(files).map((f) => compressImageFile(f))) : [];
    const urls = String(document.getElementById("prod-urls").value || "")
        .split(/[\n,]+/)
        .map((s) => s.trim())
        .filter(Boolean);
    const images = [...(editingProductId !== null ? editingImagesBuffer : []), ...uploaded, ...urls];

    if (editingProductId !== null) {
        const i = state.products.findIndex((p) => String(p.id) === String(editingProductId));
        if (i !== -1) state.products[i] = { ...state.products[i], category, categories, name, price, desc, images, isCustomizable, cakeConfig };
        carouselIndices[editingProductId] = 0;
    } else {
        const id = Date.now();
        state.products.push({ id, category, categories, name, price, desc, images, isCustomizable, cakeConfig });
        carouselIndices[id] = 0;
    }
    await syncAllToSupabase();
    renderCatalog();
    renderCart();
    renderAdminProducts();
    resetProductForm();
});

document.getElementById("admin-products")?.addEventListener("click", async (e) => {
    const edit = e.target.closest("[data-edit-id]");
    if (edit) {
        const p = state.products.find((x) => String(x.id) === String(edit.dataset.editId));
        if (!p) return;
        editingProductId = p.id;
        editingImagesBuffer = [...(p.images || [])];
        document.getElementById("form-title").textContent = `Editando: ${p.name}`;
        document.getElementById("add-product-btn").textContent = "Actualizar producto";
        document.getElementById("cancel-edit-btn")?.classList.remove("hidden");

        const pCats = getProductCategories(p);
        document.querySelectorAll("#prod-categories-checkboxes input").forEach((inp) => {
            inp.checked = pCats.includes(inp.value);
        });

        document.getElementById("prod-name").value = p.name;
        document.getElementById("prod-price").value = p.price;
        document.getElementById("prod-desc").value = p.desc || "";

        const custEl = document.getElementById("prod-customizable");
        if (custEl) custEl.checked = Boolean(p.isCustomizable);
        document.getElementById("prod-cake-toggles")?.classList.toggle("hidden", !p.isCustomizable);
        document.getElementById("prod-allow-tiers").checked = p.cakeConfig?.allowTiers !== false;
        document.getElementById("prod-allow-fillings").checked = p.cakeConfig?.allowFillings !== false;
        document.getElementById("prod-allow-toppers").checked = p.cakeConfig?.allowToppers !== false;

        renderEditImagesPreview();
        return;
    }
    const del = e.target.closest("[data-del-id]");
    if (del) {
        const id = String(del.dataset.delId);
        state.products = state.products.filter((p) => String(p.id) !== id);
        state.cart = state.cart.filter((i) => String(i.productId) !== id);
        saveCartToStorage();
        await syncAllToSupabase();
        renderCatalog();
        renderCart();
        renderAdminProducts();
    }
});

document.getElementById("canvas-page-select")?.addEventListener("change", (e) => {
    activeCanvasPage = e.target.value;
    selectedStoryItemId = null;
    renderStoryInspector();
});
document.getElementById("admin-add-story-text")?.addEventListener("click", () => addCanvasText(document.getElementById("canvas-page-select").value));
document.getElementById("admin-story-img-file")?.addEventListener("change", (e) => { if (e.target.files?.length) addCanvasImages(e.target.files, document.getElementById("canvas-page-select").value); });
document.getElementById("story-item-select")?.addEventListener("change", (e) => { selectedStoryItemId = e.target.value; renderStoryInspector(); renderPageCanvases(); });
document.getElementById("story-apply-item-btn")?.addEventListener("click", async () => {
    const pageKey = document.getElementById("canvas-page-select").value;
    const item = getCanvasItems(pageKey).find((i) => i.id === selectedStoryItemId);
    if (!item) return;
    item.x = Number(document.getElementById("story-pos-x").value) || 0;
    item.y = Number(document.getElementById("story-pos-y").value) || 0;
    item.w = Math.max(80, Number(document.getElementById("story-width").value) || 240);
    item.h = Math.max(60, Number(document.getElementById("story-height").value) || 160);
    if (item.type === "text") item.text = document.getElementById("story-item-text").value;
    await syncAllToSupabase();
    renderPageCanvases();
});
document.getElementById("story-bring-front-btn")?.addEventListener("click", async () => {
    const pageKey = document.getElementById("canvas-page-select").value;
    const items = getCanvasItems(pageKey);
    const item = items.find((i) => i.id === selectedStoryItemId);
    if (!item) return;
    item.z = Math.max(10, ...items.map((n) => Number(n.z) || 10)) + 1;
    await syncAllToSupabase();
    renderPageCanvases();
});
document.getElementById("story-delete-item-btn")?.addEventListener("click", async () => {
    const pageKey = document.getElementById("canvas-page-select").value;
    state.pageCanvases[pageKey] = getCanvasItems(pageKey).filter((i) => i.id !== selectedStoryItemId);
    selectedStoryItemId = state.pageCanvases[pageKey][0]?.id || null;
    await syncAllToSupabase();
    renderPageCanvases();
    renderStoryInspector();
});

document.getElementById("story-add-text-btn")?.addEventListener("click", () => addCanvasText("nosotros"));
document.getElementById("story-upload-img-input")?.addEventListener("change", (e) => { if (e.target.files?.length) addCanvasImages(e.target.files, "nosotros"); });
document.getElementById("story-save-canvas-btn")?.addEventListener("click", async () => {
    const ok = await syncAllToSupabase();
    if (ok) alert("Lienzo guardado en Supabase.");
});

document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
        closeCakeBuilder();
        document.getElementById("cart-drawer")?.classList.add("hidden");
        document.getElementById("cart-backdrop")?.classList.add("hidden");
        document.getElementById("drawer-nav")?.classList.add("hidden");
        document.getElementById("nav-backdrop")?.classList.add("hidden");
    }
    if (e.altKey && e.key.toLowerCase() === "a") requireAdminAuth(showAdminView);
    if (e.altKey && e.key.toLowerCase() === "e") requireAdminAuth(() => setLiveEditorMode(!isLiveEditorActive));
});

document.getElementById("brand-logo")?.addEventListener("click", () => {
    logoTapCount += 1;
    clearTimeout(logoTapTimer);
    if (logoTapCount >= 5) {
        logoTapCount = 0;
        requireAdminAuth(() => setLiveEditorMode(true));
        return;
    }
    logoTapTimer = setTimeout(() => { logoTapCount = 0; }, 1500);
});

async function initApp() {
    showLoading(activeCanvasPage === "nosotros" ? "Cargando Nosotros..." : "Cargando Dulce Club...");
    ensureLiveBlankButton();
    initTreatRain();
    await loadStateFromSupabase();
    setupDeliveryScheduleConstraints();
    renderHeaderAndAdminInputs();
    renderAboutTeaser();
    renderBannerCarousel();
    renderCategories();
    renderCatalog();
    renderCart();
    renderAdminBanners();
    renderAdminProducts();
    renderAdminCakeOptions();
    applyLayoutToStorefront();
    renderStoryInspector();
    hideLoading(200);
}

initApp();
