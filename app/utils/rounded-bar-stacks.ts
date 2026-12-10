import type { BarElement, Plugin } from 'chart.js';

// Chart.js limits a segment's rounding to half its height, so a thin top segment would leave a stacked bar square.
// This clips each stack (one per label) to one rectangle with rounded top corners instead.
export const roundedBarStacks = (radius: number): Plugin<'bar'> => ({
	id: 'roundedBarStacks',
	beforeDatasetsDraw: (chart) => {
		const { ctx, data } = chart;
		const metas = chart.getSortedVisibleDatasetMetas();

		ctx.save();
		ctx.beginPath();

		data.labels?.forEach((_, dataIndex) => {
			const segments = metas
				.map(meta => (meta.data[dataIndex] as BarElement).getProps([ 'x', 'y', 'base', 'width' ]) as { x: number; y: number; base: number; width: number })
				.filter(({ y, base }) => y !== base);

			if (!segments.length) {
				return;
			}

			const { x, width } = segments[0]!;
			const top = Math.min(...segments.map(({ y }) => y));
			const bottom = Math.max(...segments.map(({ base }) => base));

			ctx.roundRect(x - width / 2, top, width, bottom - top, [ radius, radius, 0, 0 ]);
		});

		ctx.clip();
	},
	afterDatasetsDraw: ({ ctx }) => ctx.restore(),
});
