import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function initCursorGlow() {
    const glow = document.querySelector('.cursor-glow');
    if (!glow || prefersReducedMotion) return;

    let mouseX = 0, mouseY = 0;
    let currentX = 0, currentY = 0;

    document.addEventListener('mousemove', (e) => {
        mouseX = e.clientX;
        mouseY = e.clientY;
        glow.classList.add('active');
    });

    document.addEventListener('mouseleave', () => {
        glow.classList.remove('active');
    });

    function animate() {
        currentX += (mouseX - currentX) * 0.15;
        currentY += (mouseY - currentY) * 0.15;
        glow.style.transform = `translate(${currentX - 200}px, ${currentY - 200}px)`;
        requestAnimationFrame(animate);
    }
    animate();
}

function initStatCounters() {
    const stats = document.querySelectorAll('.stat-value[data-target]');
    const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                const el = entry.target;
                const target = parseInt(el.dataset.target, 10);
                let current = 0;
                const duration = 2000;
                const startTime = performance.now();

                function update(time) {
                    const progress = Math.min((time - startTime) / duration, 1);
                    const eased = 1 - Math.pow(1 - progress, 3);
                    current = Math.floor(target * eased);
                    el.textContent = current + (target >= 100 ? '+' : '');
                    if (progress < 1) requestAnimationFrame(update);
                    else el.textContent = target + (target >= 100 ? '+' : '');
                }
                requestAnimationFrame(update);
                observer.unobserve(el);
            }
        });
    }, { threshold: 0.5 });

    stats.forEach(stat => observer.observe(stat));
}

function initMetricCharts() {
    const charts = document.querySelectorAll('.metric-chart');
    charts.forEach(canvas => {
        const ctx = canvas.getContext('2d');
        const width = canvas.width;
        const height = canvas.height;
        const centerX = width / 2;
        const centerY = height / 2;
        const radius = Math.min(width, height) / 2 - 8;

        const value = parseFloat(canvas.nextElementSibling.querySelector('.metric-value').dataset.value);
        const maxValue = value > 10 ? 100 : 5;
        const progress = Math.min(value / maxValue, 1);

        ctx.lineWidth = 6;
        ctx.lineCap = 'round';

        ctx.beginPath();
        ctx.arc(centerX, centerY, radius, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress);
        const gradient = ctx.createLinearGradient(0, 0, width, 0);
        gradient.addColorStop(0, '#00d4aa');
        gradient.addColorStop(1, '#00f5d4');
        ctx.strokeStyle = gradient;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255,255,255,0.06)';
        ctx.stroke();
    });
}

function initTechBars() {
    const bars = document.querySelectorAll('.tech-progress');
    const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.style.animationPlayState = 'running';
                observer.unobserve(entry.target);
            }
        });
    }, { threshold: 0.5 });

    bars.forEach(bar => {
        bar.style.animationPlayState = 'paused';
        observer.observe(bar);
    });
}

class GlassRenderer {
    constructor(canvas, options = {}) {
        this.canvas = canvas;
        this.width = canvas.clientWidth;
        this.height = canvas.clientHeight;
        this.pixelRatio = Math.min(window.devicePixelRatio, 2);

        this.scene = new THREE.Scene();
        this.camera = new THREE.PerspectiveCamera(50, this.width / this.height, 0.1, 100);
        this.camera.position.set(0, 0, 3.5);

        this.renderer = new THREE.WebGLRenderer({
            canvas: this.canvas,
            antialias: true,
            alpha: true,
            preserveDrawingBuffer: false,
            powerPreference: 'high-performance'
        });
        this.renderer.setSize(this.width, this.height);
        this.renderer.setPixelRatio(this.pixelRatio);
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.2;
        this.renderer.outputColorSpace = THREE.SRGBColorSpace;
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

        this.controls = new OrbitControls(this.camera, this.renderer.domElement);
        this.controls.enableDamping = true;
        this.controls.dampingFactor = 0.05;
        this.controls.enablePan = false;
        this.controls.minDistance = 2;
        this.controls.maxDistance = 6;
        this.controls.autoRotate = true;
        this.controls.autoRotateSpeed = 0.3;

        this.clock = new THREE.Clock();
        this.time = 0;
        this.mouse = new THREE.Vector2();
        this.raycaster = new THREE.Raycaster();

        this.glassMesh = null;
        this.envMap = null;
        this.materialType = 'crystal';
        this.envType = 'studio';
        this.isAnimating = true;
        this.ripples = [];

        this.initEnvironment();
        this.initGlassObject();
        this.initLights();
        this.initPostProcessing();
        this.bindEvents();
        this.animate();
    }

