# ccpoupanca

Analyze your Claude Code token usage and get actionable savings tips.

## Install

```bash
npm install -g ccpoupanca
# or
npx ccpoupanca
```

## Commands

### `ccpoupanca report` (default)

Generate a full cost report with patterns and tips.

```bash
ccpoupanca                          # last 30 days
ccpoupanca report --days 7          # last 7 days
ccpoupanca report --format json     # JSON output
ccpoupanca report --format md       # Markdown output
ccpoupanca report --project <slug>  # filter by project
```

### `ccpoupanca sessions`

List sessions sorted by cost.

```bash
ccpoupanca sessions --top 10 --sort cost
ccpoupanca sessions --sort score
ccpoupanca sessions --project <slug>
```

### `ccpoupanca compare`

Compare two time periods.

```bash
ccpoupanca compare --p1 7d --p2 7d    # this week vs last week
ccpoupanca compare --p1 30d --p2 30d  # this month vs last month
```

### `ccpoupanca config`

View or update configuration.

```bash
ccpoupanca config show
ccpoupanca config set days 14
ccpoupanca config reset
```

### `ccpoupanca live`

Real-time token monitor for the active session.

```bash
ccpoupanca live
```

## Detected Patterns

| ID | Pattern | Severity |
|----|---------|----------|
| P1 | Long session without /compact | High |
| P2 | Inflated context (high input/output ratio) | Medium |
| P3 | Verbose tool output | Medium |
| P4 | Vague prompts | Low |
| P5 | File rework (3+ edits) | High |
| P6 | Idle tools | Low |
| P7 | No /clear between tasks | Medium |
| P8 | High tokens for simple task | Low |

## How It Works

1. Reads Claude Code JSONL logs from `~/.claude/projects/`
2. Deduplicates events by message ID (prevents double-counting)
3. Skips progress events before JSON parsing (95% performance boost)
4. Analyzes sessions for cost patterns and efficiency
5. Generates prioritized tips with estimated savings

## License

MIT
