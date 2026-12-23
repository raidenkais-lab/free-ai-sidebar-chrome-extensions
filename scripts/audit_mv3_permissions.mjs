#!/usr/bin/env node
/**
 * MV3 Chrome Extension Permission & Footprint Auditor
 * Dependency-free ESM CLI (Node >= 18) for inspecting an unpacked Chrome
 * extension directory or standalone manifest.json file.
 *
 * License: MIT
 * Repository: https://github.com/raidenkais-lab
 * Canonical Benchmark: https://blueblox.global/benchmarks/chrome-ai-sidebars-2026
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const SENSITIVE_PERMISSIONS = Object.freeze([
  'cookies',
  'tabs',
  'webRequest',
  'clipboardRead',
  'userScripts',
  'history',
  'debugger',
  'tabCapture',
  'scripting'
]);

const DEFAULT_EXCLUDED_DIRS = new Set(['node_modules', '.git', '.hg', '.svn']);

// Matches Chrome's broad wildcard host/URL patterns:
// <all_urls>, *://*/*, http://*/*, https://*/*, ftp://*/*, file:///* (and root wildcards like https://*/)
const BROAD_URL_PATTERN_RE = /^(?:<all_urls>|(?:\*|https?|ftp):\/\/\*(?:\/\*|\/)?|file:\/\/\*?\/\*)$/i;
const MATCH_PATTERN_RE = /^(?:<all_urls>|(?:\*|https?|ftp|file|ws|wss):\/\/)/i;
const SAFE_LOCALE_SEGMENT_RE = /^[A-Za-z0-9_-]+$/;
const MSG_PLACEHOLDER_RE = /__MSG_([A-Za-z0-9_@]+)__/g;

function stripBom(text) {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

export function isBroadHostPattern(pattern) {
  if (typeof pattern !== 'string') return false;
  return BROAD_URL_PATTERN_RE.test(pattern.trim());
}

function isMatchPattern(entry) {
  if (typeof entry !== 'string') return false;
  return MATCH_PATTERN_RE.test(entry.trim());
}

function toStringArray(value) {
  if (!Array.isArray(value)) return [];
  return value.filter((item) => typeof item === 'string');
}

function loadLocaleMessages(manifestDir, defaultLocale) {
  const localesRoot = path.resolve(manifestDir, '_locales');
  const candidateLocales = [];

  const pushSafeCandidate = (rawLocale) => {
    if (typeof rawLocale !== 'string') return;
    const trimmed = rawLocale.trim();
    if (!trimmed || !SAFE_LOCALE_SEGMENT_RE.test(trimmed)) return;
    if (!candidateLocales.includes(trimmed)) {
      candidateLocales.push(trimmed);
    }
    const underscored = trimmed.replace(/-/g, '_');
    if (SAFE_LOCALE_SEGMENT_RE.test(underscored) && !candidateLocales.includes(underscored)) {
      candidateLocales.push(underscored);
    }
  };

  pushSafeCandidate(defaultLocale);
  pushSafeCandidate('en');
  pushSafeCandidate('en_US');

  for (const locale of candidateLocales) {
    const messagesPath = path.resolve(localesRoot, locale, 'messages.json');
    const rel = path.relative(localesRoot, messagesPath);
    if (rel.startsWith('..') || path.isAbsolute(rel)) continue;
    if (!fs.existsSync(messagesPath)) continue;
    try {
      if (!fs.statSync(messagesPath).isFile()) continue;
      const rawMessages = stripBom(fs.readFileSync(messagesPath, 'utf8'));
      const parsed = JSON.parse(rawMessages);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) continue;

      const lowerMap = new Map();
      for (const [key, val] of Object.entries(parsed)) {
        if (val && typeof val === 'object' && typeof val.message === 'string') {
          lowerMap.set(key.toLowerCase(), val.message);
        }
      }
      return lowerMap;
    } catch {
      // Fall through to next locale candidate.
    }
  }

  return null;
}

function resolveLocalizedMessage(rawValue, localeMessages) {
  if (typeof rawValue !== 'string') return null;
  if (!localeMessages || !rawValue.includes('__MSG_')) return rawValue;

  return rawValue.replace(MSG_PLACEHOLDER_RE, (fullMatch, messageKey) => {
    const resolved = localeMessages.get(messageKey.toLowerCase());
    return typeof resolved === 'string' ? resolved : fullMatch;
  });
}

