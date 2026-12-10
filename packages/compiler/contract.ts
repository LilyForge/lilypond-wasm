/** Draft contract v0; types only, not a working compiler. Runtime implemented in phase 02. */
export const protocolVersion = 0 as const;
export type OutputFormat = 'svg' | 'pdf' | 'midi';
export interface ProjectFile { readonly path: string; readonly bytes: Uint8Array }
export interface CompileRequest {
  readonly entry: string;
  readonly files: readonly ProjectFile[];
  readonly formats: readonly OutputFormat[];
  readonly timeoutMs: number;
  readonly pointAndClick: boolean;
}
export interface Diagnostic {
  readonly severity: 'error' | 'warning' | 'info' | 'unknown';
  readonly message: string;
  readonly path?: string;
  /** 1-based compiler coordinates; encoding must be measured before editor mapping. */
  readonly line?: number;
  readonly column?: number;
  readonly columnEncoding?: 'utf8-byte' | 'unicode-scalar' | 'utf16' | 'unknown';
  readonly raw: string;
}
export interface Artifact { readonly path: string; readonly format: OutputFormat; readonly bytes: Uint8Array }
export interface CompileResult {
  readonly jobId: string;
  readonly status: 'succeeded' | 'succeeded-with-warnings' | 'failed' | 'cancelled' | 'timed-out' | 'runtime-error';
  readonly exitCode?: number;
  readonly logs: readonly string[];
  readonly diagnostics: readonly Diagnostic[];
  readonly artifacts: readonly Artifact[];
}
export interface AssetEntry { readonly path: string; readonly sha256: string; readonly bytes: number }
export interface AssetManifest { readonly schemaVersion: 1; readonly lilypondVersion: string; readonly buildId: string; readonly assets: readonly AssetEntry[] }
export interface AssetProvider { read(entry: AssetEntry, signal: AbortSignal): Promise<Uint8Array> }
export interface Compiler {
  preload(signal?: AbortSignal): Promise<void>;
  compile(request: CompileRequest, signal?: AbortSignal): Promise<CompileResult>;
  dispose(): void;
}
