import { expect, test, type Page } from "@playwright/test";

const TECHNICAL_WORDS_REGEX =
  /\b(Supabase|PostgreSQL|Postgres|Cloudflare|Vercel|Firebase|GitHub)\b/i;

async function assertNoTechnicalWords(page: Page) {
  const bodyText = await page.locator("body").innerText();
  expect(bodyText).not.toMatch(TECHNICAL_WORDS_REGEX);
}

test.describe("AMIN Perfumes CRM Production E2E", () => {
  test("1. Direct dual-role login prompt, cross-role rejection & Manager masking", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(
      page.getByRole("img", { name: /AMIN Perfumes Official Logo/i })
    ).toBeVisible();
    await expect(page.getByText(/The Scent of Trust/i)).toBeVisible();
    await expect(page.getByText(/Boutique/i)).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: /Admin Login/i })
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: /Manager Login/i })
    ).toBeVisible();
    await assertNoTechnicalWords(page);

    // Cross-role rejection: Admin username in Manager tab
    await page.getByRole("button", { name: /Manager Login/i }).click();
    await page.locator("#crm-identifier").fill("admin.amin");
    await page.locator("#crm-password").fill("AminAdmin@2026");
    await page.getByRole("button", { name: /SIGN IN AS MANAGER/i }).click();
    await expect(
      page.getByRole("alert").filter({ hasText: "ADMIN" })
    ).toBeVisible();

    // Valid Manager login using 10-digit mobile number
    await page.locator("#crm-identifier").fill("9820991102");
    await page.locator("#crm-password").fill("Manager@2026");
    await page.getByRole("button", { name: /SIGN IN AS MANAGER/i }).click();

    await expect(page.getByText("MANAGER", { exact: true }).first()).toBeVisible();

    // Focus search dropdown and verify prices are hidden for Manager
    const searchInput = page.getByPlaceholder(
      /Search perfume, attar, or SKU to select/i
    );
    await searchInput.click();
    const variantBtn = page
      .locator("button")
      .filter({ hasText: /^\d+ml/ })
      .first();
    await expect(variantBtn).toBeVisible();
    await expect(variantBtn).not.toContainText("₹");

    // Navigate to Settings and verify Install App + Paper Width visible, Admin toggles hidden
    await page.goto("/settings");
    await expect(
      page.getByRole("heading", { name: /Install AMIN CRM Mobile App/i })
    ).toBeVisible();
    await expect(
      page.getByText(/Admin Controls & Manager Visibility Toggles/i)
    ).toHaveCount(0);
    await expect(
      page.getByText(/Owner & Manager Credentials/i)
    ).toHaveCount(0);
    await assertNoTechnicalWords(page);

    // Direct /dashboard access when canViewAnalytics is false shows restricted lock card
    await page.goto("/dashboard");
    await expect(page.getByText(/Analytics Restricted/i)).toBeVisible();

    // Verify Manager cannot call PATCH /api/settings, GET /api/staff, or GET /api/analytics/summary directly
    const forbiddenStatuses = await page.evaluate(async () => {
      const token = localStorage.getItem("amin_crm_access_token");
      const r1 = await fetch("/api/settings", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ shopName: "Hacked" }),
      });
      const r2 = await fetch("/api/staff", {
        headers: { Authorization: `Bearer ${token}` },
      });
      const r3 = await fetch("/api/analytics/summary", {
        headers: { Authorization: `Bearer ${token}` },
      });
      return [r1.status, r2.status, r3.status];
    });
    expect(forbiddenStatuses).toEqual([403, 403, 403]);
  });

  test("2. Admin login, Customer Title-Case CRUD, Stock Edit ML Modal, Analytics Filters & Mobile Viewport", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");

    await page.locator("#crm-identifier").fill("admin.amin");
    await page.locator("#crm-password").fill("AminAdmin@2026");
    await page.getByRole("button", { name: /SIGN IN AS ADMIN/i }).click();

    await expect(page.getByText(/• ADMIN/i).first()).toBeVisible();

    // Clean blank POS initial state until Search is opened
    await expect(page.getByText(/Ready for a New Bill/i)).toBeVisible();

    // Customer Name auto Title-Case on POS
    const posNameInput = page.getByPlaceholder("Customer Name");
    await posNameInput.fill("rahul sharma");
    await expect(posNameInput).toHaveValue("Rahul Sharma");

    // Zero horizontal overflow on POS mobile view
    const posOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(posOverflow).toBe(false);
    await assertNoTechnicalWords(page);

    // Test Install App modal trigger
    await page.getByRole("button", { name: /Install CRM App/i }).click();
    await expect(
      page.getByRole("heading", { name: /Install AMIN CRM App/i })
    ).toBeVisible();
    await page.getByRole("button", { name: /Close install guide/i }).click();

    // Test Customer CRUD with Title Case: Create -> Edit -> Delete
    await page.goto("/customers");
    await assertNoTechnicalWords(page);
    await page.getByRole("button", { name: /Add Customer/i }).click();
    const modalNameInput = page.getByPlaceholder("Customer Full Name");
    await modalNameInput.fill("playwright guest");
    await expect(modalNameInput).toHaveValue("Playwright Guest");
    await page.getByPlaceholder("e.g. 9820123456").fill("9998887766");
    await page.getByRole("button", { name: /Save Customer/i }).click();
    await expect(
      page.getByRole("button", { name: /Save Customer/i })
    ).toHaveCount(0);
    await expect(
      page.getByText("Playwright Guest", { exact: true })
    ).toBeVisible();

    await page.getByRole("button", { name: "Edit Playwright Guest" }).click();
    await modalNameInput.fill("playwright guest edited");
    await expect(modalNameInput).toHaveValue("Playwright Guest Edited");
    await page.getByRole("button", { name: /Update Customer/i }).click();
    await expect(
      page.getByText("Playwright Guest Edited", { exact: true })
    ).toBeVisible();

    await page
      .getByRole("button", { name: "Delete Playwright Guest Edited" })
      .click();
    await expect(page.getByText("Playwright Guest Edited")).toHaveCount(0);

    // Test Stock ML Edit Modal (and verify ZERO accidental inline +/- buttons)
    await page.goto("/stock");
    await assertNoTechnicalWords(page);
    await expect(
      page.getByRole("button", { name: /Decrease stock by 1/i })
    ).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: /Increase stock by 1/i })
    ).toHaveCount(0);
    // Verify pure ml/L units only (NO pcs left)
    await expect(page.getByText(/pcs left/i)).toHaveCount(0);
    await expect(page.getByText(/ml available/i).first()).toBeVisible();
    await expect(page.getByText(/-\d+ ml \/ sale/i).first()).toBeVisible();

    // Verify Inventory filter tabs: All Items -> Attars -> Perfumes -> Products / Items -> Low Stock Only -> Attars (never stuck blank)
    await page.getByRole("button", { name: /^Attars \(ML\)$/i }).click();
    await expect(page.getByText(/ml available/i).first()).toBeVisible();
    await page.getByRole("button", { name: /^Perfumes \(Bottles\)$/i }).click();
    await page.getByRole("button", { name: /^Products \/ Items \(Pcs\)$/i }).click();
    await page.getByRole("button", { name: /^Low Stock Only$/i }).click();
    const lowStockHasCardsOrEmpty =
      (await page.getByText(/available/i).count()) > 0 ||
      (await page.getByText(/No Low Stock Items Right Now/i).count()) > 0;
    expect(lowStockHasCardsOrEmpty).toBe(true);
    await page.getByRole("button", { name: /^Attars \(ML\)$/i }).click();
    await expect(page.getByText(/ml available/i).first()).toBeVisible();
    await page.getByRole("button", { name: /^All Items$/i }).click();

    await page.getByRole("button", { name: /Edit Stock/i }).first().click();
    await page.locator('input[type="number"]').fill("15");
    await page.getByRole("button", { name: /Save Stock Update/i }).click();
    await expect(page.getByText(/Stock & ledger updated/i)).toBeVisible();

    await page.getByRole("button", { name: /Edit Stock/i }).first().click();
    await page.locator('input[type="number"]').fill("-15");
    await page.getByRole("button", { name: /Save Stock Update/i }).click();

    await page.getByRole("button", { name: /Stock Ledger/i }).click();
    await expect(page.getByText(/MANUAL_ADJUST/i).first()).toBeVisible();

    // Test Single & Bulk Add Product modals (Attar ML Pool + Perfume Bottles + Items Pieces, Camera + Upload Photo)
    await page.getByRole("button", { name: /^Bulk Add$/i }).click();
    await expect(page.getByText(/Bulk Section:/i)).toBeVisible();
    await page.getByRole("button", { name: /^Perfumes \(Bottles\)$/i }).last().click();
    await expect(page.getByText(/50ml Bottle/i).first()).toBeVisible();
    await expect(page.getByText(/100ml Bottle/i).first()).toBeVisible();
    await expect(page.getByText(/200ml Bottle/i).first()).toBeVisible();
    await page.getByRole("button", { name: /^Items \(Pieces\)$/i }).last().click();
    await expect(page.getByPlaceholder(/Quantity \(Pieces\)/i).first()).toBeVisible();
    await page.getByRole("button", { name: /^Single$/i }).click();
    await expect(page.getByText(/Upload Photo/i)).toBeVisible();
    await expect(page.getByText(/^Camera$/i)).toBeVisible();
    await expect(page.locator('input[capture="environment"]').first()).toBeAttached();
    await expect(page.getByText(/compress/i)).toHaveCount(0);
    await expect(page.getByText(/Attar \(Liters \/ ML Pool\)/i)).toBeVisible();
    await page.getByRole("button", { name: /Perfume \(Per-Bottle Qty\)/i }).click();
    await expect(page.getByText(/Stock Pool \(ml\)/i)).toHaveCount(0);
    await expect(
      page.getByText(/Bottle Sizes, Prices & Pieces \(50ml \/ 100ml \/ 200ml\)/i)
    ).toBeVisible();
    await page.getByRole("button", { name: /Products \/ Items \(Pieces\)/i }).click();
    await expect(page.getByText(/Item Price & Piece Quantity Stock/i)).toBeVisible();
    await page.getByRole("button", { name: /Attar \(Liters \/ ML Pool\)/i }).click();
    await expect(page.getByText(/Stock Pool \(ml\)/i)).toBeVisible();
    await page.getByRole("button", { name: /Close modal/i }).click();

    // Verify Trash delete opens confirmation popup (then cancel safely)
    await page.getByRole("button", { name: /^Inventory/i }).click();
    await page.getByRole("button", { name: /^Delete /i }).first().click();
    await expect(page.getByText(/Delete Product\?/i)).toBeVisible();
    await page.getByRole("button", { name: /^Cancel$/i }).click();
    await expect(page.getByText(/Delete Product\?/i)).toHaveCount(0);

    // Test Dashboard quick filters & custom calendar
    await page.goto("/dashboard");
    await assertNoTechnicalWords(page);
    await page.getByRole("button", { name: /Today's Sales/i }).click();
    await page.getByRole("button", { name: /Last 7 Days/i }).click();
    await page.getByRole("button", { name: /Custom/i }).click();
    await expect(page.getByRole("button", { name: /Apply Range/i })).toBeVisible();
    await page.getByRole("button", { name: /All Time/i }).click();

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

  test("3. Admin POS Search Dropdown Bill Create, Print Receipt, Cancel Restore & Settings Page", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");

    await page.locator("#crm-identifier").fill("admin.amin");
    await page.locator("#crm-password").fill("AminAdmin@2026");
    await page.getByRole("button", { name: /SIGN IN AS ADMIN/i }).click();
    await expect(
      page.getByRole("heading", { name: /Counter Billing/i })
    ).toBeVisible();
    await expect(page.getByText(/• ADMIN/i).first()).toBeVisible();

    // Verify Customer Name autocomplete dropdown pre-fills phone & loyalty data
    await page.goto("/customers");
    await expect(
      page.getByRole("button", { name: /Add Customer/i })
    ).toBeVisible();
    if ((await page.getByText("Zoya Siddiqui", { exact: true }).count()) === 0) {
      await page.getByRole("button", { name: /Add Customer/i }).click();
      await page.getByPlaceholder("Customer Full Name").fill("zoya siddiqui");
      await page.getByPlaceholder("e.g. 9820123456").fill("9811223344");
      await page.getByRole("button", { name: /Save Customer/i }).click();
    }
    await expect(page.getByText("Zoya Siddiqui", { exact: true })).toBeVisible();

    await page.goto("/");
    const custNameBox = page.getByPlaceholder("Customer Name");
    const custPhoneBox = page.getByPlaceholder(/Customer Phone/i);
    await expect(custNameBox).toBeVisible();
    await expect(custPhoneBox).toBeVisible();

    // Verify Customer Name renders BEFORE Customer Phone
    const nameFirstOk = await page.evaluate(() => {
      const n = document.querySelector('input[placeholder="Customer Name"]');
      const p = document.querySelector('input[placeholder*="Customer Phone"]');
      return Boolean(
        n &&
          p &&
          (n.compareDocumentPosition(p) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0
      );
    });
    expect(nameFirstOk).toBe(true);

    // Name dropdown autocomplete
    await custNameBox.fill("Zoya");
    const autoItem = page.getByRole("button", { name: /Zoya Siddiqui/i });
    await expect(autoItem).toBeVisible();
    await autoItem.click();
    await expect(custPhoneBox).toHaveValue("9811223344");
    await expect(page.getByText(/Customer: Zoya Siddiqui/i)).toBeVisible();

    // Phone dropdown autocomplete
    await page.getByRole("button", { name: /^New Bill$/i }).first().click();
    await custPhoneBox.fill("9811");
    const phoneAutoItem = page.getByRole("button", { name: /Zoya Siddiqui/i });
    await expect(phoneAutoItem).toBeVisible();
    await phoneAutoItem.click();
    await expect(custNameBox).toHaveValue("Zoya Siddiqui");
    await expect(page.getByText(/Customer: Zoya Siddiqui/i)).toBeVisible();
    await page.getByRole("button", { name: /^New Bill$/i }).first().click();

    // Open searchable product dropdown -> pick variant chip -> test % discount -> Review & Print
    await page
      .getByPlaceholder(/Search perfume, attar, or SKU to select/i)
      .click();
    const firstVariantBtn = page
      .locator("button")
      .filter({ hasText: /ml · ₹/i })
      .first();
    await expect(firstVariantBtn).toBeVisible();
    await firstVariantBtn.click();
    await page.getByRole("button", { name: /Review & Print/i }).click();

    // Verify BOTH % and Flat discount boxes can be used individually or together
    await page.getByPlaceholder("e.g. 10%").fill("10");
    await page.getByPlaceholder("e.g. 100").fill("5");
    await expect(page.getByText(/Total Discount: -₹/i)).toBeVisible();
    await page.getByPlaceholder("e.g. 10%").fill("");
    await page.getByPlaceholder("e.g. 100").fill("");

    await page.getByRole("button", { name: /Save Bill & Print Receipt/i }).click();
    await expect(page.getByText("Thermal Receipt")).toBeVisible();
    await expect(page.getByText(/The Scent of Trust/i).first()).toBeVisible();
    await expect(page.getByText(/aminperfumes\.in/i)).toBeVisible();
    await expect(page.getByText(/@aminperfumesin/i)).toBeVisible();
    await expect(page.getByText(/GSTIN/i)).toHaveCount(0);
    await expect(page.getByText(/Staff\s*:/i)).toHaveCount(0);
    await expect(page.locator("#thermal-print-sheet")).not.toContainText("9850");
    await expect(page.locator("#thermal-print-sheet")).toContainText("7020754990");
    await expect(
      page.getByRole("button", { name: /Direct Print/i })
    ).toBeVisible();
    const receiptOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(receiptOverflow).toBe(false);
    await page.getByRole("button", { name: /Close receipt/i }).click();

    await page.goto("/bills");
    await assertNoTechnicalWords(page);
    // Verify removed filters CARD/SPLIT/CANCELLED/QUEUED are gone & date filters work
    for (const removed of ["CARD", "SPLIT", "CANCELLED", "QUEUED"]) {
      await expect(
        page.getByRole("button", { name: new RegExp(`^${removed}$`) })
      ).toHaveCount(0);
    }
    await expect(page.getByRole("button", { name: /^CASH$/ })).toBeVisible();
    await expect(page.getByRole("button", { name: /^UPI$/ })).toBeVisible();
    await page.getByRole("button", { name: /Today's Sales/i }).click();
    await page.getByRole("button", { name: /Custom/i }).click();
    await expect(page.locator('input[type="date"]').first()).toBeVisible();
    await page.getByRole("button", { name: /All Time/i }).click();

    await page.goto("/orders");
    await assertNoTechnicalWords(page);

    await page.goto("/bills");
    // Verify + New Bill taskbar action navigates back to POS cleanly
    await page.getByRole("button", { name: /^New Bill$/i }).first().click();
    await expect(
      page.getByRole("heading", { name: /Counter Billing/i })
    ).toBeVisible();
    await page.goto("/bills");
    const deleteBtn = page.getByRole("button", { name: /^Delete /i }).first();
    await expect(deleteBtn).toBeVisible();
    await deleteBtn.click();
    await expect(page.getByText(/Delete Bill/i)).toBeVisible();
    await page.getByRole("button", { name: /Yes, Delete Bill/i }).click();
    await expect(page.getByText(/Bill deleted & stock restored/i)).toBeVisible();

    // Clean up test customer Zoya Siddiqui
    await page.goto("/customers");
    await page.getByRole("button", { name: "Delete Zoya Siddiqui" }).click();
    await expect(page.getByText("Zoya Siddiqui")).toHaveCount(0);

    // Mobile Settings viewport overflow check & Owner/Manager Credentials CRUD
    await page.goto("/settings");
    await assertNoTechnicalWords(page);
    await expect(
      page.getByText(/Admin Controls & Manager Visibility Toggles/i)
    ).toBeVisible();
    await expect(
      page.getByText(/Owner & Manager Credentials/i)
    ).toBeVisible();

    // Update Admin / Owner display name to Mudassar Shaikh
    const editAdminBtn = page
      .getByRole("button", { name: /Edit credentials for/i })
      .first();
    await expect(editAdminBtn).toBeVisible();
    await editAdminBtn.click();
    await page.getByPlaceholder("e.g. Mudassar Shaikh").fill("Mudassar Shaikh");
    await page.getByRole("button", { name: /Save Credentials/i }).click();
    await expect(page.getByText("Mudassar Shaikh").first()).toBeVisible();

    // Verify Manager credential edit roundtrip (change ID then restore to manager.amin)
    const editManagerBtn = page
      .getByRole("button", { name: /Edit credentials for Imran/i })
      .first();
    await editManagerBtn.click();
    await page.getByPlaceholder("e.g. admin.amin").fill("manager.amin.tmp");
    await page.getByRole("button", { name: /Save Credentials/i }).click();
    await expect(page.getByText("manager.amin.tmp")).toBeVisible();

    await editManagerBtn.click();
    await page.getByPlaceholder("e.g. admin.amin").fill("manager.amin");
    await page.getByRole("button", { name: /Save Credentials/i }).click();
    await expect(page.getByText("manager.amin").first()).toBeVisible();

    // Verify Printer Diagnostics & Field Logs section at bottom of Settings
    await expect(
      page.getByRole("heading", { name: /Printer Diagnostics & Field Logs/i })
    ).toBeVisible();
    await page.getByRole("button", { name: /Check Status/i }).click();
    await expect(page.getByText(/HEALTH CHECK/i).first()).toBeVisible();
    await page.evaluate(() => {
      window.print = () => {};
    });
    await page.getByRole("button", { name: /^Test Print BT-802$/i }).click();
    await expect(
      page.getByText(/STEP 1 · ESC\/POS BUILD/i).first()
    ).toBeVisible();
    await expect(page.getByText(/RAW:/i).first()).toBeVisible();
    await expect(
      page.getByRole("button", { name: /Copy All Logs/i })
    ).toBeVisible();

    const settingsOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(settingsOverflow).toBe(false);
  });
});
