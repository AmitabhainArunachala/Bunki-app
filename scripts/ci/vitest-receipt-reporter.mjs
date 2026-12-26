import { relative } from 'node:path';
import { newFrameworkReceipt, finishFrameworkReceipt, fileEvidence } from './framework-receipt.mjs';
// The full release suite and the next / core shards share Vitest's collection and
// completion events. Only the unfiltered release runner may produce a full receipt.
export class VitestResults {
  receipt = newFrameworkReceipt('vitest');
  onInit(ctx) {
    this.receipt.version = ctx.version;
    this.receipt.filtered = !!(
      ctx.config.testNamePattern ||
      ctx.config.shard ||
      ctx.config.changed ||
      ctx.config.related ||
      ctx.config.only
    );
  }
  onTestRunStart(specs) {
    this.receipt.scheduledFiles = specs.map((s) => s.moduleId);
    if (
      specs.some(
        (s) =>
          s.testLines?.length || s.testNamePattern || s.testIds?.length || s.testTagsFilter?.length,
      )
    )
      this.receipt.filtered = true;
  }
  onTestModuleCollected(module) {
    this.receipt.files.push(fileEvidence(module.moduleId));
    for (const test of module.children.allTests())
      this.receipt.collected.push({ id: test.id, name: test.fullName, file: module.moduleId });
  }
  onTestCaseResult(test) {
    const result = test.result();
    this.receipt.completed.push({
      id: test.id,
      status: result.state === 'skipped' && test.options.mode === 'todo' ? 'todo' : result.state,
      retry: test.diagnostic()?.retryCount || 0,
      expectedFailure: !!test.options.fails,
    });
  }
  onTestRunEnd(modules, errors, reason) {
    this.receipt.errors.push(...errors.map((e) => String(e.message || e)));
    if (reason !== 'passed' || modules.some((m) => !m.ok()))
      this.receipt.errors.push(`Run ended ${reason}`);
  }
}

export default class ReceiptReporter extends VitestResults {
  onTestRunEnd(...args) {
    super.onTestRunEnd(...args);
    if (finishFrameworkReceipt(this.receipt)) return;

    // Vitest can exit successfully with skipped cases. Name the tests behind
    // the rejected receipt in the same log the release runner prints on failure.
    const pending = new Map(this.receipt.collected.map((test) => [test.id, test]));
    for (const { id, status, retry, expectedFailure } of this.receipt.completed) {
      const test = pending.get(id);
      if (!test) {
        console.error(`[vitest] unexpected or duplicate completion ${id}`);
        continue;
      }
      pending.delete(id);
      if (status === 'passed' && !retry && !expectedFailure) continue;
      const reason = [status, retry && `retries=${retry}`, expectedFailure && 'expected failure']
        .filter(Boolean)
        .join(', ');
      console.error(`[vitest] ${reason} ${relative(process.cwd(), test.file)} ${test.name}`);
    }
    for (const { file, name } of pending.values())
      console.error(`[vitest] unfinished ${relative(process.cwd(), file)} ${name}`);
    for (const error of this.receipt.errors) console.error(`[vitest] ${error}`);
  }
}
