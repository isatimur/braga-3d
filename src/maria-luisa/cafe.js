import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Reflector } from 'three/addons/objects/Reflector.js';

export function buildCafe(scene, invalidate) {
  const loader = new T.TextureLoader();
  function scanned(name, u, v, strength) {
    const read = suffix => {
      const texture = loader.load('/maria-luisa/' + name + '-' + suffix + '.webp', invalidate);
      texture.wrapS = texture.wrapT = T.RepeatWrapping;
      texture.repeat.set(u,v);
      texture.anisotropy = 4;
      return texture;
    };
    const map = read('diff');
    map.colorSpace = T.SRGBColorSpace;
    return {map, normalMap:read('nor_gl'), normalScale:new T.Vector2(strength,strength)};
  }
  const paint = (color, options) => new T.MeshStandardMaterial({ color, roughness: .8, ...options });
  const plaster = scanned('white_plaster_02',6,3,.012);
  const green = paint('#729d95',plaster);
  const sage = paint('#69918a',{...plaster,roughness:1,emissive:'#182a27'});
  green.userData.noCast = true;
  const trim = paint('#203c36');
  const granite = paint('#ab9d87');
  const oak = paint('#ffebcf',{...scanned('oak_veneer_01',1,1,.14),roughness:.44});
  oak.color.multiplyScalar(1.38);
  const dark = paint('#34251e');
  const cream = paint('#edf0db');
  const peach = paint('#c88571');
  const black = paint('#242727');
  const reflection = Object.assign(document.createElement('canvas'), {width:512,height:256});
  const studio = reflection.getContext('2d');
  const roomLight = studio.createLinearGradient(0,0,0,256);
  for(const [t,color] of [[0,'#d39044'],[.36,'#ffe0a6'],[.49,'#312116'],[.55,'#ac8464'],[.61,'#241811'],[1,'#dda878']]) roomLight.addColorStop(t,color);
  studio.fillStyle=roomLight;
  studio.fillRect(0,0,512,256);
  for(let i=0;i<3;i++) {
    studio.fillStyle='#fffbec';
    studio.fillRect(321+i*42,62,34,81);
    studio.fillRect(81+i*42,62,34,81);
  }
  const envMap = new T.CanvasTexture(reflection);
  envMap.mapping=T.EquirectangularReflectionMapping;
  envMap.colorSpace=T.SRGBColorSpace;
  const brass = paint('#ffc46d', { metalness:.86, roughness:.17, envMap, envMapIntensity:1.55 });
  const amber = paint('#fff0bc', { emissive: '#ffb65c', emissiveIntensity: 1.8 });
  const nightGlass = paint('#a8c9d0', { transparent: true, opacity: .14, depthWrite: false, roughness: .15 });
  const leaf = paint('#315235', { side: T.DoubleSide });
  const stoneCanvas = Object.assign(document.createElement('canvas'), { width: 256, height: 256 });
  const stoneInk = stoneCanvas.getContext('2d');
  stoneInk.fillStyle = '#d7cdbb';
  stoneInk.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4600; i++) {
    stoneInk.fillStyle = i % 3 ? '#584e451c' : '#fffdf080';
    stoneInk.fillRect((i * 197 + i * i * 31) % 256, (i * 103 + Math.floor(i / 17) * 67) % 256, 1 + i % 3, 1 + i % 2);
  }
  granite.map = new T.CanvasTexture(stoneCanvas);
  granite.map.colorSpace = T.SRGBColorSpace;
  granite.bumpMap = granite.map;
  granite.bumpScale = .018;
  let seed = 355;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  function surface(base, colors, count, radius) {
    const canvas = Object.assign(document.createElement('canvas'), {width:512,height:512});
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = base;
    ctx.fillRect(0,0,512,512);
    for (let i=0; i<count; i++) {
      ctx.fillStyle = colors[i % colors.length];
      const x=random()*512, y=random()*512, r=radius*(.12+random());
      ctx.beginPath();
      for (let j=0; j<5; j++) ctx.lineTo(x+Math.sin(j*1.257)*r*(.5+random()), y+Math.cos(j*1.257)*r);
      ctx.fill();
    }
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    return paint('#ffffff',{map,bumpMap:map,bumpScale:.0015,roughness:.63});
  }
  const terrazzo = surface('#ead5bc',['#442f27','#af6e50','#faf0df','#b5a493','#ddcdbb'],1400,10);
  terrazzo.map.anisotropy=8;
  const linen = surface('#cb7858',['#ffdca416','#6f301919'],34000,1.8);
  const shadeCanvas = Object.assign(document.createElement('canvas'), { width: 64, height: 64 });
  const shadeInk = shadeCanvas.getContext('2d');
  const shade = shadeInk.createRadialGradient(32, 32, 2, 32, 32, 31);
  shade.addColorStop(0, '#1e0e06bc');
  shade.addColorStop(.52, '#26140868');
  shade.addColorStop(1, '#26140800');
  shadeInk.fillStyle = shade;
  shadeInk.fillRect(0, 0, 64, 64);
  const contact = new T.MeshBasicMaterial({ map: new T.CanvasTexture(shadeCanvas), transparent: true, depthWrite: false });
  const falloff = Object.assign(document.createElement('canvas'), {width:8,height:128});
  const ink = falloff.getContext('2d');
  const edge = ink.createLinearGradient(0,0,0,128);
  edge.addColorStop(0,'#1b1009a6');
  edge.addColorStop(.24,'#1b10093b');
  edge.addColorStop(1,'#1b100900');
  ink.fillStyle=edge;
  ink.fillRect(0,0,8,128);
  const seam = new T.MeshBasicMaterial({map:new T.CanvasTexture(falloff),transparent:true,depthWrite:false});
  const facade = new T.Group();
  scene.add(facade);
  const cube = new T.BoxGeometry();
  const ball = new T.SphereGeometry(1, 16, 10);
  const tube = new T.CylinderGeometry(1, 1, 1, 32);
  const dowel = new T.CylinderGeometry(1,1,1,8,1,true);

  function mesh(geo, material, x, y, z, sx, sy, sz, parent = scene) {
    const obj = new T.Mesh(geo, material);
    obj.position.set(x, y, z);
    obj.scale.set(sx, sy, sz);
    parent.add(obj);
    return obj;
  }
  const box = (m, x, y, z, w, h, d, p) => mesh(cube, m, x, y, z, w, h, d, p);
  const disk = (m, x, y, z, radius, h, p) => mesh(tube, m, x, y, z, radius, h, radius, p);
  const oval = (m, x, y, z, w, h, d, p) => mesh(ball, m, x, y, z, w, h, d, p);
  function rod(m, a, b, r, p) {
    const start = new T.Vector3(...a), end = new T.Vector3(...b);
    const mid = start.clone().lerp(end, .5);
    const obj = mesh(dowel,m,mid.x,mid.y,mid.z,r,start.distanceTo(end),r,p);
    obj.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), end.sub(start).normalize());
  }
  function label(lines, { width = 512, height = 192, color = '#ffdb91', background, size = 68 } = {}) {
    const canvas = Object.assign(document.createElement('canvas'), { width, height });
    const ctx = canvas.getContext('2d');
    if (background) {
      ctx.fillStyle = background;
      ctx.fillRect(0, 0, width, height);
    }
    ctx.fillStyle = color;
    if (color === '#fff6db') {
      ctx.shadowColor='#ffc677';
      ctx.shadowBlur=14;
    }
    ctx.textAlign = 'center';
    lines.forEach((line, i) => {
      ctx.font = color === '#fff6db' ? `300 ${size}px "Chalkboard SE", "Comic Sans MS", sans-serif` :
        i ? `500 ${size * .35}px sans-serif` : `italic ${size}px Georgia`;
      ctx.fillText(line, width / 2, height * (.53 + i * .24));
    });
    const texture = new T.CanvasTexture(canvas);
    texture.colorSpace = T.SRGBColorSpace;
    return new T.MeshBasicMaterial({ map: texture, transparent: !background, depthWrite: Boolean(background) });
  }
  const brand = label(['Maria Luísa', 'BREAKFAST  |  LUNCH  |  BRUNCH'], {size:55});
  const neon = label(['la vie est belle ♡'], { size: 58, color:'#fff6db' });
  neon.toneMapped = false;
  const plane = new T.PlaneGeometry();
  const stucco=paint('#a6b8ad',{emissive:'#394740',bumpMap:plaster.map,bumpScale:.013});
  granite.color.set('#fffaf5');
  box(stucco, 0, 5.85, 0, 10.4, 4.65, .42, facade);
  box(stucco, 0, 3.28, 0, 10.4, .75, .42, facade);
  for (const x of [-4.3, -1.32, 1.32, 4.3]) box(stucco, x, 1.55, 0, x < -4 || x > 4 ? 1.8 : .88, 3.1, .42, facade);
  for (const x of [-2.7, 0, 2.7]) {
    for (const side of [-1, 1]) box(granite, x + side * .94, 1.5, .2, .22, 3, .24, facade);
    const arch = new T.Shape();
    arch.moveTo(-1.06, 0);
    arch.quadraticCurveTo(0, .74, 1.06, 0);
    arch.lineTo(.84, 0);
    arch.quadraticCurveTo(0, .43, -.84, 0);
    arch.closePath();
    mesh(new T.ExtrudeGeometry(arch, { depth: .18, bevelEnabled: false }), granite, x, 2.9, .16, 1, 1, 1, facade);
    const scroll = new T.TorusGeometry(.045,.007,5,14);
    for (let i = -5; i <= 5; i++) {
      const top = 3.11 - .007*i*i;
      box(trim, x+i*.147, (top+2.84)/2, .244, .014, top-2.84, .02, facade);
      mesh(scroll,trim,x+i*.147,top-.045,.244,1,1,1,facade);
    }
    box(trim, x, 2.78, .14, 1.72, .12, .17, facade);
    if (x !== 0) {
      box(nightGlass, x, 1.55, .12, 1.64, 2.44, .012, facade);
      box(trim, x, .19, .12, 1.66, .32, .12, facade);
      for (const side of [-1, 1]) box(trim, x + side * .8, 1.48, .13, .1, 2.6, .13, facade);
      mesh(plane, brand, x, 1.76, .2, 1.54, .58, 1, facade);
    }
    box(granite, x, 4.93, .2, 1.32, 2.14, .16, facade);
    box(trim, x, 4.93, .3, 1.05, 1.87, .04, facade);
    box(nightGlass, x, 4.94, .33, .77, 1.57, .025, facade);
    box(granite, x, 3.91, .6, 1.66, .15, .95, facade);
    for (let i = -5; i <= 5; i++) {
      box(black, x + i * .143, 4.22, 1, .025, .59, .025, facade);
    }
    box(black, x, 4.52, 1, 1.53, .05, .05, facade);
  }
  for (const y of [3.65, 6.26, 7.09]) box(granite, 0, y, .21, 10.45, .13, .3, facade);
  const door = new T.Group();
  door.position.set(-.84, 0, .13);
  facade.add(door);
  for (const x of [0, 1.68]) box(trim, x, 1.39, 0, .095, 2.78, .13, door);
  for (const y of [.15, 2.74]) box(trim, .84, y, 0, 1.68, .18, .13, door);
  box(nightGlass, .84, 1.52, 0, 1.58, 2.46, .015, door);
  disk(brass, 1.51, 1.16, .1, .055, .15, door);
  mesh(plane,label(['355'],{size:118}),.66,2.77,.231,.22,.09,1,facade);
  for (const side of [-1,1]) {
    disk(trim,side*4.06,3.8,.29,.052,7.6,facade);
    const poster = label([], {width:256,height:880,background:'#f7f1fa'});
    const ctx = poster.map.image.getContext('2d');
    ctx.textAlign='left';
    ctx.fillStyle = ctx.strokeStyle = '#202635';
    ctx.lineWidth=5;
    ctx.strokeRect(7,7,242,866);
    if (side < 0) {
      ctx.font='italic 64px Georgia';
      ctx.fillText('Maria',32,80);
      ctx.font='42px Georgia';
      ctx.fillText('Luísa',105,118);
    } else {
      ctx.font='bold 31px sans-serif';
      ['NÃO','PROCURES','MAIS'].forEach((word,i)=>ctx.fillText(word,29,60+38*i));
      ctx.stroke(new Path2D('M130 126 H186 Q230 126 230 150 T186 174 H32 L48 158 M32 174 L48 190'));
    }
    ctx.lineWidth=38;
    ctx.stroke(new Path2D(side<0 ? 'M-10 257 Q127 211 9 786 Q130 560 281 394' : 'M-18 610 Q272 167 215 435 Q79 875 278 775'));
    box(trim,side*1.35,1.53,.235,.51,1.69,.048,facade);
    mesh(plane,poster,side*1.35,1.53,.264,.49,1.66,1,facade);
  }
  box(oak,2.7,.98,-.28,1.72,.05,.43);
  for (const x of [2.34,3.06]) {
    box(dark,x,.71,-.68,.4,.075,.36);
    mesh(new RoundedBoxGeometry(.41,.34,.06,3,.03),dark,x,.889,-.85,1,1,1);
    for(const dx of [-.17,.17]) for (const dz of [-.14,.14])
      rod(black,[x+dx,.01,-.68+dz],[x+dx*.84,.71,-.68+dz*.86],.014);
  }
  const wire=paint('#b89b6d');
  const spark=new T.IcosahedronGeometry(.012,0);
  for(let i=0;i<15;i++) {
    const x=2.01+i*.098, length=1.1+.36*Math.sin(i*2.7)**2;
    rod(wire,[x,2.73,-.04],[x,2.73-length,-.04],.002);
    for(let j=.04;j<length;j+=.121) mesh(spark,amber,x,2.73-j,-.04,1,1,1);
  }

  const floor = paint('#ffded0', {...scanned('herringbone_parquet',1.8,2.29,.19),roughness:.47});
  floor.color.multiplyScalar(3.35);
  floor.map.anisotropy=8;
  const street = paint('#514e47');
  box(street, 0, -.2, 8, 29, .3, 16);
  box(granite, 0, -.11, 1.95, 14, .2, 3.88);
  const cobbles = new T.InstancedMesh(cube, paint('#ffffff'), 61 * 17);
  const dummy = new T.Object3D();
  for (let j = 0; j < 17; j++) for (let i = 0; i < 61; i++) {
    const k = j * 61 + i;
    const jitter = Math.sin(k * 12.9898);
    dummy.position.set((i - 30 + (j % 2) * .5) * .22 + .007 * jitter, .001, j * .22 + .29 + .004 * Math.cos(k * 2.6));
    dummy.rotation.y = jitter * .17;
    dummy.scale.set(.193 + .013 * jitter, .026, .194 - .009 * jitter);
    dummy.updateMatrix();
    cobbles.setMatrixAt(k, dummy.matrix);
    const band = j === 1 || j === 15 || (i % 15 === 6 && j > 5 && j < 11);
    cobbles.setColorAt(k, new T.Color(band ? '#44463e' : '#cbb794').multiplyScalar(1 + .14 * jitter));
  }
  scene.add(cobbles);
  const limestone = paint('#d7d1bf',{emissive:'#6d6960'});
  const blueTile = paint('#7794a1',{emissive:'#3f535e'});
  const pane = paint('#46545c',{emissive:'#293339'});
  const warmPane = paint('#e0b57c',{emissive:'#bf9154'});
  box(street,0,-.22,10,78,.32,19);
  box(granite,0,.015,15,78,.16,4);
  box(blueTile,0,8.5,17.4,78,17,1);
  for(let i=-12;i<=12;i++) {
    const x=i*3;
    box(trim,x,1.64,16.79,2.93,3.2,.23);
    box(i%3===0 ? warmPane : pane,x,1.49,16.65,2.71,2.7,.06);
    box(black,x,1.53,16.57,.07,2.81,.1);
    box(limestone,x,3.21,16.6,3,.18,.72);
    for(let j=0;j<4;j++) {
      const y=4.78+j*3;
      box(limestone,x,y,16.84,2.16,1.76,.18);
      box((i+2*j)%5===0 ? warmPane : pane,x,y,16.7,1.95,1.56,.12);
      box(cream,x,y,16.61,.062,1.58,.075);
      box(limestone,x,y-.98,16.68,3,.23,.53);
    }
  }
  for(const x of [-2.7,0,2.7]) {
    for(const side of [-1,1]) box(granite,x+side*.893,1.46,-.22,.13,2.92,.1);
    box(granite,x,2.94,-.22,1.93,.14,.12);
  }
  for(const x of [-7,1.9,10]) {
    rod(dark,[x,.04,14],[x+.11,4.6,14],.13);
    for(let i=0;i<7;i++) {
      const a=i*2.4;
      const tip=[x+Math.sin(a)*1.44,4.3+i*.32,14+Math.cos(a)*1.32];
      rod(dark,[x+.08,2.67+i*.24,14],tip,.058);
      mesh(new T.IcosahedronGeometry(1,1),leaf,...tip,1.52,1.36,1.54);
    }
  }
  box(floor,0,-.08,-6.5,10.2,.16,13);
  const rear = box(sage, 0, 1.84, -13, 10.2, 3.68, .24);
  rear.material.userData.noCast=true;
  mesh(plane,seam,0,3.39,-12.87,10.1,.57,1);
  mesh(plane,seam,0,.24,-12.87,10.1,.48,1).rotation.z=Math.PI;
  mesh(plane,seam,0,.006,-12.45,10.1,.87,1).rotation.x=-Math.PI/2;
  box(oak,0,.043,-12.86,10.1,.086,.055);
  mesh(plane,contact,-1,.01,-11.03,4.76,2.4,1).rotation.x=-Math.PI/2;
  const ivory = paint('#f4e3ce', {emissive: "#c5ac90", emissiveIntensity: .55, roughness: .93});
  box(ivory, -5.15, 1.9, -6.5, .2, 3.8, 13);
  box(paint('#dc792c',{emissive:'#a14b12',bumpMap:plaster.map,bumpScale:.018}), 5.15, 1.9, -6.5, .2, 3.8, 13);
  for(const y of [.29,3.37]) mesh(plane,seam,5.04,y,-6.5,13,.605,1).rotation.set(0,-Math.PI/2,y<1?Math.PI:0,'YXZ');
  mesh(plane,seam,4.7,.006,-6.5,13,.7,1).rotation.set(-Math.PI/2,0,-Math.PI/2);
  const ceiling = paint('#a95314',{...plaster,emissive:'#7e390b',roughness:1});
  ceiling.userData.noCast = true;
  box(ceiling, 0, 3.75, -6.5, 10.5, .15, 13);
  const veneer = oak.clone();
  veneer.color.set('#ffe0b6').multiplyScalar(1.14);
  veneer.roughness=.81;
  veneer.normalScale.setScalar(.04);
  box(veneer, .49, 1.84, -8.99, .55, 3.68, .77);
  mesh(plane,contact,.48,3.663,-8.99,2.33,2.33,1).rotation.x=Math.PI/2;
  box(veneer, .64, .21, -5.35, 1.08, .42, 6.24);
  box(veneer, .91, .72, -5.35, .50, .72, 6.24);
  const cushion = new RoundedBoxGeometry(.72,.15,.77,3,.07);
  for (let i = 0; i < 8; i++) {
    const z=-2.62-i*.78;
    mesh(cushion,linen,.43,.46,z,1,1,1);
    oval(linen, .65, .73, z, .113, .38, .388);
    mesh(plane,contact,.43,.536,z,.58,.89,1).rotation.x=-Math.PI/2;
  }
  for (const x of [-3.6,-1.7,2.7]) for (const z of [-5,-9,-11.8]) {
    disk(cream,x,3.669,z,.104,.015);
    disk(amber,x,3.659,z,.085,.014);
  }
  box(cream,.42,3.65,-10.25,1.18,.065,1.12);
  for(let i=0;i<16;i++) box(granite,.42,3.615,-10.65+i*.052,.82,.007,.018);
  for(const x of [-.07,.91]) box(dark,x,3.616,-10.25,.04,.01,.77);
  for (const z of [-3.35,-5.38,-7.41]) {
    const trim = new T.CurvePath();
    trim.add(new T.LineCurve3(new T.Vector3(-5,.99,z-.67), new T.Vector3(-5,2.1,z-.67)));
    const arc = Array.from({length: 19}, (_,i) =>
      new T.Vector3(-5,2.1+.67*Math.sin(i*Math.PI/18),z-.67*Math.cos(i*Math.PI/18)));
    trim.add(new T.CatmullRomCurve3(arc));
    trim.add(new T.LineCurve3(arc.at(-1), new T.Vector3(-5,.99,z+.67)));
    mesh(new T.TubeGeometry(trim,48,.023,6,false),cream,0,0,0,1,1,1);
    box(cream,-5,.99,z,.05,.046,1.38);
    for (const p of trim.getSpacedPoints(32)) oval(amber,-4.969,p.y,p.z,.012,.017,.012);
    for (const y of [1.49,1.76]) box(black,-4.95,y,z,.2,.025,.18);
    for (const dz of [-.08,.08]) box(black,-4.87,1.62,z+dz,.014,.27,.014);
    disk(cream,-4.94,1.56,z,.045,.12);
  }
  box(veneer,-5,1.82,-1.27,.12,3.64,.85);
  box(amber,-1.9,3.66,-1.85,6.1,.018,.026);
  const archShape = new T.Shape();
  archShape.moveTo(-.72,-.74);
  archShape.lineTo(.72,-.74);
  archShape.absarc(0,0,.72,0,Math.PI,false);
  archShape.closePath();
  const frame = new T.ExtrudeGeometry(archShape,{depth:.052,bevelThickness:.012,bevelSize:.012,bevelSegments:2});
  mesh(frame,oak,-1.04,1.79,-12.855,.59,.59,1);
  const mirror = new Reflector(new T.ShapeGeometry(archShape), {
    textureWidth:512, textureHeight:512, multisample:0, color:0x989d99, clipBias:.003
  });
  mirror.position.set(-1.04,1.79,-12.765);
  mirror.scale.setScalar(.519);
  scene.add(mirror);
  box(oak,-1.04,1.79,-12.74,.061,.767,.045);
  box(oak,-1.04,1.79,-12.74,.76,.054,.045);
  mesh(plane, neon, -.68, 2.44, -12.75, 1.37, .84, 1);
  box(trim,-.22,1.59,-12.855,.009,1.55,.012);
  for(const x of [-.26,.76]) {
    box(cream,x,1.23,-12.84,.086,.092,.03);
    oval(granite,x,1.23,-12.818,.022,.022,.008);
  }
  mesh(frame,paint('#9ab8a6'),1.53,1.94,-12.85,.94,1.21,.5);
  mesh(frame,oak,1.53,1.58,-12.78,.92,.78,.5);
  box(oak,1.53,.61,-12.76,1.33,1.21,.032);
  for(let i=-29;i<=29;i++) {
    const h=1.58+.54*Math.sqrt(1-(i/30)**2);
    box(brass,1.53+i*.022,h/2,-12.735,.008,h,.012);
  }
  const tray=new RoundedBoxGeometry(.49,.048,.29,3,.023);
  mesh(tray,cream,.47,.898,-11.68,1,1,1);
  oval(cream,.47,.92,-11.94,.163,.223,.047);
  mesh(tray,cream,.47,.697,-11.84,.79,1,1.13);
  for(const side of [-1,1]) for(const dir of [-1,1])
    rod(cream,[.47+side*.318,.01,-11.81+dir*.28],[.47+side*.197,.899,-11.81+dir*.123],.021);
  const wash = new T.PointLight('#d9faff',2.4,5);
  wash.position.set(-.6,2.84,-11.14);
  scene.add(wash);
  const barLight = new T.PointLight('#ccfaff',8,5);
  barLight.position.set(2.83,3.23,-11.81);
  scene.add(barLight);
  for (let i = 0; i < 3; i++) {
    const [x,y]=[[-.22,1.91],[.32,2.21],[.32,1.59]][i];
    mesh(plane,contact,x-.028,y-.05,-12.865,.77,.94,1);
    box(oak,x,y,-12.83,.413,.531,.11);
    const art = Object.assign(document.createElement('canvas'),{width:240,height:300});
    const ink=art.getContext('2d');
    ink.fillStyle=['#e8ad50','#cf765c','#f0c1a7'][i];
    ink.fillRect(0,0,240,300);
    for (const c of ['#7a3544','#f8dfbf','#83a9bf','#ec915b','#5a3435']) {
      ink.fillStyle=c;
      ink.beginPath();
      ink.ellipse(random()*240,random()*300,27+random()*54,42+random()*74,random()*3,0,Math.PI*2);
      ink.fill();
    }
    const map=new T.CanvasTexture(art);
    map.colorSpace=T.SRGBColorSpace;
    mesh(plane,paint('#ffffff',{map}),x,y,-12.764,.369,.482,1);
  }
  box(cream, 2.73, .55, -10.52, 3.35, 1.1, 1.04);
  box(dark, 2.73, 1.12, -10.52, 3.55, .11, 1.16);
  mesh(plane,seam,2.73,.965,-9.957,3.35,.2,1);
  mesh(plane,seam,2.73,.072,-9.957,3.35,.14,1).rotation.z=Math.PI;
  mesh(plane,seam,2.73,.006,-9.71,3.35,.58,1).rotation.x=-Math.PI/2;
  const enamel=paint('#fff2d6');
  for (const x of [1.71, 2.74, 3.77]) {
    for(const sign of [-1,1]) {
      box(enamel,x+sign*.447,.55,-9.984,.024,.77,.033);
      box(enamel,x,.55+sign*.377,-9.984,.91,.022,.033);
    }
  }
  mesh(plane,label(['Maria'],{color:'#171915',size:148}),3.71,.56,-9.957,.72,.28,1);
  mesh(plane,label(['Luísa'],{color:'#171915',size:120}),3.87,.45,-9.957,.55,.21,1);
  box(black,3.54,1.238,-10.51,.64,.12,.43);
  disk(black,3.54,1.38,-10.58,.045,.21);
  const posScreen = new RoundedBoxGeometry(.58,.42,.074,3,.023);
  mesh(posScreen,black,3.54,1.548,-10.52,1,1,1).rotation.x=-.19;
  mesh(plane,label(['Maria Luísa','BRAGA'],{background:'#203c36',height:320}),3.54,1.556,-10.477,.52,.33,1).rotation.x=-.19;
  const glass = paint('#b3e4ed',{transparent:true,opacity:.18,roughness:.08,envMap,envMapIntensity:.65,depthWrite:false,side:T.DoubleSide});
  box(glass, 1.77, 1.4, -10.48, 1.37, .44, .74);
  box(glass,1.77,1.41,-10.48,1.35,.013,.71);
  for (const x of [1.09, 2.45]) for (const z of [-10.84, -10.12]) {
    box(brass, x, 1.4, z, .022, .45, .022);
  }
  for (const z of [-10.84, -10.12]) box(brass, 1.77, 1.62, z, 1.38, .025, .02);
  box(cream, 1.73, 1.19, -10.48, 1.29, .026, .6);
  const pastry = surface('#cd813e',['#f6b855','#763915','#ae5323'],7500,4);
  const custard = surface('#efb047',['#693422','#a04010','#ffe195'],160,17);
  const crust = new T.CylinderGeometry(.076,.056,.044,24);
  const rim = new T.TorusGeometry(.07,.009,6,24);
  const chocolate = paint('#522919');
  for(let i=0;i<6;i++) for (const z of [-10.31,-10.59]) {
    const x=1.24+i*.207;
    mesh(crust,pastry,x,1.228,z,1,1,1);
    mesh(rim,pastry,x,1.249,z,1,1,1).rotation.x=Math.PI/2;
    disk(custard,x,1.25,z,.063,.008);
    oval(pastry,x,1.441,z,.086,.029,.08);
    for(let j=0;j<7;j++) oval(chocolate,x+random()*.087-.044,1.464,z+random()*.085-.042,.01,.006,.009);
  }
  const beans=surface('#713921',['#2d160e','#b2774a','#482012'],4000,8);
  function jar(x,y,z,h) {
    disk(beans,x,y+h*.45,z,.084,h*.9);
    disk(glass,x,y+h*.5,z,.091,h);
    disk(brass,x,y+h,z,.092,.019);
    mesh(plane,label(['CAFÉ'],{color:'#3e2920',background:'#eedaba',size:106}),x,y+h*.48,z+.094,.102,.049,1);
  }
  for (let i=0;i<4;i++) jar(1.33+i*.26,1.634,-10.57,.22+random()*.13);
  const cup = new T.LatheGeometry([[.001,0],[.035,0],[.05,.01],[.064,.04],[.066,.071],[.062,.073],[.057,.05],[.001,.05]].map(([r,y])=>new T.Vector2(r,y)),32);
  const handle = new T.TorusGeometry(.037,.009,6,16);
  for (const y of [1.58, 1.98, 2.38]) {
    box(oak, 2.57, y, -12.59, 1.04, .065, .53);
    for (let i=0;i<4;i++) {
      const x=2.18+i*.26;
      if ((i+Math.round(y*2))%6<3) jar(x,y+.033,-12.56,.225+random()*.079);
      else for(let j=0;j<2;j++) {
        const m=[cream,peach,green][i%3];
        const cy=y+.09+j*.112;
        disk(m,x,cy,-12.51,.074,.112);
        disk(dark,x,cy+.056,-12.51,.062,.003);
        mesh(handle,m,x+.075,cy,-12.51,1,1,1);
      }
    }
  }

  for (const [i,name] of ['ESPRESSO','LATTE','CAPPUCCINO','CHÁ','CHAI LATTE','MATCHA'].entries()) {
    const x=i<3?3.65:4.54, y=2.44-(i%3)*.214;
    box(dark,x,y,-12.79,.837,.039,.155);
    for (const [j,c] of [...name].entries()) {
      if(c===' ') continue;
      box(cream,x-.36+j*.075,y+.073,-12.786,.07,.104,.018);
    }
    const tile=label([],{width:800,height:110});
    const ink=tile.map.image.getContext('2d');
    ink.font='bold 62px monospace';
    ink.fillStyle='#37261c';
    [...name].forEach((c,j)=>ink.fillText(c,40+j*75,78));
    mesh(plane,tile,x,y+.073,-12.774,.8,.11,1);
  }
  mesh(new RoundedBoxGeometry(.65,.44,.49,3,.04),brass,2.85,1.44,-10.51,1,1,1);
  box(black,2.85,1.225,-10.51,.64,.085,.48);
  box(dark,2.85,1.55,-10.259,.32,.052,.015);
  mesh(plane,label(['ESPRESSO'],{size:78}),2.85,1.548,-10.25,.25,.082,1);
  for(const side of [-1,1]) {
    box(brass,2.85+side*.299,1.425,-10.263,.02,.37,.017);
    for(let i=0;i<6;i++) box(dark,2.85+side*.209,1.31+i*.023,-10.26,.092,.008,.01);
  }
  for(const x of [1.73,2.85,3.54]) mesh(plane,contact,x,1.179,-10.5,1.38,1.07,1).rotation.x=-Math.PI/2;
  for(let i=0;i<3;i++) {
    mesh(cup,[cream,peach,green][i],2.65+.19*i,1.66,-10.43,1,1,1);
    mesh(handle,cream,2.71+.19*i,1.701,-10.43,.61,.61,.61);
  }
  const blades = [leaf,paint('#224938',{side:T.DoubleSide}),paint('#466437',{side:T.DoubleSide})];
  const veins = Object.assign(document.createElement('canvas'), {width:256,height:512});
  const brush = veins.getContext('2d');
  const tones = brush.createLinearGradient(0,0,256,0);
  for (const [t,c] of [[0,'#98a880'],[.36,'#f1ffda'],[.49,'#9cb380'],[.50,'#ffffa8'],[.51,'#bed19a'],[.74,'#e4ffdd'],[1,'#768b59']]) tones.addColorStop(t,c);
  brush.fillStyle=tones;
  brush.fillRect(0,0,256,512);
  for(let y=-30;y<580;y+=4) for(const side of [-1,1]) {
    brush.strokeStyle=y%12===2 ? '#0d3d183d' : '#f6ffcf4a';
    brush.beginPath();
    brush.moveTo(128,y);
    brush.quadraticCurveTo(128+side*64,y-19,128+side*130,y-66);
    brush.stroke();
  }
  const leafMap = new T.CanvasTexture(veins);
  leafMap.colorSpace = T.SRGBColorSpace;
  for(const m of blades) {
    m.map=m.bumpMap=leafMap;
    m.bumpScale=.003;
    m.roughness=.38;
    m.color.multiplyScalar(1.32);
  }
  const blade = new T.PlaneGeometry(1,1,6,14);
  const pos = blade.attributes.position;
  for(let i=0;i<pos.count;i++) {
    const u=pos.getX(i)*2, t=pos.getY(i)+.5;
    const span=Math.pow(Math.sin(t*Math.PI),.59);
    pos.setXYZ(i,u*.22*span, .54*t-.43*t*t+Math.abs(u)*span*.08+.018*Math.sin(i*2), t*.82);
  }
  blade.computeVertexNormals();
  function plant(x, z, scale, base=0) {
    disk(base ? terrazzo : peach, x, base+.22 * scale, z, .24 * scale, .44 * scale);
    disk(dark,x,base+.444*scale,z,.205*scale,.012*scale);
    for (let i = 0; i < 13; i++) {
      const angle = i * 2.4;
      const end = [x + Math.sin(angle) * scale * .24, base+(.6+random()*.54)*scale, z + Math.cos(angle) * scale * .24];
      rod(leaf, [x, base+.38 * scale, z], end, .01 * scale);
      const s=scale*(.52+random()*.48);
      mesh(blade,blades[i%3],...end,s,s,s).rotation.set(random()*1.5-1,angle,.24,'YXZ');
    }
  }
  for (const args of [[-4.1,-1.5,1.35],[4.23,-1.31,1.2],[-2.08,-11.9,1.18],[-.42,-12,.89],[.72,-8.17,.54,1.04]]) plant(...args);
  for(let i=0;i<9;i++) plant(.9,-2.8-i*.57,.34+random()*.23,1.04);
  rod(leaf,[.7,1,-8.17],[.53,2.51,-8.13],.016);
  for(let i=0;i<18;i++) {
    const t=i/18;
    mesh(blade,blades[i%3],.7-.17*t,1.19+t*1.41,-8.14,.69,.59,.48)
      .rotation.set(.49+random()*1.04,i*2.4,.28,'YXZ');
  }
  const seat = new RoundedBoxGeometry(.45,.065,.41,2,.03);
  const rail = new T.TubeGeometry(new T.CatmullRomCurve3([[-.31,.8,0],[-.21,.828,-.19],[0,.832,-.246],[.21,.828,-.19],[.31,.8,0]].map(v=>new T.Vector3(...v))),18,.016,8);
  const rush = surface('#d5b188',['#ab735939','#fbedb739'],12000,2);

  const paleOak=oak.clone();
  paleOak.color.set('#fff0e4').multiplyScalar(1.8);
  const backrest = new RoundedBoxGeometry(.49,.118,.059,5,.029);
  function chair(x, z, angle, dining=false) {
    const group = new T.Group();
    group.position.set(x, 0, z);
    group.rotation.y = angle;
    scene.add(group);
    mesh(plane,contact,x,.01,z,1.19,1.11,1).rotation.x=-Math.PI/2;
    mesh(seat,dining || z>0 ? cream : rush,0,.46,0,1,.71,1,group);
    for (const side of [-1, 1]) for (const back of [-1, 1]) {
      if (z<0) mesh(plane,contact,side*.2,.011,back*.19,.22,.21,1,group).rotation.x=-Math.PI/2;
      rod(oak, [side * .2, 0, back * .19], [side * .16, .47, back * .14], .018, group);
    }
    if (dining) {
      mesh(backrest,paleOak,0,.809,-.222,1,1,1,group).rotation.x=-.14;
      for (const side of [-1,1]) rod(paleOak,[side*.175,.31,-.158],[side*.175,.831,-.25],.016,group);
      rod(paleOak,[-.18,.19,-.17],[.18,.19,-.17],.016,group);
      return;
    }
    for (const side of [-1, 1]) {
      rod(oak, [side * .18,.46,-.15],[side*.266,.815,-.121],.016,group);
      oval(oak,side*.31,.8,0,.016,.016,.016,group);
      rod(oak,[0,.51,-.19],[side*.153,.828,-.22],.012,group);
      rod(oak,[side*.19,.444,-.205],[side*.19,.444,.205],.018,group);
      rod(oak,[side*.18,.21,-.16],[side*.18,.21,.16],.015,group);
    }
    rod(oak,[0,.46,-.16],[0,.53,-.20],.017,group);
    rod(oak,[-.18,.19,-.17],[.18,.19,-.17],.016,group);
    mesh(rail,oak,0,0,0,1,1,1,group);
  }
  box(oak,-.97,.76,-11.03,2.95,.083,.9);
  for (const x of [-2.13,.19]) for (const z of [-11.36,-10.7]) box(black,x,.365,z,.08,.73,.08);
  for (const x of [-1.76,-.25]) {
    chair(x,-10.31,Math.PI);
    plant(x,-11,.16,.805);
  }
  const walnut = oak.clone();
  walnut.color.set('#b49382');
  walnut.roughness=.29;
  const coffee = paint('#5b2b13',{roughness:.22});
  disk(cream,2.54,1.016,-.33,.114,.018);
  mesh(cup,cream,2.54,1.025,-.33,1,1,1);
  mesh(handle,cream,2.604,1.067,-.33,.61,.61,.61);
  disk(coffee,2.54,1.083,-.33,.059,.004);
  mesh(plane,contact,2.54,1.007,-.33,.38,.38,1).rotation.x=-Math.PI/2;
  const petals=[paint('#eece91'),paint('#d49572'),paint('#734934'),leaf];
  const petal = new T.SphereGeometry(1,5,4);
  for (const [x, z, stone] of [[-4.24,-3.35],[-4.24,-5.38],[-4.24,-7.41],[-.17,-3.19],[-.17,-4.18],[-.17,-5.15,true],[-.17,-6.12],[-.17,-7.09,true],[-.17,-8.06],[-.17,-9.03,true],[-1.92,-5.56],[-1.92,-7.12],[-1.92,-8.88],[-2.9,2.16],[2.85,2.13]]) {
    mesh(plane, contact, x - .24, z > 0 ? .022 : .007, z, 2.27, 1.48, 1).rotation.x = -Math.PI / 2;
    if(x < -1 && z < 0) box(walnut,x,.75,z,1.22,.048,.8);
    else disk(stone ? terrazzo : walnut, x, .75, z, .387, .04);
    disk(black, x, .37, z, .042, .73);
    disk(black, x, .02, z, .25, .028);
    if(x < -1 && z < 0) {
      for (const side of [-1,1]) chair(x+.42,z+side*.62,side===1 ? Math.PI : 0,true);
    } else {
      chair(x - .55, z, Math.PI / 2 + random()*.11);
      if (z > 0) chair(x + .65, z, -Math.PI / 2);
    }
    if (z<0) {
      disk(terrazzo,x,.829,z,.059,.11);
      disk(dark,x,.885,z,.053,.003);
      for(let j=0;j<21;j++){
        const px=x+.056*Math.sin(2.4*j),pz=z+.056*Math.cos(2.4*j);
        const py=.895+random()*.072;
        rod(leaf,[x,.871,z],[px,py,pz],.002);
        for(let k=0;k<4;k++) mesh(petal,petals[j%4],px+.006*Math.sin(k*1.57),py+.003*k,pz+.006*Math.cos(k*1.57),.006,.009,.005).rotation.z=k;
      }
      mesh(plane,contact,x,.776,z,.26,.26,1).rotation.x=-Math.PI/2;
      if (z===-7.12) {
        const cx=x-.16, cz=z+.09;
        mesh(plane,contact,cx,.776,cz,.38,.38,1).rotation.x=-Math.PI/2;
        disk(cream,cx,.786,cz,.108,.018);
        mesh(cup,cream,cx,.795,cz,1,1,1);
        mesh(handle,cream,cx+.064,.837,cz,.61,.61,.61);
        disk(coffee,cx,.853,cz,.059,.004);
        for(let j=0;j<4;j++) oval(cream,cx,.856,cz+j*.012-.019,.034-j*.005,.0015,.007);
      }
      continue;
    }
    disk(cream, x + .09, .792, z, .107, .019);
    disk(cream, x + .09, .833, z, .067, .071);
    disk(dark, x + .09, .87, z, .05, .006);
  }
  disk(veneer,.64,.21,-2.23,.54,.42);
  disk(linen,.64,.46,-2.23,.54,.115);
  box(veneer,1.41,.2,-5.35,.52,.4,6.24);
  for(let i=0;i<8;i++){
    const z=-2.62-i*.78;
    mesh(cushion,linen,1.36,.46,z,1,1,1);
    oval(linen,1.17,.73,z,.113,.38,.388);
  }
  for(const z of [-3.44,-5.29,-7.16]){
    disk(walnut,1.87,.75,z,.39,.042);
    disk(black,1.87,.37,z,.046,.73);
    disk(black,1.87,.023,z,.246,.035);
    mesh(plane,contact,1.87,.007,z,1.6,1.4,1).rotation.x=-Math.PI/2;
    chair(2.42,z,-Math.PI/2);
    disk(cream,1.87,.785,z,.106,.017);
    mesh(cup,cream,1.87,.794,z,1,1,1);
    mesh(handle,cream,1.934,.834,z,.61,.61,.61);
    disk(coffee,1.87,.85,z,.056,.003);
  }
  for (const z of [-2.84,-5.06,-7.21]) {
    const x=z===-2.84 ? 3.98 : 4.32;
    const r=z===-2.84 ? .63 : .39;
    disk(terrazzo,x,.753,z,r,.055);
    disk(black,x,.37,z,.048,.73);
    disk(black,x,.02,z,.263,.031);
    mesh(plane,contact,x,.009,z,2.27,1.77,1).rotation.x=-Math.PI/2;
    for(const s of [-1,1]) chair(x,z+s*(r+.18),s===1 ? Math.PI : 0,true);
    plant(x,z,.13,.781);
    box(black,5,2.04,z,.095,.16,.15);
    rod(black,[5,2.05,z],[4.83,1.99,z],.024);
    disk(black,4.83,1.96,z,.045,.089);
    disk(glass,4.83,1.86,z,.095,.15);
    oval(amber,4.83,1.87,z,.035,.057,.035);
  }
  const wicker = paint('#9d602c', { emissive: '#8b4521', emissiveIntensity: .29 });
  const wickerRadius = t => .051 + .225 * Math.sin(Math.min(1,t*1.83)*Math.PI/2) ** .72 - .019*t*t;
  const glow = Object.assign(document.createElement('canvas'),{width:128,height:128});
  const glowCtx = glow.getContext('2d');
  const halo = glowCtx.createRadialGradient(64,64,0,64,64,64);
  halo.addColorStop(0,'#fff6dce0');
  halo.addColorStop(.21,'#ffb44d70');
  halo.addColorStop(1,'#ff983000');
  glowCtx.fillStyle=halo;
  glowCtx.fillRect(0,0,128,128);
  const bloom=new T.SpriteMaterial({map:new T.CanvasTexture(glow),blending:T.AdditiveBlending,depthWrite:false,transparent:true});
  const pool=new T.MeshBasicMaterial({map:bloom.map,transparent:true,opacity:.63,blending:T.AdditiveBlending,depthWrite:false});
  for(const z of [-2.84,-5.06,-7.21]){
    mesh(plane,pool,5.044,1.8,z,1.75,3.8,1).rotation.y=-Math.PI/2;
    const aura=new T.Sprite(bloom);
    aura.position.set(4.81,1.87,z);
    aura.scale.setScalar(.41);
    scene.add(aura);
  }
  for (const x of [-3.6,-1.7,2.7]) for (const z of [-5,-9,-11.8]) {
    const spot=new T.Sprite(bloom);
    spot.scale.set(.55,.28,1);
    spot.position.set(x,3.644,z);
    scene.add(spot);
  }
  for (const [x, z, y] of [[-4.24,-3.35,2.13],[-4.24,-5.38,2.13],[-4.24,-7.41,2.13],[.16,-7.69,2.32],[-.15,-9.33,2.3],[.42,-5.68,2.29],[-2.63,-6.5,2.35],[1.68,-4.95,2.42],[1.68,-7.08,2.41]]) {
    const aura = new T.Sprite(bloom);
    aura.position.set(x,y,z);
    aura.scale.setScalar(.58);
    scene.add(aura);
    rod(black, [x, 3.68, z], [x, y+.06, z], .004);
    oval(black,x,3.67,z,.062,.097,.062);
    disk(brass,x,y+.088,z,.03,.076);
    oval(amber, x, y, z, .037, .058, .037);
    for (let i = 0; i < 112; i++) {
      const a = i * Math.PI / 28;
      const points = [0,.12,.25,.42,.55,.77,1].map((t) => {
        const radius = wickerRadius(t);
        const theta=a+t*(i<56 ? 1.4 : -1.4);
        return new T.Vector3(x + Math.cos(theta) * radius, y+.275 - t * .592, z + Math.sin(theta) * radius);
      });
      scene.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points), 13, .0031, 3), wicker));
    }
    for (let i = 1; i <= 8; i++) {
      const t = i / 8;
      const ring = new T.Mesh(new T.TorusGeometry(wickerRadius(t), .0045, 5, 48), wicker);
      ring.position.set(x, y+.275 - t * .592, z);
      ring.rotation.x = Math.PI / 2;
      scene.add(ring);
    }
    const bulb = new T.PointLight('#ffb976', .31, 4.65);
    bulb.position.set(x, y, z);
    scene.add(bulb);
  }
  for(const z of [-8.32,-9.41]) box(black,4.984,1.56,z,.055,2.12,.025);
  const packet = new RoundedBoxGeometry(.13,.229,.101,2,.014);
  const roast = label(['CAFÉ'], {size:118,color:'#31251f',background:'#fff2d6'});
  for(let row=0;row<4;row++) {
    const y=.63+row*.48;
    box(veneer,4.91,y,-8.86,.28,.036,1.38);
    for(let i=0;i<8;i++) {
      const z=-9.41+i*.157;
      if(row===1 && i%2) continue;
      if(row===1) {
        disk(beans,4.9,y+.146,z,.08,.25);
        disk(brass,4.9,y+.277,z,.084,.023);
      } else {
        mesh(packet,[cream,peach,trim][(row+Math.floor(i/3))%3],4.9,y+.136,z,1,1,1);
        box(dark,4.9,y+.257,z,.02,.014,.1);
      }
      mesh(plane,roast,4.815,y+.15,z,.084,.041,1).rotation.y=-Math.PI/2;
    }
  }
  plant(4.91,-8.45,.32,2.09);
  const glassShade=new T.LatheGeometry([[.025,.11],[.09,.1],[.165,.06],[.184,.02],[.181,-.04],[.169,-.052]].map(p=>new T.Vector2(...p)),28);
  const lip=new T.TorusGeometry(.169,.004,6,28);
  for(const x of [1.46,2.31,3.16,4.01]){
    rod(black,[x,3.68,-10.51],[x,2.21,-10.51],.005);
    disk(brass,x,2.25,-10.51,.031,.087);
    mesh(glassShade,glass,x,2.17,-10.51,1,1,1);
    mesh(lip,brass,x,2.118,-10.51,1,1,1).rotation.x=Math.PI/2;
    oval(amber,x,2.155,-10.51,.034,.05,.034);
    const light=new T.Sprite(bloom);
    light.position.set(x,2.155,-10.49);
    light.scale.setScalar(.43);
    scene.add(light);
  }
  box(paint('#be7b64'), 6.55, 3.65, 0, 2.6, 7.3, .42);
  box(paint('#b8ab93'), -7, 3.65, 0, 3.6, 7.3, .42);
  return door;
}
