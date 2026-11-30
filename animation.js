// =============================================================================
// animation.js
// Owner: Member 2 (Growth, wind and controls)
// -----------------------------------------------------------------------------
// What this file does:
//   Everything that changes over time: when each branch starts growing, how
//   far it has grown, when its blossom appears and how bright it is, and the
//   wind sway. All of it is computed from elapsed time.
//   This file only writes the animation fields of each branch (startTime,
//   duration, growth, bloom, sway). tree.js turns them into world matrices,
//   and renderer.js draws the result.
//
// Provides:
//   scheduleGrowth   (tree.js, whenever a tree's branches are built)
//   updateAnimation  (main.js, every frame, before updateWorldMatrices)
//   updatePetals     (main.js, every frame, after updateWorldMatrices)
// Uses:
//   transforms.js: identity, multiply, rotateAxis, normalize, cross, clamp
//   tree.js:       getBranchTip
//   the tree and branch objects from tree.js (README section 5.2)
// =============================================================================

// Starting values. Tune them freely.
const GROWTH_SPEED = 1.0;      // branch length grown per second, in world units
const BLOOM_TIME = 2.0;        // seconds a blossom takes to reach full brightness

const WIND = {
  frequency: 1.5,              // how fast branches sway, in radians per second
  baseAmplitude: 0.014,        // trunk sway at full wind strength, in radians (about 0.8 degrees)
  amplitudePerLevel: 0.021,    // extra sway for each branching level (about 1.2 degrees)
  phasePerLevel: 0.5,          // delay for each level, so the sway ripples outward
  direction: [1, 0, 0.35],     // world-space direction the wind blows toward (on the ground plane)
  gustRatio: 0.35,             // size of the sideways flutter, relative to the main sway
  gustFrequency: 2.3,          // flutter speed, relative to the main sway
  travel: 0.35                 // phase delay per world unit along the wind, so gusts sweep across the garden
};

const PETALS = {
  spawnRate: 4,                // petals per second from each fully grown tree
  maxCount: 180,               // petals alive at once across the whole garden
  size: 0.045,                 // radius of a petal, in world units
  fallSpeed: 0.4,              // average downward speed, in units per second
  drift: 0.9,                  // sideways speed along the wind at full wind strength
  flutter: 0.25,               // side-to-side wobble speed while falling
  fadeIn: 0.4,                 // seconds a new petal takes to reach full glow
  groundTime: 1.8,             // seconds a landed petal keeps glowing before it fades away
  maxAge: 20                   // safety limit, in seconds
};

const animationState = {
  petalCredit: new WeakMap()   // per tree: fractional petals owed, so spawning is smooth at any frame rate
};

const animationWindDirection = normalize(WIND.direction);
const animationBendAxis = normalize(cross([0, 1, 0], animationWindDirection));
const animationGustAxis = animationWindDirection;


/**
 * Sets the growth schedule of every branch in the tree:
 *   duration  = the branch's length / GROWTH_SPEED
 *   startTime = 0 for the trunk; otherwise the moment its parent reaches full
 *               length (parent.startTime + parent.duration)
 * Called by tree.js every time a tree's branches are built or rebuilt.
 * tree.branches lists parents before children, so one pass in order works.
 */
function scheduleGrowth(tree) {
  for (const branch of tree.branches) {
    branch.duration = branch.length / GROWTH_SPEED;
    branch.startTime = branch.parent === null
      ? 0
      : branch.parent.startTime + branch.parent.duration;

    // A freshly built tree starts as nothing and grows from the trunk.
    branch.growth = 0;
    branch.bloom = 0;
    branch.sway = identity();
  }
}


/**
 * Updates the animation fields of every branch for scene time `time`.
 * Called every frame by main.js, before tree.js's updateWorldMatrices.
 *   age    = time - tree.plantedAt
 *   growth = how much of its duration has passed since its startTime, from 0 to 1
 *   bloom  = for branches without children: rises from 0 to 1 over BLOOM_TIME
 *            once the branch has finished growing
 *   sway   = windRotation(branch, time, windStrength)
 *
 * @param {number} time          scene time in seconds (garden.time)
 * @param {number} windStrength  0 to 1, from the wind slider (garden.windStrength)
 */
