import numpy as np, wave
SR=44100; BPM=120; BEAT=60/BPM; BAR=4*BEAT; DUR=50.0
N=int(SR*DUR)
L=np.zeros(N); R=np.zeros(N)
rng=np.random.default_rng(7)
def hz(m): return 440*2**((m-69)/12)
def add(sig,start,gl=1.0,gr=None):
    if gr is None: gr=gl
    i=int(start*SR); 
    if i>=N: return
    s=sig[:N-i]; L[i:i+len(s)]+=s*gl; R[i:i+len(s)]+=s*gr
def fftfilt(x,lo=0,hi=SR/2):
    X=np.fft.rfft(x); f=np.fft.rfftfreq(len(x),1/SR)
    m=np.ones_like(f)
    if lo>0: m*=1/np.sqrt(1+(lo/np.maximum(f,1))**4)
    if hi<SR/2: m*=1/np.sqrt(1+(f/hi)**4)
    return np.fft.irfft(X*m,len(x))

# ---- section map ----
PROG=[(57,60,64,33),(53,57,60,29),(55,60,64,36),(55,59,62,31)]  # Am F C G
def chord(bar): return PROG[bar%4]

# ---- supersaw pad, additive bandlimited w/ time-varying cutoff ----
def pad_note(freq,length,fc,detunes=(-0.11,0,0.13),phase_seed=0):
    tt=np.arange(int(length*SR))/SR
    out=np.zeros_like(tt)
    r=np.random.default_rng(phase_seed)
    for d in detunes:
        f=freq*2**(d/12)
        k=1
        while k*f<min(14000,np.max(fc)*4):
            g=(1/k)/np.sqrt(1+(k*f/fc)**4)
            out+=g*np.sin(2*np.pi*k*f*tt+r.uniform(0,2*np.pi))
            k+=1
    return out/len(detunes)
def cutoff_at(t):
    # pad brightness automation
    pts=[(0,250),(7.5,900),(8,700),(15.5,2600),(16,3500),(38,3500),(38.2,900),(41.8,3000),(42,4200),(50,1500)]
    xs,ys=zip(*pts); return np.interp(t,xs,ys)
def pad_level(t):
    pts=[(0,0),(2,0.8),(16,1),(38,1),(42,1),(46,1),(50,0.0)]
    xs,ys=zip(*pts); return np.interp(t,xs,ys)
for bar in range(25):
    t0=bar*BAR; length=BAR+0.25
    tt=t0+np.arange(int(length*SR))/SR
    fc=cutoff_at(tt)
    env=np.minimum(1,(tt-t0)/0.05)*np.clip((t0+length-tt)/0.25,0,1)
    env*=pad_level(tt)
    if bar>=23: # last chord: Am ringing out
        c=PROG[0]
    else: c=chord(bar)
    for j,n in enumerate(c[:3]):
        s=pad_note(hz(n),length,fc,phase_seed=bar*10+j)*env*0.16
        pan=[0.35,0.5,0.65][j]
        add(s,t0,np.sqrt(1-pan),np.sqrt(pan))
    # high shimmer octave in drops
    if 8<=bar<19 or 21<=bar<25:
        s=pad_note(hz(c[2]+12),length,fc*0.8,detunes=(-0.08,0.09),phase_seed=bar+99)*env*0.06
        add(s,t0,0.6,0.8)

# ---- kick times ----
kicks=[]
for b in range(int(8/BEAT),int(15.5/BEAT)): kicks.append(b*BEAT)
for b in range(int(16/BEAT),int(38/BEAT)): kicks.append(b*BEAT)
for b in range(int(42/BEAT),int(46/BEAT)): kicks.append(b*BEAT)
kicks=np.array(kicks)
# sidechain gain
tt=np.arange(N)/SR
idx=np.searchsorted(kicks,tt,side='right')-1
dt=np.where(idx>=0,tt-kicks[np.maximum(idx,0)],10)
sc=1-0.65*np.exp(-dt/0.11)
L*=sc; R*=sc

