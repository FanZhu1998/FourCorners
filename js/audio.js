'use strict';
/* audio.js: the radio and the road. Every note and sound is made here in the browser; there are no recordings. */
(() => {
  const { clamp, lerp, ss, rng, damp } = RT;
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);
  const pick = (r, a) => a[Math.floor(r() * a.length)];

  /* ---------- instruments drawn sample by sample, then played back ---------- */
  class Kit {
    constructor(ctx) {
      this.c = ctx;
      this.sr = ctx.sampleRate;
      this.bank = {};
    }
    buf(n, ch = 1) {
      return this.c.createBuffer(ch, Math.max(1, Math.floor(n)), this.sr);
    }
    /* plucked steel string: a burst of noise circling a loop one note long */
    string(m) {
      const sr = this.sr,
        f = hz(m),
        N = sr / f,
        dur = clamp(4.2 - (m - 40) * 0.055, 1.6, 4.2),
        b = this.buf(sr * dur),
        o = b.getChannelData(0),
        L = Math.floor(N - 0.5),
        fr = N - 0.5 - L,
        al = (1 - fr) / (1 + fr),
        r = rng(m * 31 + 5),
        d = new Float32Array(L + 1),
        rho = Math.pow(0.001, 1 / (f * clamp(5.2 - (m - 40) * 0.07, 1.8, 5.2)));
      let lp = 0;
      const ex = new Float32Array(L + 1);
      for (let i = 0; i <= L; i++) {
        lp += (r() * 2 - 1 - lp) * 0.58;
        ex[i] = lp;
      }
      const pk = Math.floor(L * 0.19);
      let mean = 0;
      for (let i = 0; i <= L; i++) {
        d[i] = ex[i] - 0.85 * ex[(i + L + 1 - pk) % (L + 1)];
        mean += d[i];
      }
      mean /= L + 1;
      for (let i = 0; i <= L; i++) d[i] -= mean;
      let p = 0,
        x1 = 0,
        a1 = 0,
        y1 = 0;
      for (let i = 0; i < o.length; i++) {
        const x = d[p];
        const s = rho * (0.5 * x + 0.5 * x1);
        x1 = x;
        const y = al * s + a1 - al * y1;
        a1 = s;
        y1 = y;
        d[p] = y;
        p = p + 1 > L - 1 ? 0 : p + 1;
        o[i] = x;
      }
      let pkv = 0;
      for (let i = 0; i < 4000; i++) pkv = Math.max(pkv, Math.abs(o[i]));
      const fade = sr * 0.08;
      for (let i = 0; i < o.length; i++) {
        o[i] = (o[i] / pkv) * Math.min(1, i / 40) * Math.min(1, (o.length - i) / fade);
      }
      return b;
    }
    /* electric piano: one tone bending another, with a little bell on top */
    keys(m) {
      const sr = this.sr,
        f = hz(m),
        dur = clamp(4.6 - (m - 40) * 0.045, 2, 4.6),
        b = this.buf(sr * dur),
        o = b.getChannelData(0),
        w = (2 * Math.PI * f) / sr,
        dk = 0.75 + (m - 40) * 0.022;
      for (let i = 0; i < o.length; i++) {
        const t = i / sr,
          a = Math.exp(-t * dk) * 0.8 + Math.exp(-t * 5) * 0.2,
          I = 1.15 * Math.exp(-t * 2.2) + 0.22,
          bell = Math.exp(-t * 7) * 0.2;
        const s =
          Math.sin(w * i + I * Math.sin(w * i)) * a +
          Math.sin(w * i * 2 + 0.8 * Math.exp(-t * 9) * Math.sin(w * i * 7)) * bell;
        o[i] = Math.tanh(s * 1.25) * 0.72 * Math.min(1, i / 60) * Math.min(1, (o.length - i) / 3000);
      }
      return b;
    }
    noise(sec, col = 0) {
      const b = this.buf(this.sr * sec, 2),
        r = rng(17 + col);
      for (let c = 0; c < 2; c++) {
        const o = b.getChannelData(c);
        let a = 0,
          e = 0,
          g = 0;
        for (let i = 0; i < o.length; i++) {
          const w = r() * 2 - 1;
          if (!col) o[i] = w;
          else {
            a = 0.997 * a + w * 0.06;
            e = 0.96 * e + w * 0.16;
            g = 0.55 * g + w * 0.3;
            o[i] = (a * 1.6 + e + g * 0.5) * 0.55;
          }
        }
        const n = 2000;
        for (let i = 0; i < n; i++) {
          const t = i / n;
          o[i] = o[i] * t + o[o.length - n + i] * (1 - t);
        }
      }
      return b;
    }
    drum(k) {
      const sr = this.sr,
        len = { kick: 0.42, soft: 0.34, snare: 0.3, brush: 0.34, hat: 0.07, shake: 0.1, rim: 0.06, stomp: 0.3 }[k],
        b = this.buf(sr * len),
        o = b.getChannelData(0),
        r = rng(k.length * 97 + k.charCodeAt(0));
      let ph = 0,
        lp = 0,
        hp = 0,
        pv = 0;
      for (let i = 0; i < o.length; i++) {
        const t = i / sr,
          n = r() * 2 - 1;
        let s = 0;
        if (k === 'kick' || k === 'soft' || k === 'stomp') {
          const f = k === 'stomp' ? 52 + 60 * Math.exp(-t * 34) : 46 + (k === 'kick' ? 120 : 74) * Math.exp(-t * 30);
          ph += (2 * Math.PI * f) / sr;
          s = Math.sin(ph) * Math.exp(-t * (k === 'stomp' ? 13 : 8.5));
          lp += (n - lp) * 0.1;
          s += lp * Math.exp(-t * 60) * 0.7;
        } else if (k === 'snare' || k === 'brush') {
          hp = 0.86 * (hp + n - pv);
          pv = n;
          lp += (hp - lp) * (k === 'snare' ? 0.52 : 0.34);
          ph += (2 * Math.PI * (178 + 40 * Math.exp(-t * 50))) / sr;
          s =
            lp * Math.exp(-t * (k === 'snare' ? 17 : 12)) * (k === 'brush' ? Math.min(1, t * 70) : 1) +
            Math.sin(ph) * Math.exp(-t * 26) * (k === 'snare' ? 0.5 : 0.16);
        } else if (k === 'hat' || k === 'shake') {
          hp = 0.74 * (hp + n - pv);
          pv = n;
          s = hp * Math.exp(-t * (k === 'hat' ? 75 : 42)) * (k === 'shake' ? Math.min(1, t * 60) : 1);
        } else {
          ph += (2 * Math.PI * 830) / sr;
          s = (Math.sin(ph) + 0.5 * Math.sin(ph * 1.71)) * Math.exp(-t * 95) + n * Math.exp(-t * 300) * 0.4;
        }
        o[i] = s * Math.min(1, (o.length - i) / 200);
      }
      return b;
    }
    crackle() {
      const b = this.buf(this.sr * 6, 2),
        r = rng(3);
      for (let c = 0; c < 2; c++) {
        const o = b.getChannelData(c);
        let lp = 0;
        for (let i = 0; i < o.length; i++) {
          lp += (r() * 2 - 1 - lp) * 0.3;
          o[i] = lp * 0.02;
          if (r() < 9 / this.sr) {
            const a = 0.1 + 0.4 * r() * r(),
              n = 8 + r() * 30;
            for (let k = 0; k < n && i + k < o.length; k++) o[i + k] += (r() * 2 - 1) * a * (1 - k / n);
          }
        }
      }
      return b;
    }
    room(sec, bright = 0.5) {
      const b = this.buf(this.sr * sec, 2),
        r = rng(41);
      let e = 0;
      for (let c = 0; c < 2; c++) {
        const o = b.getChannelData(c);
        let lp = 0;
        for (let i = 0; i < o.length; i++) {
          const t = i / o.length,
            k = lerp(bright, 0.05, Math.sqrt(t));
          lp += (r() * 2 - 1 - lp) * k;
          o[i] = lp * Math.pow(1 - t, 2) * Math.exp(-t * 3.2) * Math.min(1, i / 300);
          e += o[i] * o[i];
        }
      }
      const g = (1 / Math.sqrt(e / 2)) * 0.9;
      for (let c = 0; c < 2; c++) {
        const o = b.getChannelData(c);
        for (let i = 0; i < o.length; i++) o[i] *= g;
      }
      return b;
    }
    /* nearest sampled note plus the speed change that corrects it */
    note(k, m) {
      const s = k === 'string' ? 3 : 4,
        n = Math.round(m / s) * s,
        id = k + n;
      return [this.bank[id] || (this.bank[id] = this[k](n)), Math.pow(2, (m - n) / 12)];
    }
    hit(k) {
      return this.bank[k] || (this.bank[k] = this.drum(k));
    }
  }

  /* ---------- a station: its own mixer strip, feeding the shared room ---------- */
  class Station {
    constructor(kit, out, wet) {
      this.k = kit;
      this.c = kit.c;
      this.out = this.c.createGain();
      this.out.gain.value = 0;
      this.out.connect(out);
      this.wet = this.c.createGain();
      this.wet.gain.value = 1;
      this.wet.connect(wet);
      this.send = this.c.createGain();
      this.send.gain.value = 0;
      this.send.connect(this.wet);
      this.bar = 0;
      this.t = 0;
      this.r = rng(Math.floor(this.seed || 1));
      this.setup();
    }
    setup() {}
    gain(v, to = this.out, send = 0) {
      const g = this.c.createGain();
      g.gain.value = v;
      g.connect(to);
      if (send) {
        const s = this.c.createGain();
        s.gain.value = send;
        g.connect(s);
        s.connect(this.send);
      }
      return g;
    }
    play(buf, t, v, bus, o = {}) {
      const s = this.c.createBufferSource(),
        g = this.c.createGain();
      s.buffer = buf;
      s.playbackRate.value = o.rate || 1;
      if (this.wob && o.wob) this.wob.connect(s.playbackRate);
      g.gain.setValueAtTime(v, t);
      if (o.len) {
        g.gain.setValueAtTime(v, t + o.len);
        g.gain.exponentialRampToValueAtTime(0.0008, t + o.len + (o.rel || 0.25));
      }
      let n = s;
      if (o.lp) {
        const f = this.c.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.value = o.lp;
        f.Q.value = 0.4;
        n.connect(f);
        n = f;
      }
      n.connect(g);
      if (o.pan && this.c.createStereoPanner) {
        const p = this.c.createStereoPanner();
        p.pan.value = o.pan;
        g.connect(p);
        p.connect(bus);
      } else g.connect(bus);
      s.start(t);
      s.stop(t + (o.len ? o.len + (o.rel || 0.25) + 0.02 : buf.duration / (o.rate || 1)));
    }
    gtr(m, t, v, o = {}) {
      const [b, r] = this.k.note('string', m);
      this.play(
        b,
        t,
        v,
        this.gb,
        Object.assign({ rate: r, lp: 1100 + 4200 * v * (o.br || 1), pan: clamp((m - 57) / 60, -0.35, 0.35) }, o)
      );
    }
    ep(m, t, v, o = {}) {
      const [b, r] = this.k.note('keys', m);
      this.play(
        b,
        t,
        v,
        this.eb,
        Object.assign({ rate: r, lp: 900 + 3600 * v, wob: 1, pan: clamp((m - 62) / 70, -0.3, 0.3) }, o)
      );
    }
    tone(type, m, t, len, v, bus, o = {}) {
      const c = this.c,
        s = c.createOscillator(),
        g = c.createGain();
      if (typeof type === 'string') s.type = type;
      else s.setPeriodicWave(type);
      const f = hz(m);
      s.frequency.setValueAtTime(o.from ? hz(o.from) : f, t);
      if (o.from) s.frequency.exponentialRampToValueAtTime(f, t + (o.slide || 0.12));
      if (o.det) s.detune.value = o.det;
      const a = o.a ?? 0.01,
        rl = o.rel ?? 0.1;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(v, t + a);
      if (o.sus !== undefined)
        g.gain.exponentialRampToValueAtTime(Math.max(0.0006, v * o.sus), t + Math.max(a + 0.01, len));
      else g.gain.setValueAtTime(v, t + Math.max(a, len));
      g.gain.linearRampToValueAtTime(0, t + Math.max(a, len) + rl);
      let n = s;
      if (o.lp) {
        const q = c.createBiquadFilter();
        q.type = 'lowpass';
        q.Q.value = o.q ?? 0.7;
        q.frequency.setValueAtTime(o.lp, t);
        if (o.lpTo) q.frequency.exponentialRampToValueAtTime(o.lpTo, t + (o.lpT || len));
        n.connect(q);
        n = q;
      }
      if (o.vib) {
        const l = c.createOscillator(),
          lg = c.createGain();
        l.frequency.value = o.vr || 5.1;
        lg.gain.setValueAtTime(0, t);
        lg.gain.setValueAtTime(0, t + Math.min(0.28, len * 0.4));
        lg.gain.linearRampToValueAtTime(o.vib, t + Math.min(0.9, len * 0.8 + 0.1));
        l.connect(lg);
        lg.connect(s.detune);
        l.start(t);
        l.stop(t + len + rl + 0.05);
      }
      n.connect(g);
      g.connect(bus);
      s.start(t);
      s.stop(t + Math.max(a, len) + rl + 0.05);
    }
    hit(k, t, v, bus, rate = 1, pan = 0) {
      this.play(this.k.hit(k), t, v, bus, { rate, pan });
    }
    run(until) {
      if (this.t < this.c.currentTime - 0.5) this.t = this.c.currentTime + 0.08;
      while (this.t < until) {
        this.t += this.play1(this.t, this.bar++);
      }
    }
  }
  /* pedal-steel style wave */
  const steelWave = c => {
    const h = [0, 1, 0.46, 0.3, 0.13, 0.09, 0.04, 0.03, 0.015],
      r = new Float32Array(h.length),
      i = Float32Array.from(h);
    return c.createPeriodicWave(r, i);
  };

  /* Red Dirt: a fingerpicked steel-string in D with a lazy slide guitar */
  class RedDirt extends Station {
    setup() {
      const c = this.c;
      this.send.gain.value = 1;
      this.gb = this.gain(0.9, this.out, 0.24);
      const body = c.createBiquadFilter();
      body.type = 'peaking';
      body.frequency.value = 196;
      body.Q.value = 1.1;
      body.gain.value = 3.5;
      const air = c.createBiquadFilter();
      air.type = 'highshelf';
      air.frequency.value = 3800;
      air.gain.value = -3;
      const o = this.gb;
      this.gb = c.createGain();
      this.gb.connect(body);
      body.connect(air);
      air.connect(o);
      this.lb = this.gain(0.092, this.out, 1.0);
      this.bb = this.gain(0.2, this.out, 0.03);
      this.db = this.gain(0.38, this.out, 0.12);
      this.sw = steelWave(c);
      this.bpm = 77;
      this.key = 0;
      const dl = c.createDelay(1.2),
        fb = c.createGain(),
        dg = c.createGain();
      dl.delayTime.value = (60 / this.bpm) * 0.75;
      fb.gain.value = 0.3;
      dg.gain.value = 0.26;
      this.lb.connect(dl);
      dl.connect(fb);
      fb.connect(dl);
      dl.connect(dg);
      dg.connect(this.out);
      dg.connect(this.send);
    }
    play1(t0, bar) {
      const r = this.r,
        q = 60 / this.bpm,
        st = q / 4,
        K = this.key;
      const CH = {
        D: [38, 45, 50, 57, 64, 66],
        G: [43, 50, 55, 59, 62, 69],
        Bm: [47, 54, 57, 62, 64, 66],
        A: [45, 52, 55, 62, 64, 69],
        Em: [40, 47, 55, 59, 62, 66],
        Fs: [42, 50, 57, 62, 64, 69],
        Bb: [46, 53, 57, 62, 65, 69],
        C: [48, 55, 60, 62, 64, 67]
      };
      const A = ['D', 'D', 'G', 'G', 'Bm', 'A', 'G', 'D'],
        B = ['Em', 'G', 'Fs', 'G', 'Em', 'Bb', 'C', 'D'],
        form = [A, A, B, A, A, B, B, A],
        sec = Math.floor(bar / 8),
        S = form[sec % 8],
        i = bar % 8,
        ch = CH[S[i]].map(m => m + K),
        lead = [0, 1, 1, 0, 1, 1, 0, 0][sec % 8],
        full = sec % 8 > 0;
      const P = [
        [
          [0, 0, 0.95],
          [0, 4, 0.5],
          [2, 2, 0.46],
          [4, 1, 0.7],
          [6, 3, 0.56],
          [8, 0, 0.8],
          [10, 4, 0.58],
          [12, 1, 0.66],
          [14, 3, 0.5]
        ],
        [
          [0, 0, 0.95],
          [3, 4, 0.55],
          [4, 1, 0.66],
          [6, 3, 0.5],
          [8, 0, 0.8],
          [10, 5, 0.6],
          [12, 1, 0.66],
          [13, 3, 0.4],
          [14, 4, 0.52]
        ],
        [
          [0, 0, 0.9],
          [2, 2, 0.42],
          [4, 3, 0.5],
          [6, 4, 0.55],
          [8, 5, 0.62],
          [11, 3, 0.42],
          [12, 1, 0.6],
          [14, 4, 0.45]
        ]
      ];
      const pat = sec === 0 && bar < 4 ? P[2] : i === 7 ? P[2] : P[(sec + (i >> 1)) % 2];
      for (const [s, n, v] of pat)
        this.gtr(ch[n], t0 + s * st + (r() - 0.5) * 0.012 + n * 0.002, v * (0.8 + 0.25 * r()));
      if (i === 7 && r() < 0.6) {
        this.gtr(ch[3] + 2, t0 + 15 * st, 0.35);
      }
      if (full) {
        this.tone('sine', ch[0], t0, q * 1.7, 0.8, this.bb, { a: 0.012, sus: 0.35, rel: 0.12 });
        this.tone('sine', ch[1] - (ch[1] > 47 + K ? 12 : 0), t0 + 2 * q, q * 1.5, 0.62, this.bb, {
          a: 0.012,
          sus: 0.35,
          rel: 0.12
        });
        this.tone('triangle', ch[0], t0, q * 0.8, 0.14, this.bb, { a: 0.006, sus: 0.1, lp: 700 });
        this.hit('stomp', t0, 0.75, this.db);
        this.hit('stomp', t0 + 2 * q, 0.55, this.db);
        for (let e = 0; e < 8; e++)
          this.hit(
            'shake',
            t0 + (e * q) / 2 + (e % 2 ? 0.012 : 0),
            (e % 2 ? 0.2 : 0.11) * (0.8 + 0.4 * r()),
            this.db,
            1,
            0.25
          );
        if (S === B || sec % 8 > 3) {
          this.hit('brush', t0 + q, 0.34, this.db, 1, -0.1);
          this.hit('brush', t0 + 3 * q, 0.4, this.db, 1, -0.1);
        }
      }
      if (lead && i % 2 === 0) {
        const LA = [
            [
              [0.5, 66, 1],
              [1.5, 69, 2],
              [3.5, 71, 0.5],
              [4, 69, 1],
              [5, 66, 1],
              [6, 64, 1.8]
            ],
            [
              [0.5, 67, 1],
              [1.5, 71, 2],
              [3.5, 74, 0.5],
              [4, 71, 1.5],
              [5.5, 69, 0.5],
              [6, 67, 1.8]
            ],
            [
              [0.5, 66, 1],
              [1.5, 69, 1.5],
              [3, 71, 1],
              [4, 74, 2],
              [6, 71, 1],
              [7, 69, 0.9]
            ],
            [
              [0, 67, 1.5],
              [1.5, 66, 0.5],
              [2, 64, 1.6],
              [4, 62, 3.4]
            ]
          ],
          LA2 = [
            [
              [2, 74, 1.5],
              [3.5, 71, 0.5],
              [4, 69, 3]
            ],
            [
              [1, 71, 1.5],
              [2.5, 69, 0.5],
              [3, 67, 1],
              [4, 62, 1],
              [5, 67, 2.6]
            ],
            [
              [1, 78, 2],
              [3, 74, 1],
              [4, 76, 1.5],
              [5.5, 74, 0.5],
              [6, 71, 1.8]
            ],
            [
              [0, 71, 1.5],
              [1.5, 69, 0.5],
              [2, 67, 1.5],
              [4, 66, 3.4]
            ]
          ];
        const LB = [
          [
            [1, 71, 1.5],
            [2.5, 69, 0.5],
            [3, 67, 1],
            [4.5, 66, 0.5],
            [5, 67, 2.6]
          ],
          [
            [0.5, 69, 1.5],
            [2, 66, 1],
            [3, 62, 1],
            [4, 64, 1],
            [5, 67, 2.6]
          ],
          [
            [0, 71, 2],
            [2, 67, 1],
            [3, 66, 0.9],
            [4, 65, 2],
            [6, 69, 1.8]
          ],
          [
            [0, 67, 1.5],
            [1.5, 64, 0.5],
            [2, 67, 1.6],
            [4, 69, 1],
            [5, 66, 2.8]
          ]
        ];
        const L = S === B ? LB : sec % 2 ? LA : LA2;
        let prev = 0;
        for (const [b, m, d] of L[i / 2]) {
          const n = m + K;
          this.tone(this.sw, n, t0 + b * q + (r() - 0.3) * 0.02, d * q * 0.94, 0.85, this.lb, {
            from: prev && Math.abs(prev - n) < 6 ? prev : n - 2,
            slide: 0.1 + 0.07 * r(),
            a: 0.05,
            rel: 0.22,
            vib: 13,
            lp: 2100
          });
          prev = n;
        }
      }
      if (bar % 64 === 63) this.key = [0, -2, 3, 0][Math.floor(bar / 64) % 4];
      return 4 * q;
    }
  }

  /* Slow Miles: dusty electric piano, soft drums that sit behind the beat */
  class SlowMiles extends Station {
    setup() {
      const c = this.c,
        tape = c.createBiquadFilter();
      tape.type = 'lowpass';
      tape.frequency.value = 5200;
      tape.connect(this.out);
      this.tape = tape;
      this.eb = this.gain(0.49, tape, 0.3);
      this.gb = this.gain(0.88, tape, 0.35);
      this.bb = this.gain(0.22, tape, 0);
      this.db = this.gain(0.64, tape, 0.06);
      this.send.gain.value = 0.7;
      this.bpm = 73;
      const l = c.createOscillator(),
        g = c.createGain();
      l.frequency.value = 0.42;
      g.gain.value = 0.0026;
      l.connect(g);
      l.start();
      this.wob = g;
      const s = c.createBufferSource();
      s.buffer = this.k.bank.crackle || (this.k.bank.crackle = this.k.crackle());
      s.loop = true;
      const cg = c.createGain();
      cg.gain.value = 0.16;
      s.connect(cg);
      cg.connect(tape);
      s.start();
      this.mot = null;
    }
    play1(t0, bar) {
      const r = this.r,
        q = 60 / this.bpm,
        st = q / 4,
        sw = i => t0 + i * st + (i % 2 ? st * 0.2 : 0);
      const C = [
          [[57, 62, 65, 72], 46, 'Bb'],
          [[55, 60, 64, 67], 45, 'Am'],
          [[53, 57, 60, 64], 38, 'Dm'],
          [[53, 57, 60, 67], 38, 'Dm'],
          [[53, 58, 62, 69], 43, 'Gm'],
          [[53, 58, 62, 67], 36, 'C'],
          [[52, 57, 60, 67], 41, 'F'],
          [[52, 57, 62, 67], 41, 'F']
        ],
        D = [
          [[57, 62, 65, 69], 43, 'Gm'],
          [[58, 62, 64, 69], 36, 'C'],
          [[57, 60, 64, 67], 41, 'F'],
          [[55, 60, 62, 65], 38, 'Dm'],
          [[57, 62, 65, 72], 46, 'Bb'],
          [[56, 61, 65, 72], 46, 'Bbm'],
          [[55, 60, 64, 69], 41, 'F'],
          [[55, 60, 64, 69], 41, 'F']
        ];
      const sec = Math.floor(bar / 8),
        S = sec % 4 === 2 ? D : C,
        [v, b] = S[bar % 8];
      const roll = 0.014 + r() * 0.012;
      const strike = (t, a, len) =>
        v.forEach((m, i) => this.ep(m, t + i * roll, a * (0.85 + 0.3 * r()), len ? { len, rel: 0.3 } : {}));
      strike(sw(0), 0.62);
      if (r() < 0.75) strike(sw(7), 0.3, st * 1.6);
      strike(sw(10), 0.46, st * 5);
      if (sec > 0) {
        const bs = (s, m, l, a) => this.tone('sine', m, sw(s), l * st, a, this.bb, { a: 0.012, sus: 0.5, rel: 0.09 });
        bs(0, b, 5.5, 0.85);
        bs(7, b + (r() < 0.5 ? 7 : 12), 1.6, 0.5);
        bs(10, b, 4, 0.72);
        if (r() < 0.4) bs(15, b + (r() < 0.5 ? 2 : -1), 0.8, 0.42);
        const br = bar % 8 === 7;
        this.hit('soft', sw(0), 0.95, this.db);
        this.hit('soft', sw(7), 0.42, this.db);
        this.hit('soft', sw(10), 0.82, this.db);
        if (!br) this.hit('soft', sw(10) + st * 0.02, 0.1, this.db);
        this.hit('snare', sw(4) + 0.016, 0.4, this.db, 0.94);
        this.hit('snare', sw(12) + 0.018, 0.44, this.db, 0.94);
        this.hit('rim', sw(12) + 0.018, 0.12, this.db);
        if (br) this.hit('snare', sw(15), 0.16, this.db, 1.05);
        for (let i = 0; i < 16; i += 2)
          this.hit('hat', sw(i) + (r() - 0.5) * 0.006, (i % 4 ? 0.17 : 0.1) * (0.8 + 0.4 * r()), this.db, 0.92, 0.2);
        for (const i of [3, 11]) if (r() < 0.5) this.hit('hat', sw(i), 0.06, this.db, 1, 0.2);
      }
      /* a small tune, said twice, then answered */
      if (sec % 4 === 1 || sec % 4 === 3) {
        const sc = [60, 62, 65, 67, 69, 72, 74, 77];
        if (bar % 4 === 0 || !this.mot) {
          const R = pick(r, [
            [0, 3, 6, 10],
            [2, 5, 6, 8],
            [0, 2, 3, 8, 11],
            [4, 6, 7, 10, 14]
          ]);
          let p = 2 + Math.floor(r() * 4);
          this.mot = R.map(s => {
            p = clamp(p + pick(r, [-2, -1, -1, 1, 1, 2]), 0, 7);
            return [s, p];
          });
        }
        const ans = bar % 4 === 3;
        if (bar % 4 !== 2)
          this.mot.forEach(([s, p], i) => {
            let m = sc[ans && i > 1 ? Math.max(0, p - 1) : p];
            if (S[bar % 8][2] === 'Bbm' && m % 12 === 2) m -= 1;
            this.gtr(m, sw(s) + (r() - 0.5) * 0.01, 0.55 + 0.2 * r(), { br: 0.55, len: st * 3, rel: 0.5 });
          });
      }
      return 4 * q;
    }
  }

  /* Night Drive: warm synths, a pulse in the bass and echoes */
  class NightDrive extends Station {
    setup() {
      const c = this.c;
      this.duck = c.createGain();
      this.duck.connect(this.out);
      this.pb = this.gain(0.09, this.duck, 0.5);
      this.ab = this.gain(0.155, this.duck, 0.25);
      this.bb = this.gain(0.19, this.duck, 0);
      this.db = this.gain(0.5, this.out, 0.05);
      this.sb = this.gain(0.8, this.out, 0.75);
      this.lb = this.gain(0.086, this.out, 0.9);
      this.send.gain.value = 0.85;
      this.bpm = 86;
      const d = c.createDelay(1.5),
        f = c.createGain(),
        g = c.createGain(),
        lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 2600;
      d.delayTime.value = (60 / this.bpm) * 0.75;
      f.gain.value = 0.42;
      g.gain.value = 0.5;
      this.ab.connect(d);
      this.lb.connect(d);
      d.connect(lp);
      lp.connect(f);
      f.connect(d);
      lp.connect(g);
      g.connect(this.out);
    }
    play1(t0, bar) {
      const r = this.r,
        q = 60 / this.bpm,
        st = q / 4,
        sec = Math.floor(bar / 8),
        i = bar % 8,
        half = i >> 1;
      const A = [
          [[57, 60, 64, 71], 33],
          [[53, 57, 60, 67], 29],
          [[55, 60, 64, 74], 36],
          [[55, 59, 62, 64], 31]
        ],
        B = [
          [[53, 57, 60, 64], 38],
          [[55, 59, 62, 64], 28],
          [[53, 57, 60, 64], 29],
          [[55, 59, 62, 69], 31]
        ],
        S = sec % 4 === 3 ? B : A,
        [v, b] = S[half],
        arp = sec !== 0 || i > 3,
        drums = sec > 0,
        lead = sec % 4 === 2 || sec % 4 === 3;
      if (i % 2 === 0)
        for (const m of v)
          for (const d of [-7, 6])
            this.tone('sawtooth', m, t0, q * 7.4, 0.5, this.pb, {
              a: 0.9,
              rel: 1.1,
              det: d + (r() - 0.5) * 3,
              lp: 520 + (sec % 4) * 120,
              lpTo: 1150 + (sec % 4) * 160,
              lpT: q * 6,
              q: 0.5
            });
      if (arp) {
        const P = [0, 2, 3, 1, 2, 3, 4, 2, 0, 2, 3, 5, 4, 3, 2, 1],
          N = [...v, v[0] + 12, v[1] + 12, v[2] + 12];
        for (let s = 0; s < 16; s++) {
          if (s % 8 === 7 && r() < 0.3) continue;
          this.tone('square', N[P[s]] + 12, t0 + s * st, st * 0.5, (s % 4 ? 0.34 : 0.5) * (0.85 + 0.3 * r()), this.ab, {
            a: 0.004,
            rel: 0.12,
            lp: 2300 + 700 * Math.sin((bar + s / 16) * 0.7),
            lpTo: 420,
            lpT: 0.16,
            q: 2
          });
        }
      }
      for (let s = 0; s < 16; s += 2)
        this.tone('sawtooth', b + (s === 14 && i % 2 ? 12 : 0), t0 + s * st, st * 1.5, s % 4 ? 0.66 : 0.5, this.bb, {
          a: 0.006,
          rel: 0.05,
          lp: 520,
          lpTo: 170,
          lpT: st * 1.6,
          q: 1.2
        });
      for (let s = 0; s < 16; s += 8)
        this.tone('sine', b + 12, t0 + s * st, st * 6, 0.5, this.bb, { a: 0.01, rel: 0.08 });
      if (drums) {
        for (const s of [0, 8]) {
          this.hit('kick', t0 + s * st, 0.92, this.db);
          const g = this.duck.gain;
          g.setValueAtTime(0.58, t0 + s * st);
          g.linearRampToValueAtTime(1, t0 + s * st + 0.26);
        }
        if (i % 4 === 3) this.hit('kick', t0 + 11 * st, 0.55, this.db);
        this.hit('snare', t0 + 4 * st, 0.6, this.sb, 0.86);
        this.hit('snare', t0 + 12 * st, 0.64, this.sb, 0.86);
        for (let s = 0; s < 16; s++)
          this.hit('hat', t0 + s * st, (s % 4 === 2 ? 0.2 : 0.08) * (0.8 + 0.4 * r()), this.db, 1.05, 0.15);
      }
      if (lead && i % 2 === 0) {
        const L =
          S === B
            ? [
                [
                  [0, 69, 3],
                  [3, 67, 1],
                  [4, 65, 3]
                ],
                [
                  [0, 67, 2],
                  [2, 64, 1],
                  [3, 62, 1],
                  [4, 64, 3.4]
                ],
                [
                  [0, 72, 3],
                  [3, 71, 1],
                  [4, 69, 3]
                ],
                [
                  [0, 71, 2],
                  [2, 69, 2],
                  [4, 67, 3.4]
                ]
              ]
            : [
                [
                  [0, 76, 2.5],
                  [2.5, 74, 0.5],
                  [3, 72, 1],
                  [4, 71, 3]
                ],
                [
                  [0, 72, 2.5],
                  [2.5, 71, 0.5],
                  [3, 69, 1],
                  [4, 67, 3]
                ],
                [
                  [0, 67, 1],
                  [1, 72, 2],
                  [3, 74, 1],
                  [4, 76, 3]
                ],
                [
                  [0, 74, 2],
                  [2, 71, 2],
                  [4, 67, 3.4]
                ]
              ];
        let p = 0;
        for (const [bt, m, d] of L[half]) {
          this.tone('triangle', m, t0 + bt * q, d * q * 0.92, 0.9, this.lb, {
            from: p || m,
            slide: 0.09,
            a: 0.04,
            rel: 0.3,
            vib: 11,
            vr: 4.7,
            lp: 2600
          });
          this.tone('sawtooth', m, t0 + bt * q, d * q * 0.92, 0.16, this.lb, {
            from: p || m,
            slide: 0.09,
            a: 0.06,
            rel: 0.3,
            lp: 1500,
            det: 5
          });
          p = m;
        }
      }
      return 4 * q;
    }
  }

  /* Big Sky: no beat at all, just long chords and a few notes left hanging */
  class BigSky extends Station {
    setup() {
      this.pb = this.gain(0.078, this.out, 0.9);
      this.eb = this.gain(0.8, this.out, 1.1);
      this.gb = this.gain(1.15, this.out, 1.0);
      this.send.gain.value = 1;
      this.bpm = 60;
    }
    play1(t0, bar) {
      const r = this.r,
        C = [
          [
            [52, 59, 63, 66, 71],
            [64, 66, 68, 71, 75, 78]
          ],
          [
            [49, 56, 59, 64, 66],
            [64, 66, 68, 71, 73, 76]
          ],
          [
            [45, 52, 56, 61, 64],
            [64, 68, 71, 73, 75, 76]
          ],
          [
            [47, 54, 59, 64, 66],
            [66, 68, 71, 73, 76, 78]
          ],
          [
            [44, 51, 59, 63, 66],
            [66, 68, 71, 75, 78]
          ],
          [
            [45, 52, 59, 61, 68],
            [64, 68, 71, 73, 76]
          ]
        ],
        O = [0, 1, 2, 3, 0, 4, 5, 3],
        [v, sc] = C[O[bar % 8]],
        L = 8.6;
      for (const m of v)
        for (const d of [-5, 5])
          this.tone('sawtooth', m, t0, L * 0.82, 0.5, this.pb, {
            a: 2.6,
            rel: 3.2,
            det: d,
            lp: 380,
            lpTo: 900,
            lpT: L * 0.6,
            q: 0.3
          });
      this.tone('sine', v[0] - 12, t0, L * 0.8, 0.9, this.pb, { a: 2, rel: 2.6 });
      let t = 0.3 + r() * 1.2,
        p = Math.floor(r() * sc.length);
      while (t < L - 0.4) {
        p = clamp(p + pick(r, [-2, -1, 1, 1, 2]), 0, sc.length - 1);
        const m = sc[p];
        r() < 0.66 ? this.ep(m, t0 + t, 0.22 + 0.22 * r()) : this.gtr(m - 12, t0 + t, 0.3 + 0.16 * r(), { br: 0.7 });
        if (r() < 0.25) this.ep(m + 12, t0 + t + 0.16, 0.12);
        t += pick(r, [0.55, 0.9, 1.3, 1.9, 2.4]);
      }
      return L;
    }
  }
  const STATIONS = [
    ['Red Dirt', 'Slide guitar', RedDirt],
    ['Slow Miles', 'Lo-fi keys', SlowMiles],
    ['Night Drive', 'Late synths', NightDrive],
    ['Big Sky', 'Open and quiet', BigSky]
  ];
  RT.STATIONS = STATIONS.map(s => [s[0], s[1]]).concat([['Radio off', 'Just the road']]);

  /* ---------- everything joined together ---------- */
  const S = (RT.sound = { on: false, station: 0, vol: 0.8, fx: 0.8 });
  let c,
    kit,
    master,
    music,
    fx,
    room,
    roomIn,
    st = null,
    n = {},
    timer = 0;
  const build = ctx => {
    c = ctx;
    kit = new Kit(c);
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.ratio.value = 2.6;
    comp.attack.value = 0.012;
    comp.release.value = 0.28;
    master = c.createGain();
    master.gain.value = 1;
    master.connect(comp);
    const lim = c.createDynamicsCompressor();
    lim.threshold.value = -3;
    lim.ratio.value = 16;
    lim.attack.value = 0.002;
    lim.release.value = 0.1;
    const mk = c.createGain();
    mk.gain.value = 1.35;
    comp.connect(mk);
    mk.connect(lim);
    lim.connect(c.destination);
    music = c.createGain();
    music.gain.value = S.vol;
    music.connect(master);
    fx = c.createGain();
    fx.gain.value = S.fx;
    fx.connect(master);
    room = c.createConvolver();
    room.normalize = false;
    room.buffer = kit.room(3.1, 0.55);
    roomIn = c.createGain();
    roomIn.connect(room);
    const rg = c.createGain();
    rg.gain.value = 0.5;
    room.connect(rg);
    rg.connect(music);
    n.fxRoom = c.createGain();
    n.fxRoom.gain.value = 0.25;
    const r2 = c.createConvolver();
    r2.normalize = false;
    r2.buffer = kit.room(2.2, 0.4);
    n.fxRoom.connect(r2);
    r2.connect(fx);
  };
  const loop = (buf, type, f, q, g) => {
    const s = c.createBufferSource(),
      b = c.createBiquadFilter(),
      v = c.createGain();
    s.buffer = buf;
    s.loop = true;
    b.type = type;
    b.frequency.value = f;
    b.Q.value = q;
    v.gain.value = g;
    s.connect(b);
    b.connect(v);
    v.connect(fx);
    s.start(0, Math.random() * buf.duration * 0.8);
    return { s, b, v };
  };
  S.start = () => {
    if (S.on) {
      c.resume && c.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      if (navigator.audioSession) navigator.audioSession.type = 'playback';
    } catch (e) {}
    let ctx;
    try {
      ctx = new AC({ latencyHint: 'balanced' });
    } catch (e) {
      ctx = new AC();
    }
    build(ctx);
    c.resume && c.resume();
    S.on = true;
    const pink = kit.noise(5, 1),
      white = kit.noise(3);
    n.road = loop(pink, 'lowpass', 420, 0.4, 0);
    n.tyre = loop(pink, 'bandpass', 900, 0.5, 0);
    n.wind = loop(pink, 'bandpass', 480, 0.45, 0);
    n.gravel = loop(white, 'bandpass', 1900, 0.7, 0);
    n.water = loop(white, 'bandpass', 760, 0.35, 0);
    /* engine: two soft saws and a low hum */
    n.eg = c.createGain();
    n.eg.gain.value = 0;
    n.ef = c.createBiquadFilter();
    n.ef.type = 'lowpass';
    n.ef.frequency.value = 200;
    n.ef.Q.value = 0.8;
    n.ef.connect(n.eg);
    n.eg.connect(fx);
    n.osc = [
      ['sawtooth', 1, 0.34],
      ['sawtooth', 0.5, 0.42],
      ['triangle', 0.25, 0.6]
    ].map(([t, k, g]) => {
      const o = c.createOscillator(),
        v = c.createGain();
      o.type = t;
      o.frequency.value = 60 * k;
      v.gain.value = g;
      o.connect(v);
      v.connect(n.ef);
      o.start();
      return [o, k];
    });
    /* crickets: two high tones that chirp in threes */
    n.cr = c.createGain();
    n.cr.gain.value = 0;
    n.cr.connect(fx);
    [
      [4350, 17, 0.6, -0.5],
      [4720, 21, 0.45, 0.5]
    ].forEach(([f, a, g, p]) => {
      const o = c.createOscillator(),
        am = c.createOscillator(),
        ag = c.createGain(),
        v = c.createGain(),
        slow = c.createOscillator(),
        sg = c.createGain(),
        v2 = c.createGain(),
        pn = c.createStereoPanner ? c.createStereoPanner() : c.createGain();
      o.frequency.value = f;
      am.type = 'square';
      am.frequency.value = a;
      ag.gain.value = 0.5 * g;
      v.gain.value = 0.5 * g;
      am.connect(ag);
      ag.connect(v.gain);
      slow.type = 'square';
      slow.frequency.value = 1.3 + p * 0.5;
      sg.gain.value = 0.5;
      v2.gain.value = 0.5;
      slow.connect(sg);
      sg.connect(v2.gain);
      if (pn.pan) pn.pan.value = p;
      o.connect(v);
      v.connect(v2);
      v2.connect(pn);
      pn.connect(n.cr);
      o.start();
      am.start();
      slow.start();
    });
    S.set(S.station, true);
    /* get the instruments ready a little at a time */
    if (RT.addJob)
      RT.addJob(
        (function* () {
          for (const k of ['stomp', 'shake', 'brush', 'soft', 'snare', 'hat', 'rim', 'kick']) {
            kit.hit(k);
            yield;
          }
          for (let m = 39; m <= 78; m += 3) {
            kit.note('string', m);
            yield;
          }
          for (let m = 48; m <= 92; m += 4) {
            kit.note('keys', m);
            yield;
          }
        })()
      );
  };
  S.pause = () => {
    c && c.suspend && c.suspend();
  };
  S.resume = () => {
    c && c.resume && c.resume();
  };
  S.volume = (m, f) => {
    if (m !== undefined) S.vol = m;
    if (f !== undefined) S.fx = f;
    if (c) {
      music.gain.setTargetAtTime(S.vol, c.currentTime, 0.1);
      fx.gain.setTargetAtTime(S.fx, c.currentTime, 0.1);
    }
  };
  S.set = (i, first) => {
    S.station = i;
    if (!c) return;
    const t = c.currentTime;
    if (st) {
      const o = st;
      o.dead = true;
      o.out.gain.cancelScheduledValues(t);
      o.out.gain.setTargetAtTime(0, t, 0.12);
      o.wet.gain.setTargetAtTime(0, t, 0.2);
      setTimeout(() => {
        try {
          o.out.disconnect();
          o.wet.disconnect();
        } catch (e) {}
      }, 2500);
      st = null;
    }
    if (!first) S.tune();
    if (STATIONS[i]) {
      const K = STATIONS[i][2];
      K.prototype.seed = (Date.now() % 1e6) + i;
      st = new K(kit, music, roomIn);
      st.t = t + (first ? 0.5 : 0.45);
      st.out.gain.setValueAtTime(0, t);
      st.out.gain.setTargetAtTime(1, t + (first ? 0.3 : 0.35), first ? 0.9 : 0.25);
    }
  };
  const burst = (type, f, q, g, len, f2, dest, pan = 0) => {
    if (!c) return;
    const t = c.currentTime + 0.005,
      s = c.createBufferSource(),
      b = c.createBiquadFilter(),
      v = c.createGain();
    s.buffer = kit.bank.w || (kit.bank.w = kit.noise(2));
    b.type = type;
    b.frequency.setValueAtTime(f, t);
    if (f2) b.frequency.exponentialRampToValueAtTime(f2, t + len);
    b.Q.value = q;
    v.gain.setValueAtTime(0, t);
    v.gain.linearRampToValueAtTime(g, t + Math.min(0.02, len * 0.3));
    v.gain.exponentialRampToValueAtTime(0.0005, t + len);
    s.connect(b);
    b.connect(v);
    let o = v;
    if (pan && c.createStereoPanner) {
      const p = c.createStereoPanner();
      p.pan.value = pan;
      v.connect(p);
      o = p;
    }
    o.connect(dest || fx);
    s.start(t, Math.random());
    s.stop(t + len + 0.05);
  };
  const beep = (type, f, t, len, g, o = {}) => {
    const s = c.createOscillator(),
      v = c.createGain(),
      q = c.createBiquadFilter();
    s.type = type;
    s.frequency.setValueAtTime(f, t);
    for (const [a, b] of o.to || []) s.frequency.linearRampToValueAtTime(b, t + a);
    q.type = 'lowpass';
    q.frequency.value = o.lp || 6000;
    v.gain.setValueAtTime(0, t);
    v.gain.linearRampToValueAtTime(g, t + (o.a || 0.01));
    v.gain.setValueAtTime(g, t + Math.max(o.a || 0.01, len - (o.r || 0.05)));
    v.gain.linearRampToValueAtTime(0, t + len);
    s.connect(q);
    q.connect(v);
    v.connect(o.dest || fx);
    if (o.wet) {
      const w = c.createGain();
      w.gain.value = o.wet;
      v.connect(w);
      w.connect(n.fxRoom);
    }
    s.start(t);
    s.stop(t + len + 0.05);
  };
  S.tune = () => burst('bandpass', 700, 1.2, 0.1, 0.34, 3400);
  S.horn = (g = 0.5, k = 1) => {
    if (!c) return;
    const t = c.currentTime;
    for (const [a, l] of [
      [0, 0.16],
      [0.23, 0.34]
    ])
      for (const f of [392, 494]) beep('sawtooth', f * k, t + a, l, 0.085 * g, { lp: 1500, wet: 0.5 });
  };
  S.whoosh = (g = 1, size = 1) => {
    if (!c) return;
    const t = c.currentTime,
      s = c.createBufferSource(),
      b = c.createBiquadFilter(),
      v = c.createGain();
    s.buffer = kit.bank.pk || (kit.bank.pk = kit.noise(3, 1));
    b.type = 'bandpass';
    b.Q.value = 0.5;
    b.frequency.setValueAtTime(900 / size, t);
    b.frequency.exponentialRampToValueAtTime(260 / size, t + 0.9 * size);
    v.gain.setValueAtTime(0.0001, t);
    v.gain.exponentialRampToValueAtTime(0.55 * g, t + 0.2);
    v.gain.exponentialRampToValueAtTime(0.0005, t + 1.1 * size);
    s.connect(b);
    b.connect(v);
    if (c.createStereoPanner) {
      const p = c.createStereoPanner();
      p.pan.setValueAtTime(-0.15, t);
      p.pan.linearRampToValueAtTime(-0.85, t + 0.35);
      v.connect(p);
      p.connect(fx);
    } else v.connect(fx);
    s.start(t);
    s.stop(t + 1.3 * size);
  };
  S.shutter = () => {
    burst('highpass', 2600, 0.7, 0.34, 0.035);
    setTimeout(() => burst('bandpass', 1700, 0.8, 0.3, 0.05), 70);
  };
  S.tick = hi => burst('bandpass', hi ? 2700 : 2000, 5, 0.3, 0.028);
  S.click = () => burst('bandpass', 3200, 2, 0.1, 0.02);
  /* wild things, chosen by place and hour */
  const bird = () => {
    const t = c.currentTime + 0.02,
      f = 2600 + Math.random() * 1700,
      k = 2 + Math.floor(Math.random() * 4),
      p = c.createStereoPanner ? c.createStereoPanner() : c.createGain();
    if (p.pan) p.pan.value = Math.random() * 1.6 - 0.8;
    p.connect(fx);
    const up = Math.random() < 0.5;
    for (let i = 0; i < k; i++)
      beep('sine', f * (1 + i * 0.03), t + i * (0.09 + 0.05 * Math.random()), 0.07, 0.018 + 0.02 * Math.random(), {
        to: [
          [0.035, f * (up ? 1.25 : 0.82)],
          [0.07, f * (up ? 0.95 : 1.1)]
        ],
        a: 0.012,
        r: 0.02,
        dest: p,
        wet: 0.5
      });
  };
  const hawk = () => {
    const t = c.currentTime + 0.02;
    beep('sawtooth', 2500, t, 1.15, 0.014, {
      to: [
        [0.12, 3050],
        [0.5, 2700],
        [1.15, 1850]
      ],
      a: 0.05,
      r: 0.5,
      lp: 3600,
      wet: 1.3
    });
  };
  const coyote = () => {
    const t = c.currentTime + 0.02,
      f = 520 + Math.random() * 120;
    beep('triangle', f * 0.8, t, 2.2, 0.022, {
      to: [
        [0.35, f * 1.5],
        [1.2, f * 1.62],
        [2.2, f * 0.95]
      ],
      a: 0.15,
      r: 0.7,
      lp: 1600,
      wet: 1.8
    });
    if (Math.random() < 0.6)
      for (let i = 0; i < 4; i++)
        beep('triangle', f * 1.3, t + 2.5 + i * 0.19, 0.13, 0.016, {
          to: [
            [0.06, f * 1.75],
            [0.13, f * 1.2]
          ],
          lp: 1700,
          wet: 1.8
        });
  };
  let wild = 5,
    gear = 0,
    rpm = 900,
    tickT = 0;
  /* ---------- trains: rumble and hiss of steel wheels, the clack of rail joints, an engine at the front ---------- */
  const laySteel = () => {
    const T = (n.tr = {
      out: c.createGain(),
      lp: c.createBiquadFilter(),
      pan: c.createStereoPanner ? c.createStereoPanner() : c.createGain(),
      eng: c.createGain(),
      epan: c.createStereoPanner ? c.createStereoPanner() : c.createGain(),
      elp: c.createBiquadFilter(),
      next: 0
    });
    T.out.gain.value = 0;
    T.eng.gain.value = 0;
    T.lp.type = T.elp.type = 'lowpass';
    T.lp.frequency.value = 900;
    T.elp.frequency.value = 900;
    T.out.connect(T.lp);
    T.lp.connect(T.pan);
    T.pan.connect(fx);
    T.eng.connect(T.elp);
    T.elp.connect(T.epan);
    T.epan.connect(fx);
    T.epan.connect(n.fxRoom);
    const pink = kit.bank.pk || (kit.bank.pk = kit.noise(3, 1)),
      strip = (buf, type, f, q, g, to) => {
        const s = c.createBufferSource(),
          b = c.createBiquadFilter(),
          v = c.createGain();
        s.buffer = buf;
        s.loop = true;
        b.type = type;
        b.frequency.value = f;
        b.Q.value = q;
        v.gain.value = g;
        s.connect(b);
        b.connect(v);
        v.connect(to);
        s.start(0, Math.random() * 2);
        return { s, b, v };
      };
    T.low = strip(pink, 'bandpass', 105, 0.7, 0.3, T.out);
    T.mid = strip(pink, 'bandpass', 460, 0.45, 0.3, T.out);
    T.hiss = strip(pink, 'bandpass', 2400, 0.7, 0.26, T.out);
    /* diesel: two deep notes that beat slowly against each other */
    T.dg = c.createGain();
    T.dg.gain.value = 0;
    T.dg.connect(T.eng);
    T.dos = [
      [52, 0.5],
      [78.6, 0.34],
      [104.7, 0.16]
    ].map(([f, g]) => {
      const o = c.createOscillator(),
        v = c.createGain();
      o.type = 'sawtooth';
      o.frequency.value = f;
      v.gain.value = g * 0.3;
      o.connect(v);
      v.connect(T.dg);
      o.start();
      return [o, f];
    });
    /* steam: breath let out in even puffs */
    T.sg = c.createGain();
    T.sg.gain.value = 0;
    T.sg.connect(T.eng);
    const am = c.createGain();
    am.gain.value = 0.42;
    am.connect(T.sg);
    T.puff = c.createOscillator();
    T.puff.type = 'sawtooth';
    T.puff.frequency.value = 4;
    const inv = c.createGain();
    inv.gain.value = -0.42;
    T.puff.connect(inv);
    inv.connect(am.gain);
    T.puff.start();
    strip(pink, 'bandpass', 420, 0.7, 0.62, am);
    strip(pink, 'bandpass', 1250, 0.6, 0.5, am);
    strip(pink, 'bandpass', 95, 0.8, 0.2, am);
  };
  /* a steam whistle or a diesel's horn, far off or near; lens are the lengths of the calls */
  S.whistle = (kind, near = 120, pan = 0, lens = [1.1, 1.1, 0.35, 1.9]) => {
    if (!c || (c.state !== 'running' && !S.force)) return 0;
    const t0 = c.currentTime + 0.03,
      g = 0.13 * Math.min(1, Math.pow(60 / (near + 30), 0.62)) * (kind === 'steam' ? 0.4 : 1),
      p = c.createStereoPanner ? c.createStereoPanner() : c.createGain();
    if (p.pan) p.pan.value = clamp(pan, -0.85, 0.85);
    p.connect(fx);
    let t = t0;
    const wet = 1.1 + clamp(near / 260) * 1.6;
    for (const L of lens) {
      if (kind === 'steam') {
        for (const [f, a] of [
          [329.6, 1],
          [392, 0.85],
          [466.2, 0.8],
          [587.3, 0.55]
        ]) {
          beep('triangle', f * 0.93, t, L, g * a, {
            to: [
              [0.14, f],
              [Math.max(0.2, L - 0.22), f * 1.004],
              [L, f * 0.9]
            ],
            a: 0.07,
            r: 0.16,
            lp: 1500 + 9000 / (1 + near / 40),
            dest: p,
            wet
          });
          beep('sine', f * 2 * 0.93, t, L, g * a * 0.22, {
            to: [
              [0.14, f * 2],
              [L, f * 1.82]
            ],
            a: 0.09,
            r: 0.16,
            dest: p,
            wet: wet * 0.7
          });
        }
        const s = c.createBufferSource(),
          b = c.createBiquadFilter(),
          v = c.createGain();
        s.buffer = kit.bank.w || (kit.bank.w = kit.noise(2));
        s.loop = true;
        b.type = 'bandpass';
        b.frequency.value = 1900;
        b.Q.value = 0.8;
        v.gain.setValueAtTime(0, t);
        v.gain.linearRampToValueAtTime(g * 0.9, t + 0.05);
        v.gain.setValueAtTime(g * 0.5, t + L - 0.12);
        v.gain.linearRampToValueAtTime(0, t + L);
        s.connect(b);
        b.connect(v);
        v.connect(p);
        s.start(t);
        s.stop(t + L + 0.05);
      } else
        for (const [f, a] of [
          [311.1, 1],
          [370, 0.9],
          [415.3, 0.8],
          [493.9, 0.75],
          [622.3, 0.5]
        ])
          beep('sawtooth', f * 0.985, t, L, g * a * 0.46, {
            to: [
              [0.1, f],
              [Math.max(0.15, L - 0.1), f],
              [L, f * 0.97]
            ],
            a: 0.06,
            r: 0.12,
            lp: 700 + 2600 / (1 + near / 60),
            dest: p,
            wet
          });
      t += L + 0.24;
    }
    return t - t0;
  };
  /* q: near and pan of the closest car, loco and lpan of the engine, v its speed, kind, rush how fast it is closing in, inside the car or not */
  S.train = (dt, q) => {
    if (!S.force && (!S.on || !c || c.state !== 'running')) return;
    if (!q && !n.tr) return;
    if (!n.tr) laySteel();
    const T = n.tr,
      t = c.currentTime,
      to = (p, v, k = 0.12) => p.setTargetAtTime(v, t, k);
    if (!q) {
      if (!T.off) {
        T.off = true;
        to(T.out.gain, 0, 0.5);
        to(T.eng.gain, 0, 0.5);
      }
      return;
    }
    T.off = false;
    const s = clamp(q.v / 24),
      a = 1 / (1 + (q.near / 19) ** 2),
      b = 1 / (1 + (q.loco / 26) ** 2),
      dim = q.inside ? 0.62 : 1,
      dop = 1 + clamp(q.rush / 340, -0.16, 0.16);
    to(T.out.gain, s * dim * (a * 0.62 + 0.02 * clamp(1 - q.near / 700)));
    to(T.lp.frequency, (q.inside ? 700 : 1000) + 5200 * a);
    if (T.pan.pan) to(T.pan.pan, clamp(q.pan * 0.8, -0.8, 0.8));
    to(T.low.s.playbackRate, (0.75 + 0.4 * s) * dop);
    to(T.mid.s.playbackRate, (0.75 + 0.4 * s) * dop);
    to(T.eng.gain, dim * (b * 0.62 + 0.025 * clamp(1 - q.loco / 800)));
    to(T.elp.frequency, 420 + 4200 * b);
    if (T.epan.pan) to(T.epan.pan, clamp(q.lpan * 0.8, -0.8, 0.8));
    const st_ = q.kind === 'steam';
    to(T.sg.gain, st_ ? 0.75 : 0);
    to(T.dg.gain, st_ ? 0 : 1);
    to(T.puff.frequency, clamp(q.v * 0.27, 0.6, 7) * dop);
    for (const [o, f] of T.dos) to(o.frequency, f * dop * (0.9 + 0.12 * s), 0.3);
    /* two wheels, a gap, two wheels: every rail is twelve metres long */
    if (q.near < 90 && q.v > 2) {
      const step = 11.9 / (q.v * dop);
      if (T.next < t) T.next = t + 0.05;
      while (T.next < t + 0.25) {
        const g = 0.115 * a * dim,
          w = 1.8 / q.v;
        for (const [o, k] of [
          [0, 1],
          [w, 0.8],
          [step * 0.36, 0.55],
          [step * 0.36 + w, 0.45]
        ])
          clack(T.next + o * (1 + 0.04 * Math.random()), g * k * (0.8 + 0.4 * Math.random()));
        T.next += step;
      }
    } else T.next = 0;
  };
  const clack = (t, g) => {
    if (g < 0.004) return;
    const s = c.createBufferSource(),
      b = c.createBiquadFilter(),
      v = c.createGain();
    s.buffer =
      kit.bank.ck ||
      (kit.bank.ck = (() => {
        const L = kit.buf(kit.sr * 0.16),
          o = L.getChannelData(0);
        let lp = 0,
          ph = 0;
        const r = rng(23);
        for (let i = 0; i < o.length; i++) {
          const u = i / kit.sr,
            w = r() * 2 - 1;
          lp += (w - lp) * 0.34;
          ph += (2 * Math.PI * (92 + 70 * Math.exp(-u * 60))) / kit.sr;
          o[i] =
            (lp * Math.exp(-u * 75) * 0.9 +
              Math.sin(ph) * Math.exp(-u * 30) * 0.8 +
              Math.sin(ph * 9.7) * Math.exp(-u * 90) * 0.15) *
            Math.min(1, i / 20);
        }
        return L;
      })());
    s.playbackRate.value = 0.92 + 0.16 * Math.random();
    b.type = 'lowpass';
    b.frequency.value = 2600;
    v.gain.value = g;
    s.connect(b);
    b.connect(v);
    v.connect(n.tr.pan);
    s.start(t);
  };
  /* called every frame with what the car is doing */
  S.update = (dt, q) => {
    if (!S.on || !c || c.state !== 'running') return;
    const t = c.currentTime,
      to = (p, v, k = 0.08) => p.setTargetAtTime(v, t, k);
    const v = q.v,
      G = [0, 6, 13, 20.5, 28, 99];
    while (gear < 4 && v > G[gear + 1] + 0.6) gear++;
    while (gear > 0 && v < G[gear] - 1.2) gear--;
    const lo = G[gear],
      hi = G[gear + 1] > 50 ? 44 : G[gear + 1];
    const want = q.parked
      ? 0
      : v < 0.4
        ? 780
        : lerp(gear ? 1500 : 850, gear === 4 ? 3300 : 2900, clamp((v - lo) / (hi - lo)));
    rpm = damp(rpm, want || 780, 5, dt);
    const f = (rpm / 60) * 2;
    for (const [o, k] of n.osc) to(o.frequency, f * k * 1.0, 0.05);
    const load = clamp(0.35 + q.acc * 0.16, 0.15, 1);
    to(n.ef.frequency, 130 + rpm * 0.045 + load * 210, 0.1);
    to(n.eg.gain, q.parked ? 0 : (0.055 + 0.075 * load) * (q.inside ? 1.3 : 1), q.parked ? 0.6 : 0.12);
    const s = clamp(v / 32);
    to(n.road.v.gain, 0.115 * Math.pow(s, 1.2) * (q.inside ? 0.85 : 1));
    to(n.road.b.frequency, 170 + 520 * s);
    to(n.tyre.v.gain, 0.045 * s * s);
    to(
      n.wind.v.gain,
      0.012 +
        0.08 * s * s * (q.inside ? 0.5 : 1) +
        (q.parked ? 0.04 + 0.032 * Math.sin(t * 0.37) * Math.sin(t * 0.13) : 0),
      0.3
    );
    to(n.wind.b.frequency, 330 + 520 * s + 90 * Math.sin(t * 0.5), 0.3);
    to(n.gravel.v.gain, q.off * Math.min(1, v / 9) * (0.1 + 0.05 * Math.random()), 0.04);
    to(n.water.v.gain, q.water * 0.055 * (1 - 0.5 * s), 0.5);
    to(n.cr.gain, q.night * (q.parked ? 0.02 : 0.01 * (1 - s * 0.6)), 0.8);
    to(n.fxRoom.gain, q.tunnel ? 1 : 0.25, 0.1);
    if (!!q.tunnel !== !!n.tun) {
      n.tun = !!q.tunnel;
      n.tun ? n.eg.connect(n.fxRoom) : n.eg.disconnect(n.fxRoom);
    }
    if (q.blink) {
      tickT -= dt;
      if (tickT < 0) {
        tickT = 0.38;
        n.tk = !n.tk;
        S.tick(n.tk);
      }
    }
    wild -= dt * (q.parked ? 2.2 : 1);
    if (wild < 0) {
      wild = 5 + Math.random() * 11;
      const k = q.kind;
      if (q.night > 0.6) {
        if (k > 1 && Math.random() < 0.4) {
          coyote();
          wild += 14;
        }
      } else if (k < 2 || k === 2 || k === 3) (Math.random() < 0.82 ? bird : hawk)();
      else if (Math.random() < 0.45) hawk();
      else bird();
    }
    S.train(dt, q.train);
    if (st) st.run(t + 0.9);
  };
  /* for testing: play a station, or any set of sounds, into a file */
  S.trial = async (sec, f) => {
    const o = new OfflineAudioContext(2, 44100 * sec, 44100),
      keep = [c, kit, master, music, fx, room, roomIn, n];
    n = {};
    build(o);
    S.force = true;
    f(0);
    for (let t = 0.05; t < sec - 0.1; t += 0.05)
      o.suspend(t).then(() => {
        f(o.currentTime);
        o.resume();
      });
    const b = await o.startRendering();
    S.force = false;
    [c, kit, master, music, fx, room, roomIn, n] = keep;
    return b;
  };
  S.offline = async (i, sec, only) => {
    const o = new OfflineAudioContext(2, 44100 * sec, 44100);
    const keep = [c, kit, master, music, fx, room, roomIn, n];
    n = {};
    build(o);
    STATIONS[i][2].prototype.seed = 5;
    const s = new STATIONS[i][2](kit, music, roomIn);
    if (only) {
      s.bar = 8;
      for (const k of ['gb', 'eb', 'bb', 'db', 'lb', 'pb', 'ab', 'sb'])
        if (s[k] && !only.includes(k)) {
          const z = o.createGain();
          z.gain.value = 0;
          z.connect(o.destination);
          s[k] = z;
        }
    }
    s.out.gain.value = 1;
    s.t = 0.05;
    s.run(1.2);
    for (let t = 0.5; t < sec - 1; t += 0.5)
      o.suspend(t).then(() => {
        s.run(Math.min(sec - 0.2, o.currentTime + 1.1));
        o.resume();
      });
    const b = await o.startRendering();
    [c, kit, master, music, fx, room, roomIn, n] = keep;
    return b;
  };
})();
