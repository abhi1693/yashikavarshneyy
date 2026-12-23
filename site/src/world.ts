import * as T from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { TextGeometry } from "three/examples/jsm/geometries/TextGeometry.js";
import { Font, type FontData } from "three/examples/jsm/loaders/FontLoader.js";
import letters from "./letters.json";
import { shot } from "./timing";

// Yashika opens and closes the page in a charcoal studio. In between, the light
// turns to warm paper and she walks the visitor from project to project.
const RADIUS = 12;
const ANGLES = [-72, -48, -24, 0, 24, 48, 72].map((a) => (a * Math.PI) / 180);
const HER = new T.Vector3(0, 0, 9), STOOL = new T.Vector3(3.4, 0, 9);
const COLOR = { night: 0x171413, paper: 0xfbf5ec, ivory: 0xf6ecdf };
// For each stop: the project on stage, and how much of the name and paper to show.
const ON_STAGE = [-1, -1, 0, 1, 2, 3, 4, 5, 6, -1];
const NAME = [1, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const POSES = ["portrait", "phone", "point", "laptop", "tablet", "proud", "camera", "hello", "stool"] as const;
const seated = (pose: string) => pose === "stool" || pose === "hello";
const POSE = [0, 8, 1, 2, 2, 3, 4, 5, 6, 7];
/** Length of the idle performance at each stop, in seconds. Every movement repeats within it. */
export const IDLE = 8;
const wave = (t: number, hz: number) => Math.sin(t * hz * 2 * Math.PI);
/** 1 between two times, with short ramps. */
const during = (t: number, a: number, b: number, ramp = 0.12) => clamp((t - a) / ramp) * clamp((b - t) / ramp);
/** The arm that moves in a pose: its area, the joint it turns on, and its turn and offset (pose pixels) over time. */
interface Limb { area: [x: number, y: number, rx: number, ry: number]; joint: [x: number, y: number]; at(t: number): [turn: number, x: number, y: number] }
const LIMBS: Partial<Record<(typeof POSES)[number], Limb>> = {
  phone: { area: [632, 423, 90, 110], joint: [650, 560], at: (t) => [0.03 * wave(t, 0.5), 0, 0] },
  point: { area: [170, 480, 200, 160], joint: [306, 580], at: (t) => [0.07 * wave(t, 0.75), 0, 0] },
  laptop: { area: [565, 530, 90, 50], joint: [500, 560], at: (t) => [0, 1.5 * wave(t, 0.5), 1.5 * wave(t, 3)] },
  tablet: { area: [480, 475, 75, 100], joint: [440, 560], at: (t) => [0, 9 * wave(t, 0.75), 5 * wave(t, 1.5)] },
  hello: { area: [700, 570, 110, 190], joint: [648, 770], at: (t) => [-0.2 * wave(t, 1.25) * Math.max(during(t, 0.3, 3.4, 0.5), during(t, 5, 7.2, 0.5)), 0, 0] },
};
/** Which picture of her typing fingers to show: she types in bursts, six changes a second. */
const KEYS = [1, 0, 2, 1, 2, 0, 1, 2, 0, 2, 1, 0];
const typing = (t: number) => ((t > 0.3 && t < 3.3) || (t > 4 && t < 7.5) ? KEYS[Math.floor(t * 6 + 0.01) % KEYS.length] : 0);
const PAPER = [0, 0, 1, 1, 1, 1, 1, 1, 1, 0];

// `astro build --mode capture` exposes single-frame rendering for studio/record.mjs.
const CAPTURE = import.meta.env.MODE === "capture";
const clamp = (n: number, a = 0, b = 1) => Math.min(b, Math.max(a, n));
const smooth = (n: number) => { n = clamp(n); return n * n * n * (n * (6 * n - 15) + 10); };
const dom = (selector: string) => document.querySelector<HTMLElement>(selector);
/** Which of a section's options is pressed. */
const chosen = (id: string) =>
  Math.max(0, [...document.querySelectorAll(`#${id} .options button`)].findIndex((b) => b.getAttribute("aria-pressed") === "true"));

interface Pose { p: T.Vector3; r: T.Euler; s: number }
interface Actor { o: T.Object3D; to: Pose; from?: Pose; at: number; arc: number }

export interface World {
  /** `u` is the section index plus the distance through it. */
  scroll(u: number, narrow: boolean): void;
}

export async function createWorld(canvas: HTMLCanvasElement, base: string, reduced: MediaQueryList): Promise<World> {
  // Software rendering is too slow to scroll; the recorded flight looks better.
  const probe = document.createElement("canvas").getContext("webgl2");
  const info = probe?.getExtension("WEBGL_debug_renderer_info");
  const gpu = probe && info ? String(probe.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "";
  probe?.getExtension("WEBGL_lose_context")?.loseContext();
  if (!probe) throw Error("WebGL is unavailable");
  if (!CAPTURE && /swiftshader|llvmpipe|softpipe/i.test(gpu) && !location.search.includes("live"))
    throw Error("WebGL is running in software");
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: CAPTURE, powerPreference: "high-performance" });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.toneMapping = T.NeutralToneMapping;
  renderer.toneMappingExposure = 1.1;
  const scene = new T.Scene();
  const background = new T.Color(COLOR.night);
  scene.background = background;
  const fog = new T.Fog(COLOR.night, 13, 27);
  scene.fog = fog;
  const pmrem = new T.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.5;
  const camera = new T.PerspectiveCamera(35, 1, 0.1, 120);

  const add = (parent: T.Object3D, geometry: T.BufferGeometry, material: T.Material, x = 0, y = 0, z = 0) => {
    const mesh = new T.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };
  const group = (parent: T.Object3D, x = 0, y = 0, z = 0) => {
    const g = new T.Group();
    g.position.set(x, y, z);
    parent.add(g);
    return g;
  };
  const picture = async (url: string) => {
    const image = new Image();
    image.src = url;
    await image.decode();
    return image;
  };
  const texture = (source: HTMLImageElement | HTMLCanvasElement, premultiply = false) => {
    const map = new T.Texture(source);
    map.colorSpace = T.SRGBColorSpace;
    map.premultiplyAlpha = premultiply;
    map.anisotropy = 8;
    map.needsUpdate = true;
    return map;
  };

  const glare = () => {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const g = c.getContext("2d")!, light = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    light.addColorStop(0, "#fff");
    light.addColorStop(0.2, "rgba(255,255,255,.9)");
    light.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = light;
    g.fillRect(0, 0, 128, 128);
    return texture(c);
  };

  // Actors ease from wherever they are to their target pose.
  const actors: Actor[] = [];
  const act = (o: T.Object3D): Actor => {
    const a: Actor = { o, at: 1, arc: 0, to: { p: o.position.clone(), r: o.rotation.clone(), s: o.scale.x } };
    actors.push(a);
    return a;
  };
  const move = (a: Actor, p: [number, number, number], r: [number, number, number] = [0, 0, 0], s = 1, arc = 0, instant = false) => {
    const to = { p: new T.Vector3(...p), r: new T.Euler(...r), s };
    if (to.p.equals(a.to.p) && to.r.equals(a.to.r) && to.s === a.to.s) return;
    a.from = { p: a.o.position.clone(), r: a.o.rotation.clone(), s: a.o.scale.x };
    a.to = to;
    a.arc = arc;
    a.at = instant || reduced.matches ? 1 : 0;
    if (a.at === 1) settle(a);
  };
  const settle = (a: Actor) => {
    const k = smooth(a.at), f = a.from ?? a.to;
    a.o.position.lerpVectors(f.p, a.to.p, k);
    a.o.position.y += Math.sin(Math.PI * k) * a.arc;
    a.o.rotation.set(T.MathUtils.lerp(f.r.x, a.to.r.x, k), T.MathUtils.lerp(f.r.y, a.to.r.y, k), T.MathUtils.lerp(f.r.z, a.to.r.z, k));
    a.o.scale.setScalar(T.MathUtils.lerp(f.s, a.to.s, k));
  };

  /* Studio */
  const shade = new T.ShadowMaterial({ opacity: 0.2, color: 0x4a2c1c });
  const floor = add(scene, new T.CircleGeometry(60, 48), shade);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  const key = new T.DirectionalLight(0xfff3e4, 2.4);
  key.castShadow = true;
  key.shadow.mapSize.setScalar(2048);
  Object.assign(key.shadow.camera, { left: -4.5, right: 4.5, top: 5, bottom: -4, near: 1, far: 26 });
  key.shadow.bias = -0.0005;
  key.shadow.radius = 9;
  scene.add(key, key.target);
  // Soft light on the backdrop and floor separates her from the charcoal.
  const haze = document.createElement("canvas");
  haze.width = haze.height = 512;
  const hazeContext = haze.getContext("2d")!;
  const falloff = hazeContext.createRadialGradient(256, 256, 0, 256, 256, 256);
  for (let n = 0; n <= 16; n++) falloff.addColorStop(n / 16, `rgba(150,92,62,${0.6 * (1 - n / 16) ** 2})`);
  hazeContext.fillStyle = falloff;
  hazeContext.fillRect(0, 0, 512, 512);
  const glow = new T.Sprite(new T.SpriteMaterial({ map: texture(haze), transparent: true, depthWrite: false, fog: false, toneMapped: false }));
  glow.renderOrder = -3;
  const pool = add(scene, new T.PlaneGeometry(9, 7), new T.MeshBasicMaterial({ map: texture(haze), transparent: true, depthWrite: false, fog: false, toneMapped: false }), HER.x, 0.004, HER.z);
  pool.rotation.x = -Math.PI / 2;
  pool.renderOrder = -2;
  scene.add(glow);

  /* Yashika: the approved portrait on a surface with real relief */
  const time = { value: 0 }, look = { value: new T.Vector2() }, blink = { value: 0 }, press = { value: 0 }, rest = { value: 0 };
  const limb = { value: new T.Vector3() };
  const TALL = 3.5, cols = 94, rows = 168;
  const her = group(scene, HER.x, 0, HER.z);
  const portraits = await Promise.all(POSES.map((pose) => picture(base + (pose === "portrait" ? "portrait.webp" : `poses/${pose}.webp`))));
  const keys = { value: texture(await picture(base + "poses/laptop-keys.webp"), true) };
  /** One pose. Every pose shares the portrait's framing, with a margin around it. */
  const sculpt = (image: HTMLImageElement, index: number) => {
    const height = TALL * (index ? 1672 / 1533 : 1), width = (height * image.naturalWidth) / image.naturalHeight;
    const mask = document.createElement("canvas");
    mask.width = cols + 1;
    mask.height = rows + 1;
    const ctx = mask.getContext("2d", { willReadFrequently: true })!;
    ctx.drawImage(image, 0, 0, cols + 1, rows + 1);
    const pixels = ctx.getImageData(0, 0, cols + 1, rows + 1).data;
    let depth = Float32Array.from({ length: (cols + 1) * (rows + 1) }, (_, i) => pixels[i * 4 + 3] / 255);
    for (let pass = 0; pass < 26; pass++) {
      const next = new Float32Array(depth.length);
      for (let y = 0; y <= rows; y++) for (let x = 0; x <= cols; x++) {
        const at = (i: number, j: number) => (i < 0 || j < 0 || i > cols || j > rows ? 0 : depth[j * (cols + 1) + i]);
        next[y * (cols + 1) + x] = (at(x, y) * 2 + at(x - 1, y) + at(x + 1, y) + at(x, y - 1) + at(x, y + 1)) / 6;
      }
      depth = next;
    }
    const relief = new T.PlaneGeometry(width, height, cols, rows), position = relief.attributes.position;
    for (let i = 0; i < position.count; i++) {
      const px = (position.getX(i) / TALL) * 1671 + 470, py = (0.5 - position.getY(i) / TALL) * 1671 - (seated(POSES[index]) ? 190 : 0);
      const face = Math.exp(-(((px - 497) / 95) ** 2 + ((py - 200) / 105) ** 2));
      const nose = Math.exp(-(((px - 508) / 22) ** 2 + ((py - 215) / 24) ** 2));
      position.setZ(i, Math.max(0, depth[i] - 0.35) * (seated(POSES[index]) ? 0.06 : POSES[index] === "laptop" ? 0.15 : 0.55) + face * 0.17 + nose * 0.035);
    }
    const map = texture(image, true);
    const eyes = { value: map as T.Texture };
    const types = POSES[index] === "laptop";
    // Pose images have a wider margin than the portrait the shader is measured in.
    const zoom = index ? 1671 / 1533 : 1;
    // Seated, her head is lower than when she stands.
    const drop = seated(POSES[index]) ? 190 : 0;
    const arm = LIMBS[POSES[index]];
    const spot = (x: number, y: number) => `vec2(${((x - 470.5) * zoom + 470).toFixed(1)}, ${((y - 836) * zoom + 835.5).toFixed(1)})`;
    const paint = (extra: T.MeshBasicMaterialParameters) => {
      const material = new T.MeshBasicMaterial({ map, transparent: true, premultipliedAlpha: true, alphaTest: 0.02, toneMapped: false, fog: false, depthWrite: false, ...extra });
      material.onBeforeCompile = (shader) => {
        shader.uniforms.time = time;
        Object.assign(shader.uniforms, { look, rest, limb, blink, eyes, press, keys });
        shader.fragmentShader = "uniform sampler2D eyes, keys; uniform float blink, press;\n" + shader.fragmentShader.replace("#include <map_fragment>", `
          vec4 her = texture2D(map, vMapUv);
          // Closed eyes come from a crop of the face.
          vec2 e = (vec2(vMapUv.x * 941., (1. - vMapUv.y) * 1672.) - vec2(330., ${POSES[index] === "stool" ? 275 : POSES[index] === "hello" ? 303 : index ? 130 : 75}.)) / vec2(330., 260.);
          vec2 m = (e - vec2(.5, .5)) / vec2(.40, .36);
          her = mix(her, texture2D(eyes, vec2(e.x, 1. - e.y)), blink * (1. - smoothstep(.7, 1., length(m))));
          ${types ? `
          // Two other finger positions, side by side in one picture.
          vec2 h = (vec2(vMapUv.x * 941., (1. - vMapUv.y) * 1672.) - vec2(496., 464.)) / vec2(132., 106.);
          vec2 inside = smoothstep(vec2(0.), vec2(.05), h) * smoothstep(vec2(0.), vec2(.05), 1. - h);
          her = mix(her, texture2D(keys, vec2((h.x + press - 1.) / 2., 1. - h.y)), step(.5, press) * inside.x * inside.y);` : ""}
          diffuseColor *= her;`);
        shader.vertexShader = "uniform float time, rest; uniform vec2 look; uniform vec3 limb;\n" + shader.vertexShader.replace("#include <begin_vertex>", `
          vec3 transformed = position;
          float unit = ${(TALL / 1671).toFixed(7)};
          float px = position.x / unit + 470., py = 835.5 - position.y / unit - ${drop}.;
          ${arm ? `
          float reach = 1. - smoothstep(.5, 1.05, length((vec2(px, py + ${drop}.) - ${spot(arm.area[0], arm.area[1])}) / vec2(${(arm.area[2] * zoom).toFixed(1)}, ${(arm.area[3] * zoom).toFixed(1)})));
          vec2 joint = (${spot(...arm.joint)} - vec2(470., 835.5)) * vec2(unit, -unit);
          float t = limb.x * reach;
          transformed.xy = joint + mat2(cos(t), sin(t), -sin(t), cos(t)) * (transformed.xy - joint) + limb.yz * unit * reach;` : ""}
          float head = 1. - smoothstep(215., 390., py);
          vec2 f = (vec2(px, py) - vec2(497., 205.)) / vec2(125., 135.);
          transformed.xy += exp(-dot(f, f) * 1.6) * vec2(.04, .026) * look;
          float a = head * (-.045 * look.x + .024 * rest * sin(time * .7854));
          vec2 neck = vec2(58., ${510.5 - drop}) * unit;
          vec2 d = transformed.xy - neck;
          transformed.xy = neck + mat2(cos(a), sin(a), -sin(a), cos(a)) * d;
          float high = 1. - smoothstep(250., ${seated(POSES[index]) ? 780 : 1500}., py); // furniture stays still
          float lock = smoothstep(105., 200., abs(px - 505.)) * smoothstep(230., 430., py) * (1. - smoothstep(520., 700., py));
          transformed.x += rest * (high * .022 * sin(time * .7854) + lock * .02 * sin(time * 1.5708));
          // Breathing lifts the shoulders and fills the chest.
          float breath = rest * sin(time * 1.5708);
          float chest = exp(-pow((py - 470.) / 130., 2.));
          transformed.y += high * .011 * breath;
          transformed.x += (position.x - .06) * chest * .014 * breath;`);
      };
      return material;
    };
    // Standing poses are sized to match her walk, with their soles on the floor.
    let foot = rows;
    while (foot && !pixels.slice(foot * (cols + 1) * 4, (foot + 1) * (cols + 1) * 4).some((v, i) => i % 4 === 3 && v > 128)) foot--;
    const standing = index > 0 && !seated(POSES[index]);
    const fit = standing ? 1.07 : 1, unit = TALL / 1533;
    const rise = standing ? (836 - 1582) * unit - fit * (0.5 - (foot + 0.5) / rows) * height : 0;
    const figure = new T.Mesh(relief, paint({}));
    figure.scale.setScalar(fit);
    figure.position.y = TALL / 2 - 0.045 + rise;
    /** Where a point of the picture is, relative to her feet. */
    const spotAt = (x: number, y: number) => new T.Vector3((x - 470.5) * unit * fit, (836 - y) * unit * fit + figure.position.y, 0.35);
    figure.renderOrder = 2;
    figure.customDepthMaterial = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, map, alphaTest: 0.5 });
    // A faint reflection grounds her on the dark floor.
    const mirror = new T.Mesh(relief, paint({ depthTest: false, side: T.BackSide }));
    mirror.scale.set(fit, -fit, fit);
    mirror.position.y = -figure.position.y;
    mirror.renderOrder = -1;
    her.add(figure, mirror);
    return { figure, mirror, eyes, spotAt };
  };
  const poses = portraits.map(sculpt);
  // Between projects she walks: six frames in a row, each centred on her head.
  const steps = texture(await picture(base + "poses/walk.webp"), true);
  steps.repeat.set(1 / 6, 1);
  const stride = new T.Mesh(
    new T.PlaneGeometry((TALL * 1.045 * 440) / 724, TALL * 1.045),
    new T.MeshBasicMaterial({ map: steps, transparent: true, premultipliedAlpha: true, alphaTest: 0.02, toneMapped: false, fog: false, depthWrite: false, side: T.DoubleSide }),
  );
  stride.customDepthMaterial = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, map: steps, alphaTest: 0.5, side: T.DoubleSide });
  her.add(stride);
  const flash = new T.Sprite(new T.SpriteMaterial({ map: glare(), transparent: true, depthWrite: false, depthTest: false, fog: false, toneMapped: false }));
  flash.renderOrder = 6;
  her.add(flash);
  const lens = poses[POSES.indexOf("camera")].spotAt(526, 447);
  // Blinks arrive after the page is usable. Her face never fades to another expression.
  let performs = false;
  const extras = Promise.all(POSES.map((pose, n) =>
    picture(base + `poses/${pose}-blink.webp`).then((image) => { poses[n].eyes.value = texture(image, true); }))).then(() => { performs = true; });
  if (CAPTURE) await extras;
  else extras.catch((error) => console.warn("Yashika's blinks are unavailable.", error));

  const lettering = new TextGeometry("YASHIKA", { font: new Font(letters as unknown as FontData), size: 1, depth: 0.06, curveSegments: 12, bevelEnabled: false });
  lettering.computeBoundingBox();
  const box = lettering.boundingBox!;
  lettering.translate(-(box.min.x + box.max.x) / 2, 0, 0);
  lettering.scale(1 / (box.max.x - box.min.x), 1 / (box.max.x - box.min.x), 1);
  const title = new T.Mesh(lettering, new T.MeshBasicMaterial({ color: COLOR.ivory, transparent: true, fog: false, toneMapped: false }));
  scene.add(title);

  /* Projects */
  const names = ["icons", "rewind", "rewind-2", "rewind-3", "valentine", "valentine-2", "order", "sip", "together", "planner", "grooming", "certified", "figma", "framer", "google", "hanoi", "bangkok", "bali", "almaty"] as const;
  type Name = (typeof names)[number];
  const loaded = await Promise.all(names.map((n) => picture(`${base}work/${n}.webp`)));
  const pictures = Object.fromEntries(names.map((n, i) => [n, loaded[i]])) as Record<Name, HTMLImageElement>;
  const stages = ANGLES.map((angle) => {
    const g = group(scene, Math.sin(angle) * RADIUS, 0, -Math.cos(angle) * RADIUS);
    g.rotation.y = -angle;
    return g;
  });
  const hits: [T.Object3D, string][] = [];
  const paperEdge = new T.MeshStandardMaterial({ color: COLOR.ivory, roughness: 0.7 });
  const darkEdge = new T.MeshStandardMaterial({ color: 0x26201e, roughness: 0.45 });
  /** A thick board with artwork on its face. */
  const board = (stage: number, name: Name, height: number, edge = paperEdge, button?: string) => {
    const source = pictures[name], w = (height * source.naturalWidth) / source.naturalHeight, r = 0.07;
    const g = group(stages[stage]);
    const outline = new T.Shape();
    outline.moveTo(-w / 2 + r, -height / 2);
    outline.lineTo(w / 2 - r, -height / 2).absarc(w / 2 - r, -height / 2 + r, r, -Math.PI / 2, 0, false);
    outline.lineTo(w / 2, height / 2 - r).absarc(w / 2 - r, height / 2 - r, r, 0, Math.PI / 2, false);
    outline.lineTo(-w / 2 + r, height / 2).absarc(-w / 2 + r, height / 2 - r, r, Math.PI / 2, Math.PI, false);
    outline.lineTo(-w / 2, -height / 2 + r).absarc(-w / 2 + r, -height / 2 + r, r, Math.PI, Math.PI * 1.5, false);
    const body = add(g, new T.ExtrudeGeometry(outline, { depth: 0.09, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 3, curveSegments: 10 }), edge, 0, 0, -0.1);
    body.castShadow = true;
    const face = new T.ShapeGeometry(outline, 10), uv = face.attributes.uv, at = face.attributes.position;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, at.getX(i) / w + 0.5, at.getY(i) / height + 0.5);
    const front = add(g, face, new T.MeshBasicMaterial({ map: texture(source), toneMapped: false, fog: false }), 0, 0, 0.004);
    if (button) hits.push([g, button]);
    return { actor: act(g), front, face };
  };
  const pick = (id: string, n: number) => `#${id} .options button:nth-child(${n + 1})`;

  // At a glance: the same icons, seen the way a hurried thumb sees them
  const icons = board(0, "icons", 2.75, paperEdge, "#icons .options button:not([aria-pressed=true])");
  const soft = document.createElement("canvas");
  soft.width = 24;
  soft.height = 30;
  soft.getContext("2d")!.drawImage(pictures.icons, 0, 0, 24, 30);
  const softer = document.createElement("canvas");
  softer.width = 392;
  softer.height = 492;
  const softContext = softer.getContext("2d")!;
  softContext.imageSmoothingQuality = "high";
  softContext.drawImage(soft, 0, 0, 392, 492);
  const blur = add(icons.actor.o, icons.face, new T.MeshBasicMaterial({ map: texture(softer), transparent: true, opacity: 0, toneMapped: false, fog: false }), 0, 0, 0.009);

  const rewind = (["rewind", "rewind-2", "rewind-3"] as const).map((n, i) => board(1, n, i ? 2.35 : 2.85, darkEdge, pick("rewind", i)));

  const valentine = (["valentine", "valentine-2"] as const).map((n, i) => board(2, n, i ? 2.75 : 2.6, paperEdge, pick("valentine", i)));

  const motion = (["order", "sip", "together"] as const).map((n, i) => board(3, n, n === "together" ? 2.4 : 2.95, n === "together" ? darkEdge : paperEdge, pick("motion", i)));

  const ai = (["planner", "grooming"] as const).map((n, i) => board(4, n, i ? 2.4 : 2.75, paperEdge, pick("ai", i)));

  const proof = (["certified", "figma", "framer", "google"] as const).map((n, i) => board(5, n, n === "google" ? 2 : 2.45, paperEdge, pick("proof", i)));

  const cities = (["hanoi", "bangkok", "bali", "almaty"] as const).map((n, i) => board(6, n, 1.9, paperEdge, pick("travel", i)));


  /* Buttons on the page decide what is in front. */
  let glance = 0;
  let taken = 0, snap = 9;
  function sync() {
    glance = chosen("icons");
    move(icons.actor, [-0.55, 1.95, 0], [0, 0.2, 0]);
    // The chosen board comes forward; the others wait behind it.
    const deck = (boards: typeof motion, front: number, spread: number, y: number) =>
      boards.forEach(({ actor }, i) => {
        const back = (i - front + boards.length) % boards.length;
        move(actor, back ? [-0.7 + back * spread, y + back * 0.12, -0.75 * back] : [-0.75, y, 0.35], [0, back ? -0.05 : 0.2, 0], back ? 0.86 : 1, back ? 0 : 0.12);
      });
    deck(motion, chosen("motion"), 0.95, 1.8);
    deck(ai, chosen("ai"), 1.35, 1.9);
    // Each photo flies out of her camera to the front of the pile; later ones are not taken yet.
    const photo = chosen("travel");
    if (photo > taken) snap = 0;
    taken = photo;
    cities.forEach(({ actor }, i) => {
      // Photos already on the pile stay exactly where they landed.
      const [x, y, tilt] = [[0, 0, 0], [0.2, 0.12, -0.035], [-0.06, -0.1, 0.03], [0.12, 0.02, -0.015]][i];
      if (i > photo) move(actor, [1.74, 1.89, 1.35], [0, 0.2, 0.5], 0.001, 0.2);
      else move(actor, [-0.8 + x, 1.75 + y, 0.12 * i], [0, 0.2, tilt], 1, 0.2);
    });
    deck(rewind, chosen("rewind"), 0.95, 1.95);
    deck(valentine, chosen("valentine"), 1.35, 1.85);
    deck(proof, chosen("proof"), 0.5, 1.8);
  }
  document.addEventListener("click", () => queueMicrotask(sync));
  sync();
  actors.forEach((a) => { a.at = 1; settle(a); });

  /* Objects can be clicked directly as a shortcut for the matching button. */
  const ray = new T.Raycaster(), pointer = new T.Vector2(), drift = new T.Vector2();
  const hit = (event: PointerEvent | MouseEvent) => {
    ray.setFromCamera(new T.Vector2((event.clientX / innerWidth) * 2 - 1, 1 - (event.clientY / innerHeight) * 2), camera);
    const found = ray.intersectObjects(hits.map(([o]) => o), true)[0];
    if (!found || found.distance > 20) return;
    for (let o: T.Object3D | null = found.object; o; o = o.parent) {
      const match = hits.find(([target]) => target === o);
      if (match) {
        const button = dom(match[1]);
        return button && getComputedStyle(button).visibility === "visible" ? button : undefined;
      }
    }
  };
  canvas.addEventListener("click", (event) => hit(event)?.click());
  addEventListener("pointermove", (event) => {
    pointer.set((event.clientX / innerWidth) * 2 - 1, (event.clientY / innerHeight) * 2 - 1);
    if (event.target === canvas) canvas.style.cursor = hit(event) ? "pointer" : "";
  }, { passive: true });

  /* Camera stops, one for each section of the page */
  interface Stop { p: T.Vector3; q: T.Quaternion }
  let narrow = false, stops: Stop[] = [];
  function plan() {
    const small = narrow ? 2.15 : 1;
    const stop = (from: T.Vector3, to: T.Vector3): Stop => ({
      p: from, q: new T.Quaternion().setFromRotationMatrix(new T.Matrix4().lookAt(from, to, new T.Vector3(0, 1, 0))),
    });
    const view = (i: number, distance: number, side: number, height: number, aim = 1.68) => {
      const out = new T.Vector3(Math.sin(ANGLES[i]), 0, -Math.cos(ANGLES[i]));
      const across = new T.Vector3(-out.z, 0, out.x);
      const target = out.clone().multiplyScalar(RADIUS).setY(aim);
      return stop(out.clone().multiplyScalar(RADIUS - distance * small).addScaledVector(across, side * small).setY(height), target);
    };
    const near = (x: number, y: number, distance: number, aim: number, phone: number, at = HER) =>
      stop(new T.Vector3(at.x + x, y, at.z + distance * (narrow ? phone : 1)), new T.Vector3(at.x, aim, at.z));
    stops = [
      near(0, 2.8, 5.7, 2.98, 1.1),
      near(-1.3, 1.85, 6.5, 1.5, 2.15, STOOL),
      view(0, 7.7, -1.5, 2.2),
      view(1, 8.1, 1.4, 1.9),
      view(2, 7.7, -1.4, 2.3),
      view(3, 8.1, 1.4, 2),
      view(4, 7.7, -1.5, 2.2),
      view(5, 8.2, 1.3, 2),
      view(6, 7.7, -1.3, 2.2),
      near(-0.9, 1.85, 6.7, 1.5, 2.15),
    ];
    // Her full name sits just above her head and always fits the window.
    const across = 2 * (camera.aspect || 1.6) * Math.tan((35 * Math.PI) / 360) * (stops[0].p.z - HER.z + 2.6);
    const width = Math.min(7.2, across * 0.86);
    title.scale.set(width, width, 1);
    title.position.set(0, narrow ? 4.15 : 3.68, HER.z - 2.6);
    fog.near = narrow ? 20 : 13;
    fog.far = narrow ? 40 : 27;
  }
  function resize() {
    renderer.setPixelRatio(Math.min(devicePixelRatio, narrow ? 1.75 : 2));
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    plan();
  }
  let idle = 0, target = 0, current = -1, shift = 0, lift = 0, last = performance.now(), running = false;
  const night = new T.Color(COLOR.night), paper = new T.Color(COLOR.paper);
  const from = new T.Vector3(), aside = new T.Vector3(), subject = new T.Vector3(), from2 = new T.Vector3(), from2b = new T.Vector3(), halfway = new T.Quaternion(), UP = new T.Vector3(0, 1, 0);
  function frame(now: number) {
    running = false;
    const still = reduced.matches;
    const dt = Math.min(0.07, (now - last) / 1000);
    last = now;
    const ease = (rate: number) => (still || CAPTURE ? 1 : 1 - Math.exp(-dt * rate));
    current = current < 0 ? target : current + (target - current) * ease(6);
    if (Math.abs(target - current) < 0.0005) current = target;

    // Hold each view while the visitor reads, then travel to the next.
    const u = still ? Math.floor(target + 0.001) : clamp(current, 0, stops.length - 1 + 0.999);
    let { i, k } = still ? { i: u, k: 0 } : shot(u);
    // Her performance starts when she arrives and stops as she sets off.
    if (!still && !CAPTURE) {
      if (k === 0) { rest.value = Math.min(1, rest.value + dt / 0.4); idle += dt; }
      else { rest.value = Math.max(0, rest.value - dt / 0.18); if (!rest.value) idle = 0; }
    } else if (still) { rest.value = 0; idle = 0; }
    const way = k;
    k = smooth(k);
    const a = stops[i], b = stops[Math.min(i + 1, stops.length - 1)];
    camera.position.lerpVectors(a.p, b.p, k);
    if (i === 1 || i === 8) camera.position.y += Math.sin(Math.PI * k) * 2;
    camera.quaternion.slerpQuaternions(a.q, b.q, k);
    if (!still) {
      drift.lerp(pointer, ease(3));
      const opening = 1 - clamp(u / 0.6), sweep = 1 + opening * 1.6;
      aside.set(drift.x * 0.38 * sweep, -drift.y * 0.2 * sweep, 0).applyQuaternion(camera.quaternion);
      camera.position.add(aside);
      camera.rotateY(drift.x * 0.035);
      camera.rotateX(drift.y * 0.018);
    }
    // Keep the subject beside the copy on wide screens and above it on phones.
    const wantShift = u < 0.6 ? 0 : 0.19;
    const wantLift = u < 0.6 ? 0 : 0.26;
    lift += (wantLift - lift) * ease(4);
    shift += (wantShift - shift) * (current === target && shift === 0 ? 1 : ease(4));
    if (narrow) camera.setViewOffset(innerWidth, innerHeight, 0, innerHeight * lift, innerWidth, innerHeight);
    else camera.setViewOffset(innerWidth, innerHeight, -innerWidth * shift, 0, innerWidth, innerHeight);
    camera.updateProjectionMatrix();

    // Bring the current subject on stage and light it.
    const next = Math.min(i + 1, stops.length - 1);
    const mix = (list: number[]) => T.MathUtils.lerp(list[i] ?? list[next], list[next], k);
    title.material.opacity = clamp(mix(NAME) * 2 - 1);
    title.visible = title.material.opacity > 0;
    stages.forEach((stage, n) => {
      const present = mix(ON_STAGE.map((s) => (s === n ? 1 : 0)));
      stage.visible = present > 0.02;
      stage.position.y = -4 * (1 - smooth(present * 1.25));
    });
    // She is one figure throughout: beside the project, or centre stage without one.
    const stageAt = (index: number) => ON_STAGE[Math.min(index, stops.length - 1)];
    const size = (index: number) => (stageAt(index) < 0 ? 1 : 0.8);
    const stand = (index: number, out: T.Vector3) => {
      const n = stageAt(index);
      if (n < 0) return out.copy(index === 1 ? STOOL : HER);
      // Seen from the left she is further away, so she steps forward there to look equally tall.
      return out.set(n % 2 ? 1.62 : 1.56, 0, n % 2 ? 1 : 1.4).applyAxisAngle(UP, -ANGLES[n]).add(from2.set(Math.sin(ANGLES[n]) * RADIUS, 0, -Math.cos(ANGLES[n]) * RADIUS));
    };
    const place = (index: number, out: T.Vector3) => {
      const s = ON_STAGE[Math.min(index, stops.length - 1)];
      return s < 0 ? out.copy(index === 1 ? STOOL : HER) : out.set(Math.sin(ANGLES[s]) * RADIUS, 0, -Math.cos(ANGLES[s]) * RADIUS);
    };
    place(i, subject).lerp(place(next, from), k);
    stand(i, her.position).lerp(stand(next, from), k);
    her.scale.setScalar(T.MathUtils.lerp(size(i), size(next), k));
    from.copy(subject).sub(camera.position).setY(0).normalize();
    aside.set(-from.z, 0, from.x);
    key.target.position.copy(subject).setY(1.2);
    key.position.copy(subject).addScaledVector(from, -5).addScaledVector(aside, -4.5).setY(9);
    const day = smooth(mix(PAPER));
    background.lerpColors(night, paper, day);
    fog.color.copy(background);
    shade.opacity = 0.42 - day * 0.24;
    glow.position.copy(her.position).setY(2.4).setZ(HER.z - 5);
    // On the first screen the light follows the pointer and the name slides against it.
    const near0 = still ? 0 : 1 - clamp(u / 0.6);
    glow.position.x += drift.x * 5.5 * near0;
    glow.position.y -= drift.y * 2.4 * near0;
    title.position.x = -drift.x * 0.75 * near0;
    pool.position.copy(her.position).setY(0.004);
    glow.scale.set(17, 11, 1);
    glow.material.opacity = 1 - day;
    pool.material.opacity = 0.75 * (1 - day);
    pool.visible = glow.visible = day < 0.99;
    blur.material.opacity += (glance - blur.material.opacity) * (still ? 1 : 1 - Math.exp(-dt * 6));

    for (const actor of actors) if (actor.at < 1) { actor.at = Math.min(1, actor.at + dt / 0.85); settle(actor); }
    const facing = Math.atan2(camera.position.x - her.position.x, camera.position.z - her.position.z);
    const working = mix(PAPER);
    const yaw = T.MathUtils.lerp(clamp(facing * 0.55, -0.5, 0.5), facing, working);
    const was = POSE[Math.min(i, stops.length - 1)], will = POSE[next];
    const t = idle % IDLE;
    time.value = t;
    const hold = performs ? rest.value : 0;
    blink.value = hold * Number([1.5, 4.6, 6.9].some((at) => t >= at && t < at + 0.16));
    const [turn, x, y] = LIMBS[POSES[was]]?.at(t) ?? [0, 0, 0];
    press.value = Math.round(rest.value) * typing(t);
    limb.value.set(turn, x, -y).multiplyScalar(rest.value);
    snap += dt;
    const photographing = POSES[was] === "camera" && k === 0;
    flash.material.opacity = photographing && !still ? during(snap, 0.02, 0.26, 0.08) : 0;
    flash.position.copy(lens).applyAxisAngle(UP, yaw);
    flash.visible = flash.material.opacity > 0;
    flash.scale.setScalar(1.1 + flash.material.opacity * 0.5);
    // She walks when the next stop is somewhere else, facing the way she goes.
    // Pictures of her are cut, never blended, so two faces cannot overlap.
    const walking = !still && way > 0.02 && way < 0.98 && i !== next;
    const back = !CAPTURE && target < current;
    const ahead = aside.set(1, 0, 0).applyQuaternion(halfway.slerpQuaternions(a.q, b.q, 0.5)).dot(stand(next, from).sub(stand(i, from2b))) > 0;
    const cycles = i === 0 ? 1.5 : i === 1 || i === 8 ? 4 : 2;
    steps.offset.x = (((Math.floor(k * cycles * 6) * (back ? -1 : 1)) % 6 + 6) % 6) / 6;
    stride.visible = stride.castShadow = walking;
    stride.scale.x = ahead === back ? -1 : 1;
    stride.position.y = (TALL * 1.045) / 2 - 0.09 + 0.03 * Math.abs(Math.sin(k * cycles * 2 * Math.PI));
    stride.rotation.y = yaw;
    stride.renderOrder = 4;
    const near = k < 0.5 ? was : will;
    poses.forEach(({ figure, mirror }, n) => {
      const shown = Number(n === near && !walking);
      figure.visible = shown > 0;
      figure.castShadow = shown > 0;
      figure.material.opacity = shown;
      figure.rotation.y = mirror.rotation.y = yaw;
      mirror.material.opacity = 0.09 * (1 - working) * shown;
      mirror.visible = mirror.material.opacity > 0.002;
    });
    look.value.lerp(aside.set(drift.x, -drift.y, 0) as unknown as T.Vector2, ease(4));
    if (CAPTURE) renderLayer();
    else renderer.render(scene, camera);
    canvas.dataset.ready = "";
    canvas.dataset.stop = String(Math.round(u * 100) / 100);
    if (!still || actors.some((x) => x.at < 1)) schedule();
  }
  /** The recorder keeps her, her name and the scene behind them apart, so each can move alone. */
  let layer: "all" | "back" | "her" | "title" = "all";
  function renderLayer() {
    const only = layer === "her" ? her : layer === "title" ? title : undefined;
    const seen = scene.children.map((o) => o.visible);
    if (only) { scene.background = null; scene.children.forEach((o) => { o.visible &&= o === only; }); }
    if (layer === "back") title.visible = false;
    poses.forEach(({ figure, mirror }) => {
      figure.material.colorWrite = layer !== "back";
      if (layer === "her") mirror.visible = false;
    });
    renderer.render(scene, camera);
    scene.background = background;
    scene.children.forEach((o, i) => { o.visible = seen[i]; });
  }
  function schedule() {
    if (!CAPTURE && !running && !document.hidden) { running = true; requestAnimationFrame(frame); }
  }
  document.addEventListener("visibilitychange", () => { last = performance.now(); schedule(); });
  document.addEventListener("click", () => setTimeout(schedule));
  addEventListener("resize", () => { resize(); schedule(); });
  reduced.addEventListener("change", schedule);
  plan();
  resize();
  if (import.meta.env.DEV) Object.assign(window, { studioShot: () => { frame(performance.now()); return canvas.toDataURL("image/jpeg", 0.85); } });
  if (CAPTURE)
    Object.assign(window, {
      // Where she stands in the picture, for recording her idle loops.
      bounds: () => {
        const x: number[] = [], y: number[] = [];
        for (const px of [-1.35, 1.35]) for (const py of [-0.12, 3.75]) {
          const p = new T.Vector3(px, py, 0).applyAxisAngle(UP, poses[0].figure.rotation.y).multiplyScalar(her.scale.x).add(her.position).project(camera);
          x.push(((p.x + 1) / 2) * canvas.width);
          y.push(((1 - p.y) / 2) * canvas.height);
        }
        const even = (n: number, max: number) => 2 * Math.round(clamp(n, 0, max) / 2);
        const left = even(Math.min(...x), canvas.width), top = even(Math.min(...y), canvas.height);
        return [left, top, even(Math.max(...x), canvas.width) - left, even(Math.max(...y), canvas.height) - top];
      },
      lens: () => {
        const p = lens.clone().applyAxisAngle(UP, poses[0].figure.rotation.y).multiplyScalar(her.scale.x).add(her.position).project(camera);
        return [((p.x + 1) / 2) * canvas.width, ((1 - p.y) / 2) * canvas.height];
      },
      capture: async (seconds: number, dt: number, box?: [number, number, number, number], show: typeof layer = "all") => {
        layer = show;
        renderer.setScissorTest(!!box);
        if (box) renderer.setScissor(box[0], canvas.height - box[1] - box[3], box[2], box[3]);
        idle = seconds;
        rest.value = 1;
        last = 0;
        frame(dt * 1000);
        let source = canvas;
        if (box) {
          source = document.createElement("canvas");
          [source.width, source.height] = [box[2], box[3]];
          source.getContext("2d")!.drawImage(canvas, ...box, 0, 0, box[2], box[3]);
        }
        const blob = await new Promise<Blob>((done) => source.toBlob((b) => done(b!), "image/webp", box ? 0.95 : 0.86));
        const bytes = new Uint8Array(await blob.arrayBuffer());
        let text = "";
        for (const byte of bytes) text += String.fromCharCode(byte);
        return btoa(text);
      },
    });
  return {
    scroll(u, isNarrow) {
      target = u;
      if (narrow !== isNarrow) { narrow = isNarrow; plan(); resize(); }
      schedule();
    },
  };
}
