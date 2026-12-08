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

* Add plain text or upload images with the toolbar. Open **Shapes** to choose a rectangle, rounded rectangle, triangle, or oval. Adjust a rounded rectangle's corner radius in its properties.
* Select text to edit its content and typography; choose from system and interface fonts. LaTeX is typeset automatically when you use delimiters: `\(\frac{a}{b}\)` or `$x_1$` for inline math, `$$x^2 + y^2 = z^2$$` for display math, and `\(\ce{H2O}\)` for chemistry. Other text stays ordinary text. PDF export captures the rendered text as an image; the project JSON keeps the editable source text and formatting.
* Adjust opacity for any selected object, and set its exact X/Y position and size.
* Drag objects on the page, use the resize handles to stretch them horizontally or vertically, or enter exact dimensions.
* Drag layers in the layer list, or use **Bring backward** and **Bring forward**, to change stacking order. The layer list and PDF follow the same order.
* All pages are shown in a scrollable workspace. Add or remove pages, then drag objects between page canvases. PDF export includes every page.
* Choose A4, US Letter, US Legal, A3, or A5 from the Paper size control. The selected size is saved with the document and used for PDF export.
* Copy and paste selected objects with Ctrl/Cmd+C and Ctrl/Cmd+V.
* Move selected objects with the arrow keys one pixel at a time. Hold Shift with an arrow key to move 10 pixels.
* Delete the selected object with Delete or Backspace.
* **Download PDF + project** saves a PDF and `pixelpaper-project.json`; use **Open project** to import that JSON and continue editing.

## Project JSON format

The exported `pixelpaper-project.json` is a UTF-8 JSON document. It stores the editable project model, not a screenshot. The `text` field contains the original text and LaTeX delimiters; math is rendered in the editor and PDF at display time. Uploaded images are stored as data URLs, so projects with large images can be large.

### Top-level schema

```json
{
  "format": "pixelpaper-project",
  "version": 1,
  "pageWidth": 816,
  "pageHeight": 1056,
  "activePageId": "page-1",
  "pages": []
}

```

* `format` *(required)*: Must be the exact string `"pixelpaper-project"`.
* `version` *(required)*: Project schema version. Import currently accepts `1`.
* `pageWidth` and `pageHeight` *(required)*: Page dimensions in editor pixels. Import requires one of the following supported dimension pairs:
* **A4:** `794` × `1123`
* **US Letter:** `816` × `1056`
* **US Legal:** `816` × `1344`
* **Tabloid:** `1056` × `1632`
* **A3:** `1123` × `1587`
* **A5:** `559` × `794`


* `activePageId` *(required)*: String ID of the page that opens as active. If it does not match a page ID in `pages`, import opens the first page.
* `pages` *(required)*: A non-empty array of page objects. Each page has:
* `id`: Non-empty unique string identifying the page.
* `name`: Visible page label string (e.g., `"Page 1"`). On import, a missing or invalid ID/name is replaced with a generated ID or `Page N`.
* `objects`: Array of editable objects on that page, ordered from **back to front** (matching the layer stacking order—place background cards/shapes before the text objects layered on top of them).



### Object schema & validation rules

Every entry in `objects` requires:

* `id`: Non-empty string, unique across the project.
* `type`: One of `"text"`, `"image"`, or `"shape"`.
* `x`, `y`: Coordinates in editor pixels measured from the page's top-left corner (`0, 0`).
* `width`, `height`: Dimensions in editor pixels; both must be at least `1`.
* `name` *(optional)*: Display name in the layer list.
* `opacity` *(optional)*: Integer percentage from `0` (transparent) to `100` (opaque). Defaults to `100` if omitted.

Type-specific fields:

* **Text (`"type": "text"`)**:
* `text` *(required)*: Editable source string, including any LaTeX delimiters (`\(...\)`, `$...$`, `$$...$$`, `\(\ce{...}\)`). Escape backslashes properly in JSON (e.g., `"\\(\\ce{H2O}\\)"`). Use `\n` for line breaks, and size `width` and `height` generously so wrapped or typeset math does not clip.
* `fontFamily`: One of `"Arial"`, `"Georgia"`, `"Courier New"`, `"Verdana"`, `"Tahoma"`, `"Trebuchet MS"`, `"Times New Roman"`, `"Palatino Linotype"`, `"Garamond"`, `"Comic Sans MS"`, `"Impact"`, `"DM Sans"`, or `"Manrope"` (`DM Sans` and `Manrope` load from Google Fonts; others depend on system font availability).
* `fontSize`: Font size in pixels (e.g., `14`, `22`, `32`).
* `color`: CSS hex color string (e.g., `"#242522"`).
* `bold`, `italic`, `underline`: Booleans (`true` or `false`).
* `align`: One of `"left"`, `"center"`, or `"right"`.
* Older `mathEnabled` fields, if present, are ignored.


