// ============================================================
//  DevCollabHub — Advanced App Logic
//  - End-to-End Encrypted Messaging (AES-GCM 256-bit)
//  - Cloud Database Synchronization & Adapter
//  - Notification Center & Floating Real-time Popups
//  - Command Palette (Ctrl+K)
//  - Web Audio API Sound Synthesizer
//  - Swipe Rewind & Match Compatibility Score %
//  - Pair-Programming Call Room & Code Snippet Sharing
//  - Project Board Tabs & Applicant Review Dashboard
//  - Developer Profile Showcase & Digital ID Card Generator
// ============================================================

// ---- App State ----
let ME = null;                    // current logged-in user
let cardQueue = [];               // users to swipe on
let filteredSkill = '';
let filteredProjectTag = '';
let currentProjectTab = 'all';    // 'all' | 'my' | 'saved' | 'applied'
let currentChatPartnerId = null;
let currentChatUnsubscribe = null;
let currentProjectDetail = null;
let activeDrag = null;
let startX = 0, currentX = 0, currentY = 0;
let isDragging = false;
let isAudioMuted = localStorage.getItem('dch_audio_muted') === 'true';

// ============================================================
//  1. WEB AUDIO SYNTHESIZER ENGINE (Zero External Dependencies)
// ============================================================
const AudioEngine = {
  _ctx: null,

  _getCtx() {
    if (isAudioMuted) return null;
    if (!this._ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this._ctx = new AudioCtx();
    }
    if (this._ctx && this._ctx.state === 'suspended') {
      this._ctx.resume().catch(() => {});
    }
    return this._ctx;
  },

  playPass() {
    const ctx = this._getCtx();
    if (!ctx) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(220, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(110, ctx.currentTime + 0.15);
      gain.gain.setValueAtTime(0.12, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.15);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.16);
    } catch (e) {}
  },

  playLike() {
    const ctx = this._getCtx();
    if (!ctx) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(440, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.18);
      gain.gain.setValueAtTime(0.15, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.19);
    } catch (e) {}
  },

  playMatch() {
    const ctx = this._getCtx();
    if (!ctx) return;
    try {
      const notes = [523.25, 659.25, 783.99, 1046.50]; // C5, E5, G5, C6
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        const start = ctx.currentTime + i * 0.1;
        gain.gain.setValueAtTime(0.18, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.35);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.36);
      });
    } catch (e) {}
  },

  playPing() {
    const ctx = this._getCtx();
    if (!ctx) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      osc.frequency.setValueAtTime(1320, ctx.currentTime + 0.08);
      gain.gain.setValueAtTime(0.12, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.24);
    } catch (e) {}
  }
};

function toggleAudio() {
  isAudioMuted = !isAudioMuted;
  localStorage.setItem('dch_audio_muted', isAudioMuted);
  const btn = document.getElementById('soundToggleBtn');
  if (btn) {
    btn.textContent = isAudioMuted ? '🔇' : '🔊';
    btn.title = isAudioMuted ? 'Unmute Sound Effects' : 'Mute Sound Effects';
  }
  showToast(isAudioMuted ? '🔇 Audio muted' : '🔊 Audio enabled');
}

// ============================================================
//  2. INIT
// ============================================================
window.addEventListener('DOMContentLoaded', async () => {
  // Initialize DB layer
  try {
    await DB.init();
  } catch (error) {
    console.error(error);
    window.location.replace('auth.html');
    return;
  }

  // Auth guard
  ME = DB.getCurrentUser();
  if (!ME) {
    window.location.replace('auth.html');
    return;
  }

  DB.ensureAvatar(ME);

  // Initialize UI components
  initSoundButton();
  initNotifications();
  initCmdPalette();
  initUserStatus();

  applyProfileToUI();
  buildCardQueue();
  renderCards();
  renderMatches();
  renderProjects();
  renderChatList();
  renderNotificationsList();
  updateBadges();

  // ── Real-time match listener ──
  DB.listenToMatches(ME.id, (newMatchIds) => {
    newMatchIds.forEach((matchId) => {
      const dev = DB.getUser(matchId);
      if (dev) {
        DB.ensureAvatar(dev);
        triggerMatch(dev);
        renderMatches();
        renderChatList();
        updateBadges();
      }
    });
  });

  // Cross-tab fallback
  window.addEventListener('storage', (e) => {
    if (!ME) return;
    if (e.key === `dch_matches_${ME.id}`) {
      renderMatches();
      renderChatList();
      updateBadges();
    }
    if (e.key === `dch_notifications_${ME.id}`) {
      renderNotificationsList();
      updateBadges();
    }
  });
});

function initSoundButton() {
  const btn = document.getElementById('soundToggleBtn');
  if (btn) {
    btn.textContent = isAudioMuted ? '🔇' : '🔊';
  }
}

function initUserStatus() {
  const select = document.getElementById('userStatusSelect');
  if (select && ME) {
    select.value = ME.status || 'Available to Collab';
  }
}

function changeUserStatus(status) {
  if (!ME) return;
  ME.status = status;
  DB.setUserStatus(ME.id, status);
  showToast(`Status updated: ${status}`);
}

// ============================================================
//  3. NOTIFICATION CENTER & FLOATING REAL-TIME POPUPS
// ============================================================
function initNotifications() {
  // Request desktop notification permission if supported
  if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
    // Gentle request on first interaction
    document.addEventListener('click', () => {
      Notification.requestPermission().catch(() => {});
    }, { once: true });
  }

  // Listen to custom notification events
  window.addEventListener('dch_new_notification', (e) => {
    const notif = e.detail;
    if (notif && (!notif.targetUserId || notif.targetUserId === ME.id)) {
      showFloatingNotification(notif);
      renderNotificationsList();
      if (notif.type === 'request' || notif.type === 'match') renderChatList();
      updateBadges();
      AudioEngine.playPing();

      // Trigger native notification if document is hidden
      if (document.hidden && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        new Notification(notif.title, {
          body: notif.body,
          icon: notif.avatar || 'favicon.ico'
        });
      }
    }
  });
}

function showFloatingNotification(notif) {
  const container = document.getElementById('notificationPopupContainer');
  if (!container) return;

  const isRequest = notif.type === 'request' && notif.fromUserId;
  const sender = isRequest ? DB.getUser(notif.fromUserId) : null;
  const avatar = sender?.avatar || notif.avatar || DB.generateAvatar('🔔', '#3b82f6');

  const card = document.createElement('div');
  card.className = 'notif-popup-card';
  card.innerHTML = `
    <img src="${avatar}" class="notif-popup-avatar" alt="" />
    <div class="notif-popup-text">
      <div class="notif-popup-title">${escHtml(notif.title)}</div>
      <div class="notif-popup-desc">${escHtml(notif.body)}</div>
      ${isRequest ? `<div class="notif-popup-actions">
        <button class="notif-accept" data-act="accept">Accept</button>
        <button class="notif-decline" data-act="decline">Decline</button>
      </div>` : ''}
    </div>
  `;

  card.onclick = (event) => {
    const act = event.target?.dataset?.act;
    if (act && isRequest) {
      event.stopPropagation();
      respondToConnectionRequest(notif.fromUserId, act === 'accept');
      card.remove();
      return;
    }
    if (notif.link && !isRequest) handleNotificationLink(notif.link);
    card.remove();
  };

  container.appendChild(card);
  // Requests wait for an answer, so they stay longer than normal alerts.
  setTimeout(() => {
    card.style.opacity = '0';
    card.style.transform = 'translateX(60px)';
    setTimeout(() => card.remove(), 250);
  }, isRequest ? 20000 : 4500);
}

function handleNotificationLink(link) {
  if (link.startsWith('chat:')) {
    const devId = link.replace('chat:', '');
    openChatWithUser(devId);
  } else if (link.startsWith('request:')) {
    openDevDetailModalById(link.replace('request:', ''));
  } else if (link.startsWith('project:')) {
    showView('projects');
  }
}

function toggleNotificationsMenu(e) {
  if (e) e.stopPropagation();
  const menu = document.getElementById('notificationsMenu');
  if (!menu) return;
  const isShown = menu.style.display !== 'none';
  menu.style.display = isShown ? 'none' : 'block';

  if (!isShown) {
    document.addEventListener('click', closeNotificationsMenuOutside);
  }
}

function closeNotificationsMenuOutside(e) {
  const wrapper = document.getElementById('notifWrapper');
  if (wrapper && !wrapper.contains(e.target)) {
    const menu = document.getElementById('notificationsMenu');
    if (menu) menu.style.display = 'none';
    document.removeEventListener('click', closeNotificationsMenuOutside);
  }
}

function renderNotificationsList() {
  if (!ME) return;
  const listEl = document.getElementById('notificationsList');
  if (!listEl) return;

  const notifs = DB.getNotifications(ME.id);
  if (notifs.length === 0) {
    listEl.innerHTML = `<div class="notif-empty">✨ No new notifications. You are all caught up!</div>`;
    return;
  }

  listEl.innerHTML = notifs.map(n => {
    const isRequest = n.type === 'request' && !n.read && n.fromUserId;
    const sender = n.fromUserId ? DB.getUser(n.fromUserId) : null;
    return `
    <div class="notif-item ${!n.read ? 'unread' : ''}" onclick="handleNotificationClick('${n.id}', '${n.link || ''}')">
      <img src="${sender?.avatar || n.avatar || DB.generateAvatar('🔔', '#3b82f6')}" class="notif-item-avatar" alt="" />
      <div class="notif-item-content">
        <div class="notif-item-title">${escHtml(n.title)}</div>
        <div class="notif-item-body">${escHtml(n.body)}</div>
        <div class="notif-item-time">${timeAgo(n.ts || Date.now())}</div>
        ${isRequest ? `<div class="notif-item-actions">
          <button class="notif-accept" onclick="event.stopPropagation();respondToConnectionRequest('${n.fromUserId}', true)">Accept</button>
          <button class="notif-decline" onclick="event.stopPropagation();respondToConnectionRequest('${n.fromUserId}', false)">Decline</button>
        </div>` : ''}
      </div>
    </div>
  `;
  }).join('');
}

