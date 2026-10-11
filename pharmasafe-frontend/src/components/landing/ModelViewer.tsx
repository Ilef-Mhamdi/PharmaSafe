import {
  Component,
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ErrorInfo,
  type ReactNode,
} from "react";
import * as THREE from "three";
import { Canvas, useLoader } from "@react-three/fiber";
import { Environment, Float, Html, Lightformer, OrbitControls, useGLTF } from "@react-three/drei";
import { FBXLoader } from "three/examples/jsm/loaders/FBXLoader.js";
import { OBJLoader } from "three/examples/jsm/loaders/OBJLoader.js";
import { Pill } from "lucide-react";

export type ModelOptions = {
  /** Largest dimension of the model in scene units. Bigger = bigger on screen. Default 3. */
  size?: number;
  /** Extra rotation in radians [x, y, z], e.g. [-Math.PI / 2, 0, 0] to stand a lying model up. */
  rotation?: [number, number, number];
  /** Hide meshes/materials whose name contains one of these words (floors, shadows, backdrops). */
  hide?: string[];
  /** Ignore the textures embedded in the file and use plain material colors. */
  useMaps?: boolean;
  /** Give each visible mesh one of these colors in turn (stylised look). */
  palette?: string[];
  /** Rebuild PBR materials from separate texture files: `${prefix}${Part}_BaseColor.png` etc. */
  pbr?: { prefix: string; parts: string[] };
};

type Props = {
  url: string;
  label: string;
  options?: ModelOptions;
  className?: string;
};

const NO_OPTIONS: ModelOptions = {};

/* ---------- material helpers ---------- */

function pbrMaterial(prefix: string, part: string) {
  const loader = new THREE.TextureLoader();
  const base = loader.load(`${prefix}${part}_BaseColor.png`);
  base.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({
    map: base,
    metalnessMap: loader.load(`${prefix}${part}_Metallic.png`),
    roughnessMap: loader.load(`${prefix}${part}_Roughness.png`),
    metalness: 1,
    roughness: 1,
    side: THREE.DoubleSide,
  });
}

function convertMaterial(m: THREE.Material, options: ModelOptions): THREE.MeshStandardMaterial {
  const asStandard = m as THREE.MeshStandardMaterial;
  if (asStandard.isMeshStandardMaterial) return asStandard.clone(); // glTF: keep as authored

  const src = m as THREE.MeshPhongMaterial;
  const hasMap = options.useMaps !== false && !!src.map;
  return new THREE.MeshStandardMaterial({
    name: m.name,
    color: hasMap ? new THREE.Color(1, 1, 1) : src.color ? src.color.clone() : new THREE.Color("#ffffff"),
    map: hasMap ? src.map : null,
    roughness: 0.55,
    metalness: 0.05,
    side: THREE.DoubleSide, // opaque on purpose
  });
}

/* ---------- prepare a loaded model: materials, hiding, centering, scaling ---------- */

function prepare(source: THREE.Object3D, options: ModelOptions, label: string): THREE.Object3D {
  const root = source.clone(true);
  const hideWords = (options.hide ?? []).map((w) => w.toLowerCase());
  const pbrCache = new Map<string, THREE.MeshStandardMaterial>();
  let paletteIndex = 0;

  root.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh) return;

    const originals = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    mesh.userData.origMaterial = originals.map((m) => m.name).join(", ");
    const names = `${mesh.name} ${mesh.userData.origMaterial}`.toLowerCase();

    if (hideWords.some((w) => names.includes(w))) {
      mesh.visible = false;
      return;
    }

    const paletteColor = options.palette?.length
      ? options.palette[paletteIndex++ % options.palette.length]
      : undefined;

    const converted = originals.map((m) => {
      const key = `${mesh.name} ${m.name}`.toLowerCase();
      const part = options.pbr?.parts.find((p) => key.includes(p.toLowerCase()));
      if (options.pbr && part) {
        if (!pbrCache.has(part)) pbrCache.set(part, pbrMaterial(options.pbr.prefix, part));
        return pbrCache.get(part)!;
      }
      const std = convertMaterial(m, options);
      if (paletteColor) {
        std.map = null;
        std.color.set(paletteColor);
        std.roughness = 0.35;
        std.metalness = 0;
      }
      return std;
    });
    mesh.material = Array.isArray(mesh.material) ? converted : converted[0];
  });

  const wrapper = new THREE.Group();
  if (options.rotation) {
    root.rotation.x += options.rotation[0];
    root.rotation.y += options.rotation[1];
    root.rotation.z += options.rotation[2];
  }
  wrapper.add(root);
  wrapper.updateMatrixWorld(true);

  // Measure only the visible meshes, and list every mesh for debugging.
  const box = new THREE.Box3();
  const rows: Record<string, string | number | boolean>[] = [];
  root.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh) return;
    const b = new THREE.Box3().setFromObject(mesh);
    const s = b.getSize(new THREE.Vector3());
    rows.push({
      mesh: mesh.name || "(unnamed)",
      material: mesh.userData.origMaterial ?? "",
      hidden: !mesh.visible,
      w: +s.x.toFixed(3),
      h: +s.y.toFixed(3),
      d: +s.z.toFixed(3),
    });
    if (mesh.visible) box.union(b);
  });

  if (import.meta.env.DEV) {
    console.groupCollapsed(`[ModelViewer] ${label}`);
    console.table(rows);
    console.groupEnd();
  }

  if (!box.isEmpty()) {
    const size = box.getSize(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z) || 1;
    root.position.sub(box.getCenter(new THREE.Vector3()));
    wrapper.scale.setScalar((options.size ?? 3) / maxDim);
  }
  return wrapper;
}

