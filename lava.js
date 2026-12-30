/* Forja Meseta — Lava viva de la sala (WebGL, sin librerías).
   Toma la lava de showcase-lava-bg.jpg, la misma foto que gym-hall.webp encajada al píxel, y la hace
   correr por los fosos, caer por las rejillas e iluminar lo que tiene cerca.
   Sin WebGL o con movimiento reducido no pinta nada: queda la foto y, en PC, la lava de temple.js. */
(() => {
  'use strict';

  const canvas = document.getElementById('temple-magma-canvas');
  const intro = document.getElementById('forge-intro');
  if (!canvas || !window.IntersectionObserver) return;

  const TEXTURE = './assets/showcase-lava-bg.jpg?v=26';
  const IMG_RATIO = 1344 / 756;
  const MAX_WIDTH = 1280;
  // Móvil: 60 fotogramas por segundo (gap: ms mínimos entre dos; con pantallas de 120 Hz, uno de cada dos).
  // Si la mitad tarda más que «slow», baja un escalón: 30 fotogramas igual de nítidos y, si no, menos resolución.
  const MOBILE_STEPS = [
    { gap: 10, slow: 25, scale: 1.5 },
    { gap: 30, slow: 42, scale: 1.5 },
    { gap: 30, slow: Infinity, scale: 1 },
  ];
  const STEP_FRAMES = 90;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const coarse = window.matchMedia('(hover: none), (pointer: coarse)');

  const VERTEX = 'attribute vec2 p; varying vec2 v; void main() { v = p * vec2(.5, -.5) + .5; gl_Position = vec4(p, 0., 1.); }';
  // uv va de 0 a 1 sobre la foto, con y hacia abajo. La sala es simétrica: se calcula media y se refleja.
  const FRAGMENT = `
    precision highp float;
    varying vec2 v;
    uniform sampler2D tex;
    uniform sampler2D grain; // ruido que se repite, de grainPixels(): r, tres capas sumadas; a, una sola
    uniform vec2 cover;
    uniform float t;
    uniform vec2 beat; // parpadeo de la luz: izquierda y derecha

    float noise(vec2 p) { return texture2D(grain, p / 64.).a; }
    float fbm(vec2 p) { return texture2D(grain, p / 64.).r; }
    float heatOf(vec3 c) { return dot(c, vec3(.45, .45, .1)); }
    vec3 ramp(float h) {
      vec3 c = mix(vec3(.10, .012, .0), vec3(.95, .20, .015), smoothstep(.05, .42, h));
      c = mix(c, vec3(1., .60, .07), smoothstep(.38, .72, h));
      return mix(c, vec3(1., .95, .62), smoothstep(.74, 1.05, h));
    }
    vec3 photo(vec2 m, float side) { return texture2D(tex, vec2(side > 0. ? 1. - m.x : m.x, m.y)).rgb; }

    // Foso en perspectiva. top y bot: borde izquierdo y derecho, arriba y abajo.
    vec4 trench(vec2 m, float side, vec2 top, vec2 bot, float y0, float y1, float speed) {
      float k = (m.y - y0) / (y1 - y0);
      if (k < 0. || k > 1.) return vec4(0.);
      vec2 e = mix(top, bot, k);
      float u = (m.x - e.x) / (e.y - e.x);
      if (u < 0. || u > 1.) return vec4(0.);
      float w0 = top.y - top.x, w1 = bot.y - bot.x;
      float depth = (1. - w0 / mix(w0, w1, k)) / (1. - w0 / w1);
      vec2 q = vec2(u * 2.4 + side * 9., depth * 5.);
      float bend = (fbm(q * 1.3 + vec2(t * .12, -t * .5 * speed)) - .5) * .16;
      // La foto avanza en dos copias que se relevan, para que nunca se vea el salto.
      float a = fract(t * .16 * speed), b = fract(a + .5);
      float step1 = .30 * (.35 + .9 * k);
      float ka = clamp(k - step1 * (a - .5), .02, .985), kb = clamp(k - step1 * (b - .5), .02, .985);
      float uu = clamp(u + bend * smoothstep(0., .2, u) * smoothstep(1., .8, u), .02, .98);
      vec2 ea = mix(top, bot, ka), eb = mix(top, bot, kb);
      vec3 ca = photo(vec2(mix(ea.x, ea.y, uu), mix(y0, y1, ka)), side);
      vec3 cb = photo(vec2(mix(eb.x, eb.y, uu), mix(y0, y1, kb)), side);
      vec3 c = mix(ca, cb, abs(2. * a - 1.));
      float flow = fbm(q + vec2(bend * 4., -t * .55 * speed));
      float h = heatOf(c) * (.62 + .95 * flow) + .10 * smoothstep(.62, .85, flow);
      vec3 col = mix(c * (.75 + .6 * flow), ramp(h), .6);
      return vec4(col, smoothstep(0., .07, u) * smoothstep(1., .93, u) * smoothstep(0., .05, k));
    }

    float glow(vec2 m, vec2 c, vec2 r) { vec2 d = (m - c) / r; return exp(-dot(d, d)); }

    void main() {
      vec2 uv = (v - .5) * cover + .5;
      float side = step(.5, uv.x);
      vec2 m = vec2(side > 0. ? 1. - uv.x : uv.x, uv.y);
      vec3 base = texture2D(tex, uv).rgb;

      // Luz de la lava sobre lo que tiene cerca, más fuerte donde la foto refleja más.
      float light = glow(m, vec2(.25, .90), vec2(.17, .20)) * .9 + glow(m, vec2(.085, .56), vec2(.11, .20)) + glow(m, vec2(.42, .60), vec2(.13, .10)) * .8;
      vec3 add = (base + .02) * vec3(1.5, .56, .16) * light * mix(beat.x, beat.y, side) * 1.15;

      vec4 lava = trench(m, side, vec2(.305, .365), vec2(.141, .260), .757, 1., 1.);
      if (lava.a == 0.) lava = trench(m, side, vec2(.408, .438), vec2(.397, .421), .601, .634, .8);

      // Cascadas, cuencas y rejilla del fondo: la zona encendida de la foto, con caída, llama y temblor.
      if (lava.a == 0. && uv.y > .43 && uv.y < .66) {
        float fall = smoothstep(.045, .06, m.x) * smoothstep(.125, .105, m.x) * smoothstep(.47, .49, uv.y) * smoothstep(.60, .575, uv.y);
        vec2 wob = vec2(noise(vec2(uv.y * 46. - t * 3.4, side * 5.)) - .5, noise(vec2(uv.x * 60., uv.y * 30. + t * 1.6)) - .5) * vec2(.005, .008);
        vec3 c = texture2D(tex, uv + wob * mix(1., .35, fall)).rgb;
        float hot = smoothstep(.22, .5, c.r - c.b) * smoothstep(.43, .47, uv.y) * smoothstep(.66, .63, uv.y);
        float drops = fbm(vec2(m.x * 95. - uv.y * 14., uv.y * 26. - t * 5.2));
        float haze = fbm(vec2(uv.x * 34., uv.y * 26. + t * 1.1));
        // Solo el chorro lleva goterones; el vapor y la rejilla respiran sin parecer una hoguera.
        float stream = fall * smoothstep(.42, .75, heatOf(c));
        float power = mix(.62 + .5 * haze, .6 + .85 * drops, stream);
        lava = vec4(mix(c * power, ramp(heatOf(c) * power * 1.15), stream * .35), hot);
      }
      // Alfa premultiplicado: la lava tapa la foto y la luz solo suma.
      gl_FragColor = vec4(lava.rgb * lava.a + add * (1. - lava.a), lava.a);
    }`;

  let gl = null;
  let uniforms = null;
  let ready = false; // programa y foto listos
  let onScreen = false;
  let rafId = 0;
  let lastFrame = 0;
  let step = 0;
  let frames = 0;
  let slowFrames = 0;
  let warmUp = 0;

  const GRAIN = Float32Array.from({ length: 4096 }, Math.random);

  // Ruido de 64 × 64 que se repite, suavizado entre puntos como lo haría la gráfica.
  function noise(x, y) {
    const x0 = Math.floor(x - 0.5);
    const y0 = Math.floor(y - 0.5);
    const fx = x - 0.5 - x0;
    const fy = y - 0.5 - y0;
    const at = (i, j) => GRAIN[(j & 63) * 64 + (i & 63)];
    return (at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx) * (1 - fy) + (at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx) * fy;
  }

  // Las capas se suman aquí una vez, y no en cada píxel de cada fotograma.
  function grainPixels() {
    const px = new Uint8Array(256 * 256 * 2);
    for (let i = 0; i < 65536; i++) {
      const x = ((i & 255) + 0.5) / 4;
      const y = ((i >> 8) + 0.5) / 4;
      const one = noise(x, y);
      px[i * 2] = 255 * (one * 0.55 + noise(x * 2 + 7.3, y * 2 + 7.3) * 0.3 + noise(x * 4 + 3.1, y * 4 + 3.1) * 0.15);
      px[i * 2 + 1] = 255 * one;
    }
    return px;
  }

  function beat(t, side) {
    return 0.82 + 0.3 * (noise(t * 1.1, side * 7) - 0.5) + 0.16 * (noise(t * 3.7, side * 3) - 0.5);
  }

  function shader(type, source) {
    const s = gl.createShader(type);
    gl.shaderSource(s, source);
    gl.compileShader(s);
    return s;
  }

  function init() {
    gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, powerPreference: 'low-power' });
    if (!gl) return;
    // Se compila en segundo plano; preguntar antes de tiempo pararía la app.
    const background = gl.getExtension('KHR_parallel_shader_compile');
    const program = gl.createProgram();
    gl.attachShader(program, shader(gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(program, shader(gl.FRAGMENT_SHADER, FRAGMENT));
    gl.linkProgram(program);
    const wait = () => {
      if (gl.isContextLost()) return;
      if (background && !gl.getProgramParameter(program, background.COMPLETION_STATUS_KHR)) setTimeout(wait, 50);
      else if (gl.getProgramParameter(program, gl.LINK_STATUS)) setup(program);
      else console.warn('Lava sin WebGL:', gl.getProgramInfoLog(program));
    };
    setTimeout(wait, 50);
  }

  function texture(unit, wrap, ...image) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, ...image);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, wrap);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
  }

  function setup(program) {
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const p = gl.getAttribLocation(program, 'p');
    gl.enableVertexAttribArray(p);
    gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
    uniforms = { cover: gl.getUniformLocation(program, 'cover'), t: gl.getUniformLocation(program, 't'), beat: gl.getUniformLocation(program, 'beat') };
    gl.uniform1i(gl.getUniformLocation(program, 'tex'), 0);
    gl.uniform1i(gl.getUniformLocation(program, 'grain'), 1);
    texture(1, gl.REPEAT, gl.LUMINANCE_ALPHA, 256, 256, 0, gl.LUMINANCE_ALPHA, gl.UNSIGNED_BYTE, grainPixels());
    const img = new Image();
    img.onload = () => {
      texture(0, gl.CLAMP_TO_EDGE, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
      ready = true;
      update();
    };
    img.src = TEXTURE;
  }

  function fit() {
    const cw = canvas.clientWidth;
    const ch = canvas.clientHeight;
    const scale = Math.min(coarse.matches ? MOBILE_STEPS[step].scale : 1, window.devicePixelRatio || 1, MAX_WIDTH / cw);
    const w = Math.round(cw * scale);
    const h = Math.round(ch * scale);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
    }
    const ratio = cw / ch;
    gl.uniform2f(uniforms.cover, Math.min(1, ratio / IMG_RATIO), Math.min(1, IMG_RATIO / ratio));
  }

  function paint(now) {
    if (!canvas.clientWidth || !canvas.clientHeight) return;
    fit();
    const t = (now / 1000) % 1000;
    gl.uniform1f(uniforms.t, t);
    gl.uniform2f(uniforms.beat, beat(t, 0), beat(t, 1));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    canvas.classList.add('is-live');
  }

  function frame(now) {
    rafId = window.requestAnimationFrame(frame);
    const elapsed = now - lastFrame;
    if (coarse.matches && elapsed < MOBILE_STEPS[step].gap) return;
    lastFrame = now;
    paint(now);
    if (!coarse.matches) return;
    if (elapsed > MOBILE_STEPS[step].slow) slowFrames++;
    if (++frames < STEP_FRAMES) return;
    if (slowFrames > STEP_FRAMES / 2) step++;
    frames = slowFrames = 0;
  }

  // Solo corre con la sala a la vista: ni detrás de la puerta, ni en otra pestaña.
  function update() {
    const atDoor = Boolean(intro && !intro.hidden);
    const run = onScreen && !document.hidden && !reducedMotion.matches && !atDoor;
    if (run && !gl) init();
    // Con la puerta quieta delante se deja todo listo; antes, la gráfica aún la está cargando y habría un tirón.
    if (atDoor && !gl && !warmUp) {
      warmUp = setTimeout(() => {
        if (!gl && !reducedMotion.matches && !document.hidden && !intro.classList.contains('is-entering')) init();
      }, 1500);
    }
    if (atDoor && onScreen && ready) paint(performance.now()); // quieta detrás de la puerta
    if (run && ready && !rafId) rafId = window.requestAnimationFrame(frame);
    if (!(run && ready) && rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  canvas.addEventListener('webglcontextlost', () => {
    ready = false;
    canvas.classList.remove('is-live');
    update();
  });
  new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    update();
  }).observe(canvas);
  if (intro) new MutationObserver(update).observe(intro, { attributes: true, attributeFilter: ['hidden'] });
  document.addEventListener('visibilitychange', update);
  reducedMotion.addEventListener?.('change', update);
  update();
})();
