# Night Studio release notes

## Upgrade and rollback

1. Keep an existing checkout and its local configuration until the new version
   has been verified. Let any active worker finish before replacing it. Never
   run workers from two checkouts against the same queue.
2. Start the updated checkout with Node 22 or 24 and `npm start`. Open
   `http://127.0.0.1:4317/?mode=room`. Check the local source indicators.
   A stale tab needs a reload. Opening a previously published image still
   runs the code packaged in that image.
3. Old editor exports, visual-mode preferences and local storage can be left
   untouched. The editor and the Pixel and Agent Garden renderers are removed.
   `?mode=widget` and the optional macOS Reiko overlay remain supported.
   The Claude Code adapter no longer bypasses the runtime permission system.
   HTML artifacts must be indexed, regular files under 8 MiB. Script execution
   and network access from artifact documents are disabled.
4. To roll back, stop the new viewer, switch back to your preserved checkout
   and start the prior viewer with its original configuration. Do not delete
   local queue or run files. New session keys on queue records are optional.

## What the room observes

`WORKSPACE_ROOT` defaults to the parent of this checkout. Narrow it to your
project directory if you only want sessions there. For live observation,
the process needs read access to the local runtime files.

| Source | Scope | Caution |
| --- | --- | --- |
| Codex | Recent unarchived threads in `$CODEX_HOME/state_5.sqlite`, or `~/.codex`, with JSONL under `sessions/` | Needs SQLite CLI or the existing Python fallback. Internal guardian activity is excluded. Archival signals departure. |
| Claude Code | Top-level project session JSONL in `$CLAUDE_CONFIG_DIR/projects` or `~/.claude/projects` | A general Claude chat does not create a Code session. Session history must be enabled. The reader checks the session filename, ID and workspace. |
| Local worker | Matching PID, worker activity, task ID or issue and runtime | Protocol session-start IDs link a runtime transcript to an assignment. Independent sessions cannot be linked by title. |
| Queue and review | Existing queue and most recent worker result | A session without a matched result does not imply a successful check, change, or issue closure. |

Codex works on its own. Watching an existing local transcript requires no Claude
account. Run `npm run check:claude` for an offline check of the transcript
reader, session identity, movement and privacy boundaries using temporary test
records. It never starts a CLI or writes to your Claude history. This does not
verify inference or authentication. Running new Claude tasks requires
[authorized access](https://code.claude.com/docs/en/authentication).
Claude Code [documents the session ID and transcript path](https://code.claude.com/docs/en/hooks).
The internal transcript format may change.

The reader inspects the last 256 KiB of up to 16 recent sessions per source
within a ten-minute window. Codex examines up to 32 candidate rows. Claude
checks up to 128 project directories. The list is bounded. Runtime formats
can change, and truncated or unknown events can leave a session unclassified.
A stable change waits eight seconds before travel. Text updates immediately.
An unchanged runtime signal becomes stale after 90 seconds. Work animation
pauses on stale data or lost transport. Reconnection places agents at the
current snapshot. Missing evidence never generates demo work.

Keep this application on a trusted loopback interface. The studio projection
omits prompts, absolute paths and raw tool arguments. Existing local operator
panels still contain private task text, paths, history and logs. They are not
a sanitized public feed. Never publish screenshots of those panels or mount
credentials into the demo. Use `npm run demo` for public walkthroughs.
New Docker builds default to the isolated demo. Map the port to loopback only.

## Rendering and local load test

Stationary cameras reuse the building color and depth. Actors and chairs share
instance buffers and remain depth-tested. Moving the camera redraws the scene.
At wide zoom, desk screens refresh when state or task changes. The selected
session and input requests retain labels in a crowd. Select a dot or use the
Sessions list to focus a person.

With the development Playwright setup from `tools/capture-demo.mjs`, run
`npm run bench:studio`. The benchmark starts its own loopback Safe Demo and
injects 1, 6 and 16 active Codex-shaped records. It samples frames with WebGL
draws in a 533 × 854 Chromium viewport under SwiftShader. Compare the same
machine and viewport. The numbers describe a stationary HQ camera, not a
guaranteed frame rate for moving cameras or a live workload. No runtime or
operator state is required.

## Verification before publishing

- Run `npm test` on Node 22 and 24. Check syntax for server, public and tool modules.
- Check each supported runtime independently in a test workspace. Confirm that a real test
  command moves its own actor, then compare its return with the actual event.
  Verify an input request, a failed tool, a submitted review, a disconnected
  handoff and a reconnected snapshot without issuing real approvals in QA.
- Check 320, 390, 533, 760, 1024 and 1440 px, keyboard navigation, reduced
  motion, loss and recovery of WebGL, Widget and the independent pet overlay.
- Build the non-root image and verify that task submission returns 403 in the
  default demo. Check both deployment architectures through CI before tagging.
- The GIF and video use scripted Safe Demo events. They are visual regression
  references. They do not establish authenticated runtime or CI results.