function handleNotificationClick(notifId, link) {
  // A request stays unread until the user accepts or declines it.
  if (!(link || '').startsWith('request:')) DB.markNotificationRead(notifId).catch(() => {});
  renderNotificationsList();
  updateBadges();

  const menu = document.getElementById('notificationsMenu');
  if (menu) menu.style.display = 'none';

  if (link) handleNotificationLink(link);
}

async function markAllNotificationsRead() {
  if (!ME) return;
  try {
    await DB.markAllNotificationsRead(ME.id);
  } catch {
    showToast('⚠️ Could not update notifications.');
    return;
  }
  renderNotificationsList();
  updateBadges();
  showToast('✅ Notifications marked as read');
}

async function respondToConnectionRequest(requesterId, accept) {
  if (!ME || !requesterId) return;
  const dev = DB.getUser(requesterId);
  const name = dev?.name || 'This developer';
  const menu = document.getElementById('notificationsMenu');
  if (menu) menu.style.display = 'none';

  try {
    await DB.respondToRequest(requesterId, accept);
  } catch (err) {
    showToast('⚠️ ' + err.message);
    return;
  }

  renderNotificationsList();
  renderChatList();
  renderMatches();
  buildCardQueue();
  renderCards();
  updateBadges();

  if (accept) {
    AudioEngine.playMatch();
    showToast('✅ You are now connected with ' + name);
  } else {
    showToast('Request from ' + name + ' declined.');
  }
}

// ============================================================
//  5. COMMAND PALETTE (Ctrl + K / ⌘ + K)
// ============================================================
let cmdSelectedIndex = 0;
let cmdCurrentResults = [];

function initCmdPalette() {
  window.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      openCmdPalette();
    }
  });
}

function openCmdPalette() {
  const palette = document.getElementById('cmdPalette');
  if (!palette) return;
  palette.style.display = 'flex';
  const input = document.getElementById('cmdInput');
  input.value = '';
  input.focus();
  handleCmdSearch('');
}

function closeCmdPalette() {
  const palette = document.getElementById('cmdPalette');
  if (palette) palette.style.display = 'none';
}

function handleCmdSearch(q) {
  const query = (q || '').trim().toLowerCase();
  const resultsContainer = document.getElementById('cmdResults');
  cmdCurrentResults = [];
  cmdSelectedIndex = 0;

  // Base actions
  const defaultActions = [
    { icon: '🔥', title: 'Discover Developers', desc: 'Jump to swipe view', action: () => showView('swipe') },
    { icon: '💚', title: 'View Matches', desc: 'Developers matched with you', action: () => showView('matches') },
    { icon: '🚀', title: 'Post a New Project', desc: 'Create a hackathon or startup board', action: () => showPostProject() },
    { icon: '💬', title: 'Open Encrypted Messages', desc: 'Real-time pair-programming chats', action: () => showView('messages') },
    { icon: '👤', title: 'My Profile & Portfolio', desc: 'Edit bio, skills, and showcase', action: () => showView('profile') },
    { icon: '🪪', title: 'Generate Developer ID Card', desc: 'Export shareable badge', action: () => openDevCardModal() },
    { icon: '🔊', title: 'Toggle Audio Effects', desc: isAudioMuted ? 'Currently muted' : 'Currently active', action: () => toggleAudio() },
  ];

  // Match developers
  const users = DB.getUsers().filter(u => u.id !== ME?.id);
  const matchedUsers = users.filter(u =>
    u.name.toLowerCase().includes(query) ||
    (u.skills || []).some(s => s.toLowerCase().includes(query)) ||
    (u.title || '').toLowerCase().includes(query)
  );

  // Match projects
  const projects = DB.getProjects();
  const matchedProjects = projects.filter(p =>
    (p.title || '').toLowerCase().includes(query) ||
    (p.description || '').toLowerCase().includes(query) ||
    (p.stack || []).some(s => s.toLowerCase().includes(query))
  );

  if (!query) {
    cmdCurrentResults = defaultActions;
  } else {
    matchedUsers.slice(0, 4).forEach(u => {
      cmdCurrentResults.push({
        icon: '👤',
        title: `${u.name} (${u.title || 'Dev'})`,
        desc: (u.skills || []).slice(0, 3).join(', '),
        action: () => openDevDetailModal(u)
      });
    });

    matchedProjects.slice(0, 3).forEach(p => {
      cmdCurrentResults.push({
        icon: '🚀',
        title: p.title,
        desc: `Project · ${p.type}`,
        action: () => openProjectDetail(p.id)
      });
    });

    defaultActions.filter(a => a.title.toLowerCase().includes(query)).forEach(a => {
      cmdCurrentResults.push(a);
    });
  }

  if (cmdCurrentResults.length === 0) {
    resultsContainer.innerHTML = `<div style="padding:20px; text-align:center; color:var(--text3); font-size:0.85rem">No matching commands or developers found.</div>`;
    return;
  }

  renderCmdItems();
}

function renderCmdItems() {
  const container = document.getElementById('cmdResults');
  container.innerHTML = cmdCurrentResults.map((item, idx) => `
    <div class="cmd-item ${idx === cmdSelectedIndex ? 'selected' : ''}" onclick="executeCmdIndex(${idx})">
      <span class="cmd-item-icon">${item.icon}</span>
      <span class="cmd-item-title">${escHtml(item.title)}</span>
      <span class="cmd-item-desc">${escHtml(item.desc)}</span>
    </div>
  `).join('');
}

function handleCmdKey(e) {
  if (e.key === 'Escape') {
    closeCmdPalette();
  } else if (e.key === 'ArrowDown') {
    e.preventDefault();
    cmdSelectedIndex = (cmdSelectedIndex + 1) % Math.max(1, cmdCurrentResults.length);
    renderCmdItems();
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    cmdSelectedIndex = (cmdSelectedIndex - 1 + cmdCurrentResults.length) % Math.max(1, cmdCurrentResults.length);
    renderCmdItems();
  } else if (e.key === 'Enter') {
    e.preventDefault();
    executeCmdIndex(cmdSelectedIndex);
  }
}

function executeCmdIndex(idx) {
  const item = cmdCurrentResults[idx];
  if (item && typeof item.action === 'function') {
    closeCmdPalette();
    item.action();
  }
}

// ============================================================
//  6. AI MATCH COMPATIBILITY & SWIPE ENGINE WITH REWIND
// ============================================================
function calculateCompatibility(userA, userB) {
  if (!userA || !userB) return 75;
  let score = 60;

  // 1. Overlapping Skills (up to +25)
  const skillsA = (userA.skills || []).map(s => s.toLowerCase());
  const skillsB = (userB.skills || []).map(s => s.toLowerCase());
  const overlap = skillsA.filter(s => skillsB.includes(s)).length;
  score += Math.min(overlap * 8, 25);

  // 2. Complementary Roles (up to +10)
  const lookingForA = (userA.lookingFor || []).map(r => r.toLowerCase());
  const titleB = (userB.title || '').toLowerCase();
  if (lookingForA.some(r => titleB.includes(r.split(' ')[0]))) {
    score += 10;
  }

  // 3. Availability Match (up to +5)
  if (userA.availability === userB.availability) {
    score += 5;
  }

  return Math.min(Math.max(score, 68), 99);
}

let nameSearchQuery = '';

function searchDevsByName(query) {
  nameSearchQuery = (query || '').toLowerCase().trim();
  buildCardQueue();
  renderCards();
}

function buildCardQueue(skillFilter) {
  filteredSkill = skillFilter !== undefined ? skillFilter : filteredSkill;
  let candidates = DB.getDiscoverUsers(ME.id);

  if (filteredSkill) {
    candidates = candidates.filter(u =>
      (u.skills || []).some(s => s.toLowerCase().includes(filteredSkill.toLowerCase()))
    );
  }

  if (nameSearchQuery) {
    candidates = candidates.filter(u =>
      (u.name || '').toLowerCase().includes(nameSearchQuery) ||
      (u.title || '').toLowerCase().includes(nameSearchQuery)
    );
  }

  cardQueue = candidates.map(u => DB.ensureAvatar(u));
}

function filterSkill(btn, skill) {
  document.querySelectorAll('#filterPills .pill').forEach(p => p.classList.remove('active'));
  btn.classList.add('active');
  buildCardQueue(skill);
  renderCards();
}

function renderCards() {
  const stack = document.getElementById('cardStack');
  const emptyState = document.getElementById('emptyState');
  const actions = document.getElementById('swipeActions');
  stack.innerHTML = '';

  const allOthers = DB.getDiscoverUsers(ME.id);

  if (cardQueue.length === 0) {
    stack.style.display = 'none';
    emptyState.style.display = 'flex';
    actions.style.display = 'none';

    if (allOthers.length === 0 && DB.getUsers().length <= 1) {
      document.getElementById('emptyIcon').textContent = '🌱';
      document.getElementById('emptyTitle').textContent = "You're the first here!";
      document.getElementById('emptyDesc').textContent = 'Invite other developers to join DevCollabHub. Once they sign up, they\'ll appear here for you to connect with.';
    } else if (cardQueue.length === 0 && filteredSkill) {
      document.getElementById('emptyIcon').textContent = '🔍';
      document.getElementById('emptyTitle').textContent = `No "${filteredSkill}" devs available`;
      document.getElementById('emptyDesc').textContent = 'Try a different skill filter or reset your swipes.';
    } else {
      document.getElementById('emptyIcon').textContent = '🎉';
      document.getElementById('emptyTitle').textContent = "You've seen everyone!";
      document.getElementById('emptyDesc').textContent = 'You\'ve swiped through all developers. Reset to start over or undo your last swipe.';
    }
    return;
  }

  stack.style.display = '';
  emptyState.style.display = 'none';
  actions.style.display = 'flex';

  cardQueue.slice(0, 3).forEach((dev, i) => {
    const card = createCard(dev, i);
    stack.appendChild(card);
  });

  attachSwipeListeners(stack.firstElementChild);
}

