import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  const email = `ag-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.sa`;
  const res = await page.request.post("/api/auth/register", {
    data: { email, password: "correct horse battery", full_name: "Noura", locale: "ar" },
  });
  expect(res.status()).toBe(201);
});

test("describe an agent, create it, test it, edit and publish it", async ({ page }) => {
  await page.goto("/ar/dashboard/agents");
  await expect(page.getByText("لا يوجد وكلاء بعد")).toBeVisible();
  await page.getByRole("link", { name: "وكيل جديد" }).first().click();
  await expect(page).toHaveURL(/\/ar\/dashboard\/builder$/);

  await page
    .getByLabel("ماذا تريد أن يفعل وكيلك؟")
    .fill("وكيل يرد على استفسارات وشكاوى عملاء متجري للعطور في جدة");
  await page.getByRole("button", { name: "جهّز وكيلي" }).click();
  await expect(page.getByLabel("الاسم")).toHaveValue("وكيل خدمة العملاء");
  await expect(page.getByTestId("notice-success")).toContainText("قالب جاهز");

  await page.getByLabel("الاسم").fill("مساعد عطور جدة");
  await page.getByRole("button", { name: "إنشاء الوكيل" }).click();
  await expect(page).toHaveURL(/\/ar\/dashboard\/agents\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("مساعد عطور جدة");
  await expect(page.getByTestId("agent-status")).toHaveText("مسودة");

  // Test chat answers as the agent.
  await page.getByPlaceholder("اكتب رسالة").fill("متى يوصل طلبي؟");
  await page.getByRole("button", { name: "إرسال", exact: true }).click();
  const reply = page.getByTestId("turn-assistant").last();
  await expect(reply).toContainText("مساعد عطور جدة");
  await expect(reply.getByTestId("turn-stats")).toBeVisible();

  // Edit: publish is blocked while there are unsaved changes.
  await page.getByLabel("الشخصية والنبرة").fill("ودود جداً");
  await expect(page.getByText("تغييرات غير محفوظة")).toBeVisible();
  await expect(page.getByRole("button", { name: "نشر" })).toBeDisabled();
  await page.getByRole("button", { name: "حفظ التغييرات" }).click();
  await expect(page.getByText("الإصدار ٢")).toBeVisible();

  await page.getByRole("button", { name: "نشر" }).click();
  await expect(page.getByTestId("agent-status")).toHaveText("منشور");

  // It shows up in the list and on the overview.
  await page.goto("/ar/dashboard/agents");
  await expect(page.getByTestId("agent-list")).toContainText("مساعد عطور جدة");
  await page.goto("/ar/dashboard");
  await expect(page.getByTestId("stats")).toContainText("١");
  await expect(page.getByTestId("activity")).toContainText("تم نشر وكيل");
});

test("start from scratch in English and archive", async ({ page }) => {
  await page.goto("/en/dashboard/builder");
  await page.getByRole("button", { name: "Start from scratch" }).click();
  await page.getByLabel("Name").fill("Invoice Helper");
  await page.getByRole("button", { name: "Add objective" }).click();
  await page.getByLabel("Objectives 1").fill("Explain invoices");
  await page.getByLabel("Instructions").fill("Help the team understand customer invoices clearly.");
  await page.getByLabel("Calculator").check();
  await page.getByRole("button", { name: "Create agent" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Invoice Helper");
  // Role queries skip the builder page, which Next keeps mounted but hidden after navigating.
  await expect(page.getByRole("checkbox", { name: /Calculator/ })).toBeChecked();

  await page.getByRole("button", { name: "Archive" }).click();
  await expect(page.getByTestId("agent-status")).toHaveText("Archived");
  await page.goto("/en/dashboard/agents");
  await expect(page.getByText("No agents yet")).toBeVisible();
  await page.getByLabel("Show archived").check();
  await expect(page.getByTestId("agent-list")).toContainText("Invoice Helper");
});
