import * as THREE from 'three';

/** Materials computed in a shader from the position in mm, without texture files. */
const NOISE = `
float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n2(p);p=p*2.03+17.1;a*=.5;}return s;}`;
/** The page background in the space before tone mapping. Parts outside the selection fade to this colour. */
const PAPER = 'vec3(.95,.95,.935)';
/** Shared cable clipping: they do not cover the desktop when seen from below and do not stretch to the wall in 3D. */
export const CUT = { uTop: { value: 1e5 }, uBack: { value: 1e5 }, uLow: { value: -1e5 } };
/** A quick frame in motion: without the fine print noise and with wood from a picture. */
export const QUICK = { uFast: { value: 0 }, uOak: { value: null as THREE.Texture | null }, uArea: { value: new THREE.Vector4(0, 0, 1, 1) } };
type Veiled = THREE.MeshStandardMaterial & { userData: { veil: { value: number } } };
function patch(m: THREE.MeshStandardMaterial, key: string, color = '', normal = '', cut = false, extra = ''): Veiled {
  const veil = { value: 0 }; m.userData.veil = veil; m.side = THREE.DoubleSide;
  m.onBeforeCompile = s => {
    s.uniforms.uV = veil; Object.assign(s.uniforms, QUICK); if (cut) Object.assign(s.uniforms, CUT);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      varying vec3 vP; varying float vV; uniform float uV;
      #ifdef VEIL_I
      attribute float aV;
      #endif`).replace('#include <project_vertex>', `#include <project_vertex>
      vec4 wq=vec4(transformed,1.);
      #ifdef USE_INSTANCING
      wq=instanceMatrix*wq;
      #endif
      vP=(modelMatrix*wq).xyz; vV=uV;
      #ifdef VEIL_I
      vV*=1.-aV;
      #endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vP; varying float vV;' + 'uniform float uFast;' + (cut ? 'uniform float uTop,uBack,uLow;' : '') + NOISE + extra)
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n' + (cut ? 'if(vP.z>uTop||vP.y>uBack||vP.z<uLow)discard;' : ''))
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nvec3 gn=normalize(cross(dFdx(vP),dFdy(vP)));\n' + color)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + normal)
      .replace('#include <opaque_fragment>', `outgoingLight=mix(outgoingLight,${PAPER},vV);\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => key; // without this three would take wood and print for the same program
  return m as Veiled;
}
/** Material of one of many pieces (InstancedMesh): the aV attribute turns off fading of the selected ones. */
export const perItem = (m: THREE.MeshStandardMaterial) => { m.defines = { ...m.defines, VEIL_I: '' }; return m; };
export const plain = (color: number | string, roughness: number, metalness = 0) => patch(new THREE.MeshStandardMaterial({ color, roughness, metalness }), 'plain');
export const cord = (color: string | number, roughness = 0.42) => patch(new THREE.MeshStandardMaterial({ color, roughness }), 'cord', '', '', true);
/** The rim of a port: glows in the cable colour, so it is visible on a dark case too. */
export const lit = (color: string | number) => patch(new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.75, roughness: 0.4 }), 'cord', '', '', true);
/** FDM print: 0.2 mm layers on the walls and paths on flat surfaces. From afar the pattern fades so that it does not flicker. */
export const fdm = (color: number, rough = 0.52) => patch(new THREE.MeshStandardMaterial({ color, roughness: rough }), 'fdm', `
  if(uFast<.5)diffuseColor.rgb*=.992+.016*n2(vP.xy*.35+vP.z*.7);`, `
  if(uFast<.5){float wall=1.-smoothstep(.45,.95,abs(gn.z)); float a=vP.z/.2,b=(vP.x+vP.y)*.7071/.44;
   float fa=1.-smoothstep(.22,.55,fwidth(a)),fb2=1.-smoothstep(.22,.55,fwidth(b));
   normal=normalize(normal+(viewMatrix*vec4(0.,0.,1.,0.)).xyz*cos(a*6.2832)*.34*wall*fa+(viewMatrix*vec4(.7071,.7071,0.,0.)).xyz*cos(b*6.2832)*.085*(1.-wall)*fb2);}`);
/** Oak glued from staves: grain, rays and pores. Colour and roughness depend only on the place on the desktop. */
const OAK = `
vec4 oak(vec3 vP){
  float LW=92.; float row=floor(vP.y/LW+.31); float r1=h1(vec2(row,3.7)),r2=h1(vec2(row,9.1)),r3=h1(vec2(row,21.3));
   vec2 q=vec2(vP.x+r1*3000.,vP.y); float yy=(fract(vP.y/LW+.31)-.5)*LW;
   float bend=(fb(vec2(q.x*.0016,row*7.))-.5)*150.+(fb(vec2(q.x*.006,yy*.02+row*3.))-.5)*16.;
   float cz=16.+r2*46.; float rad=length(vec2(yy+bend*(.35+r3*.65)+(r3-.5)*70.,cz+(n2(vec2(q.x*.0021,row))-.5)*26.));
   float ring=fract(rad/(5.2+r1*3.2)+fb(vec2(q.x*.004,yy*.05))*.5); float early=smoothstep(0.,.18,ring)*(1.-smoothstep(.35,1.,ring));
   float fib=fb(vec2(q.x*.012,vP.y*1.7)); float fine=n2(vec2(q.x*.05,vP.y*5.5));
   float pore=smoothstep(.66,.86,n2(vec2(q.x*.085,vP.y*3.3+row*9.)))*(.35+.65*early);
   float ray=smoothstep(.7,.9,n2(vec2(q.x*.045+50.,vP.y*.55+row)))*.5*r3;
   vec3 lt=vec3(.68,.43,.225),dk=vec3(.40,.21,.088);
   vec3 c=mix(lt,dk,.06+.56*early+.42*(fib-.45)); c*=.93+.14*fine; c=mix(c,dk*.62,pore*.55); c=mix(c,lt*1.12,ray*.35);
   c*=mix(.82,1.12,r2); c=mix(c,c*vec3(1.03,.98,.93),r3);
   c*=mix(.62,1.,1.-smoothstep(.0,.55,abs(yy)-LW*.5+.55));
   return vec4(c,.46+.2*pore+.08*fine);}`;
/** Grain saved once in a picture (the square root of the colour, so that 8 bits are enough). Without a graphics card computing it at every pixel takes longer than the rest of the frame. */
export const OAK_PICTURE = `varying vec2 u;uniform vec4 area;${NOISE}${OAK}
void main(){vec4 c=oak(vec3(area.xy+u*area.zw,0.));gl_FragColor=vec4(sqrt(clamp(c.rgb,0.,1.)),c.a);}`;
export const wood = () => patch(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 }), 'wood', `
  {vec4 w; if(uFast>.5){w=texture2D(uOak,(vP.xy-uArea.xy)/uArea.zw);w.rgb*=w.rgb;}else w=oak(vP); diffuseColor.rgb*=w.rgb; roughnessFactor=w.a;}`, '', false, `uniform sampler2D uOak;uniform vec4 uArea;${OAK}`);
