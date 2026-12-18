// Show sample avatars for the synthetic IDs in the Directus seeds.
const sampleAvatarIds: Partial<Record<string, string>> = {
	1234567890: '583231', // john → Octocat
	1234567892: '1', // turk → mojombo
	2000000002: '480938', // teammate → Hubot
	9000000001: '6191378', // admin-org → jsDelivr
	9000000002: '102991324', // member-org → Globalping
	9000000003: '6128107', // viewer-org → Vue.js
	9000000010: '6078720', // unclaimed-org → npm
};

export const useAccountAvatarUrl = () => {
	const { public: config } = useRuntimeConfig();

	return (githubId?: string) => {
		if (!githubId || !/^\d+$/.test(githubId)) {
			return;
		}

		const id = import.meta.dev || config.directusPreview === true ? sampleAvatarIds[githubId] ?? githubId : githubId;
		return `${config.gpSiteUrl}/avatar/github/${id}?size=80`;
	};
};
