# SERP Research Pro

Chrome extension for authorized SERP research and offline analysis of captured Ahrefs metrics. The current version is 2.6.3.

## Install and update

Use Chrome 130 or newer. Extract the project, enable developer mode at chrome://extensions and load the SERP-Research-Pro subfolder containing manifest.json. Keep that folder in place for updates. Export a backup before upgrading. Replace the files there, reload the extension and reopen the dashboard. See [the user guide](SERP-Research-Pro/INSTALL-AND-USER-GUIDE.txt).

## Data and restrictions

Use automated Google queries only with express permission. Search queries go to Google. The collector reads accessible results and toolbar text. It cannot guarantee detection of all restrictions or complete metrics. Google can require verification. The queue pauses when it detects a restriction or cannot verify the previous page before continuing. It does not solve challenges. Stored reports are local to this Chrome profile. HTML exports may contain full unfiltered results.

## Changes in 2.6.1

Keyword opportunities now counts results with DR strictly below 10 for both the score and the dashboard and Excel columns.

## Changes in 2.6.0

Excel opens on Keyword opportunities. Filter by Intent or Opportunity and see the matching English phrase and a suggested content format. The Ahrefs Keyword Ideas sheet evaluates each suggestion separately. Intent is a rule-based estimate, independent of Ahrefs. Mixed / unknown means manual SERP review is recommended. Existing saved projects can be exported again.

## Changes in 2.5.0

Enable Ahrefs Keyword Ideas and keep the English Keyword Ideas sidebar tab visible during searches. Open Ahrefs Report → Keyword Ideas to filter suggestions or download a CSV. The offline HTML groups repeated suggestions by search keyword and lists their SERP pages. Excel preserves each page in its own rows. No new permissions are needed.

## Changes in 2.4.1

- Read both Domain and Page USD traffic values with separate currency text nodes and preserve zero.
- Restrict injection to Google search and verification paths. Remove the broad tabs permission and limit local extension storage access to trusted contexts.
- Check the search tab again before moving to the next queued query or retry.

## Verification

Run these commands from the project root with Node 22 or later. Tests use synthetic data and simulated Chrome APIs. No dependencies are needed.

```
node tests/ideas.cjs
node tests/value.cjs
node tests/v2.cjs
node tests/dashboard.cjs
node tests/import.cjs
```

For a browser check use Settings > Run local collector diagnostics. Manually compare live toolbar values against the captured fields before relying on new layouts. Keep credentials, private reports and source spreadsheets out of Git.

## Pause alerts

Chrome notification access enables desktop alerts when research pauses. The notification omits search terms. Pin the extension to see its red badge. The dashboard alert stays visible until the queue continues or stops.
