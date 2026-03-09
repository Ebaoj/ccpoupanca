import ora from 'ora';
import chalk from 'chalk';
import Table from 'cli-table3';
import { loadConfig, getClaudeDir } from '../config.js';
import { loadProjects } from '../parser/project-loader.js';
import { analyzeSession } from '../analyzers/session-analyzer.js';
import { calcCost } from '../pricing.js';
import { join } from 'node:path';

/**
 * List sessions with metrics.
 * @param {object} options
 * @param {number} [options.top] - Max sessions to display
 * @param {string} [options.project] - Filter by project slug
 * @param {string} [options.sort] - Sort by: tokens, cost, score, date
 */
export async function sessionsCommand(options = {}) {
  const config = loadConfig();
  const claudeDir = getClaudeDir();
  const projectsDir = join(claudeDir, 'projects');

  const top = options.top ? parseInt(options.top, 10) : 20;
  const sortBy = options.sort || 'cost';
  const days = options.days ? parseInt(options.days, 10) : config.days;

  const spinner = ora('Loading sessions...').start();

  let result;
  try {
    result = await loadProjects(projectsDir, { days });
  } catch (err) {
    spinner.fail(`Failed to load projects: ${err.message}`);
    return;
  }

  const { projects } = result;

  if (projects.size === 0) {
    spinner.fail('No sessions found.');
    return;
  }

  spinner.text = 'Analyzing sessions...';

  // Collect all sessions with computed fields
  const allSessions = [];

  for (const [slug, projectData] of projects) {
    if (options.project && slug !== options.project) continue;

    for (const session of projectData.sessions) {
      const analysis = analyzeSession(session);
      const model = session.primaryModel || 'claude-sonnet-4-6';
      const cost = calcCost(session.tokens || {}, model);

      allSessions.push({
        id: session.sessionId,
        project: slug,
        date: session.startedAt || '',
        tokens: session.tokens?.total || 0,
        cost: cost.totalCost,
        score: analysis.score,
        grade: analysis.grade,
        turns: session.turnCount,
        tools: session.toolCallCount,
        duration: session.durationMs ? session.durationMs / 60000 : 0,
        model: session.primaryModel || '-',
      });
    }
  }

  if (allSessions.length === 0) {
    spinner.fail(options.project
      ? `No sessions found for project "${options.project}".`
      : 'No sessions found.');
    return;
  }

  // Sort
  const sorters = {
    cost: (a, b) => b.cost - a.cost,
    tokens: (a, b) => b.tokens - a.tokens,
    score: (a, b) => b.score - a.score,
    date: (a, b) => (b.date || '').localeCompare(a.date || ''),
  };
  const sortFn = sorters[sortBy] || sorters.cost;
  allSessions.sort(sortFn);

  const displayed = allSessions.slice(0, top);

  spinner.stop();

  console.log('');
  console.log(chalk.bold(`Sessions (${allSessions.length} total, showing top ${displayed.length}, sorted by ${sortBy})`));
  console.log('');

  const table = new Table({
    head: ['#', 'Session', 'Project', 'Date', 'Tokens', 'Cost', 'Score', 'Turns', 'Model'].map(h => chalk.cyan(h)),
    style: { head: [], border: [] },
  });

  for (let i = 0; i < displayed.length; i++) {
    const s = displayed[i];
    const dateStr = s.date ? new Date(s.date).toISOString().slice(0, 10) : '-';
    const tokenStr = s.tokens >= 1_000_000
      ? `${(s.tokens / 1_000_000).toFixed(1)}M`
      : s.tokens >= 1_000
        ? `${(s.tokens / 1_000).toFixed(1)}K`
        : String(s.tokens);
    const costStr = `$${s.cost.toFixed(2)}`;
    const scoreStr = s.grade === 'A' || s.grade === 'B'
      ? chalk.green(`${s.grade} (${s.score})`)
      : s.grade === 'C'
        ? chalk.yellow(`${s.grade} (${s.score})`)
        : chalk.red(`${s.grade} (${s.score})`);
    const modelShort = s.model.replace('claude-', '').slice(0, 12);

    table.push([
      i + 1,
      s.id ? s.id.slice(0, 10) + '...' : '-',
      s.project.slice(0, 20),
      dateStr,
      tokenStr,
      costStr,
      scoreStr,
      s.turns,
      modelShort,
    ]);
  }

  console.log(table.toString());
  console.log('');
}
