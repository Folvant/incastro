// Reconstructed from the visible 18–20 second particle-sheet sequence.
// An open square lattice, viewed diagonally, with an outward travelling radial wave.
export const GRID=86,EXTENT=3,PERIOD=2;
export function heightAt(u,v,t){const r=Math.hypot(u,v),p=2*Math.PI*t/PERIOD;return .34*Math.cos(3.25*r-p)+.09*Math.cos(6.5*r-p)*Math.exp(-r*.7);}
export function projectParticle(u,v,t,width,height){
 const y=heightAt(u,v,t),x=(u-v)*Math.SQRT1_2,z=(u+v)*Math.SQRT1_2,depth=z*.866+y*.5,perspective=14/(14-depth),scale=Math.min(width*.076,height*.15);
 return {x:width*(width<700?.51:.63)+x*scale*perspective,y:height*(width<700?.78:.62)+(z*.5-y*.866)*scale*perspective,z:depth,radius:scale*.031*perspective,shade:Math.max(.22,Math.min(1,.68-z*.068+(heightAt(u+.025,v,t)-y)*1.8))};
}
