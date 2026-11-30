// =============================================================================
// flowers.js
// -----------------------------------------------------------------------------
// What this file does:
//   Five small flowers grow on the ground around every tree. Each one is the
//   flower from the ray-tracing homework (a stem, a golden center, two leaves
//   and two rings of six petals), rebuilt from the shared sphere mesh, so every
//   part is an ellipsoid with its own model matrix.
//     - Size: a flower is 1/10 of its tree's full-grown height, so it follows
//       the depth and angle sliders.
//     - Color: the petals use the tree's own blossom color (BLOSSOM_COLORS),
//       with the inner ring a little darker, and they glow like the blossoms.
//     - Growth: the stems come up while the tree grows, as closed buds, and
//       the petals open when the tree's blossoms appear. After that they open
//       and close a little, like the homework's automatic mode.
//     - Wind: each flower leans with the same wind as the trees.
//
// Provides:
//   updateGrass    (main.js, every frame: neon grass, see the end of this file)
//   createGrassTuftMesh, createFlowerDomeMesh (renderer.js, once in initRenderer)
//   updateFlowers  (main.js, every frame, after updateWorldMatrices)
//                  writes tree.flowerParts = [{ model, color, emissive, mesh }]
//                  for renderer.js; mesh is "sphere" unless it says "dome"
// Uses:
//   transforms.js: identity, multiply, translate, scale, rotateY, rotateAxis,
//                  transformPoint, scaleVector, clamp
//   animation.js:  WIND, BLOOM_TIME, animationBendAxis, animationWindDirection
//   bench.js:      getBenchBounds (flowers don't grow inside the bench)
//   renderer.js:   BLOSSOM_COLORS, GROUND_RADIUS
// =============================================================================

const FLOWERS = {
  perTree: 5,
  sizeRatio: 0.1,             // flower height / tree height
  ringMin: 0.6,               // flowers stand this far from the trunk...
  ringMax: 1.2,               // ...up to this far, in world units
  stemColor: [0.08, 0.45, 0.4],   // deep teal, to match the grass
  leafColor: [0.06, 0.38, 0.34],
  centerColor: [1.0, 0.85, 0.2],
  innerRingShade: 0.75,       // inner petals are this much darker than the outer ones
  budGlow: 0.25,              // how much a closed bud glows (full glow once open)
  windLean: 0.12              // lean at full wind, in radians
};

// The homework flower's shape, in its own units (the stem's base is at the
// origin). The petals are thinner than the homework's half-ellipsoids, because
// here they are drawn as whole ellipsoids.
const FLOWER_SHAPE = {
  height: 1.62,               // stem plus open head, used to size the flower
  stemHeight: 1.4,
  stemRadius: 0.06,
  centerRadius: 0.2,
  petalRadii: [0.38, 0.12, 0.55],
  petalsPerRing: 6,
  innerRingScale: 0.65,
  closedTilt: 0.2,            // petal tilt from vertical when closed...
  openTilt: 1.35,             // ...and when fully open
  leafRadii: [0.16, 0.05, 0.45],
  leafTilt: 1.05,
  leafHeights: [0.45, 0.75]
};


