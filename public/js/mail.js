// Room page, part 3: the mailbox window (inbox, reading, composing).
// It opens ON TOP of the room, so you never leave the room and stay online.
const mailBtn = document.getElementById('mailBtn');
const mailBadge = document.getElementById('mailBadge');
const mailOverlay = document.getElementById('mailOverlay');
const mailBodyWrap = document.getElementById('mailBodyWrap');
const mailList = document.getElementById('mailList');
const mailReader = document.getElementById('mailReader');
const composeForm = document.getElementById('composeForm');
const composeStatus = document.getElementById('composeStatus');
const sendBtn = document.getElementById('sendBtn');

// Same rule as the server: "Ali Khan" -> ali.khan@netshare.local
const myAddress = myName.toLowerCase().replace(/ /g, '.') + '@netshare.local';
document.getElementById('mailAddr').textContent = myAddress;
document.getElementById('toLine').textContent = `Everyone in room ${room}`;

let mails = [];
let openId = null;

// Remember which mails were read (stored in this browser only).
const readKey = 'netshare-read:' + myAddress;
let readIds = new Set();
try { readIds = new Set(JSON.parse(localStorage.getItem(readKey) || '[]')); } catch (e) { /* ignore */ }
function saveRead() {
  try { localStorage.setItem(readKey, JSON.stringify([...readIds].slice(-300))); } catch (e) { /* ignore */ }
}

// ---------- helpers ----------
// "Ali <ali@netshare.local>" -> { name: 'Ali', address: 'ali@netshare.local' }
function parseFrom(from) {
  const m = /^(.*?)\s*<(.+)>$/.exec(from || '');
  return m ? { name: m[1].replace(/^"|"$/g, '') || m[2], address: m[2] } : { name: from || 'Unknown', address: '' };
}
function senderLabel(mail) {
  const f = parseFrom(mail.from);
  return f.address === myAddress ? 'You' : f.name;
}
function prettyDate(text) {
  const d = new Date(text);
  return isNaN(d) ? text : d.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
}

// view = 'list' | 'read' | 'compose'. On a phone only one of them is visible at a time.
function setView(view) {
  mailBodyWrap.dataset.view = view;
  composeForm.hidden = view !== 'compose';
  mailReader.hidden = view === 'compose';
}

// ---------- inbox ----------
function updateBadge() {
  const unread = mails.filter((m) => !readIds.has(m.id)).length;
  mailBadge.hidden = unread === 0;
  mailBadge.textContent = unread;
}

function renderList() {
  mailList.innerHTML = '';
  if (!mails.length) {
    mailList.innerHTML = '<li class="empty-note empty">No emails yet. You get one when someone sends a mail to the room or shares a file.</li>';
    return;
  }
  mails.forEach((mail) => {
    const li = document.createElement('li');
    li.className = (readIds.has(mail.id) ? '' : 'unread ') + (mail.id === openId ? 'active' : '');
    li.innerHTML =
      `<div class="from">${escapeHtml(senderLabel(mail))}</div>` +
      `<div class="subject">${escapeHtml(mail.subject)}</div>` +
      `<div class="snippet">${escapeHtml(mail.body.replace(/\s+/g, ' ').slice(0, 80))}</div>` +
      `<div class="date">${escapeHtml(prettyDate(mail.date))}</div>`;
    li.addEventListener('click', () => openMail(mail));
    mailList.appendChild(li);
  });
}

// Download the inbox from the server (HTTP GET). Called every 15 s and when the server says "newmail".
function refreshMail() {
  return fetch('/api/mailbox/' + encodeURIComponent(myName))
    .then((res) => res.json())
    .then((data) => { mails = data; renderList(); updateBadge(); })
    .catch(() => {});
}

function showPlaceholder() {
  mailReader.innerHTML =
    '<div class="mail-placeholder"><h2>Select an email</h2>' +
    '<p>Choose a mail from the list, or write a new one for the whole room. ' +
    'These emails are delivered by NetShare\'s own SMTP server, with no internet.</p></div>';
}

function openMail(mail) {
  openId = mail.id;
  readIds.add(mail.id);
  saveRead();
  const f = parseFrom(mail.from);
  mailReader.innerHTML =
    '<button type="button" class="btn ghost small mail-back" id="readBack">Back to inbox</button>' +
    `<h2>${escapeHtml(mail.subject)}</h2>` +
    `<div class="from-line">From <strong>${escapeHtml(senderLabel(mail))}</strong> &lt;${escapeHtml(f.address)}&gt;<br>${escapeHtml(prettyDate(mail.date))}</div>` +
    `<pre>${escapeHtml(mail.body)}</pre>`;
  document.getElementById('readBack').addEventListener('click', () => { openId = null; setView('list'); renderList(); });
  setView('read');
  renderList();
  updateBadge();
}

// ---------- open / close the window ----------
function openMailbox() {
  openId = null;
  showPlaceholder();
  setView('list');
  mailOverlay.hidden = false;
  lockPage(true);
  refreshMail();
  document.getElementById('mailClose').focus();
}
function closeMailbox() {
  mailOverlay.hidden = true;
  lockPage(false);
  mailBtn.focus();
}
mailBtn.addEventListener('click', openMailbox);
document.getElementById('mailClose').addEventListener('click', closeMailbox);
mailOverlay.addEventListener('click', (e) => { if (e.target === mailOverlay) closeMailbox(); });
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !mailOverlay.hidden && document.getElementById('confirmBox').hidden) closeMailbox();
});

// ---------- compose ----------
document.getElementById('composeBtn').addEventListener('click', () => {
  composeStatus.textContent = '';
  setView('compose');
  document.getElementById('subject').focus();
});
function leaveCompose() { setView('list'); } // the draft stays in the form
document.getElementById('cancelCompose').addEventListener('click', leaveCompose);
document.getElementById('composeBack').addEventListener('click', leaveCompose);

const mailText = document.getElementById('mailText');
mailText.addEventListener('input', () => { document.getElementById('charCount').textContent = mailText.value.length; });
mailText.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) composeForm.requestSubmit(); // Ctrl+Enter sends
});

composeForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  sendBtn.disabled = true;
  composeStatus.style.color = 'var(--muted)';
  composeStatus.textContent = 'Sending...';
  try {
    const res = await fetch('/api/mail/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fromName: myName,
        room,
        subject: document.getElementById('subject').value,
        body: mailText.value,
      }),
    });
    const result = await res.json();
    if (!res.ok) throw new Error(result.error || 'Mail could not be sent.');
    composeForm.reset();
    document.getElementById('charCount').textContent = '0';
    composeStatus.textContent = '';
    toast('Mail sent to everyone in the room.');
    setView('list');
    refreshMail();
  } catch (error) {
    composeStatus.style.color = 'var(--danger)';
    composeStatus.textContent = error.message;
  } finally {
    sendBtn.disabled = false;
  }
});

// First load + check for new mail every 15 seconds (the server also pushes "newmail" over WebSocket).
refreshMail();
setInterval(refreshMail, 15000);
