import { expect, test } from "@playwright/test";

const password = "correct horse battery";
const uniqueEmail = (tag: string) =>
  `${tag}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.sa`;

test("Arabic sign-up lands on the dashboard, then log out and back in", async ({ page }) => {
  const email = uniqueEmail("ar");

  await page.goto("/ar");
  await page.getByRole("link", { name: "ابدأ الآن" }).click();
  await expect(page).toHaveURL(/\/ar\/signup$/);
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");

  await page.getByLabel("الاسم الكامل").fill("سارة القحطاني");
  await page.getByLabel("البريد الإلكتروني").fill(email);
  await page.getByLabel("كلمة المرور").fill(password);
  await page.getByRole("button", { name: "إنشاء الحساب" }).click();

  await expect(page).toHaveURL(/\/ar\/dashboard$/);
  await expect(page.getByTestId("welcome")).toHaveText("أهلًا، سارة القحطاني");
  await expect(page.getByText("يرجى تأكيد بريدك الإلكتروني")).toBeVisible();

  await page.getByRole("button", { name: "تسجيل الخروج" }).click();
  await expect(page).toHaveURL(/\/ar\/login$/);

  await page.getByLabel("البريد الإلكتروني").fill(email);
  await page.getByLabel("كلمة المرور").fill(password);
  await page.getByRole("button", { name: "تسجيل الدخول" }).click();
  await expect(page).toHaveURL(/\/ar\/dashboard$/);
});

test("guests are sent to log in and returned afterwards; wrong password shows an error", async ({
  page,
  request,
}) => {
  const email = uniqueEmail("en");
  const res = await request.post("/api/auth/register", {
    data: { email, password, full_name: "Omar", locale: "en" },
  });
  expect(res.status()).toBe(201);

  await page.goto("/en/dashboard");
  await expect(page).toHaveURL(/\/en\/login\?next=%2Fen%2Fdashboard$/);

  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("not the password");
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByTestId("notice-error")).toHaveText("Incorrect email or password.");

  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/en\/dashboard$/);
  await expect(page.getByTestId("welcome")).toHaveText("Welcome, Omar");
});

test("duplicate email is reported in the user's language", async ({ page, request }) => {
  const email = uniqueEmail("dup");
  await request.post("/api/auth/register", { data: { email, password, full_name: "X" } });

  await page.goto("/ar/signup");
  await page.getByLabel("الاسم الكامل").fill("خالد");
  await page.getByLabel("البريد الإلكتروني").fill(email);
  await page.getByLabel("كلمة المرور").fill(password);
  await page.getByRole("button", { name: "إنشاء الحساب" }).click();
  await expect(page.getByTestId("notice-error")).toHaveText("يوجد حساب بهذا البريد الإلكتروني بالفعل.");
});
