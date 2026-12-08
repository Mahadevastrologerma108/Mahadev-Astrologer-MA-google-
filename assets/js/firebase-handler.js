/* 🔱 MAHADEV HANDLER - MASTER VERSION (SECURE, MODULAR & ADMIN READY) */

/* ==========================================
   1. AUTO-LOADER SYSTEM
   ========================================== */
(function() {
    const scriptPath = '/assets/js/script.js'; 
    if (!document.querySelector(`script[src="${scriptPath}"]`)) {
        const script = document.createElement('script');
        script.src = scriptPath;
        script.defer = true;
        document.head.appendChild(script);
        console.log("🔱 Mahadev Auto-Loader: script.js linked successfully.");
    }
})();
/* ==========================================
   2. CORE FIREBASE IMPORT & SECURITY KEYS
   ========================================== */
import { 
    db, auth, provider, remoteConfig, fetchAndActivate, getString 
} from './firebase-config.js'; 

// 🚩 Yahan maine 'updateDoc' jod diya hai jo reply save karne ke kaam aayega
import { 
    collection, addDoc, doc, setDoc, updateDoc, serverTimestamp, getDocs, query, orderBy, limit, where 
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";

import { 
    signInWithPopup, onAuthStateChanged, signOut 
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";

import {
    getMessaging, getToken, isSupported
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-messaging.js";

// Cache variables for keys
let cachedKeys = { hf: null, tg: null, cid: null };

/**
 * 🔐 SECURE KEY FETCH ENGINE
 */
async function getSecureKeys() {
    if (cachedKeys.hf && cachedKeys.tg) return cachedKeys;
    try {
        await fetchAndActivate(remoteConfig);
        cachedKeys.hf = getString(remoteConfig, 'HF_API_KEY');
        cachedKeys.tg = getString(remoteConfig, 'TG_BOT_TOKEN');
        cachedKeys.cid = getString(remoteConfig, 'TG_CHAT_ID');
        return cachedKeys;
    } catch (err) {
        console.error("🔱 Security Error: Key fetch failed", err);
        return null;
    }
}

console.log("🔱 Mahadev Handler: Fully Modular & Active.");
/* ==========================================
   3. NOTIFICATION TOKEN SYNC
   ========================================== */

window.saveTokenToDatabase = async (token) => {
    try {
        const user = auth.currentUser;

        // Login mandatory
        if (!user || !user.uid || !user.email) {
            console.warn("🔱 Login required for notification subscription.");
            return false;
        }

        if (!token) {
            throw new Error("FCM token is missing.");
        }

        await setDoc(doc(db, "fcm_tokens", token), {
            token: token,
            uid: user.uid,
            email: user.email,
            platform: "web/pwa",
            status: "active",
            subscribedAt: serverTimestamp()
        });

        console.log("🔱 Authenticated FCM Token Synced.");
        return true;

    } catch (err) {
        console.error("🔱 Token Sync Error:", err);
        return false;
    }
};
/* ==========================================
   4. CENTRAL FCM SUBSCRIPTION ENGINE
   Runs on every page that loads this handler.
   Permission is requested only after a user click.
   ========================================== */

const MAHADEV_VAPID_KEY = 'BP4DF0BmcxCRMUu779YG5DlJdMQBwTC-w1JFOLTVyGwFp2RqY16uhIVkmuYm2V0RKI0BTKT-QTsjkialJZIWHBA';

let mahadevServiceWorkerPromise = null;

function getMahadevServiceWorkerRegistration() {
    if (!('serviceWorker' in navigator)) {
        return Promise.reject(new Error('Service Worker is not supported.'));
    }

    if (!mahadevServiceWorkerPromise) {
        mahadevServiceWorkerPromise = navigator.serviceWorker
            .register('/sw.js')
            .then(async (registration) => {
                await navigator.serviceWorker.ready;
                window.mahadevServiceWorkerRegistration = registration;
                console.log('🔱 Mahadev PWA + Messaging Service Worker Ready.');
                return registration;
            })
            .catch((error) => {
                mahadevServiceWorkerPromise = null;
                throw error;
            });
    }

    return mahadevServiceWorkerPromise;
}
// Register the same root-scope worker on every page using this common handler.
getMahadevServiceWorkerRegistration().catch((error) => {
    console.error('🔱 Service Worker Registration Error:', error);
});

async function subscribeForPanchang() {
    try {
        // Subscription is allowed only for an authenticated user.
        const user = auth.currentUser;
        if (!user || !user.uid || !user.email) {
            console.warn('🔱 Please log in before enabling notifications.');
            return false;
        }

        if (
            !('Notification' in window) ||
            !('serviceWorker' in navigator) ||
            !('PushManager' in window)
        ) {
            console.warn('🔱 Push notifications are not supported in this browser.');
            return false;
        }

        // Start the support check, then request permission immediately from
        // the button action so the browser's user-gesture requirement is kept.
        const messagingSupportPromise = isSupported();

        let permission = Notification.permission;
        if (permission === 'default') {
            permission = await Notification.requestPermission();
        }

        if (permission !== 'granted') {
            console.warn('🔱 Notification permission was not granted.');
            return false;
        }

        if (!(await messagingSupportPromise)) {
            console.warn('🔱 Firebase Messaging is not supported in this browser.');
            return false;
        }

        const registration = await getMahadevServiceWorkerRegistration();
        const messaging = getMessaging();

        const token = await getToken(messaging, {
            vapidKey: MAHADEV_VAPID_KEY,
            serviceWorkerRegistration: registration
        });

        if (!token) {
            throw new Error('FCM token generation failed.');
        }

        if (typeof window.saveTokenToDatabase !== 'function') {
            throw new Error('Token database handler is unavailable.');
        }

        const saved = await window.saveTokenToDatabase(token);
        if (!saved) {
            throw new Error('FCM token could not be saved to Firestore.');
        }

        console.log('🔱 FCM Subscription Successful.');
        return true;

    } catch (error) {
        console.error('🔱 FCM Subscription Error:', error);
        return false;
    }
}

// The future notification button will call this function.
window.subscribeForPanchang = subscribeForPanchang;
// 🔔 MAHADEV - Notification Button Handler

window.updateNotificationButtonUI = function () {
    if (!("Notification" in window)) return;

    let buttonText = "🔔 Subscribe";

    if (Notification.permission === "granted") {
        buttonText = "🔔 Subscribed";
    } else if (Notification.permission === "denied") {
        buttonText = "🔔 Permission Blocked";
    }

    document.querySelectorAll(
        "#notification-display-desktop button, #notification-display-mobile button"
    ).forEach(button => {
        button.textContent = buttonText;
    });
};

window.handleNotificationSubscribe = async function () {
    const buttons = document.querySelectorAll(
        "#notification-display-desktop button, #notification-display-mobile button"
    );

    buttons.forEach(button => {
        button.disabled = true;
        button.textContent = "Please wait...";
    });

    try {
        await window.subscribeForPanchang();
    } catch (error) {
        console.error("🔔 Notification Button Error:", error);
    } finally {
        buttons.forEach(button => {
            button.disabled = false;
        });

        window.updateNotificationButtonUI();
    }
};
/* ==========================================
   5. APPOINTMENT SYSTEM (VALIDATED + TELEGRAM ALERT)
   ========================================== */
const appointmentForm = document.getElementById('consultation-form');

// Required fields are switched according to the selected service.
window.syncAppointmentRequirements = function() {
    if (!appointmentForm) return;
    const service = document.getElementById('service-select')?.value;
    const fieldIds = [
        'single-dob', 'single-time', 'single-place',
        'm-name', 'm-dob', 'm-time', 'm-place',
        'f-name', 'f-dob', 'f-time', 'f-place'
    ];
    fieldIds.forEach(id => {
        const field = document.getElementById(id);
        if (field) {
            field.required = false;
            field.setCustomValidity('');
        }
    });

    const requiredByService = {
        kundli_making: ['single-dob', 'single-time', 'single-place'],
        combo_analysis: ['single-dob', 'single-time', 'single-place'],
        numerology: ['single-dob'],
        kundli_matching: ['m-name', 'm-dob', 'm-time', 'm-place', 'f-name', 'f-dob', 'f-time', 'f-place'],
        palmistry: []
    };

    (requiredByService[service] || []).forEach(id => {
        const field = document.getElementById(id);
        if (field) field.required = true;
    });
};

function getAppointmentContactMethod() {
    return document.querySelector('input[name="contact-method"]:checked')?.value || 'WhatsApp';
}

function validateAppointmentForm() {
    if (!appointmentForm) return false;
    window.syncAppointmentRequirements();

    const service = document.getElementById('service-select')?.value || '';
    const allowedServices = ['kundli_making', 'kundli_matching', 'palmistry', 'numerology', 'combo_analysis'];
    const serviceField = document.getElementById('service-select');

    if (!allowedServices.includes(service)) {
        serviceField?.setCustomValidity('Please select a valid service.');
        serviceField?.reportValidity();
        return false;
    }

    serviceField?.setCustomValidity('');

    // Required text fields must contain real characters, not only spaces.
    const requiredFields = appointmentForm.querySelectorAll(
        'input[required], select[required], textarea[required]'
    );

    for (const field of requiredFields) {
        field.setCustomValidity('');

        if (
            field.type !== 'checkbox' &&
            field.type !== 'radio' &&
            !String(field.value || '').trim()
        ) {
            field.setCustomValidity('Please fill out this field.');
            field.reportValidity();
            field.focus();
            return false;
        }
    }

    const name = document.getElementById('user-name');

    if (name && name.value.trim().length < 2) {
        name.setCustomValidity('Please enter your full name (at least 2 characters).');
        name.reportValidity();
        name.focus();
        return false;
    }

    if (name) name.setCustomValidity('');

    const contact = document.getElementById('contact-detail');
    const method = getAppointmentContactMethod();
    const contactValue = contact?.value.trim() || '';

    if (!contact || !contactValue) {
        contact?.setCustomValidity('Please enter your contact details.');
        contact?.reportValidity();
        contact?.focus();
        return false;
    }

    contact.setCustomValidity('');

    if (method === 'WhatsApp') {
        const digits = contactValue.replace(/\D/g, '');

        if (
            !/^[+\d\s().-]+$/.test(contactValue) ||
            digits.length < 7 ||
            digits.length > 15
        ) {
            contact.setCustomValidity(
                'Please enter a valid WhatsApp number, including country code if needed.'
            );
        }
    } else if (method === 'Telegram') {
        const username = /^@?[A-Za-z0-9_]{5,32}$/.test(contactValue);

        const link = /^https?:\/\/(www\.)?t\.me\/[A-Za-z0-9_]{5,32}\/?$/i.test(contactValue);

        if (!username && !link) {
            contact.setCustomValidity(
                'Enter a valid Telegram username (e.g. @username) or t.me link.'
            );
        }
    } else if (method === 'Email') {
        contact.type = 'email';

        if (!contact.validity.valid) {
            contact.setCustomValidity('Please enter a valid email address.');
        }
    }

    if (!contact.validity.valid) {
        contact.reportValidity();
        contact.focus();
        return false;
    }

    return appointmentForm.reportValidity();
}

// Keep required fields synchronized even if the UI script is delayed.
document.getElementById('service-select')?.addEventListener(
    'change',
    window.syncAppointmentRequirements
);

document.querySelectorAll('input[name="contact-method"]').forEach(radio => {
    radio.addEventListener('change', () => {
        const contact = document.getElementById('contact-detail');
        if (!contact) return;

        contact.setCustomValidity('');

        const method = getAppointmentContactMethod();

        contact.type =
            method === 'Email' ? 'email' :
            (method === 'WhatsApp' ? 'tel' : 'text');
    });
});

window.syncAppointmentRequirements();

if (appointmentForm) {
    appointmentForm.addEventListener('submit', async (e) => {
        e.preventDefault();

        if (!validateAppointmentForm()) return;

        const btn = e.submitter || appointmentForm.querySelector('button[type="submit"]');
        const originalText = btn ? btn.innerText : '';

        if (btn) {
            btn.innerText = '🔱 SENDING...';
            btn.disabled = true;
        }

               try {

            // =====================================
            // 🔐 LOGIN REQUIRED BEFORE SUBMISSION
            // =====================================

            let user = auth.currentUser;

            if (!user) {

                if (typeof window.loginWithGoogle !== 'function') {
                    throw new Error('Google Login is not available.');
                }

                alert('🔱 Pranaam! Enquiry submit karne ke liye Google Login zaroori hai.');

                const loginResult = await window.loginWithGoogle();

                user = loginResult?.user || auth.currentUser;

            }

            if (!user) {
                throw new Error('Login required before submission.');
            }

            // Existing notification system
            const keys = await getSecureKeys();

            const service = document.getElementById('service-select').value;
            const name = document.getElementById('user-name').value.trim();
            const contactDetail = document.getElementById('contact-detail').value.trim();
            const contactMethod = getAppointmentContactMethod();
            const wantsUID = document.getElementById('generate-uid').checked;

            const subData = {
    service,
    name,
    contact_method: contactMethod,
    contact_detail: contactDetail,
    generate_uid: wantsUID,

    // 🔐 Authenticated User Information
    uid: user.uid,
    email: user.email || '',
    userName: user.displayName || '',

    timestamp: serverTimestamp()
};

            if (service === 'kundli_matching') {
                subData.male_details = {
                    name: document.getElementById('m-name').value.trim(),
                    dob: document.getElementById('m-dob').value,
                    time: document.getElementById('m-time').value,
                    place: document.getElementById('m-place').value.trim()
                };

                subData.female_details = {
                    name: document.getElementById('f-name').value.trim(),
                    dob: document.getElementById('f-dob').value,
                    time: document.getElementById('f-time').value,
                    place: document.getElementById('f-place').value.trim()
                };

            } else if (
                service === 'kundli_making' ||
                service === 'combo_analysis' ||
                service === 'numerology'
            ) {
                subData.dob = document.getElementById('single-dob')?.value || '';

                if (service !== 'numerology') {
                    subData.time = document.getElementById('single-time')?.value || '';
                    subData.place = document.getElementById('single-place')?.value.trim() || '';
                }
            }

            await addDoc(collection(db, 'appointments'), subData);

            if (keys && keys.tg && keys.cid) {
                const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, ch => ({
                    '&': '&amp;',
                    '<': '&lt;',
                    '>': '&gt;',
                    '"': '&quot;',
                    "'": '&#39;'
                }[ch]));

                let tgMsg =
                    `🔱 <b>NEW APPOINTMENT</b> 🔱\n` +
                    `👤 <b>Name:</b> ${escapeHTML(name)}\n` +
                    `✨ <b>Service:</b> ${escapeHTML(service.toUpperCase())}\n` +
                    `📞 <b>Contact:</b> ${escapeHTML(contactDetail)}\n` +
                    `📡 <b>Method:</b> ${escapeHTML(contactMethod)}\n` +
                    `🔑 <b>UID:</b> ${wantsUID ? 'YES' : 'NO'}`;

                if (service === 'kundli_matching') {
                    const m = subData.male_details;
                    const f = subData.female_details;

                    tgMsg +=
                        `\n\n👦 <b>BOY:</b> ${escapeHTML(m.name)}` +
                        `\n📅 <b>DOB:</b> ${escapeHTML(m.dob)}` +
                        `\n🕛 <b>Time:</b> ${escapeHTML(m.time)}` +
                        `\n📍 <b>Place:</b> ${escapeHTML(m.place)}`;

                    tgMsg +=
                        `\n\n👧 <b>GIRL:</b> ${escapeHTML(f.name)}` +
                        `\n📅 <b>DOB:</b> ${escapeHTML(f.dob)}` +
                        `\n🕛 <b>Time:</b> ${escapeHTML(f.time)}` +
                        `\n📍 <b>Place:</b> ${escapeHTML(f.place)}`;

                } else if (subData.dob) {
                    tgMsg += `\n📅 <b>DOB:</b> ${escapeHTML(subData.dob)}`;

                    if (subData.time) {
                        tgMsg += `\n🕛 <b>Time:</b> ${escapeHTML(subData.time)}`;
                    }

                    if (subData.place) {
                        tgMsg += `\n📍 <b>Place:</b> ${escapeHTML(subData.place)}`;
                    }
                }

                const telegramResponse = await fetch(
                    `https://api.telegram.org/bot${keys.tg}/sendMessage`,
                    {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            chat_id: keys.cid,
                            text: tgMsg,
                            parse_mode: 'HTML'
                        })
                    }
                );

                if (!telegramResponse.ok) {
                    console.error(
                        'Telegram notification failed:',
                        await telegramResponse.text()
                    );
                }
            }

            alert('🔱 Pranaam! Aapki request safaltapurvak bhej di gayi hai.');

            appointmentForm.reset();
            window.syncAppointmentRequirements();

            if (window.applyFormLogic) {
                window.applyFormLogic();
            }

            if (window.syncContactMethod) {
                window.syncContactMethod('WA');
            }

        } catch (err) {
            console.error('🔱 Form Error:', err);
            alert('Request bhejne mein dikkat aayi hai. Kripya dobara prayas karein.');

        } finally {
            if (btn) {
                btn.innerText = originalText;
                btn.disabled = false;
            }
        }
    });
}
/* ==========================================
   5. FEEDBACK, RATING & ADMIN REPLY SYSTEM
   ========================================== */