    initEnvironment() {
        const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
        pmremGenerator.compileEquirectangularShader();

        this.environments = {
            studio: this.createStudioEnv(pmremGenerator),
            sunset: this.createSunsetEnv(pmremGenerator),
            neon: this.createNeonEnv(pmremGenerator),
            forest: this.createForestEnv(pmremGenerator)
        };

        this.envMap = this.environments.studio;
        this.scene.environment = this.envMap;
        this.scene.background = this.envMap;
    }

    createStudioEnv(pmremGenerator) {
        const scene = new THREE.Scene();
        const lights = [
            { pos: [5, 5, 5], color: 0xffffff, intensity: 3 },
            { pos: [-5, 3, 5], color: 0x00d4aa, intensity: 1.5 },
            { pos: [0, -5, 0], color: 0x00f5d4, intensity: 1 },
            { pos: [5, -3, -5], color: 0xffffff, intensity: 1 }
        ];
        lights.forEach(l => {
            const light = new THREE.DirectionalLight(l.color, l.intensity);
            light.position.set(...l.pos);
            scene.add(light);
        });
        return pmremGenerator.fromScene(scene).texture;
    }

    createSunsetEnv(pmremGenerator) {
        const scene = new THREE.Scene();
        const lights = [
            { pos: [10, 2, 0], color: 0xff6b35, intensity: 4 },
            { pos: [-5, 5, 5], color: 0xffd700, intensity: 2 },
            { pos: [0, -3, 0], color: 0xff8c42, intensity: 1.5 }
        ];
        lights.forEach(l => {
            const light = new THREE.DirectionalLight(l.color, l.intensity);
            light.position.set(...l.pos);
            scene.add(light);
        });
        return pmremGenerator.fromScene(scene).texture;
    }

    createNeonEnv(pmremGenerator) {
        const scene = new THREE.Scene();
        const lights = [
            { pos: [5, 3, 5], color: 0x00ffff, intensity: 3 },
            { pos: [-5, 3, -5], color: 0xff00ff, intensity: 3 },
            { pos: [0, -5, 0], color: 0xffff00, intensity: 2 },
            { pos: [5, -3, 5], color: 0xff0080, intensity: 1.5 }
        ];
        lights.forEach(l => {
            const light = new THREE.DirectionalLight(l.color, l.intensity);
            light.position.set(...l.pos);
            scene.add(light);
        });
        return pmremGenerator.fromScene(scene).texture;
    }

    createForestEnv(pmremGenerator) {
        const scene = new THREE.Scene();
        const lights = [
            { pos: [0, 10, 0], color: 0x8fbc8f, intensity: 2 },
            { pos: [5, 5, 5], color: 0x228b22, intensity: 1.5 },
            { pos: [-5, 3, -5], color: 0x3cb371, intensity: 1 }
        ];
        lights.forEach(l => {
            const light = new THREE.DirectionalLight(l.color, l.intensity);
            light.position.set(...l.pos);
            scene.add(light);
        });
        return pmremGenerator.fromScene(scene).texture;
    }

    setEnvironment(type) {
        if (this.environments[type]) {
            this.envMap = this.environments[type];
            this.scene.environment = this.envMap;
            this.scene.background = this.envMap;
            this.updateGlassMaterial();
        }
    }

