// Decides how a shared file can be shown to other users.
//   kind 'image' / 'video' / 'audio' / 'pdf' / 'text' -> can be previewed in the browser
//   kind 'other' (Word, Excel, zip ...)               -> download only
const path = require('path');

const TYPES = {
  jpg: ['image', 'image/jpeg'], jpeg: ['image', 'image/jpeg'], png: ['image', 'image/png'],
  gif: ['image', 'image/gif'], webp: ['image', 'image/webp'], bmp: ['image', 'image/bmp'],
  svg: ['image', 'image/svg+xml'],
  mp4: ['video', 'video/mp4'], webm: ['video', 'video/webm'], mov: ['video', 'video/quicktime'],
  mp3: ['audio', 'audio/mpeg'], wav: ['audio', 'audio/wav'], ogg: ['audio', 'audio/ogg'], m4a: ['audio', 'audio/mp4'],
  pdf: ['pdf', 'application/pdf'],
};
// Plain-text style files. We always send them as text/plain so the browser never runs them.
const TEXT = ['txt', 'md', 'csv', 'json', 'log', 'js', 'py', 'java', 'c', 'cpp', 'h', 'css', 'xml', 'html', 'sql', 'ini', 'yml', 'yaml'];

function extOf(filename) {
  return path.extname(filename).slice(1).toLowerCase();
}

function kindOf(filename) {
  const ext = extOf(filename);
  if (TEXT.includes(ext)) return 'text';
  return TYPES[ext] ? TYPES[ext][0] : 'other';
}

function mimeOf(filename) {
  const ext = extOf(filename);
  if (TEXT.includes(ext)) return 'text/plain; charset=utf-8';
  return TYPES[ext] ? TYPES[ext][1] : 'application/octet-stream';
}

module.exports = { kindOf, mimeOf };