function flowerSmooth(x) {
  const t = clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * The top half of a unit sphere with a flat disk closing its bottom, like the
 * homework flower's center (a half sphere cut at y = 0). Same format as the
 * meshes in models.js.
 */
function createFlowerDomeMesh(stacks, slices) {
  const positions = [];
  const normals = [];
  const indices = [];

  // The dome, built like createSphere but only from the equator up
  for (let stack = 0; stack <= stacks; stack++) {
    const latitude = (Math.PI / 2) * (stack / stacks);
    for (let slice = 0; slice <= slices; slice++) {
      const theta = 2 * Math.PI * slice / slices;
      const point = [Math.cos(latitude) * Math.sin(theta), Math.sin(latitude), Math.cos(latitude) * Math.cos(theta)];
      positions.push(...point);
      normals.push(...point);
    }
  }
  for (let stack = 0; stack < stacks; stack++) {
    for (let slice = 0; slice < slices; slice++) {
      const bottomLeft = stack * (slices + 1) + slice;
      const bottomRight = bottomLeft + 1;
      const topLeft = bottomLeft + slices + 1;
      const topRight = topLeft + 1;
      indices.push(bottomLeft, bottomRight, topRight, bottomLeft, topRight, topLeft);
    }
  }

  // The flat bottom, facing down
  const center = positions.length / 3;
  positions.push(0, 0, 0);
  normals.push(0, -1, 0);
  for (let slice = 0; slice < slices; slice++) {
    const theta = 2 * Math.PI * slice / slices;
    positions.push(Math.sin(theta), 0, Math.cos(theta));
    normals.push(0, -1, 0);
  }
  for (let slice = 0; slice < slices; slice++) {
    indices.push(center, center + 1 + (slice + 1) % slices, center + 1 + slice);
  }

  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    indices: new Uint16Array(indices)
  };
}

/** A small seeded random generator, so a tree's flowers stay in the same places. */
function flowerRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6D2B79F5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * The homework's petalFrame as a 4x4 matrix: local x is across the petal,
 * y is its thickness, and z points along it, tilted `tilt` from vertical
 * toward the direction `phi`. Returns { frame, dir }.
 */
function flowerPetalFrame(phi, tilt) {
  const dir = [Math.sin(tilt) * Math.cos(phi), Math.cos(tilt), Math.sin(tilt) * Math.sin(phi)];
  const side = [-Math.sin(phi), 0, Math.cos(phi)];
  const thick = cross(dir, side);
  const frame = new Float32Array([
    side[0], side[1], side[2], 0,
    thick[0], thick[1], thick[2], 0,
    dir[0], dir[1], dir[2], 0,
    0, 0, 0, 1
  ]);
  return { frame, dir };
}

/** Where a tree's flowers stand. Picked once per tree, from its position. */
function flowerLayout(tree) {
  if (tree.flowerLayout) return tree.flowerLayout;

  const [x, , z] = tree.position;
  const random = flowerRandom(Math.round(x * 1000) * 73856093 ^ Math.round(z * 1000) * 19349663);
  const bench = getBenchBounds();
  const start = random() * 2 * Math.PI;
  const layout = [];

  for (let i = 0; i < FLOWERS.perTree; i++) {
    for (let attempt = 0; attempt < 8; attempt++) {
      const angle = start + i * 2 * Math.PI / FLOWERS.perTree + (random() - 0.5) * 0.7 + attempt * 0.4;
      const radius = FLOWERS.ringMin + random() * (FLOWERS.ringMax - FLOWERS.ringMin);
      const position = [x + radius * Math.cos(angle), 0, z + radius * Math.sin(angle)];
      const inBench = position[0] > bench.min[0] - 0.15 && position[0] < bench.max[0] + 0.15
                   && position[2] > bench.min[2] - 0.15 && position[2] < bench.max[2] + 0.15;
      if (inBench || Math.hypot(position[0], position[2]) > GROUND_RADIUS - 0.3) continue;
      layout.push({
        position,
        yaw: random() * 2 * Math.PI,
        phase: random() * 2 * Math.PI,
        delay: i * 0.1 + random() * 0.05   // flowers come up one after another
      });
      break;
    }
  }
  tree.flowerLayout = layout;
  return layout;
}

/**
 * The tree's full-grown height without wind, from its rest pose. Cached until
 * the depth or branch angle changes.
 */
function flowerTreeHeight(tree) {
  const key = tree.depth + ":" + tree.branchAngle;
  if (tree.flowerHeightKey !== key) {
    const rest = new Map();
    let top = tree.position[1];
    for (const branch of tree.branches) {
      const parentWorld = branch.parent ? rest.get(branch.parent) : identity();
      const world = multiply(parentWorld, multiply(translate(...branch.offset), branch.rotation));
      rest.set(branch, world);
      top = Math.max(top, transformPoint(world, [0, branch.length, 0])[1]);
    }
    tree.flowerHeight = top - tree.position[1];
    tree.flowerHeightKey = key;
  }
  return tree.flowerHeight;
}


