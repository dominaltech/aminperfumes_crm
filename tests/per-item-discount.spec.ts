import { expect, test } from "@playwright/test";

const MOCK_PRODUCTS = [
  {
    id: "prod-1",
    slug: "oud-satin",
    name: "Oud Satin",
    brand: "AMIN",
    category: "Oud",
    images: [],
    stockMode: "ML_POOL",
    stockMl: 500,
    lowStockMlThreshold: 50,
    isActive: true,
    variants: [
      {
        id: "var-1",
        productId: "prod-1",
        mlSize: "6ml",
        price: 500,
        stock: 80,
        sku: "OUD-6",
        lowStockThreshold: 5,
      },
    ],
  },
  {
    id: "prod-2",
    slug: "rose-musk",
    name: "Rose Musk",
    brand: "AMIN",
    category: "Attar",
    images: [],
    stockMode: "ML_POOL",
    stockMl: 500,
    lowStockMlThreshold: 50,
    isActive: true,
    variants: [
      {
        id: "var-2",
        productId: "prod-2",
        mlSize: "6ml",
        price: 300,
        stock: 80,
        sku: "ROSE-6",
        lowStockThreshold: 5,
      },
    ],
  },
  {
    id: "prod-3",
    slug: "amber-noir",
    name: "Amber Noir",
    brand: "AMIN",
    category: "Perfume",
    images: [],
    stockMode: "BOTTLES",
    stockMl: 0,
    lowStockMlThreshold: 0,
    isActive: true,
    variants: [
      {
        id: "var-3",
        productId: "prod-3",
        mlSize: "100ml",
        price: 800,
        stock: 15,
        sku: "AMB-100",
        lowStockThreshold: 3,
      },
    ],
  },
];

const MOCK_SETTINGS = {
  shopName: "AMIN Perfumes",
  address: "Shop No.5, Rahat Central Park, Solapur-413001.",
  phone: "7020754990",
  gstin: "",
  invoiceFooter: "Thank you for choosing AMIN Perfumes. The Scent of Trust.",
  helperCanDiscount: false,
  managerPermissions: {
    canViewAnalytics: true,
    canViewTotalSales: true,
    canViewPrices: true,
    canViewReports: true,
    canManageProducts: true,
    canManageStock: true,
    canManageOrders: true,
    canViewBills: true,
    canViewCustomers: true,
    canManageMarketing: false,
    canApplyDiscounts: true,
  },
};

const MOCK_ADMIN = {
  id: "staff-admin",
  name: "Mudassar Shaikh",
  username: "admin.amin",
  phone: "7020754990",
  role: "ADMIN",
};