function inspectLocalesDirectory(rootDir, defaultLocale) {
  const localesDir = path.join(rootDir, '_locales');
  const normalizedDefault = typeof defaultLocale === 'string' ? defaultLocale : null;

  if (!fs.existsSync(localesDir)) {
    return { count: 0, defaultLocale: normalizedDefault, codes: [] };
  }

  let stat;
  try {
    stat = fs.statSync(localesDir);
  } catch {
    return { count: 0, defaultLocale: normalizedDefault, codes: [] };
  }

  if (!stat.isDirectory()) {
    return { count: 0, defaultLocale: normalizedDefault, codes: [] };
  }

  let entries;
  try {
    entries = fs.readdirSync(localesDir, { withFileTypes: true });
  } catch {
    return { count: 0, defaultLocale: normalizedDefault, codes: [] };
  }

  const codes = entries
    .filter((entry) => {
      if (!entry.isDirectory() || entry.name.startsWith('.')) return false;
      const messagesPath = path.join(localesDir, entry.name, 'messages.json');
      try {
        return fs.statSync(messagesPath).isFile();
      } catch {
        return false;
      }
    })
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b));

  return {
    count: codes.length,
    defaultLocale: normalizedDefault,
    codes
  };
}

function measureDirectorySize(rootDir, { includeDevDirs = false } = {}) {
  let bytes = 0;
  let fileCount = 0;
  const excludedDirectories = [];
  const stack = [rootDir];

  while (stack.length > 0) {
    const current = stack.pop();
    let entries;
    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch {
      continue;
    }

    for (const entry of entries) {
      if (entry.isSymbolicLink()) continue;
      const fullPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        if (!includeDevDirs && DEFAULT_EXCLUDED_DIRS.has(entry.name)) {
          excludedDirectories.push(path.relative(rootDir, fullPath).replace(/\\/g, '/'));
          continue;
        }
        stack.push(fullPath);
      } else if (entry.isFile()) {
        try {
          bytes += fs.statSync(fullPath).size;
          fileCount += 1;
        } catch {
          // Ignore unreadable transient files.
        }
      }
    }
  }

  excludedDirectories.sort((a, b) => a.localeCompare(b));

  return {
    bytes,
    kb: Number((bytes / 1024).toFixed(2)),
    mb: Number((bytes / (1024 * 1024)).toFixed(2)),
    fileCount,
    excludedDirectories
  };
}

