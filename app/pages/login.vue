<template>
	<section class="grid grid-cols-[480px_auto] max-md:grid-cols-1 dark:bg-dark-800">
		<div class="flex flex-col px-20 py-12 shadow-xl max-[480px]:px-10 dark:shadow-dark-800" style="z-index: 2;">
			<div class="mb-auto flex flex-col">
				<div class="flex items-center">
					<picture class="inline-flex">
						<img class="h-10 " src="~/assets/icons/gp.svg" alt="Globalping logo">
					</picture>
					<div class="ml-3">
						<h1 class="text-xl font-bold">Globalping Dashboard</h1>
						<NuxtLink to="https://www.jsdelivr.com" class="text-s relative top-[-.25rem] text-bluegray-400 hover:underline" target="_blank">
							by jsDelivr <i class="pi pi-external-link text-2xs"/>
						</NuxtLink>
					</div>
				</div>
				<h2 class="mt-8 text-xl text-bluegray-400">Manage your probes, credits, and access tokens</h2>
			</div>

			<div class="mb-auto mt-4">
				<h2 class="text-4xl font-bold">Sign In</h2>
				<Divider class="h-2 before:border-t-2"/>
				<Button
					v-if="!directusPasswordLogin"
					class="h-12 w-full bg-black !text-left"
					severity="contrast"
					icon="pi pi-github"
					icon-pos="right"
					label="Sign in with GitHub"
					@click="auth.login"
				/>
				<Button
					v-if="showDirectusLogin"
					class="h-12 w-full !text-left"
					:class="{ 'mt-3': !directusPasswordLogin }"
					style="--p-primary-color: #64f; --p-primary-hover-color: #53e;"
					icon-pos="right"
					label="Sign in with Directus"
					@click="auth.loginLocal"
				>
					<template #icon>
						<NuxtIcon class="order-1 text-xl" name="directus" aria-hidden="true"/>
					</template>
				</Button>
			</div>

			<NuxtLink to="https://globalping.io/" class="mt-4 text-bluegray-400 hover:underline" target="_blank">
				Learn more about Globalping <i class="pi pi-external-link text-2xs"/>
			</NuxtLink>
		</div>

		<div class="bg-[url('~/assets/images/login-bg.svg')] bg-cover max-md:hidden dark:bg-[url('~/assets/images/login-bg-dark.svg')]"/>

		<GPDialog
			v-model:visible="addCreditsDialog"
			header="Add credits"
			content-class="!p-0"
			size="medium"
		>
			<GpDialogContentAddCredits @cancel="addCreditsDialog = false"/>
		</GPDialog>

		<GPDialog
			v-model:visible="startAProbeDialog"
			header="Start a probe"
			content-class="!p-0"
			size="medium"
		>
			<GpDialogContentStartProbeLogin @cancel="startAProbeDialog = false"/>
		</GPDialog>
	</section>
</template>

<script setup lang="ts">
	import { useAuth } from '~/store/auth';

	definePageMeta({
		layout: 'custom',
	});

	useHead({
		title: 'Sign In -',
	});

	const auth = useAuth();
	const route = useRoute();
	const directusPasswordLogin = useRuntimeConfig().public.directusPasswordLogin === true;

	const redirect = Array.isArray(route.query.redirect) ? route.query.redirect[0] : route.query.redirect;
	const redirectParams = redirect ? new URL(redirect).searchParams : new URLSearchParams();

	// A sign-in on the login URL itself wins over one inside the redirect.
	const signIn = route.query['sign-in'] === undefined ? redirectParams.get('sign-in') ?? undefined : route.query['sign-in'];
	const showDirectusLogin = directusPasswordLogin || (signIn === undefined
		? [ 'localhost', '127.0.0.1', '[::1]' ].includes(location.hostname)
		: signIn === 'directus');

	const addCreditsDialog = ref(route.query.view === 'add-credits' || redirectParams.get('view') === 'add-credits');
	const startAProbeDialog = ref(route.query.view === 'start-a-probe' || redirectParams.get('view') === 'start-a-probe');
</script>