// A. Feedback Bhejne ka Engine
window.submitFeedback = async function() {
    const text = document.getElementById('user-feedback')?.value.trim();
    const rating = window.selectedRating || 0;
    const user = auth.currentUser;

    if (rating === 0) {
        alert("🔱 Pranaam! Kripya submit karne se pehle Star (⭐) dekar rating chunein.");
        return;
    }

    if (!text) {
        alert("🔱 Kripya apna anubhav (feedback) box mein likhein.");
        return;
    }
try {
    // 1. Feedback ko Firestore mein save karein
    const feedbackRef = await addDoc(collection(db, "feedbacks"), {
        text,
        rating: parseInt(rating),
        timestamp: serverTimestamp(),
        status: "pending",
        userName: (user && user.email === "mannumani108@gmail.com")
            ? "MAHADEV ASTROLOGER MA"
            : (user ? user.displayName : "Mahadev Bhakt"),
        userPhoto: user ? user.photoURL : "assets/images/default-avatar.png",
        userId: user ? user.uid : "guest"
    });

    // 2. Firestore Document ID hi Feedback Token hai
    const feedbackToken = feedbackRef.id;

    // 3. Telegram Notification
    const WEB_APP_URL = "https://script.google.com/macros/s/AKfycbwTOuycStpQYzyHz0bLuuIMLbkbQshYegYfPOhpCNVCwE5pBc3_SIPpeCheErBx_u9y/exec";

    const telegramMessage =
`🔱 NEW FEEDBACK RECEIVED

Feedback ID: ${feedbackToken}
Name: ${(user && user.displayName) || "Mahadev Bhakt"}
Rating: ${rating}/5
Feedback: ${text}
Status: PENDING`;

    fetch(WEB_APP_URL, {
        method: "POST",
        mode: "no-cors",
        headers: {
            "Content-Type": "text/plain"
        },
        body: JSON.stringify({
            message: telegramMessage
        })
    }).catch(error => {
        console.error("Telegram Notification Error:", error);
    });

    console.log("Feedback Token:", feedbackToken);

    alert("🔱 Dhanyawad! Aapka feedback safaltapurvak bheja gaya hai. Approve hone ke baad yeh site par dikhega.");

    document.getElementById('user-feedback').value = "";
    window.selectedRating = 0;

    document.querySelectorAll('.star').forEach(s => {
        s.style.color = '#888';
        s.innerText = '☆';
    });

} catch (e) {
    console.error("🔱 Feedback Error:", e);
    alert("Network error aaya hai.");
}
};
// A2. Login User ke apne Pending Feedback dikhana
window.loadMyPendingFeedbacks = async function() {
    const container = document.getElementById('my-pending-feedbacks');
    if (!container) return;

    const user = auth.currentUser;

    if (!user || user.isAnonymous) {
        container.innerHTML = "";
        return;
    }

    try {
       const q = query(
    collection(db, "feedbacks"),
    where("userId", "==", user.uid),
    where("status", "==", "pending")
);

        const snap = await getDocs(q);
        const pendingDocs = snap.docs; 

        if (!pendingDocs.length) {
            container.innerHTML = "";
            return;
        }

        let html = `
            <h3 style="color:var(--gold);">Your Pending Feedback</h3>
        `;

        pendingDocs.forEach(d => {
            const data = d.data();
            const safeText = String(data.text || "")
                .replace(/&/g, "&amp;")
                .replace(/</g, "&lt;")
                .replace(/>/g, "&gt;")
                .replace(/"/g, "&quot;")
                .replace(/'/g, "&#039;");

            html += `
                <div style="border:1px solid var(--gold);
                    border-radius:10px; padding:15px; margin:12px 0;
                    background:#111;">
                    <div style="color:#f5c542;">Pending Approval</div>
                    <p style="color:#fff;">${safeText}</p>
                    <button onclick="window.editMyFeedback('${d.id}')"
                        style="background:var(--gold); color:#000;
                        border:0; padding:8px 16px; border-radius:5px;
                        cursor:pointer;">
                        ✏️ Edit Feedback
                    </button>
                </div>
            `;
        });

        container.innerHTML = html;

    } catch (error) {
        console.error("My Feedback Load Error:", error);
        container.innerHTML =
            "<p style='color:#aaa;'>Your feedback could not be loaded.</p>";
    }
};


// A3. Sirf apna Pending Feedback Edit karna
window.editMyFeedback = async function(feedbackId) {
    const user = auth.currentUser;

    if (!user || user.isAnonymous) {
        alert("🔱 Feedback edit karne ke liye pehle Login karein.");
        return;
    }

    const feedbackRef = doc(db, "feedbacks", feedbackId);

    try {
        const snap = await getDocs(query(
    collection(db, "feedbacks"),
    where("userId", "==", user.uid),
    where("status", "==", "pending")
));

        const ownDoc = snap.docs.find(d => d.id === feedbackId);

        if (!ownDoc) {
            alert("Yeh feedback aapke account ka nahi hai.");
            return;
        }

        const data = ownDoc.data();

        if (data.status !== "pending") {
            alert("Approved feedback ab edit nahi kiya ja sakta.");
            return;
        }

        const newText = prompt(
            "Apna feedback edit karein:",
            data.text || ""
        );

        if (newText === null) return;

        const cleanedText = newText.trim();

        if (!cleanedText || cleanedText.length > 2000) {
            alert("Feedback 1 se 2000 characters ke beech hona chahiye.");
            return;
        }

        await updateDoc(feedbackRef, {
            text: cleanedText,
            editedAt: serverTimestamp()
        });

        alert("🔱 Aapka feedback update ho gaya hai.");
        await window.loadMyPendingFeedbacks();

    } catch (error) {
        console.error("Feedback Edit Error:", error);
        alert("Feedback update nahi hua. Kripya dobara try karein.");
    }
};

// B. Feedback Load aur Admin Reply Dikhane ka Engine
window.loadTestimonials = async function() {
    const testimonialContainer = document.getElementById('display-feedbacks');
    if (!testimonialContainer) return;

    // 🚩 CHECK: Kya aap login hain?
    const user = auth.currentUser;
    const isAdmin = user && user.email === "mannumani108@gmail.com";

    try {
        const q = query(
            collection(db, "feedbacks"),
            where("status", "==", "approved"),
            orderBy("timestamp", "desc"),
            limit(10)
        );

        const querySnapshot = await getDocs(q);
        let html = "";

        querySnapshot.forEach((docSnap) => {
            const data = docSnap.data();
            const feedbackId = docSnap.id;
            const stars = "⭐".repeat(data.rating || 5);

            // 1. Agar Admin ne reply diya hai toh ye dikhega (Sabko dikhega)
            const officialReplyHTML = data.adminReply ? `
                <div style="margin-top: 15px; padding: 12px; border-left: 3px solid var(--gold); background: rgba(245, 197, 66, 0.05); border-radius: 5px;">
                    <strong style="color: var(--gold); font-size: 0.85rem; font-family: 'Cinzel', serif;">🔱 MAHADEV ASTROLOGER MA:</strong>
                    <p style="margin: 5px 0 0; color: #ddd; font-size: 0.9rem; font-style: normal;">${data.adminReply}</p>
                </div>
            ` : "";

            // 2. Reply Likhne ka Dabba (Kewal Admin ko dikhega)
            const adminReplyTools = isAdmin ? `
                <div style="margin-top: 15px; padding-top: 15px; border-top: 1px dashed #444;">
                    <textarea id="reply-input-${feedbackId}" placeholder="Bhakt ko uttar dein..." style="width: 100%; background: #000; color: #fff; border: 1px solid var(--gold); border-radius: 5px; padding: 8px; font-size: 0.85rem; font-family: inherit;">${data.adminReply || ''}</textarea>
                    <button onclick="window.submitAdminReply('${feedbackId}')" style="background: var(--gold); color: #000; border: none; padding: 6px 12px; font-size: 0.75rem; font-weight: bold; border-radius: 5px; cursor: pointer; margin-top: 8px;">
                        ${data.adminReply ? 'UPDATE REPLY' : 'SEND REPLY'}
                    </button>
                </div>
            ` : "";

            html += `
            <div class="testimonial-card" style="background: var(--card-bg, rgba(255,255,255,0.03)); padding: 20px; border-radius: 15px; border: 1px solid var(--gold); margin-bottom: 20px; text-align: left;">
                <div style="display: flex; align-items: center; gap: 15px; margin-bottom: 12px;">
                    <img src="${data.userPhoto}" style="width: 45px; height: 45px; border-radius: 50%; border: 2px solid var(--gold); object-fit: cover;">
                    <div>
                        <h4 style="color: var(--gold); margin: 0; font-family: 'Cinzel', serif;">${data.userName}</h4>
                        <div style="font-size: 0.85rem;">${stars}</div>
                    </div>
                </div>
                <p style="color: #fff; font-size: 0.95rem; font-style: italic;">"${data.text}"</p>
                ${officialReplyHTML}
                ${adminReplyTools}
            </div>`;
        });

        testimonialContainer.innerHTML = html || "<p style='color:#888; text-align:center;'>Pehle anubhav likhne wale bhakt banein!</p>";

    } catch (error) {
        console.error("🔱 Testimonial Fetch Error:", error);
    }
};

// C. Admin Reply Firebase Bhejne ka Engine
window.submitAdminReply = async function(feedbackId) {
    const replyText = document.getElementById(`reply-input-${feedbackId}`).value.trim();

    if (!replyText) {
        alert("🔱 Kripya uttar (reply) box mein kuch likhein.");
        return;
    }

    try {
        const docRef = doc(db, "feedbacks", feedbackId);

        await updateDoc(docRef, {
            adminReply: replyText,
            repliedAt: serverTimestamp()
        });

        alert("🔱 Aapka uttar safaltapurvak site par jod diya gaya hai!");
        window.loadTestimonials();

    } catch (e) {
        console.error("🔱 Admin Reply Error:", e);
        alert("Network error aaya hai.");
    }
};

document.addEventListener('DOMContentLoaded', () => {
    if (typeof loadTestimonials === 'function') {
        loadTestimonials();
    }
});
/* ==========================================
   6. AUTHENTICATION UI & ENGINE (WITH GLOBAL ADMIN BROADCAST)
   ========================================== */
window.loginWithGoogle = () => signInWithPopup(auth, provider);

window.logoutUser = () => signOut(auth).then(() => {
    localStorage.removeItem('isAdmin');
    window.location.reload();
});

window.changeLang = (lang) => {
    localStorage.setItem("userLang", lang);

    document.querySelectorAll('.lang-btn').forEach(btn => {
        btn.classList.remove('active');
    });

    document.querySelectorAll(`.lang-btn[data-lang="${lang}"]`).forEach(btn => {
        btn.classList.add('active');
    });

    if (typeof window.toggleLanguage === "function") {
        window.toggleLanguage();
    }
};

function updateAuthUI(user) {
    const desktopContainer = document.getElementById('user-display-desktop');
    const mobileContainer = document.getElementById('user-display-mobile');
    // 🔔 Notification UI Containers
const notificationDesktop = document.getElementById('notification-display-desktop');
const notificationMobile = document.getElementById('notification-display-mobile');

// 🔔 Notification Button HTML
const notificationButtonHTML = `
    <button
        onclick="window.handleNotificationSubscribe()"
        style="
            background: linear-gradient(135deg, #d4af37, #f5d76e);
            color: #111;
            border: none;
            border-radius: 20px;
            padding: 9px 15px;
            font-weight: 600;
            cursor: pointer;
            margin: 5px;
        ">
        🔔 Subscribe
    </button>
`;

    if (!desktopContainer && !mobileContainer) {
        setTimeout(() => updateAuthUI(user), 300);
        return;
    }

    const currentLang = localStorage.getItem('selectedLang') || 'en';

    const langSwitcherHTML = `<div class="lang-switcher">
        <button onclick="window.changeLang('hi')" class="lang-btn ${currentLang === 'hi' ? 'active' : ''}" data-lang="hi">HI</button>
        <button onclick="window.changeLang('en')" class="lang-btn ${currentLang === 'en' ? 'active' : ''}" data-lang="en">EN</button>
    </div>`;

    if (user) {
        localStorage.setItem("userEmail", user.email);

        // 🚩 ADMIN CHECK LOGIC FOR UI & GLOBAL AUTHORITY
        const isAdmin = user.email === "mannumani108@gmail.com";

        if (isAdmin) {
            localStorage.setItem('isAdmin', 'true');
            window.dispatchEvent(new CustomEvent('adminLoggedIn'));
            console.log("🔱 Admin Privileges Activated and Broadcasted.");
        } else {
            localStorage.removeItem('isAdmin');
        }

        const displayDisplayName = isAdmin
            ? "MAHADEV ASTROLOGER MA"
            : (user.displayName ? user.displayName.split(' ')[0].toUpperCase() : 'DEVOTEE');

        const photo = user.photoURL
            ? `<img src="${user.photoURL}" style="width:28px; height:28px; border-radius:50%; border: 1px solid var(--gold-main); object-fit:cover;">`
            : '';

        const loggedInHTML = `
            ${langSwitcherHTML}
            <div style="display:flex; align-items:center; gap:6px; margin-right:10px;">
                ${photo}
                <span class="user-welcome">Namaste, ${displayDisplayName}</span>
            </div>
            <button onclick="window.logoutUser()" class="logout-btn-minimal">LOGOUT</button>
        `;

        if (desktopContainer) desktopContainer.innerHTML = loggedInHTML;
        if (mobileContainer) mobileContainer.innerHTML = loggedInHTML;
       // 🔔 Show Notification Button Only for Logged-in Users
if (notificationDesktop) {
    notificationDesktop.innerHTML = notificationButtonHTML;
}

if (notificationMobile) {
    notificationMobile.innerHTML = notificationButtonHTML;
}
       // 🔔 Update button according to browser permission
if (typeof window.updateNotificationButtonUI === "function") {
    window.updateNotificationButtonUI();
}

        if (isAdmin && typeof window.loadTestimonials === 'function') {
            window.loadTestimonials();
        }

    } else {
        localStorage.removeItem("userEmail");
        localStorage.removeItem('isAdmin');
       // 🔔 Hide Notification Button When Logged Out
if (notificationDesktop) {
    notificationDesktop.innerHTML = "";
}

if (notificationMobile) {
    notificationMobile.innerHTML = "";
}

        const loggedOutHTML = `${langSwitcherHTML}<button onclick="window.loginWithGoogle()" class="auth-btn-divine">🔱 LOGIN</button>`;

        if (desktopContainer) desktopContainer.innerHTML = loggedOutHTML;
        if (mobileContainer) mobileContainer.innerHTML = loggedOutHTML;
    }
}

function startAuthObserver() {
    onAuthStateChanged(auth, (user) => {
        console.log("🔱 Auth Test:", user ? user.uid : "NOT LOGGED IN");

        updateAuthUI(user);

        if (window.loadMyPendingFeedbacks) {
            window.loadMyPendingFeedbacks();
        }
    });
}
document.addEventListener('DOMContentLoaded', startAuthObserver);

// TEMPORARY: Cloudflare Worker Authentication Test
window.testAdminWorkerAuth = async function () {
    const user = auth.currentUser;

    if (!user) {
        console.error("Firebase user is not logged in.");
        return;
    }

    try {
        const idToken = await user.getIdToken();
       console.log("Current User UID:", user.uid);
console.log("Token length:", idToken.length);
console.log("Token parts:", idToken.split(".").length);

        const response = await fetch(
            "https://ma-admin-security.mannumani108.workers.dev/auth/check",
            {
                method: "POST",
                headers: {
                    "Authorization": `Bearer ${idToken}`,
                    "Content-Type": "application/json"
                },
                body: "{}"
            }
        );

        const result = await response.json();

        console.log("Worker Status:", response.status);
        console.log("Worker Result:", result);

    } catch (error) {
        console.error("Worker Test Error:", error);
    }
};

/* 🔐 MAHADEV BOT BRIDGE (v2.1) */
window.getDivineKey = async function() {
    console.log("🔱 DivineKey Engine: Fetching secure token...");

    try {
        const keys = await getSecureKeys();

        if (keys && keys.hf) {
            console.log("🔱 DivineKey Engine: Token retrieved successfully.");
            return keys.hf;
        } else {
            throw new Error("Token missing in Remote Config");
        }

    } catch (err) {
        console.error("🔱 DivineKey Engine Error:", err.message);
        return null;
    }
};
