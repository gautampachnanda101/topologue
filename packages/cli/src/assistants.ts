/** `topo agent install`: put the steering and the skills where each AI assistant reads them, and check that they are still there. */
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, rmdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { KIT } from './kit.js';

/** The skills, by name, with the description each carries at the top of its file. */
export const SKILLS = ['scan-repository', 'draw-architecture', 'check-architecture', 'write-architecture-docs'] as const;

/** Every assistant that can be set up, with the places that show a repository already uses it. */
export const ASSISTANTS: Record<string, { label: string; seen: string[]; how: string }> = {
  agents: { label: 'AGENTS.md (Codex, Copilot coding agent, Cursor, Windsurf, Kiro, Jules and others)', seen: ['AGENTS.md'], how: 'a block in AGENTS.md, and the skills in .topologue/skills/' },
  claude: { label: 'Claude Code', seen: ['CLAUDE.md', '.claude'], how: 'a block in CLAUDE.md, and each skill in .claude/skills/' },
  copilot: { label: 'GitHub Copilot (VS Code, Visual Studio, JetBrains, github.com)', seen: ['.github/copilot-instructions.md', '.github/instructions', '.github/prompts'], how: 'a block in .github/copilot-instructions.md, and each skill as a prompt file in .github/prompts/ that you run with /name' },
  cursor: { label: 'Cursor', seen: ['.cursor', '.cursorrules'], how: '.cursor/rules/topologue.mdc, and each skill as a rule the agent picks by its description' },
  kiro: { label: 'Kiro', seen: ['.kiro'], how: '.kiro/steering/topologue.md, and each skill as a steering file you add to a chat when you want it' },
  windsurf: { label: 'Windsurf', seen: ['.windsurf', '.windsurfrules'], how: '.windsurf/rules/topologue.md, and each skill as a rule the agent picks by its description' },
  cline: { label: 'Cline', seen: ['.clinerules', '.cline'], how: '.clinerules/topologue.md, and each skill beside it' },
  continue: { label: 'Continue', seen: ['.continue'], how: '.continue/rules/topologue.md, and each skill as a rule the agent picks by its description' },
  gemini: { label: 'Gemini CLI and Gemini Code Assist', seen: ['GEMINI.md', '.gemini'], how: 'a block in GEMINI.md, and the skills in .topologue/skills/' },
};

/** Put in every file that is wholly ours, so a later run knows it may rewrite or remove it. */
export const MARK = 'topologue:managed';
const BEGIN = '<!-- topologue:begin -->';
const END = '<!-- topologue:end -->';

interface Skill { name: string; description: string; body: string }
/** A block inside a file that people also write in, or a file that is wholly ours. */
interface Piece { path: string; content: string; kind: 'block' | 'owned' }

function skills(): Skill[] {
  return SKILLS.map((name) => {
    const m = /^---\n([\s\S]*?)\n---\n+([\s\S]*)$/.exec(KIT[`skills/${name}/SKILL.md`]!)!;
    const description = /^description:\s*(.*)$/m.exec(m[1]!)![1]!;
    return { name, description, body: m[2]! };
  });
}

const quote = (s: string) => JSON.stringify(s);
/** An owned file: its own front matter first (if it has any), then the mark. */
const owned = (front: string[], body: string) => `${front.length ? `---\n${front.join('\n')}\n---\n` : ''}<!-- ${MARK} -->\n${body}`;
const titled = (s: Skill) => `# Skill: ${s.name}\n\n_${s.description}_\n\n${s.body}`;
const ownedFile = (path: string, content: string): Piece => ({ path, content, kind: 'owned' });
const blockFile = (path: string, content: string): Piece => ({ path, content: `${BEGIN}\n${content}${END}\n`, kind: 'block' });

