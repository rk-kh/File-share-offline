// Room page, part 1: connection (WebSocket), chat, online users, activity list, phone tabs.
// File handling is in files.js and the mailbox is in mail.js.
const params = getParams();
const room = params.get('room');
const myName = params.get('name');
if (!room || !myName) location.href = 'index.html'; // opened without joining first

document.getElementById('roomChip').textContent = 'Room ' + room;
document.getElementById('meChip').textContent = 'You: ' + myName;
document.title = 'NetShare - ' + room;

// A random id for THIS browser tab. If the phone sleeps and reconnects, the server sees the same id
// and knows it is the same person (not somebody else trying to use the same name).
const sessionKey = `netshare-session:${room}:${myName}`;
let sessionId = sessionStorage.getItem(sessionKey);
if (!sessionId) {
  sessionId = (globalThis.crypto && crypto.randomUUID)
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  sessionStorage.setItem(sessionKey, sessionId);
}

const messagesBox = document.getElementById('messages');
const usersList = document.getElementById('users');
const activityList = document.getElementById('activity');
const connBanner = document.getElementById('connBanner');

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

// ---------- 1. WebSocket connection (with automatic reconnect) ----------
let socket = null;
let retries = 0;
let leaving = false;
let reconnectTimer = null;

function send(data) {
  if (socket && socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify(data));
    return true;
  }
  return false;
}

function connect() {
  clearTimeout(reconnectTimer);
  const scheme = location.protocol === 'https:' ? 'wss' : 'ws';
  socket = new WebSocket(`${scheme}://${location.host}/ws`);

  socket.addEventListener('open', () => {
    retries = 0;
    send({ type: 'join', room, name: myName, sessionId });
  });

  socket.addEventListener('message', (event) => handleServerMessage(JSON.parse(event.data)));

  socket.addEventListener('close', () => {
    if (leaving) return;
    connBanner.hidden = false;
    retries += 1;
    reconnectTimer = setTimeout(connect, Math.min(retries * 1000, 5000)); // wait 1s, 2s ... max 5s
  });
}

function handleServerMessage(data) {
  if (data.type === 'joined') {
    connBanner.hidden = true;
    messagesBox.innerHTML = '';
    data.messages.forEach(addMessage);
    if (!data.messages.length) messagesBox.innerHTML = '<p class="empty">No messages yet. Say hello.</p>';
    renderFiles(data.files);
  } else if (data.type === 'users') {
    showUsers(data.users);
  } else if (data.type === 'chat') {
    addMessage(data);
  } else if (data.type === 'file') {
    addFile(data.file);
  } else if (data.type === 'fileDeleted') {
    removeFileCard(data.id);
  } else if (data.type === 'notice') {
    addActivity(data);
  } else if (data.type === 'newmail') {
    refreshMail();
  } else if (data.type === 'toast') {
    toast(data.text, true);
  } else if (data.type === 'error') {
    leaving = true; // do not reconnect
    toast(data.text, true);
    setTimeout(() => (location.href = 'index.html'), 2000);
  }
}

// A phone that was asleep reconnects as soon as you come back to the page.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && !leaving && (!socket || socket.readyState > WebSocket.OPEN)) {
    retries = 0;
    connect();
  }
});
// Start only after all scripts (files.js, mail.js) are loaded.
window.addEventListener('load', connect);

// ---------- 2. Chat ----------
document.getElementById('chatForm').addEventListener('submit', (event) => {
  event.preventDefault();
  const input = document.getElementById('chatInput');
  const text = input.value.trim();
  if (!text) return;
  if (!send({ type: 'chat', text })) return toast('Not connected yet. Please wait a moment.', true);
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

// ---------- 4. Network activity list ----------
function addActivity(n) {
  const li = document.createElement('li');
  li.innerHTML = `<span class="t">${formatTime(n.time)}</span><span class="badge ${n.protocol}">${n.protocol}</span> ${escapeHtml(n.text)}`;
  activityList.prepend(li);
  while (activityList.children.length > 60) activityList.lastChild.remove(); // keep the list short
}
