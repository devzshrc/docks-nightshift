import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { OmegaRuntime, ProviderRegistry, type ModelProvider } from "@future-agi/omega-core";
import spec from "../omega.agent.json" with { type: "json" };

const tirion: ModelProvider = {
  id: "tirion",
  supports: ["text"],
  async generate(request) {
    const input = request.messages.filter(m => m.role === "user").at(-1)?.content;
    if (typeof input !== "string") throw new Error("Expected text input");
    const { stdout } = await promisify(execFile)("tirion",
      ["--deny-tool", "*", "--prompt", input], { timeout: 90000 });
    if (!stdout.trim()) throw new Error("Empty Tirion reply");
    return { content: stdout.trim() };
  }
};
const runtime = new OmegaRuntime({ providers: new ProviderRegistry().register(tirion) });
const result = await runtime.run({
  id: spec.id, name: spec.name, instructions: "Answer one text request without tools.",
  model: tirion.id, tools: [], skills: []
}, {
  input: process.argv.slice(2).join(" ") || "Reply with exactly NIGHTSHIFT_OK",
  sessionId: crypto.randomUUID(), userId: "local-user", workspaceId: spec.id
});
if (typeof result.content !== "string" || !result.content.trim()) throw new Error("Omega returned no model response");
console.log(result.content);
