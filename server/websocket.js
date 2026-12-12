// WebSocket: one long-lived TCP connection per browser. The server can PUSH data any time.
// This is what makes chat "real time" (no page refresh needed).
//
// Messages are JSON. Browser -> server:  { type:'join', room, name }  { type:'chat', text }
// Server -> browser: joined, users, chat, file, notice, error
const { WebSocketServer } = require('ws');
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
  if (old && old.readyState === 1) {
    ws.send(JSON.stringify({ type: 'error', text: 'That name is already used in this room. Pick another name.' }));
    return;
  }
  ws.roomCode = roomCode;
  ws.userName = name;
  room.users.set(name, ws);
  ws.send(JSON.stringify({ type: 'joined', room: roomCode, name, messages: room.messages, files: room.files }));
  sendUsers(roomCode);
  notice(roomCode, 'WebSocket', `${name} joined the room`);
  log('WebSocket', `${name} joined room ${roomCode} (${room.users.size} online)`);
}

function handleChat(ws, msg) {
  const text = String(msg.text || '').trim().slice(0, 1000);
  if (!text) return;
  const message = { name: ws.userName, text, time: Date.now() };
  rooms.addMessage(ws.roomCode, message);
  broadcast(ws.roomCode, { type: 'chat', ...message });
  log('WebSocket', `chat in ${ws.roomCode} from ${ws.userName}`);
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
    ws.on('message', (raw) => {
      let msg;
      try { msg = JSON.parse(raw); } catch (e) { return; }
      if (msg.type === 'join') handleJoin(ws, msg);
      else if (msg.type === 'chat' && ws.roomCode) handleChat(ws, msg);
    });
    ws.on('close', () => handleLeave(ws));
  });
  log('WebSocket', 'ready on ws://<ip>:5000/ws');
}

module.exports = { attach, broadcast, notice, getMembers };
