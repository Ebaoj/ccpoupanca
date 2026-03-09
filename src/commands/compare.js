import ora from 'ora';
import chalk from 'chalk';
import Table from 'cli-table3';
import { loadConfig, getClaudeDir } from '../config.js';
import { loadProjects } from '../parser/project-loader.js';
import { analyzeSession } from '../analyzers/session-analyzer.js';
import { detectPatterns } from '../analyzers/pattern-detector.js';
import { calcCost } from '../pricing.js';
import { join } from 'node:path';

/**
 * Parse a period string like '7d', '14d', '30d' to milliseconds.
 */
function parsePeriod(str) {
  const match = str.match(/^(\d+)d$/);
  if (!match) return 7 * 24 * 60 * 60 * 1000; // default 7d
  return parseInt(match[1], 10) * 24 * 60 * 60 * 1000;
}

/**
 * Compare two consecutive periods.
 * @param {object} options
 * @param {string} [options.period1] - e.g. '7d'
 * @param {string} [options.period2] - e.g. '7d'
 * @param {string} [options.project] - Filter by project slug
 */
export async function compareCommand(options = {}) {
  const config = loadConfig();
  const claudeDir = getClaudeDir();
  const projectsDir = join(claudeDir, 'projects');

  const p1Str = options.period1 || '7d';
  const p2Str = options.period2 || '7d';
  const p1Ms = parsePeriod(p1Str);
  const p2Ms = parsePeriod(p2Str);

  const now = Date.now();
  // Period 1 (recent): now - p1Ms to now
  // Period 2 (previous): now - p1Ms - p2Ms to now - p1Ms
  const p1Since = new Date(now - p1Ms);
  const p1Until = new Date(now);
  const p2Since = new Date(now - p1Ms - p2Ms);
  const p2Until = new Date(now - p1Ms);

  const spinner = ora('Loading sessions for both periods...').start();

  let result1, result2;
  try {
    [result1, result2] = await Promise.all([
      loadProjects(projectsDir, { since: p1Since.toISOString(), until: p1Until.toISOString() }),
      loadProjects(projectsDir, { since: p2Since.toISOString(), until: p2Until.toISOString() }),
    ]);
  } catch (err) {
    spinner.fail(`Failed to load projects: ${err.message}`);
    return;
  }

  spinner.text = 'Analyzing periods...';

  // Aggregate metrics for a period
  function aggregatePeriod(result) {
    let totalTokens = 0;
    let totalCost = 0;
    let scoreSum = 0;
    let scoredCount = 0;
    let patternCount = 0;
    let sessionCount = 0;

    for (const [slug, projectData] of result.projects) {
      if (options.project && slug !== options.project) continue;

      for (const session of projectData.sessions) {
        sessionCount++;
        totalTokens += session.tokens?.total || 0;

        const model = session.primaryModel || 'claude-sonnet-4-6';
        const cost = calcCost(session.tokens || {}, model);
        totalCost += cost.totalCost;

        const analysis = analyzeSession(session);
        scoreSum += analysis.score;
        scoredCount++;

        const patterns = detectPatterns(session);
        patternCount += patterns.length;
      }
    }

    return {
      sessions: sessionCount,
      totalTokens,
      totalCost,
      avgScore: scoredCount > 0 ? Math.round(scoreSum / scoredCount) : 0,
      patternCount,
    };
  }

  const metrics1 = aggregatePeriod(result1);
  const metrics2 = aggregatePeriod(result2);

  spinner.stop();

  if (metrics1.sessions === 0 && metrics2.sessions === 0) {
    console.log(chalk.yellow('\nNo sessions found in either period.'));
    return;
  }

  // Display comparison
  console.log('');
  console.log(chalk.bold('Period Comparison'));
  console.log('');

  const p1Label = `Recent (${p1Str})`;
  const p2Label = `Previous (${p2Str})`;

  function delta(current, previous) {
    if (previous === 0) return current > 0 ? { arrow: chalk.red('  NEW'), pct: '' } : { arrow: '  -', pct: '' };
    const diff = current - previous;
    const pct = ((diff / previous) * 100).toFixed(0);
    if (diff > 0) return { arrow: chalk.red(`  +${pct}%`), pct };
    if (diff < 0) return { arrow: chalk.green(`  ${pct}%`), pct };
    return { arrow: chalk.dim('  0%'), pct: '0' };
  }

  // For score, higher is better (green for increase)
  function scoreDelta(current, previous) {
    if (previous === 0) return current > 0 ? { arrow: chalk.green('  NEW'), pct: '' } : { arrow: '  -', pct: '' };
    const diff = current - previous;
    const pct = ((diff / previous) * 100).toFixed(0);
    if (diff > 0) return { arrow: chalk.green(`  +${pct}%`), pct };
    if (diff < 0) return { arrow: chalk.red(`  ${pct}%`), pct };
    return { arrow: chalk.dim('  0%'), pct: '0' };
  }

  function fmtTokens(t) {
    if (t >= 1_000_000) return `${(t / 1_000_000).toFixed(1)}M`;
    if (t >= 1_000) return `${(t / 1_000).toFixed(1)}K`;
    return String(t);
  }

  const table = new Table({
    head: ['Metric', p2Label, p1Label, 'Delta'].map(h => chalk.cyan(h)),
    style: { head: [], border: [] },
  });

  const dSessions = delta(metrics1.sessions, metrics2.sessions);
  const dTokens = delta(metrics1.totalTokens, metrics2.totalTokens);
  const dCost = delta(metrics1.totalCost, metrics2.totalCost);
  const dScore = scoreDelta(metrics1.avgScore, metrics2.avgScore);
  const dPatterns = delta(metrics1.patternCount, metrics2.patternCount);

  table.push(
    ['Sessions', metrics2.sessions, metrics1.sessions, dSessions.arrow],
    ['Total Tokens', fmtTokens(metrics2.totalTokens), fmtTokens(metrics1.totalTokens), dTokens.arrow],
    ['Total Cost', `$${metrics2.totalCost.toFixed(2)}`, `$${metrics1.totalCost.toFixed(2)}`, dCost.arrow],
    ['Avg Score', metrics2.avgScore, metrics1.avgScore, dScore.arrow],
    ['Patterns Found', metrics2.patternCount, metrics1.patternCount, dPatterns.arrow],
  );

  console.log(table.toString());
  console.log('');
}
