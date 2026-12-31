[![Gopher Grades](frontend/public/images/home-og.png)](https://umn.lol)
# Gopher Grades! ([umn.lol](https://umn.lol))

Gopher Grades is a web app that allows you to look up past grades for courses at the University of Minnesota. The frontend is built with NextJS, SQLite, and ChakraUI. The backend is written in Python utilizing the pandas library to wrangle data provided to us by the [Office of Data Access and Privacy](https://ogc.umn.edu/data-access-and-privacy) and [The Office of Undergraduate Education Academic Support Resources](https://asr.umn.edu).

# Running Locally
```bash
cd frontend

# make sure you have nodejs, npm, and yarn installed!
yarn install

yarn dev
# live at http://localhost:3000
```

The site runs and serves every grade page with no environment variables. Four optional ones turn on the features that call other services. Set them in a `.env` file in the `frontend` folder:

```bash
GITHUB_TOKEN=your_token_here
DISCORD_WEBHOOK=your_webhook_url_here
NEXT_PUBLIC_GA_MEASUREMENT_ID=your_measurement_id_here
GA_API_SECRET=your_api_secret_here
```

| Variable | What it turns on | Without it |
| --- | --- | --- |
| `GITHUB_TOKEN` | The contributor list in the footer, which `yarn build` fetches from GitHub once and writes to `public/contributors.json`. | The file holds an empty list and the footer shows only its built-in cards. |
| `DISCORD_WEBHOOK` | The Report button on the "page not found" page, which `/api/report` posts to a Discord channel. | `/api/report` answers 503 and the page says the report couldn't be sent. |
| `NEXT_PUBLIC_GA_MEASUREMENT_ID` | Analytics in the browser: each page view and search is posted to the site's own `/api/visit`. It also names the Google Analytics property those visits are reported to. | The browser sends nothing and no visit is counted. |
| `GA_API_SECRET` | The server half of analytics: `/api/visit` passes each visit on to Google Analytics. | `/api/visit` answers 503 and no visit reaches Google Analytics. |

`GITHUB_TOKEN` only works for an account with push access to `samyok/gophergrades`: GitHub's [list repository collaborators](https://docs.github.com/en/rest/collaborators/collaborators#list-repository-collaborators) endpoint refuses everyone else, and the footer looks the same as with no token. If you have push access, follow [GitHub's instructions](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens) to create a personal access token (classic) with the `repo` and `read:org` scopes that endpoint asks for.

`yarn dev` does not write the contributor list. To see it there, run `node scripts/writeContributors.mjs` once in the `frontend` folder.

`DISCORD_WEBHOOK` is the URL of a [Discord webhook](https://support.discord.com/hc/en-us/articles/228383668-Intro-to-Webhooks) for a channel you can manage.

`NEXT_PUBLIC_GA_MEASUREMENT_ID` and `GA_API_SECRET` only work as a pair, and both come from one web data stream of a Google Analytics property (Admin, then Data streams): the measurement ID is the stream's `G-…` ID, and the secret is one you create under the stream's [Measurement Protocol API secrets](https://developers.google.com/analytics/devguides/collection/protocol/ga4/sending-events). Next.js builds the measurement ID into the pages, so restart `yarn dev` (or rebuild) after changing it. The secret is only read on the server and never reaches the browser.

# Building the Firefox Extension

```bash
# make sure you're in the root of the repository
node bin/chrome-to-firefox.js
# Firefox should start in debug mode
#   You may have to click on the extension icon in the top right of the browser
#   to give it permission to run on the current page.

# To build the extension, run
node bin/build-extensions.js

# The extension will be built to the `web-ext-artifacts` directory
```
