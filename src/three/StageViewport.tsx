import React, { useEffect, useImperativeHandle, useRef, forwardRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type {
  BadgePlacement,
  CalloutKind,
  CameraPreset,
  EmoteCustomizationMap,
  EmoteType,
  ExpressionAction,
  StageTheme,
  StreamPlatform,
  VTuberCharacter,
} from '../types/vtuber';
import {
  buildAvatarRig,
  disposeAvatarRig,
  hashAppearance,
  type AvatarRig,
} from './avatarBuilder';
import { buildStageEnvironment, type StageEnvironmentHandle } from './stageEnvironment';
import {
  createCalloutTexture,
  createChannelBadgeTexture,
  createEmoteTexture,
} from './textures';

export interface CharacterTransformSnapshot {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export interface StageViewportHandle {
  getCanvas: () => HTMLCanvasElement | null;
  captureSnapshot: () => string | null;
  triggerAction: (characterId: string, action: ExpressionAction) => void;
  spawnEmotes: (characterId: string, emote: EmoteType, count?: number) => void;
  spawnCallout: (
    characterId: string,
    author: string,
    text: string,
    kind: CalloutKind,
    platform?: StreamPlatform
  ) => void;
  resetPositions: () => void;
  getTransforms: () => Record<string, CharacterTransformSnapshot>;
  applyRemoteTransforms: (transforms: Record<string, CharacterTransformSnapshot>) => void;
}

interface StageViewportProps {
  characters: VTuberCharacter[];
  activeCharacterId: string;
  onSelectCharacter: (id: string) => void;
  stageTheme: StageTheme;
  cameraPreset: CameraPreset;
  micLevelRef: React.MutableRefObject<number>;
  speakingCharacterId: string | null;
  speechPulseRef: React.MutableRefObject<number>;
  controlsEnabled: boolean;
  emoteConfigs?: EmoteCustomizationMap;
}

interface FloatingEmote {
  sprite: THREE.Sprite;
  age: number;
  life: number;
  baseX: number;
  baseZ: number;
  speedY: number;
  swayAmp: number;
  swayFreq: number;
  phase: number;
}

interface FloatingCallout {
  sprite: THREE.Sprite;
  texture: THREE.CanvasTexture;
  age: number;
  life: number;
  baseX: number;
  baseZ: number;
  speedY: number;
  swayAmp: number;
  swayFreq: number;
  phase: number;
}

interface ChannelBadgeEntry {
  sprite: THREE.Sprite;
  texture: THREE.CanvasTexture;
  hash: string;
  placement: BadgePlacement;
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
      micLevelRef,
      speakingCharacterId,
      speechPulseRef,
      controlsEnabled,
      emoteConfigs,
    },
    ref
  ) {
    const mountRef = useRef<HTMLDivElement>(null);

    const charactersRef = useRef(characters);
    const activeIdRef = useRef(activeCharacterId);
    const themeRef = useRef(stageTheme);
    const presetRef = useRef(cameraPreset);
    const speakingIdRef = useRef(speakingCharacterId);
    const controlsEnabledRef = useRef(controlsEnabled);
    const emoteConfigsRef = useRef(emoteConfigs);
    const onSelectRef = useRef(onSelectCharacter);

    charactersRef.current = characters;
    activeIdRef.current = activeCharacterId;
    themeRef.current = stageTheme;
    presetRef.current = cameraPreset;
    speakingIdRef.current = speakingCharacterId;
    controlsEnabledRef.current = controlsEnabled;
    emoteConfigsRef.current = emoteConfigs;
    onSelectRef.current = onSelectCharacter;

    const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
    const sceneRef = useRef<THREE.Scene | null>(null);
    const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
    const rigsRef = useRef<Map<string, AvatarRig>>(new Map());
    const stageEnvRef = useRef<StageEnvironmentHandle | null>(null);
    const emotesRef = useRef<FloatingEmote[]>([]);
    const calloutsRef = useRef<FloatingCallout[]>([]);
    const channelBadgesRef = useRef<Map<string, ChannelBadgeEntry>>(new Map());
    const emoteTexturesRef = useRef<Map<string, THREE.CanvasTexture>>(new Map());
    const remoteTargetsRef = useRef<Record<string, CharacterTransformSnapshot>>({});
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
        rig.actionTimer = action === 'jump' ? 0.65 : action === 'spin' ? 1.15 : action === 'bow' ? 1.6 : 1.55;
        if (action === 'jump' && rig.posY <= 0.02) {
          rig.velY = 5.6;
        }
      },
      spawnEmotes: (characterId: string, emote: EmoteType, count = 8) => {
        const scene = sceneRef.current;
        if (!scene) return;
        const rig = rigsRef.current.get(characterId);
        const cx = rig ? rig.root.position.x : 0;
        const cz = rig ? rig.root.position.z : 0;
        const startY = rig ? 1.05 * rig.baseScale : 1.05;

        const customCfg = emoteConfigsRef.current?.[emote];
        const imgSig = customCfg?.customImageDataUrl
          ? `${customCfg.customImageDataUrl.length}:${customCfg.customImageDataUrl.slice(-24)}`
          : 'def';
        const cacheKey = `${emote}|${customCfg?.label ?? ''}|${imgSig}`;

        let tex = emoteTexturesRef.current.get(cacheKey);
        if (!tex) {
          tex = createEmoteTexture(emote, customCfg);
          emoteTexturesRef.current.set(cacheKey, tex);
          // Bound cache growth cleanly
          if (emoteTexturesRef.current.size > 20) {
            const oldestKey = emoteTexturesRef.current.keys().next().value;
            if (oldestKey && oldestKey !== cacheKey) {
              emoteTexturesRef.current.get(oldestKey)?.dispose();
              emoteTexturesRef.current.delete(oldestKey);
            }
          }
        }

        for (let i = 0; i < count; i++) {
          const mat = new THREE.SpriteMaterial({
            map: tex,
            transparent: true,
            opacity: 1,
            depthWrite: false,
          });
          const sprite = new THREE.Sprite(mat);
          const angle = (i / count) * Math.PI * 2 + Math.random() * 0.5;
          const radius = 0.48 + Math.random() * 0.72;
          const bx = cx + Math.cos(angle) * radius;
          const bz = cz + Math.sin(angle) * radius * 0.65;
          sprite.position.set(bx, startY + Math.random() * 0.45, bz);
          sprite.scale.set(0.01, 0.01, 1);
          scene.add(sprite);

          emotesRef.current.push({
            sprite,
            age: -i * 0.08, // gentle staggered stream flow!
            life: 2.3 + Math.random() * 0.9,
            baseX: bx,
            baseZ: bz,
            speedY: 0.72 + Math.random() * 0.48,
            swayAmp: 0.14 + Math.random() * 0.16,
            swayFreq: 2.6 + Math.random() * 1.4,
            phase: Math.random() * Math.PI * 2,
          });
        }
      },
      spawnCallout: (
        characterId: string,
        author: string,
        text: string,
        kind: CalloutKind,
        platform?: StreamPlatform
      ) => {
        const scene = sceneRef.current;
        if (!scene) return;
        const cleanText = text.trim();
        if (!cleanText) return;
        const rig = rigsRef.current.get(characterId);
        const cx = rig ? rig.root.position.x : 0;
        const cz = rig ? rig.root.position.z : 0;
        const startY = rig ? 1.55 * rig.baseScale : 1.55;

        // Keep at most 6 simultaneous flowing callouts so the screen stays crisp
        if (calloutsRef.current.length >= 6) {
          const oldest = calloutsRef.current.shift()!;
          scene.remove(oldest.sprite);
          oldest.sprite.material.dispose();
          oldest.texture.dispose();
        }

        const texture = createCalloutTexture(author, cleanText, kind, platform);
        const mat = new THREE.SpriteMaterial({
          map: texture,
          transparent: true,
          opacity: 0,
          depthWrite: false,
        });
        const sprite = new THREE.Sprite(mat);
        const sideOffset = (Math.random() - 0.5) * 0.65;
        const bx = cx + sideOffset;
        const bz = cz + 0.32;
        sprite.position.set(bx, startY, bz);
        sprite.scale.set(0.01, 0.01, 1);
        scene.add(sprite);

        calloutsRef.current.push({
          sprite,
          texture,
          age: 0,
          life: 4.4,
          baseX: bx,
          baseZ: bz,
          speedY: 0.34,
          swayAmp: 0.08,
          swayFreq: 1.8,
          phase: Math.random() * Math.PI * 2,
        });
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
          remoteTargetsRef.current[c.id] = { x: spread, y: 0, z: 0, yaw: 0 };
        });
      },
      getTransforms: () => {
        const out: Record<string, CharacterTransformSnapshot> = {};
        for (const [id, rig] of rigsRef.current.entries()) {
          out[id] = {
            x: Number(rig.root.position.x.toFixed(3)),
            y: Number(rig.posY.toFixed(3)),
            z: Number(rig.root.position.z.toFixed(3)),
            yaw: Number(rig.root.rotation.y.toFixed(3)),
          };
        }
        return out;
      },
      applyRemoteTransforms: (transforms: Record<string, CharacterTransformSnapshot>) => {
        remoteTargetsRef.current = { ...transforms };
      },
    }));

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
      controls.minDistance = 1.3;
      controls.maxDistance = 12.0;
      controls.maxPolarAngle = Math.PI * 0.51;
      controls.minPolarAngle = 0.15;
      controls.update();

      const onControlsStart = () => {
        camTransitioningRef.current = false;
      };
      controls.addEventListener('start', onControlsStart);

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
        } else if (theme === 'green') {
          scene.background = new THREE.Color('#00b140');
          scene.fog = null;
          renderer.setClearColor(0x00b140, 1);
        } else if (theme === 'blue') {
          scene.background = new THREE.Color('#0047bb');
          scene.fog = null;
          renderer.setClearColor(0x0047bb, 1);
        } else if (theme === 'courtyard') {
          scene.background = new THREE.Color('#cfdce6');
          scene.fog = new THREE.Fog('#cfdce6', 11, 28);
          renderer.setClearColor(0xcfdce6, 1);
          hemi.color.set('#e0f2fe');
          hemi.groundColor.set('#9c927d');
          keyLight.color.set('#fff5e0');
        } else if (theme === 'rooftop') {
          scene.background = new THREE.Color('#13192b');
          scene.fog = new THREE.Fog('#13192b', 9, 25);
          renderer.setClearColor(0x13192b, 1);
          hemi.color.set('#7aa2f7');
          hemi.groundColor.set('#1e1b2e');
          keyLight.color.set('#fde68a');
        } else {
          scene.background = new THREE.Color('#141720');
          scene.fog = new THREE.Fog('#141720', 10, 24);
          renderer.setClearColor(0x141720, 1);
          hemi.color.set('#c7dcf5');
          hemi.groundColor.set('#3b3228');
          keyLight.color.set('#fff2dd');
        }
      };

      const syncCharacters = (chars: VTuberCharacter[]) => {
        const rigs = rigsRef.current;
        const badges = channelBadgesRef.current;
        const stageChars = chars.filter((c) => c.onStage);
        const stageIds = new Set(stageChars.map((c) => c.id));

        for (const [id, rig] of rigs.entries()) {
          if (!stageIds.has(id)) {
            scene.remove(rig.root);
            disposeAvatarRig(rig);
            rigs.delete(id);
            const oldBadge = badges.get(id);
            if (oldBadge) {
              scene.remove(oldBadge.sprite);
              oldBadge.sprite.material.dispose();
              oldBadge.texture.dispose();
              badges.delete(id);
            }
          }
        }

        for (const c of stageChars) {
          const h = hashAppearance(c.appearance);
          const existing = rigs.get(c.id);
          if (!existing || existing.appearanceHash !== h) {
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

          // Sync swaying Dedicated Channel Badge (platform logo or custom logo + readable handle)
          const ch = c.channel;
          if (ch && ch.mode === 'dedicated') {
            const validPlacements: BadgePlacement[] = [
              'above',
              'topLeft',
              'topRight',
              'sideLeft',
              'side',
              'feet',
            ];
            const placement: BadgePlacement = validPlacements.includes(ch.placement)
              ? ch.placement
              : 'above';
            const logoKey = ch.customLogoDataUrl ? `${ch.customLogoDataUrl.length}:${ch.customLogoDataUrl.slice(-24)}` : 'default';
            const badgeHash = `${ch.platform}|${ch.handle.trim()}|${placement}|${logoKey}`;
            const curBadge = badges.get(c.id);
            if (!curBadge || curBadge.hash !== badgeHash) {
              if (curBadge) {
                scene.remove(curBadge.sprite);
                curBadge.sprite.material.dispose();
                curBadge.texture.dispose();
              }
              const texture = createChannelBadgeTexture(ch.platform, ch.handle, ch.customLogoDataUrl);
              const mat = new THREE.SpriteMaterial({
                map: texture,
                transparent: true,
                depthWrite: false,
              });
              const sprite = new THREE.Sprite(mat);
              sprite.scale.set(0.92, 0.49, 1);
              scene.add(sprite);
              badges.set(c.id, { sprite, texture, hash: badgeHash, placement });
            }
          } else {
            const oldBadge = badges.get(c.id);
            if (oldBadge) {
              scene.remove(oldBadge.sprite);
              oldBadge.sprite.material.dispose();
              oldBadge.texture.dispose();
              badges.delete(c.id);
            }
          }
        }
      };

      syncStageTheme(themeRef.current);
      syncCharacters(charactersRef.current);

      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }

      const pressedKeys = new Set<string>();
      const onKeyDown = (e: KeyboardEvent) => {
        if (!controlsEnabledRef.current) return;
        const target = e.target as HTMLElement | null;
        if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
          return;
        }
        if (e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) {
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

      const onPointerDown = (e: PointerEvent) => {
        if (!controlsEnabledRef.current) return;
        const rect = renderer.domElement.getBoundingClientRect();
        _pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        _pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        _raycaster.setFromCamera(_pointerNdc, camera);

        const stageEnv = stageEnvRef.current;
        if (stageEnv && stageEnv.props.length > 0) {
          const propHits = _raycaster.intersectObjects(stageEnv.props.map((p) => p.mesh), false);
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

        for (const [id, rig] of rigsRef.current.entries()) {
          const hits = _raycaster.intersectObject(rig.root, true);
          if (hits.length > 0) {
            onSelectRef.current(id);
            return;
          }
        }
      };
      renderer.domElement.addEventListener('pointerdown', onPointerDown);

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

      const onContextLost = (ev: Event) => ev.preventDefault();
      renderer.domElement.addEventListener('webglcontextlost', onContextLost);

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

        const micLevel = micLevelRef.current;
        const speechPulse = speechPulseRef.current;
        const speakerId = speakingIdRef.current;
        const chars = charactersRef.current;
        const rigs = rigsRef.current;
        const rigList = Array.from(rigs.values());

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

        for (let i = 0; i < rigList.length; i++) {
          const rig = rigList[i];
          const char = chars.find((c) => c.id === rig.id);
          if (!char) continue;

          const isActive = rig.id === activeIdRef.current;
          const isSpeaker = rig.id === speakerId;

          rig.selectionRing.visible =
            isActive &&
            controlsEnabledRef.current &&
            themeRef.current !== 'transparent' &&
            themeRef.current !== 'green' &&
            themeRef.current !== 'blue';

          if (!controlsEnabledRef.current) {
            // OBS Browser Source read-only mirror: smoothly track live remote positions from the control app
            const remote = remoteTargetsRef.current[rig.id];
            if (remote) {
              rig.root.position.x = THREE.MathUtils.damp(rig.root.position.x, remote.x, 10, dt);
              rig.root.position.z = THREE.MathUtils.damp(rig.root.position.z, remote.z, 10, dt);
              rig.posY = THREE.MathUtils.damp(rig.posY, remote.y, 12, dt);
              let dyaw = remote.yaw - rig.root.rotation.y;
              while (dyaw > Math.PI) dyaw -= Math.PI * 2;
              while (dyaw < -Math.PI) dyaw += Math.PI * 2;
              rig.root.rotation.y += dyaw * Math.min(1, dt * 10);
              rig.vel.set(0, 0, 0);
              rig.velY = 0;
            }
          } else {
            if (!isActive) {
              rig.vel.x = THREE.MathUtils.damp(rig.vel.x, 0, 6.5, dt);
              rig.vel.z = THREE.MathUtils.damp(rig.vel.z, 0, 6.5, dt);
            }
            rig.root.position.x = THREE.MathUtils.clamp(rig.root.position.x + rig.vel.x * dt, -STAGE_BOUNDS.x, STAGE_BOUNDS.x);
            rig.root.position.z = THREE.MathUtils.clamp(rig.root.position.z + rig.vel.z * dt, STAGE_BOUNDS.zMin, STAGE_BOUNDS.zMax);

            rig.velY += GRAVITY * dt;
            rig.posY += rig.velY * dt;
            if (rig.posY <= 0) {
              rig.posY = 0;
              rig.velY = 0;
            }
          }

          const moveSpeed = Math.hypot(rig.vel.x, rig.vel.z);
          const shadowScale = Math.max(0.55, 1.0 - rig.posY * 0.28);
          rig.shadowPlane.scale.set(shadowScale, shadowScale, 1);

          // Character-to-character soft collision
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

          // Held mood sliders (persist continuously!)
          rig.currentHappiness = THREE.MathUtils.damp(rig.currentHappiness, char.mood.happiness / 100, 6.5, dt);
          rig.currentAnger = THREE.MathUtils.damp(rig.currentAnger, char.mood.anger / 100, 6.5, dt);
          rig.currentSadness = THREE.MathUtils.damp(rig.currentSadness, char.mood.sadness / 100, 6.5, dt);
          rig.currentSurprise = THREE.MathUtils.damp(rig.currentSurprise, char.mood.surprise / 100, 8.0, dt);

          const happy = rig.currentHappiness;
          const angry = rig.currentAnger;
          const sad = rig.currentSadness;
          const surprised = rig.currentSurprise;

          const phase = t + i * 1.9;
          const breathRate = 1.65 + happy * 0.45 - sad * 0.35;
          const breath = Math.sin(phase * breathRate);
          rig.bodyPivot.position.y = rig.posY + breath * 0.014;
          rig.torsoGroup.rotation.z = Math.sin(phase * 0.72) * (0.018 + happy * 0.025) + sad * -0.04;
          let torsoPitch = sad * 0.08 - happy * 0.02 + Math.min(0.18, moveSpeed * 0.05);

          if (moveSpeed > 0.12 && rig.posY <= 0.04) {
            const stride = Math.sin(t * 11.5 + i);
            rig.leftLegPivot.rotation.x = stride * 0.48;
            rig.rightLegPivot.rotation.x = -stride * 0.48;
            rig.bodyPivot.position.y += Math.abs(stride) * 0.045;
          } else {
            rig.leftLegPivot.rotation.x = THREE.MathUtils.damp(rig.leftLegPivot.rotation.x, 0, 10, dt);
            rig.rightLegPivot.rotation.x = THREE.MathUtils.damp(rig.rightLegPivot.rotation.x, 0, 10, dt);
          }

          // Head orientation (responsive live cam head tracking!)
          let targetHeadYaw = Math.sin(phase * 0.55) * 0.06;
          let targetHeadPitch = Math.sin(phase * 0.85) * 0.03 + sad * 0.16 - happy * 0.04;
          let targetHeadRoll = Math.sin(phase * 0.6) * 0.025 + happy * 0.05;

          if (speakerId && !isSpeaker) {
            const speakerRig = rigs.get(speakerId);
            if (speakerRig) {
              const dx = speakerRig.root.position.x - rig.root.position.x;
              const dz = speakerRig.root.position.z - rig.root.position.z;
              const angleToSpeaker = Math.atan2(dx, dz) - rig.root.rotation.y;
              targetHeadYaw = THREE.MathUtils.clamp(angleToSpeaker * 0.55, -0.55, 0.55);
            }
          }

          // Arms & Hand Gestures (keyboard/CTA hotkeys + natural idle breath)
          let leftArmZ = -0.14 - happy * 0.06 + Math.sin(phase * 1.4) * 0.025;
          let rightArmZ = 0.14 + happy * 0.06 - Math.sin(phase * 1.4) * 0.025;
          let leftArmX = 0;
          let rightArmX = 0;
          let leftForeX = -0.12;
          let rightForeX = -0.12;

          if (rig.actionTimer > 0) {
            rig.actionTimer -= dt;
            if (rig.actionName === 'wave') {
              rightArmZ = 2.48;
              rightArmX = -0.2;
              rightForeX = Math.sin(t * 14) * 0.45;
            } else if (rig.actionName === 'waveLeft') {
              leftArmZ = -2.48;
              leftArmX = -0.2;
              leftForeX = Math.sin(t * 14) * 0.45;
            } else if (rig.actionName === 'raiseRight') {
              rightArmZ = 2.55;
            } else if (rig.actionName === 'raiseLeft') {
              leftArmZ = -2.55;
            } else if (rig.actionName === 'peace') {
              rightArmZ = 1.95;
              rightArmX = -0.45;
              rightForeX = -0.65;
              targetHeadRoll += 0.18;
            } else if (rig.actionName === 'bow') {
              torsoPitch = 0.56;
              targetHeadPitch = 0.35;
              leftArmZ = -0.05;
              rightArmZ = 0.05;
            } else if (rig.actionName === 'cheer') {
              leftArmZ = -2.48;
              rightArmZ = 2.48;
              rig.bodyPivot.position.y += Math.abs(Math.sin(t * 10)) * 0.13;
            } else if (rig.actionName === 'spin') {
              rig.root.rotation.y += dt * 7.2;
              leftArmZ = -1.1;
              rightArmZ = 1.1;
            } else if (rig.actionName === 'nod') {
              targetHeadPitch += Math.sin(t * 12) * 0.28;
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

          rig.torsoGroup.rotation.x = THREE.MathUtils.damp(rig.torsoGroup.rotation.x, torsoPitch, 9, dt);
          rig.leftArmPivot.rotation.z = THREE.MathUtils.damp(rig.leftArmPivot.rotation.z, leftArmZ, 12, dt);
          rig.rightArmPivot.rotation.z = THREE.MathUtils.damp(rig.rightArmPivot.rotation.z, rightArmZ, 12, dt);
          rig.leftArmPivot.rotation.x = THREE.MathUtils.damp(rig.leftArmPivot.rotation.x, leftArmX, 12, dt);
          rig.rightArmPivot.rotation.x = THREE.MathUtils.damp(rig.rightArmPivot.rotation.x, rightArmX, 12, dt);
          rig.leftForearmPivot.rotation.x = THREE.MathUtils.damp(rig.leftForearmPivot.rotation.x, leftForeX, 12, dt);
          rig.rightForearmPivot.rotation.x = THREE.MathUtils.damp(rig.rightForearmPivot.rotation.x, rightForeX, 12, dt);

          rig.currentHeadYaw = THREE.MathUtils.damp(rig.currentHeadYaw, targetHeadYaw, 13, dt);
          rig.currentHeadPitch = THREE.MathUtils.damp(rig.currentHeadPitch, targetHeadPitch, 13, dt);
          rig.currentHeadRoll = THREE.MathUtils.damp(rig.currentHeadRoll, targetHeadRoll, 13, dt);

          rig.headGroup.rotation.y = rig.currentHeadYaw;
          rig.headGroup.rotation.x = rig.currentHeadPitch;
          rig.headGroup.rotation.z = rig.currentHeadRoll;

          // ---- UNMISTAKABLE AUTONOMOUS BLINKING (Squash Eye Socket + Sweeping Lash Bar) ----
          let blinkTarget = 0;
          rig.blinkTimer -= dt;
          if (!rig.isBlinking && rig.blinkTimer <= 0) {
            rig.isBlinking = true;
            rig.blinkDuration = 0.17;
            if (!rig.doubleBlinkQueued && Math.random() < 0.24) {
              rig.doubleBlinkQueued = true;
            }
          }
          if (rig.isBlinking) {
            rig.blinkDuration -= dt;
            const prog = Math.max(0, rig.blinkDuration / 0.17);
            const autoBlink = Math.sin(prog * Math.PI);
            blinkTarget = Math.max(blinkTarget, autoBlink);
            if (rig.blinkDuration <= 0) {
              rig.isBlinking = false;
              if (rig.doubleBlinkQueued) {
                rig.doubleBlinkQueued = false;
                rig.blinkTimer = 0.11;
              } else {
                rig.blinkTimer = 2.4 + Math.random() * 3.0;
              }
            }
          }

          const moodSquint = Math.max(0, angry * 0.22 + happy * 0.12 - surprised * 0.2);
          rig.currentBlink = THREE.MathUtils.damp(rig.currentBlink, Math.min(1, blinkTarget + moodSquint), 28, dt);

          const openScaleY = Math.max(0.06, (1 - rig.currentBlink) * (1 + surprised * 0.16));
          rig.leftEyeSocket.scale.y = openScaleY;
          rig.rightEyeSocket.scale.y = openScaleY;

          // Sweeping upper lash line visibly moves down across the eye on blink!
          const lashDrop = rig.currentBlink * 0.065;
          rig.leftClosedLash.position.y = rig.baseEyeY + 0.045 - lashDrop;
          rig.rightClosedLash.position.y = rig.baseEyeY + 0.045 - lashDrop;
          rig.leftClosedLash.scale.y = 1.0 + rig.currentBlink * 1.1;
          rig.rightClosedLash.scale.y = 1.0 + rig.currentBlink * 1.1;

          // Subtle micro-saccade eye gaze drift
          rig.saccadeTimer -= dt;
          if (rig.saccadeTimer <= 0) {
            rig.saccadeTimer = 1.1 + Math.random() * 2.5;
            rig.saccadeTargetX = (Math.random() - 0.5) * 0.08;
            rig.saccadeTargetY = (Math.random() - 0.5) * 0.04;
          }
          rig.leftEyeBall.rotation.y = THREE.MathUtils.damp(rig.leftEyeBall.rotation.y, -Math.PI / 2 - 0.2 + rig.saccadeTargetX, 10, dt);
          rig.rightEyeBall.rotation.y = THREE.MathUtils.damp(rig.rightEyeBall.rotation.y, -Math.PI / 2 + 0.2 + rig.saccadeTargetX, 10, dt);

          // Eyebrows: respond visibly to held moods
          const browLift = THREE.MathUtils.clamp(
            happy * 0.022 + surprised * 0.06 - angry * 0.032 + sad * 0.01,
            -0.055,
            0.095
          );
          const browTilt = angry * -0.42 + sad * 0.36 - surprised * 0.1;
          rig.currentBrowRaise = THREE.MathUtils.damp(rig.currentBrowRaise, browLift, 18, dt);
          rig.leftBrow.position.y = rig.baseBrowY + rig.currentBrowRaise;
          rig.rightBrow.position.y = rig.baseBrowY + rig.currentBrowRaise;
          rig.leftBrow.rotation.z = THREE.MathUtils.damp(rig.leftBrow.rotation.z, browTilt, 16, dt);
          rig.rightBrow.rotation.z = THREE.MathUtils.damp(rig.rightBrow.rotation.z, -browTilt, 16, dt);

          // Mouth opening (live mic lip-sync + speech synthesis pulse)
          let mouthTarget = surprised * 0.72 + happy * 0.16;
          if (isActive && micLevel > 0.05) {
            mouthTarget = Math.max(mouthTarget, Math.min(1, micLevel * 1.5));
          }
          if (isSpeaker && speechPulse > 0.02) {
            mouthTarget = Math.max(mouthTarget, speechPulse);
          }
          rig.currentMouthOpen = THREE.MathUtils.damp(rig.currentMouthOpen, THREE.MathUtils.clamp(mouthTarget, 0, 1), 26, dt);
          rig.mouthOpenMesh.scale.y = Math.max(0.05, rig.currentMouthOpen * 1.2);
          rig.mouthOpenMesh.scale.x = surprised > 0.4 ? 0.72 : 1.0 + happy * 0.32;

          const smileAngle = happy * 0.45 - sad * 0.42 - angry * 0.25;
          rig.mouthSmileLeft.rotation.z = -smileAngle;
          rig.mouthSmileRight.rotation.z = smileAngle;
          rig.mouthSmileLeft.position.y = -rig.currentMouthOpen * 0.02 + smileAngle * 0.015;
          rig.mouthSmileRight.position.y = -rig.currentMouthOpen * 0.02 + smileAngle * 0.015;

          // Secondary live motion on EVERY store item (hair, side locks, capes, wings, halos, orbs, ears, tail)
          const springForce = -rig.hairSpringAngle * 42 - rig.hairSpringVel * 6.5;
          const accelImpulse = rig.currentHeadYaw * 0.45 + moveSpeed * 0.22 + rig.velY * 0.09;
          rig.hairSpringVel += (springForce + accelImpulse * 12) * dt;
          rig.hairSpringAngle = THREE.MathUtils.clamp(rig.hairSpringAngle + rig.hairSpringVel * dt, -0.48, 0.48);
          for (let h = 0; h < rig.hairSwayPivots.length; h++) {
            const sign = h % 2 === 0 ? 1 : -1;
            rig.hairSwayPivots[h].rotation.z = rig.hairSpringAngle * sign * 0.52 + Math.sin(phase * 2.1 + h * 0.9) * 0.05;
            rig.hairSwayPivots[h].rotation.x = Math.min(0.32, moveSpeed * 0.09) + Math.sin(phase * 1.5 + h) * 0.025;
          }

          if (rig.tailPivot) {
            rig.tailPivot.rotation.y = Math.sin(phase * (2.6 + happy * 3.0)) * (0.30 + happy * 0.28);
            rig.tailPivot.rotation.x = Math.sin(phase * 1.8) * 0.08;
          }
          if (rig.wingLeftPivot && rig.wingRightPivot) {
            const flap = Math.sin(phase * (2.8 + happy * 2.4)) * (0.18 + (rig.posY > 0.05 ? 0.28 : 0));
            rig.wingLeftPivot.rotation.y = 0.2 + flap;
            rig.wingRightPivot.rotation.y = -0.2 - flap;
          }
          if (rig.capePivot) {
            rig.capePivot.rotation.x = 0.08 + moveSpeed * 0.16 + Math.sin(phase * 2.3) * 0.07;
            rig.capePivot.rotation.z = rig.hairSpringAngle * 0.28 + Math.sin(phase * 1.6) * 0.04;
          }
          if (rig.floatingOrb) {
            rig.floatingOrb.position.y = rig.baseOrbY + Math.sin(phase * 2.4) * 0.085;
            rig.floatingOrb.rotation.y = t * 1.35;
          }
          if (rig.runeHaloOuter) {
            rig.runeHaloOuter.rotation.z = t * 0.55;
            rig.runeHaloOuter.position.y = (rig.runeHaloOuter.userData.baseY ?? rig.runeHaloOuter.position.y) + Math.sin(phase * 1.9) * 0.022;
            if (rig.runeHaloOuter.userData.baseY === undefined) rig.runeHaloOuter.userData.baseY = rig.runeHaloOuter.position.y;
          }
          if (rig.runeHaloInner) {
            rig.runeHaloInner.rotation.z = -t * 0.9;
          }
          if (rig.orbitOrbsGroup) {
            rig.orbitOrbsGroup.rotation.y = t * 0.95;
            rig.orbitOrbsGroup.rotation.x = Math.sin(t * 0.6) * 0.14;
            for (let oi = 0; oi < rig.orbitOrbsGroup.children.length; oi++) {
              const child = rig.orbitOrbsGroup.children[oi];
              child.position.y = Math.sin(t * 2.6 + oi * 2.1) * 0.22 + 0.12;
              child.rotation.y = t * 2.2 + oi;
            }
          }
          if (rig.handOrbGroup) {
            rig.handOrbGroup.rotation.y = t * 2.8;
            rig.handOrbGroup.rotation.x = Math.sin(t * 2.1) * 0.35;
            rig.handOrbGroup.position.y = 0.08 + Math.sin(t * 3.4) * 0.026;
          }
          if (rig.floorAuraMesh) {
            rig.floorAuraMesh.rotation.z = -t * 0.25;
            const pulse = 0.96 + Math.sin(phase * 2.2) * 0.04;
            rig.floorAuraMesh.scale.set(pulse, pulse, 1);
          }
          if (rig.animalEarLeft && rig.animalEarRight) {
            const twitch = Math.sin(phase * 4.4) * 0.06 + happy * Math.sin(phase * 6.0) * 0.1 + rig.hairSpringAngle * 0.18;
            rig.animalEarLeft.rotation.z = twitch;
            rig.animalEarRight.rotation.z = -twitch;
          }
        }

        // Update floating 3D engagement emotes (Like, Subscribe, Follow, Cheer, Heart!)
        const activeEmotes = emotesRef.current;
        for (let ei = activeEmotes.length - 1; ei >= 0; ei--) {
          const em = activeEmotes[ei];
          em.age += dt;
          if (em.age < 0) continue; // waiting for staggered launch
          if (em.age >= em.life) {
            scene.remove(em.sprite);
            em.sprite.material.dispose();
            activeEmotes.splice(ei, 1);
            continue;
          }
          const prog = em.age / em.life;
          em.sprite.position.y += em.speedY * dt;
          em.sprite.position.x = em.baseX + Math.sin(em.age * em.swayFreq + em.phase) * em.swayAmp;
          em.sprite.position.z = em.baseZ + Math.cos(em.age * em.swayFreq * 0.7 + em.phase) * em.swayAmp * 0.5;
          const popScale = prog < 0.15 ? (prog / 0.15) * 0.52 : prog > 0.7 ? 0.52 * (1 - (prog - 0.7) / 0.3) : 0.52;
          em.sprite.scale.set(popScale, popScale, 1);
          em.sprite.material.opacity = prog > 0.65 ? Math.max(0, 1 - (prog - 0.65) / 0.35) : 1;
        }

        // Update swaying Dedicated Channel Badges (platform logo + readable handle)
        for (const [id, entry] of channelBadgesRef.current.entries()) {
          const rig = rigsRef.current.get(id);
          if (!rig) continue;
          const s = rig.baseScale;
          const swayPhase = t * 1.9 + id.charCodeAt(0) * 0.3;
          const swayX = Math.sin(swayPhase) * 0.055;
          const bobY = Math.sin(swayPhase * 1.6) * 0.04;
          const tiltZ = Math.sin(swayPhase) * 0.065;
          if (entry.placement === 'side') {
            entry.sprite.position.set(
              rig.root.position.x + 0.88 * s + swayX,
              rig.posY + 1.56 * s + bobY,
              rig.root.position.z + 0.16
            );
          } else if (entry.placement === 'sideLeft') {
            entry.sprite.position.set(
              rig.root.position.x - 0.88 * s + swayX,
              rig.posY + 1.56 * s + bobY,
              rig.root.position.z + 0.16
            );
          } else if (entry.placement === 'topLeft') {
            entry.sprite.position.set(
              rig.root.position.x - 0.72 * s + swayX,
              rig.posY + 2.24 * s + bobY,
              rig.root.position.z + 0.14
            );
          } else if (entry.placement === 'topRight') {
            entry.sprite.position.set(
              rig.root.position.x + 0.72 * s + swayX,
              rig.posY + 2.24 * s + bobY,
              rig.root.position.z + 0.14
            );
          } else if (entry.placement === 'feet') {
            entry.sprite.position.set(
              rig.root.position.x + swayX * 0.6,
              rig.posY + 0.24 + bobY * 0.45,
              rig.root.position.z + 0.48
            );
          } else {
            entry.sprite.position.set(
              rig.root.position.x + swayX,
              rig.posY + 2.34 * s + bobY,
              rig.root.position.z + 0.1
            );
          }
          entry.sprite.material.rotation = entry.placement === 'feet' ? tiltZ * 0.35 : tiltZ;
        }

        // Update translucent flowing callout notes (chats & welcomes)
        const activeCallouts = calloutsRef.current;
        for (let ci = activeCallouts.length - 1; ci >= 0; ci--) {
          const co = activeCallouts[ci];
          co.age += dt;
          if (co.age >= co.life) {
            scene.remove(co.sprite);
            co.sprite.material.dispose();
            co.texture.dispose();
            activeCallouts.splice(ci, 1);
            continue;
          }
          const prog = co.age / co.life;
          co.sprite.position.y += co.speedY * dt;
          co.sprite.position.x = co.baseX + Math.sin(co.age * co.swayFreq + co.phase) * co.swayAmp;
          const pop = prog < 0.1 ? prog / 0.1 : prog > 0.8 ? 1 - (prog - 0.8) / 0.2 : 1;
          co.sprite.scale.set(1.48 * Math.max(0.01, pop), 0.46 * Math.max(0.01, pop), 1);
          co.sprite.material.opacity = prog < 0.12 ? prog / 0.12 : prog > 0.72 ? Math.max(0, 1 - (prog - 0.72) / 0.28) : 1;
        }

        // Update stage physics props
        const stageEnv = stageEnvRef.current;
        if (stageEnv) {
          for (const prop of stageEnv.props) {
            prop.vel.y += GRAVITY * dt;
            prop.mesh.position.addScaledVector(prop.vel, dt);
            prop.mesh.rotation.x += prop.rotVel.x * dt;
            prop.mesh.rotation.y += prop.rotVel.y * dt;
            prop.mesh.rotation.z += prop.rotVel.z * dt;

            if (prop.mesh.position.y <= prop.radius) {
              prop.mesh.position.y = prop.radius;
              prop.vel.y = Math.abs(prop.vel.y) > 0.35 ? -prop.vel.y * prop.restitution : 0;
              prop.vel.x *= Math.pow(0.28, dt);
              prop.vel.z *= Math.pow(0.28, dt);
              prop.rotVel.multiplyScalar(Math.pow(0.22, dt));
            }
            if (Math.abs(prop.mesh.position.x) > STAGE_BOUNDS.x) {
              prop.mesh.position.x = Math.sign(prop.mesh.position.x) * STAGE_BOUNDS.x;
              prop.vel.x = -prop.vel.x * 0.65;
            }
            if (prop.mesh.position.z < STAGE_BOUNDS.zMin || prop.mesh.position.z > STAGE_BOUNDS.zMax) {
              prop.mesh.position.z = THREE.MathUtils.clamp(prop.mesh.position.z, STAGE_BOUNDS.zMin, STAGE_BOUNDS.zMax);
              prop.vel.z = -prop.vel.z * 0.65;
            }
            for (const rig of rigList) {
              _tempVec.set(prop.mesh.position.x - rig.root.position.x, 0, prop.mesh.position.z - rig.root.position.z);
              const d = _tempVec.length();
              const hitR = prop.radius + 0.36;
              if (d > 0.001 && d < hitR && rig.posY < 0.85) {
                _tempVec.normalize();
                prop.mesh.position.addScaledVector(_tempVec, hitR - d);
                const impulse = Math.max(1.8, Math.hypot(rig.vel.x, rig.vel.z) * 1.45);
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
        for (const em of emotesRef.current) {
          scene.remove(em.sprite);
          em.sprite.material.dispose();
        }
        emotesRef.current.length = 0;
        for (const tex of emoteTexturesRef.current.values()) {
          tex.dispose();
        }
        emoteTexturesRef.current.clear();
        for (const co of calloutsRef.current) {
          scene.remove(co.sprite);
          co.sprite.material.dispose();
          co.texture.dispose();
        }
        calloutsRef.current.length = 0;
        for (const b of channelBadgesRef.current.values()) {
          scene.remove(b.sprite);
          b.sprite.material.dispose();
          b.texture.dispose();
        }
        channelBadgesRef.current.clear();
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
