import { createUser, expect, mockSupabaseAuth, signIn, test } from "./support/fixtures";

test.describe("role-based access", () => {
  test("hides the admin area from regular users", async ({ page }) => {
    const user = await createUser();
    await mockSupabaseAuth(page, [user]);
    await signIn(page, user);
    await expect(page.getByRole("link", { name: "Users" })).toHaveCount(0);
    await page.goto("/admin/users");
    await expect(page).toHaveURL(/\/dashboard$/);
  });

  test("lets admins manage users and roles", async ({ page }) => {
    const admin = await createUser({ role: "admin", fullName: "Ada Admin" });
    const member = await createUser({ fullName: "Max Member" });
    await mockSupabaseAuth(page, [admin]);
    await signIn(page, admin);

    await page.getByRole("link", { name: "Users" }).click();
    await expect(page).toHaveURL(/\/admin\/users$/);
    await page.getByRole("searchbox").fill(member.email);
    const row = page.getByRole("row").filter({ hasText: member.email });
    await expect(row).toBeVisible();
    await expect(row.getByText("user", { exact: true })).toBeVisible();

    await row.getByRole("button", { name: `Actions for ${member.email}` }).click();
    await page.getByRole("menuitem", { name: "Make admin" }).click();
    await expect(row.getByText("admin", { exact: true })).toBeVisible();
  });
});

test.describe("app shell", () => {
  test("switches to dark mode", async ({ page }) => {
    const user = await createUser();
    await mockSupabaseAuth(page, [user]);
    await signIn(page, user);
    await page.getByRole("button", { name: "Change theme" }).click();
    await page.getByRole("menuitemradio", { name: "Dark" }).click();
    await expect(page.locator("html")).toHaveClass(/dark/);
  });

  test("uses a slide-over menu on small screens", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    const user = await createUser();
    await mockSupabaseAuth(page, [user]);
    await signIn(page, user);
    await page.getByRole("button", { name: "Open menu" }).click();
    await page.getByRole("dialog").getByRole("link", { name: "Projects" }).click();
    await expect(page).toHaveURL(/\/projects$/);
  });
});
