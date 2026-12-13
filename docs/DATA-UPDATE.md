# Updating game data

The rule profile is generated, never edited by hand.

1. **Pick the export.** Find the new commit of [Btd6ModHelper/btd6-game-data](https://github.com/Btd6ModHelper/btd6-game-data) for the game version, and confirm that `paragonDegreeData.json` there has the caps you expect.
2. **Pin it.** Update `EXPORT` in `scripts/data/source.mjs` (repo, full commit SHA, version label, date). The profile id becomes `btd6-<label>`.
3. **Fetch.** Run `pnpm data:fetch`. This downloads only the needed files into `data/cache/<sha>/` (git-ignored) and records their sha256 in `manifest.json`.
4. **Build and review the diff.** Run `pnpm data:build`. It prints changes against the previous profile and against the handoff's community price snapshot, and fails on any unexplained price difference. Check each one against patch notes. Record reviewed differences in `scripts/data/reviewed-diffs.json` with the reason.
5. **Keep the old profile.** The previous `src/data/profiles/*.json` stays in the repo. Point `src/data/index.ts` at the new file. Saved workspaces keep their inputs, and the app shows a one-time "Game data was updated" notice and recalculates everything.
6. **Re-verify.** Run `pnpm verify` and `pnpm e2e`. Expected values in tests change only through a reviewed edit with a reason, never by copying what the code now outputs.
7. **Icons.** If upgrades were added or renamed, run `pnpm assets:fetch`. If it cannot resolve or download a file, it lists the problem: add the file name to `scripts/assets/icon-overrides.json`, or save the images by hand (see README).
8. **Update notes.** Edit the `versionNote` text in `scripts/data/build-profile.mjs` and the "Supported rules" section of `README.md`.
