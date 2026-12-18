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
3. Update the [workflow register](docs/enterprise/WORKFLOWS.md) when scope changes. Include a stable ID and a relative link to local code or a test. Separate current behavior from proposed acceptance criteria. The [evidence guide](docs/REFERENCES.md) explains where to record each change.
4. List the checks you ran and any gaps in the pull request. A local demonstration does not establish a customer's readiness to switch.

## Local checks

Use Node.js 24.12 or later. Install dependencies with `npm ci`. Run `npm run build` and `npm test`. For workflow documentation, regenerate both views before committing.

```sh
npm run enterprise
npm run inventory
node --test tests/enterprise-register.test.ts
```

For browser changes, follow the [Chrome and migration checks](docs/enterprise/CHECKS.md). Use a disposable installation for migration or restoration tests.
