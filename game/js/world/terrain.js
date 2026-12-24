// Continuous level-of-detail terrain: one instanced 32x32 patch, heights fetched in the vertex shader.
import * as THREE from '../../lib/three.module.js';
import { U, mat, OUTER } from './common.js';
const LEAF = 256, LV = 9, K = 4, MAX = 900;

export class Terrain {
  constructor(loc) {
    const g = new THREE.InstancedBufferGeometry(), n = 32, p = [], ix = [];
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) p.push(i, 0, j);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1; if ((i + j) & 1) ix.push(a, c, b, b, c, d); else ix.push(a, c, d, a, d, b); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix);
    this.data = new Float32Array(MAX * 3); this.attr = new THREE.InstancedBufferAttribute(this.data, 3); this.attr.setUsage(THREE.DynamicDrawUsage); g.setAttribute('node', this.attr);
    const make = defines => mat({ defines, vertexShader: `in vec3 node; out vec3 vR; out vec3 vW;
void main(){ float cell=node.z/32.; vec2 g=position.xz; vec2 w=node.xy+g*cell;
 float r=${(K * LEAF).toFixed(1)}*node.z/${LEAF}.; float d=length(vec3(w-uCam.xz,uLodY))*uLodS; float m=smoothstep(.72,.98,d/r);
 vec2 g2=g-fract(g*.5)*2.*m; g2-=fract(g2*.25)*4.*smoothstep(.72,.98,d/(2.*r)); w=node.xy+g2*cell; float h=heightAt(w);
 vec3 rel=vec3(node.x-uCam.x+g2.x*cell,h-uCam.y,node.y-uCam.z+g2.y*cell); vW=vec3(w.x,h,w.y); vR=bend(rel); gl_Position=projectionMatrix*viewMatrix*vec4(vR,1.); }`,
      fragmentShader: TFRAG }); this.material = make({}); this.mirror = make({ MIRROR: 1 }); // the mirror version clips at the water and skips fine detail
    this.mesh = new THREE.Mesh(g, this.material); this.mesh.frustumCulled = false; this.mesh.renderOrder = 15; /* after buildings and trees, so ground hidden behind them costs nothing */ this.geo = g; this.fr = new THREE.Frustum(); this.box = new THREE.Box3(); this.m = new THREE.Matrix4();
    this.loc = loc; this.cache = new Map();
  }
  range(x, z, s) { // conservative height range of a node, cached
    const k = s * 1e6 + (x + OUTER) / LEAF * 1000 + (z + OUTER) / LEAF; let v = this.cache.get(k); if (v) return v; let a = 1e9, b = -1e9; const n = Math.min(24, Math.max(6, s / 200 | 0));
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const h = this.loc.ground(x + i * s / n, z + j * s / n); if (h < a) a = h; if (h > b) b = h; } const pad = 12 + s * .05; v = [a - pad, b + pad]; this.cache.set(k, v); return v;
  }
  update(camera, camPos, minSize = 0, refl = false) {
    this.m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); this.fr.setFromProjectionMatrix(this.m, camera.coordinateSystem, camera.reversedDepth); let n = 0; const d = this.data, ly = refl ? U.uLodY.value : (U.uLodY.value = Math.max(0, camPos.y - 500)), cx = camPos.x, cz = camPos.z;
    const near = (x, z, s) => { const ax = Math.max(x - cx, 0, cx - x - s), az = Math.max(z - cz, 0, cz - z - s); return Math.sqrt(ax * ax + az * az + ly * ly) * ls; };
    const ls = U.uLodS.value = refl ? 2 : 1; this.mesh.material = refl ? this.mirror : this.material;
    const visit = (x, z, s, l) => {
      const r = this.range(x, z, s), dd = near(x, z, s), drop = (dd / ls + s * 1.5) ** 2 / 14650000; this.box.min.set(x - cx, r[0] - camPos.y - drop, z - cz); this.box.max.set(x - cx + s, r[1] - camPos.y, z - cz + s); if (!this.fr.intersectsBox(this.box)) return;
      if (l > 0 && dd < K * LEAF * 2 ** (l - 1)) { const h = s / 2, first = (cx > x + h ? 1 : 0) + (cz > z + h ? 2 : 0); for (let i = 0; i < 4; i++) { const q = i ^ first, X = x + (q & 1) * h, Z = z + (q >> 1) * h; if (near(X, Z, h) < K * h) visit(X, Z, h, l - 1); else put(X, Z, s, l, h, r); } } else put(x, z, s, l, s, r);
    };
    // a quadrant of a coarser node is drawn with the coarser grid: emitted as a half-size patch tagged with the parent's cell
    const put = (x, z, s, l, h, r) => { if (h !== s) { this.box.min.set(x - cx, r[0] - camPos.y - 700, z - cz); this.box.max.set(x - cx + h, r[1] - camPos.y, z - cz + h); if (!this.fr.intersectsBox(this.box)) return; } if (n < MAX) { d[n * 3] = x; d[n * 3 + 1] = z; d[n * 3 + 2] = h; n++; } };
    const R = LEAF * 2 ** (LV - 1); for (let j = -1.5; j < 1.5; j++) for (let i = -1.5; i < 1.5; i++) visit(i * R, j * R, R, LV - 1);
    this.geo.instanceCount = n; this.attr.needsUpdate = true; this.attr.clearUpdateRanges(); this.attr.addUpdateRange(0, n * 3); this.count = n;
  }
}

