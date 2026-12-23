// Animates the approved portrait as a deformed mesh. The last frame is the
// untouched portrait, and the framing follows the poster in src/story.ts.
const W = 1920, H = 1080, COLS = 94, ROWS = 167;
const vertex = `#version 300 es
in vec2 p; out vec2 uv;
uniform float t, size, top;
float ease(float a, float b) { return smoothstep(a, b, t); }
void main() {
  uv = p;
  vec2 q = p * vec2(940., 1671.);
  float settle = 1. - ease(8.2, 9.8);
  float meet = ease(1.2, 2.7);
  float glance = ease(3.4, 4.7) - ease(7., 8.6);
  float turn = (1. - meet) + .75 * glance;
  // Shift facial features further than the head outline to suggest depth.
  vec2 f = (q - vec2(497., 205.)) / vec2(125., 135.);
  float face = exp(-dot(f, f) * 1.6);
  q += face * vec2(-15., 5.) * turn;
  // Rotate the head around the neck; long hair follows a little later.
  float head = 1. - smoothstep(215., 390., p.y * 1671.);
  float a = head * (-.075 * (1. - meet) - .045 * glance);
  vec2 n = vec2(528., 325.), d = q - n;
  q = n + mat2(cos(a), sin(a), -sin(a), cos(a)) * d;
  float side = smoothstep(105., 270., abs(p.x * 940. - 505.));
  float lock = side * smoothstep(230., 430., p.y * 1671.) * (1. - smoothstep(520., 700., p.y * 1671.));
  q.x += lock * settle * (9. * sin(t * 1.5 - 1.) + 8. * turn);
  // Breathing and a slow shift of weight, with both shoes planted.
  float high = 1. - smoothstep(250., 1500., p.y * 1671.);
  q.y -= settle * high * 3. * sin(t * 1.9);
  q.x += settle * high * 9. * sin(t * .8 + .4);
  float k = size / 1671.;
  vec2 s = vec2(960. + (q.x - 470.) * k, top + q.y * k);
  gl_Position = vec4(s.x / 960. - 1., 1. - s.y / 540., 0., 1.);
}`;
const fragment = `#version 300 es
precision highp float;
in vec2 uv; out vec4 color; uniform sampler2D image;
void main() { color = texture(image, uv); }`;
export async function studio() {
  const canvas = new OffscreenCanvas(W, H);
  const gl = canvas.getContext("webgl2", { antialias: true, preserveDrawingBuffer: true });
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  gl.useProgram(program);
  const points = [];
  for (let y = 0; y < ROWS; y++)
    for (let x = 0; x < COLS; x++)
      for (const [i, j] of [[0, 0], [1, 0], [0, 1], [0, 1], [1, 0], [1, 1]])
        points.push((x + i) / COLS, (y + j) / ROWS);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(points), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(gl.getAttribLocation(program, "p"));
  gl.vertexAttribPointer(gl.getAttribLocation(program, "p"), 2, gl.FLOAT, false, 0, 0);
  // Premultiplied filtering keeps hidden colour out of the hair edges.
  const image = new Image();
  image.src = "/portrait.webp";
  await image.decode();
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const set = (name, value) => gl.uniform1f(gl.getUniformLocation(program, name), value);
  const clamp = (n) => Math.min(1, Math.max(0, n));
  return async (t) => {
    const progress = t / 10;
    const zoom = Math.sqrt(clamp((progress - 0.09) / 0.85));
    const turn = clamp((progress - 0.12) / 0.095);
    set("t", t);
    set("size", 2592 - 1572 * zoom);
    set("top", 132 - 108 * turn);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, points.length / 2);
    const bytes = new Uint8Array(await (await canvas.convertToBlob({ type: "image/png" })).arrayBuffer());
    let text = "";
    for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768));
    return btoa(text);
  };
}
