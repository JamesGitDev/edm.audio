# edm.audio

The public radio and Android download website. Editable site files are under `site/`. The build fingerprints the JavaScript, inlines the stylesheet, writes the service worker revision, and compresses responses for the Ubuntu origin.

## Develop locally

Install Node.js 22 or later. Run these commands from the repository.

```sh
npm ci
npm run check
python3 -m http.server 8080 --bind 127.0.0.1 --directory dist
```

Open `http://localhost:8080`. Live analytics requires the production HTTPS hostname. This site serves its preview audio from the Ubuntu website origin. Signed Android packages are supplied by the deployment and download service.

## Record changes and push in batches

Sync a clean local branch with `git pull --ff-only`. Make related edits together, run `npm run check`, and review the diff before committing locally. Use a specific commit subject and record why the change was made and how it was verified.

Wait until several days of changes have accumulated and there is enough to justify a push. Fetch `origin`, review the unpublished commits with `git log --reverse origin/main..HEAD`, and add one summary to [RELEASE-HISTORY.md](RELEASE-HISTORY.md) covering what changed across the batch and the checks performed. Commit the summary locally and push the batch to GitHub.

Production runs from an immutable release on the Ubuntu host. Use the host’s deployment notes to stage and activate a verified local commit when the website is ready. The GitHub push follows the batch cadence.

Stage the approved implementation commit before activation and retain the
previous immutable release and its fingerprinted assets. Existing tabs can keep
an older service worker until they close. If a visitor still has the pre-fix
worker and its offline page loses controls, reconnect, close every tab and
installed app window for this site, then reopen it online. Verify playback,
consent and the Android download route after the new worker takes control.
A manifest update reaches the application cache with the new worker. Browsers
control when installed names and icons refresh.

The [website history](HISTORY.md) describes the recovered release snapshots and how to inspect them.
