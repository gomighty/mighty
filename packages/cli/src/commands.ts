import { spawn } from "node:child_process";
import { once } from "node:events";
import { connect, createServer, type Server } from "node:net";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";

export type Command = [string, ...string[]];
export type Process = { command: Command; readyPort?: number; reservation?: Server };

// Keep the public port reserved while the native backend compiles and starts.
export async function reservePort(port = 0, strict = false): Promise<Server> {
  const server = createServer((connection) => connection.destroy());
  server.listen(port, "127.0.0.1");
  try {
    await once(server, "listening");
  } catch (error) {
    if (!(error instanceof Error && "code" in error && error.code === "EADDRINUSE") || !port)
      throw error;
    if (strict) throw new Error(`Port ${port} is in use.`, { cause: error });
    if (port === 65535)
      throw new Error("Port 65535 is in use. Choose a lower port with --port.", { cause: error });
    return reservePort(port + 1);
  }
  return server;
}

export function portNumber(server: Server) {
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Expected a TCP port");
  return address.port;
}

export async function freePort(port = 0) {
  await using server = await reservePort(port, true);
  return portNumber(server);
}

async function waitUntilListening(port: number, signal: AbortSignal): Promise<void> {
  const socket = connect(port, "127.0.0.1");
  try {
    await once(socket, "connect", { signal });
    socket.end();
  } catch (error) {
    if (!(error instanceof Error && "code" in error && error.code === "ECONNREFUSED")) throw error;
    await delay(100, undefined, { signal });
    return waitUntilListening(port, signal);
  }
}

export function run(command: Command, cwd = ".") {
  return supervise([{ command }], {}, cwd);
}

// Bring dependencies up first. Stop the entire process group when any member exits.
export async function supervise(processes: Process[], env: NodeJS.ProcessEnv, cwd = ".") {
  const group = process.platform !== "win32";
  const abort = new AbortController();
  const children = new Set<ReturnType<typeof spawn>>();
  function stop() {
    if (abort.signal.aborted) return;
    abort.abort();
    for (const child of children) {
      if (!child.pid) continue;
      if (group) process.kill(-child.pid, "SIGTERM");
      else child.kill();
    }
  }
  const finished = Promise.withResolvers<void>();
  function cancel(signal: NodeJS.Signals) {
    finished.reject(new Error(`Cancelled by ${signal}`));
    process.exitCode = signal === "SIGINT" ? 130 : 143;
  }
  process.on("SIGINT", cancel);
  process.on("SIGTERM", cancel);
  async function launch(index: number): Promise<void> {
    const task = processes[index];
    if (!task || abort.signal.aborted) return;
    const [file, ...args] = task.command;
    task.reservation?.close();
    const child = spawn(file, args, {
      cwd,
      detached: group,
      stdio: "inherit",
      env: {
        ...process.env,
        PATH: path.resolve("node_modules/.bin") + path.delimiter + process.env.PATH,
        ...env,
      },
    });
    children.add(child);
    child.once("error", (error) => {
      children.delete(child);
      finished.reject(error);
    });
    child.once("exit", (code, signal) => {
      children.delete(child);
      if (!abort.signal.aborted && code !== 0)
        finished.reject(new Error(`${file} exited with ${signal ?? code}`));
      else finished.resolve();
    });
    if (task.readyPort) await waitUntilListening(task.readyPort, abort.signal);
    return launch(index + 1);
  }
  try {
    void launch(0).catch((error) => {
      if (!abort.signal.aborted) finished.reject(error);
    });
    await finished.promise;
  } finally {
    stop();
    await Promise.all(Array.from(children, (child) => once(child, "exit")));
    process.off("SIGINT", cancel);
    process.off("SIGTERM", cancel);
  }
}
