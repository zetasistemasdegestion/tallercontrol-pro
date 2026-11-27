import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Film,
  Play,
  RotateCcw,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  ELECTRONIC_TRACKS,
  ElectronicTrackId,
  getTrackBpm,
  PROMO_TECHNO_BPM,
  startPromoTechnoTrack,
  TechnoAudioSession,
} from '../utils/promoTechnoAudio';
import workshopPcHeroUrl from '../assets/images/workshop_pc_hero_1795538652762.jpg';

interface FacebookPromoVideoModalProps {
  open: boolean;
  onClose: () => void;
}

const CANVAS_SIZE = 1080;
const DURATION_MS = 21500;
const SCENE_MARKS = [0, 3400, 6900, 10700, 14000, 17000, DURATION_MS];

function clamp01(t: number): number {
  return Math.max(0, Math.min(1, t));
}

/** Silky quartic deceleration curve (Apple/Stripe commercial motion standard — never bounces or jerks) */
function easeOutQuart(t: number): number {
  const c = clamp01(t);
  return 1 - Math.pow(1 - c, 4);
}

/** Smooth quintic deceleration for ultra-fluid card & UI arrivals */
function easeOutQuint(t: number): number {
  const c = clamp01(t);
  return 1 - Math.pow(1 - c, 5);
}

