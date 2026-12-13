import { readFile } from "node:fs/promises";
import path from "node:path";

import { Hono } from "hono";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";

import { mighty } from "@/index";

import { runCli } from "../src/cli/run";
import { getFixture } from "./fixture";

describe("cli", () => {
  let fixture: ReturnType<typeof getFixture>;

  beforeEach(() => {
    fixture = getFixture("basic");
  });

  afterEach(async () => {
    await fixture.clean();
  });

  it("shows help with --help flag", async () => {
    await expect(runCli(["--help"])).rejects.toThrow("Usage: mighty-hono");
  });

  it("shows help with -h flag", async () => {
    await expect(runCli(["-h"])).rejects.toThrow("Usage: mighty-hono");
  });

  it("rejects a missing --root value", async () => {
    await expect(runCli(["build", "--root"])).rejects.toThrow(
      "Option '--root <value>' argument missing",
    );
  });

  it("builds the fixture when --root is provided before the command", async () => {
    await expect(runCli(["--root", fixture.fixtureRoot, "build"])).resolves.toBe(undefined);

    const output = await readFile(
      path.join(fixture.fixtureRoot, "dist", "client", "index.html"),
      "utf-8",
    );

    expect(output).toBe("<!DOCTYPE html><p>Hello World!</p>");

    const root = path.relative(process.cwd(), fixture.fixtureRoot);
    const app = new Hono()
      .use(mighty({ mode: "production", config: { root } }))
      .get("/", (c) => c.render({ component: "index" }));
    expect((await app.request("/")).headers.get("location")).toBe("/index.html");
  });
});
