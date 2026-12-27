import random,math
random.seed(11)
W,H=1280,450;INK='#3b2a20';o=[]
a=o.append
def wavy(y,amp,seed,step=40):
    r=random.Random(seed);pts=[(x,y+r.uniform(-amp,amp)) for x in range(-40,W+81,step)]
    d=f'M{pts[0][0]},{pts[0][1]:.1f}'
    for (x0,y0),(x1,y1) in zip(pts,pts[1:]): d+=f' Q{x0},{y0:.1f} {(x0+x1)/2},{(y0+y1)/2:.1f}'
    return d+f' L{W+80},{pts[-1][1]:.1f}'
a(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" shape-rendering="crispEdges" role="img" aria-labelledby="t d"><title id="t">One lit path through a giant repository</title><desc id="d">A cutaway drawing. An engineer with a lantern stands on the ground. Below, hundreds of files are buried in the earth among dark rooms. One lit path leads through five rooms to a treasure chest.</desc>')
a('<defs><clipPath id="c"><rect width="1280" height="450"/></clipPath></defs><g clip-path="url(#c)">')
a(f'<rect width="{W}" height="{H}" fill="#cfe6ee"/>')
# sky
a('<circle cx="1150" cy="62" r="26" fill="#f2c14e" stroke="%s" stroke-width="2"/>'%INK)
for i in range(16):
    t=i*math.pi/8;l=43 if i%2 else 48
    a(f'<line x1="{1150+33*math.cos(t):.1f}" y1="{62+33*math.sin(t):.1f}" x2="{1150+l*math.cos(t):.1f}" y2="{62+l*math.sin(t):.1f}" stroke="{INK}" stroke-width="2" stroke-linecap="round"/>')
def cloud(x,y,s): a(f'<path transform="translate({x} {y}) scale({s})" d="M0,20 a14,14 0 0 1 12,-20 a20,20 0 0 1 36,-4 a15,15 0 0 1 22,14 a10,10 0 0 1 -2,20 h-58 a10,10 0 0 1 -10,-10z" fill="#fff" stroke="{INK}" stroke-width="{2/s:.2f}"/>')
cloud(288,34,.7);cloud(958,40,.8);cloud(1212,26,.45)
a(f'<path d="M-10,160 L60,98 L120,132 L206,66 L310,146 L352,122 L420,160z" fill="#a9c6c9" stroke="{INK}" stroke-width="2" stroke-linejoin="round"/><path d="M206,66 l-22,17 l12,5 l10,-7 l11,9 l11,-5z" fill="#ffffff" stroke="{INK}" stroke-width="1.5" stroke-linejoin="round"/>')
a(f'<path d="M860,170 Q970,96 1090,126 T1300,112 V176 H860z" fill="#c5dca8" stroke="{INK}" stroke-width="2"/>')
# strata
S=[(152,4,'#dfb877'),(250,7,'#c08c55'),(348,7,'#94624a')]
for i,(y,amp,c) in enumerate(S): a(f'<path d="{wavy(y,amp,i+3)} V{H+10} H-40z" fill="{c}" stroke="{INK}" stroke-width="{3 if i==0 else 1.6}"/>')
a(f'<path d="{wavy(152,4,3)}" fill="none" stroke="#7fa65a" stroke-width="9"/><path d="{wavy(148,4,3)}" fill="none" stroke="{INK}" stroke-width="2"/>')
# rooms
lit=[(100,188,146,72,'#cfe6cd'),(312,190,146,72,'#cfe0f7'),(524,254,186,90,'#fff0bf'),(752,344,184,90,'#cdebe6'),(1006,332,216,102,'#ffe2a0')]
dark=[(26,292,128,56),(212,300,116,54),(52,382,140,50),(262,386,116,48),(452,374,136,56),(560,182,104,48),(746,180,128,54),(946,178,112,58),(1130,188,112,54),(906,264,108,48),(1086,264,120,50)]
def ctr(r): return r[0]+r[2]/2,r[1]+r[3]/2
links=[(0,1),(0,2),(2,3),(3,4),(5,6),(6,7),(7,8),(7,9),(9,10),(8,10)]
def tun(p,q,w,c): (x0,y0),(x1,y1)=p,q; return f'<path d="M{x0},{y0} H{x1} V{y1}" fill="none" stroke="{c}" stroke-width="{w}" stroke-linejoin="round"/>'
for w,c in((19,INK),(15,'#5f4133')):
    for i,j in links: a(tun(ctr(dark[i]),ctr(dark[j]),w,c))
# lit tunnels
route=[(171,176),(171,267),(405,273),(405,273)]
paths=['M171,170 V262','M171,284 H405','M448,273 V356 H640','M640,380 H415 V480','M415,504 V596 H790']
paths=['M171,146 V240','M171,238 H380','M428,240 V322 H560','M680,322 H844 V380','M900,412 H1040']
for w,c in((32,INK),(27,'#f7e6b5')):
    for d in paths: a(f'<path d="{d}" fill="none" stroke="{c}" stroke-width="{w}" stroke-linejoin="round"/>')
# buried files
occ=[(x-16,y-16,w+32,h+32) for x,y,w,h in [r[:4] for r in lit]+dark]
import re
seg=[]
for d in paths:
    x=y=0
    for c,v in re.findall(r'([MHV])([\d.,]+)',d):
        nx,ny=x,y
        if c=='M': x,y=map(float,v.split(','));continue
        if c=='H': nx=float(v)
        else: ny=float(v)
        seg.append((min(x,nx)-30,min(y,ny)-30,abs(nx-x)+60,abs(ny-y)+60));x,y=nx,ny
for i,j in links:
    (x0,y0),(x1,y1)=ctr(dark[i]),ctr(dark[j]);seg+=[(min(x0,x1)-22,y0-22,abs(x1-x0)+44,44),(x1-22,min(y0,y1)-22,44,abs(y1-y0)+44)]
occ+=seg;put=[]
free=lambda x,y,m:all(not(rx-m/2<x<rx+rw+m/2 and ry-m/2<y<ry+rh+m/2) for rx,ry,rw,rh in occ)
tone=['#f7e3b4','#e2b988','#c18f74'];n=0
for _ in range(16000):
    x,y=random.uniform(8,W-8),random.uniform(172,H-8)
    if not free(x,y,4) or any((x-u)**2+(y-v)**2<25**2 for u,v in put): continue
    if any(abs(y-l[0])<15 for l in S): continue
    put.append((x,y));k=sum(y>l[0] for l in S)-1;r=random.uniform(-40,40);s=random.uniform(.75,1.1)
    a(f'<g transform="translate({x:.0f} {y:.0f}) rotate({r:.0f}) scale({s*1.12:.2f})"><path d="M-6,-8 h8 l4,4 v12 h-12z" fill="{tone[k]}" stroke="{INK}" stroke-width="1"/><path d="M-3.5,-2 h7 M-3.5,1.5 h7 M-3.5,5 h4" stroke="{INK}" stroke-width="1"/></g>')
# dark rooms
for i,(x,y,w,h) in enumerate(dark):
    a(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="4" fill="#5f4133" stroke="{INK}" stroke-width="2.2"/>')
    r=random.Random(i);b=y+h-6;p=x+12
    a(f'<g fill="none" stroke="#8b6650" stroke-width="1.8"><path d="M{x+7},{b} H{x+w-7}"/>')
    while p<x+w-26:
        bw,bh=r.choice([(14,14),(18,22),(12,28),(22,16)]);bh=min(bh,h-20);a(f'<rect x="{p}" y="{b-bh}" width="{bw}" height="{bh}"/>');p+=bw+r.choice([4,10,16])
    a('</g>')
# lit rooms: openings joined to tunnels
for x,y,w,h,c in lit: a(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="4" fill="{c}" stroke="{INK}" stroke-width="3"/><path d="M{x+3},{y+h-9} h{w-6}" stroke="{INK}" stroke-width="1.6"/>')
I=f'stroke="{INK}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"'
# route
a('<path d="M171,170 V241 H428 V324 H844 V415 H1052" fill="none" stroke="#c8322d" stroke-width="5" stroke-dasharray="4 12" stroke-linecap="round" stroke-linejoin="round"/>')
# 1 door hall
a('<g transform="translate(4 -48)">')
a(f'<g {I}><path d="M112,299 v-34 a15,15 0 0 1 30,0 v34z" fill="#b85450"/><circle cx="136" cy="280" r="1.6" fill="{INK}"/><path d="M200,299 v-26 M192,273 h34 l6,-6 l-6,-6 h-34z" fill="#fff"/></g>')
a('</g>')
# ladder
a(f'<g {I} fill="none"><path d="M163,140 V251 M180,140 V251"/>'+''.join(f'<path d="M163,{y} h17"/>' for y in range(148,250,11))+'</g>')
# 2 key and lock
a('<g transform="translate(-16 -45)">')
a(f'<g {I}><path d="M352,268 v-8 a13,13 0 0 1 26,0 v8" fill="none" stroke-width="5"/><rect x="346" y="266" width="38" height="32" rx="3" fill="#f2c14e"/><circle cx="365" cy="279" r="4" fill="{INK}"/><path d="M365,280 v9" stroke-width="3"/><circle cx="430" cy="262" r="9" fill="#f2c14e"/><circle cx="430" cy="262" r="3" fill="#dae8fc"/><path d="M439,262 h26 M456,262 v8 M463,262 v6" fill="none" stroke-width="3.4"/></g>')
a('</g>')
# 3 workshop gears
def gear(cx,cy,r,n,c):
    p=[]
    for i in range(n):
        for da,rr in((-.30,r),(-.18,r+7),(.18,r+7),(.30,r)):
            t=(i+da)*2*math.pi/n;p.append(f'{cx+rr*math.cos(t):.1f},{cy+rr*math.sin(t):.1f}')
    a(f'<polygon points="{" ".join(p)}" fill="{c}" {I}/><circle cx="{cx}" cy="{cy}" r="{r*.38:.1f}" fill="#fff2cc" {I}/>')
a('<g transform="translate(-46 -72)">')
gear(650,366,25,10,'#e08e79');gear(699,346,15,8,'#8fb8de');gear(733,378,17,8,'#a9cf9f')
a('</g>')
# 4 shelves
a('<g transform="translate(429 -92)">')
a(f'<g {I}>')
for sy in(466,499):
    p=336;r=random.Random(sy)
    while p<488:
        bw=r.choice([7,9,11]);bh=r.choice([17,20,23]);a(f'<rect x="{p}" y="{sy-bh}" width="{bw}" height="{bh}" fill="{r.choice(["#b85450","#6c8ebf","#82b366","#f2c14e","#fff"])}" stroke-width="1.6"/>');p+=bw+(0 if r.random()<.85 else 9)
    a(f'<path d="M331,{sy} H499" stroke-width="3"/>')
a('</g>')
a('</g>')
# 5 chest
a('<g transform="translate(322 -195)">')
a(f'<g {I}>'+''.join(f'<path d="M{812+38*math.cos(t):.1f},{568+30*math.sin(t):.1f} L{812+52*math.cos(t):.1f},{568+42*math.sin(t)*.8:.1f}" stroke="#c58b1b" stroke-width="3"/>' for t in [math.pi*(1.08+.14*k) for k in range(7)])+'<path d="M780,590 v-8 q0,-20 32,-20 q32,0 32,20 v8z" fill="#a8623c"/><path d="M786,590 q10,-12 20,-4 q10,-9 18,1 q8,-4 14,3z" fill="#f2c14e"/><rect x="780" y="590" width="64" height="30" fill="#c0784b"/><path d="M792,590 v30 M832,590 v30" stroke-width="3"/><rect x="806" y="586" width="12" height="14" rx="2" fill="#f2c14e"/></g>')
a('</g>')
a('<path d="M1048,403 l22,22 M1070,403 l-22,22" stroke="#b83b36" stroke-width="6" stroke-linecap="round"/>')
# surface: trees, hut, flag
def tree(x,y,s): a(f'<g transform="translate({x} {y}) scale({s})" {I}><path d="M0,0 v-22" stroke-width="5"/><path d="M-20,-18 L0,-52 L20,-18z M-15,-36 L0,-66 L15,-36z" fill="#82b366"/></g>')
tree(372,150,.7);tree(396,152,.5);tree(850,150,.6);tree(1236,150,.8);tree(1262,152,.55);tree(904,152,.45)
a('<g transform="translate(286 5) scale(.8)">')
a(f'<g {I}><rect x="858" y="138" width="74" height="42" fill="#f8cecc"/><path d="M848,140 L895,108 L942,140z" fill="#b85450"/><rect x="886" y="154" width="17" height="26" fill="#8a5a3c"/><rect x="866" y="150" width="13" height="12" fill="#fff2cc"/><rect x="911" y="150" width="13" height="12" fill="#fff2cc"/></g>')
a('</g>')
# engineer
a(f'<g transform="translate(108 149)" {I}><path d="M-7,-2 L-4,-30 M8,-2 L4,-30" stroke-width="7" stroke="#3f5f8a"/><path d="M-12,-1 h9 M4,-1 h10" stroke-width="5"/><rect x="-24" y="-60" width="14" height="28" rx="5" fill="#82b366"/><path d="M-11,-62 h22 l3,34 h-28z" fill="#e0a526"/><path d="M9,-56 L30,-44" stroke-width="6" stroke="#e0a526"/><path d="M-6,-54 L10,-40" stroke-width="5" stroke="#c98f1c"/><circle cx="1" cy="-75" r="11.5" fill="#e8b48c"/><path d="M-13,-77 a14,14 0 0 1 28,0 h7 M-13,-77 h30" fill="#b85450"/><circle cx="6" cy="-74" r="1.3" fill="{INK}" stroke="none"/><path d="M4,-69 q4,2 6,-1" fill="none" stroke-width="1.5"/><path d="M30,-46 v8" /><rect x="24" y="-38" width="13" height="17" rx="2" fill="#ffe07a"/><path d="M22,-38 h17 M22,-21 h17"/><path d="M43,-36 l7,-4 M44,-28 h8 M43,-21 l7,4" stroke="#c58b1b"/></g>')
a(f'<g {I}><path d="M36,150 V84" stroke-width="4"/><path d="M14,88 h40 l9,9 l-9,9 h-40z" fill="#fff2cc"/><path d="M22,97 h24" stroke-width="1.6"/></g>')
L={'C':(48,'M44,14 A25,30 0 1 0 44,52'),'o':(40,'M20,24 a17,20 0 1 0 .1,0'),'d':(42,'M20,24 a17,20 0 1 0 .1,0 M38,2 V64'),'e':(41,'M5,43 H37 A17,20 0 1 0 32,58'),'D':(54,'M8,4 V64 H18 A28,30 0 0 0 18,4 H8'),'i':(16,'M8,26 V64 M8,5 v1'),'g':(42,'M20,24 a17,20 0 1 0 .1,0 M38,24 V70 A17,15 0 0 1 8,76'),'r':(32,'M7,26 V64 M7,40 Q12,24 29,27'),' ':(24,'')}
COL=['#d9534a','#e8912d','#e3b51f','#4f9e52','#2f8fa3','#3f6fb5','#7b57a8','#c94f86','#d9534a','#e8912d']
def word(w,c,s):
    x=0;z=[]
    for ch in w:
        k,d=L[ch]
        if d: z.append((x,d))
        x+=k+15
    x0=640-(x-15)*s/2
    for wd in (19,12):
        for k,(x,d) in enumerate(z):
            dy=[0,3,-2,2,-3,2,0,-2,3,-1][k]
            a(f'<path transform="translate({x0+x*s:.1f} {28+dy}) scale({s})" d="{d}" fill="none" stroke="{INK if wd==19 else COL[k]}" stroke-width="{wd}" stroke-linecap="round" stroke-linejoin="round"/>')
word('Code Digger',COL,.94)
a('</g></svg>')
import sys
open(sys.argv[1],'w').write('\n'.join(o))
