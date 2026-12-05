# Website development

Make website changes under `site/` and use `npm run check` to produce a build. Review the diff and write a focused commit that describes the change, why it was made, and how it was verified.

Use the local Git identity `EDM.Audio <dev@edm.audio>` for new commits.

Keep website commits local until several days of work have accumulated and there is enough to justify a GitHub push. Review all unpublished commits and add one consolidated entry to `RELEASE-HISTORY.md` covering the batch and its verification before pushing.

Use the existing release workflow for production. Keep deployment credentials and signed Android packages in their existing locations. Preview playback, consent, and downloads when a change touches them.
