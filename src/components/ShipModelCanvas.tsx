import { useTranslation } from 'react-i18next';
import { useEffect, useLayoutEffect, useRef, useImperativeHandle, type Ref } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import type { ShipModelAsset } from '../lib/ship-models';
import { LocalizedError, type CatalogueText } from '../lib/localized-text';

export type ModelControls = { reset: () => void; zoom: (factor: number) => void };
/** A mesh, typed with its geometry and materials (`instanceof` alone narrows to `Mesh<any>`). */
const isMesh = (node: THREE.Object3D): node is THREE.Mesh => node instanceof THREE.Mesh;
function disposeModel(model: THREE.Object3D) {
  model.traverse((node) => {
    if (!isMesh(node)) return;
    node.geometry.dispose();
    for (const material of Array.isArray(node.material) ? node.material : [node.material]) {
      for (const value of Object.values(material))
        if (value instanceof THREE.Texture) value.dispose();
      material.dispose();
    }
  });
}
// WHY: default export because it is loaded with React.lazy, which needs one.
export default function ShipModelCanvas({
  asset,
  spinning,
  onReady,
  onError,
  ref,
}: {
  asset: ShipModelAsset;
  spinning: boolean;
  onReady: () => void;
  onError: (message: CatalogueText | string) => void;
  ref?: Ref<ModelControls>;
}) {
  const { t: l10n } = useTranslation('commander');
  const host = useRef<HTMLDivElement>(null);
  const canvasLabel = l10n('shipModelCanvas.accessible.rotatableModel');
  const label = useRef(canvasLabel);
  useLayoutEffect(() => {
    label.current = canvasLabel;
    host.current?.querySelector('canvas')?.setAttribute('aria-label', canvasLabel);
  }, [canvasLabel]);
  const actions = useRef<ModelControls>({ reset: () => {}, zoom: () => {} });
  const spin = useRef(spinning);
  useLayoutEffect(() => {
    spin.current = spinning;
  }, [spinning]);
  const wake = useRef(() => {});
  useEffect(() => {
    wake.current();
  }, [spinning]);
  useImperativeHandle(
    ref,
    () => ({
      reset: () => actions.current.reset(),
      zoom: (factor) => actions.current.zoom(factor),
    }),
    [],
  );
  useEffect(() => {
    const container = host.current;
    if (!container) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      onError({ key: 'commander:shipModel.error.webglUnavailable' });
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.setAttribute('aria-label', label.current);
    renderer.domElement.setAttribute('role', 'img');
    container.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, 1, 0.01, 100);
    const position = new THREE.Vector3(3.2, 2.4, 4.2);
    camera.position.copy(position);
    scene.add(new THREE.HemisphereLight(0xcdefff, 0x435b73, 2.5));
    const key = new THREE.DirectionalLight(0xffe1be, 3.5);
    key.position.set(3, 5, 4);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x42c4ff, 3);
    rim.position.set(-4, 1, -3);
    scene.add(rim);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enablePan = false;
    controls.minDistance = 2;
    controls.maxDistance = 12;
    controls.autoRotateSpeed = 1;
    let disposed = false,
      visible = true,
      loaded = false,
      frame = 0;
    let model: THREE.Object3D | undefined;
    let lastFrame = performance.now();
    const draw = (now: number) => {
      frame = 0;
      if (disposed || !visible || document.hidden) return;
      controls.autoRotate = spin.current && loaded;
      controls.update(Math.min((now - lastFrame) / 1000, 0.05));
      lastFrame = now;
      renderer.render(scene, camera);
      if (controls.autoRotate) requestDraw();
    };
    const requestDraw = () => {
      if (!disposed && !frame && visible && !document.hidden) frame = requestAnimationFrame(draw);
    };
    wake.current = requestDraw;
    const resize = () => {
      const width = container.clientWidth,
        height = container.clientHeight;
      if (!width || !height) return;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
      requestDraw();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(container);
    const intersection = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      requestDraw();
    });
    intersection.observe(container);
    const visibility = () => {
      lastFrame = performance.now();
      requestDraw();
    };
    document.addEventListener('visibilitychange', visibility);
    controls.addEventListener('change', requestDraw);
    controls.addEventListener('start', requestDraw);
    const zoom = (factor: number) => {
      camera.position.multiplyScalar(factor);
      controls.update();
      requestDraw();
    };
    actions.current = {
      reset: () => {
        camera.position.copy(position);
        controls.target.set(0, 0, 0);
        controls.update();
        requestDraw();
      },
      zoom,
    };
    const keyboard = (event: KeyboardEvent) => {
      if (
        !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', '+', '=', '-', 'Home'].includes(
          event.key,
        )
      )
        return;
      event.preventDefault();
      if (event.key === 'Home') actions.current.reset();
      else if (event.key === '+' || event.key === '=') zoom(0.9);
      else if (event.key === '-') zoom(1.1);
      else {
        const axis =
          event.key === 'ArrowUp' || event.key === 'ArrowDown'
            ? new THREE.Vector3().setFromMatrixColumn(camera.matrix, 0)
            : new THREE.Vector3(0, 1, 0);
        camera.position.applyAxisAngle(
          axis,
          ['ArrowLeft', 'ArrowUp'].includes(event.key) ? 0.12 : -0.12,
        );
        controls.update();
        requestDraw();
      }
    };
    container.addEventListener('keydown', keyboard);
    const load = async () => {
      try {
        if (asset.format === 'stl') {
          const geometry = new STLLoader().parse(asset.data);
          geometry.computeVertexNormals();
          model = new THREE.Mesh(
            geometry,
            new THREE.MeshStandardMaterial({
              color: 0xaab8c8,
              roughness: 0.5,
              metalness: 0.35,
              side: THREE.DoubleSide,
            }),
          );
          model.rotation.x = -Math.PI / 2;
        } else {
          model = (await new GLTFLoader().parseAsync(asset.data, '')).scene;
        }
        if (disposed) {
          disposeModel(model);
          return;
        }
        let triangleVertices = 0;
        model.traverse((node) => {
          if (isMesh(node))
            triangleVertices +=
              node.geometry.index?.count ?? node.geometry.getAttribute('position')?.count ?? 0;
        });
        if (!triangleVertices || triangleVertices > 1_200_000)
          throw new LocalizedError('commander:shipModel.error.tooManyTriangles');
        const bounds = new THREE.Box3().setFromObject(model),
          size = bounds.getSize(new THREE.Vector3()),
          center = bounds.getCenter(new THREE.Vector3());
        const extent = Math.max(size.x, size.y, size.z);
        if (!Number.isFinite(extent) || extent <= 0)
          throw new LocalizedError('commander:shipModel.error.noGeometry');
        const group = new THREE.Group();
        group.add(model);
        model.position.sub(center);
        group.scale.setScalar(3.5 / extent);
        scene.add(group);
        loaded = true;
        container.dataset.modelStatus = 'ready';
        onReady();
        requestDraw();
      } catch (error) {
        if (!disposed)
          // A loader's own message is technical; the commander is told only that the model did not open.
          onError(
            error instanceof LocalizedError
              ? error.text
              : { key: 'commander:shipModel.error.openFailed' },
          );
      }
    };
    void load();
    resize();
    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      intersection.disconnect();
      document.removeEventListener('visibilitychange', visibility);
      container.removeEventListener('keydown', keyboard);
      controls.dispose();
      if (model) disposeModel(model);
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
      wake.current = () => {};
    };
  }, [asset, onReady, onError]);
  return (
    <div
      className="ship-model-canvas"
      ref={host}
      tabIndex={0}
      aria-label={l10n('shipModelCanvas.accessible.shipViewerDrag')}
    />
  );
}