/**
 * Updates tree.flowerParts for scene time `time`. Called every frame by
 * main.js, after updateWorldMatrices.
 */
function updateFlowers(tree, time, windStrength) {
  const parts = [];
  tree.flowerParts = parts;

  const shape = FLOWER_SHAPE;
  const age = time - tree.plantedAt;
  let growTime = 0;
  for (const branch of tree.branches) growTime = Math.max(growTime, branch.startTime + branch.duration);
  const size = FLOWERS.sizeRatio * flowerTreeHeight(tree) / shape.height;
  const outerColor = BLOSSOM_COLORS[(tree.id - 1) % BLOSSOM_COLORS.length];
  const innerColor = scaleVector(outerColor, FLOWERS.innerRingShade);

  for (const flower of flowerLayout(tree)) {
    // Growth: the stem rises during the tree's growth, then the head swells.
    const grow = clamp((age - growTime * (0.1 + flower.delay)) / (0.35 * growTime), 0, 1);
    if (grow <= 0) continue;
    const stemHeight = shape.stemHeight * flowerSmooth(grow);
    const headScale = flowerSmooth((grow - 0.4) / 0.6);

    // Opening: closed until the tree's blossoms appear, then open, then breathing.
    const bloom = flowerSmooth((age - growTime - flower.delay * 2 * BLOOM_TIME) / (1.5 * BLOOM_TIME));
    const open = bloom * (0.8 + 0.2 * Math.sin(0.8 * time + flower.phase));
    const tilt = shape.closedTilt + (shape.openTilt - shape.closedTilt) * open;
    const glow = FLOWERS.budGlow + (1 - FLOWERS.budGlow) * bloom;

    // The flower's frame: at its spot, leaning with the wind, scaled, turned.
    const [px, , pz] = flower.position;
    const downwind = px * animationWindDirection[0] + pz * animationWindDirection[2];
    const lean = windStrength * FLOWERS.windLean
      * (0.35 + Math.sin(WIND.frequency * time - WIND.travel * downwind + flower.phase));
    const base = multiply(translate(px, 0, pz),
      multiply(rotateAxis(animationBendAxis, lean),
        multiply(scale(size, size, size), rotateY(flower.yaw))));
    const add = (local, color, emissive, mesh = "sphere") => parts.push({ model: multiply(base, local), color, emissive, mesh });

    // Stem
    add(multiply(translate(0, stemHeight / 2, 0), scale(shape.stemRadius, stemHeight / 2, shape.stemRadius)),
        FLOWERS.stemColor);

    // Leaves, on opposite sides, once the stem has passed them
    shape.leafHeights.forEach((leafHeight, i) => {
      const leafScale = clamp((stemHeight - leafHeight) / 0.4, 0, 1);
      if (leafScale <= 0) return;
      const { frame, dir } = flowerPetalFrame(0.6 + i * Math.PI, shape.leafTilt);
      const reach = shape.leafRadii[2] * 0.9 * leafScale;
      const center = [dir[0] * reach, leafHeight + dir[1] * reach, dir[2] * reach];
      add(multiply(translate(...center), multiply(frame, scale(...scaleVector(shape.leafRadii, leafScale)))),
          FLOWERS.leafColor);
    });

    if (headScale <= 0) continue;

    // Golden center: a half sphere, flat side down, like the homework
    const centerRadius = shape.centerRadius * headScale;
    add(multiply(translate(0, stemHeight, 0), scale(centerRadius, centerRadius, centerRadius)),
        FLOWERS.centerColor, scaleVector(FLOWERS.centerColor, 0.15 * glow), "dome");

    // Two rings of petals in the tree's blossom color
    for (let ring = 0; ring < 2; ring++) {
      const ringScale = ring === 0 ? 1 : shape.innerRingScale;
      const radii = scaleVector(shape.petalRadii, ringScale * headScale);
      const ringTilt = tilt * (ring === 0 ? 1 : 0.6);
      const color = ring === 0 ? outerColor : innerColor;
      const emissive = scaleVector(color, glow);
      for (let i = 0; i < shape.petalsPerRing; i++) {
        const phi = (i + 0.5 * ring) * 2 * Math.PI / shape.petalsPerRing;
        const { frame, dir } = flowerPetalFrame(phi, ringTilt);
        const reach = radii[2] * 0.9;   // the petal's base sits at the center
        const center = [dir[0] * reach, stemHeight + dir[1] * reach, dir[2] * reach];
        add(multiply(translate(...center), multiply(frame, scale(...radii))), color, emissive);
      }
    }
  }
}


