const WIDTH = 1080;
const HEIGHT = 1440;
const DPI = 72;

const fileInput = document.getElementById("fileInput");
const chooseBtn = document.getElementById("chooseBtn");
const dropZone = document.getElementById("dropZone");
const convertBtn = document.getElementById("convertBtn");
const downloadZipBtn = document.getElementById("downloadZipBtn");
const clearBtn = document.getElementById("clearBtn");
const results = document.getElementById("results");
const statusTitle = document.getElementById("statusTitle");
const statusText = document.getElementById("statusText");
const progressBar = document.getElementById("progressBar");
const downloadName = document.getElementById("downloadName");
const modeSelect = document.getElementById("modeSelect");
const bgColor = document.getElementById("bgColor");
const minKb = document.getElementById("minKb");
const maxKb = document.getElementById("maxKb");

let selectedFiles = [];
let convertedFiles = [];

chooseBtn.addEventListener("click", () => fileInput.click());
dropZone.addEventListener("click", (event) => {
  if (event.target !== chooseBtn) fileInput.click();
});

fileInput.addEventListener("change", (event) => {
  addFiles([...event.target.files]);
  fileInput.value = "";
});

["dragenter", "dragover"].forEach((eventName) => {
  dropZone.addEventListener(eventName, (event) => {
    event.preventDefault();
    dropZone.classList.add("dragging");
  });
});

["dragleave", "drop"].forEach((eventName) => {
  dropZone.addEventListener(eventName, (event) => {
    event.preventDefault();
    dropZone.classList.remove("dragging");
  });
});

dropZone.addEventListener("drop", (event) => {
  const files = [...event.dataTransfer.files].filter((file) => file.type.startsWith("image/"));
  addFiles(files);
});

convertBtn.addEventListener("click", convertAll);

clearBtn.addEventListener("click", () => {
  selectedFiles = [];
  convertedFiles = [];
  results.innerHTML = "";
  progressBar.style.width = "0%";
  convertBtn.disabled = true;
  downloadZipBtn.disabled = true;
  clearBtn.disabled = true;
  setStatus("Ready", "Upload images to start converting.");
});

downloadZipBtn.addEventListener("click", () => {
  if (!convertedFiles.length) return;
  const zipBlob = createZipBlob(convertedFiles.map((file) => ({
    name: file.name,
    bytes: file.bytes
  })));
  downloadBlob(zipBlob, `${getDownloadBaseName()}.zip`);
});

function addFiles(files) {
  const imageFiles = files.filter((file) => file.type.startsWith("image/"));
  if (!imageFiles.length) return;

  selectedFiles.push(...imageFiles);
  convertBtn.disabled = false;
  clearBtn.disabled = false;
  downloadZipBtn.disabled = true;
  setStatus(`${selectedFiles.length} image(s) selected`, "Click Convert Images to make guideline-ready JPEG files.");
}

async function convertAll() {
  if (!selectedFiles.length) return;

  convertedFiles = [];
  results.innerHTML = "";
  downloadZipBtn.disabled = true;
  convertBtn.disabled = true;

  const minimumKb = Math.max(1, Number(minKb.value || 500));
  const maximumKb = Math.max(minimumKb + 1, Number(maxKb.value || 1000));
  const baseName = getDownloadBaseName();
  minKb.value = minimumKb;
  maxKb.value = maximumKb;

  setStatus("Converting...", "Please keep this tab open while images are processed.");

  for (let i = 0; i < selectedFiles.length; i++) {
    const file = selectedFiles[i];
    const percent = Math.round((i / selectedFiles.length) * 100);
    progressBar.style.width = `${percent}%`;

    try {
      const converted = await convertImage(file, {
        mode: modeSelect.value,
        background: bgColor.value,
        minBytes: minimumKb * 1024,
        maxBytes: maximumKb * 1024,
        baseName,
        index: i,
        total: selectedFiles.length
      });

      convertedFiles.push(converted);
      addResultCard(converted);
      setStatus("Converting...", `${i + 1} of ${selectedFiles.length} image(s) completed.`);
    } catch (error) {
      addErrorCard(file.name, error.message || "Could not convert this image.");
    }
  }

  progressBar.style.width = "100%";
  convertBtn.disabled = false;
  downloadZipBtn.disabled = convertedFiles.length === 0;

  setStatus(
    "Done",
    `${convertedFiles.length} image(s) converted. ZIP name will be ${baseName}.zip.`
  );
}

