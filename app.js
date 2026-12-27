(() => {
'use strict';
const app = window.Telegram?.WebApp;
if (app?.initData || app?.platform && app.platform !== 'unknown') {
  try { app.ready(); app.expand(); app.setHeaderColor('#160c17'); app.setBackgroundColor('#160c17'); if (app.isVersionAtLeast?.('8.0')) app.requestFullscreen?.(); } catch (_) {}
}
const sceneEl = document.querySelector('#scene');
const canvas = document.querySelector('#rose');
const dust = document.querySelector('#dust');
const ctx = canvas.getContext('2d');
const dc = dust.getContext('2d');
const code = document.querySelector('#code');
const params = new URLSearchParams(location.search);
const name = (params.get('name') || '').trim().slice(0,40);
// The scene intentionally has no heading. Preserve optional personalization in the terminal.
document.querySelector('.dedication')?.remove();
if(name) document.querySelector('.terminal-bar > span').textContent = 'bloom.py — '+name;

const source = [
'import math', 'from rose import Petal, Screen', '',
'def petal(layer, angle, t, u):',
'    r = mix(0.06, 0.30 + layer * 0.31, t)',
'    a = angle + u * width(t)',
'    z = curl(layer, t) + fold(u, t)',
'    return rotate((r, z), a)',
'', 'def shade(normal, light=(-0.45, 0.70, 0.55)):',
'    diffuse = max(0, dot(normal, light))',
'    rim = (1 - abs(normal.z)) ** 2',
'    return diffuse + rim * 0.35',
'', 'def bloom(t):',
'    for layer in range(6):',
'        delay = 1.0 + layer * 0.35',
'        open = smoothstep(t - delay)',
'        for p in spiral(layer):',
'            yield morph(p.bud, p.bloom, open)',
'', 'def render(screen, t):',
'    for y, x in grid(96, 72):',
'        p = project(rose(t), x, y)',
'        if p.depth > screen.depth[x, y]:',
'            c = shade(p.normal)',
'            screen.put(x, y, glyph(c))',
'    screen.glow(radius=9, strength=0.55)',
'', 'def main():',
'    screen = Screen(title='+JSON.stringify(name || 'bloom')+')',
'    while screen.open:',
'        t = screen.time()',
'        render(screen, t)',
'        screen.flip(fps=60)',
'', 'if __name__ == "__main__":',
'    main()',
'', '# a little piece of forever.', '    love = True'
];
function highlight(el, line) {
 const pattern = /("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|#.*$|\b(?:def|return|for|in|if|else|while|import|from|yield|True)\b|\b\d+(?:\.\d+)?\b|\b\w+(?=\()|[=+*%<>-])/g;
 let at=0;
 for(const m of line.matchAll(pattern)){
   el.append(document.createTextNode(line.slice(at,m.index)));
   let token=document.createElement('span'), v=m[0];
   token.className = /^['"]/.test(v)?'str':/^#/.test(v)?'comment':/^\d/.test(v)?'num':/^(def|return|for|in|if|else|while|import|from|yield|True)$/.test(v)?'kw':/^\w/.test(v)?'fn':'op';
   token.textContent=v;el.append(token);at=m.index+v.length;
 }
 el.append(document.createTextNode(line.slice(at)));
}
let elapsed=0, lastFrame=null, previousCode=-1, dims={w:1,h:1,dpr:1};
function updateCode(t){
 const loop=t%24;
 const progress=Math.floor(loop*65);
 if(progress===previousCode)return;
 previousCode=progress;
 let current=0, lines=[];
 for(let i=0;i<source.length;i++){
   let count=Math.max(0,Math.min(source[i].length,progress-current));
   if(progress<current)break;
   lines.push([i+1,source[i].slice(0,count)]);
   current+=source[i].length+1;
 }
 const visible=Math.max(4,Math.floor(code.clientHeight/(parseFloat(getComputedStyle(code).lineHeight)||15))-1);
 code.replaceChildren();
 for(const [number,line] of lines.slice(-visible)){
   let row=document.createElement('div'), ln=document.createElement('span'), text=document.createElement('span');
   row.className='code-row';ln.className='ln';text.className='source';ln.textContent=number;highlight(text,line);row.append(ln,text);code.append(row);
 }
}
let renderer, world, camera, flower, petals=[];
let sample=document.createElement('canvas'), sampleCtx=sample.getContext('2d',{willReadFrequently:true});
const TAU=Math.PI*2;
function petalGeometry(layer, angle, index){
 const configs=[
  [7,1.52,0.12,0.06,0.87,0.88],
  [7,1.29,0.11,0.18,1.04,0.90],
  [6,1.05,0.08,0.29,1.15,1.02],
  [5,0.75,0.065,0.43,1.29,1.12],
  [4,0.47,0.045,0.55,1.32,1.34],
  [3,0.26,0.025,0.65,1.19,1.60]
 ];
 const [n,R,base,baseZ,edgeZ,half]=configs[layer];
 const vertices=[], closedVertices=[], colors=[], idx=[], rows=26, cols=34;
 const col = new THREE.Color();
 for(let i=0;i<=rows;i++){
  const t=i/rows;
  for(let j=0;j<=cols;j++){
   const u=j/cols*2-1;
   const abs=Math.abs(u), shape=Math.pow(Math.sin(Math.PI*t*.83),.73);
   const shoulder=1-.19*Math.pow(abs,2.4);
   const irregular=1+.025*Math.sin(u*11+index*2)+.018*Math.cos(u*19-index);
   const radius=base+(R*irregular*shoulder-base)*Math.pow(t,.83);
   const theta=angle+u*half*shape+.33*(t-.3)+.09*u*t*t;
   let z=baseZ+(edgeZ-baseZ)*Math.sin(t*Math.PI*.57);
   z+=.21*Math.sin(Math.PI*t)*Math.pow(abs,1.4);
   z+=.17*Math.pow(t,6)*(1-Math.pow(abs,2));
   z-=.15*Math.pow(t,10)*Math.pow(abs,4);
   z+=.036*Math.sin(u*8+layer)*Math.pow(t,4);
   const rr=radius-.065*Math.pow(t,9)*(1-Math.pow(abs,4));
   vertices.push(rr*Math.cos(theta),rr*Math.sin(theta),z);
   // A second, fully closed shape for every individual petal. Morphing
   // the actual mesh (including normals) opens it without hiding pixels.
   const budRadius=[.49,.41,.33,.25,.16,.09][layer];
   const tipRadius=[.19,.15,.12,.08,.05,.025][layer];
   const budTheta=angle+u*half*shape+.46*t+.045*Math.sin(u*5+index)*t;
   const budR=base*(1-t)+budRadius*Math.pow(Math.sin(Math.PI*t),.78)*(1-.13*abs*abs)+tipRadius*t;
   const budZ=.05+layer*.025+(2.03-layer*.035)*t-.20*Math.pow(abs,2)*Math.pow(t,6)+.025*Math.sin(u*7+index)*Math.pow(t,4);
   closedVertices.push(budR*Math.cos(budTheta),budR*Math.sin(budTheta),budZ);
   const light=.16+.36*t+.34*Math.exp(-Math.pow((t-.86)/.10,2))+.06*Math.sin(u*6+index);
   const rimDark=(1-.76*Math.pow(t,35))*(1-.65*Math.pow(abs,15));
   col.setRGB((.18+light*.85)*rimDark,(.008+light*.13)*rimDark,(.014+light*.092)*rimDark);
   colors.push(col.r,col.g,col.b);
   if(i<rows&&j<cols){const a=i*(cols+1)+j,b=a+cols+1;idx.push(a,b,a+1,b,b+1,a+1);}
  }
 }
 const geo=new THREE.BufferGeometry();
 geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
 geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geo.setIndex(idx);geo.computeVertexNormals();
 // Both open and closed geometry share the same vertex topology.
 const closed=new THREE.BufferGeometry();
 closed.setAttribute('position',new THREE.Float32BufferAttribute(closedVertices,3));
 closed.setIndex(idx);closed.computeVertexNormals();
 geo.morphAttributes.position=[closed.getAttribute('position')];
 geo.morphAttributes.normal=[closed.getAttribute('normal')];
 geo.computeBoundingSphere();
 closed.dispose();
 return geo;
}
function init(){
 renderer=new THREE.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true,powerPreference:'low-power'});
 renderer.setClearColor(0,0);
 renderer.outputColorSpace=THREE.SRGBColorSpace;
 renderer.setPixelRatio(1);
 world=new THREE.Scene();
 camera=new THREE.PerspectiveCamera(34,1,.1,30);
 camera.position.set(0,0,6.7);camera.lookAt(0,0,.72);
 flower=new THREE.Group();world.add(flower);
 const material=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.83,metalness:0});
 for(let l=0;l<6;l++){
  const count=[7,7,6,5,4,3][l];
  for(let k=0;k<count;k++){
    const angle=k*TAU/count+l*2.399;
    const mesh=new THREE.Mesh(petalGeometry(l,angle,k),material);
    mesh.userData.layer=l;mesh.userData.index=k;mesh.morphTargetInfluences[0]=1;flower.add(mesh);petals.push(mesh);
  }
 }
 const bud=new THREE.Mesh(new THREE.SphereGeometry(.145,24,16),new THREE.MeshStandardMaterial({color:0x9b2327,roughness:.7}));
 bud.position.z=1.05;flower.add(bud);
 world.add(new THREE.AmbientLight(0xffb4b1,.70));
 const key=new THREE.DirectionalLight(0xffe8dd,2.4);key.position.set(-3,4,5);world.add(key);
 const fill=new THREE.DirectionalLight(0xff353e,.7);fill.position.set(4,-2,2);world.add(fill);
}
const particles=Array.from({length:38},()=>({x:Math.random(),y:Math.random(),size:Math.random()*2.7+.85,speed:Math.random()*.038+.017,drift:(Math.random()-.5)*.021,phase:Math.random()*TAU}));
function resize(){
 let rect=sceneEl.getBoundingClientRect();
 const w=Math.max(1,rect.width),h=Math.max(1,rect.height),dpr=Math.min(devicePixelRatio||1,2);
 dims={w,h,dpr};
 for(const c of [canvas,dust]){c.width=Math.round(w*dpr);c.height=Math.round(h*dpr);}
 ctx.setTransform(dpr,0,0,dpr,0,0);dc.setTransform(dpr,0,0,dpr,0,0);
}
function drawDust(t){
 const {w,h}=dims;dc.clearRect(0,0,w,h);
 for(const p of particles){
  const wrap=v=>((v%1)+1)%1;
  const x=wrap(p.x+t*p.drift+Math.sin(t*.48+p.phase)*.055)*w, y=wrap(p.y-t*p.speed)*h;
  const r=p.size*(.88+.24*Math.sin(t*1.35+p.phase));
  const g=dc.createRadialGradient(x,y,0,x,y,r*3.2);
  g.addColorStop(0,'rgba(255,154,166,.9)');g.addColorStop(.24,'rgba(242,79,103,.55)');g.addColorStop(.55,'rgba(211,61,83,.18)');g.addColorStop(1,'rgba(211,61,83,0)');
  dc.fillStyle=g;dc.fillRect(x-r*3.2,y-r*3.2,r*6.4,r*6.4);
 }
}
let drag=null, userAngle=0, userTilt=0;
canvas.addEventListener('pointerdown', e=>{drag={x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId)});
canvas.addEventListener('pointermove',e=>{if(!drag)return;userAngle+=(e.clientX-drag.x)*.012;userTilt=Math.max(-.55,Math.min(.55,userTilt+(e.clientY-drag.y)*.009));drag={x:e.clientX,y:e.clientY}});
for(const event of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(event,()=>drag=null);
function drawRose(t){
 const {w,h}=dims;
 const size=Math.min(w*.96,h*.83);
 const step=Math.max(3, size/103), rowStep=step*1.03;
 const cols=Math.floor(size/step), rows=Math.floor(size/rowStep);
 const cx=w/2,cy=h*.52;
 if(sample.width!==cols||sample.height!==rows){
  sample.width=cols;sample.height=rows;renderer.setSize(cols,rows,false);camera.aspect=cols/rows;camera.updateProjectionMatrix();
 }
 const phase=t%24;
 const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)};
 // First reveal the closed bud. Its outer petals unfurl first;
 // then the smaller petals catch up, each with a slight individual delay.
 const reveal=smooth((phase-.12)/.7)*smooth((23.6-phase)/2.4);
 const opening=smooth((phase-1.0)/5.5);
 for(const petal of petals){
   const {layer,index}=petal.userData;
   const delay=1.0+layer*.35+(index%3)*.10;
   const open=smooth((phase-delay)/3.7);
   petal.morphTargetInfluences[0]=1-open;
 }
 // Start slightly sideways to show the bud in profile, then turn
 // toward the viewer as the flower opens. The petals still rotate in 3D.
 const tilt=(1-opening)*-1.10+opening*(.08+Math.sin(t*.42)*.13);
 flower.rotation.set(tilt+userTilt,Math.sin(t*.29)*(.13+.09*opening)+Math.sin(userAngle)*.55,t*.18+userAngle);
 flower.position.y=(1-opening)*-.86;
 flower.scale.setScalar(.94+.06*reveal);
 renderer.render(world,camera);
 sampleCtx.clearRect(0,0,cols,rows);sampleCtx.drawImage(renderer.domElement,0,0,cols,rows);
 const pixels=sampleCtx.getImageData(0,0,cols,rows).data;
 ctx.clearRect(0,0,w,h);
 ctx.font= `600 ${step*1.46}px ui-monospace,SFMono-Regular,Consolas,monospace`;
 ctx.textAlign='center';ctx.textBaseline='middle';
 const glyphs='.:;=+*#%@';
 const left=cx-cols*step/2,top=cy-rows*rowStep/2;
 for(let y=0;y<rows;y++){
  for(let x=0;x<cols;x++){
   const i=(y*cols+x)*4, a=pixels[i+3];
   if(a<35)continue;
   const r=pixels[i],g=pixels[i+1],b=pixels[i+2];
   const lum=(r*.72+g*.22+b*.06)/255;
   const flicker=.88+.12*Math.sin(x*13.7+y*5.2+t*2);
   const brightness=Math.max(0,Math.min(1,(lum-.07)*1.72));
   const gi=Math.min(glyphs.length-1,Math.floor(brightness*(glyphs.length-1)));
   ctx.fillStyle=`rgba(${Math.min(255,Math.round(r*1.05+25))},${Math.min(185,Math.round(g*.72+Math.pow(lum,2)*95))},${Math.min(160,Math.round(b*.72+Math.pow(lum,2)*78))},${(a/255*reveal*flicker).toFixed(2)})`;
   ctx.fillText(glyphs[gi],left+(x+.5)*step,top+(y+.5)*rowStep);
  }
 }
}
function reset(){elapsed=0;lastFrame=null;previousCode=-1;userAngle=userTilt=0;try{app?.HapticFeedback?.impactOccurred('light')}catch(_){}}
document.querySelector('#restart').addEventListener('click',reset);
new ResizeObserver(resize).observe(sceneEl);resize();
try { init(); } catch(err) {document.querySelector('#error').hidden=false;console.error(err)}
// The user explicitly opens an animated gift; run its full timeline even
// if Telegram or the OS reports reduced motion. Start the clock only when
// the first actual frame is painted, so startup/hidden tabs cannot skip the bud.
document.addEventListener('visibilitychange',()=>{lastFrame=null;});
function frame(now){
 requestAnimationFrame(frame);
 if(document.hidden){lastFrame=null;return;}
 if(lastFrame!==null&&now-lastFrame<32)return;
 const dt=lastFrame===null?0:Math.min((now-lastFrame)/1000,.12);
 lastFrame=now;elapsed+=dt;
 drawDust(elapsed);updateCode(elapsed);
 if(renderer)drawRose(elapsed);
}
requestAnimationFrame(frame);
})();
