"use client";

import { Component, type ReactNode, useEffect, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import type { Group, MeshStandardMaterial } from "three";
import { AlertTriangle, Cpu, Layers, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";

export const ESP32_PARTS = {
  pcb: "PCB & Traces",
  wroom: "ESP-WROOM-32 RF Module",
  antenna: "2.4 GHz PCB Antenna",
  usb: "USB-C Connector",
  uart: "CP2102 USB-UART Bridge",
  regulator: "AMS1117 3.3V Regulator",
  pins: "38-Pin GPIO Headers",
  buttons: "EN / BOOT Tactile Buttons",
  led: "PWR & Status LEDs",
} as const;

type ViewerErrorBoundaryProps = {
  title: string;
  hint: string;
  retryLabel: string;
  onRetry?: () => void;
  children: ReactNode;
};

type ViewerErrorBoundaryState = { hasError: boolean };

class ViewerErrorBoundary extends Component<ViewerErrorBoundaryProps, ViewerErrorBoundaryState> {
  state: ViewerErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ViewerErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error): void {
    if (process.env.NODE_ENV !== "production") {
      console.error("[hardware:esp32-viewer-error-boundary]", error);
    }
  }

  private handleRetry = (): void => {
    this.setState({ hasError: false });
    this.props.onRetry?.();
  };

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div role="alert" className="grid h-full place-items-center bg-muted/20 p-6 text-center">
          <div className="max-w-sm space-y-3">
            <AlertTriangle className="mx-auto size-7 text-amber-600 dark:text-amber-400" />
            <p className="text-sm font-semibold text-foreground">{this.props.title}</p>
            <p className="text-xs text-muted-foreground">{this.props.hint}</p>
            <Button size="sm" variant="outline" onClick={this.handleRetry}>
              <RotateCcw className="me-1.5 size-3.5" />
              {this.props.retryLabel}
            </Button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const PIN_X_POSITIONS = Array.from({ length: 19 }, (_, idx) => -1.62 + idx * 0.18);
const MOUNTING_HOLES: Array<[number, number]> = [
  [-1.66, -0.84],
  [-1.66, 0.84],
  [1.66, -0.84],
  [1.66, 0.84],
];

function Esp32BoardModel({
  exploded,
  selected,
  onSelect,
  autoRotate,
  online,
  simulated,
}: {
  exploded: boolean;
  selected: string;
  onSelect: (name: string) => void;
  autoRotate: boolean;
  online: boolean;
  simulated: boolean;
}) {
  const groupRef = useRef<Group>(null);
  const statusLedRef = useRef<MeshStandardMaterial>(null);
  const draggingRef = useRef(false);

  const shieldLift = exploded ? 0.62 : 0;
  const headerDrop = exploded ? -0.38 : 0;
  const auxLift = exploded ? 0.34 : 0;

  useFrame((state, delta) => {
    if (autoRotate && groupRef.current && !draggingRef.current) {
      groupRef.current.rotation.y += delta * 0.32;
    }
    if (statusLedRef.current) {
      const t = state.clock.getElapsedTime();
      if (online) {
        statusLedRef.current.emissiveIntensity = 1.2 + Math.sin(t * 2.6) * 0.45;
      } else if (simulated) {
        statusLedRef.current.emissiveIntensity = 0.9 + Math.sin(t * 3.8) * 0.5;
      } else {
        statusLedRef.current.emissiveIntensity = 0.15;
      }
    }
  });

  const isSelected = (part: string) => selected === part;

  return (
    <group
      ref={groupRef}
      rotation={[0.42, -0.52, 0]}
      onPointerDown={(event) => {
        if (event.button === 0) {
          event.stopPropagation();
          draggingRef.current = true;
        }
      }}
      onPointerUp={() => {
        draggingRef.current = false;
      }}
      onPointerLeave={() => {
        draggingRef.current = false;
      }}
      onPointerMove={(event) => {
        if (draggingRef.current && groupRef.current) {
          groupRef.current.rotation.y += event.movementX * 0.008;
          groupRef.current.rotation.x = Math.max(
            -1.1,
            Math.min(1.25, groupRef.current.rotation.x + event.movementY * 0.008),
          );
        }
      }}
    >
      {/* Main matte dark forest-slate PCB */}
      <mesh onClick={() => onSelect(ESP32_PARTS.pcb)} castShadow receiveShadow>
        <boxGeometry args={[3.68, 0.09, 1.98]} />
        <meshStandardMaterial
          color={isSelected(ESP32_PARTS.pcb) ? "#1f4f3c" : "#143528"}
          roughness={0.58}
          metalness={0.14}
        />
      </mesh>

      {/* Gold mounting pads at 4 corners */}
      {MOUNTING_HOLES.map(([x, z]) => (
        <mesh key={`${x}-${z}`} position={[x, 0.048, z]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.055, 0.1, 20]} />
          <meshStandardMaterial color="#cbb068" metalness={0.8} roughness={0.28} />
        </mesh>
      ))}

      {/* Subtle gold PCB routing traces */}
      {[-0.55, -0.25, 0.05, 0.35, 0.58].map((z, i) => (
        <mesh key={z} position={[-0.45 + i * 0.08, 0.047, z]}>
          <boxGeometry args={[1.45, 0.006, 0.018]} />
          <meshStandardMaterial color="#2f6c53" metalness={0.55} roughness={0.4} />
        </mesh>
      ))}

      {/* Keep-out zone & meandering 2.4 GHz PCB Wi-Fi antenna */}
      <group position={[1.44, 0.05 + shieldLift * 0.45, 0]} onClick={() => onSelect(ESP32_PARTS.antenna)}>
        <mesh>
          <boxGeometry args={[0.62, 0.008, 1.24]} />
          <meshStandardMaterial
            color={isSelected(ESP32_PARTS.antenna) ? "#274036" : "#1a2822"}
            roughness={0.75}
            metalness={0.1}
          />
        </mesh>
        {[-0.42, -0.21, 0, 0.21, 0.42].map((z, i) => (
          <mesh key={z} position={[i % 2 === 0 ? 0.04 : -0.04, 0.008, z]}>
            <boxGeometry args={[0.38, 0.008, 0.045]} />
            <meshStandardMaterial color="#d4b35c" metalness={0.88} roughness={0.22} />
          </mesh>
        ))}
        {[-0.315, -0.105, 0.105, 0.315].map((z, i) => (
          <mesh key={`bar-${z}`} position={[i % 2 === 0 ? 0.21 : -0.21, 0.008, z]}>
            <boxGeometry args={[0.045, 0.008, 0.255]} />
            <meshStandardMaterial color="#d4b35c" metalness={0.88} roughness={0.22} />
          </mesh>
        ))}
      </group>

      {/* ESP-WROOM-32 RF shield module */}
      <group position={[0.42, 0.12 + shieldLift, 0]} onClick={() => onSelect(ESP32_PARTS.wroom)}>
        <mesh castShadow receiveShadow>
          <boxGeometry args={[1.38, 0.16, 1.28]} />
          <meshStandardMaterial
            color={isSelected(ESP32_PARTS.wroom) ? "#cfd5d8" : "#a8b1b5"}
            metalness={0.86}
            roughness={0.26}
          />
        </mesh>
        {/* Top laser-etched dark marking plate */}
        <mesh position={[0, 0.083, 0]}>
          <boxGeometry args={[0.98, 0.006, 0.72]} />
          <meshStandardMaterial color="#2a3236" roughness={0.7} metalness={0.2} />
        </mesh>
        {/* Castellated solder pads on module sides */}
        {[-0.5, -0.3, -0.1, 0.1, 0.3, 0.5].map((z) => (
          <group key={z}>
            <mesh position={[-0.7, -0.055, z]}>
              <boxGeometry args={[0.05, 0.045, 0.06]} />
              <meshStandardMaterial color="#d2b667" metalness={0.82} roughness={0.3} />
            </mesh>
            <mesh position={[0.7, -0.055, z]}>
              <boxGeometry args={[0.05, 0.045, 0.06]} />
              <meshStandardMaterial color="#d2b667" metalness={0.82} roughness={0.3} />
            </mesh>
          </group>
        ))}
      </group>

      {/* USB-C Connector */}
      <group position={[-1.66, 0.14 + auxLift * 0.5, 0]} onClick={() => onSelect(ESP32_PARTS.usb)}>
        <mesh castShadow>
          <boxGeometry args={[0.48, 0.18, 0.58]} />
          <meshStandardMaterial
            color={isSelected(ESP32_PARTS.usb) ? "#d8dde0" : "#b8c0c4"}
            metalness={0.9}
            roughness={0.24}
          />
        </mesh>
        <mesh position={[-0.242, 0, 0]}>
          <boxGeometry args={[0.02, 0.1, 0.44]} />
          <meshStandardMaterial color="#181c1e" roughness={0.8} metalness={0.2} />
        </mesh>
      </group>

      {/* CP2102 USB-to-UART Bridge IC */}
      <mesh
        position={[-0.96, 0.08 + auxLift, 0.24]}
        castShadow
        onClick={() => onSelect(ESP32_PARTS.uart)}
      >
        <boxGeometry args={[0.32, 0.06, 0.32]} />
        <meshStandardMaterial
          color={isSelected(ESP32_PARTS.uart) ? "#3b4347" : "#1e2426"}
          roughness={0.48}
          metalness={0.35}
        />
      </mesh>

      {/* AMS1117 3.3V Voltage Regulator */}
      <group position={[-0.96, 0.085 + auxLift, -0.34]} onClick={() => onSelect(ESP32_PARTS.regulator)}>
        <mesh castShadow>
          <boxGeometry args={[0.34, 0.08, 0.24]} />
          <meshStandardMaterial
            color={isSelected(ESP32_PARTS.regulator) ? "#3b4347" : "#1f2426"}
            roughness={0.5}
            metalness={0.3}
          />
        </mesh>
        <mesh position={[0, -0.02, -0.15]}>
          <boxGeometry args={[0.18, 0.03, 0.1]} />
          <meshStandardMaterial color="#c8cfd3" metalness={0.85} roughness={0.25} />
        </mesh>
      </group>

      {/* Small SMD capacitors & crystal */}
      {[-0.58, -0.44, -0.3].map((x) => (
        <mesh key={x} position={[x, 0.068 + auxLift * 0.4, 0.45]}>
          <boxGeometry args={[0.07, 0.045, 0.045]} />
          <meshStandardMaterial color="#8c6d46" roughness={0.55} metalness={0.35} />
        </mesh>
      ))}
      <mesh position={[-0.52, 0.07 + auxLift * 0.4, -0.42]}>
        <boxGeometry args={[0.16, 0.055, 0.1]} />
        <meshStandardMaterial color="#b4bcc0" metalness={0.88} roughness={0.25} />
      </mesh>

      {/* EN (Reset) & BOOT tactile push buttons */}
      {[-0.48, 0.48].map((z) => (
        <group key={z} position={[-1.42, 0.085 + auxLift * 0.6, z]} onClick={() => onSelect(ESP32_PARTS.buttons)}>
          <mesh castShadow>
            <boxGeometry args={[0.2, 0.06, 0.15]} />
            <meshStandardMaterial
              color={isSelected(ESP32_PARTS.buttons) ? "#d8d8d2" : "#bfc4c7"}
              metalness={0.75}
              roughness={0.32}
            />
          </mesh>
          <mesh position={[0, 0.045, 0]}>
            <cylinderGeometry args={[0.04, 0.04, 0.04, 14]} />
            <meshStandardMaterial color="#25292c" roughness={0.6} metalness={0.2} />
          </mesh>
        </group>
      ))}

      {/* Power LED & Connection Status LED */}
      <group position={[-1.22, 0.068, 0]} onClick={() => onSelect(ESP32_PARTS.led)}>
        <mesh position={[0, 0, -0.14]}>
          <boxGeometry args={[0.09, 0.045, 0.055]} />
          <meshStandardMaterial
            color="#b44b3c"
            emissive="#c45644"
            emissiveIntensity={0.65}
            roughness={0.3}
          />
        </mesh>
        <mesh position={[0, 0, 0.14]}>
          <boxGeometry args={[0.09, 0.045, 0.055]} />
          <meshStandardMaterial
            ref={statusLedRef}
            color={online ? "#2e9e6d" : simulated ? "#d4a842" : "#4e5d58"}
            emissive={online ? "#26a86e" : simulated ? "#c9962b" : "#1c2623"}
            emissiveIntensity={online ? 1.2 : simulated ? 0.9 : 0.15}
            roughness={0.25}
          />
        </mesh>
      </group>

      {/* Dual 19-pin male header strips (38 pins total) */}
      <group position={[0, headerDrop, 0]} onClick={() => onSelect(ESP32_PARTS.pins)}>
        {[-0.84, 0.84].map((z) => (
          <group key={z}>
            <mesh position={[0, -0.09, z]}>
              <boxGeometry args={[3.42, 0.1, 0.12]} />
              <meshStandardMaterial
                color={isSelected(ESP32_PARTS.pins) ? "#303638" : "#1a1d1f"}
                roughness={0.75}
                metalness={0.12}
              />
            </mesh>
            {PIN_X_POSITIONS.map((x) => (
              <mesh key={`${z}-${x}`} position={[x, -0.16, z]} castShadow>
                <cylinderGeometry args={[0.018, 0.018, 0.36, 8]} />
                <meshStandardMaterial color="#d4b158" metalness={0.88} roughness={0.24} />
              </mesh>
            ))}
          </group>
        ))}
      </group>
    </group>
  );
}

function CameraControls({ reset, onContextLost }: { reset: number; onContextLost?: () => void }) {
  const { camera, gl } = useThree();
  const pan = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const element = gl.domElement;
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      camera.position.multiplyScalar(Math.max(0.88, Math.min(1.12, 1 + event.deltaY * 0.001)));
      const distance = camera.position.length();
      if (distance < 2.6) camera.position.setLength(2.6);
      if (distance > 10) camera.position.setLength(10);
    };
    const down = (event: PointerEvent) => {
      if (event.button === 2) {
        pan.current = { x: event.clientX, y: event.clientY };
        element.setPointerCapture(event.pointerId);
      }
    };
    const move = (event: PointerEvent) => {
      if (pan.current) {
        camera.position.x -= (event.clientX - pan.current.x) * 0.006;
        camera.position.y += (event.clientY - pan.current.y) * 0.006;
        pan.current = { x: event.clientX, y: event.clientY };
      }
    };
    const up = () => {
      pan.current = null;
    };
    const contextMenu = (event: Event) => event.preventDefault();
    const contextLost = (event: Event) => {
      event.preventDefault();
      onContextLost?.();
    };
    element.addEventListener("wheel", wheel, { passive: false });
    element.addEventListener("pointerdown", down);
    element.addEventListener("pointermove", move);
    element.addEventListener("pointerup", up);
    element.addEventListener("contextmenu", contextMenu);
    element.addEventListener("webglcontextlost", contextLost);
    return () => {
      element.removeEventListener("wheel", wheel);
      element.removeEventListener("pointerdown", down);
      element.removeEventListener("pointermove", move);
      element.removeEventListener("pointerup", up);
      element.removeEventListener("contextmenu", contextMenu);
      element.removeEventListener("webglcontextlost", contextLost);
    };
  }, [camera, gl, onContextLost]);

  useEffect(() => {
    if (reset > 0) {
      camera.position.set(3.9, 2.7, 4.4);
      camera.lookAt(0, 0, 0);
    }
  }, [camera, reset]);

  return null;
}

