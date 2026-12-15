export const useProbeDataUrl = () => {
	const { public: config } = useRuntimeConfig();
	return `${config.probeDataUrl || config.gpApiUrl}/v1/probes`;
};