    initGlassObject() {
        const geometry = new THREE.IcosahedronGeometry(1.2, 64);
        const positions = geometry.attributes.position;
        const displacement = new Float32Array(positions.count * 3);
        for (let i = 0; i < positions.count; i++) {
            const x = positions.getX(i);
            const y = positions.getY(i);
            const z = positions.getZ(i);
            const len = Math.sqrt(x * x + y * y + z * z);
            displacement[i * 3] = x / len * 0.02;
            displacement[i * 3 + 1] = y / len * 0.02;
            displacement[i * 3 + 2] = z / len * 0.02;
        }
        geometry.setAttribute('displacement', new THREE.BufferAttribute(displacement, 3));

        this.glassMaterial = this.createGlassMaterial();
        this.glassMesh = new THREE.Mesh(geometry, this.glassMaterial);
        this.glassMesh.castShadow = true;
        this.glassMesh.receiveShadow = true;
        this.scene.add(this.glassMesh);

        this.innerGeometry = new THREE.IcosahedronGeometry(1.15, 32);
        this.innerMaterial = new THREE.MeshPhysicalMaterial({
            color: 0x00d4aa,
            metalness: 0,
            roughness: 0.1,
            transmission: 0.9,
            thickness: 0.1,
            transparent: true,
            opacity: 0.3,
            side: THREE.BackSide,
            envMapIntensity: 0.5
        });
        this.innerMesh = new THREE.Mesh(this.innerGeometry, this.innerMaterial);
        this.scene.add(this.innerMesh);

        this.causticGeometry = new THREE.RingGeometry(1.5, 3, 64, 1, 0, Math.PI * 2);
        this.causticMaterial = new THREE.MeshBasicMaterial({
            color: 0x00d4aa,
            transparent: true,
            opacity: 0.08,
            side: THREE.DoubleSide,
            blending: THREE.AdditiveBlending
        });
        this.causticMesh = new THREE.Mesh(this.causticGeometry, this.causticMaterial);
        this.causticMesh.rotation.x = -Math.PI / 2;
        this.scene.add(this.causticMesh);

        this.particles = this.createParticles();
        this.scene.add(this.particles);
    }

    createGlassMaterial() {
        const uniforms = {
            uTime: { value: 0 },
            uMouse: { value: new THREE.Vector2() },
            uRipples: { value: [] },
            uRippleCount: { value: 0 }
        };

        return new THREE.MeshPhysicalMaterial({
            color: 0xffffff,
            metalness: 0,
            roughness: 0,
            transmission: 1,
            thickness: 0.5,
            ior: 1.52,
            clearcoat: 1,
            clearcoatRoughness: 0,
            envMapIntensity: 1.5,
            transparent: true,
            opacity: 1,
            side: THREE.DoubleSide,
            flatShading: false,
            onBeforeCompile: (shader) => {
                shader.uniforms.uTime = uniforms.uTime;
                shader.uniforms.uMouse = uniforms.uMouse;
                shader.vertexShader = `
                    varying vec3 vWorldPosition;
                    varying vec3 vWorldNormal;
                    varying vec2 vUv;
                    attribute vec3 displacement;
                    ${shader.vertexShader}
                `.replace(
                    '#include <begin_vertex>',
                    `
                    vec3 transformed = position + displacement * sin(uTime * 0.5 + position.x * 5.0) * 0.01;
                    vUv = uv;
                    `
                ).replace(
                    '#include <worldpos_vertex>',
                    `
                    vWorldPosition = (modelMatrix * vec4(transformed, 1.0)).xyz;
                    vWorldNormal = normalize((modelMatrix * vec4(normal, 0.0)).xyz);
                    `
                );
                shader.fragmentShader = `
                    varying vec3 vWorldPosition;
                    varying vec3 vWorldNormal;
                    varying vec2 vUv;
                    uniform float uTime;
                    uniform vec2 uMouse;
                    ${shader.fragmentShader}
                `.replace(
                    '#include <dithering_fragment>',
                    `
                    float fresnel = pow(1.0 - abs(dot(normalize(vWorldNormal), normalize(cameraPosition - vWorldPosition))), 3.0);
                    float iridescence = sin(vWorldPosition.y * 10.0 + uTime) * 0.5 + 0.5;
                    vec3 iridescenceColor = mix(vec3(0.0, 0.8, 0.6), vec3(0.0, 1.0, 0.9), iridescence);
                    gl_FragColor.rgb += fresnel * iridescenceColor * 0.3;
                    gl_FragColor.rgb += fresnel * 0.2;
                    `
                );
                this.glassMaterial.userData.shader = shader;
            }
        });
    }

    updateGlassMaterial() {
        const materials = {
            crystal: {
                color: 0xffffff,
                transmission: 1,
                thickness: 0.5,
                ior: 1.52,
                clearcoat: 1,
                roughness: 0,
                metalness: 0
            },
            frosted: {
                color: 0xf0f0f0,
                transmission: 0.7,
                thickness: 0.8,
                ior: 1.45,
                clearcoat: 0.3,
                roughness: 0.4,
                metalness: 0
            },
            iridescent: {
                color: 0xffffff,
                transmission: 0.95,
                thickness: 0.4,
                ior: 1.6,
                clearcoat: 1,
                roughness: 0,
                metalness: 0
            },
            dichroic: {
                color: 0xffffff,
                transmission: 0.9,
                thickness: 0.3,
                ior: 1.7,
                clearcoat: 1,
                roughness: 0,
                metalness: 0
            }
        };

        const props = materials[this.materialType] || materials.crystal;
        Object.assign(this.glassMaterial, props);
        this.glassMaterial.needsUpdate = true;
    }

