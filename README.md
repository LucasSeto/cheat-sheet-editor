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
- Select text to edit its content and typography; choose from system and interface fonts. LaTeX is typeset automatically when you use delimiters: `\(\frac{a}{b}\)` or `$x_1$` for inline math, `$$x^2 + y^2 = z^2$$` for display math, and `\(\ce{H2O}\)` for chemistry. Other text stays ordinary text. PDF export captures the rendered text as an image; the project JSON keeps the editable source text and formatting.
- Adjust opacity for any selected object, and set its exact X/Y position and size.
- Drag objects on the page, use the resize handles to stretch them horizontally or vertically, or enter exact dimensions.
- Drag layers in the layer list, or use **Bring backward** and **Bring forward**, to change stacking order. The layer list and PDF follow the same order.
- All pages are shown in a scrollable workspace. Add or remove pages, then drag objects between page canvases. PDF export includes every page.
- Choose A4, US Letter, US Legal, A3, or A5 from the Paper size control. The selected size is saved with the document and used for PDF export.
- Copy and paste selected objects with Ctrl/Cmd+C and Ctrl/Cmd+V.
- Move selected objects with the arrow keys one pixel at a time. Hold Shift with an arrow key to move 10 pixels.
- Delete the selected object with Delete or Backspace.
- **Download PDF + project** saves a PDF and `pixelpaper-project.json`; use **Open project** to import that JSON and continue editing.

## Project JSON format

The exported `pixelpaper-project.json` is a UTF-8 JSON document. It stores the editable project model, not a screenshot. The text field contains the original text and LaTeX delimiters; math is rendered in the editor and PDF at display time. Uploaded images are stored as data URLs, so projects with large images can be large.

The top-level object has this structure:

```json
{
  "format": "pixelpaper-project",
  "version": 1,
  "pageWidth": 794,
  "pageHeight": 1123,
  "activePageId": "page-id",
  "pages": []
}
```

- `format` identifies this file as a Pixelpaper project. Import requires the exact value `pixelpaper-project`.
- `version` is the project schema version. Import currently accepts version `1`.
- `pageWidth` and `pageHeight` are page dimensions in editor pixels. Together they identify the selected paper size: A4 is 794 × 1123, Letter 816 × 1056, Legal 816 × 1344, Tabloid 1056 × 1632, A3 1123 × 1587, and A5 559 × 794. Import requires one of these dimension pairs.
- `activePageId` selects which page opens as active. If it does not match a page ID, import opens the first page.
- `pages` is a non-empty array of page objects. Each page has an `id` string, a `name` string, and an `objects` array. Page IDs link `activePageId` to a page; names are the visible page labels. On import, a missing or invalid ID/name is replaced with a generated ID or a `Page N` name.

Each entry in a page's `objects` array represents one editable text, image, or shape object. Every object has an `id` string, a `type`, `x`, `y`, `width`, and `height`. IDs are generated when objects are created and are used to identify them; imported projects should keep them distinct. Coordinates and dimensions are editor pixels measured from the page's top-left corner; width and height must be at least 1. Objects created by the editor also have a `name` and `opacity` field. Opacity is a percentage from 0 (transparent) to 100 (opaque); older objects without it are treated as 100. Objects are listed from back to front, matching the layer stacking order.

Type-specific fields are:

- **Text** (`"type": "text"`): `text` is the editable source string, including any LaTeX delimiters. `fontFamily` is the selected font name; `fontSize` is in pixels; `color` is a CSS hex color such as `#242522`; `bold`, `italic`, and `underline` are booleans; `align` is `left`, `center`, or `right`. LaTeX math and chemistry are detected and rendered automatically inside supported delimiters. Older `mathEnabled` fields, if present, are ignored.
- **Image** (`"type": "image"`): `src` is a `data:image/...` URL containing the image bytes as base64; `name` is based on the uploaded filename. Keeping the image data in the JSON makes the project portable without separate image files.
- **Shape** (`"type": "shape"`): editor-created shapes use `shapeType` `rectangle`, `rounded`, `triangle`, or `oval`; `fillColor` is a CSS hex color. Rounded rectangles can include `cornerRadius`, in pixels; if absent it defaults to 18. Other shapes do not need a corner radius.

Here is a compact example showing the structure and one object of each type (the image data is shortened for readability):

```json
{
  "format": "pixelpaper-project",
  "version": 1,
  "pageWidth": 794,
  "pageHeight": 1123,
  "activePageId": "page-1",
  "pages": [
    {
      "id": "page-1",
      "name": "Page 1",
      "objects": [
        {
          "id": "text-1", "type": "text", "name": "Text",
          "x": 90, "y": 100, "width": 360, "height": 100,
          "text": "Area: \\(A = \\frac{b h}{2}\\)", "fontFamily": "Arial",
          "fontSize": 32, "color": "#242522", "opacity": 100,
          "bold": false, "italic": false, "underline": false, "align": "left"
        },
        {
          "id": "image-1", "type": "image", "name": "diagram",
          "x": 100, "y": 240, "width": 240, "height": 180,
          "src": "data:image/png;base64,...", "opacity": 100
        },
        {
          "id": "shape-1", "type": "shape", "name": "Rounded rectangle",
          "x": 400, "y": 240, "width": 220, "height": 140,
          "shapeType": "rounded", "fillColor": "#397b55",
          "cornerRadius": 18, "opacity": 100
        }
      ]
    }
  ]
}
```

Text `fontFamily` values offered in the editor are `Arial`, `Georgia`, `Courier New`, `Verdana`, `Tahoma`, `Trebuchet MS`, `Times New Roman`, `Palatino Linotype`, `Garamond`, `Comic Sans MS`, `Impact`, `DM Sans`, and `Manrope`. Some fonts depend on what is installed on the computer; DM Sans and Manrope are loaded from Google Fonts. Font availability affects how text looks, but the font name is what the project stores.

Import checks the format, version, page dimensions, and each object's ID, type, bounds, and required type-specific value (`text`, image `src`, or shape `fillColor`). If a page contains an invalid object, the project import is rejected with an error. Most additional object fields pass through loading and saving; older unused text background and corner styling fields are removed during normalization.

Browser autosave uses local storage under the key `pixelpaper-document-v1`. Its JSON uses `pages` and `activePageId` like the exported project, and also stores `pageSizeId`, `pageWidth`, and `pageHeight`. Unlike the exported project, browser autosave is internal to the current browser and device. Use **Download PDF + project** and **Open project** to move editable work between devices.
