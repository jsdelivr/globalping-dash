<template>
	<section class="flex min-w-0 flex-col gap-4 md:row-span-2 md:grid md:grid-cols-1 md:grid-rows-subgrid">
		<div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
			<h4 class="flex flex-col text-sm text-bluegray-900 dark:text-bluegray-0">
				<span class="font-bold">{{ title }}</span>
				<span class="text-bluegray-500 dark:text-bluegray-300">{{ summary }}</span>
			</h4>

			<slot name="actions"/>
		</div>

		<div ref="body" class="flex flex-col gap-4" :style="{ minHeight: heldHeight }">
			<div v-if="!total" class="flex min-h-52 flex-1 items-center justify-center text-center text-sm text-bluegray-500 dark:text-bluegray-300">
				{{ emptyText }}
			</div>

			<template v-else>
				<div class="relative h-52">
					<Chart
						ref="chart"
						type="line"
						:data="chartData"
						:options="chartOptions"
						:plugins="plugins"
						:canvas-props="{ role: 'img', 'aria-label': `Tests ${title.toLowerCase()}` }"
						class="size-full"
					/>

					<div
						v-if="tooltip"
						ref="tooltipElement"
						class="pointer-events-none absolute top-0 z-10 grid grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-1.5 whitespace-nowrap rounded-lg p-3 text-xs text-white shadow-lg sm:min-w-72"
						:class="{ 'transition-[left] duration-[400ms] ease-[cubic-bezier(0.25,1,0.5,1)]': tooltip.moving }"
						:style="{ left: `${tooltip.left}px`, backgroundColor: bluegray700 }"
						aria-hidden="true"
					>
						<span class="col-span-full mb-0.5 font-semibold">{{ tooltip.title }}</span>

						<template v-for="row in tooltip.rows" :key="row.label">
							<span class="size-2.5 rounded-sm" :style="{ backgroundColor: row.color }"/>
							<span>{{ row.label }}</span>
							<span class="text-right font-semibold tabular-nums">{{ formatNumber(row.value) }}</span>
							<span class="pl-0.5 text-right tabular-nums text-bluegray-100">{{ tooltip.total ? formatShare(row.value, tooltip.total) : '' }}</span>
						</template>

						<span class="col-span-full h-px bg-bluegray-500"/>

						<span class="col-span-2 font-semibold">Total</span>
						<span class="text-right font-semibold tabular-nums">{{ formatNumber(tooltip.total) }}</span>
					</div>
				</div>

				<!-- a wide chart puts two legend items in each row -->
				<ul class="grid grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-x-3 gap-y-2 text-sm sm:grid-cols-[repeat(2,auto_minmax(0,1fr)_auto_auto)] md:grid-cols-[auto_minmax(0,1fr)_auto_auto] 2xl:grid-cols-[repeat(2,auto_minmax(0,1fr)_auto_auto)]">
					<li
						v-for="(item, index) in seriesTotals"
						:key="item.label"
						class="col-span-4 grid grid-cols-subgrid items-center"
						:class="{ 'sm:pl-5 md:pl-0 2xl:pl-5': index % 2 }"
					>
						<button
							type="button"
							class="relative col-span-4 -mx-2 -my-1 grid grid-cols-subgrid items-center rounded-md px-2 py-1 text-left transition-opacity focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary enabled:hover:bg-surface-100 dark:enabled:hover:bg-dark-700"
							:class="{ 'opacity-40': highlighted && highlighted !== item.label, 'bg-surface-100 dark:bg-dark-700': pinned === item.label && item.total }"
							:disabled="!item.total"
							:aria-pressed="pinned === item.label"
							@pointerenter="previewHighlight($event, item.label)"
							@pointerleave="previewHighlight($event, undefined)"
							@click="pinned = pinned === item.label ? undefined : item.label"
						>
							<span class="size-2.5 shrink-0 rounded-sm" :style="{ backgroundColor: item.color }" aria-hidden="true"/>
							<span class="truncate text-bluegray-500 dark:text-bluegray-300">{{ item.label }}</span>
							<span class="text-right font-bold tabular-nums text-bluegray-900 dark:text-bluegray-0">{{ formatNumber(item.total) }}</span>
							<span class="text-right text-xs tabular-nums text-bluegray-500 dark:text-bluegray-300">{{ formatShare(item.total, total) }}</span>
						</button>
					</li>
				</ul>
			</template>
		</div>
	</section>
