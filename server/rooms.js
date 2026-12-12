// In-memory storage for rooms. Nothing is saved in a database (keeps the project simple).
// rooms = { 'ROOM1': { users: Map(name -> websocket), messages: [], files: [] } }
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
  if (!rooms[code]) rooms[code] = { users: new Map(), messages: [], files: [] };
  return rooms[code];
}

function addMessage(code, message) {
  const room = getRoom(code);
  room.messages.push(message);
  if (room.messages.length > 200) room.messages.shift(); // keep last 200 only
}

function addFile(code, info) {
  fileCounter += 1;
  const file = { id: 'f' + fileCounter, ...info };
  getRoom(code).files.push(file);
  return file;
}

module.exports = { cleanRoom, cleanName, mailKey, getRoom, addMessage, addFile };
