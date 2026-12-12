// Prints every network event in the terminal with its protocol name.
// During the demo this shows the examiner which protocol is working.
function log(protocol, message) {
  const time = new Date().toLocaleTimeString();
  console.log(`[${time}] [${protocol.padEnd(9)}] ${message}`);
}

module.exports = { log };
