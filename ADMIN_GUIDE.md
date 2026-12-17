# Chạm Tech — Admin Frontend Developer Guide (`ADMIN_GUIDE.md`)

> **Mục đích tài liệu:** Cẩm nang kỹ thuật toàn diện giúp một frontend developer mới hiểu sâu kiến trúc, luồng dữ liệu, tích hợp API, cách chạy, kiểm thử, debug và các vấn đề tồn đọng của toàn bộ phân hệ **Admin** trong `Frontend-SWE`, đủ để độc lập tiếp quản và phát triển tiếp.
>
> **Phạm vi & thời điểm đối chiếu codebase:** 2026-12-17
> - **Frontend** `feature/auth-ui` tại `d0a15da`. Bộ kiểm tra gần nhất đạt 104/104 test Node và 50/50 test Vitest (15 file). Lint và production build đạt. Vite cảnh báo có chunk lớn hơn 500 kB.
> - **Backend repo (`Backend-SWE`):** nhánh `main` (`61daa0c` — đã merge PR #40 từ `draft/version-1`, bao gồm PR #37 `feature/order-payments`, PR #38 `feat/pa4-missing-functionalities` và `ffb8329` V55 demo bootstrap; Flyway migrations `V1–V42`, `V44–V55`).
> - **Cách đọc kết quả** Các ghi nhận Live API và Chrome trong bảng dưới đây thuộc đợt kiểm thử trước. Vòng review này đối chiếu mã nguồn, migration và test của backend, chưa chạy lại Java, OAuth thật hay E2E trình duyệt. Xem mục 6.5 và 7.2.

---

## Mục lục

1. [Tổng quan (Overview)](#1-tổng-quan-overview)
2. [Cấu trúc code & mối quan hệ phụ thuộc](#2-cấu-trúc-code--mối-quan-hệ-phụ-thuộc)
3. [Luồng hoạt động chi tiết (End-to-End Workflows)](#3-luồng-hoạt-động-chi-tiết-end-to-end-workflows)
4. [API Integration & hợp đồng với Backend](#4-api-integration--hợp-đồng-với-backend)
5. [Hướng dẫn cài đặt & khởi chạy](#5-hướng-dẫn-cài-đặt--khởi-chạy)
6. [Hướng dẫn kiểm thử (Testing Playbook)](#6-hướng-dẫn-kiểm-thử-testing-playbook)
7. [Current Issues, Limitations & Technical Debt](#7-current-issues-limitations--technical-debt)
8. [Troubleshooting & Debugging](#8-troubleshooting--debugging)

---

## 1. Tổng quan (Overview)

### 1.1 Bản đồ chức năng Admin & trạng thái thực tế

Phân hệ Admin của **Chạm Tech** được thiết kế theo mô hình **2 chế độ (Dual-Mode)**:
- **Live Admin (`src/features/admin/live/*`)**: giao diện kết nối trực tiếp tới Spring Boot Backend (`Backend-SWE`) qua REST API thật, bảo vệ bằng `ROLE_ADMIN`, tối ưu concurrency (optimistic locking + 3-way merge) và lossless JSON cho số tiền lớn.
- **Mock Preview Admin (`src/features/admin/*.jsx`)**: giao diện dữ liệu mẫu trong bộ nhớ (`AdminProvider`), chỉ chạy khi phát triển cục bộ không cấu hình `VITE_API_URL`.

| Phân hệ / Use Case | Route | Trạng thái Live API | Trạng thái kiểm chứng | Ghi chú nhánh Backend |
|---|---|---|---|---|
| **Sản phẩm & vòng đời** (`UC-031`) | `/admin/products`, `/new`, `/:productId/edit` | Đã triển khai | Đã kiểm chứng (Unit + Live API + E2E Chrome) | Hoạt động trên cả `main` & `draft/version-1` |
| **Biến thể & thông số kỹ thuật** (`UC-034`, `UC-036`) | Trong `LiveProductEditor` (`LiveVariantPanel`) | Đã triển khai | Đã kiểm chứng (Unit + Live API + E2E Chrome) | Hỗ trợ schema v1 (`string`, `number`, `boolean`, `quantity`) & `ExactJsonNumber` |
| **Thư viện ảnh & S3 upload 3 bước** (`UC-035`) | Trong `LiveProductEditor` (`LiveGalleryPanel`) | Đã triển khai | Đã kiểm chứng (Unit + Live API + E2E Chrome + LocalStack) | Có cơ chế giữ `pendingUpload` khi attach lỗi |
| **Tồn kho & nhật ký kho** (`UC-037`) | `/admin/inventory` + `LiveStockDialog` | Đã triển khai | Đã kiểm chứng (Unit + Live API + E2E Chrome) | Có idempotency store `pendingStockCommands` giữ `operationId` qua unmount |
| **Danh mục (cây cha-con)** (`UC-032`) | `/admin/categories` | Đã triển khai | Đã kiểm chứng (Unit + Live API + E2E Chrome) | Chặn chu kỳ cha-con + 3-way conflict merge |
| **Thương hiệu** (`UC-033`) | `/admin/brands` | Đã triển khai | Đã kiểm chứng (Unit + Live API + E2E Chrome) | Optimistic lock theo `expectedVersion` |
| **Đơn hàng & Thanh toán** (`UC-044`) | `/admin/orders`, `/:orderId` | Đã triển khai | Đã kiểm chứng (Unit + Live API + E2E Chrome) | Hiển thị panel `payment` (COD/VNPAY, trạng thái, `confirmedBy`, `paidAt`/`refundedAt`), ẩn nút hủy trực tiếp trên đơn VNPAY và dẫn sang `/admin/cancellation-requests` |
| **Duyệt yêu cầu hủy đơn VNPAY** | `/admin/cancellation-requests` | Đã triển khai | Đã kiểm chứng (Unit + Live API + E2E Chrome) | Duyệt hoàn điểm (`POST .../approve`, empty body) & Từ chối (`POST .../reject`, optional `{ reason }`) trên `main` (`61daa0c`) |
| **Khách hàng & Ví điểm / Cash-out** (`UC-048`) | `/admin/customers`, `/:customerId` | Đã triển khai | Đã kiểm chứng (Unit + Live API + E2E Chrome) | Tìm kiếm khớp chính xác; tạm khóa/kích hoạt lại; panel Ví điểm + sổ cái + dialog Rút tiền mặt (có `pendingCashOutCommands` + `Idempotency-Key`) |
| **Khuyến mãi / Voucher** (`UC-049`) | `/admin/promotions`, `/new`, `/:voucherId/edit` | Đã triển khai | Đã kiểm chứng (Unit + Live API + E2E Chrome) | Hỗ trợ VND 30 chữ số, `claimableByCode` (mặc định bật trên `main`), và phạm vi danh mục `categoryId` (`V52`, khóa khi frozen) |
| **Thống kê doanh số & hành vi** (`UC-051`) | `/admin/statistics` | Đã triển khai | Đã kiểm chứng (Unit + Live API + E2E Chrome) | Nâng cấp sang `/api/admin/sales/statistics` (so sánh kỳ trước, múi giờ `UTC`/`Asia/Ho_Chi_Minh`, phân bổ trạng thái/thanh toán/hoàn điểm, xuất CSV `/export`) + Behavior Overview; đồng bộ bộ lọc vào URL |
| **Tổng quan doanh số SP** (`UC-030`) | `/admin/products/overview` | Đã triển khai | Đã kiểm chứng (Unit + Live API + E2E Chrome) | Dùng `/api/admin/sales/overview`; đã đồng bộ kỳ báo cáo vào URL và hiển thị mốc thời gian `asOf` |
| **Cài đặt cửa hàng, Banner, Ship & Thanh toán** (`UC-047`) | `/admin/settings` | Đã triển khai (**mặc định bật** trên `main`) | Đã kiểm chứng (Unit + Live API + E2E Chrome) | Hỗ trợ `shippingFee` (`0..10.000.000` VND) và bật/tắt `paymentMethods` (`V54`), 3-way merge, revisions; tắt nếu cần bằng `VITE_ADMIN_STORE_SETTINGS_ENABLED=false` |
| **Nhập CSV sản phẩm** (`UC-038`) | `/admin/products/import` | **Giữ lại để làm sau** (`LivePendingScreen`) | Đã kiểm chứng Mock Preview (`ImportScreen.jsx`, `importModel.js`) + Unit test | Backend `main` (`61daa0c`) chưa có endpoint import hàng loạt |

> **Lưu ý phạm vi:** Tính năng **Kiểm duyệt đánh giá (`UC-050`)** đã được team thống nhất **loại bỏ** và xóa sạch khỏi Frontend (route `/admin/reviews`, sidebar, `ReviewsScreen.jsx`, seed data, icon, CSS). Các file dead code cũ (`AdminLayout.jsx/.css`, `src/pages/Admin/*`, 5 file SVG thừa trong `src/assets/admin/`) cũng đã được dọn bỏ.

### 1.2 Tech Stack & quyết định thiết kế

| Thành phần | Công nghệ / Phiên bản (`package.json`) | Tại sao chọn & cách dùng trong Admin |
|---|---|---|
| **UI Library** | React `^19.2.8` (JavaScript + JSX, không dùng TypeScript) | Dùng `useSyncExternalStore`, `useId`, `lazy`/`Suspense`, React 19 patterns |
| **Routing** | React Router DOM `^7.18.4` (`BrowserRouter`, `Routes`, `useSearchParams`) | URL search params làm **single source of truth** cho bộ lọc/phân trang/sắp xếp (`useListState`) |
| **Server State** | TanStack React Query `^5.104.5` | Cache theo `['admin', <domain>, ..., generation]`, vô hiệu hóa theo prefix, `refetchOnWindowFocus: false` |
| **Build Tool** | Vite `^8.3.0` + `@vitejs/plugin-react` `^6.1.1` | Hỗ trợ 2 mode (`dev` cho mock, `dev:api` cho backend thật), `import.meta.glob` cho assets |
| **HTTP Transport** | Native `fetch` bọc trong `src/api/client.js` (không dùng Axios) | Tự viết `parseJsonLossless` & `stringifyJsonLossless` để không mất độ chính xác số nguyên > $2^{53}-1$ (Java `long` / `BigDecimal` 30 chữ số) |
| **Styling** | CSS thuần + CSS custom properties (`src/index.css`, `src/features/admin/admin.css`) | Không phụ thuộc UI framework; dùng lại shared components `Button`, `Dialog`, `FormField` |
| **Lint & Test** | ESLint `^10.10.0` + Node built-in test runner (`node --test`) | Không cài Jest/Vitest; test chạy thẳng trên Node 24+ với mock `fetch` và HTTP server cục bộ |

### 1.3 Kiến trúc tổng thể & luồng giao tiếp Frontend ↔ Backend

```mermaid
flowchart TB
  subgraph Browser["Browser (React 19 SPA)"]
    Main["src/main.jsx<br/>QueryClientProvider + BrowserRouter + AuthProvider"]
    App["src/App.jsx<br/>/admin/* -> lazy(LiveAdminWorkspace | DEV Mock AdminWorkspace)"]
    Mock["AdminWorkspace + AdminProvider + Mock Screens<br/>(DEV-only, không vào prod bundle)"]
    Live["LiveAdminWorkspace.jsx<br/>Auth Gate + Strict ROLE_ADMIN Probe"]
    Screens["Live Admin Screens<br/>Products / Variants / Gallery / Taxonomy<br/>Inventory / Orders / Cancellation Requests<br/>Customers + Points / Vouchers / Statistics / Overview / Settings"]
    State["Client State & Utilities<br/>useListState (URL) | pendingStockCommands | pendingCashOutCommands<br/>adminErrors (3-way merge, lossless format)"]
    Api["API Layer (src/api/)<br/>admin*.js + media.js + auth.js"]
    Client["client.js + tokenStore.js<br/>Bearer JWT (memory) + Refresh (storage)<br/>parseJsonLossless / stringifyJsonLossless"]
  end

  subgraph Backend["Backend-SWE (Spring Boot 4.1 / PostgreSQL)"]
    AuthEP["/api/auth/* & /api/me"]
    AdminEP["/api/admin/{catalog,inventory,orders,order-cancellation-requests,<br/>customers,users/*/points,vouchers,sales,behavior,store-settings}/*"]
    MediaEP["/api/image-uploads/*"]
  end

  S3["Object Storage<br/>(LocalStack Signed S3 Gateway)"]

  Main --> App
  App -->|DEV Mock mode| Mock
  App -->|Live mode| Live --> Screens
  Screens --> State
  Screens --> Api --> Client
  Live -->|Probe GET /api/admin/catalog/products?page=0&size=1| Api
  Client -->|Authorization: Bearer JWT| AuthEP
  Client -->|Authorization: Bearer JWT| AdminEP
  Client -->|1. Create & 3. Complete Upload| MediaEP
  Api -->|2. Raw PUT bytes via uploadUrl<br/>credentials: omit| S3
```

---

## 2. Cấu trúc code & mối quan hệ phụ thuộc

### 2.1 Cây thư mục liên quan đến Admin

```text
Frontend-SWE/
├── .env                              # Mặc định VITE_ENABLE_MOCK=true (dùng cho npm run dev)
├── .env.local                        # Cấu hình local live API (VITE_API_URL=http://localhost:18081, VITE_ENABLE_MOCK=false)
├── .env.example                      # Mẫu biến môi trường
├── vite.config.js                    # Chặn cấu hình mâu thuẫn MOCK + API_URL; định nghĩa mode `api`
├── package.json                      # Dependencies & scripts (dev, dev:api, build, lint, preview)
├── src/
│   ├── main.jsx                      # Khởi tạo QueryClient (refetchOnWindowFocus: false), BrowserRouter, AuthProvider
│   ├── App.jsx                       # Route table chính; lazy-load AdminWorkspace trên /admin/*
│   ├── api/
│   │   ├── client.js                 # HTTP wrapper, auto-refresh + navigator.locks, generation guard, lossless JSON
│   │   ├── tokenStore.js             # Lưu accessToken (RAM), refreshToken (sessionStorage/localStorage), generation
│   │   ├── auth.js                   # login, logout, revokeToken, getCurrentUser, startSession/commitSession
│   │   ├── media.js                  # 3-step upload: createImageUpload, uploadImageBytes (raw PUT), completeImageUpload
│   │   ├── adminCatalog.js           # Products, Variants, Specs, Categories, Brands, Gallery, listAllAdminTaxonomy
│   │   ├── adminInventory.js         # Inventory list, detail, history, replenish, correct
│   │   ├── adminOrders.js            # Orders list, detail, status transition (COMPLETED / CANCELLED)
│   │   ├── adminCancellationRequests.js # Yêu cầu hủy đơn VNPAY: list, detail, approve (empty body), reject
│   │   ├── adminCustomers.js         # Customers list, detail, suspend, reactivate
│   │   ├── adminPoints.js            # Customer points wallet view & idempotent store cash-out
│   │   ├── adminVouchers.js          # Vouchers CRUD (30-digit exact money, claimableByCode, categoryId), status, grant
│   │   ├── adminSales.js             # Sales overview, Sales statistics (tz/compare), CSV export (CORS fallback filename)
│   │   ├── adminBehavior.js          # Behavior overview (days = 7 | 30 | 90)
│   │   └── adminStoreSettings.js     # Store settings GET/PUT (profile, branches, banners, featured, shippingFee, paymentMethods), revisions, 3-step banner upload
│   ├── components/
│   │   ├── AdminBoundary.jsx         # Màn hình fail-closed khi không bật admin (mock-only production)
│   │   ├── Button.jsx                # Nút dùng chung (lưu ý: dùng prop `emphasis="outline"`, KHÔNG phải `variant`)
│   │   ├── Dialog.jsx                # Modal Portal với inert background, Escape, Tab focus trap, restore focus
│   │   ├── FormField.jsx             # Label + input/select/textarea + hint + error + aria-invalid
│   │   ├── Header.jsx                # Header storefront; hiển thị link "Quản trị" khi pure admin bị 403 /api/me
│   │   ├── GuestRoute.jsx            # Guard trang /login; hỗ trợ chuyển hướng pure admin tới /admin
│   │   └── ProtectedRoute.jsx        # Guard trang /profile, /checkout; thêm link /admin khi bị 403
│   ├── hooks/
│   │   └── useAuth.js                # Hook đọc AuthContext
│   └── features/
│       ├── customer/auth/
│       │   ├── AuthProvider.jsx      # Quản lý phiên, profileQuery, clearPrivate (xoá cả cache ['admin'])
│       │   ├── navigation.js         # getSafeReturnDestination & isLiveAdminEnabled (chống open redirect)
│       │   ├── useAuthForm.js        # Logic login form (tự redirect /admin nếu pure admin bị 403 /api/me)
│       │   └── AuthForm.jsx          # UI login/signup form
│       └── admin/
│           ├── AdminWorkspace.jsx    # DEV-only Mock Workspace (chỉ lazy-load khi DEV && !BASE_URL)
│           ├── admin.css             # Toàn bộ stylesheet của không gian quản trị (responsive desktop/tablet/mobile)
│           ├── adminAssets.js        # Loader ảnh/icon admin qua Vite import.meta.glob
│           ├── adminErrors.js        # Bộ lõi: format tiền/số/ngày, mapping lỗi, 3-way merge, spec/option/voucher/settings validators
│           ├── shared.jsx            # UI primitives: Icon, PageHeading, Panel, Badge, Empty, Alert, AdminTable, Pagination
│           ├── useListState.js       # Quản lý URL search params, parsePageParam (BigInt), useUrlSyncedInput (debounce)
│           ├── live/
│           │   ├── liveAdminContext.js        # Context cung cấp notify/notice toast toàn cục trong live admin
│           │   ├── liveCapabilities.js        # Feature flags: StoreSettings & Voucher claimableByCode
│           │   ├── LiveAdminWorkspace.jsx     # Auth gate, ROLE_ADMIN probe, Sidebar/Drawer focus trap, Sub-routes
│           │   ├── LiveShared.jsx             # AdminErrorAlert (hiển thị violations/fieldErrors/Reload) & LivePendingScreen
│           │   ├── LiveProductsScreen.jsx     # Danh sách sản phẩm + filter + lifecycle quick action dialog
│           │   ├── LiveProductEditor.jsx      # Tạo/sửa thông tin chung + vòng đời + readiness + Archive dialog + 3-way merge
│           │   ├── LiveVariantPanel.jsx       # CRUD biến thể + options + specs v1 (PATCH & PUT) + 3-way merge
│           │   ├── LiveGalleryPanel.jsx       # Upload ảnh 3 bước, attach/retry pendingUpload, primary, reorder, remove
│           │   ├── LiveTaxonomyScreen.jsx     # Quản lý Categories (cây + chặn cycle) & Brands + 3-way merge
│           │   ├── LiveInventoryScreen.jsx    # Danh sách tồn kho + panel lịch sử biến động
│           │   ├── LiveStockDialog.jsx        # Dialog nhập kho/kiểm kê gắn với pendingStockCommands
│           │   ├── pendingStockCommands.js    # External store (useSyncExternalStore) giữ idempotency operationId
│           │   ├── LiveOrdersScreen.jsx       # Danh sách đơn hàng + chi tiết đơn (kèm panel Payment + guard VNPAY) + dialog Hoàn tất/Hủy
│           │   ├── LiveCancellationRequestsScreen.jsx # Danh sách yêu cầu hủy đơn VNPAY + dialog Duyệt hoàn điểm / Từ chối
│           │   ├── LiveCustomersScreen.jsx    # Danh sách khách hàng + chi tiết + dialog Tạm khóa/Kích hoạt + panel Ví điểm & Cash-out
│           │   ├── pendingCashOutCommands.js  # External store giữ Idempotency-Key rút tiền mặt qua unmount/uncertain error
│           │   ├── LiveVouchersScreen.jsx     # Danh sách voucher + form tạo/sửa (claimableByCode + categoryId) + dialog Cấp voucher
│           │   ├── LiveStatisticsScreen.jsx   # Tab Doanh số (/sales/statistics + so sánh kỳ + múi giờ + CSV export) & Tab Hành vi (URL-synced)
│           │   ├── LiveProductOverviewScreen.jsx # Tổng quan hiệu suất bán theo sản phẩm (URL-synced)
│           │   └── LiveSettingsScreen.jsx     # Cài đặt cửa hàng, phí ship, phương thức TT, chi nhánh, banner, SP nổi bật, 3-way merge, revisions
│           └── [Mock Preview files]  # AdminProvider.jsx, adminContext.js, catalogModel.js, operationsModel.js,
│                                     # importModel.js, useDraftNavigation.js, previewMedia.js, download.js,
│                                     # ProductsScreen.jsx, ProductEditor.jsx, TaxonomyScreen.jsx, OrdersScreen.jsx,
│                                     # CustomersScreen.jsx, PromotionsScreen.jsx, StatisticsScreen.jsx,
│                                     # OverviewScreen.jsx, SettingsScreen.jsx, ImportScreen.jsx, StockDialog.jsx
├── tests/
│   ├── adminLiveApi.test.js          # ~1800 dòng test toàn bộ live API, lossless JSON, 3-way merge, stock store, validators
│   ├── adminCatalog.test.js          # Unit test mô hình mock catalog
│   ├── adminOperations.test.js       # Unit test mô hình mock orders/promotions/CSV
│   └── navigation.test.js            # Unit test getSafeReturnDestination & admin route safety
└── tasks/
    ├── admin-live-integration/       # Plan, review.md, browser-smoke.mjs, live-backend-smoke.mjs
    └── admin-refinement/             # backend-issues.md, review.md, independent-review.md, coverage.md
```

### 2.2 Giải thích các thành phần cốt lõi (Tại sao → Làm gì → Triển khai → Tương tác)

#### 1) `src/api/client.js` + `src/api/tokenStore.js` — Tầng vận chuyển HTTP & bảo mật phiên
- **Tại sao cần:** Backend Java trả về nhiều ID `long` (64-bit) và số tiền VND `BigDecimal` (tối đa 30 chữ số) vượt `Number.MAX_SAFE_INTEGER` ($2^{53}-1 \approx 9\times 10^{15}$). Nếu dùng `JSON.parse()` mặc định sẽ làm tròn sai số tiền hoặc sai ID khách hàng. Đồng thời, token refresh dùng cơ chế **single-use rotation** nên hai request đồng thời hết hạn không được phép cùng gửi `refreshToken`.
- **Nó làm gì:**
  - `parseJsonLossless(text)` duyệt JSON thủ công, giữ nguyên token số vượt 53-bit dưới dạng chuỗi và đánh dấu key bằng symbol `EXACT_NUMBER_KEYS`; riêng object `technicalSpecifications` được hydrate thành thực thể `ExactJsonNumber`.
  - `stringifyJsonLossless(value)` xuất `ExactJsonNumber` trực tiếp thành số JSON thô (không bọc dấu ngoặc kép) để backend Jackson parse thành `BigInteger`/`BigDecimal`.
  - Khi còn phiên, client làm mới access token trước khi gửi nếu còn tối đa 30 giây. Với `autoRefresh: false`, client cũng làm mới trước khi gửi nếu thiếu access token. Cờ này ngăn gửi lại thao tác sau `401`. Các request cho phép retry có thể làm mới và gửi lại một lần. `refreshFlight` gộp yêu cầu cùng phiên, Web Locks điều phối giữa các tab nếu trình duyệt hỗ trợ.
  - **Session generation fence (`assertSession(generation)`):** Mỗi lần login/logout/external-tab-logout đều tăng `currentGeneration`. Mọi response đến muộn từ phiên cũ sẽ bị chặn với `409 SESSION_CHANGED`, ngăn rò rỉ dữ liệu giữa các tài khoản.
  - Nếu refresh gặp lỗi mạng hoặc `5xx`, client khóa các lần refresh tiếp theo của cùng generation. `AuthProvider` nhận sự kiện qua `subscribeSessionRecovery` cả khi lỗi phát sinh từ mutation. Khi thấy `409 SESSION_RECOVERY_REQUIRED`, chọn **Đăng nhập lại**.
  - `handleSessionExpired` dọn phiên và cache riêng tư. Nếu đang ở trang được bảo vệ, ứng dụng chuyển đến `/login`, giữ đường dẫn quay lại và hiện thông báo hết phiên.
- **Đoạn kiểm tra trước khi gửi** trong `src/api/client.js`
  ```js
  if (auth && tokens.hasSession() &&
      (tokens.isAccessExpiringSoon(30_000) || (!tokens.getAccess() && !autoRefresh))) {
    await refreshSession();
    assertSession(generation);
  }
  ```

#### 2) `src/features/admin/adminErrors.js` — Bộ não dùng chung cho lỗi, format, validation & 3-way merge
- **Tại sao cần:** Backend có nhiều nhóm exception khác nhau (`CATALOG_*`, `INVENTORY_*`, `ORDER_*`, `ADMIN_VOUCHER_ERROR`, `STORE_SETTINGS_*`, RFC 7807 `ProblemDetail`) và nhiều màn hình cần xử lý xung đột phiên bản (`409`) mà không làm mất dữ liệu admin đang gõ dở.
- **Nó làm gì (~1040 dòng):**
  - **Localized Labels & Error Formatter (`formatAdminError`):** Chuyển `ApiError` thành `{ message, code, details[], isStale }`, tách `violations[]`, `fieldErrors{}`, chi tiết sàn giữ chỗ (`onHand`/`reserved`/`available`), chi tiết phiên bản (`expectedVersion` vs `currentVersion`), và giải mã thông điệp chi tiết cho `ADMIN_VOUCHER_ERROR` / `CATALOG_VALIDATION_FAILED` / `CATALOG_INVALID_TRANSITION`.
  - **Lossless Formatters:** `money(value)` và `formatInteger(value)` dùng `BigInt` trước khi format theo `vi-VN`, hỗ trợ cả `ExactJsonNumber` lẫn chuỗi thập phân dài.
  - **3-Way Reconciliation Engine:** `reconcileThreeWay(base, local, server, fields)` phân loại từng field thành `autoMerged` (chỉ server đổi), `keptLocal` (chỉ local đổi), `converged` (2 bên đổi giống nhau), và `conflicts` (2 bên đổi khác nhau). `makeConflictChoiceToken` + `getBoundConflictChoice` gắn chặt lựa chọn của admin vào revision + giá trị hiện tại: nếu server lại tiến lên phiên bản mới hoặc admin sửa lại draft, lựa chọn cũ tự động bị vô hiệu để ép xác nhận lại.
  - **Spec/Option & Date/Voucher/Store Validators:** `specDocumentToRows` ↔ `rowsToSpecDocument`, `optionsMapToRows` ↔ `rowsToOptionsMap`, `dateInputToUtcStart`/`dateInputToUtcDayStart`/`localDatetimeInputToIso` (chặn ngoài khoảng `[0001-01-01T00:00:00Z, +10000-01-01T00:00:00Z)`), `buildVoucherPatchPayload`, `validateStoreSettingsDraft`.
- **Tương tác:** Được import bởi hầu hết mọi `Live*Screen.jsx` và `LiveShared.jsx`.
- **Triển khai thực tế — gắn token chống áp nhầm lựa chọn merge (`src/features/admin/adminErrors.js:339-348`):**
  ```js
  export function makeConflictChoiceToken(revisionKey, conflict) {
    return `${String(revisionKey ?? '')}|${conflict.key}|${canonicalJson(conflict.local)}|${canonicalJson(conflict.server)}`;
  }

  export function getBoundConflictChoice(choices, revisionKey, conflict) {
    const entry = choices?.[conflict.key];
    if (!entry || typeof entry !== 'object') return null;
    if (entry.token !== makeConflictChoiceToken(revisionKey, conflict)) return null;
    return entry.side === 'local' || entry.side === 'server' ? entry.side : null;
  }
  ```

#### 3) `src/features/admin/useListState.js` — Đồng bộ bộ lọc, phân trang & tìm kiếm với URL
- **Tại sao cần:** Khi admin lọc đơn hàng/sản phẩm, bấm vào trang chi tiết rồi bấm Back, mọi bộ lọc và số trang phải được giữ nguyên; đồng thời người dùng có thể tự sửa `?page=999999999999` trên URL gây tràn offset backend.
- **Nó làm gì:**
  - `useListState({ maxOffset })`: đọc/ghi `useSearchParams` (với `{ replace: true }`), tự xóa `page` khi đổi bộ lọc khác, chỉ chấp nhận `size` trong `[10, 25, 50]`.
  - `parsePageParam`: dùng `BigInt` để kiểm tra `(page - 1) * size > maxOffset` (ví dụ `10_000` cho Sales Overview, `2_147_483_647` cho Products/Orders/Customers/Vouchers).
  - `useUrlSyncedInput(urlValue, onCommit, { delay = 300, navigationKey })`: debounce ô tìm kiếm 300ms nhưng vẫn tự đồng bộ lại input khi người dùng bấm Back/Forward hoặc bấm "Xóa bộ lọc".
- **Triển khai thực tế (`src/features/admin/useListState.js:7-33`):**
  ```js
  export function parsePageParam(
    raw,
    { size = 10, maxOffset = DEFAULT_MAX_OFFSET, maxPage = DEFAULT_MAX_PAGE } = {},
  ) {
    if (raw === null || raw === undefined || String(raw).trim() === '') {
      return { page: 1, invalidPage: false, invalidOffset: false };
    }
    const trimmed = String(raw).trim();
    if (!/^[1-9][0-9]*$/.test(trimmed)) {
      return { page: 1, invalidPage: true, invalidOffset: false };
    }
    const bigPage = BigInt(trimmed);
    const zeroBased = bigPage - 1n;
    if (zeroBased > BigInt(maxPage - 1)) {
      return { page: maxPage, invalidPage: false, invalidOffset: true };
    }
    const page = Number(bigPage);
    const invalidOffset =
      maxOffset !== null && maxOffset !== undefined && zeroBased * BigInt(size) > BigInt(maxOffset);
    return { page, invalidPage: false, invalidOffset };
  }
  ```

#### 4) `src/features/admin/live/pendingStockCommands.js` — Máy trạng thái Idempotency cho tồn kho
- **Tại sao cần:** Nhập kho/kiểm kê là thao tác tiền-hàng nhạy cảm. Nếu mạng chập chờn hoặc server trả `5xx` đúng lúc đang ghi, admin có thể đóng dialog rồi mở lại gửi lần 2 với `operationId` mới → **cộng tồn kho 2 lần**.
- **Nó làm gì:** Lưu trạng thái lệnh theo khóa `${generation}:${variantId}` trong bộ nhớ module (tồn tại kể cả khi `LiveStockDialog` bị unmount) và phát sự kiện cho React qua `useSyncExternalStore`.
  - Trạng thái: `pending` (khóa dialog, cấm đóng/thay lệnh) → `uncertain` (lỗi mạng `status=0`, `5xx`, hoặc `INVENTORY_CONCURRENT_CONFLICT` → khóa toàn bộ ô nhập, giữ nguyên `operationId` để nút *"Thử lại cùng mã thao tác"* replay idempotent, hoặc cho phép admin chủ động bấm *"Bắt đầu thao tác mới"*) → `settledSuccess` / `settledDefiniteError`.
  - Tự dọn sạch khi `generation` đổi (đăng xuất hoặc đổi tài khoản).
- **Triển khai thực tế (`src/features/admin/live/pendingStockCommands.js:104-116`):**
  ```js
  export async function executePendingStockCommand({ generation, variantId, command, executor }) {
    const key = keyFor(generation, variantId);
    const current = pendingCommands.get(key);
    if (current?.status === 'pending') {
      throw new Error('Thao tác tồn kho trước đó vẫn đang được xử lý.');
    }
    if (current?.status === 'uncertain' && current.operationId !== command.operationId) {
      throw new Error('Cần thử lại thao tác chưa rõ kết quả bằng cùng mã thao tác hoặc hủy thao tác cũ trước.');
    }
    // ... thực thi executor và chuyển trạng thái pending -> uncertain | settledSuccess | settledDefiniteError
  }
  ```

#### 5) `src/features/admin/live/liveCapabilities.js` — Feature Flags gắn với nhánh Backend
- **Tại sao cần:** Sau khi `Backend-SWE` merge PR #40 vào `main` (`61daa0c`), cả `/api/admin/store-settings` lẫn `claimableByCode` đều đã là tính năng chính thức trên `main`. Do đó cả hai cờ hiện **mặc định bật (`true`)**, và chỉ tắt khi đặt tường minh `=false` (hoặc `0`) để tương thích ngược với bản build backend cũ hơn.
- **Triển khai:**
  ```js
  export function isStoreSettingsEnabled(overrideEnv) {
    const env = readEnv(overrideEnv);
    const raw = String(env?.VITE_ADMIN_STORE_SETTINGS_ENABLED ?? '').trim().toLowerCase();
    if (raw === 'false' || raw === '0') return false;
    return true;
  }
  export function isVoucherCodeClaimEnabled(overrideEnv) {
    const env = readEnv(overrideEnv);
    const raw = String(env?.VITE_ADMIN_VOUCHER_CODE_CLAIM_ENABLED ?? '').trim().toLowerCase();
    if (raw === 'false' || raw === '0') return false;
    if (raw === 'true' || raw === '1') return true;
    return isStoreSettingsEnabled(env);
  }
  ```
- **Tương tác:** `LiveAdminWorkspace` dùng `isLiveStoreSettingsEnabled()` để ẩn/hiện menu & route `/admin/settings`; `LiveVouchersScreen` dùng `isLiveVoucherCodeClaimEnabled()` khi tạo mới voucher (khi **sửa** voucher, UI tự nhận biết bằng `typeof voucher.definition.claimableByCode === 'boolean'`). `App.jsx` tách lazy import sao cho production / live-API build chỉ đóng gói `LiveAdminWorkspace`, không kéo 13 file Mock Preview vào production chunk.

#### 6) Sơ đồ phụ thuộc giữa các module Admin

```mermaid
graph LR
  App["App.jsx"] -->|Live mode| LAW["LiveAdminWorkspace.jsx"]
  App -->|DEV Mock only| AW["AdminWorkspace.jsx + AdminProvider.jsx"]
  LAW --> Auth["useAuth() / AuthProvider"]
  LAW --> Cap["liveCapabilities.js"]
  LAW --> Ctx["LiveAdminContext"]
  LAW --> Screens["Live*Screen.jsx (12 screens)"]
  Screens --> Shared["shared.jsx + LiveShared.jsx"]
  Screens --> Errors["adminErrors.js"]
  Screens --> ListH["useListState.js"]
  Screens --> Dialogs["Dialog / Button / FormField"]
  LiveStock["LiveStockDialog.jsx"] --> PSC["pendingStockCommands.js"]
  Screens --> ApiMods["src/api/admin*.js"]
  ApiMods --> Client["src/api/client.js"]
  ApiMods --> Media["src/api/media.js"]
  Client --> Token["src/api/tokenStore.js"]
```

---

## 3. Luồng hoạt động chi tiết (End-to-End Workflows)

### 3.1 Authentication, Authorization & Session Lifecycle

**Tại sao luồng Auth của Admin đặc biệt?**
Trên Backend, `GET /api/me` không trả `role`/`authorities` và yêu cầu quyền `MANAGE_USER_PROFILE` (chỉ được gán cho `ROLE_USER`). Do đó có **4 nhóm người dùng** khi truy cập `/admin/*`:
1. **Guest (chưa đăng nhập):** `status === 'guest'` → hiện màn *"Yêu cầu đăng nhập quản trị viên"* kèm link `/login` truyền `state={{ from: location }}`.
2. **Customer (`ROLE_USER`):** `/api/me` trả `200`, nhưng probe quản trị trả `403` → hiện màn *"Không có quyền quản trị viên"* kèm nút Đăng xuất / Đổi tài khoản.
3. **Full Admin (`ROLE_ADMIN + ROLE_USER`):** `/api/me` trả `200` (có tên hiển thị) và probe trả `200` → vào `LiveWorkspaceShell`.
4. **Pure Admin (chỉ có `ROLE_ADMIN`):** `/api/me` trả **`403`** (`AuthProvider` đặt `status = 'error', error.status = 403`), nhưng `LiveAdminWorkspace` vẫn cho chạy probe (`canProbeAdmin = status === 'authenticated' || (status === 'error' && error?.status === 403)`). Ngoài ra:
   - Khi Live Admin được bật và tải hồ sơ sau đăng nhập trả `403`, `useAuthForm.js` và `GoogleCallbackPage.jsx` giữ đích Admin hợp lệ hoặc chuyển về `/admin` để kiểm tra quyền. Callback Google chỉ ghi phiên khi trang vẫn đang hoạt động.
   - `GuestRoute.jsx`, `ProtectedRoute.jsx` và `Header.jsx` nhận diện nhánh `403` để cung cấp đường quay về `/admin` thay vì lặp nút "Thử lại".

**Triển khai cổng kiểm tra quyền (`src/features/admin/live/LiveAdminWorkspace.jsx:263-283`):**
```jsx
export default function LiveAdminWorkspace() {
  const { user, status, error, generation, retryBootstrap, logout } = useAuth();
  const location = useLocation();
  const canProbeAdmin =
    status === 'authenticated' || (status === 'error' && error?.status === 403);

  const probeQuery = useQuery({
    queryKey: ['admin', 'access', generation],
    queryFn: async ({ signal }) => {
      const res = await listAdminProducts({ page: 0, size: 1 }, { signal, expectedStatus: 200 });
      if (!isValidAdminProbeResponse(res)) {
        throw new ApiError(502, 'Phản hồi kiểm tra quyền quản trị không đúng định dạng.', {
          code: 'CONTRACT_MISMATCH',
        });
      }
      return res;
    },
    enabled: canProbeAdmin,
    retry: false,
    staleTime: 60 * 1000,
  });
```

```mermaid
sequenceDiagram
  autonumber
  actor U as Người dùng
  participant Router as App / LiveAdminWorkspace
  participant Login as AuthForm / useAuthForm
  participant Auth as AuthProvider + tokenStore
  participant BE as Backend API

  U->>Router: Truy cập /admin/orders
  Router->>Auth: Kiểm tra status
  alt Guest (chưa có refreshToken)
    Router-->>U: Hiển thị cổng "Yêu cầu đăng nhập quản trị viên"
    U->>Login: Click "Đăng nhập" (state.from = /admin/orders)
    U->>Login: Nhập email/username + password
    Login->>BE: POST /api/auth/login
    BE-->>Login: 200 + Header Authorization: Bearer <jwt> + Body {refreshToken}
    Login->>Auth: storeSession() + generation++ + clearPrivate()
    Auth->>BE: GET /api/me
    alt ROLE_USER hoặc Full Admin
      BE-->>Auth: 200 PrivateUserResponse
      Login->>Router: navigate(getSafeReturnDestination(from)) -> /admin/orders
    else Pure ROLE_ADMIN (thiếu MANAGE_USER_PROFILE)
      BE-->>Auth: 403 Forbidden
      Login->>Router: Nhận diện 403 + đích /admin/* -> navigate('/admin/orders')
    end
  end

  Router->>BE: Probe: GET /api/admin/catalog/products?page=0&size=1
  alt 200 + đúng schema {items, totalItems, page, size}
    BE-->>Router: 200 OK
    Router-->>U: Mount LiveWorkspaceShell (mở toàn bộ /admin/*)
  else 403 / 401
    BE-->>Router: 403 Forbidden
    Router-->>U: Hiển thị "Không có quyền quản trị viên"
  else 502 / sai schema
    Router-->>U: Ném CONTRACT_MISMATCH
  end
```

**Bảo vệ bổ sung khi kết thúc phiên:**
- `AuthProvider.jsx:10`: mảng `privateQuery` bao gồm `'admin'` → khi `logout()` hoặc nhận sự kiện `storage` từ tab khác đăng xuất, toàn bộ query `['admin', ...]` bị `cancelQueries` và `removeQueries` ngay lập tức.
- Mọi `useQuery` trong `live/` đều nhúng `generation` vào `queryKey` (ví dụ `['admin', 'orders', 'list', generation, ...]`), bảo đảm không bao giờ đọc nhầm cache từ phiên trước.
- `getSafeReturnDestination` kiểm tra đường dẫn nội bộ, loại các route xác thực kể cả `/forgot-password`, `/reset-password`, `/login/forget` và `/login/reset`. Các trang khôi phục mật khẩu nằm ngoài `GuestRoute`. Thay đổi phiên trong lúc đặt lại mật khẩu không đăng xuất phiên mới.

---

### 3.2 Pattern chung: Loading, Error Handling & 3-Way Concurrency Merge

1. **Quản lý Loading:**
   - Lần tải đầu: hiển thị `<div className="admin-loading" role="status">...</div>`.
   - Đang gửi mutation: vô hiệu hóa nút submit / toàn bộ panel liên quan (`isMutating`, `isGalleryBusy`, `isInFlight`) và khóa `Dialog` (`dismissible={false}`) để tránh đóng giữa chừng.
2. **Xử lý Lỗi (`AdminErrorAlert`):**
   - Mọi lỗi API đi qua `formatAdminError(err)` trong `adminErrors.js`.
   - Nếu `isStale === true` (`CATALOG_STALE_VERSION`, `CATALOG_CONCURRENT_CONFLICT`, `STORE_SETTINGS_STALE`) và component truyền `onReload`, nút **"Tải lại dữ liệu mới nhất"** sẽ tự xuất hiện.
   - Các lỗi validation backend (`violations[]`, `fieldErrors{}`) được render thành danh sách gạch đầu dòng rõ ràng ngay dưới thông báo chính.
3. **3-Way Reconciliation (áp dụng ở `LiveProductEditor`, `LiveVariantPanel`, `LiveTaxonomyScreen`, `LiveSettingsScreen`):**
   - Khi admin đang sửa bản nháp dựa trên `v1` mà server đã lên `v2` (do admin khác sửa hoặc do thao tác ảnh/biến thể):
     1. So sánh `base` (`v1`) với `local` (draft) và `server` (`v2`) từng trường.
     2. Trường chỉ server đổi → tự động gộp (`autoMerged`).
     3. Trường chỉ local đổi → giữ nguyên bản nháp (`keptLocal`).
     4. Trường cả 2 bên đổi khác nhau → hiển thị radio chọn **"Bản nháp"** hoặc **"Máy chủ"** (gắn `token` theo revision + cặp giá trị để chống áp nhầm nếu server đổi tiếp lên `v3`).
     5. Nút Lưu bị khóa cho tới khi admin áp dụng hợp nhất hoặc hủy bản nháp tải bản máy chủ.

---

### 3.3 Luồng chi tiết từng màn hình Admin

#### A. Sản phẩm & Vòng đời (`LiveProductsScreen.jsx`, `LiveProductEditor.jsx`)
- **Danh sách (`/admin/products`):**
  - URL params (`useListState`): `page`, `size`, `q` (debounced 300ms), `status`, `category`, `descendants` (chỉ gửi `includeDescendants` khi có `categoryId`), `brand`, `sort` (`name,asc|desc`, `id,asc|desc`).
  - Tự động tải toàn bộ danh mục và thương hiệu cho bộ lọc qua `listAllAdminTaxonomy` (phân trang `size=100`, khử trùng lặp theo `Map` ID). Nếu lỗi tải taxonomy, hiển thị `<AdminErrorAlert>` kèm nút thử lại.
  - Nếu trang hiện tại vượt tổng số trang (ví dụ sau khi lọc/xóa), `useEffect` tự kéo về trang hợp lệ cuối cùng.
  - Thao tác nhanh trên dòng mở `Dialog` xác nhận gọi `transitionAdminProduct` (`publish` / `unpublish` / `restore`), sau đó invalidate cả `['admin', 'products']` và `['admin', 'inventory']`.
- **Tạo & Sửa (`/admin/products/new` & `/admin/products/:productId/edit`):**
  - Tạo mới (`isNew`): gọi `POST /api/admin/catalog/products` (chỉ kèm `expectedBrandVersion` khi chọn thương hiệu) → tạo sản phẩm `DRAFT` → `navigate('/admin/products/:id/edit', { replace: true })` để mở tiếp 2 panel Biến thể và Hình ảnh.
  - Chỉnh sửa: chỉ gửi những trường thực sự thay đổi trong `PATCH` (kèm `expectedVersion` và `expectedTaxonomyVersion` dạng **chuỗi**). Chỉ yêu cầu `selectedBrand` đã tải khi thương hiệu thực sự bị đổi.
  - Vòng đời ở cột phải: hiển thị badge trạng thái, `Product v{version} · Taxonomy v{taxonomyVersion}`, thẻ **Điều kiện đăng bán** (`publicationReadiness.eligible` + danh sách `violations`), và các nút `publish` / `unpublish` / `archive` / `restore`. Bấm **Lưu trữ (`archive`)** mở `Dialog` xác nhận; khi sản phẩm ở trạng thái `ARCHIVED`, toàn bộ form thông tin chung, panel biến thể và panel ảnh đều hiển thị cảnh báo và bị khóa chỉnh sửa cho đến khi **Khôi phục**.

#### B. Biến thể & Thông số kỹ thuật (`LiveVariantPanel.jsx`)
- **Tạo / Sửa biến thể:**
  - Chuyển đổi qua lại giữa JSON backend và các dòng editable trên UI: `optionsMapToRows` ↔ `rowsToOptionsMap` và `specDocumentToRows` ↔ `rowsToSpecDocument`.
  - Giá bán VND phải là số nguyên không âm, cho phép `0`, từ chối `-1`, `01` và `1.5`. `toExactVndAmount()` giữ chính xác số nguyên lớn bằng `exactJsonNumber`.
  - **Thông số kỹ thuật (`schema_version: 1`):** kiểm tra khóa theo regex `/^[a-z][a-z0-9_]*$/` (không trùng), hỗ trợ 4 kiểu: `string`, `number` (dùng `toSpecJsonNumber` giữ số lớn/nhiều chữ số có nghĩa), `boolean`, và `quantity` (`{ value, unit }`).
  - Hỗ trợ 2 chế độ lưu cho biến thể đã có: **"Lưu biến thể"** (`PATCH`, chỉ gửi trường đổi) và **"Chỉ thay thông số (PUT)"** (`PUT .../specifications`).
  - Bật/tắt biến thể gọi `POST .../enable` hoặc `.../disable` kèm revision hiện tại; bấm **"Tồn kho"** mở ngay `LiveStockDialog` cho biến thể đó.

#### C. Thư viện ảnh & Upload 3 bước (`LiveGalleryPanel.jsx` + `src/api/media.js`)
- **Pre-validation trước khi gọi S3 (tránh rác lưu trữ):** chặn ngay ở client nếu sản phẩm `ARCHIVED`, đã đủ 10 ảnh, MIME không thuộc `image/jpeg|png|webp`, hoặc dung lượng ngoài `[1 byte, 10 MiB]`.
- **Luồng 3 bước + gắn vào sản phẩm:**
  1. `POST /api/image-uploads` (`{ contentType }`) → nhận `{ id, uploadUrl, expiresAt }`.
  2. `PUT <uploadUrl>` trực tiếp lên S3/LocalStack bằng `fetch` với `credentials: 'omit'`, `referrerPolicy: 'no-referrer'`, `redirect: 'error'` (không gắn Bearer token ứng dụng lên URL bên ngoài).
  3. `POST /api/image-uploads/{id}/complete` → nhận `{ id, finalUrl }`.
  4. `POST /api/admin/catalog/products/{productId}/images` (lược bỏ `isPrimary` để backend tự gán nguyên tử dưới khóa nếu đây là ảnh đầu tiên).
- **Khôi phục lỗi gắn ảnh (`pendingUpload`):** Nếu bước 1–3 thành công nhưng bước 4 thất bại (ví dụ `409 CATALOG_STALE_VERSION`), component lưu lại `pendingUpload` và hiện nút **"Gắn lại ảnh đã tải lên"** (không cần upload file lên S3 lại).
- **Mutual exclusion (`isGalleryBusy`):** khóa đồng thời tất cả nút upload / đặt ảnh chính / đưa lên / đưa xuống / gỡ ảnh khi có bất kỳ mutation nào đang chạy. Nút **Gỡ ảnh** bị khóa nếu đó là ảnh duy nhất của sản phẩm đang `PUBLISHED`.

#### D. Danh mục & Thương hiệu (`LiveTaxonomyScreen.jsx`)
- Dùng chung 1 component với prop `kind="categories" | "brands"`.
- **Categories:** dựng cây phân cấp (`buildCategoryRows`) có chống vòng lặp dữ liệu lỗi; pin `taxonomyVersion` vào từng `draft` khi chọn hoặc tạo mới (nút "Thêm danh mục" bị khóa khi danh sách chưa tải xong); dropdown **Danh mục cha** tự tính BFS loại bỏ chính danh mục đang sửa **và toàn bộ hậu duệ** để tránh lỗi cycle `422`.
- **Delete & Concurrency:** Xóa mở `Dialog` xác nhận; gửi `expectedVersion` (và `expectedTaxonomyVersion` cho category) qua query string. Nếu gặp `409` trong lúc xóa hoặc sửa, nút tải lại (`reloadConflictKeepingDraft`) giữ nguyên draft, hiển thị `reloadError` / `serverSyncNotice` ngay trong dialog (nếu đang mở) hoặc chuyển sang giao diện 3-way conflict merge.

#### E. Tồn kho & Điều chỉnh kho (`LiveInventoryScreen.jsx`, `LiveStockDialog.jsx`, `pendingStockCommands.js`)
- **Danh sách (`/admin/inventory`):** Tìm theo tên sản phẩm / SKU, lọc theo trạng thái sản phẩm (`PUBLISHED`, `DRAFT`, `UNPUBLISHED`, `ARCHIVED`). Mọi số lượng (`onHand`, `reserved`, `available`, `delta`) đều từ backend trả về dạng **chuỗi** để hỗ trợ `BIGINT`.
- **Nhật ký biến động:** Cột phải gọi `GET /api/admin/inventory/variants/{variantId}/history` có phân trang riêng; key từng dòng là `${adminId}-${operationId}` (khớp khóa duy nhất `(admin_id, operation_id)` của DB); sau khi điều chỉnh kho thành công tự reset về trang 1 để thấy bản ghi mới nhất.
- **Dialog điều chỉnh (`LiveStockDialog`):**
  - 2 chế độ: **Nhập kho bổ sung** (`POST /replenishments`, `delta > 0`, `reason` tùy chọn) và **Điều chỉnh kiểm kê** (`POST /corrections`, `delta != 0`, `reason` bắt buộc).
  - Kiểm tra giới hạn Java `long` (64-bit) bằng `BigInt`, độ dài lý do ≤ 500 code points, hiển thị `previewAfter` và cảnh báo ngay nếu `onHand + delta < reserved`.
  - Khóa submit nếu `productStatus === 'ARCHIVED'` hoặc `stockStatus === 'UNAVAILABLE'`.
  - Gắn `clearPendingStockSuccess(...)` trả boolean làm khóa nguyên tử tránh gọi trùng `notify`/`onSaved`/`onClose` giữa `useEffect` và `useMutation.onSuccess`.
  - Nếu nhận HTTP 200 nhưng thiếu `onHandAfter` hoặc `availableAfter` dạng chuỗi số nguyên, `adminInventory.js` báo lỗi 502 tại client. Dialog giữ `operationId` để thử lại. Đối chiếu lịch sử trước khi tạo mã mới.
  - **Giới hạn hiện tại** Khi có VNPay đang giữ hàng, số khả dụng trên Admin có thể cao hơn số khách mua được. Xem mục 7.2, BE-02.

#### F. Đơn hàng (`LiveOrdersScreen.jsx`)
- **Danh sách (`/admin/orders`):** Lọc theo 6 trạng thái (`PENDING`, `CONFIRMED`, `SHIPPING`, `COMPLETED`, `CANCELLED`, `FAILED`), tìm **khớp chính xác** `orderNumber` (≤ 128 ký tự), khoảng ngày `from`/`to` (đổi sang UTC ISO `[startOfLocalDay, nextLocalDayStart)`), sắp xếp `newest`/`oldest`. Kiểm tra `invalidDateInput` tách biệt với `invalidDateRange` (`rawFromIso >= rawToIso`).
- **Chi tiết (`/admin/orders/:orderId`):** Hiển thị snapshot sản phẩm/giá/tùy chọn, bảng tiền (chỉ thêm dấu `-` cho `voucherDiscount` khi > 0; hiển thị `pointsUsedVnd` & `cashPayableVnd` nếu đơn dùng điểm), thông tin giao hàng, timeline chuyển trạng thái, link tới hồ sơ khách hàng (có fallback `Khách hàng #id` khi `displayName` null).
- **Xử lý trạng thái** Chỉ hoàn tất đơn `SHIPPING` bằng `{ status: "COMPLETED" }`, bỏ trường `reason`. Hủy trực tiếp áp dụng cho đơn `PENDING` hoặc `CONFIRMED` đủ điều kiện, ngoại trừ VNPay. Nếu không có nút thao tác, đơn vẫn có thể đang xử lý. Xem BE-01.
- **Yêu cầu hủy VNPay** Dùng `/admin/cancellation-requests`. Duyệt sẽ hoàn vào ví điểm. Khi cập nhật đơn hoặc duyệt hủy, ứng dụng đánh dấu dữ liệu đơn hàng, tồn kho, khách hàng và doanh số cần tải lại. Sau mỗi quyết định, danh sách yêu cầu hủy cũng được cập nhật. Khi từ chối, chỉ hai nhóm yêu cầu hủy và đơn hàng cần tải lại.

#### G. Khách hàng (`LiveCustomersScreen.jsx`)
- **Danh sách (`/admin/customers`):** Backend tìm kiếm **khớp chính xác (`=`)** theo đúng 1 trường (`displayName`, `username`, `email`, `phone`, `id`) — khi đổi dropdown trường tìm kiếm, UI tự gọi `search.reset()` và `updateMany({ field, q: '' })` để không mang text cũ sang trường `id`. Validate `id` theo dương Java `long` (`isValidPositiveLongId`).
- **Chi tiết (`/admin/customers/:customerId`):** Hồ sơ chỉ đọc + lịch sử tạm khóa/kích hoạt lại.
  - **Tạm khóa (`SUSPENDED`):** gửi đúng 3 key `{ status: 'SUSPENDED', reason, internalNote }` (đều bắt buộc, 1–500 ký tự, cấm NUL).
  - **Kích hoạt lại (`ACTIVE`):** gửi đúng 3 key `{ status: 'ACTIVE', identityVerified: true, verificationCaseReference }` (bắt buộc tick xác nhận + mã hồ sơ duy nhất chưa từng dùng, 1–128 ký tự).
- **Rút tiền mặt** Mỗi lệnh có một `Idempotency-Key`. `adminPoints.js` đối chiếu loại `CASH_OUT` và số tiền âm với giá trị đã gửi. Thông báo hiển thị trị tuyệt đối mà không làm tròn số lớn. Phản hồi bị cắt hoặc sai dữ liệu được coi là chưa rõ kết quả, kể cả HTTP 200. Thử lại với cùng khóa và nội dung.
- Khi dialog đóng, panel ví có thể tiếp nhận kết quả thành công đúng một lần. Lệnh thành công làm mới dữ liệu điểm và doanh số ngay cả khi dialog đã bị tháo. Với lỗi xác định, form giữ số tiền và ghi chú để sửa. Đóng dialog sẽ xóa lỗi đó. Cả hai kho lệnh tồn kho và rút tiền đều nằm trong RAM. Sau khi tải lại trang, hãy đối chiếu sổ cái hoặc lịch sử trước khi tạo lệnh mới.

#### H. Khuyến mãi / Voucher (`LiveVouchersScreen.jsx`)
- **Danh sách (`/admin/promotions`):** Lọc `q` (≤ 200 UTF-16 code units), `type`, `status`, `sort` (`NEWEST|OLDEST|CODE_ASC|CODE_DESC`), hiển thị nhãn `Nhập mã`/`Cấp trực tiếp` nếu backend trả `claimableByCode`.
- **Tạo / Sửa (`/admin/promotions/new` & `/:voucherId/edit`):**
  - Validate theo chuẩn Java/Hibernate: `title.length <= 200`, `description.length <= 2000`, `code` `/^[A-Z0-9_-]{1,64}$/`, tiền VND nguyên tối đa 30 chữ số (`isValidWholeVndAmount`), phần trăm `(0, 100]` tối đa 2 chữ số thập phân, thời gian `validFrom < validUntil` trong `[0001, 9999]`.
  - Phần xem trước kiểm tra `minimumSubtotal`. Với đơn mẫu 6.000.000₫, voucher 10% yêu cầu tối thiểu 7.000.000₫ sẽ hiển thị giảm 0₫.
  - **Voucher đóng băng (`grantCount > 0 || redeemedCount > 0`):** tự khóa các trường kinh tế (`code`, `discountType`, `discountValue`, `minimumSubtotal`, `maximumDiscount`, `validFrom`, `validUntil`, limits), chỉ cho sửa `title`, `description` (và `claimableByCode` nếu backend hỗ trợ). `buildVoucherPatchPayload(baseline, form, isFrozen)` chỉ gửi các trường đã thay đổi và không bao giờ gửi `enabled` vào `PATCH /vouchers/{id}`.
  - **Bật/tắt (`PATCH .../status`):** Cập nhật ngay cache `detailQuery` bằng `setQueryData` để nút đổi nhãn tức thì; `canToggleVoucherStatus` khóa bật lại nếu voucher `EXPIRED`, `EXHAUSTED`, hoặc `remainingGlobalUsage === 0`.
  - **Cấp voucher (`POST .../grants`):** Chỉ mở khi `voucher.status === 'ACTIVE'`; gửi `rawBody: '{"customerId":<digits>}'` để giữ nguyên ID 64-bit > 53-bit.

#### I. Thống kê & Tổng quan doanh số (`LiveStatisticsScreen.jsx`, `LiveProductOverviewScreen.jsx`)
- **Doanh số** Tab tại `/admin/statistics` gọi `/api/admin/sales/statistics`. Trang `/admin/products/overview` dùng `/api/admin/sales/overview`.
  - 4 preset kỳ báo cáo: `7 ngày`, `30 ngày (mặc định — không gửi from/to)`, `90 ngày`, `Tùy chọn ngày` (tính theo ngày **UTC**, bắt buộc đủ cặp `from` + `to`, khoảng tối đa 366 ngày UTC).
  - `queryKey` chứa `preset` để tránh đụng cache giữa `'30'` và `'custom'` khi chưa chọn xong ngày.
  - `maxOffset: 10_000` (khớp giới hạn backend `page * size <= 10000`).
  - **Xuất CSV** Giữ bộ lọc, đặt `page=0&size=100` cho `/api/admin/sales/statistics/export`. Phần xếp hạng chỉ gồm tối đa 100 sản phẩm đầu tiên. Giới hạn này không áp dụng cho các chỉ số tổng hợp.
  - Trình duyệt tải nguyên `Blob` để giữ BOM UTF-8. Khi không đọc được `Content-Disposition`, client định dạng ngày theo múi giờ báo cáo và trừ 1 ms khỏi mốc kết thúc loại trừ. Nếu thiếu khoảng ngày, tên dự phòng dùng ngày hiện tại theo múi giờ đã chọn.
- **Hành vi người dùng (`/api/admin/behavior/overview`):**
  - Chọn `days` ∈ `{7, 30, 90}`, hiển thị tổng hợp sự kiện (`VIEW`, `CLICK`, `SEARCH`, `ADD_TO_CART`, `PURCHASE`), top sản phẩm xem/nhấp nhiều (UUID link sang editor — do backend chưa trả tên SP), và từ khóa tìm kiếm phổ biến (ngưỡng ẩn danh ≥ 3 khách hàng khác nhau).

#### J. Cài đặt cửa hàng (`LiveSettingsScreen.jsx`)
- Mặc định bật trên backend `main`. Đặt `VITE_ADMIN_STORE_SETTINGS_ENABLED=false` để ẩn menu và hiển thị màn hình chờ tại `/admin/settings` mà không gọi API.
- Bốn tab gồm **Cửa hàng & Chi nhánh** (phí vận chuyển, phương thức thanh toán, tối đa 20 chi nhánh), **Banner trang chủ** (tối đa 10, tải lần lượt), **Sản phẩm nổi bật** (tối đa 12 sản phẩm `PUBLISHED`) và **Lịch sử cấu hình**.
- Nếu có phiên bản mới khi form chưa sửa, trình soạn thảo tự đồng bộ. Nếu còn bản nháp, `serverCandidate` giữ phiên bản mới để hợp nhất hoặc khôi phục. Khi đang tải ảnh, lưu hay tải lại, việc đồng bộ được hoãn đến khi thao tác kết thúc.
- Sau khi lưu, ứng dụng hủy GET đang chờ cho đúng phiên trước khi ghi kết quả PUT vào cache và bỏ qua phiên bản cũ hơn. Nếu gặp `409 STORE_SETTINGS_STALE`, tải bản mới và chọn cách hợp nhất trước khi lưu lại.

---

## 4. API Integration & hợp đồng với Backend

### 4.1 Các quy tắc "bẫy tích hợp" bắt buộc phải nhớ khi làm việc với Backend

| Quy tắc Backend | Chi tiết cần tuân thủ ở Frontend |
|---|---|
| **Strict JSON Keys** | Hầu hết các endpoint POST/PUT/PATCH dùng request reader thủ công — **gửi thừa key, key lạ, hoặc `reason: null` ở `COMPLETED` sẽ bị trả `400`**. |
| **Revision & Inventory dạng String** | `expectedVersion`, `expectedTaxonomyVersion`, `expectedBrandVersion` (Catalog) và `delta` (Inventory) **phải gửi dạng JSON string** (`"1"`, `"-3"`). Riêng `expectedVersion` của Store Settings là JSON number (`long`). |
| **Tên trường phân trang không đồng nhất** | **Catalog & Inventory** trả `totalItems`; **Orders, Customers, Vouchers, Sales, StoreSettings Revisions** trả `totalElements`. |
| **UUID viết thường** | Catalog và Media (`ImageUploadValidator`) **từ chối UUID chữ hoa** (`[0-9a-f]` only); Inventory & Sales chấp nhận không phân biệt hoa/thường. |
| **Định dạng Timestamp** | Orders, Customers, Vouchers yêu cầu ISO UTC kết thúc bằng `Z` (≤ microsecond); Sales chấp nhận `OffsetDateTime` và bắt buộc gửi **cả `from` lẫn `to` hoặc không gửi cả hai**. |
| **Access Token qua Header** | `POST /api/auth/login` và `/api/auth/refresh` trả Access JWT trong response header `Authorization: Bearer ...` (đòi hỏi backend gửi `Access-Control-Expose-Headers: Authorization`), còn `refreshToken` nằm trong JSON body. |
| **Upload S3 không gửi credentials** | `uploadImageBytes` phải gửi `PUT` thẳng tới presigned `uploadUrl` với `credentials: 'omit'` và **không gắn header `Authorization` của ứng dụng**. |

### 4.2 Bảng danh mục toàn bộ API Admin đang tích hợp

#### Auth & Media (dùng chung)
| Method & Endpoint | Hàm gọi FE (`src/api/`) | Mục đích & Payload / Response chính | Ghi chú Backend |
|---|---|---|---|
| `POST /api/auth/login` | `auth.js` → `login()` | Body `{ identifier, password }` → `200` + header `Authorization` + `{ tokenType, refreshToken, accessTokenExpiresIn, refreshTokenExpiresAt }` | `main` & `draft/version-1` |
| `POST /api/auth/refresh` | `client.js` → `refreshSession()` | Body `{ refreshToken }` → `200` (single-use rotation) | Làm mới trước khi gửi hoặc sau `401` theo mục 2.2 |
| `POST /api/auth/logout` | `auth.js` → `revokeToken()` | Body `{ refreshToken }` → `204` | Best-effort sau khi xóa local token |
| `GET /api/me` | `auth.js` → `getCurrentUser()` | `200 PrivateUserResponse` (hoặc **`403`** nếu tài khoản thuần `ROLE_ADMIN`) | Không trả `roles` |
| `POST /api/image-uploads` | `media.js` → `createImageUpload()` | Body `{ contentType }` (`image/jpeg\|png\|webp`) → `201 { id, uploadUrl, expiresAt }` | Yêu cầu `.authenticated()` |
| `PUT <uploadUrl>` | `media.js` → `uploadImageBytes()` | Raw binary body + `Content-Type: file.type`, `credentials: 'omit'` → `200` | Gọi trực tiếp LocalStack/S3 |
| `POST /api/image-uploads/{id}/complete` | `media.js` → `completeImageUpload()` | Không body → `200 { id, finalUrl }` | Gọi sau bước PUT thành công |

#### Admin Catalog (`src/api/adminCatalog.js` — Base: `/api/admin/catalog`, yêu cầu `ROLE_ADMIN`)
| Method & Endpoint | Hàm gọi FE | Query / Body chính | Response & Status |
|---|---|---|---|
| `GET .../products` | `listAdminProducts` | `page, size, q, status[], categoryId, includeDescendants, brandId, sort` | `200 { items, page, size, totalItems, totalPages, taxonomyVersion }` |
| `GET .../products/{id}` | `getAdminProduct` | Không query | `200 ProductDetail` (gồm `variants, images, publicationReadiness`) |
| `POST .../products` | `createAdminProduct` | `{ name, categoryId, brandId?, expectedBrandVersion?, description? }` | `201 ProductDetail` |
| `PATCH .../products/{id}` | `updateAdminProduct` | `{ expectedVersion, expectedTaxonomyVersion, expectedBrandVersion?, name?, categoryId?, brandId?, description? }` | `200 ProductDetail` (`409 CATALOG_STALE_VERSION`) |
| `POST .../products/{id}/{publish\|unpublish\|archive\|restore}` | `transitionAdminProduct` | `{ expectedVersion, expectedTaxonomyVersion }` | `200 ProductDetail` (`422 CATALOG_PUBLICATION_INVALID`) |
| `GET .../products/{id}/variants` | `listAdminVariants` | Không query | `200 { items, productVersion, taxonomyVersion }` |
| `POST .../products/{id}/variants` | `createAdminVariant` | `{ expectedVersion, expectedTaxonomyVersion, sku, sellingPrice:{amount,currency:'VND'}, options, technicalSpecifications, enabled }` | `201 VariantMutation` (`409 CATALOG_SKU_CONFLICT`) |
| `PATCH .../products/{id}/variants/{vid}` | `updateAdminVariant` | `{ expectedVersion, expectedTaxonomyVersion, ...changedFields }` | `200 VariantMutation` |
| `POST .../products/{id}/variants/{vid}/{enable\|disable}` | `setAdminVariantEnabled` | `{ expectedVersion, expectedTaxonomyVersion }` | `200 VariantMutation` |
| `GET/PUT .../products/{id}/variants/{vid}/specifications` | `getAdminVariantSpecifications` / `replaceAdminVariantSpecifications` | PUT body `{ expectedVersion, expectedTaxonomyVersion, technicalSpecifications }` | `200` |
| `GET .../products/{id}/images` | `getAdminProductImages` | Không query | `200 Gallery` |
| `POST .../products/{id}/images` | `attachAdminProductImage` | `{ expectedVersion, expectedTaxonomyVersion, imageId, altText, isPrimary?, displayOrder? }` | `201` (mới) / `200` (replay) |
| `PUT .../products/{id}/images/primary` | `setPrimaryAdminProductImage` | `{ expectedVersion, expectedTaxonomyVersion, imageId }` | `200 Gallery` |
| `PUT .../products/{id}/images/order` | `reorderAdminProductImages` | `{ expectedVersion, expectedTaxonomyVersion, imageIds[] }` | `200 Gallery` |
| `DELETE .../products/{id}/images/{imgId}` | `removeAdminProductImage` | Query `expectedVersion, expectedTaxonomyVersion, replacementImageId?` | `204` |
| `GET/POST/PATCH/DELETE .../categories` | `*AdminCategory*` | POST `{ expectedTaxonomyVersion, name, parentCategoryId? }`; PATCH/DELETE kèm `expectedVersion` | `200 / 201 / 204` |
| `GET/POST/PATCH/DELETE .../brands` | `*AdminBrand*` | POST `{ code, name }`; PATCH `{ expectedVersion, name }`; DELETE `?expectedVersion=` | `200 / 201 / 204` |

#### Admin Inventory, Orders, Customers, Vouchers, Sales, Behavior, Store Settings
| Nhóm & File FE | Method & Endpoint | Payload / Query chính | Response & Error codes nổi bật | Nhánh BE |
|---|---|---|---|---|
| **Inventory** (`adminInventory.js`) | `GET /api/admin/inventory/variants` | `page, size, q, status[]` | `200 { items, totalItems, ... }` (số lượng dạng chuỗi) | `main`+ |
| | `GET .../variants/{id}` & `/history` | `/history?page=&size=` | `200 AdminInventoryVariant` / `AdminInventoryPage` | `main`+ |
| | `POST .../variants/{id}/replenishments` | `{ operationId, delta: "10", reason? }` | `200` (idempotent); `409 INVENTORY_OPERATION_CONFLICT` | `main`+ |
| | `POST .../variants/{id}/corrections` | `{ operationId, delta: "-2", reason }` | `200`; `409 INVENTORY_RESERVATION_FLOOR` | `main`+ |
| **Orders** (`adminOrders.js`) | `GET /api/admin/orders` | `page, size, status, orderNumber, from, to, sort` | `200 { items, totalElements, ... }` | `main` |
| | `GET /api/admin/orders/{id}` | Không query | `200 { customer, order, transitions }` (gồm `order.payment`, `pointsUsedVnd`, `cashPayableVnd`; chưa có `cancellationRequest`/`timeline`) | `main` (`61daa0c`) |
| | `PATCH /api/admin/orders/{id}/status` | `{ status:'COMPLETED' }` (COD tự đánh dấu `PAID` + `confirmedBy`) hoặc `{ status:'CANCELLED', reason? }` (bị chặn `409` trên VNPAY) | `204`; `409 ORDER_CONFLICT`, `400 INVALID_ORDER_REQUEST` | `main` (`61daa0c`) |
| **Cancellations** (`adminCancellationRequests.js`) | `GET /api/admin/order-cancellation-requests` & `/{id}` | `status (REQUESTED\|REJECTED\|REFUNDED), page, size` | `200 { items, totalElements, ... }` / `CancellationRequestResponse` | `main` (`61daa0c`) |
| | `POST .../order-cancellation-requests/{id}/approve` | **Body bắt buộc rỗng** (`noBody`) | `200 CancellationRequestResponse` (`state:'REFUNDED'`, hoàn điểm) | `main` (`61daa0c`) |
| | `POST .../order-cancellation-requests/{id}/reject` | Optional `{ reason }` (≤ 500 chars, cấm NUL) hoặc body rỗng | `200 CancellationRequestResponse` (`state:'REJECTED'`) | `main` (`61daa0c`) |
| **Customers** (`adminCustomers.js`) | `GET /api/admin/customers` & `/{id}` | `page, size, sort, id\|username\|email\|displayName\|phone, status, from, to` | `200 { items, totalElements }` / `Detail` | `main` |
| | `PATCH /api/admin/customers/{id}/status` | Đúng 3 key: `{ status:'SUSPENDED', reason, internalNote }` hoặc `{ status:'ACTIVE', identityVerified:true, verificationCaseReference }` | `204`; `409` (active sẵn hoặc trùng caseRef) | `main` |
| **Points** (`adminPoints.js`) | `GET /api/admin/users/{id}/points` | `page, size` | `200 { userId, balanceVnd, ledger: Page<AdminEntry> }` | `main` (`61daa0c`) |
| | `POST /api/admin/users/{id}/points/cash-out` | Header bắt buộc `Idempotency-Key` (`[A-Za-z0-9_-]{16,128}`) + body đúng 2 key `{ amountVnd, note }` | `200 AdminEntry`; `409 INSUFFICIENT_POINTS`, `409 IDEMPOTENCY_KEY_CONFLICT`, `422` | `main` (`61daa0c`) |
| **Vouchers** (`adminVouchers.js`) | `GET /api/admin/vouchers` & `/{id}` | `q, type, status, sort, page, size` | `200 { items, totalElements }` / `AdminVoucherResponse` | `main` |
| | `POST /api/admin/vouchers` | Definition JSON (`claimableByCode` mặc định bật; `categoryId` nullable UUID) | `201`; `409 ADMIN_VOUCHER_ERROR` | `main` (`61daa0c`) |
| | `PATCH /api/admin/vouchers/{id}` | Partial fields (không gửi `enabled`; frozen chỉ sửa `title, description, claimableByCode`; `categoryId` khóa khi frozen) | `200`; `409 ADMIN_VOUCHER_ERROR` | `main` (`61daa0c`) |
| | `PATCH /api/admin/vouchers/{id}/status` | `{ enabled: boolean }` | `200`; `409` nếu expired/exhausted | `main` |
| | `POST /api/admin/vouchers/{id}/grants` | Raw JSON `{"customerId":<digits>}` | `201 { voucherId, walletEntitlementId }`; `409` nếu trùng grant | `main` |
| **Sales** (`adminSales.js`) | `GET /api/admin/sales/overview` | `from?, to?, page, size, sort (units\|value), categoryId?, q?` | `200 AdminSalesOverview` (`totalElements`, max offset `10000`) | `main` |
| | `GET /api/admin/sales/statistics` | Như overview + `timezone` (IANA, default `UTC`), `compare` (`true\|false`) | `200 AdminSalesStatistics` (summary, refundSummary, paymentBreakdown, statusBreakdown, comparison, dailyTrend, topProducts) | `main` (`61daa0c`) |
| | `GET /api/admin/sales/statistics/export` | Giữ bộ lọc, `page=0`, `size=100` | `200 text/csv; charset=UTF-8` (UTF-8 BOM + formula neutralization; FE có fallback filename vì CORS chưa expose `Content-Disposition`) | `main` (`61daa0c`) |
| **Behavior** (`adminBehavior.js`) | `GET /api/admin/behavior/overview` | `days` (`7\|30\|90`) | `200 BehaviorOverview` (`counts`, `mostViewedProducts`, `mostClickedProducts`, `popularSearchTerms`) | `main` |
| **Store Settings** (`adminStoreSettings.js`) | `GET /api/admin/store-settings` | Không query | `200 StoreSettingsResponse.Admin` (thêm `shippingFee`, `paymentMethods[]`) | `main` (`61daa0c`) |
| | `PUT /api/admin/store-settings` | `{ expectedVersion, store, branches, banners, featuredProductIds, shippingFee?, paymentMethods? }` | `200`; `409 STORE_SETTINGS_STALE`; `422 STORE_SETTINGS_REFERENCE_INVALID` | `main` (`61daa0c`) |
| | `GET /api/admin/store-settings/revisions` | `page, size` | `200 RevisionPage` (`totalElements`; snapshot kèm `shippingFee` & `paymentMethods`) | `main` (`61daa0c`) |

---

## 5. Hướng dẫn cài đặt & khởi chạy

### 5.1 Yêu cầu môi trường (Prerequisites)
- **Node.js:** `v24.x` (đã kiểm chứng trên `v24.11.0`, dùng built-in `node --test` và `crypto.randomUUID()`).
- **npm:** đi kèm Node.js.
- **Docker Desktop (Linux containers):** bắt buộc để chạy full backend stack (PostgreSQL 17 + LocalStack S3 + signed gateway + Mailpit + Spring Boot Backend).
- **Java 25 (tùy chọn):** chỉ cần nếu muốn chạy trực tiếp Maven unit/integration tests bên `Backend-SWE/demo`.

### 5.2 Biến môi trường Frontend (`Frontend-SWE`)

| Biến môi trường | Giá trị | Ý nghĩa |
|---|---|---|
| `VITE_ENABLE_MOCK` | `true` / `false` | Bật `mockApiPlugin()` khi `true`. **Lưu ý (`vite.config.js:13-18`):** Vite sẽ ném lỗi nếu đồng thời đặt `VITE_ENABLE_MOCK=true` và có `VITE_API_URL`! |
| `VITE_API_URL` | `http://localhost:18081` (hoặc `8080`) | URL gốc của Backend. Khi có giá trị này, `AdminWorkspace` chọn `LiveAdminWorkspace`. |
| `VITE_ADMIN_STORE_SETTINGS_ENABLED` | `true` (mặc định) / `false` | Mặc định **bật** menu & route `/admin/settings` vì `Backend-SWE` `main` (`61daa0c`) đã hỗ trợ Store Settings (`V54`). Chỉ đặt `false` khi kết nối backend cũ trước PR #40. |
| `VITE_ADMIN_VOUCHER_CODE_CLAIM_ENABLED` | `true` (mặc định) / `false` | Nếu không đặt, cờ này kế thừa giá trị của Store Settings. Đặt `false` nếu kết nối backend cũ không hỗ trợ trường này. |

> **Cơ chế chế độ `npm run dev:api` (`vite.config.js:9-24`):**
> Chạy `vite --mode api` tự ép `VITE_ENABLE_MOCK='false'` và dùng `VITE_API_URL` từ `.env.local` (nếu trống sẽ fallback `http://localhost:8080`), giúp không bị xung đột với `.env` (`VITE_ENABLE_MOCK=true`).

### 5.3 Thứ tự khởi chạy đầy đủ

#### Cách 1: Chạy nhanh Mock Preview (không cần Backend / Docker)
Phù hợp để xem nhanh UI mẫu, kể cả các màn chưa có API thật (`ReviewsScreen`, `ImportScreen`):
```powershell
cd Frontend-SWE
npm install
# Đảm bảo .env.local không đặt VITE_API_URL (hoặc tạm đổi tên .env.local)
npm run dev
# Mở http://localhost:5173/admin
```

#### Cách 2: Chạy Full-Stack Live API với Backend Docker (Khuyến nghị)

**Bước 1 — Khởi chạy Backend stack (PostgreSQL + LocalStack S3 + Mailpit + Backend):**
```powershell
cd Backend-SWE
# Lần đầu (nếu chưa có .env.local): copy .env.example thành .env.local và điền secrets
# Nếu muốn chạy bản build mới nhất của source hiện tại:
docker compose --project-name backend-swe-demo --env-file .env.local -f compose.dev.yaml build backend
docker compose --project-name backend-swe-demo --env-file .env.local -f compose.dev.yaml up -d --wait
```
*(Lưu ý: Trên `main` hiện tại `5d689ff`, script `./scripts/start-dev.ps1` có thể báo `MIGRATION_INCOMPATIBLE` do fingerprint `demo-v6` cũ hơn PR #30 — dùng trực tiếp `docker compose up -d --wait` ở trên sẽ tự chạy Flyway bình thường.)*

**Bước 2 — Cấp tài khoản Admin trong PostgreSQL local (BẮT BUỘC vì Backend chưa seed role `ADMIN`):**
```powershell
# Chạy 1 lần trên container postgres để tạo role ADMIN và 2 tài khoản test (dùng chung mật khẩu demo):
@'
INSERT INTO roles(name) VALUES ('ADMIN') ON CONFLICT (name) DO NOTHING;

INSERT INTO users(display_name, username, password, email, phone_number, account_status, joined_at)
SELECT 'E2E Admin Full', 'e2e_admin', password, 'e2e_admin@demo.example.invalid', '0909999001', 'ACTIVE', now()
FROM users WHERE username = 'demo_browse' ON CONFLICT (username_key) DO NOTHING;

INSERT INTO users(display_name, username, password, email, phone_number, account_status, joined_at)
SELECT 'E2E Pure Admin', 'e2e_pure_admin', password, 'e2e_pure_admin@demo.example.invalid', '0909999002', 'ACTIVE', now()
FROM users WHERE username = 'demo_browse' ON CONFLICT (username_key) DO NOTHING;

INSERT INTO user_roles(user_id, role_id)
SELECT u.id, r.id FROM users u, roles r WHERE u.username = 'e2e_admin' AND r.name IN ('ADMIN','USER') ON CONFLICT DO NOTHING;

INSERT INTO user_roles(user_id, role_id)
SELECT u.id, r.id FROM users u, roles r WHERE u.username = 'e2e_pure_admin' AND r.name = 'ADMIN' ON CONFLICT DO NOTHING;
'@ | docker exec -i backend-swe-demo-postgres-1 psql -U backend -d backend_demo
```

**Bước 3 — Khởi chạy Frontend ở chế độ Live API:**
Kiểm tra `Frontend-SWE/.env.local`:
```dotenv
VITE_API_URL=http://localhost:18081
VITE_ENABLE_MOCK=false
# Backend main đã bật Store Settings mặc định. Chỉ tắt khi cần tương thích bản cũ.
# VITE_ADMIN_STORE_SETTINGS_ENABLED=false
```
Sau đó chạy:
```powershell
cd Frontend-SWE
npm install
npm run dev:api -- --port 5173
# Mở http://localhost:5173/admin
```

**Bước 4 — Kiểm thử bản Production Build (tùy chọn):**
```powershell
cd Frontend-SWE
npm run build
npm run preview -- --port 4173
# Mở http://localhost:4173/admin (đã hỗ trợ live admin khi có VITE_API_URL / VITE_ENABLE_MOCK=false)
```

---

## 6. Hướng dẫn kiểm thử (Testing Playbook)

### 6.1 Automated Unit & Contract Tests (Frontend)

Chạy test Node và Vitest từ thư mục gốc frontend. Các test này không cần backend đang chạy.
```powershell
cd Frontend-SWE
npm test
npm run lint
npm run build
```

**Phạm vi các file test liên quan tới Admin:**
- `tests/adminLiveApi.test.js`: Kiểm thử hợp đồng wire-format cho toàn bộ 10 API client (`adminCatalog`, `adminInventory`, `adminOrders`, `adminCancellationRequests`, `adminCustomers`, `adminPoints`, `adminVouchers`, `adminSales`, `adminBehavior`, `adminStoreSettings`), `media.js` 3-step upload & auto-refresh, `parseJsonLossless` / `stringifyJsonLossless` với số > 53-bit và 30 chữ số, `QueryClient` structural sharing, `reconcileThreeWay` + bound conflict tokens, `pendingStockCommands` và `pendingCashOutCommands` lifecycle qua unmount/session change, `formatAdminError`, `localDatetimeInputToIso` bounds, `listAllAdminTaxonomy` deduplication, guard hủy trực tiếp VNPAY, `categoryId` voucher, `shippingFee`/`paymentMethods` của Store Settings, và CSV export CORS fallback filename.
- `tests/navigation.test.js`: Kiểm thử `getSafeReturnDestination` (chống open redirect, vòng lặp `/login`, kiểm soát `/admin` theo `allowAdmin`).
- `tests/adminCatalog.test.js` & `tests/adminOperations.test.js`: Kiểm thử logic validation/domain của chế độ Mock Preview (tồn kho, chu kỳ danh mục, khuyến mãi, nhập CSV).
- `tests/components/AdminFixes.test.jsx` kiểm tra rút tiền lớn, xóa lỗi, khôi phục cấu hình, GET cũ về sau PUT, ngưỡng voucher và chặn lưu khi chỉ còn phương thức thanh toán chưa cấu hình cổng (`integrationAvailable: false`). `tests/adminLiveApi.test.js` kiểm tra phản hồi lệnh bị cắt, BOM và tên CSV.
- `tests/components/AuthFlows.test.jsx` và `tests/identity.test.js` kiểm tra đổi phiên, phục hồi đăng nhập, callback Google (kèm mã lỗi `GOOGLE_CONNECTION_CONFLICT`, `GOOGLE_EMAIL_REQUIRED`), mã xác nhận email và các thao tác Sổ địa chỉ (xóa địa chỉ mặc định, khóa đặt mặc định đồng thời, `emphasis="outline"`).

### 6.2 API Integration Tests (Backend — tham khảo khi kiểm tra hợp đồng)

Khi cần xác minh hợp đồng trực tiếp từ phía Backend (yêu cầu Docker chạy để Testcontainers khởi tạo Postgres/LocalStack):
```powershell
cd Backend-SWE/demo
# Unit tests phần Admin (nhanh, không cần Docker)
.\mvnw.cmd test "-Dtest=*Admin*Test" -B

# Integration tests phần Admin (dùng Testcontainers)
.\mvnw.cmd test-compile failsafe:integration-test failsafe:verify -DskipUTs "-Dit.test=AdminCatalogApiIT,AdminInventorySecurityIT,AdminOrderApiIT,AdminCustomerApiIT,AdminSalesOverviewIT,AdminVoucherIT,BehaviorIT" -B
```
Các lớp `StoreSettingsIT`, `AdminPointsIT` và `VnpayCancellationIT` cũng có trên `main`. Thêm tên lớp vào `-Dit.test` nếu cần kiểm tra các luồng này.

### 6.3 End-to-End (E2E) Browser Testing

- **Lưu ý về các script có sẵn trong `tasks/admin-live-integration/`:**
  - `browser-smoke.mjs` (dùng contract HTTP server giả lập trong Node) và `live-backend-smoke.mjs` (chạy thật với backend `:18081` + Mailpit `:8025`) hiện đang hardcode đường dẫn import Playwright tới thư mục tạm `AppData/Local/Temp/frontend-swe-integration-browser/...` (xem mục 7 — Technical Debt). Để chạy lại chúng, cần cài `playwright` trong devDependencies hoặc trỏ lại đường dẫn import tới `playwright-core` + Chrome cục bộ.
- **Kịch bản Chrome đã ghi nhận ở đợt trước**
  - 4 actor phân quyền (Guest → `401`/login gate; `ROLE_USER` → `403` denied; Pure `ROLE_ADMIN` → tự vào `/admin` + header hiện link `Quản trị` dù `/api/me` trả `403`; Full `ROLE_ADMIN` → toàn bộ 11 màn live).
  - Vòng đời đầy đủ: Tạo SP nháp → thêm biến thể (option + spec số) → upload ảnh PNG qua S3 → Publish → nạp tồn kho `+15` → Archive (có hộp thoại xác nhận + khóa control) → Restore → tra cứu Inventory & History → CRUD Brand → kiểm tra Category dropdown loại hậu duệ → kiểm tra validation ngày Orders & không hiện `-0₫` → kiểm tra đổi dropdown tìm kiếm Customers → tạo & bật/tắt Voucher → xem Sales + Behavior + Product Overview → kiểm tra cổng `/admin/settings` (bật/tắt theo flag).
  - Kiểm tra bản production `vite preview` trên cổng `4173` (login → redirect `/admin/products` → bảng dữ liệu).

### 6.4 Manual Testing Checklist cho Developer mới

Mở **DevTools (F12) → Console & Network** trước khi test trên `http://localhost:5173/admin` (mật khẩu tài khoản demo: xem `DEMO_BOOTSTRAP_PASSWORD` trong `Backend-SWE/.env.local`):

| STT | Màn hình / Kịch bản | Thao tác cần làm | Kết quả mong đợi |
|---|---|---|---|
| 1 | **Phân quyền (Guest / User / Pure Admin)** | 1) Vào `/admin` khi chưa login.<br>2) Login `demo_browse` (`USER`).<br>3) Đăng xuất, login `e2e_pure_admin` (`ADMIN` thuần) → bấm *"Xem cửa hàng"* → bấm *"Quản trị"*. | 1) Hiện cổng yêu cầu đăng nhập.<br>2) Redirect về `/admin` và hiện *"Không có quyền quản trị viên"* (`403`).<br>3) Vào thẳng `/admin/products` (không kẹt màn lỗi); Header storefront hiện nút **"Quản trị"** thay vì *"Thử lại"*. |
| 2 | **Sản phẩm + Biến thể + Ảnh + Lưu trữ** | Đăng nhập `e2e_admin` → Tạo SP mới → Thêm biến thể (SKU duy nhất, giá VND, 1 option, 1 spec) → Upload ảnh `.png`/`.jpg` → Bấm **Đăng bán** → Bấm **Lưu trữ** → Xác nhận → Bấm **Khôi phục**. | Ban đầu báo *"Chưa đủ điều kiện đăng bán"* → sau khi có biến thể + ảnh chuyển *"Đủ điều kiện đăng bán"* → Lưu trữ có dialog xác nhận & khóa toàn bộ nút sửa/thêm/ảnh → Khôi phục mở khóa lại. |
| 3 | **Tồn kho & Idempotency** | Mở **Tồn kho** hoặc nút *Tồn kho* trên biến thể → Nhập thêm `+10` → Thử kiểm kê `-999` kèm lý do → Bấm **Lịch sử**. | `+10` thành công, hiện toast & cập nhật `Hiện có`/`Khả dụng`; `-999` hiện cảnh báo thấp hơn giữ chỗ và bị backend từ chối `409`; cột Lịch sử hiện đúng giao dịch mới nhất ở trang 1. |
| 4 | **Danh mục & Thương hiệu** | Tạo/sửa/xóa 1 thương hiệu test (`test-brand-...`). Mở sửa 1 danh mục cha có con. | Thương hiệu CRUD thành công (xóa có dialog). Dropdown *Danh mục cha* không chứa chính nó và các danh mục con của nó. |
| 5 | **Đơn hàng** | Nhập `Từ ngày > Đến ngày` → Xóa bộ lọc → Mở chi tiết 1 đơn. | Chỉ hiện đúng 1 alert *"Ngày kết thúc phải bằng hoặc sau ngày bắt đầu"* (không hiện thêm lỗi năm `0001–9999`). Chi tiết đơn không hiện `-0₫`; đơn dùng điểm hiện rõ `pointsUsedVnd` & `cashPayableVnd`. |
| 6 | **Khách hàng** | Chọn trường *Tên đăng nhập*, gõ `synthetic_customer_020` + Enter → Đổi dropdown sang *ID khách hàng* → Tìm lại và mở chi tiết → Thử Tạm khóa rồi Kích hoạt lại (nhập mã hồ sơ duy nhất). | Đổi dropdown tự xóa trắng ô tìm kiếm (không báo lỗi ID). Tạm khóa (`204`) và Kích hoạt lại (`204`) cập nhật badge & lịch sử sạch sẽ. |
| 7 | **Voucher** | Tạo voucher `%` (`10%`, min `100000`, cap `50000`) → Tạm tắt → Kích hoạt lại → Cấp cho khách ID `20`. | Nút Tạm tắt/Kích hoạt đổi trạng thái ngay lập tức. Sau khi cấp, các trường kinh tế bị khóa (frozen), chỉ cho sửa Tiêu đề, Mô tả (và `claimableByCode` nếu bật flag). |
| 8 | **Thống kê & Cài đặt** | Mở **Thống kê** (xem cả tab Doanh số & Hành vi) và `/admin/products/overview`. Kiểm tra `/admin/settings` khi flag tắt vs bật. | Không có lỗi 5xx/console. Khi flag tắt: ẩn khỏi sidebar, gõ URL trực tiếp hiện màn hình chờ và **0 request** tới `/api/admin/store-settings`. Khi flag bật trên `main`: tải & lưu settings, upload banner, hiện giá `displayPrice` của SP nổi bật, xem được tab Lịch sử. |

### 6.5 Phân biệt rõ mức độ kiểm chứng hiện tại

- **Vòng review hiện tại (2026-12-17)** Đã chạy `npm test` (104 Node, 50 Vitest), `npm run lint` và `npm run build` trên `d0a15da`, đồng thời qua vòng Independent Code Review (PASS). Chưa chạy lại các kịch bản E2E trình duyệt hay bộ test Java.
- **Kết quả Chrome và Live API từ lần kiểm thử trước**
  - Auth/Permissions (4 actor, bao gồm cả pure `ROLE_ADMIN` đăng nhập trực tiếp tại `/login` sau logout → tự chuyển hướng vào `/admin`), Logout confirmation dialog (`LogoutConfirmationProvider`).
  - Products, Variants, Specifications v1, Gallery 3-step S3 upload, Categories, Brands, Inventory + History.
  - Orders (panel `payment` COD/VNPAY, guard ẩn nút hủy trực tiếp trên VNPAY) & **Paid-Order Cancellation Requests** (`/admin/cancellation-requests`: Approve hoàn điểm + Reject có lý do).
  - Customers (tìm kiếm/tạm khóa/kích hoạt lại) & **Customer Points Wallet + Cash-Out** (sổ cái điểm, rút tiền mặt kèm `Idempotency-Key` & `pendingCashOutCommands`).
  - Vouchers (CRUD, `claimableByCode` mặc định bật, phạm vi danh mục `categoryId`, grant, frozen, toggle).
  - **Sales Statistics** (`/api/admin/sales/statistics`: KPI + so sánh kỳ trước + múi giờ `UTC`/`Asia/Ho_Chi_Minh` + phân bổ trạng thái/thanh toán/hoàn điểm + **xuất CSV** `/export` + đồng bộ bộ lọc URL) & Behavior Overview & Product Sales Overview (URL-synced).
  - **Store Settings** (mặc định bật, `shippingFee`, `paymentMethods`, banner upload, featured products, 3-way merge, revisions).
  - Production build tách riêng `LiveAdminWorkspace-*.js` (không đóng gói Mock Preview).
- **Đã triển khai nhưng mới kiểm chứng bằng unit test / chưa tái hiện hết trên live network:**
  - Kịch bản xung đột 3-way merge trực quan giữa 2 tab trình duyệt thật (đã có unit test đầy đủ trong `adminLiveApi.test.js` và api stale `409` check, nhưng chưa chạy 2-browser concurrent UI test).
  - Kịch bản mạng rớt giữa chừng (`status === 0`) dẫn tới `uncertain` trong `LiveStockDialog` / `CustomerCashOutDialog` và `SESSION_RECOVERY_REQUIRED` trong `LiveAdminWorkspace` (đã kiểm chứng kỹ bằng unit test, chưa giả lập ngắt mạng trực tiếp trên trình duyệt).
  - Kiểm thử trên Safari/Firefox thật hoặc thiết bị cảm ứng vật lý (mới kiểm chứng trên Chromium).
- **Chưa triển khai ở Live Frontend (giữ lại làm sau, do Backend chưa có API):** CSV Import live (`/admin/products/import` đang giữ `LivePendingScreen`, giữ nguyên `ImportScreen.jsx` & `importModel.js` để phát triển sau). *(Review Moderation `/admin/reviews` / `UC-050` đã được team chốt loại bỏ và xóa khỏi codebase.)*

---

## 7. Current Issues, Limitations & Technical Debt

> **Cập nhật 2026-12-17 (sau khi đối chiếu `Backend-SWE` `main` `61daa0c` & hoàn tất vòng review nghiệp vụ Auth/Admin):**
> - **Các chức năng đã triển khai và các lỗi frontend đã sửa**
>   - *(P1)* Đã triển khai hoàn chỉnh UI/API **Duyệt yêu cầu hủy đơn VNPAY** (`/admin/cancellation-requests`, `adminCancellationRequests.js`) và ẩn nút hủy trực tiếp trên đơn VNPAY tại `LiveOrderDetail` (dựa trên `order.payment.method`).
>   - *(P1)* Đã triển khai hoàn chỉnh UI/API **Ví điểm & Rút tiền mặt (Cash-out)** (`adminPoints.js`, `pendingCashOutCommands.js`, tích hợp trong `LiveCustomersScreen.jsx`).
>   - *(P1 — mới từ PR #38)* Đã nâng cấp `LiveStatisticsScreen` lên `/api/admin/sales/statistics` + xuất CSV `/export`, hỗ trợ `shippingFee`/`paymentMethods` (`V54`) trên `LiveSettingsScreen`, hỗ trợ `categoryId` (`V52`) trên `LiveVouchersScreen`, và bật mặc định `StoreSettings` + `claimableByCode` trên `main`.
>   - *(P1/P2/P3 — commits `0a38840`, `d0a15da`)* Đã chặn lưu `LiveSettingsScreen` nếu không còn phương thức thanh toán sẵn sàng tích hợp (`integrationAvailable !== false`), thêm nút **Làm mới** & `handleReload` đồng bộ `baseline`/`form`/reset lỗi trên `LiveVouchersScreen`, lọc trắng tham số URL (`status`, `sort`, UUID `category`/`brand`) trên `LiveProductsScreen` & `LiveInventoryScreen`; phía Auth/Account đã giữ `googleProof` khi sai OTP, chuyển `invalidated` khi phiên xác thực đăng ký hết hạn lúc resend, bổ sung mapping `GOOGLE_CONNECTION_CONFLICT`/`GOOGLE_EMAIL_REQUIRED`, chuẩn hóa mảng `fieldErrors`, chống double-submit/concurrent ở Sổ địa chỉ, sửa `emphasis="outline"` và cho phép xóa địa chỉ mặc định.
>   - *(P2)* Đã tách lazy-import ở `App.jsx` để production chỉ đóng gói `LiveAdminWorkspace-*.js` (không kéo 13 file Mock Preview) và cập nhật comment lỗi thời ở `App.jsx`.
>   - *(P3)* Đã đồng bộ bộ lọc vào URL trên `LiveStatisticsScreen` & `LiveProductOverviewScreen`, thêm cuộn dọc cho `.admin-trends`, sửa `isDirty` của `LiveSettingsScreen` theo `settingsMergeSnapshot`, chuyển nút Đăng xuất sang `LogoutConfirmationProvider`, và sửa pure `ROLE_ADMIN` login trực tiếp tại `/login` (`useAuthForm.js`).
>
> Vòng review gần nhất đã xử lý lỗi thử lại giao dịch, đồng bộ cấu hình, xem trước voucher, xuất CSV, phục hồi phiên, kiểm tra phương thức thanh toán khả dụng, đồng bộ tải lại voucher và lọc tham số URL. Các giới hạn bên dưới có phạm vi riêng.

### 7.1 Phần A — Vấn đề Frontend còn tồn đọng

| Ưu tiên | Issue | Vị trí code | Nguyên nhân & Cách tái hiện | Hướng xử lý |
|---|---|---|---|---|
| **P2** | **Script smoke Playwright cũ bị hỏng đường dẫn import hardcode** | `tasks/admin-live-integration/browser-smoke.mjs:5`, `live-backend-smoke.mjs:5` | Import cứng `file:///C:/Users/Huyen/AppData/Local/Temp/frontend-swe-integration-browser/...`. Chạy trên máy khác sẽ báo `ERR_MODULE_NOT_FOUND`. | Cài `playwright` hoặc `playwright-core` vào `devDependencies` (hoặc cấu hình biến môi trường `PLAYWRIGHT_PATH`) và thêm script `"test:e2e"` vào `package.json`. |
| **P2** | **Chưa có live workflow cho CSV Import (`UC-038`)** | `src/features/admin/live/LiveAdminWorkspace.jsx`, `src/features/admin/ImportScreen.jsx` | Đang render `LivePendingScreen` trên live mode do Backend `main` (`61daa0c`) chưa có API import hàng loạt (team giữ lại mock/parser để làm sau). | Có thể tái sử dụng `importModel.js` parse phía client rồi gọi tuần tự `createAdminProduct` + `createAdminVariant`, hoặc gắn API batch khi Backend bổ sung. |

### 7.2 Backend — lỗi, giới hạn và nội dung cần quyết định

Đối chiếu tĩnh với `Backend-SWE/main` tại `61daa0c`. Toàn bộ 16 mục `BE-01` → `BE-16` đã được tạo GitHub issue trên `Adiff-git/Backend-SWE` (`#41` → `#55`, `#59`, tương ứng bản ghi chi tiết tại `tasks/merge-readiness/backend-issues.md`). Tên file Java tính từ `demo/src/main/java/com/example/demo/`, migration từ `demo/src/main/resources/db/migration/`.

#### Các vấn đề P1 cần xử lý trước khi vận hành đầy đủ

**BE-01 (`#41`) · P1 · Không thể đưa đơn mới tới bước giao hàng bằng API Admin**

- COD bắt đầu ở `PENDING`. VNPay đã xác nhận thanh toán tạo đơn `CONFIRMED` theo `CreateOrderCommand.java:26` và `PaymentQuote.java:50`. `AdminOrderStatusRequest.java:8–13` chỉ nhận `CANCELLED` hoặc `COMPLETED`. Để hoàn tất một đơn chưa hoàn tất, `OrderValidator.java:75–92` yêu cầu trạng thái `SHIPPING`. Ràng buộc trong `V33__admin_order_transitions.sql:8–9` cũng thiếu bước đưa đơn sang `SHIPPING`.
- **Ảnh hưởng** Admin có thể xử lý hủy nhưng không thể hoàn thành luồng giao hàng chỉ qua API hiện tại. Không bật nút hoàn tất cho đơn `PENDING` hay `CONFIRMED` để né quy tắc.
- **Tiêu chí nghiệm thu** Chốt các bước chuyển theo UC-044 với bên nghiệp vụ. Nếu Admin chịu trách nhiệm giao hàng, cập nhật đồng thời DTO, xử lý nghiệp vụ, ràng buộc DB và lịch sử chuyển trạng thái. Kiểm thử từ lúc tạo đơn COD và VNPay tới `COMPLETED`, kể cả từ chối chuyển sai thứ tự.

**BE-02 (`#42`) · P1 · Tồn kho Admin chưa tính lượng hàng VNPay đang giữ**

- `inventory/repository/AdminInventoryReadRepository.java:86–91` tính khả dụng bằng `stock - reserved`. `inventory/service/AdminInventoryMutationService.java:87–99` chỉ kiểm tra sàn `reserved`. Trong khi đó `inventory/service/impl/InventoryServiceImpl.java:50–56,114–120` trừ cả số lượng trong `checkout_holds` đang `ACTIVE`.
- **Ví dụ kiểm thử** Với tồn 10, đã đặt 3 và đang giữ 4, Admin tính còn 7, khách hàng thấy 3. Điều chỉnh giảm 4 vẫn qua kiểm tra sàn hiện tại dù chỉ còn 6 để đáp ứng tổng nhu cầu 7.
- **Tiêu chí nghiệm thu** Dùng cùng quy tắc khả dụng cho đọc và ghi, kiểm tra lượng giữ trong giao dịch điều chỉnh kho. Kiểm thử khi phát sinh, giải phóng hoặc xác nhận giữ hàng đồng thời. Trước khi sửa, đối chiếu các phiên thanh toán đang chờ nếu cần giảm tồn kho.

**BE-11 (`#51`) · P1 · Cài đặt cửa hàng cho phép tắt hết mọi phương thức thanh toán khả dụng**

- `checkout/payment/PaymentMethodCatalog.java:21–29` chỉ trả về `VNPAY` khi cổng đã cấu hình (`integrationAvailable == true`), nhưng `StoreSettingsValidator.java:82–106` và `StoreSettingsServiceImpl.java:110–126` chỉ kiểm tra có ít nhất một phương thức `enabled == true` trong payload (không kiểm tra `integrationAvailable` và không kiểm tra lại tập đang bật trong DB sau partial update). Trên môi trường chưa cấu hình VNPay, tắt `COD` và bật `VNPAY` vẫn lưu `200 OK`, làm `listActive()` rỗng và chặn hoàn toàn checkout.
- **Lưu ý Frontend:** Đã chặn trên UI/validator (`LiveSettingsScreen.jsx`, `adminErrors.js`) tại `d0a15da`, nhưng Backend vẫn cần kiểm tra trong transaction `replaceSettings()` sau `updateActiveFlags()`.

**BE-12 (`#52`) · P1 · Cấu hình Google OAuth redirect URI và CORS mặc định của Identity không khớp Frontend**

- `application-local.properties:22–24` mặc định `allowed-origins=http://localhost:3000` và redirect URI `/auth/success`, `/auth/failure` (`.env.local` cũng đang dùng `/auth/success`, `/auth/failure`), trong khi Frontend chạy cổng `5173` với route `/auth/google/callback` và `/auth/google/error` (`App.jsx:48–49`). Ngoài ra `IdentitySecurityConfiguration.java:19–47` ghi đè `SharedCorsConfiguration` bằng `properties.getAllowedOrigins()`, chặn CORS mặc định cho cụm endpoint Identity khi gọi từ `5173`.

#### Lỗi và sai lệch đã xác định qua mã nguồn

| Mã (Issue) | Mức | Bằng chứng và tác động | Hướng xử lý và kiểm tra |
|---|---|---|---|
| BE-03 (`#43`) | P2 | `CatalogTaxonomyQueries.java:35` chỉ xét sản phẩm và danh mục con. `V52__voucher_category_reference.sql:2` thêm khóa ngoại từ voucher với `ON DELETE RESTRICT`. `AdminCatalogErrorSupport.java:26–28,53–73` thiếu ánh xạ khóa ngoại này. Xóa danh mục chỉ còn voucher tham chiếu có thể rơi vào lỗi 500. | Kiểm tra tham chiếu voucher trước khi xóa và ánh xạ vi phạm FK sang `409 CATALOG_DEPENDENCY_CONFLICT`. Test cả trường hợp voucher được tạo đồng thời. |
| BE-04 (`#44`) | P2 | `UploadStateConflictException.java:5–6` trả 409 không có mã riêng. `AdminCatalogErrorSupport.java:37–40` gán mặc định `CATALOG_DEPENDENCY_CONFLICT`, khiến thông báo về quan hệ danh mục dễ gây hiểu nhầm. | Cấp mã riêng cho xung đột trạng thái ảnh và kiểm tra thông báo tại Gallery. |
| BE-05 (`#45`) | P2 | Khi Admin hủy COD, `AdminOrderService.java:59` gọi luồng khách hàng. `OrderServiceImpl.java:83` truyền `null` vào trường người thực hiện hoàn điểm. Lịch sử đơn có actor nhưng sổ điểm thiếu thông tin này. | Truyền ID Admin khi hoàn điểm do Admin hủy. Kiểm thử riêng trường hợp khách tự hủy và kiểm tra không hoàn hai lần. |
| BE-06 (`#46`) | P2 | `AdminPointsController.java:29–35` đọc số dư và sổ cái qua hai lời gọi độc lập. `PointWalletServiceImpl.java:27–33` mở giao dịch đọc riêng. Khi có giao dịch xen giữa, hai phần có thể lệch thời điểm. | Đọc trong một snapshot nhất quán và kiểm thử đồng thời với rút tiền. |
| BE-07 (`#47`) | P2 | `InactiveAccountPurgeService.java:49–76` dùng tên thay thế cố định `deleted-<id>`. `V4__create_users.sql:5,14` yêu cầu tên duy nhất không phân biệt hoa thường. Tên trùng có thể làm rollback cả giao dịch ẩn danh và lần thử lại tiếp tục thất bại. | Dùng định danh tránh trùng. Test xung đột tên, chạy lại tác vụ, giữ nguyên ID và lịch sử giao dịch của cả hai tài khoản. |
| BE-08 (`#48`) | P3 | `SharedCorsConfiguration.java:17` chỉ expose `Authorization` và `Location`. Khi tải CSV khác origin, JavaScript có thể không đọc được tên file do server đặt. | Expose `Content-Disposition` và kiểm tra từ trình duyệt khác origin. Frontend đã có tên dự phòng ở mục 3.3.I. |
| BE-09 (`#49`) | Decision | Chính sách khôi phục sau 30 ngày & xử lý tài khoản hết hạn còn đơn hàng/hoàn tiền/số dư chưa thống nhất (`AccountDeactivationApiIT.java:32–46`, `InactiveAccountPurgeService.java:34–76`). | Chốt thời điểm mất quyền khôi phục và điều kiện hoãn cleanup; đồng bộ BE, FE và tài liệu nghiệp vụ. |
| BE-10 (`#50`) | Decision | `AdminOrderService.java:51–73` chặn Admin hủy trực tiếp đơn `VNPAY` (`409 Conflict`), chỉ cho hủy khi khách tự tạo yêu cầu hủy. | Thống nhất cho phép Admin hủy trực tiếp đơn VNPay hợp lệ kèm hoàn điểm idempotent về ví và đồng bộ yêu cầu hủy đang mở (nếu có). |
| BE-13 (`#53`) | P2 | `PasswordResetTokenService.java:38–50` không kiểm tra `emailVerifiedAt == null` và `password == null`, cho phép đặt lại mật khẩu qua email chưa xác thực hoặc bỏ qua Google OIDC re-auth (`InitialPasswordServiceImpl.java:37–42`). | Bắt buộc `emailVerifiedAt != null` và chặn tài khoản Google-only chưa có mật khẩu (theo chính sách) + thêm test `PasswordResetApiIT`. |
| BE-14 (`#54`) | P2 | `AdminSalesCsvExporter.java:50–55,112–120` đưa 6 chỉ số tăng trưởng `pct(...)` qua `cell()`, thêm tiền tố `'` vào số âm (vd. `'-15.50`) làm hỏng dữ liệu số trong CSV. | Tách helper xuất ô số hoặc miễn trừ chuỗi số hợp lệ khỏi quy tắc thêm `'`; giữ chống formula injection cho trường văn bản. |
| BE-15 (`#55`) | P2 | `OrderCancellationServiceImpl.java:115–116` thiếu kiểm tra ký tự NUL (`\u0000`) trong lý do từ chối yêu cầu hủy đơn → lỗi UTF-8 từ PostgreSQL (HTTP `500`). | Bổ sung kiểm tra `normalized.indexOf('\0') >= 0` và ném `InvalidOrderRequestException` (`400`). |
| BE-16 (`#59`) | P2 | Backend chưa có API nhập sản phẩm hàng loạt từ CSV (`UC-038`, phần còn lại của `#20`), nên `/admin/products/import` đang giữ `LivePendingScreen`. | Bổ sung API batch CSV import (dry-run validation + commit an toàn/idempotent) cho `ROLE_ADMIN`. |

#### Các mục cũ cần tái hiện hoặc chốt hợp đồng

| Phạm vi | Kết luận sau đối chiếu | Hành động tiếp theo |
|---|---|---|
| Chi tiết đơn | `AdminOrderService.java:43–49` trả payment và danh sách `transitions` riêng. Chưa ghép `cancellationRequest`, `creditedVnd` và timeline như phía khách hàng. `AdminOrderQueries.java:71–75` thiếu `ORDER BY`. | Dùng màn yêu cầu hủy để xem quyết định. Chốt dữ liệu cần hiển thị, thứ tự lịch sử và yêu cầu ảnh sản phẩm trước khi mở rộng DTO. |
| Tài khoản Admin | Flyway V6 tạo role USER. `tools/demo-bootstrap/endpoint_fixtures.py:38–39` tạo ADMIN cho môi trường demo. `AuthSecurityConfiguration.java:122` yêu cầu quyền hồ sơ cho `/api/me`. Admin thuần có thể nhận 403 nhưng vẫn qua kiểm tra quyền Admin ở mục 3.1. | Chuẩn bị quy trình cấp quyền khi chỉ chạy migration. Không coi 403 hồ sơ là lỗi đăng nhập nếu API Admin trả 200. |
| Biến thể sản phẩm lưu trữ | `AdminVariantServiceImpl.java:67–74,108` cho phép bật lại biến thể và `AdminVariantServiceIT.java:34` có kiểm tra hành vi này. | Xác nhận quy tắc với đội Catalog trước khi yêu cầu đổi thành 409. |
| Cấp voucher | `AdminVoucherRepository.java:104–107` kiểm tra mọi lần cấp trước đó. `AdminVoucherServiceImpl.java:114` trả 409 nếu đã cấp. Giới hạn số lượt sử dụng và quyền cấp lại là hai quy tắc riêng. | Chốt chính sách cấp lại sau khi dùng hết. Cân nhắc mã lỗi chi tiết hơn cho voucher và khách hàng thay cho mã chung hoặc thiếu mã. |
| Tệp ảnh sau khi gắn thất bại | `AdminGalleryServiceImpl.java:49–58` gọi chuẩn bị ảnh trước khi kiểm tra phiên bản và trạng thái. `CatalogImageAttachmentPreparer.java:36–43` sao chép và lưu checkpoint. | Kiểm tra cơ chế dọn tệp sau khi giao dịch thất bại trước khi kết luận có tệp tồn dư vĩnh viễn. |
| Sản phẩm nổi bật | `StoreSettingsServiceImpl.java:96–109,198–204` kiểm tra sản phẩm đã xuất bản trước giao dịch ghi. Khóa phiên bản cấu hình không tự bảo đảm trạng thái sản phẩm còn đúng. | Test thay đổi trạng thái sản phẩm giữa kiểm tra và lưu, xác định mã trả về. Không mặc định xảy ra lỗi FK 500. |
| Số tiền lớn | `OrderConverter.java:55` và `OrderCancellationServiceImpl.java:102` dùng `longValueExact()`. Luồng tạo đơn cũng chuyển sang `long` tại `OrderCreationRepositoryImpl.java:33`. | Kiểm thử biên từ checkout tới hoàn điểm. Chưa chứng minh đơn vượt giới hạn có thể đi qua toàn bộ luồng. |
| HTTP và yêu cầu hủy | `AdminCancellationRequestController.java:53–78` đọc toàn bộ body, tự parse lý do và trả 404 cho ID sai định dạng. `ApiErrorFactory.java:33–37` chỉ xử lý 415 cho một số đường dẫn. Các controller có thể áp dụng handler riêng. | Kiểm thử từng endpoint với body trống, sai kiểu dữ liệu, sai phương thức và ID không hợp lệ. Chưa xác nhận lại các báo cáo 500 cũ. |
| Báo cáo và CSV Import | Behavior Overview trả UUID sản phẩm. Import hàng loạt UC-038 chưa có API live trong phạm vi kiểm tra. | Chốt nhu cầu tên sản phẩm và contract import riêng. Xuất CSV doanh số vẫn hoạt động. |
| Khôi phục tài khoản | Thời hạn mặc định 30 ngày xác định lúc đủ điều kiện dọn dữ liệu. `AccountDeactivationApiIT.java:32–46` cho phép khôi phục sau 31 ngày nếu tác vụ chưa chạy. UC-011 PA4 còn để mở chính sách đơn hàng và hoàn tiền đang xử lý. | Chốt thời điểm kết thúc quyền khôi phục và điều kiện hoãn dọn dữ liệu. Không cam kết ngày xóa cố định trên UI. Tách quyết định này khỏi lỗi trùng tên BE-07. |

---

## 8. Troubleshooting & Debugging

### 8.1 Bảng xử lý các lỗi thường gặp

| Triệu chứng | Nguyên nhân phổ biến | Cách kiểm tra & khắc phục |
|---|---|---|
| **Vite crash ngay khi chạy:** `VITE_ENABLE_MOCK=true and VITE_API_URL cannot both be set` | `.env` có `VITE_ENABLE_MOCK=true` nhưng `.env.local` chỉ thêm `VITE_API_URL` mà quên đặt `VITE_ENABLE_MOCK=false`, hoặc chạy nhầm `npm run dev` thay vì `npm run dev:api`. | Dùng `npm run dev:api`, hoặc thêm `VITE_ENABLE_MOCK=false` vào `.env.local`. |
| **Login xong báo:** `Authorization header not readable from the response (CORS expose-headers?)` | Backend thiếu header `Access-Control-Expose-Headers: Authorization`, hoặc đang gọi nhầm cổng/proxy làm mất header. | Mở DevTools → Network → chọn request `POST /api/auth/login` → tab **Response Headers**, xác nhận có cả `Authorization` lẫn `Access-Control-Expose-Headers: Authorization`. |
| **Đăng nhập thành công nhưng vào `/admin` báo `403 Không có quyền quản trị viên`** | Tài khoản chỉ có `ROLE_USER` (như `demo_browse`), hoặc DB mới chưa gán role `ADMIN` trong bảng `user_roles`. | Kiểm tra trong Postgres: `SELECT u.username, r.name FROM users u JOIN user_roles ur ON ur.user_id=u.id JOIN roles r ON r.id=ur.role_id WHERE u.username='...';` |
| **Thấy request `GET /api/me` trả `403` màu đỏ trong Console** | Bình thường nếu đang đăng nhập bằng tài khoản **thuần `ROLE_ADMIN`** (không có `ROLE_USER` nên không có quyền `MANAGE_USER_PROFILE`). | Kiểm tra ngay sau đó `GET /api/admin/catalog/products?page=0&size=1` có trả `200` không. Nếu `200` thì hệ thống vẫn hoạt động đúng. |
| **Không thấy mục "Cài đặt cửa hàng" trên sidebar** | Biến môi trường `VITE_ADMIN_STORE_SETTINGS_ENABLED` đang bị đặt tường minh là `false` (hoặc `0`) trong `.env.local`. | Xóa dòng `VITE_ADMIN_STORE_SETTINGS_ENABLED=false` (mặc định là `true` trên `main` sau PR #40) và **restart Vite**. |
| **Lưu Sản phẩm / Biến thể / Danh mục / Cài đặt báo `409 CATALOG_STALE_VERSION` hoặc `STORE_SETTINGS_STALE`** | Phiên bản trên server đã tăng (do admin khác sửa, hoặc do vừa gắn/xóa ảnh/biến thể trên cùng sản phẩm). | Bấm nút **"Tải lại dữ liệu mới nhất"** trong alert → dùng giao diện 3-way merge để chọn giữ bản nháp hay bản máy chủ → áp dụng mốc phiên bản mới rồi lưu lại. |
| **Upload ảnh báo lỗi `Không thể tải ảnh lên kho lưu trữ`** | LocalStack S3 (`127.0.0.1:14567`) chưa chạy/không healthy, hoặc URL ký (`LOCAL_STORAGE_SIGNING_ENDPOINT`) trỏ vào hostname nội bộ Docker (`http://localstack:4567`) mà trình duyệt không phân giải được. | Kiểm tra `docker ps` thấy `localstack` và `image-storage` đều `healthy`; kiểm tra trong Network tab xem `uploadUrl` trả về từ `POST /api/image-uploads` có bắt đầu bằng `http://127.0.0.1:14567/...` không. |
| **Báo `409 SESSION_RECOVERY_REQUIRED` và không thử lại được** | Refresh token gặp lỗi mạng (`status=0`) hoặc `5xx` đúng lúc xoay vòng, nên `client.js` khóa `uncertainGeneration` để tránh replay token đã tiêu thụ. | Bấm **Đăng nhập lại / Đăng xuất** để cấp `generation` và phiên mới. |
| **Dialog tồn kho khóa toàn bộ ô nhập với thông báo "Chưa rõ máy chủ đã ghi nhận..."** | Lệnh nhập kho/kiểm kê trước đó gặp lỗi mạng hoặc `5xx` → `pendingStockCommands` đang ở trạng thái `uncertain` để chống cộng kho 2 lần. | Bấm **"Thử lại cùng mã thao tác"** để replay idempotent; hoặc kiểm tra cột Lịch sử trước rồi mới bấm **"Bắt đầu thao tác mới"**. |
| **Chạy `Backend-SWE/scripts/start-dev.ps1` báo `MIGRATION_INCOMPATIBLE`** | Fingerprint của artifact `demo-v6` cũ hơn bộ Flyway migrations hiện có trên nhánh. | Khởi chạy trực tiếp bằng `docker compose --project-name backend-swe-demo --env-file .env.local -f compose.dev.yaml up -d --wait`. |

### 8.2 Mẹo Debug nhanh bằng Browser DevTools

1. **Network Tab (lọc theo `admin` hoặc `image-uploads`):**
   - Kiểm tra **Request Headers**: xác nhận có `Authorization: Bearer <token>` (trừ request `PUT` sang LocalStack S3 thì **không được** có `Authorization`).
   - Kiểm tra **Request Payload → View source** (không chỉ xem bản Parsed): rất quan trọng để xác minh số lớn (`ExactJsonNumber`) được gửi là **số JSON thô** (không có ngoặc kép), còn `expectedVersion` / `delta` là **chuỗi JSON** (có ngoặc kép).
   - Kiểm tra **Response**: đọc `code`, `detail`, `violations[]`, `fieldErrors` để đối chiếu trực tiếp với `formatAdminError` trong `src/features/admin/adminErrors.js`.
2. **Application Tab (Storage):**
   - Phiên theo tab dùng `sessionStorage`, phiên ghi nhớ dùng `localStorage`. Khi hai tài khoản cùng tồn tại, `authTabOnly` ngăn tab vừa đăng xuất tự nhận tài khoản đã ghi nhớ. Không sao chép giá trị token vào log hoặc issue.
   - Access token chỉ nằm trong RAM. Sau F5, request có thể gặp `401` rồi được gửi lại một lần. Các thao tác không cho phép gửi lại có thể làm mới phiên trước khi gửi. Xem mục 2.2.
3. **Backend & DB Logs (khi nghi ngờ lỗi phía server):**
   ```powershell
   # Xem log Spring Boot realtime
   docker logs -f --tail 100 backend-swe-demo-backend-1

   # Kiểm tra nhanh dữ liệu trong PostgreSQL
   docker exec backend-swe-demo-postgres-1 psql -U backend -d backend_demo -c "SELECT status, count(*) FROM products GROUP BY status;"
   ```
