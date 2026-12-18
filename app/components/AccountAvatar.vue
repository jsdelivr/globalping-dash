<template>
	<span class="inline-flex shrink-0 items-center justify-center overflow-hidden" aria-hidden="true">
		<img
			v-if="avatarUrl && failedId !== githubId"
			:key="githubId"
			ref="image"
			:src="avatarUrl"
			class="size-full object-cover"
			alt=""
			@error="onImageError"
		>
		<i v-else :class="icon"/>
	</span>
</template>

<script setup lang="ts">
	import { useAccountAvatarUrl } from '~/composables/useAccountAvatarUrl';

	const props = defineProps<{ githubId?: string; icon?: string }>();
	const getAvatarUrl = useAccountAvatarUrl();
	const avatarUrl = computed(() => getAvatarUrl(props.githubId));

	const image = useTemplateRef<HTMLImageElement>('image');
	const failedId = ref<string>();

	const onImageError = (event: Event) => {
		if (event.currentTarget === image.value) {
			failedId.value = props.githubId;
		}
	};

	// the error event may fire inside a pending Suspense, before the template ref is set
	onMounted(() => {
		if (image.value?.complete && !image.value.naturalWidth) {
			failedId.value = props.githubId;
		}
	});
</script>
