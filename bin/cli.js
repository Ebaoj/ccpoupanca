#!/usr/bin/env node

import { Command } from 'commander';
import { reportCommand } from '../src/commands/report.js';
import { sessionsCommand } from '../src/commands/sessions.js';
import { compareCommand } from '../src/commands/compare.js';
import { configCommand } from '../src/commands/config-cmd.js';
import { liveCommand } from '../src/commands/live.js';

const program = new Command();

program
  .name('ccpoupanca')
  .description('Analyze Claude Code token usage and get actionable savings tips')
  .version('1.0.0');

// Default command: report
program
  .command('report', { isDefault: true })
  .description('Generate a cost report for Claude Code sessions')
  .option('-d, --days <number>', 'Number of days to analyze', '30')
  .option('--since <date>', 'Start date (YYYY-MM-DD)')
  .option('--until <date>', 'End date (YYYY-MM-DD)')
  .option('-f, --format <type>', 'Output format: terminal, json, markdown', 'terminal')
  .option('-p, --project <slug>', 'Filter by project slug')
  .action(async (options) => {
    await reportCommand(options);
  });

program
  .command('sessions')
  .description('List and inspect individual sessions')
  .option('-t, --top <number>', 'Max sessions to show', '20')
  .option('-p, --project <slug>', 'Filter by project slug')
  .option('-s, --sort <field>', 'Sort by: cost, tokens, score, date', 'cost')
  .option('-d, --days <number>', 'Number of days to look back', '30')
  .action(async (options) => {
    await sessionsCommand(options);
  });

program
  .command('compare')
  .description('Compare costs between two time periods')
  .option('--p1 <period>', 'Recent period (e.g. 7d)', '7d')
  .option('--p2 <period>', 'Previous period (e.g. 7d)', '7d')
  .option('-p, --project <slug>', 'Filter by project slug')
  .action(async (options) => {
    await compareCommand({ period1: options.p1, period2: options.p2, project: options.project });
  });

program
  .command('config [action] [key] [value]')
  .description('View or update configuration (actions: show, get, set, reset)')
  .action((action, key, value) => {
    configCommand(action, key, value);
  });

program
  .command('live')
  .description('Monitor token usage in real-time')
  .action(async (options) => {
    await liveCommand(options);
  });

program.parse();