test.describe("Per-Product & Overall Discount Flow", () => {
  test("single-line product list dropdown applies per-item discount alongside overall % and flat ₹ discount", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });

    let capturedBillPost: Record<string, unknown> | null = null;
    const serverBills: Array<Record<string, unknown>> = [];
    let currentStampVersion = "v1";

    await page.route("**/api/**", async (route) => {
      const url = new URL(route.request().url());
      const path = url.pathname;
      const method = route.request().method();

      if (path === "/api/auth/staff/login" && method === "POST") {
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            accessToken: "mock-access",
            refreshToken: "mock-refresh",
            user: MOCK_ADMIN,
            managerPermissions: MOCK_SETTINGS.managerPermissions,
          }),
        });
      }
      if (path === "/api/settings") {
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify(MOCK_SETTINGS),
        });
      }
      if (path === "/api/products") {
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify(MOCK_PRODUCTS),
        });
      }
      if (path === "/api/customers" || path === "/api/orders" || path === "/api/stock/ledger" || path === "/api/staff") {
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify([]),
        });
      }
      if (path === "/api/analytics/summary") {
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            onlineOrdersCount: 0,
            offlineBillsCount: 0,
            onlineTotal: 0,
            offlineTotal: 0,
            combinedTotal: 0,
          }),
        });
      }
      if (path === "/api/sync/version") {
        const clientV = url.searchParams.get("v") || "";
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            u: clientV === currentStampVersion,
            v: currentStampVersion,
            stamps: {
              settings: "s1",
              products: "p1",
              bills: `b-${serverBills.length}`,
              orders: "o1",
              customers: "c1",
              ledger: "l1",
              staff: "st1",
            },
          }),
        });
      }
      if (path.startsWith("/api/bills/") && method === "PATCH") {
        const body = route.request().postDataJSON() as Record<string, unknown>;
        if (serverBills.length > 0) {
          serverBills[0] = {
            ...serverBills[0],
            customerName: body.customerName || "Walk-in Guest",
            customerPhone: body.customerPhone || "Walk-in",
            note: body.note ?? null,
            discount: body.discount ?? serverBills[0].discount,
            overallDiscount: body.overallDiscount ?? serverBills[0].overallDiscount,
            total: Math.max(0, 1600 - Number(body.discount ?? 250)),
            paymentMode: body.paymentMode ?? serverBills[0].paymentMode,
          };
          currentStampVersion = "v3";
          return route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify(serverBills[0]),
          });
        }
      }
      if (path.startsWith("/api/bills/") && method === "DELETE") {
        serverBills.length = 0;
        currentStampVersion = "v4";
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ ok: true, id: "bill-1" }),
        });
      }
      if (path === "/api/bills" && method === "GET") {
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify(serverBills),
        });
      }
      if (path === "/api/bills" && method === "POST") {
        capturedBillPost = route.request().postDataJSON() as Record<string, unknown>;
        const createdBill = {
          id: "bill-1",
          billNo: "AP0099",
          idempotencyKey: capturedBillPost.idempotencyKey,
          customerName: capturedBillPost.customerName,
          customerPhone: capturedBillPost.customerPhone,
          items: [
            {
              productId: "prod-1",
              variantId: "var-1",
              productName: "Oud Satin",
              mlSize: "6ml",
              sku: "OUD-6",
              unitPrice: 500,
              qty: 1,
              maxStock: 80,
              discountPercent: 10,
              discountFlat: 0,
              discountAmount: 50,
            },
            {
              productId: "prod-2",
              variantId: "var-2",
              productName: "Rose Musk",
              mlSize: "6ml",
              sku: "ROSE-6",
              unitPrice: 300,
              qty: 1,
              maxStock: 80,
              discountPercent: 0,
              discountFlat: 0,
              discountAmount: 0,
            },
            {
              productId: "prod-3",
              variantId: "var-3",
              productName: "Amber Noir",
              mlSize: "100ml",
              sku: "AMB-100",
              unitPrice: 800,
              qty: 1,
              maxStock: 15,
              discountPercent: 0,
              discountFlat: 0,
              discountAmount: 0,
            },
          ],
          subtotal: 1600,
          discount: 250,
          overallDiscount: 200,
          overallDiscountPercent: 10,
          overallDiscountFlat: 45,
          total: 1350,
          paymentMode: "UPI",
          createdBy: "Mudassar Shaikh",
          createdById: "staff-admin",
          status: "ACTIVE",
          syncStatus: "SYNCED",
          createdAt: new Date().toISOString(),
        };
        serverBills.unshift(createdBill);
        currentStampVersion = "v2";
        return route.fulfill({
          status: 201,
          contentType: "application/json",
          body: JSON.stringify(createdBill),
        });
      }
      return route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
    });

    await page.goto("/");
    await page.locator("#crm-identifier").fill("admin.amin");
    await page.locator("#crm-password").fill("test");
    await page.getByRole("button", { name: /SIGN IN AS ADMIN/i }).click();

    await expect(
      page.getByRole("heading", { name: /Counter Billing/i })
    ).toBeVisible();

    // Add 3 different products to bill
    await page
      .getByPlaceholder(/Search perfume, attar, or SKU to select/i)
      .click();
    await page.getByRole("button", { name: /6ml.*500/i }).first().click();
    await page.getByRole("button", { name: /6ml.*300/i }).first().click();
    await page.getByRole("button", { name: /100ml.*800/i }).first().click();

    // Open Counter Bill Checkout
    await page.getByRole("button", { name: /Review & Print/i }).click();
    await expect(
      page.getByRole("heading", { name: /Counter Bill Checkout/i })
    ).toBeVisible();

    // Expand discount box for ONLY Oud Satin (1 out of 3 products)
    const oudToggle = page
      .getByRole("button", { name: /Toggle discount for Oud Satin/i })
      .last();
    await oudToggle.click();

    const oudPctInput = page
      .getByLabel("Percent discount for Oud Satin")
      .last();
    await oudPctInput.fill("10");

    // Verify Oud Satin shows -₹50 off -> Net ₹450, leaving Rose Musk & Amber Noir untouched
    await expect(page.getByText(/Item Discounts:\s*-₹50/i)).toBeVisible();

    // Apply overall % (10% of 1550 = 155) + overall flat (₹45) -> Overall = ₹200 -> Grand Total = ₹1,350
    await page.getByLabel("Overall Discount (%)").fill("10");
    await page.getByLabel("Overall Flat Discount (₹)").fill("45");

    await expect(page.getByText(/Overall Discount:\s*-₹200/i)).toBeVisible();
    await expect(page.getByText("₹1,350").last()).toBeVisible();

    // Verify zero horizontal overflow on mobile 390px viewport
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(overflow).toBe(false);

    // Stub window.print so checkout triggers OS print directly with NO custom modal popup
    await page.evaluate(() => {
      (window as unknown as { __printCount?: number }).__printCount = 0;
      window.print = () => {
        (window as unknown as { __printCount?: number }).__printCount =
          ((window as unknown as { __printCount?: number }).__printCount ?? 0) + 1;
      };
    });

    // Submit & verify direct print triggers without custom "Thermal Receipt" popup
    await page
      .getByRole("button", { name: /Save Bill & Print Receipt/i })
      .click();

    await expect(page.getByText(/Thermal Receipt/i)).toHaveCount(0);
    await expect(page.locator("#thermal-print-sheet")).toBeAttached();
    const receiptSheet = page.locator("#thermal-print-sheet");
    await expect(receiptSheet).toContainText("Item Disc (10%)");
    await expect(receiptSheet).toContainText("-₹50");
    await expect(receiptSheet).toContainText("Item Discounts");
    await expect(receiptSheet).toContainText("Overall Discount");
    await expect(receiptSheet).toContainText("-₹200");
    await expect(receiptSheet).toContainText("₹1,350");

    await expect
      .poll(() =>
        page.evaluate(
          () => (window as unknown as { __printCount?: number }).__printCount ?? 0
        )
      )
      .toBeGreaterThanOrEqual(1);

    // Assert API request payload structure
    expect(capturedBillPost).not.toBeNull();
    expect(capturedBillPost!.discount).toBe(250);
    expect(capturedBillPost!.overallDiscount).toBe(200);
    expect(capturedBillPost!.overallDiscountPercent).toBe(10);
    expect(capturedBillPost!.overallDiscountFlat).toBe(45);
    const postedItems = capturedBillPost!.items as Array<Record<string, unknown>>;
    expect(postedItems).toHaveLength(3);
    expect(postedItems[0].discountPercent).toBe(10);
    expect(postedItems[0].discountAmount).toBe(50);
    expect(postedItems[1].discountAmount).toBe(0);
    expect(postedItems[2].discountAmount).toBe(0);

    // Wait past the 150ms background sync, navigate to Bills and verify Edit + Delete (no Cancel)
    await page.waitForTimeout(350);

    await page.getByRole("link", { name: /^Bills$/i }).first().click();
    await expect(
      page.getByRole("heading", { name: /Counter Bill History/i })
    ).toBeVisible();
    await expect(page.getByText("AP0099", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: /^Cancel$/i })).toHaveCount(0);

    await page.getByRole("button", { name: /Today's Sales/i }).click();
    await expect(page.getByText("AP0099", { exact: true })).toBeVisible();

    // Open menu -> Analytics & Dashboard to verify daily bill stats and accurate low-stock counter
    await page.getByRole("button", { name: /Open CRM Menu/i }).click();
    await page.getByRole("link", { name: /10-Point Analytics/i }).click();
    await expect(page.getByText(/₹1,350/).first()).toBeVisible();

    await page.getByRole("button", { name: /Open CRM Menu/i }).click();
    await page.getByRole("link", { name: /Dashboard Overview/i }).click();
    await expect(page.getByText(/Low Stock Items/i)).toBeVisible();
    const lowStockCard = page.locator("div.amin-card", { hasText: /Low Stock Items/i });
    await expect(lowStockCard).toContainText("0");

    // Go back to Bills to test Edit Bill and Delete Confirmation modal
    await page.getByRole("link", { name: /^Bills$/i }).first().click();
    await page.getByRole("button", { name: "Edit AP0099", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: /Edit Bill AP0099/i })
    ).toBeVisible();
    await page.getByPlaceholder("Walk-in Guest").fill("Zaid Khan");
    await page.getByRole("button", { name: /Save Changes/i }).click();
    await expect(page.getByText(/Zaid Khan/)).toBeVisible();

    // Test Delete confirmation popup -> Keep Bill first, then Yes, Delete Bill
    await page.getByRole("button", { name: "Delete AP0099", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: /Delete Bill AP0099\?/i })
    ).toBeVisible();
    await page.getByRole("button", { name: /Keep Bill/i }).click();
    await expect(page.getByText("AP0099", { exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Delete AP0099", exact: true }).click();
    await page.getByRole("button", { name: /Yes, Delete Bill/i }).click();
    await expect(page.getByText("AP0099", { exact: true })).toHaveCount(0);
  });
});