* **Image (`"type": "image"`)**:
* `src` *(required)*: A `data:image/...` URL containing the base64-encoded image bytes.
* `name`: Based on the uploaded filename.


* **Shape (`"type": "shape"`)**:
* `shapeType`: Must be a string—one of `"rectangle"`, `"rounded"`, `"triangle"`, or `"oval"`.
* `fillColor` *(required)*: CSS hex color string (e.g., `"#397b55"`).
* `cornerRadius` *(optional, rounded rectangles only)*: Corner radius in pixels; defaults to `18` if omitted.



### Import validation & storage

* Import checks `format`, `version`, `pageWidth`/`pageHeight`, and each object's `id`, `type`, bounds (`width >= 1`, `height >= 1`), and required type-specific value (`text`, image `src`, or shape `fillColor`). If any object is invalid, import is rejected with an error.
* Most additional object fields pass through loading and saving; older unused text background and corner styling fields are stripped during normalization.
* Browser autosave uses `localStorage` under the key `pixelpaper-document-v1` (storing `pages`, `activePageId`, `pageSizeId`, `pageWidth`, and `pageHeight`). Use **Download PDF + project** and **Open project** to move editable work between devices.

### Complete valid example

The example below demonstrates back-to-front card layering, inline math, display math, and `mhchem` (`\ce{...}`) chemistry notation on a US Letter page (`816 × 1056`):

```json
{
  "format": "pixelpaper-project",
  "version": 1,
  "pageWidth": 816,
  "pageHeight": 1056,
  "activePageId": "page-1",
  "pages": [
    {
      "id": "page-1",
      "name": "Page 1",
      "objects": [
        {
          "id": "shape-banner-1",
          "type": "shape",
          "name": "Rounded rectangle",
          "shapeType": "rounded",
          "cornerRadius": 16,
          "fillColor": "#eef3f9",
          "opacity": 100,
          "x": 40,
          "y": 40,
          "width": 736,
          "height": 64
        },
        {
          "id": "text-title-1",
          "type": "text",
          "name": "Text",
          "text": "Reference Example: Math & Chemistry",
          "x": 56,
          "y": 54,
          "width": 704,
          "height": 36,
          "fontFamily": "Arial",
          "fontSize": 22,
          "color": "#242522",
          "bold": true,
          "italic": false,
          "underline": false,
          "align": "left",
          "opacity": 100
        },
        {
          "id": "shape-card-1",
          "type": "shape",
          "name": "Rounded rectangle",
          "shapeType": "rounded",
          "cornerRadius": 16,
          "fillColor": "#f9f6f0",
          "opacity": 100,
          "x": 40,
          "y": 128,
          "width": 356,
          "height": 260
        },
        {
          "id": "text-chem-1",
          "type": "text",
          "name": "Text",
          "text": "Equilibrium: \\(\\ce{NO(g) + O3(g) -> NO2(g) + O2(g)}\\)\n\nIon: \\(\\ce{NH4+}\\) and acid \\(\\ce{RCOOH}\\)",
          "x": 56,
          "y": 144,
          "width": 324,
          "height": 228,
          "fontFamily": "Arial",
          "fontSize": 15,
          "color": "#242522",
          "bold": false,
          "italic": false,
          "underline": false,
          "align": "left",
          "opacity": 100
        },
        {
          "id": "shape-card-2",
          "type": "shape",
          "name": "Rounded rectangle",
          "shapeType": "rounded",
          "cornerRadius": 16,
          "fillColor": "#f2f8f4",
          "opacity": 100,
          "x": 420,
          "y": 128,
          "width": 356,
          "height": 260
        },
        {
          "id": "text-math-1",
          "type": "text",
          "name": "Text",
          "text": "Inline: \\(Z_{\\text{eff}} = Z - S\\)\n\n$$\\Delta G^\\circ = -RT\\ln(K)$$",
          "x": 436,
          "y": 144,
          "width": 324,
          "height": 228,
          "fontFamily": "Arial",
          "fontSize": 15,
          "color": "#242522",
          "bold": false,
          "italic": false,
          "underline": false,
          "align": "left",
          "opacity": 100
        }
      ]
    }
  ]
}

```