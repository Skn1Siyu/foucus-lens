import {execFileSync} from 'node:child_process';
import {readFileSync, readdirSync, lstatSync, existsSync} from 'node:fs';
import {resolve, join} from 'node:path';

const root = resolve(import.meta.dirname, '..');
const ignored = new Set(['.git','node_modules','.tools','bin','obj','dist','release','reports','docs']);
function list(dir, source = false, prefix = '') {
  return readdirSync(dir, {withFileTypes:true}).flatMap(entry => {
    if (source && (ignored.has(entry.name) || entry.name === '.DS_Store')) return [];
    const file = prefix + entry.name;
    return entry.isDirectory() ? list(join(dir, entry.name), source, file + '/') : [file];
  });
}

// Scan the actual index too. An ignored path can still be force-added, and
// staged contents can differ from the working copy. Source archives lack Git.
const inGit = existsSync(join(root, '.git'));
const git = args => execFileSync('git', args, {cwd:root, maxBuffer:100 * 1024 ** 2});
const source = inGit
  ? git(['ls-files','-z','--cached','--others','--exclude-standard']).toString().split('\0').filter(Boolean)
  : list(root, true);
const dist = join(root, 'dist');
const site = existsSync(dist) ? list(dist) : [];
const problems = [];
if (!site.length) problems.push('Missing dist build');
const forbidden = /(?:^|\/)(?:\.env(?:\..*)?|\.envrc|\.npmrc|\.netrc|AGENTS\.md|\.agents|\.codex|\.claude|\.DS_Store|reports|research|data|test-results|playwright-report)(?:\/|$)|\.(?:dem|dlreview|db|sqlite3?)(?:[.-].*)?$|\.(?:meta\.bz2|part|pdb|pem|key|pfx|p12|log|har|dmp|ndjson|keystore|zip|exe|map)$/i;
const rules = [
  ['local home path', /(?:\/(?:Users|home)\/[\w.@-]+\/|[A-Za-z]:\\+Users\\+[^\\\s]+\\+)/i],
  ['Steam user ID', /7656119\d{10}/],
  ['replay download URL', /\/1422450\/\d+_\d+\.dem/i],
  ['personal contact', /QQ\s*群\s*[：:]?\s*(?:\*\*|`)?\d{5,}/i],
  ['private key', /-----BEGIN (?:[A-Z]+ )?PRIVATE KEY-----/],
  ['GitHub token', /(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})/],
  ['AWS access key', /(?:AKIA|ASIA)[A-Z0-9]{16}/],
];
function check(scope, file, bytes) {
  if (forbidden.test(file)) problems.push(`${scope}: forbidden file ${file}`);
  if (bytes.length > 95 * 1024 ** 2) problems.push(`${scope}: file too large ${file}`);
  const texts = [bytes.toString('utf8')];
  // The maintainer publishes this one game group on the home page and in the README.
  const invitation = scope === 'site' ? /^assets\/index-[\w-]+\.js$/.test(file)
    : file === 'README.md' || file === 'apps/web/src/App.tsx';
  if (invitation) texts[0] = texts[0].replace(/Deadlock 游戏 QQ\s群 1062198581(?!\d)/g, '');
  if (/\.wasm$/i.test(file)) {
    // .NET stores string literals as UTF-16 and their offsets need not be even.
    texts.push(bytes.toString('utf16le'), bytes.toString('utf16le', 1));
  }
  for (const [name, rule] of rules) if (texts.some(text => rule.test(text))) problems.push(`${scope}: ${name} in ${file}`);
}
for (const [scope, files, dir] of [['source',source,root], ['site',site,dist]]) {
  for (const file of files) {
    const path = join(dir, file);
    if (!existsSync(path) || !lstatSync(path).isFile()) problems.push(`${scope}: missing or non-regular file ${file}`);
    else check(scope, file, readFileSync(path));
  }
}
if (inGit) {
  const changed = git(['diff','--name-only','--cached','--diff-filter=ACMRT','-z']).toString().split('\0');
  for (const file of changed.filter(Boolean)) check('index', file, git(['show', ':' + file]));
}
for (const name of ['index.html','Focus-Lens-MIT.txt','demofile-net.txt','demofile-net-ACKNOWLEDGEMENTS.txt',
  'npm-runtime-licenses.txt','manifest.json','upstream/dotnet-MIT.txt','upstream/dotnet-THIRD-PARTY-NOTICES.txt',
  'upstream/Snappier-BSD-3-Clause.txt','upstream/Google.Protobuf-BSD-3-Clause.txt','upstream/protobuf-net-Apache-2.0.txt']) {
  if (!existsSync(join(dist, 'licenses', name))) problems.push('Missing distributed notice ' + name);
}
if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log(`Public audit passed: ${source.length} source files, ${site.length} site files. Review staged changes before publishing.`);
