export default {
	root: 'relative flex',
	content: 'overflow-x-auto flex flex-1 overflow-y-hidden scroll-smooth scroll-px-12 overscroll-x-contain overscroll-y-auto [&::-webkit-scrollbar]:hidden',
	tabList: 'relative flex flex-1 border-solid border-b border-surface-200 dark:border-surface-700',
	nextButton: '!absolute right-0 top-0 z-20 flex h-full w-12 cursor-pointer items-center justify-end bg-gradient-to-l from-surface-50 from-40% to-transparent pr-1 text-bluegray-500 hover:text-bluegray-900 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary dark:from-dark-900 dark:text-bluegray-300 dark:hover:text-bluegray-0 [[role=dialog]_&]:from-surface-0 dark:[[role=dialog]_&]:from-dark-700',
	prevButton: '!absolute left-0 top-0 z-20 flex h-full w-12 cursor-pointer items-center justify-start bg-gradient-to-r from-surface-50 from-40% to-transparent pl-1 text-bluegray-500 hover:text-bluegray-900 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary dark:from-dark-900 dark:text-bluegray-300 dark:hover:text-bluegray-0 [[role=dialog]_&]:from-surface-0 dark:[[role=dialog]_&]:from-dark-700',
	activeBar: 'z-10 block absolute h-[2px] bottom-[-1px] bg-primary',
};
