// Join page: read name + room code, then go to room.html.
const form = document.getElementById('joinForm');
const nameInput = document.getElementById('name');
const roomInput = document.getElementById('room');
const errorBox = document.getElementById('error');

// Remember the last name used on this device.
nameInput.value = localStorage.getItem('netshare-name') || '';

// "New code" button: make a random 5-character room code (no look-alike letters).
document.getElementById('randomBtn').addEventListener('click', () => {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 5; i++) code += letters[Math.floor(Math.random() * letters.length)];
  roomInput.value = code;
});

form.addEventListener('submit', (event) => {
  event.preventDefault(); // stop the normal form reload
  const name = nameInput.value.replace(/[^A-Za-z0-9 _-]/g, '').trim();
  const room = roomInput.value.toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (!name || !room) {
    errorBox.textContent = 'Enter a name and a room code. Use letters, numbers, - and _ only.';
    return;
  }
  localStorage.setItem('netshare-name', name);
  location.href = `room.html?room=${encodeURIComponent(room)}&name=${encodeURIComponent(name)}`;
});

// Ask the server (HTTP GET) for its address so we can show it on screen.
fetch('/api/info')
  .then((res) => res.json())
  .then((info) => {
    document.getElementById('pHttp').textContent = info.ports.http;
    document.getElementById('pTcp').textContent = info.ports.tcp;
    document.getElementById('pUdp').textContent = info.ports.udp;
    document.getElementById('pSmtp').textContent = info.ports.smtp;
    if (info.ips.length) {
      const box = document.getElementById('serverUrl');
      box.hidden = false;
      box.innerHTML = 'Other devices can join at: ' +
        info.ips.map((ip) => `<code>http://${ip}:${info.ports.http}</code>`).join(' or ');
    }
  })
  .catch(() => {});
