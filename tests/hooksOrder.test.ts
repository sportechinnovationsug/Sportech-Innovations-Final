/// <reference types="node" />
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { transformSync } from 'esbuild';
import * as espree from 'espree';

// Task 9.11: React needs every component to call the same hooks, in the same order,
// on every render. A hook declared after an early `return` crashes the screen
// ("Rendered fewer hooks than expected", React error #300) when that return starts
// being taken, for example when an admin is signed out while the console is open.
//
// Each source file is stripped of its TypeScript types with esbuild (JSX kept), then
// read with espree, ESLint's own JavaScript parser.
const root = process.cwd();

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Node = any;

function listSourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const e of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
    const rel = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...listSourceFiles(rel));
    else if (/\.tsx?$/.test(rel) && !rel.endsWith('.d.ts')) out.push(rel);
  }
  return out;
}

const isHookName = (name: string) => /^use[A-Z0-9]/.test(name);
const isComponentOrHookName = (name: string) => /^[A-Z]/.test(name) || isHookName(name);
const isFunction = (n: Node) =>
  n && (n.type === 'FunctionDeclaration' || n.type === 'FunctionExpression' || n.type === 'ArrowFunctionExpression');
const SKIP_KEYS = new Set(['parent', 'loc', 'range', 'start', 'end']);

/** True if `test` matches this node or a node inside it, not entering nested functions. */
function someInside(node: Node, test: (n: Node) => boolean): boolean {
  if (!node || typeof node.type !== 'string') return false;
  if (test(node)) return true;
  for (const key of Object.keys(node)) {
    if (SKIP_KEYS.has(key)) continue;
    const value = node[key];
    for (const child of Array.isArray(value) ? value : [value]) {
      if (child && typeof child.type === 'string' && !isFunction(child) && someInside(child, test)) return true;
    }
  }
  return false;
}

const isHookCall = (n: Node) => {
  if (n.type !== 'CallExpression') return false;
  const c = n.callee;
  if (c.type === 'Identifier') return isHookName(c.name);
  return c.type === 'MemberExpression' && c.object.type === 'Identifier' && c.object.name === 'React'
    && c.property.type === 'Identifier' && isHookName(c.property.name);
};

function componentBodies(program: Node): Array<{ name: string; body: Node }> {
  const out: Array<{ name: string; body: Node }> = [];
  const visit = (n: Node) => {
    if (!n || typeof n.type !== 'string') return;
    if (n.type === 'FunctionDeclaration' && n.id && isComponentOrHookName(n.id.name)) {
      out.push({ name: n.id.name, body: n.body });
    } else if (n.type === 'VariableDeclarator' && n.id.type === 'Identifier' && isComponentOrHookName(n.id.name) && n.init) {
      let init = n.init;
      // React.memo(...) / forwardRef(...) wrappers
      while (init.type === 'CallExpression' && init.arguments.length && isFunction(init.arguments[0])) {
        init = init.arguments[0];
      }
      if (isFunction(init) && init.body.type === 'BlockStatement') out.push({ name: n.id.name, body: init.body });
    }
    for (const key of Object.keys(n)) {
      if (SKIP_KEYS.has(key)) continue;
      const value = n[key];
      for (const child of Array.isArray(value) ? value : [value]) if (child && typeof child.type === 'string') visit(child);
    }
  };
  visit(program);
  return out;
}

/** Components (or hooks) in this code that call a hook after a statement that can return. */
function hooksAfterEarlyReturn(code: string, loader: 'ts' | 'tsx'): string[] {
  const js = transformSync(code, { loader, jsx: 'preserve', format: 'esm', target: 'es2022' }).code;
  const program = espree.parse(js, { ecmaVersion: 'latest', sourceType: 'module', ecmaFeatures: { jsx: true } });
  const problems: string[] = [];
  for (const { name, body } of componentBodies(program)) {
    let returned = false;
    for (const stmt of body.body) {
      if (returned && someInside(stmt, isHookCall)) {
        problems.push(name);
        break;
      }
      if (someInside(stmt, (n) => n.type === 'ReturnStatement')) returned = true;
    }
  }
  return problems;
}

describe('hooks order (task 9.11)', () => {
  it('never calls a hook after an early return in any component or hook', () => {
    const problems = listSourceFiles('src').flatMap((f) =>
      hooksAfterEarlyReturn(fs.readFileSync(path.join(root, f), 'utf8'), f.endsWith('.tsx') ? 'tsx' : 'ts').map(
        (name) => `${f} (${name})`
      )
    );
    assert.deepEqual(problems, []);
  });

  it('the checker catches the pattern that crashed the admin console', () => {
    const sample = `export const Sample = ({ ok }: { ok: boolean }) => {
  const [a] = useState<number>(1);
  if (!ok) {
    return <p>Restricted</p>;
  }
  const [b] = useState(2);
  return <p>{a + b}</p>;
};
export const Fine = ({ ok }: { ok: boolean }) => {
  const [a] = useState(1);
  const save = () => { if (!ok) return; setA(useless()); };
  if (!ok) return null;
  return <button onClick={save}>{a}</button>;
};`;
    assert.deepEqual(hooksAfterEarlyReturn(sample, 'tsx'), ['Sample']);
  });

  it('the admin console declares its payment-confirmation state before the early returns', () => {
    const src = fs.readFileSync(path.join(root, 'src/pages/AdminPage.tsx'), 'utf8');
    const stateAt = src.indexOf('const [confirmingEnrolmentId, setConfirmingEnrolmentId] = useState');
    const firstReturnAt = src.indexOf('  if (authLoading) {');
    assert.ok(stateAt > 0 && firstReturnAt > 0 && stateAt < firstReturnAt);
  });
});
