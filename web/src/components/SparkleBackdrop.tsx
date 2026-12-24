import { useEffect, useRef } from 'react';

interface Particle {
  x: number;
  y: number;
  r: number;
  speedY: number;
  driftX: number;
  phase: number;
  twinkleSpeed: number;
  alpha: number;
  warm: boolean;
}

export function SparkleBackdrop() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let width = 0;
    let height = 0;
    let dpr = 1;

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const count = reducedMotion ? 22 : 38;
    const particles: Particle[] = Array.from({ length: count }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: 0.9 + Math.random() * 1.9,
      speedY: 0.14 + Math.random() * 0.32,
      driftX: (Math.random() - 0.5) * 0.18,
      phase: Math.random() * Math.PI * 2,
      twinkleSpeed: 0.015 + Math.random() * 0.025,
      alpha: 0.25 + Math.random() * 0.55,
      warm: Math.random() > 0.22,
    }));

    const drawFrame = (animate: boolean) => {
      ctx.clearRect(0, 0, width, height);
      for (const p of particles) {
        if (animate) {
          p.y += p.speedY;
          p.x += p.driftX + Math.sin(p.phase) * 0.08;
          p.phase += p.twinkleSpeed;
          if (p.y > height + 8) {
            p.y = -8;
            p.x = Math.random() * width;
          }
          if (p.x < -8) p.x = width + 8;
          if (p.x > width + 8) p.x = -8;
        }
        const opacity = p.alpha * (0.55 + 0.45 * Math.sin(p.phase));
        ctx.fillStyle = p.warm
          ? `rgba(242, 213, 139, ${opacity.toFixed(3)})`
          : `rgba(248, 198, 210, ${(opacity * 0.85).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    if (reducedMotion) {
      drawFrame(false);
      window.addEventListener('resize', resize);
      return () => window.removeEventListener('resize', resize);
    }

    let rafId = 0;
    const loop = () => {
      drawFrame(true);
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);
    window.addEventListener('resize', resize);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <>
      <div className="backdrop" aria-hidden="true" />
      <canvas ref={canvasRef} className="backdrop-canvas" aria-hidden="true" />
    </>
  );
}
