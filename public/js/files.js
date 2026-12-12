// Room page, part 2: shared files (upload, preview, download, delete).
const filesList = document.getElementById('files');
const fileInput = document.getElementById('fileInput');
const dropBox = document.getElementById('dropBox');
let sharedFiles = []; // every file currently shown in the list

const enc = encodeURIComponent;
const viewUrl = (f) => `/view/${enc(room)}/${f.id}`;       // shows the file inside the browser
const downloadUrl = (f) => `/download/${enc(room)}/${f.id}`; // saves the file

function fileById(id) {
  return sharedFiles.find((f) => f.id === id);
}

// ---------- 1. The file list ----------
function extOf(name) {
  const i = name.lastIndexOf('.');
  return i > 0 ? name.slice(i + 1).toLowerCase() : '';
}

// Colour of the small file-type tile (only used for files without an image preview).
function tileClass(f) {
  const ext = extOf(f.filename);
  if (ext === 'pdf') return 'pdf';
  if (['doc', 'docx', 'odt', 'rtf'].includes(ext)) return 'doc';
  if (['xls', 'xlsx', 'csv'].includes(ext)) return 'xls';
  if (['ppt', 'pptx'].includes(ext)) return 'ppt';
  if (['zip', 'rar', '7z', 'tar', 'gz'].includes(ext)) return 'zip';
  return f.kind; // video, audio, text, or "other"
}

function buildCard(f) {
  const isImage = f.kind === 'image';
  const canPreview = f.kind !== 'other';
  const mine = f.uploader === myName; // only the uploader gets a Delete button
  const li = document.createElement('li');
  li.className = 'file' + (isImage ? ' has-image' : '');
  li.dataset.id = f.id;

  const label = (extOf(f.filename) || 'file').slice(0, 4).toUpperCase();
  li.innerHTML =
    (isImage
      ? `<button type="button" class="thumb" data-act="preview" aria-label="Preview picture"><img loading="lazy" alt="" src="${viewUrl(f)}"></button>`
      : '') +
    '<div class="row">' +
    (isImage
      ? ''
      : `<button type="button" class="tile-btn" data-act="preview" aria-label="Open file"><div class="tile ${tileClass(f)}">${escapeHtml(label)}</div></button>`) +
    `<div class="info"><div class="name">${escapeHtml(f.filename)}</div>` +
    `<div class="meta">${formatSize(f.size)} &middot; ${escapeHtml(f.uploader)} <span class="badge ${f.via}">${f.via}</span></div></div></div>` +
    '<div class="actions">' +
    (canPreview ? '<button type="button" class="btn small" data-act="preview">Preview</button>' : '') +
    `<a class="btn small ghost" href="${downloadUrl(f)}">Download</a>` +
    (mine ? '<button type="button" class="btn small ghost danger" data-act="delete">Delete</button>' : '') +
    '</div>';
  return li;
}

function updateFilesEmpty() {
  let note = filesList.querySelector('.empty');
  if (!sharedFiles.length && !note) {
    note = document.createElement('li');
    note.className = 'empty';
    note.textContent = 'No files shared yet.';
    filesList.appendChild(note);
  } else if (sharedFiles.length && note) {
    note.remove();
  }
}

// Called when we join (or reconnect): draw the whole list from scratch.
function renderFiles(files) {
  filesList.innerHTML = '';
  sharedFiles = [];
  files.forEach((f) => addFile(f, true));
  updateFilesEmpty();
}

// Called when somebody shares a new file. quiet = do not show the "new" dot on the tab.
function addFile(f, quiet) {
  if (fileById(f.id)) return;
  sharedFiles.push(f);
  filesList.prepend(buildCard(f)); // newest on top
  updateFilesEmpty();
  if (!quiet) markUnread('files');
}

function removeFileCard(id) {
  const f = fileById(id);
  sharedFiles = sharedFiles.filter((x) => x.id !== id);
  const card = filesList.querySelector(`.file[data-id="${id}"]`);
  if (card) card.remove();
  updateFilesEmpty();
  if (f && lbFile && lbFile.id === id) {
    closePreview();
    toast('That file was deleted.');
  }
}

// One click handler for all buttons inside the list (event delegation).
filesList.addEventListener('click', async (event) => {
  const button = event.target.closest('[data-act]');
  if (!button) return;
  const f = fileById(button.closest('.file').dataset.id);
  if (!f) return;
  if (button.dataset.act === 'preview') openPreview(f);
  if (button.dataset.act === 'delete') {
    const yes = await confirmDialog('Delete this file?', `"${f.filename}" will be removed for everyone in the room.`, 'Delete');
    if (yes && !send({ type: 'deleteFile', id: f.id })) toast('Not connected. Try again.', true);
  }
});

