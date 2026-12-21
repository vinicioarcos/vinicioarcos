import numpy as np, wave, subprocess
SR=44100; DUR=51.6; N=int(SR*DUR)
rng=np.random.default_rng(7)
def tt(d): return np.arange(int(SR*d))/SR
def env(n,a=0.005,r=0.2,curve=3):
    e=np.ones(n); na=max(1,int(a*SR)); e[:na]=np.linspace(0,1,na)
    nr=n-na; e[na:]=np.exp(-curve*np.arange(nr)/max(1,nr)*(1/r if r<1 else 1))
    return e
def place(buf,sig,t,gain=1.0):
    i=int(t*SR)
    if i>=N: return
    j=min(N,i+len(sig)); buf[i:j]+=sig[:j-i]*gain
def lp(x,fc):
    a=np.exp(-2*np.pi*fc/SR); y=np.zeros_like(x); s=0
    for i,v in enumerate(x): s=(1-a)*v+a*s; y[i]=s
    return y
def hp(x,fc): return x-lp(x,fc)
def noise(d): return rng.standard_normal(int(SR*d))
# ---------- instruments ----------
def marimba(f,d=0.6):
    t=tt(d); s=np.sin(2*np.pi*f*t)*np.exp(-6*t)+0.35*np.sin(2*np.pi*f*4*t)*np.exp(-18*t)+0.1*np.sin(2*np.pi*f*10*t)*np.exp(-30*t)
    s[:int(.003*SR)]*=np.linspace(0,1,int(.003*SR)); return s*0.6
def pad(f,d):
    t=tt(d); s=sum(np.sin(2*np.pi*f*k*t+rng.uniform(0,6))/k for k in (1,2,3))*0.3
    e=np.minimum(1,t/0.8)*np.minimum(1,(d-t)/0.8); return s*e
def pluck_bass(f,d=0.5):
    t=tt(d); return np.sin(2*np.pi*f*t)*np.exp(-5*t)*0.8
# ---------- SFX ----------
def pop(f0=420,d=0.18):
    t=tt(d); f=f0*(1+1.6*np.exp(-t*30)); ph=2*np.pi*np.cumsum(f)/SR
    return np.sin(ph)*np.exp(-t*22)
def whoosh(d=0.5,f0=500,f1=3500):
    n=noise(d); t=tt(d); k=np.sin(np.pi*t/d)
    out=np.zeros(len(t)); seg=lp(n,f1)-lp(n,f0); return seg*k*1.2
def thump(d=0.35,f=70):
    t=tt(d); return np.sin(2*np.pi*(f+60*np.exp(-t*25))*t)*np.exp(-t*12)
def squish(d=0.7):
    t=tt(d); f=180+120*np.sin(2*np.pi*3*t)*t/d+120*t/d; ph=2*np.pi*np.cumsum(f)/SR
    return np.sin(ph)*np.sin(np.pi*t/d)*0.7
def plink(f=1200,d=0.35):
    t=tt(d); return (np.sin(2*np.pi*f*t)+0.4*np.sin(2*np.pi*f*2.76*t))*np.exp(-12*t)*0.7
def grain(d=0.05):
    return hp(noise(d),3000)*np.exp(-tt(d)*60)*0.9
def chime(f,d=1.2):
    t=tt(d); return (np.sin(2*np.pi*f*t)+0.5*np.sin(2*np.pi*f*2.01*t)+0.25*np.sin(2*np.pi*f*3.99*t))*np.exp(-3.5*t)*0.5
