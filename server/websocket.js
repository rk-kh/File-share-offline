// WebSocket: one long-lived TCP connection per browser. The server can PUSH data any time.
// This is what makes chat "real time" (no page refresh needed).
//
// Browser -> server:  join, chat, deleteFile
// Server -> browser:  joined, users, chat, file, fileDeleted, notice, newmail, toast, error
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');
const { UPLOAD_DIR } = require('./config');
const rooms = require('./rooms');
const { log } = require('./logger');

// Send an object to every user inside one room.
function broadcast(roomCode, data) {
  const room = rooms.getRoom(roomCode);
  const text = JSON.stringify(data);
  for (const socket of room.users.values()) {
    if (socket.readyState === 1) socket.send(text); // 1 = OPEN
  }
}

// Convenience: send a "notice" that appears in the Network Activity list.
function notice(roomCode, protocol, text) {
  broadcast(roomCode, { type: 'notice', protocol, text, time: Date.now() });
}

function sendUsers(roomCode) {
  const names = [...rooms.getRoom(roomCode).users.keys()];
  broadcast(roomCode, { type: 'users', users: names });
}

// Names of everyone currently online in a room.
function getMembers(roomCode) {
  return [...rooms.getRoom(roomCode).users.keys()];
}

function handleJoin(ws, msg) {
  const roomCode = rooms.cleanRoom(msg.room);
  const name = rooms.cleanName(msg.name);
  if (!roomCode || !name) {
    ws.send(JSON.stringify({ type: 'error', text: 'Please enter a valid name and room code.' }));
    return;
  }
  const room = rooms.getRoom(roomCode);
  const old = room.users.get(name);
  // The same browser tab reconnecting (for example after the phone slept) sends the same sessionId,
  // so it may take over its old connection. A different person using the same name is refused.
  const sessionId = typeof msg.sessionId === 'string' ? msg.sessionId.slice(0, 80) : '';
  if (old && old.readyState === 1 && (!sessionId || old.sessionId !== sessionId)) {
    ws.send(JSON.stringify({ type: 'error', text: 'That name is already used in this room. Pick another name.' }));
    return;
  }
  ws.roomCode = roomCode;
  ws.userName = name;
  ws.sessionId = sessionId;
  room.users.set(name, ws);
  room.members.add(name);
  if (old && old !== ws && old.readyState === 1) old.close(1000, 'Reconnected');

  ws.send(JSON.stringify({ type: 'joined', room: roomCode, name, messages: room.messages, files: room.files }));
  sendUsers(roomCode);
  if (!old) {
    notice(roomCode, 'WebSocket', `${name} joined the room`);
    log('WebSocket', `${name} joined room ${roomCode} (${room.users.size} online)`);
  }
}

function handleChat(ws, msg) {
  const text = String(msg.text || '').trim().slice(0, 1000);
  if (!text) return;
  const message = { name: ws.userName, text, time: Date.now() };
  rooms.addMessage(ws.roomCode, message);
  broadcast(ws.roomCode, { type: 'chat', ...message });
  log('WebSocket', `chat in ${ws.roomCode} from ${ws.userName}`);
}

// Only the person who shared a file may delete it.
function handleDeleteFile(ws, msg) {
  const room = rooms.getRoom(ws.roomCode);
  const file = room.files.find((f) => f.id === msg.id);
  if (!file) return;
  if (file.uploader !== ws.userName) {
    ws.send(JSON.stringify({ type: 'toast', text: 'Only the person who shared a file can delete it.' }));
    return;
  }
  fs.unlink(path.join(UPLOAD_DIR, ws.roomCode, file.storedName), () => {}); // remove from disk
  rooms.removeFile(ws.roomCode, file.id);
  broadcast(ws.roomCode, { type: 'fileDeleted', id: file.id });
  notice(ws.roomCode, 'WebSocket', `${ws.userName} deleted "${file.filename}"`);
  log('WebSocket', `${ws.userName} deleted file ${file.filename}`);
}

function handleLeave(ws) {
  if (!ws.roomCode) return;
  const room = rooms.getRoom(ws.roomCode);
  if (room.users.get(ws.userName) === ws) {
    room.users.delete(ws.userName);
    sendUsers(ws.roomCode);
    notice(ws.roomCode, 'WebSocket', `${ws.userName} left the room`);
    log('WebSocket', `${ws.userName} left room ${ws.roomCode}`);
  }
}

// Attach WebSocket support to the SAME http server (same port 5000, path /ws).
function attach(httpServer) {
  const wss = new WebSocketServer({ server: httpServer, path: '/ws' });
  wss.on('connection', (ws) => {
    ws.isAlive = true;
    ws.on('pong', () => (ws.isAlive = true));
    ws.on('message', (raw) => {
      let msg;
      try { msg = JSON.parse(raw); } catch (e) { return; }
      if (msg.type === 'join') handleJoin(ws, msg);
      else if (!ws.roomCode) return; // must join first
      else if (msg.type === 'chat') handleChat(ws, msg);
      else if (msg.type === 'deleteFile') handleDeleteFile(ws, msg);
    });
    ws.on('close', () => handleLeave(ws));
  });

  // Heartbeat: every 30s ping everyone. A phone that went to sleep does not answer,
  // so we drop it and its name becomes free again.
  setInterval(() => {
    wss.clients.forEach((ws) => {
      if (!ws.isAlive) return ws.terminate();
      ws.isAlive = false;
      ws.ping();
    });
  }, 30000);

  log('WebSocket', 'ready on ws://<ip>:5000/ws');
}

module.exports = { attach, broadcast, notice, getMembers };