    setMaterial(type) {
        this.materialType = type;
        this.updateGlassMaterial();
    }

    createParticles() {
        const count = 500;
        const geometry = new THREE.BufferGeometry();
        const positions = new Float32Array(count * 3);
        const sizes = new Float32Array(count);
        const alphas = new Float32Array(count);
        const speeds = new Float32Array(count);

        for (let i = 0; i < count; i++) {
            const radius = 2 + Math.random() * 3;
            const theta = Math.random() * Math.PI * 2;
            const phi = Math.acos(2 * Math.random() - 1);
            positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
            positions[i * 3 + 1] = radius * Math.sin(phi) * Math.sin(theta);
            positions[i * 3 + 2] = radius * Math.cos(phi);
            sizes[i] = Math.random() * 2 + 0.5;
            alphas[i] = Math.random() * 0.5 + 0.1;
            speeds[i] = Math.random() * 0.5 + 0.2;
        }

        geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geometry.setAttribute('size', new THREE.BufferAttribute(sizes, 1));
        geometry.setAttribute('alpha', new THREE.BufferAttribute(alphas, 1));
        geometry.setAttribute('speed', new THREE.BufferAttribute(speeds, 1));

        const material = new THREE.PointsMaterial({
            color: 0x00d4aa,
            size: 1,
            transparent: true,
            opacity: 0.6,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            vertexColors: false
        });

        const particles = new THREE.Points(geometry, material);
        particles.userData.speeds = speeds;
        return particles;
    }

    initLights() {
        this.ambientLight = new THREE.AmbientLight(0xffffff, 0.5);
        this.scene.add(this.ambientLight);

        this.keyLight = new THREE.DirectionalLight(0xffffff, 2);
        this.keyLight.position.set(5, 5, 5);
        this.keyLight.castShadow = true;
        this.keyLight.shadow.mapSize.width = 1024;
        this.keyLight.shadow.mapSize.height = 1024;
        this.keyLight.shadow.camera.near = 0.5;
        this.keyLight.shadow.camera.far = 20;
        this.keyLight.shadow.camera.left = -5;
        this.keyLight.shadow.camera.right = 5;
        this.keyLight.shadow.camera.top = 5;
        this.keyLight.shadow.camera.bottom = -5;
        this.scene.add(this.keyLight);

        this.fillLight = new THREE.DirectionalLight(0x00d4aa, 1);
        this.fillLight.position.set(-5, 3, 5);
        this.scene.add(this.fillLight);

        this.rimLight = new THREE.DirectionalLight(0x00f5d4, 1.5);
        this.rimLight.position.set(0, -5, -5);
        this.scene.add(this.rimLight);

        this.pointLights = [];
        for (let i = 0; i < 3; i++) {
            const light = new THREE.PointLight(0x00d4aa, 0.5, 10);
            light.position.set(
                Math.cos(i * Math.PI * 2 / 3) * 3,
                Math.sin(i * Math.PI * 2 / 3) * 2,
                Math.sin(i * Math.PI * 2 / 3) * 3
            );
            this.scene.add(light);
            this.pointLights.push(light);
        }
    }

    initPostProcessing() {
        this.composer = null;
        this.renderTarget = new THREE.WebGLRenderTarget(this.width * this.pixelRatio, this.height * this.pixelRatio, {
            minFilter: THREE.LinearFilter,
            magFilter: THREE.LinearFilter,
            format: THREE.RGBAFormat,
            type: THREE.HalfFloatType
        });
    }

