import * as THREE from './three.module.js';
import {GRID,EXTENT} from './hero-surface.js';
export function mountHero(canvas,motion){
 let renderer;try{renderer=new THREE.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'low-power'});}catch{return null;}
 renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.6));
 const vertices=[];for(let i=0;i<=GRID;i++)for(let j=0;j<=GRID;j++)vertices.push((i/GRID*2-1)*EXTENT,(j/GRID*2-1)*EXTENT,0);
 const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
 const uniforms={uTime:{value:0},uSize:{value:new THREE.Vector2(1,1)},uDpr:{value:renderer.getPixelRatio()}};
 const material=new THREE.ShaderMaterial({uniforms,transparent:true,depthTest:true,depthWrite:true,vertexShader:`uniform float uTime;uniform vec2 uSize;uniform float uDpr;varying float vShade;
 float heightAt(vec2 p){float r=length(p);float phase=6.2831853*uTime/2.;return .34*cos(3.25*r-phase)+.09*cos(6.5*r-phase)*exp(-r*.7);}
 void main(){vec2 p=position.xy;float y=heightAt(p);float x=(p.x-p.y)*.70710678;float z=(p.x+p.y)*.70710678;float depth=z*.866+y*.5;float perspective=14./(14.-depth);float scale=min(uSize.x*.076,uSize.y*.15);vec2 pixel=vec2(uSize.x*(uSize.x < 700.0 ? 0.51 : 0.63)+x*scale*perspective,uSize.y*(uSize.x < 700.0 ? 0.78 : 0.62)+(z*.5-y*.866)*scale*perspective);gl_Position=vec4(pixel.x/uSize.x*2.-1.,1.-pixel.y/uSize.y*2.,-depth/20.,1.);gl_PointSize=scale*.062*perspective*uDpr;vShade=clamp(.68-z*.068+(heightAt(p+vec2(.025,0.))-y)*1.8,.22,1.);}`,
 fragmentShader:`varying float vShade;void main(){vec2 p=gl_PointCoord*2.-1.;float r=dot(p,p);if(r>1.)discard;float z=sqrt(max(0.,1.-r));vec3 n=vec3(p.x,-p.y,z);vec3 light=normalize(vec3(-.4,.55,.9));float diffuse=max(dot(n,light),0.);float spec=pow(max(dot(n,normalize(light+vec3(0.,0.,1.))),0.),22.);float c=(.055+.62*diffuse+.28*spec)*vShade;gl_FragColor=vec4(vec3(c),(1.-smoothstep(.82,1.,r)));}`});
 const scene=new THREE.Scene(),camera=new THREE.Camera(),points=new THREE.Points(geometry,material);points.frustumCulled=false;scene.add(points);
 let frame=0,last=0,visible=true,startTime=null;
 const resize=()=>{const w=canvas.clientWidth,h=canvas.clientHeight;renderer.setSize(w,h,false);uniforms.uSize.value.set(w,h);};
 function draw(now){if(!visible)return;frame=requestAnimationFrame(draw);if(now-last<32)return;last=now;if(startTime===null)startTime=now;uniforms.uTime.value=motion.matches?0:(now-startTime)/1000;renderer.render(scene,camera);if(motion.matches)cancelAnimationFrame(frame);}
 const start=()=>{cancelAnimationFrame(frame);if(visible)frame=requestAnimationFrame(draw);};resize();start();addEventListener('resize',()=>{resize();start();},{passive:true});new IntersectionObserver(([e])=>{visible=e.isIntersecting&&!document.hidden;if(visible)start();else cancelAnimationFrame(frame);}).observe(canvas);document.addEventListener('visibilitychange',()=>{visible=!document.hidden&&canvas.getBoundingClientRect().bottom>0;if(visible)start();else cancelAnimationFrame(frame);});motion.addEventListener('change',start);return renderer;
}