const TFRAG = /* glsl */`
// The two ground maps (streets.js): metres to the nearest street edge, how much is paved, metres to a main road's centre
// line, metres to the edge of gravel or rails. Distances are negative inside. The last value fades it all out with range.
void streets(vec2 w,vec2 dx,vec2 dy,out vec4 s,out float on){
 vec2 a=(w-uStC.xy)/4096., b=(w-uStC.zw)/16384.; float m=smoothstep(.43,.465,max(abs(a.x),abs(a.y))); on=1.-smoothstep(.38,.465,max(abs(b.x),abs(b.y)));
 vec4 p=vec4(0.), q=vec4(0.); if(m<1.)p=textureGrad(uSt0,a+.5,dx/4096.,dy/4096.); if(m>0.&&on>0.)q=textureGrad(uSt1,b+.5,dx/16384.,dy/16384.); // usually just one of the two
 s=vec4(mix((.5-p.r)*32.,(.5-q.r)*48.,m),mix(p.g,q.g,m),(1.-mix(p.b,q.b,m))*8.,mix((.5-p.a)*32.,(.5-q.a)*48.,m)); }
in vec3 vR; in vec3 vW;
void main(){
#ifdef MIRROR
 if(vW.y<uClipY)discard;
#else
 if(vW.y<-6.&&dot(vR,vR)<1.6e7){o_=vec4(0.,0.,0.,1.);return;} // deep sea bed nearby: the water above it is opaque
#endif
 vec2 w=vW.xz; float k=innerW(w), D=length(vR); vec2 uv=w/INNER+.5, uf=w/OUTER+.5;
 vec3 a=vec3(0.); vec4 cv=vec4(0.); vec3 nn=vec3(0.); float ao=1., sh=1.;
 vec2 wdx=dFdx(w), wdy=dFdy(w); vec3 nf=vec3(0.), af=vec3(0.); if(k<1.){ nf=textureGrad(uNF,uf,wdx/OUTER,wdy/OUTER).xyz; af=textureGrad(uColorF,uf,wdx/OUTER,wdy/OUTER).rgb; } // the far maps matter only beyond the detailed area
 vec3 ni=texture(uN,uv).xyz; vec3 ai=texture(uColor,uv).rgb; cv=texture(uCover,uv)*k; if(k<.01)cv=vec4(.6,0.,0.,0.);
 nn=mix(nf,ni,k); ao=nn.z; nn.xy=nn.xy*2.-1.; vec3 N=vec3(nn.x,sqrt(max(0.,1.-dot(nn.xy,nn.xy))),nn.y); a=mix(af,ai,k); sh=mix(1.,texture(uShadow,uv).r,k);
 a/=2.2; float mn=min(a.r,min(a.g,a.b)); a*=1.+.95*smoothstep(.33,.45,mn);                       // recover clipped snow
 float slope=1.-N.y, tree=cv.r, snow=smoothstep(.25,.4,mn);
#ifdef MIRROR
 float near=0.,
#else
 float near=1.-smoothstep(600.,5000.,D),
#endif
 vn=1.-smoothstep(60.,420.,D);
 vec4 n1=texture(uNoise,w/210.), n2=texture(uNoise,w/37.); vec4 n3=texture(uNoise,w/6.3);
 if(near>0.){
  float g=(n1.r-.5)*.6+(n2.g-.5)*.8*near; float rock=smoothstep(.32,.6,slope)*(1.-snow);
  vec4 rx=mix(texture(uNoise,vec2(w.x,vW.y*1.3)/61.),texture(uNoise,vec2(w.y,vW.y*1.3)/61.),smoothstep(.35,.65,abs(N.x)/(abs(N.x)+abs(N.z)+1e-3)));
  a*=1.+g*.75*near*(1.-snow*.8); a=mix(a,mix(a,vec3(.16,.155,.145)*(.45+rx.b*.9),.6),rock*near);
  a*=1.+vn*((n3.g-.5)*.9+(n3.a-.5)*.35);
  float e=(.6+tree*3.)*near; N=normalize(N+vec3(n2.g-.5+(n3.r-.5)*vn,0.,n2.r-.5+(n3.g-.5)*vn)*(.22+.5*rock)*e*(1.-snow*.8));
 }
#ifndef MIRROR
 vec4 st=vec4(0.); float on=0.; if(vW.y>.05&&vW.y<1400.&&snow<1.){ streets(w,wdx,wdy,st,on); on*=k*(1.-snow); } vec2 wx=abs(wdx)+abs(wdy); float px=clamp(max(wx.x,wx.y),.25,40.), thin=mix(1.,.45,smoothstep(3.,16.,px)); float road=0.;
 if(on>0.){
  float town=cv.g*on, yard=st.y*on; float lawn=smoothstep(.34,.64,n2.g*.55+n3.r*.45);
  a=mix(a,mix(vec3(.060,.074,.036),vec3(.135,.132,.115),lawn)*(.7+.6*n1.r),town*.62*(1.-yard));            // gardens and hard standing
  vec2 slab=abs(fract(w/9.)-.5); float seam=smoothstep(.49-px/9.,.5,max(slab.x,slab.y))*(1.-smoothstep(.6,2.,px));
  a=mix(a,mix(vec3(.10,.104,.11),vec3(.185,.19,.19),smoothstep(.35,.65,n1.r))*(.55+.5*n1.g+.4*n2.r)*(1.-.25*seam),yard*.88);                               // paved yards, car parks
  float grit=smoothstep(px*.6,-px*.6,st.w)*on*thin; a=mix(a,vec3(.185,.165,.135)*(.6+.8*n3.r),grit*.85);
  float walk=smoothstep(px*.6,-px*.6,abs(st.x-1.3)-1.1)*town*(1.-smoothstep(1.5,5.,px)); a=mix(a,vec3(.27,.265,.25)*(.8+.4*n3.g),walk*.75);
  road=smoothstep(px*.6,-px*.6,st.x)*on*thin; a=mix(a,vec3(.060,.061,.065)*(.75+.35*n2.r+.3*n3.a),road*.94);
  float fine=1.-smoothstep(.35,1.4,px); if(fine>0.){ a=mix(a,vec3(.50,.36,.07),smoothstep(px*.5+.05,.0,abs(st.z-.1)-.12)*road*fine*.8); a=mix(a,vec3(.5),smoothstep(px*.6+.08,0.,abs(st.x+.5)-.06)*step(st.z,7.9)*road*fine*.35); }
  road=max(road,max(yard*.9,grit)); tree*=1.-road; N=normalize(mix(N,vec3(nn.x,sqrt(max(0.,1.-dot(nn.xy,nn.xy))),nn.y),road*.9));
 }
#endif
 // canopy: trees self-shadow, and the forest floor under drawn trees is dark
 float td=smoothstep(uTreeR.y*.75,uTreeR.y,length(vec3(vR.xz,uLodY))); float canopy=tree*(1.-snow);
 a*=mix(1.,.62+.38*td,canopy*step(.01,vW.y)); { vec4 c1=texture(uNoise,w/95.); N=normalize(N+vec3(c1.r-.5,0.,c1.g-.5)*canopy*.9*smoothstep(800.,3500.,D)*(1.-smoothstep(9000.,22000.,D))); }
 // shoreline: wet rock and shingle, then sea bed
 float s=smoothstep(2.2,.5,vW.y)*step(vW.y,3.)*k; a=mix(a,vec3(.12,.11,.095)*(.5+n2.b),s*.65); a*=mix(1.,.5,smoothstep(.75,.25,vW.y)*k);
 if(vW.y<0.)a=mix(vec3(.10,.11,.085),vec3(.02,.05,.05),sat(-vW.y/6.))*(.6+n2.b*.6);
 float vis=sh*cloudShadow(vW)*planeShadow(vR);
 vec3 c=a*light(N,vis,ao);
 if(uNight>.05){ vec2 q=floor(w/14.); float h=hash(q); vec2 f=fract(w/14.)-.5; float l=step(.86,h)*cv.g*cv.g; float fw=smoothstep(200.,6000.,D); c+=vec3(1.,.68,.36)*l*mix(smoothstep(.12,.0,length(f))*2.5,.09,fw)*uNight*.55; }
 o_=vec4(aerial(c,vR),1.);
}`;
