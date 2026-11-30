// Projects view: a glossy 3D object in the left pane, in the style of a product turntable shot:
// solid chrome / black / white models on a light studio backdrop, a rippling liquid reflection
// underneath, a slow orbit you can drag, and a twist-swap to the next model as you scroll.
// Each .case in #view-projects names its model with data-shape; the intro uses "seed".
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const FLOOR = -1.05;
const ACCENT = 0xf0642a;

// ---------- materials ----------
const side = THREE.DoubleSide; // models are mirrored for the reflection, so render both faces
const MAT = {
	chrome: new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: 0.06, side }),
	brushed: new THREE.MeshStandardMaterial({ color: 0xd9d9d9, metalness: 1, roughness: 0.32, side }),
	black: new THREE.MeshPhysicalMaterial({ color: 0x0e0e0e, metalness: 0.1, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.08, side }),
	white: new THREE.MeshStandardMaterial({ color: 0xf3f1ec, roughness: 0.55, side }),
	paper: new THREE.MeshStandardMaterial({ color: 0xfbfaf7, roughness: 0.9, side }),
	ink: new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.7, side }),
	accent: new THREE.MeshStandardMaterial({ color: ACCENT, roughness: 0.35, side }),
	led: new THREE.MeshStandardMaterial({ color: ACCENT, emissive: ACCENT, emissiveIntensity: 2.2, side }),
	shell: new THREE.MeshPhysicalMaterial({ color: 0xf7f5f0, metalness: 0, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.1, side }),
};

// ---------- small helpers ----------
function mesh(geo, mat, x = 0, y = 0, z = 0) {
	const m = new THREE.Mesh(geo, mat);
	m.position.set(x, y, z);
	return m;
}
const box = (w, h, d, mat, x, y, z) => mesh(new THREE.BoxGeometry(w, h, d), mat, x, y, z);
// rounded slab: extruded rounded rectangle, lying flat with its base at y
function slab(w, d, h, r, mat, y = 0) {
	const s = new THREE.Shape();
	const x0 = -w / 2, z0 = -d / 2;
	s.moveTo(x0 + r, z0);
	s.lineTo(x0 + w - r, z0); s.quadraticCurveTo(x0 + w, z0, x0 + w, z0 + r);
	s.lineTo(x0 + w, z0 + d - r); s.quadraticCurveTo(x0 + w, z0 + d, x0 + w - r, z0 + d);
	s.lineTo(x0 + r, z0 + d); s.quadraticCurveTo(x0, z0 + d, x0, z0 + d - r);
	s.lineTo(x0, z0 + r); s.quadraticCurveTo(x0, z0, x0 + r, z0);
	const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 3, curveSegments: 8 });
	g.rotateX(Math.PI / 2);
	g.translate(0, y + h, 0);
	return new THREE.Mesh(g, mat);
}
// a cylinder running from a to b
function rod(a, b, r, mat) {
	const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b);
	const m = mesh(new THREE.CylinderGeometry(r, r, va.distanceTo(vb), 20), mat);
	m.position.copy(va).add(vb).multiplyScalar(0.5);
	m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.clone().sub(va).normalize());
	return m;
}

