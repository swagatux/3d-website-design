// The painted station: a small 3D model that wears the paintings. Every point of the model looks up its colour in the paintings
// (seen from the camera each one was painted from), so the paint moves in true perspective while you scroll.
// The train is never drawn by this file's shaders in any other way than as the approved picture itself.
const VS = `#version 300 es
layout(location=0) in vec3 aP; layout(location=1) in uvec2 aM;
uniform vec3 uMin,uSize; uniform vec4 uR0,uR1,uR2; uniform vec2 uSpanD; uniform float uFlip; uniform uint uHide;      // uSpanD: only what stands between these two distances
invariant gl_Position; out vec3 vW; centroid out vec3 vC; flat out uint vPid; flat out uint vWay; out vec2 vUV;
void main(){ vec3 p=uMin+aP*uSize; vW=p; vC=p; vPid=aM.x; vWay=aM.y>>5; vUV=vec2(float(aM.y&1u),float((aM.y>>1)&1u)); vec4 q=vec4(p,1.); float a=dot(uR0,q),b=dot(uR1,q),d=dot(uR2,q),N=uSpanD.x,F=uSpanD.y;
  gl_Position=vec4(2.*a-d,(d-2.*b)*uFlip,(F+N)/(F-N)*d-2.*F*N/(F-N),d); if((aM.y&uHide)!=0u) gl_Position=vec4(3.,3.,3.,1.); }`;
