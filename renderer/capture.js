'use strict';
/* Lecture d'une capture USB (USBPcap / Wireshark, .pcapng ou .pcap) : extrait les messages SysEx transportes en USB-MIDI
   (paquets de 4 octets : CIN + 3 octets MIDI), recomposes par appareil, sens et cable. Les programmes 0x4C qu'on y trouve
   (par ex. ceux renvoyes au Sound Librarian de Korg) s'importent ensuite comme un .syx. Aucune dependance. */
(function (root) {
  const LINKTYPE_USBPCAP = 249;
  const u16 = (b, o) => b[o] | (b[o + 1] << 8);
  const u32 = (b, o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;

  // -> [{ link, data:Uint8Array }]  (pcapng petit-boutiste ou pcap classique)
  function packets(bytes) {
    const b = bytes instanceof Uint8Array ? bytes : Uint8Array.from(bytes), out = [];
    if (b.length < 24) return out;
    const magic = u32(b, 0);
    if (magic === 0x0A0D0D0A) {                                  // pcapng
      if (u32(b, 8) !== 0x1A2B3C4D) return out;                  // gros-boutiste : non gere (USBPcap ecrit en petit-boutiste)
      const links = []; let pos = 0;
      while (pos + 12 <= b.length) {
        const type = u32(b, pos), len = u32(b, pos + 4);
        if (len < 12 || pos + len > b.length) break;
        if (type === 0x0A0D0D0A) links.length = 0;                // nouvelle section : les interfaces repartent de 0
        else if (type === 1) links.push(u16(b, pos + 8));
        else if (type === 6) { const cl = u32(b, pos + 20); out.push({ link: links[u32(b, pos + 8)], data: b.subarray(pos + 28, pos + 28 + cl) }); }
        else if (type === 3) { const cl = Math.min(u32(b, pos + 8), len - 16); out.push({ link: links[0], data: b.subarray(pos + 12, pos + 12 + cl) }); }
        pos += len;
      }
    } else if (magic === 0xA1B2C3D4 || magic === 0xA1B23C4D) {    // pcap classique (micro ou nanosecondes)
      const link = u32(b, 20); let pos = 24;
      while (pos + 16 <= b.length) { const cl = u32(b, pos + 8); out.push({ link, data: b.subarray(pos + 16, pos + 16 + cl) }); pos += 16 + cl; }
    }
    return out;
  }
  const isCapture = bytes => bytes.length >= 4 && [0x0A0D0D0A, 0xA1B2C3D4, 0xA1B23C4D].includes(u32(bytes, 0));

  // -> [{ dev, dir:'in'|'out', cable, data:Uint8Array }]  dir : 'in' = appareil -> ordinateur
  const SYX_LEN = { 4: 3, 5: 1, 6: 2, 7: 3 };
  function sysex(bytes) {
    const buf = new Map(), out = [];
    for (const p of packets(bytes)) {
      const d = p.data;
      if (p.link !== LINKTYPE_USBPCAP || d.length < 27) continue;
      const hl = u16(d, 0), bus = u16(d, 17), dev = u16(d, 19), ep = d[21], xfer = d[22], dl = u32(d, 23);
      if (xfer !== 3 && xfer !== 1) continue;                    // transferts bulk (ou interrupt) seulement
      const pl = d.subarray(hl, Math.min(d.length, hl + dl)), dir = ep & 0x80 ? 'in' : 'out';
      for (let i = 0; i + 3 < pl.length; i += 4) {
        const cin = pl[i] & 0x0F, cable = pl[i] >> 4, n = SYX_LEN[cin];
        if (!n) continue;
        const k = bus + ':' + dev + ':' + dir + ':' + cable; let a = buf.get(k) || [];
        for (let j = 1; j <= n; j++) { const x = pl[i + j]; if (x === 0xF0) a = []; a.push(x); }
        if (cin === 4) { buf.set(k, a); continue; }
        if (a[0] === 0xF0 && a[a.length - 1] === 0xF7) out.push({ dev, dir, cable, data: Uint8Array.from(a) });
        buf.set(k, []);
      }
    }
    return out;
  }

  root.Capture = { packets, sysex, isCapture };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.Capture;
})(typeof window !== 'undefined' ? window : globalThis);