// ---------- models: each returns { obj, update(t) }, built with its base on y = 0 ----------
const MODELS = {
	// intro: a chrome sphere on a white plinth
	seed() {
		const g = new THREE.Group();
		g.add(mesh(new THREE.CylinderGeometry(0.95, 1.0, 0.32, 64), MAT.white, 0, 0.16, 0));
		g.add(mesh(new THREE.TorusGeometry(0.95, 0.02, 12, 80).rotateX(Math.PI / 2), MAT.chrome, 0, 0.32, 0));
		g.add(mesh(new THREE.SphereGeometry(0.78, 64, 48), MAT.chrome, 0, 1.1, 0));
		return { obj: g };
	},

	// SimplifiedClaim: filled-in forms standing in a black tray, the front one checked
	claim() {
		const g = new THREE.Group();
		g.add(slab(1.9, 1.0, 0.14, 0.12, MAT.black));
		for (let i = 0; i < 6; i++) {
			const s = new THREE.Group();
			s.add(box(1.25, 1.65, 0.025, MAT.paper, 0, 0.82, 0));
			for (let k = 0; k < 8; k++) {
				const len = k % 3 === 0 ? 0.4 : 0.6 + ((i * 7 + k * 3) % 5) * 0.08;
				s.add(box(len, 0.035, 0.03, MAT.ink, -0.5 + len / 2, 1.42 - k * 0.15, 0.002));
			}
			s.position.set(-0.05 + i * 0.03, 0.14, -0.32 + i * 0.13);
			s.rotation.set(-0.12 + i * 0.02, 0.06 * (i - 3), 0);
			if (i === 5) {
				const c1 = box(0.22, 0.07, 0.04, MAT.accent, 0.3, 0.42, 0.03); c1.rotation.z = -0.8;
				const c2 = box(0.45, 0.07, 0.04, MAT.accent, 0.53, 0.5, 0.03); c2.rotation.z = 0.95;
				s.add(c1, c2);
			}
			g.add(s);
		}
		return { obj: g };
	},

	// SR&ED delivery at scale: a rising bar chart in brushed aluminium on a black base
	bars() {
		const g = new THREE.Group();
		g.add(slab(2.3, 2.3, 0.12, 0.15, MAT.black));
		for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
			const h = 0.25 + (i + j) * 0.3 + ((i * 3 + j * 5) % 4) * 0.05;
			g.add(box(0.36, h, 0.36, i + j === 6 ? MAT.accent : MAT.brushed, -0.78 + i * 0.52, 0.12 + h / 2, -0.78 + j * 0.52));
		}
		return { obj: g };
	},

	// CAD automation: a chrome spur gear meshing with a black one
	gear() {
		function gear(R, H, teeth, hole, depth, mat) {
			const s = new THREE.Shape(), n = teeth * 4;
			for (let i = 0; i <= n; i++) {
				const a = (i + 0.5) / n * Math.PI * 2, r = (i % 4 === 1 || i % 4 === 2) ? R + H : R;
				if (i) { s.lineTo(Math.cos(a) * r, Math.sin(a) * r); } else { s.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
			}
			const p = new THREE.Path(); p.absarc(0, 0, hole, 0, Math.PI * 2, true); s.holes.push(p);
			const geo = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.025, bevelSegments: 3, curveSegments: 32 });
			geo.translate(0, 0, -depth / 2);
			return new THREE.Mesh(geo, mat);
		}
		const g = new THREE.Group();
		const big = gear(0.95, 0.18, 14, 0.28, 0.32, MAT.chrome);
		big.position.set(-0.32, 1.16, 0);
		const small = gear(0.5, 0.16, 8, 0.15, 0.32, MAT.black);
		small.position.set(1.02, 0.7, 0.05);
		g.add(big, small);
		g.add(mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.5, 32).rotateX(Math.PI / 2), MAT.accent, -0.32, 1.16, 0));
		g.add(slab(2.6, 0.8, 0.1, 0.1, MAT.white));
		g.add(box(0.12, 1.0, 0.12, MAT.brushed, -0.32, 0.6, -0.25));
		g.add(box(0.12, 0.55, 0.12, MAT.brushed, 1.02, 0.37, -0.2));
		return { obj: g, update(t) { big.rotation.z = t * 0.4; small.rotation.z = -t * 0.4 * (14 / 8) + 0.2; } };
	},

	// Le BSTRO: a chrome serving cloche on a white plate
	cloche() {
		const g = new THREE.Group();
		g.add(mesh(new THREE.CylinderGeometry(1.35, 1.2, 0.08, 72), MAT.white, 0, 0.04, 0));
		g.add(mesh(new THREE.TorusGeometry(1.33, 0.035, 12, 96).rotateX(Math.PI / 2), MAT.white, 0, 0.08, 0));
		const pts = [new THREE.Vector2(1.08, 0)];
		for (let i = 0; i <= 32; i++) { const a = i / 32 * Math.PI / 2; pts.push(new THREE.Vector2(Math.cos(a) * 1.02, Math.sin(a) * 0.95)); }
		g.add(mesh(new THREE.LatheGeometry(pts, 96), MAT.chrome, 0, 0.1, 0));
		g.add(mesh(new THREE.SphereGeometry(0.11, 32, 24), MAT.black, 0, 1.12, 0));
		g.add(mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.1, 16), MAT.chrome, 0, 1.03, 0));
		return { obj: g };
	},

	// Maysy: a central hub linked to five store terminals
	hub() {
		const g = new THREE.Group();
		g.add(slab(0.7, 0.7, 0.9, 0.08, MAT.black));
		g.add(box(0.5, 0.03, 0.02, MAT.led, 0, 0.75, 0.37));
		const leds = [];
		for (let k = 0; k < 5; k++) {
			const a = k / 5 * Math.PI * 2 + 0.4, x = Math.cos(a) * 1.35, z = Math.sin(a) * 1.35;
			const t = new THREE.Group();
			t.add(slab(0.4, 0.3, 0.06, 0.04, MAT.white));
			const screen = box(0.36, 0.26, 0.03, MAT.black, 0, 0.26, 0); screen.rotation.x = -0.35;
			t.add(screen, box(0.04, 0.16, 0.04, MAT.chrome, 0, 0.12, 0.02));
			const led = mesh(new THREE.SphereGeometry(0.025, 12, 8), MAT.led, 0.14, 0.09, 0.15);
			t.add(led); leds.push(led);
			t.position.set(x, 0, z);
			t.lookAt(0, 0, 0); t.rotateY(Math.PI);
			g.add(t);
			g.add(rod([x * 0.8, 0.05, z * 0.8], [x * 0.28, 0.35, z * 0.28], 0.018, MAT.chrome));
		}
		return { obj: g, update(t) { leds.forEach((l, i) => { l.visible = Math.sin(t * 3 + i * 1.7) > -0.3; }); } };
	},

	// Infrastructure: a server rack with blinking status lights
	rack() {
		const g = new THREE.Group();
		g.add(box(1.4, 0.08, 0.9, MAT.black, 0, 0.04, 0));
		g.add(box(1.4, 0.08, 0.9, MAT.black, 0, 2.0, 0));
		g.add(box(0.08, 2.0, 0.9, MAT.black, -0.66, 1.02, 0));
		g.add(box(0.08, 2.0, 0.9, MAT.black, 0.66, 1.02, 0));
		const leds = [];
		for (let k = 0; k < 7; k++) {
			const y = 0.24 + k * 0.255;
			g.add(box(1.2, 0.2, 0.8, MAT.brushed, 0, y, 0));
			for (let l = 0; l < 3; l++) {
				const led = box(0.05, 0.03, 0.01, MAT.led, 0.3 + l * 0.09, y, 0.405);
				g.add(led); leds.push(led);
			}
			g.add(box(0.5, 0.012, 0.01, MAT.ink, -0.25, y + 0.04, 0.405));
			g.add(box(0.5, 0.012, 0.01, MAT.ink, -0.25, y - 0.04, 0.405));
		}
		return { obj: g, update(t) { leds.forEach((l, i) => { l.visible = Math.sin(t * (2 + (i % 5)) + i) > -0.5; }); } };
	},

	// Mechatronics: a gyroscope with three chrome gimbals and a spinning rotor
	gyro() {
		const g = new THREE.Group();
		g.add(mesh(new THREE.CylinderGeometry(0.25, 0.55, 0.25, 48), MAT.black, 0, 0.125, 0));
		g.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.35, 12), MAT.chrome, 0, 0.42, 0));
		const centre = new THREE.Group(); centre.position.y = 1.35; g.add(centre);
		const outer = mesh(new THREE.TorusGeometry(0.95, 0.035, 16, 120), MAT.chrome);
		const mid = mesh(new THREE.TorusGeometry(0.82, 0.035, 16, 120), MAT.chrome);
		const inner = mesh(new THREE.TorusGeometry(0.69, 0.035, 16, 120), MAT.chrome);
		mid.rotation.y = Math.PI / 2; inner.rotation.x = Math.PI / 2;
		outer.add(mid); mid.add(inner); centre.add(outer);
		const rotor = new THREE.Group();
		rotor.add(mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.12, 64), MAT.black));
		rotor.add(mesh(new THREE.TorusGeometry(0.5, 0.03, 12, 80).rotateX(Math.PI / 2), MAT.accent));
		rotor.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.38, 12), MAT.chrome));
		inner.add(rotor); rotor.rotation.x = Math.PI / 2;
		return { obj: g, update(t) { rotor.rotation.y = t * 6; mid.rotation.x = Math.sin(t * 0.5) * 0.5; inner.rotation.z = t * 0.3; } };
	},

	// Trading: candlesticks on a glossy black base
	candles() {
		const g = new THREE.Group();
		g.add(slab(2.7, 0.8, 0.1, 0.1, MAT.brushed));
		let price = 0.2;
		[0.3, -0.15, 0.25, 0.2, -0.3, 0.35, 0.15, -0.1, 0.3, 0.25, -0.2, 0.3].forEach((d, i) => {
			const x = -1.15 + i * 0.21, open = price, close = price + d;
			price = close;
			const lo = Math.min(open, close) - 0.12, hi = Math.max(open, close) + 0.14;
			g.add(box(0.12, Math.abs(d), 0.12, d < 0 ? MAT.accent : MAT.black, x, 0.1 + (open + close) / 2, 0));
			g.add(mesh(new THREE.CylinderGeometry(0.012, 0.012, hi - lo, 8), MAT.ink, x, 0.1 + (lo + hi) / 2, 0));
		});
		return { obj: g };
	},

	// Bioenergetics: a mitochondrion cut open lengthwise, like a textbook cross-section:
	// glossy white outer shell, dark inner wall and one orange inner membrane folding into cristae
	mito() {
		const A = 1.45, B = 0.62;          // outer half-length and radius
		const a = A * 0.88, b = B * 0.84;  // inner membrane
		const g = new THREE.Group();
		const body = new THREE.Group();
		body.position.y = 0.95;
		body.rotation.set(-1.3, 0, 0.06); // lie cut-side up so the folds are visible from every angle
		g.add(body);

		// half ellipsoids open on the +z side (phi from pi to 2pi keeps z <= 0)
		const half = (rx, ry, mat) => {
			const m = mesh(new THREE.SphereGeometry(1, 96, 48, Math.PI, Math.PI), mat);
			m.scale.set(rx, ry, ry);
			return m;
		};
		body.add(half(A, B, MAT.shell));
		body.add(half(A * 0.95, B * 0.9, MAT.black));
		// chrome rim along the cut edge
		const rim = new THREE.EllipseCurve(0, 0, A * 0.975, B * 0.95).getSpacedPoints(160).map(p => new THREE.Vector3(p.x, p.y, 0));
		body.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rim, true), 320, 0.025, 10, true), MAT.chrome));

		// inner membrane: the inner outline with fingers folding in alternately from top and bottom,
		// swept back into the shell so each fold reads as a solid crista
		const folds = [-0.95, -0.55, -0.15, 0.25, 0.65, 1.0];
		const outline = [];
		const S = 1400;
		for (let i = 0; i < S; i++) {
			const t = i / S * Math.PI * 2;
			let x = a * Math.cos(t), y = b * Math.sin(t);
			folds.forEach((fx, k) => {
				const top = k % 2 === 0;
				if ((Math.sin(t) > 0) !== top) { return; }
				const w = 0.055, edge = Math.abs(x - fx);
				if (edge < w) {
					const k2 = Math.min(1, (w - edge) / (w * 0.45));
					const bump = k2 * k2 * (3 - 2 * k2);
					y -= (top ? 1 : -1) * b * 1.3 * bump;
				}
			});
			outline.push([x, y]);
		}
		const J = 14, pos = [], idx = [];
		outline.forEach(([x, y]) => {
			const zmax = b * 0.96 * Math.sqrt(Math.max(0, 1 - (x / a) ** 2 - (y / b) ** 2)) + 0.02;
			for (let j = 0; j <= J; j++) { pos.push(x, y, -zmax * (j / J)); }
		});
		for (let i = 0; i < S; i++) {
			const i2 = (i + 1) % S;
			for (let j = 0; j < J; j++) {
				const p0 = i * (J + 1) + j, p1 = i2 * (J + 1) + j;
				idx.push(p0, p1, p0 + 1, p1, p1 + 1, p0 + 1);
			}
		}
		const mem = new THREE.BufferGeometry();
		mem.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
		mem.setIndex(idx);
		mem.computeVertexNormals();
		body.add(new THREE.Mesh(mem, MAT.accent));
		// a lip along the membrane edge so the folds read as thick
		body.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(
			outline.filter((_, i) => i % 2 === 0).map(([x, y]) => new THREE.Vector3(x, y, 0)), true), 700, 0.018, 6, true), MAT.accent));

		// a few granules floating in the matrix
		for (let k = 0; k < 18; k++) {
			const x = -1.05 + (k * 0.123) % 2.1, y = ((k * 0.37) % 0.5) - 0.25;
			body.add(mesh(new THREE.SphereGeometry(0.035, 16, 12), MAT.chrome, x, y, -0.08 - (k % 3) * 0.06));
		}

		g.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.5, 12), MAT.chrome, 0, 0.25, 0));
		g.add(mesh(new THREE.CylinderGeometry(0.35, 0.4, 0.06, 48), MAT.black, 0, 0.03, 0));
		return { obj: g, update(t) { body.position.y = 0.95 + Math.sin(t * 1.2) * 0.04; } };
	},
};