const FS_DEPTH = `#version 300 es
precision mediump float; void main(){}`;
// things leave a layer softly when they come nearer: grain by grain (the blur of the next layer lies over it)
const LEAVE = `uniform vec2 uOut; bool gone(){ return uOut.y>0.&&(gl_FragCoord.w-uOut.x)/(uOut.y-uOut.x)>fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715)))); }`;
const FS_DEPTHCUT = `#version 300 es
precision highp float; ${LEAVE} void main(){ if(gone()) discard; }`;
const NS=5, PICS=['uPic','uSh','uTab','uMist','uNow','uBrush','uSign','uAux','uClean','uCloth'];      // PICS: which picture lies in which place of the graphics card
const COMMON = `#version 300 es
precision highp float; precision highp int; precision highp sampler2DArray; precision highp sampler2DShadow;
uniform sampler2DArray uPic; uniform sampler2DShadow uSh; uniform vec2 uShG; uniform sampler2D uTab,uMist,uNow,uBrush,uSign,uAux,uClean;
uniform vec4 uK0[${NS}],uK1[${NS}],uK2[${NS}],uSlot[${NS}],uMore[${NS}],uPal; uniform float uDis,uNP,uPals; uniform vec2 uRes,uGrid;
const float NEAR=.25,FAR=260.;
float sh(vec2 uv,float k,float z){ return textureGrad(uSh,vec3((uv+vec2(mod(k,uShG.x),floor(k/uShG.x)))/uShG,z),vec2(0.),vec2(0.)); }          // all look-ups in loops name their own size: then the graphics card can really skip what is not needed
vec3 paint(int id,int pal){ return texelFetch(uTab,ivec2(id,pal),0).rgb; }          // colour as measured in the paintings
vec3 plan(int id,int pal){ return texelFetch(uTab,ivec2(id,pal+int(uPals)+2),0).rgb; }   // the planned colour: tells how the light changes from one hour to the next
vec3 mistOf(vec2 uv,int pal){ vec2 q=clamp(uv,vec2(.004,.007),vec2(.996,.993)); return textureLod(uMist,vec2(q.x,(q.y+float(pal))/uPals),0.).rgb; }
float border(vec2 uv,float own){ vec2 w=mix(vec2(.09,.13),vec2(.004,.007),own),b=smoothstep(vec2(0.),w,uv)*smoothstep(vec2(0.),w,1.-uv); return b.x*b.y; }      // a painting runs out softly at its frame
// is this very spot what the painting shows there? (nothing in front of it, and nothing missing behind it)
float zbuf(float d){ return ((FAR+NEAR)/(FAR-NEAR)*d-2.*FAR*NEAR/(FAR-NEAR))/d*.5+.5; }
float vis(vec2 uv,float k,float d){ float x=sh(uv,k,zbuf(d*.994-.02)); return x<.02?0.:smoothstep(.02,.3,x-sh(uv,k,zbuf(d*1.012+.05))); }
// What painting k shows of surface id (255: open mist) at uv.  x: how sure (0 never, .08 only at the painting's own moment, then up to 1; below 0: nothing of it here), y: how much of the
// clean copy is needed (near the border of a thing), c: its colour there.  Only points that belong to this very surface count, so no colour of a neighbour gets in.
vec2 look(vec2 uv,int k,int id,out vec3 c){ ivec2 g=ivec2(uGrid),n=textureSize(uAux,0)/g,o=ivec2(k%g.x,k/g.x)*n,e=n-1; c=vec3(0.); vec3 m=texelFetch(uAux,o+clamp(ivec2(uv*vec2(n)),ivec2(0),e),0).rgb; if(int(m.r*255.+.5)==id&&m.b<.004) return vec2(m.g,0.);
  vec2 p=uv*vec2(n)-.5,f=fract(p); ivec2 q=ivec2(floor(p)); float W=0.,T=0.,B=0.; for(int i=0;i<4;i++){ ivec2 d=ivec2(i&1,i>>1),a=o+clamp(q+d,ivec2(0),e); m=texelFetch(uAux,a,0).rgb; if(int(m.r*255.+.5)!=id) continue; vec2 h=mix(1.-f,f,vec2(d)); float w=h.x*h.y+.002; W+=w; T+=w*m.g; B+=w*m.b; c+=w*texelFetch(uClean,a,0).rgb; }
  if(W<=0.) return vec2(-1.,0.); c/=W; return vec2(T,B)/W; }
`;
const FS_SCENE = COMMON + `${LEAVE} uniform vec2 uCome;
in vec3 vW; centroid in vec3 vC; flat in uint vPid; flat in uint vWay; in vec2 vUV; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
uniform vec4 uNowR2; uniform vec3 uKE[${NS}],uEyeN; uniform float uBr,uOut6; uniform sampler2D uCloth; uniform vec4 uC0,uC1,uC2;
const vec3 WAY[8]=vec3[8](vec3(1.,0.,0.),vec3(0.,1.,0.),vec3(0.,0.,1.),vec3(.7071,0.,.7071),vec3(.7071,0.,-.7071),vec3(0.,.7071,.7071),vec3(0.,.7071,-.7071),vec3(.7071,.7071,0.));
int floorClass(vec2 p){ float u=p.x+(p.y+1.9)*.42,k=floor((u-.35)/3.75),v=u-.35-k*3.75; bool ev=mod(k,2.)<.5; float w=ev?2.75:2.35,lo=ev?-4.75:-4.35,hi=ev?-.95:-1.10; bool pat=v>0.&&v<w&&p.y>lo&&p.y<hi;
  if(pat) return abs(v-w*.5)<.05?3:v<w*.5?2:1; float q=p.x-(p.y+9.8)*.30; if(p.y<-8.25){ bool s=(q>9.3&&q<13.7)||(q>3.2&&q<7.3)||(q>-3.1&&q<1.1)||(q>-9.5&&q<-5.3)||(q>-15.7&&q<-11.7)||(q>-23.3&&q<-18.7); if(s) return 5; } return p.y>-1.60?4:0; }
// paint of a floor point: x as it is, y without the shadows of things
ivec2 floorPaint(int kind,bool shade,int NP,vec2 p){ if(kind==4) return ivec2(NP+11+(p.y>-1.12?2:p.y>-4.?1:0)); int c=floorClass(p); return kind==1?ivec2(shade?NP+6:NP+c,NP+c):ivec2(NP+(kind==2?7:9)+(c>=1&&c<=3?1:0)); }
void light(int id,inout vec3 a,inout vec3 b){ if(uPal.x>0.){ a+=paint(id,0)*uPal.x; b+=plan(id,0)*uPal.x; } if(uPal.y>0.){ a+=paint(id,1)*uPal.y; b+=plan(id,1)*uPal.y; } if(uPal.z>0.){ a+=paint(id,2)*uPal.z; b+=plan(id,2)*uPal.z; } if(uPal.w>0.){ a+=paint(id,3)*uPal.w; b+=plan(id,3)*uPal.w; } }
float line(float v,float s,float w){ float d=abs(mod(v+s*.5,s)-s*.5),g=fwidth(v)+1e-5; return clamp((w+g*.7-d)/g,0.,1.)*clamp(s/g*.08-.3,0.,1.); }
void main(){
  int id=int(vPid); vec4 par=texelFetch(uTab,ivec2(id,int(uPals)),0); int kind=int(par.x+.1); bool shade=fract(par.x)>.3; int NP=int(uNP); vec3 w=vC;
  vec3 wx=dFdx(vW),wy=dFdy(vW),n=normalize(cross(wx,wy));
  ivec2 P0=ivec2(id),P1=P0,P2=P0,P3=P0; bool mixed=false; if(kind>=1&&kind<=4){ vec2 a=wx.xy,b=wy.xy; P0=floorPaint(kind,shade,NP,w.xy+a*.125+b*.375); P1=floorPaint(kind,shade,NP,w.xy-a*.125-b*.375); P2=floorPaint(kind,shade,NP,w.xy+a*.375-b*.125); P3=floorPaint(kind,shade,NP,w.xy-a*.375+b*.125); mixed=P1!=P0||P2!=P0||P3!=P0; }      // four points in the pixel, so the light on the floor has smooth edges
  float dist=dot(uNowR2,vec4(w,1.)); 
  #define FOG(Q_) (par.y>.5?par.z*(1.-exp(-max(0.,(Q_)-7.)/14.))+par.w:.95*pow(clamp(((Q_)-12.)/50.,0.,1.),.8))
  float f=FOG(dist); vec3 now=texture(uNow,gl_FragCoord.xy/uRes).rgb;
  vec3 base=vec3(0.),pl=vec3(0.); light(P0.x,base,pl); if(mixed){ light(P1.x,base,pl); light(P2.x,base,pl); light(P3.x,base,pl); base*=.25; pl*=.25; } bool pic=kind==5; vec2 sx=dFdx(vUV),sy=dFdy(vUV);
  if(pic){ vec4 r=texelFetch(uTab,ivec2(id,int(uPals)+1),0); base=textureGrad(uSign,vec2(r.x+vUV.x*r.z,r.y+(1.-vUV.y)*r.w),sx*r.zw,sy*r.zw).rgb; }
  vec3 E=mix(base,now,f),Ep=mix(pl,now,f);
  vec3 wd=WAY[int(vWay)],sd=cross(n,wd); sd=dot(sd,sd)<.01?vec3(0.,0.,1.):normalize(sd); wd=cross(sd,n); bool flr=kind>=1&&kind<=4; vec2 bu=flr?w.xy*vec2(.46,.46):vec2(dot(w,wd)*.28,dot(w,sd)*.92)+vec2(.37,.61)*float(id%7),bx=dFdx(bu),by=dFdy(bu); float jx=line(w.x+96.,.9375,.014),jy=line(w.y+1.86,.94,.014),th=texture(uBrush,(abs(n.z)>.7?w.xy:abs(n.y)>.7?w.xz:w.yz)*vec2(.11,.13)).g,come=1.;
  come=gone()?0.:clamp((gl_FragCoord.w-uCome.x)/(uCome.y-uCome.x),0.,1.);          // near things go over from layer to layer.  0: not here (no discard, so what is hidden costs nothing)
  // the paintings
  // the paintings before and after this moment.  A: their colours, C: how much of the spot each of them covers, P: their share.  What both of them miss is filled from all paintings (F, weight V), R: what even those miss
  vec3 A0=vec3(0.),A1=vec3(0.),F=vec3(0.); vec2 C=vec2(0.); float V=1e-6,R=1.; float dis=smoothstep(th-.3,th+.3,uDis*1.6-.3); if(uOut6>0.&&par.y>.5) dis=mix(dis,uDis,.85); vec2 P=vec2(1.-dis,dis);
  bool drop=kind==10; float w6=drop?smoothstep(0.,1.,(w.x-mix(46.,-6.,uOut6))/mix(26.,14.,uOut6)):0.;                 // the painted mist far out comes in from the right
  for(int i=0;i<${NS};i++){ vec4 s=uSlot[i],mo=uMore[i]; bool sky=drop&&mo.w<.5; vec4 q=sky?vec4(w-uEyeN,0.):vec4(w.x-mo.x,w.y,w.z,1.); vec3 c=vec3(dot(uK0[i],q),dot(uK1[i],q),dot(uK2[i],q)); if(s.z<=0.||c.z<.3||(kind==9&&mo.w<.5)||(drop&&mo.w>.5)||(mo.z>.5&&par.y<.1)) continue; vec2 role=s.w>1.5||(shade&&mo.z>.5)?vec2(0.):s.w<.5?vec2(1.,0.):vec2(0.,1.);
    float have=dot(C,role); if(dot(P,role)*(1.-have)<.02&&(1.-dot(P,C))*R<.03) continue; vec2 uv=c.xy/c.z; float b=border(uv,mo.y); if(b<=0.) continue;
    float v=sky?1.:vis(uv,s.x,c.z); if(v<=0.) continue;
    vec3 eye=vec3(uKE[i].x+mo.x,uKE[i].yz); float g=abs(dot(n,normalize(eye-w))); g=drop?1.:(abs(n.z)>.7?smoothstep(.012,.06,g):smoothstep(.10,.28,g))*(.25+.75*min(1.,g*2.5)); if(g<=0.) continue; int k=int(s.x); vec3 cl; vec2 m=look(uv,k,sky?255:id,cl); float t=mix(clamp((m.x-.12)/.88,0.,1.),m.x<0.?(sky?0.:1.):smoothstep(.02,.06,m.x),mo.y); float a=smoothstep(.02,.22,v*g)*t*b; if(a<.003) continue;
    int pal=int(s.y); vec3 dx=vec3(dot(uK0[i].xyz,wx),dot(uK1[i].xyz,wx),dot(uK2[i].xyz,wx)),dy=vec3(dot(uK0[i].xyz,wy),dot(uK1[i].xyz,wy),dot(uK2[i].xyz,wy)); vec2 gx=(dx.xy-uv*dx.z)/c.z,gy=(dy.xy-uv*dy.z)/c.z; float cb=m.y*(1.-mo.y); vec3 S=cl; if(cb<.996) S=mix(textureGrad(uPic,vec3(uv,float(k)),gx,gy).rgb,cl,cb); bool em=mo.z>.5; vec3 pk=plan(em?P0.y:P0.x,pal); if(mixed) pk=(pk+plan(em?P1.y:P1.x,pal)+plan(em?P2.y:P2.x,pal)+plan(em?P3.y:P3.x,pal))*.25; float fk=drop?1.:FOG(c.z); vec3 Ek=mix(pk,mistOf(uv,pal),fk); vec3 r=S-Ek; if(mo.y<1.){ float q=smoothstep(1.4,.7,dot(r,r)/(kind>=1&&kind<=4?.55:par.y>.5&&!drop?.25:3.)); a*=mix(q,1.,mo.y); if(a<.003) continue; } float full=s.z>1.5?s.z-2.:s.z,fill=a*full*(mo.z>.5?.02:1.); float l=dot(r,vec3(.3,.59,.11)); F+=(mo.w<.5?mix(vec3(clamp(l,-.10,.10))+(r-l)*.25,r,smoothstep(0.,.35,full)):r)*fill; V+=fill; R*=1.-a*min(1.,full*8.);
    a*=1.-have; C+=role*a; r*=a; A0+=r*role.x; A1+=r*role.y; }
  float need=1.-dot(P,C),cov=pic?0.:1.-need*R; vec3 res=pic?vec3(0.):A0*P.x+A1*P.y+F/V*(need*(1.-R));
  // where no painting shows this spot: the same colours with dry brush strokes
  vec3 fb=vec3(0.);
  if(cov<.995){ float nr=smoothstep(8.,3.,dist),br=(textureGrad(uBrush,bu,bx,by).b-.5)*mix(.9,.45,nr)+(textureGrad(uBrush,bu*2.7+.37,bx*2.7,by*2.7).b-.5)*.5; if(nr>0.) br+=(textureGrad(uBrush,bu*6.3+.71,bx*6.3,by*6.3).b-.5)*.6*nr; fb=vec3(br*uBr*(pic?.10:kind==6?.04:kind==7?.15:kind==9?.12:par.y>.5?.05:flr?.13:.22))*(1.-f*.85); if(kind==1&&!shade) fb-=vec3(.10,.10,.05)*max(jx,jy)*(1.-f); }
  vec3 c=mix(E+fb,Ep,cov)+res; if(w6>0.){ vec4 q=vec4(w,1.); vec3 k=vec3(dot(uC0,q),dot(uC1,q),dot(uC2,q)),dx=vec3(dot(uC0.xyz,wx),dot(uC1.xyz,wx),dot(uC2.xyz,wx)),dy=vec3(dot(uC0.xyz,wy),dot(uC1.xyz,wy),dot(uC2.xyz,wy)); vec2 t=k.xy/k.z; c=mix(c,textureGrad(uCloth,t,(dx.xy-t*dx.z)/k.z,(dy.xy-t*dy.z)/k.z).rgb,w6); } o0=vec4(clamp(c,0.,1.),1.)*come; o1=vec4(clamp(1.6/dist,0.,1.),0.,0.,1.);
}`;
const VS_FAR = `#version 300 es
out vec2 vT; void main(){ vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.); vT=p*.5+.5; gl_Position=vec4(p,1.,1.); }`;
// what the platform, its roof and the train hide for sure needs no paint behind it
const VS_HIDE = `#version 300 es
uniform vec3 uQ[4]; uniform vec4 uR0,uR1,uR2; void main(){ vec4 q=vec4(uQ[gl_VertexID],1.); float a=dot(uR0,q),b=dot(uR1,q),d=dot(uR2,q); gl_Position=vec4(2.*a-d,d-2.*b,-.9999*d,d); }`;
const VS_FULL = `#version 300 es
out vec2 vT; void main(){ vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.); vT=p*.5+.5; gl_Position=vec4(p,0.,1.); }`;
// the colour of the mist in every direction, small
const FS_NOW = COMMON + `
in vec2 vT; out vec4 o; uniform mat3 uInv; uniform vec4 uWinN;
void main(){ vec2 uv=vec2(vT.x,1.-vT.y); vec3 d=uInv*vec3(uv,1.); vec3 c=vec3(0.); for(int j=0;j<int(uPals);j++){ float w=uPal[j]; if(w<=0.) continue; vec3 q=vec3(dot(uK0[j].xyz,d),dot(uK1[j].xyz,d),dot(uK2[j].xyz,d)); q.z=max(q.z,.0001); vec2 t=q.xy/q.z; c+=w*mistOf(t,j); } o=vec4(c,1.); }`;
// the open mist behind everything, with the brush strokes of the paintings
const FS_SKY = COMMON + `
in vec2 vT; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; uniform mat3 uInv;
void main(){ vec2 uv=vec2(vT.x,1.-vT.y); vec3 d=uInv*vec3(uv,1.),dx=dFdx(d),dy=dFdy(d),E=texture(uNow,vT).rgb; vec3 A0=vec3(0.),A1=vec3(0.),F=vec3(0.); float V=1e-6,R=1.,th=texture(uBrush,uv*vec2(1.6,.9)).g,dis=smoothstep(th-.3,th+.3,uDis*1.6-.3); vec2 C=vec2(0.),P=vec2(1.-dis,dis);
  for(int i=0;i<${NS};i++){ vec4 s=uSlot[i],mo=uMore[i]; vec3 q=vec3(dot(uK0[i].xyz,d),dot(uK1[i].xyz,d),dot(uK2[i].xyz,d)); if(s.z<=0.||q.z<=0.) continue; vec2 role=s.w>1.5?vec2(0.):s.w<.5?vec2(1.,0.):vec2(0.,1.); float have=dot(C,role); if(dot(P,role)*(1.-have)<.02&&(1.-dot(P,C))*R<.03) continue; vec2 t=q.xy/q.z; float b=border(t,mo.y); if(b<=0.) continue; int k=int(s.x); vec3 cl; vec2 m=look(t,k,255,cl); float a=b*mix(clamp((m.x-.12)/.88,0.,1.),m.x<0.?0.:smoothstep(.02,.06,m.x),mo.y),cb=m.y*(1.-mo.y); if(a<.003) continue; vec3 ax_=vec3(dot(uK0[i].xyz,dx),dot(uK1[i].xyz,dx),dot(uK2[i].xyz,dx)),ay_=vec3(dot(uK0[i].xyz,dy),dot(uK1[i].xyz,dy),dot(uK2[i].xyz,dy)); vec3 r=mix(textureGrad(uPic,vec3(t,float(k)),(ax_.xy-t*ax_.z)/q.z,(ay_.xy-t*ay_.z)/q.z).rgb,cl,cb)-mistOf(t,int(s.y)); float full=s.z>1.5?s.z-2.:s.z,fill=a*full*(mo.z>.5?.02:1.); F+=r*fill; V+=fill; R*=1.-a*min(1.,full*8.); a*=1.-have; C+=role*a; r*=a; A0+=r*role.x; A1+=r*role.y; }
  float need=1.-dot(P,C);
  float br=texture(uBrush,uv*vec2(2.2,1.3)).b-.5; o0=vec4(E+br*.05*need*R+A0*P.x+A1*P.y+F/V*(need*(1.-R)),1.); o1=vec4(.004,0.,0.,1.); }`;
