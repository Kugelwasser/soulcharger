/* ═══════════════════════════════════════════════════════════
   SoulCharger Auth – auth.js
   Firebase Authentication: E-Mail, Telefon, Google

   Setup:
   1. Firebase-Projekt anlegen → console.firebase.google.com
   2. "Authentication" aktivieren (E-Mail, Telefon, Google)
   3. Deine firebaseConfig unten eintragen
   4. Domain in Firebase unter "Authorized Domains" eintragen
   ═══════════════════════════════════════════════════════════ */

// ── 🔧 FIREBASE CONFIG – hier deine Werte eintragen ────────
const firebaseConfig = {
    apiKey: "AIzaSyD3vNioVYIDZUjhfPCEO0AG7NKf4Drn3d4",
    authDomain: "lifebalance-d4e0b.firebaseapp.com",
    projectId: "lifebalance-d4e0b",
    storageBucket: "lifebalance-d4e0b.firebasestorage.app",
    messagingSenderId: "789349240630",
    appId: "1:789349240630:web:ab1784b90d972f26c1ad97",
    measurementId: "G-S2XKR9FKGC"
  };
// ────────────────────────────────────────────────────────────

firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();

/* ── State ──────────────────────────────────────────────── */
let recaptchaVerifier   = null;
let confirmationResult  = null;
let currentEmail        = '';
let currentPhone        = '';
let isNewUser           = false;

/* ── DOM refs ───────────────────────────────────────────── */
const q = id => document.getElementById(id);
const tabs           = document.querySelectorAll('.tab');
const panels         = document.querySelectorAll('.panel');

// Email steps
const emailInput       = q('emailInput');
const emailContinueBtn = q('emailContinueBtn');
const step_email_1     = q('step-email-1');
const step_email_pw    = q('step-email-password');
const step_email_reg   = q('step-email-register');
const step_email_ver   = q('step-email-verify');
const passwordInput    = q('passwordInput');
const regPasswordInput = q('regPasswordInput');
const emailSignInBtn   = q('emailSignInBtn');
const emailRegisterBtn = q('emailRegisterBtn');
const forgotPwBtn      = q('forgotPwBtn');
const checkVerifiedBtn = q('checkVerifiedBtn');
const resendEmailBtn   = q('resendEmailBtn');
const backToEmail      = q('backToEmail');
const backToEmail2     = q('backToEmail2');
const backEmailLabel   = q('backEmailLabel');
const backEmailLabel2  = q('backEmailLabel2');
const togglePw         = q('togglePw');
const toggleRegPw      = q('toggleRegPw');
const pwStrength       = q('pwStrength');

// Phone steps
const phoneInput     = q('phoneInput');
const phoneSendBtn   = q('phoneSendBtn');
const step_phone_1   = q('step-phone-1');
const step_phone_otp = q('step-phone-otp');
const phoneVerifyBtn = q('phoneVerifyBtn');
const resendOtpBtn   = q('resendOtpBtn');
const backToPhone    = q('backToPhone');
const backPhoneLabel = q('backPhoneLabel');
const otpDigits      = document.querySelectorAll('.otp-digit');

// Google
const googleBtn = q('googleBtn');

/* ── Toast helper ───────────────────────────────────────── */
const toastEl = q('toast');
function showToast(msg, type = 'error') {
  toastEl.textContent   = msg;
  toastEl.className     = `toast ${type}`;
  toastEl.hidden        = false;
  clearTimeout(toastEl._timer);
  if (type !== 'info') {
    toastEl._timer = setTimeout(() => { toastEl.hidden = true; }, 5000);
  }
}
function hideToast() { toastEl.hidden = true; }

/* ── Button loading state ───────────────────────────────── */
function setLoading(btn, on) {
  btn.disabled = on;
  btn.classList.toggle('loading', on);
}

