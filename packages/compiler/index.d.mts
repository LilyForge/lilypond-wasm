import type {Compiler, CompilerConfig, ErrorKind, Scheduler, SchedulerConfig} from './contract.js';
export type * from './contract.js';
export const protocolVersion: 1;
export class CompilerError extends Error {
  readonly kind: ErrorKind;
  constructor(kind: ErrorKind, message: string);
}
export function createCompiler(config: CompilerConfig): Compiler;

export function createScheduler(config: SchedulerConfig): Scheduler;
