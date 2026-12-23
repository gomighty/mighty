import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";

assert.ok(process.env.MIGHTY_TEST_ORIGIN, "Set MIGHTY_TEST_ORIGIN to the running starter");
const { origin } = new URL(process.env.MIGHTY_TEST_ORIGIN);

function account() {
  return {
    email: `starter-${randomUUID()}@example.com`,
    name: "Alex Rivera",
    password: randomUUID(),
  };
}

function form(html, action) {
  const match = [...html.matchAll(/<form\b[^>]*>[\s\S]*?<\/form>/gi)].find(([markup]) =>
    markup.includes(`action="${action}"`),
  );
  assert.ok(match, `Missing form for ${action}`);
  return match[0];
}

function token(html, action) {
  const input = form(html, action).match(/<input\b[^>]*\bname="_token"[^>]*>/i)?.[0];
  const value = input?.match(/\bvalue="([^"]+)"/)?.[1];
  assert.ok(value, `Missing CSRF token for ${action}`);
  return value;
}

function redirected(response, destination) {
  assert.ok(
    [302, 303].includes(response.status),
    `Expected redirect to ${destination}, received ${response.status}`,
  );
  const location = response.headers.get("location");
  assert.ok(location, "Missing redirect location");
  const target = new URL(location, origin);
  assert.equal(target.origin, origin);
  assert.equal(target.pathname, destination);
}

// Keep redirects manual so each response can rotate cookies, including duplicate Set-Cookie names.
class Browser {
  cookies = new Map();

  snapshot() {
    const copy = new Browser();
    copy.cookies = new Map(this.cookies);
    return copy;
  }

  async request(path, fields, from) {
    const headers = new Headers();
    if (this.cookies.size) headers.set("cookie", [...this.cookies.values()].join("; "));
    if (fields) {
      headers.set("origin", origin);
      headers.set("referer", origin + from);
    }
    const response = await fetch(origin + path, {
      method: fields ? "POST" : "GET",
      headers,
      body: fields && new URLSearchParams(fields),
      redirect: "manual",
      signal: AbortSignal.timeout(30_000),
    });
    for (const cookie of response.headers.getSetCookie()) {
      const pair = cookie.split(";", 1)[0];
      const name = pair.slice(0, pair.indexOf("="));
      if (pair === name + "=" || /;\s*max-age=0\b/i.test(cookie)) this.cookies.delete(name);
      else this.cookies.set(name, pair);
    }
    return { status: response.status, headers: response.headers, html: await response.text() };
  }

  async page(path) {
    const response = await this.request(path);
    assert.equal(response.status, 200, `GET ${path}`);
    assert.match(response.headers.get("cache-control") ?? "", /no-store/i, `GET ${path}`);
    assert.match(
      response.html,
      /name="astro-view-transitions-enabled"/,
      `Missing ClientRouter on ${path}`,
    );
    return response.html;
  }

  async submit(from, action, fields, destination) {
    const html = await this.page(from);
    const response = await this.request(action, { ...fields, _token: token(html, action) }, from);
    redirected(response, destination);
  }

  async rejected(path, fields, action = path) {
    const html = await this.page(path);
    const response = await this.request(action, { ...fields, _token: token(html, action) }, path);
    let result;
    if (response.headers.has("location")) {
      redirected(response, path);
      result = await this.page(path);
    } else {
      assert.ok(response.status < 500, `POST ${path} returned ${response.status}`);
      result = response.html;
    }
    form(result, action);
    assert.ok(
      /role="alert"|aria-invalid="true"/i.test(result),
      `Missing validation feedback on ${path}`,
    );
    assert.ok(!result.includes(fields.password), "A password was echoed in the response");
    if (fields.current_password)
      assert.ok(!result.includes(fields.current_password), "The current password was echoed");
    if (fields.password_confirmation) {
      assert.ok(!result.includes(fields.password_confirmation), "The confirmation was echoed");
    }
  }

  async register(user = account()) {
    await this.submit(
      "/register",
      "/register",
      { ...user, password_confirmation: user.password },
      "/dashboard",
    );
    const html = await this.page("/dashboard");
    form(html, "/tasks");
    assert.ok(!html.includes('action="/tasks/'), "New accounts should start without tasks");
  }