# ---- bass ----
def bass_note(freq,length):
    t=np.arange(int(length*SR))/SR
    s=np.zeros_like(t)
    for k in range(1,16):
        s+=(1/k)*np.sin(2*np.pi*k*freq*t)/np.sqrt(1+(k*freq/900)**4)
    s+=0.8*np.sin(2*np.pi*freq*t)
    env=np.minimum(1,t/0.005)*np.exp(-t*3)*np.clip((length-t)/0.02,0,1)
    return np.tanh(1.5*s*env)*0.32
def bass_section(a,b,octave=12):
    t=a
    while t<b-1e-6:
        bar=int(t//BAR); n=chord(bar)[3]+octave
        # offbeat 8ths
        add(bass_note(hz(n),BEAT/2*0.95),t+BEAT/2)
        if t>=16: add(bass_note(hz(n),BEAT/2*0.9)*0.7,t)
        t+=BEAT
bass_section(8,15.5); bass_section(16,38); bass_section(42,46)
# sub drone in intro
t=np.arange(int(8*SR))/SR
drone=np.sin(2*np.pi*hz(33)*t)*np.minimum(1,t/3)*0.18*np.clip((8-t)/0.3,0,1)
add(drone,0)

# ---- drums ----
def kick():
    t=np.arange(int(0.45*SR))/SR
    f=44+120*np.exp(-t*28)
    ph=2*np.pi*np.cumsum(f)/SR
    s=np.sin(ph)*np.exp(-t*6.5)
    s+=0.3*np.exp(-t*300)*rng.standard_normal(len(t))
    return np.tanh(2.2*s)*0.75
K=kick()
for k in kicks: add(K,k)
def clap():
    n=int(0.35*SR); t=np.arange(n)/SR
    x=fftfilt(rng.standard_normal(n),900,4000)
    env=np.zeros(n)
    for o in (0,0.011,0.022):
        env+=np.where(t>=o,np.exp(-(t-o)*(60 if o<0.02 else 14)),0)
    return x*env*0.22
C=clap()
def hat(decay=45,amp=0.07):
    n=int(0.3*SR); t=np.arange(n)/SR
    x=fftfilt(rng.standard_normal(n),7000)
    return x*np.exp(-t*decay)*amp
HC=hat(); HO=hat(9,0.05)
for b in np.arange(8,15.5,BEAT): add(HO,b+BEAT/2,0.7,0.9)
def full_groove(a,b):
    for beat in np.arange(a,b-1e-6,BEAT):
        bi=int(round(beat/BEAT))
        if bi%2==1: add(C,beat,0.9,1.0)
        add(HO,beat+BEAT/2,0.8,0.9)
        for s16 in (0.25,0.75): add(HC*0.7,beat+s16*BEAT,1.0,0.6)
full_groove(16,38); full_groove(42,46)
# snare rolls
def roll(a,b):
    t=a; 
    while t<b:
        p=(t-a)/(b-a)
        step=BEAT/4 if p<0.5 else (BEAT/8 if p<0.85 else BEAT/16)
        add(C*(0.25+0.75*p),t,0.9,1.0); t+=step
roll(14,15.5); roll(40,41.75)
def crash(amp=0.22,dec=1.8):
    n=int(3*SR); t=np.arange(n)/SR
    x=fftfilt(rng.standard_normal(n),3500)
    return x*np.exp(-t*dec)*amp
for ct in (16,22,26,30,34,42,46): add(crash(),ct,0.9,1.0)
# ---- impacts ----
def impact(amp=1.0,length=3.5):
    n=int(length*SR); t=np.arange(n)/SR
    f=28+70*np.exp(-t*6)
    s=np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-t*1.2)
    nz=fftfilt(rng.standard_normal(n),20,1800)*np.exp(-t*4)*0.5
    return np.tanh(1.6*(s+nz))*0.6*amp
for it,a in ((0,0.45),(8,0.8),(16,1.0),(42,1.0),(46,1.1)): add(impact(a),it)
# ---- risers ----
def riser(length,amp=0.2):
    n=int(length*SR); t=np.arange(n)/SR; p=t/length
    nz=rng.standard_normal(n); out=np.zeros(n)
    hop=2048
    for i in range(0,n,hop):
        seg=nz[i:i+hop*2]; c=300*2**(6*p[i])
        seg=fftfilt(seg,c*0.6,c*1.8)*np.hanning(len(seg))
        out[i:i+len(seg)]+=seg
    sweep=np.sin(2*np.pi*np.cumsum(150*2**(4*p))/SR)*0.25
    return (out*1.2+sweep)*p**2*amp
