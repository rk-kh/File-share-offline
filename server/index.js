// Entry point: starts all five services. Run with:  npm start
const http = require('./http');
const websocket = require('./websocket');
const tcp = require('./tcp');
const udp = require('./udp');
const smtp = require('./smtp');
const { getLanInterfaces } = require('./network');
const { HTTP_PORT } = require('./config');

console.log('\n=== NetShare server starting ===\n');

const httpServer = http.start();   // HTTP  (port 5000)
websocket.attach(httpServer);      // WebSocket on the same server (path /ws)
tcp.start();                       // raw TCP (port 6000)
udp.start();                       // UDP     (port 7000)
smtp.start();                      // SMTP    (port 2525)

setTimeout(() => {
  console.log('\nOpen NetShare from any device on the same network:');
  console.log(`  This laptop : http://localhost:${HTTP_PORT}`);
  for (const nic of getLanInterfaces()) console.log(`  Other devices: http://${nic.address}:${HTTP_PORT}`);
  console.log('\nLive log:\n');
}, 300);
