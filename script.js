const imageInput = document.getElementById("imageInput");
const chooseBtn = document.getElementById("chooseBtn");
const dropZone = document.getElementById("dropZone");

const resizeMode = document.getElementById("resizeMode");
const targetWidth = document.getElementById("targetWidth");
const targetHeight = document.getElementById("targetHeight");
const percentage = document.getElementById("percentage");
const outputFormat = document.getElementById("outputFormat");
const backgroundMode = document.getElementById("backgroundMode");
const qualityRange = document.getElementById("qualityRange");
const qualityValue = document.getElementById("qualityValue");
const dontUpscale = document.getElementById("dontUpscale");

const widthField = document.getElementById("widthField");
const heightField = document.getElementById("heightField");
const percentageField = document.getElementById("percentageField");
const backgroundField = document.getElementById("backgroundField");
const qualityGroup = document.getElementById("qualityGroup");
const dontUpscaleRow = document.getElementById("dontUpscaleRow");

const resizeBtn = document.getElementById("resizeBtn");
const downloadZipBtn = document.getElementById("downloadZipBtn");
const clearBtn = document.getElementById("clearBtn");

const fileList = document.getElementById("fileList");
const summaryText = document.getElementById("summaryText");
const statusText = document.getElementById("statusText");
const progressCount = document.getElementById("progressCount");
const progressFill = document.getElementById("progressFill");

let selectedFiles = [];
let resizedFiles = [];

chooseBtn.addEventListener("click", (event) => {
  event.stopPropagation();
  imageInput.click();
});

dropZone.addEventListener("click", () => imageInput.click());

imageInput.addEventListener("change", (event) => {
  addFiles(Array.from(event.target.files));
  imageInput.value = "";
});

["dragenter", "dragover"].forEach((eventName) => {
  dropZone.addEventListener(eventName, (event) => {
    event.preventDefault();
    dropZone.classList.add("active");
  });
});

["dragleave", "drop"].forEach((eventName) => {
  dropZone.addEventListener(eventName, (event) => {
    event.preventDefault();
    dropZone.classList.remove("active");
  });
});

dropZone.addEventListener("drop", (event) => {
  addFiles(Array.from(event.dataTransfer.files));
});

resizeMode.addEventListener("change", updateModeUI);
outputFormat.addEventListener("change", updateFormatUI);

qualityRange.addEventListener("input", () => {
  qualityValue.textContent = qualityRange.value;
});

resizeBtn.addEventListener("click", resizeAllImages);
downloadZipBtn.addEventListener("click", downloadZip);
clearBtn.addEventListener("click", clearAll);

updateModeUI();
updateFormatUI();

function addFiles(files) {
  const images = files.filter((file) => file.type.startsWith("image/"));

  if (!images.length) {
    alert("Please select valid image files.");
    return;
  }

  const mapped = images.map((file) => ({
    id: getId(),
    file,
    status: "Ready",
    originalWidth: 0,
    originalHeight: 0,
    newWidth: 0,
    newHeight: 0,
    resizedBlob: null,
    resizedUrl: "",
    resizedSize: 0,
    error: ""
  }));

  selectedFiles = [...selectedFiles, ...mapped];
  resizedFiles = [];
  updateProgress(0, selectedFiles.length, "Images selected. Ready to resize.");
  updateButtons();
  renderFiles();
}

function updateModeUI() {
  const mode = resizeMode.value;

  widthField.classList.toggle("hidden", mode === "height" || mode === "percent");
  heightField.classList.toggle("hidden", mode === "width" || mode === "percent");
  percentageField.classList.toggle("hidden", mode !== "percent");

  backgroundField.classList.toggle("hidden", !["canvas", "crop", "stretch"].includes(mode));
  dontUpscaleRow.classList.toggle("hidden", !["canvas", "max", "width", "height", "percent"].includes(mode));
}

function updateFormatUI() {
  const mime = outputFormat.value;
  qualityGroup.classList.toggle("hidden", mime === "image/png");
}