add(riser(4,0.22),4)    # into first impact at 8
add(riser(4,0.3),11.5)  # into drop
add(riser(4,0.3),38)    # into final drop
# reverse swells (reversed crash) into hits
for ht in (16,42,46):
    rc=crash(0.25,2.5)[:int(1.5*SR)][::-1]
    add(rc,ht-1.5,0.9,1.0)

# ---- arp (pluck) ----
def pluck(freq,length=0.22):
    t=np.arange(int(length*SR))/SR
    s=np.zeros_like(t)
    for k in range(1,12):
        s+=(1/k)*np.sin(2*np.pi*k*freq*t)*np.exp(-t*(10+k*4))
    return s*np.minimum(1,t/0.002)*0.11
PAT=[0,1,2,3,2,1,2,3]
def arp(a,b,amp=1.0):
    i=0
    for s in np.arange(a,b-1e-6,BEAT/2*0.5*2/2):  # 16ths
        bar=int(s//BAR); c=chord(bar)
        tones=[c[0]+12,c[1]+12,c[2]+12,c[0]+24]
        n=tones[PAT[i%8]]
        pan=0.25 if i%2==0 else 0.75
        add(pluck(hz(n))*amp,s,np.sqrt(1-pan),np.sqrt(pan)); i+=1
arp(16,38); arp(38,41.5,0.6); arp(42,46)
# ---- FM bell hook ----
def bell(freq,length=1.6):
    t=np.arange(int(length*SR))/SR
    I=3*np.exp(-t*4)
    s=np.sin(2*np.pi*freq*t+I*np.sin(2*np.pi*freq*3.5*t))*np.exp(-t*2.2)
    return s*np.minimum(1,t/0.003)*0.12
HOOK=[(0,76),(1.5,79),(2,81),(3,79),   (4,77),(5.5,76),(6,72),(7,74),
      (8,76),(9.5,79),(10,84),(11,83), (12,79),(13.5,81),(14,79),(15,74)]
def hook(a,b):
    for st in np.arange(a,b-1e-6,16*BEAT):
        for off,n in HOOK:
            tt0=st+off*BEAT
            if tt0<b: add(bell(hz(n)),tt0,0.85,1.0)
hook(24,38); hook(42,46)
# intro pings
for tp,n in ((1.0,76),(4.2,81),(6.0,72)): add(bell(hz(n),3.0)*0.8,tp,0.7,1.0)
add(bell(hz(69),4.0)*1.2,46); add(bell(hz(76),4.0),46.02); add(bell(hz(81),4.0)*0.8,46.04)

# ---- reverb ----
def reverb(x,decay=2.6,seed=1):
    r=np.random.default_rng(seed); n=int(decay*1.5*SR); t=np.arange(n)/SR
    ir=r.standard_normal(n)*np.exp(-t*6.9/decay)
    ir=fftfilt(ir,200,6000); ir/=np.sqrt(np.sum(ir**2))
    m=1<<int(np.ceil(np.log2(len(x)+n)))
    y=np.fft.irfft(np.fft.rfft(x,m)*np.fft.rfft(ir,m),m)[:len(x)]
    return y
wl=reverb(L,seed=1); wr=reverb(R,seed=2)
L=L+0.28*wl; R=R+0.28*wr
# master: fade end, soft clip, normalize
tt=np.arange(N)/SR
fade=np.clip((50-tt)/2.0,0,1)
L*=fade; R*=fade
mx=max(np.abs(L).max(),np.abs(R).max())
L=np.tanh(1.4*L/mx)/np.tanh(1.4); R=np.tanh(1.4*R/mx)/np.tanh(1.4)
mx=max(np.abs(L).max(),np.abs(R).max()); L*=0.92/mx; R*=0.92/mx
data=(np.stack([L,R],1)*32767).astype(np.int16)
with wave.open('music.wav','wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(data.tobytes())
print('ok',N/SR)
