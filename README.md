# NetShare - LAN Chat and File Sharing (CCN Project)

NetShare is a web application where people on the **same Wi-Fi network** can join a room, **chat in real time**, **share files** and get **notifications**. It works **without internet**: one laptop runs the server, and every other device opens that laptop's local IP in a browser.

The project is built to show the classic **Computer Communication and Networks** protocols working together: **HTTP, TCP, UDP, SMTP** (plus **WebSocket**, which runs on top of TCP).

---

## 1. How to run

**Requirements:** Node.js (version 18 or newer). Internet is needed only once, to run `npm install`.

```bash
cd netshare
npm install        # one time only (needs internet)
npm start          # starts all 5 services
```

The terminal prints the addresses, for example:

```
This laptop  : http://localhost:5000
Other devices: http://192.168.1.10:5000
```

1. On the server laptop open `http://localhost:5000`.
2. On other laptops/phones (same Wi-Fi or hotspot) open `http://192.168.1.10:5000` (use the IP printed by YOUR server).
3. Everyone enters a name and the **same room code**, then clicks **Join room**.

### Using it on a phone (mobile-friendly)
The website is **fully responsive**, so a second user can join from a mobile browser (Chrome, Safari, etc.):

1. Connect the phone to the **same Wi-Fi / hotspot** as the server laptop.
2. In the phone browser type the server address, for example `http://192.168.1.10:5000` (type `http://`, not `https://`).
3. Enter a name and the same room code, then tap **Join room**.

On a phone the room shows **one section at a time** with tabs: **Chat**, **Files**, **People**. An orange dot on a tab means something new arrived there. The email inbox shows the list first; tap an email to read it and tap **Back to inbox** to return. On a laptop all sections are shown side by side.

Phone tips: you can upload a file with **Choose a file** (photos, PDFs and so on); downloads go to the phone's Downloads folder. If the phone cannot open the page, check that it is on the same network and that Windows Firewall allows Node on Private networks. Some phones show "no internet" on a hotspot or router without internet and may switch back to mobile data; if the page does not load, turn mobile data OFF and reconnect to the Wi-Fi.

### Testing without internet
- **One laptop only:** open several browser windows (use a normal and an incognito window for different users) on `http://localhost:5000`.
- **Real demo:** connect all devices to a router with no internet, or to a phone hotspot (mobile data can be OFF). Find the server IP with `ipconfig` (Windows) or `ip a` / `ifconfig` (Linux/Mac).
- **Windows Firewall:** the first time Node starts, click **Allow** for **Private networks**. If other devices cannot connect, this is the usual reason.
- **University Wi-Fi** often has "client isolation" (devices cannot see each other). Use your own hotspot or router for the demo.

---

## 2. Technologies used

| Part | Technology | Why |
|---|---|---|
| Frontend | HTML, CSS, plain JavaScript ("vanilla JS") | No framework, no CDN, so it works offline, is easy to explain, and is responsive (laptop, tablet, phone) |
| Backend | Node.js | Same language as the frontend; has built-in `net` (TCP), `dgram` (UDP), `http` |
| Web server | Express | Small helper to write HTTP routes |
| Live chat | `ws` (WebSocket library) | Real-time two-way connection |
| Email | `smtp-server` (receive) + `nodemailer` (send) | Our own mail server that works on the LAN |

---

## 3. Project structure

```
netshare/
├── package.json            list of libraries + "npm start" command
├── README.md               this file
├── server/                 BACKEND (runs on the server laptop)
│   ├── index.js            starts all 5 services
│   ├── config.js           all port numbers and folders in one place
│   ├── http.js             HTTP: website, upload, download, file preview, mailbox + room-mail API
│   ├── websocket.js        WebSocket: chat, join/leave, online users, delete file, heartbeat
│   ├── tcp.js              RAW TCP: file receiver with our own header format
│   ├── udp.js              UDP: discovery broadcast + notices
│   ├── smtp.js             SMTP: local mail server + email sending + mailbox reading
│   ├── share.js            runs when a file arrives; notifies via WS + UDP + SMTP
│   ├── rooms.js            in-memory storage of rooms, members, messages, files
│   ├── filetypes.js        decides if a file can be previewed (image, video, audio, PDF, text)
│   ├── network.js          finds LAN IP and broadcast address
│   └── logger.js           prints "[time] [PROTOCOL] message" in the terminal
├── public/                 FRONTEND (sent to the browser over HTTP)
│   ├── index.html          join page (name + room code)
│   ├── room.html           chat + files + online users + activity + mailbox/preview windows
│   ├── css/style.css       all styling (includes the phone/tablet layout)
│   └── js/
│       ├── common.js       small helper functions
│       ├── join.js         logic of the join page
│       ├── room.js         WebSocket connection (auto-reconnect), chat, users, activity
│       ├── files.js        file list, preview window, upload, delete button
│       └── mail.js         mailbox window: inbox, read mail, compose mail to the room
├── cli-client/             command-line tools (browsers cannot use raw TCP/UDP)
│   ├── tcpSend.js          send a file using raw TCP
│   └── udpListen.js        listen to UDP broadcasts
├── uploads/                shared files are saved here (one folder per room)
└── mailbox/                received emails are saved here (one folder per user)
```

