import fs from "fs:node";
import path from "node:path";

const logFile = path.join(__dirname, "hook.log");
const log = (m) => {
  try { fs.appendFileSync(logFile, `${new Date().toISOString()} ${m}\n`); } catch {}
};
const decide = (permission, reason) => {
  if (permission !== "allow") log(`${permission.toUpperCase()}: ${reason}`);
  console.log(JSON.stringify({
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: permission,
      permissionDecisionReason: reason,
    },
  }));
  process.exit(0);
};

let input;
try {
  input = JSON.parse(fs.readFileSync(0, "utf8"));
} catch (e) {
  log("parse error: " + e.message);
  console.error("Guard hook crash: input parse nahi hua");
  process.exit(2); // crash par bhi block (fail-safe)
}

try {
  const tool = input.tool_name || "";
  const ti = input.tool_input || {};
  const root = path.resolve(process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd());

  const isProtected = (p) =>
    /(^|\/)\.env(\.(?!example|sample)[^/]*)?$/.test(p) ||
    /(^|\/)\.claude\/(hooks|settings)/.test(p);

  const norm = (p) => path.resolve(root, String(p)).replace(/\\/g, "/");
  const outside = (p) => {
    const rel = path.relative(root, path.resolve(root, String(p)));
    return rel.startsWith("..") || path.isAbsolute(rel);
  };

  // ---------- Bash ----------
  if (tool === "Bash") {
    const cmd = String(ti.command || "");

    const deny = [
      [/\bsudo\b/, "sudo blocked"],
      [/\bdocker\s+exec\b/, "docker exec blocked"],
      [/\b(kill|pkill|killall|taskkill)\b/i, "kill blocked"],
      [/\brm\s+-\w*[rR]|\brmdir\s+\/s|\bdel\s+\/s|Remove-Item.*-Recurse/i, "recursive delete blocked"],
      [/\b(DROP|TRUNCATE)\s+(TABLE|DATABASE)|DELETE\s+FROM/i, "direct DB delete blocked"],
      [/\bmigrate:fresh\b|\bwp\s+db\s+(reset|drop)\b/i, "DB wipe blocked"],
      [/\.env(?!\.example|\.sample)\b/, ".env access blocked"],
      [/\.claude[\\/]+(hooks|settings)/, "hook/settings files protected"],
    ];
    for (const [re, msg] of deny) if (re.test(cmd)) decide("deny", msg);

    const ask = [
      [/\bgit\s+(add|commit|push|reset|rebase|checkout|clean|merge|stash|restore)\b/, "Git change: approve karo"],
      [/\b(curl|wget|Invoke-WebRequest|iwr)\b/i, "Network call: approve karo"],
      [/\b(node|python3?|bash|sh|powershell)\s+(-e|-c|-Command)\b/i, "Inline script: approve karo"],
      [/\brm\b|\bdel\b|\bunlink\b/i, "File delete: approve karo"],
      [/\b(codex|antigravity)\b/i, "External agent: approve karo"],
    ];
    for (const [re, msg] of ask) if (re.test(cmd)) decide("ask", msg);
  }

  // ---------- File tools ----------
  const filePath = ti.file_path || ti.notebook_path || ti.path;
  if (filePath) {
    const p = norm(filePath);
    if (isProtected(p)) decide("deny", "Protected file (.env / hooks / settings)");
    if (["Write", "Edit", "MultiEdit", "NotebookEdit"].includes(tool) && outside(filePath)) {
      decide("deny", "Project folder ke bahar write blocked");
    }
  }

  // ---------- MCP ----------
  if (tool.startsWith("mcp__")) decide("ask", `MCP tool: ${tool} approve karo`);
} catch (e) {
  log("guard error: " + e.message);
  console.error("Guard hook error: " + e.message);
  process.exit(2);
}

decide("allow", "");