  async tryAnotherUsersTask(action) {
    const page = await this.page("/dashboard");
    const response = await this.request(action, { _token: token(page, "/tasks") }, "/dashboard");
    if (![403, 404].includes(response.status)) redirected(response, "/dashboard");
  }
}

test("guests must sign in and registration requires a matching password confirmation", async () => {
  const guest = new Browser();
  await guest.page("/");
  redirected(await guest.request("/dashboard"), "/login");
  redirected(await guest.request("/settings"), "/login");

  const user = account();
  await guest.rejected("/register", { ...user, password_confirmation: randomUUID() });
  redirected(await guest.request("/dashboard"), "/login");
  await guest.rejected("/register", {
    ...user,
    password: "too short",
    password_confirmation: "too short",
  });
  await guest.register(user);
  const duplicate = new Browser();
  await duplicate.rejected("/register", { ...user, password_confirmation: user.password });
  redirected(await duplicate.request("/dashboard"), "/login");
  redirected(await guest.request("/login"), "/dashboard");
});

test("tasks require a CSRF token and can only be viewed or changed by their owner", async () => {
  const owner = new Browser();
  await owner.register();
  const title = `Review ${randomUUID()}`;
  const forged = await owner.request("/tasks", { title, _token: "invalid" }, "/dashboard");
  assert.ok([403, 419].includes(forged.status), `Invalid CSRF token returned ${forged.status}`);
  assert.ok(!(await owner.page("/dashboard")).includes(title), "Invalid CSRF token created a task");

  await owner.submit("/dashboard", "/tasks", { title }, "/dashboard");
  const dashboard = await owner.page("/dashboard");
  assert.ok(dashboard.includes(title), "The new task was not rendered");
  const toggle = dashboard.match(/action="(\/tasks\/\d+\/toggle)"/)?.[1];
  assert.ok(toggle, "Missing task toggle");
  const remove = toggle.replace(/toggle$/, "delete");
  assert.ok(
    form(dashboard, toggle).includes('aria-pressed="false"'),
    "New task is already complete",
  );

  const other = new Browser();
  await other.register();
  const otherPage = await other.page("/dashboard");
  assert.ok(!otherPage.includes(title), "Another account can read a private task");
  await other.tryAnotherUsersTask(toggle);
  await other.tryAnotherUsersTask(remove);
  const unchanged = await owner.page("/dashboard");
  assert.ok(
    form(unchanged, toggle).includes('aria-pressed="false"'),
    "Another account changed a task",
  );

  await owner.submit("/dashboard", toggle, {}, "/dashboard");
  const complete = await owner.page("/dashboard");
  assert.ok(
    form(complete, toggle).includes('aria-pressed="true"'),
    "Task completion was not saved",
  );
  await owner.submit("/dashboard", remove, {}, "/dashboard");
  assert.ok(!(await owner.page("/dashboard")).includes(title), "Deleted task is still visible");
});

test("settings persist, logout revokes the session, and only the new password works", async () => {
  const user = account();
  const member = new Browser();
  await member.register(user);
  const name = "Jordan Parker";
  await member.submit("/settings", "/settings/profile", { name }, "/settings");
  assert.ok((await member.page("/settings")).includes(name), "Display name was not updated");

  const password = randomUUID();
  await member.rejected(
    "/settings",
    {
      current_password: randomUUID(),
      password,
      password_confirmation: password,
    },
    "/settings/password",
  );
  await member.submit(
    "/settings",
    "/settings/password",
    {
      current_password: user.password,
      password,
      password_confirmation: password,
    },
    "/settings",
  );

  const dashboard = await member.page("/dashboard");
  const replay = member.snapshot();
  redirected(
    await member.request("/logout", { _token: token(dashboard, "/logout") }, "/dashboard"),
    "/",
  );
  redirected(await member.request("/dashboard"), "/login");
  redirected(await replay.request("/dashboard"), "/login");

  await member.rejected("/login", { email: user.email, password: user.password });
  await member.submit("/login", "/login", { email: user.email, password }, "/dashboard");
  assert.ok(
    (await member.page("/settings")).includes(name),
    "Display name did not persist after login",
  );
});
