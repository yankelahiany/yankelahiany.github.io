// Resume: the name and the section headings are rebuilt from particles. They fly in from 3D space, settle into
// crisp, readable text (one particle per screen pixel of ink), then ripple away from the mouse.
// The real text stays in the page, made transparent, so it can still be selected, searched and
// read by screen readers.
import * as THREE from 'three';

const PAD = 60;          // room around the text for the ripple, in CSS px
const FLY = 1.5;         // seconds for a particle to land
const SPREAD = 1.1;      // seconds between the first and last lines landing
const MAX_POINTS = 900000;
// only these parts of the resume are drawn as particles; the rest stays normal text
const PARTICLE_TEXT = '.cv-head h2, .cv .section-label';

if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) { init(); }

function init() {
	let renderer;
	try {
		renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true });
	} catch (e) { return; }
	const canvas = renderer.domElement;
	canvas.className = 'cv-particles';
	canvas.setAttribute('aria-hidden', 'true');
	const maxTex = renderer.capabilities.maxTextureSize || 8192;

	const scene = new THREE.Scene();
	const camera = new THREE.PerspectiveCamera(30, 1, 1, 100000);
	const uniforms = {
		uTime: { value: 0 }, uMouse: { value: new THREE.Vector2(-1e5, -1e5) },
		uCamZ: { value: 1 }, uDot: { value: 1 }, uAccent: { value: new THREE.Color('#f0642a') },
	};
	const material = new THREE.ShaderMaterial({
		uniforms, transparent: true, depthWrite: false, depthTest: false,
		vertexShader: `
			attribute vec3 aStart; attribute vec4 aColor; attribute float aDelay; attribute float aRand;
			uniform float uTime, uCamZ, uDot; uniform vec2 uMouse;
			varying vec4 vColor; varying float vHot;
			void main() {
				float t = clamp((uTime - aDelay) / ${FLY.toFixed(2)}, 0.0, 1.0);
				float e = 1.0 - pow(1.0 - t, 4.0);
				vec3 p = mix(aStart, position, e);
				float spin = (1.0 - e) * 7.0 * (aRand - 0.5);
				p.xy += vec2(cos(spin), sin(spin)) * (1.0 - e) * 60.0;
				// ripple away from the cursor, lifting toward the viewer
				vec2 d = p.xy - uMouse;
				float f = exp(-dot(d, d) / (70.0 * 70.0)) * e;
				p.xy += normalize(d + 1e-4) * f * 12.0;
				p.z += f * 18.0 * (0.3 + aRand);
				vec4 mv = modelViewMatrix * vec4(p, 1.0);
				gl_Position = projectionMatrix * mv;
				vColor = vec4(aColor.rgb, aColor.a * (0.25 + 0.75 * e));
				vHot = f;
				// one device pixel when settled, a little larger while flying
				gl_PointSize = uDot * (1.0 + (1.0 - e) * 1.5) * (uCamZ / -mv.z);
			}`,
		fragmentShader: `
			uniform vec3 uAccent;
			varying vec4 vColor; varying float vHot;
			void main() { gl_FragColor = vec4(mix(vColor.rgb, uAccent, clamp(vHot * 0.8, 0.0, 0.8)), vColor.a); }`,
	});
	let points = null, block = null, w = 0, h = 0, start = 0, lastMove = 0;

	// paint every word of the block onto a 2D canvas at its exact on-screen position
	function paint(el, scale) {
		const box = el.getBoundingClientRect();
		const c = document.createElement('canvas');
		c.width = Math.ceil(w * scale); c.height = Math.ceil(h * scale);
		const g = c.getContext('2d');
		g.scale(scale, scale);
		g.textBaseline = 'alphabetic';
		const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
		const range = document.createRange();
		let node;
		while ((node = walker.nextNode())) {
			const parent = node.parentElement;
			if (!parent || !parent.offsetParent || !node.data.trim() || !parent.closest(PARTICLE_TEXT)) { continue; }
			const cs = getComputedStyle(parent);
			g.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
			// 'normal' isn't a valid canvas value and would keep the previous element's spacing
			if ('letterSpacing' in g) { g.letterSpacing = cs.letterSpacing === 'normal' ? '0px' : cs.letterSpacing; }
			// measured before the real text is made transparent, so this is its true colour
			g.fillStyle = cs.color;
			const upper = cs.textTransform === 'uppercase';
			const asc = g.measureText('Hg').fontBoundingBoxAscent;
			const re = /\S+/g;
			let m;
			while ((m = re.exec(node.data))) {
				range.setStart(node, m.index);
				range.setEnd(node, m.index + m[0].length);
				const rects = range.getClientRects();
				if (!rects.length) { continue; }
				const r = rects[0];
				const word = upper ? m[0].toUpperCase() : m[0];
				g.fillText(word, r.left - box.left + PAD, r.top - box.top + PAD + asc);
			}
		}
		return g.getImageData(0, 0, c.width, c.height);
	}

	function build(el) {
		const box = el.getBoundingClientRect();
		w = Math.ceil(box.width + 2 * PAD);
		h = Math.ceil(box.height + 2 * PAD);
		// one particle per device pixel, unless the page is too tall for the GPU
		let scale = Math.min(window.devicePixelRatio || 1, 2);
		scale = Math.min(scale, maxTex / h, maxTex / w);
		let img = paint(el, scale), n = 0;
		const data = img.data;
		for (let i = 3; i < data.length; i += 4) { if (data[i] > 24) { n++; } }
		while (n > MAX_POINTS && scale > 0.75) {
			scale *= 0.8;
			img = paint(el, scale);
			n = 0;
			for (let i = 3; i < img.data.length; i += 4) { if (img.data[i] > 24) { n++; } }
		}
		if (!n) { return false; }
		const pos = new Float32Array(n * 3), from = new Float32Array(n * 3);
		const col = new Float32Array(n * 4), delay = new Float32Array(n), rnd = new Float32Array(n);
		const iw = img.width, px = img.data;
		let k = 0;
		for (let y = 0; y < img.height; y++) {
			for (let x = 0; x < iw; x++) {
				const o = (y * iw + x) * 4;
				if (px[o + 3] <= 24) { continue; }
				const cx = x / scale - w / 2, cy = h / 2 - y / scale;
				pos[k * 3] = cx; pos[k * 3 + 1] = cy;
				const a = Math.random() * Math.PI * 2, rad = 200 + Math.random() * 900;
				from[k * 3] = cx * 0.3 + Math.cos(a) * rad;
				from[k * 3 + 1] = cy + Math.sin(a) * rad * 0.4;
				from[k * 3 + 2] = -2500 + Math.random() * 3000;
				col[k * 4] = px[o] / 255; col[k * 4 + 1] = px[o + 1] / 255; col[k * 4 + 2] = px[o + 2] / 255; col[k * 4 + 3] = px[o + 3] / 255;
				// lines land top to bottom
				delay[k] = (y / img.height) * SPREAD + Math.random() * 0.25;
				rnd[k] = Math.random();
				k++;
			}
		}
		const geo = new THREE.BufferGeometry();
		geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
		geo.setAttribute('aStart', new THREE.BufferAttribute(from, 3));
		geo.setAttribute('aColor', new THREE.BufferAttribute(col, 4));
		geo.setAttribute('aDelay', new THREE.BufferAttribute(delay, 1));
		geo.setAttribute('aRand', new THREE.BufferAttribute(rnd, 1));
		if (points) { points.geometry.dispose(); scene.remove(points); }
		points = new THREE.Points(geo, material);
		points.frustumCulled = false;
		scene.add(points);

		renderer.setPixelRatio(scale);
		renderer.setSize(w, h, false);
		canvas.style.width = w + 'px';
		canvas.style.height = h + 'px';
		canvas.style.left = -PAD + 'px';
		canvas.style.top = -PAD + 'px';
		camera.aspect = w / h;
		// one world unit = one CSS pixel on the text plane
		const z = (h / 2) / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
		camera.position.set(0, 0, z);
		camera.far = z * 4;
		camera.updateProjectionMatrix();
		uniforms.uCamZ.value = z;
		uniforms.uDot.value = 1.15;
		return true;
	}

	function visibleBlock() {
		return Array.from(document.querySelectorAll('#view-resume .cv')).find(el => el.offsetParent !== null);
	}

	let on = false;
	function show(replay) {
		const el = visibleBlock();
		if (!el) { return; }
		if (block && block !== el) { block.classList.remove('has-particles'); }
		block = el;
		// measure the real text colours with transitions off, or links read as mid-fade
		block.classList.add('is-measuring');
		block.classList.remove('has-particles');
		block.appendChild(canvas);
		const ok = build(block);
		block.classList.remove('is-measuring');
		if (ok) {
			block.classList.add('has-particles');
			if (replay) { start = performance.now(); }
			draw(performance.now());
		}
	}
	function sync() {
		const want = document.body.classList.contains('view-resume');
		if (want === on) { return; }
		on = want;
		if (on) {
			// wait for the pane to finish widening and the fonts to load before measuring
			Promise.all([document.fonts ? document.fonts.ready : null, new Promise(r => setTimeout(r, 650))])
				.then(() => { if (on) { show(true); } });
		}
	}
	new MutationObserver(sync).observe(document.body, { attributes: true, attributeFilter: ['class'] });
	document.addEventListener('langchange', () => { if (on) { show(true); } });
	// rebuild whenever the resume's layout changes size (pane widening, window resize)
	let resizeTimer, lastSize = '';
	const watch = window.ResizeObserver ? new ResizeObserver(entries => {
		const r = entries[0].contentRect, size = Math.round(r.width) + 'x' + Math.round(r.height);
		if (size === lastSize) { return; }
		lastSize = size;
		clearTimeout(resizeTimer);
		resizeTimer = setTimeout(() => { if (on) { show(false); } }, 200);
	}) : null;
	if (watch) { document.querySelectorAll('#view-resume .cv').forEach(el => watch.observe(el)); }
	window.addEventListener('resize', () => {
		clearTimeout(resizeTimer);
		resizeTimer = setTimeout(() => { if (on) { show(false); } }, 250);
	});

	const mouse = { x: -1e5, y: -1e5, tx: -1e5, ty: -1e5 };
	function pointAt(x, y, snap) {
		if (!block) { return; }
		const r = canvas.getBoundingClientRect();
		mouse.tx = x - r.left - w / 2;
		mouse.ty = h / 2 - (y - r.top);
		if (snap || mouse.x < -5e4) { mouse.x = mouse.tx; mouse.y = mouse.ty; }
		lastMove = performance.now();
	}
	window.addEventListener('mousemove', e => pointAt(e.clientX, e.clientY, false));
	// touch: the ripple follows the finger, and moves off the text when it lifts
	window.addEventListener('touchstart', e => { const p = e.touches[0]; if (p) { pointAt(p.clientX, p.clientY, true); } }, { passive: true });
	window.addEventListener('touchmove', e => { const p = e.touches[0]; if (p) { pointAt(p.clientX, p.clientY, false); } }, { passive: true });
	window.addEventListener('touchend', () => { mouse.tx = mouse.ty = -1e5; lastMove = performance.now(); }, { passive: true });

	function draw(now) {
		uniforms.uTime.value = (now - start) / 1000;
		uniforms.uMouse.value.set(mouse.x, mouse.y);
		renderer.render(scene, camera);
	}
	// only redraw while particles are landing or the mouse has moved recently
	function frame(now) {
		requestAnimationFrame(frame);
		if (!on || !points) { return; }
		const landing = (now - start) / 1000 < FLY + SPREAD + 0.4;
		const moving = now - lastMove < 1500;
		if (!landing && !moving) { return; }
		mouse.x += (mouse.tx - mouse.x) * 0.18;
		mouse.y += (mouse.ty - mouse.y) * 0.18;
		draw(now);
	}
	requestAnimationFrame(frame);
	sync();
}
