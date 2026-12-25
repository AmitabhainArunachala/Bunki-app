"""An alley drawn from nothing: walls in perspective, a figure with an umbrella. Grey is how much light each thing throws back."""
import random; random.seed(7)
V=(195,470); out=[]
def P(side,z,h): return (195+side*175/z*1.35, 470-h/z)
def quad(side,z0,z1,h0,h1,f,extra=''): p=[P(side,z0,h0),P(side,z1,h0),P(side,z1,h1),P(side,z0,h1)]; out.append('<polygon points="'+' '.join(f'{x:.1f},{y:.1f}' for x,y in p)+f'" fill="{f}" {extra}/>')
g=lambda v:f'rgb({v},{v},{v})'
out.append('<rect width="390" height="844" fill="#101010"/>')
out.append('<polygon points="-60,844 450,844 450,700 215,480 175,480 -60,700" fill="#4a4a4a"/>')
for s in (-1,1):
    z=.8
    while z<9:
        w=random.uniform(.35,.8)*max(1,z*.6); top=random.choice([620,760,900,1100]); base=random.randint(66,120); quad(s,z,z+w,-150,top,g(base))
        for f in range(-20,int(top),92):
            n=2
            for k in range(n):
                a=z+w*(k+.18)/n; b=z+w*(k+.8)/n; r=random.random()
                quad(s,a,b,f+18,f+68,g(random.choice([26,34,44])))
                quad(s,a,b,f+14,f+18,g(min(255,base+70)))
                if r<.28: quad(s,a,(a+b)/2,f-8,f+14,g(165)); quad(s,a+.03,(a+b)/2-.03,f-3,f+9,g(70))
        quad(s,z+w*.02,z+w*.07,-150,top,g(180)); quad(s,z+w*.93,z+w*.99,-150,top,g(30))
        if random.random()<.75:
            h=random.randint(150,420); x0,y0=P(s,z+.1,h); L=175/z; d=26/z; out.append(f'<rect x="{x0-(d if s>0 else 0):.1f}" y="{y0:.1f}" width="{d:.1f}" height="{L:.1f}" fill="{g(random.choice([120,150,60]))}"/><rect x="{x0-(d if s>0 else 0)+d*.12:.1f}" y="{y0+d*.12:.1f}" width="{d*.76:.1f}" height="{L-d*.24:.1f}" fill="{g(40)}"/>')
        z+=w
for k in range(15):
    y0=random.randint(-10,330); y1=y0+random.randint(-60,60); s=random.randint(20,90); out.append(f'<path d="M0 {y0} Q195 {max(y0,y1)+s} 390 {y1}" fill="none" stroke="#888" stroke-width="{random.choice([.7,1,1.6])}"/>')
fig='<g transform="translate(196 548) scale(1.02)"><path d="M-46 0 Q-44 -44 2 -48 Q50 -44 52 0 Q38 -9 26 0 Q14 -9 2 0 Q-10 -9 -22 0 Q-34 -9 -46 0Z" fill="#9a9a9a"/><path d="M2 -52V22" stroke="#999" stroke-width="2"/><circle cx="-3" cy="14" r="10" fill="#555"/><path d="M-17 28 Q-3 20 12 28 L18 92 L-22 92Z" fill="#6d6d6d"/><path d="M-13 92L-12 128M8 92L7 128" stroke="#4a4a4a" stroke-width="8"/></g>'
svg=lambda body:f'<!doctype html><style>*{{margin:0}}body{{background:#000}}</style><svg width="390" height="844" viewBox="0 0 390 844">{body}</svg>'
open('alley.html','w').write(svg(''.join(out))); open('figure.html','w').write(svg(fig)); open('figmask.html','w').write(svg(fig.replace('#9a9a9a','#fff').replace('#999','#fff').replace('#555','#fff').replace('#6d6d6d','#fff').replace('#4a4a4a','#fff')))
