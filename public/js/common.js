// Small helper functions shared by all pages.

// Stop user text from being treated as HTML (security: prevents injected <script> tags).
function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

function formatTime(ms) {
  return new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatSize(bytes) {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / 1024 / 1024).toFixed(1) + ' MB';
}

// Read ?room=...&name=... from the page address.
function getParams() {
  return new URLSearchParams(location.search);
}

// Small pop-up message at the bottom of the screen.
let toastTimer = null;
function toast(text, isError) {
  const box = document.getElementById('toast');
  if (!box) return;
  box.textContent = text;
  box.className = 'toast' + (isError ? ' bad' : '');
  box.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (box.hidden = true), 3200);
}

// "Are you sure?" dialog. Returns a Promise that gives true (yes) or false (no).
function confirmDialog(title, text, yesLabel) {
  return new Promise((resolve) => {
    const box = document.getElementById('confirmBox');
    document.getElementById('confirmTitle').textContent = title;
    document.getElementById('confirmText').textContent = text;
    const yes = document.getElementById('confirmYes');
    const no = document.getElementById('confirmNo');
    yes.textContent = yesLabel || 'Yes';
    box.hidden = false;
    no.focus();
    function done(answer) {
      box.hidden = true;
      yes.removeEventListener('click', onYes);
      no.removeEventListener('click', onNo);
      box.removeEventListener('click', onBackdrop);
      document.removeEventListener('keydown', onKey, true); // same 'true' as when it was added
      resolve(answer);
    }
    const onYes = () => done(true);
    const onNo = () => done(false);
    const onBackdrop = (e) => { if (e.target === box) done(false); };
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); done(false); } };
    yes.addEventListener('click', onYes);
    no.addEventListener('click', onNo);
    box.addEventListener('click', onBackdrop);
    document.addEventListener('keydown', onKey, true);
  });
}

// Overlays (mailbox, preview) lock the page behind them.
function lockPage(locked) {
  document.body.classList.toggle('modal-open', locked);
}
