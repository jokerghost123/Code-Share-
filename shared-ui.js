
/* ==== Code-Share : aides de sécurité (anti-XSS) =========================
   Chargé avant tous les modules : window.CS est utilisable partout.
   - CS.esc(x)      échappe le texte avant de le mettre dans innerHTML
   - CS.photo(x)    renvoie la photo seulement si c'est une vraie image data:
   - CS.avatar(p,f) <img> sécurisé, sinon les initiales (échappées)
   - CS.link(x)     n'autorise que les liens internes au site
   - CS.num(x)      force un nombre (évite l'injection via un champ "votes")
======================================================================== */
(function () {
    var CS = window.CS = window.CS || {};
    CS.esc = function (s) {
        return String(s == null ? "" : s)
            .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
    };
    CS.photo = function (p, max) {
        max = max || 300000;
        if (typeof p !== "string" || p.length > max) return "";
        return /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/=]+$/.test(p) ? p : "";
    };
    CS.avatar = function (photo, fallback) {
        var p = CS.photo(photo);
        return p ? '<img src="' + p + '" alt="" />' : CS.esc(fallback);
    };
    CS.link = function (l) {
        try {
            var u = new URL(String(l || ""), location.origin);
            if (u.origin === location.origin) return u.pathname.replace(/^\//, "") + u.search + u.hash;
        } catch (e) {}
        return "";
    };
    CS.num = function (n) { n = Number(n); return isFinite(n) ? n : 0; };
    CS.pdf = function (p) {
        return (typeof p === "string" && p.length <= 900000 && /^data:application\/pdf;base64,[A-Za-z0-9+\/=]+$/.test(p)) ? p : "";
    };
    CS.audio = function (p) {
        return (typeof p === "string" && p.length <= 1400000 && /^data:audio\/(webm|ogg|mp4|mpeg|wav|x-m4a|aac)(;codecs=[A-Za-z0-9.=,-]+)?;base64,[A-Za-z0-9+\/=]+$/.test(p)) ? p : "";
    };
    CS.fname = function (s) {
        return String(s == null ? "" : s).replace(/[^\w.\- ]+/g, "").slice(0, 80) || "document.pdf";
    };
    CS.uid = function (u) { return /^[A-Za-z0-9_-]{1,128}$/.test(String(u)) ? String(u) : ""; };
})();

(function () {
    function ensureContainer() {
        let c = document.getElementById("toast-container");
        if (!c) {
            c = document.createElement("div");
            c.id = "toast-container";
            document.body.appendChild(c);
        }
        return c;
    }

    const ICONS = {
        info: "fa-solid fa-circle-info",
        success: "fa-solid fa-circle-check",
        error: "fa-solid fa-triangle-exclamation"
    };

    window.showToast = function (message, type = "info", duration = 3500) {
        const container = ensureContainer();
        const toast = document.createElement("div");
        toast.className = `app-toast ${type === "info" ? "" : type}`;
        toast.innerHTML = `
            <i class="app-toast-icon ${ICONS[type] || ICONS.info}"></i>
            <span class="app-toast-text"></span>
            <button class="app-toast-close" aria-label="Fermer"><i class="fa-solid fa-xmark"></i></button>
        `;
        toast.querySelector(".app-toast-text").textContent = message;
        container.appendChild(toast);

        requestAnimationFrame(() => toast.classList.add("show"));

        const remove = () => {
            toast.classList.remove("show");
            setTimeout(() => toast.remove(), 250);
        };
        toast.querySelector(".app-toast-close").onclick = remove;
        const timer = setTimeout(remove, duration);
        toast.addEventListener("mouseenter", () => clearTimeout(timer));
    };


    window.showActionSheet = function (title, actions) {
        return new Promise((resolve) => {
            const overlay = document.createElement("div");
            overlay.className = "app-modal-overlay";
            const btnsHtml = actions.map((a, i) => `
                <button class="app-sheet-btn ${a.danger ? "danger" : ""}" data-i="${i}">
                    <i class="${CS.esc(a.icon || "fa-solid fa-circle")}"></i>
                    <span>${CS.esc(a.label)}</span>
                </button>
            `).join("");
            overlay.innerHTML = `
                <div class="app-sheet-card">
                    ${title ? `<div class="app-sheet-title">${CS.esc(title)}</div>` : ""}
                    <div class="app-sheet-actions">${btnsHtml}</div>
                    <button class="app-sheet-btn cancel-sheet"><span>Annuler</span></button>
                </div>
            `;
            document.body.appendChild(overlay);
            requestAnimationFrame(() => overlay.classList.add("show"));

            const close = (result) => {
                overlay.classList.remove("show");
                setTimeout(() => overlay.remove(), 200);
                resolve(result);
            };
            overlay.querySelectorAll(".app-sheet-btn[data-i]").forEach((btn) => {
                btn.onclick = () => close(actions[parseInt(btn.dataset.i, 10)].key);
            });
            overlay.querySelector(".cancel-sheet").onclick = () => close(null);
            overlay.addEventListener("click", (e) => { if (e.target === overlay) close(null); });
        });
    };

    window.showConfirm = function (message, opts = {}) {
        const {
            title = "Confirmation",
            danger = false,
            confirmLabel = "Confirmer",
            cancelLabel = "Annuler"
        } = opts;

        return new Promise((resolve) => {
            const overlay = document.createElement("div");
            overlay.className = "app-modal-overlay";
            overlay.innerHTML = `
                <div class="app-modal-card ${danger ? "danger" : ""}">
                    <div class="app-modal-icon">
                        <i class="fa-solid ${danger ? "fa-trash-can" : "fa-circle-question"}"></i>
                    </div>
                    <h3 class="app-modal-title"></h3>
                    <p class="app-modal-message"></p>
                    <div class="app-modal-actions">
                        <button class="app-modal-btn cancel"></button>
                        <button class="app-modal-btn confirm"></button>
                    </div>
                </div>
            `;
            overlay.querySelector(".app-modal-title").textContent = title;
            overlay.querySelector(".app-modal-message").textContent = message;
            overlay.querySelector(".cancel").textContent = cancelLabel;
            overlay.querySelector(".confirm").textContent = confirmLabel;
            document.body.appendChild(overlay);
            requestAnimationFrame(() => overlay.classList.add("show"));

            const close = (result) => {
                overlay.classList.remove("show");
                setTimeout(() => overlay.remove(), 200);
                resolve(result);
            };
            overlay.querySelector(".cancel").onclick = () => close(false);
            overlay.querySelector(".confirm").onclick = () => close(true);
            overlay.addEventListener("click", (e) => { if (e.target === overlay) close(false); });
        });
    };
})();
