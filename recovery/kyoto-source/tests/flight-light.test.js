// Reads the existing engine and its own Three package. No browser or files written.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mountLight as train} from '../src/night-train.mjs';

const root = new URL('../',import.meta.url);
const T = await import(new URL('node_modules/three/build/three.module.js', root));
const {makeInkPlane} = await import(new URL('src/lift-player.js', root));
const {liftFrame} = await import(new URL('src/lift-frame.js', root));
const near = (a, b, err = 1e-5) => assert.ok(Math.abs(a - b) < err, a + ' != ' + b);
const source = {
  width:390, height:844, x:353.1, y:308.9, a:17, b:0, c:.044, d:19.54, fov:44,
  depth:26, ink:{x:1 / 300, y:.21}, char:'薬', font:'500 96px Mincho', color:'#ddeee8'
};
const pointer = {x:324.291, y:197.98};
const held = {progress:.535, pointer};
const rig = (mount, captured = source) => {
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(44, 390/844, .35, 3600);
  const mirror = camera.clone(); mirror.layers.set(1);
  const calls = [];
  const ctx = {clearRect(){}, save(){}, restore(){}, fillText(c){calls.push(c);}};
  const plane = makeInkPlane(captured, {createElement:()=>({getContext:()=>ctx})});
  const mesh = plane.mesh;
  const {BufferAttribute, BufferGeometry, Color, DoubleSide, DynamicDrawUsage, Mesh, MeshBasicMaterial, NormalBlending} = T;
  const fixture = mount({BufferAttribute, BufferGeometry, Color, DoubleSide, DynamicDrawUsage, Mesh, MeshBasicMaterial, NormalBlending}, mesh, captured);
  scene.add(mesh);
  const cameraPoint = new T.Vector3();
  const project = (object, x, y, z, width, height) => {
    cameraPoint.set(x,y,z).applyMatrix4(object.matrixWorld).project(camera);
    return [(cameraPoint.x+1)*width/2, (1-cameraPoint.y)*height/2, cameraPoint.z];
  };

  function paint(packet, width = 390, height = 844, still = false, look = 'hokusai', zoom = 1) {
    const p = packet.progress;
    camera.aspect = width / height; camera.zoom = zoom;
    camera.position.set(40*p, 119*p, 22-42*p);
    camera.lookAt(35*p, 110*p, -72);
    camera.updateMatrixWorld(); camera.updateProjectionMatrix();
    const frame = liftFrame(captured, {...packet, width, height, reduced:still});
    mesh.visible = !still && p > .000001;
    plane.place(frame, camera, width, height);
    const before = mesh.matrix.clone();
    fixture.paint(frame, width, height, p, still, look);
    scene.updateMatrixWorld();
    assert.equal(scene.children.length, 1);
    assert.deepEqual(calls, [captured.char]);
    assert.ok(mesh.matrix.equals(before));
    assert.equal(mesh.renderOrder, 1000);
    assert.equal(mesh.material.map.isCanvasTexture, true);
    assert.equal(mesh.children.length, still || p <= 0 || p >= 1 ? 0 : 1);
    if (!mesh.children.length) return;
    const art = mesh.children[0];
    assert.ok(art.visible && art.isMesh && art.material.isMeshBasicMaterial);
    assert.equal(art.layers.test(mirror.layers), false);
    assert.equal(art.layers.test(camera.layers), true);
    assert.equal(art.renderOrder, mesh.renderOrder - 1);
    assert.equal(art.frustumCulled, false);
    assert.equal(art.material.transparent, true);
    assert.equal(art.material.vertexColors, true);
    assert.equal(art.material.forceSinglePass, true);
    assert.equal(art.material.blending, T.NormalBlending);
    assert.equal(art.material.fog, false);
    assert.equal(art.material.toneMapped, false);
    assert.equal(art.material.depthTest || art.material.depthWrite, false);
    assert.equal(art.material.map, null);
    assert.deepEqual(new T.Raycaster().intersectObject(mesh, true), []);
    const [x, y] = project(art, 0, 0, 0, width, height);
    near(x, frame.x); near(y, frame.y);
    if (packet.pointer && !packet.handover) {
      const spot = project(mesh, captured.ink.x, -captured.ink.y, 0, width, height);
      near(spot[0], packet.pointer.x); near(spot[1], packet.pointer.y);
    }

    const count = art.geometry.drawRange.count;
    const {position, color} = art.geometry.attributes;
    assert.equal(color.itemSize, 4);
    assert.ok(count > 0 && count % 6 === 0 && count <= art.geometry.index.count);
    const points = count * 2 / 3;
    const xyz = position.array.slice(0, points * 3);
    const rgba = color.array.slice(0, points * 4);
    assert.ok(xyz.every(Number.isFinite));
    assert.ok(rgba.every(value => Number.isFinite(value) && value >= 0));
    const em = Math.min(58, width / 6.2, Math.max(24, Math.sqrt(frame.a*frame.d-frame.b*frame.c)));
    let minZ = Infinity, maxZ = 0, minX = Infinity, maxX = -Infinity;
    let minY = Infinity, maxY = -Infinity, lit = 0;
    for (let i = 0; i < points; i++) {
      const u = xyz[3*i], v = xyz[3*i+1], d = xyz[3*i+2], a = rgba[4*i+3];
      assert.ok(a <= 1 && d > 0);
      const [px, py, ndc] = project(art, u, v, d, width, height);
      near(px, frame.x + u * em / (1+d));
      near(py, frame.y + v * em / (1+d));
      assert.ok(ndc > -1 && ndc < 1);
      if (a > .06) {
        minZ = Math.min(minZ, d); maxZ = Math.max(maxZ, d);
        minX = Math.min(minX, px); maxX = Math.max(maxX, px);
        minY = Math.min(minY, py); maxY = Math.max(maxY, py);
        if (rgba[4*i] > .52 || rgba[4*i+2] > .52) lit++;
      }
    }
    return {art, frame, xyz, rgba, triangles:count/3, minX,maxX,minY,maxY,minZ,maxZ,lit};
  }

  return {mesh, paint, fixture, dispose() {
    fixture.dispose(); fixture.dispose();
    assert.equal(mesh.children.length, 0);
    plane.dispose(); assert.equal(scene.children.length, 0);
  }};
};