// ---------- Blur by depth ----------
// The eye is focused on the train. Near things stand in layers of their own (see draw). Each of those layers is blurred as a whole, simply and evenly, so its borders
// are always soft and clean. What stays in the main picture only gets a light softness, and a smear along the way when it moves. All sizes in pixels of the screen.
const REACH = `uniform vec4 uLens; uniform vec3 uMove;       // lens: focus (1/m), sharp zone (1/m), softness in front, softness behind.  move: ride, turn, softest allowed
vec2 reach(float v,bool far){ if(v<.01) return vec2(0.); float n=v/1.6-uLens.x,d=n<0.&&!far?0.:min(max(0.,abs(n)-uLens.y)*(n>0.?uLens.z:uLens.w),uMove.z),m=uMove.x*v+uMove.y*abs(n); return vec2(length(vec2(m,d)),d); }      // half width and half height
const vec2 PACK=vec2(255.,63.);`;
// the largest one in every tile of 16 x 16 pixels ...
const FS_TILE = `#version 300 es
precision highp float; out vec4 o; uniform sampler2D uV; uniform vec2 uPx; ${REACH}
void main(){ vec2 b=(gl_FragCoord.xy-.5)*16.,m=vec2(0.); for(int j=0;j<8;j++) for(int i=0;i<8;i++) m=max(m,reach(textureLod(uV,(b+vec2(i,j)*2.+1.)*uPx,0.).r,false)); o=vec4(m/PACK,0.,1.); }`;
// ... and the largest one that comes in from the tiles around
const FS_AROUND = `#version 300 es
precision highp float; out vec4 o; uniform sampler2D uV; const vec2 PACK=vec2(255.,63.);
void main(){ ivec2 c=ivec2(gl_FragCoord.xy),n=textureSize(uV,0)-1; vec2 m=vec2(0.); for(int j=-2;j<=2;j++) for(int i=-9;i<=9;i++){ vec2 r=texelFetch(uV,clamp(c+ivec2(i,j),ivec2(0),n),0).rg*PACK; if(r.x>float(abs(i)-1)*16.&&r.y>float(abs(j)-1)*16.) m=max(m,r); } o=vec4(m/PACK,0.,1.); }`;
// the light softness and the smear, at half size: points spread over a flat round spot, a little different in every pixel
const FS_SOFT = `#version 300 es
precision highp float; in vec2 vT; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; uniform sampler2D uL,uV,uAll; uniform vec2 uPx; ${REACH}
const int N=22;
void main(){ o0=vec4(0.); o1=vec4(0.); vec2 R=textureLod(uAll,vT,0.).rg*PACK; float al=textureLod(uL,vT,0.).a; if(al>.02) R=max(R,reach(textureLod(uV,vT,0.).r/max(al,.05),true)); float k=smoothstep(.5,1.7,R.x); if(k<=0.) return;
  float jit=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715)))),l=max(0.,log2(max(1.5*R.x/float(N),sqrt(3.1416*R.x*R.y/float(N))))+.2),w=0.; vec4 c=vec4(0.);
  for(int i=0;i<N;i++){ float t=(float(i)+jit)/float(N)*2.-1.,b=1.-t*t,h=fract(float(i)*.6180340+jit)*2.-1.,a=b*(1.-h*h); c+=textureLod(uL,vT+vec2(t,h*sqrt(b))*R*uPx,l)*a; w+=a; }
  o0=c/w*k; o1=vec4(k); }`;
// near layers: one plain, even blur, first across, then up and down
const FS_BLUR = `#version 300 es
precision highp float; in vec2 vT; out vec4 o; uniform sampler2D uL; uniform vec2 uStep; vec4 two(float k){ return textureLod(uL,vT+uStep*k,0.)+textureLod(uL,vT-uStep*k,0.); }
void main(){ o=(textureLod(uL,vT,0.)+two(1.)*.923+two(2.)*.726+two(3.)*.487+two(4.)*.278+two(5.)*.135+two(6.)*.056)/6.21; }`;
// puts a layer together: the hand-wobble of the drawing, the sharp picture and the soft one over it
const FS_POST = `#version 300 es
precision highp float; in vec2 vT; out vec4 o; uniform sampler2D uL,uSoft,uHow,uWob; uniform vec4 uCrop; uniform vec2 uPx; uniform float uWobA,uOne;
void main(){ vec2 st=vec2(vT.x,1.-vT.y),full=uCrop.xy+st*uCrop.zw,d=(texture(uWob,full).rg-.5)*12.,t=vT+vec2(d.x,-d.y)*uPx*uWobA,e=uPx*1.1; o=textureLod(uL,t,0.); float a=textureLod(uHow,t,0.).r;
  if(a>.002){ vec4 q=textureLod(uSoft,t+e,0.)+textureLod(uSoft,t-e,0.)+textureLod(uSoft,t+vec2(e.x,-e.y),0.)+textureLod(uSoft,t+vec2(-e.x,e.y),0.); a=textureLod(uHow,t+e,0.).r+textureLod(uHow,t-e,0.).r+textureLod(uHow,t+vec2(e.x,-e.y),0.).r+textureLod(uHow,t+vec2(-e.x,e.y),0.).r; o=q*.25+o*(1.-a*.25); } if(uOne>.5) o.a=1.; }`;
const FS_PUT = `#version 300 es
precision highp float; in vec2 vT; out vec4 o; uniform sampler2D uL,uWob; uniform vec4 uCrop; uniform vec2 uPx; uniform float uWobA;
void main(){ vec2 d=(textureLod(uWob,uCrop.xy+vec2(vT.x,1.-vT.y)*uCrop.zw,0.).rg-.5)*12.; o=textureLod(uL,vT+vec2(d.x,-d.y)*uPx*uWobA,0.); }`;
// painted mist, dust and streaks: pictures on black, so their brightness is also how much they cover
const VS_FX = `#version 300 es
layout(location=0) in vec4 aP; layout(location=1) in vec2 aT; layout(location=2) in vec4 aC; out vec2 vT; out vec4 vC; out float vD; void main(){ vT=aT; vC=aC; vD=aP.w; gl_Position=vec4(aP.x*2.-aP.w,aP.w-aP.y*2.,0.,aP.w); }`;
const FS_FX = `#version 300 es
precision highp float; in vec2 vT; in vec4 vC; in float vD; out vec4 o; uniform sampler2D uL,uV; uniform vec2 uRes,uSpan; uniform vec3 uEye; uniform mat3 uInv; uniform float uFront,uTrain;
void main(){ float k=1.; vec2 s=gl_FragCoord.xy/uRes;
  if(uFront>.5){ float v=texture(uV,s).r; k*=1.-smoothstep(1.03,1.14,(v-.002)*max(vD,1.6)/1.6); }
  if(uTrain>.5){ vec3 r=uInv*vec3(s.x,1.-s.y,1.); float q=(-.05-uEye.y)/r.y; vec3 h=uEye+r*q; if(q>0.&&h.x>uSpan.x&&h.x<uSpan.y&&h.z<4.1) k*=smoothstep(-1.5,1.5,q-vD); }
  vec3 c; float a; if(vT.x>1.5){ a=smoothstep(1.,.25,length(vT-vec2(3.))); c=vec3(a); } else { c=texture(uL,vT).rgb; a=max(c.r,max(c.g,c.b)); } o=vec4(c*vC.rgb,a)*vC.a*k; }`;
const TRAINMIST = `uniform sampler2D uNow; uniform vec2 uRes; vec4 mist(vec4 c,float d){ float f=1.-exp(-max(0.,d-25.)/13.); return vec4(mix(c.rgb,texture(uNow,gl_FragCoord.xy/uRes).rgb*c.a,f),c.a); }`;
// The approved pictures, exactly as they are at their own moments. Between two of them every point of the train slides along its real way from one picture to the next
// (flow.webp, measured on the 3D model of the train), so the turn has no steps.
const VS_PIC = `#version 300 es
precision highp float; precision highp int; uniform highp sampler2D uFlow; uniform vec3 uC[4],uP[4]; uniform vec4 uBox,uPart; uniform vec2 uGo; uniform float uAt; out vec2 vA,vB; out vec3 vP; const ivec2 GRID=ivec2(86,48);
vec2 cell(ivec2 c,int j){ c=clamp(c,ivec2(0),ivec2(171,95)); ivec3 b=ivec3(texelFetch(uFlow,c+ivec2(j%5*172,j/5*96),0).rgb*255.+.5); return vec2(b.r<<4|b.g>>4,(b.g&15)<<8|b.b)/4095.*128.-64.; }
vec2 flow(vec2 p,float at){ vec2 q=p*vec2(172.,96.)-.5,f=fract(q); ivec2 c=ivec2(floor(q)); float g=clamp(at/4.,0.,24.); int j=min(int(g),23); vec2 r=vec2(0.); for(int k=0;k<2;k++){ float w=k==0?float(j+1)-g:g-float(j); r+=w*mix(mix(cell(c,j+k),cell(c+ivec2(1,0),j+k),f.x),mix(cell(c+ivec2(0,1),j+k),cell(c+ivec2(1,1),j+k),f.x),f.y); } return r/vec2(2752.,1536.); }
vec2 follow(vec2 p,float go){ float at=uAt,d=sign(go),step=max(1.,abs(go)/8.); for(int i=0;i<8;i++){ float h=min(step,abs(go)-float(i)*step); if(h<=0.) break; p+=flow(p,at)*h*d; at+=h*d; } return p; }
void main(){ int n=gl_VertexID/6,k=gl_VertexID%6; k=k<3?k:k==3?2:k==4?1:3; vec2 t=mix(uPart.xy,uPart.zw,vec2(ivec2(n%GRID.x,n/GRID.x)+ivec2(k&1,k>>1))/vec2(GRID)); vA=follow(t,-uGo.x); vB=follow(t,uGo.y);
  vP=uP[0]+(uP[1]-uP[0])*t.x+(uP[2]-uP[0])*t.y; vec3 c=uC[0]+(uC[1]-uC[0])*t.x+(uC[2]-uC[0])*t.y; vec2 q=(c.xy-uBox.xy*c.z)/uBox.zw; gl_Position=vec4(q.x*2.-c.z,c.z-q.y*2.,0.,c.z); }`;
