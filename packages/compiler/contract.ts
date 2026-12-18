/** Phase 02 candidate API; protocol 1 supersedes the unpublished v0 draft. */
export const protocolVersion = 1 as const;
export type OutputFormat = 'svg' | 'pdf' | 'midi';
export interface ProjectFile {
  readonly path: string;
  readonly bytes: Uint8Array;
}
export interface CompileRequest {
  readonly jobId?: string;
  readonly revision?: string;
  /** Optional project identity: enables full/diff synchronization; revision required. */
  readonly projectId?: string;
  readonly entry: string;
  readonly files: readonly ProjectFile[];
  readonly formats: readonly OutputFormat[];
  readonly includePaths?: readonly string[];
  readonly timeoutMs: number;
  readonly pointAndClick: boolean;
}
export interface Diagnostic {
  readonly severity: 'error' | 'warning' | 'info' | 'unknown';
  readonly message: string;
  readonly path?: string;
  readonly line?: number;
  readonly column?: number;
  readonly columnEncoding?: 'utf8-byte' | 'unicode-scalar' | 'utf16' | 'unknown';
  readonly raw: string;
}
export interface Artifact {
  readonly path: string;
  readonly format: OutputFormat;
  readonly mime: string;
  readonly bytes: Uint8Array;
}
export type ErrorKind =
  | 'input'
  | 'compile'
  | 'cancelled'
  | 'timeout'
  | 'resource'
  | 'worker-crash'
  | 'incompatibility'
  | 'io';
export type Status =
  'succeeded' | 'succeeded-with-warnings' | 'failed' | 'cancelled' | 'timed-out' | 'runtime-error';
/** Optional real-worker timings; mainMs includes native LilyPond/Guile execution. */
export interface PassTiming {
  readonly format: OutputFormat;
  readonly instantiateAndSetupMs: number;
  readonly fsSetupMs: number;
  readonly mainMs: number;
  readonly extractMs: number;
  readonly initialLinearBytes: number | null;
  readonly finalLinearBytes: number | null;
  /** LilyPond progress milestones: ms from main() start to the emission of each recognized line. */
  readonly milestones?: readonly {
    readonly label:
      | 'banner'
      | 'processing'
      | 'parsing'
      | 'interpreting'
      | 'preprocessing'
      | 'page-breaking'
      | 'fitting'
      | 'drawing'
      | 'output'
      | 'success';
    readonly ms: number;
  }[];
}
export interface CompileTimings {
  readonly workerWasReady: boolean;
  readonly preloadMs: number;
  /** Present for a new worker: true when it reused the page's retained compiled Module. */
  readonly moduleReused?: boolean;
  readonly workerJobMs: number;
  readonly passes: readonly PassTiming[];
}
export interface CompileResult {
  readonly jobId: string;
  readonly revision?: string;
  readonly lilypondVersion: '2.26.0';
  readonly status: Status;
  readonly errorKind?: ErrorKind;
  readonly exitCode?: number;
  readonly logs: readonly string[];
  readonly diagnostics: readonly Diagnostic[];
  readonly artifacts: readonly Artifact[];
  /** Payload bytes only, excluding structured-clone metadata; absent on legacy jobs. */
  readonly synchronization?: {
    readonly mode: 'full' | 'diff';
    readonly inputBytes: number;
    readonly transferredBytes: number;
    readonly changedFiles: number;
    readonly removedFiles: number;
  };
  readonly elapsedMs: number;
  readonly timings?: CompileTimings;
  /** Maximum observed allocated linear memory across completed passes, not process RSS. */
  readonly linearMemory?: {readonly peakBytes: number};
}
export interface AssetEntry {
  readonly path: string;
  readonly sha256: string;
  readonly bytes: number;
}
export interface AssetManifest {
  readonly schemaVersion: 1;
  readonly lilypondVersion: string;
  readonly buildId: string;
  readonly assets: readonly AssetEntry[];
}
export interface AssetProvider {
  read(entry: AssetEntry, signal: AbortSignal): Promise<Uint8Array>;
}
export interface CompilerConfig {
  /** Same-origin trusted generated dist, ending with slash. */
  readonly distURL: string | URL;
  /**
   * Schemes the page and dist may use, e.g. ['app:'] for a native WebView serving the app from its own
   * scheme handler. Default ['http:', 'https:']. file:, data:, blob:, javascript: and similar are refused.
   * Dist must still share the page's scheme, host and port.
   */
  readonly allowedSchemes?: readonly string[];
  readonly preloadTimeoutMs?: number;
  readonly recycleAfterJobs?: number;
  readonly recycleLinearBytes?: number;
  /** Keep the compiled WebAssembly.Module (shareable code, never an instance) for later workers. Default true. */
  readonly retainModule?: boolean;
  readonly onProgress?: (progress: {asset: string; loaded: number; total: number}) => void;
}
export interface Compiler {
  preload(signal?: AbortSignal): Promise<void>;
  compile(request: CompileRequest, signal?: AbortSignal): Promise<CompileResult>;
  cancel(jobId?: string, reason?: string): boolean;
  /** Terminates the worker; reason is a diagnostic label only. */
  reset(reason?: string): void;
  dispose(): void;
  /** Drop the retained compiled Module; the next worker reads, verifies and compiles again. */
  releaseModule(): void;
  getDiagnostics(): CompilerDiagnostics;
  getCapabilities(): {
    protocolVersion: 1;
    lilypondVersion: '2.26.0';
    formats: readonly OutputFormat[];
    maxFiles: number;
    maxInputBytes: number;
    maxOutputBytes: number;
  };
}

export interface CompilerDiagnostics {
  readonly workerStarts: number;
  readonly moduleReuses: number;
  readonly retainedModule: boolean;
  readonly terminations: Readonly<Record<string, number>>;
}
export type SupersedePolicy = 'adaptive' | 'terminate' | 'finish';
export interface SchedulerDiagnostics extends CompilerDiagnostics {
  readonly supersede: {
    readonly policy: SupersedePolicy;
    readonly finish: number;
    readonly terminate: number;
  };
  readonly restartEstimateMs: {readonly full?: number; readonly reused?: number};
}
export interface SchedulerState {
  readonly suspended: boolean;
  readonly disposed: boolean;
  readonly active: 'preview' | 'export' | null;
  readonly pendingJobs: number;
  readonly pendingBytes: number;
}
export interface SchedulerConfig extends CompilerConfig {
  readonly debounceMs?: number;
  readonly maxPendingJobs?: number;
  readonly maxPendingBytes?: number;
  readonly observeVisibility?: boolean;
  readonly onState?: (state: SchedulerState) => void;
  /** Superseded active preview: terminate (default), or adaptive: finish it only when cheaper than a restart. */
  readonly supersede?: SupersedePolicy;
  /** Drop the retained compiled Module on suspension (lowest background memory). Default true. */
  readonly releaseModuleOnSuspend?: boolean;
}
export interface ScheduledResult {
  readonly outcome: 'completed' | 'superseded' | 'cancelled';
  readonly jobId: string;
  readonly revision?: string;
  readonly result?: CompileResult;
}
export interface Scheduler {
  preview(request: CompileRequest, signal?: AbortSignal): Promise<ScheduledResult>;
  export(request: CompileRequest, signal?: AbortSignal): Promise<ScheduledResult>;
  suspend(): void;
  resume(): void;
  cancel(): void;
  dispose(): void;
  getState(): SchedulerState;
  getDiagnostics(): SchedulerDiagnostics;
}
