import { useEffect, useRef } from "react";
import { useMotionSetting } from "@/components/appearance/useMotionSetting";
import { useParadigm } from "@/theme/ParadigmContext";
import { SEASONS, type SeasonEffect } from "./current";

interface Particle {
  x: number;
  y: number;
  size: number;
  fall: number;
  sway: number;
  phase: number;
  spin: number;
}

/** Shapes are drawn around the origin at unit size. */
const SHAPES: Record<SeasonEffect, () => Path2D> = {
  snow: () => {
    const path = new Path2D();
    path.arc(0, 0, 0.5, 0, Math.PI * 2);
    return path;
  },
  leaves: () =>
    new Path2D(
      "M0-1C.55-.6.62.1 0 .72C-.62.1-.55-.6 0-1ZM-.03.6H.03V1.05H-.03Z",
    ),
  petals: () =>
    new Path2D("M0 .8C-.8.2-.6-.7-.12-.8L0-.6L.12-.8C.6-.7.8.2 0 .8Z"),
};
const SIZE: Record<SeasonEffect, [number, number]> = {
  snow: [3, 8],
  leaves: [9, 16],
  petals: [6, 11],
};
const between = (min: number, max: number) => min + Math.random() * (max - min);

/** Ambient weather for the active season. Decorative, click-through and off when motion is reduced. */
export default function SeasonLayer() {
  const { season: id } = useParadigm();
  const { reduced } = useMotionSetting();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const season = id ? SEASONS[id] : undefined;

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context || !season || reduced) return;
    const shape = SHAPES[season.effect]();
    const [minSize, maxSize] = SIZE[season.effect];
    let width = 0;
    let height = 0;
    let frame = 0;
    let last = 0;

    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = width * ratio;
      canvas.height = height * ratio;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
    };
    resize();

    const create = (): Particle => {
      const size = between(minSize, maxSize);
      return {
        x: Math.random() * width,
        y: Math.random() * height,
        size,
        // Bigger means nearer, so it falls faster.
        fall: between(16, 26) * (size / minSize) ** 0.6,
        sway: between(8, 26),
        phase: Math.random() * Math.PI * 2,
        spin: between(-0.7, 0.7),
      };
    };
    const particles = Array.from(
      { length: Math.round(season.count * (width < 700 ? 0.5 : 1)) },
      create,
    );

    const draw = (now: number) => {
      const step = Math.min((now - last) / 1000, 0.05);
      last = now;
      const color = getComputedStyle(canvas).color;
      context.clearRect(0, 0, width, height);
      context.fillStyle = color;
      for (const item of particles) {
        item.y += item.fall * step;
        item.phase += step * 0.8;
        if (item.y > height + 20) {
          item.y = -20;
          item.x = Math.random() * width;
        }
        context.save();
        context.translate(item.x + Math.sin(item.phase) * item.sway, item.y);
        context.rotate(Math.sin(item.phase * 0.7) * 1.4 + item.spin);
        context.scale(item.size, item.size);
        context.fill(shape);
        context.restore();
      }
      frame = requestAnimationFrame(draw);
    };
    const play = () => {
      cancelAnimationFrame(frame);
      if (document.hidden) return;
      last = performance.now();
      frame = requestAnimationFrame(draw);
    };
    play();
    window.addEventListener("resize", resize);
    document.addEventListener("visibilitychange", play);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", play);
    };
  }, [season, reduced]);

  if (!season || reduced) return null;
  return <canvas ref={canvasRef} className="season-layer" aria-hidden="true" />;
}