const FS_PIC = `#version 300 es
precision highp float; in vec2 vA,vB; in vec3 vP; out vec4 o; uniform sampler2D uL,uB; uniform vec4 uCutA,uCutB; uniform vec2 uGo; uniform vec3 uFar; ${TRAINMIST}
vec4 look(sampler2D s,vec2 p,vec4 cut){ p=(p-cut.xy)/(cut.zw-cut.xy); vec2 n=vec2(textureSize(s,0)),q=p*n,c=floor(q-.5)+.5,f=q-c,w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f),w=w1+w2,a=(c-1.)/n,b=(c+w2/w)/n,e=(c+2.)/n;
  vec4 r=textureLod(s,vec2(b.x,a.y),0.)*(w.x*w0.y)+textureLod(s,vec2(a.x,b.y),0.)*(w0.x*w.y)+textureLod(s,b,0.)*(w.x*w.y)+textureLod(s,vec2(e.x,b.y),0.)*(w3.x*w.y)+textureLod(s,vec2(b.x,e.y),0.)*(w.x*w3.y); r/=w.x*w0.y+w0.x*w.y+w.x*w.y+w3.x*w.y+w.x*w3.y; r=clamp(r,0.,1.); return vec4(min(r.rgb,r.a),r.a); }
void main(){ vec4 c; if(uGo.x+uGo.y<1e-4) c=look(uL,vA,uCutA); else { float k=uGo.x/(uGo.x+uGo.y),u=(1.-k)*step(0.,vA.x)+1e-5,v=k*step(0.,vB.x)+1e-5; c=(look(uL,vA,uCutA)*u+look(uB,vB,uCutB)*v)/(u+v); } o=mist(c,dot(uFar,vP)/vP.z); }`;
const VS_MODEL = `#version 300 es
precision highp float; precision highp int; uniform highp sampler2D uL; uniform int uN; flat out uvec2 o;
uint b(int k){ int i=k*uN+gl_VertexID,q=i/3,w=textureSize(uL,0).x; return uint(texelFetch(uL,ivec2(q%w,q/w),0)[i%3]*255.+.5); }
void main(){ o=uvec2(b(0)|b(1)<<8|b(2)<<16|b(3)<<24,b(4)|b(5)<<8|b(6)<<16|b(7)<<24); gl_Position=vec4(0.,0.,0.,1.); gl_PointSize=1.; }`;
const FS_NONE = `#version 300 es
precision mediump float; out vec4 c; void main(){ c=vec4(0.); }`;
const VS_COACH = `#version 300 es
layout(location=0) in vec4 aV; layout(location=1) in vec4 aS; layout(location=2) in vec2 aW; uniform vec4 uBox; out vec2 vT; out vec4 vS; out vec2 vW; void main(){ vT=aV.zw; vS=aS; vW=aW; vec2 q=(aV.xy-uBox.xy)/uBox.zw; gl_Position=vec4(q.x*2.-1.,1.-q.y*2.,0.,1.); }`;

// rear coaches. Next to the approved picture their paint takes over its colours, and right at its edge the picture's own ones (left.webp: exact above, smoothed below),
// so no line shows where one ends and the other starts
const FS_COACH = `#version 300 es
precision highp float; in vec2 vT; in vec4 vS; in vec2 vW; out vec4 o; uniform sampler2D uL,uLeft; uniform float uTurn,uJoin; ${TRAINMIST}
void main(){ vec4 c=texture(uL,vT); if(vW.x>.002){ vec2 e=vec2(vS.y,(uTurn*96.+.5)/194.); vec4 p=texture(uLeft,e+vec2(0.,.5)),q=textureLod(uL,vS.zw,2.); vec3 d=p.rgb-q.rgb; float k=vW.x*smoothstep(.9,.99,p.a)*smoothstep(.9,.99,q.a)*smoothstep(.42,.22,length(d))*smoothstep(.34,.12,length(c.rgb-q.rgb)); c.rgb=clamp(c.rgb+d*k,0.,1.); p=texture(uLeft,e); c.rgb=mix(c.rgb,p.rgb,smoothstep(-uJoin,-uJoin*.08,vS.x)*smoothstep(.9,.99,p.a)); } o=mist(vec4(c.rgb*c.a,c.a),vW.y); }`;

const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v)), mix=(a,b,t)=>a+(b-a)*t, ss=(a,b,t)=>{const u=clamp((t-a)/(b-a));return u*u*(3-2*u);};
const NEAR=.25,FAR=260,SIGMA=.5;      // first and last distance that is drawn (m);  width of the soft blur for a softness of 1
const KEYWIN=[[0,[-2120,-620,4950,2763]],[.45,[-1000,-520,4700,2623]],[1,[-500,-480,4300,2400]]];
export const windowAt=t=>{const i=t<.45?0:1,[a,A]=KEYWIN[i],[b,B]=KEYWIN[i+1],q=clamp((t-a)/(b-a));return A.map((v,k)=>mix(v,B[k],q));};

