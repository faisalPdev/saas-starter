import { createUser, expect, mockSupabaseAuth, test, withDb } from "./support/fixtures";

test.describe("authentication", () => {
  test("redirects anonymous visitors from protected routes to sign-in", async ({ page }) => {
    await mockSupabaseAuth(page);
    await page.goto("/projects");
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  });

  test("validates the registration form", async ({ page }) => {
    await mockSupabaseAuth(page);
    await page.goto("/register");
    await page.getByLabel("Email").fill("not-an-email");
    await page.getByLabel("Password", { exact: true }).fill("short");
    await page.getByLabel("Confirm password").fill("different");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByText("Name is required")).toBeVisible();
    await expect(page.getByText("Enter a valid email address")).toBeVisible();
    await expect(page.getByText("Password must be at least 8 characters")).toBeVisible();
    await expect(page.getByText("Passwords do not match")).toBeVisible();
  });

  test("registers a user and asks them to verify their email", async ({ page }) => {
    await mockSupabaseAuth(page);
    const email = `signup-${Date.now()}@e2e.test`;
    await page.goto("/register");
    await page.getByLabel("Full name").fill("Sam Signup");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password", { exact: true }).fill("Passw0rd!");
    await page.getByLabel("Confirm password").fill("Passw0rd!");
    await page.getByRole("button", { name: "Create account" }).click();

    await expect(page).toHaveURL(/\/verify-email\?email=/);
    await expect(page.getByText(email)).toBeVisible();

    // The database trigger created a profile with the default role.
    const [profile] = await withDb((sql) => sql`select full_name, role from public.profiles where email = ${email}`);
    expect(profile).toEqual({ full_name: "Sam Signup", role: "user" });
  });

  test("rejects wrong credentials, then signs in and out", async ({ page }) => {
    const user = await createUser({ fullName: "Lee Login" });
    await mockSupabaseAuth(page, [user]);

    await page.goto("/login");
    await page.getByLabel("Email").fill(user.email);
    await page.getByLabel("Password").fill("wrong-password1");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByRole("alert")).toContainText("Invalid login credentials");

    await page.getByLabel("Password").fill(user.password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByRole("heading", { name: "Welcome back, Lee" })).toBeVisible();

    await page.getByRole("button", { name: "Account menu" }).click();
    await page.getByRole("menuitem", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login$/);
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login$/);
  });

  test("returns users to the page they originally requested", async ({ page }) => {
    const user = await createUser();
    await mockSupabaseAuth(page, [user]);
    await page.goto("/profile");
    await expect(page).toHaveURL(/\/login$/);
    await page.getByLabel("Email").fill(user.email);
    await page.getByLabel("Password").fill(user.password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/profile$/);
    await expect(page.getByRole("heading", { name: "Profile" })).toBeVisible();
  });
});
