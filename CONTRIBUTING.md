# Contributing to Galactique

Start with a job someone needs to finish. For example, a dispatcher may need to reassign a visit while the original technician is offline. Describe who can act, who can see the result and how the team would recover if the first attempt failed.

## Original work and permissions

- Write your own implementation, prose, examples and artwork. Use fictional names, records and attachments. Use screenshots of Galactique with synthetic data.
- Base workflow requirements on observed needs you can share, public standards and reproducible tests. Keep competitor manuals, screenshots, release catalogs, feature comparisons and links to competitor documentation out of the project. Do not build requirements from restricted accounts, confidential materials or sources whose terms prohibit the intended use.
- Use product names only when readers need them to understand a file format, migration, integration or required notice. Describe the behavior tested and its limits. Avoid wording or images that imply endorsement.
- When an integration needs a specification, prefer the relevant standard. For an essential dependency, link to its official setup instructions only where permitted. Keep third-party licenses, copyright notices and attribution intact. Identify the source, version and license of any proposed third-party component in your change description.
- Submit original contributions you can license under the [MIT license](LICENSE). Flag any uncertainty about rights before including the material. Do not upload it to an issue for review. A citation alone does not grant permission to distribute a work.
- Keep credentials, real exports, account details, private infrastructure and identifying logs out of code, tests, screenshots and issue reports. Report security concerns privately to the maintainers.

## Show how the change works

1. Describe the workflow, the expected result and an exception. Include the smallest example that demonstrates the change.
2. Add a test for the normal path and a relevant failure. For changes to shared data, verify restricted access, stale edits and retries. For Agent actions, test the same authorization checks through the manual path.
3. [Document the feature](#document-every-feature) in the same change.
4. List the checks you ran and any gaps in the pull request. A local demonstration does not establish a customer's readiness to switch.

## Document every feature

Whenever you add, change or remove a feature, update the corresponding tasks and examples in the same pull request. For a removal, retire obsolete instructions and links. Mention the changed guide and how you verified it in the pull request.

1. Start in the [workflow guide](docs/WORKFLOWS.md) or a linked walkthrough. Give the reader a role, starting screen, fictional input, steps, expected result and an exception to try. Explain any permissions, data loss on reset, external requests or costs. Distinguish the public demo, portable file and managed workspace.
2. Update [the searchable catalog](docs/product/catalog.ts). Use the actual menu label and destination. Update the [demo tour](docs/BETA-DEMO.md), [API](docs/API.md), [roadmap](docs/enterprise/ROADMAP.md) and in-app help when affected.
3. Check the [workflow register](docs/enterprise/WORKFLOWS.md). Update **Today** and the evidence link for an existing outcome, or create a stable ID for a new one and map it to a catalog entry. Keep proposed acceptance tests separate from shipped behavior. Update [open checks](docs/scope.ts) when a limitation changes. See the [evidence guide](docs/REFERENCES.md).
4. Check the [homepage and online feature guide](site/render.ts) for every feature change. Keep the product tour, screenshots, links, access requirements, counts and pricing consistent with the current product. Use only synthetic data in screenshots. Run `npm run test:home` in Chrome to verify both mobile and desktop layouts.
5. Regenerate the guides, follow the new path with synthetic data and review the diff. Commit the generated Markdown and HTML with their inputs. If a change has no user-visible effect, explain that in the pull request.

## Local checks

Use Node.js 24.12 or later. Install dependencies with `npm ci`. Run `npm run build` and `npm test`. Regenerate and check the marketing pages, feature guide, workflow explorer and coverage ledger before committing.

```sh
npm run docs
```

For browser changes, follow the [Chrome and migration checks](docs/enterprise/CHECKS.md). Use a disposable installation for migration or restoration tests.