function updateAnimation(tree, time, windStrength) {
  const age = time - tree.plantedAt;

  for (const branch of tree.branches) {
    const grownAt = branch.startTime + branch.duration;
    branch.growth = branch.duration > 0
      ? clamp((age - branch.startTime) / branch.duration, 0, 1)
      : (age >= branch.startTime ? 1 : 0);

    if (branch.children.length === 0) {
      const t = clamp((age - grownAt) / BLOOM_TIME, 0, 1);
      branch.bloom = t * t * (3 - 2 * t);
    } else {
      branch.bloom = 0;
    }

    branch.sway = windRotation(branch, time, windStrength);
  }
}


/**
 * Turns a world-space direction into the parent's frame. The rotation part of
 * a world matrix here is orthonormal (tree.js never scales), so its inverse is
 * its transpose: component i is the dot product with column i.
 */
function animationToParentFrame(parentWorld, worldVector) {
  const m = parentWorld;
  return normalize([
    m[0] * worldVector[0] + m[1] * worldVector[1] + m[2] * worldVector[2],
    m[4] * worldVector[0] + m[5] * worldVector[1] + m[6] * worldVector[2],
    m[8] * worldVector[0] + m[9] * worldVector[1] + m[10] * worldVector[2]
  ]);
}


/**
 * The wind: a small, time-varying rotation about the branch's base, in its
 * parent's frame. The amplitude grows with branch.level, so the trunk barely
 * moves and the outer twigs sway most, and the phase is delayed by level.
 * windStrength scales the amplitude (0 means no wind). Because the rotation is
 * part of the branch's local transform, everything attached to the branch
 * moves with it.
 * The wind has one direction for the whole garden: the world-space bending
 * axes are turned into the parent's frame with the parent's world matrix from
 * the previous frame (updateWorldMatrices runs after this).
 *
 * @returns {Float32Array} a rotation matrix
 */
function windRotation(branch, time, windStrength) {
  if (windStrength <= 0) return identity();

  const amplitude = windStrength * (WIND.baseAmplitude + WIND.amplitudePerLevel * branch.level);

  let base = branch.offset;
  let bendAxis = animationBendAxis;
  let gustAxis = animationGustAxis;
  if (branch.parent !== null) {
    const parentWorld = branch.parent.world;
    base = [parentWorld[12], parentWorld[13], parentWorld[14]];
    bendAxis = animationToParentFrame(parentWorld, animationBendAxis);
    gustAxis = animationToParentFrame(parentWorld, animationGustAxis);
  }
  const downwind = base[0] * animationWindDirection[0] + base[2] * animationWindDirection[2];

  const phase = WIND.frequency * time
    - WIND.phasePerLevel * branch.level
    - WIND.travel * downwind
    + 0.4 * branch.side;

  // Main sway: leans downwind and swings back. A positive rotation about
  // (up x wind) tips the branch's +y axis toward the wind direction.
  const bend = amplitude * (0.35 + Math.sin(phase));
  // Flutter: a smaller, faster side-to-side motion across the wind.
  const gust = amplitude * WIND.gustRatio * Math.sin(WIND.gustFrequency * phase + 1.3);

  return multiply(rotateAxis(bendAxis, bend), rotateAxis(gustAxis, gust));
}


// ---- Falling petals ---------------------------------------------------------

/** True once every branch has finished growing and every blossom is fully open. */
function isTreeFullyGrown(tree) {
  return tree.branches.every(branch =>
    branch.growth >= 1 && (branch.children.length > 0 || branch.bloom >= 1));
}

function animationRandom(min, max) {
  return min + Math.random() * (max - min);
}

