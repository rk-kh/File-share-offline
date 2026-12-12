// UDP: connectionless, fast, no guarantee of delivery. Perfect for small broadcasts.
// We use it for two things:
//   1. DISCOVERY: every 3 seconds the server shouts "NetShare is here!" to the whole LAN
//   2. NOTICES:   when a file is shared, we broadcast a short message to the LAN
const dgram = require('dgram');
const { UDP_PORT, HTTP_PORT } = require('./config');
const { getLanInterfaces, getBroadcastAddress } = require('./network');
const { log } = require('./logger');

const socket = dgram.createSocket('udp4');

// Send one text message to the broadcast address of every network card (+ localhost).
function broadcast(makeText) {
  const targets = getLanInterfaces().map((nic) => ({
    ip: nic.address,
    to: getBroadcastAddress(nic.address, nic.netmask),
  }));
  targets.push({ ip: '127.0.0.1', to: '127.0.0.1' }); // so a CLI on the same laptop also hears it
  for (const t of targets) {
    socket.send(Buffer.from(makeText(t.ip)), UDP_PORT, t.to, () => {});
  }
}

// Called from share.js when something happens in a room.
function notify(room, text) {
  broadcast(() => `NOTICE|${room}|${text}`);
  log('UDP', `broadcast notice -> room ${room}: ${text}`);
}

function start() {
  socket.on('error', (err) => log('UDP', 'error: ' + err.message));
  socket.bind(() => {
    socket.setBroadcast(true); // without this, the OS blocks broadcast packets
    const announce = () => broadcast((ip) => `NETSHARE|${ip}|${HTTP_PORT}`);
    announce();
    setInterval(announce, 3000);
    log('UDP', `discovery broadcast every 3s on port ${UDP_PORT}`);
  });
}

module.exports = { start, notify };
