# ccpoupanca

CLI tool to analyze Claude Code token usage and generate actionable savings tips.

## Architecture

- `bin/cli.js` — Entry point (commander, 5 commands)
- `src/parser/` — JSONL reading, session extraction, project loading
- `src/analyzers/` — Pattern detection, session scoring, project aggregation
- `src/advisor/` — Maps patterns to prioritized tips
- `src/reporters/` — Terminal, markdown, JSON output
- `src/commands/` — CLI command implementations
- `src/monitor/` — Real-time file watching

## Key Design Decisions

- **Dedup by message.id**: Same message appears multiple times in JSONL. Only count first.
- **Skip before parse**: `string.includes('"type":"progress"')` skips ~95% of lines without JSON.parse
- **ESM pure**: No build step, chalk@5/ora@8 require ESM
- **Never suggest model changes**: Tips are workflow-only

## Running

```bash
node bin/cli.js              # default: report
node bin/cli.js sessions     # list sessions
node bin/cli.js compare      # compare periods
node bin/cli.js config show  # show config
node bin/cli.js live         # real-time monitor
```

## Testing

```bash
node --test test/*.test.js
```
