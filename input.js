/**
 * This file connects the browser's mouse and pointer events to the camera and the garden.
 */

const MAX_TREES = 25;          
const GARDEN_RADIUS = 17;      
const DRAG_THRESHOLD = 5;     
const INPUT_GARDEN_FULL_NOTICE = "The garden is full (25 trees). Click a tree to select it.";


const inputState = {
  canvas: null,               
  press: null                 
                              
};


/** 
 * Returns the pointer position relative to the canvas
 */
function inputGetCanvasPoint(canvas, event) {
  const rect = canvas.getBoundingClientRect();
  return [event.clientX - rect.left, event.clientY - rect.top];
}


/**
 * Attaches the mouse listeners to the canvas. 
 */
function initInput(canvas) {
  inputState.canvas = canvas;

  canvas.addEventListener("pointerdown", event => {
    const [x, y] = inputGetCanvasPoint(canvas, event);
    inputState.press = { startX: x, startY: y, lastX: x, lastY: y, dragging: false };
    canvas.setPointerCapture(event.pointerId);
  });

  canvas.addEventListener("pointermove", event => {
    const press = inputState.press;
    if (!press) return;

    const [x, y] = inputGetCanvasPoint(canvas, event);
    if (!press.dragging && Math.hypot(x - press.startX, y - press.startY) > DRAG_THRESHOLD) {
      press.dragging = true;
    }
    if (press.dragging) orbitCamera(x - press.lastX, y - press.lastY);

    press.lastX = x;
    press.lastY = y;
  });

  canvas.addEventListener("pointerup", event => {
    if (inputState.press && !inputState.press.dragging) {
      const [x, y] = inputGetCanvasPoint(canvas, event);
      handleClick(x, y);
    }
    inputState.press = null;
  });

  canvas.addEventListener("pointercancel", () => {
    inputState.press = null;
  });

  canvas.addEventListener("wheel", event => {
    event.preventDefault();
    zoomCamera(event.deltaY);
  }, { passive: false });

  const topViewButton = document.getElementById("topViewButton");
  topViewButton.addEventListener("click", () => {
    const goingToTop = toggleTopView();
    topViewButton.textContent = goingToTop ? "Garden view" : "Top view";
  });

  const saveCardButton = document.getElementById("saveCardButton");
  saveCardButton.addEventListener("click", () => {
    drawScene(garden, camera);                    // draw right now: WebGL clears the picture after each frame
    const link = document.createElement("a");
    link.href = canvas.toDataURL("image/png");    // the canvas as a PNG image
    link.download = "cherry-blossom-card.png";
    link.click();                                 // starts the download
  });

}


/**
 * Handles a click at canvas pixel (x, y)
 */
function handleClick(x, y) {
  const { width, height } = inputState.canvas.getBoundingClientRect();
  const ray = screenToRay(x, y, width, height, getViewProjection(width / height));
  if (!ray) return;

  const hit = pickTree(ray, garden.trees);
  if (hit) {
    selectTree(hit);
    return;
  }

  if (intersectRayBox(ray, getBenchBounds()) !== null) {
    showNotice("That's the bench. Click open ground to plant a tree.");
    return;
  }

  if (garden.trees.length >= MAX_TREES) {
    showNotice(INPUT_GARDEN_FULL_NOTICE);
    return;
  }

  const point = intersectRayGround(ray);
  if (point && isOnBench(point)) {
    showNotice("Too close to the bench. Plant the tree a little farther away.");
  } else if (point && Math.hypot(point[0], point[2]) <= GARDEN_RADIUS) {
    plantTree(point);
  } else {
    showNotice("Click on the ground inside the garden to plant a tree.");
  }
}


/**
 * Plants a new tree at position [x, 0, z] 
 */
function plantTree(position) {
  if (garden.trees.length >= MAX_TREES) {
    showNotice(INPUT_GARDEN_FULL_NOTICE);
    return null;
  }

  const { depth, branchAngle } = getUISettings();
  const tree = createTree([position[0], 0, position[2]], depth, branchAngle, garden.time);
  let id = 1;
  while (garden.trees.some(existingTree => existingTree.id === id)) id++;
  tree.id = id;

  garden.trees.push(tree);
  selectTree(tree);
  return tree;
}


/**
 * Makes `tree` the selected tree (null for none)
 */
function selectTree(tree) {
  garden.selected = tree;
  showSelectedTree(tree);
}
