// HTTP: the protocol of the web. The browser sends a REQUEST, the server sends a RESPONSE.
// Express is a small helper library that makes writing HTTP routes easy.
const express = require('express');
const http = require('http');
const fs = require('fs');
const path = require('path');
const { HTTP_PORT, TCP_PORT, UDP_PORT, SMTP_PORT, UPLOAD_DIR } = require('./config');
const { getLanInterfaces } = require('./network');
const { mimeOf } = require('./filetypes');
const rooms = require('./rooms');
const share = require('./share');
const smtp = require('./smtp');
const ws = require('./websocket');
const { log } = require('./logger');

function findFile(roomParam, id) {
  const roomCode = rooms.cleanRoom(roomParam);
  const file = rooms.getRoom(roomCode).files.find((f) => f.id === id);
  return { roomCode, file };
}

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
  // NOTE: no body parser runs here, we pipe the raw bytes straight into a file.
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
    out.on('error', () => res.status(500).json({ error: 'could not save file' }));
  });

  // Route 4: DOWNLOAD a file (HTTP GET).
  app.get('/download/:room/:id', (req, res) => {
    const { roomCode, file } = findFile(req.params.room, req.params.id);
    if (!file) return res.status(404).send('File not found (it may have been deleted)');
    log('HTTP', `download: ${file.filename}`);
    res.download(path.join(UPLOAD_DIR, roomCode, file.storedName), file.filename);
  });

  // Route 5: PREVIEW a file inside the browser (images, video, audio, PDF, text).
  // Same as download, but "inline", with a safe Content-Type chosen by us (never by the uploader).
  app.get('/view/:room/:id', (req, res) => {
    const { roomCode, file } = findFile(req.params.room, req.params.id);
    if (!file) return res.status(404).send('File not found (it may have been deleted)');
    if (file.kind === 'other') return res.status(415).send('No preview for this file type');

    res.setHeader('Content-Type', mimeOf(file.filename));
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', 'inline');
    // Security: if someone opens an uploaded file directly, it must never run scripts.
    // (PDFs are skipped because Chrome's PDF viewer does not work inside a sandbox.)
    if (file.kind !== 'pdf') res.setHeader('Content-Security-Policy', "sandbox; default-src 'none'; style-src 'unsafe-inline'");
    res.sendFile(path.join(UPLOAD_DIR, roomCode, file.storedName)); // also supports Range requests
  });

  // Route 6: read a user's mailbox (emails saved by our SMTP server).
  app.get('/api/mailbox/:name', (req, res) => {
    res.json(smtp.readMailbox(req.params.name));
  });

  // Route 7: send a mail to EVERYONE in a room (JSON body, so the parser is used on this route only).
  app.post('/api/mail/send', express.json({ limit: '100kb' }), async (req, res) => {
    const fromName = rooms.cleanName(req.body.fromName);
    const room = rooms.cleanRoom(req.body.room);
    const subject = String(req.body.subject || '').replace(/[\r\n]+/g, ' ').trim().slice(0, 120);
    const body = String(req.body.body || '').trim().slice(0, 5000);

    if (!fromName || !room || !subject || !body) {
      return res.status(400).json({ error: 'Please write a subject and a message.' });
    }
    const members = rooms.getRoom(room).members;
    if (!members.has(fromName)) {
      return res.status(403).json({ error: 'You must be in the room to send mail to it.' });
    }

    // Everyone who has ever joined the room (online or offline) gets a copy, including the sender.
    const recipients = [...members];
    const results = await Promise.all(recipients.map((m) => smtp.sendMail(m, subject, body, fromName)));
    const delivered = results.filter(Boolean).length;
    if (!delivered) return res.status(500).json({ error: 'Mail could not be sent.' });

    // The room only learns THAT a mail was sent, never its subject or text.
    ws.notice(room, 'SMTP', `${fromName} sent a mail to the room`);
    ws.broadcast(room, { type: 'newmail' }); // tells browsers to refresh their unread count
    log('SMTP', `room mail in ${room} from ${fromName} delivered to ${delivered} mailbox(es)`);
    res.json({ ok: true, delivered });
  });

  const server = http.createServer(app);
  server.listen(HTTP_PORT, '0.0.0.0', () => log('HTTP', `website ready on port ${HTTP_PORT}`));
  return server; // WebSocket needs this same server object
}

module.exports = { start };