function createCard(dev, stackPos) {
  const card = document.createElement('div');
  card.className = 'swipe-card';
  card.dataset.id = dev.id;
  card.style.zIndex = 10 - stackPos;

  if (stackPos > 0) {
    card.style.transform = `scale(${1 - stackPos * 0.03}) translateY(${stackPos * 12}px)`;
    card.style.opacity = `${1 - stackPos * 0.15}`;
    card.style.transition = 'none';
  }

  const skills = (dev.skills || []).slice(0, 5);
  const lookingFor = dev.lookingFor || [];
  const compatScore = calculateCompatibility(ME, dev);

  card.innerHTML = `
    <div class="card-compat-badge">⚡ ${compatScore}% Match</div>
    <button class="card-quick-inspect" onclick="event.stopPropagation();openDevDetailModalById('${dev.id}')">🔍 Inspect</button>
    <div class="card-image-area" style="background: linear-gradient(135deg, ${dev.color || '#3b82f6'}22, ${dev.color || '#3b82f6'}08);">
      <img src="${dev.avatar}" alt="${dev.name}" class="card-avatar" />
      <div class="card-like-badge">CONNECT ✓</div>
      <div class="card-nope-badge">PASS ✕</div>
      <div class="card-super-badge">SUPER ⭐</div>
    </div>
    <div class="card-body" onclick="openDevDetailModalById('${dev.id}')">
      <div class="card-top-info">
        <div>
          <h2 class="card-name">${escHtml(dev.name)}</h2>
          <p class="card-title">${escHtml(dev.title)}</p>
          ${dev.status ? `<p style="font-size:0.75rem; color:var(--primary); margin-top:2px;">${escHtml(dev.status)}</p>` : ''}
          ${dev.location ? `<p class="card-location">📍 ${escHtml(dev.location)}</p>` : ''}
        </div>
        <div class="card-exp-badge">${dev.experience || 'Dev'}</div>
      </div>
      ${dev.bio ? `<p class="card-bio">${escHtml(dev.bio)}</p>` : '<p class="card-bio" style="color:var(--text3);font-style:italic">No bio yet.</p>'}
      ${skills.length ? `<div class="card-skills">
        ${skills.map(s => `<span class="skill-tag" style="background:${skillColor(s)}22;border-color:${skillColor(s)}55;color:${skillColor(s)}">${escHtml(s)}</span>`).join('')}
      </div>` : ''}
      ${lookingFor.length ? `<div class="card-looking">
        <span class="looking-label">Looking for:</span>
        ${lookingFor.slice(0,3).map(r => `<span class="looking-tag">${escHtml(r)}</span>`).join('')}
      </div>` : ''}
      <div class="card-footer">
        ${dev.github
          ? `<div style="width:100%" onclick="event.stopPropagation()">
               <a href="https://github.com/${encodeURIComponent(dev.github)}" target="_blank" class="github-link" style="display:block; margin-bottom: 6px;">🐙 github.com/${escHtml(dev.github)}</a>
               <a href="https://github.com/${encodeURIComponent(dev.github)}" target="_blank" style="display:block; width:100%;">
                 <img src="https://ghchart.rshah.org/3b82f6/${encodeURIComponent(dev.github)}" alt="GitHub Activity" style="width: 100%; height: 50px; object-fit: cover; object-position: left; border-radius: 6px; background: rgba(0,0,0,0.4); padding: 4px; pointer-events:none;" />
               </a>
             </div>`
          : `<span class="github-link" style="opacity:.4">🐙 No GitHub linked</span>`}
        <div class="card-stats" style="margin-top:auto">
          <span>🗓 Joined ${timeAgo(dev.joinedAt)}</span>
        </div>
      </div>
    </div>
  `;
  return card;
}

// Drag & Drop Swipe
function attachSwipeListeners(card) {
  if (!card) return;
  card.addEventListener('mousedown', dragStart);
  card.addEventListener('touchstart', dragStart, { passive: true });
  document.addEventListener('mousemove', dragMove);
  document.addEventListener('touchmove', dragMove, { passive: false });
  document.addEventListener('mouseup', dragEnd);
  document.addEventListener('touchend', dragEnd);
}

function dragStart(e) {
  if (e.target.tagName === 'A' || e.target.tagName === 'BUTTON') return;
  isDragging = true;
  activeDrag = e.currentTarget;
  startX = e.type === 'touchstart' ? e.touches[0].clientX : e.clientX;
  currentX = 0; currentY = 0;
  activeDrag.style.transition = 'none';
}

function dragMove(e) {
  if (!isDragging || !activeDrag) return;
  if (e.cancelable) e.preventDefault();
  const cx = (e.type === 'touchmove' ? e.touches[0].clientX : e.clientX) - startX;
  const cy = (e.type === 'touchmove' ? e.touches[0].clientY : e.clientY);
  currentX = cx; currentY = cy;
  activeDrag.style.transform = `translate(${cx}px, ${cy * 0.15}px) rotate(${cx * 0.07}deg)`;

  const like  = activeDrag.querySelector('.card-like-badge');
  const nope  = activeDrag.querySelector('.card-nope-badge');
  const sup   = activeDrag.querySelector('.card-super-badge');
  const t = 60;
  if (like) like.style.opacity = cx > t ? Math.min((cx - t) / 50, 1) : 0;
  if (nope) nope.style.opacity = cx < -t ? Math.min((-cx - t) / 50, 1) : 0;
  if (sup) sup.style.opacity  = 0;
}

function dragEnd() {
  if (!isDragging || !activeDrag) return;
  isDragging = false;
  const threshold = 110;
  if (currentX > threshold)       finalizeSwipe('right');
  else if (currentX < -threshold) finalizeSwipe('left');
  else {
    activeDrag.style.transition = 'transform 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275)';
    activeDrag.style.transform = '';
    activeDrag.querySelectorAll('.card-like-badge,.card-nope-badge,.card-super-badge')
      .forEach(el => el.style.opacity = 0);
    activeDrag = null;
  }
  document.removeEventListener('mousemove', dragMove);
  document.removeEventListener('touchmove', dragMove);
  document.removeEventListener('mouseup', dragEnd);
  document.removeEventListener('touchend', dragEnd);
}

function swipeCard(direction) {
  const card = document.querySelector('.swipe-card');
  if (!card) return;
  activeDrag = card;
  finalizeSwipe(direction);
}

async function finalizeSwipe(direction) {
  const card = activeDrag || document.querySelector('.swipe-card');
  if (!card) return;

  const devId = card.dataset.id;
  const dev = cardQueue.find(d => d.id === devId);
  if (!dev) { activeDrag = null; return; }

  // Sound feedback
  if (direction === 'left') AudioEngine.playPass();
  else if (direction === 'right' || direction === 'super') AudioEngine.playLike();

  const sw = window.innerWidth;
  const tx = direction === 'left' ? -sw * 1.5 : direction === 'right' ? sw * 1.5 : 0;
  const ty = direction === 'super' ? -window.innerHeight : -80;
  const rot = direction === 'left' ? -30 : direction === 'right' ? 30 : 0;

  card.style.transition = 'transform 0.5s ease, opacity 0.5s ease';
  card.style.transform = `translate(${tx}px, ${ty}px) rotate(${rot}deg)`;
  card.style.opacity = '0';

  document.removeEventListener('mousemove', dragMove);
  document.removeEventListener('touchmove', dragMove);
  document.removeEventListener('mouseup', dragEnd);
  document.removeEventListener('touchend', dragEnd);

  let isMatch = false;
  try {
    isMatch = await DB.recordSwipe(ME.id, devId, direction === 'super' ? 'super' : direction);
  } catch (err) {
    // Put the card back, so a failed swipe is not lost without a word.
    showToast('⚠️ ' + (err.message || 'Could not save your swipe.'));
    card.style.transition = 'transform 0.3s ease, opacity 0.3s ease';
    card.style.transform = '';
    card.style.opacity = '1';
    activeDrag = null;
    DB.refreshRemote().catch(() => {});
    return;
  }
  if (!isMatch && (direction === 'right' || direction === 'super')) {
    showToast('📨 Connection request sent to ' + dev.name);
  }

  const swipes = DB.getSwipes(ME.id);
  const likesEl = document.getElementById('statLikes');
  if (likesEl) likesEl.textContent = (swipes.right || []).length + (swipes.super || []).length;

  setTimeout(() => {
    card.remove();
    cardQueue.shift();
    activeDrag = null;
    if (isMatch) {
      AudioEngine.playMatch();
      triggerMatch(dev);
    }
    renderCards();
  }, 450);
}

async function rewindSwipe() {
  if (!ME) return;
  const restoredUser = await DB.rewindLastSwipe(ME.id);
  if (!restoredUser) {
    showToast('⚠️ No previous swipes to undo!');
    return;
  }

  DB.ensureAvatar(restoredUser);
  cardQueue.unshift(restoredUser);
  AudioEngine.playLike();
  renderCards();
  showToast(`↺ Restored ${restoredUser.name}!`);
}

function triggerMatch(dev) {
  document.getElementById('matchAvatar1').src = ME.avatar;
  document.getElementById('matchAvatar2').src = dev.avatar;
  document.getElementById('matchName').textContent = `You & ${dev.name}`;
  document.getElementById('matchDesc').textContent = `You both want to collaborate! Start an encrypted chat or live call now.`;
  document.getElementById('matchModal').classList.add('active');
  document.getElementById('statMatches').textContent = DB.getMatches(ME.id).length;
  updateBadges();
  launchConfetti();
}