---

## 4. Ports and protocols

| Protocol | Port | Transport | File | What it does in NetShare |
|---|---|---|---|---|
| HTTP | 5000 | TCP | `http.js` | Sends the website; file upload (POST) and download (GET) |
| WebSocket | 5000 (`/ws`) | TCP | `websocket.js` | Live chat, online list, join/leave events |
| Raw TCP | 6000 | TCP | `tcp.js` | File transfer using our own simple header |
| UDP | 7000 | UDP | `udp.js` | Server announces itself; file notices to the whole LAN |
| SMTP | 2525 | TCP | `smtp.js` | Email notification when a file is shared |

All numbers are in `server/config.js`.

---

## 5. How it works: step-by-step flow

**Step 1: Start.** `npm start` runs `server/index.js`, which starts the HTTP, WebSocket, TCP, UDP and SMTP services.

**Step 2: Discovery (UDP).** Every 3 seconds the server broadcasts `NETSHARE|<ip>|5000` to the LAN broadcast address (for example `192.168.1.255`). Run `node cli-client/udpListen.js` on another laptop to see it.

**Step 3: Open the website (HTTP).** A device types `http://<server-ip>:5000`. The browser sends an HTTP GET request; the server replies with `index.html`, then the CSS and JS files. (TCP carries all of it.)

**Step 4: Join a room (WebSocket).** `join.js` sends the user to `room.html`. `room.js` opens a WebSocket to `ws://<server-ip>:5000/ws` and sends `{type:'join', room, name}`. The server saves the user in that room and sends back the old messages and files. Then it tells everyone in the room the new online list.

**Step 5: Chat (WebSocket).** A message goes browser -> server as JSON. The server stores it and pushes it to every user in the room instantly. No page refresh is needed because the TCP connection stays open.

**Step 6: Share a file, way 1: HTTP (browser).** The browser sends an HTTP POST to `/api/upload`. The body is the raw file; the room, name and filename are in HTTP headers. The server writes the bytes into `uploads/<room>/`.

**Step 7: Share a file, way 2: raw TCP (command line).**
```bash
node cli-client/tcpSend.js <server-ip> <room> <your-name> <file>
```
TCP is only a stream of bytes, so we made our own mini-protocol:
```
Line 1 : {"room":"LAB1","user":"Ali","filename":"a.pdf","size":12345}\n   <- header
Then   : exactly 12345 bytes of the file
Reply  : OK\n
```
The server reads up to the first newline (header), then saves the remaining bytes until `size` bytes have arrived.

**Step 8: Notify everyone (`share.js`).** Whichever way the file arrived, `share.js` runs three notifications:
1. **WebSocket**: the file appears instantly in every browser's "Shared files" list and "Network activity".
2. **UDP**: a broadcast `NOTICE|<room>|<text>` goes to the whole LAN.
3. **SMTP**: an email is sent to every other member currently in the room.

**Step 9: Email (SMTP).** `nodemailer` connects to our own SMTP server on port 2525 and runs the SMTP conversation (`HELO`, `MAIL FROM`, `RCPT TO`, `DATA`, `QUIT`). The server saves the mail in `mailbox/<name>/`. Each user's address is `<name>@netshare.local`. The **Mailbox** button opens a window on top of the room (you stay online) that shows the inbox. This never touches the internet.

**Step 10: Preview and download (HTTP).** "Download" sends an HTTP GET to `/download/<room>/<file-id>` and saves the file. "Preview" sends a GET to `/view/<room>/<file-id>`, and the browser shows the file inside the page (see section 5b).

**Step 11: Leave.** When a tab closes, the WebSocket closes, and the server removes the user and updates everyone's online list.

### 5b. Features added later

