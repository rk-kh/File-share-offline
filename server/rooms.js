// In-memory storage for rooms. Nothing is saved in a database (keeps the project simple).
// rooms = { 'ROOM1': { users: Map(name -> websocket), members: Set(names), messages: [], files: [] } }
const { kindOf } = require('./filetypes');

const rooms = {};
let fileCounter = 0;

// Allow only safe characters, so nobody can inject weird paths or HTML.
function cleanRoom(text) {
  return String(text || '').toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 20);
}
function cleanName(text) {
  return String(text || '').replace(/[^A-Za-z0-9 _-]/g, '').trim().slice(0, 20);
}
// "Ali Khan" -> "ali.khan"  (used for the email address ali.khan@netshare.local)
function mailKey(name) {
  return cleanName(name).toLowerCase().replace(/ /g, '.');
}

function getRoom(code) {
  if (!rooms[code]) {
    // users   = people online right now
    // members = everybody who has ever joined (so room mail also reaches people who are offline)
    rooms[code] = { users: new Map(), members: new Set(), messages: [], files: [] };
  }
  return rooms[code];
}

function addMessage(code, message) {
  const room = getRoom(code);
  room.messages.push(message);
  if (room.messages.length > 200) room.messages.shift(); // keep last 200 only
}

function addFile(code, info) {
  fileCounter += 1;
  const file = { id: 'f' + fileCounter, kind: kindOf(info.filename), ...info };
  getRoom(code).files.push(file);
  return file;
}

function removeFile(code, id) {
  const room = getRoom(code);
  room.files = room.files.filter((f) => f.id !== id);
}

module.exports = { cleanRoom, cleanName, mailKey, getRoom, addMessage, addFile, removeFile };