function closeMatchModal() {
  document.getElementById('matchModal').classList.remove('active');
}

function goToChat() {
  closeMatchModal();
  showView('messages');
}

async function resetCards() {
  await DB.resetSwipes(ME.id);
  buildCardQueue();
  renderCards();
  showToast('🔄 Swipes reset!');
}

function shareApp() {
  const url = window.location.href.replace('index.html', 'auth.html');
  if (navigator.share) {
    navigator.share({ title: 'DevCollabHub', text: 'Join me on DevCollabHub — find developer partners!', url });
  } else {
    navigator.clipboard.writeText(url).then(() => showToast('🔗 Link copied! Share it with other developers.'));
  }
}

// ============================================================
//  7. DEVELOPER PROFILE QUICK VIEW MODAL
// ============================================================
function openDevDetailModalById(devId) {
  const dev = DB.getUser(devId);
  if (dev) openDevDetailModal(dev);
}

function openDevDetailModal(dev) {
  if (!dev) return;
  DB.ensureAvatar(dev);

  document.getElementById('devDetailName').textContent = dev.name;
  const compat = calculateCompatibility(ME, dev);
  const featured = dev.featuredProjects || [];

  document.getElementById('devDetailBody').innerHTML = `
    <div class="dev-detail-hero">
      <img src="${dev.avatar}" class="dev-detail-avatar" alt="${escHtml(dev.name)}" />
      <div>
        <h3 style="font-size:1.2rem; color:var(--text);">${escHtml(dev.name)}</h3>
        <p style="color:var(--primary); font-weight:600; font-size:0.9rem;">${escHtml(dev.title)}</p>
        <span class="card-compat-badge" style="position:static; display:inline-block; margin-top:6px;">⚡ ${compat}% Match</span>
        ${dev.status ? `<div style="font-size:0.8rem; color:var(--text2); margin-top:4px;">Status: <b>${escHtml(dev.status)}</b></div>` : ''}
      </div>
    </div>
    <div style="margin-top:16px;">
      <h4 style="color:var(--primary); font-size:0.9rem; margin-bottom:6px;">About</h4>
      <p style="color:var(--text2); font-size:0.88rem; line-height:1.5;">${escHtml(dev.bio || 'No bio provided.')}</p>
    </div>
    <div style="margin-top:14px;">
      <h4 style="color:var(--primary); font-size:0.9rem; margin-bottom:8px;">Skills & Tech Stack</h4>
      <div class="card-skills">
        ${(dev.skills || []).map(s => `<span class="skill-tag" style="background:${skillColor(s)}22;border-color:${skillColor(s)}55;color:${skillColor(s)}">${escHtml(s)}</span>`).join('')}
      </div>
    </div>
    ${featured.length > 0 ? `
      <div style="margin-top:16px;">
        <h4 style="color:var(--primary); font-size:0.9rem; margin-bottom:8px;">Featured Work</h4>
        <div style="display:flex; flex-direction:column; gap:8px;">
          ${featured.map(f => `
            <div style="background:var(--bg3); padding:10px; border-radius:8px; border:1px solid var(--border2);">
              <b style="color:var(--text);">${escHtml(f.title)}</b>
              <p style="font-size:0.8rem; color:var(--text2); margin:4px 0;">${escHtml(f.desc)}</p>
              <div style="font-size:0.75rem;">
                ${f.github ? `<a href="${f.github}" target="_blank" style="color:var(--primary); margin-right:10px;">GitHub Repo ↗</a>` : ''}
                ${f.demo ? `<a href="${f.demo}" target="_blank" style="color:var(--secondary);">Live Demo ↗</a>` : ''}
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    ` : ''}
    <div style="margin-top:14px;">
      <h4 style="color:var(--primary); font-size:0.9rem; margin-bottom:6px;">Looking For</h4>
      <p style="font-size:0.85rem; color:var(--text2);">${(dev.lookingFor || []).join(', ') || 'Any developers'}</p>
    </div>
  `;

  const actionBtn = document.getElementById('devDetailActionBtn');
  const isMatched = DB.getMatches(ME.id).includes(dev.id);

  if (isMatched) {
    actionBtn.textContent = '💬 Open Encrypted Chat';
    actionBtn.onclick = () => {
      closeDevDetailModal();
      openChatWithUser(dev.id);
    };
  } else {
    actionBtn.textContent = '🚀 Connect Now';
    actionBtn.onclick = () => {
      closeDevDetailModal();
      swipeCard('right');
    };
  }

  document.getElementById('devDetailModal').classList.add('active');
}

function closeDevDetailModal() {
  document.getElementById('devDetailModal').classList.remove('active');
}

// ============================================================
//  8. MATCHES VIEW
// ============================================================
function renderMatches() {
  const grid = document.getElementById('matchesGrid');
  if (!grid) return;
  const matchedUsers = DB.getMatchedUsers(ME.id);

  if (matchedUsers.length === 0) {
    grid.innerHTML = `
      <div class="empty-full">
        <div class="empty-icon">💚</div>
        <h2>No matches yet</h2>
        <p>Start swiping to find collaborators! When both of you swipe right, it's a match.</p>
        <button class="btn-primary" onclick="showView('swipe')">🔥 Discover Developers</button>
      </div>`;
    return;
  }

  grid.innerHTML = matchedUsers.map(dev => `
    <div class="match-card" onclick="openChatWithUser('${dev.id}')">
      <div class="match-card-img" style="background: linear-gradient(135deg, ${dev.color || '#3b82f6'}22, ${dev.color || '#3b82f6'}08)">
        <img src="${dev.avatar}" alt="${escHtml(dev.name)}" />
        <div class="online-indicator"></div>
      </div>
      <div class="match-card-info">
        <h3>${escHtml(dev.name)}</h3>
        <p>${escHtml(dev.title)}</p>
        <div class="match-skills">
          ${(dev.skills || []).slice(0, 3).map(s => `<span class="skill-tag-sm" style="color:${skillColor(s)}">${escHtml(s)}</span>`).join('')}
        </div>
        <button class="btn-message">💬 Encrypted Chat</button>
      </div>
    </div>
  `).join('');

  updateBadges();
}

function filterMatches(q) {
  const query = (q || '').toLowerCase();
  const matchedUsers = DB.getMatchedUsers(ME.id).filter(u =>
    u.name.toLowerCase().includes(query) ||
    (u.skills || []).some(s => s.toLowerCase().includes(query))
  );

  const grid = document.getElementById('matchesGrid');
  if (matchedUsers.length === 0) {
    grid.innerHTML = `<div style="grid-column:1/-1; text-align:center; color:var(--text3); padding:40px;">No matching collaborators found.</div>`;
    return;
  }

  grid.innerHTML = matchedUsers.map(dev => `
    <div class="match-card" onclick="openChatWithUser('${dev.id}')">
      <div class="match-card-img">
        <img src="${dev.avatar}" alt="${escHtml(dev.name)}" />
      </div>
      <div class="match-card-info">
        <h3>${escHtml(dev.name)}</h3>
        <p>${escHtml(dev.title)}</p>
        <button class="btn-message">💬 Encrypted Chat</button>
      </div>
    </div>
  `).join('');
}

// ============================================================
//  9. PROJECT BOARD (Tabs, Bookmarks, Applicant Management)
// ============================================================
function switchProjectTab(tab) {
  currentProjectTab = tab;
  document.querySelectorAll('.project-board-tabs .p-tab').forEach(b => {
    b.classList.toggle('active', b.dataset.tab === tab);
  });
  renderProjects();
}

function renderProjects() {
  const grid = document.getElementById('projectsGrid');
  if (!grid) return;

  const search = (document.getElementById('projectSearch')?.value || '').toLowerCase();
  let projs = DB.getProjects();

  // Multi-tab filtering
  if (currentProjectTab === 'my') {
    projs = projs.filter(p => p.ownerId === ME.id);
  } else if (currentProjectTab === 'saved') {
    const bookmarkedIds = DB.getBookmarkedProjectIds(ME.id);
    projs = projs.filter(p => bookmarkedIds.includes(p.id));
  } else if (currentProjectTab === 'applied') {
    projs = projs.filter(p => (p.applications || []).some(application => application.applicantId === ME.id));
  }

  if (filteredProjectTag) projs = projs.filter(p => p.type === filteredProjectTag);
  if (search) projs = projs.filter(p =>
    (p.title || '').toLowerCase().includes(search) ||
    (p.description || '').toLowerCase().includes(search) ||
    (p.stack || []).some(s => s.toLowerCase().includes(search))
  );

  if (projs.length === 0) {
    grid.innerHTML = `
      <div class="empty-full" style="grid-column:1/-1">
        <div class="empty-icon">🚀</div>
        <h2>No projects in this view</h2>
        <p>Try switching tabs or be the first to post a new collaboration project!</p>
        <button class="btn-primary" onclick="showPostProject()">+ Post Project</button>
      </div>`;
    return;
  }

  const bookmarkedIds = DB.getBookmarkedProjectIds(ME.id);

  grid.innerHTML = projs.map(p => {
    const owner = DB.getUser(p.ownerId);
    const isOwner = p.ownerId === ME.id;
    const isBookmarked = bookmarkedIds.includes(p.id);
    const capacity = p.capacity || 4;
    const joined = Math.min((p.applicants || []).length, capacity);
    const pct = Math.round((joined / capacity) * 100);

    return `
      <div class="project-card" onclick="openProjectDetail('${p.id}')">
        <div class="project-card-header">
          <div class="project-owner-info">
            <img src="${owner?.avatar || DB.generateAvatar('??', '#3b82f6')}" alt="${escHtml(p.owner)}" class="project-owner-avatar" />
            <div>
              <span class="project-owner-name">${escHtml(p.owner)}${isOwner ? ' <span style="color:var(--primary);font-size:.7rem">(you)</span>' : ''}</span>
              <span class="project-type-badge ${p.type}">${p.type}</span>
            </div>
          </div>
          <button class="btn-bookmark ${isBookmarked ? 'bookmarked' : ''}" onclick="event.stopPropagation();toggleBookmark('${p.id}')" title="Bookmark project">
            ${isBookmarked ? '⭐' : '☆'}
          </button>
        </div>
        <h3 class="project-title">${escHtml(p.title)}</h3>
        <p class="project-desc">${escHtml((p.description || '').slice(0, 110))}${(p.description || '').length > 110 ? '...' : ''}</p>
        <div class="project-stack">
          ${(p.stack || []).slice(0, 4).map(s => `<span class="skill-tag" style="background:${skillColor(s)}22;border-color:${skillColor(s)}55;color:${skillColor(s)}">${escHtml(s)}</span>`).join('')}
        </div>
        <div class="project-team-capacity">
          <span>👥 Team Fill: ${joined}/${capacity}</span>
          <div class="capacity-bar"><div class="capacity-fill" style="width:${pct}%"></div></div>
        </div>
        <div class="project-card-footer">
          <div class="project-github-stats">
            <span>👥 ${(p.applicants || []).length} applied</span>
            <span>🗓 ${timeAgo(p.createdAt)}</span>
          </div>
          ${isOwner
            ? `<button class="btn-secondary" style="font-size:0.75rem; padding:4px 8px;" onclick="event.stopPropagation();openApplicantsModal('${p.id}')">📋 Applicants (${(p.applicants||[]).length})</button>`
            : `<button class="btn-apply" onclick="event.stopPropagation();openProjectDetail('${p.id}')">Apply →</button>`
          }
        </div>
      </div>
    `;
  }).join('');
}

function filterProjects() { renderProjects(); }

function filterProjectTag(btn, tag) {
  document.querySelectorAll('.project-filters .pill').forEach(p => p.classList.remove('active'));
  btn.classList.add('active');
  filteredProjectTag = tag;
  renderProjects();
}

async function toggleBookmark(projectId) {
  try {
    const newState = await DB.toggleBookmarkProject(ME.id, projectId);
    renderProjects();
    showToast(newState ? '⭐ Project saved to bookmarks!' : 'Project removed from bookmarks');
  } catch (err) {
    showToast('⚠️ Could not update the bookmark.');
  }
}

function openProjectDetail(id) {
  const p = DB.getProjects().find(x => x.id === id);
  if (!p) return;
  currentProjectDetail = p;
  const isOwner = p.ownerId === ME.id;
  document.getElementById('pdTitle').textContent = p.title;
  const owner = DB.getUser(p.ownerId);

  document.getElementById('pdBody').innerHTML = `
    <div class="pd-owner-row">
      <img src="${owner?.avatar || ''}" class="project-owner-avatar" />
      <div><strong>${escHtml(p.owner)}</strong><span class="project-type-badge ${p.type}" style="margin-left:8px">${p.type}</span></div>
    </div>
    <p style="margin:16px 0;line-height:1.7;color:var(--text2)">${escHtml(p.description)}</p>
    <div style="margin-bottom:16px">
      <h4 style="color:var(--primary);margin-bottom:8px">Tech Stack</h4>
      <div class="project-stack">${(p.stack||[]).map(s=>`<span class="skill-tag" style="background:${skillColor(s)}22;border-color:${skillColor(s)}55;color:${skillColor(s)}">${escHtml(s)}</span>`).join('')}</div>
    </div>
    <div style="margin-bottom:16px">
      <h4 style="color:var(--primary);margin-bottom:8px">Roles Needed</h4>
      <div>${(p.rolesNeeded||[]).map(r=>`<span class="role-tag">${escHtml(r)}</span>`).join('')}</div>
    </div>
    <div class="pd-stats">
      <div class="pd-stat"><span>👥</span><span>${(p.applicants||[]).length}</span><label>Applicants</label></div>
      <div class="pd-stat"><span>🗓</span><span>${timeAgo(p.createdAt)}</span><label>Posted</label></div>
    </div>
    ${p.github ? `<a href="${p.github}" target="_blank" class="github-link" style="margin-top:12px;display:inline-block">🐙 View on GitHub</a>` : ''}
    ${isOwner ? `<div style="margin-top:16px;"><button class="btn-secondary" onclick="closeProjectDetailModal();openApplicantsModal('${p.id}')">📋 Review & Accept Applicants (${(p.applicants||[]).length})</button></div>` : ''}
  `;

  document.getElementById('pdApplyBtn').style.display = isOwner ? 'none' : '';
  document.getElementById('projectDetailModal').classList.add('active');
}

function closeProjectDetailModal() {
  document.getElementById('projectDetailModal').classList.remove('active');
  currentProjectDetail = null;
}

async function applyToProject() {
  if (!currentProjectDetail) return;
  try {
    await DB.applyToProject(currentProjectDetail.id);
    closeProjectDetailModal();
    showToast('🙋 Application submitted! The owner has been notified.');
    renderProjects();
  } catch (err) {
    showToast('ℹ️ ' + err.message);
  }
}

function showPostProject() {
  document.getElementById('projectModal').classList.add('active');
}

function closeProjectModal() {
  document.getElementById('projectModal').classList.remove('active');
}

async function submitProject() {
  const name     = document.getElementById('projName').value.trim();
  const desc     = document.getElementById('projDesc').value.trim();
  const stack    = document.getElementById('projStack').value.trim().split(',').map(s=>s.trim()).filter(Boolean);
  const roles    = document.getElementById('projRoles').value.trim().split(',').map(s=>s.trim()).filter(Boolean);
  const type     = document.getElementById('projType').value;
  const capacity = parseInt(document.getElementById('projCapacity').value, 10) || 4;
  const gh       = document.getElementById('projGithub').value.trim();

  if (!name || !desc) { showToast('⚠️ Project name and description are required.'); return; }

  const proj = {
    id: DB.uuid(),
    ownerId: ME.id,
    owner: ME.name,
    title: name,
    description: desc,
    stack,
    rolesNeeded: roles,
    type,
    capacity,
    github: gh || null,
    applicants: [],
    applicantStatuses: {},
    createdAt: Date.now(),
  };

  try {
    await DB.saveProject(proj);
  } catch (err) {
    showToast('⚠️ Could not publish the project. Please try again.');
    return;
  }
  ME.projects = (ME.projects || 0) + 1;
  DB.saveUserProfile(ME);

  const statsEl = document.getElementById('statProjects');
  if (statsEl) statsEl.textContent = ME.projects;

  closeProjectModal();
  renderProjects();
  showToast('🚀 Project board published!');

  ['projName','projDesc','projStack','projRoles','projGithub'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
}

// Applicant Management Modal
function openApplicantsModal(projectId) {
  const proj = DB.getProjects().find(p => p.id === projectId);
  if (!proj) return;

  document.getElementById('applicantsModalTitle').textContent = `Applicants for "${proj.title}"`;
  const body = document.getElementById('applicantsModalBody');
  const applicants = proj.applications || [];

  if (applicants.length === 0) {
    body.innerHTML = `<div style="padding:24px; text-align:center; color:var(--text3);">No developers have applied yet. Share your project link to find teammates!</div>`;
  } else {
    body.innerHTML = applicants.map(applicant => {
      const name = applicant.name;
      const applicantId = applicant.applicantId;
      const status = applicant.status || 'Pending';
      return `
        <div style="display:flex; justify-content:space-between; align-items:center; padding:12px; border-bottom:1px solid var(--border); background:var(--bg3); border-radius:8px; margin-bottom:8px;">
          <div>
            <b>${escHtml(name)}</b>
            <span style="font-size:0.75rem; margin-left:8px; padding:2px 8px; border-radius:100px; background:${status === 'Accepted' ? 'rgba(0,232,85,0.2)' : status === 'Declined' ? 'rgba(255,58,58,0.2)' : 'rgba(255,215,0,0.2)'}; color:${status === 'Accepted' ? 'var(--primary)' : status === 'Declined' ? 'var(--danger)' : '#ffd700'}">${status}</span>
          </div>
          <div style="display:flex; gap:6px;">
            <button class="btn-secondary" style="font-size:0.72rem; padding:4px 8px;" onclick="setApplicantStatus('${proj.id}', '${applicantId}', 'Accepted')">Accept ✓</button>
            <button class="btn-secondary" style="font-size:0.72rem; padding:4px 8px; color:var(--danger);" onclick="setApplicantStatus('${proj.id}', '${applicantId}', 'Declined')">Decline ✕</button>
          </div>
        </div>
      `;
    }).join('');
  }

  document.getElementById('applicantsModal').classList.add('active');
}

function closeApplicantsModal() {
  document.getElementById('applicantsModal').classList.remove('active');
}

async function setApplicantStatus(projectId, applicantId, status) {
  try {
    await DB.updateApplicantStatus(projectId, applicantId, status);
    openApplicantsModal(projectId);
    showToast('Application ' + status.toLowerCase() + '.');
  } catch (err) {
    showToast('⚠️ Could not update the application.');
  }
}

// ============================================================
//  10. END-TO-END ENCRYPTED MESSAGES & COLLAB TOOLS
// ============================================================
function connectionRequestsHtml() {
  const requests = DB.getConnectionRequests(ME.id);
  if (requests.length === 0) return '';

  return `
    <div class="chat-requests">
      <div class="chat-requests-title">Connection requests <span>${requests.length}</span></div>
      ${requests.map(dev => `
        <div class="chat-request-item">
          <img src="${dev.avatar}" class="chat-item-avatar" alt="${escHtml(dev.name)}" />
          <div class="chat-request-info">
            <strong>${escHtml(dev.name)}</strong>
            <span>${escHtml(dev.title || 'Developer')} wants to connect</span>
            <div class="chat-request-actions">
              <button class="notif-accept" onclick="respondToConnectionRequest('${dev.id}', true)">Accept</button>
              <button class="notif-decline" onclick="respondToConnectionRequest('${dev.id}', false)">Decline</button>
            </div>
          </div>
        </div>
      `).join('')}
    </div>`;
}

function renderChatList() {
  const container = document.getElementById('chatItems');
  if (!container) return;
  const matchedUsers = DB.getMatchedUsers(ME.id);
  const requestsHtml = connectionRequestsHtml();

  if (matchedUsers.length === 0) {
    container.innerHTML = requestsHtml + `<div style="padding:24px;text-align:center;color:var(--text3);font-size:.85rem">
      No matches yet. Swipe to connect!<br><br>
      <button class="btn-primary" style="font-size:.8rem;padding:8px 16px" onclick="showView('swipe')">Discover Devs</button>
    </div>`;
    return;
  }

  container.innerHTML = requestsHtml + matchedUsers.map(dev => {
    const msgs = DB.getMessages(ME.id, dev.id);
    const last = msgs[msgs.length - 1];
    const unread = msgs.filter(m => m.from !== ME.id && !m.read).length;
    const isActive = currentChatPartnerId === dev.id;

    return `
      <div class="chat-item ${isActive ? 'active' : ''}" onclick="openChat('${dev.id}')">
        <div class="chat-item-avatar-wrapper">
          <img src="${dev.avatar}" class="chat-item-avatar" alt="${escHtml(dev.name)}" />
          <div class="chat-item-online"></div>
        </div>
        <div class="chat-item-info">
          <div class="chat-item-name-row">
            <span class="chat-item-name">${escHtml(dev.name)}</span>
            <span class="chat-item-time">${last ? last.time : 'New'}</span>
          </div>
          <div class="chat-item-preview-row">
            <span class="chat-item-preview">
              ${last ? (last.from === ME.id ? '✓ ' : '') + escHtml((last.decryptedText || '🔒 Encrypted message').slice(0, 36)) + ((last.decryptedText || '').length > 36 ? '...' : '') : '🎉 Encrypted match!'}
            </span>
            ${unread > 0 ? `<span class="chat-item-unread">${unread}</span>` : ''}
          </div>
        </div>
      </div>
    `;
  }).join('');
}

function filterChats(q) {
  const matchedUsers = DB.getMatchedUsers(ME.id);
  const filtered = q ? matchedUsers.filter(u => u.name.toLowerCase().includes(q.toLowerCase())) : matchedUsers;
  const container = document.getElementById('chatItems');
  if (!container) return;

  container.innerHTML = filtered.map(dev => `
    <div class="chat-item" onclick="openChat('${dev.id}')">
      <img src="${dev.avatar}" class="chat-item-avatar" alt="${escHtml(dev.name)}" />
      <div class="chat-item-info">
        <span class="chat-item-name">${escHtml(dev.name)}</span>
      </div>
    </div>
  `).join('');
}

function openChat(devId) {
  if (currentChatUnsubscribe) {
    currentChatUnsubscribe();
    currentChatUnsubscribe = null;
  }

  currentChatPartnerId = devId;
  const dev = DB.getUser(devId);
  if (!dev) return;
  DB.ensureAvatar(dev);

  const layout = document.querySelector('.messages-layout');
  if (layout) layout.classList.add('chat-active');

  const panel = document.getElementById('chatPanel');
  panel.innerHTML = `
    <div class="chat-header">
      <button class="chat-back-btn" onclick="closeMobileChat()" title="Back to conversations">←</button>
      <img src="${dev.avatar}" alt="${escHtml(dev.name)}" class="chat-header-avatar" />
      <div class="chat-header-info">
        <div style="display:flex; align-items:center; gap:8px;">
          <h3>${escHtml(dev.name)}</h3>
          <span class="security-badge-sm" title="End-to-End Encrypted with AES-GCM (256-bit)">🔒 E2EE</span>
        </div>
        <p class="chat-header-status"><span class="online-dot-sm"></span> ${escHtml(dev.status || 'Active on DevCollabHub')}</p>
      </div>
      <div class="chat-header-actions" style="display:flex; gap:8px;">
        <button class="chat-tool-btn" onclick="openCallModal('${dev.id}')" title="Start Live Pair-Programming Room">📹 Pair Collab</button>
        ${dev.github ? `<button class="icon-btn" title="GitHub" onclick="window.open('https://github.com/${encodeURIComponent(dev.github)}','_blank')">🐙</button>` : ''}
      </div>
    </div>

    <!-- Icebreaker Prompts -->
    <div class="chat-icebreakers">
      <button class="icebreaker-pill" onclick="sendIcebreaker('🚀 Hey! Want to team up and build a project together?')">🚀 Team Up</button>
      <button class="icebreaker-pill" onclick="sendIcebreaker('💡 What tech stack are you most excited to build with?')">💡 Favorite Stack</button>
      <button class="icebreaker-pill" onclick="sendIcebreaker('🐙 Loved your profile! Let us connect on GitHub.')">🐙 GitHub Connect</button>
    </div>

    <div class="chat-messages" id="chatMessages">
      <div style="text-align:center; padding:20px; color:var(--text3);">Decrypting secure messages...</div>
    </div>

    <div class="chat-input-area">
      <button class="chat-tool-btn" onclick="openCodeSnippetModal()" title="Share Code Snippet">💻 &lt;/&gt;</button>
      <input type="text" id="msgInput" placeholder="Type an encrypted message (AES-GCM)..." class="msg-input"
        onkeydown="if(event.key==='Enter')sendMessage('${devId}')" />
      <button class="send-btn" onclick="sendMessage('${devId}')">➤</button>
    </div>
  `;

  DB.markMessagesAsRead(ME.id, devId)
    .then(changed => { if (changed) updateBadges(); })
    .catch(() => {});

  loadDecryptedMessages(devId);
  renderChatList();

  // Real-time listener
  currentChatUnsubscribe = DB.listenToMessages(ME.id, devId, () => {
    if (currentChatPartnerId !== devId) return;
    DB.markMessagesAsRead(ME.id, devId).catch(() => {});
    updateBadges();
    loadDecryptedMessages(devId);
    renderChatList();
  });
}

function closeMobileChat() {
  const layout = document.querySelector('.messages-layout');
  if (layout) layout.classList.remove('chat-active');
  currentChatPartnerId = null;
  if (currentChatUnsubscribe) {
    currentChatUnsubscribe();
    currentChatUnsubscribe = null;
  }
}

async function loadDecryptedMessages(devId) {
  const msgs = DB.getMessages(ME.id, devId);
  const chatMsgs = document.getElementById('chatMessages');
  if (!chatMsgs) return;

  if (msgs.length === 0) {
    chatMsgs.innerHTML = `<div class="chat-match-banner">🎉 You matched! Send an end-to-end encrypted message 👋</div>`;
    return;
  }

  const rendered = await Promise.all(msgs.map(async m => {
    const plainText = await DB.decryptMessage(m, ME.id, devId);
    return `
      <div class="msg ${m.from === ME.id ? 'msg-me' : 'msg-them'}">
        <div class="msg-bubble">
          ${escHtml(plainText)}
          ${m.decryptedSnippet ? `
            <div class="msg-code-block">
              <div class="msg-code-header">
                <span>💻 ${escHtml(m.decryptedSnippet.lang || 'code')} ${m.decryptedSnippet.title ? '· ' + escHtml(m.decryptedSnippet.title) : ''}</span>
                <button class="msg-code-copy" onclick="copySnippetCode(this, '${encodeURIComponent(m.decryptedSnippet.code)}')">Copy Code</button>
              </div>
              <pre class="msg-code-content"><code>${escHtml(m.decryptedSnippet.code)}</code></pre>
            </div>
          ` : ''}
        </div>
        <div class="msg-time">
          <span>${m.time}</span>
          ${m.isEncrypted ? '<span title="AES-256 Encrypted">🔒</span>' : ''}
        </div>
      </div>
    `;
  }));

  chatMsgs.innerHTML = rendered.join('');
  scrollChatBottom();
}

function openChatWithUser(devId) {
  showView('messages');
  setTimeout(() => openChat(devId), 50);
}

function scrollChatBottom() {
  setTimeout(() => {
    const el = document.getElementById('chatMessages');
    if (el) el.scrollTop = el.scrollHeight;
  }, 60);
}

async function sendMessage(devId, snippet = null) {
  const input = document.getElementById('msgInput');
  const text = snippet ? (snippet.title || 'Shared a code snippet') : input.value.trim();
  if (!text && !snippet) return;
  if (input) input.value = '';

  await DB.addMessage(ME.id, devId, text, snippet);
  AudioEngine.playPing();

  await loadDecryptedMessages(devId);
  renderChatList();
}

function sendIcebreaker(text) {
  if (!currentChatPartnerId) return;
  sendMessage(currentChatPartnerId);
  const input = document.getElementById('msgInput');
  if (input) {
    input.value = text;
    sendMessage(currentChatPartnerId);
  }
}

// Code Snippet Sharing Modal
function openCodeSnippetModal() {
  document.getElementById('codeSnippetModal').classList.add('active');
}
function closeCodeSnippetModal() {
  document.getElementById('codeSnippetModal').classList.remove('active');
}
function sendCodeSnippet() {
  if (!currentChatPartnerId) {
    showToast('⚠️ Open a conversation first.');
    return;
  }
  const lang = document.getElementById('snippetLang').value;
  const title = document.getElementById('snippetTitle').value.trim();
  const code = document.getElementById('snippetCode').value;

  if (!code.trim()) {
    showToast('⚠️ Code cannot be empty.');
    return;
  }

  sendMessage(currentChatPartnerId, { lang, title, code });
  closeCodeSnippetModal();
  document.getElementById('snippetCode').value = '';
  document.getElementById('snippetTitle').value = '';
}

function copySnippetCode(btn, encodedCode) {
  const code = decodeURIComponent(encodedCode);
  navigator.clipboard.writeText(code).then(() => {
    btn.textContent = 'Copied! ✓';
    setTimeout(() => { btn.textContent = 'Copy Code'; }, 1800);
  });
}

// Live Pair-Programming Call Room Modal
function openCallModal(devId) {
  const dev = DB.getUser(devId);
  if (!dev) return;

  document.getElementById('callMyAvatar').src = ME.avatar;
  document.getElementById('callMyName').textContent = `${ME.name} (You)`;
  document.getElementById('callTheirAvatar').src = dev.avatar;
  document.getElementById('callTheirName').textContent = dev.name;
  document.getElementById('callPartnerTitle').textContent = `Pair Room with ${dev.name}`;

  document.getElementById('scratchpadCode').value = `// Welcome to the Live Pair-Programming Room!\n// Collaborating with ${dev.name}\n\nfunction solveProblem() {\n  console.log("Building something awesome together!");\n}\n`;

  document.getElementById('callModal').classList.add('active');
  AudioEngine.playPing();
}

function closeCallModal() {
  document.getElementById('callModal').classList.remove('active');
}

function toggleCallMic() {
  const btn = document.getElementById('callMicBtn');
  if (btn.textContent.includes('Mute')) {
    btn.textContent = '🔇 Unmute Mic';
    showToast('Microphone muted');
  } else {
    btn.textContent = '🎤 Mute Mic';
    showToast('Microphone active');
  }
}

function toggleCallCam() {
  const btn = document.getElementById('callCamBtn');
  showToast('📹 Camera feed toggled');
}

function copyScratchpadCode() {
  const code = document.getElementById('scratchpadCode').value;
  navigator.clipboard.writeText(code).then(() => showToast('📋 Scratchpad code copied!'));
}

// ============================================================
//  11. DEVELOPER PROFILE & SHOWCASE
// ============================================================
function applyProfileToUI() {
  document.getElementById('profileName').textContent    = ME.name;
  document.getElementById('profileTitle').textContent   = ME.title;
  document.getElementById('profileEmail').textContent   = ME.email;
  document.getElementById('profileBio').value           = ME.bio || '';
  document.getElementById('githubInput').value          = ME.github ? `https://github.com/${ME.github}` : '';
  document.getElementById('profileWebsite').value        = ME.website || '';
  document.getElementById('profileLinkedin').value       = ME.linkedin || '';
  document.getElementById('profileAvatar').src          = ME.avatar;
  document.getElementById('navAvatar').src              = ME.avatar;
  document.getElementById('statMatches').textContent    = DB.getMatches(ME.id).length;
  document.getElementById('statLikes').textContent      = DB.getSwipes(ME.id).right.length + DB.getSwipes(ME.id).super.length;
  document.getElementById('statProjects').textContent   = DB.getProjects().filter(p => p.ownerId === ME.id).length;

  const lf = ME.lookingFor || [];
  [['lf-frontend','Frontend Dev'],['lf-backend','Backend Dev'],['lf-ml','AI/ML Engineer'],
   ['lf-design','UI/UX Designer'],['lf-devops','DevOps Engineer'],['lf-mobile','Mobile Dev'],
   ['lf-cofounder','Co-founder'],['lf-mentor','Mentor']].forEach(([id, label]) => {
    const el = document.getElementById(id);
    if (el) el.checked = lf.includes(label);
  });

  const avail = ME.availability || 'Flexible';
  const radio = document.querySelector(`input[name="avail"][value="${avail}"]`);
  if (radio) radio.checked = true;

  // Auto-fetch GitHub stats if username exists and hasn't loaded yet
  if (ME.github) {
    const ghStats = document.getElementById('githubStats');
    if (ghStats && !ghStats.querySelector('.github-user-card')) {
      loadGitHubStats();
    }
  }

  renderProfileSkills();
  renderFeaturedProjects();
  updateCompletionBar();
}

function updateCompletionBar() {
  const fields = [
    !!ME.name, !!ME.title, !!ME.bio, !!ME.github,
    ME.skills?.length > 0, ME.lookingFor?.length > 0,
    ME.featuredProjects?.length > 0, ME.avatar && !ME.avatar.startsWith('data:image/png'),
  ];
  const done = fields.filter(Boolean).length;
  const pct = Math.round((done / fields.length) * 100);

  document.getElementById('completionPct').textContent = pct + '%';
  document.getElementById('completionFill').style.width = pct + '%';
  document.getElementById('completionFill').style.background =
    pct < 40 ? '#ff4444' : pct < 70 ? '#ffd700' : 'var(--primary)';

  const hints = [];
  if (!ME.bio) hints.push('add a bio');
  if (!ME.github) hints.push('link your GitHub');
  if (!ME.skills?.length) hints.push('add your skills');
  if (!ME.featuredProjects?.length) hints.push('pin a featured project');
  document.getElementById('completionHint').textContent =
    hints.length ? '💡 Tip to improve: ' + hints.slice(0, 2).join(', ') : '✅ Profile fully optimized!';
}

async function saveProfile() {
  ME.name         = document.getElementById('profileName').textContent.trim();
  ME.title        = document.getElementById('profileTitle').textContent.trim();
  ME.bio          = document.getElementById('profileBio').value;
  ME.website      = document.getElementById('profileWebsite').value.trim();
  ME.linkedin     = document.getElementById('profileLinkedin').value.trim();

  let ghUrl = document.getElementById('githubInput').value.trim();
  if (ghUrl.includes('github.com/')) ghUrl = ghUrl.split('github.com/')[1].split('/')[0];
  ME.github       = ghUrl.replace('@', '');
  ME.availability = document.querySelector('input[name="avail"]:checked')?.value || 'Flexible';

  ME.lookingFor = [];
  [['lf-frontend','Frontend Dev'],['lf-backend','Backend Dev'],['lf-ml','AI/ML Engineer'],
   ['lf-design','UI/UX Designer'],['lf-devops','DevOps Engineer'],['lf-mobile','Mobile Dev'],
   ['lf-cofounder','Co-founder'],['lf-mentor','Mentor']].forEach(([id, label]) => {
    if (document.getElementById(id)?.checked) ME.lookingFor.push(label);
  });

  ME.initials = ME.name.split(' ').filter(Boolean).map(w => w[0]).slice(0, 2).join('').toUpperCase();
  if (!ME.avatarCustom) ME.avatar = DB.generateAvatar(ME.initials, ME.color);

  document.getElementById('navAvatar').src = ME.avatar;
  document.getElementById('profileAvatar').src = ME.avatar;

  await DB.saveUserProfile(ME);
  DB.setSession(ME.id);
  updateCompletionBar();
  showToast('✅ Profile saved to database!');
}

function uploadAvatar(e) {
  const file = e.target.files[0];
  if (!file) return;
  if (!file.type.startsWith('image/')) {
    showToast('⚠️ Please choose an image file.');
    return;
  }
  if (file.size > 500 * 1024) {
    showToast('⚠️ Please use an image smaller than 500 KB.');
    return;
  }
  const reader = new FileReader();
  reader.onload = ev => {
    ME.avatar = ev.target.result;
    ME.avatarCustom = true;
    document.getElementById('profileAvatar').src = ev.target.result;
    document.getElementById('navAvatar').src = ev.target.result;
  };
  reader.readAsDataURL(file);
}

// Skills
function addSkillOnEnter(e) { if (e.key === 'Enter') { e.preventDefault(); addSkill(); } }

function addSkill() {
  const input = document.getElementById('skillInput');
  const val = input.value.trim();
  if (!val) return;
  if (!ME.skills) ME.skills = [];
  if (!ME.skills.includes(val)) {
    ME.skills.push(val);
    renderProfileSkills();
  }
  input.value = '';
}

function removeSkill(skill) {
  ME.skills = ME.skills.filter(s => s !== skill);
  renderProfileSkills();
}

function renderProfileSkills() {
  const el = document.getElementById('profileSkills');
  if (!el) return;
  el.innerHTML = (ME.skills || []).map(s => `
    <span class="skill-tag remove" style="background:${skillColor(s)}22;border-color:${skillColor(s)}77;color:${skillColor(s)}">
      ${s} <button onclick="removeSkill('${s.replace(/'/g, "\\'")}')" title="Remove">×</button>
    </span>
  `).join('');
  updateCompletionBar();
}

// Featured Projects Showcase
function renderFeaturedProjects() {
  const container = document.getElementById('profileFeaturedProjects');
  if (!container) return;
  const projects = ME.featuredProjects || [];

  if (projects.length === 0) {
    container.innerHTML = `<p style="color:var(--text3); font-size:0.8rem; grid-column:1/-1;">No showcase projects added yet. Add projects to demonstrate your proof of work!</p>`;
    return;
  }

  container.innerHTML = projects.map((p, idx) => `
    <div class="feat-project-card">
      <button class="feat-del-btn" onclick="deleteFeaturedProject(${idx})" title="Remove">✕</button>
      <h4>${escHtml(p.title)}</h4>
      <p>${escHtml(p.desc)}</p>
      <div style="font-size:0.75rem; color:var(--primary);">${escHtml(p.stack || '')}</div>
      <div class="feat-project-links">
        ${p.github ? `<a href="${p.github}" target="_blank" style="color:var(--text2);">🐙 GitHub</a>` : ''}
        ${p.demo ? `<a href="${p.demo}" target="_blank" style="color:var(--primary);">🔗 Live Demo</a>` : ''}
      </div>
    </div>
  `).join('');
}

function openAddFeaturedProjectModal() {
  document.getElementById('featuredProjectModal').classList.add('active');
}
function closeFeaturedProjectModal() {
  document.getElementById('featuredProjectModal').classList.remove('active');
}
function submitFeaturedProject() {
  const title  = document.getElementById('featTitle').value.trim();
  const desc   = document.getElementById('featDesc').value.trim();
  const stack  = document.getElementById('featStack').value.trim();
  const github = document.getElementById('featGithub').value.trim();
  const demo   = document.getElementById('featDemo').value.trim();

  if (!title || !desc) {
    showToast('⚠️ Project title and description are required.');
    return;
  }

  if (!ME.featuredProjects) ME.featuredProjects = [];
  ME.featuredProjects.push({ title, desc, stack, github, demo });
  DB.saveUserProfile(ME);

  closeFeaturedProjectModal();
  renderFeaturedProjects();
  showToast('📌 Featured project pinned to your profile!');

  ['featTitle','featDesc','featStack','featGithub','featDemo'].forEach(id => {
    document.getElementById(id).value = '';
  });
}

function deleteFeaturedProject(idx) {
  if (!ME.featuredProjects) return;
  ME.featuredProjects.splice(idx, 1);
  DB.saveUserProfile(ME);
  renderFeaturedProjects();
  showToast('Project removed');
}

// GitHub Stats
async function loadGitHubStats() {
  let username = document.getElementById('githubInput').value.trim();
  if (username.includes('github.com/')) username = username.split('github.com/')[1].split('/')[0];
  username = username.replace('@', '');

  const panel = document.getElementById('githubStats');
  if (!username) { showToast('⚠️ Enter a GitHub profile URL first.'); return; }

  panel.innerHTML = '<div class="loading-spinner"></div><p style="color:var(--text3);margin-top:8px;font-size:.85rem">Loading GitHub data...</p>';
  try {
    const [userRes, reposRes] = await Promise.all([
      fetch(`https://api.github.com/users/${username}`),
      fetch(`https://api.github.com/users/${username}/repos?per_page=10&sort=updated`),
    ]);

    if (!userRes.ok) throw new Error('User not found');
    const u = await userRes.json();
    const repos = await reposRes.json();

    panel.innerHTML = `
      <div class="github-user-card" style="display:flex; align-items:center; gap:12px; margin-bottom:12px;">
        <img src="${u.avatar_url}" style="width:44px; height:44px; border-radius:50%; border:1px solid var(--border);" />
        <div>
          <b style="color:var(--text); font-size:0.95rem;">${escHtml(u.name || username)}</b>
          <div style="font-size:0.75rem; color:var(--text2);">👥 ${u.followers} followers · 📦 ${u.public_repos} public repos</div>
        </div>
      </div>
      <div style="font-size:0.8rem; color:var(--primary); margin-bottom:8px;">Recent Repositories:</div>
      <div style="display:flex; flex-direction:column; gap:6px;">
        ${(repos || []).slice(0, 4).map(r => `
          <a href="${r.html_url}" target="_blank" style="display:flex; justify-content:space-between; padding:6px 10px; background:var(--bg3); border-radius:6px; color:var(--text); font-size:0.78rem; text-decoration:none;">
            <span>🐙 ${escHtml(r.name)}</span>
            <span style="color:var(--primary);">⭐ ${r.stargazers_count}</span>
          </a>
        `).join('')}
      </div>
    `;
    showToast('✅ GitHub stats synchronized!');
  } catch (err) {
    panel.innerHTML = `<p style="color:var(--text3); font-size:0.82rem;">Could not load stats for "${escHtml(username)}". Please check the username.</p>`;
  }
}

// Developer Identity Card Generator
function openDevCardModal() {
  document.getElementById('devCardModal').classList.add('active');
  renderDevCardCanvas();
}
function closeDevCardModal() {
  document.getElementById('devCardModal').classList.remove('active');
}

function renderDevCardCanvas() {
  const canvas = document.getElementById('devCardCanvas');
  if (!canvas || !ME) return;
  const ctx = canvas.getContext('2d');

  // Background
  const bgGrad = ctx.createLinearGradient(0, 0, 600, 340);
  bgGrad.addColorStop(0, '#020617');
  bgGrad.addColorStop(1, '#0a1628');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, 600, 340);

  // Border glow
  ctx.strokeStyle = '#3b82f6';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, 584, 324);

  // Header Brand
  ctx.fillStyle = '#3b82f6';
  ctx.font = 'bold 16px Inter, sans-serif';
  ctx.fillText('⌨️ DEVCOLLABHUB · VERIFIED DEVELOPER', 30, 40);

  // User details
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 28px Space Grotesk, sans-serif';
  ctx.fillText(ME.name, 30, 95);

  ctx.fillStyle = '#60a5fa';
  ctx.font = '600 16px Inter, sans-serif';
  ctx.fillText(ME.title || 'Software Engineer', 30, 125);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '14px Inter, sans-serif';
  ctx.fillText(`Status: ${ME.status || 'Available to Collab'} · ${ME.experience || 'Mid-level'}`, 30, 155);

  // Skills Pills
  ctx.fillStyle = '#3b82f6';
  ctx.font = 'bold 13px Fira Code, monospace';
  const skillStr = (ME.skills || []).slice(0, 5).join('  ·  ') || 'React · Python · Node.js';
  ctx.fillText(skillStr, 30, 205);

  // Stats Box
  ctx.fillStyle = 'rgba(59, 130, 246, 0.08)';
  ctx.fillRect(30, 235, 540, 65);
  ctx.strokeStyle = 'rgba(59, 130, 246, 0.25)';
  ctx.lineWidth = 1;
  ctx.strokeRect(30, 235, 540, 65);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 18px Inter, sans-serif';
  ctx.fillText(`${DB.getMatches(ME.id).length}`, 70, 265);
  ctx.fillText(`${ME.projects || 0}`, 260, 265);
  ctx.fillText('AES-256', 450, 265);

  ctx.fillStyle = '#8ab88a';
  ctx.font = '11px Inter, sans-serif';
  ctx.fillText('Matches', 70, 285);
  ctx.fillText('Projects', 260, 285);
  ctx.fillText('Encryption', 450, 285);
}

