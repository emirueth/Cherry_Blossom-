// =============================================================================
// bench.js
// -----------------------------------------------------------------------------
// What this file does:
//   A classic park bench in the middle of the garden: wooden slats for the
//   seat and backrest on two dark iron end frames with armrests. Every part is
//   one shared unit box, scaled and placed with its own model matrix, so the
//   renderer only needs one extra mesh.
//
// Provides:
//   BENCH                (settings: position, facing, colors)
//   createBenchBoxMesh   (renderer.js, once in initRenderer)
//   getBenchParts        (renderer.js, every frame: [{ model, color }])
//   getBenchBounds       (input.js: { min, max } box, so clicks on the bench
//                         and plantings on top of it are refused)
// Uses:
//   transforms.js: multiply, translate, scale, rotateY, transformPoint
// =============================================================================

const BENCH = {
  position: [0, 0, 0],        // the center of the garden
  facing: Math.PI / 6,        // turned toward the camera's starting view (camera.azimuth)
  woodColor: [0.42, 0.27, 0.17],
  ironColor: [0.11, 0.11, 0.13],
  plantMargin: 0.35           // trees can't be planted closer than this to the bench
};

// Parts in the bench's own frame: x runs along the bench, y is up, and the
// seat faces +z. Each entry is [center, size, material], in world units.
const BENCH_PARTS = (() => {
  const parts = [];
  // Seat: three slats
  for (const z of [-0.15, 0, 0.15]) {
    parts.push([[0, 0.45, z], [1.6, 0.04, 0.13], "wood"]);
  }
  // Backrest: two slats in front of the rear posts
  for (const y of [0.66, 0.82]) {
    parts.push([[0, y, -0.235], [1.6, 0.11, 0.035], "wood"]);
  }
  // End frames, one at each end, just outside the slats
  for (const x of [-0.83, 0.83]) {
    parts.push([[x, 0.32, 0.17], [0.05, 0.64, 0.05], "iron"]);    // front leg, up to the armrest
    parts.push([[x, 0.45, -0.27], [0.05, 0.9, 0.05], "iron"]);    // rear leg and backrest post
    parts.push([[x, 0.405, -0.03], [0.05, 0.05, 0.52], "iron"]);  // rail under the seat
    parts.push([[x, 0.66, -0.03], [0.07, 0.04, 0.56], "iron"]);   // armrest
  }
  return parts;
})();

const benchState = {
  parts: null,                // cached [{ model, color }], built on first use
  bounds: null                // cached { min, max }
};


/**
 * A unit box centered on the origin (from -0.5 to 0.5 on each axis), with
 * flat normals and counter-clockwise front faces, in the same format as the
 * meshes in models.js.
 */
function createBenchBoxMesh() {
  const positions = [];
  const normals = [];
  const indices = [];
  // Each face: its normal n and two axes u, v with u x v = n, so the corners
  // below wind counter-clockwise when seen from outside.
  const faces = [
    [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
    [[-1, 0, 0], [0, 0, 1], [0, 1, 0]],
    [[0, 1, 0], [0, 0, 1], [1, 0, 0]],
    [[0, -1, 0], [1, 0, 0], [0, 0, 1]],
    [[0, 0, 1], [1, 0, 0], [0, 1, 0]],
    [[0, 0, -1], [0, 1, 0], [1, 0, 0]]
  ];
  for (const [n, u, v] of faces) {
    const first = positions.length / 3;
    for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      for (let axis = 0; axis < 3; axis++) {
        positions.push(0.5 * (n[axis] + su * u[axis] + sv * v[axis]));
      }
      normals.push(n[0], n[1], n[2]);
    }
    indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }
  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    indices: new Uint16Array(indices)
  };
}


/** The bench's world matrix: placed at BENCH.position and turned by BENCH.facing. */
function benchWorldMatrix() {
  return multiply(translate(...BENCH.position), rotateY(BENCH.facing));
}


/**
 * Every part of the bench as { model, color }, where model maps the unit box
 * onto that part in world space. The bench never moves, so this is built once.
 */
function getBenchParts() {
  if (benchState.parts === null) {
    const world = benchWorldMatrix();
    benchState.parts = BENCH_PARTS.map(([center, size, material]) => ({
      model: multiply(world, multiply(translate(...center), scale(...size))),
      color: material === "wood" ? BENCH.woodColor : BENCH.ironColor
    }));
  }
  return benchState.parts;
}


/** The world-space box around the whole bench, as { min, max }. */
function getBenchBounds() {
  if (benchState.bounds === null) {
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (const { model } of getBenchParts()) {
      for (const x of [-0.5, 0.5]) {
        for (const y of [-0.5, 0.5]) {
          for (const z of [-0.5, 0.5]) {
            const corner = transformPoint(model, [x, y, z]);
            for (let axis = 0; axis < 3; axis++) {
              min[axis] = Math.min(min[axis], corner[axis]);
              max[axis] = Math.max(max[axis], corner[axis]);
            }
          }
        }
      }
    }
    benchState.bounds = { min, max };
  }
  return benchState.bounds;
}


/** True if a tree planted at ground point [x, 0, z] would stand in or against the bench. */
function isOnBench(point) {
  const { min, max } = getBenchBounds();
  const margin = BENCH.plantMargin;
  return point[0] >= min[0] - margin && point[0] <= max[0] + margin
      && point[2] >= min[2] - margin && point[2] <= max[2] + margin;
}
