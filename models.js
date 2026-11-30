function createTaperedCylinder(tipRadius, segments) {
  const positions = [];
  const normals = [];
  const indices = [];
  const slope = 1 - tipRadius;
  const normalLength = Math.sqrt(1 + slope * slope);

  for (let segment = 0; segment <= segments; segment++) {
    const theta = 2 * Math.PI * segment / segments;
    const sine = Math.sin(theta);
    const cosine = Math.cos(theta);

    const normalX = sine / normalLength;
    const normalY = slope / normalLength;
    const normalZ = cosine / normalLength;

    positions.push(sine, 0, cosine);
    normals.push(normalX, normalY, normalZ);

    positions.push(tipRadius * sine, 1, tipRadius * cosine);
    normals.push(normalX, normalY, normalZ);
  }

  for (let segment = 0; segment < segments; segment++) {
    const bottomLeft = 2 * segment;
    const topLeft = bottomLeft + 1;
    const bottomRight = bottomLeft + 2;
    const topRight = bottomLeft + 3;
    indices.push(bottomLeft, bottomRight, topRight);
    indices.push(bottomLeft, topRight, topLeft);
  }

  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    indices: new Uint16Array(indices)
  };
}

function createSphere(stacks, slices) {
  const positions = [];
  const normals = [];
  const indices = [];

  for (let stack = 0; stack <= stacks; stack++) {
    const latitude = Math.PI * (stack / stacks - 0.5);
    for (let slice = 0; slice <= slices; slice++) {
      const theta = 2 * Math.PI * slice / slices;

      const pointX = Math.cos(latitude) * Math.sin(theta);
      const pointY = Math.sin(latitude);
      const pointZ = Math.cos(latitude) * Math.cos(theta);

      positions.push(pointX, pointY, pointZ);
      normals.push(pointX, pointY, pointZ);
    }
  }

  for (let stack = 0; stack < stacks; stack++) {
    for (let slice = 0; slice < slices; slice++) {
      const bottomLeft = stack * (slices + 1) + slice;
      const bottomRight = bottomLeft + 1;
      const topLeft = bottomLeft + slices + 1;
      const topRight = topLeft + 1;
      indices.push(bottomLeft, bottomRight, topRight);
      indices.push(bottomLeft, topRight, topLeft);
    }
  }

  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    indices: new Uint16Array(indices)
  };
}