    bindEvents() {
        this.resizeHandler = () => this.onResize();
        window.addEventListener('resize', this.resizeHandler);

        this.canvas.addEventListener('mousemove', (e) => this.onMouseMove(e));
        this.canvas.addEventListener('click', (e) => this.onClick(e));
        this.canvas.addEventListener('wheel', (e) => this.onWheel(e), { passive: false });

        document.addEventListener('keydown', (e) => {
            if (e.code === 'Space') {
                e.preventDefault();
                this.toggleAnimation();
            }
        });

        const materialSelect = document.getElementById('material-select');
        if (materialSelect) {
            materialSelect.addEventListener('change', (e) => this.setMaterial(e.target.value));
        }

        const envSelect = document.getElementById('env-select');
        if (envSelect) {
            envSelect.addEventListener('change', (e) => this.setEnvironment(e.target.value));
        }

        const resetBtn = document.getElementById('reset-camera');
        if (resetBtn) {
            resetBtn.addEventListener('click', () => this.resetCamera());
        }

        const toggleBtn = document.getElementById('toggle-animation');
        if (toggleBtn) {
            toggleBtn.addEventListener('click', () => this.toggleAnimation());
        }
    }

    onResize() {
        this.width = this.canvas.clientWidth;
        this.height = this.canvas.clientHeight;
        this.camera.aspect = this.width / this.height;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(this.width, this.height);
        this.renderTarget.setSize(this.width * this.pixelRatio, this.height * this.pixelRatio);
    }

    onMouseMove(e) {
        const rect = this.canvas.getBoundingClientRect();
        this.mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        this.mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

        if (this.glassMaterial.userData.shader) {
            this.glassMaterial.userData.shader.uniforms.uMouse.value.set(this.mouse.x, this.mouse.y);
        }
    }

    onClick(e) {
        const rect = this.canvas.getBoundingClientRect();
        const x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        const y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

        this.raycaster.setFromCamera(new THREE.Vector2(x, y), this.camera);
        const intersects = this.raycaster.intersectObject(this.glassMesh);

        if (intersects.length > 0) {
            const point = intersects[0].point.clone();
            this.createRipple(point);
        }
    }

    createRipple(position) {
        this.ripples.push({
            position: position.clone(),
            time: this.time,
            radius: 0,
            maxRadius: 2,
            speed: 3
        });

        if (this.ripples.length > 10) this.ripples.shift();
    }

    onWheel(e) {
        e.preventDefault();
        this.controls.dolly(e.deltaY > 0 ? 1.1 : 0.9);
    }

    resetCamera() {
        this.camera.position.set(0, 0, 3.5);
        this.controls.target.set(0, 0, 0);
        this.controls.update();
    }

    toggleAnimation() {
        this.isAnimating = !this.isAnimating;
        this.controls.autoRotate = this.isAnimating;
        const toggleBtn = document.getElementById('toggle-animation');
        if (toggleBtn) {
            toggleBtn.setAttribute('aria-pressed', this.isAnimating);
            toggleBtn.querySelector('svg').style.display = this.isAnimating ? 'block' : 'none';
        }
    }

    updateRipples(delta) {
        this.ripples = this.ripples.filter(ripple => {
            ripple.radius += ripple.speed * delta;
            return ripple.radius < ripple.maxRadius;
        });

        if (this.glassMaterial.userData.shader) {
            const rippleData = this.ripples.map(r => [r.position.x, r.position.y, r.position.z, r.radius, this.time - r.time]).flat();
            this.glassMaterial.userData.shader.uniforms.uRipples.value = rippleData;
            this.glassMaterial.userData.shader.uniforms.uRippleCount.value = this.ripples.length;
        }
    }

    animate() {
        requestAnimationFrame(() => this.animate());

        const delta = this.clock.getDelta();
        this.time += delta;

        if (this.glassMaterial.userData.shader) {
            this.glassMaterial.userData.shader.uniforms.uTime.value = this.time;
        }

        if (this.glassMesh) {
            this.glassMesh.rotation.y += delta * 0.1;
            this.glassMesh.rotation.x += delta * 0.05;
        }

        if (this.innerMesh) {
            this.innerMesh.rotation.y = this.glassMesh.rotation.y;
            this.innerMesh.rotation.x = this.glassMesh.rotation.x;
        }

        if (this.causticMesh) {
            this.causticMesh.rotation.z += delta * 0.2;
            this.causticMesh.material.opacity = 0.08 + Math.sin(this.time * 2) * 0.02;
        }

        if (this.particles) {
            this.particles.rotation.y += delta * 0.02;
            const positions = this.particles.geometry.attributes.position.array;
            const speeds = this.particles.userData.speeds;
            for (let i = 0; i < positions.length; i += 3) {
                positions[i + 1] += Math.sin(this.time * speeds[i / 3] + i) * 0.001;
            }
            this.particles.geometry.attributes.position.needsUpdate = true;
        }

        this.pointLights.forEach((light, i) => {
            light.position.x = Math.cos(this.time + i * 2) * 3;
            light.position.z = Math.sin(this.time + i * 2) * 3;
            light.intensity = 0.5 + Math.sin(this.time * 2 + i) * 0.3;
        });

        this.updateRipples(delta);
        this.controls.update();

        this.renderer.render(this.scene, this.camera);
    }

