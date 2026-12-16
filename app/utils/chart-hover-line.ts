import type { Chart, Plugin } from 'chart.js';

type HoverLineStyle = {
	color: string;
	width: number;
};

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// A vertical line at the hovered point that eases 10% of the remaining distance on every frame.
// It is drawn under the datasets, so the hovered points sit on top of it.
export const createHoverLinePlugin = (getStyle: () => HoverLineStyle): Plugin<'line'> => {
	const lineX = new WeakMap<Chart<'line'>, number>();
	const frames = new WeakMap<Chart<'line'>, number>();

	return {
		id: 'hoverLine',
		beforeDatasetsDraw: (chart) => {
			const { ctx, tooltip, chartArea: { top, bottom } } = chart;
			const targetX = tooltip?.getActiveElements()[0]?.element.x;

			if (targetX === undefined) {
				lineX.delete(chart);
				return;
			}

			const x = lineX.get(chart) ?? targetX;
			const diff = targetX - x;
			const nextX = !reducedMotion && Math.abs(diff) > 0.5 ? x + diff * 0.1 : targetX;

			lineX.set(chart, nextX);

			if (nextX !== targetX && !frames.has(chart)) {
				frames.set(chart, requestAnimationFrame(() => {
					frames.delete(chart);
					chart.draw();
				}));
			}

			const { color, width } = getStyle();

			ctx.save();
			ctx.strokeStyle = color;
			ctx.lineWidth = width;
			ctx.beginPath();
			ctx.moveTo(nextX, top);
			ctx.lineTo(nextX, bottom);
			ctx.stroke();
			ctx.restore();
		},
		afterDestroy: (chart) => {
			const frame = frames.get(chart);

			if (frame !== undefined) {
				cancelAnimationFrame(frame);
			}
		},
	};
};
