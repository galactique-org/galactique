# Working on Galactique

Read [README.md](README.md) and [CONTRIBUTING.md](CONTRIBUTING.md) before making changes. Use fictional data for all examples and tests. Keep credentials, personal data and private infrastructure out of the project.

## Keep workflow documentation current

For every feature added, changed or removed, update the affected documentation in the same change. A feature is unfinished until a reader can find it, try it with fictional data and check the expected result.

- Follow the [contributor checklist](CONTRIBUTING.md#document-every-feature). Check the user’s starting screen, role, exact actions, outcome, permissions, failure or retry path and any differences between the public demo, portable app and signed-in workspace.
- Update the [workflow guide](docs/WORKFLOWS.md) or its linked walkthrough, the [feature catalog](docs/product/catalog.ts) and the [enterprise register](docs/enterprise/WORKFLOWS.md) where affected. Keep stable workflow IDs. Link new outcomes to local tests or implementation. Separate current behavior from future acceptance work.
- Review the [marketing homepage and public feature guide](site/render.ts) with every feature change. Lead with what teams can do. Keep sample accounts and exercises in the workflow guides. Keep the key-free demo, owner-reviewed hosting requests and company sign-in separate. The five-turn allowance applies only to internal testing. Keep links to the persistent testing workspace out of public navigation. Keep claims, tour examples, screenshots, links, limits and pricing accurate. Update affected pages in the same change and verify desktop and mobile with `npm run test:home`.
- Run `npm run docs` and the affected feature tests. Review and commit the regenerated guides with the feature. In the change summary, name the documented workflow and the checks performed.
