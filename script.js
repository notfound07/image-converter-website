const imageInput = document.getElementById("imageInput");
const chooseBtn = document.getElementById("chooseBtn");
const dropZone = document.getElementById("dropZone");
const qualityRange = document.getElementById("qualityRange");
const qualityValue = document.getElementById("qualityValue");
const maxWidthInput = document.getElementById("maxWidth");
const maxHeightInput = document.getElementById("maxHeight");
const keepRatioInput = document.getElementById("keepRatio");
const convertBtn = document.getElementById("convertBtn");
const downloadZipBtn = document.getElementById("downloadZipBtn");
const clearBtn = document.getElementById("clearBtn");
const fileList = document.getElementById("fileList");
const summaryText = document.getElementById("summaryText");
const statusText = document.getElementById("statusText");
const progressCount = document.getElementById("progressCount");
const progressFill = document.getElementById("progressFill");

let selectedFiles = [];
let convertedFiles = [];

chooseBtn.addEventListener("click", (event) => {
  event.stopPropagation();
  imageInput.click();
});

dropZone.addEventListener("click", () => imageInput.click());

qualityRange.addEventListener("input", () => {
  qualityValue.textContent = qualityRange.value;
});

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
  const droppedFiles = Array.from(event.dataTransfer.files);
  addFiles(droppedFiles);
});

convertBtn.addEventListener("click", convertAllImages);
downloadZipBtn.addEventListener("click", downloadZip);
clearBtn.addEventListener("click", clearAll);

function addFiles(files) {
  const imageFiles = files.filter((file) => file.type.startsWith("image/"));

  if (!imageFiles.length) {
    alert("Please select valid image files.");
    return;
  }

  const mappedFiles = imageFiles.map((file) => ({
    id: crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`,
    file,
    status: "Ready",
    convertedBlob: null,
    convertedUrl: "",
    convertedSize: 0,
    error: ""
  }));

  selectedFiles = [...selectedFiles, ...mappedFiles];
  convertedFiles = [];
  renderFiles();
  updateButtons();
  updateProgress(0, selectedFiles.length, "Images selected. Ready to convert.");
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

  fileList.innerHTML = selectedFiles
    .map((item) => {
      const thumbUrl = URL.createObjectURL(item.file);
      const sizeText = formatBytes(item.file.size);
      const convertedText = item.convertedSize ? ` → ${formatBytes(item.convertedSize)}` : "";
      const statusClass =
        item.status === "Converted" ? "done" : item.status === "Error" ? "error" : "";

      return `
        <article class="file-card" data-id="${item.id}">
          <img src="${thumbUrl}" class="thumb" alt="${escapeHTML(item.file.name)}" onload="URL.revokeObjectURL(this.src)" />
          <div class="file-meta">
            <div class="file-name" title="${escapeHTML(item.file.name)}">${escapeHTML(item.file.name)}</div>
            <div class="file-detail">${sizeText}${convertedText}</div>
            <span class="file-status ${statusClass}">${escapeHTML(item.status)}</span>
            ${
              item.convertedUrl
                ? `<br><a class="single-download" href="${item.convertedUrl}" download="${getWebPName(item.file.name)}">Download WebP</a>`
                : ""
            }
          </div>
        </article>
      `;
    })
    .join("");
}

async function convertAllImages() {
  if (!selectedFiles.length) return;

  convertBtn.disabled = true;
  downloadZipBtn.disabled = true;
  convertedFiles = [];
  updateProgress(0, selectedFiles.length, "Converting images...");

  for (let i = 0; i < selectedFiles.length; i++) {
    const item = selectedFiles[i];

    try {
      item.status = "Converting";
      renderFiles();

      const blob = await convertImageToWebP(item.file);
      const url = URL.createObjectURL(blob);

      item.convertedBlob = blob;
      item.convertedUrl = url;
      item.convertedSize = blob.size;
      item.status = "Converted";

      convertedFiles.push({
        name: getWebPName(item.file.name),
        blob
      });
    } catch (error) {
      console.error(error);
      item.status = "Error";
      item.error = error.message || "Conversion failed";
    }

    updateProgress(i + 1, selectedFiles.length, `Converted ${i + 1} of ${selectedFiles.length}`);
    renderFiles();

    // Allows UI to update smoothly for large batches.
    await wait(40);
  }

  const successCount = convertedFiles.length;
  statusText.textContent = successCount
    ? `Done. ${successCount} image${successCount > 1 ? "s" : ""} converted.`
    : "Conversion failed. Please try different images.";

  convertBtn.disabled = false;
  downloadZipBtn.disabled = successCount === 0;
  clearBtn.disabled = false;
}

function convertImageToWebP(file) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    const objectUrl = URL.createObjectURL(file);

    image.onload = () => {
      URL.revokeObjectURL(objectUrl);

      const { width, height } = getTargetSize(image.width, image.height);

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;

      const ctx = canvas.getContext("2d");
      ctx.drawImage(image, 0, 0, width, height);

      const quality = Number(qualityRange.value) / 100;

      canvas.toBlob(
        (blob) => {
          if (!blob) {
            reject(new Error("Your browser could not convert this image."));
            return;
          }

          resolve(blob);
        },
        "image/webp",
        quality
      );
    };

    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Unable to read image file."));
    };

    image.src = objectUrl;
  });
}

function getTargetSize(originalWidth, originalHeight) {
  const maxWidth = Number(maxWidthInput.value);
  const maxHeight = Number(maxHeightInput.value);
  const keepRatio = keepRatioInput.checked;

  if (!maxWidth && !maxHeight) {
    return {
      width: originalWidth,
      height: originalHeight
    };
  }

  if (!keepRatio) {
    return {
      width: maxWidth || originalWidth,
      height: maxHeight || originalHeight
    };
  }

  const widthRatio = maxWidth ? maxWidth / originalWidth : 1;
  const heightRatio = maxHeight ? maxHeight / originalHeight : 1;
  const ratio = Math.min(widthRatio, heightRatio, 1);

  return {
    width: Math.round(originalWidth * ratio),
    height: Math.round(originalHeight * ratio)
  };
}

async function downloadZip() {
  if (!convertedFiles.length) return;

  if (typeof JSZip === "undefined") {
    alert("ZIP library could not load. Please check your internet connection or use individual downloads.");
    return;
  }

  downloadZipBtn.disabled = true;
  statusText.textContent = "Creating ZIP file...";

  const zip = new JSZip();

  convertedFiles.forEach((file) => {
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
  link.download = "converted-webp-images.zip";
  document.body.appendChild(link);
  link.click();
  link.remove();

  URL.revokeObjectURL(zipUrl);
  statusText.textContent = "ZIP downloaded successfully.";
  downloadZipBtn.disabled = false;
}

function clearAll() {
  selectedFiles.forEach((item) => {
    if (item.convertedUrl) URL.revokeObjectURL(item.convertedUrl);
  });

  selectedFiles = [];
  convertedFiles = [];
  renderFiles();
  updateButtons();
  updateProgress(0, 0, "No images selected");
}

function updateButtons() {
  const hasFiles = selectedFiles.length > 0;
  convertBtn.disabled = !hasFiles;
  clearBtn.disabled = !hasFiles;
  downloadZipBtn.disabled = convertedFiles.length === 0;
}

function updateProgress(done, total, text) {
  statusText.textContent = text;
  progressCount.textContent = `${done} / ${total}`;
  progressFill.style.width = total ? `${(done / total) * 100}%` : "0%";
}

function getWebPName(fileName) {
  const cleanName = fileName.replace(/\.[^/.]+$/, "");
  return `${cleanName}.webp`;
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
