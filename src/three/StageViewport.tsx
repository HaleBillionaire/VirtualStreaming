import React, { useEffect, useImperativeHandle, useRef, forwardRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type {
  CameraPreset,
  ExpressionAction,
  FaceTrackingFrame,
  StageTheme,
  VTuberCharacter,
} from '../types/vtuber';
import {
  buildAvatarRig,
  disposeAvatarRig,
  hashAppearance,
  type AvatarRig,
} from './avatarBuilder';
import { buildStageEnvironment, type StageEnvironmentHandle } from './stageEnvironment';

export interface StageViewportHandle {
  getCanvas: () => HTMLCanvasElement | null;
  captureSnapshot: () => string | null;
  triggerAction: (characterId: string, action: ExpressionAction) => void;
  resetPositions: () => void;
}

interface StageViewportProps {
  characters: VTuberCharacter[];
  activeCharacterId: string;
  onSelectCharacter: (id: string) => void;
  stageTheme: StageTheme;
  cameraPreset: CameraPreset;
  trackingRef: React.MutableRefObject<FaceTrackingFrame>;
  speakingCharacterId: string | null;
  speechPulseRef: React.MutableRefObject<number>;
  controlsEnabled: boolean;
  onCharacterMoved?: (id: string, x: number, z: number, yaw: number) => void;
}

// Pre-allocated math helpers outside the render loop (zero GC)
const _camGoalPos = new THREE.Vector3();
const _camGoalTarget = new THREE.Vector3();
const _raycaster = new THREE.Raycaster();
const _pointerNdc = new THREE.Vector2();
const _tempVec = new THREE.Vector3();

const CAMERA_PRESETS: Record<CameraPreset, { pos: [number, number, number]; target: [number, number, number] }> = {
  front: { pos: [0, 1.55, 4.9], target: [0, 1.05, 0] },
  closeup: { pos: [0, 1.48, 2.35], target: [0, 1.32, 0] },
  wide: { pos: [0, 2.5, 7.6], target: [0, 1.0, 0] },
  side: { pos: [4.4, 1.65, 3.2], target: [0, 1.05, 0] },
};

const STAGE_BOUNDS = { x: 4.1, zMin: -2.4, zMax: 2.8 };
const GRAVITY = -16.5;

export const StageViewport = forwardRef<StageViewportHandle, StageViewportProps>(
  function StageViewport(
    {
      characters,
      activeCharacterId,
      onSelectCharacter,
      stageTheme,
      cameraPreset,
      trackingRef,
      speakingCharacterId,
      speechPulseRef,
      controlsEnabled,
    },
    ref
  ) {
    const mountRef = useRef<HTMLDivElement>(null);

    // Keep latest React state in refs so WebGL scene never tears down on UI updates
    const charactersRef = useRef(characters);
    const activeIdRef = useRef(activeCharacterId);
    const themeRef = useRef(stageTheme);
    const presetRef = useRef(cameraPreset);
    const speakingIdRef = useRef(speakingCharacterId);
    const controlsEnabledRef = useRef(controlsEnabled);
    const onSelectRef = useRef(onSelectCharacter);

    charactersRef.current = characters;
    activeIdRef.current = activeCharacterId;
    themeRef.current = stageTheme;
    presetRef.current = cameraPreset;
    speakingIdRef.current = speakingCharacterId;
    controlsEnabledRef.current = controlsEnabled;
    onSelectRef.current = onSelectCharacter;

    const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
    const sceneRef = useRef<THREE.Scene | null>(null);
    const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
    const rigsRef = useRef<Map<string, AvatarRig>>(new Map());
    const stageEnvRef = useRef<StageEnvironmentHandle | null>(null);
    const camTransitioningRef = useRef(false);
    const prevPresetRef = useRef(cameraPreset);

    useImperativeHandle(ref, () => ({
      getCanvas: () => rendererRef.current?.domElement ?? null,
      captureSnapshot: () => {
        const renderer = rendererRef.current;
        const scene = sceneRef.current;
        const camera = cameraRef.current;
        if (!renderer || !scene || !camera) return null;
        renderer.render(scene, camera);
        return renderer.domElement.toDataURL('image/png');
      },
      triggerAction: (characterId: string, action: ExpressionAction) => {
        const rig = rigsRef.current.get(characterId);
        if (!rig) return;
        rig.actionName = action;
        rig.actionTimer = action === 'jump' ? 0.65 : action === 'spin' ? 1.15 : 1.45;
        if (action === 'jump' && rig.posY <= 0.02) {
          rig.velY = 5.6;
        }
      },
      resetPositions: () => {
        const list = charactersRef.current.filter((c) => c.onStage);
        list.forEach((c, idx) => {
          const rig = rigsRef.current.get(c.id);
          if (!rig) return;
          const spread = list.length === 1 ? 0 : (idx - (list.length - 1) / 2) * 1.9;
          rig.root.position.set(spread, 0, 0);
          rig.root.rotation.y = 0;
          rig.vel.set(0, 0, 0);
          rig.posY = 0;
          rig.velY = 0;
        });
      },
    }));

    // Trigger smooth camera transition whenever cameraPreset prop changes
    useEffect(() => {
      if (prevPresetRef.current !== cameraPreset) {
        prevPresetRef.current = cameraPreset;
        camTransitioningRef.current = true;
      }
    }, [cameraPreset]);

    useEffect(() => {
      const mount = mountRef.current;
      if (!mount) return;

      const isSoftwareGl = (() => {
        const gl = document.createElement('canvas').getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      })();

      const renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: false,
      });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.setSize(mount.clientWidth || window.innerWidth, mount.clientHeight || window.innerHeight);
      mount.appendChild(renderer.domElement);
      rendererRef.current = renderer;

      const maxAniso = renderer.capabilities.getMaxAnisotropy();

      const scene = new THREE.Scene();
      sceneRef.current = scene;

      // Environment reflection map for realistic metallic/glossy accents
      const pmrem = new THREE.PMREMGenerator(renderer);
      const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTex;
      pmrem.dispose();

      const camera = new THREE.PerspectiveCamera(
        38,
        (mount.clientWidth || window.innerWidth) / (mount.clientHeight || window.innerHeight),
        0.1,
        100
      );
      camera.position.set(...CAMERA_PRESETS.front.pos);
      cameraRef.current = camera;

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.target.set(...CAMERA_PRESETS.front.target);
      controls.enableDamping = !isSoftwareGl;
      controls.dampingFactor = 0.08;
      controls.minDistance = 1.4;
      controls.maxDistance = 12.0;
      controls.maxPolarAngle = Math.PI * 0.51;
      controls.minPolarAngle = 0.15;
      controls.update();

      const onControlsStart = () => {
        camTransitioningRef.current = false;
      };
      controls.addEventListener('start', onControlsStart);

      // Balanced 3-point warm/cool studio lighting rig (1 shadow caster)
      const hemi = new THREE.HemisphereLight('#c7dcf5', '#3b3228', 0.95);
      scene.add(hemi);

      const keyLight = new THREE.DirectionalLight('#fff2dd', 1.85);
      keyLight.position.set(4.5, 7.2, 5.2);
      keyLight.castShadow = !isSoftwareGl;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 22;
      keyLight.shadow.camera.left = -6;
      keyLight.shadow.camera.right = 6;
      keyLight.shadow.camera.top = 6;
      keyLight.shadow.camera.bottom = -4;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
      scene.add(keyLight);

      const rimLight = new THREE.DirectionalLight('#93c5fd', 1.05);
      rimLight.position.set(-4.2, 4.2, -5.0);
      scene.add(rimLight);

      // Apply stage theme helper
      let activeTheme: StageTheme | null = null;
      const syncStageTheme = (theme: StageTheme) => {
        if (activeTheme === theme) return;
        activeTheme = theme;
        if (stageEnvRef.current) {
          scene.remove(stageEnvRef.current.group);
          stageEnvRef.current.dispose();
          stageEnvRef.current = null;
        }
        const envHandle = buildStageEnvironment(theme, maxAniso);
        stageEnvRef.current = envHandle;
        scene.add(envHandle.group);

        if (theme === 'transparent') {
          scene.background = null;
          scene.fog = null;
          renderer.setClearColor(0x000000, 0);
          hemi.intensity = 1.05;
          keyLight.intensity = 1.85;
          rimLight.intensity = 1.0;
        } else if (theme === 'green') {
          scene.background = new THREE.Color('#00b140');
          scene.fog = null;
          renderer.setClearColor(0x00b140, 1);
          hemi.intensity = 1.05;
          keyLight.intensity = 1.85;
          rimLight.intensity = 0.9;
        } else if (theme === 'blue') {
          scene.background = new THREE.Color('#0047bb');
          scene.fog = null;
          renderer.setClearColor(0x0047bb, 1);
          hemi.intensity = 1.05;
          keyLight.intensity = 1.85;
          rimLight.intensity = 0.9;
        } else if (theme === 'courtyard') {
          scene.background = new THREE.Color('#cfdce6');
          scene.fog = new THREE.Fog('#cfdce6', 11, 28);
          renderer.setClearColor(0xcfdce6, 1);
          hemi.color.set('#e0f2fe');
          hemi.groundColor.set('#9c927d');
          hemi.intensity = 1.15;
          keyLight.color.set('#fff5e0');
          keyLight.intensity = 2.0;
          rimLight.intensity = 0.65;
        } else if (theme === 'rooftop') {
          scene.background = new THREE.Color('#13192b');
          scene.fog = new THREE.Fog('#13192b', 9, 25);
          renderer.setClearColor(0x13192b, 1);
          hemi.color.set('#7aa2f7');
          hemi.groundColor.set('#1e1b2e');
          hemi.intensity = 0.85;
          keyLight.color.set('#fde68a');
          keyLight.intensity = 1.55;
          rimLight.color.set('#38bdf8');
          rimLight.intensity = 1.35;
        } else {
          // studio
          scene.background = new THREE.Color('#141720');
          scene.fog = new THREE.Fog('#141720', 10, 24);
          renderer.setClearColor(0x141720, 1);
          hemi.color.set('#c7dcf5');
          hemi.groundColor.set('#3b3228');
          hemi.intensity = 0.95;
          keyLight.color.set('#fff2dd');
          keyLight.intensity = 1.85;
          rimLight.color.set('#93c5fd');
          rimLight.intensity = 1.05;
        }
      };

      const syncCharacters = (chars: VTuberCharacter[]) => {
        const rigs = rigsRef.current;
        const stageChars = chars.filter((c) => c.onStage);
        const stageIds = new Set(stageChars.map((c) => c.id));

        // Remove off-stage rigs
        for (const [id, rig] of rigs.entries()) {
          if (!stageIds.has(id)) {
            scene.remove(rig.root);
            disposeAvatarRig(rig);
            rigs.delete(id);
          }
        }

        // Add or rebuild rigs whose appearance changed
        for (const c of stageChars) {
          const h = hashAppearance(c.appearance);
          const existing = rigs.get(c.id);
          if (existing && existing.appearanceHash === h) {
            continue;
          }
          const prevPos = existing ? existing.root.position.clone() : new THREE.Vector3(c.position.x, 0, c.position.z);
          const prevYaw = existing ? existing.root.rotation.y : c.facingYaw;
          if (existing) {
            scene.remove(existing.root);
            disposeAvatarRig(existing);
          }
          const rig = buildAvatarRig(c, maxAniso);
          rig.root.position.copy(prevPos);
          rig.root.rotation.y = prevYaw;
          rigs.set(c.id, rig);
          scene.add(rig.root);
        }
      };

      syncStageTheme(themeRef.current);
      syncCharacters(charactersRef.current);

      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }

      // Keyboard movement state (WASD / Arrow keys / Space)
      const pressedKeys = new Set<string>();
      const onKeyDown = (e: KeyboardEvent) => {
        const target = e.target as HTMLElement | null;
        if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
          return;
        }
        const key = e.key.toLowerCase();
        if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) {
          pressedKeys.add(key);
          if (key === ' ') {
            const rig = rigsRef.current.get(activeIdRef.current);
            if (rig && rig.posY <= 0.02) {
              rig.velY = 5.6;
              rig.actionName = 'jump';
              rig.actionTimer = 0.65;
            }
          }
        }
      };
      const onKeyUp = (e: KeyboardEvent) => {
        pressedKeys.delete(e.key.toLowerCase());
      };
      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);

      // Pointer raycasting for clicking characters or tossing physics props
      const onPointerDown = (e: PointerEvent) => {
        if (!controlsEnabledRef.current) return;
        const rect = renderer.domElement.getBoundingClientRect();
        _pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        _pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        _raycaster.setFromCamera(_pointerNdc, camera);

        // Check physics props first
        const stageEnv = stageEnvRef.current;
        if (stageEnv && stageEnv.props.length > 0) {
          const propMeshes = stageEnv.props.map((p) => p.mesh);
          const propHits = _raycaster.intersectObjects(propMeshes, false);
          if (propHits.length > 0) {
            const hitId = propHits[0].object.userData.physicsPropId as string;
            const prop = stageEnv.props.find((p) => p.id === hitId);
            if (prop) {
              prop.vel.y = 4.8 + Math.random() * 1.4;
              prop.vel.x += (Math.random() - 0.5) * 4.5;
              prop.vel.z += (Math.random() - 0.5) * 4.5;
              prop.rotVel.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
              return;
            }
          }
        }

        // Check characters
        for (const [id, rig] of rigsRef.current.entries()) {
          const hits = _raycaster.intersectObject(rig.root, true);
          if (hits.length > 0) {
            onSelectRef.current(id);
            return;
          }
        }
      };
      renderer.domElement.addEventListener('pointerdown', onPointerDown);

      // Resize observer
      const handleResize = () => {
        if (!mount) return;
        const w = mount.clientWidth || window.innerWidth;
        const h = mount.clientHeight || window.innerHeight;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      };
      window.addEventListener('resize', handleResize);
      const resizeObserver = new ResizeObserver(handleResize);
      resizeObserver.observe(mount);

      // WebGL context safety
      const onContextLost = (ev: Event) => ev.preventDefault();
      renderer.domElement.addEventListener('webglcontextlost', onContextLost);

      // Animation loop
      let frameId = 0;
      let disposed = false;
      const clock = new THREE.Clock();

      function afterDraw(cb: () => void) {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) return;
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      }

      const tick = () => {
        if (disposed) return;
        const dt = Math.min(clock.getDelta(), 0.05);
        const t = clock.getElapsedTime();

        syncStageTheme(themeRef.current);
        syncCharacters(charactersRef.current);

        // Smooth camera preset transition
        if (camTransitioningRef.current) {
          const p = CAMERA_PRESETS[presetRef.current];
          _camGoalPos.set(...p.pos);
          _camGoalTarget.set(...p.target);
          camera.position.x = THREE.MathUtils.damp(camera.position.x, _camGoalPos.x, 5.5, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, _camGoalPos.y, 5.5, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, _camGoalPos.z, 5.5, dt);
          controls.target.x = THREE.MathUtils.damp(controls.target.x, _camGoalTarget.x, 5.5, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, _camGoalTarget.y, 5.5, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, _camGoalTarget.z, 5.5, dt);
          if (camera.position.distanceTo(_camGoalPos) < 0.02) {
            camTransitioningRef.current = false;
          }
        }
        controls.update();

        const track = trackingRef.current;
        const speechPulse = speechPulseRef.current;
        const speakerId = speakingIdRef.current;
        const chars = charactersRef.current;
        const rigs = rigsRef.current;
        const rigList = Array.from(rigs.values());

        // Move active character with WASD / Arrow keys
        const activeRig = rigs.get(activeIdRef.current);
        if (activeRig) {
          let moveX = 0;
          let moveZ = 0;
          if (pressedKeys.has('a') || pressedKeys.has('arrowleft')) moveX -= 1;
          if (pressedKeys.has('d') || pressedKeys.has('arrowright')) moveX += 1;
          if (pressedKeys.has('w') || pressedKeys.has('arrowup')) moveZ -= 1;
          if (pressedKeys.has('s') || pressedKeys.has('arrowdown')) moveZ += 1;

          const speed = 3.2;
          if (moveX !== 0 || moveZ !== 0) {
            const len = Math.hypot(moveX, moveZ);
            moveX /= len;
            moveZ /= len;
            activeRig.vel.x = THREE.MathUtils.damp(activeRig.vel.x, moveX * speed, 10, dt);
            activeRig.vel.z = THREE.MathUtils.damp(activeRig.vel.z, moveZ * speed, 10, dt);
            // Smoothly rotate facing direction slightly toward motion
            const targetYaw = Math.atan2(moveX, moveZ);
            let deltaYaw = targetYaw - activeRig.root.rotation.y;
            while (deltaYaw > Math.PI) deltaYaw -= Math.PI * 2;
            while (deltaYaw < -Math.PI) deltaYaw += Math.PI * 2;
            activeRig.root.rotation.y += deltaYaw * Math.min(1, dt * 8);
          } else {
            activeRig.vel.x = THREE.MathUtils.damp(activeRig.vel.x, 0, 8, dt);
            activeRig.vel.z = THREE.MathUtils.damp(activeRig.vel.z, 0, 8, dt);
          }
        }

        // Update character physics, collisions, held moods, tracking, and idle animations
        for (let i = 0; i < rigList.length; i++) {
          const rig = rigList[i];
          const char = chars.find((c) => c.id === rig.id);
          if (!char) continue;

          const isActive = rig.id === activeIdRef.current;
          const isSpeaker = rig.id === speakerId;

          // Selection ring visibility (hidden during clean OBS/chroma/transparent outputs when HUD hidden)
          rig.selectionRing.visible = isActive && controlsEnabledRef.current && themeRef.current !== 'transparent' && themeRef.current !== 'green' && themeRef.current !== 'blue';

          // Horizontal velocity integration + soft drag for non-active bumped characters
          if (!isActive) {
            rig.vel.x = THREE.MathUtils.damp(rig.vel.x, 0, 6.5, dt);
            rig.vel.z = THREE.MathUtils.damp(rig.vel.z, 0, 6.5, dt);
          }
          rig.root.position.x = THREE.MathUtils.clamp(
            rig.root.position.x + rig.vel.x * dt,
            -STAGE_BOUNDS.x,
            STAGE_BOUNDS.x
          );
          rig.root.position.z = THREE.MathUtils.clamp(
            rig.root.position.z + rig.vel.z * dt,
            STAGE_BOUNDS.zMin,
            STAGE_BOUNDS.zMax
          );

          // Vertical jump physics
          rig.velY += GRAVITY * dt;
          rig.posY += rig.velY * dt;
          if (rig.posY <= 0) {
            rig.posY = 0;
            rig.velY = 0;
          }

          const moveSpeed = Math.hypot(rig.vel.x, rig.vel.z);

          // Update contact shadow scale based on height
          const shadowScale = Math.max(0.55, 1.0 - rig.posY * 0.28);
          rig.shadowPlane.scale.set(shadowScale, shadowScale, 1);

          // Soft elastic character-to-character bump collision
          for (let j = i + 1; j < rigList.length; j++) {
            const other = rigList[j];
            const dx = other.root.position.x - rig.root.position.x;
            const dz = other.root.position.z - rig.root.position.z;
            const dist = Math.hypot(dx, dz);
            const minDist = 0.88;
            if (dist > 0.001 && dist < minDist) {
              const nx = dx / dist;
              const nz = dz / dist;
              const overlap = (minDist - dist) * 0.52;
              rig.root.position.x -= nx * overlap;
              rig.root.position.z -= nz * overlap;
              other.root.position.x += nx * overlap;
              other.root.position.z += nz * overlap;
              const bounce = 0.9;
              rig.vel.x -= nx * bounce * dt * 8;
              rig.vel.z -= nz * bounce * dt * 8;
              other.vel.x += nx * bounce * dt * 8;
              other.vel.z += nz * bounce * dt * 8;
            }
          }

          // Smoothly damp HELD mood sliders (never auto-decay back to 0!)
          rig.currentHappiness = THREE.MathUtils.damp(rig.currentHappiness, char.mood.happiness / 100, 6.5, dt);
          rig.currentAnger = THREE.MathUtils.damp(rig.currentAnger, char.mood.anger / 100, 6.5, dt);
          rig.currentSadness = THREE.MathUtils.damp(rig.currentSadness, char.mood.sadness / 100, 6.5, dt);
          rig.currentSurprise = THREE.MathUtils.damp(rig.currentSurprise, char.mood.surprise / 100, 8.0, dt);

          const happy = rig.currentHappiness;
          const angry = rig.currentAnger;
          const sad = rig.currentSadness;
          const surprised = rig.currentSurprise;

          // Natural idle breathing & sway (faster when happy, heavier when sad)
          const phase = t + i * 1.9;
          const breathRate = 1.65 + happy * 0.45 - sad * 0.35;
          const breath = Math.sin(phase * breathRate);
          rig.bodyPivot.position.y = rig.posY + breath * 0.012;
          rig.torsoGroup.rotation.z = Math.sin(phase * 0.72) * (0.018 + happy * 0.025) + sad * -0.04;
          rig.torsoGroup.rotation.x = sad * 0.08 - happy * 0.02 + Math.min(0.18, moveSpeed * 0.05);

          // Walking leg swing
          if (moveSpeed > 0.12 && rig.posY <= 0.04) {
            const stride = Math.sin(t * 11.5 + i);
            rig.leftLegPivot.rotation.x = stride * 0.48;
            rig.rightLegPivot.rotation.x = -stride * 0.48;
            rig.bodyPivot.position.y += Math.abs(stride) * 0.045;
          } else {
            rig.leftLegPivot.rotation.x = THREE.MathUtils.damp(rig.leftLegPivot.rotation.x, 0, 10, dt);
            rig.rightLegPivot.rotation.x = THREE.MathUtils.damp(rig.rightLegPivot.rotation.x, 0, 10, dt);
          }

          // Head orientation: webcam tracking for active char, else look toward speaker / gentle idle
          let targetHeadYaw = Math.sin(phase * 0.55) * 0.06;
          let targetHeadPitch = Math.sin(phase * 0.85) * 0.03 + sad * 0.16 - happy * 0.04;
          let targetHeadRoll = Math.sin(phase * 0.6) * 0.025 + happy * 0.05;

          if (isActive && track.active) {
            targetHeadYaw = track.headYaw * 0.62;
            targetHeadPitch = track.headPitch * 0.42;
            targetHeadRoll = track.headRoll * 0.35;
          } else if (speakerId && !isSpeaker) {
            const speakerRig = rigs.get(speakerId);
            if (speakerRig) {
              const dx = speakerRig.root.position.x - rig.root.position.x;
              const dz = speakerRig.root.position.z - rig.root.position.z;
              const angleToSpeaker = Math.atan2(dx, dz) - rig.root.rotation.y;
              targetHeadYaw = THREE.MathUtils.clamp(angleToSpeaker * 0.55, -0.55, 0.55);
            }
          }

          // Action overlays (Wave, Jump, Spin, Nod, Cheer)
          let leftArmZ = -0.14 - happy * 0.06;
          let rightArmZ = 0.14 + happy * 0.06;
          let leftArmX = 0;
          let rightArmX = 0;
          let leftForeX = -0.12;
          let rightForeX = -0.12;

          if (rig.actionTimer > 0) {
            rig.actionTimer -= dt;
            if (rig.actionName === 'wave') {
              rightArmZ = 2.45;
              rightArmX = -0.2;
              rightForeX = Math.sin(t * 14) * 0.42;
            } else if (rig.actionName === 'cheer') {
              leftArmZ = -2.45;
              rightArmZ = 2.45;
              rig.bodyPivot.position.y += Math.abs(Math.sin(t * 10)) * 0.12;
            } else if (rig.actionName === 'spin') {
              rig.root.rotation.y += dt * 7.2;
              leftArmZ = -1.1;
              rightArmZ = 1.1;
            } else if (rig.actionName === 'nod') {
              targetHeadPitch += Math.sin(t * 12) * 0.24;
            } else if (rig.actionName === 'jump') {
              leftArmZ = -1.6;
              rightArmZ = 1.6;
            }
            if (rig.actionTimer <= 0) {
              rig.actionName = 'none';
            }
          } else if (moveSpeed > 0.12) {
            const swing = Math.sin(t * 11.5 + i);
            leftArmX = -swing * 0.4;
            rightArmX = swing * 0.4;
          }

          rig.leftArmPivot.rotation.z = THREE.MathUtils.damp(rig.leftArmPivot.rotation.z, leftArmZ, 10, dt);
          rig.rightArmPivot.rotation.z = THREE.MathUtils.damp(rig.rightArmPivot.rotation.z, rightArmZ, 10, dt);
          rig.leftArmPivot.rotation.x = THREE.MathUtils.damp(rig.leftArmPivot.rotation.x, leftArmX, 10, dt);
          rig.rightArmPivot.rotation.x = THREE.MathUtils.damp(rig.rightArmPivot.rotation.x, rightArmX, 10, dt);
          rig.leftForearmPivot.rotation.x = THREE.MathUtils.damp(rig.leftForearmPivot.rotation.x, leftForeX, 10, dt);
          rig.rightForearmPivot.rotation.x = THREE.MathUtils.damp(rig.rightForearmPivot.rotation.x, rightForeX, 10, dt);

          rig.currentHeadYaw = THREE.MathUtils.damp(rig.currentHeadYaw, targetHeadYaw, 10, dt);
          rig.currentHeadPitch = THREE.MathUtils.damp(rig.currentHeadPitch, targetHeadPitch, 10, dt);
          rig.currentHeadRoll = THREE.MathUtils.damp(rig.currentHeadRoll, targetHeadRoll, 10, dt);

          rig.headGroup.rotation.y = rig.currentHeadYaw;
          rig.headGroup.rotation.x = rig.currentHeadPitch;
          rig.headGroup.rotation.z = rig.currentHeadRoll;

          // Natural random eye blinking (overridden by webcam blink for active character)
          let blinkTarget = 0;
          if (isActive && track.active) {
            blinkTarget = (track.leftBlink + track.rightBlink) * 0.5;
          } else {
            rig.blinkTimer -= dt;
            if (!rig.isBlinking && rig.blinkTimer <= 0) {
              rig.isBlinking = true;
              rig.blinkDuration = 0.16;
              if (!rig.doubleBlinkQueued && Math.random() < 0.22) {
                rig.doubleBlinkQueued = true;
              }
            }
            if (rig.isBlinking) {
              rig.blinkDuration -= dt;
              const p = Math.max(0, rig.blinkDuration / 0.16);
              blinkTarget = Math.sin(p * Math.PI);
              if (rig.blinkDuration <= 0) {
                rig.isBlinking = false;
                if (rig.doubleBlinkQueued) {
                  rig.doubleBlinkQueued = false;
                  rig.blinkTimer = 0.11;
                } else {
                  rig.blinkTimer = 2.6 + Math.random() * 3.4;
                }
              }
            }
          }
          // Slightly narrowed eyes when angry or laughing happily
          const moodSquint = Math.max(0, angry * 0.22 + happy * 0.14 - surprised * 0.2);
          rig.currentBlink = THREE.MathUtils.damp(rig.currentBlink, Math.min(1, blinkTarget + moodSquint), 22, dt);

          // Rotate upper eyelid hemisphere from open (-PI*0.45) to closed (0.1)
          const lidAngle = THREE.MathUtils.lerp(-Math.PI * 0.48, 0.08, rig.currentBlink);
          rig.leftEyelid.rotation.x = lidAngle;
          rig.rightEyelid.rotation.x = lidAngle;

          // Subtle micro-saccade eye gaze drift
          rig.saccadeTimer -= dt;
          if (rig.saccadeTimer <= 0) {
            rig.saccadeTimer = 1.1 + Math.random() * 2.5;
            rig.saccadeTargetX = (Math.random() - 0.5) * 0.07;
            rig.saccadeTargetY = (Math.random() - 0.5) * 0.04;
          }
          rig.leftEyeBall.rotation.y = THREE.MathUtils.damp(rig.leftEyeBall.rotation.y, -Math.PI / 2 - 0.22 + rig.saccadeTargetX, 10, dt);
          rig.rightEyeBall.rotation.y = THREE.MathUtils.damp(rig.rightEyeBall.rotation.y, -Math.PI / 2 + 0.22 + rig.saccadeTargetX, 10, dt);

          // Eyebrows: respond to HELD moods + webcam browRaise
          const webcamBrow = isActive && track.active ? track.browRaise : 0;
          const browLift = THREE.MathUtils.clamp(
            happy * 0.02 + surprised * 0.055 - angry * 0.028 + sad * 0.01 + webcamBrow * 0.048,
            -0.045,
            0.065
          );
          const browTilt = angry * -0.42 + sad * 0.36 - surprised * 0.08;
          rig.currentBrowRaise = THREE.MathUtils.damp(rig.currentBrowRaise, browLift, 14, dt);
          rig.leftBrow.position.y = rig.baseBrowY + rig.currentBrowRaise;
          rig.rightBrow.position.y = rig.baseBrowY + rig.currentBrowRaise;
          rig.leftBrow.rotation.z = THREE.MathUtils.damp(rig.leftBrow.rotation.z, browTilt, 14, dt);
          rig.rightBrow.rotation.z = THREE.MathUtils.damp(rig.rightBrow.rotation.z, -browTilt, 14, dt);

          // Mouth opening (webcam mouth + live mic lip-sync + speech synthesis pulse)
          let mouthTarget = surprised * 0.72 + happy * 0.16;
          if (isActive && track.active) {
            mouthTarget = Math.max(mouthTarget, track.mouthOpen);
          }
          if (isActive && track.micLevel > 0.06) {
            mouthTarget = Math.max(mouthTarget, Math.min(1, track.micLevel * 1.45));
          }
          if (isSpeaker && speechPulse > 0.02) {
            mouthTarget = Math.max(mouthTarget, speechPulse);
          }
          rig.currentMouthOpen = THREE.MathUtils.damp(rig.currentMouthOpen, THREE.MathUtils.clamp(mouthTarget, 0, 1), 24, dt);
          rig.mouthOpenMesh.scale.y = Math.max(0.05, rig.currentMouthOpen * 1.15);
          rig.mouthOpenMesh.scale.x = surprised > 0.4 ? 0.72 : 1.0 + happy * 0.32;

          // Smile vs frown lip angles
          const smileAngle = happy * 0.45 - sad * 0.42 - angry * 0.25;
          rig.mouthSmileLeft.rotation.z = -smileAngle;
          rig.mouthSmileRight.rotation.z = smileAngle;
          rig.mouthSmileLeft.position.y = -rig.currentMouthOpen * 0.02 + smileAngle * 0.015;
          rig.mouthSmileRight.position.y = -rig.currentMouthOpen * 0.02 + smileAngle * 0.015;

          // Hair & accessories secondary spring physics
          const springForce = -rig.hairSpringAngle * 42 - rig.hairSpringVel * 6.5;
          const accelImpulse = (rig.currentHeadYaw * 0.4 + moveSpeed * 0.18 + rig.velY * 0.08);
          rig.hairSpringVel += (springForce + accelImpulse * 12) * dt;
          rig.hairSpringAngle = THREE.MathUtils.clamp(rig.hairSpringAngle + rig.hairSpringVel * dt, -0.45, 0.45);
          for (let h = 0; h < rig.hairSwayPivots.length; h++) {
            rig.hairSwayPivots[h].rotation.z = rig.hairSpringAngle * (h === 0 ? 1 : -1) * 0.55 + Math.sin(phase * 1.8) * 0.035;
            rig.hairSwayPivots[h].rotation.x = Math.min(0.28, moveSpeed * 0.08);
          }

          if (rig.wingLeftPivot && rig.wingRightPivot) {
            const flap = Math.sin(phase * (2.6 + happy * 2.0)) * 0.16;
            rig.wingLeftPivot.rotation.y = 0.2 + flap;
            rig.wingRightPivot.rotation.y = -0.2 - flap;
          }
          if (rig.capePivot) {
            rig.capePivot.rotation.x = 0.08 + moveSpeed * 0.12 + Math.sin(phase * 2.0) * 0.04;
          }
          if (rig.floatingOrb) {
            rig.floatingOrb.position.y = rig.baseOrbY + Math.sin(phase * 2.4) * 0.075;
            rig.floatingOrb.rotation.y = t * 1.2;
          }
          if (rig.catEarLeft && rig.catEarRight) {
            const wiggle = happy * Math.sin(phase * 5.0) * 0.09 + rig.hairSpringAngle * 0.18;
            rig.catEarLeft.rotation.z = wiggle;
            rig.catEarRight.rotation.z = -wiggle;
          }
        }

        // Update interactive physics props on the stage
        const stageEnv = stageEnvRef.current;
        if (stageEnv) {
          for (const prop of stageEnv.props) {
            prop.vel.y += GRAVITY * dt;
            prop.mesh.position.addScaledVector(prop.vel, dt);
            prop.mesh.rotation.x += prop.rotVel.x * dt;
            prop.mesh.rotation.y += prop.rotVel.y * dt;
            prop.mesh.rotation.z += prop.rotVel.z * dt;

            // Floor bounce & friction
            if (prop.mesh.position.y <= prop.radius) {
              prop.mesh.position.y = prop.radius;
              if (Math.abs(prop.vel.y) > 0.35) {
                prop.vel.y = -prop.vel.y * prop.restitution;
              } else {
                prop.vel.y = 0;
              }
              prop.vel.x *= Math.pow(0.28, dt);
              prop.vel.z *= Math.pow(0.28, dt);
              prop.rotVel.multiplyScalar(Math.pow(0.22, dt));
            }

            // Stage bounds bounce
            if (Math.abs(prop.mesh.position.x) > STAGE_BOUNDS.x) {
              prop.mesh.position.x = Math.sign(prop.mesh.position.x) * STAGE_BOUNDS.x;
              prop.vel.x = -prop.vel.x * 0.65;
            }
            if (prop.mesh.position.z < STAGE_BOUNDS.zMin || prop.mesh.position.z > STAGE_BOUNDS.zMax) {
              prop.mesh.position.z = THREE.MathUtils.clamp(prop.mesh.position.z, STAGE_BOUNDS.zMin, STAGE_BOUNDS.zMax);
              prop.vel.z = -prop.vel.z * 0.65;
            }

            // Character bumping physics props
            for (const rig of rigList) {
              _tempVec.set(
                prop.mesh.position.x - rig.root.position.x,
                0,
                prop.mesh.position.z - rig.root.position.z
              );
              const d = _tempVec.length();
              const hitR = prop.radius + 0.36;
              if (d > 0.001 && d < hitR && rig.posY < 0.85) {
                _tempVec.normalize();
                const push = hitR - d;
                prop.mesh.position.addScaledVector(_tempVec, push);
                const charSpeed = Math.hypot(rig.vel.x, rig.vel.z);
                const impulse = Math.max(1.8, charSpeed * 1.45);
                prop.vel.x += _tempVec.x * impulse;
                prop.vel.z += _tempVec.z * impulse;
                prop.vel.y = Math.max(prop.vel.y, 2.2);
                prop.rotVel.set(Math.random() * 4, Math.random() * 4, Math.random() * 4);
              }
            }
          }
        }

        renderer.render(scene, camera);

        if (isSoftwareGl) afterDraw(tick);
        else frameId = requestAnimationFrame(tick);
      };

      tick();

      return () => {
        disposed = true;
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
        resizeObserver.disconnect();
        window.removeEventListener('resize', handleResize);
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
        renderer.domElement.removeEventListener('pointerdown', onPointerDown);
        renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
        controls.removeEventListener('start', onControlsStart);
        controls.dispose();
        for (const rig of rigsRef.current.values()) {
          disposeAvatarRig(rig);
        }
        rigsRef.current.clear();
        if (stageEnvRef.current) {
          stageEnvRef.current.dispose();
          stageEnvRef.current = null;
        }
        envTex.dispose();
        renderer.dispose();
        if (renderer.domElement.parentElement === mount) {
          mount.removeChild(renderer.domElement);
        }
      };
    }, []);

    return (
      <div
        ref={mountRef}
        className="w-full h-full select-none"
        aria-label="3D VTuber broadcast stage"
      />
    );
  }
);
