// SMTP = Simple Mail Transfer Protocol (the protocol that sends email).
// We run our OWN tiny mail server inside the project, so email works with NO internet.
//   - smtp-server  : receives mail and saves it as a .eml file in /mailbox/<user>/
//   - nodemailer   : sends mail (acts as the SMTP "client")
// Every user has an address like  ali@netshare.local
const fs = require('fs');
const path = require('path');
const { SMTPServer } = require('smtp-server');
const nodemailer = require('nodemailer');
const { SMTP_PORT, MAIL_DIR } = require('./config');
const { mailKey, cleanName } = require('./rooms');
const { log } = require('./logger');

// ---------- 1. The mail SERVER (receives mail) ----------
function start() {
  const server = new SMTPServer({
    authOptional: true,                       // no password needed (LAN only)
    disabledCommands: ['STARTTLS', 'AUTH'],   // keep the SMTP conversation plain and readable
    onData(stream, session, done) {
      const chunks = [];
      stream.on('data', (c) => chunks.push(c));
      stream.on('end', () => {
        const raw = Buffer.concat(chunks);
        // Save one copy for each recipient.
        for (const rcpt of session.envelope.rcptTo) {
          const user = rcpt.address.split('@')[0];
          const dir = path.join(MAIL_DIR, user);
          fs.mkdirSync(dir, { recursive: true });
          fs.writeFileSync(path.join(dir, Date.now() + '-' + Math.floor(Math.random() * 1000) + '.eml'), raw);
          log('SMTP', `mail delivered to ${rcpt.address}`);
        }
        done();
      });
    },
  });
  server.on('error', (err) => log('SMTP', 'error: ' + err.message));
  server.listen(SMTP_PORT, () => log('SMTP', `local mail server ready on port ${SMTP_PORT}`));
}

// ---------- 2. The mail CLIENT (sends mail) ----------
const transporter = nodemailer.createTransport({
  host: '127.0.0.1',
  port: SMTP_PORT,
  secure: false,
  ignoreTLS: true,
});

function sendMail(toName, subject, text, fromName) {
  const sender = cleanName(fromName) || 'NetShare';
  const senderAddress = `${mailKey(sender)}@netshare.local`;
  return transporter
    .sendMail({
      from: `${sender} <${senderAddress}>`,
      to: `${mailKey(toName)}@netshare.local`,
      subject,
      text,
    })
    .then(() => true)
    .catch((err) => {
      log('SMTP', 'send failed: ' + err.message);
      return false;
    });
}

// ---------- 3. Reading the mailbox (used by the mailbox window in the room page) ----------
function decodeBody(body, encoding) {
  encoding = (encoding || '').toLowerCase();
  if (encoding === 'base64') return Buffer.from(body.replace(/\s/g, ''), 'base64').toString('utf8');
  if (encoding === 'quoted-printable') {
    const unfolded = body.replace(/=\r?\n/g, '');
    const bytes = Buffer.from(unfolded.replace(/=([0-9A-F]{2})/gi, (m, h) => String.fromCharCode(parseInt(h, 16))), 'latin1');
    return bytes.toString('utf8');
  }
  return body;
}

function decodeHeader(value) {
  // Handles =?UTF-8?B?....?= style headers (used for non-English characters)
  value = value.replace(/(\?=)\s+(=\?)/g, '$1$2'); // encoded words next to each other are joined
  return value.replace(/=\?utf-8\?([bq])\?([^?]*)\?=/gi, (m, kind, data) =>
    kind.toLowerCase() === 'b'
      ? Buffer.from(data, 'base64').toString('utf8')
      : decodeBody(data.replace(/_/g, ' '), 'quoted-printable')
  );
}

function parseEmail(raw, id) {
  const split = raw.search(/\r?\n\r?\n/);
  const headText = raw.slice(0, split).replace(/\r?\n[ \t]+/g, ' '); // unfold long headers
  const body = raw.slice(split).replace(/^\s+/, '');
  const headers = {};
  for (const line of headText.split(/\r?\n/)) {
    const i = line.indexOf(':');
    if (i > 0) headers[line.slice(0, i).toLowerCase()] = line.slice(i + 1).trim();
  }
  return {
    id,
    subject: decodeHeader(headers['subject'] || '(no subject)'),
    from: decodeHeader(headers['from'] || ''),
    date: headers['date'] || '',
    body: decodeBody(body, headers['content-transfer-encoding']).trim(),
  };
}

function readMailbox(name) {
  const dir = path.join(MAIL_DIR, mailKey(name));
  if (!mailKey(name) || !fs.existsSync(dir)) return [];
  return fs.readdirSync(dir)
    .filter((f) => f.endsWith('.eml'))
    .sort()
    .reverse() // newest first
    .map((f) => parseEmail(fs.readFileSync(path.join(dir, f), 'utf8'), f));
}

module.exports = { start, sendMail, readMailbox };
