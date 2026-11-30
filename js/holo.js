/*
 * Holographic depth transition for the left image.
 *
 * Hover (or tap) the left image and the current banner liquifies into
 * iridescent marbled fluid and resolves into the next banner. The photo's
 * luminance is used as a pseudo depth map, so near/bright areas dissolve first;
 * the dissolve front is warped by a flow field and split into RGB.
 *
 * Original WebGL implementation inspired by the "holographic depth transition
 * shader" idea. No source was available for the reference, so this is written
 * from scratch.
 *
 * Needs to be served over http(s): browsers refuse WebGL textures from
 * file:// pages, in which case the plain background image stays as is.
 */
(function () {
	'use strict';

	var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
	if (reduceMotion) { return; }

	var BANNERS = [];
	for (var n = 1; n <= 12; n++) { BANNERS.push('images/banner-' + n + '.jpg'); }
	var TRANSITION = 2.8; // seconds

	var VERT = [
		'attribute vec2 aPos;',
		'varying vec2 vUv;',
		'void main(){ vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }'
	].join('\n');

	var FRAG = [
		'precision highp float;',
		'uniform sampler2D uTexA;',
		'uniform sampler2D uTexB;',
		'uniform vec2 uRes;',
		'uniform vec2 uResA;',
		'uniform vec2 uResB;',
		'uniform float uTime;',
		'uniform float uMix;',
		'uniform vec2 uMouse;',
		'uniform vec2 uVel;',
		'uniform float uHover;',
		'varying vec2 vUv;',

		'float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
		'float noise(vec2 p){',
		'  vec2 i = floor(p), f = fract(p);',
		'  f = f * f * (3.0 - 2.0 * f);',
		'  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),',
		'             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);',
		'}',
		'float fbm(vec2 p){',
		'  float v = 0.0, a = 0.5;',
		'  for (int i = 0; i < 5; i++){ v += a * noise(p); p = p * 2.02 + 17.3; a *= 0.5; }',
		'  return v;',
		'}',
		'vec3 pal(float t){ return 0.5 + 0.5 * cos(6.28318 * (t + vec3(0.0, 0.33, 0.67))); }',
		'float lum(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }',

		// background-size: cover equivalent
		'vec2 coverUv(vec2 uv, vec2 texRes){',
		'  float rc = uRes.x / uRes.y, ri = texRes.x / texRes.y;',
		'  vec2 s = rc > ri ? vec2(1.0, ri / rc) : vec2(rc / ri, 1.0);',
		'  return (uv - 0.5) * s + 0.5;',
		'}',

		'float depthA(vec2 c){',
		'  vec2 px = 4.0 / uRes;',
		'  float d = lum(texture2D(uTexA, c).rgb) * 0.4;',
		'  d += lum(texture2D(uTexA, c + vec2(px.x, 0.0)).rgb) * 0.15;',
		'  d += lum(texture2D(uTexA, c - vec2(px.x, 0.0)).rgb) * 0.15;',
		'  d += lum(texture2D(uTexA, c + vec2(0.0, px.y)).rgb) * 0.15;',
		'  d += lum(texture2D(uTexA, c - vec2(0.0, px.y)).rgb) * 0.15;',
		'  return clamp(d, 0.0, 1.0);',
		'}',
		'float depthB(vec2 c){',
		'  vec2 px = 4.0 / uRes;',
		'  float d = lum(texture2D(uTexB, c).rgb) * 0.4;',
		'  d += lum(texture2D(uTexB, c + vec2(px.x, 0.0)).rgb) * 0.15;',
		'  d += lum(texture2D(uTexB, c - vec2(px.x, 0.0)).rgb) * 0.15;',
		'  d += lum(texture2D(uTexB, c + vec2(0.0, px.y)).rgb) * 0.15;',
		'  d += lum(texture2D(uTexB, c - vec2(0.0, px.y)).rgb) * 0.15;',
		'  return clamp(d, 0.0, 1.0);',
		'}',

		'void main(){',
		'  vec2 uv = vUv;',

		// flow field
		'  vec2 q = vec2(fbm(uv * 3.0 + uTime * 0.05), fbm(uv * 3.0 + vec2(5.2, 1.3) - uTime * 0.04));',
		'  float n = fbm(uv * 4.0 + q * 2.0);',

		// hover deformation: a liquid lens around the cursor that ripples,
		// swirls and drags the image along with the mouse movement
		'  vec2 d = (uv - uMouse) * vec2(uRes.x / uRes.y, 1.0);',
		'  float r = length(d);',
		'  float fall = exp(-(r * r) / 0.085) * uHover;',
		'  vec2 dir = d / (r + 0.0001);',
		'  float ripple = sin(r * 26.0 - uTime * 4.0);',
		'  vec2 swirl = vec2(-dir.y, dir.x) * fall * 0.06;',
		'  vec2 hov = dir * ripple * fall * 0.03',
		'           + (q - 0.5) * fall * 0.22',
		'           + swirl',
		'           - clamp(uVel, -0.15, 0.15) * fall * 1.4;',

		'  vec2 cA = coverUv(uv + hov, uResA);',
		'  vec2 cB = coverUv(uv + hov, uResB);',

		// pseudo depth, blended from the outgoing to the incoming photo
		'  float depth = mix(depthA(cA), depthB(cB), smoothstep(0.3, 0.7, uMix));',

		// per-pixel progress: bright (near) regions go first
		'  float t = clamp(uMix * 1.6 - (1.0 - depth) * 0.6 + (n - 0.5) * 0.5 * sin(3.14159 * uMix), 0.0, 1.0);',
		'  float edge = sin(3.14159 * t);',

		// depth parallax toward the mouse + liquid warp
		'  vec2 par = (uMouse - 0.5) * 0.04 * (depth - 0.5);',
		'  vec2 warp = (q - 0.5) * 0.22 * edge;',
		'  vec2 ca = (q - 0.5) * 0.03 * edge + dir * fall * 0.012;',
		'  vec2 sA = cA + par + warp;',
		'  vec2 sB = cB + par - warp;',
		'  vec3 photoA = vec3(texture2D(uTexA, sA + ca).r, texture2D(uTexA, sA).g, texture2D(uTexA, sA - ca).b);',
		'  vec3 photoB = vec3(texture2D(uTexB, sB + ca).r, texture2D(uTexB, sB).g, texture2D(uTexB, sB - ca).b);',
		'  vec3 base = mix(photoA, photoB, smoothstep(0.4, 0.6, t));',

		// marbled holographic fluid
		'  float f = fbm(uv * 2.5 + 2.0 * q + uTime * 0.04);',
		'  float bands = 0.5 + 0.5 * sin(f * 14.0 + uTime * 0.3);',
		'  vec3 fluid = pal(f * 1.4 + depth * 0.4 + uTime * 0.03) * (0.25 + 0.75 * bands);',
		'  fluid = mix(vec3(0.04, 0.05, 0.09), fluid, 0.85);',
		'  fluid += pow(bands, 6.0) * 0.18;',

		'  vec3 col = mix(base, fluid, smoothstep(0.25, 0.85, edge) * 0.9);',

		// iridescent rim along the dissolve front
		'  col += pal(depth * 2.0 + t * 3.0 + uTime * 0.1) * pow(edge, 3.0) * 0.4;',

		// faint holographic sheen riding the ripples under the cursor
		'  col += pal(r * 3.0 - uTime * 0.2) * fall * (0.5 + 0.5 * ripple) * 0.12;',

		'  gl_FragColor = vec4(col, 1.0);',
		'}'
	].join('\n');

	function ease(x) { return x * x * (3.0 - 2.0 * x); }

	function compile(gl, type, src) {
		var sh = gl.createShader(type);
		gl.shaderSource(sh, src);
		gl.compileShader(sh);
		if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
			console.warn('holo shader:', gl.getShaderInfoLog(sh));
			return null;
		}
		return sh;
	}

	function currentBanner(host) {
		var m = /url\(["']?([^"')]+)["']?\)/.exec(host.style.backgroundImage || getComputedStyle(host).backgroundImage);
		if (!m) { return null; }
		var found = m[1].match(/images\/banner-\d+\.jpg/);
		return found ? found[0] : m[1];
	}

	function init() {
		var host = document.getElementById('background');
		if (!host) { return; }
		var first = currentBanner(host);
		if (!first) { return; }

		var canvas = document.createElement('canvas');
		canvas.className = 'holo-canvas';
		canvas.setAttribute('aria-hidden', 'true');

		var gl = canvas.getContext('webgl', { antialias: false, alpha: false }) ||
			canvas.getContext('experimental-webgl');
		if (!gl) { return; }

		var vs = compile(gl, gl.VERTEX_SHADER, VERT);
		var fs = compile(gl, gl.FRAGMENT_SHADER, FRAG);
		if (!vs || !fs) { return; }

		var prog = gl.createProgram();
		gl.attachShader(prog, vs);
		gl.attachShader(prog, fs);
		gl.linkProgram(prog);
		if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { return; }
		gl.useProgram(prog);

		var buf = gl.createBuffer();
		gl.bindBuffer(gl.ARRAY_BUFFER, buf);
		gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
		var loc = gl.getAttribLocation(prog, 'aPos');
		gl.enableVertexAttribArray(loc);
		gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

		var u = {};
		['uTexA', 'uTexB', 'uRes', 'uResA', 'uResB', 'uTime', 'uMix', 'uMouse', 'uVel', 'uHover'].forEach(function (name) {
			u[name] = gl.getUniformLocation(prog, name);
		});
		gl.uniform1i(u.uTexA, 0);
		gl.uniform1i(u.uTexB, 1);

		// Returns a texture record, or null if the browser refuses the image.
		function makeTexture(img, unit) {
			var tex = gl.createTexture();
			gl.activeTexture(gl.TEXTURE0 + unit);
			gl.bindTexture(gl.TEXTURE_2D, tex);
			gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
			gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
			gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
			gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
			// image rows run top-down, WebGL's v axis runs bottom-up
			gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
			try {
				gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
			} catch (e) {
				return null; // e.g. file:// origin taints the image
			}
			return { tex: tex, w: img.naturalWidth, h: img.naturalHeight };
		}

		function load(url, cb) {
			var img = new Image();
			img.onload = function () { cb(img); };
			img.src = url;
		}

		function pickNext(exclude) {
			var pool = BANNERS.filter(function (b) { return b !== exclude; });
			return pool[Math.floor(Math.random() * pool.length)];
		}

		// poster label "Fig. NN" follows the banner on screen
		var figLabel = document.querySelector('.poster-hud .fig');
		function setFig(url) {
			var m = /banner-(\d+)/.exec(url);
			// the projects scene owns the label while it is showing
			if (document.body.classList.contains('view-projects')) { return; }
			if (figLabel && m) { figLabel.textContent = 'Fig. ' + (m[1].length < 2 ? '0' : '') + m[1]; }
		}
		setFig(first);

		var cur = { url: first, rec: null };
		var next = { url: pickNext(first), rec: null };
		var progress = -1;            // -1 = idle, else seconds into a transition
		var lastTick = 0;

		function bind(rec, unit) {
			gl.activeTexture(gl.TEXTURE0 + unit);
			gl.bindTexture(gl.TEXTURE_2D, rec.tex);
		}

		function loadNext() {
			load(next.url, function (img) {
				var rec = makeTexture(img, 1);
				if (rec) { next.rec = rec; }
			});
		}

		load(cur.url, function (img) {
			var rec = makeTexture(img, 0);
			if (!rec) { return; }
			cur.rec = rec;
			gl.uniform2f(u.uResA, rec.w, rec.h);
			// B starts as a copy of A so the first frame is just the photo
			bind(rec, 1);
			gl.uniform2f(u.uResB, rec.w, rec.h);
			host.appendChild(canvas);
			resize();
			requestAnimationFrame(function (now) {
				lastTick = now;
				requestAnimationFrame(frame);
				canvas.classList.add('is-ready');
			});
			loadNext();
		});

		function resize() {
			var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
			var w = Math.max(1, Math.round(host.clientWidth * dpr));
			var h = Math.max(1, Math.round(host.clientHeight * dpr));
			if (canvas.width !== w || canvas.height !== h) {
				canvas.width = w;
				canvas.height = h;
				gl.viewport(0, 0, w, h);
			}
			gl.uniform2f(u.uRes, w, h);
		}
		window.addEventListener('resize', resize);
		if (window.ResizeObserver) { new ResizeObserver(resize).observe(host); }

		function trigger() {
			if (progress >= 0 || !next.rec || !cur.rec) { return; }
			bind(cur.rec, 0);
			bind(next.rec, 1);
			gl.uniform2f(u.uResA, cur.rec.w, cur.rec.h);
			gl.uniform2f(u.uResB, next.rec.w, next.rec.h);
			progress = 0;
		}
		var hoverTarget = 0, hover = 0;
		host.addEventListener('mouseenter', function () { hoverTarget = 1; trigger(); });
		host.addEventListener('mouseleave', function () { hoverTarget = 0; });
		host.addEventListener('click', trigger);

		var mouse = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5 };
		window.addEventListener('mousemove', function (e) {
			var r = host.getBoundingClientRect();
			mouse.tx = (e.clientX - r.left) / Math.max(1, r.width);
			mouse.ty = 1 - (e.clientY - r.top) / Math.max(1, r.height);
		});

		// touch: a finger on the image works like the cursor (ripples follow it), and lifting it lets the ripple settle
		function touchAt(e, snap) {
			var p = e.touches[0];
			if (!p) { return; }
			var r = host.getBoundingClientRect();
			mouse.tx = (p.clientX - r.left) / Math.max(1, r.width);
			mouse.ty = 1 - (p.clientY - r.top) / Math.max(1, r.height);
			if (snap) { mouse.x = mouse.tx; mouse.y = mouse.ty; }
		}
		host.addEventListener('touchstart', function (e) { touchAt(e, true); hoverTarget = 1; trigger(); }, { passive: true });
		host.addEventListener('touchmove', function (e) { touchAt(e, false); }, { passive: true });
		host.addEventListener('touchend', function () { hoverTarget = 0; }, { passive: true });
		host.addEventListener('touchcancel', function () { hoverTarget = 0; }, { passive: true });

		var t0 = performance.now();
		function frame(now) {
			var dt = Math.min(0.1, (now - lastTick) / 1000);
			lastTick = now;

			var mixValue = 0;
			if (progress >= 0) {
				progress += dt;
				mixValue = ease(Math.min(1, progress / TRANSITION));
				if (progress >= TRANSITION) {
					// finished: B becomes the new A and a fresh B is queued
					var done = cur;
					cur = next;
					setFig(cur.url);
					next = { url: pickNext(cur.url), rec: null };
					if (done.rec) { gl.deleteTexture(done.rec.tex); }
					bind(cur.rec, 0);
					bind(cur.rec, 1);
					gl.uniform2f(u.uResA, cur.rec.w, cur.rec.h);
					gl.uniform2f(u.uResB, cur.rec.w, cur.rec.h);
					progress = -1;
					mixValue = 0;
					loadNext();
				}
			}

			// the lens trails the cursor; the lag doubles as the drag velocity
			var vx = mouse.tx - mouse.x, vy = mouse.ty - mouse.y;
			mouse.x += vx * 0.12;
			mouse.y += vy * 0.12;
			hover += (hoverTarget - hover) * 0.08;
			gl.uniform2f(u.uVel, vx, vy);
			gl.uniform1f(u.uHover, hover);
			gl.uniform1f(u.uTime, (now - t0) / 1000);
			gl.uniform1f(u.uMix, mixValue);
			gl.uniform2f(u.uMouse, Math.min(1, Math.max(0, mouse.x)), Math.min(1, Math.max(0, mouse.y)));
			gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
			requestAnimationFrame(frame);
		}
	}

	// main.js sets the background and starts jarallax on load; run after that.
	if (document.readyState === 'complete') {
		setTimeout(init, 0);
	} else {
		window.addEventListener('load', function () { setTimeout(init, 0); });
	}
})();