export function auditExtension(targetPath, options = {}) {
  if (!targetPath || typeof targetPath !== 'string') {
    throw new Error('A path to an unpacked extension directory or manifest.json file is required.');
  }

  const resolvedTarget = path.resolve(targetPath);
  if (!fs.existsSync(resolvedTarget)) {
    throw new Error(`Target path does not exist: ${resolvedTarget}`);
  }

  const stat = fs.statSync(resolvedTarget);
  let inputMode;
  let manifestPath;
  let extensionDir = null;

  if (stat.isDirectory()) {
    inputMode = 'directory';
    extensionDir = resolvedTarget;
    manifestPath = path.join(resolvedTarget, 'manifest.json');
    if (!fs.existsSync(manifestPath)) {
      throw new Error(`No manifest.json found inside directory: ${resolvedTarget}`);
    }
    if (!fs.statSync(manifestPath).isFile()) {
      throw new Error(`Expected manifest.json to be a regular file inside directory: ${resolvedTarget}`);
    }
  } else if (stat.isFile()) {
    inputMode = 'manifest_file';
    manifestPath = resolvedTarget;
  } else {
    throw new Error(`Target path is neither a regular file nor a directory: ${resolvedTarget}`);
  }

  let manifest;
  try {
    const rawText = stripBom(fs.readFileSync(manifestPath, 'utf8'));
    manifest = JSON.parse(rawText);
  } catch (err) {
    throw new Error(`Failed to parse JSON in ${manifestPath}: ${err.message}`);
  }

  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
    throw new Error(`Invalid manifest.json root value in ${manifestPath}: expected a JSON object.`);
  }

  const manifestDir = path.dirname(manifestPath);
  const localeMessages = loadLocaleMessages(manifestDir, manifest.default_locale);

  const rawName = typeof manifest.name === 'string' ? manifest.name : null;
  const resolvedName = resolveLocalizedMessage(rawName, localeMessages);
  const rawShortName = typeof manifest.short_name === 'string' ? manifest.short_name : null;
  const resolvedShortName = resolveLocalizedMessage(rawShortName, localeMessages);
  const version = typeof manifest.version === 'string' ? manifest.version : null;
  const manifestVersion =
    typeof manifest.manifest_version === 'number' ? manifest.manifest_version : null;

  const rawPermissions = toStringArray(manifest.permissions);
  const rawOptionalPermissions = toStringArray(manifest.optional_permissions);
  const explicitHostPermissions = toStringArray(manifest.host_permissions);
  const explicitOptionalHostPermissions = toStringArray(manifest.optional_host_permissions);

  // In Manifest V2, host match patterns are declared inside permissions/optional_permissions.
  let permissions;
  let optionalPermissions;
  let hostPermissions;
  let optionalHostPermissions;

  if (manifestVersion === 2) {
    permissions = rawPermissions.filter((entry) => !isMatchPattern(entry));
    optionalPermissions = rawOptionalPermissions.filter((entry) => !isMatchPattern(entry));
    hostPermissions = [
      ...explicitHostPermissions,
      ...rawPermissions.filter((entry) => isMatchPattern(entry))
    ];
    optionalHostPermissions = [
      ...explicitOptionalHostPermissions,
      ...rawOptionalPermissions.filter((entry) => isMatchPattern(entry))
    ];
  } else {
    permissions = rawPermissions;
    optionalPermissions = rawOptionalPermissions;
    hostPermissions = explicitHostPermissions;
    optionalHostPermissions = explicitOptionalHostPermissions;
  }

  const permissionSet = new Set(permissions);
  const optionalPermissionSet = new Set(optionalPermissions);

  const sensitiveRequired = [];
  const sensitiveOptional = [];
  const sensitiveFlags = {};

  for (const perm of SENSITIVE_PERMISSIONS) {
    const inRequired = permissionSet.has(perm);
    const inOptional = optionalPermissionSet.has(perm);
    sensitiveFlags[perm] = inRequired || inOptional;
    if (inRequired) sensitiveRequired.push(perm);
    if (inOptional) sensitiveOptional.push(perm);
  }

  const broadHostPermissions = hostPermissions.filter(isBroadHostPattern);
  const broadOptionalHostPermissions = optionalHostPermissions.filter(isBroadHostPattern);

  const rawContentScripts = Array.isArray(manifest.content_scripts) ? manifest.content_scripts : [];
  const contentScriptEntries = rawContentScripts
    .filter((entry) => entry && typeof entry === 'object' && !Array.isArray(entry))
    .map((entry, index) => {
      const matches = toStringArray(entry.matches);
      const excludeMatches = toStringArray(entry.exclude_matches);
      const js = toStringArray(entry.js);
      const css = toStringArray(entry.css);
      const broadPatterns = matches.filter(isBroadHostPattern);
      const world = typeof entry.world === 'string' && entry.world.trim()
        ? entry.world.trim()
        : 'ISOLATED';
      return {
        index,
        matches,
        excludeMatches,
        js,
        css,
        runAt: typeof entry.run_at === 'string' ? entry.run_at : 'document_idle',
        world,
        allFrames: Boolean(entry.all_frames),
        hasBroadInjection: broadPatterns.length > 0,
        broadPatterns
      };
    });

  const broadContentScriptCount = contentScriptEntries.filter(
    (entry) => entry.hasBroadInjection
  ).length;

  const hasSidePanelKey = Boolean(
    manifest.side_panel &&
      typeof manifest.side_panel === 'object' &&
      !Array.isArray(manifest.side_panel)
  );
  const hasSidePanelPermission =
    permissionSet.has('sidePanel') || optionalPermissionSet.has('sidePanel');
  const rawDefaultPath =
    hasSidePanelKey && typeof manifest.side_panel.default_path === 'string'
      ? manifest.side_panel.default_path.trim()
      : '';
  const sidePanelDefaultPath = rawDefaultPath.length > 0 ? rawDefaultPath : null;
  const sidePanelMissingPermissionWarning = hasSidePanelKey && !hasSidePanelPermission;

  const locales =
    inputMode === 'directory'
      ? inspectLocalesDirectory(extensionDir, manifest.default_locale)
      : null;

  const unpackedSize =
    inputMode === 'directory'
      ? measureDirectorySize(extensionDir, { includeDevDirs: Boolean(options.includeDevDirs) })
      : null;

  return {
    tool: 'blueblox-mv3-permission-auditor',
    schemaVersion: '1.0.0',
    auditedAt: new Date().toISOString(),
    inputMode,
    targetPath: resolvedTarget,
    manifestPath,
    manifest: {
      manifestVersion,
      name: resolvedName,
      rawName,
      shortName: resolvedShortName,
      rawShortName,
      version,
      defaultLocale: typeof manifest.default_locale === 'string' ? manifest.default_locale : null
    },
    permissions: {
      count: permissions.length,
      list: permissions
    },
    optionalPermissions: {
      count: optionalPermissions.length,
      list: optionalPermissions
    },
    sensitivePermissions: {
      checklist: [...SENSITIVE_PERMISSIONS],
      flags: sensitiveFlags,
      required: sensitiveRequired,
      optional: sensitiveOptional,
      totalFlagged: Object.values(sensitiveFlags).filter(Boolean).length
    },
    hostPermissions: {
      count: hostPermissions.length,
      list: hostPermissions,
      broadPatterns: broadHostPermissions,
      hasBroadHostPermissions: broadHostPermissions.length > 0,
      optionalCount: optionalHostPermissions.length,
      optionalList: optionalHostPermissions,
      broadOptionalPatterns: broadOptionalHostPermissions,
      hasBroadOptionalHostPermissions: broadOptionalHostPermissions.length > 0
    },
    contentScripts: {
      totalEntries: contentScriptEntries.length,
      broadInjectionEntriesCount: broadContentScriptCount,
      hasStaticAllUrlsInjection: broadContentScriptCount > 0,
      entries: contentScriptEntries
    },
    nativeSidePanel: {
      supported: hasSidePanelPermission,
      hasSidePanelKey,
      hasSidePanelPermission,
      defaultPath: sidePanelDefaultPath,
      missingPermissionWarning: sidePanelMissingPermissionWarning
    },
    localesCount: locales ? locales.count : null,
    locales,
    unpackedSize
  };
}

