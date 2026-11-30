// =============================================================================
// ui.js
// Owner: Member 2 (Growth, wind and controls)
// -----------------------------------------------------------------------------
// What this file does:
//   Runs the control panel in index.html. It reads the three sliders, shows
//   their values, applies angle and depth changes to the selected tree, runs
//   the two remove buttons, keeps the status line up to date, and shows short
//   notices.
//
// Provides:
//   initUI            (main.js, once at startup)
//   getUISettings     (input.js, when planting a tree)
//   showSelectedTree  (input.js, when the selection changes)
//   showNotice        (input.js, for messages such as "the garden is full")
// Uses:
//   tree.js:       setBranchAngle, setDepth
//   transforms.js: radians
//   input.js:      MAX_TREES (for the status line), selectTree (after a removal)
//   main.js:       garden (selected, trees, time, windStrength); the remove
//                  buttons take trees out of garden.trees
//   index.html:    the ids angleSlider, depthSlider, windSlider, angleValue,
//                  depthValue, windValue, removeSelectedButton,
//                  removeAllButton, status and notice
// =============================================================================

const UI_NOTICE_SECONDS = 3;

// This file's own state
const uiState = {
  noticeTimer: null
};

function uiElement(id) {
  return document.getElementById(id);
}

function uiUpdateReadouts() {
  uiElement("angleValue").textContent = uiElement("angleSlider").value + "°";
  uiElement("depthValue").textContent = uiElement("depthSlider").value;
  uiElement("windValue").textContent = uiElement("windSlider").value + "%";
}


/** Writes the status line*/
function uiUpdateStatus() {
  const planted = garden.trees.length + " of " + MAX_TREES + " planted";
  const selected = garden.selected ? "Tree " + garden.selected.id + " selected" : "No tree selected";
  uiElement("status").textContent = selected + " · " + planted;

  uiElement("removeSelectedButton").disabled = !garden.selected;
  uiElement("removeAllButton").disabled = garden.trees.length === 0;
}


/**
 * Called once by main.js at startup. Finds the sliders and listens for their
 * "input" events:
 *   angle slider: setBranchAngle(garden.selected, radians(value)), if a tree is selected
 *   depth slider: setDepth(garden.selected, value, garden.time), if a tree is selected
 *   wind slider:  garden.windStrength = value / 100
 * Every change also updates the readout next to its slider.
 */
function initUI() {
  const angleSlider = uiElement("angleSlider");
  const depthSlider = uiElement("depthSlider");
  const windSlider = uiElement("windSlider");

  angleSlider.addEventListener("input", () => {
    if (garden.selected) setBranchAngle(garden.selected, radians(Number(angleSlider.value)));
    uiUpdateReadouts();
  });

  depthSlider.addEventListener("input", () => {
    const depth = Number(depthSlider.value);
    if (garden.selected && garden.selected.depth !== depth) {
      setDepth(garden.selected, depth, garden.time);
    }
    uiUpdateReadouts();
  });

  windSlider.addEventListener("input", () => {
    garden.windStrength = Number(windSlider.value) / 100;
    uiUpdateReadouts();
  });

  uiElement("removeSelectedButton").addEventListener("click", () => {
    const tree = garden.selected;
    if (!tree) return;
    garden.trees = garden.trees.filter(other => other !== tree);
    selectTree(null);
    showNotice("Tree " + tree.id + " removed.");
  });

  uiElement("removeAllButton").addEventListener("click", () => {
    if (garden.trees.length === 0) return;
    garden.trees = [];
    selectTree(null);
    showNotice("All trees removed. Click the ground to plant a new one.");
  });

  garden.windStrength = Number(windSlider.value) / 100;
  uiUpdateReadouts();
  uiUpdateStatus();
}


/**
 * The settings a new tree is planted with, read from the sliders.
 * Called by input.js (plantTree).
 *
 * @returns {{branchAngle: number, depth: number}} branchAngle is in radians
 */
function getUISettings() {
  return {
    branchAngle: radians(Number(uiElement("angleSlider").value)),
    depth: Number(uiElement("depthSlider").value)
  };
}


/**
 * Called by input.js whenever the selection changes. Moves the angle and
 * depth sliders to the selected tree's own values, and updates the status
 * line, for example "Tree 2 selected · 2 of 3 planted". tree may be null.
 */
function showSelectedTree(tree) {
  if (tree) {
    uiElement("angleSlider").value = Math.round(tree.branchAngle * 180 / Math.PI);
    uiElement("depthSlider").value = tree.depth;
    uiUpdateReadouts();
  }
  uiUpdateStatus();
}

/** Shows a short message at the bottom of the screen for a few seconds, then hides it. */
function showNotice(message) {
  const notice = uiElement("notice");
  notice.textContent = message;
  notice.classList.add("visible");

  clearTimeout(uiState.noticeTimer);
  uiState.noticeTimer = setTimeout(() => {
    notice.classList.remove("visible");
  }, UI_NOTICE_SECONDS * 1000);
}
