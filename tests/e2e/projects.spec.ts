import { createUser, expect, mockSupabaseAuth, signIn, test } from "./support/fixtures";

test.describe("projects (example CRUD feature)", () => {
  test("creates, searches, edits and deletes projects", async ({ page }) => {
    const user = await createUser();
    await mockSupabaseAuth(page, [user]);
    await signIn(page, user);

    await page.getByRole("link", { name: "Projects" }).click();
    await expect(page.getByText("No projects yet")).toBeVisible();

    for (const name of ["Website redesign", "Mobile app"]) {
      await page.getByRole("button", { name: "New project" }).first().click();
      const dialog = page.getByRole("dialog");
      await dialog.getByLabel("Name").fill(name);
      await dialog.getByRole("button", { name: "Create project" }).click();
      await expect(dialog).toBeHidden();
      await expect(page.getByRole("cell", { name, exact: true })).toBeVisible();
    }

    // Validation runs in the browser before any request.
    await page.getByRole("button", { name: "New project" }).first().click();
    await page.getByRole("dialog").getByRole("button", { name: "Create project" }).click();
    await expect(page.getByRole("dialog").getByText("Name is required")).toBeVisible();
    await page.keyboard.press("Escape");

    // Server-side search, reflected in the URL.
    await page.getByRole("searchbox", { name: "Search projects…" }).fill("mobile");
    await expect(page).toHaveURL(/search=mobile/);
    await expect(page.getByRole("cell", { name: "Website redesign", exact: true })).toBeHidden();
    await expect(page.getByRole("cell", { name: "Mobile app", exact: true })).toBeVisible();

    // Edit
    await page.getByRole("button", { name: "Actions for Mobile app" }).click();
    await page.getByRole("menuitem", { name: "Edit" }).click();
    await page.getByRole("dialog").getByLabel("Name").fill("Mobile app v2");
    await page.getByRole("dialog").getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByRole("cell", { name: "Mobile app v2", exact: true })).toBeVisible();

    // Delete
    await page.getByRole("button", { name: "Actions for Mobile app v2" }).click();
    await page.getByRole("menuitem", { name: "Delete" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
    await expect(page.getByText("No matching projects")).toBeVisible();

    // Dashboard aggregates
    await page.getByRole("link", { name: "Dashboard" }).click();
    await expect(page.getByText("Website redesign")).toBeVisible();
  });

  test("never shows one user's projects to another", async ({ browser }) => {
    const alice = await createUser({ fullName: "Alice" });
    const bob = await createUser({ fullName: "Bob" });

    const aliceContext = await browser.newContext();
    const alicePage = await aliceContext.newPage();
    await mockSupabaseAuth(alicePage, [alice]);
    await signIn(alicePage, alice);
    await alicePage.goto("/projects");
    await alicePage.getByRole("button", { name: "New project" }).first().click();
    await alicePage.getByRole("dialog").getByLabel("Name").fill("Alice private plan");
    await alicePage.getByRole("dialog").getByRole("button", { name: "Create project" }).click();
    await expect(alicePage.getByRole("cell", { name: "Alice private plan", exact: true })).toBeVisible();
    await aliceContext.close();

    const bobContext = await browser.newContext();
    const bobPage = await bobContext.newPage();
    await mockSupabaseAuth(bobPage, [bob]);
    await signIn(bobPage, bob);
    await bobPage.goto("/projects");
    await expect(bobPage.getByText("No projects yet")).toBeVisible();
    await bobContext.close();
  });
});