async function resizeAllImages() {
  if (!selectedFiles.length) return;
  if (!validateSettings()) return;

  resizeBtn.disabled = true;
  downloadZipBtn.disabled = true;
  resizedFiles = [];

  updateProgress(0, selectedFiles.length, "Resizing images...");

  for (let i = 0; i < selectedFiles.length; i++) {
    const item = selectedFiles[i];

    try {
      item.status = "Resizing";
      renderFiles();

      const result = await resizeImage(item.file);

      item.originalWidth = result.originalWidth;
      item.originalHeight = result.originalHeight;
      item.newWidth = result.newWidth;
      item.newHeight = result.newHeight;
      item.resizedBlob = result.blob;
      item.resizedSize = result.blob.size;

      if (item.resizedUrl) URL.revokeObjectURL(item.resizedUrl);
      item.resizedUrl = URL.createObjectURL(result.blob);
      item.status = "Resized";

      resizedFiles.push({
        name: getOutputName(item.file.name, result.outputMime),
        blob: result.blob
      });
    } catch (error) {
      console.error(error);
      item.status = "Error";
      item.error = error.message || "Resize failed";
    }

    updateProgress(i + 1, selectedFiles.length, `Resized ${i + 1} of ${selectedFiles.length}`);
    renderFiles();
    await wait(30);
  }

  const total = resizedFiles.length;
  statusText.textContent = total
    ? `Done. ${total} image${total > 1 ? "s" : ""} resized.`
    : "Resize failed. Please try different settings.";

  resizeBtn.disabled = false;
  downloadZipBtn.disabled = total === 0;
  clearBtn.disabled = false;
}

function validateSettings() {
  const mode = resizeMode.value;
  const width = Number(targetWidth.value);
  const height = Number(targetHeight.value);
  const percent = Number(percentage.value);

  if (["canvas", "crop", "stretch", "max"].includes(mode) && (!width || !height)) {
    alert("Please enter both width and height.");
    return false;
  }

  if (mode === "width" && !width) {
    alert("Please enter width.");
    return false;
  }

  if (mode === "height" && !height) {
    alert("Please enter height.");
    return false;
  }

  if (mode === "percent" && (!percent || percent <= 0)) {
    alert("Please enter a valid percentage.");
    return false;
  }

  return true;
}

function resizeImage(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);

      const originalWidth = img.width;
      const originalHeight = img.height;
      const outputMime = getOutputMime(file);
      const canvasInfo = getCanvasAndDrawInfo(originalWidth, originalHeight);

      const canvas = document.createElement("canvas");
      canvas.width = canvasInfo.canvasWidth;
      canvas.height = canvasInfo.canvasHeight;

      const ctx = canvas.getContext("2d");

      paintBackground(ctx, canvas.width, canvas.height, outputMime);

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";

      ctx.drawImage(
        img,
        canvasInfo.sourceX,
        canvasInfo.sourceY,
        canvasInfo.sourceWidth,
        canvasInfo.sourceHeight,
        canvasInfo.drawX,
        canvasInfo.drawY,
        canvasInfo.drawWidth,
        canvasInfo.drawHeight
      );

      const quality = outputMime === "image/png" ? undefined : Number(qualityRange.value) / 100;

      canvas.toBlob(
        (blob) => {
          if (!blob) {
            reject(new Error("Your browser could not resize this image."));
            return;
          }

          resolve({
            blob,
            originalWidth,
            originalHeight,
            newWidth: canvas.width,
            newHeight: canvas.height,
            outputMime
          });
        },
        outputMime,
        quality
      );
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Unable to read this image."));
    };

    img.src = objectUrl;
  });
}

