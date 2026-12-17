import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { GameBridge } from '../../core/types';

export interface StageOptions {
  fov?: number;
  near?: number;
  far?: number;
  exposure?: number;
  bloom?: { strength: number; radius: number; threshold: number };
  background?: THREE.ColorRepresentation;
}

export interface Stage {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  bloom: UnrealBloomPass;
  /** Absolute overlay for DOM HUD (pointer-events none by default). */
  overlay: HTMLDivElement;
  /** Starts the RAF loop. update(dt, time) is skipped while the hub is paused. */
  start: (update: (dt: number, time: number) => void) => void;
  /** Track a disposable for automatic cleanup. */
  track: <T extends { dispose: () => void }>(item: T) => T;
  dispose: () => void;
}

/**
 * Standard 3D stage: DPR ≤ 1.5, ACESFilmic, half-res UnrealBloom with a high threshold,
 * resize observer, pause-aware loop and full cleanup.
 */
export function createStage(container: HTMLElement, bridge: GameBridge, opts: StageOptions = {}): Stage {
  const prevPosition = container.style.position;
  if (!prevPosition || prevPosition === 'static') container.style.position = 'relative';

  const w = Math.max(1, container.clientWidth);
  const h = Math.max(1, container.clientHeight);

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setSize(w, h);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = opts.exposure ?? 1.0;
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  if (opts.background !== undefined) scene.background = new THREE.Color(opts.background);

  const camera = new THREE.PerspectiveCamera(opts.fov ?? 55, w / h, opts.near ?? 0.1, opts.far ?? 600);

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const b = opts.bloom ?? { strength: 0.5, radius: 0.4, threshold: 0.85 };
  const bloom = new UnrealBloomPass(
    new THREE.Vector2(Math.max(1, Math.floor(w / 2)), Math.max(1, Math.floor(h / 2))),
    b.strength,
    b.radius,
    b.threshold,
  );
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  const overlay = document.createElement('div');
  overlay.style.cssText =
    'position:absolute;inset:0;pointer-events:none;z-index:10;overflow:hidden;user-select:none;' +
    "font-family:'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;";
  container.appendChild(overlay);

  const resize = () => {
    const cw = Math.max(1, container.clientWidth);
    const ch = Math.max(1, container.clientHeight);
    renderer.setSize(cw, ch);
    composer.setSize(cw, ch);
    bloom.resolution.set(Math.max(1, Math.floor(cw / 2)), Math.max(1, Math.floor(ch / 2)));
    camera.aspect = cw / ch;
    camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(container);

  const tracked: Array<{ dispose: () => void }> = [];
  let raf = 0;
  let disposed = false;
  let last = performance.now();
  let time = 0;

  return {
    renderer,
    scene,
    camera,
    bloom,
    overlay,
    track: (item) => {
      tracked.push(item);
      return item;
    },
    start: (update) => {
      const loop = (now: number) => {
        if (disposed) return;
        raf = requestAnimationFrame(loop);
        const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
        last = now;
        if (!bridge.isPaused()) {
          time += dt;
          update(dt, time);
        }
        composer.render();
      };
      last = performance.now();
      raf = requestAnimationFrame(loop);
    },
    dispose: () => {
      disposed = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      for (const t of tracked) {
        try {
          t.dispose();
        } catch {
          /* ignore */
        }
      }
      scene.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
        else if (mat) mat.dispose();
      });
      composer.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      overlay.remove();
      if (!prevPosition || prevPosition === 'static') container.style.position = prevPosition;
    },
  };
}

/** Injects a <style> block once (refcounted) and returns a release function. */
export function injectStyle(id: string, css: string): () => void {
  let el = document.getElementById(id) as HTMLStyleElement | null;
  if (!el) {
    el = document.createElement('style');
    el.id = id;
    el.textContent = css;
    el.dataset.refs = '0';
    document.head.appendChild(el);
  }
  el.dataset.refs = String(Number(el.dataset.refs ?? '0') + 1);
  return () => {
    const node = document.getElementById(id) as HTMLStyleElement | null;
    if (!node) return;
    const refs = Number(node.dataset.refs ?? '1') - 1;
    if (refs <= 0) node.remove();
    else node.dataset.refs = String(refs);
  };
}

/** Lightweight toast/callout helper on the overlay. */
export function createToaster(overlay: HTMLElement, className: string) {
  const host = document.createElement('div');
  host.style.cssText =
    'position:absolute;left:50%;top:34%;transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:8px;';
  overlay.appendChild(host);
  return (text: string, variant = '', ms = 1800) => {
    const el = document.createElement('div');
    el.className = `${className} ${variant}`.trim();
    el.textContent = text;
    host.appendChild(el);
    while (host.children.length > 3) host.firstElementChild?.remove();
    window.setTimeout(() => el.remove(), ms);
  };
}

export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const damp = (c: number, t: number, l: number, dt: number) => lerp(c, t, 1 - Math.exp(-l * dt));
