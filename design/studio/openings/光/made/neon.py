import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter as G, map_coordinates
rng=np.random.default_rng(3); W,H=1170,2532; S=3
rd=lambda f:np.asarray(Image.open(f).convert('L').resize((W,H),Image.LANCZOS)).astype(float)/255
alb=rd('alley.webp')**1.5; fig=rd('figure.webp')**1.5; fm=rd('figmask.webp')
L=Image.open('art/hikari.webp').convert('RGBA').split()[3]; w=250*S; L=L.resize((w,round(L.height*w/L.width)),Image.LANCZOS)
m=np.zeros((H,W)); y0,x0=118*S,72*S; l=np.asarray(L).astype(float)/255; m[y0:y0+l.shape[0],x0:x0+w]=l
bottom=y0+l.shape[0]
soft=G(m,3); edge=np.clip(G(m,2)-G(m,13)*.92,0,1); core=np.clip(m*.55+edge*2.2,0,1.6)
def blur(a,s): k=max(1,int(s//8)); b=G(a[::k,::k],s/k); yy,xx=np.mgrid[0:H,0:W]; return map_coordinates(b,[yy/k,xx/k],order=1,mode='nearest')
glow=1.0*blur(m,22)+1.3*blur(m,70)+3.0*blur(m,190)+6.5*blur(m,520)
pink=np.array([1.,.16,.42]); hot=np.array([1.,.78,.80]); teal=np.array([.05,.42,.50])
yv,xv=np.mgrid[0:H,0:W]; fog=np.exp(-((yv-500*S)/(105*S))**2-((xv-195*S)/(150*S))**2); amb=.16+.55*fog; base=alb+rng.normal(0,.012,(H,W))
img=(base*glow*1.55)[...,None]*pink+(alb*amb)[...,None]*teal*2.2
haze=blur(m,300)*.55+blur(m,90)*.30; img+=(fog*.17)[...,None]*np.array([.10,.62,.72]); img+=haze[...,None]*pink
# the figure stands against the light: dark, with the light on its edges
rim=np.clip(fm-G(fm,7),0,1); img=img*(1-fm[...,None])+(fm*(fig*.10))[...,None]*teal+(rim*(glow*3.4+.25))[...,None]*(pink*.8+hot*.2)
img+=(m*1.0)[...,None]*pink*.95+np.clip(core-.25,0,2)[...,None]*hot*.9
# wet ground: the scene again, upside down, torn by ripples
gy=545*S; yy,xx=np.mgrid[gy:H,0:W].astype(float); d=(yy-gy)
wob=G(rng.normal(0,1,(H-gy,W)),(3,60)); wob/=wob.std(); wob2=G(rng.normal(0,1,(H-gy,W)),(10,160)); wob2/=wob2.std()
src=np.clip(gy-(d+wob*7)*2.15,0,H-1); sx=np.clip(xx+(wob*7+wob2*16)*(.3+d/400),0,W-1)
ref=np.stack([map_coordinates(G(img[...,c],(9,2)),[src,sx],order=1) for c in range(3)],-1)
n0=G(rng.normal(0,1,(H-gy,W)),(20,130)); pud=np.clip(n0/n0.std()*.45+.72,.16,1.1); persp=np.clip(1.25-np.abs(xx-W/2)/(W*.17+d*.95),0,1)**.5*np.clip(d/90,0,1)
img[gy:]=img[gy:]*(1-.45*np.clip(d/(70*S),0,1))[...,None]+ref*(pud*persp*1.0)[...,None]*(1-fm[gy:][...,None])
# rain, seen only where the light reaches
r=np.zeros((H,W)); n=1500; X=rng.integers(0,W,n); Y=rng.integers(-200,H,n); ln=rng.integers(40,150,n); a=rng.uniform(.15,1,n)
for x,y,k,v in zip(X,Y,ln,a):
    t=np.arange(k); ry=y+t; rx=(x-t*.09).astype(int); ok=(ry>=0)&(ry<H)&(rx>=0)&(rx<W); r[ry[ok],rx[ok]]+=v*np.sin(np.pi*t[ok]/k)
r=G(r,(1,.8)); img+=(r*np.clip(glow,0,1.2)*.95)[...,None]*(pink*.6+hot*.4)+(r*.05)[...,None]*teal
img=1-np.exp(-1.55*img); lum=img.mean(2,keepdims=True); img=np.clip(img,0,1)
o=img.copy(); o[:,2:,0]=img[:,:-2,0]; o[:,:-2,2]=img[:,2:,2]; img=o
img*=(1-.05*(np.arange(H)%6<2))[:,None,None]; img+=rng.normal(0,.013,(H,W,1)); fade=np.clip((np.arange(H)-705*S)/(80*S),0,1)[:,None,None]; img=img*(1-fade*.8)
Image.fromarray((img.clip(0,1)*255).astype('uint8')).save('art/alley-neon.webp',quality=90,method=5)