function getCanvasAndDrawInfo(originalWidth, originalHeight) {
  const mode = resizeMode.value;
  const width = Number(targetWidth.value);
  const height = Number(targetHeight.value);
  const percent = Number(percentage.value);
  const preventUpscale = dontUpscale.checked;

  let canvasWidth = originalWidth;
  let canvasHeight = originalHeight;

  let sourceX = 0;
  let sourceY = 0;
  let sourceWidth = originalWidth;
  let sourceHeight = originalHeight;

  let drawX = 0;
  let drawY = 0;
  let drawWidth = originalWidth;
  let drawHeight = originalHeight;

  if (mode === "canvas") {
    canvasWidth = width;
    canvasHeight = height;

    const ratio = Math.min(width / originalWidth, height / originalHeight);
    const finalRatio = preventUpscale ? Math.min(ratio, 1) : ratio;

    drawWidth = Math.round(originalWidth * finalRatio);
    drawHeight = Math.round(originalHeight * finalRatio);
    drawX = Math.round((width - drawWidth) / 2);
    drawY = Math.round((height - drawHeight) / 2);
  }

  if (mode === "crop") {
    canvasWidth = width;
    canvasHeight = height;

    const sourceRatio = originalWidth / originalHeight;
    const targetRatio = width / height;

    if (sourceRatio > targetRatio) {
      sourceHeight = originalHeight;
      sourceWidth = Math.round(originalHeight * targetRatio);
      sourceX = Math.round((originalWidth - sourceWidth) / 2);
      sourceY = 0;
    } else {
      sourceWidth = originalWidth;
      sourceHeight = Math.round(originalWidth / targetRatio);
      sourceX = 0;
      sourceY = Math.round((originalHeight - sourceHeight) / 2);
    }

    drawWidth = width;
    drawHeight = height;
    drawX = 0;
    drawY = 0;
  }

  if (mode === "stretch") {
    canvasWidth = width;
    canvasHeight = height;
    drawWidth = width;
    drawHeight = height;
    drawX = 0;
    drawY = 0;
  }

  if (mode === "max") {
    const ratio = Math.min(width / originalWidth, height / originalHeight);
    const finalRatio = preventUpscale ? Math.min(ratio, 1) : ratio;

    canvasWidth = Math.round(originalWidth * finalRatio);
    canvasHeight = Math.round(originalHeight * finalRatio);
    drawWidth = canvasWidth;
    drawHeight = canvasHeight;
  }

  if (mode === "width") {
    let ratio = width / originalWidth;
    if (preventUpscale) ratio = Math.min(ratio, 1);

    canvasWidth = Math.round(originalWidth * ratio);
    canvasHeight = Math.round(originalHeight * ratio);
    drawWidth = canvasWidth;
    drawHeight = canvasHeight;
  }

  if (mode === "height") {
    let ratio = height / originalHeight;
    if (preventUpscale) ratio = Math.min(ratio, 1);

    canvasWidth = Math.round(originalWidth * ratio);
    canvasHeight = Math.round(originalHeight * ratio);
    drawWidth = canvasWidth;
    drawHeight = canvasHeight;
  }

  if (mode === "percent") {
    let ratio = percent / 100;
    if (preventUpscale) ratio = Math.min(ratio, 1);

    canvasWidth = Math.round(originalWidth * ratio);
    canvasHeight = Math.round(originalHeight * ratio);
    drawWidth = canvasWidth;
    drawHeight = canvasHeight;
  }

  return {
    canvasWidth: Math.max(1, canvasWidth),
    canvasHeight: Math.max(1, canvasHeight),
    sourceX,
    sourceY,
    sourceWidth,
    sourceHeight,
    drawX,
    drawY,
    drawWidth: Math.max(1, drawWidth),
    drawHeight: Math.max(1, drawHeight)
  };
}

function paintBackground(ctx, width, height, outputMime) {
  let bg = backgroundMode.value;

  if (outputMime === "image/jpeg" && bg === "transparent") {
    bg = "white";
  }

  if (bg === "transparent") {
    return;
  }

  ctx.fillStyle = bg === "black" ? "#000000" : "#ffffff";
  ctx.fillRect(0, 0, width, height);
}

