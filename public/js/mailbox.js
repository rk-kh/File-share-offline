// Mailbox page: shows emails that our local SMTP server saved for this user.
const name = getParams().get('name') || '';
if (!name) location.href = 'index.html';

const address = name.toLowerCase().replace(/ /g, '.') + '@netshare.local';
document.getElementById('addr').textContent = address;

const list = document.getElementById('mailList');
const view = document.getElementById('mailView');
let mails = [];
let openId = null;

const wrap = document.getElementById('mailWrap');

function showMail(mail) {
  openId = mail.id;
  wrap.classList.add('reading'); // on phones: switch from the list to the email
  view.innerHTML =
    `<button type="button" class="btn ghost back" id="backBtn">Back to inbox</button>` +
    `<h2>${escapeHtml(mail.subject)}</h2>` +
    `<div class="from">From ${escapeHtml(mail.from)}<br>${escapeHtml(mail.date)}</div>` +
    `<pre>${escapeHtml(mail.body)}</pre>`;
  document.getElementById('backBtn').addEventListener('click', () => wrap.classList.remove('reading'));
  renderList();
}

function renderList() {
  if (!mails.length) {
    list.innerHTML = '<li class="empty">No emails yet. You get one when someone shares a file while you are online.</li>';
    return;
  }
  list.innerHTML = '';
  mails.forEach((mail) => {
    const li = document.createElement('li');
    li.className = mail.id === openId ? 'active' : '';
    li.innerHTML = `<div class="subject">${escapeHtml(mail.subject)}</div><div class="date">${escapeHtml(mail.date)}</div>`;
    li.addEventListener('click', () => showMail(mail));
    list.appendChild(li);
  });
}

function load() {
  fetch('/api/mailbox/' + encodeURIComponent(name))
    .then((res) => res.json())
    .then((data) => { mails = data; renderList(); });
}

load();
setInterval(load, 5000); // check for new mail every 5 seconds
