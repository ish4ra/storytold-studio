import React, { useEffect, useState } from 'react';
import { AbsoluteFill, continueRender, delayRender, Img, staticFile, useCurrentFrame } from 'remotion';

/** Palette: postwar Eastmancolor — tungsten amber against cool blue-grey shadow, oxblood & foil gold. */
export const TAURED = {
  ink: '#07080A',
  cream: '#EFE6D2',
  creamDim: 'rgba(239, 230, 210, 0.72)',
  gold: '#D2B06A',
  goldDeep: '#A8843F',
  oxblood: '#5E1F1C',
  graphite: '#3B3631',
  serif: '"Taured Cormorant", "Cormorant Garamond", "Iowan Old Style", Georgia, serif',
  serifItalic: '"Taured Cormorant Italic", "Cormorant Garamond", Georgia, serif',
  mono: '"Taured Courier", "Courier Prime", "Courier New", monospace',
  mincho: '"Taured Mincho", "Hiragino Mincho ProN", "Yu Mincho", serif',
};

const FONT_FILES: Array<[string, string, FontFaceDescriptors?]> = [
  ['Taured Cormorant', 'taured/fonts/CormorantGaramond.ttf', { weight: '300 700' }],
  ['Taured Cormorant Italic', 'taured/fonts/CormorantGaramond-Italic.ttf', { weight: '300 700', style: 'italic' }],
  ['Taured Courier', 'taured/fonts/CourierPrime-Regular.ttf'],
  ['Taured Mincho', 'taured/fonts/ShipporiMincho-subset.ttf'],
];

let fontsPromise: Promise<void> | null = null;
function loadFonts(): Promise<void> {
  if (!fontsPromise) {
    fontsPromise = Promise.all(
      FONT_FILES.map(async ([family, file, desc]) => {
        const face = new FontFace(family, `url(${staticFile(file)})`, desc);
        await face.load();
        (document.fonts as unknown as { add: (f: FontFace) => void }).add(face);
      })
    ).then(() => undefined);
  }
  return fontsPromise;
}

/** Blocks rendering until the bundled OFL fonts are ready, so every frame uses the real typefaces. */
export const useTauredFonts = (): boolean => {
  const [handle] = useState(() => delayRender('Loading Taured fonts'));
  const [ready, setReady] = useState(false);
  useEffect(() => {
    loadFonts()
      .then(() => setReady(true))
      .catch((err) => {
        console.error('Taured font load failed', err);
        setReady(true);
      })
      .finally(() => continueRender(handle));
  }, [handle]);
  return ready;
};

/** Organic 35mm grain: pre-rendered noise plates cycled per frame with a random offset. */
export const FilmGrain: React.FC<{ opacity?: number; seedOffset?: number }> = ({ opacity = 0.11, seedOffset = 0 }) => {
  const frame = useCurrentFrame() + seedOffset;
  const idx = frame % 8;
  const ox = ((frame * 73) % 97) - 48;
  const oy = ((frame * 131) % 89) - 44;
  return (
    <AbsoluteFill style={{ pointerEvents: 'none', mixBlendMode: 'overlay', opacity, overflow: 'hidden' }}>
      <Img
        src={staticFile(`taured/grain/g${idx}.png`)}
        style={{
          position: 'absolute',
          left: -60 + ox,
          top: -60 + oy,
          width: 1200,
          height: 2040,
          objectFit: 'cover',
          imageRendering: 'auto',
        }}
      />
    </AbsoluteFill>
  );
};

/** Soft lens vignette + a whisper of halation lift in the shadows. */
export const Vignette: React.FC<{ strength?: number }> = ({ strength = 0.62 }) => (
  <AbsoluteFill
    style={{
      pointerEvents: 'none',
      background: `radial-gradient(ellipse 78% 62% at 50% 46%, rgba(0,0,0,0) 0%, rgba(0,0,0,${(strength * 0.35).toFixed(
        3
      )}) 62%, rgba(0,0,0,${strength.toFixed(3)}) 100%)`,
    }}
  />
);
