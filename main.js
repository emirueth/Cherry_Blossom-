// =============================================================================
// main.js
// Owner: Member 2 (Growth, wind and controls)
// -----------------------------------------------------------------------------
// What this file does:
//   Starts the app and runs the animation loop. It owns the shared `garden`
//   state, sets every part up once, plants the tree the scene opens with, and
//   then, every frame, advances the scene clock, updates every tree and draws
//   the scene.
//
//   This file loads last, and it is the only file that calls other files'
//   functions while the page loads. The calls below are the team's wiring
//   (README sections 5.3 and 5.4); keep them in this order.
//
// Provides:
//   garden  (read and changed by ui.js and input.js, drawn by renderer.js)
// Uses:
//   renderer.js:  initRenderer, drawScene
//   ui.js:        initUI
//   input.js:     initInput, plantTree
//   animation.js: updateAnimation, updatePetals
//   tree.js:      updateWorldMatrices
//   picking.js:   updateBounds
//   flowers.js:   updateFlowers, updateGrass
//   bench.js:     the bench is drawn by renderer.js; nothing to update per frame
//   camera.js:    camera
//   transforms.js: clamp
// =============================================================================

// Shared state of the scene
const garden = {
  trees: [],             // planted trees, at most MAX_TREES (input.js adds them)
  selected: null,        // the selected tree, or null (input.js sets it)
  time: 0,               // scene clock in seconds (advanced in frame below)
  windStrength: 0.35,    // 0 to 1, set by the wind slider (ui.js)
  petals: []             // falling glowing petals (animation.js updates them, renderer.js draws them)
};

const sceneCanvas = document.getElementById("glcanvas");


// ---- Startup (the order matters) --------------------------------------------

initRenderer(sceneCanvas);   // Member 4: WebGL context, shaders, meshes
initUI();                    // Member 2: slider listeners
initInput(sceneCanvas);      // Member 3: mouse listeners
plantTree([-1.3, 0, -2.25]);  // Member 3: the scene opens with one tree growing behind the bench (the bench takes the center)


// ---- Animation loop -----------------------------------------------------------

let lastFrameTime = null;    // timestamp of the previous frame, in milliseconds (null before the first)
const MAX_FRAME_STEP = 0.1;  // longest step the clock takes in one frame, in seconds

/**
 * Runs once per screen refresh; requestAnimationFrame passes `now` in
 * milliseconds. Advances the clock, updates every tree, then draws.
 */
function frame(now) {
  // Advance the scene clock by the real time since the last frame. The first
  // frame adds nothing, and the cap keeps the animation from jumping after the
  // browser tab was in the background.
  let step = 0;
  if (lastFrameTime !== null) {
    step = clamp((now - lastFrameTime) / 1000, 0, MAX_FRAME_STEP);
    garden.time += step;
  }
  lastFrameTime = now;

  for (const tree of garden.trees) {
    updateAnimation(tree, garden.time, garden.windStrength);  // Member 2: growth, bloom, sway
    updateWorldMatrices(tree);                                // Member 1: parent x local, no scaling
    updateFlowers(tree, garden.time, garden.windStrength);    // flowers.js: the five flowers around the tree
    updateGrass(tree, garden.time, garden.windStrength);      // flowers.js: neon grass around the tree
    updateBounds(tree);                                       // Member 3: box for picking
  }
  updatePetals(garden, step);                                 // Member 2: falling petals
  drawScene(garden, camera);                                  // Member 4

  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
