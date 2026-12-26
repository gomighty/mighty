import { type DevRenderFunction, getFixture } from "@tests/fixture";
import { getContentFromMatchingTags } from "@tests/utils";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";

describe("dev partytown fixture", () => {
  let render: DevRenderFunction;
  let stop: () => Promise<void>;

  let fixture: ReturnType<typeof getFixture>;

  beforeEach(async () => {
    fixture = getFixture("dev/partytown");
    ({ render, stop } = await fixture.startDevServer());
  });

  afterEach(async () => {
    await stop();
  });

  it("can render a page with partytown", async () => {
    const response = await render({
      page: "basic",
      partial: false,
    });

    expect(response.status).toBe(200);

    const scripts = getContentFromMatchingTags({
      html: response.content,
      tag: "script",
      fragment: false,
    });
    expect(scripts.toSorted()).toEqual(["", expect.stringMatching(/partytown/)]);
  });
});
