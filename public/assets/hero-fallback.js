import {GRID,EXTENT,projectParticle} from './hero-surface.js';
export function mountFallback(canvas,motion){
 const ctx=canvas.getContext('2d');if(!ctx)return;let w=1,h=1,frame=0,last=0,visible=true,startTime=null;
 // Each lattice point is a shaded sphere, not a line or filled polygon.
 const sprite=document.createElement('canvas');sprite.width=sprite.height=32;const s=sprite.getContext('2d'),g=s.createRadialGradient(10,8,1,16,16,16);g.addColorStop(0,'#f4f4f4');g.addColorStop(.22,'#c1c3c4');g.addColorStop(.55,'#737779');g.addColorStop(.83,'#25292b');g.addColorStop(1,'#080a0b');s.fillStyle=g;s.beginPath();s.arc(16,16,15,0,Math.PI*2);s.fill();
 function resize(){w=canvas.clientWidth;h=canvas.clientHeight;const d=Math.min(devicePixelRatio||1,1.6);canvas.width=w*d;canvas.height=h*d;ctx.setTransform(d,0,0,d,0,0);}
 function draw(now){if(!visible)return;frame=requestAnimationFrame(draw);if(now-last<32)return;last=now;if(startTime===null)startTime=now;const t=motion.matches?0:(now-startTime)/1000;ctx.clearRect(0,0,w,h);const points=[];
 for(let i=0;i<=GRID;i++)for(let j=0;j<=GRID;j++)points.push(projectParticle((i/GRID*2-1)*EXTENT,(j/GRID*2-1)*EXTENT,t,w,h));
 points.sort((a,b)=>a.z-b.z);for(const p of points){ctx.globalAlpha=p.shade;ctx.drawImage(sprite,p.x-p.radius,p.y-p.radius,p.radius*2,p.radius*2);}ctx.globalAlpha=1;
 if(motion.matches)cancelAnimationFrame(frame);
 }
 const start=()=>{cancelAnimationFrame(frame);if(visible)frame=requestAnimationFrame(draw);};resize();start();
 addEventListener('resize',()=>{resize();start();},{passive:true});new IntersectionObserver(([e])=>{visible=e.isIntersecting&&!document.hidden;if(visible)start();else cancelAnimationFrame(frame);}).observe(canvas);document.addEventListener('visibilitychange',()=>{visible=!document.hidden&&canvas.getBoundingClientRect().bottom>0;if(visible)start();else cancelAnimationFrame(frame);});motion.addEventListener('change',start);
}
