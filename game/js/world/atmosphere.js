// Ray-marched Rayleigh/Mie/ozone sky, rendered into a small lookup texture whenever the sun moves.
import * as THREE from '../../lib/three.module.js';
import { U, pass, fsMat, rt, mat } from './common.js';

const LUT = /* glsl */`
uniform float uMie; uniform vec3 uS;
const float Rg=6360e3,Rt=6420e3; const vec3 bR=vec3(5.8e-6,13.5e-6,33.1e-6); const vec3 bO=vec3(.65e-6,1.88e-6,.085e-6);
float hit(vec3 o,vec3 d,float R){float b=dot(o,d),c=dot(o,o)-R*R,q=b*b-c;return q<0.?-1.:-b+sqrt(q);}
vec3 dens(float h){return vec3(exp(-h/8000.),exp(-h/1200.),max(0.,1.-abs(h-25000.)/15000.));}
vec3 ext(vec3 d){return bR*d.x+vec3(uMie*1.11)*d.y+bO*d.z;}
vec3 trans(vec3 p,vec3 l){float b=dot(p,l),c=dot(p,p)-Rg*Rg;float gr=b*b-c; float vis=1.; if(b<0.&&gr>0.)vis=exp(-sqrt(gr)/30000.);
 float t=hit(p,l,Rt);vec3 o=vec3(0.);for(int i=0;i<10;i++){float s=(float(i)+.5)/10.;s*=s;float w=2.*(float(i)+.5)/100.*t;o+=dens(max(0.,length(p+l*t*s)-Rg))*w;}
 return exp(-(bR*o.x+vec3(uMie*1.11)*o.y+bO*o.z))*vis;}
void main(){
 float v=(vUv.y-.5)*2.; float e=sign(v)*v*v*PI*.5, az=(vUv.x-.5)*2.*PI; vec3 d=vec3(cos(e)*cos(az),sin(e),cos(e)*sin(az));
 vec3 o=vec3(0.,Rg+300.,0.); bool dn=d.y<0.; vec3 dd=d; if(dn)dd=normalize(vec3(d.x,.0005,d.z));
 float T=hit(o,dd,Rt), mu=dot(dd,uS); vec3 L=vec3(0.),od=vec3(0.); float g=.78;
 float pR=3./(16.*PI)*(1.+mu*mu), pM=3./(8.*PI)*((1.-g*g)*(1.+mu*mu))/((2.+g*g)*pow(1.+g*g-2.*g*mu,1.5));
 float up=max(uS.y,0.);
 for(int i=0;i<40;i++){float a=float(i)/40.,b=float(i+1)/40.;a*=a;b*=b;float ds=(b-a)*T;vec3 p=o+dd*T*(a+b)*.5;vec3 D=dens(max(0.,length(p)-Rg));vec3 E=ext(D);
  vec3 tr=exp(-(od+E*ds*.5)); vec3 ts=trans(p,uS); od+=E*ds;
  vec3 ms=mix(ts,vec3(1.),.0)*(.30+.2*up)/(4.*PI)*2.2;            // isotropic multiple scattering
  L+=tr*ds*(bR*D.x*(ts*pR+ms)+vec3(uMie)*D.y*(ts*pM+ms));}
 L*=20.; L+=vec3(.0010,.0016,.0032)*1.2;                                 // night glow
 if(dn)L*=mix(1.,.55,sat(-e*3.)); o_=vec4(min(L,vec3(400.)),1.);}`;

