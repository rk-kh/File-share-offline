// Room page: chat (WebSocket), file upload/download (HTTP), live activity list.
const params = getParams();
const room = params.get('room');
const myName = params.get('name');
if (!room || !myName) location.href = 'index.html'; // opened without joining first

document.getElementById('roomChip').textContent = 'Room ' + room;
document.getElementById('meChip').textContent = 'You: ' + myName;
document.getElementById('mailLink').href = 'mailbox.html?name=' + encodeURIComponent(myName);
document.title = 'NetShare - ' + room;

const messagesBox = document.getElementById('messages');
const usersList = document.getElementById('users');
const filesList = document.getElementById('files');
const activityList = document.getElementById('activity');

// ---------- 0. Phone tabs (Chat / Files / People) ----------
// On a phone only one panel is visible at a time. On a laptop all three show and the tabs are hidden.
const tabButtons = document.querySelectorAll('.tabs button');
const panels = document.querySelectorAll('.room-grid .panel');
let currentTab = 'chat';

function showTab(name) {
  currentTab = name;
  tabButtons.forEach((b) => {
    b.classList.toggle('active', b.dataset.tab === name);
    if (b.dataset.tab === name) b.classList.remove('unread');
  });
  panels.forEach((p) => p.classList.toggle('active', p.dataset.tab === name));
  messagesBox.parentElement.scrollTop = messagesBox.parentElement.scrollHeight;
}
function markUnread(name) {
  if (currentTab === name) return;
  document.querySelector(`.tabs button[data-tab="${name}"]`).classList.add('unread');
}
tabButtons.forEach((b) => b.addEventListener('click', () => showTab(b.dataset.tab)));

// ---------- 1. Open the WebSocket connection ----------
const socket = new WebSocket(`ws://${location.host}/ws`);

socket.addEventListener('open', () => {
  socket.send(JSON.stringify({ type: 'join', room, name: myName }));
});

socket.addEventListener('message', (event) => {
  const data = JSON.parse(event.data);
  if (data.type === 'joined') {
    messagesBox.innerHTML = '';
    data.messages.forEach(addMessage);
    if (!data.messages.length) messagesBox.innerHTML = '<p class="empty">No messages yet. Say hello.</p>';
    data.files.forEach(addFile);
  } else if (data.type === 'users') {
    showUsers(data.users);
  } else if (data.type === 'chat') {
    addMessage(data);
  } else if (data.type === 'file') {
    addFile(data.file);
  } else if (data.type === 'notice') {
    addActivity(data);
  } else if (data.type === 'error') {
    alert(data.text);
    location.href = 'index.html';
  }
});

socket.addEventListener('close', () => {
  addActivity({ protocol: 'WebSocket', text: 'Connection to the server was lost. Refresh the page.', time: Date.now() });
});

// ---------- 2. Chat ----------
document.getElementById('chatForm').addEventListener('submit', (event) => {
  event.preventDefault();
  const input = document.getElementById('chatInput');
  const text = input.value.trim();
  if (!text || socket.readyState !== WebSocket.OPEN) return;
  socket.send(JSON.stringify({ type: 'chat', text }));
  input.value = '';
});

function addMessage(m) {
  const empty = messagesBox.querySelector('.empty');
  if (empty) empty.remove();
  const div = document.createElement('div');
  div.className = 'msg' + (m.name === myName ? ' mine' : '');
  div.innerHTML = `<div class="who">${escapeHtml(m.name)}<span class="when">${formatTime(m.time)}</span></div>${escapeHtml(m.text)}`;
  messagesBox.appendChild(div);
  messagesBox.parentElement.scrollTop = messagesBox.parentElement.scrollHeight; // scroll to newest
  if (m.name !== myName) markUnread('chat');
}

// ---------- 3. Online users ----------
function showUsers(users) {
  document.getElementById('count').textContent = users.length;
  document.getElementById('peopleTab').textContent = `People (${users.length})`;
  usersList.innerHTML = users
    .map((u) => `<li class="${u === myName ? 'me' : ''}"><span class="dot"></span>${escapeHtml(u)}${u === myName ? ' (you)' : ''}</li>`)
    .join('');
}

// ---------- 4. Files ----------
function addFile(f) {
  const li = document.createElement('li');
  li.innerHTML =
    `<div class="name">${escapeHtml(f.filename)}</div>` +
    `<div class="meta">${formatSize(f.size)} from ${escapeHtml(f.uploader)} <span class="badge ${f.via}">${f.via}</span> ` +
    `<a href="/download/${encodeURIComponent(room)}/${f.id}">Download</a></div>`;
  filesList.prepend(li);
  markUnread('files');
}

const fileInput = document.getElementById('fileInput');
const dropBox = document.getElementById('dropBox');
document.getElementById('pickBtn').addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', () => { if (fileInput.files[0]) upload(fileInput.files[0]); fileInput.value = ''; });
dropBox.addEventListener('dragover', (e) => { e.preventDefault(); dropBox.classList.add('over'); });
dropBox.addEventListener('dragleave', () => dropBox.classList.remove('over'));
dropBox.addEventListener('drop', (e) => {
  e.preventDefault();
  dropBox.classList.remove('over');
  if (e.dataTransfer.files[0]) upload(e.dataTransfer.files[0]);
});

// Upload = HTTP POST. We send the raw file as the body and put the details in headers.
function upload(file) {
  const xhr = new XMLHttpRequest();
  xhr.open('POST', '/api/upload');
  xhr.setRequestHeader('x-room', room);
  xhr.setRequestHeader('x-user', encodeURIComponent(myName));
  xhr.setRequestHeader('x-filename', encodeURIComponent(file.name));

  const progress = document.getElementById('progress');
  const bar = document.getElementById('bar');
  progress.style.display = 'block';
  bar.style.width = '0%';
  xhr.upload.onprogress = (e) => { if (e.lengthComputable) bar.style.width = (e.loaded / e.total) * 100 + '%'; };
  xhr.onload = () => { progress.style.display = 'none'; };
  xhr.onerror = () => {
    progress.style.display = 'none';
    addActivity({ protocol: 'HTTP', text: 'Upload failed. Check your connection to the server.', time: Date.now() });
  };
  xhr.send(file);
}

// ---------- 5. Network activity list ----------
function addActivity(n) {
  const li = document.createElement('li');
  li.innerHTML = `<span class="t">${formatTime(n.time)}</span><span class="badge ${n.protocol}">${n.protocol}</span> ${escapeHtml(n.text)}`;
  activityList.prepend(li);
}
