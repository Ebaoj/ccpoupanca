import chalk from 'chalk';
import { getClaudeDir } from '../config.js';
import { LiveMonitor } from '../monitor/live-monitor.js';
import { calcCost } from '../pricing.js';
import { basename, dirname } from 'node:path';

/**
 * Real-time dashboard for active Claude Code session.
 * @param {object} options
 */
export async function liveCommand(options = {}) {
  const claudeDir = getClaudeDir();
  const monitor = new LiveMonitor(claudeDir);

  let startTime = Date.now();

  monitor.on('watching', (filePath) => {
    const project = basename(dirname(filePath));
    const file = basename(filePath);
    console.clear();
    console.log(chalk.bold.cyan('CC Poupanca - Live Monitor'));
    console.log(chalk.dim(`Watching: ${project}/${file}`));
    console.log(chalk.dim('Press Ctrl+C to exit'));
    console.log('');
    console.log(chalk.yellow('Waiting for new activity...'));
    startTime = Date.now();
  });

  monitor.on('update', (data) => {
    renderDashboard(data, startTime);
  });

  monitor.on('error', (err) => {
    console.log(chalk.red(`Error: ${err.message}`));
    process.exit(1);
  });

  // Clean exit on Ctrl+C
  process.on('SIGINT', () => {
    monitor.stop();
    console.log('');
    console.log(chalk.dim('Monitor stopped.'));
    process.exit(0);
  });

  monitor.start();
}

function renderDashboard(data, startTime) {
  const model = data.model || 'unknown';
  const cost = calcCost(data.tokens, model);
  const elapsed = formatElapsed(Date.now() - startTime);

  console.clear();
  console.log(chalk.bold.cyan('CC Poupanca - Live Monitor'));
  console.log(chalk.dim('Press Ctrl+C to exit'));
  console.log('');

  // Model and elapsed
  console.log(`  ${chalk.dim('Model:')}    ${chalk.bold(model)}`);
  console.log(`  ${chalk.dim('Elapsed:')}  ${chalk.bold(elapsed)}`);
  console.log('');

  // Tokens
  console.log(chalk.bold.underline('  Tokens'));
  console.log(`    ${chalk.dim('Input:')}           ${chalk.white(fmtTokens(data.tokens.input))}`);
  console.log(`    ${chalk.dim('Output:')}          ${chalk.white(fmtTokens(data.tokens.output))}`);
  console.log(`    ${chalk.dim('Cache Creation:')}  ${chalk.white(fmtTokens(data.tokens.cacheCreation))}`);
  console.log(`    ${chalk.dim('Cache Read:')}      ${chalk.white(fmtTokens(data.tokens.cacheRead))}`);
  console.log(`    ${chalk.dim('Total:')}           ${chalk.bold.white(fmtTokens(data.tokens.total))}`);
  console.log('');

  // Cost
  const costColor = cost.totalCost > 1.0 ? chalk.red : cost.totalCost > 0.25 ? chalk.yellow : chalk.green;
  console.log(chalk.bold.underline('  Cost'));
  console.log(`    ${chalk.dim('Input:')}   $${cost.inputCost.toFixed(4)}`);
  console.log(`    ${chalk.dim('Output:')}  $${cost.outputCost.toFixed(4)}`);
  console.log(`    ${chalk.dim('Cache:')}   $${cost.cacheCost.toFixed(4)}`);
  console.log(`    ${chalk.dim('Total:')}   ${costColor(`$${cost.totalCost.toFixed(4)}`)}`);
  console.log('');

  // Activity
  console.log(chalk.bold.underline('  Activity'));
  console.log(`    ${chalk.dim('Turns:')}       ${data.turnCount}`);
  console.log(`    ${chalk.dim('Tool Calls:')}  ${data.toolCallCount}`);

  if (data.toolsUsed && data.toolsUsed.length > 0) {
    console.log(`    ${chalk.dim('Tools:')}       ${data.toolsUsed.join(', ')}`);
  }

  console.log('');
}

function fmtTokens(t) {
  if (t >= 1_000_000) return `${(t / 1_000_000).toFixed(1)}M`;
  if (t >= 1_000) return `${(t / 1_000).toFixed(1)}K`;
  return String(t);
}

function formatElapsed(ms) {
  const totalSecs = Math.floor(ms / 1000);
  const h = Math.floor(totalSecs / 3600);
  const m = Math.floor((totalSecs % 3600) / 60);
  const s = totalSecs % 60;
  if (h > 0) return `${h}h ${m}m ${s}s`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}