async function convertImage(file, options) {
  const image = await loadImage(file);
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;

  const ctx = canvas.getContext("2d", { alpha: false });
  ctx.fillStyle = options.background;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  drawImageToCanvas(ctx, image, options.mode);

  const jpegBlob = await getBestJpegBlob(canvas, options.maxBytes);
  let bytes = new Uint8Array(await jpegBlob.arrayBuffer());

  bytes = setJpegDpi(bytes, DPI);
  bytes = addJpegPaddingIfNeeded(bytes, options.minBytes, options.maxBytes);

  if (bytes.length > options.maxBytes) {
    const fallbackBlob = await canvasToBlob(canvas, 0.35);
    bytes = new Uint8Array(await fallbackBlob.arrayBuffer());
    bytes = setJpegDpi(bytes, DPI);
    bytes = addJpegPaddingIfNeeded(bytes, options.minBytes, options.maxBytes);
  }

  const outputName = buildOutputFileName(options.baseName, options.index, options.total);
  const blob = new Blob([bytes], { type: "image/jpeg" });
  const url = URL.createObjectURL(blob);

  return {
    originalName: file.name,
    name: outputName,
    blob,
    bytes,
    url,
    sizeKb: bytes.length / 1024,
    dimensions: `${WIDTH}×${HEIGHT}`,
    dpi: DPI
  };
}

function drawImageToCanvas(ctx, image, mode) {
  const sourceRatio = image.width / image.height;
  const targetRatio = WIDTH / HEIGHT;

  let drawWidth;
  let drawHeight;
  let x;
  let y;

  if (mode === "crop") {
    if (sourceRatio > targetRatio) {
      drawHeight = HEIGHT;
      drawWidth = HEIGHT * sourceRatio;
      x = (WIDTH - drawWidth) / 2;
      y = 0;
    } else {
      drawWidth = WIDTH;
      drawHeight = WIDTH / sourceRatio;
      x = 0;
      y = (HEIGHT - drawHeight) / 2;
    }
  } else {
    if (sourceRatio > targetRatio) {
      drawWidth = WIDTH;
      drawHeight = WIDTH / sourceRatio;
      x = 0;
      y = (HEIGHT - drawHeight) / 2;
    } else {
      drawHeight = HEIGHT;
      drawWidth = HEIGHT * sourceRatio;
      x = (WIDTH - drawWidth) / 2;
      y = 0;
    }
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, x, y, drawWidth, drawHeight);
}

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Image could not be loaded."));
    };
    image.src = url;
  });
}

function canvasToBlob(canvas, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => blob ? resolve(blob) : reject(new Error("JPEG export failed.")),
      "image/jpeg",
      quality
    );
  });
}

async function getBestJpegBlob(canvas, maxBytes) {
  let low = 0.25;
  let high = 0.95;
  let bestBlob = null;

  for (let i = 0; i < 10; i++) {
    const quality = (low + high) / 2;
    const blob = await canvasToBlob(canvas, quality);

    if (blob.size <= maxBytes) {
      bestBlob = blob;
      low = quality;
    } else {
      high = quality;
    }
  }

  return bestBlob || canvasToBlob(canvas, 0.25);
}

function setJpegDpi(bytes, dpi) {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return bytes;

  const app0 = createJfifApp0Segment(dpi);
  let offset = 2;

  while (offset + 4 < bytes.length && bytes[offset] === 0xff) {
    const marker = bytes[offset + 1];
    if (marker === 0xda || marker === 0xd9) break;

    const length = (bytes[offset + 2] << 8) + bytes[offset + 3];
    const isApp0 = marker === 0xe0;
    const isJfif = isApp0 &&
      bytes[offset + 4] === 0x4a &&
      bytes[offset + 5] === 0x46 &&
      bytes[offset + 6] === 0x49 &&
      bytes[offset + 7] === 0x46 &&
      bytes[offset + 8] === 0x00;

    if (isJfif) {
      const out = new Uint8Array(bytes);
      const payloadStart = offset + 4;
      out[payloadStart + 7] = 1;
      out[payloadStart + 8] = (dpi >> 8) & 0xff;
      out[payloadStart + 9] = dpi & 0xff;
      out[payloadStart + 10] = (dpi >> 8) & 0xff;
      out[payloadStart + 11] = dpi & 0xff;
      return out;
    }

    offset += 2 + length;
  }

  const out = new Uint8Array(bytes.length + app0.length);
  out.set(bytes.slice(0, 2), 0);
  out.set(app0, 2);
  out.set(bytes.slice(2), 2 + app0.length);
  return out;
}

function createJfifApp0Segment(dpi) {
  return new Uint8Array([
    0xff, 0xe0,
    0x00, 0x10,
    0x4a, 0x46, 0x49, 0x46, 0x00,
    0x01, 0x01,
    0x01,
    (dpi >> 8) & 0xff, dpi & 0xff,
    (dpi >> 8) & 0xff, dpi & 0xff,
    0x00, 0x00
  ]);
}