/** Smooth symmetric cubic acceleration/deceleration for camera moves & transitions */
function easeInOutCubic(t: number): number {
  const c = clamp01(t);
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

/** Smooth cubic acceleration for gentle scene exits */
function easeInCubic(t: number): number {
  const c = clamp01(t);
  return c * c * c;
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawRoundedBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill?: string | CanvasGradient,
  stroke?: string | CanvasGradient,
  lineWidth = 2
) {
  roundRectPath(ctx, x, y, w, h, r);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

/** Modern frosted dark-glass card with subtle top specular rim and soft elevation shadow */
function drawGlassCard(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  accentStroke?: string
) {
  ctx.save();
  ctx.shadowColor = 'rgba(2, 6, 23, 0.55)';
  ctx.shadowBlur = 28;
  ctx.shadowOffsetY = 10;
  const bg = ctx.createLinearGradient(x, y, x, y + h);
  bg.addColorStop(0, 'rgba(30, 41, 59, 0.82)');
  bg.addColorStop(1, 'rgba(15, 23, 42, 0.91)');
  drawRoundedBox(
    ctx,
    x,
    y,
    w,
    h,
    r,
    bg,
    accentStroke || 'rgba(148, 163, 184, 0.24)',
    1.8
  );
  ctx.restore();

  // Subtle top specular highlight line
  ctx.save();
  roundRectPath(ctx, x + 1, y + 1, w - 2, h - 2, Math.max(0, r - 1));
  ctx.clip();
  const topHighlight = ctx.createLinearGradient(x, y, x + w, y);
  topHighlight.addColorStop(0, 'rgba(255,255,255,0)');
  topHighlight.addColorStop(0.5, 'rgba(255,255,255,0.24)');
  topHighlight.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = topHighlight;
  ctx.fillRect(x, y, w, 2);
  ctx.restore();
}

/**
 * Fluid editorial text entrance:
 * Instead of hard clipping or pulsing, text glides smoothly along a long quartic deceleration
 * curve with a gentle continuous micro-drift and soft opacity blend.
 */
function drawFluidText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  localMs: number,
  delayMs: number,
  durationMs: number,
  font: string,
  fill: string | CanvasGradient,
  align: CanvasTextAlign = 'left',
  slideDistanceY = 28,
  slideDistanceX = 0
) {
  const raw = (localMs - delayMs) / durationMs;
  if (raw <= 0) return;
  const t = easeOutQuart(raw);
  const alpha = easeOutQuart(Math.min(1, raw * 1.25));
  // Subtle continuous forward drift after arrival so text never freezes dead
  const postDriftY = Math.max(0, localMs - delayMs) * -0.0018;

  ctx.save();
  ctx.font = font;
  ctx.textAlign = align;
  ctx.fillStyle = fill;
  ctx.globalAlpha *= alpha;
  ctx.shadowColor = 'rgba(2, 6, 23, 0.45)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 3;
  const drawX = x + (1 - t) * slideDistanceX;
  const drawY = y + (1 - t) * slideDistanceY + postDriftY;
  ctx.fillText(text, drawX, drawY);
  ctx.restore();
}

/**
 * Applies a continuous, smooth camera drift + seamless entrance/exit glide for a scene.
 * Zero rhythmic pulsing.
 */
function getSceneMotion(localMs: number, sceneDurationMs: number) {
  const exitWindow = 420;
  const exitProgress =
    localMs > sceneDurationMs - exitWindow
      ? clamp01((localMs - (sceneDurationMs - exitWindow)) / exitWindow)
      : 0;
  const exitEase = easeInCubic(exitProgress);
  const alpha = 1 - exitEase;
  // Continuous slow upward camera glide + gentle exit lift
  const offsetY = -localMs * 0.0022 - exitEase * 24;
  return { alpha, offsetY };
}

function drawModernAtmosphere(ctx: CanvasRenderingContext2D, elapsedMs: number) {
  // Deep obsidian-navy studio backdrop
  const bg = ctx.createLinearGradient(0, 0, CANVAS_SIZE, CANVAS_SIZE);
  bg.addColorStop(0, '#050811');
  bg.addColorStop(0.5, '#0b1222');
  bg.addColorStop(1, '#070b16');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

  // Ultra-smooth, slow-drifting ambient studio lights (zero beat pulsing)
  const drift = elapsedMs * 0.00032;

  const orb1X = 850 + Math.sin(drift) * 95;
  const orb1Y = 210 + Math.cos(drift * 1.15) * 70;
  const orb1 = ctx.createRadialGradient(orb1X, orb1Y, 10, orb1X, orb1Y, 470);
  orb1.addColorStop(0, 'rgba(245, 158, 11, 0.24)');
  orb1.addColorStop(0.5, 'rgba(217, 119, 6, 0.08)');
  orb1.addColorStop(1, 'rgba(217, 119, 6, 0)');
  ctx.fillStyle = orb1;
  ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

  const orb2X = 190 + Math.cos(drift * 0.95) * 90;
  const orb2Y = 850 + Math.sin(drift * 0.85) * 75;
  const orb2 = ctx.createRadialGradient(orb2X, orb2Y, 10, orb2X, orb2Y, 480);
  orb2.addColorStop(0, 'rgba(37, 99, 235, 0.22)');
  orb2.addColorStop(0.55, 'rgba(29, 78, 216, 0.07)');
  orb2.addColorStop(1, 'rgba(29, 78, 216, 0)');
  ctx.fillStyle = orb2;
  ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

  // Steady, non-flickering architectural dot-matrix grid with slow parallax pan
  ctx.save();
  ctx.fillStyle = 'rgba(148, 163, 184, 0.13)';
  const step = 54;
  const shiftX = (elapsedMs * 0.012) % step;
  const shiftY = (elapsedMs * 0.008) % step;
  for (let x = shiftX; x < CANVAS_SIZE; x += step) {
    for (let y = shiftY; y < CANVAS_SIZE; y += step) {
      ctx.fillRect(x, y, 2, 2);
    }
  }
  ctx.restore();
}

function drawModernHudOverlay(
  ctx: CanvasRenderingContext2D,
  elapsedMs: number,
  musicEnabled: boolean
) {
  ctx.save();

  // 1) 6-segment Story-style top progress bar
  const segCount = SCENE_MARKS.length - 1;
  const padX = 40;
  const gap = 10;
  const totalW = CANVAS_SIZE - padX * 2;
  const segW = (totalW - gap * (segCount - 1)) / segCount;

  for (let i = 0; i < segCount; i++) {
    const sx = padX + i * (segW + gap);
    const segStart = SCENE_MARKS[i];
    const segEnd = SCENE_MARKS[i + 1];
    const segProg = clamp01((elapsedMs - segStart) / (segEnd - segStart));
    drawRoundedBox(ctx, sx, 22, segW, 6, 3, 'rgba(255, 255, 255, 0.16)');
    if (segProg > 0) {
      const fillGrad = ctx.createLinearGradient(sx, 0, sx + segW, 0);
      fillGrad.addColorStop(0, '#f59e0b');
      fillGrad.addColorStop(1, '#fbbf24');
      drawRoundedBox(ctx, sx, 22, Math.max(6, segW * segProg), 6, 3, fillGrad);
    }
  }

  // 2) Sleek top-left brand badge
  drawRoundedBox(
    ctx,
    56,
    54,
    330,
    46,
    23,
    'rgba(15, 23, 42, 0.74)',
    'rgba(255, 255, 255, 0.15)',
    1.5
  );
  ctx.fillStyle = '#f59e0b';
  ctx.beginPath();
  ctx.arc(84, 77, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = '800 19px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillStyle = '#f8fafc';
  ctx.textAlign = 'left';
  ctx.fillText('TALLERCONTROL PRO', 105, 84);

  // 3) Top-right smooth sine-wave audio indicator (only in HUD corner)
  if (musicEnabled) {
    const barCount = 7;
    const baseX = CANVAS_SIZE - 150;
    const baseY = 92;
    for (let i = 0; i < barCount; i++) {
      const wave = 0.5 + 0.5 * Math.sin(elapsedMs * 0.008 + i * 0.85);
      const h = 8 + wave * 20;
      const barGrad = ctx.createLinearGradient(0, baseY - h, 0, baseY);
      barGrad.addColorStop(0, '#fbbf24');
      barGrad.addColorStop(1, '#3b82f6');
      ctx.fillStyle = barGrad;
      roundRectPath(ctx, baseX + i * 13, baseY - h, 7, h, 3.5);
      ctx.fill();
    }
  }

  // 4) Minimal bottom brand signature
  ctx.font = '600 18px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillStyle = 'rgba(203, 213, 225, 0.68)';
  ctx.textAlign = 'center';
  ctx.fillText(
    'Zeta Sistemas de Gestión  ·  zetasistemasdegestion@gmail.com',
    CANVAS_SIZE / 2,
    CANVAS_SIZE - 30
  );

  ctx.restore();
}

function renderPromoFrame(
  ctx: CanvasRenderingContext2D,
  elapsedMs: number,
  contactPhone: string,
  musicEnabled: boolean,
  heroImg: HTMLImageElement | null,
  _bpm = PROMO_TECHNO_BPM
) {
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  drawModernAtmosphere(ctx, elapsedMs);

  // =========================================================================
  // SCENE 1 (0 - 3400ms): Cinematic 50mm f/3.5 Workshop & Foreground PC Hero
  // Texts are stamped from 0ms (static cover frame ready) + smooth optical Ken Burns glide
  // =========================================================================
  if (elapsedMs < 3400) {
    const local = elapsedMs;
    const { alpha: sceneAlpha } = getSceneMotion(local, 3400);
    ctx.save();
    ctx.globalAlpha = sceneAlpha;

    // 1) Pure, continuous optical Ken Burns camera dolly-in & subtle pan (ZERO beat pulsing!)
    if (heroImg && heroImg.complete && heroImg.naturalWidth > 0) {
      const progress = local / 3400;
      const zoom = 1.0 + progress * 0.072;
      const panX = -progress * 14;
      const panY = -progress * 8;
      const drawW = CANVAS_SIZE * zoom;
      const drawH = CANVAS_SIZE * zoom;
      const dx = (CANVAS_SIZE - drawW) / 2 + panX;
      const dy = (CANVAS_SIZE - drawH) / 2 + panY;
      ctx.save();
      ctx.drawImage(heroImg, dx, dy, drawW, drawH);
      ctx.restore();
    }

    // 2) Measured Cinematic Scrim (keeps PC & workshop crisp in center, high contrast top & bottom)
    const topBottomScrim = ctx.createLinearGradient(0, 0, 0, CANVAS_SIZE);
    topBottomScrim.addColorStop(0, 'rgba(5, 8, 17, 0.88)');
    topBottomScrim.addColorStop(0.32, 'rgba(5, 8, 17, 0.52)');
    topBottomScrim.addColorStop(0.54, 'rgba(5, 8, 17, 0.14)');
    topBottomScrim.addColorStop(0.76, 'rgba(5, 8, 17, 0.56)');
    topBottomScrim.addColorStop(1, 'rgba(5, 8, 17, 0.94)');
    ctx.fillStyle = topBottomScrim;
    ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

    const vignette = ctx.createRadialGradient(
      CANVAS_SIZE / 2,
      CANVAS_SIZE / 2,
      260,
      CANVAS_SIZE / 2,
      CANVAS_SIZE / 2,
      760
    );
    vignette.addColorStop(0, 'rgba(5, 8, 17, 0)');
    vignette.addColorStop(1, 'rgba(5, 8, 17, 0.45)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

    // 3) Opening Hook Typography (Visible at 100% from 0ms for static cover thumbnail,
    //    with a gentle continuous upward parallax glide during playback)
    const gentleTextGlideY = -(local / 3400) * 8;

    const pillGrad = ctx.createLinearGradient(64, 146, 470, 194);
    pillGrad.addColorStop(0, '#d97706');
    pillGrad.addColorStop(1, '#fbbf24');
    ctx.save();
    ctx.translate(0, gentleTextGlideY);
    drawRoundedBox(ctx, 64, 144, 424, 48, 24, pillGrad);
    ctx.font = '800 21px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#090d16';
    ctx.textAlign = 'center';
    ctx.fillText('¿TENÉS UN TALLER MECÁNICO?', 276, 175);

    const headlineGrad = ctx.createLinearGradient(64, 240, 880, 390);
    headlineGrad.addColorStop(0, '#fef08a');
    headlineGrad.addColorStop(0.5, '#f59e0b');
    headlineGrad.addColorStop(1, '#fb923c');

    ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 4;
    ctx.textAlign = 'left';
    ctx.font = '800 66px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('Tu taller en modo digital.', 64, 276);
    ctx.fillStyle = headlineGrad;
    ctx.fillText('Dejá el papel atrás hoy.', 64, 356);
    ctx.restore();

    // 4) Bottom Glass Invitation Banner (visible from 0ms, with smooth light-sheen sweep)
    const by = 788 + gentleTextGlideY * 0.6;
    ctx.save();
    drawGlassCard(ctx, 56, by, 968, 162, 26, 'rgba(251, 191, 36, 0.55)');

    ctx.textAlign = 'left';
    ctx.font = '800 25px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('Turnos, Reportes en PDF, Legajos Técnicos,', 88, by + 48, 648);
    ctx.fillText('Mensajería WhatsApp y Métricas de Gestión', 88, by + 82, 648);

    ctx.font = '500 21px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#fde68a';
    ctx.fillText(
      'Descubrí como modernizar la gestión de tu taller en 20 segundos',
      88,
      by + 124,
      648
    );

    // Smooth CTA badge on right (no rhythmic pulsing — uses a continuous optical sheen sweep)
    ctx.save();
    ctx.translate(874, by + 81);
    const ctaGrad = ctx.createLinearGradient(-122, -32, 122, 32);
    ctaGrad.addColorStop(0, '#d97706');
    ctaGrad.addColorStop(1, '#fbbf24');
    drawRoundedBox(ctx, -122, -32, 244, 64, 18, ctaGrad);

    // Optical light sheen gliding smoothly across CTA button
    roundRectPath(ctx, -122, -32, 244, 64, 18);
    ctx.clip();
    const sheenOffset = ((local * 0.22) % 420) - 210;
    const btnSheen = ctx.createLinearGradient(sheenOffset - 45, -32, sheenOffset + 45, 32);
    btnSheen.addColorStop(0, 'rgba(255,255,255,0)');
    btnSheen.addColorStop(0.5, 'rgba(255,255,255,0.35)');
    btnSheen.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = btnSheen;
    ctx.fillRect(-122, -32, 244, 64);

    ctx.font = '800 22px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#090d16';
    ctx.textAlign = 'center';
    ctx.fillText('MIRÁ CÓMO →', 0, 8);
    ctx.restore();

    ctx.restore();
    ctx.restore();
  }

  // =========================================================================
  // SCENE 2 (3400 - 6900ms): Smooth Multi-Plane Parallax Web & Mobile Showcase
  // =========================================================================
  else if (elapsedMs < 6900) {
    const local = elapsedMs - 3400;
    const { alpha: sceneAlpha, offsetY: sceneY } = getSceneMotion(local, 3500);
    ctx.save();
    ctx.globalAlpha = sceneAlpha;
    ctx.translate(0, sceneY);

    drawFluidText(
      ctx,
      'GESTIÓN INTELIGENTE DE SERVICIOS TÉCNICOS A VEHÍCULOS',
      CANVAS_SIZE / 2,
      194,
      local,
      0,
      700,
      '800 22px "Plus Jakarta Sans", system-ui, sans-serif',
      '#fbbf24',
      'center',
      22
    );

    const titleGrad = ctx.createLinearGradient(200, 220, 880, 315);
    titleGrad.addColorStop(0, '#ffffff');
    titleGrad.addColorStop(0.55, '#f8fafc');
    titleGrad.addColorStop(1, '#fbbf24');

    // Smooth quartic scale & vertical glide for main brand title (zero beat pulsing)
    const titleT = easeOutQuint(local / 820);
    const titleScale = 0.94 + 0.06 * titleT;
    ctx.save();
    ctx.globalAlpha *= titleT;
    ctx.translate(CANVAS_SIZE / 2, 286 + (1 - titleT) * 24);
    ctx.scale(titleScale, titleScale);
    ctx.font = '800 84px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = titleGrad;
    ctx.fillText('TallerControl Pro', 0, 0);
    ctx.restore();

    // Desktop App Frame gliding smoothly from left-bottom parallax plane
    const deskT = easeOutQuint((local - 140) / 880);
    const dx = 72 - (1 - deskT) * 36;
    const dy = 348 + (1 - deskT) * 42;

    ctx.save();
    ctx.globalAlpha *= deskT;
    drawGlassCard(ctx, dx, dy, 690, 365, 24, 'rgba(251, 191, 36, 0.35)');
    ['#ef4444', '#f59e0b', '#10b981'].forEach((c, idx) => {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(dx + 32 + idx * 22, dy + 28, 6, 0, Math.PI * 2);
      ctx.fill();
    });
    drawRoundedBox(ctx, dx + 358, dy + 14, 308, 28, 14, 'rgba(16, 185, 129, 0.18)', '#10b981', 1.2);
    ctx.font = '700 15px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#6ee7b7';
    ctx.textAlign = 'center';
    ctx.fillText('● Respaldo Google Cloud Activo', dx + 512, dy + 33);

    const kpis = [
      { l: 'Clientes', v: '148', c: '#f8fafc' },
      { l: 'Vehículos', v: '192', c: '#f8fafc' },
      { l: 'Turnos Hoy', v: '6', c: '#fbbf24' },
      { l: 'Alertas', v: '9', c: '#f87171' },
    ];
    kpis.forEach((k, idx) => {
      const kx = dx + 26 + idx * 162;
      drawRoundedBox(ctx, kx, dy + 66, 148, 92, 14, 'rgba(15, 23, 42, 0.85)', 'rgba(148,163,184,0.2)', 1);
      ctx.textAlign = 'left';
      ctx.font = '600 15px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = '#94a3b8';
      ctx.fillText(k.l, kx + 16, dy + 94);
      ctx.font = '800 34px "JetBrains Mono", monospace';
      ctx.fillStyle = k.c;
      ctx.fillText(k.v, kx + 16, dy + 140);
    });

    [
      { p: 'AF 482 KM · Corolla', st: 'En Taller', sc: '#fbbf24' },
      { p: 'A190 XYZ · Honda CB500X', st: 'Listo -> PDF', sc: '#34d399' },
    ].forEach((r, idx) => {
      const ry = dy + 180 + idx * 78;
      drawRoundedBox(ctx, dx + 26, ry, 638, 64, 14, 'rgba(30, 41, 59, 0.65)', 'rgba(148,163,184,0.16)', 1);
      ctx.textAlign = 'left';
      ctx.font = '700 20px "JetBrains Mono", monospace';
      ctx.fillStyle = '#f8fafc';
      ctx.fillText(r.p, dx + 50, ry + 40);
      ctx.textAlign = 'right';
      ctx.font = '800 18px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = r.sc;
      ctx.fillText(r.st, dx + 640, ry + 40);
    });
    ctx.restore();

    // Foreground Mobile Phone Frame gliding smoothly on a deeper parallax plane from the right
    const phoneT = easeOutQuint((local - 320) / 920);
    if (phoneT > 0.001) {
      const px = 716 + (1 - phoneT) * 54;
      const py = 390 + (1 - phoneT) * 32;
      ctx.save();
      ctx.globalAlpha *= phoneT;
      ctx.shadowColor = 'rgba(2, 6, 23, 0.75)';
      ctx.shadowBlur = 36;
      ctx.shadowOffsetX = -10;
      ctx.shadowOffsetY = 14;
      drawRoundedBox(ctx, px, py, 292, 352, 34, '#0f172a', '#f59e0b', 3);
      ctx.restore();

      ctx.save();
      ctx.globalAlpha *= phoneT;
      drawRoundedBox(ctx, px + 96, py + 14, 100, 10, 5, '#334155');
      ctx.textAlign = 'left';
      ctx.font = '800 18px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = '#fbbf24';
      ctx.fillText('ORDEN OT-0124', px + 26, py + 66);
      ctx.font = '700 22px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.fillText('Service 50.000 km', px + 26, py + 98);
      ctx.font = '500 17px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = '#94a3b8';
      ctx.fillText('Aceite + Filtros + Frenos', px + 26, py + 128);
      drawRoundedBox(ctx, px + 24, py + 154, 244, 62, 14, 'rgba(30, 41, 59, 0.9)');
      ctx.font = '800 26px "JetBrains Mono", monospace';
      ctx.fillStyle = '#ffffff';
      ctx.fillText('$ 198.500', px + 40, py + 194);

      const waGrad = ctx.createLinearGradient(px + 24, py + 236, px + 268, py + 292);
      waGrad.addColorStop(0, '#059669');
      waGrad.addColorStop(1, '#10b981');
      drawRoundedBox(ctx, px + 24, py + 238, 244, 54, 14, waGrad);
      ctx.textAlign = 'center';
      ctx.font = '800 18px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.fillText('Enviar PDF · WhatsApp', px + 146, py + 272);
      ctx.restore();
    }

    // 4 Feature Chips gliding smoothly in a staggered wave
    const chips = [
      '100% Web · Móvil y PC',
      'Respaldo Google Cloud',
      'Reportes PDF + Firma',
      '12+ Rubros Modulares',
    ];
    chips.forEach((label, idx) => {
      const ct = easeOutQuart((local - 480 - idx * 110) / 720);
      if (ct <= 0.001) return;
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const cx = 72 + col * 478;
      const cy = 772 + row * 82 + (1 - ct) * 22;
      ctx.save();
      ctx.globalAlpha *= ct;
      drawGlassCard(ctx, cx, cy, 458, 66, 16, 'rgba(245, 158, 11, 0.32)');
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.arc(cx + 30, cy + 33, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.textAlign = 'left';
      ctx.font = '700 24px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = '#f8fafc';
      ctx.fillText(label, cx + 52, cy + 42);
      ctx.restore();
    });

    ctx.restore();
  }

  // =========================================================================
  // SCENE 3 (6900 - 10700ms): Fluid Connected 3-Step Workflow Pipeline
  // =========================================================================
  else if (elapsedMs < 10700) {
    const local = elapsedMs - 6900;
    const { alpha: sceneAlpha, offsetY: sceneY } = getSceneMotion(local, 3800);
    ctx.save();
    ctx.globalAlpha = sceneAlpha;
    ctx.translate(0, sceneY);

    drawFluidText(
      ctx,
      'FLUJO AUTOMÁTICO EN 3 PASOS',
      64,
      195,
      local,
      0,
      680,
      '800 23px "Plus Jakarta Sans", system-ui, sans-serif',
      '#fbbf24',
      'left',
      20
    );
    drawFluidText(
      ctx,
      'Del Turno al PDF',
      64,
      272,
      local,
      90,
      760,
      '800 62px "Plus Jakarta Sans", system-ui, sans-serif',
      '#ffffff',
      'left',
      26
    );
    drawFluidText(
      ctx,
      'enviado por WhatsApp',
      64,
      340,
      local,
      190,
      780,
      '800 62px "Plus Jakarta Sans", system-ui, sans-serif',
      '#60a5fa',
      'left',
      26
    );

    // Smoothly drawing vertical glowing timeline connector
    const lineProg = easeInOutCubic((local - 200) / 1450);
    const lineTop = 445;
    const lineBottom = 865;
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(122, lineTop);
    ctx.lineTo(122, lineBottom);
    ctx.stroke();

    if (lineProg > 0.001) {
      const activeLineGrad = ctx.createLinearGradient(0, lineTop, 0, lineBottom);
      activeLineGrad.addColorStop(0, '#f59e0b');
      activeLineGrad.addColorStop(0.5, '#3b82f6');
      activeLineGrad.addColorStop(1, '#10b981');
      ctx.strokeStyle = activeLineGrad;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(122, lineTop);
      ctx.lineTo(122, lineTop + (lineBottom - lineTop) * lineProg);
      ctx.stroke();
    }

    const steps = [
      {
        num: '01',
        title: 'Turno en estado "Listo"',
        desc: 'Sincronizado con Google Calendar y precarga total.',
        tag: 'PRECARGA TODO',
        color: '#f59e0b',
      },
      {
        num: '02',
        title: 'Orden Digital OT-0124 en PDF',
        desc: 'Checklist técnico, repuestos, garantía y tu firma.',
        tag: 'TU LOGO EN A4',
        color: '#3b82f6',
      },
      {
        num: '03',
        title: 'Envío directo por WhatsApp',
        desc: 'Pasa solo a Entregado y actualiza el legajo técnico.',
        tag: '1 SOLO CLIC',
        color: '#10b981',
      },
    ];

    steps.forEach((st, i) => {
      const stT = easeOutQuint((local - 240 - i * 320) / 860);
      if (stT <= 0.001) return;
      const sy = 398 + i * 190 + (1 - stT) * 14;
      const sx = 186 + (1 - stT) * 44;
      ctx.save();
      ctx.globalAlpha *= stT;

      // Timeline node circle
      ctx.fillStyle = '#090d16';
      ctx.strokeStyle = st.color;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(122, 398 + i * 190 + 76, 36, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.font = '800 26px "JetBrains Mono", monospace';
      ctx.fillStyle = st.color;
      ctx.textAlign = 'center';
      ctx.fillText(st.num, 122, 398 + i * 190 + 85);

      // Sleek glass step card
      drawGlassCard(ctx, sx, sy, 830, 154, 24, `${st.color}66`);
      ctx.textAlign = 'left';
      ctx.font = '800 32px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(st.title, sx + 30, sy + 64);

      ctx.font = '500 23px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = '#cbd5e1';
      ctx.fillText(st.desc, sx + 30, sy + 108);

      drawRoundedBox(ctx, sx + 602, sy + 49, 200, 52, 14, st.color);
      ctx.font = '800 19px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = '#090d16';
      ctx.textAlign = 'center';
      ctx.fillText(st.tag, sx + 702, sy + 82);

      ctx.restore();
    });

    ctx.restore();
  }

  // =========================================================================
  // SCENE 4 (10700 - 14000ms): Fluid Executive Bento Analytics & Steady Charts
  // =========================================================================
  else if (elapsedMs < 14000) {
    const local = elapsedMs - 10700;
    const { alpha: sceneAlpha, offsetY: sceneY } = getSceneMotion(local, 3300);
    ctx.save();
    ctx.globalAlpha = sceneAlpha;
    ctx.translate(0, sceneY);

    drawFluidText(
      ctx,
      'MÉTRICAS Y CAJA EN TIEMPO REAL',
      64,
      195,
      local,
      0,
      680,
      '800 23px "Plus Jakarta Sans", system-ui, sans-serif',
      '#60a5fa',
      'left',
      20
    );
    drawFluidText(
      ctx,
      'Decidí con datos reales',
      64,
      270,
      local,
      90,
      760,
      '800 60px "Plus Jakarta Sans", system-ui, sans-serif',
      '#ffffff',
      'left',
      24
    );

    // Top 3 Smoothly Animated Counter Bento Tiles
    const counterT = easeOutQuart((local - 140) / 1150);
    const counters = [
      { label: 'Clientes Registrados', val: `${Math.round(148 * counterT)}`, accent: '#fbbf24' },
      { label: 'Vehículos Registrados', val: `${Math.round(192 * counterT)}`, accent: '#60a5fa' },
      { label: 'Retorno de Service', val: `+${Math.round(38 * counterT)}%`, accent: '#34d399' },
    ];
    counters.forEach((c, i) => {
      const cardT = easeOutQuart((local - 120 - i * 90) / 760);
      if (cardT <= 0.001) return;
      const cx = 64 + i * 324;
      const cy = 314 + (1 - cardT) * 22;
      ctx.save();
      ctx.globalAlpha *= cardT;
      drawGlassCard(ctx, cx, cy, 304, 136, 22, `${c.accent}55`);
      ctx.textAlign = 'left';
      ctx.font = '600 20px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = '#94a3b8';
      ctx.fillText(c.label, cx + 24, cy + 44);
      ctx.font = '800 54px "JetBrains Mono", monospace';
      ctx.fillStyle = c.accent;
      ctx.fillText(c.val, cx + 24, cy + 108);
      ctx.restore();
    });

    // Bottom 2-Column Glass Charts (Smooth glide-in, zero beat bounce)
    const chartsT = easeOutQuart((local - 240) / 820);
    ctx.save();
    ctx.globalAlpha *= chartsT;
    const chartOffsetY = (1 - chartsT) * 28;

    // Left: Parque por Marca
    drawGlassCard(ctx, 64, 476 + chartOffsetY, 466, 480, 26, 'rgba(245, 158, 11, 0.32)');
    ctx.textAlign = 'left';
    ctx.font = '800 26px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('Parque por Marca', 96, 528 + chartOffsetY);

    const brands = [
      { name: 'Toyota', val: 44, pct: 0.92, c1: '#d97706', c2: '#fbbf24' },
      { name: 'Volkswagen', val: 36, pct: 0.76, c1: '#1d4ed8', c2: '#60a5fa' },
      { name: 'Honda', val: 29, pct: 0.62, c1: '#059669', c2: '#34d399' },
      { name: 'Ford', val: 23, pct: 0.48, c1: '#475569', c2: '#94a3b8' },
    ];
    brands.forEach((b, i) => {
      const bt = easeOutQuart((local - 320 - i * 120) / 950);
      const by = 568 + i * 94 + chartOffsetY;
      ctx.textAlign = 'left';
      ctx.font = '700 22px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = '#e2e8f0';
      ctx.fillText(b.name, 96, by + 22);
      ctx.textAlign = 'right';
      ctx.font = '700 22px "JetBrains Mono", monospace';
      ctx.fillStyle = b.c2;
      ctx.fillText(`${Math.round(b.val * bt)} veh.`, 496, by + 22);

      drawRoundedBox(ctx, 96, by + 36, 400, 24, 12, 'rgba(15, 23, 42, 0.9)');
      if (bt > 0.02) {
        const bw = Math.max(24, 400 * b.pct * bt);
        const bg = ctx.createLinearGradient(96, 0, 96 + bw, 0);
        bg.addColorStop(0, b.c1);
        bg.addColorStop(1, b.c2);
        drawRoundedBox(ctx, 96, by + 36, bw, 24, 12, bg);
      }
    });

    // Right: Trabajos por Rubro (Smooth progressive growth, zero beat jitter!)
    drawGlassCard(ctx, 554, 476 + chartOffsetY, 462, 480, 26, 'rgba(59, 130, 246, 0.35)');
    ctx.textAlign = 'left';
    ctx.font = '800 26px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('Trabajos por Rubro', 586, 528 + chartOffsetY);

    const rubros = [
      { lbl: 'Service', h: 285, c1: '#d97706', c2: '#fbbf24' },
      { lbl: 'Frenos', h: 235, c1: '#1d4ed8', c2: '#60a5fa' },
      { lbl: 'Mecán.', h: 192, c1: '#0284c7', c2: '#38bdf8' },
      { lbl: 'Inyec.', h: 152, c1: '#059669', c2: '#34d399' },
    ];
    const baseLine = 886 + chartOffsetY;
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(584, baseLine);
    ctx.lineTo(986, baseLine);
    ctx.stroke();

    rubros.forEach((rb, i) => {
      const rt = easeOutQuart((local - 360 - i * 120) / 950);
      const rx = 602 + i * 98;
      const rh = rb.h * rt;
      if (rh > 6) {
        const bg = ctx.createLinearGradient(rx, baseLine - rh, rx, baseLine);
        bg.addColorStop(0, rb.c2);
        bg.addColorStop(1, rb.c1);
        drawRoundedBox(ctx, rx, baseLine - rh, 66, rh, 14, bg);
      }
      ctx.font = '700 19px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = '#cbd5e1';
      ctx.textAlign = 'center';
      ctx.fillText(rb.lbl, rx + 33, baseLine + 34);
    });

    ctx.restore();
    ctx.restore();
  }

  // =========================================================================
  // SCENE 5 (14000 - 17000ms): Geolocated Radar Map + Smooth WhatsApp Alert
  // =========================================================================
  else if (elapsedMs < 17000) {
    const local = elapsedMs - 14000;
    const { alpha: sceneAlpha, offsetY: sceneY } = getSceneMotion(local, 3000);
    ctx.save();
    ctx.globalAlpha = sceneAlpha;
    ctx.translate(0, sceneY);

    drawFluidText(
      ctx,
      'MAPA INTERACTIVO Y FIDELIZACIÓN',
      64,
      195,
      local,
      0,
      680,
      '800 23px "Plus Jakarta Sans", system-ui, sans-serif',
      '#34d399',
      'left',
      20
    );
    drawFluidText(
      ctx,
      'Tu taller y tus clientes',
      64,
      268,
      local,
      90,
      740,
      '800 58px "Plus Jakarta Sans", system-ui, sans-serif',
      '#ffffff',
      'left',
      24
    );
    drawFluidText(
      ctx,
      'siempre conectados',
      64,
      332,
      local,
      180,
      760,
      '800 58px "Plus Jakarta Sans", system-ui, sans-serif',
      '#34d399',
      'left',
      24
    );

    const mapT = easeOutQuart((local - 120) / 780);
    const mx = 64;
    const my = 374 + (1 - mapT) * 24;
    const mw = 952;
    const mh = 428;
    ctx.save();
    ctx.globalAlpha *= mapT;
    drawRoundedBox(ctx, mx, my, mw, mh, 28, '#0c162b', 'rgba(59, 130, 246, 0.42)', 2.5);
    roundRectPath(ctx, mx, my, mw, mh, 28);
    ctx.clip();

    // Subtle dark city blocks
    for (let bx = 0; bx < 8; bx++) {
      for (let by = 0; by < 4; by++) {
        drawRoundedBox(
          ctx,
          mx + 24 + bx * 116,
          my + 24 + by * 102,
          92,
          76,
          10,
          'rgba(30, 41, 59, 0.45)'
        );
      }
    }

    // Glowing major avenues
    ctx.strokeStyle = 'rgba(59, 130, 246, 0.35)';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(mx - 10, my + 160);
    ctx.lineTo(mx + mw + 10, my + 230);
    ctx.moveTo(mx + 290, my - 10);
    ctx.lineTo(mx + 355, my + mh + 10);
    ctx.moveTo(mx + 660, my - 10);
    ctx.lineTo(mx + 590, my + mh + 10);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(245, 158, 11, 0.42)';
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.moveTo(mx + 20, my + mh - 36);
    ctx.lineTo(mx + mw - 60, my + 48);
    ctx.stroke();

    // Smooth expanding sonar radar rings from central Workshop Pin
    const wx = mx + mw * 0.49;
    const wy = my + mh * 0.5;
    for (let ring = 0; ring < 3; ring++) {
      const rp = (local * 0.00045 + ring / 3) % 1;
      ctx.strokeStyle = `rgba(59, 130, 246, ${(1 - rp) * 0.52})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(wx, wy, 44 + rp * 220, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Glowing Amber Client Pins gliding into place (smooth quartic curve, no bounce)
    const pins: [number, number, string][] = [
      [mx + 180, my + 128, 'M'],
      [mx + 275, my + 318, 'L'],
      [mx + 715, my + 118, 'D'],
      [mx + 755, my + 295, 'C'],
      [mx + 150, my + 258, 'S'],
      [mx + 625, my + 345, 'P'],
    ];
    pins.forEach(([px, py, ch], i) => {
      const pt = easeOutQuart((local - 240 - i * 100) / 560);
      if (pt <= 0.001) return;
      ctx.save();
      ctx.globalAlpha *= pt;
      const drawPy = py - (1 - pt) * 18;

      const halo = ctx.createRadialGradient(px, drawPy, 4, px, drawPy, 44);
      halo.addColorStop(0, 'rgba(245, 158, 11, 0.46)');
      halo.addColorStop(1, 'rgba(245, 158, 11, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(px, drawPy, 44, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#f59e0b';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(px, drawPy, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.font = '800 22px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = '#090d16';
      ctx.textAlign = 'center';
      ctx.fillText(ch, px, drawPy + 8);
      ctx.restore();
    });

    // Central Royal-Blue Workshop Pin (steady & crisp, zero beat twitch)
    const wGlow = ctx.createRadialGradient(wx, wy, 10, wx, wy, 82);
    wGlow.addColorStop(0, 'rgba(37, 99, 235, 0.65)');
    wGlow.addColorStop(1, 'rgba(37, 99, 235, 0)');
    ctx.fillStyle = wGlow;
    ctx.beginPath();
    ctx.arc(wx, wy, 82, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#1d4ed8';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(wx, wy, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.font = '800 19px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.fillText('TALLER', wx, wy + 7);
    ctx.restore();

    // Sliding WhatsApp Preventive Service Alert Card at bottom
    const toastT = easeOutQuint((local - 380) / 820);
    if (toastT > 0.001) {
      const ty = 834 + (1 - toastT) * 38;
      ctx.save();
      ctx.globalAlpha *= toastT;
      drawGlassCard(ctx, 64, ty, 952, 114, 22, 'rgba(52, 211, 153, 0.55)');
      drawRoundedBox(ctx, 92, ty + 27, 60, 60, 18, '#059669');
      ctx.font = '800 28px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.fillText('✓', 122, ty + 67);

      ctx.textAlign = 'left';
      ctx.font = '800 27px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.fillText('Avisos Preventivos de Service por WhatsApp', 176, ty + 52);
      ctx.font = '500 22px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = '#a7f3d0';
      ctx.fillText('Configurás días y kilómetros de aviso y fidelizás tus clientes.', 176, ty + 88);
      ctx.restore();
    }

    ctx.restore();
  }

  // =========================================================================
  // SCENE 6 (17000 - 21500ms): Executive Closing Card -> Smooth Camera Fly-Through -> Blackout Finale
  // =========================================================================
  else {
    const local = elapsedMs - 17000;
    const introT = easeOutQuart(local / 780);

    // Camera zoom-through timing:
    // 0 - 2050ms: smooth arrival and steady reading view of Zeta Sistemas Contact Card
    // 2050 - 3050ms: continuous optical camera zoom straight into & through the Contact Phone pill
    // 3050 - 4500ms: pure pitch-black screen (#000000) with "... espero tu llamado"
    const zoomProg = clamp01((local - 2050) / 1000);
    const camZoom = 1 + Math.pow(zoomProg, 3.1) * 44;
    const focusShift = easeInOutCubic(zoomProg);

    const cardT = easeOutQuint((local - 160) / 860);
    const cy = 548 + (1 - cardT) * 32;
    const phoneTargetX = CANVAS_SIZE / 2;
    const phoneTargetY = cy + 290;

    ctx.save();
    if (zoomProg > 0) {
      const viewCenterY =
        phoneTargetY + (CANVAS_SIZE / 2 - phoneTargetY) * focusShift;
      ctx.translate(CANVAS_SIZE / 2, viewCenterY);
      ctx.scale(camZoom, camZoom);
      ctx.translate(-phoneTargetX, -phoneTargetY);
    }

    ctx.save();
    ctx.globalAlpha = introT;
    ctx.textAlign = 'center';
    drawRoundedBox(
      ctx,
      305,
      188 + (1 - introT) * 18,
      470,
      48,
      24,
      'rgba(245, 158, 11, 0.16)',
      'rgba(251, 191, 36, 0.65)',
      1.8
    );
    ctx.font = '800 21px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#fbbf24';
    ctx.fillText('ACTIVACIÓN LLAVE EN MANO', CANVAS_SIZE / 2, 219 + (1 - introT) * 18);
    ctx.restore();

    const ctaGrad = ctx.createLinearGradient(180, 290, 900, 440);
    ctaGrad.addColorStop(0, '#ffffff');
    ctaGrad.addColorStop(0.55, '#fde68a');
    ctaGrad.addColorStop(1, '#f59e0b');

    drawFluidText(
      ctx,
      'Modernizá tu taller',
      CANVAS_SIZE / 2,
      344,
      local,
      40,
      760,
      '800 70px "Plus Jakarta Sans", system-ui, sans-serif',
      '#ffffff',
      'center',
      24
    );
    drawFluidText(
      ctx,
      'con TallerControl Pro',
      CANVAS_SIZE / 2,
      426,
      local,
      130,
      800,
      '800 70px "Plus Jakarta Sans", system-ui, sans-serif',
      ctaGrad,
      'center',
      24
    );
    drawFluidText(
      ctx,
      'Con tu logo, tus rubros y carga masiva inicial de clientes.',
      CANVAS_SIZE / 2,
      492,
      local,
      220,
      800,
      '500 26px "Plus Jakarta Sans", system-ui, sans-serif',
      '#cbd5e1',
      'center',
      18
    );

    // Luminous Gradient-Border Contact Card
    ctx.save();
    ctx.globalAlpha = cardT;
    const borderGrad = ctx.createLinearGradient(104, cy, 976, cy + 356);
    borderGrad.addColorStop(0, '#f59e0b');
    borderGrad.addColorStop(0.5, '#3b82f6');
    borderGrad.addColorStop(1, '#10b981');

    drawRoundedBox(ctx, 104, cy, 872, 356, 30, borderGrad);
    drawRoundedBox(ctx, 109, cy + 5, 862, 346, 26, '#090f1d');

    // Smooth optical sheen gliding across card
    ctx.save();
    roundRectPath(ctx, 109, cy + 5, 862, 346, 26);
    ctx.clip();
    const sheenX = ((local * 0.35) % 1300) - 200;
    const sheen = ctx.createLinearGradient(sheenX, cy, sheenX + 200, cy + 350);
    sheen.addColorStop(0, 'rgba(255,255,255,0)');
    sheen.addColorStop(0.5, 'rgba(255,255,255,0.065)');
    sheen.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(109, cy + 5, 862, 346);
    ctx.restore();

    // Steady CTA badge inside contact card (zero beat pulsing)
    const btnGrad = ctx.createLinearGradient(310, cy + 40, 770, cy + 96);
    btnGrad.addColorStop(0, '#d97706');
    btnGrad.addColorStop(1, '#f59e0b');
    ctx.save();
    ctx.translate(CANVAS_SIZE / 2, cy + 68);
    drawRoundedBox(ctx, -230, -26, 460, 52, 26, btnGrad);
    ctx.font = '800 24px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#090d16';
    ctx.textAlign = 'center';
    ctx.fillText('PEDÍ TU DEMO SIN CARGO', 0, 8);
    ctx.restore();

    ctx.textAlign = 'center';
    ctx.font = '800 42px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('Zeta Sistemas de Gestión', CANVAS_SIZE / 2, cy + 166);

    ctx.font = '700 28px "JetBrains Mono", monospace';
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText('zetasistemasdegestion@gmail.com', CANVAS_SIZE / 2, cy + 222);

    // Highlighted Contact Phone / WhatsApp Target Portal that the camera zooms through
    const phoneDisplay = contactPhone.trim()
      ? `Tel / WhatsApp: ${contactPhone.trim()}`
      : 'Tel / WhatsApp · Contacto Directo';
    drawRoundedBox(
      ctx,
      180,
      phoneTargetY - 34,
      720,
      68,
      20,
      '#04130e',
      '#34d399',
      2.5
    );
    ctx.font = '800 29px "JetBrains Mono", monospace';
    ctx.fillStyle = '#34d399';
    ctx.fillText(phoneDisplay, phoneTargetX, phoneTargetY + 10);
    ctx.restore();

    ctx.restore();
  }

  drawModernHudOverlay(ctx, elapsedMs, musicEnabled);

  // Final Camera Pass-Through Blackout & "... espero tu llamado" Ending Screen
  if (elapsedMs >= 19400) {
    const blackAlpha = easeInOutCubic((elapsedMs - 19400) / 620);
    ctx.save();
    ctx.fillStyle = `rgba(0, 0, 0, ${blackAlpha})`;
    ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

    if (elapsedMs >= 20020) {
      const legendLocal = elapsedMs - 20020;
      const legendT = easeOutQuart(legendLocal / 850);
      const subtleScale = 0.97 + 0.03 * legendT + legendLocal * 0.000014;

      ctx.translate(CANVAS_SIZE / 2, CANVAS_SIZE / 2);
      ctx.scale(subtleScale, subtleScale);
      ctx.globalAlpha = legendT;

      ctx.font = '700 56px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.shadowColor = 'rgba(245, 158, 11, 0.35)';
      ctx.shadowBlur = 24;
      ctx.fillStyle = '#f8fafc';
      ctx.fillText('... espero tu llamado', 0, 16);
    }
    ctx.restore();
  }
}

export const FacebookPromoVideoModal: React.FC<FacebookPromoVideoModalProps> = ({
  open,
  onClose,
}) => {
  const { role, notify } = useApp();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioSessionRef = useRef<TechnoAudioSession | null>(null);
  const heroImgRef = useRef<HTMLImageElement | null>(null);

  const [contactPhone, setContactPhone] = useState('+ 54 9 280 4399795');
  const [selectedTrack, setSelectedTrack] = useState<ElectronicTrackId>('techno');
  const selectedTrackRef = useRef<ElectronicTrackId>('techno');
  const [musicEnabled, setMusicEnabled] = useState(true);
  const musicEnabledRef = useRef<boolean>(true);
  const [heroLoaded, setHeroLoaded] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [copiedPost, setCopiedPost] = useState(false);

  const activeBpm = getTrackBpm(selectedTrack);

  // Preload 50mm f/3.5 workshop + foreground PC opening hero image
  useEffect(() => {
    const img = new Image();
    img.onload = () => {
      heroImgRef.current = img;
      setHeroLoaded(true);
    };
    img.src = workshopPcHeroUrl;
  }, []);

  const buildFacebookPostText = useCallback(() => {
    const phoneLine = contactPhone.trim()
      ? `\n📱 WhatsApp: ${contactPhone.trim()}`
      : '';
    return `🔧 ¿Tenés taller de autos o motos y seguís llevando todo en cuadernos y papeles?\n\nCon TallerControl Pro organizás tu taller desde el celular o la PC, sin instalar nada y con respaldo automático en Google:\n\n✅ Turnos sincronizados con Google Calendar\n✅ Reportes digitales en PDF con tu logo y envío por WhatsApp\n✅ Legajo e historial técnico por patente\n✅ Alertas automáticas de próximo service para que tus clientes vuelvan\n✅ Caja, métricas interactivas y mapa de tus clientes\n\n🚀 Activación llave en mano con tus rubros y tu marca.\nZeta Sistemas de Gestión\n📧 zetasistemasdegestion@gmail.com${phoneLine}\n\n#TallerMecanico #GestionDeTalleres #TallerControlPro #ZetaSistemas`;
  }, [contactPhone]);

  const stopAnimation = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioSessionRef.current) {
      audioSessionRef.current.stop();
      audioSessionRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setIsPlaying(false);
    setIsRecording(false);
  }, []);

  // Draw impactful opening cover frame (Scene 1 at 0ms with 50mm workshop PC hero & all opening texts) when idle
  useEffect(() => {
    if (!open || isPlaying || isRecording) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    renderPromoFrame(ctx, 0, contactPhone, musicEnabled, heroImgRef.current, activeBpm);
  }, [open, contactPhone, musicEnabled, heroLoaded, isPlaying, isRecording, activeBpm]);

  useEffect(() => {
    return () => {
      stopAnimation();
    };
  }, [stopAnimation]);

  if (!open || role !== 'admin') return null;

  const runPlayback = (record: boolean, trackOverride?: ElectronicTrackId) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const trackToPlay = trackOverride ?? selectedTrackRef.current;

    stopAnimation();
    setProgressPct(0);

    let recorder: MediaRecorder | null = null;
    const chunks: Blob[] = [];
    let chosenMime = 'video/webm';

    // Start selected studio audio track if enabled
    let audioSession: TechnoAudioSession | null = null;
    if (musicEnabledRef.current) {
      audioSession = startPromoTechnoTrack(DURATION_MS, record, trackToPlay);
      audioSessionRef.current = audioSession;
    }

    if (record) {
      if (typeof MediaRecorder === 'undefined' || !canvas.captureStream) {
        audioSession?.stop();
        audioSessionRef.current = null;
        notify(
          'error',
          'Tu navegador no soporta grabación directa de video. Probá desde Chrome o Edge.'
        );
        return;
      }

      const audioTracks = audioSession?.stream ? audioSession.stream.getAudioTracks() : [];
      const hasAudio = audioTracks.length > 0;

      const candidates = hasAudio
        ? [
            'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
            'video/mp4',
            'video/webm;codecs=vp9,opus',
            'video/webm;codecs=vp8,opus',
            'video/webm',
          ]
        : [
            'video/mp4;codecs=avc1.42E01E',
            'video/mp4',
            'video/webm;codecs=vp9',
            'video/webm;codecs=vp8',
            'video/webm',
          ];
      chosenMime = candidates.find((m) => MediaRecorder.isTypeSupported(m)) || 'video/webm';

      try {
        const videoStream = canvas.captureStream(60);
        const combinedStream = hasAudio
          ? new MediaStream([...videoStream.getVideoTracks(), ...audioTracks])
          : videoStream;

        recorder = new MediaRecorder(combinedStream, {
          mimeType: chosenMime,
          videoBitsPerSecond: 6_000_000,
          ...(hasAudio ? { audioBitsPerSecond: 128_000 } : {}),
        });
        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) chunks.push(ev.data);
        };
        recorder.onstop = () => {
          if (audioSessionRef.current) {
            audioSessionRef.current.stop();
            audioSessionRef.current = null;
          }
          if (chunks.length > 0) {
            const blob = new Blob(chunks, { type: chosenMime });
            const ext = chosenMime.includes('mp4') ? 'mp4' : 'webm';
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `Video_Facebook_TallerControlPro_ZetaSistemas.${ext}`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            window.setTimeout(() => URL.revokeObjectURL(url), 4000);
            notify(
              'success',
              `Video corto (.${ext}, 1080x1080${hasAudio ? ' con música' : ''}) descargado listo para subir a Facebook.`
            );
          }
          setIsRecording(false);
          setIsPlaying(false);
        };
        mediaRecorderRef.current = recorder;
        recorder.start(250);
        setIsRecording(true);
      } catch (err) {
        audioSession?.stop();
        audioSessionRef.current = null;
        notify(
          'error',
          err instanceof Error ? err.message : 'No se pudo iniciar la grabación de video.'
        );
        return;
      }
    }

    setIsPlaying(true);
    const startTime = performance.now();

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const clamped = Math.min(elapsed, DURATION_MS);
      const currentBpm = getTrackBpm(selectedTrackRef.current);
      renderPromoFrame(
        ctx,
        clamped,
        contactPhone,
        musicEnabledRef.current,
        heroImgRef.current,
        currentBpm
      );
      setProgressPct(Math.round((clamped / DURATION_MS) * 100));

      if (elapsed < DURATION_MS) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
        if (recorder && recorder.state !== 'inactive') {
          recorder.stop();
        } else {
          if (audioSessionRef.current) {
            audioSessionRef.current.stop();
            audioSessionRef.current = null;
          }
          setIsPlaying(false);
        }
      }
    };

    rafRef.current = requestAnimationFrame(tick);
  };

  const handleSelectTrack = (trackId: ElectronicTrackId) => {
    if (isRecording) return;
    selectedTrackRef.current = trackId;
    setSelectedTrack(trackId);

    if (!musicEnabledRef.current) {
      musicEnabledRef.current = true;
      setMusicEnabled(true);
    }

    // If preview is currently playing, hot-swap the live audio track immediately;
    // if idle, start the preview immediately with the newly selected track.
    if (isPlaying) {
      if (audioSessionRef.current) {
        audioSessionRef.current.stop();
        audioSessionRef.current = null;
      }
      audioSessionRef.current = startPromoTechnoTrack(DURATION_MS, false, trackId);
    } else {
      runPlayback(false, trackId);
    }
  };

  const handleToggleMusic = () => {
    if (isRecording) return;
    const next = !musicEnabledRef.current;
    musicEnabledRef.current = next;
    setMusicEnabled(next);

    if (isPlaying) {
      if (!next && audioSessionRef.current) {
        audioSessionRef.current.stop();
        audioSessionRef.current = null;
      } else if (next && !audioSessionRef.current) {
        audioSessionRef.current = startPromoTechnoTrack(
          DURATION_MS,
          false,
          selectedTrackRef.current
        );
      }
    }
  };

  const handleCopyPost = async () => {
    try {
      await navigator.clipboard.writeText(buildFacebookPostText());
      setCopiedPost(true);
      notify('success', 'Texto para publicación de Facebook copiado al portapapeles.');
      window.setTimeout(() => setCopiedPost(false), 2500);
    } catch {
      notify('error', 'No se pudo copiar automáticamente. Seleccionalo y copialo manualmente.');
    }
  };

  const handleClose = () => {
    stopAnimation();
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-3 sm:p-5 overflow-y-auto"
      onClick={handleClose}
    >
      <div
        className="w-full max-w-5xl my-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 bg-slate-900 text-white px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <Film className="h-5 w-5 text-amber-400" />
            <div>
              <h3 className="text-sm font-bold">
                Video Corto & Texto para Facebook (20 seg. · HD 1080×1080)
              </h3>
              <p className="text-[11px] text-slate-300">
                Listo para descargar y publicar en tu página de Facebook con los datos de Zeta Sistemas de Gestión
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Cerrar"
            className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-6 max-h-[82vh] overflow-y-auto">
          {/* Left: Live HD Canvas Preview & Video Recorder */}
          <div className="lg:col-span-6 space-y-3.5">
            <div className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-950 overflow-hidden shadow-md">
              <canvas
                ref={canvasRef}
                width={CANVAS_SIZE}
                height={CANVAS_SIZE}
                className="w-full aspect-square block"
              />
            </div>

            {/* Progress bar */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-300">
                <span>
                  {isRecording
                    ? 'Grabando video HD (esperá a que llegue al 100%)...'
                    : isPlaying
                      ? 'Reproduciendo vista previa (podés cambiar de música en vivo)...'
                      : 'Duración total: 20 segundos · Formato cuadrado Facebook'}
                </span>
                <span className="font-mono font-bold tabular-nums">{progressPct}%</span>
              </div>
              <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div
                  className={`h-full transition-all duration-150 ${
                    isRecording ? 'bg-red-600' : 'bg-amber-600'
                  }`}
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>

            {/* Studio Music Style Selector (3 Distinct Styles + Live Switching) */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  Música de Estudio (tocá un estilo para escucharlo al instante)
                </span>
                <button
                  type="button"
                  disabled={isRecording}
                  onClick={handleToggleMusic}
                  className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap disabled:opacity-50 ${
                    musicEnabled
                      ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                      : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {musicEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
                  <span>{musicEnabled ? 'Audio Activo' : 'Sin música'}</span>
                </button>
              </div>

              {musicEnabled && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                  {ELECTRONIC_TRACKS.map((track) => {
                    const active = selectedTrack === track.id;
                    return (
                      <button
                        key={track.id}
                        type="button"
                        disabled={isRecording}
                        onClick={() => handleSelectTrack(track.id)}
                        title={track.description}
                        className={`text-left rounded-lg border px-2.5 py-2 transition-colors disabled:opacity-60 ${
                          active
                            ? 'border-amber-500 bg-amber-50/90 dark:bg-amber-950/40 text-slate-900 dark:text-white ring-1 ring-amber-500/40'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <div className="text-[11px] font-bold leading-tight">
                          {track.label}
                        </div>
                        <div className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400 line-clamp-1">
                          {track.description}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Video Action Controls */}
            <div className="flex flex-wrap items-center gap-2">
              {!isPlaying && !isRecording ? (
                <>
                  <button
                    type="button"
                    onClick={() => runPlayback(false)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    <Play className="h-4 w-4 text-amber-600" />
                    <span>Ver Vista Previa</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => runPlayback(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 px-4 py-2 text-xs font-semibold text-white whitespace-nowrap"
                  >
                    <Download className="h-4 w-4" />
                    <span>Grabar y Descargar Video</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={stopAnimation}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 hover:bg-red-700 px-4 py-2 text-xs font-semibold text-white whitespace-nowrap"
                >
                  {isRecording ? <Square className="h-3.5 w-3.5" /> : <RotateCcw className="h-3.5 w-3.5" />}
                  <span>{isRecording ? 'Detener grabación' : 'Detener vista previa'}</span>
                </button>
              )}
            </div>
          </div>

          {/* Right: Optional Contact Phone + Ready-to-Copy Facebook Post Text */}
          <div className="lg:col-span-6 flex flex-col justify-between space-y-4">
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1">
                  WhatsApp comercial de Zeta Sistemas (opcional — aparece al final del video y en el texto)
                </label>
                <input
                  type="text"
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  disabled={isRecording}
                  placeholder="Ej. + 54 9 280 4399795 (dejalo vacío para mostrar solo el email)"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-400"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    Texto breve listo para copiar y publicar en Facebook
                  </label>
                  <button
                    type="button"
                    onClick={() => void handleCopyPost()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-amber-600 dark:hover:bg-amber-700 px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    {copiedPost ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copiedPost ? 'Copiado' : 'Copiar texto'}</span>
                  </button>
                </div>

                <textarea
                  readOnly
                  rows={14}
                  value={buildFacebookPostText()}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-3.5 text-xs leading-relaxed text-slate-900 dark:text-slate-100 focus:outline-none"
                />
              </div>
            </div>

            <div className="rounded-lg border border-blue-200 dark:border-blue-900/60 bg-blue-50/70 dark:bg-blue-950/30 p-3 text-xs text-blue-900 dark:text-blue-200">
              <strong>Consejo para publicar en Facebook:</strong> tocá <em>Grabar y Descargar Video</em>, subí el archivo descargado a tu publicación o Reel de Facebook y pegá el texto copiado arriba. El video tiene formato cuadrado HD (1080×1080), que funciona perfecto tanto en celular como en PC.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