async function downloadZip() {
  if (!resizedFiles.length) return;

  if (typeof JSZip === "undefined") {
    alert("ZIP library could not load. Please check internet connection or use individual downloads.");
    return;
  }

  downloadZipBtn.disabled = true;
  statusText.textContent = "Creating ZIP file...";

  const zip = new JSZip();

  resizedFiles.forEach((file) => {
    zip.file(file.name, file.blob);
  });

  const zipBlob = await zip.generateAsync(
    { type: "blob" },
    (metadata) => {
      progressFill.style.width = `${metadata.percent.toFixed(0)}%`;
    }
  );

  const zipUrl = URL.createObjectURL(zipBlob);
  const link = document.createElement("a");
  link.href = zipUrl;
  link.download = "resized-images.zip";
  document.body.appendChild(link);
  link.click();
  link.remove();

  URL.revokeObjectURL(zipUrl);
  statusText.textContent = "ZIP downloaded successfully.";
  downloadZipBtn.disabled = false;
}

function clearAll() {
  selectedFiles.forEach((item) => {
    if (item.resizedUrl) URL.revokeObjectURL(item.resizedUrl);
  });

  selectedFiles = [];
  resizedFiles = [];

  renderFiles();
  updateButtons();
  updateProgress(0, 0, "No images selected");
}

function renderFiles() {
  if (!selectedFiles.length) {
    fileList.className = "file-list empty";
    fileList.innerHTML = "<p>No files added yet.</p>";
    summaryText.textContent = "Your selected images will appear here.";
    return;
  }

  fileList.className = "file-list";
  summaryText.textContent = `${selectedFiles.length} image${selectedFiles.length > 1 ? "s" : ""} selected`;

  fileList.innerHTML = selectedFiles.map((item) => {
    const thumbUrl = URL.createObjectURL(item.file);
    const statusClass = item.status === "Resized" ? "done" : item.status === "Error" ? "error" : "";

    const dimensions = item.newWidth && item.newHeight
      ? `${item.originalWidth}×${item.originalHeight} → ${item.newWidth}×${item.newHeight}`
      : "Waiting for resize";

    const sizes = item.resizedSize
      ? `${formatBytes(item.file.size)} → ${formatBytes(item.resizedSize)}`
      : formatBytes(item.file.size);

    const downloadName = item.resizedBlob ? getOutputName(item.file.name, getOutputMime(item.file)) : "";

    return `
      <article class="file-card">
        <img src="${thumbUrl}" class="thumb" alt="${escapeHTML(item.file.name)}" onload="URL.revokeObjectURL(this.src)" />
        <div class="file-meta">
          <div class="file-name" title="${escapeHTML(item.file.name)}">${escapeHTML(item.file.name)}</div>
          <div class="file-detail">${dimensions}<br>${sizes}</div>
          <span class="file-status ${statusClass}">${escapeHTML(item.status)}</span>
          ${
            item.resizedUrl
              ? `<br><a class="single-download" href="${item.resizedUrl}" download="${downloadName}">Download image</a>`
              : ""
          }
        </div>
      </article>
    `;
  }).join("");
}

function updateButtons() {
  const hasFiles = selectedFiles.length > 0;
  resizeBtn.disabled = !hasFiles;
  clearBtn.disabled = !hasFiles;
  downloadZipBtn.disabled = resizedFiles.length === 0;
}

function updateProgress(done, total, text) {
  statusText.textContent = text;
  progressCount.textContent = `${done} / ${total}`;
  progressFill.style.width = total ? `${(done / total) * 100}%` : "0%";
}

function getOutputMime(file) {
  if (outputFormat.value !== "original") {
    return outputFormat.value;
  }

  if (["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    return file.type;
  }

  return "image/jpeg";
}

function getOutputName(fileName, mimeType) {
  const name = fileName.replace(/\.[^/.]+$/, "");
  const extension =
    mimeType === "image/png" ? "png" :
    mimeType === "image/webp" ? "webp" :
    "jpg";

  return `${name}.${extension}`;
}

function getId() {
  return crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
}

function formatBytes(bytes) {
  if (bytes === 0) return "0 B";

  const units = ["B", "KB", "MB", "GB"];
  const index = Math.floor(Math.log(bytes) / Math.log(1024));
  const size = bytes / Math.pow(1024, index);

  return `${size.toFixed(size >= 10 || index === 0 ? 0 : 1)} ${units[index]}`;
}

function escapeHTML(value) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
