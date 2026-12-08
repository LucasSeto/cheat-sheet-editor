const PAGE_WIDTH = 794;
const PAGE_HEIGHT = 1123;
const STORAGE_KEY = 'pixelpaper-document-v1';
const DEFAULT_ZOOM = 0.7;

const page = document.querySelector('#page');
const pageZoom = document.querySelector('#page-zoom');
const pageHolder = document.querySelector('#page-holder');
const layerList = document.querySelector('#layer-list');
const saveStatus = document.querySelector('#save-status');
const toast = document.querySelector('#toast');

const savedDocument = loadDocument();
let pages = savedDocument.pages;
let activePageId = savedDocument.activePageId;
let objects = pages.find((item) => item.id === activePageId).objects;
let selectedId = null;
let clipboardObject = null;
let zoom = DEFAULT_ZOOM;
let toastTimer;
let saveTimer;
let dragState = null;

function createId() {
  return globalThis.crypto?.randomUUID?.() ?? `object-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function getObjectOpacity(object) {
  const opacity = Number(object.opacity ?? 100);
  return Number.isFinite(opacity) ? Math.max(0, Math.min(100, opacity)) : 100;
}

function getObjectTypeLabel(object) {
  return object.type === 'text' ? 'Text' : object.type === 'image' ? 'Image' : 'Shape';
}

function colorWithOpacity(color, opacity) {
  const match = /^#([0-9a-f]{6})$/i.exec(color || '');
  if (!match) return 'transparent';
  const channels = match[1].match(/.{2}/g).map((channel) => parseInt(channel, 16));
  return `rgba(${channels.join(', ')}, ${opacity / 100})`;
}

function isValidObject(item) {
  const hasValidBounds = item && typeof item.id === 'string' &&
    (item.type === 'text' || item.type === 'image' || item.type === 'shape') &&
    Number.isFinite(item.x) && Number.isFinite(item.y) &&
    Number.isFinite(item.width) && item.width >= 1 &&
    Number.isFinite(item.height) && item.height >= 1;
  return Boolean(hasValidBounds && (
    (item.type === 'text' && typeof item.text === 'string') ||
    (item.type === 'image' && typeof item.src === 'string' && item.src.startsWith('data:image/')) ||
    (item.type === 'shape' && /^#[0-9a-f]{6}$/i.test(item.fillColor || ''))
  ));
}

function normalizeObject(item) {
  const object = { ...item, opacity: getObjectOpacity(item) };
  if (object.type === 'text') {
    delete object.backgroundColor;
    delete object.fillOpacity;
    delete object.roundedCorners;
    delete object.cornerRadius;
  }
  return object;
}

function loadDocument() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) {
      const firstPage = createPage('Page 1');
      return { pages: [firstPage], activePageId: firstPage.id };
    }
    const parsed = JSON.parse(saved);
    const normalizeObjects = (items) => (Array.isArray(items) ? items : [])
      .filter(isValidObject)
      .map(normalizeObject);
    const restoredPages = Array.isArray(parsed)
      ? [{ id: createId(), name: 'Page 1', objects: normalizeObjects(parsed) }]
      : Array.isArray(parsed?.pages)
        ? parsed.pages.filter((item) => item && typeof item === 'object').map((item, index) => ({
          id: typeof item.id === 'string' ? item.id : createId(),
          name: typeof item.name === 'string' ? item.name : `Page ${index + 1}`,
          objects: normalizeObjects(item.objects),
        }))
        : [];
    const validPages = restoredPages.length ? restoredPages : [createPage('Page 1')];
    const savedActivePageId = parsed?.activePageId;
    const activeId = validPages.some((item) => item.id === savedActivePageId)
      ? savedActivePageId
      : validPages[0].id;
    return { pages: validPages, activePageId: activeId };
  } catch (error) {
    console.error('Could not restore the saved document.', error);
    showToast('Could not load the saved document.');
    const firstPage = createPage('Page 1');
    return { pages: [firstPage], activePageId: firstPage.id };
  }
}

function createPage(name) {
  return { id: createId(), name, objects: [] };
}

function parseProjectFile(project) {
  if (project?.format !== 'pixelpaper-project' || project.version !== 1) {
    throw new Error('Choose a Pixelpaper project JSON file.');
  }
  if (project.pageWidth !== PAGE_WIDTH || project.pageHeight !== PAGE_HEIGHT ||
      !Array.isArray(project.pages) || project.pages.length === 0) {
    throw new Error('The project file has an unsupported page size or no pages.');
  }
  const importedPages = project.pages.map((item, index) => {
    if (!item || typeof item !== 'object' || !Array.isArray(item.objects) ||
        item.objects.some((object) => !isValidObject(object))) {
      throw new Error(`Page ${index + 1} contains invalid objects.`);
    }
    return {
      id: typeof item.id === 'string' ? item.id : createId(),
      name: typeof item.name === 'string' ? item.name : `Page ${index + 1}`,
      objects: item.objects.map(normalizeObject),
    };
  });
  const activePageId = importedPages.some((item) => item.id === project.activePageId)
    ? project.activePageId
    : importedPages[0].id;
  return { pages: importedPages, activePageId };
}

function syncActivePage() {
  const activePage = pages.find((item) => item.id === activePageId);
  if (activePage) activePage.objects = objects;
}

function saveDocument() {
  syncActivePage();
  saveStatus.textContent = 'Saving…';
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ pages, activePageId }));
      saveStatus.textContent = 'Saved locally';
    } catch (error) {
      console.error('Could not save the document to browser storage.', error);
      saveStatus.textContent = 'Save failed';
      showToast('Could not save. This document may be too large for browser storage.');
    }
  }, 180);
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('visible'), 3200);
}

function downloadBlob(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.hidden = true;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

function selectedObject() {
  return objects.find((object) => object.id === selectedId) ?? null;
}

function updateObject(id, changes) {
  const object = objects.find((item) => item.id === id);
  if (!object) return;
  Object.assign(object, changes);
  render();
  saveDocument();
}

function addText() {
  const object = {
    id: createId(),
    type: 'text',
    name: 'Text',
    text: 'Your text here',
    x: 90,
    y: 100,
    width: 360,
    height: 100,
    fontFamily: 'Arial',
    fontSize: 32,
    color: '#242522',
    opacity: 100,
    bold: false,
    italic: false,
    underline: false,
    align: 'left',
  };
  objects.push(object);
  selectedId = object.id;
  render();
  saveDocument();
  document.querySelector('#prop-text').focus();
  document.querySelector('#prop-text').select();
}

function addShape(shapeType = document.querySelector('#shape-type').value) {
  const shapeNames = { rectangle: 'Rectangle', rounded: 'Rounded rectangle', triangle: 'Triangle' };
  const object = {
    id: createId(),
    type: 'shape',
    name: shapeNames[shapeType] || shapeNames.rectangle,
    shapeType,
    fillColor: '#397b55',
    opacity: 100,
    x: 120,
    y: 130,
    width: 220,
    height: 140,
  };
  objects.push(object);
  selectedId = object.id;
  render();
  saveDocument();
}

function addImage(dataUrl, width, height, fileName) {
  const scale = Math.min(1, 420 / width, 420 / height);
  const object = {
    id: createId(),
    type: 'image',
    name: fileName.replace(/\.[^.]+$/, '') || 'Image',
    src: dataUrl,
    opacity: 100,
    x: 90,
    y: 100,
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
  objects.push(object);
  selectedId = object.id;
  render();
  saveDocument();
}

function renderPage() {
  page.replaceChildren();
  objects.forEach((object) => {
    const element = document.createElement('div');
    element.className = `page-object ${object.type}-object`;
    element.dataset.id = object.id;
    element.setAttribute('role', 'button');
    element.setAttribute('aria-label', `${object.name || object.type} object`);
    element.tabIndex = -1;
    element.style.left = `${object.x}px`;
    element.style.top = `${object.y}px`;
    element.style.width = `${object.width}px`;
    element.style.height = `${object.height}px`;
    if (object.type === 'text') {
      const text = document.createElement('span');
      text.className = 'text-content';
      text.textContent = object.text;
      text.style.fontFamily = object.fontFamily;
      text.style.fontSize = `${object.fontSize}px`;
      text.style.color = object.color;
      text.style.fontWeight = object.bold ? '700' : '400';
      text.style.fontStyle = object.italic ? 'italic' : 'normal';
      text.style.textDecoration = object.underline ? 'underline' : 'none';
      text.style.textAlign = object.align;
      text.style.opacity = String(getObjectOpacity(object) / 100);
      element.append(text);
    } else if (object.type === 'image') {
      const image = document.createElement('img');
      image.src = object.src;
      image.alt = object.name || 'Added image';
      image.style.opacity = String(getObjectOpacity(object) / 100);
      element.append(image);
    } else {
      element.style.backgroundColor = object.shapeType === 'triangle' ? 'transparent' : colorWithOpacity(object.fillColor, getObjectOpacity(object));
      if (object.shapeType === 'triangle') element.style.setProperty('--shape-fill', colorWithOpacity(object.fillColor, getObjectOpacity(object)));
      if (object.shapeType === 'rounded') element.style.borderRadius = '18px';
      if (object.shapeType === 'triangle') element.classList.add('triangle-shape');
    }
    if (object.id === selectedId) element.classList.add('selected');
    ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'].forEach((direction) => {
      const handle = document.createElement('span');
      handle.className = `resize-handle resize-${direction}`;
      handle.dataset.direction = direction;
      handle.setAttribute('aria-label', `Resize ${direction}`);
      handle.title = `Resize ${direction}`;
      handle.addEventListener('pointerdown', startResize);
      element.append(handle);
    });
    element.addEventListener('pointerdown', startDrag);
    element.addEventListener('click', (event) => {
      event.stopPropagation();
      if (!dragState?.moved) selectObject(object.id);
    });
    page.append(element);
  });
}

function renderLayers() {
  layerList.replaceChildren();
  document.querySelector('#layer-count').textContent = String(objects.length).padStart(2, '0');
  [...objects].reverse().forEach((object, reverseIndex) => {
    const index = objects.length - 1 - reverseIndex;
    const row = document.createElement('div');
    row.className = 'layer-row';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `layer-item${object.id === selectedId ? ' active' : ''}`;
    button.setAttribute('aria-pressed', String(object.id === selectedId));
    const icon = document.createElement('span');
    icon.className = `layer-icon layer-${object.type}-icon`;
    icon.textContent = object.type === 'text' ? 'T' : object.type === 'image' ? '▧' : object.shapeType === 'triangle' ? '△' : '■';
    const name = document.createElement('span');
    name.className = 'layer-name';
    name.textContent = object.name || getObjectTypeLabel(object);
    button.append(icon, name);
    button.addEventListener('click', () => selectObject(object.id));
    const controls = document.createElement('span');
    controls.className = 'layer-controls';
    [['↑', 'Move layer up', index + 1], ['↓', 'Move layer down', index - 1]].forEach(([symbol, label, destination]) => {
      const control = document.createElement('button');
      control.type = 'button';
      control.className = 'layer-move';
      control.textContent = symbol;
      control.title = label;
      control.setAttribute('aria-label', label);
      control.disabled = destination < 0 || destination >= objects.length;
      control.addEventListener('click', () => moveLayer(object.id, destination));
      controls.append(control);
    });
    row.append(button, controls);
    layerList.append(row);
  });
}

function moveLayer(id, destination) {
  const index = objects.findIndex((object) => object.id === id);
  if (index < 0 || destination < 0 || destination >= objects.length || index === destination) return;
  const [object] = objects.splice(index, 1);
  objects.splice(destination, 0, object);
  selectedId = id;
  render();
  saveDocument();
}

function renderPages() {
  const pageList = document.querySelector('#page-list');
  pageList.replaceChildren();
  pages.forEach((item, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `page-item${item.id === activePageId ? ' active' : ''}`;
    button.dataset.pageId = item.id;
    button.setAttribute('aria-pressed', String(item.id === activePageId));
    const number = document.createElement('span');
    number.className = 'page-number';
    number.textContent = String(index + 1);
    const name = document.createElement('span');
    name.className = 'page-item-name';
    name.textContent = item.name;
    button.append(number, name);
    button.addEventListener('click', () => activatePage(item.id));
    pageList.append(button);
  });
  document.querySelector('#remove-page').disabled = pages.length === 1;
  const currentPageNumber = pages.findIndex((item) => item.id === activePageId) + 1;
  document.querySelector('#page-dimensions').textContent =
    `${pages.find((item) => item.id === activePageId)?.name || `Page ${currentPageNumber}`} · A4 · ${PAGE_WIDTH} × ${PAGE_HEIGHT} px`;
}

function setValue(selector, value) {
  const element = document.querySelector(selector);
  if (element && document.activeElement !== element) element.value = value;
}

function renderInspector() {
  const object = selectedObject();
  const empty = document.querySelector('#inspector-empty');
  const fields = document.querySelector('#inspector-fields');
  empty.hidden = Boolean(object);
  fields.hidden = !object;
  document.querySelector('#delete-object').disabled = !object;
  document.querySelector('#copy-object').disabled = !object;
  document.querySelector('#paste-object').disabled = !clipboardObject;
  const objectIndex = objects.findIndex((item) => item.id === selectedId);
  document.querySelector('#send-back').disabled = !object || objectIndex <= 0;
  document.querySelector('#bring-front').disabled = !object || objectIndex >= objects.length - 1;
  document.querySelector('#selection-label').textContent = object
    ? `${object.name || getObjectTypeLabel(object)} selected`
    : 'Select an object to edit';
  document.querySelector('#inspector-title').textContent = object
    ? object.name || `${getObjectTypeLabel(object)} object`
    : 'Nothing selected';
  document.querySelector('#text-properties').hidden = !object || object.type !== 'text';
  document.querySelector('#shape-properties').hidden = !object || object.type !== 'shape';
  if (!object) return;

  setValue('#prop-x', object.x);
  setValue('#prop-y', object.y);
  setValue('#prop-width', object.width);
  setValue('#prop-height', object.height);
  const moveToPage = document.querySelector('#move-to-page');
  moveToPage.replaceChildren();
  const otherPages = pages.filter((item) => item.id !== activePageId);
  const firstOption = document.createElement('option');
  firstOption.value = '';
  firstOption.textContent = otherPages.length ? 'Choose a page…' : 'Add another page first';
  moveToPage.append(firstOption);
  otherPages.forEach((item) => {
    const option = document.createElement('option');
    option.value = item.id;
    option.textContent = item.name;
    moveToPage.append(option);
  });
  moveToPage.disabled = otherPages.length === 0;
  const opacity = getObjectOpacity(object);
  setValue('#prop-opacity', opacity);
  document.querySelector('#opacity-value').textContent = `${opacity}%`;
  if (object.type === 'text') {
    setValue('#prop-text', object.text);
    setValue('#prop-font', object.fontFamily);
    setValue('#prop-font-size', object.fontSize);
    setValue('#prop-color', object.color);
    document.querySelector('#toggle-bold').classList.toggle('active', object.bold);
    document.querySelector('#toggle-italic').classList.toggle('active', object.italic);
    document.querySelector('#toggle-underline').classList.toggle('active', object.underline);
    document.querySelectorAll('.align-format').forEach((button) => {
      button.classList.toggle('active', button.dataset.align === object.align);
    });
  } else if (object.type === 'shape') {
    setValue('#prop-shape-color', object.fillColor);
  }
}

function render() {
  renderPage();
  renderPages();
  renderLayers();
  renderInspector();
}

function selectObject(id) {
  selectedId = id;
  page.querySelectorAll('.page-object').forEach((element) => {
    element.classList.toggle('selected', element.dataset.id === id);
  });
  renderLayers();
  renderInspector();
}

function activatePage(id) {
  if (id === activePageId) return;
  syncActivePage();
  const nextPage = pages.find((item) => item.id === id);
  if (!nextPage) return;
  activePageId = nextPage.id;
  objects = nextPage.objects;
  selectedId = null;
  render();
  saveDocument();
}

function addPage() {
  syncActivePage();
  let pageNumber = 1;
  while (pages.some((item) => item.name === `Page ${pageNumber}`)) pageNumber += 1;
  const item = createPage(`Page ${pageNumber}`);
  pages.push(item);
  activePageId = item.id;
  objects = item.objects;
  selectedId = null;
  render();
  saveDocument();
}

function removePage() {
  if (pages.length <= 1) return;
  const currentPage = pages.find((item) => item.id === activePageId);
  if (currentPage?.objects.length && !window.confirm(`Remove ${currentPage.name} and its ${currentPage.objects.length} object(s)?`)) return;
  const currentIndex = pages.findIndex((item) => item.id === activePageId);
  pages = pages.filter((item) => item.id !== activePageId);
  const nextPage = pages[Math.min(currentIndex, pages.length - 1)];
  activePageId = nextPage.id;
  objects = nextPage.objects;
  selectedId = null;
  render();
  saveDocument();
}

function moveSelectedToPage(pageId) {
  const object = selectedObject();
  const destination = pages.find((item) => item.id === pageId);
  if (!object || !destination || destination.id === activePageId) return;
  objects = objects.filter((item) => item.id !== object.id);
  const currentPage = pages.find((item) => item.id === activePageId);
  if (currentPage) currentPage.objects = objects;
  destination.objects.push(object);
  activePageId = destination.id;
  objects = destination.objects;
  selectedId = object.id;
  render();
  saveDocument();
}

function copySelected() {
  const object = selectedObject();
  if (!object) return;
  clipboardObject = { ...object };
  document.querySelector('#paste-object').disabled = false;
  showToast('Object copied. Paste it with Ctrl+V or Cmd+V.');
}

function pasteObject() {
  if (!clipboardObject) return;
  const object = {
    ...clipboardObject,
    id: createId(),
    name: `${clipboardObject.name || getObjectTypeLabel(clipboardObject)} copy`,
    x: Math.max(0, Math.min(PAGE_WIDTH - clipboardObject.width, clipboardObject.x + 16)),
    y: Math.max(0, Math.min(PAGE_HEIGHT - clipboardObject.height, clipboardObject.y + 16)),
  };
  objects.push(object);
  selectedId = object.id;
  render();
  saveDocument();
}

function startDrag(event) {
  if (event.button !== 0) return;
  if (event.target.closest('.resize-handle')) return;
  event.preventDefault();
  const element = event.currentTarget;
  const id = element.dataset.id;
  const object = objects.find((item) => item.id === id);
  if (!object) return;
  selectObject(id);
  dragState = {
    mode: 'move',
    id,
    startClientX: event.clientX,
    startClientY: event.clientY,
    startX: object.x,
    startY: object.y,
    dropPageId: null,
    moved: false,
  };
  element.setPointerCapture?.(event.pointerId);
  window.addEventListener('pointermove', moveObject);
  window.addEventListener('pointerup', endDrag, { once: true });
}

function startResize(event) {
  event.preventDefault();
  event.stopPropagation();
  const element = event.currentTarget.parentElement;
  const id = element.dataset.id;
  const object = objects.find((item) => item.id === id);
  if (!object) return;
  selectObject(id);
  dragState = {
    mode: 'resize',
    id,
    direction: event.currentTarget.dataset.direction,
    startClientX: event.clientX,
    startClientY: event.clientY,
    startX: object.x,
    startY: object.y,
    startWidth: object.width,
    startHeight: object.height,
    moved: false,
  };
  event.currentTarget.setPointerCapture?.(event.pointerId);
  window.addEventListener('pointermove', moveObject);
  window.addEventListener('pointerup', endDrag, { once: true });
}

function moveObject(event) {
  if (!dragState) return;
  const dx = Math.round((event.clientX - dragState.startClientX) / zoom);
  const dy = Math.round((event.clientY - dragState.startClientY) / zoom);
  const object = objects.find((item) => item.id === dragState.id);
  if (!object) return;
  if (dragState.mode === 'move') {
    const dropTarget = document.elementFromPoint(event.clientX, event.clientY)?.closest('.page-item');
    dragState.dropPageId = dropTarget?.dataset.pageId || null;
    document.querySelectorAll('.page-item').forEach((item) => {
      item.classList.toggle('drop-target', item.dataset.pageId === dragState.dropPageId);
    });
    if (dragState.dropPageId) return;
  }
  if (dragState.mode === 'resize') {
    const direction = dragState.direction;
    let nextX = dragState.startX;
    let nextY = dragState.startY;
    let nextWidth = dragState.startWidth;
    let nextHeight = dragState.startHeight;
    if (direction.includes('e')) nextWidth = Math.max(8, dragState.startWidth + dx);
    if (direction.includes('s')) nextHeight = Math.max(8, dragState.startHeight + dy);
    if (direction.includes('w')) {
      nextWidth = Math.max(8, dragState.startWidth - dx);
      nextX = Math.max(0, dragState.startX + dragState.startWidth - nextWidth);
      nextWidth = dragState.startX + dragState.startWidth - nextX;
    }
    if (direction.includes('n')) {
      nextHeight = Math.max(8, dragState.startHeight - dy);
      nextY = Math.max(0, dragState.startY + dragState.startHeight - nextHeight);
      nextHeight = dragState.startY + dragState.startHeight - nextY;
    }
    nextWidth = Math.round(nextWidth);
    nextHeight = Math.round(nextHeight);
    if (nextX !== object.x || nextY !== object.y || nextWidth !== object.width || nextHeight !== object.height) {
      dragState.moved = true;
    }
    Object.assign(object, { x: nextX, y: nextY, width: nextWidth, height: nextHeight });
  } else {
    const nextX = Math.max(0, Math.round(dragState.startX + dx));
    const nextY = Math.max(0, Math.round(dragState.startY + dy));
    if (nextX !== dragState.startX || nextY !== dragState.startY) dragState.moved = true;
    object.x = nextX;
    object.y = nextY;
  }
  const element = page.querySelector(`[data-id="${CSS.escape(object.id)}"]`);
  if (element) {
    element.style.left = `${object.x}px`;
    element.style.top = `${object.y}px`;
    element.style.width = `${object.width}px`;
    element.style.height = `${object.height}px`;
  }
  renderInspector();
}

function endDrag(event) {
  if (!dragState) return;
  const completedGesture = dragState;
  const dropTarget = document.elementFromPoint(event.clientX, event.clientY)?.closest('.page-item');
  const dropPageId = dropTarget?.dataset.pageId || completedGesture.dropPageId;
  const didMove = completedGesture.moved;
  dragState = null;
  window.removeEventListener('pointermove', moveObject);
  document.querySelectorAll('.page-item').forEach((item) => item.classList.remove('drop-target'));
  if (completedGesture.mode === 'move' && dropPageId) {
    const object = objects.find((item) => item.id === completedGesture.id);
    if (object) {
      object.x = completedGesture.startX;
      object.y = completedGesture.startY;
    }
    if (dropPageId !== activePageId) {
      moveSelectedToPage(dropPageId);
    } else {
      renderPage();
      if (didMove) saveDocument();
    }
    return;
  }
  if (didMove) {
    renderLayers();
    saveDocument();
  }
}

function setZoom(nextZoom) {
  zoom = Math.max(0.35, Math.min(1, nextZoom));
  pageZoom.style.transform = `scale(${zoom})`;
  pageHolder.style.width = `${PAGE_WIDTH * zoom}px`;
  pageHolder.style.height = `${PAGE_HEIGHT * zoom}px`;
  document.querySelector('#zoom-label').textContent = `${Math.round(zoom * 100)}%`;
}

function bindNumberField(selector, key, min = 0) {
  document.querySelector(selector).addEventListener('change', (event) => {
    const object = selectedObject();
    const value = Number(event.currentTarget.value);
    if (!object || !Number.isFinite(value)) return;
    updateObject(object.id, { [key]: Math.max(min, Math.round(value)) });
  });
}

function moveSelected(dx, dy) {
  const object = selectedObject();
  if (!object) return;
  updateObject(object.id, {
    x: Math.max(0, object.x + dx),
    y: Math.max(0, object.y + dy),
  });
}

function deleteSelected() {
  if (!selectedId) return;
  objects = objects.filter((object) => object.id !== selectedId);
  selectedId = null;
  render();
  saveDocument();
}

async function exportPdf() {
  const button = document.querySelector('#export-pdf');
  button.disabled = true;
  button.innerHTML = '<span class="export-spinner" aria-hidden="true"></span> Preparing PDF';
  try {
    const PdfDocument = window.jspdf?.jsPDF;
    if (!PdfDocument) {
      showToast('PDF export needs an internet connection to load the PDF library.');
      return;
    }
    const doc = new PdfDocument({
      orientation: 'portrait',
      unit: 'pt',
      format: [PAGE_WIDTH * 0.75, PAGE_HEIGHT * 0.75],
      compress: true,
    });
    for (let pageIndex = 0; pageIndex < pages.length; pageIndex += 1) {
      if (pageIndex > 0) doc.addPage([PAGE_WIDTH * 0.75, PAGE_HEIGHT * 0.75]);
      for (const object of pages[pageIndex].objects) {
        const x = object.x * 0.75;
        const y = object.y * 0.75;
        const width = object.width * 0.75;
        const height = object.height * 0.75;
        const opacity = getObjectOpacity(object) / 100;
        if (opacity < 1) doc.setGState(new doc.GState({ opacity }));
        if (object.type === 'image') {
          const format = object.src.startsWith('data:image/png') ? 'PNG' : 'JPEG';
          doc.addImage(object.src, format, x, y, width, height);
        } else if (object.type === 'shape') {
          doc.setFillColor(object.fillColor);
          if (object.shapeType === 'triangle') {
            doc.triangle(x + width / 2, y, x + width, y + height, x, y + height, 'F');
          } else if (object.shapeType === 'rounded') {
            doc.roundedRect(x, y, width, height, Math.min(14, width / 8, height / 8), Math.min(14, width / 8, height / 8), 'F');
          } else {
            doc.rect(x, y, width, height, 'F');
          }
        } else {
          const fontMap = { Arial: 'helvetica', Georgia: 'times', 'Courier New': 'courier' };
          const fontName = fontMap[object.fontFamily] || 'helvetica';
          const fontStyle = object.bold && object.italic ? 'bolditalic'
            : object.bold ? 'bold'
              : object.italic ? 'italic' : 'normal';
          doc.setFont(fontName, fontStyle);
          doc.setFontSize(object.fontSize * 0.75);
          doc.setTextColor(object.color);
          const maxLines = Math.floor(object.height / (object.fontSize * 1.25));
          const lines = doc.splitTextToSize(object.text || '', width).slice(0, maxLines);
          const anchorX = object.align === 'center' ? x + width / 2
            : object.align === 'right' ? x + width : x;
          lines.forEach((line, index) => {
            const baseline = y + object.fontSize * 0.75 * (0.9 + index * 1.25);
            doc.text(line, anchorX, baseline, { align: object.align });
            if (object.underline) {
              const lineWidth = doc.getTextWidth(line);
              const lineX = object.align === 'center' ? anchorX - lineWidth / 2
                : object.align === 'right' ? anchorX - lineWidth : anchorX;
              doc.setDrawColor(object.color);
              doc.setLineWidth(Math.max(0.5, object.fontSize * 0.025));
              doc.line(lineX, baseline + 1.5, lineX + lineWidth, baseline + 1.5);
            }
          });
        }
        if (opacity < 1) {
          doc.setGState(new doc.GState({ opacity: 1 }));
        }
      }
    }
    syncActivePage();
    const project = {
      format: 'pixelpaper-project',
      version: 1,
      pageWidth: PAGE_WIDTH,
      pageHeight: PAGE_HEIGHT,
      activePageId,
      pages,
    };
    downloadBlob(doc.output('blob'), 'pixelpaper-document.pdf');
    downloadBlob(
      new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' }),
      'pixelpaper-project.json',
    );
    showToast('Your PDF and editable project file are ready to download.');
  } catch (error) {
    console.error('Could not export the page as a PDF.', error);
    showToast('PDF export failed. Please check the document and try again.');
  } finally {
    button.disabled = false;
    button.innerHTML = '<span aria-hidden="true">↓</span> Download PDF + project';
  }
}

document.querySelector('#add-text').addEventListener('click', addText);
document.querySelector('#add-shape').addEventListener('click', addShape);
document.querySelector('#add-image').addEventListener('click', () => document.querySelector('#image-file').click());
document.querySelector('#open-project').addEventListener('click', () => document.querySelector('#project-file').click());
document.querySelector('#project-file').addEventListener('change', (event) => {
  const file = event.currentTarget.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onerror = () => showToast('Could not read that project file.');
  reader.onload = () => {
    try {
      const imported = parseProjectFile(JSON.parse(String(reader.result)));
      const hasCurrentContent = pages.some((item) => item.objects.length > 0);
      if (hasCurrentContent && !window.confirm('Opening this project will replace the current document. Continue?')) return;
      pages = imported.pages;
      activePageId = imported.activePageId;
      objects = pages.find((item) => item.id === activePageId).objects;
      selectedId = null;
      clipboardObject = null;
      render();
      saveDocument();
      showToast('Project opened. You can continue editing.');
    } catch (error) {
      console.error('Could not open the project file.', error);
      showToast(error instanceof Error ? error.message : 'Could not open that project file.');
    }
  };
  reader.readAsText(file);
  event.currentTarget.value = '';
});
document.querySelector('#image-file').addEventListener('change', (event) => {
  const file = event.currentTarget.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onerror = () => showToast('Could not read that image file.');
  reader.onload = () => {
    const image = new Image();
    image.onerror = () => showToast('That image could not be opened.');
    image.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = image.naturalWidth;
        canvas.height = image.naturalHeight;
        const context = canvas.getContext('2d');
        if (!context) throw new Error('Could not prepare the image for editing.');
        context.drawImage(image, 0, 0);
        addImage(canvas.toDataURL('image/png'), image.naturalWidth, image.naturalHeight, file.name);
      } catch (error) {
        console.error('Could not prepare the uploaded image.', error);
        showToast('Could not prepare that image. Try a smaller image file.');
      }
    };
    image.src = String(reader.result);
  };
  reader.readAsDataURL(file);
  event.currentTarget.value = '';
});

page.addEventListener('click', (event) => {
  if (event.target !== page) return;
  selectedId = null;
  render();
});

bindNumberField('#prop-x', 'x');
bindNumberField('#prop-y', 'y');
bindNumberField('#prop-width', 'width', 1);
bindNumberField('#prop-height', 'height', 1);

document.querySelector('#prop-text').addEventListener('input', (event) => {
  const object = selectedObject();
  if (object?.type === 'text') {
    object.text = event.currentTarget.value;
    renderPage();
    saveDocument();
  }
});
document.querySelector('#prop-font').addEventListener('change', (event) => {
  const object = selectedObject();
  if (object?.type === 'text') updateObject(object.id, { fontFamily: event.currentTarget.value });
});
document.querySelector('#prop-font-size').addEventListener('change', (event) => {
  const object = selectedObject();
  const size = Number(event.currentTarget.value);
  if (object?.type === 'text' && Number.isFinite(size) && size > 0) updateObject(object.id, { fontSize: Math.min(300, Math.round(size)) });
});
document.querySelector('#prop-color').addEventListener('input', (event) => {
  const object = selectedObject();
  if (object?.type === 'text') updateObject(object.id, { color: event.currentTarget.value });
});
document.querySelector('#prop-opacity').addEventListener('input', (event) => {
  const object = selectedObject();
  if (!object) return;
  object.opacity = Math.max(0, Math.min(100, Number(event.currentTarget.value)));
  document.querySelector('#opacity-value').textContent = `${object.opacity}%`;
  const element = page.querySelector(`[data-id="${CSS.escape(object.id)}"]`);
  if (object.type === 'text') {
    const text = element?.querySelector('.text-content');
    if (text) text.style.opacity = String(object.opacity / 100);
  } else if (object.type === 'image') {
    const image = element?.querySelector('img');
    if (image) image.style.opacity = String(object.opacity / 100);
  } else if (element) {
    element.style.backgroundColor = colorWithOpacity(object.fillColor, object.opacity);
  }
  saveDocument();
});

function updateShapeColor(event) {
  const object = selectedObject();
  if (object?.type !== 'shape' || object.fillColor === event.currentTarget.value) return;
  object.fillColor = event.currentTarget.value;
  const element = page.querySelector(`[data-id="${CSS.escape(object.id)}"]`);
  if (element) element.style.backgroundColor = colorWithOpacity(object.fillColor, getObjectOpacity(object));
  saveDocument();
}
document.querySelector('#prop-shape-color').addEventListener('input', updateShapeColor);
document.querySelector('#prop-shape-color').addEventListener('change', updateShapeColor);

[['#toggle-bold', 'bold'], ['#toggle-italic', 'italic'], ['#toggle-underline', 'underline']].forEach(([selector, key]) => {
  document.querySelector(selector).addEventListener('click', () => {
    const object = selectedObject();
    if (object?.type === 'text') updateObject(object.id, { [key]: !object[key] });
  });
});
document.querySelectorAll('.align-format').forEach((button) => {
  button.addEventListener('click', () => {
    const object = selectedObject();
    if (object?.type === 'text') updateObject(object.id, { align: button.dataset.align });
  });
});

document.querySelector('#delete-object').addEventListener('click', deleteSelected);
document.querySelector('#remove-object').addEventListener('click', deleteSelected);
document.querySelector('#add-page').addEventListener('click', addPage);
document.querySelector('#remove-page').addEventListener('click', removePage);
document.querySelector('#move-to-page').addEventListener('change', (event) => {
  if (event.currentTarget.value) moveSelectedToPage(event.currentTarget.value);
});
document.querySelector('#copy-object').addEventListener('click', copySelected);
document.querySelector('#paste-object').addEventListener('click', pasteObject);
document.querySelector('#bring-front').addEventListener('click', () => {
  const index = objects.findIndex((object) => object.id === selectedId);
  if (index >= 0) moveLayer(selectedId, Math.min(objects.length - 1, index + 1));
});
document.querySelector('#send-back').addEventListener('click', () => {
  const index = objects.findIndex((object) => object.id === selectedId);
  if (index >= 0) moveLayer(selectedId, Math.max(0, index - 1));
});
document.querySelector('#zoom-in').addEventListener('click', () => setZoom(zoom + 0.1));
document.querySelector('#zoom-out').addEventListener('click', () => setZoom(zoom - 0.1));
document.querySelector('#export-pdf').addEventListener('click', exportPdf);

window.addEventListener('keydown', (event) => {
  const target = event.target;
  const isEditing = target instanceof HTMLElement &&
    (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));
  if (isEditing) return;
  const modifier = event.ctrlKey || event.metaKey;
  if (modifier && event.key.toLowerCase() === 'c' && selectedId) {
    event.preventDefault();
    copySelected();
    return;
  }
  if (modifier && event.key.toLowerCase() === 'v' && clipboardObject) {
    event.preventDefault();
    pasteObject();
    return;
  }
  const step = event.shiftKey ? 10 : 1;
  const movement = {
    ArrowLeft: [-step, 0],
    ArrowRight: [step, 0],
    ArrowUp: [0, -step],
    ArrowDown: [0, step],
  }[event.key];
  if (movement && selectedId) {
    event.preventDefault();
    moveSelected(movement[0], movement[1]);
  } else if ((event.key === 'Delete' || event.key === 'Backspace') && selectedId) {
    event.preventDefault();
    deleteSelected();
  } else if (event.key.toLowerCase() === 't' && !event.ctrlKey && !event.metaKey) {
    addText();
  } else if (event.key.toLowerCase() === 'i' && !event.ctrlKey && !event.metaKey) {
    document.querySelector('#image-file').click();
  } else if (event.key.toLowerCase() === 's' && !event.ctrlKey && !event.metaKey) {
    addShape();
  } else if (event.key === 'Escape' && selectedId) {
    selectedId = null;
    render();
  }
});

page.style.width = `${PAGE_WIDTH}px`;
page.style.height = `${PAGE_HEIGHT}px`;
setZoom(DEFAULT_ZOOM);
render();
