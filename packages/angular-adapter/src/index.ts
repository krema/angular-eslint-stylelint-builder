import { createBuilder } from '@angular-devkit/architect';
import type { BuilderContext, BuilderOutput } from '@angular-devkit/architect';
import type { JsonObject } from '@angular-devkit/core';
import { renderOutput, runLint, sanitizeDiagnostic } from '@krema/lintfuse';
import type { LintOptions } from '@krema/lintfuse';

export type BuilderOptions = Omit<LintOptions, 'root'> & JsonObject & { noEslintrc?: boolean };

export async function builder(options: BuilderOptions, context: BuilderContext): Promise<BuilderOutput> {
  if (options.noEslintrc !== undefined)
    context.logger.warn('noEslintrc is deprecated and has no effect; use ESLint flat configuration.');
  const lintOptions: LintOptions = { ...options, root: context.workspaceRoot };
  try {
    const result = await runLint(lintOptions);
    const { output, annotations, diagnostics } = await renderOutput(result, lintOptions, !!process.stdout.isTTY);
    if (output) context.logger.info(output);
    if (annotations) context.logger.info(annotations);
    for (const diagnostic of diagnostics) context.logger.warn(diagnostic);
    return { success: result.success };
  } catch (error) {
    context.logger.error(sanitizeDiagnostic(error instanceof Error ? error.message : String(error)));
    return { success: false };
  }
}

export default createBuilder<BuilderOptions>(builder);
