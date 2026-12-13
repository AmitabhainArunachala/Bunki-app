import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import process from 'node:process';
import { URL } from 'node:url';
import vm from 'node:vm';

import ts from 'typescript';
import { corridorDeclarations } from './corridor-declarations.mjs';

const { test } = await import(
  process.env.VITEST === 'true' && !process.env.NODE_TEST_CONTEXT ? 'vitest' : 'node:test'
);

test(
  'a pending JLPT paper says whether its questions and audio are being reviewed',
  { timeout: 60_000 },
  () => {
    const file = new URL('../prototypes/corridor/assessment-view.mjs', import.meta.url);
    const text = readFileSync(file, 'utf8');
    const ast = ts.createSourceFile(
      'assessment-view.mjs',
      text,
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.JS,
    );
    let renderCard;
    const visit = (node) => {
      if (ts.isFunctionDeclaration(node) && node.name?.text === 'renderCard') {
        renderCard = node.getText(ast);
      }
      ts.forEachChild(node, visit);
    };
    visit(ast);
    assert(renderCard, 'Lift the real JLPT catalog row renderer');

    class FakeNode {
      constructor(tag) {
        this.tag = tag;
        this.children = [];
        this.dataset = {};
        this.className = '';
        this.textContent = '';
      }

      append(...nodes) {
        this.children.push(...nodes);
      }

      addEventListener() {}
    }
    const context = vm.createContext({
      document: { createElement: (tag) => new FakeNode(tag) },
      host: { library: () => ({ attempts: [] }), pending: () => false },
      tx: (_ja, en) => en,
      titleOf: (entry) => entry.titleEn,
      entryPapers: () => [],
      hasListening: (entry) => Number(entry.skillCounts?.listening) > 0,
    });
    const shared = corridorDeclarations('assessment-view.mjs', ['SKILLS', 'node', 'button']);
    vm.runInContext(`${shared}\n${renderCard}`, context);

    const asideFor = (skillCounts) => {
      const main = new FakeNode('main');
      context.renderCard(main, {
        id: 'synthetic-pending',
        titleEn: 'Synthetic pending paper',
        questionCount: 10,
        durationMinutes: 20,
        skillCounts,
        availability: { ready: false },
        review: { status: 'unreviewed' },
      });
      const row = main.children[0].children[0];
      assert.equal(row.tag, 'div', 'An unavailable paper has no start control');
      assert.equal(row.dataset.examStart, undefined);
      return row.children.find((child) => child.className === 'exam-row-aside')?.textContent;
    };

    assert.deepEqual(
      [asideFor({ reading: 6, listening: 4 }), asideFor({ reading: 10 })],
      ['Question and audio review in progress', 'Question review in progress'],
    );
  },
);
