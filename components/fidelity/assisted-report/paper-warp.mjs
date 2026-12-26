/**
 * In-house approximation (VF-06) of the "Soft Warp" background the source draws
 * behind its paper half with Paper Shaders (`@paper-design/shaders@latest`,
 * loaded from esm.sh, warpFragmentShader). Not Paper's code: an original
 * iterated-cosine swirl with the source's parameters as inputs (three colours
 * #f6f5f0 / #e7e5da / #d8dfd4, proportion 0.45, softness 1, checks shape at
 * scale 0.5, distortion 0.2, swirl 0.6 with 8 iterations, speed 0.15) on a
 * sticky viewport-sized canvas at 0.8 opacity. Skipped under reduced motion
 * (as upstream) and when WebGL2 is unavailable (plain paper, as upstream when
 * the module fails to load).
 */
const VERT = `#version 300 es
precision highp float;
in vec2 a_pos;
void main() { gl_Position = vec4(a_pos, 0.0, 1.0); }`;

const FRAG = `#version 300 es
precision highp float;
out vec4 fragColor;
uniform vec2 u_res;
uniform float u_time;
uniform vec3 u_c0;
uniform vec3 u_c1;
uniform vec3 u_c2;
uniform float u_proportion;
uniform float u_softness;
uniform float u_shapeScale;
uniform float u_distortion;
uniform float u_swirl;
void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * u_res) / min(u_res.x, u_res.y);
  float t = u_time;
  for (int i = 1; i <= 8; i++) {
    float fi = float(i);
    uv.x += u_swirl / fi * cos(t + fi * 1.5 * uv.y);
    uv.y += u_swirl / fi * cos(t + fi * 1.0 * uv.x);
  }
  uv += u_distortion * vec2(sin(uv.y * 3.0 + t), cos(uv.x * 3.0 - t));
  vec2 c = uv / u_shapeScale;
  float shape = 0.5 + 0.5 * sin(c.x * 3.14159) * sin(c.y * 3.14159);
  float s = max(u_softness, 0.001) * 0.5;
  vec3 col = mix(u_c0, u_c1, smoothstep(u_proportion - s, u_proportion + s, shape));
  col = mix(col, u_c2, smoothstep(0.5, 0.5 + s, shape) * 0.9);
  fragColor = vec4(col, 1.0);
}`;

const rgb = (hex) => { const n = parseInt(hex.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };

export const PAPER_WARP_PARAMS = {
  colors: ['#f6f5f0', '#e7e5da', '#d8dfd4'], proportion: 0.45, softness: 1, shapeScale: 0.5,
  distortion: 0.2, swirl: 0.6, swirlIterations: 8, speed: 0.15,
};

export class PaperWarp {
  constructor(host, params = PAPER_WARP_PARAMS) {
    this.p = params;
    this.canvas = document.createElement('canvas');
    this.canvas.setAttribute('aria-hidden', 'true');
    host.appendChild(this.canvas);
    this.gl = this.canvas.getContext('webgl2', { antialias: false, alpha: false });
    this.raf = 0;
    if (!this.gl) { this.canvas.remove(); return; }
    const gl = this.gl;
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null; };
    const vs = sh(gl.VERTEX_SHADER, VERT), fs = sh(gl.FRAGMENT_SHADER, FRAG);
    const prog = gl.createProgram();
    if (!vs || !fs) { this.gl = null; this.canvas.remove(); return; }
    gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { this.gl = null; this.canvas.remove(); return; }
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'a_pos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const U = (k) => gl.getUniformLocation(prog, k);
    this.u = { res: U('u_res'), time: U('u_time') };
    params.colors.forEach((c, i) => gl.uniform3fv(U(`u_c${i}`), rgb(c)));
    gl.uniform1f(U('u_proportion'), params.proportion);
    gl.uniform1f(U('u_softness'), params.softness);
    gl.uniform1f(U('u_shapeScale'), params.shapeScale);
    gl.uniform1f(U('u_distortion'), params.distortion);
    gl.uniform1f(U('u_swirl'), params.swirl);
    this._resize = () => this.resize();
    addEventListener('resize', this._resize, { passive: true });
    this.resize();
  }
  resize() {
    if (!this.gl) return;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const r = this.canvas.getBoundingClientRect();
    const w = Math.max(1, Math.floor(r.width * dpr)), h = Math.max(1, Math.floor(r.height * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
    this.gl.viewport(0, 0, w, h);
    this.gl.uniform2f(this.u.res, w, h);
  }
  draw(t) {
    if (!this.gl) return;
    this.gl.uniform1f(this.u.time, t);
    this.gl.drawArrays(this.gl.TRIANGLES, 0, 3);
  }
  start() {
    if (!this.gl) return this;
    let t0 = 0;
    const loop = (ms) => { if (!t0) t0 = ms; this.draw(((ms - t0) / 1000) * this.p.speed); this.raf = requestAnimationFrame(loop); };
    this.raf = requestAnimationFrame(loop);
    return this;
  }
  stop() { cancelAnimationFrame(this.raf); return this; }
  /** Also gives the WebGL context back: a page may hold about 16, and the browser takes the oldest one away for the next. */
  destroy() { this.stop(); if (this._resize) removeEventListener('resize', this._resize); this.gl?.getExtension('WEBGL_lose_context')?.loseContext(); this.canvas.remove(); }
}