**Mailbox window and room mail.** The Mailbox button opens a window above the room, so nobody leaves the room or goes offline. Inside you can read mails and press **Compose mail**. A mail has only a **subject** and a **message**, because it goes to **everyone who has joined the room** (also people who are offline right now) and the sender keeps a copy.
- The browser sends `POST /api/mail/send` (JSON). The server passes the mail to `nodemailer`, which delivers it through our SMTP server (port 2525) into each member's mailbox folder.
- The room's **Network activity** list only shows *"Ali sent a mail to the room"*. The subject and text are **never** broadcast, they can only be read in each person's mailbox.
- The Mailbox button shows an orange counter with the number of unread mails. The server sends a small `newmail` WebSocket message so the counter updates instantly.

**File preview.** Every shared file shows as a card:
| File type | What others see |
|---|---|
| Pictures (jpg, png, gif, webp, svg) | A picture thumbnail in the list; **Preview** opens it large |
| Video / audio (mp4, webm, mp3, wav ...) | **Preview** plays it in the browser |
| PDF | **Preview** shows it in a viewer (if the phone browser cannot show PDFs, use "Open in new tab" or Download) |
| Text and code (txt, md, csv, json, js, py ...) | **Preview** shows the first 20 KB |
| Word, Excel, PowerPoint, zip and others | A coloured file-type tile and **Download** (browsers cannot show these without extra libraries or internet) |

How it works: `filetypes.js` decides the type from the file extension. `GET /view/...` sends the file with the right `Content-Type` and `Content-Disposition: inline`. For safety, the server chooses the content type itself (never the uploader), and uploaded files are served with a sandbox policy so they can never run scripts.

**Delete a shared file.** Only the person who shared a file sees a red **Delete** button on it. After a confirmation, the browser sends `{type:"deleteFile", id}` over the WebSocket. The server checks that the sender is the uploader (so another user cannot delete it even by sending a fake message), removes the file from the `uploads/` folder, and tells every browser to remove the card.

**Auto-reconnect.** If a phone sleeps or Wi-Fi drops, the page shows "Reconnecting..." and joins again by itself. A random session id (kept per browser tab) lets the server know it is the same person, so the name is not blocked.

---

## 6. Viva preparation: questions and answers

**Q: What does your project do?**
It is a LAN collaboration platform. Users on the same network join a room to chat and share files. One laptop is the server; others are clients. No internet is needed.

**Q: Is this client-server or peer-to-peer?**
Client-server. All devices talk to one central server, which forwards chat messages and stores files.

**Q: Can it be used on a mobile phone?**
Yes. The frontend is responsive: CSS media queries switch the layout at 900px width and below. The phone only needs a browser and the same Wi-Fi; nothing is installed on it. On small screens the room page shows Chat, Files and People as tabs.

**Q: How does the room mail work? Is it a private message?**
No, it is a mail to the whole room. The browser sends the subject and text to the server (HTTP POST). The server sends one SMTP mail per room member through our own SMTP server. Everyone only sees in the activity list that a mail was sent; the content is read from the mailbox.

**Q: How do you show a picture or PDF to other users?**
Each shared file gets a URL like `/view/<room>/<id>`. The browser requests it with HTTP GET and the server answers with the file and the correct `Content-Type` (for example `image/png`), so the browser displays it instead of downloading it.

**Q: What is an HTTP Range request? Where did you use it?**
It asks for only part of a file (`Range: bytes=0-20000`). We use it for the text preview so a huge file does not have to be loaded fully. The server answers `206 Partial Content`.

**Q: Who can delete a file? Can someone cheat?**
Only the uploader. The server checks `file.uploader === the name of the WebSocket connection`, so a fake delete message from another user is refused.

**Q: What happens if a phone loses Wi-Fi for a moment?**
The WebSocket closes, the page shows a banner and reconnects automatically. The server also sends a heartbeat (ping) every 30 seconds, so dead connections are removed and the name becomes free again.

**Q: Does it need internet?**
No. It needs a local network (router, hotspot) so devices can reach each other. Internet is used only once to install libraries with `npm install`. The website uses no CDN, so even the colours and fonts load from the server itself.

**Q: What is the difference between Wi-Fi and internet?**
Wi-Fi connects devices to each other wirelessly (a LAN). The internet connects networks around the world. Devices on a Wi-Fi router with no internet can still communicate locally.

**Q: How does a device find the server?**
By its IP address, printed in the server terminal and shown on the join page. Also the server broadcasts its address with UDP every 3 seconds.