/* ── Firebase error → German message ───────────────────── */
function friendlyError(code) {
  const map = {
    'auth/invalid-email':              'Bitte gib eine gültige E-Mail-Adresse ein.',
    'auth/user-not-found':             'Kein Konto mit dieser E-Mail gefunden.',
    'auth/wrong-password':             'Das Passwort ist falsch.',
    'auth/email-already-in-use':       'Diese E-Mail-Adresse ist bereits registriert.',
    'auth/weak-password':              'Das Passwort muss mindestens 6 Zeichen lang sein.',
    'auth/too-many-requests':          'Zu viele Versuche. Bitte warte kurz und versuche es erneut.',
    'auth/invalid-verification-code':  'Der Code ist falsch. Bitte überprüfe deine Eingabe.',
    'auth/code-expired':               'Der Code ist abgelaufen. Bitte fordere einen neuen an.',
    'auth/invalid-phone-number':       'Bitte gib eine gültige Telefonnummer mit Ländervorwahl ein (z. B. +49 …).',
    'auth/popup-closed-by-user':       'Das Anmeldefenster wurde geschlossen.',
    'auth/network-request-failed':     'Keine Verbindung. Bitte prüfe deine Internetverbindung.',
    'auth/email-not-verified':         'Bitte bestätige zuerst deine E-Mail-Adresse.',
  };
  return map[code] || 'Ein Fehler ist aufgetreten. Bitte versuche es noch einmal.';
}

/* ── Redirect after auth ────────────────────────────────── */
function onAuthSuccess(user) {
  showToast(`Willkommen${user.displayName ? ', ' + user.displayName : ''} 🌿`, 'success');
  setTimeout(() => { window.location.href = 'chat.html'; }, 1200);
}

/* ── Auth state listener ────────────────────────────────── */
auth.onAuthStateChanged(user => {
  if (user && user.emailVerified) onAuthSuccess(user);
  if (user && !user.emailVerified && user.providerData[0]?.providerId === 'password') {
    // still on verify step – do nothing
  }
});

/* ════════════════════════════════════════════════════════
   TABS
   ════════════════════════════════════════════════════════ */
tabs.forEach(tab => {
  tab.addEventListener('click', () => {
    tabs.forEach(t => { t.classList.remove('active'); t.setAttribute('aria-selected', 'false'); });
    panels.forEach(p => p.classList.add('hidden'));
    tab.classList.add('active');
    tab.setAttribute('aria-selected', 'true');
    q('panel-' + tab.dataset.tab).classList.remove('hidden');
    hideToast();

    // init reCAPTCHA when phone tab is selected
    if (tab.dataset.tab === 'phone' && !recaptchaVerifier) initRecaptcha();
  });
});

/* ════════════════════════════════════════════════════════
   EMAIL FLOW
   ════════════════════════════════════════════════════════ */

// Step 1 – check if email exists → sign in or register
emailContinueBtn.addEventListener('click', checkEmail);
emailInput.addEventListener('keydown', e => { if (e.key === 'Enter') checkEmail(); });

async function checkEmail() {
  const email = emailInput.value.trim();
  if (!email) { showToast('Bitte gib deine E-Mail-Adresse ein.'); return; }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { showToast(friendlyError('auth/invalid-email')); return; }

  setLoading(emailContinueBtn, true);
  hideToast();

  try {
    const methods = await auth.fetchSignInMethodsForEmail(email);
    currentEmail = email;
    isNewUser    = methods.length === 0;

    if (isNewUser) {
      // → Register flow
      backEmailLabel2.textContent = email;
      showStep('email', 'register');
    } else {
      // → Sign-in flow
      backEmailLabel.textContent = email;
      showStep('email', 'password');
    }
  } catch (err) {
    showToast(friendlyError(err.code));
  } finally {
    setLoading(emailContinueBtn, false);
  }
}

// Back buttons
backToEmail.addEventListener('click',  () => showStep('email', '1'));
backToEmail2.addEventListener('click', () => showStep('email', '1'));

// Toggle password visibility
togglePw.addEventListener('click',    () => togglePasswordVisibility(passwordInput,    togglePw));
toggleRegPw.addEventListener('click', () => togglePasswordVisibility(regPasswordInput, toggleRegPw));

function togglePasswordVisibility(input, btn) {
  const show = input.type === 'password';
  input.type  = show ? 'text' : 'password';
  btn.textContent = show ? '🙈' : '👁';
}

