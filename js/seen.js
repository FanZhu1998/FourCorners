'use strict';
/* seen.js: decides, before every picture, how much of the world is worth drawing from where the camera stands: which pieces lie in the picture at all, and how finely each has to be drawn.
   What stands closest is drawn first (renderOrder): the inside of the car -7, your own car -6, trees -4, stones, cacti and grass -3, pictures of trees -2, then the ground, and the sky last.
   The ground is the most work of all, and this way it is only painted where it shows. */
(() => {
  /* the wedge of land that the picture shows, as seen on a map: camera, the way it looks, and three straight edges that anything in the picture lies inside of */
  const W = {
    x: 0,
    y: 0,
    z: 0,
    fx: 0,
    fz: -1,
    all: false,
    lens: 1,
    edges: [new Float64Array(3), new Float64Array(3), new Float64Array(3)]
  };
  const cut = (i, a, b, c) => {
    W.edges[i][0] = a;
    W.edges[i][1] = b;
    W.edges[i][2] = c;
  };
  const aim = cam => {
    const m = cam.matrixWorld.elements,
      p = cam.projectionMatrix.elements;
    W.x = m[12];
    W.y = m[13];
    W.z = m[14];
    const flat = Math.hypot(m[8], m[10]);
    W.fx = -m[8] / (flat || 1);
    W.fz = -m[10] / (flat || 1);
    W.lens = Math.min(1, Math.max(0.3, 1 / (p[5] * 0.62))); /* below 1 when zoomed in */
    /* the corners that look down or up most spread widest on the map */
    const up = (1 + Math.abs(p[9])) / p[5],
      ahead = flat - up * Math.abs(m[9]);
    W.all = ahead < 0.12;
    const t = ((1 + Math.abs(p[8])) / p[0] / Math.max(ahead, 0.12)) * 1.05 + 0.04,
      rx = -W.fz,
      rz = W.fx;
    W.spread = t;
    cut(0, rx + t * W.fx, rz + t * W.fz, 6);
    cut(1, -rx + t * W.fx, -rz + t * W.fz, 6);
    cut(2, W.fx, W.fz, 8);
  };
  /* could any of this box, from x0 to x1 and from z0 to z1, be in the picture? */
  RT.inView = (x0, x1, z0, z1) => {
    if (W.all) return true;
    x0 -= W.x;
    x1 -= W.x;
    z0 -= W.z;
    z1 -= W.z;
    for (const [a, b, c] of W.edges) if (Math.max(a * x0, a * x1) + Math.max(b * z0, b * z1) + c < 0) return false;
    return true;
  };
  /* how far the camera is from such a box, on the map */
  RT.fromView = (x0, x1, z0, z1) => Math.hypot(Math.max(x0 - W.x, 0, W.x - x1), Math.max(z0 - W.z, 0, W.z - z1));
  RT.wedge = W;

  /* Once before every picture, when everything has moved. force: the camera has jumped */
  RT.seen = (cam, force) => {
    const sc = RT.world.scene;
    sc.matrixWorldAutoUpdate = false; /* once is enough: there may be a mirror and the shadows to draw as well */
    sc.updateMatrixWorld();
    cam.updateMatrixWorld();
    aim(cam);
    RT.seenGround(force);
    RT.seenTrees(cam, force);
    RT.seenThings(cam, force);
    RT.seenPlaces();
    RT.seenCars(cam);
  };
})();