**Q: Why TCP for files and UDP for notices?**
TCP is reliable: it guarantees all bytes arrive in order, which a file needs. UDP has no connection and no guarantee, but it is light and supports broadcast, which suits short notices where losing one is harmless.

**Q: What is a UDP broadcast?**
A packet sent to the broadcast address (for example `192.168.1.255`), which every device on that subnet receives. We call `socket.setBroadcast(true)` to allow it.

**Q: What is a WebSocket and how is it different from HTTP?**
HTTP is request-response: the client must ask first. A WebSocket starts as an HTTP request ("upgrade"), then stays open as a TCP connection so either side can send data any time. That is why chat is instant.

**Q: How does a browser load your website?**
It opens a TCP connection to port 5000 and sends `GET / HTTP/1.1`. The server answers `200 OK` with the HTML. The browser then requests the CSS and JS files the same way.

**Q: What is SMTP? Did you use Gmail?**
SMTP is the protocol for sending email. We did not use Gmail. We run our own SMTP server on port 2525 inside the project, so mail is delivered locally and saved as `.eml` files.

**Q: Why did you design your own TCP header?**
TCP has no message boundaries, it is a stream. The receiver must know where the header ends and how many file bytes follow. So we send a JSON line (ending with `\n`) with the filename and size, then the bytes.

**Q: Why a CLI client for TCP and UDP? Why not the browser?**
Browsers do not allow raw TCP or UDP sockets for security reasons. They only allow HTTP and WebSocket. So raw TCP/UDP is shown with command-line tools.

**Q: How do you handle many users at once?**
Node.js is event-driven: one process handles many sockets without blocking, and each connection is an event (multiplexing). We keep users in a `Map` per room.

**Q: What are ports?**
A port identifies a service on a machine. IP address finds the laptop, port finds the program. HTTP 5000, TCP 6000, UDP 7000, SMTP 2525.

**Q: Why do you use `0.0.0.0` when listening?**
It means "accept connections from any network card". If we listened only on `127.0.0.1` (localhost), other devices could not connect.

**Q: Is it secure?**
It is a LAN prototype. We clean room codes and names, escape user text before showing it (prevents HTML injection), and use `path.basename` on filenames (prevents path traversal). There is no encryption or login. A real system would add HTTPS/TLS, authentication and file size limits.

**Q: What are the limitations?**
Data is kept in memory (restart clears chat), there is no user login, no encryption, and the server laptop must stay on. Only devices on the same network can connect (LAN, not WAN).

**Q: How can it work across cities?**
Host the server on a cloud machine with a public IP (or use port forwarding), so it is reachable over the internet (WAN). The code stays the same.

---

## 7. Wireshark: showing the protocols (optional, good for marks)

Capture on your Wi-Fi interface and use these display filters:

| Filter | Shows |
|---|---|
| `tcp.port == 5000` | HTTP and WebSocket traffic (3-way handshake, GET, upgrade) |
| `http` | HTTP requests and responses |
| `websocket` | Chat frames |
| `tcp.port == 6000` | Raw TCP file transfer (you can read the JSON header) |
| `udp.port == 7000` | Discovery and notice broadcasts |
| `tcp.port == 2525` or `smtp` | The SMTP conversation |

Tip: for SMTP, capture on the loopback interface, because nodemailer connects to `127.0.0.1`.

---

## 8. Suggested work split for a group of 3

| Member | Files |
|---|---|
| 1 | `http.js`, `filetypes.js`, `room.html`, `css/style.css`, `join.js`, `files.js` |
| 2 | `websocket.js`, `rooms.js`, `room.js`, `tcp.js`, `udp.js`, `cli-client/` |
| 3 | `smtp.js`, `share.js`, `mail.js`, Wireshark captures, report |

Everyone should still understand the full flow in section 5.

---

## 9. Troubleshooting

| Problem | Fix |
|---|---|
| Other device cannot open the site | Same Wi-Fi? Correct IP? Allow Node in Windows Firewall (Private network). Try a phone hotspot (some routers block device-to-device traffic). |
| "Port already in use" | Close the other copy of the server, or change the port in `server/config.js`. |
| "That name is already used" | Someone in the room has that name. Pick another name. (Reloading your own tab is fine.) |
| No emails in the mailbox | Emails go to members who are **online in the room** when a file is shared, and not to the uploader. Open the mailbox with the same name. |
| UDP listener hears nothing on another laptop | Allow UDP port 7000 in the firewall, and make sure both laptops are on the same subnet. |
| Site looks unstyled offline | The project loads nothing from the internet; hard-refresh the page (Ctrl+F5). |
