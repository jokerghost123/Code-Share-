// netlify/functions/send-notification.js
// Envoie une notification push OneSignal — version sécurisée.
//
// AVANT : n'importe qui (même sans compte) pouvait appeler cette fonction et envoyer
//         de faux messages push à n'importe quel utilisateur.
// MAINTENANT : il faut être connecté (jeton Firebase vérifié), les textes sont limités,
//         le lien doit rester sur ton site, et le nombre d'envois par minute est plafonné.
//
// Variables à définir dans Netlify > Site configuration > Environment variables :
//   ONESIGNAL_API_KEY   (la "REST API Key" de OneSignal — NE JAMAIS la mettre dans le code)
//   ONESIGNAL_APP_ID    (facultatif : sinon l'identifiant ci-dessous est utilisé)

const ONESIGNAL_APP_ID = process.env.ONESIGNAL_APP_ID || "598bd958-5b76-41b9-8d72-a84ffe1cf92b";
const ONESIGNAL_API_KEY = process.env.ONESIGNAL_API_KEY || process.env.ONESIGNAL_REST_API_KEY;
// Clé "Web API Key" Firebase : publique par nature (déjà visible dans ton site)
const FIREBASE_API_KEY = process.env.FIREBASE_API_KEY || "AIzaSyBXDDwYx0FPnJBc6vkgLPzeIJk6hiEVMEw";

const MAX_PER_MINUTE = 20;
const hits = new Map(); // limitation simple (par instance de la fonction)

function reply(status, obj) {
    return {
        statusCode: status,
        headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
        body: JSON.stringify(obj)
    };
}

function rateLimited(uid) {
    const now = Date.now();
    const list = (hits.get(uid) || []).filter(t => now - t < 60000);
    if (list.length >= MAX_PER_MINUTE) { hits.set(uid, list); return true; }
    list.push(now);
    hits.set(uid, list);
    if (hits.size > 5000) hits.clear();
    return false;
}

// Vérifie le jeton Firebase auprès de Google et renvoie l'uid réel de l'appelant
async function verifyFirebaseToken(idToken) {
    const res = await fetch(
        "https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=" + FIREBASE_API_KEY,
        {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ idToken })
        }
    );
    if (!res.ok) return null;
    const data = await res.json();
    const user = data.users && data.users[0];
    return user && user.localId ? user.localId : null;
}

exports.handler = async (event) => {
    if (event.httpMethod !== "POST") return reply(405, { error: "Méthode non autorisée" });
    if (!ONESIGNAL_API_KEY) return reply(500, { error: "Configuration serveur incomplète" });
    if ((event.body || "").length > 4000) return reply(413, { error: "Requête trop grande" });

    // 1) L'appelant doit être un utilisateur connecté
    const auth = event.headers.authorization || event.headers.Authorization || "";
    const m = auth.match(/^Bearer (.+)$/);
    if (!m) return reply(401, { error: "Connexion requise" });

    let senderUid;
    try { senderUid = await verifyFirebaseToken(m[1]); } catch (e) { senderUid = null; }
    if (!senderUid) return reply(401, { error: "Jeton invalide" });

    if (rateLimited(senderUid)) return reply(429, { error: "Trop de notifications, réessaie dans une minute" });

    // 2) Validation des données
    let body;
    try { body = JSON.parse(event.body || "{}"); } catch (e) { return reply(400, { error: "JSON invalide" }); }

    const receiverId = String(body.receiverId || "");
    const title = String(body.title || "Code-Share").slice(0, 60);
    const text = String(body.body || "").slice(0, 140);
    let link = String(body.link || "/");

    if (!/^[A-Za-z0-9_-]{1,128}$/.test(receiverId)) return reply(400, { error: "Destinataire invalide" });
    if (receiverId === senderUid) return reply(200, { skipped: true });
    if (!text) return reply(400, { error: "Message vide" });

    // Le lien doit rester sur ton site (pas de javascript:, pas de site externe)
    const site = process.env.URL || "https://" + (event.headers.host || "");
    try {
        const u = new URL(link, site);
        if (u.origin !== new URL(site).origin) link = "/";
        else link = u.href;
    } catch (e) { link = site; }

    // 3) Envoi via OneSignal
    try {
        const res = await fetch("https://api.onesignal.com/notifications", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Authorization": "Key " + ONESIGNAL_API_KEY
            },
            body: JSON.stringify({
                app_id: ONESIGNAL_APP_ID,
                target_channel: "push",
                include_aliases: { external_id: [receiverId] },
                headings: { en: title, fr: title },
                contents: { en: text, fr: text },
                url: link
            })
        });
        const data = await res.json().catch(() => ({}));
        return reply(res.ok ? 200 : 502, res.ok ? { ok: true } : { error: "Envoi refusé", detail: data.errors || null });
    } catch (e) {
        return reply(502, { error: "Service de notification indisponible" });
    }
};