// ---- Grass ------------------------------------------------------------------
// Two layers around each tree, both spreading out from the trunk as it grows:
//   - glow pools: soft neon light on the ground. Each pool is a stack of
//     shrinking disks drawn with additive blending, so it is brightest in the
//     middle and fades out at the edge instead of ending in a hard circle.
//     tree.grassGlow = [{ model, emissive }]  (renderer.js, unit ground disk)
//   - tufts: little clumps of curved, tapered blades that lean with the wind.
//     tree.grassTufts = [{ model, color, emissive }]  (renderer.js, grassTuft mesh)

const GRASS = {
  tuftsPerTree: 26,
  poolsPerTree: 4,
  spread: 1.5,                    // grass grows within this distance of the trunk
  bladesPerTuft: 22,
  bladeColor: [0.06, 0.34, 0.33],
  bladeGlow: [0.03, 0.42, 0.40],  // neon teal, but dimmer than the blossoms so they stay the focus
  neon: [0.1, 0.95, 0.85],        // teal, the complement of the pink blossoms
  poolLayers: 12,                 // more layers make a smoother fade
  poolLayerGlow: 0.024,           // light each layer adds; the center gets all of them
  poolHeight: 0.003,
  windLean: 0.18
};


/**
 * One clump of grass blades around the origin, about 0.3 wide and up to 0.28
 * tall, in the same format as the meshes in models.js. Each blade is a curved,
 * tapered strip with a front and a back, because the renderer culls back
 * faces. The normals lean upward so the blades catch the moonlight.
 */
function createGrassTuftMesh() {
  const random = flowerRandom(20261130);
  const positions = [];
  const normals = [];
  const indices = [];
  const segments = 3;

  for (let b = 0; b < GRASS.bladesPerTuft; b++) {
    const spot = random() * 2 * Math.PI;
    const distance = Math.sqrt(random()) * 0.15;
    const base = [distance * Math.cos(spot), 0, distance * Math.sin(spot)];
    const height = 0.12 + random() * 0.16;
    const bend = 0.2 + random() * 0.6;                       // how far the tip curls over
    const leanAngle = spot + (random() - 0.5) * 1.2;          // mostly outward from the clump
    const lean = [Math.cos(leanAngle), 0, Math.sin(leanAngle)];
    const facing = random() * Math.PI;
    const side = [Math.cos(facing), 0, Math.sin(facing)];
    const width = 0.012 + random() * 0.01;

    for (const face of [1, -1]) {
      const first = positions.length / 3;
      for (let k = 0; k <= segments; k++) {
        const t = k / segments;
        const center = [
          base[0] + lean[0] * height * bend * t * t,
          height * t,
          base[2] + lean[2] * height * bend * t * t
        ];
        const tangent = [lean[0] * height * bend * 2 * t, height, lean[2] * height * bend * 2 * t];
        const across = cross(side, tangent);
        const normal = normalize([face * across[0], face * across[1] + 0.5 * vectorLength(across), face * across[2]]);
        const halfWidth = width * (1 - t);
        for (const s of [-1, 1]) {
          positions.push(center[0] + s * side[0] * halfWidth, center[1], center[2] + s * side[2] * halfWidth);
          normals.push(...normal);
        }
      }
      for (let k = 0; k < segments; k++) {
        const left = first + 2 * k, right = left + 1, nextLeft = left + 2, nextRight = left + 3;
        if (face === 1) indices.push(left, right, nextRight, left, nextRight, nextLeft);
        else indices.push(left, nextRight, right, left, nextLeft, nextRight);
      }
    }
  }
  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    indices: new Uint16Array(indices)
  };
}


