import { Type } from "typebox";
import { definePluginEntry } from "openclaw/plugin-sdk/plugin-entry";

// The robot's local Roborun API (`roborun up` serves it on the robot, port 8120). From another computer, forward it:
//   ssh -N -L 8120:127.0.0.1:8120 <user>@<robot>
const DEFAULT_API = "http://127.0.0.1:8120";

type Json = Record<string, any>;

function apiBase(api: any): string {
  const fromConfig = api?.pluginConfig?.apiUrl ?? api?.config?.plugins?.entries?.roborun?.config?.apiUrl;
  return String(fromConfig || process.env.ROBORUN_API || DEFAULT_API).replace(/\/+$/, "");
}

async function call(base: string, path: string, body?: Json, timeoutMs = 15000): Promise<Json> {
  const r = await fetch(base + path, {
    method: body === undefined ? "GET" : "POST",
    headers: body === undefined ? {} : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const text = await r.text();
  let out: Json;
  try { out = JSON.parse(text); } catch { out = { raw: text }; }
  if (!r.ok) throw new Error(out?.error?.message || `HTTP ${r.status} on ${path}`);
  return out;
}

const sleep = (ms: number) => new Promise((res) => setTimeout(res, ms));

/** Starts a move and follows it to the end (planning on the hosted API can take a minute on a slow link). */
async function runMove(base: string, prompt: string, durationS: number, waitS: number): Promise<Json> {
  const m = await call(base, "/v1/body/move", { prompt, duration_s: durationS });
  const end = Date.now() + waitS * 1000;
  let rec = m;
  while (rec.status === "running" && Date.now() < end) {
    await sleep(2000);
    rec = await call(base, `/v1/body/moves/${encodeURIComponent(m.id)}`);
  }
  return rec;
}

function text(t: string, details: Json = {}) {
  return { content: [{ type: "text", text: t }], details };
}

function moveSummary(rec: Json): string {
  if (rec.status === "running") return `Move ${rec.id} is still running (${rec.stage}). Check robot_status, or robot_stop it.`;
  const msg = rec.message || rec.summary || rec.status;
  return `${rec.status}: ${typeof msg === "string" ? msg : JSON.stringify(msg)}`;
}

export default definePluginEntry({
  id: "roborun",
  name: "Roborun robot",
  description: "Control a Roborun robot: prompt a move, change posture, stop, read its status and camera",
  register(api) {
    const base = () => apiBase(api);

    api.registerTool({
      name: "robot_move",
      description:
        "Move the robot with a plain-language prompt, e.g. 'walk to the blue ball', 'turn left', 'walk forward'. " +
        "Roborun plans it from the robot's camera and walks it. One move covers a short distance; send another for more.",
      parameters: Type.Object({
        prompt: Type.String({ description: "What the robot should do" }),
        duration_s: Type.Optional(Type.Union([2, 3, 4, 6, 8].map((d) => Type.Literal(d)))),
        wait_s: Type.Optional(Type.Number({ description: "How long to follow the move before returning (default 150)" })),
      }),
      async execute(_id: string, p: any) {
        const rec = await runMove(base(), p.prompt, p.duration_s ?? 4, p.wait_s ?? 150);
        return text(moveSummary(rec), rec);
      },
    });

    api.registerTool({
      name: "robot_posture",
      description:
        "Change the robot's posture: get_up (off the floor), gorilla (on all fours / sit down), stand. " +
        "Needs a body that handles posture prompts (e.g. the MimicVerse M3 body).",
      parameters: Type.Object({
        posture: Type.Union([Type.Literal("get_up"), Type.Literal("gorilla"), Type.Literal("stand")]),
      }),
      async execute(_id: string, p: any) {
        const prompt = { get_up: "get up", gorilla: "gorilla", stand: "stand" }[p.posture as "get_up" | "gorilla" | "stand"];
        const rec = await runMove(base(), prompt, 4, 180);
        return text(moveSummary(rec), rec);
      },
    });

    api.registerTool({
      name: "robot_stop",
      description: "Stop the robot now, at any stage of a move. Never refused.",
      parameters: Type.Object({}),
      async execute() {
        const out = await call(base(), "/v1/stop", {});
        return text(out.message || "Stop sent", out);
      },
    });

    api.registerTool({
      name: "robot_status",
      description: "The robot's state: ready, the running move, whether it is at rest, and its last moves.",
      parameters: Type.Object({}),
      async execute() {
        const [status, stop, tasks] = await Promise.all([
          call(base(), "/v1/status"), call(base(), "/v1/stop/status"), call(base(), "/v1/tasks?limit=5"),
        ]);
        const last = (tasks.tasks || []).map((t: Json) => `- ${t.prompt}: ${t.status}${t.message ? ` (${t.message})` : ""}`);
        return text(`${status.label || status.profile}: ${stop.message}.\nLast moves:\n${last.join("\n") || "none"}`,
                    { status, stop, tasks });
      },
    });

    api.registerTool({
      name: "robot_camera",
      description: "A JPEG frame from the robot's head camera, to see what it sees.",
      parameters: Type.Object({}),
      async execute() {
        const r = await fetch(base() + "/v1/cameras/head.jpg", { signal: AbortSignal.timeout(10000) });
        if (!r.ok) throw new Error(`camera: HTTP ${r.status}`);
        const data = Buffer.from(await r.arrayBuffer()).toString("base64");
        return { content: [{ type: "image", data, mimeType: "image/jpeg" }], details: { bytes: data.length } };
      },
    });
  },
});
