
// ==========================================
// MAHADEV ASTROLOGER MA - VASTU ENGINE
// Firebase Auth + Firestore (Spark plan) + Apps Script Telegram webhook
// ==========================================

import { db, auth } from '../assets/js/firebase-config.js';

import {
    collection,
    addDoc,
    serverTimestamp
} from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js';

import {
    onAuthStateChanged
} from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js';

/* =========================================================
   1. CONFIGURATION
========================================================= */

const PROPERTY_TYPES = ['Residential', 'Commercial', 'Industrial'];
const FACING_DIRECTIONS = ['North', 'South', 'East', 'West'];

const WHATSAPP_SHORT_LINK =
    'https://wa.me/message/VCK5OVBDCN7YK1';

const TELEGRAM_WEBHOOK_URL =
    'https://script.google.com/macros/s/AKfycbwTOuycStpQYzyHz0bLuuIMLbkbQshYegYfPOhpCNVCwE5pBc3_SIPpeCheErBx_u9y/exec';

/* =========================================================
   2. AUTHENTICATION STATE
========================================================= */

let isSubmitting = false;
let authReady = false;
let currentUser = auth.currentUser || null;
let pendingLogin = false;

onAuthStateChanged(auth, (user) => {
    currentUser = user;
    authReady = true;
});

/* =========================================================
   3. INPUT NORMALIZATION
========================================================= */

