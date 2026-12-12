// Send a file to NetShare using RAW TCP (no browser, no HTTP).
// Usage:  node cli-client/tcpSend.js <server-ip> <room> <your-name> <file-path>
// Example: node cli-client/tcpSend.js 192.168.1.10 LAB1 Ali ./report.pdf
const net = require('net');
const fs = require('fs');
const path = require('path');

const [host, room, user, filePath] = process.argv.slice(2);
if (!host || !room || !user || !filePath) {
  console.log('Usage: node cli-client/tcpSend.js <server-ip> <room> <your-name> <file-path>');
  process.exit(1);
}

const size = fs.statSync(filePath).size;
const socket = net.connect(6000, host, () => {
  console.log(`Connected to ${host}:6000 over TCP. Sending ${path.basename(filePath)} (${size} bytes)...`);
  // Step 1: header line (JSON + newline)
  socket.write(JSON.stringify({ room, user, filename: path.basename(filePath), size }) + '\n');
  // Step 2: the file bytes
  fs.createReadStream(filePath).pipe(socket, { end: false });
});

socket.on('data', (reply) => {
  console.log('Server replied:', reply.toString().trim());
  socket.end();
});
socket.on('error', (err) => console.log('Connection failed:', err.message));
