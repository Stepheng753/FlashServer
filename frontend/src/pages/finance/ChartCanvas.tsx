import { Chart, registerables, type ChartConfiguration } from 'chart.js';
import { useEffect, useRef } from 'react';

Chart.register(...registerables);

/** (Re)draws a Chart.js chart whenever `build` changes; memoise it with useCallback. */
export function ChartCanvas({ build }: { build: (ctx: CanvasRenderingContext2D) => ChartConfiguration<'line'> | null }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    const config = ctx && build(ctx);
    if (!ctx || !config) return;
    const chart = new Chart(ctx, config);
    return () => chart.destroy();
  }, [build]);
  return <canvas ref={canvas} />;
}