// Password strength meter
regPasswordInput.addEventListener('input', () => {
  const pw = regPasswordInput.value;
  let level = 0;
  if (pw.length >= 6)  level++;
  if (pw.length >= 10) level++;
  if (/[A-Z]/.test(pw) && /[0-9]/.test(pw)) level++;
  if (/[^A-Za-z0-9]/.test(pw)) level++;
  pwStrength.dataset.level = level;
});

// Sign in
emailSignInBtn.addEventListener('click', signInWithEmail);
passwordInput.addEventListener('keydown', e => { if (e.key === 'Enter') signInWithEmail(); });

async function signInWithEmail() {
  const pw = passwordInput.value;
  if (!pw) { showToast('Bitte gib dein Passwort ein.'); return; }
  setLoading(emailSignInBtn, true);
  hideToast();
  try {
    const cred = await auth.signInWithEmailAndPassword(currentEmail, pw);
    if (!cred.user.emailVerified) {
      showToast('Bitte bestätige zuerst deine E-Mail-Adresse.', 'info');
      showStep('email', 'verify');
    } else {
      onAuthSuccess(cred.user);
    }
  } catch (err) {
    showToast(friendlyError(err.code));
  } finally {
    setLoading(emailSignInBtn, false);
  }
}

// Register
emailRegisterBtn.addEventListener('click', registerWithEmail);
regPasswordInput.addEventListener('keydown', e => { if (e.key === 'Enter') registerWithEmail(); });

async function registerWithEmail() {
  const pw = regPasswordInput.value;
  if (pw.length < 6) { showToast('Das Passwort muss mindestens 6 Zeichen lang sein.'); return; }
  setLoading(emailRegisterBtn, true);
  hideToast();
  try {
    const cred = await auth.createUserWithEmailAndPassword(currentEmail, pw);
    await cred.user.sendEmailVerification();
    showStep('email', 'verify');
    showToast('Bestätigungslink gesendet 📬', 'success');
  } catch (err) {
    showToast(friendlyError(err.code));
  } finally {
    setLoading(emailRegisterBtn, false);
  }
}

// Forgot password
forgotPwBtn.addEventListener('click', async () => {
  if (!currentEmail) { showToast('Bitte gib zuerst deine E-Mail-Adresse ein.'); return; }
  setLoading(forgotPwBtn, true);
  try {
    await auth.sendPasswordResetEmail(currentEmail);
    showToast('Passwort-Reset-Link gesendet. Bitte prüfe dein Postfach.', 'success');
  } catch (err) {
    showToast(friendlyError(err.code));
  } finally {
    setLoading(forgotPwBtn, false);
  }
});

// Check if verified after clicking link
checkVerifiedBtn.addEventListener('click', async () => {
  setLoading(checkVerifiedBtn, true);
  try {
    await auth.currentUser?.reload();
    if (auth.currentUser?.emailVerified) {
      onAuthSuccess(auth.currentUser);
    } else {
      showToast('Noch nicht bestätigt. Bitte klicke auf den Link in der E-Mail.');
    }
  } finally {
    setLoading(checkVerifiedBtn, false);
  }
});

// Resend verification email
resendEmailBtn.addEventListener('click', async () => {
  setLoading(resendEmailBtn, true);
  try {
    await auth.currentUser?.sendEmailVerification();
    showToast('Neuer Link gesendet 📬', 'success');
  } catch (err) {
    showToast(friendlyError(err.code));
  } finally {
    setLoading(resendEmailBtn, false);
  }
});

/* ════════════════════════════════════════════════════════
   PHONE FLOW
   ════════════════════════════════════════════════════════ */

function initRecaptcha() {
  recaptchaVerifier = new firebase.auth.RecaptchaVerifier('recaptcha-container', {
    size: 'normal',
    theme: 'light',
    callback: () => { phoneSendBtn.disabled = false; },
    'expired-callback': () => { phoneSendBtn.disabled = true; showToast('reCAPTCHA abgelaufen. Bitte neu lösen.'); }
  });
  recaptchaVerifier.render();
  phoneSendBtn.disabled = true; // enable only after captcha solve
}

phoneSendBtn.addEventListener('click', sendPhoneCode);
phoneInput.addEventListener('keydown', e => { if (e.key === 'Enter') sendPhoneCode(); });

