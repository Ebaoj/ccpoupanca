import ora from 'ora';
import { loadConfig, getClaudeDir } from '../config.js';
import { loadProjects } from '../parser/project-loader.js';
import { analyzeSession } from '../analyzers/session-analyzer.js';
import { analyzeProject } from '../analyzers/project-analyzer.js';
import { detectPatterns } from '../analyzers/pattern-detector.js';
import { generateTips } from '../advisor/tips.js';
import { calcCost } from '../pricing.js';
import { renderTerminal } from '../reporters/terminal.js';
import { renderMarkdown } from '../reporters/markdown.js';
import { renderJson } from '../reporters/json-reporter.js';
import { join } from 'node:path';

/**
 * Default command: orchestrates parser -> analyzers -> reporter.
 * @param {object} options
 * @param {number} [options.days]
 * @param {string} [options.since]
 * @param {string} [options.until]
 * @param {string} [options.format]
 * @param {string} [options.project]
 */
export async function reportCommand(options = {}) {
  const config = loadConfig();
  const claudeDir = getClaudeDir();
  const projectsDir = join(claudeDir, 'projects');

  const days = options.days ? parseInt(options.days, 10) : config.days;
  const format = options.format || config.format || 'terminal';

  const spinner = ora('Loading sessions...').start();

  let result;
  try {
    result = await loadProjects(projectsDir, {
      days,
      since: options.since,
      until: options.until,
    });
  } catch (err) {
    spinner.fail(`Failed to load projects: ${err.message}`);
    return;
  }

  const { projects } = result;

  if (projects.size === 0) {
    spinner.fail('No sessions found in the specified period.');
    return;
  }

  // Filter by project slug if specified
  if (options.project) {
    const slug = options.project;
    if (!projects.has(slug)) {
      const available = [...projects.keys()].join(', ');
      spinner.fail(`Project "${slug}" not found. Available: ${available}`);
      return;
    }
    const kept = projects.get(slug);
    projects.clear();
    projects.set(slug, kept);
  }

  spinner.text = 'Analyzing sessions...';

  // Collect all sessions, patterns, and per-project analysis
  const allSessions = [];
  const allPatterns = [];
  const projectSummaries = new Map();
  let globalTokens = { input: 0, output: 0, cacheCreation: 0, cacheRead: 0 };
  let globalCost = 0;
  let scoreSum = 0;
  let scoredCount = 0;

  for (const [slug, projectData] of projects) {
    const { sessions } = projectData;

    // Analyze each session
    for (const session of sessions) {
      const sessionAnalysis = analyzeSession(session);
      session.score = sessionAnalysis.score;
      session.grade = sessionAnalysis.grade;
      session.factors = sessionAnalysis.factors;

      const patterns = detectPatterns(session);
      session.patterns = patterns;
      allPatterns.push(...patterns);

      scoreSum += sessionAnalysis.score;
      scoredCount++;
    }

    allSessions.push(...sessions);

    // Aggregate project-level analysis
    const projectAnalysis = analyzeProject(sessions);
    projectSummaries.set(slug, {
      sessions: sessions.length,
      totalTokens: projectData.totals.tokens.total,
      totalCost: projectAnalysis.totalCost,
      avgScore: projectAnalysis.avgScore,
    });

    globalTokens.input += projectData.totals.tokens.input;
    globalTokens.output += projectData.totals.tokens.output;
    globalTokens.cacheCreation += projectData.totals.tokens.cacheCreation;
    globalTokens.cacheRead += projectData.totals.tokens.cacheRead;
    globalCost += projectAnalysis.totalCost;
  }

  spinner.text = 'Generating tips...';

  const tips = generateTips(allPatterns, allSessions);
  const avgScore = scoredCount > 0 ? Math.round(scoreSum / scoredCount) : 0;
  const totalTokens = globalTokens.input + globalTokens.output + globalTokens.cacheCreation + globalTokens.cacheRead;

  // Build period string
  const now = new Date();
  const sinceDate = options.since
    ? new Date(options.since)
    : new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
  const untilDate = options.until ? new Date(options.until) : now;
  const period = `${sinceDate.toISOString().slice(0, 10)} to ${untilDate.toISOString().slice(0, 10)}`;

  // Build top sessions across all projects
  const topSessions = allSessions
    .map(s => {
      const model = s.primaryModel || 'claude-sonnet-4-6';
      const cost = calcCost(s.tokens || {}, model);
      return {
        id: s.sessionId,
        project: s.slug,
        totalTokens: s.tokens?.total || 0,
        cost: cost.totalCost,
        duration: s.durationMs ? s.durationMs / 60000 : 0,
        score: s.score,
      };
    })
    .sort((a, b) => b.cost - a.cost)
    .slice(0, 10);

  // Deduplicate patterns for display
  const patternMap = new Map();
  for (const p of allPatterns) {
    if (!patternMap.has(p.id)) {
      patternMap.set(p.id, { ...p, occurrences: 1 });
    } else {
      patternMap.get(p.id).occurrences++;
    }
  }
  const uniquePatterns = [...patternMap.values()];

  // Grade from avgScore
  let grade = 'F';
  if (avgScore >= 90) grade = 'A';
  else if (avgScore >= 75) grade = 'B';
  else if (avgScore >= 60) grade = 'C';
  else if (avgScore >= 40) grade = 'D';

  const reportData = {
    summary: {
      period,
      totalSessions: allSessions.length,
      totalTokens,
      totalCost: globalCost,
      avgScore,
    },
    projects: projectSummaries,
    topSessions,
    patterns: uniquePatterns,
    tips,
    score: { score: avgScore, grade },
  };

  spinner.stop();

  // Render with chosen format
  if (format === 'json') {
    console.log(renderJson(reportData));
  } else if (format === 'markdown' || format === 'md') {
    console.log(renderMarkdown(reportData));
  } else {
    renderTerminal(reportData);
  }
}
