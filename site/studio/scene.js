import * as T from "./three.module.js";
export function studio(width) {
  const renderer = new T.WebGLRenderer({
    alpha: true,
    antialias: true,
    preserveDrawingBuffer: true,
  });
  renderer.setSize(width, (width * 9) / 16);
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(26, 16 / 9, 0.1, 100);
  const v = (...xyz) => new T.Vector3(...xyz);
  const group = (parent, x = 0, y = 0, z = 0) => {
    const o = new T.Group();
    parent.add(o);
    o.position.set(x, y, z);
    return o;
  };
  const materials = new Map();
  function mesh(p, g, c, x = 0, y = 0, z = 0) {
    if (!materials.has(c))
      materials.set(
        c,
        new T.MeshStandardMaterial({
          color: c,
          roughness: c === gold ? 0.28 : 0.6,
          metalness: c === gold ? 0.55 : 0,
          side: T.DoubleSide,
        }),
      );
    const o = new T.Mesh(g, materials.get(c));
    p.add(o);
    o.position.set(x, y, z);
    return o;
  }
  const sphere = new T.SphereGeometry(1, 40, 26);
  function ball(p, c, x, y, z, w, h, d) {
    const o = mesh(p, sphere, c, x, y, z);
    o.scale.set(w, h, d);
    return o;
  }
  function curve(p, c, points, r) {
    return mesh(
      p,
      new T.TubeGeometry(
        new T.CatmullRomCurve3(points.map((q) => v(...q))),
        48,
        r,
        12,
      ),
      c,
    );
  }
  // Horizontal cross sections define the jaw, tailoring and flared trousers.
  function form(p, c, rows) {
    const vertices = [],
      indices = [],
      steps = 48;
    rows.forEach(([y, w, d, z = 0, x = 0], i) => {
      for (let j = 0; j < steps; j++) {
        const angle = (j * Math.PI * 2) / steps;
        vertices.push(x + w * Math.sin(angle), y, z + d * Math.cos(angle));
        const k = i * steps + j,
          l = i * steps + ((j + 1) % steps);
        if (i) indices.push(k - steps, l - steps, k, k, l - steps, l);
      }
    });
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
    g.setIndex(indices);
    g.computeVertexNormals();
    return mesh(p, g, c);
  }
  const skin = 0xe69c77,
    hair = 0x381c19,
    ink = 0x1e1d25,
    gold = 0xe89d40,
    black = 0x150c12;
  scene.add(new T.HemisphereLight(0xffeee1, 0xe5c8cf, 1.24));
  for (const [x, y, z, power, color] of [
    [-4, 7, 5, 2, 0xffe8d8],
    [4, 2, 4, 0.65, 0xfff1ee],
    [3, 3, -4, 4.5, 0xffac54],
    [-3, 2, -3, 2.2, 0xffbf84],
  ]) {
    const light = new T.DirectionalLight(color, power);
    light.position.set(x, y, z);
    scene.add(light);
  }
  const body = group(scene, 0, 3.32),
    head = group(body, 0, 2.34, 0.02);
  form(head, skin, [
    [-0.81, 0.01, 0.01, 0.26],
    [-0.77, 0.19, 0.23, 0.23],
    [-0.68, 0.36, 0.39, 0.15],
    [-0.51, 0.54, 0.52, 0.08],
    [-0.29, 0.665, 0.62, 0.01],
    [0, 0.69, 0.65],
    [0.36, 0.68, 0.63],
    [0.6, 0.55, 0.49],
    [0.78, 0.28, 0.29],
    [0.83, 0.01, 0.01],
  ]);
  ball(head, hair, 0, 0.12, -0.21, 0.805, 0.89, 0.8);
  const eyes = [],
    pupils = [];
  for (const s of [-1, 1]) {
    const eye = group(head, s * 0.279, -0.105, 0.553);
    eye.rotation.y = s * 0.395;
    eyes.push(eye);
    ball(eye, 0xfff8ee, 0, 0, 0, 0.19, 0.144, 0.075);
    const iris = group(eye, -s * 0.012, 0, 0.055);
    pupils.push(iris);
    ball(iris, black, 0, 0, 0, 0.114, 0.132, 0.028);
    ball(iris, 0x843d1a, 0, -0.01, 0.008, 0.101, 0.119, 0.026);
    ball(iris, black, 0, 0.014, 0.022, 0.081, 0.097, 0.023);
    ball(iris, 0xffffff, -0.046, 0.066, 0.055, 0.031, 0.032, 0.012);
    ball(iris, 0xffffff, 0.044, -0.048, 0.05, 0.013, 0.013, 0.008);
    curve(
      eye,
      black,
      [
        [-s * 0.18, -0.012, 0.024],
        [-s * 0.115, 0.103, 0.046],
        [s * 0.026, 0.136, 0.039],
        [s * 0.158, 0.079, 0.021],
        [s * 0.213, 0.084, -0.014],
      ],
      0.017,
    );
    curve(
      eye,
      hair,
      [
        [-s * 0.162, 0.247, -0.013],
        [-s * 0.05, 0.306, 0.01],
        [s * 0.083, 0.306, 0.01],
        [s * 0.17, 0.265, 0.013],
      ],
      0.026,
    );
    ball(head, skin, s * 0.67, -0.235, -0.004, 0.119, 0.179, 0.096);
    mesh(
      head,
      new T.TorusGeometry(0.106, 0.016, 10, 40),
      gold,
      s * 0.705,
      -0.46,
      0.061,
    ).rotation.y = s * 0.5;
    // Cascading locks behind the shoulders
    for (let i = 0; i < 9; i++) {
      const x = 0.56 + i * 0.024;
      curve(
        head,
        [hair, 0x49251e, 0x54291d][i % 3],
        [
          [s * 0.43, 0.62, -0.25],
          [s * x, 0.1, -0.23 - i * 0.034],
          [s * (x + 0.09), -0.61, -0.33 - i * 0.033],
          [s * (x + 0.23), -1.25, -0.48 - i * 0.032],
          [s * (x + 0.12), -1.85, -0.52 - i * 0.032],
          [s * (x + 0.12), -2.22 + i * 0.061, -0.61],
        ],
        0.17,
      );
    }
    for (let i = 0; i < 7; i++) {
      const h = i * 0.033;
      curve(
        head,
        [hair, 0x49211a, 0x5d3020, 0x401e1a][i % 4],
        [
          [0.16, 0.685 + h, 0.373],
          [s * 0.31, 0.62 + h, 0.45],
          [s * (0.63 + h * 0.4), 0.25 + h, 0.307],
          [s * (0.76 + h * 0.35), -0.37, 0.11 - h],
          [s * (0.86 + h * 0.48), -0.98, -0.12 - h],
          [s * (0.74 + h * 0.4), -1.51, -0.21 - h],
          [s * (0.695 + h * 0.3), -2.06 + h, -0.53],
        ],
        0.094 - i * 0.004,
      );
    }
  }
  ball(head, skin, 0, -0.313, 0.615, 0.082, 0.065, 0.074);
  const smile = group(head, 0, -0.505, 0.59);
  curve(
    smile,
    0x923832,
    [
      [-0.174, 0.029, -0.025],
      [-0.097, -0.012, 0.009],
      [0, -0.027, 0.019],
      [0.097, -0.012, 0.009],
      [0.174, 0.029, -0.025],
    ],
    0.014,
  );
  ball(smile, 0xcb615a, 0, -0.047, 0.007, 0.098, 0.026, 0.017);
  form(body, skin, [
    [1.21, 0.37, 0.31],
    [1.53, 0.22, 0.22],
    [1.96, 0.19, 0.19],
  ]);
  form(body, ink, [
    [-0.3, 0.52, 0.33],
    [0.12, 0.475, 0.32],
    [0.49, 0.4, 0.29],
    [0.98, 0.52, 0.383, 0.038],
    [1.22, 0.595, 0.334],
    [1.34, 0.54, 0.27],
    [1.43, 0.224, 0.224],
  ]);
  curve(
    body,
    gold,
    [
      [-0.208, 1.51, 0.098],
      [0, 1.317, 0.303],
      [0.208, 1.51, 0.098],
    ],
    0.009,
  );
  ball(body, gold, 0, 1.29, 0.322, 0.041, 0.053, 0.018);
  for (const s of [-1, 1]) {
    const lapel = group(body, s * 0.235, 0.953, 0.337);
    lapel.rotation.z = -s * 0.41;
    ball(lapel, 0x302e37, 0, 0, 0, 0.125, 0.557, 0.075);
    const leg = group(body, s * 0.25, 0, 0);
    leg.rotation.z = s === 1 ? 0.045 : -0.128;
    form(leg, ink, [
      [-3.06, 0.235, 0.23],
      [-2.97, 0.245, 0.241],
      [-1.67, 0.181, 0.201],
      [-1.27, 0.19, 0.214, 0.02],
      [-0.43, 0.266, 0.31],
      [0, 0.25, 0.305],
    ]);
    const shoe = group(leg, 0, -3.085, 0);
    shoe.rotation.y = 0.25 * s;
    ball(shoe, 0xe3dcd4, 0, -0.076, 0.113, 0.23, 0.119, 0.44);
    ball(shoe, 0xfff9ed, 0, 0.018, 0.1, 0.222, 0.156, 0.424);
    for (let i = 0; i < 4; i++)
      ball(
        shoe,
        0xe5dfd4,
        0,
        0.172 - i * 0.012,
        0.13 + i * 0.055,
        0.131,
        0.016,
        0.022,
      );
  }
  for (const y of [0.28, 0.55])
    ball(body, 0x49404a, 0.012, y, 0.316, 0.043, 0.043, 0.022);
  const laptop = group(scene, 0, 3.64, 0.87);
  const box = (p, c, x, y, z, w, h, d) =>
    mesh(p, new T.BoxGeometry(w, h, d), c, x, y, z);
  box(laptop, 0x99959a, 0, 0, 0, 1.77, 0.043, 0.97);
  const lid = box(laptop, 0x686672, 0, 0.51, 0.554, 1.77, 1.02, 0.052);
  lid.rotation.x = 0.139;
  const limbs = [];
  for (const s of [-1, 1]) {
    const upper = ball(body, ink, 0, 0, 0, 0.18, 1, 0.19),
      lower = ball(body, ink, 0, 0, 0, 0.15, 1, 0.159);
    const hand = group(body);
    ball(hand, skin, 0, 0, 0.122, 0.112, 0.06, 0.17);
    const tips = [];
    for (let i = 0; i < 4; i++)
      tips.push(
        ball(
          hand,
          skin,
          (i - 1.5) * 0.052,
          -0.022,
          0.272,
          0.026,
          0.036,
          0.109 - Math.abs(i - 1) * 0.013,
        ),
      );
    ball(hand, skin, -s * 0.112, -0.01, 0.156, 0.047, 0.044, 0.103).rotation.y =
      -s * 0.38;
    limbs.push({ upper, lower, hand, tips, s });
  }
  const smooth = (x) => {
    x = Math.max(0, Math.min(1, x));
    return x * x * (3 - 2 * x);
  };
  const up = v(0, 1, 0);
  function sleeve(o, a, b) {
    o.position.lerpVectors(a, b, 0.5);
    o.scale.y = a.distanceTo(b) / 2 + 0.13;
    o.quaternion.setFromUnitVectors(up, b.clone().sub(a).normalize());
  }
  return (t) => {
    const ease = (start, end) => smooth((t - start) / (end - start));
    const meet = ease(1.82, 2.73),
      work = ease(3.42, 4.68) - ease(7.05, 8.64);
    const type = ease(3.89, 4.93) - ease(7.72, 8.76),
      tap = ease(6.03, 6.52) - ease(6.81, 7.33);
    const tilt = 1 - meet;
    head.rotation.set(
      work * 0.255,
      -0.42 * tilt - 0.114 * work,
      0.083 * meet - 0.116 * work,
    );
    body.rotation.y = -0.09 * tilt + 0.81 * work;
    laptop.rotation.y = 0.81 * work;
    laptop.position.z = 0.87 * Math.cos(0.81 * work);
    smile.scale.set(
      1 + 0.18 * meet - 0.18 * work,
      0.57 + 0.62 * meet - 0.53 * work,
      1,
    );
    for (const eye of eyes)
      eye.scale.y =
        1 -
        0.96 *
          Math.max(
            ...[1.41, 3.48, 6.21, 8.27].map((b) =>
              Math.exp(-((t - b) ** 2) / 0.004),
            ),
          );
    for (const pupil of pupils) {
      pupil.position.y = -0.025 * work;
    }
    laptop.position.x =
      0.87 * Math.sin(0.81 * work) +
      10 * (1 - ease(3.72, 5.07) + ease(7.32, 8.92));
    for (const { s, upper, lower, hand, tips } of limbs) {
      const shoulder = v(s * 0.536, 1.207, 0.005);
      const elbow = v(
        s * (0.699 + 0.083 * type),
        0.29 + 0.032 * type,
        -0.043 + 0.09 * type,
      );
      const wrist = v(
        s * (s < 0 ? 0.418 : 0.634),
        s < 0 ? 0.01 : -0.427,
        s < 0 ? 0.22 : 0.092,
      );
      wrist.lerp(
        v(
          s * 0.397 - (s > 0 ? 0.18 * tap : 0),
          0.428 + 0.014 * Math.sin(15 * t + s),
          0.565 - (s > 0 ? 0.089 * tap : 0),
        ),
        type,
      );
      wrist.y +=
        0.42 * Math.sin(Math.PI * type) +
        0.24 * (ease(7, 7.32) - ease(7.88, 8.29));
      sleeve(upper, shoulder, elbow);
      sleeve(lower, elbow, wrist);
      hand.position.copy(wrist);
      hand.rotation.set(
        (1 - type) * (s < 0 ? 2.15 : 1.47) + 0.16 * type,
        -s * 0.122,
        s * (1 - type) * (s < 0 ? 0.32 : 1.33),
      );
      tips.forEach(
        (tip, i) =>
          (tip.rotation.x = 0.13 + type * 0.17 * Math.sin(t * 18 + i * 2 + s)),
      );
    }
    const widen = 0.012 * t + 0.88 * ease(0.6, 9.91);
    const height = 2.57 + 4.99 * widen;
    const focus = 5.54 - 2.208 * widen;
    camera.position.set(
      0,
      focus,
      height / (2 * Math.tan((13 * Math.PI) / 180)) + 0.42 * (1 - widen),
    );
    renderer.render(scene, camera);
    return renderer.domElement.toDataURL();
  };
}