export class Station {
  constructor(gl){ this.gl=gl; this.VS=VS; }
  // programs: all are handed to the graphics card at once, so it can prepare them side by side while the pictures are still loading
  prog(v,f,out){ const gl=this.gl,p=gl.createProgram(),part=[[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]].map(([t,s])=>{ const h=gl.createShader(t); gl.shaderSource(h,s); gl.compileShader(h); gl.attachShader(p,h); return h; }); if(out) gl.transformFeedbackVaryings(p,[out],gl.INTERLEAVED_ATTRIBS); gl.linkProgram(p); return {p,part}; }
  check(q){ const gl=this.gl,{p,part}=q; if(!gl.getProgramParameter(p,gl.LINK_STATUS)) throw new Error(part.map(h=>gl.getShaderInfoLog(h)).join(' ')+gl.getProgramInfoLog(p)); q.u={}; const n=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS); for(let i=0;i<n;i++){ const name=gl.getActiveUniform(p,i).name; q.u[name.replace('[0]','')]=gl.getUniformLocation(p,name); } return q; }
  tex(img,{filter=0x2601,wrap=0x812F,mip=false}={}){ const gl=this.gl,t=gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D,t); gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,img); gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,mip?gl.LINEAR_MIPMAP_LINEAR:filter); gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,filter); gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,wrap); gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,wrap); if(mip) gl.generateMipmap(gl.TEXTURE_2D); return t; }
  // camera of the approved train at moment t, brought to a normal distance (same numbers as the painted layouts); x moves along the platform
  matrix(t,x=0){ const f=clamp(t)*96,i=Math.min(95,Math.floor(f)),a=this.cam[i],b=this.cam[i+1],k=f-i,M=a.map((v,n)=>mix(v,b[n],k)); const q=ss(.02,.8,t)/2604,Qw=718+(440-718)*(.62*ss(.02,.42,t)+.38*ss(.3,1,t)); [[0,1400],[1,Qw],[2,1]].forEach(([r,c])=>{ M[r*4+1]+=c*q; M[r*4+3]-=c*q*118; });
    const s=217*Math.hypot(M[8],M[9],M[10]),R=[0,1,2].map(r=>{ const [A,B,C,D]=M.slice(r*4,r*4+4); return [A*217/s,B*217/s,-C*217/s,(D+C*1262-A*217*x)/s]; }); return R; }
  view(t,x,win){ const R=this.matrix(t,x),[x0,y0,w,h]=win; const U=R[0].map((v,i)=>(v-x0*R[2][i])/w),V=R[1].map((v,i)=>(v-y0*R[2][i])/h); return {U,V,D:R[2]}; }
  static inv3(m){ const [a,b,c,d,e,f,g,h,i]=m,A=e*i-f*h,B=f*g-d*i,C=d*h-e*g,k=1/(a*A+b*B+c*C); return [A*k,(c*h-b*i)*k,(b*f-c*e)*k,B*k,(a*i-c*g)*k,(c*d-a*f)*k,C*k,(b*g-a*h)*k,(a*e-b*d)*k]; }
  static eye(v){ const m=Station.inv3([...v.U.slice(0,3),...v.V.slice(0,3),...v.D.slice(0,3)]),d=[-v.U[3],-v.V[3],-v.D[3]]; return [0,1,2].map(r=>m[r*3]*d[0]+m[r*3+1]*d[1]+m[r*3+2]*d[2]); }
  // the 3D model travels as a small lossless picture (all first bytes, all second bytes ...). The graphics card puts the bytes back in order:
  // 8 a point: position 3 x 16 bit, paint number, marks
  unpack(img,n){ const gl=this.gl,{p,u}=this.check(this.pModel),t=this.tex(img,{filter:gl.NEAREST}),b=gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER,b); gl.bufferData(gl.ARRAY_BUFFER,n*8,gl.STATIC_DRAW); gl.bindBuffer(gl.ARRAY_BUFFER,null);
    gl.useProgram(p); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D,t); gl.uniform1i(u.uL,0); gl.uniform1i(u.uN,n); gl.bindVertexArray(this.none); gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER,0,b); gl.enable(gl.RASTERIZER_DISCARD); gl.beginTransformFeedback(gl.POINTS); gl.drawArrays(gl.POINTS,0,n); gl.endTransformFeedback(); gl.disable(gl.RASTERIZER_DISCARD);
    gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER,0,null); gl.bindBuffer(gl.TRANSFORM_FEEDBACK_BUFFER,null); gl.deleteTexture(t); gl.deleteProgram(p); return b; }
  // The big program takes a graphics card a few seconds the very first time. So it is prepared while the pictures are still on their way: one tiny triangle, drawn into nowhere
  async warm(samples){ const gl=this.gl,x=gl.getExtension('KHR_parallel_shader_compile'),q=this.pScene; if(!x) return; while(!gl.isContextLost()&&!gl.getProgramParameter(q.p,x.COMPLETION_STATUS_KHR)) await new Promise(r=>setTimeout(r,20)); if(q.u||!this.open||gl.isContextLost()) return; const {u}=this.check(q);
    const f=gl.createFramebuffer(),v=gl.createVertexArray(),at=[gl.COLOR_ATTACHMENT0,gl.COLOR_ATTACHMENT1],R=[gl.RGBA8,gl.R8,gl.DEPTH_COMPONENT24].map((k,i)=>{ const r=gl.createRenderbuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER,f); gl.bindRenderbuffer(gl.RENDERBUFFER,r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER,Math.min(samples,gl.getParameter(gl.MAX_SAMPLES)),k,8,8); gl.framebufferRenderbuffer(gl.FRAMEBUFFER,at[i]??gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,r); return r; });
    gl.drawBuffers(at); gl.viewport(0,0,8,8); gl.useProgram(q.p); PICS.forEach((n,i)=>u[n]!==undefined&&gl.uniform1i(u[n],i)); gl.bindVertexArray(v); gl.vertexAttribI4ui(1,0,0,0,0); gl.drawArrays(gl.TRIANGLES,0,3); gl.bindVertexArray(null); gl.bindFramebuffer(gl.FRAMEBUFFER,null); gl.bindRenderbuffer(gl.RENDERBUFFER,null); gl.deleteVertexArray(v); gl.deleteFramebuffer(f); R.forEach(r=>gl.deleteRenderbuffer(r)); gl.flush(); }
  async load(base,{small=false,shadow=2048,samples=4,get=u=>fetch(u),cuts}={}){
    const gl=this.gl,take=async(u,as)=>{ this.open=(this.open||0)+1; try{ return await (await get(base+u))[as](); } finally{ this.open--; } },J=u=>take(u,'json'),I=async u=>createImageBitmap(await take(u,'blob'),{premultiplyAlpha:'none',colorSpaceConversion:'none'}),sfx=small?'_s':''; gl.getExtension('KHR_parallel_shader_compile');
    this.pModel=this.prog(VS_MODEL,FS_NONE,'o'); this.pDepth=this.prog(VS,FS_DEPTH); this.pDepthCut=this.prog(VS,FS_DEPTHCUT); this.pScene=this.prog(VS,FS_SCENE); this.pNow=this.prog(VS_FULL,FS_NOW); this.pSky=this.prog(VS_FAR,FS_SKY); this.pHide=this.prog(VS_HIDE,FS_DEPTH); this.pPost=this.prog(VS_FULL,FS_POST); this.pTile=this.prog(VS_FULL,FS_TILE); this.pAround=this.prog(VS_FULL,FS_AROUND); this.pSoft=this.prog(VS_FULL,FS_SOFT); this.pBlur=this.prog(VS_FULL,FS_BLUR); this.pPut=this.prog(VS_FULL,FS_PUT); this.pFx=this.prog(VS_FX,FS_FX); this.pPic=this.prog(VS_PIC,FS_PIC); this.pCoach=this.prog(VS_COACH,FS_COACH); this.warm(samples).catch(()=>{});
    const S=await J('scene.json'),[signs,geo,mist,wob,brush,sign,aux,clean,cj,coach,fx,fxr,cloth,flow,left,cut,...pics]=await Promise.all([J('signs.json'),I('model.webp'),I('mist.png'),I('wobble.png'),I('brush.webp'),I('signs.webp'),I('aux.webp'),I('clean.webp'),J('coach.json'),I('coach.webp'),I('fx.webp'),J('fx.json'),I('cloth.webp'),I('flow.webp'),I('left.webp'),J('train.json').then(c=>{ this.cuts=c.cut; cuts&&cuts(); }),...S.views.map(v=>I(v.name.toLowerCase()+sfx+'.webp'))]);
    this.S=S; this.cam=S.cam; this.none=gl.createVertexArray(); const b=this.unpack(geo,S.count),vao=gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER,b); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0,4,gl.UNSIGNED_SHORT,true,8,0); gl.enableVertexAttribArray(1); gl.vertexAttribIPointer(1,2,gl.UNSIGNED_BYTE,8,6); gl.bindVertexArray(null); this.vao=vao;
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE);
    this.tMist=this.tex(mist); this.tWob=this.tex(wob); this.tBrush=this.tex(brush,{wrap:gl.REPEAT,mip:true}); { const an=gl.getExtension('EXT_texture_filter_anisotropic'); if(an) gl.texParameterf(gl.TEXTURE_2D,an.TEXTURE_MAX_ANISOTROPY_EXT,8); } this.tSign=this.tex(sign,{mip:true}); this.tAux=this.tex(aux,{filter:gl.NEAREST}); this.tClean=this.tex(clean,{filter:gl.NEAREST}); this.C=cj; this.tCoach=this.tex(coach,{mip:true}); { const an=gl.getExtension('EXT_texture_filter_anisotropic'); if(an) gl.texParameterf(gl.TEXTURE_2D,an.TEXTURE_MAX_ANISOTROPY_EXT,16); } this.tFx=this.tex(fx,{mip:true}); this.fx=fxr; this.tFlow=this.tex(flow,{filter:gl.NEAREST}); this.tLeft=this.tex(left); this.tCloth=this.tex(cloth,{mip:true}); gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.MIRRORED_REPEAT);
    const n=pics.length,W=pics[0].width,H=pics[0].height,pa=gl.createTexture(),A=gl.TEXTURE_2D_ARRAY; gl.bindTexture(A,pa); gl.texStorage3D(A,Math.floor(Math.log2(W))+1,gl.RGBA8,W,H,n); pics.forEach((p,i)=>{ gl.texSubImage3D(A,0,0,0,i,W,H,1,gl.RGBA,gl.UNSIGNED_BYTE,p); p.close&&p.close(); }); gl.generateMipmap(A); for(const [k,v] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]]) gl.texParameteri(A,k,v); const an=gl.getExtension('EXT_texture_filter_anisotropic'); if(an) gl.texParameterf(A,an.TEXTURE_MAX_ANISOTROPY_EXT,8); this.tPic=pa;
    const np=S.pals,T=new Float32Array(256*(2*np+2)*4); S.pri.forEach((c,i)=>c.forEach((v,j)=>T.set([...v,1],((np+2+j)*256+i)*4))); S.col.forEach((c,i)=>c.forEach((v,j)=>T.set([...v,1],(j*256+i)*4))); S.par.forEach((v,i)=>T.set(v,(np*256+i)*4)); Object.entries(S.pics).forEach(([i,k])=>T.set(signs[k],((np+1)*256+ +i)*4)); const tt=gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D,tt); gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA16F,256,2*np+2,0,gl.RGBA,gl.FLOAT,T); gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST); this.tTab=tt;
    for(const k in this) if(this[k]&&this[k].part&&!this[k].u) this.check(this[k]);
    // the cameras the pictures were painted from, and what each of them can see
    this.views=S.views.map(v=>({...v,...this.view(v.t,v.x||0,windowAt(v.t))})); this.views.forEach(v=>v.eye=Station.eye(v)); this.out=this.views.findIndex(v=>v.x>0); this.keys=[]; this.views.forEach((v,i)=>{ if(v.x) return; const k=this.keys.find(q=>q.t===v.t); k?k.v.push(i):this.keys.push({t:v.t,pal:v.pal,v:[i]}); }); this.keys.sort((a,b)=>a.t-b.t);
    const most=gl.getParameter(gl.MAX_TEXTURE_SIZE),D2=gl.TEXTURE_2D,st=gl.createTexture(); let sw=shadow,sh,cols,rows; for(;;sw=Math.round(sw*.8)){ sh=Math.round(sw*1536/2752); cols=Math.min(3,Math.floor(most/sw)); rows=Math.ceil(n/cols); if(cols&&rows*sh<=most) break; } this.shG=[cols,rows];      // all of them side by side in one picture
    gl.bindTexture(D2,st); gl.texStorage2D(D2,1,gl.DEPTH_COMPONENT24,cols*sw,rows*sh); for(const [k,v] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE],[gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE],[gl.TEXTURE_COMPARE_FUNC,gl.LEQUAL]]) gl.texParameteri(D2,k,v); this.tSh=st;
    const fb=gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER,fb); gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,D2,st,0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.clearDepth(1); gl.clear(gl.DEPTH_BUFFER_BIT); gl.useProgram(this.pDepth.p); const u=this.pDepth.u; gl.bindVertexArray(vao); gl.uniform3fv(u.uMin,S.min); gl.uniform3fv(u.uSize,S.size); gl.uniform1f(u.uFlip,-1); gl.uniform2f(u.uSpanD,NEAR,FAR);
    this.views.forEach((v,i)=>{ gl.viewport(i%cols*sw,Math.floor(i/cols)*sh,sw,sh); gl.uniform4fv(u.uR0,v.U); gl.uniform4fv(u.uR1,v.V); gl.uniform4fv(u.uR2,v.D); gl.uniform1ui(u.uHide,v.hide); (v.bare?S.bare:[[0,S.count]]).forEach(([a,n])=>gl.drawArrays(gl.TRIANGLES,a,n)); }); gl.bindFramebuffer(gl.FRAMEBUFFER,null); gl.deleteFramebuffer(fb);
  }
  // W, H: size of the page's canvas.  q: how fine the station is drawn (1 = as fine as the canvas)
  size(W,H,q=1,ms=4){ const gl=this.gl,w=Math.round(W*q),h=Math.round(H*q); if(this.W===W&&this.H===H&&this.w===w) return false; ms=Math.min(ms,gl.getParameter(gl.MAX_SAMPLES));
    if(this.made) this.made.forEach(([k,o])=>gl['delete'+k](o)); const made=this.made=[]; this.W=W; this.H=H; this.w=w; this.h=h; this.near=null;
    const keep=(kind,o)=>{ made.push([kind,o]); return o; }, T=(f,w,h,mip=0)=>{ const t=keep('Texture',gl.createTexture()); gl.bindTexture(gl.TEXTURE_2D,t); gl.texStorage2D(gl.TEXTURE_2D,mip?5:1,f,w,h); for(const [k,v] of [[gl.TEXTURE_MIN_FILTER,mip?gl.LINEAR_MIPMAP_LINEAR:gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D,k,v); return t; };
    const F=t=>{ const f=keep('Framebuffer',gl.createFramebuffer()); gl.bindFramebuffer(gl.FRAMEBUFFER,f); (t?[].concat(t):[]).forEach((t,i)=>gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0+i,gl.TEXTURE_2D,t,0)); return f; };
    const M=(w,h,...kinds)=>{ const f=F(),at=[gl.COLOR_ATTACHMENT0,gl.COLOR_ATTACHMENT1].slice(0,kinds.length); [...kinds,gl.DEPTH_COMPONENT24].forEach((k,i)=>{ const r=keep('Renderbuffer',gl.createRenderbuffer()); gl.bindRenderbuffer(gl.RENDERBUFFER,r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER,ms,k,w,h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER,at[i]??gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,r); }); gl.drawBuffers(at); return f; };
    const L=k=>{ const w=Math.round(this.w*k),h=Math.round(this.h*k),W2=Math.ceil(W/2),H2=Math.ceil(H/2),TW=Math.ceil(W/16),TH=Math.ceil(H/16),ms=M(w,h,gl.RGBA8,gl.R8),c=T(gl.RGBA8,w,h,1),v=T(gl.R8,w,h),s=T(gl.RGBA8,W2,H2),a=T(gl.R8,W2,H2),n1=T(gl.RG8,TW,TH),n2=T(gl.RG8,TW,TH),fs=F([s,a]); gl.drawBuffers([gl.COLOR_ATTACHMENT0,gl.COLOR_ATTACHMENT1]); return {ms,w,h,c,v,s,a,n1,n2,to:[F(c),F(v)],fs,f1:F(n1),f2:F(n2),W2,H2,TW,TH}; }; this.fb={b:L(.8),f:L(1)};      // the far side is out of focus anyway
    this.small=d=>{ const a=Math.max(8,Math.round(w/d)),b=Math.max(8,Math.round(h/d)),ms=M(a,b,gl.RGBA8),c=T(gl.RGBA8,a,b),e=T(gl.RGBA8,a,b),to=[F(c)]; return {ms,w:a,h:b,c,e,to,fe:F(e)}; };      // a near layer: coarser, since it gets blurred anyway
    if(!this.now){ const t=gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D,t); gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA8,160,90); for(const k of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D,k,gl.LINEAR); for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE); const f=gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER,f); gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0); this.now={t,f}; } return true; }
  // which paintings to look at for moment t and way x along the platform. own: 1 while the scene rests at the place of a painting (start, side view, end): there it is shown exactly as it is.  slot: [picture, light, how much it may fill gaps (+2: only behind the others of its role), role: 0 the painting before this moment, 1 the one after it, 2 another one]  more: [shift along the platform, how near we are to its own moment, empty platform, painted elsewhere]
  slots(t,x){ const own=this.own||0,K=this.keys,last=K[K.length-1],V=this.views,out={s:[],pal:[0,0,0,0],dis:0}; const put=(i,w,role,sh=0,near=0,own=0,second=0)=>{ if(this.only&&!this.only.includes(i)) return; if(this.far) near=0; if(w>0||role<2) out.s.push([[i,V[i].pal,Math.max(w,1e-4)+2*second,role],[sh,near,V[i].bare?1:0,own]]); };
    const far=this.out,X6=far>=0?V[far].x:1e9,LAST=37.5;      // V[far]: the open track, painted at its own place X6.  LAST: last shift at which the station still looks as in the paintings
    if(x>0&&x<LAST){ const b=x/7.5,m=Math.floor(b),d=b-m; out.dis=ss(.32,.68,d); out.pal[last.pal]=1; [0,1].forEach(r=>last.v.forEach(i=>put(i,clamp((1-Math.abs(d-r))*4),r,(m+r)*7.5,0,0,V[i].bare===(m+r>0)?0:1))); if(far>=0) put(far,1,2,0,0,1); }
    else if(x>0){ out.dis=ss(LAST+1,X6-3,x); out.pal[last.pal]=1; last.v.forEach(i=>put(i,1,0,LAST,0,0,V[i].bare?0:1)); if(far>=0) put(far,1,1,0,Math.abs(x-X6)<1e-4?own:0,1); }
    else { let i=0; while(i<K.length-2&&t>K[i+1].t) i++; const a=K[i],b=K[i+1],l=b.t-a.t,q=(t-a.t)/l; out.dis=ss(.30,.72,q); const p=ss(.10,.92,q); out.pal[a.pal]=1-p; out.pal[b.pal]+=p; const all=(k,r)=>k&&k.v.forEach(j=>put(j,clamp(1-Math.abs(t-k.t)/.45)**2,r,0,t===k.t&&!x?own:0,0,V[j].bare?1:0)); all(a,0); all(b,1); all(K[i+2],2); all(K[i-1],2); }
    // the one that counts most first, then the other neighbour, then those that only fill gaps
    const first=out.dis>.5?1:0,rank=([[,,w,r]])=>r===2?3-Math.min(w,.9)+(w>1.5?1:0):(r===first?0:1)+(w>1.5?2:0); out.s.sort((a,b)=>rank(a)-rank(b)); out.s.length=Math.min(out.s.length,NS); while(out.s.length<NS) out.s.push([[0,0,0,0],[0,0,0,0]]); return out; }
  common(pr,sl){ const gl=this.gl,u=pr.u; [this.tPic,this.tSh,this.tTab,this.tMist,this.now.t,this.tBrush,this.tSign,this.tAux,this.tClean].forEach((t,i)=>{ const n=PICS[i]; if(u[n]===undefined) return; gl.activeTexture(gl.TEXTURE0+i); gl.bindTexture(i?gl.TEXTURE_2D:gl.TEXTURE_2D_ARRAY,t); gl.uniform1i(u[n],i); }); if(u.uShG) gl.uniform2fv(u.uShG,this.shG); gl.activeTexture(gl.TEXTURE0);
    const v=sl.s.map(s=>this.views[s[0][0]]),q=sl.flat||(sl.flat={U:v.flatMap(q=>q.U),V:v.flatMap(q=>q.V),D:v.flatMap(q=>q.D),E:v.flatMap(q=>q.eye),S:sl.s.flatMap(s=>s[0]),M:sl.s.flatMap(s=>s[1])}); if(u.uK0) gl.uniform4fv(u.uK0,q.U); if(u.uK1) gl.uniform4fv(u.uK1,q.V); if(u.uK2) gl.uniform4fv(u.uK2,q.D); if(u.uKE) gl.uniform3fv(u.uKE,q.E); if(u.uSlot) gl.uniform4fv(u.uSlot,q.S); if(u.uMore) gl.uniform4fv(u.uMore,q.M); if(u.uPal) gl.uniform4fv(u.uPal,sl.pal); if(u.uDis) gl.uniform1f(u.uDis,sl.dis); if(u.uNP) gl.uniform1f(u.uNP,this.S.np); if(u.uPals) gl.uniform1f(u.uPals,this.S.pals); if(u.uGrid) gl.uniform2fv(u.uGrid,this.S.grid); }
  // crop: the part of the picture (0..1) that the screen shows.  hide: flat pieces behind which nothing can be seen.  lens: blur by depth, see ride.js
  draw(t,x,win,crop,hide,lens){ const gl=this.gl,S=this.S,w=[win[0]+crop[0]*win[2],win[1]+crop[1]*win[3],win[2]*crop[2],win[3]*crop[3]],cur=this.view(t,x,w),sl=this.slots(t,x),inv=Station.inv3([...cur.U.slice(0,3),...cur.V.slice(0,3),...cur.D.slice(0,3)]),eye=Station.eye(cur),im=[inv[0],inv[3],inv[6],inv[1],inv[4],inv[7],inv[2],inv[5],inv[8]]; this.cur=cur; this.win=w; this.crop=crop; this.eyeNow=eye; this.imNow=im;
    { const D=cur.D,f=this.farNow=[D[0]/217,-D[2]/217,D[0]*x+D[2]*1262/217+D[3]]; this.focus=1/(f[0]*2400+f[1]*830+f[2]); }      // distance of a point of the train's side: far*(x,z,1)
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(this.none); gl.bindFramebuffer(gl.FRAMEBUFFER,this.now.f); gl.viewport(0,0,160,90); gl.useProgram(this.pNow.p); { const s0={...sl,flat:null,s:Array.from({length:NS},(_,j)=>[[j<this.S.pals?this.keys.find(k=>k.pal===j).v[0]:0,0,1,0],[0,0,0,0]])}; this.common(this.pNow,s0); } gl.uniformMatrix3fv(this.pNow.u.uInv,false,im); gl.drawArrays(gl.TRIANGLES,0,3);
    const mark=this.hide!==undefined?this.hide:(eye[1]>-9.45&&x<=0?0:4)|(x>0||t>.9?0:8|16),black=k=>gl.colorMask(k,k,k,k);
    const use=(pr,o,L)=>{ const u=pr.u; gl.useProgram(pr.p); if(pr.of!==cur){ pr.of=cur; gl.uniform3fv(u.uMin,S.min); gl.uniform3fv(u.uSize,S.size); gl.uniform4fv(u.uR0,cur.U); gl.uniform4fv(u.uR1,cur.V); gl.uniform4fv(u.uR2,cur.D); gl.uniform1f(u.uFlip,1); gl.uniform1ui(u.uHide,mark);
        if(u.uTab){ this.common(pr,sl); gl.uniform4fv(u.uNowR2,cur.D); gl.uniform1f(u.uBr,this.brush??1); gl.uniform3fv(u.uEyeN,eye); gl.uniform1f(u.uOut6,ss(36,50,x)); const c=this.views[this.out]||cur; gl.uniform4fv(u.uC0,c.U); gl.uniform4fv(u.uC1,c.V); gl.uniform4fv(u.uC2,c.D); gl.activeTexture(gl.TEXTURE9); gl.bindTexture(gl.TEXTURE_2D,this.tCloth); gl.uniform1i(u.uCloth,9); gl.activeTexture(gl.TEXTURE0); } }
      gl.uniform2f(u.uSpanD,o.near||NEAR,o.far||FAR); if(u.uRes) gl.uniform2f(u.uRes,L.w,L.h); if(u.uCome) gl.uniform2fv(u.uCome,o.come||[-2,-1]); if(u.uOut) gl.uniform2fv(u.uOut,o.out||[0,0]); };
    // n points of the model from a on: first only their distances, then their paint, where nothing stands in front of it
    const part=(L,a,n,o={})=>{ gl.bindVertexArray(this.vao); black(false); use(o.out?this.pDepthCut:this.pDepth,o,L); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1,2); gl.drawArrays(gl.TRIANGLES,a,n); gl.disable(gl.POLYGON_OFFSET_FILL); black(true); use(this.pScene,o,L); if(o.out) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); gl.drawArrays(gl.TRIANGLES,a,n); gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE); };
    const begin=(L,c=[0,0,0])=>{ gl.bindFramebuffer(gl.FRAMEBUFFER,L.ms); gl.viewport(0,0,L.w,L.h); gl.clearColor(...c,0); gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); };
    const end=L=>{ gl.bindFramebuffer(gl.READ_FRAMEBUFFER,L.ms); L.to.forEach((f,i)=>{ gl.readBuffer(gl.COLOR_ATTACHMENT0+i); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,f); gl.blitFramebuffer(0,0,L.w,L.h,0,0,L.w,L.h,gl.COLOR_BUFFER_BIT,gl.NEAREST); }); gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER,[...L.to.map((_,i)=>gl.COLOR_ATTACHMENT0+i),gl.DEPTH_ATTACHMENT]); };
    // the far side
    const {b,f}=this.fb; begin(b,this.air); if(hide){ const u=this.pHide.u; black(false); gl.useProgram(this.pHide.p); gl.uniform4fv(u.uR0,cur.U); gl.uniform4fv(u.uR1,cur.V); gl.uniform4fv(u.uR2,cur.D); gl.bindVertexArray(this.none); hide.forEach(q=>{ gl.uniform3fv(u.uQ,q); gl.drawArrays(gl.TRIANGLE_STRIP,0,4); }); black(true); }
    part(b,S.front,S.count-S.front); gl.useProgram(this.pSky.p); this.common(this.pSky,sl); gl.uniformMatrix3fv(this.pSky.u.uInv,false,im); gl.bindVertexArray(this.none); gl.drawArrays(gl.TRIANGLES,0,3); end(b);
    // our platform. A thing that comes nearer goes over into the next softer layer: it comes in there first, and only then leaves its old one, so nothing jumps and nothing is missing
    const k=this.W/(1920*crop[2]),st=lens.steps,near=r=>this.focus+lens.zone+r/lens.front,out=i=>st[i]?[near(st[i]*1.06),near(st[i]*1.25)]:null; if(!this.near) this.near=st.slice(1).map(r=>this.small(clamp(SIGMA*r*k*this.w/this.W/1.3,1,4)));
    const slices=(L,o,rest)=>{ if(!o) return part(L,0,S.front,rest); gl.depthRange(0,.1); part(L,0,S.front,{near:1/o[1],far:1/o[0],out:o}); gl.depthRange(.1,1); part(L,0,S.front,{...rest,near:1/o[0]}); gl.depthRange(0,1); };      // what is just leaving, and the rest
    begin(f); slices(f,out(1),{}); end(f);
    this.near.forEach((L,i)=>{ const come=[near(st[i]),near(st[i+1])],o=out(i+2); L.at=come[1]; L.from=(come[0]+come[1])/2; begin(L); slices(L,o,{far:1/come[0],come}); end(L); });
    gl.bindFramebuffer(gl.FRAMEBUFFER,null); gl.disable(gl.DEPTH_TEST); }
  // the blur.  lens: { zone, front, back, steps: see ride.js;  run, turn: smear while the train runs or the camera turns } in pixels of a 1920 wide page
  finish(lens){ const gl=this.gl,W=this.W,H=this.H,k=W/(1920*this.crop[2]); gl.disable(gl.BLEND); gl.bindVertexArray(this.none); gl.activeTexture(gl.TEXTURE0);
    const step=(pr,f,w,h,tx,l)=>{ const u=pr.u; gl.bindFramebuffer(gl.FRAMEBUFFER,f); gl.viewport(0,0,w,h); gl.useProgram(pr.p); tx.forEach(([t,n],i)=>{ gl.activeTexture(gl.TEXTURE0+i); gl.bindTexture(gl.TEXTURE_2D,t); gl.uniform1i(u[n],i); }); gl.activeTexture(gl.TEXTURE0); if(u.uPx) gl.uniform2f(u.uPx,1/W,1/H); if(u.uLens){ gl.uniform4f(u.uLens,this.focus,lens.zone,lens.front*k,lens.back*k); gl.uniform3f(u.uMove,(lens.run||0)*k,(lens.turn||0)*k,Math.min(l*k,62)); } gl.drawArrays(gl.TRIANGLES,0,3); };
    for(const [L,most] of [[this.fb.b,lens.steps[lens.steps.length-1]],[this.fb.f,lens.steps[0]]]){ gl.bindTexture(gl.TEXTURE_2D,L.c); gl.generateMipmap(gl.TEXTURE_2D); step(this.pTile,L.f1,L.TW,L.TH,[[L.v,'uV']],most); step(this.pAround,L.f2,L.TW,L.TH,[[L.n1,'uV']]); step(this.pSoft,L.fs,L.W2,L.H2,[[L.c,'uL'],[L.v,'uV'],[L.n2,'uAll']],Math.max(most,5)); }
    this.near.forEach((L,i)=>{ const soft=SIGMA*lens.steps[i+1]*k,move=SIGMA*((lens.run||0)*L.at*1.6+(lens.turn||0)*(L.at-this.focus))*k,wide=Math.hypot(soft,move),t=wide/W*L.w,u=this.pBlur.u; gl.useProgram(this.pBlur.p); gl.viewport(0,0,L.w,L.h); gl.uniform1i(u.uL,0);
      const go=[...(t>14?[.943,.314,.105]:t>3.7?[.95,.312]:[1]).map(q=>[q*wide*.4/W,0]),[0,soft*.4/H]]; let a=L.c,b=L.e,f=L.to[0],g=L.fe; for(const [x,y] of go){ gl.bindFramebuffer(gl.FRAMEBUFFER,g); gl.bindTexture(gl.TEXTURE_2D,a); gl.uniform2f(u.uStep,x,y); gl.drawArrays(gl.TRIANGLES,0,3); [a,b]=[b,a]; [f,g]=[g,f]; } L.done=a; }); }
  // lays a finished layer on the page: 'b' far side, 'f' our platform, 0 1 2 the near layers
  put(which){ const gl=this.gl,L=this.fb[which]||this.near[which],pr=this.fb[which]?this.pPost:this.pPut,u=pr.u,c=this.crop; gl.bindFramebuffer(gl.FRAMEBUFFER,null); gl.viewport(0,0,this.W,this.H); gl.useProgram(pr.p); (this.fb[which]?[[L.c,'uL'],[L.s,'uSoft'],[L.a,'uHow'],[this.tWob,'uWob']]:[[L.done,'uL'],[this.tWob,'uWob']]).forEach(([t,n],i)=>{ gl.activeTexture(gl.TEXTURE0+i); gl.bindTexture(gl.TEXTURE_2D,t); gl.uniform1i(u[n],i); }); gl.activeTexture(gl.TEXTURE0); gl.uniform2f(u.uPx,1/this.W,1/this.H); gl.uniform4fv(u.uCrop,c); gl.uniform1f(u.uWobA,this.W/(2752*c[2])*(this.wob??1)); if(u.uOne) gl.uniform1f(u.uOne,which==='b'?1:0);
    if(which==='b') gl.disable(gl.BLEND); else { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA); } gl.bindVertexArray(this.none); gl.drawArrays(gl.TRIANGLES,0,3); gl.disable(gl.BLEND); }
  // painted mist and dust, standing in the station and always facing the eye.  each: {p:[x,y,z] m, w, h (m), r:[u0,v0,u1,v1, how much bigger the board is than the thing on it], c:[r,g,b], a, turn, mirror}
  sprites(list,front=0,train=null){ if(!list.length) return; const gl=this.gl,{U,V,D}=this.cur,l=Math.hypot(D[0],D[1]); let rx=-D[1]/l,ry=D[0]/l; if(U[0]*rx+U[1]*ry<0){ rx=-rx; ry=-ry; } const ur=U[0]*rx+U[1]*ry,vr=V[0]*rx+V[1]*ry,dr=D[0]*rx+D[1]*ry; if(!this.xa||this.xa.length<list.length*60) this.xa=new Float32Array(Math.max(list.length*60,48000)); const A=this.xa; let n=0;
    for(const s of list){ const [x,y,z]=s.p,cu=U[0]*x+U[1]*y+U[2]*z+U[3],cv=V[0]*x+V[1]*y+V[2]*z+V[3],cd=D[0]*x+D[1]*y+D[2]*z+D[3],sw=s.w*(s.r?.[4]??1),sh=s.h*(s.r?.[5]??1),m=(sw+sh)/cd; if(cd<.6||cu/cd<-m||cu/cd>1+m||cv/cd<-m||cv/cd>1+m) continue; const ct=Math.cos(s.turn||0),st=Math.sin(s.turn||0),r=s.r,c=s.c,al=s.a;
      for(let q=0;q<6;q++){ const k=q<3?q:q===3?2:q===4?1:3,i=(k&1)-.5,j=k<2?.5:-.5,e=i*sw*ct-j*sh*st,h=i*sw*st+j*sh*ct,t=s.mirror?.5-i:.5+i; A[n]=cu+e*ur+h*U[2]; A[n+1]=cv+e*vr+h*V[2]; A[n+2]=0; A[n+3]=cd+e*dr+h*D[2]; if(r){ A[n+4]=r[0]+(r[2]-r[0])*t; A[n+5]=r[1]+(r[3]-r[1])*(.5-j); } else { A[n+4]=3+i*2; A[n+5]=3+j*2; } A[n+6]=c[0]; A[n+7]=c[1]; A[n+8]=c[2]; A[n+9]=al; n+=10; } }
    if(!n) return; if(!this.xb){ this.xb=gl.createBuffer(); this.xv=gl.createVertexArray(); gl.bindVertexArray(this.xv); gl.bindBuffer(gl.ARRAY_BUFFER,this.xb); [[0,4,0],[1,2,16],[2,4,24]].forEach(([i,k,o])=>{ gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i,k,gl.FLOAT,false,40,o); }); }
    gl.bindVertexArray(this.xv); gl.bindBuffer(gl.ARRAY_BUFFER,this.xb); gl.bufferData(gl.ARRAY_BUFFER,A.subarray(0,n),gl.DYNAMIC_DRAW); const u=this.pFx.u; gl.useProgram(this.pFx.p); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D,this.fb.f.v); gl.uniform1i(u.uV,1); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D,this.tFx); gl.uniform1i(u.uL,0); gl.uniform2f(u.uRes,this.W,this.H); gl.uniform1f(u.uFront,front); gl.uniform1f(u.uTrain,train?1:0); gl.uniform2fv(u.uSpan,train||[0,0]); gl.uniform3fv(u.uEye,this.eyeNow); gl.uniformMatrix3fv(u.uInv,false,this.imNow); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA); gl.drawArrays(gl.TRIANGLES,0,n/10); gl.disable(gl.BLEND); gl.bindVertexArray(null); }
  // the train at moment t, laid where it belongs, from the two approved pictures around that moment.  a, b: { tex, cut, i }, dx: way of the train, flip: mirrored, for the last car
  picture(a,b,t,dx=0,flip=0){ const gl=this.gl,u=this.pPic.u,w=this.win,N=this.side(t),I=Station.inv3(N),P=[[0,0],[2752,0],[0,1536],[2752,1536]].map(([X,Y])=>{ const p=[0,1,2].map(r=>I[r*3]*X+I[r*3+1]*Y+I[r*3+2]); if(flip) p[0]=flip*p[2]-p[0]; p[0]+=dx*p[2]; return p; }),c=P.flatMap(p=>[0,1,2].map(r=>N[r*3]*p[0]+N[r*3+1]*p[1]+N[r*3+2]*p[2])),at=clamp(t)*96;
    gl.useProgram(this.pPic.p); this.bind(u,a.tex); [[b.tex,'uB'],[this.tFlow,'uFlow']].forEach(([x,n],i)=>{ gl.activeTexture(gl.TEXTURE3+i); gl.bindTexture(gl.TEXTURE_2D,x); gl.uniform1i(u[n],3+i); }); gl.activeTexture(gl.TEXTURE0); gl.uniform4fv(u.uCutA,a.cut); gl.uniform4fv(u.uCutB,b.cut); gl.uniform4fv(u.uPart,a.cut.map((v,i)=>i<2?Math.min(v,b.cut[i]):Math.max(v,b.cut[i]))); gl.uniform1f(u.uAt,at); gl.uniform2f(u.uGo,clamp(at-a.i,0,8),b===a?0:clamp(b.i-at,0,8));
    gl.uniform3fv(u.uC,c); gl.uniform3fv(u.uP,P.flat()); gl.uniform3fv(u.uFar,this.farNow); gl.uniform4fv(u.uBox,w); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA); gl.bindVertexArray(this.none); gl.drawArrays(gl.TRIANGLES,0,86*48*6); gl.disable(gl.BLEND); }
  bind(u,tex){ const gl=this.gl; gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D,this.now.t); gl.uniform1i(u.uNow,2); gl.uniform2f(u.uRes,this.W,this.H); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D,tex); gl.uniform1i(u.uL,0); }
  raw(t){ const f=clamp(t)*96,i=Math.min(95,Math.floor(f)),a=this.cam[i],b=this.cam[i+1],k=f-i; return a.map((v,n)=>mix(v,b[n],k)); }
  side(t){ const m=this.raw(t); return [m[0],m[2],m[3],m[4],m[6],m[7],m[8],m[10],m[11]]; }       // plane of the train's side: (x, z, 1) -> picture
  // the coaches behind the first one: a flat painting bent over the outline of the coach, seen by the train's own camera
  coaches(t,dx=0,count=6,tail=0){ const gl=this.gl,C=this.C,m=this.raw(t),fa=this.farNow,e=1-ss(0,1,t),nz=C.z.length,nx=C.res[0].length,N=20,MOST=9;
    if(!this.cb){ const Ix=new Uint16Array(MOST*N*(nz-1)*6); let n=0; for(let s=0;s<MOST;s++) for(let i=0;i<N;i++) for(let k=0;k<nz-1;k++){ const a=(s*(N+1)+i)*nz+k,b=a+nz; Ix.set([a,b,a+1,a+1,b,b+1],n); n+=6; }
      this.cr=Float32Array.from(C.res.flat(2)); this.ca=new Float32Array(MOST*(N+1)*nz*10); this.ce=new Float32Array(nz); this.cb=gl.createBuffer(); this.cv=gl.createVertexArray(); gl.bindVertexArray(this.cv); gl.bindBuffer(gl.ARRAY_BUFFER,this.cb); gl.bufferData(gl.ARRAY_BUFFER,this.ca.byteLength,gl.DYNAMIC_DRAW); [[0,4,0],[1,4,16],[2,2,32]].forEach(([i,k,o])=>{ gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i,k,gl.FLOAT,false,40,o); }); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,Ix,gl.STATIC_DRAW); }
    const R=this.cr,V=this.ca,E=this.ce,f=clamp(t)*96,li=Math.min(95,Math.floor(f)),lk=f-li,lift=mix(C.lift[li],C.lift[li+1],lk),L=mix(C.left[li],C.left[li+1],lk),W=1-ss(.30,.60,t); let dg=0,df=0; const dev=x=>{ const d=C.dev; let i=0; while(i<d.length-2&&x>d[i+1][0]) i++; const k=clamp((x-d[i][0])/(d[i+1][0]-d[i][0])); dg=mix(d[i][1],d[i+1][1],k)-494.5; df=mix(d[i][2],d[i+1][2],k)-1021; };
    dev(Math.min(L,40)); const eG=mix(C.need[li][0],C.need[li+1][0],lk)-494.5-W*dg,eF=mix(C.need[li][1],C.need[li+1][1],lk)-1021-W*df;
    // where the approved picture ends on the left: in the first car, or in one of the coaches (seen from the front)
    const sOff=L>C.gap?0:-C.len*Math.floor((C.gap-L)/C.len),sAt=Math.min(L-sOff,C.tx1-20),far=300+4200*ss(0,-2200,L),tw=1/(C.tx1-C.tx0),th=1/(C.tz1-C.tz0); let o=0;
    // one cut through a coach: 22 points around its outline
    const slice=(xt,off,flip,go,edge)=>{ const x=xt+off,g=Math.exp(-Math.max(0,L-x)/500); dev(Math.min(x,40)); const G=494.5+W*dg+eG*g,F=1021+W*df+eF*g,X=(flip?flip-x:x)+go,q=clamp((x-C.rx0)/C.rstep,0,nx-1.001),qi=Math.floor(q),qk=q-qi,wt=ss(L-far,L-10,x);
      for(let k=0;k<nz;k++){ const z=G+(C.z[k]-494.5)*(F-G)/526.5-lift*clamp((494.5-C.z[k])/130),y=C.y[k],c=m[8]*X+m[9]*y+m[10]*z+m[11],r=(k*nx+qi)*2,py=(m[4]*X+m[5]*y+m[6]*z+m[7])/c+e*mix(R[r+1],R[r+3],qk); if(edge){ E[k]=py/1536; continue; } const v=(C.z[k]-C.tz0)*th;
        V[o]=c>1e-4?(m[0]*X+m[1]*y+m[2]*z+m[3])/c+e*mix(R[r],R[r+2],qk):-1e5; V[o+1]=py; V[o+2]=(xt-C.tx0)*tw; V[o+3]=v; V[o+4]=x-L; V[o+5]=E[k]; V[o+6]=(sAt+7-C.tx0)*tw; V[o+7]=v; V[o+8]=wt; V[o+9]=fa[0]*X+fa[1]*z+fa[2]; o+=10; } };
    slice(sAt,sOff,0,0,true); let strips=0; const strip=(x0,x1,off,flip=0)=>{ for(let i=0;i<=N;i++) slice(mix(x0,x1,i/N),off,flip,dx,false); strips++; };
    if(tail) strip(C.gap,Math.min(L+14,C.tx1-2),0,2*C.gap-count*C.len); for(let k=count;k>=1;k--) strip(C.gap-C.len,C.gap,-(k-1)*C.len); if(L>C.gap) strip(C.gap,Math.min(L+14,C.tx1-2),0);
    gl.bindVertexArray(this.cv); gl.bindBuffer(gl.ARRAY_BUFFER,this.cb); gl.bufferSubData(gl.ARRAY_BUFFER,0,V,0,o); const u=this.pCoach.u; gl.useProgram(this.pCoach.p); this.bind(u,this.tCoach); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D,this.tLeft); gl.uniform1i(u.uLeft,1); gl.activeTexture(gl.TEXTURE0); gl.uniform1f(u.uTurn,clamp(t)); { const X=x=>(m[0]*x+m[2]*760+m[3])/(m[8]*x+m[10]*760+m[11]); gl.uniform1f(u.uJoin,clamp(400/(X(L)-X(L-10)),20,400)); } gl.uniform4fv(u.uBox,this.win); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA); gl.drawElements(gl.TRIANGLES,strips*N*(nz-1)*6,gl.UNSIGNED_SHORT,0); gl.disable(gl.BLEND); gl.bindVertexArray(null); }
}
