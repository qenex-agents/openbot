import { existsSync } from "node:fs";
import { join, resolve, sep } from "node:path";
import { createOpenBotLogger } from "@openbot/logging";
import { openCodeDatabasePath, readOpenCodeDatabase } from "../opencode-usage";

/**
 * Brain agent session isolation.
 *
 * One OpenBot host runs every agent in one process, one Unix user and one
 * opencode database. The only barrier between agents is the per-thread
 * provider-session binding. These helpers make that barrier explicit and
 * auditable; they are all gated by the flag below, which is off by default.
 *
 * Set `OPENBOT_BRAIN_SESSION_ISOLATION=1` to enable:
 *   - binding refusal when an external session id already belongs elsewhere;
 *   - a fresh provider session for a newly created agent's first turn;
 *   - a startup report of sessions whose directory is outside their owner's
 *     workspace (report only, never delete or move).
 */
export const BRAIN_SESSION_ISOLATION_FLAG = "OPENBOT_BRAIN_SESSION_ISOLATION";

const logger = createOpenBotLogger("brain-session-isolation");

export function brainSessionIsolationEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  const value = env[BRAIN_SESSION_ISOLATION_FLAG]?.trim().toLowerCase();
  return value === "1" || value === "true" || value === "yes";
}

/**
 * The per-agent opencode data home. opencode appends its own `opencode`
 * directory, so this keeps each agent's `opencode.db` and auth state apart
 * without touching the current shared directory, which stays as fallback.
 */
export function agentOpencodeDataHome(userDataPath: string, agentId: string): string {
  return join(userDataPath, "agent-data", agentId);
}

export interface SessionOwner {
  readonly externalSessionId: string;
  readonly agentId: string;
}

export interface WorkspaceAgent {
  readonly id: string;
  readonly workspacePath: string;
}

export interface SessionDirectoryRow {
  readonly id: string;
  readonly directory: string;
}

export interface SessionDirectoryViolation {
  readonly sessionId: string;
  readonly agentId: string;
  readonly directory: string;
  readonly workspacePath: string;
}

export function isDirectoryInsideWorkspace(directory: string, workspacePath: string): boolean {
  const candidate = resolve(directory);
  const workspace = resolve(workspacePath);
  return candidate === workspace || candidate.startsWith(workspace + sep);
}

/** Only sessions with a known owner are judged; unbound sessions are history. */
export function sessionDirectoryViolations(options: {
  readonly sessions: readonly SessionDirectoryRow[];
  readonly owners: readonly SessionOwner[];
  readonly agents: readonly WorkspaceAgent[];
}): SessionDirectoryViolation[] {
  const agentById = new Map(options.agents.map((agent) => [agent.id, agent]));
  const ownerBySession = new Map(options.owners.map((owner) => [owner.externalSessionId, owner.agentId]));
  const violations: SessionDirectoryViolation[] = [];
  for (const session of options.sessions) {
    const agentId = ownerBySession.get(session.id);
    if (!agentId) continue;
    const agent = agentById.get(agentId);
    if (!agent) continue;
    if (isDirectoryInsideWorkspace(session.directory, agent.workspacePath)) continue;
    violations.push({
      sessionId: session.id,
      agentId,
      directory: session.directory,
      workspacePath: agent.workspacePath,
    });
  }
  return violations;
}

/**
 * Read opencode's own session table and report sessions outside the owning
 * agent's workspace. Report only: never deletes, moves or rebinds anything.
 */
export function auditProviderSessionDirectories(options: {
  readonly databasePath: string | null;
  readonly owners: readonly SessionOwner[];
  readonly agents: readonly WorkspaceAgent[];
}): SessionDirectoryViolation[] {
  if (!options.databasePath || !existsSync(options.databasePath)) return [];
  try {
    const sessions = readOpenCodeDatabase(options.databasePath, (database) =>
      database
        .prepare("SELECT id, directory FROM session_v2 WHERE directory IS NOT NULL")
        .all()
        .flatMap((row) => {
          const id = Reflect.get(row, "id");
          const directory = Reflect.get(row, "directory");
          return typeof id === "string" && typeof directory === "string" ? [{ id, directory }] : [];
        }),
    );
    return sessionDirectoryViolations({
      sessions,
      owners: options.owners,
      agents: options.agents,
    });
  } catch (cause) {
    logger.warn("Could not read the opencode session store for the isolation audit.", { error: cause });
    return [];
  }
}

export function reportSessionDirectoryViolations(
  violations: readonly SessionDirectoryViolation[],
  env: NodeJS.ProcessEnv = process.env,
): void {
  if (violations.length === 0) return;
  logger.warn("Provider sessions live outside their owner's workspace; isolation audit is report-only.", {
    count: violations.length,
    shareDatabase: optionsShareDatabase(env),
  });
  for (const violation of violations.slice(0, 20)) {
    logger.warn("Provider session outside owner workspace.", {
      sessionId: violation.sessionId,
      agentId: violation.agentId,
      directory: violation.directory,
      workspacePath: violation.workspacePath,
    });
  }
}

function optionsShareDatabase(env: NodeJS.ProcessEnv): boolean {
  return openCodeDatabasePath(env) !== null;
}
