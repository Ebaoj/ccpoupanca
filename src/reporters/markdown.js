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
 * Render report data as a markdown string.
 * @param {object} reportData
 * @returns {string}
 */
export function renderMarkdown(reportData) {
  const { summary, projects, topSessions, patterns, tips, score } = reportData;
  const lines = [];

  // Section A: Executive Summary
  lines.push('# CC Poupanca Report');
  lines.push('');
  lines.push('## Executive Summary');
  lines.push('');
  lines.push(`- **Period:** ${summary.period || '-'}`);
  lines.push(`- **Sessions:** ${summary.totalSessions}`);
  lines.push(`- **Tokens:** ${formatTokens(summary.totalTokens)}`);
  lines.push(`- **Cost:** ${formatCost(summary.totalCost)}`);
  lines.push(`- **Avg Score:** ${summary.avgScore ?? '-'}`);
  lines.push('');

  // Section B: Consumption by Project
  if (projects && projects.size > 0) {
    lines.push('## Consumption by Project');
    lines.push('');
    lines.push('| Project | Sessions | Tokens | Cost | Score |');
    lines.push('|---------|----------|--------|------|-------|');

    for (const [slug, data] of projects) {
      lines.push(`| ${slug} | ${data.sessions} | ${formatTokens(data.totalTokens)} | ${formatCost(data.totalCost)} | ${data.avgScore ?? '-'} |`);
    }
    lines.push('');
  }

  // Section C: Top 10 Most Expensive Sessions
  if (topSessions && topSessions.length > 0) {
    lines.push('## Top 10 Most Expensive Sessions');
    lines.push('');
    lines.push('| Session | Project | Tokens | Cost | Duration | Score |');
    lines.push('|---------|---------|--------|------|----------|-------|');

    const top10 = topSessions.slice(0, 10);
    for (const s of top10) {
      const sessionId = s.id ? s.id.slice(0, 8) + '...' : '-';
      lines.push(`| ${sessionId} | ${s.project || '-'} | ${formatTokens(s.totalTokens || 0)} | ${formatCost(s.cost || 0)} | ${formatDuration(s.duration)} | ${s.score ?? '-'} |`);
    }
    lines.push('');
  }

  // Section D: Detected Patterns
  if (patterns && patterns.length > 0) {
    lines.push('## Detected Patterns');
    lines.push('');

    const bySeverity = { high: [], medium: [], low: [] };
    for (const p of patterns) {
      const sev = p.severity || 'low';
      if (!bySeverity[sev]) bySeverity[sev] = [];
      bySeverity[sev].push(p);
    }

    for (const severity of ['high', 'medium', 'low']) {
      const items = bySeverity[severity];
      if (items.length === 0) continue;

      lines.push(`### ${severity.charAt(0).toUpperCase() + severity.slice(1)} Severity`);
      lines.push('');

      for (const p of items) {
        lines.push(`- **${p.name || p.type || 'Pattern'}**: ${p.description || ''}`);
        if (p.example) {
          lines.push(`  - Example: ${p.example}`);
        }
        if (p.occurrences) {
          lines.push(`  - Occurrences: ${p.occurrences}`);
        }
      }
      lines.push('');
    }
  }

  // Section E: Top 5 Tips
  if (tips && tips.length > 0) {
    lines.push('## Savings Tips');
    lines.push('');

    const top5 = tips.slice(0, 5);
    for (let i = 0; i < top5.length; i++) {
      const tip = top5[i];
      const savings = tip.estimatedSavings ? ` (${tip.estimatedSavings})` : '';
      lines.push(`${i + 1}. **${tip.tip || tip.message || tip.text || tip.title}**${savings}`);
      if (tip.howTo) {
        lines.push(`   - ${tip.howTo}`);
      }
    }
    lines.push('');
  }

  // Section F: Global Efficiency Score
  if (score) {
    lines.push('## Efficiency Score');
    lines.push('');
    lines.push(`**${score.grade}** (${score.score}/100)`);
    lines.push('');
  }

  return lines.join('\n');
}