function Prepared({ source, options, label }: { source: THREE.Object3D; options: ModelOptions; label: string }) {
  const object = useMemo(() => prepare(source, options, label), [source, options, label]);
  return <primitive object={object} />;
}

/* ---------- loaders ---------- */

function GltfModel({ url, options }: { url: string; options: ModelOptions }) {
  const { scene } = useGLTF(url);
  return <Prepared source={scene} options={options} label={url} />;
}
function FbxModel({ url, options }: { url: string; options: ModelOptions }) {
  const object = useLoader(FBXLoader, url);
  return <Prepared source={object} options={options} label={url} />;
}
function ObjModel({ url, options }: { url: string; options: ModelOptions }) {
  const object = useLoader(OBJLoader, url);
  return <Prepared source={object} options={options} label={url} />;
}

function Model({ url, options }: { url: string; options: ModelOptions }) {
  const ext = url.split("?")[0].split(".").pop()?.toLowerCase();
  if (ext === "fbx") return <FbxModel url={url} options={options} />;
  if (ext === "obj") return <ObjModel url={url} options={options} />;
  return <GltfModel url={url} options={options} />; // .glb / .gltf
}

/* ---------- error handling ---------- */

function ModelFallback({ url }: { url: string }) {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-3 p-4 text-center">
      <div className="flex h-24 w-24 items-center justify-center rounded-full bg-matcha-100 text-matcha-600">
        <Pill className="h-10 w-10" aria-hidden />
      </div>
      {import.meta.env.DEV && (
        <p className="max-w-xs break-all text-xs font-semibold text-matcha-800">
          Couldn't load <code>{url}</code>. Open the browser console (F12) for details.
        </p>
      )}
    </div>
  );
}

class ModelBoundary extends Component<{ url: string; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error(`[ModelViewer] Could not load "${this.props.url}"`, error, info.componentStack);
  }
  render() {
    return this.state.failed ? <ModelFallback url={this.props.url} /> : this.props.children;
  }
}

/* ---------- the viewer ---------- */

export function ModelViewer({ url, label, options = NO_OPTIONS, className = "h-80 sm:h-96" }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          io.disconnect();
        }
      },
      { rootMargin: "200px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div ref={ref} role="img" aria-label={label} className={`relative w-full ${className}`}>
      {visible && (
        <ModelBoundary url={url}>
          <Canvas dpr={[1, 2]} camera={{ position: [0, 0, 6], fov: 35 }} style={{ touchAction: "pan-y" }}>
            <ambientLight intensity={0.35} />
            <directionalLight position={[4, 6, 5]} intensity={1.1} />
            <Environment resolution={256} frames={1}>
              <Lightformer form="rect" intensity={2.2} position={[0, 4, 4]} scale={[10, 4, 1]} />
              <Lightformer form="rect" intensity={1.2} position={[-5, 1, 2]} rotation={[0, Math.PI / 2, 0]} scale={[6, 4, 1]} color="#e6f7ec" />
              <Lightformer form="rect" intensity={1.2} position={[5, 1, 2]} rotation={[0, -Math.PI / 2, 0]} scale={[6, 4, 1]} />
            </Environment>
            <Suspense
              fallback={
                <Html center>
                  <span className="text-xs font-bold text-matcha-800">Loading 3D…</span>
                </Html>
              }
            >
              <Float speed={1.5} rotationIntensity={0.15} floatIntensity={0.5}>
                <Model url={url} options={options} />
              </Float>
            </Suspense>
            <OrbitControls autoRotate autoRotateSpeed={1.2} enableZoom={false} enablePan={false} />
          </Canvas>
        </ModelBoundary>
      )}
    </div>
  );
}