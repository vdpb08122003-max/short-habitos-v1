#!/usr/bin/env python3
"""Copia la voz a Remotion y crea cuatro efectos breves sin tonos tipo beep."""
import math, random, shutil, wave
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
RATE=48000
PUBLIC=ROOT/'public'
(PUBLIC/'sfx').mkdir(parents=True,exist_ok=True)
voice=ROOT/'audio'/'voz.wav'
if not voice.exists():
    raise SystemExit('Falta audio/voz.wav. Copiá ahí la narración en WAV.')
shutil.copy2(voice,PUBLIC/'voz.wav')

def save(name,samples):
    peak=max((abs(x) for x in samples),default=1) or 1
    factor=min(1.0,.72/peak)
    with wave.open(str(PUBLIC/'sfx'/name),'wb') as f:
        f.setnchannels(1);f.setsampwidth(2);f.setframerate(RATE)
        f.writeframes(b''.join(int(max(-1,min(1,x*factor))*32767).to_bytes(2,'little',signed=True) for x in samples))


def impact():
    rng = random.Random(17)
    low = 0.0
    out = []
    n = int(0.18 * RATE)
    for i in range(n):
        t = i / RATE
        low += 0.18 * (rng.uniform(-1, 1) - low)
        env = math.exp(-t * 24) * (1 - math.exp(-t * 900))
        freq = 125 * math.exp(-t * 6)
        out.append(0.32 * env * math.sin(2 * math.pi * freq * t) + 0.16 * env * low)
    save('impact.wav', out)

def chime():
    out = []
    n = int(0.24 * RATE)
    for i in range(n):
        t = i / RATE
        env = math.exp(-t * 15) * (1 - math.exp(-t * 600))
        sig = 0.22 * math.sin(2 * math.pi * 660 * t) + 0.14 * math.sin(2 * math.pi * 990 * t)
        out.append(env * sig)
    save('chime.wav', out)

def whoosh():
    rng=random.Random(24);low=0.0;out=[];n=int(.26*RATE)
    for i in range(n):
        t=i/RATE;p=i/(n-1);low+=.12*(rng.uniform(-1,1)-low);env=math.sin(math.pi*p)**1.8
        out.append(.32*env*low+.03*env*math.sin(2*math.pi*100*t))
    save('whoosh.wav',out)

def pop():
    rng=random.Random(9);low=0.0;out=[];n=int(.13*RATE)
    for i in range(n):
        t=i/RATE;low+=.22*(rng.uniform(-1,1)-low);env=(1-math.exp(-t*500))*math.exp(-t*28)
        out.append(.22*env*low+.12*env*math.sin(2*math.pi*(170*t-45*t*t)))
    save('pop.wav',out)

def click():
    rng=random.Random(3);low=0.0;out=[];n=int(.06*RATE)
    for i in range(n):
        t=i/RATE;low+=.32*(rng.uniform(-1,1)-low);env=math.exp(-t*115)*min(1,t*1800)
        out.append(.3*env*low+.08*math.sin(2*math.pi*220*t)*math.exp(-t*80))
    save('click.wav',out)

def typing():
    rng=random.Random(12);n=int(.34*RATE);out=[0.0]*n
    for k in range(7):
        start=int((.02+k*.043+rng.uniform(-.004,.004))*RATE);low=0.0
        for j in range(int(.018*RATE)):
            ix=start+j
            if ix>=n:break
            low+=.15*(rng.uniform(-1,1)-low);t=j/RATE;env=math.exp(-t*170)*(1-math.exp(-t*1500))
            out[ix]+=.2*env*low
    save('typing.wav',out)

whoosh();pop();click();typing();impact();chime()
print('Listo: voz y SFX quedaron en public/.')
