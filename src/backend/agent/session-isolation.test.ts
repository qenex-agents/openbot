import { describe, expect, test } from "bun:test";
import {
  agentOpencodeDataHome,
  brainSessionIsolationEnabled,
  isDirectoryInsideWorkspace,
  sessionDirectoryViolations,
} from "./session-isolation";

describe("brain session isolation", () => {
  test("is off by default and accepts only explicit on values", () => {
    expect(brainSessionIsolationEnabled({})).toBe(false);
    expect(brainSessionIsolationEnabled({ OPENBOT_BRAIN_SESSION_ISOLATION: "0" })).toBe(false);
    expect(brainSessionIsolationEnabled({ OPENBOT_BRAIN_SESSION_ISOLATION: "1" })).toBe(true);
    expect(brainSessionIsolationEnabled({ OPENBOT_BRAIN_SESSION_ISOLATION: " TRUE " })).toBe(true);
  });

  test("gives every agent its own opencode data home", () => {
    expect(agentOpencodeDataHome("/data", "agent-a")).toBe("/data/agent-data/agent-a");
    expect(agentOpencodeDataHome("/data", "agent-a")).not.toBe(agentOpencodeDataHome("/data", "agent-b"));
  });

  test("treats only the workspace and its descendants as inside", () => {
    expect(isDirectoryInsideWorkspace("/work/agent-a", "/work/agent-a")).toBe(true);
    expect(isDirectoryInsideWorkspace("/work/agent-a/threads/1", "/work/agent-a")).toBe(true);
    expect(isDirectoryInsideWorkspace("/work/agent-b", "/work/agent-a")).toBe(false);
    expect(isDirectoryInsideWorkspace("/work/agent-a-evil", "/work/agent-a")).toBe(false);
  });

  test("reports a bound session that lives outside its owner's workspace only", () => {
    const agents = [
      { id: "a", workspacePath: "/work/a" },
      { id: "b", workspacePath: "/work/b" },
    ];
    const owners = [
      { externalSessionId: "s-a", agentId: "a" },
      { externalSessionId: "s-b", agentId: "b" },
      { externalSessionId: "s-orphan", agentId: "a" },
    ];
    const violations = sessionDirectoryViolations({
      sessions: [
        { id: "s-a", directory: "/work/a" },
        { id: "s-b", directory: "/work/b" },
        { id: "unbound", directory: "/somewhere/else" },
        { id: "s-orphan", directory: "/work/b" },
      ],
      owners,
      agents,
    });
    expect(violations.map((violation) => violation.sessionId)).toEqual(["s-orphan"]);
  });
});
