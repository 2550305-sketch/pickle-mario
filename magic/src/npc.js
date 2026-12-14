// Asel, the last keeper of the ember oath. A camp at the crossroads, a dialogue
// graph with a small memory of what the player has done, all local to the page.
import * as THREE from '../vendor/three.module.min.js';
import { PLACES } from './roads.js';
import { buildHumanoid } from './humanoid.js';

const CAMP = { x: PLACES.camp.x + 6, z: PLACES.camp.z + 4 };

export class NPC {
  constructor(scene, field, camera, player, ui) {
    this.scene = scene;
    this.field = field;
    this.player = player;
    this.ui = ui;
    this.camera = camera;
    this.name = '아셀';
    this.title = '잿불의 마지막 수호자';
    this.mem = { talks: 0, seenFire: false, seenMeteor: false, visitedLake: false, known: false };
    this.talking = false;
    this.cooldown = 0;
    this.quests = null;
    this.suppressPrompt = false;

    const y = field.sample(CAMP.x, CAMP.z);
    this.pos = new THREE.Vector3(CAMP.x, y, CAMP.z);

    this.root = new THREE.Group();
    this.root.position.copy(this.pos);
    scene.add(this.root);

    // ---- the keeper: older, grey, wrapped in dark wool
    this.rig = buildHumanoid({
      cloth: 0x4a4438, clothDark: 0x2f2c26, gold: 0x8a7038, skin: 0xc59f80,
      hair: 0x6b6560, height: 1.74, hood: true, robe: true, build: 1.02,
      leather: 0x3a2e22, steel: 0x8d9298, detail: 0.5,
    });
    this.root.add(this.rig.root);
    this.rig.spine.rotation.x = 0.03;

    // staff planted in the ground
    const staff = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ color: 0x3f2e22, roughness: 0.9 });
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 2.0, 8), wood);
    shaft.position.y = 1.0;
    shaft.castShadow = true;
    staff.add(shaft);
    const coal = new THREE.Mesh(new THREE.OctahedronGeometry(0.05, 0), new THREE.MeshStandardMaterial({
      color: 0xff7a28, emissive: 0xff5a12, emissiveIntensity: 3.2, roughness: 0.3,
    }));
    coal.position.y = 2.0;
    staff.add(coal);
    const coalLight = new THREE.PointLight(0xff7a28, 3.4, 9, 2);
    coalLight.position.y = 2.0;
    staff.add(coalLight);
    staff.position.set(0.34, 0, 0.12);
    staff.rotation.z = -0.06;
    this.root.add(staff);
    this.coalLight = coalLight;

    // ---- camp: stone ring, fire, tent, banner
    this.buildCamp(y);

    this.talkRadius = 4.2;
    this.anim = Math.random() * 10;
  }

  buildCamp(y) {
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x6a655d, roughness: 0.95, flatShading: true });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x4a3626, roughness: 0.85 });
    const clothMat = new THREE.MeshStandardMaterial({ color: 0x5a4a33, roughness: 0.95, side: THREE.DoubleSide });

    // fire ring
    const ring = new THREE.Group();
    for (let i = 0; i < 13; i++) {
      const a = (i / 13) * Math.PI * 2;
      const r = 0.62 + Math.random() * 0.12;
      const s = 0.12 + Math.random() * 0.09;
      const g = new THREE.Mesh(new THREE.IcosahedronGeometry(s, 0), rockMat);
      g.position.set(Math.cos(a) * r, 0.03, Math.sin(a) * r);
      g.scale.y = 0.6;
      g.rotation.set(Math.random(), Math.random(), Math.random());
      g.castShadow = true; g.receiveShadow = true;
      ring.add(g);
    }
    // charred logs
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.4;
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 0.62, 6), woodMat);
      log.position.set(Math.cos(a) * 0.12, 0.16, Math.sin(a) * 0.12);
      log.rotation.set(Math.cos(a) * 1.2, a, Math.sin(a) * 1.2);
      log.castShadow = true;
      ring.add(log);
    }
    ring.position.y = 0;
    this.root.add(ring);

    // campfire light + flame billboards
    this.fireLight = new THREE.PointLight(0xff8a3a, 26, 16, 2);
    this.fireLight.position.set(0, 0.55, 0);
    this.fireLight.castShadow = false;
    this.root.add(this.fireLight);

    const flameTex = (() => {
      const c = document.createElement('canvas'); c.width = c.height = 64;
      const g = c.getContext('2d');
      const grd = g.createRadialGradient(32, 34, 2, 32, 34, 32);
      grd.addColorStop(0, 'rgba(255,255,230,1)');
      grd.addColorStop(0.35, 'rgba(255,190,90,0.95)');
      grd.addColorStop(0.7, 'rgba(255,96,20,0.5)');
      grd.addColorStop(1, 'rgba(120,20,0,0)');
      g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
    })();
    this.flames = [];
    for (let i = 0; i < 5; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({
        map: flameTex, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
      }));
      sp.position.set((Math.random() - 0.5) * 0.22, 0.32 + Math.random() * 0.12, (Math.random() - 0.5) * 0.22);
      sp.scale.setScalar(0.45 + Math.random() * 0.25);
      this.root.add(sp);
      this.flames.push({ sp, phase: Math.random() * 6.28 });
    }

    // tent: two poles and a cloth shell
    const tent = new THREE.Group();
    const tentGeo = new THREE.ConeGeometry(1.5, 2.0, 7, 1, true);
    const tentMesh = new THREE.Mesh(tentGeo, clothMat);
    tentMesh.position.y = 0.95;
    tentMesh.rotation.y = 0.5;
    tentMesh.castShadow = true;
    tentMesh.receiveShadow = true;
    tent.add(tentMesh);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 2.2, 6), woodMat);
    pole.position.y = 1.1;
    tent.add(pole);
    tent.position.set(-2.6, 0, 1.6);
    this.root.add(tent);

    // banner on a pole
    const bannerPole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 3.0, 6), woodMat);
    bannerPole.position.set(2.2, 1.5, -1.0);
    bannerPole.castShadow = true;
    this.root.add(bannerPole);
    const bannerMat = new THREE.MeshStandardMaterial({ color: 0x7a3f32, roughness: 0.92, side: THREE.DoubleSide });
    this.banner = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.5, 6, 8), bannerMat);
    this.banner.position.set(2.66, 2.2, -1.0);
    this.banner.castShadow = false;
    this.root.add(this.banner);
    this.bannerBase = this.banner.geometry.getAttribute('position').array.slice();

    // a small stack of supply crates
    for (let i = 0; i < 3; i++) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.42, 0.4), woodMat);
      b.position.set(-1.6 + i * 0.14, 0.21 + i * 0.36, -1.2 + (i % 2) * 0.2);
      b.rotation.y = i * 0.4;
      b.castShadow = true; b.receiveShadow = true;
      this.root.add(b);
    }
  }

  update(dt, player, ui, camRig) {
    this.anim += dt;
    if (this.cooldown > 0) this.cooldown -= dt;
    const t = this.anim;

    // face the player when close
    const d = Math.hypot(player.pos.x - this.pos.x, player.pos.z - this.pos.z);
    const want = Math.atan2(player.pos.x - this.pos.x, player.pos.z - this.pos.z);
    let diff = want - this.root.rotation.y;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    if (d < 14) this.root.rotation.y += diff * Math.min(1, 2.4 * dt);

    // breathing + staff hand
    this.rig.spine.rotation.x = 0.03 + Math.sin(t * 1.1) * 0.012;
    this.rig.head.rotation.y = Math.sin(t * 0.37) * 0.14;
    this.rig.armR.shoulder.rotation.x = -0.35 + Math.sin(t * 0.9) * 0.03;

    // fire flicker
    const fl = 0.75 + Math.sin(t * 9.1) * 0.12 + Math.sin(t * 3.3) * 0.13;
    this.fireLight.intensity = 26 * fl;
    this.coalLight.intensity = 3.0 + Math.sin(t * 2.2) * 0.5;
    for (const f of this.flames) {
      const k = 0.85 + Math.sin(t * 7 + f.phase) * 0.2;
      f.sp.scale.setScalar((0.42 + 0.2 * (0.5 + 0.5 * Math.sin(t * 6 + f.phase))) * k);
      f.sp.position.y = 0.3 + 0.08 * (0.5 + 0.5 * Math.sin(t * 5.3 + f.phase));
    }
    // banner flutter
    const bp = this.banner.geometry.getAttribute('position');
    const base = this.bannerBase;
    for (let i = 0; i < bp.count; i++) {
      const x = base[i * 3], y = base[i * 3 + 1];
      const w = (x + 0.45) * 0.5;
      bp.setZ(i, Math.sin(t * 2.6 + y * 2.2 + x * 3) * 0.14 * w);
    }
    bp.needsUpdate = true;

    // interaction prompt
    if (this.suppressPrompt) return;
    const near = d < this.talkRadius && !this.talking;
    if (near && !this.ui.dialogOpen) {
      this.ui.showPrompt('E · 아셀과 대화');
    } else if (!this.ui.dialogOpen) {
      this.ui.showPrompt(null);
    }
  }

  interact() {
    if (this.talking) return null;
    this.talking = true;
    this.mem.talks++;
    return this.node(this.mem.talks === 1 ? 'first' : 'again');
  }

  choose(id) {
    const n = this.node(id);
    if (!n) this.talking = false;
    return n;
  }

  // -------------------------------------------------------------- dialogue
  node(id) {
    const m = this.mem;
    const p = this.player;
    const nearLake = Math.hypot(p.pos.x + 160, p.pos.z - 78) < 190;
    if (nearLake) m.visitedLake = true;
    if (p.castFireballSeen) m.seenFire = true;
    if (p.meteorSeen) m.seenMeteor = true;


    switch (id) {
      case 'first':
        return {
          text: '…불이 아직 네 안에 있구나. 사백 년 만에 처음 보는 잔불이다.',
          options: [
            { id: 'who', label: '당신은 누구십니까' },
            { id: 'land', label: '이 땅에 무슨 일이 있었습니까' },
            { id: 'task', label: '내가 무엇을 해야 합니까' },
            { id: 'fire', label: '내 마법을 보시겠습니까' },
          ],
        };
      case 'again':
        return {
          text: m.seenMeteor
            ? '하늘을 찢는 불을 보았다. 왕국의 마지막 불꽃이 그대 손에 살아 있다.'
            : m.seenFire
              ? '그 불씨, 아직 뜨겁구나. 잿더미에서 피어난 것이 맞다.'
              : '아직 불을 다루지 않는구나. 두려워 말라. 잔불은 기다린다.',
          options: [
            { id: 'task', label: '내가 무엇을 해야 합니까' },
            { id: 'oath', label: '이 서약은 무엇입니까' },
            { id: 'land', label: '이 땅에 무슨 일이 있었습니까' },
            { id: 'bye', label: '가겠습니다' },
          ],
        };
      case 'who':
        return {
          text: '아셀. 잿불의 서약을 지키는 마지막 수호자다. 왕국이 무너질 때, 나는 이 자리에 남았다.',
          options: [
            { id: 'oath', label: '이 서약은 무엇입니까' },
            { id: 'land', label: '이 땅에 무슨 일이 있었습니까' },
          ],
        };
      case 'oath':
        return {
          text: '불은 빛이 아니라 기억이다. 우리가 무엇을 지켰는지, 무엇을 잃었는지를 태우지 않고 붙드는 것. 그대가 그 불을 이어받았다.',
          options: [
            { id: 'land', label: '이 땅에 무슨 일이 있었습니까' },
            { id: 'task', label: '내가 무엇을 해야 합니까' },
          ],
        };
      case 'land':
        return {
          text: m.visitedLake
            ? '호수까지 다녀왔구나. 그 물 밑에 옛 성의 첨탑이 잠겨 있다. 불이 꺼진 밤이면 물 위로 종소리가 남는다.'
            : '서쪽 호수 너머로 옛 성이 있었다. 지금은 물과 안개만 남았지. 밤이면 그 물 위로 종소리가 흐른다.',
          options: [
            { id: 'task', label: '내가 무엇을 해야 합니까' },
            { id: 'bye', label: '가겠습니다' },
          ],
        };
      case 'task': {
        const q = this.quests ? this.quests.mainState() : null;
        if (q && q.done) {
          return {
            text: '바람이 그대의 등에 붙었구나. 제단이 사백 년 만에 주인을 찾았다. 날개는 이제 그대 몫이다.',
            options: [
              { id: 'oath', label: '이 서약은 무엇입니까' },
              { id: 'bye', label: '가겠습니다' },
            ],
          };
        }
        if (q && q.ready) {
          return {
            text: '이제 제단이 그대를 받아들일 것이다. 돌기둥 사이 세 룬에 불을 붙여라. 바람이 그 불을 읽고 봉인을 풀리라.',
            options: [
              { id: 'altarhint', label: '바람의 제단은 어디에 있습니까' },
              { id: 'bye', label: '가겠습니다' },
            ],
          };
        }
        return {
          text: '아직은 이르다. 이 계곡을 걸어 보고, 해가 지는 쪽 물가에 이르고, 손안의 불을 보여라. 그 뒤에야 바람의 제단이 그대를 받아들인다.',
          options: [
            { id: 'altarhint', label: '바람의 제단은 어디에 있습니까' },
            { id: 'lakehint', label: '호수는 어디에 있습니까' },
            { id: 'bye', label: '가겠습니다' },
          ],
        };
      }
      case 'altarhint':
        return {
          text: '북쪽 길을 따라 조금만 걸으면 돌기둥이 둘러선 언덕이 나온다. 바람이 돌 사이로 숨 쉬는 곳, 그곳이 바람의 제단이다.',
          options: [
            { id: 'lakehint', label: '호수는 어디에 있습니까' },
            { id: 'bye', label: '가겠습니다' },
          ],
        };
      case 'lakehint':
        return {
          text: '해가 지는 쪽으로 걸어라. 물가에 이르면 발을 멈춰라. 그 물은 잔불을 비추지 않는다.',
          options: [{ id: 'bye', label: '가겠습니다' }],
        };
      case 'fire':
        return {
          text: '보여라. 이 캠프의 불도 그대의 불에게서 배울 것이다.',
          options: [
            { id: 'oath', label: '이 서약은 무엇입니까' },
            { id: 'bye', label: '가겠습니다' },
          ],
          onPick: 'fire',
        };
      case 'bye':
        this.talking = false;
        return {
          text: m.seenMeteor
            ? '가라. 하늘을 태운 자여. 이 계곡이 그대를 기억할 것이다.'
            : '가라. 해가 지기 전에 돌아오너라. 밤의 이 계곡은 길을 잃게 한다.',
          options: [{ id: null, label: '닫기' }],
        };
      default:
        this.talking = false;
        return null;
    }
  }

  options(list) {
    return list;
  }
}
