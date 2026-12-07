"use client";

import { useEffect, useRef, useState } from "react";

const API_URL =
  process.env.NEXT_PUBLIC_API_URL || "https://api.skillyards.in";

function drawCrystal(ctx, x, y, r, angle, strokeColor, fillColor) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.strokeStyle = strokeColor;
  ctx.fillStyle = fillColor;
  ctx.lineWidth = Math.max(1, r * 0.16);
  ctx.lineCap = "round";

  for (let i = 0; i < 6; i++) {
    ctx.rotate(Math.PI / 3);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -r);
    ctx.stroke();

    // Small crystal branches
    const branchY = -r * 0.58;
    const branchLen = r * 0.28;
    ctx.beginPath();
    ctx.moveTo(0, branchY);
    ctx.lineTo(-branchLen, branchY - branchLen * 0.6);
    ctx.moveTo(0, branchY);
    ctx.lineTo(branchLen, branchY - branchLen * 0.6);
    ctx.stroke();
  }

  ctx.beginPath();
  ctx.arc(0, 0, r * 0.18, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function createFlake(width, height, randomY = false) {
  const roll = Math.random();
  const layer = roll < 0.42 ? "far" : roll < 0.84 ? "mid" : "near";

  if (layer === "far") {
    return {
      layer,
      x: Math.random() * width,
      y: randomY ? Math.random() * height : -10,
      r: Math.random() * 0.9 + 1.0,
      speedY: Math.random() * 0.45 + 0.3,
      swayAmp: Math.random() * 0.25 + 0.1,
      swayFreq: Math.random() * 0.012 + 0.006,
      phase: Math.random() * Math.PI * 2,
      opacity: Math.random() * 0.35 + 0.35,
      angle: 0,
      spin: 0,
    };
  }

  if (layer === "mid") {
    return {
      layer,
      x: Math.random() * width,
      y: randomY ? Math.random() * height : -10,
      r: Math.random() * 1.5 + 2.0,
      speedY: Math.random() * 0.7 + 0.55,
      swayAmp: Math.random() * 0.45 + 0.2,
      swayFreq: Math.random() * 0.015 + 0.008,
      phase: Math.random() * Math.PI * 2,
      opacity: Math.random() * 0.35 + 0.55,
      angle: 0,
      spin: 0,
    };
  }

  return {
    layer,
    x: Math.random() * width,
    y: randomY ? Math.random() * height : -14,
    r: Math.random() * 2.4 + 4.4,
    speedY: Math.random() * 0.8 + 0.75,
    swayAmp: Math.random() * 0.6 + 0.25,
    swayFreq: Math.random() * 0.012 + 0.007,
    phase: Math.random() * Math.PI * 2,
    opacity: Math.random() * 0.25 + 0.65,
    angle: Math.random() * Math.PI * 2,
    spin: (Math.random() - 0.5) * 0.015,
  };
}

export default function WinterTheme() {
  const [enabled, setEnabled] = useState(false);
  const canvasRef = useRef(null);

  useEffect(() => {
    let cancelled = false;

    fetch(`${API_URL}/api/public/theme`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data?.winterTheme === true) {
          setEnabled(true);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (enabled) {
      root.classList.add("winter-theme");
    } else {
      root.classList.remove("winter-theme");
    }
    return () => root.classList.remove("winter-theme");
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animId;
    let width = window.innerWidth;
    let height = window.innerHeight;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const isMobile = width < 768;
    const flakes = Array.from({ length: isMobile ? 22 : 42 }, () =>
      createFlake(width, height, true),
    );

    const draw = (time) => {
      if (!document.hidden) {
        ctx.clearRect(0, 0, width, height);
        const isDark = document.documentElement.classList.contains("dark");
        const wind = Math.sin(time * 0.00035) * 0.35;

        for (let i = 0; i < flakes.length; i++) {
          const f = flakes[i];

          if (f.layer === "near") {
            const stroke = isDark
              ? `rgba(224, 242, 254, ${f.opacity})`
              : `rgba(56, 189, 248, ${f.opacity})`;
            const fill = isDark
              ? `rgba(255, 255, 255, ${f.opacity})`
              : `rgba(2, 132, 199, ${f.opacity * 0.85})`;

            if (!isMobile) {
              ctx.save();
              ctx.shadowBlur = isDark ? 6 : 4;
              ctx.shadowColor = isDark
                ? "rgba(186, 230, 253, 0.55)"
                : "rgba(14, 165, 233, 0.35)";
              drawCrystal(ctx, f.x, f.y, f.r, f.angle, stroke, fill);
              ctx.restore();
            } else {
              drawCrystal(ctx, f.x, f.y, f.r, f.angle, stroke, fill);
            }
            f.angle += f.spin;
          } else if (f.layer === "mid") {
            const grad = ctx.createRadialGradient(
              f.x,
              f.y,
              0,
              f.x,
              f.y,
              f.r * 1.4,
            );
            if (isDark) {
              grad.addColorStop(0, `rgba(255, 255, 255, ${f.opacity})`);
              grad.addColorStop(0.55, `rgba(186, 230, 253, ${f.opacity * 0.6})`);
              grad.addColorStop(1, "rgba(186, 230, 253, 0)");
            } else {
              grad.addColorStop(0, `rgba(255, 255, 255, ${f.opacity})`);
              grad.addColorStop(0.5, `rgba(125, 211, 252, ${f.opacity * 0.75})`);
              grad.addColorStop(1, "rgba(56, 189, 248, 0)");
            }
            ctx.beginPath();
            ctx.arc(f.x, f.y, f.r * 1.4, 0, Math.PI * 2);
            ctx.fillStyle = grad;
            ctx.fill();
          } else {
            ctx.beginPath();
            ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
            ctx.fillStyle = isDark
              ? `rgba(224, 242, 254, ${f.opacity})`
              : `rgba(56, 189, 248, ${f.opacity * 0.7})`;
            ctx.fill();
          }

          f.y += f.speedY;
          f.x += wind + Math.sin(f.y * f.swayFreq + f.phase) * f.swayAmp;

          if (f.y > height + 16) {
            flakes[i] = createFlake(width, height, false);
          } else if (f.x > width + 16) {
            f.x = -14;
          } else if (f.x < -16) {
            f.x = width + 14;
          }
        }
      }
      animId = requestAnimationFrame(draw);
    };

    animId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener("resize", resize);
    };
  }, [enabled]);

  if (!enabled) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-40"
    />
  );
}
