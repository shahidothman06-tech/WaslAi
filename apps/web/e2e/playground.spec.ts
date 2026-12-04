import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  const email = `pg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.sa`;
  const res = await page.request.post("/api/auth/register", {
    data: { email, password: "correct horse battery", full_name: "Noura", locale: "ar" },
  });
  expect(res.status()).toBe(201);
});

test("chat with the free test model in Arabic, see cost and usage", async ({ page }) => {
  await page.goto("/ar/dashboard/playground");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("جرّب الذكاء الاصطناعي");
  await expect(page.getByTestId("test-model-banner")).toBeVisible();
  await expect(page.getByRole("combobox", { name: "النموذج" })).toHaveValue("test:echo");

  await page.getByPlaceholder("اكتب رسالة").fill("اكتب لي تغريدة عن القهوة السعودية");
  await page.getByRole("button", { name: "إرسال", exact: true }).click();

  const reply = page.getByTestId("turn-assistant").last();
  await expect(reply).toContainText("نموذج الاختبار المجاني");
  await expect(reply.getByTestId("turn-stats")).toContainText("US$");
  await expect(page.getByTestId("usage-calls")).toHaveText("١");

  // Second turn keeps the history and is counted too.
  await page.getByPlaceholder("اكتب رسالة").fill("Now in English please");
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("turn-assistant").last()).toContainText("message 2");
  await expect(page.getByTestId("usage-calls")).toHaveText("٢");
});
