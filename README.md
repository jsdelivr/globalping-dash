# globalping-dash

Globalping's official dashboard and probe control panel

## Contributing

You can run the project by following these steps:

1. Set up and run [directus service](https://github.com/jsdelivr/globalping-dash-directus)
2. `pnpm i`
3. `pnpm dev`
4. Go to http://localhost:13010
5. Log In:
    - Either using your GitHub account (make sure `AUTH_GITHUB_CLIENT_ID` and `AUTH_GITHUB_CLIENT_SECRET` at directus service are correctly set).
    - Or login with email `user@example.com` and password `user` at directus service (http://localhost:18055 by default), then get back to http://localhost:13010 and refresh the page.
6. Optionally, you can also run [globalping API](https://github.com/jsdelivr/globalping) and [globalping probe](https://github.com/jsdelivr/globalping-probe) to e.g. run full probe adoption flow.

Seeded previews and `pnpm dev` generate sample data for probe test charts, recent tests and logs, including live log updates. Set `GP_API_URL=http://localhost:3000` in `.env` and restart the dev server to use the local API for these requests. Probe restarts always use the real API.

Other notes:

- We are using [PrimeVue](https://primevue.org/) as a component library. While adding components make sure they are uncommented in [presets/aura/index.js](presets/aura/index.js). Unused components are commented out to reduce the bundle size.
- When adding features that modify data (especially if it's more than a single record), consider whether the feature should be disabled/enabled in admin/impersonation mode.
