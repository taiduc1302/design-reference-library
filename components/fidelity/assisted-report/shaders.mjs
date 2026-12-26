/*
 * shaders.mjs - ported verbatim from assets/shaders.js of gusbavia/assisted-report
 * @ 93d90e32f713d51234150fd0a1725f9531967625 (MIT, Copyright (c) 2026 Gus Bavia;
 * see LICENSE-assisted-report.txt). Changes for VF-06: the IIFE wrapper
 * `(function (global) { ... global.ShaderLab = ShaderLab; })(window)` became an
 * ES module export, and destroy() is added after the class (removes the resize
 * listener, stops the loop and gives the WebGL context back). The class body, shaders and uniforms are unchanged.
 * The source already guards: no WebGL2 -> CSS radial-gradient fallback;
 * prefers-reduced-motion -> one static frame, no animation loop.
 */
/* Upstream header:

 * shaders.js — ShaderLab: 5 animated WebGL2 background styles, one class.
 * Same uniform contract as gradient.js (base/mid/accent/speed/scale/
 * intensity/grain/focus) plus `variant`:
 *
 *   'ember'  — domain-warped fbm clouds
 *   'aurora' — flowing diagonal curtains, aurora borealis feel
 *   'silk'   — interference waves, liquid silk lines
 *   'halo'   — breathing rings radiating from the focus point
 *   'ink'    — marbled ink veins, liquid marble streaks
 *
 * Falls back to a CSS radial gradient without WebGL2; paints a single
 * static frame under prefers-reduced-motion.
 */
  const VERT = `#version 300 es
  precision highp float;
  in vec2 a_pos;
  void main() { gl_Position = vec4(a_pos, 0.0, 1.0); }`;

  const HEAD = `#version 300 es
  precision highp float;
  out vec4 fragColor;
  uniform vec2  u_res;
  uniform float u_time;
  uniform vec3  u_base;
  uniform vec3  u_mid;
  uniform vec3  u_accent;
  uniform float u_scale;
  uniform float u_intensity;
  uniform float u_grain;
  uniform vec2  u_focus;

  float hash(vec2 p){
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  float vnoise(vec2 p){
    vec2 i = floor(p); vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }
  float fbm(vec2 p){
    float v = 0.0, amp = 0.55;
    mat2 rot = mat2(0.8, -0.6, 0.6, 0.8);
    for(int i = 0; i < 5; i++){
      v += amp * vnoise(p);
      p = rot * p * 2.02;
      amp *= 0.5;
    }
    return v;
  }

  void main(){
    vec2 uv = gl_FragCoord.xy / u_res.xy;
    float aspect = u_res.x / u_res.y;
    vec2 p = uv; p.x *= aspect;
    float t = u_time;
    vec2 fc = u_focus; fc.x *= aspect;
    float mask = 0.0;
  `;

  const TAIL = `
    mask = clamp(mask, 0.0, 1.0) * u_intensity;
    vec3 col = mix(u_base, u_mid, smoothstep(0.05, 0.55, mask));
    col = mix(col, u_accent, smoothstep(0.45, 1.0, mask));
    float g = hash(gl_FragCoord.xy + fract(t) * 91.7) - 0.5;
    col += g * u_grain;
    float vig = smoothstep(1.35, 0.35, distance(uv, vec2(0.5)));
    col *= mix(0.82, 1.0, vig);
    fragColor = vec4(max(col, 0.0), 1.0);
  }`;


  /* Light-surface family: subtle patterns for the white (paper) half.
     No grain, no vignette: clean hairlines on the paper tone only.
     Variants: lines, linesoft, grid, topo, waves, dots. */
  const LIGHT_HEAD = `#version 300 es
  precision highp float;
  out vec4 fragColor;
  uniform vec2  u_res;
  uniform float u_time;
  uniform vec3  u_base;
  uniform vec3  u_accent;
  uniform float u_scale;
  uniform float u_intensity;

  float hash(vec2 p){
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  float vnoise(vec2 p){
    vec2 i = floor(p); vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }
  float fbm(vec2 p){
    float v = 0.0, amp = 0.55;
    mat2 rot = mat2(0.8, -0.6, 0.6, 0.8);
    for(int i = 0; i < 4; i++){
      v += amp * vnoise(p);
      p = rot * p * 2.02;
      amp *= 0.5;
    }
    return v;
  }

  void main(){
    vec2 uv = gl_FragCoord.xy / u_res.xy;
    float aspect = u_res.x / u_res.y;
    vec2 p = uv; p.x *= aspect;
    float t = u_time;
    float mask = 0.0;
  `;

  const LIGHT_TAIL = `
    vec3 col = mix(u_base, u_accent, clamp(mask, 0.0, 1.0));
    fragColor = vec4(col, 1.0);
  }`;

  const LIGHT_BODIES = {
    lines: `
      float n = fbm(p * u_scale * 1.8 + vec2(t * 0.25, -t * 0.15));
      float v = sin((p.x * 0.9 + p.y * 1.5) * 30.0 * u_scale + n * 7.0);
      float line = smoothstep(0.90, 0.995, abs(v));
      float fade = smoothstep(0.15, 0.85, fbm(p * 1.2 + 4.7 + t * 0.05));
      mask = line * fade * u_intensity;
    `,
    linesoft: `
      float n = fbm(p * u_scale * 1.4 + vec2(t * 0.18, -t * 0.1));
      float v = sin((p.x * 0.8 + p.y * 1.6) * 24.0 * u_scale + n * 5.0);
      float line = smoothstep(0.965, 0.998, abs(v));
      float fade = 0.55 + 0.45 * fbm(p * 0.9 + 2.3 + t * 0.04);
      mask = line * fade * u_intensity;
    `,
    grid: `
      float drift = fbm(p * 0.8 + t * 0.06) * 1.2;
      vec2 g = p * u_scale * 12.0 + drift;
      float lx = smoothstep(0.955, 0.995, abs(sin(g.x * 3.1416)));
      float ly = smoothstep(0.955, 0.995, abs(sin(g.y * 3.1416)));
      float fade = smoothstep(0.1, 0.9, fbm(p * 1.1 + 7.3 + t * 0.05));
      mask = max(lx, ly) * 0.85 * fade * u_intensity;
    `,
    topo: `
      float n = fbm(p * u_scale * 1.1 + vec2(t * 0.08, t * 0.05));
      float v = fract(n * 9.0);
      float line = smoothstep(0.0, 0.05, v) - smoothstep(0.08, 0.13, v);
      mask = clamp(line, 0.0, 1.0) * u_intensity;
    `,
    waves: `
      float n = fbm(p * 1.6 + vec2(t * 0.1, 0.0));
      float y = p.y * 20.0 * u_scale + sin(p.x * 2.2 + t * 0.6) * 0.9 + n * 2.5;
      float line = smoothstep(0.9, 0.99, abs(sin(y)));
      float fade = smoothstep(0.1, 0.8, fbm(p * 1.0 + 3.1));
      mask = line * fade * u_intensity;
    `,
    dots: `
      /* pixel-based pitch so the pattern looks identical no matter how tall
         the canvas is (the paper canvas spans the whole white half) */
      vec2 gp = gl_FragCoord.xy * u_scale / 46.0 + vec2(t * 0.35, 0.0);
      vec2 f = fract(gp) - 0.5;
      float d = length(f);
      float dt = smoothstep(0.17, 0.10, d);
      vec2 q = gl_FragCoord.xy / 900.0;
      float fade = smoothstep(0.25, 0.85, fbm(q + 5.9 + t * 0.04));
      mask = dt * fade * u_intensity * 0.9;
    `,
  };

  const BODIES = {
    ember: `
      vec2 q = vec2(fbm(p * u_scale + vec2(0.0, t * 0.6)),
                    fbm(p * u_scale + vec2(5.2, 1.3 - t * 0.5)));
      vec2 r = vec2(fbm(p * u_scale + 3.0 * q + vec2(1.7, 9.2 + t * 0.3)),
                    fbm(p * u_scale + 3.0 * q + vec2(8.3, 2.8 - t * 0.4)));
      float field = fbm(p * u_scale + 2.4 * r);
      float glow = smoothstep(1.15, 0.05, distance(p, fc));
      mask = pow(clamp(field * 0.75 + glow * 0.85, 0.0, 1.0), 1.45);
    `,
    aurora: `
      float w = fbm(vec2(p.x * 1.4, p.y * 3.0) * u_scale + vec2(0.0, t * 0.7));
      float band = sin((p.x - p.y * 0.55) * 4.2 * u_scale + t * 1.1 + w * 5.0);
      float band2 = sin((p.x - p.y * 0.4) * 2.6 * u_scale - t * 0.7 + w * 3.2);
      float curtains = pow(max(band, 0.0), 2.2) * 0.75 + pow(max(band2, 0.0), 3.0) * 0.45;
      float reach = smoothstep(1.55, 0.15, distance(p, fc));
      float haze = fbm(p * u_scale + vec2(t * 0.35, 0.0)) * 0.3;
      mask = curtains * reach + haze * reach;
    `,
    silk: `
      float a1 = sin(p.x * 3.1 * u_scale + t * 0.8 + fbm(p * 2.0 + t * 0.2) * 3.0);
      float a2 = sin(p.y * 4.4 * u_scale - t * 0.6 + fbm(p * 2.5 - t * 0.15) * 3.0);
      float a3 = sin((p.x + p.y) * 2.2 * u_scale + t * 0.5);
      float lines = (a1 + a2 + a3) / 3.0;
      float silk = pow(smoothstep(0.05, 1.0, 1.0 - abs(lines)), 3.0);
      mask = silk * 1.15 * smoothstep(1.55, 0.15, distance(p, fc));
    `,
    halo: `
      float d = distance(p, fc);
      float n = fbm(p * u_scale * 1.6 + t * 0.5);
      float rings = sin(d * 9.0 - t * 2.0 + n * 4.0) * 0.5 + 0.5;
      float core = smoothstep(0.9, 0.05, d);
      mask = (pow(rings, 3.0) * 0.65 + core * 0.85) * smoothstep(1.5, 0.2, d) + n * 0.1;
    `,
    ink: `
      vec2 q = vec2(fbm(p * u_scale + vec2(t * 0.5, 1.3)),
                    fbm(p * u_scale + vec2(4.1, t * 0.6)));
      vec2 r2 = vec2(fbm(p * u_scale * 1.6 + 4.0 * q + vec2(t * 0.2, 7.7)),
                     fbm(p * u_scale * 1.6 + 4.0 * q + vec2(8.3, t * 0.3)));
      float f = fbm(p * u_scale + 3.5 * r2);
      float vein = pow(smoothstep(0.3, 0.92, f), 2.0);
      mask = vein * 1.25 * smoothstep(1.65, 0.1, distance(p, fc));
    `,
  };

  function hexToRGB(hex) {
    hex = hex.replace('#', '');
    if (hex.length === 3) hex = hex.split('').map((c) => c + c).join('');
    const n = parseInt(hex, 16);
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  }

  function compile(gl, type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      console.error('ShaderLab compile error:', gl.getShaderInfoLog(s));
    }
    return s;
  }

  class ShaderLab {
    constructor(canvas, opts = {}) {
      this.canvas = canvas;
      this.o = Object.assign({
        variant: 'ember',
        base: '#030303', mid: '#07301b', accent: '#2BFF88',
        speed: 0.10, scale: 1.35, intensity: 1.0, grain: 0.05, focus: [1.05, 0.55],
      }, opts);
      this.raf = 0;
      this.t0 = 0;
      this._reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
      this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
      if (!this.gl) { this._cssFallback(); return; }
      this._init();
    }

    _cssFallback() {
      const { base, mid, accent, focus } = this.o;
      this.canvas.style.background =
        `radial-gradient(120% 90% at ${focus[0] * 70}% ${focus[1] * 100}%, ${accent} 0%, ${mid} 35%, ${base} 75%)`;
    }

    _init() {
      const gl = this.gl;
      const src = LIGHT_BODIES[this.o.variant] ? LIGHT_HEAD + LIGHT_BODIES[this.o.variant] + LIGHT_TAIL
        : HEAD + (BODIES[this.o.variant] || BODIES.ember) + TAIL;
      const prog = gl.createProgram();
      gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, VERT));
      gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, src));
      gl.linkProgram(prog);
      gl.useProgram(prog);
      this.prog = prog;

      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(prog, 'a_pos');
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

      this.u = {};
      ['res','time','base','mid','accent','scale','intensity','grain','focus',
       'seed','blend','soft','amp','angle','fx','fy'].forEach((k) => {
        this.u[k] = gl.getUniformLocation(prog, 'u_' + k);
      });
      const set1 = (k, v) => { if (this.u[k]) gl.uniform1f(this.u[k], v); };
      gl.uniform3fv(this.u.base, hexToRGB(this.o.base));
      if (this.u.mid) gl.uniform3fv(this.u.mid, hexToRGB(this.o.mid));
      gl.uniform3fv(this.u.accent, hexToRGB(this.o.accent));
      set1('scale', this.o.scale);
      set1('intensity', this.o.intensity);
      set1('grain', this.o.grain);
      if (this.u.focus) gl.uniform2fv(this.u.focus, this.o.focus);
      set1('seed', this.o.seed);
      set1('blend', this.o.blend);
      set1('soft', this.o.soft);
      set1('amp', this.o.amp);
      set1('angle', this.o.angle);
      set1('fx', this.o.fx);
      set1('fy', this.o.fy);

      this._resize = this._resize.bind(this);
      this._resize();
      addEventListener('resize', this._resize, { passive: true });
    }

    _resize() {
      const dpr = this.o.dpr || Math.min(devicePixelRatio || 1, 2);
      const r = this.canvas.getBoundingClientRect();
      const w = Math.max(1, Math.floor(r.width * dpr));
      const h = Math.max(1, Math.floor(r.height * dpr));
      if (this.canvas.width !== w || this.canvas.height !== h) {
        this.canvas.width = w; this.canvas.height = h;
      }
      this.gl.viewport(0, 0, w, h);
      this.gl.uniform2f(this.u.res, w, h);
      if (this._reduced) this._frame(0);
    }

    _frame(ms) {
      if (!this.t0) this.t0 = ms;
      const t = ((ms - this.t0) / 1000) * this.o.speed;
      this.gl.uniform1f(this.u.time, t);
      this.gl.drawArrays(this.gl.TRIANGLES, 0, 3);
      if (!this._reduced) this.raf = requestAnimationFrame(this._loop);
    }

    start() {
      if (!this.gl) return this;
      this._loop = (ms) => this._frame(ms);
      if (this._reduced) { this._frame(0); return this; }
      this.raf = requestAnimationFrame(this._loop);
      return this;
    }

    stop() { cancelAnimationFrame(this.raf); return this; }
  }


ShaderLab.prototype.destroy = function destroy() {
  this.stop();
  if (this._resize) removeEventListener('resize', this._resize);
  this.gl?.getExtension('WEBGL_lose_context')?.loseContext(); // a page may hold about 16 contexts at a time
  return this;
};

export { ShaderLab };