function downloadDevCard() {
  const canvas = document.getElementById('devCardCanvas');
  if (!canvas) return;
  const link = document.createElement('a');
  link.download = `devcollab_${ME.name.replace(/\s+/g, '_')}_card.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
  showToast('🪪 Developer ID Card downloaded!');
}

// Confetti Particle Explosion
function launchConfetti() {
  const canvas = document.getElementById('confettiCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  canvas.width = canvas.offsetWidth;
  canvas.height = canvas.offsetHeight;

  const particles = Array.from({ length: 75 }).map(() => ({
    x: canvas.width / 2,
    y: canvas.height / 2,
    vx: (Math.random() - 0.5) * 12,
    vy: (Math.random() - 0.5) * 12 - 2,
    color: ['#3b82f6', '#60a5fa', '#8b5cf6', '#a78bfa', '#06b6d4', '#22d3ee', '#ffd700'][Math.floor(Math.random() * 7)],
    size: Math.random() * 6 + 3,
    alpha: 1
  }));

  let frame = 0;
  function animate() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    particles.forEach(p => {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.2; // gravity
      p.alpha -= 0.015;
      ctx.fillStyle = p.color;
      ctx.globalAlpha = Math.max(p.alpha, 0);
      ctx.fillRect(p.x, p.y, p.size, p.size);
    });
    ctx.globalAlpha = 1;
    frame++;
    if (frame < 70) requestAnimationFrame(animate);
  }
  animate();
}

// ============================================================
//  12. VIEW ROUTING & TOASTS
// ============================================================
function showView(name) {
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.querySelectorAll('.nav-btn, .dock-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.view === name);
  });

  const targetView = document.getElementById(`view-${name}`);
  if (targetView) targetView.classList.add('active');

  if (name === 'matches')  renderMatches();
  if (name === 'projects') renderProjects();
  if (name === 'messages') { renderChatList(); DB.refreshNotifications().then(() => { renderChatList(); updateBadges(); }).catch(() => {}); }
  if (name === 'profile')  applyProfileToUI();
}

function updateBadges() {
  if (!ME) return;
  const matchCount = DB.getMatches(ME.id).length;
  const mb = document.getElementById('matchBadge');
  if (mb) {
    mb.textContent = matchCount;
    mb.style.display = matchCount > 0 ? 'flex' : 'none';
  }
  const dmb = document.getElementById('dockMatchBadge');
  if (dmb) {
    dmb.textContent = matchCount;
    dmb.style.display = matchCount > 0 ? 'flex' : 'none';
  }

  const unread = DB.getUnreadCount(ME.id);
  const ub = document.getElementById('msgBadge');
  if (ub) {
    ub.textContent = unread;
    ub.style.display = unread > 0 ? 'flex' : 'none';
  }
  const dub = document.getElementById('dockMsgBadge');
  if (dub) {
    dub.textContent = unread;
    dub.style.display = unread > 0 ? 'flex' : 'none';
  }

  const notifsUnread = DB.getUnreadNotificationCount(ME.id);
  const nb = document.getElementById('notifCountBadge');
  if (nb) {
    nb.textContent = notifsUnread;
    nb.style.display = notifsUnread > 0 ? 'flex' : 'none';
  }
}

let toastTimeout;
function showToast(msg) {
  const t = document.getElementById('toast');
  if (!t) return;
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => t.classList.remove('show'), 3200);
}

// Helpers
function timeAgo(ts) {
  const diff = Date.now() - ts;
  const days = Math.floor(diff / 86400000);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 30) return `${days}d ago`;
  return `${Math.floor(days / 30)}mo ago`;
}

function escHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function deleteAccount() {
  if (!confirm('Are you sure you want to delete your account? This action cannot be undone.')) return;
  try {
    await DB.deleteAccount();
    window.location.replace('auth.html');
  } catch (err) {
    showToast('⚠️ ' + err.message);
  }
}
