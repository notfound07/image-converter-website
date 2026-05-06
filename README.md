# Bulk Exact Image Resizer

This version fixes the issue where some images stayed at original size.

## Best setting for exact 1200x400

Use:

- Resize Mode: Fit inside exact canvas - Recommended
- Width: 1200
- Height: 400
- Canvas Background: White
- Output Format: Keep Original Format / WebP / JPEG / PNG

Every output file will become exactly 1200x400.

## File name behavior

No "-resized" is added.

Example:

- ajio.webp -> ajio.webp
- amazon.png -> amazon.png
- logo.jpg converted to WebP -> logo.webp

## Modes

- Fit inside exact canvas: final file is exact size, full image visible
- Fill exact size - Crop edges: final file is exact size, fills canvas, may crop
- Force exact size: final file is exact size, may stretch
- Fit within max: final size can be smaller depending on ratio
