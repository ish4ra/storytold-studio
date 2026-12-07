import React from 'react';
import { AbsoluteFill, Img, staticFile, useVideoConfig } from 'remotion';

export type ThumbnailStillProps = {
  imageSrc: string;
  topTag: string;
  headlineTop: string;
  headlineAccent: string;
  subline: string;
  calloutX: number;
  calloutY: number;
  calloutRadius: number;
  calloutLabel: string;
  sourceCredit?: string;
  hideBrand?: boolean;
};

/**
 * High-CTR Documentary Thumbnail Composer (9:16 Cover & 16:9 YouTube Thumbnail)
 * Built directly inside Remotion using real archival photographs + dramatic red/orange
 * tactical focus callouts and bold Netflix/LEMMiNO typography.
 */
export const ThumbnailStill: React.FC<ThumbnailStillProps> = ({
  imageSrc,
  topTag,
  headlineTop,
  headlineAccent,
  subline,
  calloutX,
  calloutY,
  calloutRadius,
  calloutLabel,
  sourceCredit,
  hideBrand = false,
}) => {
  const { width, height } = useVideoConfig();
  const isVertical = height > width;
  const mediaUrl = staticFile(imageSrc);

  return (
    <AbsoluteFill style={{ backgroundColor: '#05080F', overflow: 'hidden', fontFamily: 'Inter, system-ui, -apple-system, sans-serif' }}>
      {/* Dramatic high-contrast darkened archival backdrop */}
      <Img
        src={mediaUrl}
        style={{
          position: 'absolute',
          inset: -30,
          width: 'calc(100% + 60px)',
          height: 'calc(100% + 60px)',
          objectFit: 'cover',
          filter: isVertical
            ? 'grayscale(0.65) contrast(1.28) brightness(0.32) blur(18px)'
            : 'grayscale(0.35) contrast(1.24) brightness(0.76)',
          transform: isVertical ? 'scale(1.1)' : 'scale(1.06)',
        }}
      />

      {/* For 9:16 Vertical: showcase the full uncropped real archival photo cleanly in center */}
      {isVertical ? (
        <div
          style={{
            position: 'absolute',
            left: 42,
            right: 42,
            top: 520,
            height: 670,
            borderRadius: 22,
            overflow: 'hidden',
            border: '3px solid rgba(255,255,255,0.65)',
            boxShadow: '0 32px 90px rgba(0,0,0,0.92), 0 0 45px rgba(239,68,68,0.32)',
          }}
        >
          <Img
            src={mediaUrl}
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              filter: 'contrast(1.26) brightness(0.95)',
            }}
          />
          <div
            style={{
              position: 'absolute',
              inset: 0,
              background: 'linear-gradient(180deg, rgba(0,0,0,0.12) 0%, rgba(0,0,0,0.42) 100%)',
            }}
          />
        </div>
      ) : null}

      {/* Deep cinematic color-grade vignette & red-orange tension rim */}
      <AbsoluteFill
        style={{
          background: isVertical
            ? 'radial-gradient(circle at 50% 45%, rgba(239,68,68,0.14) 0%, rgba(4,7,13,0.78) 80%)'
            : 'linear-gradient(90deg, rgba(4,7,13,0.92) 0%, rgba(4,7,13,0.68) 44%, rgba(4,7,13,0.15) 75%, rgba(4,7,13,0.45) 100%)',
        }}
      />

      {/* Glowing Red Tactical Target Circle Highlighting the Exact Shock Detail */}
      <div
        style={{
          position: 'absolute',
          left: `${calloutX}%`,
          top: `${calloutY}%`,
          transform: 'translate(-50%, -50%)',
        }}
      >
        <div
          style={{
            width: calloutRadius * 2,
            height: calloutRadius * 2,
            borderRadius: '50%',
            border: '7px solid #EF4444',
            boxShadow: '0 0 42px rgba(239, 68, 68, 0.95), inset 0 0 28px rgba(239, 68, 68, 0.35)',
          }}
        />
        <div
          style={{
            position: 'absolute',
            top: calloutRadius * 2 + 16,
            left: '50%',
            transform: 'translateX(-50%)',
            whiteSpace: 'nowrap',
            padding: '10px 22px',
            borderRadius: 10,
            background: '#DC2626',
            border: '2px solid #FCA5A5',
            fontFamily: 'SF Mono, Menlo, monospace',
            fontSize: isVertical ? 26 : 24,
            fontWeight: 900,
            letterSpacing: '0.1em',
            color: '#FFFFFF',
            boxShadow: '0 10px 30px rgba(0,0,0,0.85)',
          }}
        >
          {calloutLabel}
        </div>
      </div>

      {/* Main Bold High-CTR Typography Block */}
      <div
        style={{
          position: 'absolute',
          left: isVertical ? 56 : 74,
          right: isVertical ? 56 : '46%',
          top: isVertical ? 140 : '50%',
          transform: isVertical ? undefined : 'translateY(-50%)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: isVertical ? 'center' : 'flex-start',
          textAlign: isVertical ? 'center' : 'left',
          gap: 16,
        }}
      >
        {/* Top Real Photo / True Story Pill */}
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 12,
            padding: '12px 24px',
            borderRadius: 999,
            background: 'rgba(185, 28, 28, 0.92)',
            border: '2px solid rgba(254, 202, 202, 0.85)',
            boxShadow: '0 10px 28px rgba(220, 38, 38, 0.5)',
            fontFamily: 'SF Mono, Menlo, monospace',
            fontSize: isVertical ? 24 : 22,
            fontWeight: 900,
            letterSpacing: '0.14em',
            color: '#FFFFFF',
            textTransform: 'uppercase',
          }}
        >
          ● {topTag}
        </div>

        {/* Giant 2-Line Contrast Headline */}
        <div
          style={{
            fontSize: isVertical ? 114 : 118,
            fontWeight: 900,
            lineHeight: 0.98,
            letterSpacing: '-0.02em',
            textTransform: 'uppercase',
            color: '#FFFFFF',
            textShadow: '0 10px 36px rgba(0,0,0,0.95), 0 4px 0 rgba(0,0,0,0.9)',
          }}
        >
          {headlineTop}
        </div>
        <div
          style={{
            fontSize: isVertical ? 104 : 108,
            fontWeight: 900,
            lineHeight: 0.98,
            letterSpacing: '-0.02em',
            textTransform: 'uppercase',
            color: '#FACC15',
            textShadow: '0 0 38px rgba(250, 204, 21, 0.45), 0 10px 34px rgba(0,0,0,0.95), 0 4px 0 rgba(0,0,0,0.95)',
          }}
        >
          {headlineAccent}
        </div>

        {/* Bottom Subline Pill */}
        <div
          style={{
            marginTop: 8,
            padding: '12px 24px',
            borderRadius: 12,
            background: 'rgba(15, 23, 42, 0.86)',
            border: '2px solid rgba(56, 189, 248, 0.65)',
            fontFamily: 'SF Mono, Menlo, monospace',
            fontSize: isVertical ? 28 : 26,
            fontWeight: 800,
            letterSpacing: '0.08em',
            color: '#E0F2FE',
            textTransform: 'uppercase',
          }}
        >
          {subline}
        </div>
      </div>

      {/* Bottom Clean Brand & Archival Source Stamp */}
      {!hideBrand ? (
        <div
          style={{
            position: 'absolute',
            left: 56,
            right: 56,
            bottom: isVertical ? 120 : 42,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <div
            style={{
              padding: '10px 22px',
              borderRadius: 999,
              background: 'rgba(6, 10, 18, 0.88)',
              border: '1px solid rgba(56, 189, 248, 0.5)',
              fontFamily: 'SF Mono, Menlo, monospace',
              fontSize: 22,
              fontWeight: 900,
              letterSpacing: '0.18em',
              color: '#F8FAFC',
            }}
          >
            ● STORYTOLD
          </div>
          {sourceCredit ? (
            <div
              style={{
                fontFamily: 'SF Mono, Menlo, monospace',
                fontSize: 18,
                color: '#94A3B8',
                letterSpacing: '0.1em',
                textTransform: 'uppercase',
              }}
            >
              {sourceCredit}
            </div>
          ) : null}
        </div>
      ) : null}
    </AbsoluteFill>
  );
};