function addJpegPaddingIfNeeded(bytes, minBytes, maxBytes) {
  if (bytes.length >= minBytes) return bytes;
  if (bytes[bytes.length - 2] !== 0xff || bytes[bytes.length - 1] !== 0xd9) return bytes;

  const targetBytes = Math.min(maxBytes - 1024, minBytes + 10 * 1024);
  if (targetBytes <= bytes.length) return bytes;

  let remaining = targetBytes - bytes.length;
  const segments = [];

  while (remaining > 0) {
    const payloadLength = Math.max(1, Math.min(65533, remaining - 4));
    const segmentLength = payloadLength + 2;
    const segment = new Uint8Array(payloadLength + 4);
    segment[0] = 0xff;
    segment[1] = 0xfe;
    segment[2] = (segmentLength >> 8) & 0xff;
    segment[3] = segmentLength & 0xff;
    segment.fill(0x50, 4);
    segments.push(segment);
    remaining -= segment.length;
  }

  const totalLength = bytes.length + segments.reduce((sum, segment) => sum + segment.length, 0);
  if (totalLength > maxBytes) return bytes;

  const out = new Uint8Array(totalLength);
  let position = 0;
  out.set(bytes.slice(0, bytes.length - 2), position);
  position += bytes.length - 2;

  for (const segment of segments) {
    out.set(segment, position);
    position += segment.length;
  }

  out.set(bytes.slice(bytes.length - 2), position);
  return out;
}

function addResultCard(file) {
  const card = document.createElement("article");
  card.className = "result-card";

  const img = document.createElement("img");
  img.className = "result-preview";
  img.src = file.url;
  img.alt = file.name;

  const body = document.createElement("div");
  body.className = "result-body";

  const title = document.createElement("h3");
  title.textContent = file.name;

  const meta = document.createElement("div");
  meta.className = "meta";
  meta.innerHTML = `
    <span><b>Size</b><em>${file.sizeKb.toFixed(1)} KB</em></span>
    <span><b>Dimensions</b><em>${file.dimensions}</em></span>
    <span><b>Ratio</b><em>3:4</em></span>
    <span><b>DPI</b><em>${file.dpi}</em></span>
    <span><b>Format</b><em>JPEG</em></span>
  `;

  const link = document.createElement("a");
  link.href = file.url;
  link.download = file.name;
  link.className = "download-link";
  link.textContent = `Download ${file.name}`;

  body.append(title, meta, link);
  card.append(img, body);
  results.prepend(card);
}

function addErrorCard(name, message) {
  const card = document.createElement("article");
  card.className = "result-card error";
  card.innerHTML = `
    <div class="result-body">
      <h3>${escapeHtml(name)}</h3>
      <div class="meta"><span><b>Error</b><em>${escapeHtml(message)}</em></span></div>
    </div>
  `;
  results.prepend(card);
}

function setStatus(title, text) {
  statusTitle.textContent = title;
  statusText.textContent = text;
}

function getDownloadBaseName() {
  return sanitizeFileName(downloadName.value || "photo shoot") || "photo_shoot";
}

function sanitizeFileName(name) {
  return String(name)
    .trim()
    .replace(/\.[^.]+$/, "")
    .replace(/[^a-z0-9-_]+/gi, "_")
    .replace(/^_+|_+$/g, "")
    .toLowerCase();
}

function buildOutputFileName(baseName, index, total) {
  if (total === 1) return `${baseName}.jpeg`;

  const digits = String(total).length < 2 ? 2 : String(total).length;
  const number = String(index + 1).padStart(digits, "0");
  return `${baseName}_${number}.jpeg`;
}

function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

/* Standalone ZIP creator: no CDN/library needed. */
function createZipBlob(files) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const file of files) {
    const nameBytes = new TextEncoder().encode(file.name);
    const data = file.bytes;
    const crc = crc32(data);
    const modTime = getDosTime();
    const modDate = getDosDate();

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const local = new DataView(localHeader.buffer);
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0, true);
    local.setUint16(8, 0, true);
    local.setUint16(10, modTime, true);
    local.setUint16(12, modDate, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, data.length, true);
    local.setUint32(22, data.length, true);
    local.setUint16(26, nameBytes.length, true);
    local.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, data);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const central = new DataView(centralHeader.buffer);
    central.setUint32(0, 0x02014b50, true);
    central.setUint16(4, 20, true);
    central.setUint16(6, 20, true);
    central.setUint16(8, 0, true);
    central.setUint16(10, 0, true);
    central.setUint16(12, modTime, true);
    central.setUint16(14, modDate, true);
    central.setUint32(16, crc, true);
    central.setUint32(20, data.length, true);
    central.setUint32(24, data.length, true);
    central.setUint16(28, nameBytes.length, true);
    central.setUint16(30, 0, true);
    central.setUint16(32, 0, true);
    central.setUint16(34, 0, true);
    central.setUint16(36, 0, true);
    central.setUint32(38, 0, true);
    central.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + data.length;
  }

  const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0);
  const centralOffset = offset;
  const endHeader = new Uint8Array(22);
  const end = new DataView(endHeader.buffer);
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(4, 0, true);
  end.setUint16(6, 0, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, centralSize, true);
  end.setUint32(16, centralOffset, true);
  end.setUint16(20, 0, true);

  return new Blob([...localParts, ...centralParts, endHeader], { type: "application/zip" });
}

function getDosTime() {
  const now = new Date();
  return (now.getHours() << 11) | (now.getMinutes() << 5) | Math.floor(now.getSeconds() / 2);
}

function getDosDate() {
  const now = new Date();
  return ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
}

const crcTable = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes) {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = crcTable[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}
