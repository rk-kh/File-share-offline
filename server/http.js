// HTTP: the protocol of the web. The browser sends a REQUEST, the server sends a RESPONSE.
// Express is a small helper library that makes writing HTTP routes easy.
const express = require('express');
const http = require('http');
const fs = require('fs');
const path = require('path');
const { HTTP_PORT, TCP_PORT, UDP_PORT, SMTP_PORT, UPLOAD_DIR } = require('./config');
const { getLanInterfaces } = require('./network');
const rooms = require('./rooms');
const share = require('./share');
const smtp = require('./smtp');
const { log } = require('./logger');

function start() {
  const app = express();

  // Route 1: serve the website files (HTML, CSS, JS) from the /public folder.
  app.use(express.static(path.join(__dirname, '..', 'public')));

  // Route 2: tell the browser the server's IP addresses and ports.
  app.get('/api/info', (req, res) => {
    res.json({
      ips: getLanInterfaces().map((n) => n.address),
      ports: { http: HTTP_PORT, tcp: TCP_PORT, udp: UDP_PORT, smtp: SMTP_PORT },
    });
  });

  // Route 3: UPLOAD a file. The browser sends the raw file bytes in the request body
  // (HTTP POST). The details (room, user, filename) travel in the HTTP headers.
  app.post('/api/upload', (req, res) => {
    const room = rooms.cleanRoom(req.headers['x-room']);
    const user = rooms.cleanName(decodeURIComponent(req.headers['x-user'] || ''));
    const filename = path.basename(decodeURIComponent(req.headers['x-filename'] || 'file'));
    if (!room || !user) return res.status(400).json({ error: 'room and user required' });

    const folder = path.join(UPLOAD_DIR, room);
    fs.mkdirSync(folder, { recursive: true });
    const storedName = Date.now() + '-' + filename;
    const out = fs.createWriteStream(path.join(folder, storedName));

    let size = 0;
    req.on('data', (chunk) => (size += chunk.length));
    req.pipe(out); // write the incoming bytes straight into the file
    out.on('finish', () => {
      log('HTTP', `upload received: ${filename} (${size} bytes) from ${user}`);
      share.fileShared({ room, user, filename, storedName, size, via: 'HTTP' });
      res.json({ ok: true });
    });
  });

  // Route 4: DOWNLOAD a file (HTTP GET).
  app.get('/download/:room/:id', (req, res) => {
    const roomCode = rooms.cleanRoom(req.params.room);
    const file = rooms.getRoom(roomCode).files.find((f) => f.id === req.params.id);
    if (!file) return res.status(404).send('File not found');
    log('HTTP', `download: ${file.filename}`);
    res.download(path.join(UPLOAD_DIR, roomCode, file.storedName), file.filename);
  });

  // Route 5: read a user's mailbox (emails saved by our SMTP server).
  app.get('/api/mailbox/:name', (req, res) => {
    res.json(smtp.readMailbox(req.params.name));
  });

  const server = http.createServer(app);
  server.listen(HTTP_PORT, '0.0.0.0', () => log('HTTP', `website ready on port ${HTTP_PORT}`));
  return server; // WebSocket needs this same server object
}

module.exports = { start };
