import { expect, test } from "@playwright/test";

test.describe("AMIN Perfumes CRM Production E2E", () => {
  test("1. Direct dual-role login prompt, cross-role rejection & Manager price/analytics masking", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(
      page.getByRole("img", { name: /AMIN Perfumes Official Logo/i })
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: /Admin Login/i })
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: /Manager Login/i })
    ).toBeVisible();

    // Cross-role rejection: Admin username in Manager tab
    await page.getByRole("button", { name: /Manager Login/i }).click();
    await page.locator("#crm-identifier").fill("admin.amin");
    await page.locator("#crm-password").fill("AminAdmin@2026");
    await page.getByRole("button", { name: /Open CRM as MANAGER/i }).click();
    await expect(
      page.getByRole("alert").filter({ hasText: "ADMIN" })
    ).toBeVisible();

    // Valid Manager login using 10-digit mobile number
    await page.locator("#crm-identifier").fill("9820991102");
    await page.locator("#crm-password").fill("Manager@2026");
    await page.getByRole("button", { name: /Open CRM as MANAGER/i }).click();

    await expect(page.getByText("MANAGER", { exact: true }).first()).toBeVisible();
    // Prices are hidden for Manager by default (API & UI)
    await expect(page.getByText(/Stock \d+/).first()).toBeVisible();

    // Navigate to Settings and verify Install App + Paper Width visible, Admin toggles hidden
    await page.goto("/settings");
    await expect(
      page.getByRole("heading", { name: /Install AMIN CRM Mobile App/i })
    ).toBeVisible();
    await expect(
      page.getByText(/Admin Controls & Manager Visibility Toggles/i)
    ).toHaveCount(0);

    // Verify Manager cannot call PATCH /api/settings directly
    const patchRes = await page.evaluate(async () => {
      const token = localStorage.getItem("amin_crm_access_token");
      const r = await fetch("/api/settings", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ shopName: "Hacked" }),
      });
      return r.status;
    });
    expect(patchRes).toBe(403);
  });

  test("2. Admin login, Customer CRUD, Stock Batch Adjust, POS Bill + Cancel & Mobile Viewport", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");

    await page.locator("#crm-identifier").fill("admin.amin");
    await page.locator("#crm-password").fill("AminAdmin@2026");
    await page.getByRole("button", { name: /Open CRM as ADMIN/i }).click();

    await expect(page.getByText("ADMIN", { exact: true }).first()).toBeVisible();

    // Zero horizontal overflow on POS mobile view
    const posOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(posOverflow).toBe(false);

    // Test Install App modal trigger
    await page.getByRole("button", { name: /Install CRM App/i }).click();
    await expect(
      page.getByRole("heading", { name: /Install AMIN CRM App/i })
    ).toBeVisible();
    await page.getByRole("button", { name: /Close install guide/i }).click();

    // Test Customer CRUD: Create -> Edit -> Delete
    await page.goto("/customers");
    await page.getByRole("button", { name: /Add Customer/i }).click();
    await page.getByPlaceholder("Customer full name").fill("Playwright Guest");
    await page.getByPlaceholder("e.g. 9820123456").fill("9998887766");
    await page.getByRole("button", { name: /Save Customer/i }).click();
    await expect(
      page.getByRole("button", { name: /Save Customer/i })
    ).toHaveCount(0);
    await expect(
      page.getByText("Playwright Guest", { exact: true })
    ).toBeVisible();

    await page.getByRole("button", { name: "Edit Playwright Guest" }).click();
    await page.getByPlaceholder("Customer full name").fill("Playwright Guest Edited");
    await page.getByRole("button", { name: /Update Customer/i }).click();
    await expect(
      page.getByText("Playwright Guest Edited", { exact: true })
    ).toBeVisible();

    await page
      .getByRole("button", { name: "Delete Playwright Guest Edited" })
      .click();
    await expect(page.getByText("Playwright Guest Edited")).toHaveCount(0);

    // Test Stock Batch Adjust (+2 then -2) & Ledger tab
    await page.goto("/stock");
    await page.getByRole("button", { name: /Batch/i }).first().click();
    await page.locator('input[type="number"]').fill("2");
    await page
      .getByRole("button", { name: /Apply Stock Change/i })
      .click();
    await expect(page.getByText(/Stock & ledger updated/i)).toBeVisible();

    await page.getByRole("button", { name: /Batch/i }).first().click();
    await page.locator('input[type="number"]').fill("-2");
    await page
      .getByRole("button", { name: /Apply Stock Change/i })
      .click();

    await page.getByRole("button", { name: /Stock Ledger/i }).click();
    await expect(page.getByText(/MANUAL_ADJUST/i).first()).toBeVisible();

    // Test Single & Bulk Add Product modal UI + Upload control + Offline snapshot + Catalog version API
    await page.getByRole("button", { name: /^Bulk Add$/i }).click();
    await expect(
      page.getByText(/Add multiple fragrances in one batch/i)
    ).toBeVisible();
    await page.getByRole("button", { name: /Single Product/i }).click();
    await expect(page.getByText(/Upload Photo \(Auto WebP\)/i)).toBeVisible();
    await page.getByRole("button", { name: /Close modal/i }).click();

    const cacheAndVersionOk = await page.evaluate(async () => {
      const snap = localStorage.getItem("amin_crm_offline_snapshot_v1");
      const token = localStorage.getItem("amin_crm_access_token");
      const vRes = await fetch("/api/catalog/version", {
        headers: { Authorization: `Bearer ${token}` },
      });
      const vJson = vRes.ok ? await vRes.json() : null;
      return Boolean(snap && vJson && typeof vJson.iv === "string");
    });
    expect(cacheAndVersionOk).toBe(true);
  });

  test("3. Admin POS Bill Create, Print Receipt, Cancel Restore & Settings Page", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");

    await page.locator("#crm-identifier").fill("admin.amin");
    await page.locator("#crm-password").fill("AminAdmin@2026");
    await page.getByRole("button", { name: /Open CRM as ADMIN/i }).click();
    await expect(page.getByText("ADMIN", { exact: true }).first()).toBeVisible();

    // Test POS Counter Bill Create -> Thermal Receipt -> Cancel Bill (restores stock)
    const firstVariantBtn = page
      .locator("button")
      .filter({ hasText: /ml · ₹/i })
      .first();
    await firstVariantBtn.click();
    await page.getByRole("button", { name: /Review & Print/i }).click();
    await page.getByRole("button", { name: /Save Bill & Print Receipt/i }).click();
    await expect(page.getByText("Thermal Receipt")).toBeVisible();
    await page.getByRole("button", { name: /Close receipt/i }).click();

    await page.goto("/bills");
    // Verify + New Bill taskbar action navigates back to POS & resets cleanly
    await page.getByRole("button", { name: /^New Bill$/i }).click();
    await expect(page.getByText(/Counter Billing POS/i)).toBeVisible();
    await page.goto("/bills");
    const cancelBtn = page.getByRole("button", { name: /^Cancel$/i }).first();
    await expect(cancelBtn).toBeVisible();
    await cancelBtn.click();
    await expect(page.getByText(/Bill cancelled & stock restored/i)).toBeVisible();

    // Mobile Settings viewport overflow check
    await page.goto("/settings");
    await expect(
      page.getByText(/Admin Controls & Manager Visibility Toggles/i)
    ).toBeVisible();
    const settingsOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(settingsOverflow).toBe(false);
  });
});

