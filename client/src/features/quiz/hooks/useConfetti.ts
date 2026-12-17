import { useEffect, type RefObject } from 'react';

export function useConfetti(celebrate: boolean, canvasRef: RefObject<HTMLCanvasElement | null>) {
  useEffect(() => {
    if (!celebrate) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const setSize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    setSize();
    const colors = ['#FF6B6B', '#FFD93D', '#6BCB77', '#4D96FF', '#B983FF'];
    const parts = Array.from({ length: 120 }).map(() => ({
      x: Math.random() * canvas.width,
      y: -10 - Math.random() * 50,
      w: Math.random() * 2 - 1,
      v: 1 + Math.random() * 3,
      r: 3 + Math.random() * 4,
      a: Math.random() * Math.PI,
      c: colors[Math.floor(Math.random() * colors.length)],
    }));
    let running = true;
    const tick = () => {
      if (!running) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      parts.forEach((p) => {
        p.y += p.v;
        p.x += p.w;
        p.a += 0.03;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.a);
        ctx.fillStyle = p.c;
        ctx.fillRect(-p.r, -p.r, p.r * 2, p.r * 2);
        ctx.restore();
      });
      requestAnimationFrame(tick);
    };
    const onResize = () => setSize();
    window.addEventListener('resize', onResize);
    tick();
    return () => {
      running = false;
      window.removeEventListener('resize', onResize);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    };
  }, [celebrate, canvasRef]);
}
