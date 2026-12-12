// RAW TCP file receiver. No HTTP, no library - just a socket.
// TCP is a STREAM of bytes, so we must invent our own simple "protocol":
//
//   Line 1 : a JSON header ending with a newline:  {"room":"..","user":"..","filename":"..","size":12345}\n
//   Then   : exactly <size> bytes of file data
//   Reply  : the server answers "OK\n" when the whole file is saved
const net = require('net');
const fs = require('fs');
const path = require('path');
const { TCP_PORT, UPLOAD_DIR } = require('./config');
const rooms = require('./rooms');
const share = require('./share');
const { log } = require('./logger');

function start() {
  const server = net.createServer((socket) => {
    let headerBuffer = Buffer.alloc(0);
    let header = null;
    let out = null;
    let received = 0;
    let finished = false;

    function finish() {
      if (finished) return;
      finished = true;
      out.end(() => {
        socket.end('OK\n'); // tell the client we got everything
        log('TCP', `file received: ${header.filename} (${received} bytes) from ${header.user}`);
        share.fileShared({ ...header, size: received, via: 'TCP' });
      });
    }

    function writeData(data) {
      out.write(data);
      received += data.length;
      if (received >= header.size) finish();
    }

    socket.on('data', (chunk) => {
      if (header) return writeData(chunk); // header already read: this is file data

      // Still waiting for the header: look for the newline that ends it.
      headerBuffer = Buffer.concat([headerBuffer, chunk]);
      const newline = headerBuffer.indexOf(10); // 10 = "\n"
      if (newline === -1) return;
      try {
        const h = JSON.parse(headerBuffer.slice(0, newline).toString());
        header = {
          room: rooms.cleanRoom(h.room),
          user: rooms.cleanName(h.user),
          filename: path.basename(String(h.filename)),
          size: Number(h.size),
        };
      } catch (e) {
        return socket.end('ERROR bad header\n');
      }
      if (!header.room || !header.user) return socket.end('ERROR room and user required\n');

      const folder = path.join(UPLOAD_DIR, header.room);
      fs.mkdirSync(folder, { recursive: true });
      header.storedName = Date.now() + '-' + header.filename;
      out = fs.createWriteStream(path.join(folder, header.storedName));
      log('TCP', `incoming file "${header.filename}" (${header.size} bytes)`);

      const rest = headerBuffer.slice(newline + 1); // file bytes that arrived with the header
      if (rest.length || header.size === 0) writeData(rest);
    });

    socket.on('error', () => {});
  });

  server.on('error', (err) => log('TCP', 'error: ' + err.message));
  server.listen(TCP_PORT, '0.0.0.0', () => log('TCP', `raw file server ready on port ${TCP_PORT}`));
}

module.exports = { start };
