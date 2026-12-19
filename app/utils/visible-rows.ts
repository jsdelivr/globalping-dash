// Rows are ordered vertically, including rows of different heights, so binary searches find the rows the container shows.
export const findVisibleRows = (container: HTMLElement, rows: ArrayLike<HTMLElement>) => {
	const containerBounds = container.getBoundingClientRect();

	const findBoundary = (isPastBoundary: (bounds: DOMRect) => boolean, start = 0) => {
		let end = rows.length;

		while (start < end) {
			const middle = Math.floor((start + end) / 2);

			if (isPastBoundary(rows[middle]!.getBoundingClientRect())) {
				end = middle;
			} else {
				start = middle + 1;
			}
		}

		return start;
	};

	const firstVisible = findBoundary(bounds => bounds.bottom > containerBounds.top);
	const visibleEnd = findBoundary(bounds => bounds.top >= containerBounds.bottom, firstVisible);

	return { firstVisible, visibleEnd };
};