// ---------- 2. Preview window ----------
const lightbox = document.getElementById('lightbox');
const lbBody = document.getElementById('lbBody');
let lbFile = null;

function openPreview(f) {
  lbFile = f;
  document.getElementById('lbTitle').textContent = f.filename;
  document.getElementById('lbSub').textContent = `${formatSize(f.size)} - shared by ${f.uploader}`;
  document.getElementById('lbDownload').href = downloadUrl(f);
  lbBody.innerHTML = '';

  if (f.kind === 'image') {
    const img = document.createElement('img');
    img.alt = f.filename;
    img.src = viewUrl(f);
    lbBody.appendChild(img);
  } else if (f.kind === 'video' || f.kind === 'audio') {
    const media = document.createElement(f.kind);
    media.controls = true;
    media.src = viewUrl(f);
    if (f.kind === 'video') media.playsInline = true;
    lbBody.appendChild(media);
  } else if (f.kind === 'pdf') {
    const box = document.createElement('div');
    box.style.width = '100%';
    box.innerHTML = `<iframe title="PDF preview" src="${viewUrl(f)}"></iframe>` +
      `<p class="lb-note">PDF not showing? <a href="${viewUrl(f)}" target="_blank" rel="noopener">Open it in a new tab</a> or use Download.</p>`;
    lbBody.appendChild(box);
  } else if (f.kind === 'text') {
    const pre = document.createElement('pre');
    pre.textContent = 'Loading...';
    lbBody.appendChild(pre);
    // Ask only for the first 20 KB (HTTP Range request), so big files do not freeze the page.
    fetch(viewUrl(f), { headers: { Range: 'bytes=0-20000' } })
      .then((res) => res.text())
      .then((text) => { pre.textContent = text + (f.size > 20001 ? '\n\n... (first 20 KB shown, download the file to read the rest)' : ''); })
      .catch(() => { pre.textContent = 'Could not load this file.'; });
  } else {
    lbBody.innerHTML = '<p class="lb-note">There is no preview for this type of file in the browser.<br>Use Download to open it on your device.</p>';
  }
  lightbox.hidden = false;
  lockPage(true);
  document.getElementById('lbClose').focus();
}

function closePreview() {
  lightbox.hidden = true;
  lbBody.innerHTML = ''; // also stops any playing video or audio
  lbFile = null;
  lockPage(false);
}

document.getElementById('lbClose').addEventListener('click', closePreview);
lightbox.addEventListener('click', (e) => { if (e.target === lightbox) closePreview(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !lightbox.hidden) closePreview(); });

// ---------- 3. Upload (HTTP POST) ----------
const progress = document.getElementById('progress');
const progressLabel = document.getElementById('progressLabel');
const bar = document.getElementById('bar');
let uploading = false;

document.getElementById('pickBtn').addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', () => { uploadAll([...fileInput.files]); fileInput.value = ''; });
dropBox.addEventListener('dragover', (e) => { e.preventDefault(); dropBox.classList.add('over'); });
dropBox.addEventListener('dragleave', () => dropBox.classList.remove('over'));
dropBox.addEventListener('drop', (e) => {
  e.preventDefault();
  dropBox.classList.remove('over');
  uploadAll([...e.dataTransfer.files]);
});

// Send the files one after another.
async function uploadAll(files) {
  if (!files.length) return;
  if (uploading) return toast('Please wait until the current upload finishes.', true);
  uploading = true;
  progress.style.display = 'block';
  for (let i = 0; i < files.length; i++) {
    progressLabel.textContent = `Uploading ${i + 1} of ${files.length}: ${files[i].name}`;
    bar.style.width = '0%';
    const ok = await uploadOne(files[i]);
    if (!ok) toast(`Could not upload "${files[i].name}".`, true);
  }
  progress.style.display = 'none';
  uploading = false;
}

// Upload = HTTP POST. We send the raw file as the body and put the details in headers.
function uploadOne(file) {
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/upload');
    xhr.setRequestHeader('Content-Type', 'application/octet-stream');
    xhr.setRequestHeader('x-room', room);
    xhr.setRequestHeader('x-user', enc(myName));
    xhr.setRequestHeader('x-filename', enc(file.name));
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) bar.style.width = (e.loaded / e.total) * 100 + '%'; };
    xhr.onload = () => resolve(xhr.status === 200);
    xhr.onerror = () => resolve(false);
    xhr.send(file);
  });
}
