import { expect, test } from "@playwright/test";

const password = "correct horse battery";

test.beforeEach(async ({ page }) => {
  const email = `dash-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.sa`;
  // Register through the page's own context so the session cookie lands in the browser.
  const res = await page.request.post("/api/auth/register", {
    data: { email, password, full_name: "Noura", locale: "ar" },
  });
  expect(res.status()).toBe(201);
});

test("overview shows live stats, recent activity and the quick-create button", async ({ page }) => {
  await page.goto("/ar/dashboard");
  await expect(page.getByTestId("welcome")).toHaveText("أهلًا، Noura");
  await expect(page.getByTestId("stats")).toContainText("إجمالي الوكلاء");
  const activity = page.getByTestId("activity");
  await expect(activity).toContainText("تسجيل دخول");
  await expect(activity).toContainText("تم إنشاء مساحة العمل");

  await page.getByRole("link", { name: "إنشاء وكيل" }).click();
  await expect(page).toHaveURL(/\/ar\/dashboard\/builder$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("منشئ الوكلاء");
});

test("every sidebar section opens", async ({ page, isMobile }) => {
  test.skip(isMobile, "sidebar is a slide-out menu on mobile");
  await page.goto("/en/dashboard");
  for (const name of ["Explore Agents", "My Agents", "Agent Builder", "Try AI", "Automations", "Knowledge Base", "Integrations", "Analytics", "Settings"]) {
    await page.getByRole("navigation").getByRole("link", { name }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
    await expect(page.getByRole("navigation").getByRole("link", { name })).toHaveAttribute("aria-current", "page");
  }
});

test("settings: change name, language and theme", async ({ page }) => {
  await page.goto("/ar/dashboard/settings");
  await page.getByLabel("الاسم الكامل").fill("Noura A");
  await page.getByRole("combobox", { name: "اللغة" }).selectOption("en");
  await page.getByRole("combobox", { name: "المظهر" }).selectOption("dark");
  await page.getByRole("button", { name: "حفظ التغييرات" }).click();

  await expect(page).toHaveURL(/\/en\/dashboard\/settings$/);
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  await expect(page.locator("html")).toHaveClass(/dark/);
  await expect(page.getByLabel("Full name")).toHaveValue("Noura A");

  await page.goto("/en/dashboard");
  await expect(page.getByTestId("activity")).toContainText("Profile updated");
});

test("settings: wrong current password is rejected", async ({ page }) => {
  await page.goto("/en/dashboard/settings");
  await page.getByLabel("Current password").fill("not it at all");
  await page.getByLabel("New password").fill("another passphrase");
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(page.getByTestId("notice-error")).toHaveText("Current password is incorrect.");
});
