// Модели строим в миллиметрах. X смотрит вперёд, Y влево, Z вверх.
"use strict";

const { Ring3D, View, Portrait } = (() => {
  const { cos, sin, PI, hypot } = Math, tau = 2 * PI;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const add = (a, b) => a.map((v, i) => v + b[i]);
  const sub = (a, b) => a.map((v, i) => v - b[i]);
  const mul = (a, s) => a.map(v => v * s);
  const unit = a => mul(a, 1 / hypot(...a));
  const cross = ([x,y,z], [a,b,c]) => [y*c-z*b, z*a-x*c, x*b-y*a];
  const X = [1,0,0], Y = [0,1,0], Z = [0,0,1], O = [0,0,0];
  const frame = (p = O, x = X, y = Y, z = Z) => [x,y,z,p];
  const turn = (a, p) => frame(p, [cos(a),sin(a),0], [-sin(a),cos(a),0]);
  const pitch = (a, p) => frame(p, [cos(a),0,-sin(a)], Y, [sin(a),0,cos(a)]);
  const vector = (m, [x,y,z]) => add(add(mul(m[0],x), mul(m[1],y)), mul(m[2],z));
  const point = (m, p) => add(m[3], vector(m,p));
  const join = (m, n) => n.map((v,i) => i === 3 ? point(m,v) : vector(m,v));
  const circle = (a, r, z = 0) => [cos(a)*r,sin(a)*r,z];
  const both = [-1,1], ink = 0x111823, rubber = 0x242b37, steel = 0xb7c7da;
  const gold = 0xffb52c, snow = 0xfff9eb, cyan = 0x86faff, orange = 0xff7722;
  const teams = [EAST, WEST].map(c => parseInt(c.slice(1),16));

  class Mesh {
    constructor() { this.data = []; this.m = frame(); }
    at(m, build) {
      const was = this.m; this.m = join(was,m); build(); this.m = was;
    }
    vertex(p, n, c, alpha = 1) {
      this.data.push(...p, ...n, (c >> 16)/255, ((c >> 8)&255)/255, (c&255)/255, alpha);
    }
    face(c, a, b, d, e) {
      const n = unit(cross(sub(b,a),sub(d,a)));
      for (const p of e ? [a,b,d,a,d,e] : [a,b,d]) this.vertex(p,n,c);
    }
    // Два выпуклых контура, обход против часовой стрелки со стороны крышки.
    hull(c, bottom, top) {
      const a = bottom.map(p => point(this.m,p)), b = top.map(p => point(this.m,p));
      for (let i = 0; i < a.length; i++) {
        const j = (i+1) % a.length;
        this.face(c,a[i],a[j],b[j],b[i]);
        if (i && j) {
          this.face(c,a[0],a[j],a[i]);
          this.face(c,b[0],b[i],b[j]);
        }
      }
    }
    box(c,x,y,z,w,d,h,k = 0) {
      const a = w/2, b = d/2;
      const path = k ? [[-a+k,-b],[a-k,-b],[a,-b+k],[a,b-k],[a-k,b],[-a+k,b],[-a,b-k],[-a,-b+k]]
        : [[-a,-b],[a,-b],[a,b],[-a,b]];
      const layer = t => path.map(([u,v]) => [x+u,y+v,z+t]);
      this.hull(c,layer(-h/2),layer(h/2));
    }
    tube(c,a,b,r,s = r,n = 12) {
      const z = unit(sub(b,a)), x = unit(cross(Math.abs(z[2]) < .9 ? Z : X,z)), y = cross(z,x);
      const layer = (p,d) => Array.from({length:n}, (_,i) => point(frame(p,x,y,z),circle(i*tau/n,d)));
      this.hull(c,layer(a,r),layer(b,s));
    }
    disk(c,x,y,z,r,h,s = r,n) { this.tube(c,[x,y,z-h/2],[x,y,z+h/2],r,s,n); }
    ball(c,x,y,z,r,n = 12) {
      const p = (i,j) => [x+r*cos(i)*cos(j), y+r*sin(i)*cos(j), z+r*sin(j)];
      for (let i = 0; i < n; i++) for (let j = -3; j < 3; j++) {
        const a = i*tau/n, b = (i+1)*tau/n, l = j*PI/6, u = (j+1)*PI/6;
        if (j === -3) this.face(c,p(a,l),p(b,u),p(a,u));
        else if (j === 2) this.face(c,p(a,l),p(b,l),p(a,u));
        else this.face(c,p(a,l),p(b,l),p(b,u),p(a,u));
      }
    }
    loop(c,x,y,z,r,w) {
      const p = i => [x, y+r*cos(i*tau/16), z+r*sin(i*tau/16)];
      for (let i=0; i<16; i++) this.tube(c,p(i),p(i+1),w,w,6);
    }
    stripe(c,a,b,w,alpha = 1,up = Z) {
      const d = mul(unit(cross(up,sub(b,a))),w/2);
      for (const p of [add(a,d),sub(a,d),sub(b,d),add(a,d),sub(b,d),add(b,d)]) this.vertex(p,O,c,alpha);
    }
    spot(c,p,r,alpha,edge = alpha,n = 20) {
      for (let i=0; i<n; i++) {
        this.vertex(p,O,c,alpha);
        this.vertex(add(p,circle(i*tau/n,r)),O,c,edge);
        this.vertex(add(p,circle((i+1)*tau/n,r)),O,c,edge);
      }
    }
  }

  const vertex = `
    attribute vec3 pos, normal;
    attribute vec4 color;
    uniform mat4 model, camera;
    uniform vec3 eye;
    varying lowp vec4 tint;
    varying mediump vec2 uv;
    void main() {
      vec4 p = model * vec4(pos,1.);
      gl_Position = camera * p;
      tint = color;
      uv = vec2(-1.);
      if (normal.z > 1.5) uv = normal.xy;
      else if (dot(normal,normal) > .5) {
        vec3 n = mat3(model) * normal;
        vec3 key = normalize(vec3(.4,-.55,.88));
        float light = .55 + .16*n.z + .42*max(dot(key,n),0.);
        float shine = pow(max(dot(n,normalize(key+eye)),0.),24.);
        float rim = max(dot(n,normalize(vec3(-.6,.8,.2))),0.);
        tint.rgb = color.rgb * light + .15*shine + vec3(.06,.09,.13)*rim;
        if (p.z == 0. && n.z > .99) tint.rgb += vec3(.014,.019,.027)*clamp(.65+p.y*.001,0.,1.);
      }
    }`;
  const fragment = `
    precision mediump float;
    varying lowp vec4 tint;
    varying mediump vec2 uv;
    uniform sampler2D letters;
    void main() {
      gl_FragColor = tint;
      if (uv.x >= 0.) gl_FragColor *= texture2D(letters,uv);
    }`;

  function camera(yaw, tilt, radius, aspect, height = 0) {
    const right = [cos(yaw),sin(yaw),0], up = [-sin(yaw)*sin(tilt),cos(yaw)*sin(tilt),cos(tilt)];
    const eye = cross(right,up), w = radius*Math.max(1,aspect), h = radius*Math.max(1,1/aspect);
    const matrix = [];
    for (let i=0; i<3; i++) matrix.push(right[i]/w,up[i]/h,-eye[i]/1600,0);
    matrix.push(0,-height*up[2]/h,0,1);
    return { right,up,eye,matrix,w,h };
  }

  class Studio {
    constructor(canvas) {
      this.canvas = canvas;
      const g = this.g = canvas.getContext("webgl", { alpha:true, antialias:true });
      if (!g) throw Error();
      const p = g.createProgram();
      for (const [type,src] of [[g.VERTEX_SHADER,vertex],[g.FRAGMENT_SHADER,fragment]]) {
        const s = g.createShader(type);
        g.shaderSource(s,src); g.compileShader(s); g.attachShader(p,s); g.deleteShader(s);
      }
      g.linkProgram(p);
      if (!g.getProgramParameter(p,g.LINK_STATUS)) throw Error();
      g.useProgram(p);
      for (const key of ["model","camera","eye"]) this[key] = g.getUniformLocation(p,key);
      this.attr = ["pos","normal","color"].map(k => g.getAttribLocation(p,k));
      for (const a of this.attr) g.enableVertexAttribArray(a);
      g.enable(g.BLEND); g.blendFuncSeparate(g.SRC_ALPHA,g.ONE_MINUS_SRC_ALPHA,g.ONE,g.ONE_MINUS_SRC_ALPHA);
      g.enable(g.DEPTH_TEST);
      this.cache = new Map(); this.stream = g.createBuffer();
      g.bindTexture(g.TEXTURE_2D,g.createTexture());
      g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR);
      g.texImage2D(g.TEXTURE_2D,0,g.RGBA,1,1,0,g.RGBA,g.UNSIGNED_BYTE,null);
    }
    begin(w,h,cam,night) {
      const g = this.g, c = this.canvas;
      if (c.width !== w) c.width = w;
      if (c.height !== h) c.height = h;
      g.viewport(0,0,w,h);
      if (night) g.clearColor(19/255,26/255,46/255,1);
      else g.clearColor(0,0,0,0);
      g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT);
      g.uniformMatrix4fv(this.camera,false,cam.matrix); g.uniform3fv(this.eye,cam.eye);
    }
    draw(buffer,count,m) {
      const g = this.g;
      g.bindBuffer(g.ARRAY_BUFFER,buffer);
      this.attr.forEach((a,i) => g.vertexAttribPointer(a,i===2 ? 4 : 3,g.FLOAT,false,40,i*12));
      g.uniformMatrix4fv(this.model,false,[...m[0],0,...m[1],0,...m[2],0,...m[3],1]);
      g.drawArrays(g.TRIANGLES,0,count);
    }
    part(key,m,build) {
      if (!this.cache.has(key)) {
        const mesh = new Mesh(), g = this.g, buffer = g.createBuffer();
        build(mesh);
        g.bindBuffer(g.ARRAY_BUFFER,buffer);
        g.bufferData(g.ARRAY_BUFFER,new Float32Array(mesh.data),g.STATIC_DRAW);
        this.cache.set(key,[buffer,mesh.data.length/10]);
      }
      this.draw(...this.cache.get(key),m);
    }
    effects(mesh,front = false) {
      if (!mesh.data.length) return;
      const g = this.g;
      if (front) g.disable(g.DEPTH_TEST);
      g.depthMask(false);
      g.bindBuffer(g.ARRAY_BUFFER,this.stream);
      g.bufferData(g.ARRAY_BUFFER,new Float32Array(mesh.data),g.DYNAMIC_DRAW);
      this.draw(this.stream,mesh.data.length/10,frame());
      g.depthMask(true);
      if (front) g.enable(g.DEPTH_TEST);
    }
    labels(mesh,cam,list) {
      if (!list.length) return;
      const chars = JSON.stringify(list.map(([s,,,,side]) => [s,side]));
      if (chars !== this.chars) {
        const g = this.g, sheet = h("canvas",{ width:384,height:64*list.length }), ctx = sheet.getContext("2d");
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        this.widths = list.map(([s,,,,side],i) => {
          const y = 64*i+32;
          ctx.font = side==null ? "800 48px system-ui" : "700 36px system-ui";
          const w = side==null ? 64 : clamp(Math.ceil(ctx.measureText(s)?.width || 60)+34,68,380);
          if (side!=null) {
            ctx.fillStyle = side ? WEST : EAST;
            ctx.beginPath(); ctx.roundRect(2,y-29,w-4,58,16); ctx.fill();
          }
          ctx.lineWidth = side==null ? 6 : 2; ctx.strokeStyle = "#10152188"; ctx.fillStyle = "#fff";
          const limit = side==null ? 54 : w-24;
          ctx.strokeText(s,w/2,y+2,limit); ctx.fillText(s,w/2,y+2,limit);
          return w;
        });
        g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_S,g.CLAMP_TO_EDGE);
        g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE);
        g.texImage2D(g.TEXTURE_2D,0,g.RGBA,g.RGBA,g.UNSIGNED_BYTE,sheet);
        this.chars = chars;
      }
      const plates = [], widths = this.widths;
      list.forEach(([,p,size,c,side],i) => {
        if (side!=null) {
          const dot = v => v[0]*p[0]+v[1]*p[1]+v[2]*p[2];
          const height = cam.h*clamp(52/(this.canvas.clientHeight || 500),.074,.136);
          const width = height*this.widths[i]/64, limit = cam.w-width/2-3;
          const x = clamp(dot(cam.right),-limit,limit);
          const y = clamp(dot(cam.up)+size+height*.65,-cam.h+height,cam.h-height*.55);
          plates.push({x,y,width,height,i,c});
        } else paint(p,size,size,i,c);
      });
      const [a,b] = plates;
      if (b && Math.abs(a.x-b.x)<(a.width+b.width)/2+5 && Math.abs(a.y-b.y)<a.height*1.1) {
        const [upper,lower] = a.y>b.y ? [a,b] : [b,a];
        upper.y = Math.min(cam.h-a.height*.55,lower.y+a.height*1.1);
        lower.y = upper.y-a.height*1.1;
      }
      for (const {x,y,width,height,i,c} of plates)
        paint(add(mul(cam.right,x),mul(cam.up,y)),width,height,i,c);

      function paint(p,w,h,i,c) {
        for (const [x,y] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]) {
          const d = add(mul(cam.right,w*(x-.5)),mul(cam.up,h*(.5-y)));
          mesh.vertex(add(p,d),[(x*(widths[i]-3)+1.5)/384,(i+.02+y*.96)/list.length,2],c);
        }
      }
    }
  }

  const radii = [37,32,20], widths = [15,23,33], roofs = [34,63,74];

  function wheel(m,g) {
    const r = radii[g], w = widths[g];
    const axle = (c,y,d,a,b = a) => m.tube(c,[0,y,0],[0,d,0],a,b,24);
    if (g===2) {
      axle(gold,10,14,16);
      for (let i=0;i<12;i++) m.at(pitch(tau*i/12),() => m.box(gold,0,12,17,5,4,6));
      axle(ink,14,15,10);
      m.tube(steel,[0,15,0],[0,17,0],6,6,6);
      return;
    }
    axle(ink,-w/2,w/2-2,r-3);
    axle(rubber,w/2-2,w/2,r-3,r-6);
    for (let i=0;i<22;i++) m.at(pitch(tau*i/22),() => {
      m.box(i%2 ? 0x333b48 : rubber,0,-1,r-2,6,w-2,4,1.5);
    });
    const rim = r*.58;
    axle(steel,w/2-1,w/2+.5,rim);
    axle(ink,w/2+.5,w/2+1,rim-2);
    for (let i=0;i<5;i++) m.at(pitch(tau*i/5),() => m.box(steel,0,w/2+1.5,rim*.56,5,2,rim*.82));
    axle(0x51627b,w/2+2,w/2+2.5,8);
    m.tube(snow,[0,w/2+2.5,0],[0,w/2+3,0],4,4,6);
  }

  // Гусеница огибает ведущую звёздочку и передний каток.
  function track(m,j) {
    const y = 56*j;
    m.box(ink,-10,y,28,74,28,50);
    for (const x of [-47,27]) {
      m.tube(ink,[x,42*j,28],[x,70*j,28],25,25,24);
      for (let i=0;i<=8;i++) m.at(pitch((x<0?-1:1)*i*PI/8,[x,y,28]),() =>
        m.box(0x394251,0,0,25.5,7,34,5,1));
    }
    for (let i=-3;i<=3;i++) for (const z of [2.5,53.5]) m.box(0x394251,-10+10*i,y,z,7,34,5,1);
    for (const [x,z,r] of [[-18,18,10],[4,18,10],[27,28,15]]) {
      m.tube(0x798798,[x,69*j,z],[x,72*j,z],r);
      m.tube(rubber,[x,72*j,z],[x,73*j,z],r-3);
      m.tube(steel,[x,73*j,z],[x,74*j,z],4,4,6);
    }
    m.disk(0x566176,-59,32*j,84,8,47);
    m.disk(steel,-59,32*j,108,9,7);
    m.disk(ink,-59,32*j,112,6,2);
  }

  function chassis(m,g,c) {
    const fast = g === 0, heavy = g === 2, z = roofs[g], w = 150-2*widths[g];
    m.box(ink,-9,0,19,128,w-6,24,7);
    m.box(c,-9,0,29,128,w-6,fast ? 10 : 19,8);
    if (!fast) m.box(c,-13,0,(z+30)/2,122,w-6,z-30,10);
    const layer = (x,h) => [[x,-w/2+4,h],[x,w/2-4,h],[-68,w/2-4,h],[-68,-w/2+4,h]];
    m.hull(c,layer(49,31),layer(fast ? 4 : 34,z+1));
    m.box(c,43,0,fast ? 24 : 33,24,138,fast ? 20 : 26,5);
    // Ковш с режущей кромкой и усиленными щеками.
    const tip = heavy ? 49 : fast ? 40 : 43, rise = heavy ? 56 : fast ? 21 : 36;
    const section = y => [[tip,y,4],[tip,y,rise],[75,y,5],[75,y,2]];
    m.hull(steel,section(-74),section(74));
    m.box(snow,73,0,4,4,148,4);
    if (heavy) {
      m.at(pitch(Math.atan2(51,26),[64,0,29]),() => {
        m.box(ink,0,0,0,24,148,3);
        for (let i=-3;i<=3;i++) {
          const band = z => [[-12,-9], [12,0], [12,10], [-12,1]].map(([x,y]) => [x,y+i*20,z]);
          m.hull(0xffcc19,band(1),band(2));
        }
      });
    }
    for (const j of both) {
      const y = j*(w/2-12);
      if (heavy) {
        track(m,j);
        m.box(c,54,70*j,33,12,10,60,3);
        m.tube(ink,[55,70*j,58],[71,70*j,6],4);
      }
      m.box(ink,-13,y,z+2,91,9,3,2);
      if (fast) m.box(c,-12,y,z-4,100,14,10,5);
      for (const x of [-61,28]) {
        m.disk(steel,x,y,z+4,3.8,3,3.8,8);
        m.box(ink,x,y,z+5.7,5,1.2,.6);
      }
      m.box(ink,-73.5,j*23,26,2,23,12);
      m.box(0xff7748,-74.5,j*23,27,1,17,5);
      if (fast) {
        m.box(ink,-64,28*j,45,7,5,30);
        m.box(c,-64,62*j,61,22,5,18,2);
      }
    }
    if (fast) {
      m.at(pitch(.22,[-64,0,60]),() => {
        m.box(ink,0,0,0,21,124,5,2);
        m.box(c,0,0,3,18,122,3);
        m.box(snow,0,0,5,18,17,1);
      });
    }
    // Печатная плата, микросхема, разъём и гребёнки.
    m.box(0x106052,-20,0,z+3,47,38,4,3);
    m.box(ink,-19,0,z+7,20,19,5,2);
    m.box(steel,-39,0,z+8,11,15,7,1);
    for (const j of both) for (let i=0; i<7; i++) m.box(gold,-38+i*6,j*15,z+6,3,4,3);
    for (let i=0; i<3; i++) m.box(0x263244,10,7*i-7,z+2,7,4,3);
    for (const j of [-1,0,1]) {
      const a = j*.8, base = [47,j*55,heavy ? 66 : fast ? 40 : 50];
      m.at(turn(a,base),() => {
        m.box(ink,0,0,-6,16,27,25,4);
        for (const y of [-6.5,6.5]) {
          m.tube(steel,[7,y,0],[13,y,0],6);
          m.tube(ink,[13,y,0],[14,y,0],4.7);
          m.tube(cyan,[14,y,0],[15,y,0],3.2);
        }
      });
      const [x,y,h] = diode(g,j);
      m.disk(ink,x,y,h-3,7,5);
      m.disk(0x54627b,x,y,h,4.7,2);
    }
  }

  function diode(g,j) {
    return j ? [26,j*([40,36,29][g]),roofs[g]+5] : [-49,0,roofs[g]+5];
  }

  function badge(m,id) {
    const pole = (c,z,r,d,s=r) => m.disk(c,0,0,z,r,d,s,18);
    switch (id) {
      case 0:
        pole(0x8e4828,15,25,30,20);
        for (let i=0;i<8;i++) m.tube(0x623720,circle(i*PI/4,24),circle(i*PI/4,19,29),2);
        for (let i=0;i<6;i++) pole(i%2 ? 0xb36831 : 0xffd08b,30+i*.5,19-i*3,1);
        break;
      case 1:
        pole(gold,10,4,21,25); pole(0xe44767,23,25,6);
        pole(snow,28,25,4,20); pole(0x19bcae,34,20,9,6); pole(gold,42,4,12);
        break;
      case 2: {
        const red = 0xff2439;
        m.box(red,3,0,10,23,106,11,5);
        for (const j of both) {
          m.box(0xc1102a,3,j*49,1,23,10,21,3);
          const path = [[0,j*26,13],[-26,j*24,34],[-49,j*31,27],[-65,j*45,46+j*10],[-71,j*53,43+j*10]];
          const edge = ([x,y,z]) => [[x,y-10,z-2],[x,y-10,z+2],[x,y+10,z+2],[x,y+10,z-2]];
          for (let i=1;i<path.length;i++) m.hull(i===4 ? snow : red,edge(path[i-1]),edge(path[i]));
        }
        break;
      }
      case 3:
        for (const j of both) {
          m.disk(0x753827,24,j*36,3,13,16);
          m.tube(0xffda8a,[24,j*36,8],[24,j*59,21],13,10);
          m.ball(0xffe6ac,24,j*59,21,10);
          m.tube(snow,[24,j*59,21],[24,j*69,57],10,.8);
        }
        m.tube(ink,[32,0,-1],[64,0,13],6);
        m.loop(gold,66,0,-3,17,4.5);
        break;
      case 4:
        m.at(frame([-13,13,8]),() => {
          pole(ink,10,28,21,32); pole(gold,14,33,5);
          pole(0x384c79,26,37,17,31);
          m.box(ink,31,0,4,36,54,6,9);
          m.tube(gold,[30,0,22],[38,0,22],10);
          m.tube(snow,[38,0,22],[39,0,22],5);
        });
        m.disk(ink,18,-34,19,5,39);
        m.disk(gold,18,-34,35,16,6);
        m.disk(0xffff6a,18,-34,50,13,25);
        m.disk(ink,18,-34,65,17,7,9);
        m.ball(gold,18,-34,70,5);
        break;
      case 5: {
        const bolt = (at,scale) => {
          for (const path of [[[-46,19],[8,-14],[5,1],[-5,4]],
            [[-5,4],[5,1],[46,-19],[-9,17]]]) {
            const layer = z => path.map(([x,y]) => at(x*scale,y*scale,z));
            m.hull(0xffe121,layer(0),layer(4));
          }
        };
        m.box(ink,-6,0,9,83,39,8,6);
        bolt((x,y,z) => [x-6,y,z+13],1);
        for (const j of both) bolt((x,y,z) => [x+28,j*(57+z),-y*j+23],.49);
        break;
      }
      case 6:
        for (const j of both) {
          const ear = (x,k,z) => [[x,j*29-k,1],[x,j*29+k,1],[x-4,j*42,z]];
          m.hull(orange,ear(11,19,55),ear(27,19,55));
          m.hull(snow,ear(27,12,39),ear(29,12,39));
        }
        m.tube(orange,[-59,0,-9],[-58,12,24],9,17);
        m.ball(orange,-58,12,24,17);
        m.tube(orange,[-58,12,24],[-54,40,45],17,19);
        m.tube(snow,[-54,40,45],[-49,64,67],19,1);
        break;
      case 7:
        for (const j of both) {
          m.loop(steel,0,j*17,29,10,4);
          m.ball(0x333e53,0,j*17,11,16);
          m.tube(gold,[13,j*17,12],[16,j*17,12],6);
        }
        break;
      case 8:
        for (const j of [-1,0,1]) {
          const z = j ? 21 : 40, y = j*35;
          m.disk(ink,22,y,z/2,8,z+5);
          m.ball(snow,22,y,z,19);
          m.ball(ink,37,y,z+4,13); m.ball(snow,48,y-4,z+10,4,8);
        }
        break;
      case 9: {
        const path = [[-64,-34],[-50,-47],[31,-47],[50,-30],[50,30],[31,47],[-50,47],[-64,34]];
        for (let i=0;i<8;i++) {
          const a = [...path[i],4], b = [...path[(i+1)%8],4], d = sub(b,a);
          m.tube(snow,a,b,10);
          const n = Math.ceil(hypot(...d)/9);
          for (let k=0;k<n;k++) m.ball(k%2 ? snow : 0xeee3cc,...add(a,mul(d,k/n)),11,8);
        }
        m.ball(snow,54,0,9,15);
        for (const j of both) {
          const edge = (x,y,z) => [[x,y-6,z],[x+3,y-6,z],[x+3,y+6,z],[x,y+6,z]];
          const folds = [[54,17,6],[61,29,-7],[64,19,-16],[69,32,-32]];
          for (let i=1;i<4;i++) m.hull(snow,...folds.slice(i-1,i+1).map(([x,y,z]) => edge(x,j*y,z)));
        }
        break;
      }
    }
    if ([0,1,7].includes(id)) for (let i=0;i<m.data.length;i+=10) {
      m.data[i] = m.data[i]*1.3-12;
      m.data[i+1] *= 1.3; m.data[i+2] = m.data[i+2]*1.3+10;
    }
  }

  function robot(studio,m,g,skin,side,travel = [0,0]) {
    studio.part("body"+g+side,m,b => chassis(b,g,teams[side]));
    if (skin != null) studio.part("hat"+skin,join(m,frame([0,0,roofs[g]])),b => badge(b,skin));
    for (const j of both) {
      const axle = g===2 ? [-47,j*56,28] : [-18,j*(72-widths[g]/2),radii[g]];
      const spin = pitch(travel[j>0 ? 0 : 1]/radii[g],axle);
      studio.part("wheel"+g,join(m,join(spin,turn(j>0 ? 0 : PI))),b => wheel(b,g));
    }
  }

  function platform(m,r,white) {
    m.spot(0x020511,[0,0,-108],r+75,.82,0,96);
    m.disk(ink,0,0,-88,r-12,32,r-8,128);
    m.disk(0x617391,0,0,-71,r-6,5,r,128);
    m.disk(0x303d55,0,0,-40,r,58,r,128);
    m.disk(0xf3f5ff,0,0,-6,r,11,r,128);
    m.disk(0x1b1e26,0,0,-.25,white,.5,white,128);
    for (const j of both) m.box(0x905738,50*j,0,.4,10,100,.8);
    for (let i=0;i<32;i++) m.at(turn(tau*i/32),() => {
      m.box(0x475675,r-1,0,-41,3,4,50);
      m.tube(steel,[r,0,-41],[r+2,0,-41],4,4,6);
    });
  }

  function cube(m) {
    m.box(0xce8f55,0,0,60,118,118,118,4);
    for (let i=0;i<4;i++) m.at(turn(i*PI/2),() => {
      m.box(0x905433,55,0,119,10,120,4);
      m.box(0x93542d,58,0,60,5,111,12);
      m.box(0x93542d,58,53,60,5,12,120);
    });
    for (const j of both) m.at(turn(j*PI/4),() => m.box(0x93542d,0,0,119,142,9,4));
  }

  // Длина пути каждого колеса до кадра. При перемотке не накапливаем поворот заново.
  const paths = new WeakMap();
  function distance(tape,key,t,g) {
    if (!paths.has(tape)) paths.set(tape,{});
    const cache = paths.get(tape), id = key+g;
    if (!cache[id]) {
      const d = new Float32Array(tape.frames*2);
      let p = tape.at(key,0);
      for (let i=1;i<tape.frames;i++) {
        const q = tape.at(key,i), a = (q.a+p.a)/2;
        if (!tape.cuts.includes(i)) {
          const s = 1000*((q.x-p.x)*cos(a)+(q.y-p.y)*sin(a)), delta = (q.a-p.a)*(72-widths[g]/2);
          d[2*i] = d[2*i-2]+s-delta; d[2*i+1] = d[2*i-1]+s+delta;
        }
        p = q;
      }
      cache[id] = d;
    }
    const f = clamp(t/tape.dt,0,tape.frames-1), i = Math.floor(f), d = cache[id];
    const k = tape.cuts.includes(i+1) ? 0 : f-i;
    return [0,1].map(j => k ? d[2*i+j]*(1-k)+d[2*i+j+2]*k : d[2*i+j]);
  }

  function pose(b,tape,t,r) {
    const x = b.x*1000, y = b.y*1000, d = hypot(x,y);
    if (!tape || d <= r) return turn(b.a,[x,y,0]);
    const k = clamp(Math.max((t-(tape.time ?? t))/.36,(d-r)/120),0,1);
    const angle = Math.atan2(y,x), lean = k*k*(3-2*k);
    const p = circle(angle,Math.max(d,r+87*lean),-28*lean-6*sin(PI*k));
    return join(turn(angle,p),join(pitch(lean*PI/2),turn(b.a-angle)));
  }

  function trail(mesh,tape,key,f,c) {
    const from = Math.max(0,f-45,...tape.cuts.filter(i => i<=f));
    for (let i=from+1;i<=f;i+=2) {
      const a = tape.at(key,i-1), b = tape.at(key,Math.min(f,i+1));
      if (a.x !== b.x || a.y !== b.y)
        mesh.stripe(c,[a.x*1000,a.y*1000,1],[b.x*1000,b.y*1000,1],8,.5*(i-from)/(f-from+1));
    }
  }

  function beams(mesh,b,c,h,g) {
    const m = turn(b.a,[b.x*1000,b.y*1000,g===2 ? 66 : g===0 ? 40 : 50]);
    for (const j of [-1,0,1]) {
      const d = j === 0 ? b.front : j>0 ? b.left : b.right;
      const p = point(m,[h,h*j,0]), ray = len => add(p,circle(b.a+j*.8,len));
      if (d<100) {
        if (d>0) mesh.stripe(0xffda49,p,ray(10*d),7);
        mesh.spot(0xffda49,ray(10*d),10,1);
      } else for (let i=0;i<600;i+=26) mesh.stripe(c,ray(i),ray(i+12),4,.72);
    }
  }

  function lights(mesh,b,m,g) {
    for (const j of [-1,0,1]) {
      if (b.bits & (j === 0 ? 4 : j>0 ? 1 : 2)) {
        const p = point(m,add(diode(g,j),[0,0,2]));
        mesh.spot(0x96fff1,p,17,.8,0); mesh.spot(0xffffff,p,7,1);
      }
      if (!j) continue;
      const v = j>0 ? b.l : b.r, y = j*(63-widths[g]), z = roofs[g]+6;
      if (v) mesh.stripe(v>0 ? 0x8df0a8 : 0xffb35c,point(m,[-13,y,z]),point(m,[-13+v*.39,y,z]),8,1,m[2]);
    }
  }

  function render(r,tape,t,cam) {
    const { studio,meta,scene } = r, radius = meta.ring*1000;
    const floor = new Mesh(), fx = new Mesh(), hud = new Mesh(), labels = [], bodies = [];
    studio.part("ring",frame(),m => platform(m,radius,meta.white*1000));
    r.marks.forEach(([x,y],i) => {
      const p = [1000*x,1000*y,2], size = meta.mark*1000;
      floor.spot(gold,p,size,.17);
      for (let a=0;a<tau;a+=tau/17) floor.stripe(gold,add(p,circle(a,size)),add(p,circle(a+.22,size)),5);
      if (r.marks.length>1) labels.push([String(i+1),p,64,gold]);
    });
    const f = tape ? clamp(Math.floor(t/tape.dt),0,tape.frames-1) : 0;
    r.hits = [];
    for (let side=0;side<2;side++) {
      const key = side ? "b" : "a", i = side*3;
      const b = tape ? tape.between(key,t) : scene?.length>i ? { x:scene[i],y:scene[i+1],a:scene[i+2] } : null;
      if (!b) continue;
      const block = side && (tape?.foe ?? r.foe) === "cube", g = tape?.gears?.[side] ?? r.gears[side];
      const m = pose(b,tape,t,radius), p = m[3];
      r.hits.push(add(p,[0,0,40]));
      if (tape && !block) {
        trail(floor,tape,key,f,teams[side]);
        if (r.rays[side] && p[2]===0) beams(fx,b,teams[side],meta.half*1000,g);
        lights(fx,b,m,g);
      }
      floor.spot(0x02040a,[p[0]-6,p[1]+6,p[2]<0 ? -103 : 2],124,.9,0);
      bodies.push({ m,g,side,key,block });
      if (block) continue;
      const name = r.names[side] || (side ? "Синий" : "Красный");
      const top = r.skins[side]==null ? [74,69,112][g] : roofs[g]+70;
      const offset = top*cam.up[2]+94*cam.eye[2];
      labels.push([(b.bits & 16 ? "! " : "")+name,p,offset,0xffffff,side]);
    }
    studio.effects(floor);
    for (const {m,g,side,key,block} of bodies) {
      if (block) studio.part("cube",m,cube);
      else robot(studio,m,g,r.skins[side],side,tape ? distance(tape,key,t,g) : undefined);
    }
    studio.effects(fx);
    if (tape && bodies.length===2) for (let i=f;i>Math.max(0,f-7);i--) {
      if (!(tape.at("a",i).bits&8) || tape.at("a",i-1).bits&8) continue;
      const p = mul(add(...r.hits),.5), age = f-i;
      for (let j=0;j<6;j++) {
        const a = j*PI/3+.3, v = add(mul(cam.right,cos(a)),mul(cam.up,sin(a)));
        hud.stripe(snow,add(p,mul(v,26+8*age)),add(p,mul(v,56+8*age)),7,1-age/7,cam.eye);
      }
      break;
    }
    studio.labels(hud,cam,labels); studio.effects(hud,true);
  }

  // Слабый компьютер: по промежуткам между кадрами снижаем чёткость, а если не помогло, уходим в вид сверху.
  const LEVELS = [1,.7,.5];
  const pace = { level:0, ring:[], face:[], calm:false, spent:false };
  function measure(ms,who) {
    if (ms > 1500) { pace[who] = []; return false; } // вкладка была скрыта
    const gaps = pace[who]; gaps.push(ms);
    if (gaps.length < 24) return false;
    const middle = gaps.sort((a,b) => a-b)[12]; pace[who] = [];
    if (middle < 42) return false;
    if (!pace.calm) { pace.calm = true; return true; } // сначала замирают портреты
    if (who==="face") return false;
    if (pace.level < LEVELS.length-1) pace.level++; else pace.spent = true;
    return true;
  }

  function pixels(c,cap = Infinity) {
    const k = LEVELS[pace.level]*Math.min(2,window.devicePixelRatio || 1,cap/Math.max(c.clientWidth,c.clientHeight));
    return [Math.max(1,Math.round(c.clientWidth*k)),Math.max(1,Math.round(c.clientHeight*k))];
  }

  function gestures(canvas,move,zoom,hit,reset) {
    let last, span, inside, drag;
    const options = { passive:false }, listeners = [];
    function on(type,fn) {
      canvas.addEventListener(type,fn,options);
      listeners.push(() => canvas.removeEventListener(type,fn,options));
    }
    const gap = e => hypot(e.touches[0].clientX-e.touches[1].clientX,e.touches[0].clientY-e.touches[1].clientY);
    on("pointerdown",e => {
      if (e.pointerType === "touch" || e.button) return;
      canvas.setPointerCapture(e.pointerId); last = e;
    });
    on("pointermove",e => {
      if (!last || e.pointerId!==last.pointerId) return;
      move(e.clientX-last.clientX,e.clientY-last.clientY); last = e;
    });
    on("lostpointercapture",() => { last = null; });
    on("touchstart",e => {
      last = e.touches[0]; inside = hit(last); drag = false;
      span = e.touches.length>1 ? gap(e) : 0;
    });
    on("touchmove",e => {
      if (!last || !e.cancelable) return;
      if (e.touches.length>1 && zoom) {
        e.preventDefault();
        const d = gap(e);
        if (span && d) zoom(d/span);
        span = d; return;
      }
      const p = e.touches[0], dx = p.clientX-last.clientX, dy = p.clientY-last.clientY;
      if (!drag && !inside && Math.abs(dy)>Math.abs(dx)) { last = null; return; }
      e.preventDefault(); drag = true; move(dx,dy); last = p;
    });
    on("touchend",e => { last = e.touches[0]; span = 0; });
    on("touchcancel",() => { last = null; });
    if (zoom) on("wheel",e => {
      e.preventDefault(); zoom(Math.exp(-clamp(e.deltaY*(e.deltaMode ? .035 : .0015),-.4,.4)));
    });
    on("dblclick",reset);
    return () => listeners.forEach(fn => fn());
  }

  let shared;
  const portraits = new Set();
  function showroom() {
    if (shared !== undefined) return shared;
    const canvas = h("canvas");
    try {
      shared = new Studio(canvas);
      canvas.addEventListener("webglcontextlost",() => {
        shared = null;
        for (const p of portraits) p.paint();
      });
    } catch { shared = null; }
    return shared;
  }

  const fields = ["marks","names","rays","scene","foe","gears","skins"];
  class Ring3D {
    static ok() { return !!showroom() && !shared.g.isContextLost(); }
    constructor(canvas,meta,onlost) {
      this.onlost = onlost;
      this.canvas = canvas; this.meta = meta;
      this.marks = []; this.names = ["",""]; this.rays = [true,false];
      this.gears = [1,1]; this.skins = [null,null];
      this.redraw = () => this.draw(this.tape,this.time);
      try { this.studio = new Studio(canvas); } catch { if (!onlost) this.fallback(); return; }
      canvas.addEventListener("webglcontextlost",() => { if (!this.dead) this.fallback(); });
      const reset = () => { this.yaw = .25; this.tilt = .72; this.zoom = 1; };
      reset();
      const update = () => {
        if (!this.pending) this.pending = requestAnimationFrame(() => { this.pending = 0; this.redraw(); });
      };
      this.detach = gestures(canvas,(dx,dy) => {
        this.yaw -= dx*5/canvas.clientWidth;
        this.tilt = clamp(this.tilt+dy*3/canvas.clientHeight,.22,1.55); update();
      },k => { this.zoom = clamp(this.zoom*k,.65,3.8); update(); },p => this.hit(p),() => { reset(); update(); });
      this.resize = new ResizeObserver(update); this.resize.observe(canvas);
      this.visible = new IntersectionObserver(([e]) => {
        this.off = !e.isIntersecting;
        if (!this.off) update();
      });
      this.visible.observe(canvas);
    }
    hit(p) {
      const cam = this.cam, rect = this.canvas.getBoundingClientRect();
      if (!cam) return false;
      const x = ((p.clientX-rect.left)/rect.width*2-1)*cam.w, y = (1-2*(p.clientY-rect.top)/rect.height)*cam.h;
      if (hypot(x,y/sin(this.tilt)) <= this.meta.ring*1000) return true;
      const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
      return this.hits.some(v => hypot(x-dot(v,cam.right),y-dot(v,cam.up))<110);
    }
    // Браузер держит около 16 сцен и гасит самые старые, поэтому ненужную освобождаем сразу.
    dispose() {
      this.dead = true; cancelAnimationFrame(this.pending);
      this.detach?.(); this.visible?.disconnect(); this.resize?.disconnect();
      this.studio?.g.getExtension("WEBGL_lose_context")?.loseContext(); this.studio = null;
      this.canvas.remove();
    }
    fallback() {
      this.detach?.(); this.visible?.disconnect(); this.resize?.disconnect();
      this.studio = null;
      if (this.onlost) { this.onlost(); return; }
      if (this.flat) return;
      let c = this.canvas;
      if (!c.getContext("2d")) {
        const copy = c.cloneNode(false);
        c.after(copy); c.style.display = "none"; c.removeAttribute("id");
        c = copy;
      }
      this.flat = new Ring(c,this.meta);
      this.flat.redraw = () => this.redraw();
      this.redraw();
    }
    draw(tape,t = 0) {
      this.tape = tape; this.time = t;
      if (this.flat) {
        for (const k of fields) this.flat[k] = this[k];
        this.flat.draw(tape,t); return;
      }
      const c = this.canvas;
      if (!this.studio || this.off || document.hidden || !ringVisible(c)) return;
      if (this.studio.g.isContextLost()) { this.fallback(); return; }
      const [w,h] = pixels(c);
      // помост целиком в кадре и на квадратном, и на широком холсте
      const R = this.meta.ring*1000, fit = Math.max(R*1.05/Math.max(1,w/h),(R*sin(this.tilt)+90)/Math.max(1,h/w));
      this.cam = camera(this.yaw,this.tilt,fit/this.zoom,w/h);
      this.studio.begin(w,h,this.cam,true);
      render(this,tape,t,this.cam);
    }
  }

  class View {
    constructor(canvas,meta,{ toggle = true } = {}) {
      this.canvas = canvas; this.meta = meta;
      this.flat = new Ring(canvas,meta);
      for (const k of fields) Object.defineProperty(this,k,{
        get: () => this.flat[k], set: v => { this.flat[k] = v; }
      });
      this.redraw = () => this.draw(this.tape,this.time);
      this.flat.redraw = () => this.redraw();
      if (!Ring3D.ok()) return;
      if (toggle) {
        if (!$("#ring-switch-css")) document.head.append(h("style",{ id:"ring-switch-css" },`
          .ring-switch { position:absolute; z-index:2; border:1px solid #71819f; border-radius:9px;
            padding:6px 12px; color:white; background:#1d2742ed; font:600 14px system-ui; cursor:pointer }
          .ring-switch:hover { background:#394b70 }
        `));
        const parent = canvas.parentElement;
        if (getComputedStyle(parent).position==="static") parent.style.position = "relative";
        this.button = h("button",{ type:"button",class:"ring-switch",onclick:() => {
          this.insist = true; this.select(!this.active); store.set("view",this.active ? "3d" : "2d");
        }});
        canvas.after(this.button);
        this.resize = new ResizeObserver(() => this.place()); this.resize.observe(parent); this.resize.observe(canvas);
      }
      this.select(store.get("view","3d")==="3d");
    }
    dispose() {
      this.dead = true; this.resize?.disconnect(); this.button?.remove(); this.button = null;
      this.space?.dispose(); this.space = null; this.active = false; this.canvas.hidden = false;
    }
    place() {
      if (!this.button) return;
      const c = this.active ? this.space.canvas : this.canvas;
      this.button.style.top = (c.offsetTop+8)+"px";
      this.button.style.left = (c.offsetLeft+c.offsetWidth-this.button.offsetWidth-8)+"px";
    }
    select(on) {
      if (on && !this.space) {
        const c = this.canvas.cloneNode(false);
        c.removeAttribute("id"); c.classList.add("space"); this.canvas.after(c);
        this.space = new Ring3D(c,this.meta,() => {
          this.button?.remove(); this.resize?.disconnect();
          this.button = null; this.select(false);
        });
        this.space.redraw = () => this.redraw();
        if (!this.space.studio) { this.space.onlost(); return; }
        this.resize?.observe(c);
      }
      this.active = on;
      this.canvas.hidden = on;
      if (this.space) this.space.canvas.hidden = !on;
      if (this.button) this.button.textContent = on ? "Сверху" : "3D";
      this.place(); this.redraw();
    }
    // Проигрыватель сообщает, сколько прошло между кадрами. Выбор ученика не отменяем.
    pace(ms) {
      if (!this.active || !measure(ms,"ring") || !pace.spent || this.insist) return;
      this.select(false);
      if (this.button) this.button.title = "Компьютер не успевал рисовать 3D, поэтому показан вид сверху";
    }
    draw(tape,t = 0) {
      if (this.dead) return;
      this.tape = tape; this.time = t;
      if (!this.active) return this.flat.draw(tape,t);
      for (const k of fields) this.space[k] = this[k];
      this.space.draw(tape,t);
    }
  }

  function stand(m) {
    m.disk(ink,0,0,-12,102,12,108,72);
    m.disk(0x8192af,0,0,-6,108,3,109,72);
    m.disk(0x303f5b,0,0,-2.5,109,5,106,72);
    for (let i=0;i<48;i++) m.at(turn(tau*i/48),() => m.box(0x899cb8,101,0,.2,i%6 ? 4 : 9,1,.4));
    m.spot(0x030711,[0,0,1],105,.94,0);
  }

  class Portrait {
    constructor(canvas,options = {}) {
      this.canvas = canvas; this.angle = 1.02;
      this.gear = 1; this.skin = null; this.side = 0;
      this.motion = matchMedia("(prefers-reduced-motion: reduce)");
      this.change = () => { this.last = 0; this.paint(); };
      this.hover = e => {
        if (e.pointerType!=="mouse") return;
        this.over = e.type==="pointerenter";
        this.since = performance.now(); this.change();
      };
      canvas.addEventListener("pointerenter",this.hover);
      canvas.addEventListener("pointerleave",this.hover);
      this.motion.addEventListener("change",this.change);
      this.detach = gestures(canvas,dx => {
        this.angle -= dx*5/canvas.clientWidth;
        this.since = performance.now(); this.hold = this.since+1800; this.paint();
      },null,() => false,() => { this.angle = 1.02; this.paint(); });
      this.resize = new ResizeObserver(this.change); this.resize.observe(canvas);
      this.observer = new IntersectionObserver(([e]) => {
        this.observed = true;
        if (e.isIntersecting && !this.stopped) portraits.add(this);
        else portraits.delete(this);
        this.change();
      });
      this.observer.observe(canvas);
      this.set(options);
    }
    set(options) {
      this.since = performance.now(); // крутится несколько секунд, потом замирает: незачем греть компьютер
      for (const k of ["gear","skin","side","angle","still"]) if (k in options) this[k] = options[k];
      if (!this.stopped && !this.observed && this.still && ringVisible(this.canvas)) portraits.add(this);
      this.change();
    }
    paint() {
      const c = this.canvas;
      if (this.raf) cancelAnimationFrame(this.raf);
      this.raf = 0;
      if (!portraits.has(this) || document.hidden || !ringVisible(c)) return;
      const [w,h] = pixels(c,1200), ctx = c.getContext("2d");
      if (c.width!==w) c.width = w;
      if (c.height!==h) c.height = h;
      ctx.clearRect(0,0,w,h);
      if (!Ring3D.ok()) {
        const ring = this.flat ??= Object.create(Ring.prototype);
        ring.meta = { half:.075,ring:.5 };
        ring.gears = [this.gear,this.gear]; ring.skins = [this.skin,this.skin];
        const k = Math.min(w,h)/.234;
        ctx.save(); ctx.setTransform(k,0,0,-k,w/2,h/2);
        ring.robot(ctx,{ x:0,y:0,a:-this.angle },this.side ? WEST : EAST);
        ctx.restore(); return;
      }
      const now = performance.now();
      if ((!this.still || this.over) && !this.motion.matches && (!pace.calm || this.over) && (this.over || now-this.since<9000)) {
        if (this.last && !(now<this.hold)) this.angle += Math.min(100,now-this.last)*.00038;
        this.last = now;
        let was = 0;
        const step = t => {
          if (was) measure(t-was,"face"); was = t;
          if (t-now>=32 && !(t<this.hold)) this.paint();
          else this.raf = requestAnimationFrame(step);
        };
        this.raf = requestAnimationFrame(step);
      }
      shared.begin(w,h,camera(this.angle,.48,116,w/h,this.skin==null ? 37 : 50),false);
      shared.part("stand",frame(),stand);
      robot(shared,frame(),this.gear,this.skin,this.side);
      ctx.drawImage(shared.canvas,0,0);
    }
    stop() {
      this.stopped = true;
      if (this.raf) cancelAnimationFrame(this.raf);
      this.raf = 0; portraits.delete(this);
      this.canvas.removeEventListener("pointerenter",this.hover);
      this.canvas.removeEventListener("pointerleave",this.hover);
      this.observer.disconnect(); this.resize.disconnect(); this.detach();
      this.motion.removeEventListener("change",this.change);
    }
  }

  document.addEventListener("visibilitychange",() => { for (const p of portraits) p.change(); });
  return { Ring3D,View,Portrait };
})();