/** Where a tree's grass grows. Picked once per tree, from its position. */
function grassLayout(tree) {
  if (tree.grassLayout) return tree.grassLayout;

  const [x, , z] = tree.position;
  const random = flowerRandom((Math.round(x * 1000) * 83492791 ^ Math.round(z * 1000) * 2654435761) + 1);
  const bench = getBenchBounds();
  const fits = (center, radius) =>
    !(center[0] > bench.min[0] && center[0] < bench.max[0] && center[2] > bench.min[2] && center[2] < bench.max[2])
    && Math.hypot(center[0], center[2]) + radius <= GROUND_RADIUS;
  const spot = maxDistance => {
    const angle = random() * 2 * Math.PI;
    const distance = Math.sqrt(random()) * maxDistance;
    return { center: [x + distance * Math.cos(angle), 0, z + distance * Math.sin(angle)], distance };
  };

  const layout = { pools: [], tufts: [] };
  for (let i = 0; i < GRASS.poolsPerTree; i++) {
    const { center, distance } = i === 0 ? { center: [x, 0, z], distance: 0 } : spot(1.0);
    const radius = i === 0 ? 1.1 + random() * 0.3 : 0.6 + random() * 0.4;
    if (fits(center, radius)) layout.pools.push({ center, radius, delay: (distance / GRASS.spread) * 0.3 });
  }
  for (let i = 0; i < GRASS.tuftsPerTree; i++) {
    const { center, distance } = spot(GRASS.spread);
    if (distance < 0.15 || !fits(center, 0.2)) continue;   // not inside the trunk
    layout.tufts.push({
      center,
      size: 0.75 + random() * 0.55,
      yaw: random() * 2 * Math.PI,
      phase: random() * 2 * Math.PI,
      delay: (distance / GRASS.spread) * 0.3
    });
  }
  tree.grassLayout = layout;
  return layout;
}


/** Updates tree.grassGlow and tree.grassTufts for scene time `time`. Called every frame by main.js. */
function updateGrass(tree, time, windStrength) {
  const glow = [];
  const tufts = [];
  tree.grassGlow = glow;
  tree.grassTufts = tufts;

  const age = time - tree.plantedAt;
  let growTime = 0;
  for (const branch of tree.branches) growTime = Math.max(growTime, branch.startTime + branch.duration);
  const layout = grassLayout(tree);

  for (const pool of layout.pools) {
    const grow = flowerSmooth((age - growTime * pool.delay) / (0.4 * growTime));
    if (grow <= 0) continue;
    for (let layer = 0; layer < GRASS.poolLayers; layer++) {
      const radius = pool.radius * grow * Math.sqrt(1 - layer / GRASS.poolLayers);   // even steps in area: a soft falloff
      glow.push({
        model: multiply(translate(pool.center[0], GRASS.poolHeight, pool.center[2]), scale(radius, 1, radius)),
        emissive: scaleVector(GRASS.neon, GRASS.poolLayerGlow * grow)
      });
    }
  }

  for (const tuft of layout.tufts) {
    const grow = flowerSmooth((age - growTime * tuft.delay) / (0.3 * growTime));
    if (grow <= 0) continue;
    const [px, , pz] = tuft.center;
    const downwind = px * animationWindDirection[0] + pz * animationWindDirection[2];
    const lean = windStrength * GRASS.windLean
      * (0.35 + Math.sin(WIND.frequency * time - WIND.travel * downwind + tuft.phase));
    const size = tuft.size;
    tufts.push({
      model: multiply(translate(px, 0, pz),
        multiply(rotateAxis(animationBendAxis, lean),
          multiply(scale(size * (0.6 + 0.4 * grow), size * grow, size * (0.6 + 0.4 * grow)), rotateY(tuft.yaw)))),
      color: GRASS.bladeColor,
      emissive: GRASS.bladeGlow
    });
  }
}
