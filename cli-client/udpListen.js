// Listen for NetShare UDP broadcasts on the LAN (server discovery + file notices).
// Usage:  node cli-client/udpListen.js
const dgram = require('dgram');

const socket = dgram.createSocket({ type: 'udp4', reuseAddr: true });

socket.on('message', (data, sender) => {
  const parts = data.toString().split('|');
  if (parts[0] === 'NETSHARE') {
    console.log(`[DISCOVERY] NetShare server found -> http://${parts[1]}:${parts[2]}  (sent by ${sender.address})`);
  } else if (parts[0] === 'NOTICE') {
    console.log(`[NOTICE] room ${parts[1]}: ${parts[2]}`);
  }
});

socket.bind(7000, () => console.log('Listening for NetShare broadcasts on UDP port 7000... (Ctrl+C to stop)'));
