import { test, expect } from "@playwright/test";
import type { Page } from "@playwright/test";
const password = "correct-horse-battery";
async function register(page: Page, name: string, email: string, path = "/") {
  await page.goto(path);
  await page
    .getByRole("button", { name: "New to Kinward? Create an account" })
    .click();
  await page.getByLabel("Full name").fill(name);
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Create account →" }).click();
  await expect(
    page.getByRole("heading", { name: "Create a family", exact: true }),
  ).toBeVisible();
}
async function createFamily(page: Page, name: string) {
  await page.getByLabel("Family name", { exact: true }).fill(name);
  await page.getByRole("button", { name: "Create workspace" }).click();
  await expect(
    page.getByRole("heading", { name: "A shared space." }),
  ).toBeVisible();
}
test("owner invites member; member consents; only manager archives records", async ({
  page,
  browser,
}, testInfo) => {
  const suffix = Date.now();
  const ownerEmail = `owner-${suffix}@example.com`,
    memberEmail = `member-${suffix}@example.com`;
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await register(page, "Sanam Demo", ownerEmail);
  await createFamily(page, "Our Family");
  await page.getByRole("button", { name: "Members", exact: true }).click();
  await page.getByLabel("Email address").fill(memberEmail);
  await page
    .getByRole("button", { name: "Create invitation", exact: true })
    .click();
  const code = await page
    .getByLabel("Invitation code", { exact: true })
    .inputValue();
  expect(code).toHaveLength(43);
  const memberContext = await browser.newContext();
  const member = await memberContext.newPage();
  const emailLink = await page
    .getByRole("link", { name: "Open email draft" })
    .getAttribute("href");
  expect(new URL(emailLink!).searchParams.get("body")).toContain(
    `/#invite=${code}`,
  );
  await register(member, "Sam Demo", memberEmail, `/#invite=${code}`);
  await expect(member.getByLabel("Private invitation code")).toHaveValue(code);
  await member
    .getByRole("button", { name: "Join family", exact: true })
    .click();
  await expect(
    member.getByRole("heading", { name: "A shared space." }),
  ).toBeVisible();
  await member.getByRole("button", { name: "Devices", exact: true }).click();
  await member.getByLabel("Device name").fill("Sam’s phone");
  await member.getByRole("checkbox").check();
  await member
    .getByRole("button", { name: "Add device record", exact: true })
    .click();
  await expect(member.getByText("Sam’s phone", { exact: true })).toBeVisible();
  await expect(
    member.getByRole("button", { name: "Archive record" }),
  ).toHaveCount(0);
  member.once("dialog", (d) => d.accept());
  await member
    .getByRole("button", { name: "Withdraw consent", exact: true })
    .click();
  await expect(
    member.getByText("Consent withdrawn", { exact: true }),
  ).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Devices", exact: true }).click();
  await expect(
    page.getByText("Consent withdrawn", { exact: true }),
  ).toBeVisible();
  page.once("dialog", (d) => d.accept());
  await page
    .getByRole("button", { name: "Archive record", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "No devices yet" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Members", exact: true }).click();
  await page.getByLabel("Role for Sam Demo").selectOption("ADMIN");
  await expect(page.getByRole("status")).toContainText("Member role updated.");
  await member.reload();
  await member.getByRole("button", { name: "Members", exact: true }).click();
  await expect(
    member.getByRole("heading", { name: "Invite someone you trust" }),
  ).toBeVisible();
  await expect(member.getByLabel("Family role").locator("option")).toHaveCount(
    1,
  );
  await page.getByRole("button", { name: "Policies", exact: true }).click();
  await page.getByLabel("Policy name").fill("Everyday browsing");
  await page.getByRole("button", { name: "Save policy" }).click();
  await expect(
    page.getByText("Everyday browsing", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Devices", exact: true }).click();
  await page.getByLabel("Device name").fill("My Android phone");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Add device record" }).click();
  await expect(
    page.getByText("My Android phone", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Overview", exact: true }).click();
  await page.screenshot({
    path: testInfo.outputPath("overview-desktop.png"),
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: testInfo.outputPath("overview-mobile.png"),
    fullPage: true,
  });
  await page.getByRole("button", { name: "Activity", exact: true }).click();
  await expect(
    page.getByText("device record archived", { exact: true }),
  ).toBeVisible();
  await member.getByRole("button", { name: "Request to leave" }).click();
  await expect(member.getByText("Leave request pending")).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Members", exact: true }).click();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Approve departure" }).click();
  await expect(page.getByText("Departure approved.")).toBeVisible();
  await member.reload();
  await expect(
    member.getByRole("heading", { name: "Create a family", exact: true }),
  ).toBeVisible();
  expect(errors).toEqual([]);
  await memberContext.close();
});
test("logout invalidates the session and browser stores no authentication tokens", async ({
  page,
  context,
}) => {
  await register(page, "Taylor Demo", `logout-${Date.now()}@example.com`);
  await createFamily(page, "Test household");
  const before = (await context.cookies()).find(
    (c) => c.name === "kinward_session",
  );
  expect(before?.httpOnly).toBe(true);
  expect(before?.sameSite).toBe("Strict");
  expect(
    await page.evaluate(() => ({
      local: localStorage.length,
      session: sessionStorage.length,
    })),
  ).toEqual({ local: 0, session: 0 });
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Welcome back." }),
  ).toBeVisible();
  await context.addCookies([before!]);
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Welcome back." }),
  ).toBeVisible();
});
test("unavailable API produces a recoverable error instead of a false signed-in view", async ({
  page,
}) => {
  await page.route("**/api/v1/auth/me", (route) =>
    route.fulfill({
      status: 503,
      contentType: "application/json",
      body: '{"message":"Backend unavailable"}',
    }),
  );
  await page.goto("/");
  await expect(page.getByRole("alert")).toContainText("Backend unavailable");
  await expect(page.getByRole("button", { name: "Reconnect" })).toBeVisible();
});
