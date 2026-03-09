import chalk from 'chalk';
import Table from 'cli-table3';

/**
 * Format token count with K/M suffix.
 * @param {number} tokens
 * @returns {string}
 */
function formatTokens(tokens) {
  if (tokens >= 1_000_000) {
    return `${(tokens / 1_000_000).toFixed(1)}M`;
  }
  if (tokens >= 1_000) {
    return `${(tokens / 1_000).toFixed(1)}K`;
  }
  return String(tokens);
}

/**
 * Format cost as $X.XX.
 * @param {number} cost
 * @returns {string}
 */
function formatCost(cost) {
  return `$${cost.toFixed(2)}`;
}

/**
 * Format duration in minutes to Xh Ym.
 * @param {number} minutes
 * @returns {string}
 */
function formatDuration(minutes) {
  if (minutes == null || minutes <= 0) return '0m';
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  if (h === 0) return `${m}m`;
  return `${h}h ${m}m`;
}

/**
 * Color a score/grade string based on grade letter.
 * @param {string} grade
 * @param {number} score
 * @returns {string}
 */
function colorGrade(grade, score) {
  const display = `${grade} (${score}/100)`;
  if (grade === 'A' || grade === 'B') return chalk.green.bold(display);
  if (grade === 'C') return chalk.yellow.bold(display);
  return chalk.red.bold(display);
}

/**
 * Color for severity badge.
 * @param {string} severity
 * @returns {string}
 */
function severityBadge(severity) {
  const label = severity.toUpperCase();
  if (severity === 'high') return chalk.bgRed.white.bold(` ${label} `);
  if (severity === 'medium') return chalk.bgYellow.black.bold(` ${label} `);
  return chalk.bgBlue.white(` ${label} `);
}

/**
 * Render a full report to the terminal.
 * @param {object} reportData
 */
export function renderTerminal(reportData) {
  const { summary, projects, topSessions, patterns, tips, score } = reportData;

  // Section A: Executive Summary
  console.log('');
  console.log(chalk.bold.cyan('╔══════════════════════════════════════════════════╗'));
  console.log(chalk.bold.cyan('║') + chalk.bold('         CC Poupanca - Executive Summary         ') + chalk.bold.cyan('║'));
  console.log(chalk.bold.cyan('╠══════════════════════════════════════════════════╣'));
  console.log(chalk.bold.cyan('║') + `  Period:     ${(summary.period || '').padEnd(34)}` + chalk.bold.cyan('║'));
  console.log(chalk.bold.cyan('║') + `  Sessions:   ${String(summary.totalSessions).padEnd(34)}` + chalk.bold.cyan('║'));
  console.log(chalk.bold.cyan('║') + `  Tokens:     ${formatTokens(summary.totalTokens).padEnd(34)}` + chalk.bold.cyan('║'));
  console.log(chalk.bold.cyan('║') + `  Cost:       ${formatCost(summary.totalCost).padEnd(34)}` + chalk.bold.cyan('║'));
  console.log(chalk.bold.cyan('║') + `  Avg Score:  ${String(summary.avgScore ?? '-').padEnd(34)}` + chalk.bold.cyan('║'));
  console.log(chalk.bold.cyan('╚══════════════════════════════════════════════════╝'));
  console.log('');

  // Section B: Consumption by Project
  if (projects && projects.size > 0) {
    console.log(chalk.bold.underline('Consumption by Project'));
    console.log('');

    const projectTable = new Table({
      head: ['Project', 'Sessions', 'Tokens', 'Cost', 'Score'].map(h => chalk.cyan(h)),
      style: { head: [], border: [] },
    });

    for (const [slug, data] of projects) {
      projectTable.push([
        slug,
        data.sessions,
        formatTokens(data.totalTokens),
        formatCost(data.totalCost),
        data.avgScore ?? '-',
      ]);
    }

    console.log(projectTable.toString());
    console.log('');
  }

  // Section C: Top 10 Most Expensive Sessions
  if (topSessions && topSessions.length > 0) {
    console.log(chalk.bold.underline('Top 10 Most Expensive Sessions'));
    console.log('');

    const sessionTable = new Table({
      head: ['Session', 'Project', 'Tokens', 'Cost', 'Duration', 'Score'].map(h => chalk.cyan(h)),
      style: { head: [], border: [] },
    });

    const top10 = topSessions.slice(0, 10);
    for (const s of top10) {
      sessionTable.push([
        s.id ? s.id.slice(0, 8) + '...' : '-',
        s.project || '-',
        formatTokens(s.totalTokens || 0),
        formatCost(s.cost || 0),
        formatDuration(s.duration),
        s.score ?? '-',
      ]);
    }

    console.log(sessionTable.toString());
    console.log('');
  }

  // Section D: Detected Patterns
  if (patterns && patterns.length > 0) {
    console.log(chalk.bold.underline('Detected Patterns'));
    console.log('');

    const bySeverity = { high: [], medium: [], low: [] };
    for (const p of patterns) {
      const sev = p.severity || 'low';
      if (!bySeverity[sev]) bySeverity[sev] = [];
      bySeverity[sev].push(p);
    }

    for (const severity of ['high', 'medium', 'low']) {
      const items = bySeverity[severity];
      if (items.length === 0) continue;

      for (const p of items) {
        console.log(`  ${severityBadge(severity)} ${chalk.bold(p.name || p.type || 'Pattern')}`);
        if (p.description) {
          console.log(`    ${p.description}`);
        }
        if (p.example) {
          console.log(`    ${chalk.dim('Example:')} ${p.example}`);
        }
        if (p.occurrences) {
          console.log(`    ${chalk.dim('Occurrences:')} ${p.occurrences}`);
        }
        console.log('');
      }
    }
  }

  // Section E: Top 5 Tips
  if (tips && tips.length > 0) {
    console.log(chalk.bold.underline('Savings Tips'));
    console.log('');

    const top5 = tips.slice(0, 5);
    for (let i = 0; i < top5.length; i++) {
      const tip = top5[i];
      const savings = tip.estimatedSavings
        ? chalk.green(` (${tip.estimatedSavings})`)
        : '';
      console.log(`  ${chalk.bold(`${i + 1}.`)} ${tip.tip || tip.message || tip.text || tip.title}${savings}`);
      if (tip.howTo) {
        console.log(`     ${chalk.dim(tip.howTo)}`);
      }
    }
    console.log('');
  }

  // Section F: Global Efficiency Score
  if (score) {
    console.log(chalk.bold.underline('Efficiency Score'));
    console.log('');
    console.log(`  ${colorGrade(score.grade, score.score)}`);
    console.log('');
  }
}
