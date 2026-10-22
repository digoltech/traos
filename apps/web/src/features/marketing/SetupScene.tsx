"use client";

import { useRef, type RefObject } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Line, RoundedBox, useTexture } from "@react-three/drei";
import { SRGBColorSpace, type Group, type Texture } from "three";

type SceneProps = {
  progress: RefObject<number>;
  invalidateRef: RefObject<(() => void) | null>;
  metricsRef: RefObject<HTMLDivElement | null>;
};
const imagePaths = [
  "/landing/routes-demo.jpg",
  "/landing/booking-demo.jpg",
  "/landing/finance-demo.jpg",
];

function configureStoryTextures(textures: Texture[]) {
  textures.forEach((texture) => {
    texture.colorSpace = SRGBColorSpace;
    texture.needsUpdate = true;
  });
}

function WorkspaceSetup() {
  return (
    <group position={[0, -0.1, 0.16]}>
      <RoundedBox
        args={[1.4, 0.65, 0.14]}
        radius={0.06}
        position={[0, 0.75, 0]}
      >
        <meshStandardMaterial
          color="#c63837"
          roughness={0.32}
          metalness={0.2}
        />
      </RoundedBox>
      {[-1.55, 0, 1.55].map((horizontal, index) => (
        <group key={horizontal}>
          <Line
            points={[
              [0, 0.37, 0.03],
              [horizontal, -0.25, 0.03],
              [horizontal, -0.5, 0.03],
            ]}
            color="#c0a09c"
            lineWidth={2}
          />
          <RoundedBox
            args={[1.12, 0.62, 0.12]}
            radius={0.04}
            position={[horizontal, -0.8, 0.02]}
          >
            <meshStandardMaterial
              color={index === 1 ? "#f4c2b7" : "#e9d9ce"}
              roughness={0.5}
            />
          </RoundedBox>
          {[0, 1, 2].map((bar) => (
            <mesh
              position={[horizontal - 0.3 + bar * 0.3, -0.78, 0.095]}
              key={bar}
            >
              <boxGeometry args={[0.12, 0.19, 0.015]} />
              <meshBasicMaterial color="#a05b51" />
            </mesh>
          ))}
        </group>
      ))}
      {[0, 1, 2].map((bar) => (
        <mesh key={bar} position={[-0.35 + bar * 0.35, 0.75, 0.08]}>
          <boxGeometry args={[0.17, 0.2, 0.02]} />
          <meshBasicMaterial color="#fff6e7" />
        </mesh>
      ))}
    </group>
  );
}

function Screen({
  index,
  progress,
  texture,
}: {
  index: number;
  progress: RefObject<number>;
  texture?: Texture;
}) {
  const screen = useRef<Group>(null);
  useFrame(() => {
    if (!screen.current) return;
    const distance = index - progress.current;
    screen.current.visible = Math.abs(distance) < 1.65;
    screen.current.position.set(
      distance * 5.3,
      0.18 - Math.abs(distance) * 0.45,
      -Math.abs(distance) * 2.1,
    );
    screen.current.rotation.set(
      -0.09 + Math.abs(distance) * 0.06,
      -distance * 0.47,
      distance * 0.07,
    );
  });
  return (
    <group ref={screen}>
      <RoundedBox args={[5.2, 3.3, 0.17]} radius={0.065} smoothness={3}>
        <meshStandardMaterial
          color={index === 0 ? "#f5e9dd" : "#451c23"}
          metalness={0.25}
          roughness={0.35}
        />
      </RoundedBox>
      <mesh position={[0, 1.4, 0.095]}>
        <boxGeometry args={[4.88, 0.02, 0.02]} />
        <meshBasicMaterial color={index === 0 ? "#c49e91" : "#8b595d"} />
      </mesh>
      {[-2.23, -2.05, -1.87].map((horizontal) => (
        <mesh key={horizontal} position={[horizontal, 1.51, 0.1]}>
          <circleGeometry args={[0.035, 12]} />
          <meshBasicMaterial color="#d27d74" />
        </mesh>
      ))}
      {texture ? (
        <>
          <mesh position={[0, 0.1, 0.1]}>
            <planeGeometry args={[4.9, 2.38]} />
            <meshBasicMaterial color="#10202d" />
          </mesh>
          <mesh position={[0, 0.1, 0.111]}>
            <planeGeometry
              args={[
                4.9,
                4.9 *
                  (index === 1
                    ? 398 / 1092
                    : index === 2
                      ? 410 / 1092
                      : 355 / 1065),
              ]}
            />
            <meshBasicMaterial map={texture} toneMapped={false} />
          </mesh>
          <mesh position={[-1.75, -1.3, 0.1]}>
            <boxGeometry args={[1.2, 0.035, 0.01]} />
            <meshBasicMaterial color="#d34943" />
          </mesh>
        </>
      ) : (
        <WorkspaceSetup />
      )}
    </group>
  );
}

function StoryObjects({
  progress,
  metricsRef,
}: Pick<SceneProps, "progress" | "metricsRef">) {
  const world = useRef<Group>(null);
  const viewportWidth = useThree((state) => state.viewport.width);
  const textures = useTexture(imagePaths, configureStoryTextures);
  const previousMetric = useRef(0);
  useFrame((state) => {
    if (world.current)
      world.current.scale.setScalar(Math.min(1, viewportWidth / 6.1));
    if (
      process.env.NODE_ENV === "development" &&
      metricsRef.current &&
      performance.now() - previousMetric.current > 300
    ) {
      previousMetric.current = performance.now();
      metricsRef.current.dataset.drawCalls = String(state.gl.info.render.calls);
      metricsRef.current.dataset.triangles = String(
        state.gl.info.render.triangles,
      );
      metricsRef.current.dataset.textures = String(
        state.gl.info.memory.textures,
      );
    }
  });
  return (
    <group ref={world}>
      <group position={[0, -0.15, 0]}>
        {[0, 1, 2, 3].map((index) => (
          <Screen
            key={index}
            index={index}
            progress={progress}
            texture={index > 0 ? textures[index - 1] : undefined}
          />
        ))}
      </group>
      <mesh position={[0, -2.25, -0.9]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[2.5, 2.52, 96]} />
        <meshBasicMaterial color="#d9b3a7" transparent opacity={0.65} />
      </mesh>
      <mesh position={[0, -2.28, -0.9]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[3, 3.01, 96]} />
        <meshBasicMaterial color="#dbc0b1" transparent opacity={0.4} />
      </mesh>
    </group>
  );
}

export default function SetupScene({
  progress,
  invalidateRef,
  metricsRef,
}: SceneProps) {
  return (
    <Canvas
      camera={{ position: [0, 0.35, 9], fov: 35, near: 0.1, far: 50 }}
      dpr={[1, 1.5]}
      frameloop="demand"
      gl={{ alpha: true, antialias: true }}
      onCreated={(state) => {
        invalidateRef.current = state.invalidate;
      }}
    >
      <ambientLight intensity={1.6} />
      <directionalLight position={[2, 5, 6]} intensity={3} color="#fff0db" />
      <directionalLight
        position={[-5, -1, 2]}
        intensity={1.2}
        color="#eeb1b2"
      />
      <StoryObjects progress={progress} metricsRef={metricsRef} />
    </Canvas>
  );
}