for (const [name, mount] of [['train',train]]) {
  test(name + ' · one projected field, identical on reversal', t => {
    const r = rig(mount);
    r.paint({progress:0});
    r.paint({progress:.13, pointer});
    const a = r.paint(held);
    let releases = 0;
    for (const item of [a.art.material, a.art.geometry]) {
      item.addEventListener('dispose', () => releases++);
    }
    assert.ok(a.lit > 24 && a.maxZ-a.minZ > .2);
    assert.ok(a.maxX-a.minX > 95 && a.maxY-a.minY > 66);
    assert.ok(a.maxX < 390 && a.minX > 19 && a.minY > 100 && a.maxY < 700);
    t.diagnostic(JSON.stringify({triangles:a.triangles, illuminatedVertices:a.lit,
      extentCSS:[a.minX,a.minY,a.maxX,a.maxY].map(Math.round)}));
    for (const p of [.60,.72,.951,.735,.635,.57,.535,.45,.29,.10]) {
      const moving = r.paint({progress:p,pointer:{x:300-p*12,y:313-p*215}});
      assert.equal(moving.art, a.art);
      assert.equal(moving.art.geometry, a.art.geometry);
    }
    const b = r.paint(held);
    assert.deepEqual(a.xyz, b.xyz); assert.deepEqual(a.rgba, b.rgba);
    r.paint({progress:1}); assert.equal(releases, 2);
    const c = r.paint(held);
    assert.notEqual(a.art, c.art);
    assert.deepEqual(a.xyz,c.xyz); assert.deepEqual(a.rgba,c.rgba);
    r.paint({progress:0}); r.dispose();
  });
  test(name + ' · dark oblique sign, both looks, resize, handover and quiet alternatives', () => {
    const r = rig(mount, {...source, x:50, y:406, a:17.8, b:-4, c:5.6, d:27.4,
      char:'湯', color:'#140c08', ink:{x:-.33,y:.16}});
    const finger = {x:62, y:229};
    r.paint({progress:.48, pointer:finger},320,568,true);
    for (const [w,h,z] of [[320,568,1], [390,844,1.23], [1180,805,.82]]) {
      const packet = {progress:.52, pointer:finger};
      const light = r.paint(packet,w,h,false,'iwa',z);
      const dark = r.paint(packet,w,h,false,'night',z);
      assert.deepEqual(light.xyz,dark.xyz);
      assert.notDeepEqual(light.rgba,dark.rgba);
      assert.ok(dark.lit > 24);
      r.paint({progress:.71,handover:{pointer:finger,mix:.35}},w,h,false,'night',z);
      r.paint({progress:.71},w,h,true);
      r.paint({progress:1},w,h,true);
    }
    const {art} = r.paint({progress:.5});
    let frees = 0;
    art.material.addEventListener('dispose', () => frees++);
    art.geometry.addEventListener('dispose', () => frees++);
    r.dispose(); assert.equal(frees, 2);
  });
}
