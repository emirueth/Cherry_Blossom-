/**
 * Manjil Pradhan
 * Defines a single orbit camera. The camera looks initially looks at the fixed point of the garden
 * (0,2,0)
 */

// Initial values of the parameters value for camera object
const camera = {
  target: [0, 2, 0],      
  azimuth: Math.PI / 6,   
  elevation: 0.28,        
  distance: 14,           
  fov: Math.PI / 4,       
  near: 0.3,              
  far: 80                 
};


/**
 * Builds the standard OpenGL-style perspective projection matrix in column-major order.
 * 
 * @param {number} fovy    vertical field of view, in radians
 * @param {number} aspect  width / height of the canvas
 */
function perspective(fovy, aspect, near, far) {
  const f = 1 / Math.tan(fovy / 2);
  const m = new Float32Array(16);
  m[0] = f / aspect;
  m[5] = f;
  m[10] = (far + near) / (near - far);
  m[11] = -1;
  m[14] = (2 * far * near) / (near - far);
  return m;
}


/**
 * View matrix 
 */
function lookAt(eye, target, up) {
  const z = normalize(subtract(eye, target));
  const x = normalize(cross(up, z));
  const y = cross(z, x);

  return new Float32Array([
    x[0], y[0], z[0], 0,
    x[1], y[1], z[1], 0,
    x[2], y[2], z[2], 0,
    -dot(x, eye), -dot(y, eye), -dot(z, eye), 1
  ]);
}


/** 
 * 
 */
function getCameraPosition() {
  const { target, azimuth, elevation, distance } = camera;
  const horizontalDistance = distance * Math.cos(elevation);
  return [
    target[0] + horizontalDistance * Math.sin(azimuth),
    target[1] + distance * Math.sin(elevation),
    target[2] + horizontalDistance * Math.cos(azimuth)
  ];
}


/**
 * Returns projection × view
 */
function getViewProjection(aspect) {
  const projection = perspective(camera.fov, aspect, camera.near, camera.far);
  const view = lookAt(getCameraPosition(), camera.target, [0, 1, 0]);
  return multiply(projection, view);
}


/**
 * Orbits the camera while the mouse drags 
 */
function orbitCamera(dx, dy) {
  cameraTransitionId++;   // the user took over: stop any smooth move
  camera.azimuth -= dx * 0.005;
  camera.elevation = clamp(camera.elevation + dy * 0.005, 0.05, 1.5);
  
}


/**
 * moves the camera closer or farther.
 *
 */
function zoomCamera(amount) {
  cameraTransitionId++;   // the user took over: stop any smooth move
  camera.distance = clamp(camera.distance * (1 + amount * 0.001), 4, 40);
}


const CAMERA_TOP_ELEVATION = 1.5;        
const CAMERA_TOP_DISTANCE = 18;          
const CAMERA_TRANSITION_SECONDS = 1.0; 
const cameraHome = { elevation: camera.elevation, distance: camera.distance };

let cameraTransitionId = 0;


/**
 * Smoothly moves the camera to elevation and distance over
 */
function cameraMoveTo(elevation, distance) {
  const id = ++cameraTransitionId;
  const from = { elevation: camera.elevation, distance: camera.distance };
  const start = performance.now();

  function step(now) {
    if (id !== cameraTransitionId) return;          // cancelled by a drag, a zoom or a newer move
    const t = clamp((now - start) / (CAMERA_TRANSITION_SECONDS * 1000), 0, 1);
    const s = t * t * (3 - 2 * t);                  // smoothstep: ease in and out
    camera.elevation = from.elevation + (elevation - from.elevation) * s;
    camera.distance = from.distance + (distance - from.distance) * s;
    if (t < 1) requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
}


/**
 * Switches between the top view and the normal garden view.
 *
 * @returns {boolean} true if the camera is now moving to the top view
 */
function toggleTopView() {
  const goingToTop = camera.elevation < CAMERA_TOP_ELEVATION - 0.05;
  if (goingToTop) {
    cameraMoveTo(CAMERA_TOP_ELEVATION, CAMERA_TOP_DISTANCE);
  } else {
    cameraMoveTo(cameraHome.elevation, cameraHome.distance);
  }
  return goingToTop;
}