</template>

<script setup lang="ts">
	import type { CartesianScaleOptions, Chart as ChartJs, FontSpec, LineElement, Plugin, Scale, ScriptableLineSegmentContext, TooltipModel } from 'chart.js';
	import { getHoverColor, toFont } from 'chart.js/helpers';
	import isEqual from 'lodash/isEqual';
	import Chart from 'primevue/chart';
	import { useAppearance } from '~/store/appearance';
	import { createHoverLinePlugin } from '~/utils/chart-hover-line';
	import { formatNumber } from '~/utils/format-number';
	import { formatShare } from '~/utils/format-share';

	const props = defineProps<{
		title: string;
		summary: string;
		labels: string[];
		series: { label: string; color: string; data: number[] }[];
		emptyText?: string;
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

	const seriesTotals = computed(() => props.series.map(({ label, color, data }) => ({
		label,
		color,
		data,
		total: data.reduce((sum, value) => sum + value, 0),
	})));

	const total = computed(() => seriesTotals.value.reduce((sum, item) => sum + item.total, 0));

	const pointTotals = computed(() => props.labels.map((_, dataIndex) => props.series.reduce((sum, { data }) => sum + data[dataIndex]!, 0)));

	const cardBackground = computed(() => appearance.theme === 'dark' ? dark800 : '#ffffff');

	// A legend item highlights its band while the mouse is over it, and a click keeps it highlighted; a series without tests has no band.
	const previewed = ref<string>();
	const pinned = ref<string>();

	const highlighted = computed(() => {
		const label = previewed.value ?? pinned.value;
		return seriesTotals.value.some(item => item.label === label && item.total) ? label : undefined;
	});

	// a tap on a touch screen would leave its preview behind, so only a mouse previews
	const previewHighlight = (event: PointerEvent, label: string | undefined) => {
		if (event.pointerType === 'mouse') {
			previewed.value = label;
		}
	};

	const LINE_WIDTH = 1.5;

	const isDimmed = (label: string) => highlighted.value !== undefined && highlighted.value !== label;

	const areaOpacity = (label: string) => {
		if (!highlighted.value) {
			return '80';
		}

		return isDimmed(label) ? '1f' : '9e';
	};

	// Days without any tests show only the zero line of the grid.
	const segmentColor = ({ p0DataIndex, p1DataIndex }: ScriptableLineSegmentContext) => pointTotals.value[p0DataIndex] || pointTotals.value[p1DataIndex] ? undefined : 'transparent';

	// The chart calls the highlight styles on each update, so a new highlight animates in place instead of rebuilding it.
	const areaStyle = (color: string, seriesIndex: number, label: string) => ({
		fill: seriesIndex === 0 ? 'origin' : '-1',
		backgroundColor: () => `${color}${areaOpacity(label)}`,
		borderColor: color,
		borderWidth: () => isDimmed(label) ? 0 : LINE_WIDTH,
		segment: { borderColor: segmentColor },
		clip: LINE_WIDTH / 2,
		pointRadius: 0,
		pointHoverRadius: () => isDimmed(label) ? 0 : 4,
		pointHoverBackgroundColor: getHoverColor(color),
		pointHoverBorderColor: cardBackground.value,
	});

	const chartData = computed(() => ({
		labels: props.labels,
		datasets: props.series.map(({ label, color, data }, seriesIndex) => ({
			label,
			data,
			...areaStyle(color, seriesIndex, label),
		})),
	}));

	// While a band is highlighted, thin gaps in the card's color separate the other bands, fading in as their lines disappear.
	const bandGaps: Plugin<'line'> = {
		id: 'bandGaps',
		beforeDatasetsDraw: (chart) => {
			const { ctx, chartArea } = chart;
			const lines = props.series.map((_, index) => chart.getDatasetMeta(index).dataset as LineElement);

			lines.forEach((line, index) => {
				const opacity = 1 - line.options.borderWidth / LINE_WIDTH;

				if (!opacity) {
					return;
				}

				const lowerEdge = lines[index - 1]?.points ?? line.points.map(({ x }) => ({ x, y: chartArea.bottom }));

				ctx.save();
				ctx.beginPath();
				[ ...line.points, ...lowerEdge.slice().reverse() ].forEach(({ x, y }) => ctx.lineTo(x!, y!));
				ctx.clip();

				// the clip leaves only the half of the stroke inside the band
				ctx.beginPath();
				line.points.forEach(({ x, y }) => ctx.lineTo(x!, y!));
				ctx.globalAlpha = opacity;
				ctx.strokeStyle = cardBackground.value;
				ctx.lineWidth = 3;
				ctx.stroke();
				ctx.restore();
			});
		},
	};

	const hoverLine = createHoverLinePlugin(() => ({
		color: appearance.theme === 'dark' ? 'rgba(255, 255, 255, 0.4)' : 'rgba(0, 0, 0, 0.4)',
		width: 1,
	}));

	// Chart.js's auto-skip can drop the last point's label, so the chart picks its ticks itself.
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

	// PrimeVue's Chart rebuilds on every data or options change, so only new labels grow it in.
	let grownLabels: unknown;
	const growDuration = ({ chart }: { chart: ChartJs }) => isEqual(grownLabels, chart.data.labels) ? 0 : 400;

	const TOOLTIP_OFFSET = 12;

	const tooltip = ref<{
		title: string;
		rows: { label: string; color: string; value: number }[];
		total: number;
		left: number;
		moving: boolean;
	}>();

	const tooltipElement = useTemplateRef<HTMLElement>('tooltipElement');

	// The tooltip is HTML, so its numbers can align right; it sits beside the hover line and flips to the side with room.
	const renderTooltip = async ({ chart, tooltip: model }: { chart: ChartJs; tooltip: TooltipModel<'line'> }) => {
		const dataIndex = model.dataPoints[0]?.dataIndex;

		if (!model.opacity || dataIndex === undefined) {
			tooltip.value = undefined;
			return;
		}

		tooltip.value = {
			title: props.labels[dataIndex]!,
			// every series gets a row, zeros included, so the tooltip keeps its size from point to point
			rows: seriesTotals.value.map(({ label, color, data }) => ({ label, color, value: data[dataIndex]! })),
			total: pointTotals.value[dataIndex]!,
			left: tooltip.value?.left ?? 0,
			// an open tooltip glides to the next point along with the hover line; a new one appears in place
			moving: Boolean(tooltip.value) && !reducedMotion,
		};

		await nextTick();

		const width = tooltipElement.value?.offsetWidth ?? 0;
		const fitsRight = model.caretX + TOOLTIP_OFFSET + width <= chart.width;
		const left = fitsRight ? model.caretX + TOOLTIP_OFFSET : model.caretX - TOOLTIP_OFFSET - width;

		if (tooltip.value) {
			tooltip.value.left = Math.max(0, left);
		}
	};

	const chartOptions = computed(() => ({
		animation: reducedMotion ? false : {
			duration: growDuration,
			easing: 'easeOutQuart' as const,
			onComplete (this: ChartJs) {
				grownLabels = this.data.labels;
			},
		},
		transitions: { highlight: { animation: { duration: 300 } } },
		maintainAspectRatio: false,
		interaction: { mode: 'index' as const, intersect: false },
		plugins: {
			filler: { drawTime: 'beforeDatasetsDraw' as const },
			legend: { display: false },
			tooltip: {
				enabled: false,
				external: renderTooltip,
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
					align: 'inner' as const,
					autoSkip: false,
				},
				afterBuildTicks: keepEdgeTicks,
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

	// a rebuilt or unmounted chart never reports its tooltip closing, e.g. after a tap on a touch screen
	const clearTooltip: Plugin<'line'> = {
		id: 'clearTooltip',
		afterDestroy: () => {
			tooltip.value = undefined;
		},
	};

	const plugins = [ bandGaps, hoverLine, clearTooltip ];

	const body = useTemplateRef<HTMLElement>('body');
	const chart = useTemplateRef<InstanceType<typeof Chart>>('chart');

	watch(() => props.axisWidth, () => chart.value?.refresh());
	watch(highlighted, () => chart.value?.getChart()?.update('highlight'));

	// A type change keeps the chart's height, so the empty text doesn't shift the page and close the open type filter.
	const heldHeight = ref<string>();
	const { width } = useElementSize(body);

	watch([ () => props.labels, width, () => props.series ], ([ labels, newWidth ], [ previousLabels, previousWidth ]) => {
		const sameLayout = labels === previousLabels && newWidth === previousWidth;
		heldHeight.value = sameLayout ? `${body.value!.offsetHeight}px` : undefined;
	});
</script>