    dispose() {
        window.removeEventListener('resize', this.resizeHandler);
        this.renderer.dispose();
        this.renderTarget.dispose();
        this.scene.traverse(obj => {
            if (obj.geometry) obj.geometry.dispose();
            if (obj.material) {
                if (Array.isArray(obj.material)) {
                    obj.material.forEach(m => m.dispose());
                } else {
                    obj.material.dispose();
                }
            }
        });
    }
}

function initShowcaseCanvas() {
    const canvas = document.getElementById('showcase-canvas');
    if (!canvas) return;

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setSize(canvas.clientWidth, canvas.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(50, canvas.clientWidth / canvas.clientHeight, 0.1, 100);
    camera.position.z = 3;

    const geometry = new THREE.TorusKnotGeometry(0.6, 0.2, 128, 32);
    const material = new THREE.MeshPhysicalMaterial({
        color: 0x00d4aa,
        metalness: 0,
        roughness: 0,
        transmission: 0.9,
        thickness: 0.3,
        clearcoat: 1,
        clearcoatRoughness: 0,
        ior: 1.5,
        envMapIntensity: 1.5
    });

    const mesh = new THREE.Mesh(geometry, material);
    scene.add(mesh);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene();
    const lights = [
        { pos: [5, 5, 5], color: 0xffffff, intensity: 2 },
        { pos: [-5, 3, 5], color: 0x00d4aa, intensity: 1 },
        { pos: [0, -5, 0], color: 0x00f5d4, intensity: 0.5 }
    ];
    lights.forEach(l => {
        const light = new THREE.DirectionalLight(l.color, l.intensity);
        light.position.set(...l.pos);
        envScene.add(light);
    });
    const envMap = pmremGenerator.fromScene(envScene).texture;
    scene.environment = envMap;
    material.envMap = envMap;

    const clock = new THREE.Clock();

    function animate() {
        requestAnimationFrame(animate);
        const delta = clock.getDelta();
        mesh.rotation.x += delta * 0.3;
        mesh.rotation.y += delta * 0.2;
        renderer.render(scene, camera);
    }
    animate();

    const resizeObserver = new ResizeObserver(entries => {
        for (const entry of entries) {
            const width = entry.contentRect.width;
            const height = entry.contentRect.height;
            renderer.setSize(width, height);
            camera.aspect = width / height;
            camera.updateProjectionMatrix();
        }
    });
    resizeObserver.observe(canvas);
}

function initSmoothScroll() {
    document.querySelectorAll('a[href^="#"]').forEach(anchor => {
        anchor.addEventListener('click', function(e) {
            e.preventDefault();
            const target = document.querySelector(this.getAttribute('href'));
            if (target) {
                const header = document.querySelector('.header');
                const offset = header ? header.offsetHeight : 0;
                const targetPosition = target.getBoundingClientRect().top + window.pageYOffset - offset;
                window.scrollTo({ top: targetPosition, behavior: 'smooth' });
            }
        });
    });
}

function initScrollAnimations() {
    const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.style.opacity = '1';
                entry.target.style.transform = 'translateY(0)';
            }
        });
    }, { threshold: 0.1, rootMargin: '0px 0px -50px 0px' });

    document.querySelectorAll('.feature-card, .showcase-content, .demo-info, .cta-text, .cta-visual').forEach(el => {
        el.style.opacity = '0';
        el.style.transform = 'translateY(30px)';
        el.style.transition = 'opacity 0.6s ease, transform 0.6s ease';
        observer.observe(el);
    });
}

