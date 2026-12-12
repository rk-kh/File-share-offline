// ONE place that runs after ANY file arrives (from HTTP upload OR raw TCP).
// It tells everybody about the new file in 4 different ways:
//   WebSocket -> shows up instantly in the browser
//   UDP       -> broadcast notice to the whole LAN
//   SMTP      -> email to every other member of the room
const rooms = require('./rooms');
const ws = require('./websocket');
const udp = require('./udp');
const smtp = require('./smtp');

function formatSize(bytes) {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / 1024 / 1024).toFixed(1) + ' MB';
}

// via = 'HTTP' or 'TCP' (which protocol carried the file)
function fileShared({ room, user, filename, storedName, size, via }) {
  const file = rooms.addFile(room, { filename, storedName, size, uploader: user, via, time: Date.now() });

  // 1. WebSocket: update every open browser in the room
  ws.broadcast(room, { type: 'file', file });
  ws.notice(room, via, `${user} shared "${filename}" (${formatSize(size)}) using ${via}`);

  // 2. UDP: broadcast a short notice to the LAN
  udp.notify(room, `${user} shared ${filename}`);

  // 3. SMTP: email everyone else who is online in the room
  const others = ws.getMembers(room).filter((m) => m !== user);
  const mails = others.map((member) =>
    smtp.sendMail(
      member,
      `New file in room ${room}`,
      `Hello ${member},\n\n${user} shared the file "${filename}" (${formatSize(size)}) in room ${room}.\n` +
        `Open NetShare and download it from the Shared files list.\n\n- NetShare`
    )
  );
  if (others.length) {
    ws.notice(room, 'SMTP', 'Email notifications sent to other members');
    Promise.all(mails).then(() => ws.broadcast(room, { type: 'newmail' })); // refresh unread badges
  }
}

module.exports = { fileShared };