// ---------- scene ----------
function init() {
	const view = document.getElementById('view-projects');
	if (!view) { return; }

	const host = document.createElement('div');
	host.className = 'scene3d';
	host.setAttribute('aria-hidden', 'true');
	document.body.insertBefore(host, document.querySelector('.poster-hud'));

	let renderer;
	try {
		renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
	} catch (e) { host.remove(); return; }
	const dpr = Math.min(window.devicePixelRatio || 1, 2);
	renderer.setPixelRatio(dpr);
	renderer.toneMapping = THREE.ACESFilmicToneMapping;
	renderer.toneMappingExposure = 1.05;
	renderer.autoClear = false;
	renderer.setClearColor(0x000000, 0);
	host.appendChild(renderer.domElement);

	const scene = new THREE.Scene();
	const pmrem = new THREE.PMREMGenerator(renderer);
	scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
	const key = new THREE.DirectionalLight(0xffffff, 1.4);
	key.position.set(3, 5, 4);
	scene.add(key, new THREE.AmbientLight(0xffffff, 0.25));

	const stage = new THREE.Group();
	stage.position.y = FLOOR;
	scene.add(stage);

	const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
	camera.position.set(4.5, 2.6, 6.5);
	const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
	const controls = new OrbitControls(camera, renderer.domElement);
	controls.target.set(0, FLOOR + 1.0, 0);
	controls.enableZoom = false;
	controls.enablePan = false;
	controls.enableDamping = true;
	controls.autoRotate = !still;
	controls.autoRotateSpeed = 0.9;
	controls.minPolarAngle = 0.8;
	controls.maxPolarAngle = 1.48;
	// on touch screens a vertical swipe still scrolls the page; a sideways drag spins the model
	renderer.domElement.style.touchAction = 'pan-y';

	// ---------- liquid reflection: the mirrored models, drawn through a rippling screen pass ----------
	const rt = new THREE.WebGLRenderTarget(1, 1, { samples: 4 });
	const reflectUniforms = {
		uTex: { value: rt.texture }, uTime: { value: 0 }, uFloor: { value: 0.3 }, uGlitch: { value: 0 },
	};
	const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
		uniforms: reflectUniforms, transparent: true, depthTest: false, depthWrite: false,
		vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
		fragmentShader: `
			uniform sampler2D uTex; uniform float uTime, uFloor, uGlitch;
			varying vec2 vUv;
			float h(float n) { return fract(sin(n) * 43758.5453); }
			void main() {
				float below = uFloor - vUv.y;
				float depth = smoothstep(-0.02, 0.25, below);
				// liquid wobble that grows with distance from the floor line
				vec2 off = vec2(
					sin(vUv.y * 70.0 + uTime * 2.4) * 0.006 + sin(vUv.y * 23.0 - uTime * 1.3) * 0.012,
					sin(vUv.x * 40.0 + uTime * 1.9) * 0.006
				) * (0.4 + depth * 1.6);
				// glitch: horizontal bands jump sideways during a model swap or a fast scroll
				float band = floor(vUv.y * 48.0);
				off.x += (h(band + floor(uTime * 14.0)) - 0.5) * 0.12 * uGlitch * step(0.55, h(band * 3.1 + floor(uTime * 9.0)));
				vec4 c = texture2D(uTex, vUv + off);
				float fade = (1.0 - smoothstep(0.0, 0.42, below)) * step(-0.06, below);
				gl_FragColor = vec4(c.rgb, c.a * fade * 0.7);
			}`,
	}));
	const quadScene = new THREE.Scene();
	quadScene.add(quad);
	const quadCam = new THREE.Camera();

	// ---------- models and swaps ----------
	const cache = {};
	function model(name) {
		if (!cache[name]) {
			const m = MODELS[name]();
			m.obj.visible = false;
			stage.add(m.obj);
			cache[name] = m;
		}
		return cache[name];
	}
	const easeOutBack = t => 1 + 2.4 * Math.pow(t - 1, 3) + 1.4 * Math.pow(t - 1, 2);
	const easeIn = t => t * t * t;
	let shown = null;
	const leaving = [];
	let glitch = 0;
	function swapTo(name) {
		if (!MODELS[name] || (shown && shown.name === name)) { return; }
		const now = performance.now();
		if (shown) { shown.out = now; leaving.push(shown); }
		const m = model(name);
		const i = leaving.findIndex(e => e.name === name);
		if (i >= 0) { leaving.splice(i, 1); }
		m.obj.visible = true;
		shown = { name, m, in: now, out: 0 };
		glitch = 1;
	}
	function animateSwap(now) {
		for (let i = leaving.length - 1; i >= 0; i--) {
			const e = leaving[i], k = still ? 1 : Math.min(1, (now - e.out) / 420);
			const s = Math.max(0.0001, 1 - easeIn(k));
			e.m.obj.scale.set(s, s, s);
			e.m.obj.rotation.y = k * 1.8;
			if (k >= 1) { e.m.obj.visible = false; leaving.splice(i, 1); }
		}
		if (shown) {
			const k = still ? 1 : Math.min(1, Math.max(0, (now - shown.in - 220) / 750));
			const s = Math.max(0.0001, easeOutBack(k));
			shown.m.obj.scale.set(s, s, s);
			shown.m.obj.rotation.y = (1 - k) * -1.8;
		}
	}

	// ---------- which project is on screen ----------
	const cases = Array.from(view.querySelectorAll('.case[data-shape]'));
	const fig = document.querySelector('.poster-hud .fig');
	const tag = document.querySelector('.poster-hud .hud-tag');
	let savedFig = null, savedTag = null, active = -2;
	function label(i) {
		if (!fig || !tag) { return; }
		if (i < 0) { fig.textContent = 'Fig. 00'; tag.textContent = ''; return; }
		fig.textContent = 'Fig. ' + String(i + 1).padStart(2, '0') + ' / ' + cases.length;
		const lang = document.documentElement.lang || 'en';
		const h2 = cases[i].querySelector(':scope > [lang="' + lang + '"] h2') || cases[i].querySelector('h2');
		tag.textContent = h2.textContent.split(':')[0].trim();
	}
	function pick() {
		// on phones the scene is a band across the top, so measure from just below it
		const band = window.innerWidth < 768 ? host.offsetHeight : 0;
		const line = band + (window.innerHeight - band) * (band ? 0.3 : 0.45);
		let idx = -1;
		cases.forEach((c, i) => { if (c.getBoundingClientRect().top < line) { idx = i; } });
		// the last sections can't scroll up to the line, so the bottom of the page selects the last one
		const doc = document.documentElement;
		if (window.scrollY > 0 && window.scrollY + window.innerHeight >= doc.scrollHeight - 4) { idx = cases.length - 1; }
		if (idx !== active) {
			active = idx;
			swapTo(idx < 0 ? 'seed' : cases[idx].dataset.shape);
			label(idx);
		}
	}

	// ---------- view on/off ----------
	let on = false;
	function sync() {
		const want = document.body.classList.contains('view-projects');
		if (want === on) { return; }
		on = want;
		host.classList.toggle('is-on', on);
		if (on) {
			if (fig && savedFig === null) { savedFig = fig.textContent; savedTag = tag && tag.textContent; }
			active = -2;
			resize();
			pick();
		} else if (fig && savedFig !== null) {
			fig.textContent = savedFig;
			if (tag) { tag.textContent = savedTag; }
			savedFig = null;
		}
	}
	new MutationObserver(sync).observe(document.body, { attributes: true, attributeFilter: ['class'] });
	document.addEventListener('langchange', () => { if (on) { label(active); } });

	// scrolling spins the model and shakes the reflection a little
	let lastY = window.scrollY, spin = 0;
	window.addEventListener('scroll', () => {
		const dy = window.scrollY - lastY;
		lastY = window.scrollY;
		if (!on) { return; }
		spin += dy * 0.002;
		glitch = Math.min(1, glitch + Math.abs(dy) * 0.002);
		pick();
	}, { passive: true });

	function resize() {
		const w = Math.max(1, host.clientWidth), h = Math.max(1, host.clientHeight);
		renderer.setSize(w, h, false);
		rt.setSize(Math.round(w * dpr), Math.round(h * dpr));
		camera.aspect = w / h;
		camera.updateProjectionMatrix();
		// keep the widest model (about 2.8 units) inside the narrow pane
		const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
		const dist = Math.max(7, 1.75 / (half * camera.aspect));
		const dir = camera.position.clone().sub(controls.target).normalize();
		camera.position.copy(controls.target).addScaledVector(dir, dist);
	}
	window.addEventListener('resize', resize);
	if (window.ResizeObserver) { new ResizeObserver(resize).observe(host); }

	const floorPoint = new THREE.Vector3();
	const t0 = performance.now();
	function frame(now) {
		requestAnimationFrame(frame);
		if (!on) { return; }
		const t = (now - t0) / 1000;
		controls.update();
		spin *= 0.9;
		stage.rotation.y += spin * 0.15;
		animateSwap(now);
		for (const k in cache) { if (cache[k].obj.visible && cache[k].update) { cache[k].update(t); } }
		glitch *= 0.94;

		// where the floor sits on screen, for the reflection fade
		floorPoint.set(controls.target.x, FLOOR, controls.target.z).project(camera);
		reflectUniforms.uFloor.value = floorPoint.y * 0.5 + 0.5;
		reflectUniforms.uTime.value = t;
		reflectUniforms.uGlitch.value = glitch;

		// pass 1: the models flipped under the floor, into the reflection texture
		stage.scale.y = -1;
		renderer.setRenderTarget(rt);
		renderer.clear();
		renderer.render(scene, camera);
		stage.scale.y = 1;
		// pass 2: rippled reflection, then the models on top
		renderer.setRenderTarget(null);
		renderer.clear();
		renderer.render(quadScene, quadCam);
		renderer.render(scene, camera);
	}
	requestAnimationFrame(frame);
	sync();
}

init();
