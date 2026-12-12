// Helpers to find this laptop's IP address on the LAN.
const os = require('os');

// Returns [{ address: '192.168.1.10', netmask: '255.255.255.0' }, ...]
function getLanInterfaces() {
  const result = [];
  const all = os.networkInterfaces();
  for (const name of Object.keys(all)) {
    for (const item of all[name]) {
      if (item.family === 'IPv4' && !item.internal) {
        result.push({ address: item.address, netmask: item.netmask });
      }
    }
  }
  return result;
}

// Broadcast address = IP with all "host" bits set to 1.
// Example: 192.168.1.10 + 255.255.255.0  ->  192.168.1.255
function getBroadcastAddress(address, netmask) {
  const ip = address.split('.').map(Number);
  const mask = netmask.split('.').map(Number);
  return ip.map((part, i) => (part & mask[i]) | (~mask[i] & 255)).join('.');
}

module.exports = { getLanInterfaces, getBroadcastAddress };
