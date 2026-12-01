# LifeSim v1.0 — compact UI and motion

Unzip the project and open `index.html` locally. All JavaScript and CSS files must remain alongside the HTML.

## UI changes from v0.9
- Each player's 18-talent allocation is independently collapsible. Both panels start expanded for configuration and automatically collapse when a new game begins. Click the heading to reopen.
- Event option cards have subtle hover lift and clear keyboard focus. The active player's panel has a subtle highlight.
- A short toast confirms event selection, while the full numerical breakdown remains in the event log.
- Animations honor `prefers-reduced-motion`.
- Original rules, game logic, coefficient tables, two-player decisions, and saved talents/sign-in state are unchanged.

## Files
- `index.html`: page layout and collapsible talent panels
- `style.css`: compact layout and transitions
- `ui.js`: interaction and confirmation feedback
- `engine.js`: simulation mechanics (unchanged)
- `config.js`: coefficients and constants (unchanged)
- `test.js`: simulation regression test

## Test
`node --check ui.js && node test.js`

The command-line engine regression test passes. Visual testing in a real browser has not been performed.