/** For assistants with no skill folder of their own: the skills are files in one place, and the steering says where. */
const sharedSkills = (list: Skill[]): Piece[] => list.map((s) => ownedFile(`.topologue/skills/${s.name}.md`, owned([], titled(s))));
const pointers = (list: Skill[]) => `\n## Skills\n\nThese files hold the steps for each task. Open the one that matches what you were asked, read all of it, then follow it.\n\n${list.map((s) => `- \`.topologue/skills/${s.name}.md\`: ${s.description}`).join('\n')}\n`;

/** Every file one assistant needs. */
export function piecesFor(id: string): Piece[] {
  const list = skills(), rules = KIT['steering.md']!.trimEnd() + '\n';
  const each = (path: (s: Skill) => string, front: (s: Skill) => string[], body: (s: Skill) => string): Piece[] => list.map((s) => ownedFile(path(s), owned(front(s), body(s))));
  switch (id) {
    case 'agents': return [blockFile('AGENTS.md', rules + pointers(list)), ...sharedSkills(list)];
    case 'gemini': return [blockFile('GEMINI.md', rules + pointers(list)), ...sharedSkills(list)];
    case 'claude': return [blockFile('CLAUDE.md', `${rules}\nThe skills are in \`.claude/skills/\`; use the one that matches the task.\n`), ...each((s) => `.claude/skills/${s.name}/SKILL.md`, (s) => [`name: ${s.name}`, `description: ${quote(s.description)}`], (s) => s.body)];
    case 'copilot': return [
      blockFile('.github/copilot-instructions.md', `${rules}\nThe tasks are prompt files. In chat, type ${list.map((s) => `\`/${s.name}\``).join(', ')}.\n`),
      ownedFile('.github/instructions/topologue.instructions.md', owned([`applyTo: ${quote('**/*.topo')}`], rules)),
      ...each((s) => `.github/prompts/${s.name}.prompt.md`, (s) => ['mode: agent', `description: ${quote(s.description)}`], (s) => s.body),
    ];
    case 'cursor': return [
      ownedFile('.cursor/rules/topologue.mdc', owned([`description: ${quote('How to describe and draw architecture with Topologue')}`, 'alwaysApply: true'], rules)),
      ...each((s) => `.cursor/rules/topologue-${s.name}.mdc`, (s) => [`description: ${quote(s.description)}`, 'alwaysApply: false'], (s) => s.body),
    ];
    case 'kiro': return [ownedFile('.kiro/steering/topologue.md', owned(['inclusion: always'], rules)), ...each((s) => `.kiro/steering/topologue-${s.name}.md`, () => ['inclusion: manual'], titled)];
    case 'windsurf': return [
      ownedFile('.windsurf/rules/topologue.md', owned(['trigger: always_on'], rules)),
      ...each((s) => `.windsurf/rules/topologue-${s.name}.md`, (s) => ['trigger: model_decision', `description: ${quote(s.description)}`], (s) => s.body),
    ];
    case 'cline': return [ownedFile('.clinerules/topologue.md', owned([], rules)), ...each((s) => `.clinerules/topologue-${s.name}.md`, () => [], titled)];
    default: return [
      ownedFile('.continue/rules/topologue.md', owned(['name: Topologue', 'alwaysApply: true'], rules)),
      ...each((s) => `.continue/rules/topologue-${s.name}.md`, (s) => [`name: ${s.name}`, `description: ${quote(s.description)}`, 'alwaysApply: false'], (s) => s.body),
    ];
  }
}

/** The assistants a repository already uses; if none shows, the one file nearly all of them read. */
export function detect(root: string): string[] {
  const found = Object.entries(ASSISTANTS).filter(([, a]) => a.seen.some((p) => existsSync(join(root, p)))).map(([id]) => id);
  return found.length ? found : ['agents'];
}

/** The ids named in `--for`: a list, `all`, or `auto` for those the repository already uses. */
export function choose(spec: string | undefined, root: string): string[] {
  if (spec === undefined || spec === 'auto') return detect(root);
  if (spec === 'all') return Object.keys(ASSISTANTS);
  const ids = spec.split(',').map((s) => s.trim());
  const bad = ids.find((id) => !(id in ASSISTANTS));
  if (bad !== undefined) throw new Error(`unknown assistant '${bad}'; choose from ${Object.keys(ASSISTANTS).join(', ')}, all or auto`);
  return [...new Set(ids)];
}

export type Outcome = 'created' | 'updated' | 'unchanged' | 'removed' | 'kept' | 'missing' | 'stale' | 'current' | 'blocked';
export interface Done { path: string; outcome: Outcome; why?: string }

const blockAt = (text: string): [number, number] | undefined => { const a = text.indexOf(BEGIN), b = text.indexOf(END); return a >= 0 && b > a ? [a, b + END.length] : undefined; };
const read = (path: string) => (existsSync(path) ? readFileSync(path, 'utf8') : undefined);
/** Each file once, even when two assistants share it. */
const unique = (ids: string[]): Piece[] => { const seen = new Set<string>(); return ids.flatMap(piecesFor).filter((p) => !seen.has(p.path) && seen.add(p.path)); };

/** Writes the files for each assistant. Nothing of yours is changed: a block is replaced in place, and a file is only rewritten if it is ours. */
export function install(root: string, ids: string[], options: { dry: boolean; force: boolean }): Done[] {
  const results: Done[] = [];
  for (const piece of unique(ids)) {
    const path = join(root, piece.path), before = read(path);
    let next = piece.content;
    if (piece.kind === 'block' && before !== undefined) {
      const at = blockAt(before);
      next = at ? before.slice(0, at[0]) + piece.content.trimEnd() + before.slice(at[1]) : before.replace(/\n*$/, '\n\n') + piece.content;
    } else if (piece.kind === 'owned' && before !== undefined && !before.includes(MARK) && !options.force) {
      results.push({ path: piece.path, outcome: 'blocked', why: 'a file of yours is already here; use --force to replace it' });
      continue;
    }
    const outcome: Outcome = before === undefined ? 'created' : before === next ? 'unchanged' : 'updated';
    if (!options.dry && outcome !== 'unchanged') { mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, next); }
    results.push({ path: piece.path, outcome });
  }
  return results;
}

/** Takes away what `install` wrote: the blocks, and the files that are ours. Folders left empty go too. */
export function remove(root: string, ids: string[], options: { dry: boolean }): Done[] {
  const results: Done[] = [];
  for (const piece of unique(ids)) {
    const path = join(root, piece.path), before = read(path), at = before === undefined || piece.kind === 'owned' ? undefined : blockAt(before);
    if (before === undefined || (piece.kind === 'block' && !at)) { results.push({ path: piece.path, outcome: 'missing' }); continue; }
    if (piece.kind === 'owned' && !before.includes(MARK)) { results.push({ path: piece.path, outcome: 'kept', why: 'not written by topo' }); continue; }
    if (!options.dry) {
      const rest = at ? (before.slice(0, at[0]).replace(/\n+$/, '\n') + before.slice(at[1]).replace(/^\n+/, '')).replace(/^\n+/, '') : '';
      if (rest.trim() === '') { rmSync(path); tidy(resolve(root), dirname(path)); } else writeFileSync(path, rest);
    }
    results.push({ path: piece.path, outcome: 'removed' });
  }
  return results;
}

function tidy(root: string, dir: string): void {
  while (dir.length > root.length && readdirSync(dir).length === 0) { rmdirSync(dir); dir = dirname(dir); }
}

/** Says whether what is installed is whole and matches this program, so the assistant will find the steering and every skill. */
export function verify(root: string, ids: string[]): Done[] {
  return unique(ids).map((piece): Done => {
    const before = read(join(root, piece.path)), at = before === undefined ? undefined : blockAt(before);
    if (before === undefined) return { path: piece.path, outcome: 'missing', why: 'run topo agent install' };
    if (piece.kind === 'block' ? !at : !before.includes(MARK)) return { path: piece.path, outcome: 'missing', why: piece.kind === 'block' ? 'the Topologue block is not in this file' : 'this file is not from topo' };
    const text = at ? before.slice(at[0], at[1]) + '\n' : before;
    return text === piece.content ? { path: piece.path, outcome: 'current' } : { path: piece.path, outcome: 'stale', why: 'it differs from this version of topo; run topo agent install again' };
  });
}
