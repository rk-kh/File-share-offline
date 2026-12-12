// All ports and folders in ONE place, so the viva answer is easy: "see config.js"
const path = require('path');

module.exports = {
  HTTP_PORT: 5000, // website + REST API + WebSocket (HTTP and WebSocket share this port)
  TCP_PORT: 6000,  // raw TCP file receiver
  UDP_PORT: 7000,  // UDP broadcast (discovery + notices)
  SMTP_PORT: 2525, // our own local mail server
  UPLOAD_DIR: path.join(__dirname, '..', 'uploads'),
  MAIL_DIR: path.join(__dirname, '..', 'mailbox'),
};