function normalizeText(value) {
    return String(value ?? '')
        .normalize('NFKC')
        .replace(/[\u0000-\u001F\u007F]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function getFormData(form) {
    return {
        name: normalizeText(
            form.querySelector('#userName')?.value
        ),

        propertyType: normalizeText(
            form.querySelector('#propertyType')?.value
        ),

        facing: normalizeText(
            form.querySelector('#facing')?.value
        ),

        issue: normalizeText(
            form.querySelector('#issue')?.value
        )
    };
}

/* =========================================================
   4. FORM VALIDATION
========================================================= */

function validateFormData(data) {

    if (data.name.length < 2 || data.name.length > 80) {
        return 'Please enter a name between 2 and 80 characters.';
    }

    if (!PROPERTY_TYPES.includes(data.propertyType)) {
        return 'Please select a valid property type.';
    }

    if (!FACING_DIRECTIONS.includes(data.facing)) {
        return 'Please select a valid entrance direction.';
    }

    if (data.issue.length < 5 || data.issue.length > 1200) {
        return 'Please describe the issue in 5 to 1200 characters.';
    }

    return '';
}

/* =========================================================
   5. STATUS AND BUTTON
========================================================= */

function showStatus(status, message, type = 'info') {

    if (!status) return;

    status.textContent = message;
    status.dataset.state = type;
    status.setAttribute('aria-live', 'polite');
}

function setSubmitting(button, submitting) {

    if (!button) return;

    button.disabled = submitting;

    button.textContent = submitting
        ? 'SUBMITTING... 🔱'
        : 'SUBMIT DETAILS 🔱';

    button.style.opacity = submitting ? '0.7' : '1';
}

/* =========================================================
   6. GOOGLE LOGIN CHECK
========================================================= */

async function requireLogin(status) {

    if (!authReady) {
        showStatus(
            status,
            'Checking login status. Please try again in a moment.',
            'info'
        );

        return null;
    }

    if (currentUser) {
        return currentUser;
    }

    if (pendingLogin) {
        return null;
    }

    pendingLogin = true;

    showStatus(
        status,
        'Please sign in with Google to submit your Vastu enquiry.',
        'info'
    );

    try {

        if (typeof window.loginWithGoogle !== 'function') {
            throw new Error(
                'Google login is not available on this page.'
            );
        }

        const credential = await window.loginWithGoogle();

        currentUser = credential?.user || auth.currentUser;

        if (!currentUser) {
            throw new Error('Login was not completed.');
        }

        return currentUser;

    } finally {
        pendingLogin = false;
    }
}

/* =========================================================
   7. TELEGRAM MESSAGE
========================================================= */

function buildTelegramMessage(data, user) {

    return `🔱 NEW VASTU CONSULTATION 🔱

Name: ${data.name}
Property: ${data.propertyType}
Facing: ${data.facing}

User: ${user.displayName || 'Google user'}
Email: ${user.email || 'Not available'}
UID: ${user.uid}

Issue:
${data.issue}`;
}

/* =========================================================
   8. TELEGRAM WEBHOOK
========================================================= */

async function sendTelegramNotification(data, user) {

    await fetch(TELEGRAM_WEBHOOK_URL, {

        method: 'POST',

        mode: 'no-cors',

        headers: {
            'Content-Type': 'text/plain;charset=utf-8'
        },

        body: JSON.stringify({
            message: buildTelegramMessage(data, user)
        })

    });
}

/* =========================================================
   9. WHATSAPP HANDOFF
========================================================= */

function buildWhatsAppURL(data) {

    const message = encodeURIComponent(
`🔱 Vastu Audit Request 🔱

Name: ${data.name}
Property: ${data.propertyType}
Facing: ${data.facing}

Issue:
${data.issue}`
    );

    return `${WHATSAPP_SHORT_LINK}?text=${message}`;
}

/* =========================================================
   10. MAIN FORM SUBMISSION
========================================================= */

function initializeVastuForm() {

    const form = document.getElementById('vastuConsultForm');

    if (!form || form.dataset.engineInitialized === 'true') {
        return;
    }

    form.dataset.engineInitialized = 'true';

    const submitButton = form.querySelector(
        'button[type="submit"]'
    );

    const status = document.getElementById('formStatus');

    form.addEventListener('submit', async (event) => {

        event.preventDefault();

        if (isSubmitting) return;

        const data = getFormData(form);

        const validationMessage = validateFormData(data);

        if (validationMessage) {

            showStatus(
                status,
                validationMessage,
                'error'
            );

            return;
        }

        isSubmitting = true;

        setSubmitting(submitButton, true);

        try {

            // LOGIN REQUIRED BEFORE SUBMISSION
            const user = await requireLogin(status);

            if (!user) return;

            showStatus(
                status,
                'Submitting your Vastu enquiry securely...',
                'loading'
            );

            // FIRESTORE DOCUMENT
            const enquiry = {

                name: data.name,

                propertyType: data.propertyType,

                facing: data.facing,

                issue: data.issue,

                uid: user.uid,

                email: user.email || '',

                userName: user.displayName || '',

                status: 'new',

                source: 'vastu_website',

                createdAt: serverTimestamp()

            };

            // SAVE ENQUIRY FIRST
            await addDoc(
                collection(db, 'vastu_consultations'),
                enquiry
            );

            // TELEGRAM NOTIFICATION ATTEMPT
            let notificationAttempted = false;

            try {

                await sendTelegramNotification(data, user);

                notificationAttempted = true;

            } catch (notificationError) {

                console.error(
                    'Vastu Telegram webhook request failed:',
                    notificationError
                );

            }

            showStatus(
                status,
                notificationAttempted
                    ? 'Pranaam! Your Vastu enquiry has been saved. Notification request submitted. 🔱'
                    : 'Your Vastu enquiry has been saved. We could not send the notification request; we will follow up. 🔱',
                'success'
            );

            form.reset();

            const whatsappURL = buildWhatsAppURL(data);

            window.setTimeout(() => {
                window.location.assign(whatsappURL);
            }, 1600);

        } catch (error) {

            console.error(
                'Vastu submission failed:',
                error
            );

            const message =
                error?.code === 'permission-denied'
                    ? 'Your login could not be verified for submission. Please sign in again.'
                    : error?.code === 'unavailable'
                        ? 'Network issue. Please check your connection and try again.'
                        : 'We could not submit your enquiry. Please try again or contact us on WhatsApp.';

            showStatus(
                status,
                message,
                'error'
            );

        } finally {

            isSubmitting = false;

            setSubmitting(submitButton, false);

        }

    });
}

/* =========================================================
   11. SAFE STARTUP
========================================================= */

if (document.readyState === 'loading') {

    document.addEventListener(
        'DOMContentLoaded',
        initializeVastuForm,
        { once: true }
    );

} else {

    initializeVastuForm();

}
