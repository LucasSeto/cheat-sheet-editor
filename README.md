# Pixelpaper

A browser-based page editor for placing and styling text, colored shapes, and images with pixel-level positioning. Documents are saved automatically in the browser and can be exported as a PDF plus an editable project JSON file.

## Run locally

```sh
python -m http.server 8000
```

Open `http://localhost:8000` in a browser. PDF export loads jsPDF from jsDelivr; the editor and local document storage work without it.

The GitHub Actions workflow deploys the static site to GitHub Pages whenever changes are pushed to `main`. Enable **Settings → Pages → Build and deployment → GitHub Actions** in the repository to publish it.

Documents are stored in the browser's local storage on the current device. Images are stored with the document as data URLs, so large images may exceed the browser's storage limit.

## Editing

- Add plain text or upload images with the toolbar. Open **Shapes** to choose a rectangle, rounded rectangle, triangle, or oval. Adjust a rounded rectangle's corner radius in its properties.
- Select text to edit its content and typography; select a shape to change its fill color.
- Adjust opacity for any selected object, and set its exact X/Y position and size.
- Drag objects on the page, use the resize handles to stretch them horizontally or vertically, or enter exact dimensions.
- Drag layers in the layer list, or use **Bring backward** and **Bring forward**, to change stacking order. The layer list and PDF follow the same order.
- All pages are shown in a scrollable workspace. Add or remove pages, then drag objects between page canvases. PDF export includes every page.
- Choose A4, US Letter, US Legal, A3, or A5 from the Paper size control. The selected size is saved with the document and used for PDF export.
- Copy and paste selected objects with Ctrl/Cmd+C and Ctrl/Cmd+V.
- Move selected objects with the arrow keys one pixel at a time. Hold Shift with an arrow key to move 10 pixels.
- Delete the selected object with Delete or Backspace.
- **Download PDF + project** saves a PDF and `pixelpaper-project.json`; use **Open project** to import that JSON and continue editing.