function animationSpawnPetal(tree, leaves) {
  const leaf = leaves[Math.floor(Math.random() * leaves.length)];
  const tip = getBranchTip(leaf);
  const spread = Math.max(0.075, 2 * leaf.radius);
  const sideAngle = Math.random() * 2 * Math.PI;

  return {
    treeId: tree.id,
    position: [
      tip[0] + animationRandom(-spread, spread),
      tip[1] + animationRandom(-spread, spread),
      tip[2] + animationRandom(-spread, spread)
    ],
    fall: PETALS.fallSpeed * animationRandom(0.7, 1.3),
    flutterDirection: [Math.cos(sideAngle), 0, Math.sin(sideAngle)],
    flutterFrequency: animationRandom(1.5, 3),
    flutterPhase: Math.random() * 2 * Math.PI,
    spinAxis: normalize([animationRandom(-1, 1), animationRandom(-1, 1), animationRandom(-1, 1)]),
    spinSpeed: animationRandom(1.5, 4),
    sizeFactor: animationRandom(0.7, 1.2),
    age: 0,
    landedAt: null,
    rotation: identity(),
    size: 0,
    glow: 0
  };
}


/**
 * Spawns, moves and removes the falling petals in garden.petals.
 * Called every frame by main.js, after updateWorldMatrices (petals start at
 * the blossoms' current positions) and before drawScene.
 *   - every fully grown tree releases about PETALS.spawnRate petals per second
 *   - a petal falls, flutters from side to side, tumbles, and drifts with the
 *     wind (scaled by garden.windStrength)
 *   - it glows on the ground for PETALS.groundTime seconds, then shrinks away
 *
 * @param {number} dt  seconds since the last frame (the same step as garden.time)
 */
function updatePetals(garden, dt) {
  const petals = garden.petals;

  // Spawn
  for (const tree of garden.trees) {
    if (!isTreeFullyGrown(tree)) {
      animationState.petalCredit.set(tree, 0);
      continue;
    }
    let credit = (animationState.petalCredit.get(tree) || 0) + PETALS.spawnRate * dt;
    const leaves = tree.branches.filter(branch => branch.children.length === 0);
    while (credit >= 1 && petals.length < PETALS.maxCount) {
      petals.push(animationSpawnPetal(tree, leaves));
      credit -= 1;
    }
    animationState.petalCredit.set(tree, Math.min(credit, 1));
  }

  // Move
  const wind = PETALS.drift * garden.windStrength;
  for (const petal of petals) {
    petal.age += dt;

    if (petal.landedAt === null) {
      const wobble = PETALS.flutter * Math.sin(petal.flutterFrequency * petal.age + petal.flutterPhase);
      petal.position[0] += (animationWindDirection[0] * wind + petal.flutterDirection[0] * wobble) * dt;
      petal.position[2] += (animationWindDirection[2] * wind + petal.flutterDirection[2] * wobble) * dt;
      petal.position[1] -= petal.fall * (0.6 + 0.4 * Math.abs(Math.cos(petal.flutterFrequency * petal.age + petal.flutterPhase))) * dt;
      petal.rotation = rotateAxis(petal.spinAxis, petal.spinSpeed * petal.age);

      const restHeight = PETALS.size * 0.35;
      if (petal.position[1] <= restHeight) {
        petal.position[1] = restHeight;
        petal.landedAt = petal.age;
        petal.rotation = identity();
      }
    }

    const fadeIn = clamp(petal.age / PETALS.fadeIn, 0, 1);
    const fadeOut = petal.landedAt === null
      ? 1
      : 1 - clamp((petal.age - petal.landedAt) / PETALS.groundTime, 0, 1);
    petal.glow = fadeIn * fadeOut;
    petal.size = PETALS.size * petal.sizeFactor * petal.glow;
  }

  // Remove the petals that have faded away
  garden.petals = petals.filter(petal =>
    (petal.landedAt === null || petal.glow > 0) && petal.age < PETALS.maxAge);
}
