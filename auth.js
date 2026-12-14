// Authentication UI. Credentials go directly to Supabase Auth over HTTPS and
// are never persisted by this app.

function switchTab(tab) {
  ['login', 'signup', 'recovery'].forEach(name => {
    const form = document.getElementById(name + 'Form');
    if (form) form.classList.toggle('hidden', name !== tab);
  });
  ['Login', 'Signup'].forEach(name => {
    const button = document.getElementById('tab' + name);
    if (button) button.classList.toggle('active', tab === name.toLowerCase());
  });
  clearMessages();
}

function clearMessages() {
  ['loginError', 'signupError', 'recoveryError'].forEach(id => {
    const element = document.getElementById(id);
    if (element) {
      element.textContent = '';
      element.style.color = '';
    }
  });
}

function showMessage(id, message, success) {
  const element = document.getElementById(id);
  if (!element) return;
  element.textContent = message;
  element.style.color = success ? 'var(--primary)' : '';
}

function togglePw(inputId, button) {
  const input = document.getElementById(inputId);
  input.type = input.type === 'password' ? 'text' : 'password';
  button.textContent = input.type === 'password' ? '🙈' : '👈';
}

function setLoading(buttonId, loading, label) {
  const button = document.getElementById(buttonId);
  if (loading) {
    button.disabled = true;
    button.innerHTML = '<span class="spinner"></span><span>' + label + '</span>';
  } else {
    button.disabled = false;
    button.innerHTML = '<span class="btn-label">' + label + '</span><span class="btn-ico">→</span>';
  }
}

async function handleLogin(event) {
  event.preventDefault();
  const email = document.getElementById('loginEmail').value.trim();
  const password = document.getElementById('loginPassword').value;
  clearMessages();
  if (!email || !password) return showMessage('loginError', 'Please fill in both fields.');
  if (password.length < 8) return showMessage('loginError', 'Use a password with at least 8 characters.');

  setLoading('loginBtn', true, 'Signing in...');
  try {
    await DB.login(email, password);
    window.location.replace('index.html');
  } catch (error) {
    showMessage('loginError', error.message || 'Unable to sign in. Please try again.');
    setLoading('loginBtn', false, 'Sign In');
  }
}

async function handleSignup(event) {
  event.preventDefault();
  clearMessages();
  const name = document.getElementById('signupName').value.trim();
  const title = document.getElementById('signupTitle').value.trim();
  const email = document.getElementById('signupEmail').value.trim();
  const password = document.getElementById('signupPassword').value;
  const location = document.getElementById('signupLocation').value.trim();
  let github = document.getElementById('signupGithub').value.trim();
  const experience = document.querySelector('input[name="exp"]:checked')?.value || 'Mid-level';

  if (github.includes('github.com/')) github = github.split('github.com/')[1].split('/')[0];
  github = github.replace('@', '');
  if (!name || !title || !email || !password) return showMessage('signupError', 'Please fill in all required fields.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return showMessage('signupError', 'Please enter a valid email address.');
  if (password.length < 8) return showMessage('signupError', 'Use a password with at least 8 characters.');

  setLoading('signupBtn', true, 'Creating account...');
  try {
    const result = await DB.signUp({ name, title, email, password, location, github, experience });
    if (result.requiresVerification) {
      showMessage('signupError', 'Check your inbox to verify your email, then return here to sign in.', true);
      setLoading('signupBtn', false, 'Create Account');
      return;
    }
    window.location.replace('index.html');
  } catch (error) {
    showMessage('signupError', error.message || 'Unable to create the account. Please try again.');
    setLoading('signupBtn', false, 'Create Account');
  }
}

async function requestPasswordReset() {
  const email = document.getElementById('loginEmail').value.trim();
  clearMessages();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return showMessage('loginError', 'Enter your email address above first.');
  }
  try {
    await DB.requestPasswordReset(email);
    showMessage('loginError', 'If an account exists for that email, a reset link is on its way.', true);
  } catch {
    showMessage('loginError', 'We could not request a reset right now. Please try again.');
  }
}

async function handlePasswordUpdate(event) {
  event.preventDefault();
  clearMessages();
  const password = document.getElementById('recoveryPassword').value;
  const confirmPassword = document.getElementById('recoveryPasswordConfirm').value;
  if (password.length < 8) return showMessage('recoveryError', 'Use a password with at least 8 characters.');
  if (password !== confirmPassword) return showMessage('recoveryError', 'The passwords do not match.');

  setLoading('recoveryBtn', true, 'Updating password...');
  try {
    await DB.updatePassword(password);
    showMessage('recoveryError', 'Password updated. Redirecting you to the app...', true);
    window.setTimeout(() => window.location.replace('index.html'), 900);
  } catch (error) {
    showMessage('recoveryError', error.message || 'Unable to update the password.');
    setLoading('recoveryBtn', false, 'Set New Password');
  }
}

async function initializeAuthPage() {
  let isRecovery = false;
  try {
    isRecovery = await DB.consumeRecoverySession();
    await DB.init();
  } catch (error) {
    showMessage('loginError', error.message || 'The app is not available right now.');
    ['loginBtn', 'signupBtn'].forEach(id => {
      const button = document.getElementById(id);
      if (button) button.disabled = true;
    });
    return;
  }
  if (isRecovery) {
    switchTab('recovery');
    return;
  }
  if (DB.getCurrentUser()) {
    window.location.replace('index.html');
    return;
  }
}
