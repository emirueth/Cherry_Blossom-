function identity() {
  return new Float32Array([
    1, 0, 0, 0,
    0, 1, 0, 0,
    0, 0, 1, 0,
    0, 0, 0, 1
  ]);
}

function multiply(firstMatrix, secondMatrix) {
  const result = new Float32Array(16);
  for (let row = 0; row < 4; row++) {
    for (let column = 0; column < 4; column++) {
      let sum = 0;
      for (let index = 0; index < 4; index++) {
        sum += firstMatrix[index * 4 + row] * secondMatrix[column * 4 + index];
      }
      result[column * 4 + row] = sum;
    }
  }
  return result;
}

function translate(x, y, z) {
  return new Float32Array([
    1, 0, 0, 0,
    0, 1, 0, 0,
    0, 0, 1, 0,
    x, y, z, 1
  ]);
}

function scale(x, y, z) {
  return new Float32Array([
    x, 0, 0, 0,
    0, y, 0, 0,
    0, 0, z, 0,
    0, 0, 0, 1
  ]);
}

function rotateX(angle) {
  const cosine = Math.cos(angle);
  const sine = Math.sin(angle);
  return new Float32Array([
    1, 0, 0, 0,
    0, cosine, sine, 0,
    0, -sine, cosine, 0,
    0, 0, 0, 1
  ]);
}

function rotateY(angle) {
  const cosine = Math.cos(angle);
  const sine = Math.sin(angle);
  return new Float32Array([
    cosine, 0, -sine, 0,
    0, 1, 0, 0,
    sine, 0, cosine, 0,
    0, 0, 0, 1
  ]);
}

function rotateZ(angle) {
  const cosine = Math.cos(angle);
  const sine = Math.sin(angle);
  return new Float32Array([
    cosine, sine, 0, 0,
    -sine, cosine, 0, 0,
    0, 0, 1, 0,
    0, 0, 0, 1
  ]);
}

function rotateAxis(axis, angle) {
  const axisX = axis[0];
  const axisY = axis[1];
  const axisZ = axis[2];
  const cosine = Math.cos(angle);
  const sine = Math.sin(angle);
  const remainder = 1 - cosine;
  return new Float32Array([
    cosine + axisX * axisX * remainder,
    axisY * axisX * remainder + axisZ * sine,
    axisZ * axisX * remainder - axisY * sine,
    0,

    axisX * axisY * remainder - axisZ * sine,
    cosine + axisY * axisY * remainder,
    axisZ * axisY * remainder + axisX * sine,
    0,

    axisX * axisZ * remainder + axisY * sine,
    axisY * axisZ * remainder - axisX * sine,
    cosine + axisZ * axisZ * remainder,
    0,

    0, 0, 0, 1
  ]);
}

function transformPoint(matrix, point) {
  const pointX = point[0];
  const pointY = point[1];
  const pointZ = point[2];
  return [
    matrix[0] * pointX + matrix[4] * pointY + matrix[8] * pointZ + matrix[12],
    matrix[1] * pointX + matrix[5] * pointY + matrix[9] * pointZ + matrix[13],
    matrix[2] * pointX + matrix[6] * pointY + matrix[10] * pointZ + matrix[14]
  ];
}

function add(firstVector, secondVector) {
  return [
    firstVector[0] + secondVector[0],
    firstVector[1] + secondVector[1],
    firstVector[2] + secondVector[2]
  ];
}

function subtract(firstVector, secondVector) {
  return [
    firstVector[0] - secondVector[0],
    firstVector[1] - secondVector[1],
    firstVector[2] - secondVector[2]
  ];
}

function scaleVector(vector, amount) {
  return [
    vector[0] * amount,
    vector[1] * amount,
    vector[2] * amount
  ];
}

function dot(firstVector, secondVector) {
  return firstVector[0] * secondVector[0] + firstVector[1] * secondVector[1] + firstVector[2] * secondVector[2];
}

function cross(firstVector, secondVector) {
  return [
    firstVector[1] * secondVector[2] - firstVector[2] * secondVector[1],
    firstVector[2] * secondVector[0] - firstVector[0] * secondVector[2],
    firstVector[0] * secondVector[1] - firstVector[1] * secondVector[0]
  ];
}

function vectorLength(vector) {
  return Math.sqrt(dot(vector, vector));
}

function normalize(vector) {
  const magnitude = vectorLength(vector);
  if (magnitude === 0) {
    return [0, 0, 0];
  }
  return scaleVector(vector, 1 / magnitude);
}

function radians(degrees) {
  return degrees * Math.PI / 180;
}

function clamp(value, minimum, maximum) {
  return Math.min(Math.max(value, minimum), maximum);
}
