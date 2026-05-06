# Bulk Image to WebP Converter

A static website to convert multiple images into WebP format directly in the browser.

## Features

- Bulk image upload
- Drag and drop support
- Convert JPG, PNG, JPEG, BMP, GIF, WebP and other browser-supported image formats
- Quality control from 10% to 100%
- Optional max width and max height resize
- Download individual WebP files
- Download all converted images as one ZIP file
- No server upload; images are processed inside the user's browser

## How to Run Locally

Open `index.html` directly in your browser.

For best results, run it with a local server:

```bash
npx serve
```

or with VS Code Live Server.

## How to Deploy on Hostinger

1. Open Hostinger hPanel.
2. Go to File Manager.
3. Open `public_html`.
4. Upload these files:
   - `index.html`
   - `style.css`
   - `script.js`
5. Open your domain.

## Important Note

The ZIP download uses JSZip from CDN:

```html
<script src="https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js"></script>
```

Internet is required for the ZIP library to load. Individual WebP downloads still work after conversion.
