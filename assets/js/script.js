// ======================================================
// 🔱 MAHADEV ASTROLOGER MA - FRONTEND & PWA UI LOGIC
// ======================================================

// 1. Form UI Sync (WhatsApp/Telegram/Email toggle)
window.syncContactMethod = function(type) {
    const input = document.getElementById('contact-detail');
    const warning = document.getElementById('email-warning');
    const lang = localStorage.getItem('preferredLang') || 'hi';
    const t = window.translations ? window.translations[lang] : null;
    if (!input) return;

    input.setCustomValidity('');
    if (type === 'WA') {
        input.type = 'tel';
        input.inputMode = 'tel';
        input.autocomplete = 'tel';
        input.placeholder = (t && t.ph_contact) ? t.ph_contact : (lang === 'hi' ? 'व्हाट्सएप नंबर' : 'WhatsApp Number');
        if (warning) warning.style.display = 'none';
    } else if (type === 'TG') {
        input.type = 'text';
        input.inputMode = 'text';
        input.autocomplete = 'off';
        input.placeholder = 'Telegram Username / Link';
        if (warning) warning.style.display = 'none';
    } else if (type === 'EM') {
        input.type = 'email';
        input.inputMode = 'email';
        input.autocomplete = 'email';
        input.placeholder = lang === 'hi' ? 'आपका ईमेल पता' : 'Your Email Address';
        if (warning) warning.style.display = 'block';
    }
};

// 2. Astrology Sections + service-wise required fields
window.applyFormLogic = function() {
    const svc = document.getElementById('service-select')?.value;
    const singleSec = document.getElementById('section-single');
    const matchingSec = document.getElementById('section-matching');
    const palmInst = document.getElementById('palm-instruction');
    const timePlaceGroup = document.getElementById('time-place-group');
    if (!svc) return;

    // UI visibility
    if (singleSec) singleSec.style.display = 'block';
    if (matchingSec) matchingSec.style.display = 'none';
    if (palmInst) palmInst.style.display = 'none';
    if (timePlaceGroup) timePlaceGroup.style.display = 'grid';

    if (svc === 'kundli_matching') {
        if (singleSec) singleSec.style.display = 'none';
        if (matchingSec) matchingSec.style.display = 'block';
    } else if (svc === 'palmistry' || svc === 'combo_analysis') {
        if (palmInst) palmInst.style.display = 'block';
        if (svc === 'palmistry' && timePlaceGroup) timePlaceGroup.style.display = 'none';
    } else if (svc === 'numerology' && timePlaceGroup) {
        timePlaceGroup.style.display = 'none';
    }

    // Let the form handler update required attributes for the selected service.
    if (typeof window.syncAppointmentRequirements === 'function') {
        window.syncAppointmentRequirements();
    }
};

// ======================================================
// 3. PWA Install Button Logic (Error Fixed)
// ======================================================
// 🚩 NOTE: deferredPrompt ek hi baar declare hona chahiye
let deferredPromptInstall = null;
const installContainer = document.getElementById('install-container');
const installBtn = document.getElementById('btn-install');

window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPromptInstall = e;
    if (installContainer) installContainer.style.display = 'block';
});

if (installBtn) {
    installBtn.addEventListener('click', async () => {
        if (!deferredPromptInstall) return;
        deferredPromptInstall.prompt();
        const { outcome } = await deferredPromptInstall.userChoice;
        deferredPromptInstall = null;
        if (installContainer) installContainer.style.display = 'none';
    });
}


// ======================================================
// 4. NOTIFICATION SUBSCRIPTION LOGIC
// Firebase FCM + Single Service Worker
// ======================================================

async function subscribeForPanchang() {

    // 1. Browser support check
    if (
        !('serviceWorker' in navigator) ||
        !('PushManager' in window) ||
        !('Notification' in window)
    ) {
        console.warn("🔱 Push notifications are not supported.");
        return false;
    }

    try {

        // 2. Google Login verification
        const user = firebase.auth().currentUser;

        if (!user || !user.uid || !user.email) {
            console.warn("🔱 Google Login required for notifications.");
            return false;
        }

        // 3. Firebase Messaging check
        const messaging = firebase.messaging();

        // 4. Use the existing root Service Worker
        const registration = await navigator.serviceWorker.ready;

        if (!registration || !registration.active) {
            throw new Error("Service Worker is not active.");
        }

        // 5. Ask permission only when this function is explicitly called
        let permission = Notification.permission;

        if (permission === 'default') {
            permission = await Notification.requestPermission();
        }

        if (permission !== 'granted') {
            console.warn("🔱 Notification permission not granted.");
            return false;
        }

        // 6. Generate FCM token using the same /sw.js
        const token = await messaging.getToken({
            vapidKey: 'BP4DF0BmcxCRMUu779YG5DlJdMQBwTC-w1JFOLTVyGwFp2RqY16uhIVkmuYm2V0RKI0BTKT-QTsjkialJZIWHBA',
            serviceWorkerRegistration: registration
        });

        if (!token) {
            throw new Error("FCM token generation failed.");
        }

        // 7. Save token through existing Firebase Handler
        if (typeof window.saveTokenToDatabase !== 'function') {
            throw new Error("Token database handler is unavailable.");
        }

        const saved = await window.saveTokenToDatabase(token);

        if (!saved) {
            throw new Error("FCM token could not be saved.");
        }

        console.log("🔱 FCM Subscription Successful.");
        return true;

    } catch (error) {

        console.error("🔱 Push Subscription Error:", error);
        return false;

    }
}

// Make function available for the future notification button
window.subscribeForPanchang = subscribeForPanchang;

// ======================================================
// 5. Bot Window Toggle Logic
// ======================================================
window.toggleDivineBot = function() {
    const chatWindow = document.getElementById('divine-chat-window');
    if (chatWindow) {
        chatWindow.classList.toggle('hidden');
    }
};

// Enter dabane par message send karna
window.handleBotEnter = function(e) {
    if (e.key === 'Enter') {
        // Yeh 'sendBotMessage' function ab tumhare naye 'bot.js' se ayega
        if(typeof window.processBotQuery === 'function'){
            window.processBotQuery();
        } else if (typeof window.sendBotMessage === 'function') {
            window.sendBotMessage();
        }
    }
};

// Helper function: Message add karne ke liye
window.addChatMessage = function(text, className) {
    const chatBody = document.getElementById('chat-body') || document.getElementById('chatResponse');
    if(!chatBody) return;

    const msgDiv = document.createElement('div');
    msgDiv.className = className;

    // Agar AI message hai (bold text ke sath)
    if(text.includes('<b>')) {
        msgDiv.innerHTML = text;
    } else {
        msgDiv.innerText = text;
    }

    chatBody.appendChild(msgDiv);

    // Auto-scroll to bottom
    chatBody.scrollTop = chatBody.scrollHeight;
};

// 🚩 NOTE: Purana 'sendBotMessage' aur Hugging Face ka nakli logic yahan se hata diya gaya hai.
// Ab saara AI aur Navigation kaam tumhare naye PRO 'bot.js' se hoga.

// Handler dynamically loads this file; initialize immediately even if DOMContentLoaded has fired.
window.applyFormLogic();
const selectedContact = document.querySelector('input[name="contact-method"]:checked');
if (selectedContact && window.syncContactMethod) {
    const methodMap = { WhatsApp: 'WA', Telegram: 'TG', Email: 'EM' };
    window.syncContactMethod(methodMap[selectedContact.value] || 'WA');
}