export class Atmosphere {
  constructor(r) {
    this.r = r; this.lut = rt(256, 128, { wrapS: THREE.RepeatWrapping }); U.uSky.value = this.lut.texture;
    this.m = fsMat(LUT, { uMie: { value: 4e-6 }, uS: { value: new THREE.Vector3() } });
    this.dome = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)),
      mat({ depthWrite: false, uniforms: { uInv: { value: new THREE.Matrix4() }, uVeil: { value: null }, uVeilPx: { value: new THREE.Vector2() } }, vertexShader: 'uniform mat4 uInv;out vec3 d;void main(){d=(uInv*vec4(position.xy,uRev>.5?1e-4:.99,1.)).xyz;gl_Position=vec4(position.xy,uRev>.5?0.:1.,1.);}',
        fragmentShader: `in vec3 d; uniform sampler2D uVeil; uniform vec2 uVeilPx; void main(){vec3 v=normalize(d);vec3 c=sky(v);
 float mu=dot(v,uSun); float disk=uVeilPx.x<0.?0.:smoothstep(.999962,.999975,mu); if(disk>0.&&uVeilPx.x>0.){float k=textureLod(uVeil,gl_FragCoord.xy*uVeilPx,0.).a;disk*=k*k;} c+=uSunCol*disk*900.*step(-.01,v.y);
 if(uNight>.01&&v.y>0.){vec3 q=floor(v*260.);vec3 f=fract(v*260.)-.5;float h=hash(q.xy+q.z*37.);if(h>.9965)c+=vec3(.05,.052,.06)*uNight*smoothstep(.35,.05,length(f))*(h-.9965)*400.*smoothstep(0.,.25,v.y);}
 o_=vec4(min(c,vec3(3000.)),1.);}` }));
    this.dome.frustumCulled = false; this.dome.renderOrder = 50;
    // small scene used to light the aircraft from the sky and ground
    this.envScene = new THREE.Scene(); const g = new THREE.SphereGeometry(10, 48, 32);
    this.envScene.add(new THREE.Mesh(g, mat({ side: THREE.BackSide, uniforms: { uG: { value: new THREE.Color() } }, vertexShader: 'out vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `uniform vec3 uG;in vec3 d;void main(){vec3 v=normalize(d);vec3 c=sky(v);if(v.y<0.)c=mix(sky(vec3(v.x,.02,v.z)),uG,smoothstep(0.,-.18,v.y));o_=vec4(min(c,vec3(60.)),1.);}` })));
    this.pm = new THREE.PMREMGenerator(r); this.env = null; this.exposure = 1;
  }
  // hour: local solar-ish daylight time; lat in degrees; late July declination
  sunDir(hour, lat = 49.45, dec = 18.6) {
    const h = (hour - 13.2) * 15 * Math.PI / 180, a = lat * Math.PI / 180, d = dec * Math.PI / 180;
    const y = Math.sin(a) * Math.sin(d) + Math.cos(a) * Math.cos(d) * Math.cos(h), e = -Math.cos(d) * Math.sin(h), n = Math.cos(a) * Math.sin(d) - Math.sin(a) * Math.cos(d) * Math.cos(h);
    return new THREE.Vector3(e, y, -n).normalize();
  }
  set(hour, haze) {
    const r = this.r, s = this.sunDir(hour); this.m.uniforms.uS.value.copy(s); this.m.uniforms.uMie.value = 2.2e-6 + haze * 2.6e-6; U.uHaze.value = haze;
    const old = r.getRenderTarget(); pass(r, this.m, this.lut);
    const buf = new Uint16Array(256 * 128 * 4); r.readRenderTargetPixels(this.lut, 0, 0, 256, 128, buf); const f = THREE.DataUtils.fromHalfFloat, up = [0, 0, 0];
    for (let j = 64; j < 128; j++) { const v = (j + .5) / 64 - 1, e = v * v * Math.PI / 2, dA = 2 * v / 64 * Math.PI / 2 * Math.cos(e) * 2 * Math.PI / 256; for (let i = 0; i < 256; i++) for (let k = 0; k < 3; k++) up[k] += f(buf[(j * 256 + i) * 4 + k]) * Math.sin(e) * dA / Math.PI; }
    // sun colour through the atmosphere (same coefficients, analytic air mass)
    const el = Math.asin(s.y) * 180 / Math.PI, vis = Math.min(1, Math.max(0, (el + .6) / 1.4)), am = 1 / (Math.max(s.y, 0) + .15 * Math.pow(Math.max(el, -2) + 3.885, -1.253)), Mi = this.m.uniforms.uMie.value;
    const c = [5.8e-6, 13.5e-6, 33.1e-6].map((b, i) => 20 / Math.PI * Math.exp(-am * (b * 8000 + Mi * 1.11 * 1200 + [.65e-6, 1.88e-6, .085e-6][i] * 15000 * .35)) * vis);
    if (s.y < 0.02) U.uSun.value.set(s.x, Math.max(s.y, .02), s.z).normalize(); else U.uSun.value.copy(s);
    U.uSunCol.value.setRGB(...c); U.uSkyUp.value.setRGB(...up); const sun = Math.max(s.y, 0); this.up = up; this.sun = c;
    U.uSkyDn.value.setRGB((up[0] + c[0] * sun) * .07, (up[1] + c[1] * sun) * .085, (up[2] + c[2] * sun) * .06);
    U.uNight.value = Math.min(1, Math.max(0, (-s.y - .03) * 9 + .1)); this.el = el;
    this.envScene.children[0].material.uniforms.uG.value.copy(U.uSkyDn.value).multiplyScalar(1.0);
    const E = .2126 * (up[0] + c[0] * sun) + .7152 * (up[1] + c[1] * sun) + .0722 * (up[2] + c[2] * sun); this.exposure = 1.12 / Math.pow(Math.max(E, .022), .82) * .80;
    const prev = this.env; this.env = this.pm.fromScene(this.envScene, 0, .1, 100); prev?.dispose(); r.setRenderTarget(old);
  }
}