function escapeMdTableText(value) {
  return String(value ?? '')
    .replace(/\|/g, '\\|')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\r?\n/g, ' ');
}

function formatInlineCode(value) {
  const safe = String(value ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
  const backtickRuns = safe.match(/`+/g);
  const maxRun = backtickRuns ? Math.max(...backtickRuns.map((run) => run.length)) : 0;
  const fence = '`'.repeat(maxRun + 1);
  const needsSpacePadding = safe.startsWith('`') || safe.endsWith('`') || (safe.startsWith(' ') && safe.endsWith(' ') && safe.trim().length > 0);
  return needsSpacePadding ? `${fence} ${safe} ${fence}` : `${fence}${safe}${fence}`;
}

function formatCodeList(items, { maxItems = Infinity, prioritize = null } = {}) {
  if (!items || items.length === 0) return 'None';
  let ordered = items;
  if (items.length > maxItems && typeof prioritize === 'function') {
    const priorityItems = items.filter((item) => prioritize(item));
    const otherItems = items.filter((item) => !prioritize(item));
    ordered = [...priorityItems, ...otherItems];
  }
  const visible = ordered.slice(0, maxItems);
  const remaining = ordered.length - visible.length;
  const rendered = visible.map((item) => formatInlineCode(item)).join(', ');
  return remaining > 0 ? `${rendered} (+${remaining} more; see --json)` : rendered;
}

function formatDecimal(num) {
  return Number(num).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

export function formatMarkdownScorecard(report) {
  const lines = [];
  const displayName =
    report.manifest.name && report.manifest.rawName && report.manifest.name !== report.manifest.rawName
      ? `${escapeMdTableText(report.manifest.name)} (${formatInlineCode(report.manifest.rawName)})`
      : escapeMdTableText(report.manifest.name || '(unnamed)');

  lines.push('# MV3 Extension Permission & Footprint Scorecard');
  lines.push('');
  lines.push('## Summary');
  lines.push('');
  lines.push('| Field | Value |');
  lines.push('| --- | --- |');
  lines.push(`| Extension Name | ${displayName} |`);
  if (report.manifest.shortName) {
    const displayShortName =
      report.manifest.rawShortName && report.manifest.shortName !== report.manifest.rawShortName
        ? `${escapeMdTableText(report.manifest.shortName)} (${formatInlineCode(report.manifest.rawShortName)})`
        : escapeMdTableText(report.manifest.shortName);
    lines.push(`| Short Name | ${displayShortName} |`);
  }
  lines.push(`| Version | ${escapeMdTableText(report.manifest.version ?? 'Not specified')} |`);
  lines.push(`| Manifest Version | ${escapeMdTableText(report.manifest.manifestVersion ?? 'Not specified')} |`);
  lines.push(`| Input Mode | ${formatInlineCode(report.inputMode)} |`);

  let sidePanelSummary;
  if (report.nativeSidePanel.supported) {
    sidePanelSummary = `Yes (\`side_panel\` key: ${report.nativeSidePanel.hasSidePanelKey ? 'Yes' : 'No'}, \`sidePanel\` permission: Yes${report.nativeSidePanel.defaultPath ? `, default_path: ${formatInlineCode(report.nativeSidePanel.defaultPath)}` : ''})`;
  } else if (report.nativeSidePanel.missingPermissionWarning) {
    sidePanelSummary = `No (declares \`side_panel\` key without required \`sidePanel\` permission${report.nativeSidePanel.defaultPath ? `; default_path: ${formatInlineCode(report.nativeSidePanel.defaultPath)}` : ''})`;
  } else {
    sidePanelSummary = 'No';
  }
  lines.push(`| Native \`side_panel\` Support | ${sidePanelSummary} |`);

  lines.push(`| Required Permissions (${report.permissions.count}) | ${formatCodeList(report.permissions.list)} |`);
  lines.push(
    `| Optional Permissions (${report.optionalPermissions.count}) | ${formatCodeList(report.optionalPermissions.list)} |`
  );
  lines.push(
    `| Sensitive Permissions Flagged | ${report.sensitivePermissions.totalFlagged} of ${report.sensitivePermissions.checklist.length} (Required: ${formatCodeList(report.sensitivePermissions.required)}; Optional: ${formatCodeList(report.sensitivePermissions.optional)}) |`
  );
  lines.push(
    `| Host Permissions (${report.hostPermissions.count}) | ${formatCodeList(report.hostPermissions.list, { maxItems: 8, prioritize: isBroadHostPattern })}${report.hostPermissions.hasBroadHostPermissions ? ' [Broad host scope flagged]' : ''} |`
  );
  if (report.hostPermissions.optionalCount > 0) {
    lines.push(
      `| Optional Host Permissions (${report.hostPermissions.optionalCount}) | ${formatCodeList(report.hostPermissions.optionalList, { maxItems: 8, prioritize: isBroadHostPattern })}${report.hostPermissions.hasBroadOptionalHostPermissions ? ' [Broad optional host scope flagged]' : ''} |`
    );
  }
  lines.push(
    `| Static Content Scripts | ${report.contentScripts.totalEntries} total (${report.contentScripts.broadInjectionEntriesCount} broad \`<all_urls>\` / \`*://*/*\` static injection) |`
  );

  if (report.locales !== null) {
    lines.push(
      `| \`_locales\` Directories | ${report.locales.count}${report.locales.defaultLocale ? ` (default: ${formatInlineCode(report.locales.defaultLocale)})` : ''} |`
    );
  } else {
    lines.push('| `_locales` Directories | N/A (single manifest file input) |');
  }

  if (report.unpackedSize !== null) {
    const excludedNote =
      report.unpackedSize.excludedDirectories.length > 0
        ? `; excluded ${report.unpackedSize.excludedDirectories.length} dev/VCS dirs`
        : '';
    lines.push(
      `| Unpacked Directory Size | ${formatDecimal(report.unpackedSize.kb)} KB (${formatDecimal(report.unpackedSize.mb)} MB across ${report.unpackedSize.fileCount.toLocaleString('en-US')} files${excludedNote}) |`
    );
  } else {
    lines.push('| Unpacked Directory Size | N/A (single manifest file input) |');
  }

  lines.push('');
  lines.push('## Sensitive Permission Matrix');
  lines.push('');
  lines.push('| Permission | Status |');
  lines.push('| --- | --- |');
  for (const perm of report.sensitivePermissions.checklist) {
    const inReq = report.sensitivePermissions.required.includes(perm);
    const inOpt = report.sensitivePermissions.optional.includes(perm);
    const status = inReq && inOpt
      ? 'Flagged (required + optional)'
      : inReq
        ? 'Flagged (required)'
        : inOpt
          ? 'Flagged (optional)'
          : 'Not declared';
    lines.push(`| ${formatInlineCode(perm)} | ${status} |`);
  }

  lines.push('');
  lines.push('## Static Content Script Entries');
  lines.push('');
  if (report.contentScripts.entries.length === 0) {
    lines.push('No static `content_scripts` entries declared in `manifest.json`.');
  } else {
    lines.push('| # | Matches | Scripts (JS / CSS) | Run At / World | Broad Injection Flag |');
    lines.push('| --- | --- | --- | --- | --- |');
    for (const entry of report.contentScripts.entries) {
      const files = [...entry.js, ...entry.css];
      const broadLabel = entry.hasBroadInjection
        ? `FLAGGED (${formatCodeList(entry.broadPatterns)})`
        : 'Scoped (0 broad patterns)';
      const execContext = `${formatInlineCode(entry.runAt)} (${formatInlineCode(entry.world)})`;
      lines.push(
        `| ${entry.index + 1} | ${formatCodeList(entry.matches, { maxItems: 5, prioritize: isBroadHostPattern })} | ${formatCodeList(files, { maxItems: 5 })} | ${execContext} | ${broadLabel} |`
      );
    }
  }

  if (report.unpackedSize && report.unpackedSize.excludedDirectories.length > 0) {
    lines.push('');
    lines.push(
      `Note: Excluded VCS/package directories from unpacked size calculation: ${formatCodeList(report.unpackedSize.excludedDirectories)}. Pass \`--include-dev-dirs\` to include them, or point this CLI at the built extension output directory for exact packaged footprint.`
    );
  }

  return `${lines.join('\n')}\n`;
}

function printUsage(stream = process.stdout) {
  const usage = [
    'Usage:',
    '  node scripts/audit_mv3_permissions.mjs <path-to-extension-dir-or-manifest.json> [--json] [--include-dev-dirs]',
    '',
    'Options:',
    '  --json              Emit structured JSON instead of a Markdown scorecard',
    '  --include-dev-dirs  Include node_modules and VCS folders (.git, .hg, .svn) in directory size calculation',
    '  --                  End option parsing (allows target paths starting with "-")',
    '  -h, --help          Show this help text'
  ].join('\n');
  stream.write(`${usage}\n`);
}

function parseCliArgs(argv) {
  const options = {
    json: false,
    includeDevDirs: false,
    help: false,
    targetPath: null
  };

  let endOfOptions = false;
  for (const arg of argv) {
    if (!endOfOptions && arg === '--') {
      endOfOptions = true;
      continue;
    }
    if (!endOfOptions && arg === '--json') {
      options.json = true;
    } else if (!endOfOptions && arg === '--include-dev-dirs') {
      options.includeDevDirs = true;
    } else if (!endOfOptions && (arg === '-h' || arg === '--help')) {
      options.help = true;
    } else if (!endOfOptions && arg.startsWith('-')) {
      throw new Error(`Unknown option: ${arg}`);
    } else if (!options.targetPath) {
      options.targetPath = arg;
    } else {
      throw new Error(`Unexpected extra positional argument: ${arg}`);
    }
  }

  return options;
}

function runCli() {
  let cli;
  try {
    cli = parseCliArgs(process.argv.slice(2));
  } catch (err) {
    process.stderr.write(`Error: ${err.message}\n`);
    printUsage(process.stderr);
    process.exitCode = 1;
    return;
  }

  if (cli.help) {
    printUsage(process.stdout);
    return;
  }

  if (!cli.targetPath) {
    process.stderr.write('Error: Missing required path to an extension directory or manifest.json file.\n');
    printUsage(process.stderr);
    process.exitCode = 1;
    return;
  }

  try {
    const report = auditExtension(cli.targetPath, { includeDevDirs: cli.includeDevDirs });
    if (cli.json) {
      process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
    } else {
      process.stdout.write(formatMarkdownScorecard(report));
    }
  } catch (err) {
    process.stderr.write(`Error: ${err.message}\n`);
    process.exitCode = 1;
  }
}

function isInvokedDirectly() {
  if (!process.argv[1]) return false;
  let scriptPath;
  let argPath;
  try {
    scriptPath = fs.realpathSync(fileURLToPath(import.meta.url));
  } catch {
    scriptPath = path.resolve(fileURLToPath(import.meta.url));
  }
  try {
    argPath = fs.realpathSync(process.argv[1]);
  } catch {
    argPath = path.resolve(process.argv[1]);
  }
  if (process.platform === 'win32') {
    return scriptPath.toLowerCase() === argPath.toLowerCase();
  }
  return scriptPath === argPath;
}

if (isInvokedDirectly()) {
  runCli();
}