export function Esp32Board3D({
  online,
  simulated,
  t,
}: {
  online: boolean;
  simulated: boolean;
  t: (key: string) => string;
}) {
  const [exploded, setExploded] = useState(false);
  const [autoRotate, setAutoRotate] = useState(true);
  const [cameraReset, setCameraReset] = useState(0);
  const [canvasKey, setCanvasKey] = useState(0);
  const [contextLost, setContextLost] = useState(false);
  const [selected, setSelected] = useState<string>(ESP32_PARTS.wroom);

  const retryViewer = () => {
    setContextLost(false);
    setCanvasKey((value) => value + 1);
  };

  return (
    <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="font-semibold text-foreground">{t("hardware.viewer")}</h2>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                online
                  ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                  : simulated
                    ? "bg-amber-500/15 text-amber-800 dark:text-amber-300"
                    : "bg-muted text-muted-foreground"
              }`}
            >
              <span
                className={`size-1.5 rounded-full ${
                  online ? "bg-emerald-500" : simulated ? "bg-amber-500" : "bg-muted-foreground/60"
                }`}
              />
              {online
                ? t("hardware.online")
                : simulated
                  ? t("hardware.simulationBadge")
                  : t("hardware.offline")}
            </span>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">{t("hardware.esp32ProceduralNote")}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => setExploded(!exploded)}>
            <Layers className="me-1.5 size-3.5" />
            {exploded ? t("hardware.assembled") : t("hardware.explode")}
          </Button>
          <Button size="sm" variant="outline" onClick={() => setCameraReset((v) => v + 1)}>
            {t("hardware.resetCamera")}
          </Button>
          <Button
            size="icon"
            variant={autoRotate ? "default" : "outline"}
            aria-label={t("hardware.rotate")}
            onClick={() => setAutoRotate(!autoRotate)}
          >
            <RotateCcw className="size-4" />
          </Button>
        </div>
      </div>
      <div className="relative h-[320px] sm:h-[390px]">
        {contextLost ? (
          <div role="alert" className="grid h-full place-items-center bg-muted/20 p-6 text-center">
            <div className="max-w-sm space-y-3">
              <AlertTriangle className="mx-auto size-7 text-amber-600 dark:text-amber-400" />
              <p className="text-sm font-semibold text-foreground">{t("hardware.viewerError")}</p>
              <p className="text-xs text-muted-foreground">{t("hardware.webglFallback")}</p>
              <Button size="sm" variant="outline" onClick={retryViewer}>
                <RotateCcw className="me-1.5 size-3.5" />
                {t("hardware.retry")}
              </Button>
            </div>
          </div>
        ) : (
          <ViewerErrorBoundary
            title={t("hardware.viewerError")}
            hint={t("hardware.viewerErrorHint")}
            retryLabel={t("hardware.retry")}
            onRetry={retryViewer}
          >
            <Canvas
              key={canvasKey}
              shadows
              camera={{ position: [3.9, 2.7, 4.4], fov: 36 }}
              fallback={
                <div className="grid h-full place-items-center p-8 text-center text-sm text-muted-foreground">
                  {t("hardware.webglFallback")}
                </div>
              }
            >
              <CameraControls reset={cameraReset} onContextLost={() => setContextLost(true)} />
              <ambientLight intensity={1.1} />
              <directionalLight position={[4, 6, 5]} intensity={2.2} castShadow />
              <directionalLight position={[-4, 3, -3]} intensity={0.8} color="#d9bd72" />
              <Esp32BoardModel
                exploded={exploded}
                selected={selected}
                onSelect={setSelected}
                autoRotate={autoRotate}
                online={online}
                simulated={simulated}
              />
              <mesh position={[0, -0.82, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
                <planeGeometry args={[11, 8]} />
                <meshStandardMaterial color="#f5f6f1" roughness={0.95} />
              </mesh>
            </Canvas>
          </ViewerErrorBoundary>
        )}
        <div className="pointer-events-none absolute bottom-3 start-4 rounded-lg border border-border bg-card/92 px-3 py-1.5 text-xs text-foreground shadow-sm backdrop-blur">
          {selected} · {t("hardware.provisionalTag")}
        </div>
        <div className="pointer-events-none absolute end-4 top-4 flex items-center gap-1.5 rounded-full border border-border/70 bg-card/88 px-2.5 py-1 text-[11px] text-muted-foreground backdrop-blur">
          {autoRotate ? <RotateCcw className="size-3" /> : <Cpu className="size-3" />}
          {t("hardware.dragHint")}
        </div>
      </div>
    </section>
  );
}
