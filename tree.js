const MAX_DEPTH = 5;

const TREE_SETTINGS = {
  trunkLength: 1.6,
  trunkRadius: 0.11,
  lengthRatio: 0.74,
  radiusRatio: 0.7,
  twist: Math.PI / 2
};

function createTree(position, depth, branchAngle, time) {
  const tree = {
    id: 0,
    position: position,
    depth: depth,
    branchAngle: branchAngle,
    plantedAt: time,
    root: null,
    branches: [],
    bounds: null
  };
  buildBranches(tree);
  return tree;
}

function buildBranches(tree) {
  tree.branches = [];
  tree.root = createBranch(tree, null, 0);
  scheduleGrowth(tree);
}

function createBranch(tree, parent, side) {
  const branch = {
    level: 0,
    side: side,
    length: TREE_SETTINGS.trunkLength,
    radius: TREE_SETTINGS.trunkRadius,
    parent: parent,
    children: [],
    offset: tree.position,
    twist: 0,
    rotation: identity(),
    world: identity(),
    startTime: 0,
    duration: 1,
    growth: 1,
    bloom: 1,
    sway: identity()
  };

  if (parent !== null) {
    branch.level = parent.level + 1;
    branch.length = parent.length * TREE_SETTINGS.lengthRatio;
    branch.radius = parent.radius * TREE_SETTINGS.radiusRatio;
    branch.offset = [0, parent.length, 0];
    branch.twist = TREE_SETTINGS.twist;
  }

  tree.branches.push(branch);
  updateRotation(branch, tree.branchAngle);

  if (branch.level < tree.depth) {
    const leftChild = createBranch(tree, branch, -1);
    const rightChild = createBranch(tree, branch, 1);
    branch.children = [leftChild, rightChild];
  }

  return branch;
}

function updateRotation(branch, branchAngle) {
  const tilt = rotateZ(branch.side * branchAngle);
  const turn = rotateY(branch.twist);
  branch.rotation = multiply(turn, tilt);
}

function setBranchAngle(tree, branchAngle) {
  tree.branchAngle = branchAngle;
  for (const branch of tree.branches) {
    updateRotation(branch, branchAngle);
  }
}

function setDepth(tree, depth, time) {
  tree.depth = depth;
  tree.plantedAt = time;
  buildBranches(tree);
}

function updateWorldMatrices(tree) {
  for (const branch of tree.branches) {
    let parentWorld = identity();
    if (branch.parent !== null) {
      parentWorld = branch.parent.world;
    }

    const move = translate(branch.offset[0], branch.offset[1], branch.offset[2]);
    const turn = multiply(branch.sway, branch.rotation);
    const local = multiply(move, turn);
    branch.world = multiply(parentWorld, local);
  }
}

function getBranchTip(branch) {
  const grownLength = branch.length * branch.growth;
  return transformPoint(branch.world, [0, grownLength, 0]);
}
