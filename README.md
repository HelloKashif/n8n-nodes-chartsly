# n8n-nodes-chartsly

This is an n8n community node. It lets you use [Chartsly](https://chartsly.com) in your n8n workflows.

Chartsly renders images, PDFs and charts from templates by API. With this package, a workflow can render a template with new text, images and colors, render a saved chart, update a chart's data, and start when a render is done or has failed.

[n8n](https://n8n.io/) is a [fair-code licensed](https://docs.n8n.io/sustainable-use-license/) workflow automation platform.

- [Installation](#installation)
- [Credentials](#credentials)
- [Operations](#operations)
- [Usage](#usage)
- [Example workflows](#example-workflows)
- [Compatibility](#compatibility)
- [Resources](#resources)

## Installation

Follow the [installation guide](https://docs.n8n.io/integrations/community-nodes/installation/) in the n8n community nodes documentation. In short: open **Settings → Community nodes**, choose **Install**, and enter `n8n-nodes-chartsly`.

## Credentials

The nodes authenticate with a Chartsly API key.

1. Sign in to Chartsly and open [API keys](https://chartsly.com/app/keys).
2. Create a key. It starts with `cs_`.
3. In n8n, create a **Chartsly API** credential and paste the key into **API Key**. Leave **API URL** as it is.

n8n checks the key when you save the credential. The key is sent as a bearer token in the `Authorization` header of each request.

## Operations

**Chartsly** (action node, also usable as an AI agent's tool)

| Resource | Operation | What it does |
| --- | --- | --- |
| Render | Render Template | Renders a template. Each layer with an API name is a field to map: a text layer's text and color, an image layer's URL, a chart layer's rows as JSON, a shape's fill. Fields left empty keep the template's own values. |
| Render | Render Chart | Renders a saved chart with its current data, as PNG, JPEG, WebP, SVG or PDF. |
| Render | Get | Gets a render by its ID. |
| Chart | Update Data | Replaces a chart's data with CSV lines and publishes it, so its embed and image URLs show the new numbers. |

Render Template and Render Chart also take a format, a scale (1 to 4) and, for templates, metadata of your own that is kept on the render and sent back with its webhooks.

**Chartsly Trigger**

Starts the workflow when a render is done or has failed, for every render of the account or for one template or chart. Activating the workflow subscribes it to Chartsly's webhooks; deactivating it removes the subscription. Every delivery's `Chartsly-Signature` header is checked against the subscription's secret before the workflow runs. The output is the render, with `event` set to `render.done` or `render.failed`.

Your n8n instance must be reachable from the internet at an `https` address for Chartsly to call the trigger.

## Usage

- **Layer names.** Render Template lists the template's layers that have an API name. Give a layer an API name in the Chartsly editor to make it a field here.
- **Chart rows.** A chart layer, and the Update Data operation, take rows. In Render Template, enter them as JSON, for example `[["Jan", 120], ["Feb", 140]]`. In Update Data, enter CSV lines whose first line names the columns: `Month,Sales`, then `Jan,120`.
- **Render output.** A finished render's `url` is the image or PDF. Files are kept for 30 days.

## Example workflows

**Social image for each new blog post**

RSS Feed Trigger → Chartsly: Render Template (map the post's title to `title` and its cover image to `photo`) → post the render's `url` to Slack or a social scheduler.

**A chart that updates itself every morning**

Schedule Trigger → Postgres: Execute a query (yesterday's signups) → Code: rows to `Day,Signups` lines → Chartsly: Update Data. The chart's embed on your dashboard and its image in your newsletter show the new numbers.

**Do something when a render finishes**

Chartsly Trigger (Render Done, one template) → Google Drive: Upload a file from the render's `url`.

## Compatibility

Built with `@n8n/node-cli` 1.6 on n8n nodes API version 1.

## Resources

- [Chartsly's n8n guide](https://chartsly.com/docs/n8n)
- [Chartsly API reference](https://chartsly.com/docs)
- [n8n community nodes documentation](https://docs.n8n.io/integrations/#community-nodes)

## Development

```sh
npm ci
npm run lint
npm test        # builds, then runs the unit tests in test/
npm run dev     # starts n8n locally with this node loaded
```

Releases are published to npm by [`.github/workflows/publish.yml`](.github/workflows/publish.yml) when a version tag is pushed, with an npm provenance statement and npm trusted publishing (no npm token is stored). `npm run release` bumps the version, writes the changelog, tags and pushes.

## License

[MIT](LICENSE)