def zip_(d=0.25): return whoosh(d,1200,6000)*0.7
sfx=np.zeros(N); mus=np.zeros(N)
# ---- cues (seconds, from words.json) ----
place(sfx,pop(380),1.05,0.9)      # cuenca
place(sfx,pop(300),1.55,0.8)      # ojo
place(sfx,squish(0.55),1.85,0.6)  # grasa (blob)
for k in range(5): place(sfx,thump(0.1,120),5.0+k*0.35,0.25)   # la grasa quiere salirse (golpecitos)
place(sfx,whoosh(0.5,300,2500),7.85,0.7); place(sfx,thump(0.4,80),8.45,0.9)  # pared baja y toca
place(sfx,plink(900),11.1,0.5)    # "tabique orbital"
for k in range(7): place(sfx,whoosh(0.35,2000,6000),13.05+k*0.4,0.35)  # hojas de calendario
place(sfx,squish(1.0),14.8,0.4)   # pared se adelgaza
place(sfx,squish(1.2),17.2,0.8); place(sfx,pop(250,0.3),19.7,0.9)     # bulto
place(sfx,thump(0.5,55),21.6,0.7) # "el bulto no está solo"
place(sfx,whoosh(0.8,150,900),22.9,0.5)   # ojo se hunde
place(sfx,pop(260,0.25),25.1,0.9); place(sfx,whoosh(0.5,200,1200),25.8,0.4); place(sfx,thump(0.5,65),26.9,0.9)  # mejilla baja
place(sfx,plink(300,0.6),28.4,0.7)  # surco
place(sfx,whoosh(0.9,600,3000),29.9,0.5)   # piel cubre
place(sfx,thump(0.2,200),32.0,0.4); place(sfx,plink(1500,0.3),33.2,0.4)  # frente vs párpado
for i,t0 in enumerate(np.arange(36.0,37.9,0.16)): place(sfx,plink(1100+(i%4)*180,0.25),t0+1.0,0.45)  # gotas
place(sfx,squish(0.8),37.0,0.5)
for k in range(14): place(sfx,grain(),38.0+k*0.1,0.5)  # sal
for k in range(10): place(sfx,thump(0.05,900)*0.5,37.7+k*0.05,0.3)  # salero shake
for i,f in enumerate((880,1109,1319)): place(sfx,chime(f,1.4),39.1+i*0.25,0.5)  # luna
place(sfx,pop(500,0.15),41.3,0.7); place(sfx,squish(1.2),41.4,0.5)   # amanece, bulto crece
place(sfx,thump(0.4,70),44.1,0.7)   # cede
place(sfx,thump(0.4,60),46.0,0.8)   # baja
place(sfx,plink(600,0.5),47.5,0.5); place(sfx,squish(1.5),47.2,0.4) # almohada de agua
place(sfx,zip_(0.3),48.2,0.8); place(sfx,pop(320,0.25),48.5,1.0)   # reveal cara
place(sfx,pop(450,0.2),49.75,0.9); place(sfx,plink(500,0.6),49.75,0.5)   # bolsas
# ---- music: warm marimba loop in A minor pentatonic-ish, 100 bpm ----
bpm=100; beat=60/bpm
A=lambda m: 440*2**((m-69)/12)
prog=[(57,60,64),(53,57,60),(48,52,55),(55,59,62)]   # Am F C G
bars=int(DUR/(beat*4))+1
for b in range(bars):
    ch=prog[b%4]; t0=b*beat*4
    if t0>=DUR: break
    place(mus,pad(A(ch[0]-12),beat*4+0.3),t0,0.35)
    place(mus,pluck_bass(A(ch[0]-24),0.7),t0,0.5); place(mus,pluck_bass(A(ch[0]-24),0.5),t0+beat*2.5,0.35)
    pat=[0,2,1,2,0,2,1,2]
    for k,p in enumerate(pat):
        n=ch[p]+12; place(mus,marimba(A(n),0.5),t0+k*beat*0.5,0.28 if k%2==0 else 0.2)
# fade music in/out and resolve on last frame
fi=np.minimum(1,np.arange(N)/(SR*1.5)); fo=np.minimum(1,(N-np.arange(N))/(SR*2.0))
mus*=fi*fo
place(mus,chime(A(72),2.2),DUR-2.3,0.5)   # resolve
# ---- voice and mix ----
v=wave.open("/home/user/shortsproj/voice/voice.wav"); vr=v.getframerate(); vd=np.frombuffer(v.readframes(v.getnframes()),np.int16).astype(float)/32768
if vr!=SR:
    x=np.linspace(0,len(vd)-1,int(len(vd)*SR/vr)); vd=np.interp(x,np.arange(len(vd)),vd)
voice=np.zeros(N); voice[:len(vd)]=vd[:N]
def rms(x): return np.sqrt(np.mean(x[np.abs(x)>1e-4]**2)+1e-12)
rv=rms(voice)
mus*= (rv*10**(-17/20))/rms(mus)     # music 17 dB under the voice
sfx*= (rv*10**(-9/20))/rms(sfx)      # SFX 9 dB under the voice (RMS over active parts)
mix=voice+mus+sfx
pk=np.abs(mix).max(); mix*=0.89/pk
out=(mix*32767).astype(np.int16)
w=wave.open("mix.wav","w"); w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(out.tobytes()); w.close()
print("peak scale",0.89/pk,"rms voice/mus/sfx",rv,rms(mus),rms(sfx))
