/* ============================================================================
 LSAF · 3D Hero Scene (three.js r128) · DARK CINEMATIC THEME
 Luminous gold and green wireframes on the deep-green hero.
 ============================================================================ */
(function () {
 "use strict";
 if (typeof THREE === "undefined") return;
 var canvas = document.querySelector(".fx-canvas");
 if (!canvas) return;
 var hero = canvas.parentElement;
 var prm = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
 if (prm) return;

 var scene = new THREE.Scene();
 var camera = new THREE.PerspectiveCamera(55, window.innerWidth/window.innerHeight, 0.1, 2200);
 camera.position.set(0, 0, 160);

 var renderer = new THREE.WebGLRenderer({canvas: canvas, antialias: true, alpha: true, powerPreference: "high-performance"});
 renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.8));
 renderer.setSize(window.innerWidth, window.innerHeight);
 renderer.setClearColor(0x000000, 0);

 // Subtle mint fog so distant elements fade into the page
 scene.fog = new THREE.Fog(0x0a3322, 220, 760);

 /* CENTRAL FORM, deep green wireframes (subtle) */
 var ico1 = new THREE.IcosahedronGeometry(28, 1);
 var ico1Mat = new THREE.LineBasicMaterial({color: 0xd9b54a, transparent: true, opacity: 0.5});
 var ico1Wire = new THREE.WireframeGeometry(ico1);
 var icoMesh1 = new THREE.LineSegments(ico1Wire, ico1Mat);
 scene.add(icoMesh1);

 var ico2 = new THREE.IcosahedronGeometry(22, 0);
 var ico2Mat = new THREE.LineBasicMaterial({color: 0x4fbd85, transparent: true, opacity: 0.4});
 var ico2Wire = new THREE.WireframeGeometry(ico2);
 var icoMesh2 = new THREE.LineSegments(ico2Wire, ico2Mat);
 scene.add(icoMesh2);

 // Inner soft green sphere (low opacity, blends into white)
 var glowSphere = new THREE.Mesh(
 new THREE.SphereGeometry(14, 24, 24),
 new THREE.MeshBasicMaterial({color: 0x2da76e, transparent: true, opacity: 0.08})
 );
 scene.add(glowSphere);

 /* ORBIT RINGS */
 var ring = new THREE.Mesh(
 new THREE.TorusGeometry(60, 0.18, 8, 120),
 new THREE.MeshBasicMaterial({color: 0x2da76e, transparent: true, opacity: 0.22})
 );
 ring.rotation.x = Math.PI / 2.3;
 scene.add(ring);

 var ring2 = new THREE.Mesh(
 new THREE.TorusGeometry(85, 0.1, 8, 140),
 new THREE.MeshBasicMaterial({color: 0x4fbd85, transparent: true, opacity: 0.18})
 );
 ring2.rotation.x = Math.PI / 2.7;
 ring2.rotation.y = Math.PI / 4;
 scene.add(ring2);

 /* ORBITING SATELLITES, small green octahedrons */
 var satellites = [];
 var satGroup = new THREE.Group();
 scene.add(satGroup);
 var SAT_COLORS = [0x4fbd85, 0x6fd2a0, 0x2da76e, 0xd9b54a, 0x4fbd85];
 for (var s = 0; s < 5; s++) {
 var satWire = new THREE.WireframeGeometry(new THREE.OctahedronGeometry(2.2 + Math.random()*1.6, 0));
 var sat = new THREE.LineSegments(
 satWire,
 new THREE.LineBasicMaterial({color: SAT_COLORS[s], transparent: true, opacity: 0.6})
 );
 var ang = (s/5) * Math.PI * 2;
 var rad = 56 + Math.random()*30;
 sat.position.set(Math.cos(ang)*rad, (Math.random()-.5)*16, Math.sin(ang)*rad);
 sat.userData = {angle: ang, radius: rad, speed: 0.0008 + Math.random()*0.001, yOff: Math.random()*Math.PI*2};
 satGroup.add(sat);
 satellites.push(sat);
 }

 /* PARTICLE LAYERS, deep green dots, low opacity */
 function makeParticles(count, range, color, size, opacity) {
 var positions = new Float32Array(count * 3);
 for (var i = 0; i < count; i++) {
 positions[i*3] = (Math.random()-0.5) * range;
 positions[i*3+1] = (Math.random()-0.5) * range;
 positions[i*3+2] = (Math.random()-0.5) * range;
 }
 var geo = new THREE.BufferGeometry();
 geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
 var mat = new THREE.PointsMaterial({color: color, size: size, transparent: true, opacity: opacity, sizeAttenuation: true, depthWrite: false});
 return new THREE.Points(geo, mat);
 }
 var pFar = makeParticles(500, 1400, 0x9adfbe, 1.2, 0.4);
 var pMid = makeParticles(250, 700, 0x6fd2a0, 1.4, 0.45);
 var pNear = makeParticles(100, 300, 0xe3c77a, 1.0, 0.5);
 scene.add(pFar); scene.add(pMid); scene.add(pNear);

 /* MOUSE / SCROLL */
 var mouseX = 0, mouseY = 0, tx = 0, ty = 0;
 window.addEventListener("mousemove", function (e) {
 mouseX = (e.clientX / window.innerWidth) * 2 - 1;
 mouseY = (e.clientY / window.innerHeight) * 2 - 1;
 }, {passive: true});
 var scrollY = 0;
 window.addEventListener("scroll", function () {
 scrollY = window.scrollY || window.pageYOffset || 0;
 }, {passive: true});

 function resize() {
 var w = window.innerWidth, h = window.innerHeight;
 camera.aspect = w / h;
 camera.updateProjectionMatrix();
 renderer.setSize(w, h);
 }
 window.addEventListener("resize", resize);

 var clock = new THREE.Clock();
 var running = true;
 document.addEventListener("visibilitychange", function () {
 var wasRunning = running;
 running = !document.hidden;
 if (running && !wasRunning) { clock.getDelta(); animate(); }
 });
 function animate() {
 if (!running) return;
 requestAnimationFrame(animate);
 var t = clock.getElapsedTime();
 tx += (mouseX - tx) * 0.04;
 ty += (mouseY - ty) * 0.04;
 var heroH = hero ? hero.offsetHeight : window.innerHeight;
 var prog = Math.min(scrollY / Math.max(heroH, 1), 1.4);

 icoMesh1.rotation.x = t * 0.18;
 icoMesh1.rotation.y = t * 0.13;
 icoMesh2.rotation.x = -t * 0.21;
 icoMesh2.rotation.y = -t * 0.16;
 icoMesh2.rotation.z = t * 0.08;
 var pulse = 1 + Math.sin(t * 1.1) * 0.04;
 icoMesh1.scale.set(pulse, pulse, pulse);
 glowSphere.scale.set(pulse * 1.05, pulse * 1.05, pulse * 1.05);
 glowSphere.material.opacity = 0.05 + Math.sin(t * 1.4) * 0.03;

 ring.rotation.z = t * 0.05;
 ring2.rotation.z = -t * 0.07;

 satellites.forEach(function (m) {
 m.userData.angle += m.userData.speed * 60;
 m.position.x = Math.cos(m.userData.angle) * m.userData.radius;
 m.position.z = Math.sin(m.userData.angle) * m.userData.radius;
 m.position.y = Math.sin(t * 0.8 + m.userData.yOff) * 12;
 m.rotation.x += 0.01;
 m.rotation.y += 0.013;
 });

 pFar.rotation.y = t * 0.012;
 pMid.rotation.y = -t * 0.018;
 pNear.rotation.y = t * 0.025;
 pNear.rotation.x = Math.sin(t * 0.3) * 0.1;

 camera.position.x += (tx * 28 - camera.position.x) * 0.05;
 camera.position.y += (-ty * 18 - camera.position.y) * 0.05;
 camera.position.z = 160 + prog * 80;
 camera.lookAt(0, 0, 0);

 // Fade scene out as user scrolls past hero
 var fadeOut = Math.max(0, 1 - prog * 1.4);
 ico1Mat.opacity = 0.22 * fadeOut;
 ico2Mat.opacity = 0.18 * fadeOut;
 ring.material.opacity = 0.16 * fadeOut;
 ring2.material.opacity = 0.13 * fadeOut;

 renderer.render(scene, camera);
 }
 animate();
})();
