<template>
	<section ref="section" class="flex min-w-0 flex-col gap-4" :style="{ minHeight: heldHeight }">
		<div class="flex min-h-8 flex-col gap-x-4 gap-y-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
			<h4 class="flex flex-col gap-x-2 text-bluegray-900 sm:flex-row sm:flex-wrap sm:items-baseline dark:text-bluegray-0">
				<span class="font-bold">{{ title }}</span>
				<span class="text-sm text-bluegray-500 dark:text-bluegray-300">{{ summary }}</span>
			</h4>

			<slot name="actions"/>
		</div>

		<div v-if="!total" class="flex min-h-52 flex-1 items-center justify-center text-center text-sm text-bluegray-500 dark:text-bluegray-300">
			{{ emptyText }}
		</div>

		<template v-else>
			<div class="relative h-52">
				<Chart
					ref="chart"
					:type="chartType"
					:data="chartData"
					:options="chartOptions"
					:plugins="plugins"
					:canvas-props="{ role: 'img', 'aria-label': `Tests ${title.toLowerCase()}` }"
					class="size-full"
				/>
			</div>

			<ul class="flex flex-wrap gap-x-5 gap-y-1.5 text-sm">
				<li v-for="item in legend" :key="item.label" class="flex items-center gap-1.5 whitespace-nowrap">
					<span class="size-2.5 shrink-0 rounded-sm" :style="{ backgroundColor: item.color }" aria-hidden="true"/>
					<span class="text-bluegray-500 dark:text-bluegray-300">{{ item.label }}</span>
					<span class="font-bold tabular-nums text-bluegray-900 dark:text-bluegray-0">{{ formatNumber(item.total) }}</span>
					<span v-if="showShare" class="text-xs tabular-nums text-bluegray-500 dark:text-bluegray-300">{{ formatShare(item.total, total) }}</span>
				</li>
			</ul>
		</template>
	</section>
</template>