function initHeaderScroll() {
    const header = document.querySelector('.header');
    let lastScroll = 0;

    window.addEventListener('scroll', () => {
        const currentScroll = window.pageYOffset;
        if (currentScroll > 100) {
            header.style.background = 'rgba(10, 10, 15, 0.95)';
            header.style.borderBottomColor = 'rgba(255, 255, 255, 0.1)';
            if (currentScroll > lastScroll && currentScroll > 200) {
                header.style.transform = 'translateY(-100%)';
            } else {
                header.style.transform = 'translateY(0)';
            }
        } else {
            header.style.background = 'rgba(10, 10, 15, 0.8)';
            header.style.borderBottomColor = 'rgba(255, 255, 255, 0.08)';
            header.style.transform = 'translateY(0)';
        }
        lastScroll = currentScroll;
    }, { passive: true });
}

function init() {
    initCursorGlow();
    initStatCounters();
    initMetricCharts();
    initTechBars();
    initSmoothScroll();
    initScrollAnimations();
    initHeaderScroll();
    initShowcaseCanvas();

    const demoCanvas = document.getElementById('demo-canvas');
    if (demoCanvas) {
        new GlassRenderer(demoCanvas);
    }

    const heroCanvas = document.getElementById('webgl-canvas');
    if (heroCanvas) {
        initHeroWebGL(heroCanvas);
    }
}

function initHeroWebGL(canvas) {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 100);
    camera.position.z = 5;

    const geometries = [
        new THREE.IcosahedronGeometry(0.5, 8),
        new THREE.OctahedronGeometry(0.4, 4),
        new THREE.TetrahedronGeometry(0.3, 2)
    ];

    const meshes = [];
    for (let i = 0; i < 30; i++) {
        const geo = geometries[Math.floor(Math.random() * geometries.length)];
        const mat = new THREE.MeshPhysicalMaterial({
            color: new THREE.Color().setHSL(0.5 + Math.random() * 0.1, 1, 0.5),
            metalness: 0,
            roughness: 0,
            transmission: 0.8,
            thickness: 0.2,
            clearcoat: 1,
            clearcoatRoughness: 0,
            envMapIntensity: 1,
            transparent: true,
            opacity: 0.6
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(
            (Math.random() - 0.5) * 10,
            (Math.random() - 0.5) * 10,
            (Math.random() - 0.5) * 10 - 5
        );
        mesh.rotation.set(
            Math.random() * Math.PI,
            Math.random() * Math.PI,
            Math.random() * Math.PI
        );
        mesh.userData = {
            velocity: new THREE.Vector3(
                (Math.random() - 0.5) * 0.5,
                (Math.random() - 0.5) * 0.5,
                (Math.random() - 0.5) * 0.5
            ),
            rotationSpeed: new THREE.Vector3(
                (Math.random() - 0.5) * 0.5,
                (Math.random() - 0.5) * 0.5,
                (Math.random() - 0.5) * 0.5
            )
        };
        scene.add(mesh);
        meshes.push(mesh);
    }

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene();
    const light = new THREE.DirectionalLight(0xffffff, 1);
    light.position.set(5, 5, 5);
    envScene.add(light);
    const envMap = pmremGenerator.fromScene(envScene).texture;
    scene.environment = envMap;

    const clock = new THREE.Clock();

    function animate() {
        requestAnimationFrame(animate);
        const delta = clock.getDelta();
        const time = clock.getElapsedTime();

        meshes.forEach(mesh => {
            mesh.position.addScaledVector(mesh.userData.velocity, delta * 60);
            mesh.rotation.x += mesh.userData.rotationSpeed.x * delta;
            mesh.rotation.y += mesh.userData.rotationSpeed.y * delta;
            mesh.rotation.z += mesh.userData.rotationSpeed.z * delta;

            mesh.position.y += Math.sin(time * 0.5 + mesh.position.x) * 0.002;
            mesh.position.x += Math.cos(time * 0.3 + mesh.position.z) * 0.002;

            if (mesh.position.x > 6) mesh.position.x = -6;
            if (mesh.position.x < -6) mesh.position.x = 6;
            if (mesh.position.y > 6) mesh.position.y = -6;
            if (mesh.position.y < -6) mesh.position.y = 6;
            if (mesh.position.z > -2) mesh.position.z = -8;
            if (mesh.position.z < -8) mesh.position.z = -2;
        });

        camera.position.x = Math.sin(time * 0.1) * 0.5;
        camera.position.y = Math.cos(time * 0.1) * 0.3;
        camera.lookAt(0, 0, -5);

        renderer.render(scene, camera);
    }
    animate();

    window.addEventListener('resize', () => {
        renderer.setSize(window.innerWidth, window.innerHeight);
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
    });
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
} else {
    init();
}