async function sendPhoneCode() {
  const phone = phoneInput.value.trim();
  if (!phone) { showToast('Bitte gib deine Telefonnummer ein.'); return; }
  currentPhone = phone;
  setLoading(phoneSendBtn, true);
  hideToast();
  try {
    confirmationResult = await auth.signInWithPhoneNumber(phone, recaptchaVerifier);
    backPhoneLabel.textContent = phone;
    showStep('phone', 'otp');
    showToast('Code gesendet 📱', 'success');
    otpDigits[0].focus();
  } catch (err) {
    showToast(friendlyError(err.code));
    recaptchaVerifier.render(); // re-render on error
  } finally {
    setLoading(phoneSendBtn, false);
  }
}

// Back to phone input
backToPhone.addEventListener('click', () => {
  showStep('phone', '1');
  confirmationResult = null;
  otpDigits.forEach(d => { d.value = ''; d.classList.remove('filled'); });
});

// OTP digit input behavior
otpDigits.forEach((digit, idx) => {
  digit.addEventListener('input', e => {
    const val = e.target.value.replace(/\D/g, '');
    e.target.value = val;
    e.target.classList.toggle('filled', val !== '');
    if (val && idx < otpDigits.length - 1) otpDigits[idx + 1].focus();
    if (getOtpValue().length === 6) phoneVerifyBtn.focus();
  });
  digit.addEventListener('keydown', e => {
    if (e.key === 'Backspace' && !e.target.value && idx > 0) {
      otpDigits[idx - 1].value = '';
      otpDigits[idx - 1].classList.remove('filled');
      otpDigits[idx - 1].focus();
    }
  });
  digit.addEventListener('paste', e => {
    e.preventDefault();
    const pasted = (e.clipboardData || window.clipboardData).getData('text').replace(/\D/g, '').slice(0, 6);
    pasted.split('').forEach((ch, i) => {
      if (otpDigits[i]) {
        otpDigits[i].value = ch;
        otpDigits[i].classList.add('filled');
      }
    });
    otpDigits[Math.min(pasted.length, 5)].focus();
  });
});

function getOtpValue() { return [...otpDigits].map(d => d.value).join(''); }

phoneVerifyBtn.addEventListener('click', verifyOtp);

async function verifyOtp() {
  const code = getOtpValue();
  if (code.length < 6) { showToast('Bitte gib alle 6 Ziffern ein.'); return; }
  if (!confirmationResult) { showToast('Sitzung abgelaufen. Bitte fordere einen neuen Code an.'); return; }
  setLoading(phoneVerifyBtn, true);
  hideToast();
  try {
    const cred = await confirmationResult.confirm(code);
    onAuthSuccess(cred.user);
  } catch (err) {
    showToast(friendlyError(err.code));
    otpDigits.forEach(d => { d.value = ''; d.classList.remove('filled'); });
    otpDigits[0].focus();
  } finally {
    setLoading(phoneVerifyBtn, false);
  }
}

// Resend OTP
resendOtpBtn.addEventListener('click', async () => {
  showStep('phone', '1');
  otpDigits.forEach(d => { d.value = ''; d.classList.remove('filled'); });
  confirmationResult = null;
  recaptchaVerifier.render();
  showToast('Gib deine Nummer erneut ein und löse das Captcha.', 'info');
});

/* ════════════════════════════════════════════════════════
   GOOGLE FLOW
   ════════════════════════════════════════════════════════ */
googleBtn.addEventListener('click', signInWithGoogle);

async function signInWithGoogle() {
  setLoading(googleBtn, true);
  hideToast();
  try {
    const provider = new firebase.auth.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const cred = await auth.signInWithPopup(provider);
    onAuthSuccess(cred.user);
  } catch (err) {
    if (err.code !== 'auth/popup-closed-by-user') showToast(friendlyError(err.code));
  } finally {
    setLoading(googleBtn, false);
  }
}

/* ════════════════════════════════════════════════════════
   STEP SWITCHER
   ════════════════════════════════════════════════════════ */
function showStep(panel, step) {
  const prefix = `step-${panel}-`;
  document.querySelectorAll(`[id^="${prefix}"]`).forEach(el => el.classList.add('hidden'));
  const target = q(step === '1' ? `step-${panel}-1` : `step-${panel}-${step}`);
  if (target) target.classList.remove('hidden');
  hideToast();
}