<script setup lang="ts">
	import type { CartesianScaleOptions, Chart as ChartJs, ChartConfiguration, FontSpec, Plugin, Scale } from 'chart.js';
	import { toFont } from 'chart.js/helpers';
	import isEqual from 'lodash/isEqual';
	import Chart from 'primevue/chart';
	import { useAppearance } from '~/store/appearance';
	import { formatNumber } from '~/utils/format-number';
	import { formatShare } from '~/utils/format-share';
	import { roundedBarStacks } from '~/utils/rounded-bar-stacks';

	const props = defineProps<{
		title: string;
		summary: string;
		labels: string[];
		series: { label: string; color: string; data: number[] }[];
		emptyText?: string;
		showShare?: boolean;
		axisWidth?: number;
	}>();

	const emit = defineEmits<{
		axisFit: [width: number];
	}>();

	const documentStyle = getComputedStyle(document.documentElement);
	const bluegray400 = documentStyle.getPropertyValue('--bluegray-400');
	const bluegray700 = documentStyle.getPropertyValue('--bluegray-700');
	const surface300 = documentStyle.getPropertyValue('--p-surface-300');
	const dark800 = documentStyle.getPropertyValue('--dark-800').trim();
	const appearance = useAppearance();
	const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

	const area = useMediaQuery('(max-width: 767px)');
	const chartType = computed(() => area.value ? 'line' as const : 'bar' as const);

	const seriesTotals = computed(() => props.series.map(({ label, color, data }) => ({
		label,
		color,
		total: data.reduce((sum, value) => sum + value, 0),
	})));

	const total = computed(() => seriesTotals.value.reduce((sum, item) => sum + item.total, 0));
	const legend = computed(() => seriesTotals.value.filter(item => item.total > 0));

	const pointTotals = computed(() => props.labels.map((_, dataIndex) => props.series.reduce((sum, { data }) => sum + data[dataIndex]!, 0)));

	const cardBackground = computed(() => appearance.theme === 'dark' ? dark800 : '#ffffff');

	const tint = (color: string) => {
		const weight = appearance.theme === 'dark' ? 0.5 : 0.55;
		const channel = (hex: string, offset: number) => Number.parseInt(hex.slice(offset, offset + 2), 16);
		const mix = (offset: number) => Math.round(channel(color, offset) * weight + channel(cardBackground.value, offset) * (1 - weight));

		return `rgb(${mix(1)}, ${mix(3)}, ${mix(5)})`;
	};

	const areaStyle = (color: string, seriesIndex: number) => ({
		fill: seriesIndex === 0 ? 'origin' : '-1',
		backgroundColor: tint(color),
		borderColor: color,
		borderWidth: appearance.theme === 'dark' ? 2 : 1.5,
		pointRadius: 0,
		pointHoverRadius: 3,
		pointHoverBackgroundColor: color,
		pointHoverBorderColor: cardBackground.value,
		cubicInterpolationMode: 'monotone' as const,
	});

	const barStyle = (color: string) => ({
		backgroundColor: color,
		hoverBackgroundColor: color,
		barPercentage: 0.8,
		categoryPercentage: 0.9,
		maxBarThickness: 40,
	});

	const chartData = computed(() => ({
		labels: props.labels,
		datasets: props.series.map(({ label, color, data }, seriesIndex) => ({
			label,
			data,
			...area.value ? areaStyle(color, seriesIndex) : barStyle(color),
		})),
	}));

	const crosshair: Plugin<'line'> = {
		id: 'crosshair',
		afterDatasetsDraw: ({ ctx, chartArea, tooltip }) => {
			const active = tooltip?.getActiveElements()[0];

			if (!active) {
				return;
			}

			ctx.save();
			ctx.strokeStyle = bluegray400;
			ctx.lineWidth = 1;
			ctx.beginPath();
			ctx.moveTo(active.element.x, chartArea.top);
			ctx.lineTo(active.element.x, chartArea.bottom);
			ctx.stroke();
			ctx.restore();
		},
	};

	// Chart.js's auto-skip can drop the last point's label, so the area chart picks its ticks itself.
	const keepEdgeTicks = (axis: Scale<CartesianScaleOptions>) => {
		const { ctx, ticks, width } = axis;

		ctx.save();
		ctx.font = toFont(axis.options.ticks.font as FontSpec).string;
		const labelWidth = Math.max(...ticks.map(({ value }) => ctx.measureText(axis.getLabelForValue(value)).width));
		ctx.restore();

		// the edge labels align inwards, so the first gap is half a label wider than the others
		const count = Math.min(ticks.length, Math.floor(width / (labelWidth * 1.5 + 24)) + 1);
		const step = (ticks.length - 1) / Math.max(count - 1, 1);

		axis.ticks = Array.from({ length: count }, (_, index) => ticks[Math.round(index * step)]!);
	};

	// PrimeVue's Chart rebuilds on every data or options change, so only new labels or a new chart type grow it in.
	let grownChart: { labels: unknown; type: string } | undefined;
	const chartLayout = (chart: ChartJs) => ({ labels: chart.data.labels, type: (chart.config as ChartConfiguration).type });
	const growDuration = ({ chart }: { chart: ChartJs }) => isEqual(grownChart, chartLayout(chart)) ? 0 : 400;

	const chartOptions = computed(() => ({
		animation: reducedMotion ? false : {
			duration: growDuration,
			easing: 'easeOutQuart' as const,
			onComplete (this: ChartJs) {
				grownChart = chartLayout(this);
			},
		},
		maintainAspectRatio: false,
		interaction: { mode: 'index' as const, intersect: false },
		plugins: {
			legend: { display: false },
			tooltip: {
				animations: { size: { properties: [ 'width', 'height' ], duration: 0 } },
				filter: (context: { parsed: { y: number }; dataIndex: number; datasetIndex: number }) => pointTotals.value[context.dataIndex] ? context.parsed.y > 0 : context.datasetIndex === 0,
				itemSort: (a: { datasetIndex: number }, b: { datasetIndex: number }) => b.datasetIndex - a.datasetIndex,
				callbacks: {
					label: (context: { dataset: { label: string }; parsed: { y: number } }) => context.parsed.y ? ` ${context.dataset.label}: ${formatNumber(context.parsed.y)}` : '',
					labelColor: (context: { datasetIndex: number }) => {
						const color = props.series[context.datasetIndex]!.color;

						return { borderColor: 'transparent', backgroundColor: color, borderRadius: 2 };
					},
					footer: (contexts: Array<{ dataIndex: number }>) => {
						const pointTotal = pointTotals.value[contexts[0]?.dataIndex ?? 0];

						return pointTotal ? `Total: ${formatNumber(pointTotal)}` : 'No tests';
					},
				},
				titleFont: { weight: 600, size: 13 },
				bodyFont: { weight: 400, size: 13 },
				footerFont: { weight: 600, size: 13 },
				footerMarginTop: 8,
				boxWidth: 10,
				boxHeight: 10,
				boxPadding: 6,
				bodySpacing: 4,
				padding: 12,
				backgroundColor: bluegray700,
				multiKeyBackground: bluegray700,
			},
		},
		scales: {
			x: {
				stacked: true,
				grid: { display: false },
				border: { display: false },
				ticks: {
					color: bluegray400,
					font: { size: 10, weight: 400 },
					maxRotation: 0,
					align: area.value ? 'inner' as const : 'center' as const,
					autoSkip: !area.value,
					autoSkipPadding: 3,
				},
				afterBuildTicks: area.value ? keepEdgeTicks : undefined,
			},
			y: {
				stacked: true,
				beginAtZero: true,
				grid: { color: appearance.theme === 'dark' ? bluegray700 : surface300 },
				border: { display: false },
				ticks: {
					color: bluegray400,
					font: { size: 10, weight: 400 },
					precision: 0,
					maxTicksLimit: 6,
					callback: (value: number | string) => formatNumber(Number(value)),
				},
				afterFit: (axis: { width: number }) => {
					if (props.axisWidth) {
						axis.width = props.axisWidth;
					} else {
						emit('axisFit', axis.width);
					}
				},
			},
		},
	}));

	const plugins = computed(() => area.value ? [ crosshair ] : [ roundedBarStacks(4) ]);

	const section = useTemplateRef<HTMLElement>('section');
	const chart = useTemplateRef<InstanceType<typeof Chart>>('chart');

	watch(() => props.axisWidth, () => chart.value?.refresh());

	// A type change keeps the section's height, so a shorter legend doesn't shift the page and close the open type filter.
	const heldHeight = ref<string>();
	const { width } = useElementSize(section);

	watch([ () => props.labels, chartType, width, () => props.series ], ([ labels, type, newWidth ], [ previousLabels, previousType, previousWidth ]) => {
		const sameLayout = labels === previousLabels && type === previousType && newWidth === previousWidth;
		heldHeight.value = sameLayout ? `${section.value!.offsetHeight}px` : undefined;
	});
</script>
