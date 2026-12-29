<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

# Crucible OS — bản đồ phụ thuộc

Dự án này được làm bởi nhiều phiên song song, mỗi phiên một function. File này
là thứ duy nhất cả năm phiên cùng đọc. Trước khi sửa bất cứ gì, tra bảng
"Đổi cái này thì kéo theo cái kia" bên dưới — phần lớn sợi dây trong dự án
**không** được trình biên dịch bắt.

## Làm việc song song

- **Mỗi function một worktree, tách từ `origin/main` mới nhất.** Không hai phiên
  nào ghi chung một thư mục. Đã có tiền lệ: 18/08 hai phiên cùng ghi
  `ScanInvoiceModal.tsx`, git báo `local changes would be overwritten` trong khi
  `git status` sạch, và một commit nằm chết 9 ngày.
- **Kiểm nhánh có lạc hậu không trước khi viết dòng code đầu tiên:**
  `git rev-list --left-right --count origin/main...HEAD`. Đã có tiền lệ một nhánh
  chậm 29 commit và làm lại từ đầu thứ `main` đã có.
- Xong việc thì commit ngay, kể cả chưa push. Việc chưa commit trên ổ này là việc
  sắp mất.

## Ổ làm việc là USB exFAT — ba hệ quả

1. macOS đẻ file `._*` (AppleDouble) cho mọi file có extended attribute.
   `.gitignore` đã chặn; nếu thấy chúng chặn merge thì
   `find . -name '._*' -type f -not -path './node_modules/*' -delete`.
2. exFAT không có ctime/inode ⇒ git đọc trạng thái file sai ⇒ `rebase` hay báo
   `local changes would be overwritten` dù cây sạch. **Cách vòng: `cherry-pick`
   từ một worktree đang đứng đúng `origin/main`, đừng `rebase` tại chỗ.**
3. `.gitattributes` ép `eol=lf`. Đừng bỏ: sửa file từ máy Windows từng làm 84 file
   báo "đã sửa" mà không đổi một dòng nội dung nào.

## Function nằm ở đâu

| Function | File chính |
|---|---|
| Finance — sổ, dashboard | `src/app/finance/`, `src/components/finance/`, `src/app/api/finance/` |
| Finance — OCR hoá đơn | `ScanInvoiceModal`, `ReviewQueueModal`, `PendingReviewButton`, `api/ocr/`, `api/finance/transaction/{draft,drafts,process-ocr,resolve-duplicate,check-duplicate}` |
| Finance — Dự án | `ProjectsTab`, `explore/projectCards.tsx`, `ProjectCostPanels` (hộp kết chuyển), `ProjectSplitEditor`, `src/lib/{projects,projectCost,projectLedger,projectData}.ts`, `api/finance/projects/` |
| Finance — Ngân sách, Tài sản ròng | `BudgetTab`, `NetWorthCard`, `src/lib/{budgets,budgetsServer,netWorth,netWorthServer}.ts`, `api/finance/{budgets,networth}/` |
| Danh mục | `api/finance/categories/route.ts`, `src/lib/useCategories.ts`, `settings/FinanceSettings.tsx` |
| Knowledge / Document | `src/app/knowledge/`, `src/components/knowledge/`, `src/components/workspace/`, `api/knowledge/` |
| Learning | `src/app/learning/`, `src/components/learning/`, `api/learning/`, `src/lib/fsrs.ts` |
| Video | `api/video/{fetch,queue,resolve}` (trình duyệt), `api/video/{upload,pending}` (Shortcut iOS) và `api/video/share/*` + trang `src/app/video-share/` (Shortcut ở nút Chia sẻ); logic chung ở `src/lib/{videoQueue,videoShare}.ts` |
| Thói quen | `src/app/habits/`, `src/components/habits/`, `api/habits/`, `src/lib/habits.ts` |
| Sức khoẻ | `src/app/health/`, `src/components/health/`, `api/health/`, `src/lib/{health,healthServer,healthImport,exercises}.ts` |
| Vỏ giao diện | `MainLayoutWrapper`, `Sidebar`, `TopBar`, `MobileTopBar`, `ModuleTabs`, `QuickActions` + `QuickMenu`, `TabBar`, `CommandPalette`, `ContextCard`, `SidebarState`, `ShellUi`, `Scene` (`SceneHero`, `PageActions`), `GlassIcon`, `src/app/globals.css` |

## Đổi cái này thì kéo theo cái kia

**Đổi tên hoặc gộp một `Category`** → **năm** bảng khớp với nó bằng **chuỗi**,
không phải khoá ngoại: `Transaction.categoryGroup`, `Budget.categoryGroup`,
`Vendor.defaultCategoryGroup`, `ClassificationRule.categoryGroup`, và
`DraftReceipt.categoryGroup` (hoá đơn quét đang chờ duyệt — bảng này bị sót
trong suốt một thời gian dài, phát hiện 02/10). Danh mục con thì nằm ở cột
`subGroup` của `Transaction` và `DraftReceipt`. Đổi mỗi bảng `Category` thì
giao dịch trỏ tới nhóm không tồn tại và dashboard **đếm thiếu mà không báo lỗi
gì**. Phải dời trong cùng một `$transaction` — xem
`api/finance/categories/route.ts` (đổi tên) và
`api/finance/categories/merge/route.ts` (gộp hai nhóm cùng bản chất).

**Ngân sách (`Budget`)** → mỗi dòng là MỘT nhóm trong MỘT tháng, có `kind`
(`expense` | `income`) và ràng buộc duy nhất (userId, periodType, period, kind,
categoryGroup). Sửa ngân sách tháng này chỉ sửa dòng của tháng này — đó là cách
giữ lịch sử, đừng gom thành một số "hiện hành". "Thực tế" của một nhóm chỉ tính ở
`src/lib/budgets.ts` (`actualsByGroup`): `api/finance/budgets` và
`api/finance/dashboard` cùng đọc qua đó, đừng viết công thức thứ hai. Dời
`Budget.categoryGroup` (đổi tên/gộp danh mục) phải qua `moveBudgets()`
(`budgetsServer.ts`): nó lọc theo `kind` — nhóm chi và nhóm thu có thể trùng tên —
và cộng dồn khi tháng đó nhóm đích đã có dòng; `updateMany` trơn sẽ nổ vì ràng buộc.

**Tài sản ròng theo tháng (`NetWorthSnapshot`)** → cột BigInt (căn nhà 2,1 tỷ đã
sát trần Int). Tháng đang chạy do `refreshCurrentMonth()` chụp mỗi lần mở
dashboard (`source = computed`); tháng quá khứ do nút "Dựng lại từ dữ liệu"
(`source = backfill`) là ƯỚC TÍNH — giới hạn ghi ở đầu `src/lib/netWorth.ts`. Công
thức nằm ở đó, tái dùng `accountBalances` và `lib/assets`; đừng tính lại.

**Thêm/sửa/xoá danh mục** → gọi `invalidateCategories()` (`src/lib/useCategories.ts`).
Hook cache ở cấp module, không xoá thì mọi modal vẫn hiện danh sách cũ tới khi
tải lại trang.
Tạo danh mục NGAY TRONG một modal đang mở (như "+ Tạo nhóm phụ mới…" của
`SubGroupSelect`) thì phải `await reloadCategories()` — nó tải lại và báo cho
mọi hook đang mở; `invalidateCategories()` chỉ có tác dụng với modal mở sau.

**Trước khi đổi giao diện** → nguồn sự thật DUY NHẤT là demo
`thiet-ke/apple-glass/demo.html` cùng các ảnh cạnh nó — **quyết định 30/11/2026
của chủ dự án** (kế hoạch đưa vào code: `docs/apple-glass-vao-code.md`). Mở demo,
chép đúng giá trị màu, độ đục kính, blur, bo góc, cỡ chữ, khoảng cách, thông số
lò xo; đừng tự suy. Rồi đọc ghi chú trong `docs/huong-thiet-ke-2026.md`. Các hướng
trước — v3 "Mật ong & Bạch đàn", "Sương sớm", và "Function · Kính" (17/11,
thư mục đã xoá, xem lại bằng git) — đều ĐÃ THAY; đừng trả lại khi chưa hỏi.
Đổi gì về giao diện: làm demo cho chủ dự án duyệt TRƯỚC.

**Design system "Apple Glass"** (iOS 26 / macOS Tahoe, bảng màu ấm; nguồn:
`thiet-ke/apple-glass/demo.html`). Bảng token nằm đầu `src/app/globals.css`, tên
CHÉP NGUYÊN từ demo (`--label`, `--acc`, `--cg-*`, `--g-*`…); tên cũ (`--ink`,
`--muted`, `--btn`, `--glass*`, `--color-*`) là ALIAS trỏ về chúng — thêm alias mới
ở khối "ALIAS" (khai cả cho `.c-solid`).
- **Nền**: mesh gradient ĐẬM, CỐ ĐỊNH, dựng từ năm màu — Mulled Wine `#842C35`,
  Nordic Pine `#354F46`, Raw Linen `#EADCC9`, Gingerbread `#B28C72`, Spiced Clay
  `#A3655B` (`--amb`, vẽ ở `.c-shell::before` — `<body>` phải trong suốt). Có bản
  riêng cho điện thoại (quầng xếp theo chiều dọc, `--cg-a` đặc hơn) và bản tối.
- **Thẻ** là kính MỘT lớp: tint linen `--cg-bg` (60% sáng / 7,5% tối), blur
  `--cg-blur` (28px) ở `::before`, viền sáng + một bóng rộng `--cg-sh`; bo
  `--radius-card` 28px (24px điện thoại). Trong `.c-main`, mọi `rounded-2xl border`
  / `.c-card` tự thành thẻ kính. **Khối con trong thẻ** là TINT PHẲNG `--inset`
  (`--tint`), không kính chồng kính.
- **Kính nổi** (sidebar, thanh công cụ, nút tròn, segmented kính): `.c-gl` /
  `--g-bg`, blur 24px. **Kính DÀY** (sheet, bảng lệnh ⌘K, popover lớn): `.c-thick`
  / `--sheet-bg`, blur 48px — không dùng cho tấm có cuộn. **Lớp nổi đè lên nội dung**
  (menu thả, lịch chọn ngày, tooltip, cột dính, tấm modal cũ) dùng `--g-solid`
  (gần đặc) — globals.css tự bắt chúng theo class vị trí
  (`fixed/absolute/md:absolute/sticky` hoặc `shadow-xl`) + nền `--color-surface*`;
  lớp nổi viết kiểu khác thì phải tự đặt `bg-[var(--glass-solid)]`.
- **Mỗi trang đúng MỘT khối màu đặc** `.c-solid` (hoặc `GlassCard variant="solid"`):
  Nordic Pine chữ linen ở theme sáng, Raw Linen chữ mực ở theme tối (Pine đặc chìm
  vào quầng pine). Bên trong nó mọi token chữ/viền/tint ĐẢO màu nên cứ dùng token
  như thường. Thanh tiến độ, nút, số tốt/xấu trong khối vẫn đọc được.
- **Một màu nhấn**: Nordic Pine `--acc` (tối `#8FB3A5`), nút chính `.c-btn-primary`
  là viên thuốc Pine chữ `--on-acc`. **Tốt = Pine (`--good`), xấu = Mulled Wine
  (`--bad`), cảnh báo = thổ hoàng `--warn`.** Gingerbread và Clay chỉ cho MẢNG màu
  (cung biểu đồ, ô icon), không làm chữ nhỏ.
- **Màu nhóm biểu đồ** `--rg-1..6` (+ `--ri-N` màu icon trên cung): bộ OKLCH bước 5C
  — 1 Ăn uống Gingerbread đậm · 2 Nhà cửa Nordic Pine · 3 Đi lại Spiced Clay ·
  4 Mua sắm lam tro · 5 Khác nâu xám · 6 Sức khoẻ rêu xám. Ô icon dòng danh sách:
  `.c-tile` + `.c-tc1…6`. Icon kính nhiều lớp `<GlassIcon>` (`.c-gi`) lấy cùng bảng.
- **Cỡ bo**: `--radius-card` 28/24 · `--radius-sheet` 28 · `--radius-tile` 16 ·
  `--radius-field` 16 · `--radius-ctl` 14 · `--radius-row` 12 · nút viên thuốc.
- **Trong suốt giảm** (`prefers-reduced-transparency`): kính thành nền đặc, bỏ blur
  (token `--cg-bg/--g-bg/--g-solid…` được ghi đè một chỗ cuối bảng màu).
  **Tương phản cao** (`prefers-contrast: more`): `--sep`, `--label2` đậm hơn.

**Kính đặt lớp mờ ở `::before`, không trên chính phần tử** (thẻ trong `.c-main`,
`.c-card`, `.c-glass`, `.c-sb`, `.c-ftabs`, `.c-gl`, `.c-thick`, `.c-top`, `.c-mtop`). Giống `transform`,
`backdrop-filter` biến phần tử thành KHỐI CHỨA của `position: fixed` — modal
render bên trong sẽ co vào nó. Đừng gắn `backdrop-filter` thẳng lên thẻ hay tấm
modal.

**Cũng vì lớp `::before` đó, đừng cho chính `.c-card` cuộn** (`overflow-auto`,
`overflow-y-auto`). `::before` là `absolute; inset: 0`, trong khung cuộn nó trôi
theo nội dung: kéo xuống là nền chạy mất, chữ bên dưới lộ ra không có nền (18/11:
cột mục lục Ngữ pháp). Cần cuộn thì thẻ làm khung `flex flex-col` + `max-h`, phần
cuộn bọc trong một `div` con `flex-1 min-h-0 overflow-y-auto`.

**`.c-main` KHÔNG được có `z-index`.** Tạo stacking context là mọi modal `z-50`
bên trong rơi xuống DƯỚI sidebar `z-45` và tab bar `z-45`. `position: relative` +
đứng sau trong DOM là đủ. Cũng đừng gắn `position: relative` lên phần tử
`absolute/fixed/sticky` để "cho đủ bộ" — quy tắc thẻ kính đã loại chúng ra.

**Chữ: serif nghiêng cho tiêu đề, font hệ thống cho phần còn lại.** (a) Tiêu đề
trang và câu kết luận ở đầu thẻ là Cormorant Garamond 600 NGHIÊNG, KHÔNG BAO GIỜ
dưới 26px: `.c-page-title` / `.c-display` / `.c-h1` (trang) và `.c-serif` (câu kết
luận thẻ; chỉnh cỡ bằng `style={{"--fs":"30px"}}`, sàn `--serif-min`). Nạp bằng
`next/font/google` trong `layout.tsx` (chỉ 600 italic, subset `vietnamese` + `latin`
— thiếu `latin` là mất chữ Latin cơ bản), số lining bật bằng
`font-feature-settings: "lnum"`. Font này CHỈ có kiểu nghiêng: đừng viết
`font-family: var(--font-serif)` mà thiếu `font-style: italic`. (b) Số, nhãn, nút,
thân bài là font HỆ THỐNG (`--font-sans`: `-apple-system, "SF Pro Text",
system-ui…`) — không nạp font; số đều bề rộng bằng `font-variant-numeric:
tabular-nums` (`.num`, `.tabular-nums`, `--font-fig` = font thân). (c) **Ngoại lệ có
chủ ý: khu ngôn ngữ (các màn Tiếng Anh) dùng Lexend (tiêu đề) + Nunito (thân)** —
chỉ trong khu đó, nạp bằng `next/font` ở `src/app/learning/languages/[id]/layout.tsx` (bọc `.lang`; CSS `.lang`/`.ln-*` ở cuối `globals.css`, thang `--text-*` được đặt lại trong `.lang`); đừng mang ra ngoài. `.ln` (container-query) chỉ bọc phần KHÔNG có modal `fixed` — `container-type` tạo khối chứa cho `fixed`. `font-mono` (JetBrains Mono)
CHỈ cho IPA/mã. Thang: thân 15/1,4 · tiêu đề thẻ `.c-h4` 17 · 600 · chữ phụ ≥ 13px,
12px chỉ cho nhãn trục. `.c-italic` còn để JSX cũ không vỡ nhưng KHÔNG nghiêng; nhãn
`uppercase` của JSX bị CSS trả về chữ thường.

**Màu số liệu: tốt = Pine `--good`/`--good-t`, xấu = Wine `--bad`/`--bad-t`, luôn
kèm ▲/▼ hoặc +/−** (dấu âm là "−" U+2212). Bản `-t` ("text") đậm hơn, dùng khi
CHỮ nằm trên kính; `--good`/`--bad` cho chấm, icon, thanh. `--color-success/
error/warning` trong JSX đã trỏ vào bản `-t`. Thu, tiết kiệm, streak tăng →
tốt ▲; chi, nợ, vượt ngân sách tăng → xấu ▲; chi GIẢM → tốt ▼. Chênh lệch trong
sai số → xám "trong sai số". Viên delta: `.c-delta.good/.bad`, `.c-pill.good/.bad`.
Không màu nào khác mang nghĩa tốt/xấu; hai màu này không tô nền thẻ hay nút.

**Animation có `transform` biến phần tử thành KHỐI CHỨA của `position: fixed`.**
`animate-in` nằm trên chính div bọc nội dung tab, mà modal render bên trong div
đó. Nếu keyframe giữ lại trạng thái cuối (`fill-mode: both`) thì lớp phủ modal
thôi tính theo màn hình, co vừa khung nội dung và nút lưu rớt ra ngoài. Mọi
animation trong `globals.css` vì thế dùng **`backwards`**, không dùng `both` —
khung cuối của chúng đúng bằng giá trị mặc định nên không nhảy hình.

**`animate-in` / `fade-in` / `zoom-in-95` là class của dự án, không phải của
Tailwind.** Plugin `tailwindcss-animate` không được cài; 53 chỗ trong JSX dùng
chúng chỉ chạy được nhờ phần `@keyframes c-enter` cuối `globals.css`. Gỡ phần
đó là 53 chỗ đứng im trở lại.

**`space-y-*` gán margin cho CẢ modal.** Modal được render như phần tử anh em
ngay trong khối `space-y-*` của trang, nên quy tắc nhịp trang trong
`globals.css` từng gán `margin-top` lên lớp phủ `fixed inset-0` — ở khổ 375px
modal bị đẩy xuống 48px và nút lưu rớt khỏi đáy màn hình. Quy tắc nhịp phải
luôn có `:not(.fixed)`, và có thêm `.c-main .fixed.inset-0 { margin: 0 }` chặn
lần cuối. Đừng bỏ hai thứ đó.

**Sáng là mặc định, không theo hệ điều hành.** Bảng sáng nằm thẳng trên
`:root`; bảng tối chỉ áp khi người dùng bấm nút (`[data-theme="dark"]`).

**Vỏ giao diện** (`MainLayoutWrapper` — Apple Glass P2, 30/11/2026; nguồn demo `.sb`,
`.tool`, `.tbar`, `.cpanel`):
- **`Sidebar` kính nổi** (từ 768px, `.c-sb`): cách mép 12px, cao `100vh − 24px`, bo 28,
  264px mở ⇄ 76px thu. Nút chevron tròn NGOÀI mép phải thu/mở bằng MỘT lò xo
  (`SidebarState.tsx`: ghi `--pc` tiến độ + `--lo` độ rõ nhãn lên `.c-shell`, không
  setState mỗi khung; `padding-left` của khung nội dung = `108px + 188px·--pc` nên trang
  dịch lề theo). Nhớ trong localStorage `crucible.sidebar.open`; lần đầu: mở nếu ≥ 1100px.
  Đã bỏ rê-để-bung và ghim. Trên xuống: logo · ô Tìm kiếm (⌘K) · nhóm "Không gian" = các
  function từ `modules.tsx` · thẻ ngữ cảnh · hàng người dùng (menu: Cài đặt, ngôn ngữ,
  Đăng xuất qua `supabase.auth.signOut`). **Tab con là CÂY** dưới function (URL =
  `tab.href`, `isTabActive`; function đang mở tự bung, ⌄ ở mép phải hàng thu/bung — mỗi
  lúc một cây; lò xo riêng từng nhóm ghi `--tx`, chiều cao `--n·32px·--tx·--tf`). Khi thu:
  icon đứng yên, tooltip viên tối `--tip-bg`, rê function có tab con → menu nổi liệt kê tab
  con (tooltip/menu nổi là `position: fixed`, toạ độ từ `getBoundingClientRect`). **iPad không có
  rê**: chạm icon mở menu (`onTap`), và mọi `pointerover/out/leave` phải bỏ qua cảm ứng, vì nhấc
  tay cũng bắn `pointerout` (30/12: menu chớp một cái rồi tắt). `Sidebar`
  đọc `useSearchParams()` nên bọc `<Suspense>`. Hàng thấp (≤ 860px): hàng 40px, ẩn dòng
  mô tả của thẻ ngữ cảnh; Tổng quan vừa 1280×800, Tài chính (9 tab) tràn nhẹ → cuộn có mờ mép.
- **Thẻ ngữ cảnh** (`ContextCard.tsx`, đáy sidebar; banner `ContextBanner` đầu Tổng quan trên
  điện thoại) — SỐ THẬT từ `useWorkQueue` (`src/lib/useWorkQueue.ts`): hoá đơn chờ duyệt
  (`/api/drive/pending-count`, giữ ở `QuickActionsProvider.pending`) > thẻ ôn đến hạn
  (`/api/learning/flashcards?limit=1` → `dueCount`) > nợ còn ≤ 3 ngày hoặc quá hạn ≤ 30 ngày
  (`/api/finance/debts` → `debtsList`, kỳ kế tiếp `nextPeriod` hoặc `dueDate`) > "đã xong
  việc". Mỗi nguồn có cờ `ready`: đang tải/lỗi thì KHÔNG hiện thẻ và không bao giờ nói "xong"
  khi còn nguồn chưa biết. Cache cấp module, tải lại khi `QuickActions.version` đổi. Thu gọn =
  nút tròn + chấm số. Chuông (`BellMenu`) liệt kê cùng các việc đó.
- **`TopBar`** (máy tính): tiêu đề serif nghiêng (`.c-page-title`, tên function đang mở) bên
  trái; ba nút kính tròn bên phải (tìm = mở ⌘K, sáng/tối, chuông); viên ngày bên dưới. Dính
  đỉnh, nền là dải mờ dần (`--tool-fade`). Ô "Hỏi Crucible…" cũ đã bỏ (nó chỉ là ô nhập,
  chưa nối trợ lý nào). **`MobileTopBar`** (điện thoại): nút kính (♡ → /health — lối vào
  Sức khoẻ, tab bar chỉ có năm mục · tìm · sáng/tối · chuông), tiêu đề LỚN serif thu thành
  tiêu đề nhỏ khi cuộn (`--lt`/`--nc` ghi từ scroll, không setState), viên ngày, banner ngữ
  cảnh ở Tổng quan.
- **Bảng lệnh ⌘K** (`CommandPalette.tsx`, mở qua `useShellUi().openPalette`): kính DÀY, lò xo
  `pop`, viên chọn trượt (↑/↓/Enter/Esc, Ctrl+N/P). Nhóm Gợi ý (hành động thật: ghi chi/thu →
  `TransactionModal`, quét → `ScanInvoiceModal`, duyệt N hoá đơn, ôn thẻ), Đi tới (function + tab
  con từ `modules.tsx`), lọc không dấu. **Ghi nhanh bằng câu** (`src/lib/quickLog.ts`, thuần
  hàm, không AI): "chi 50k cà phê", "thu 18tr lương", "chi 1,2tr điện hôm qua" → xem trước số
  tiền · nhóm · ngày · tài khoản; Enter tạo BẢN NHÁP chờ duyệt qua `POST
  /api/finance/transaction/draft` với `textOnly: true` (như bản nháp của bot: `driveFileIds`
  rỗng), KHÔNG ghi `Transaction`; dòng thứ hai mở `TransactionModal` điền sẵn (`open(kind,
  prefill)`). Nhóm chỉ gán khi khớp nhóm CÓ THẬT trong danh mục; tài khoản CHỈ gán khi câu GỌI
  TÊN nó. Luồng quét vẫn bắt buộc có ảnh — chỉ `textOnly` mới được bỏ.
- **Điện thoại**: `TabBar.tsx` kính nổi, ĐÚNG năm mục (Tổng quan · Tài chính · Học tập · Thói
  quen · Thêm — mục thứ sáu làm nhãn bị bóp, vùng chạm < 44px). Mục thường chỉ icon; mục chọn
  là viên icon + nhãn 13px, trượt/giãn bằng lò xo `tab` (ngắt được); lướt xuống thu thành một
  nút tròn (`--tm`), lướt lên nở lại, chạm bar đang thu thì nở chứ không chuyển trang. "Thêm"
  mở tờ kính: Sức khoẻ, Knowledge, **Cài đặt** (đường vào /settings trên điện thoại), ngôn ngữ,
  Đăng xuất. Nút "+" tròn kính tách riêng bên phải mở `QuickMenu`. `ModuleTabs` trên điện
  thoại là dải viên kính cuộn ngang dưới tiêu đề (đừng bỏ: tab bar không có tab con).
- **Nút "+"** (`QuickFab` ở máy tính góc dưới phải, nút `.c-tplus` ở điện thoại) mở `QuickMenu`
  (popover / sheet): thêm chi, thêm thu, quét, ghi thói quen, ghi số đo; keycap chỉ là NHÃN,
  gõ chữ cái khi menu đang mở thì chạy hàng đó. Hành động nối vào modal THẬT qua
  `QuickActionsProvider` (portal vào `<body>` — menu/bar có `transform` nên modal nằm trong
  chúng sẽ co lại). **`QuickDock` đã gỡ khỏi khung** (file giữ lại, không render, CSS
  `.c-dock` đã xoá). Ghi xong thì `<main key={version}>` dựng lại trang để tải số mới; thêm
  bản nháp ở ⌘K chỉ đếm lại số chờ (`refreshPending`), không dựng lại trang.
- Nhịp dọc: `.c-top` (sticky, 72px) → `.c-datebar` → `.c-fbar` → `.c-scene` → `.c-main`. Đệm
  khung `--shell-pad-l/x` = 24px (84px phải ở 768–1479px để chừa nút "+" nổi). `.c-shell::before`
  là nền cố định — `<body>` PHẢI trong suốt. Toast (`ShellUi`) là kính dày trồi từ đáy.
- Tên lớp của vỏ KHÔNG được trùng lớp cũ: `.c-who`, `.c-tabs`, `.c-pop` đã là lớp khác trong
  globals.css (đã từng va: hàng người dùng vỡ dòng). Kiểm trước khi đặt lớp mới.

**Danh sách function và tab con chỉ nằm ở `src/lib/modules.tsx`** — menu logo và
Sidebar (function + cây tab con), dải tab `ModuleTabs` (điện thoại), `MobileTopBar` và tên function trong
`SceneSummary` đều đọc từ đó. Tab trong cùng một trang (Tài chính, Knowledge) đi
bằng `?tab=` trên URL, không bằng state: trang đọc `useSearchParams()`, nên
`page.tsx` của nó phải bọc `<Suspense>` (thiếu là Next bắt cả trang render phía
client), và `MainLayoutWrapper` cũng bọc `ModuleTabs` trong Suspense.

**Bán kính `--radius-sm/md/lg/xl/2xl` TRÙNG TÊN với thang của Tailwind v4** ⇒
đổi chúng là đổi luôn mọi `rounded-*` trong JSX. Bo của hệ Apple Glass đặt TÊN
RIÊNG: `--radius-card` 28px (24px điện thoại), `--radius-sheet` 28px,
`--radius-tile` 16px (khối con), `--radius-field` 16px, `--radius-ctl` 14px,
`--radius-row` 12px, `--radius-btn` viên thuốc. Đã có tiền lệ: đặt
`--radius-md: 16px` cho ô nhập làm mọi ô `rounded-md` 31px của bản đồ nhiệt biến
thành hình tròn.

**Chuyển động có tương tác dùng LÒ XO** (`src/lib/spring.ts`, chép từ demo): một
vòng rAF, lò xo ngắt được giữa chừng (giữ x, v), cấu hình theo tên `SPR.ui/move/
open/sheet/pop/tog/press/fade/chart`, `project()` quán tính, `rubber()` kéo quá
biên, hook `useSpring`/`useSpringValue`. Reduced-motion: `to()` nhảy thẳng tới đích
— chỉ lò xo ĐỘ MỜ gọi `{ keep: true }`. Thứ không cần ngắt giữa chừng thì CSS với
`var(--sp-ui)`/`var(--sp-pop)` (đường `linear()` sinh sẵn trong globals.css). Luật
animation `backwards` + khối chứa `fixed` ở trên vẫn giữ: lò xo ghi `transform` lên
phần tử nào thì phần tử đó không được chứa modal `fixed`.

**Nhịp trang do `.c-main` quy định**, không phải từng trang tự đặt: khung
1240px, 32px giữa các khối lớn (`space-y-8`), 20px (`space-y-6`), 16px giữa thẻ,
24px đệm thẻ (20px điện thoại). Đừng chồng `max-w-*` hay `py-*` lên `<main>`.

**Vẽ hay sửa biểu đồ** → đọc `docs/bieu-do.md` trước (rút từ *Storytelling
with Data*). Tóm tắt: tiêu đề là câu kết luận tính từ dữ liệu; XÁM là mặc
định, màu nhấn `VIZ.accent` chỉ cho điểm câu chuyện nói tới; cơ cấu theo nhóm dùng vòng cung rời
(chủ dự án bỏ luật cấm biểu đồ tròn ngày 17/11/2026), không hai trục Y, không `<Legend>` dưới đáy, lưới chỉ ngang và nét liền. Dùng
`src/lib/viz.tsx` + `src/components/charts/ChartCard.tsx`; mẫu chuẩn là
`finance/explore/` (thu chi). globals.css KHÔNG còn ép màu dữ liệu — các class
`.c-chart-multi` / `.c-series-*` đã gỡ; mỗi `<Bar>/<Line>/<Area>` phải tự đặt
`fill`/`stroke` bằng token `--viz-*`. `--viz-cat-1..4` lấy từ bảng nhóm (Pine, Gingerbread, lam tro, Clay — khác hue và
độ sáng); màu nhóm là `--rg-1..6`. Đừng tự thêm màu thứ bảy — gộp vào "Khác".

**Trục thời gian theo tháng** → `<XAxis dataKey="name" {...monthAxis(series.map((d) => d.name))} />`
(`src/components/finance/MonthAxisTick.tsx`). Nhãn `YYYY-MM` viết đủ thì không
vừa, nên bản cũ xoay -45° — kéo theo trục cao 56px và recharts phải bỏ bớt tick,
biểu đồ 24 tháng chỉ hiện 12 nhãn. `monthAxis` tách năm xuống một hàng gom
nhóm, nhãn nằm ngang, `interval={0}`. Nó suy bề rộng một cột từ `width` và
`visibleTicksCount` mà recharts truyền vào tick — dưới 24px/cột thì rút tên
tháng về số, nên đừng truyền `tick` khác đè lên.

**Class trạng thái trong vỏ phải có tiền tố riêng.** globals.css là MỘT file
toàn cục: 06/12 sidebar gắn class `ov` khi danh sách tràn, trùng `.ov` (lưới bento
12 cột của Tài chính › Tổng quan) ⇒ cả danh sách bị ép vào cột 11px, sidebar mở ra
trống trơn. Đặt tên dạng `c-sb…`, và `grep` tên mới trong globals.css trước khi dùng.
Cũng trong sidebar: phần tử `opacity: 0` vẫn nhận click — nút ⌄ khi thu từng đè lên
icon làm bấm icon không vào trang; ẩn bằng `visibility`/`pointer-events`.

**Đặt cỡ chữ** → dùng thang `.c-display / .c-h1….c-h5`, đừng dùng `text-*` của
Tailwind cho heading. Mặc định thẻ nằm trong `@layer base`, thang chữ nằm trong
`@layer components`. Viết mặc định thẻ **ngoài** mọi `@layer` sẽ nuốt sạch utility
— đã từng làm 83 heading và 58 thẻ `<p>` mất tác dụng, không linter nào báo.
Ngoại lệ có chủ ý: khối vỏ (`.c-sb`, `.c-top`, `.c-mtop`, `.c-tbar`) và khối nhịp trang (`.c-main`)
cố tình nằm ngoài mọi layer để thắng utility viết thẳng trong JSX —
`hidden md:flex`, `space-y-8`, `p-5`, `gap-6`. Có media query ở cuối
`globals.css` lo phần ẩn/hiện theo bề ngang; bỏ nó đi là thanh trên của điện
thoại hiện nguyên trên máy tính và sidebar chen vào màn hình điện thoại.

**Sửa modal bất kỳ trong Finance** → khổ chính là **375px**, không phải desktop.
Modal phải cuộn được tới trường cuối và nút lưu luôn thấy. Ba lỗi mobile đã sửa:
chọn tháng, modal tràn màn hình, danh sách món hàng OCR bị cắt ở dòng thứ 3.

**Thêm chuỗi hiển thị** → dùng `t("English", "tiếng Việt")` — tiếng Anh TRƯỚC,
đúng chữ ký `t(en, vi)` ở `src/lib/LanguageContext.tsx`. Dòng này từng ghi
ngược, nên ~120 lời gọi trong `TransactionModal`, `ScanInvoiceModal`,
`ReviewQueueModal`, `DebtModal` truyền tiếng Việt trước và hộp thoại hiện
tiếng Anh ở chế độ tiếng Việt trên production (đảo lại 14/11/2026). Nhưng **không dịch
`<datalist>`**: `value` ở đó được điền thẳng vào ô rồi lưu xuống DB, dịch là làm
số liệu tách đôi giữa hai ngôn ngữ. Chỉ `<select>` thật mới đổi phần chữ,
`value` giữ nguyên tên chuẩn tiếng Anh.

**Đụng luồng OCR** → ba bước cố định: **quét → lưu nháp (`DraftReceipt`) → duyệt
mới ghi `Transaction`**. Bước quét *không* ghi sổ; nhãn nút phải nói rõ điều đó,
nếu không người dùng tưởng đã xong. Ảnh nằm ở `Incoming` sau khi quét là đúng
thiết kế.

**Thêm một trường vào form ghi giao dịch** → có BA hộp thoại cùng ghi giao
dịch, không phải một: `TransactionModal` (nhập tay), `ScanInvoiceModal` (quét)
và `ReviewQueueModal` (duyệt). Trường chỉ thêm ở một chỗ là luồng kia ghi
thiếu mà không báo gì. Trường của bước quét còn phải đi qua `DraftReceipt`
nữa — nó nằm giữa quét và duyệt, quên nó thì giá trị người dùng chọn lúc quét
bốc hơi ở bước duyệt. Đã có tiền lệ: thêm `Account` xong chỉ gắn ô chọn vào
`TransactionModal`, nên mọi hoá đơn quét đều vào sổ với `accountId = null` và
dư nợ thẻ đứng im. Ô chọn tài khoản nay dùng chung `AccountSelect` +
`useAccounts()`, đừng viết lại cái thứ tư. Ô nhóm phụ cũng vậy: `SubGroupSelect` (một `<select>` thật — Safari iPhone KHÔNG hiện gợi ý của `<datalist>`, ở bước duyệt hoá đơn người dùng chỉ thấy ô trống). Ô phân bổ dự án cũng vậy:
`ProjectSplitEditor` + `useProjects()`, đi qua `DraftReceipt.projectSplits`.

**Form sửa giao dịch phải nhận đủ khoá ngoại** (`accountId`, `toAccountId`,
`projectSplits`) từ API nguồn. `api/finance/history` từng bỏ sót `accountId`, nên
sửa một giao dịch ở tab History là nó lặng lẽ rời thẻ. `PUT
/api/finance/transaction` nay chỉ đụng ba cột đó khi body CÓ gửi khoá, nhưng
nguồn nào mở `TransactionModal` để sửa vẫn phải trả về đủ. (Phân bổ dự án
theo cùng luật: không gửi khoá `projectSplits` = giữ tỷ lệ cũ, tính lại tiền.)

**Cộng dư nợ ở bất kỳ đâu** → khoản `Debt.status = "settled"` là **0 đồng nợ** và
không còn kỳ nào phải trả, dù `remaining` và lịch trong DB vẫn còn số: tất toán
chỉ đổi trạng thái và đặt `dueDate` = ngày tất toán, để còn mở lại được. Hỏi
`isSettled` (`src/lib/debtEdit.ts`) hoặc lọc `status: "active"` trước khi cộng.
Sửa lịch thì qua `statusAfterSchedule`, nếu không khoản đã đóng tự sống lại. Khoản
có lịch chỉ sửa được tên và loại ở form; số tiền suy từ lịch. Xoá khoản nợ KHÔNG
xoá giao dịch đã ghi.

**Mục Nhà ở (tab Chi tiêu)** → phiếu chung cư gộp phí quản lý, nước, gửi xe trong
MỘT giao dịch nên phải tách theo `TransactionLine.productName` bằng `kindOf()`
(`src/lib/housing.ts`), không theo nhóm phụ. Hoá đơn quét có dòng CHƯA thuế: tiền
từng khoản luôn quy về cho cộng lại bằng `totalAmount`. Route `api/finance/housing`
khớp chuỗi "Housing" và ba nhóm phụ: đổi tên chúng thì sửa cả ở đó. Tháng vắng
phiếu là sổ thiếu, đừng vẽ hay so sánh như tháng rẻ (`missingIn`, `comparable`).

**Theo dõi từng nhóm chi (`SpendTracks`, tab Chi tiêu)** → MỘT khung cho mọi nhóm
(chốt 29/12/2026), phép tính ở `src/lib/tracks.ts`; đừng viết mục riêng cho từng
nhóm. Ba luật, bỏ là số nói sai: khoản mua lớn một lần để ngoài cột và có nút bật
(`bigBuys`); chỉ so hai kỳ khi số khoản đã ghi tương đương (`alike`); "thiếu phiếu"
chỉ dành cho Nhà ở. Ăn uống = `Groceries` + `Food & Dining` gộp ở phần xem, sổ giữ
hai nhóm. Hai nhóm đó, `Housing` và `Transportation` khớp bằng chuỗi tên: đổi tên
danh mục thì sửa hằng số trong `tracks.ts`. Ngân sách trong khung này
(`explore/GroupBudget.tsx`) đọc và ghi qua `api/finance/budgets`, không tính riêng;
nợ và dự án không có vạch (ngân sách nợ gồm cả trả gốc, cột thì không).

**"Sắp vượt ngân sách"** → chỉ hỏi `budgetMood()` (`src/lib/budgets.ts`): từ 85% VÀ
nhanh hơn nhịp ngày, trừ nhóm trả theo phiếu (`BILL_GROUPS`: Nhà ở, nợ). Khung theo
dõi và "Việc cần xem" cùng đọc hàm này; `levelOf` (85% trơn) là màu của tab Ngân sách.

**Dự án không có sổ thu chi riêng.** Chi/thu phân bổ cho dự án vẫn nằm trong
Chi tiêu/Thu nhập chung; tab Dự án chỉ gom lại. `Refund` phân bổ cho dự án trừ
vào vốn, không cộng vào doanh thu. Đừng tách khoản chi dự án ra khỏi sổ cá nhân
mà không hỏi — tiền đó vẫn thật sự rời ví.

**Tạo, sửa hay xoá một `Transaction` ở BẤT KỲ đâu** → gọi
`applyProjectSplits` / `syncProjectLedger` (`src/lib/projectLedger.ts`) trong
CÙNG `prisma.$transaction`. Nguồn sự thật về dự án là `ProjectAllocation` (một
giao dịch chia được % cho nhiều dự án × 5 nhóm chi phí); `ProjectLedgerEntry` là
sổ cái CHỈ GHI THÊM — không update/delete dòng nào, sửa/xoá giao dịch sinh bút
toán đảo. Quên gọi là sổ cái lệch phân bổ; tab Dự án có dòng "Sổ cái khớp với
phân bổ" để lộ ra chuyện đó. Đã nối ở: `transaction` (POST/PUT/DELETE),
`process-ocr`, `resolve-duplicate`, `debt-schedule` (xoá rồi tạo lại cùng id —
phải giữ phân bổ cũ), `projects/[id]/transactions`, `projects/allocations`.
`Transaction.projectId` / `DraftReceipt.projectId` là cột CŨ, không đọc không
ghi nữa — chỉ còn vì bản build cũ trên Vercel SELECT chúng.

**Gọi Gemini** → luôn `generateWithRetry(modelsWithFallback({...}), ...)`
(`src/lib/aiRetry.ts`, `src/lib/gemini.ts`) và trả lỗi qua `aiErrorMessage()`.
Đừng gọi thẳng `genAI.getGenerativeModel({ model: GEMINI_MODEL })`: Gemini hay
trả 503 "high demand" cho riêng một model, và gói miễn phí tính hạn mức theo
từng model. Đã có tiền lệ: OCR rồi tới nút tạo dàn ý ý tưởng chết hẳn, hộp thoại
hiện nguyên câu lỗi tiếng Anh của Google, trong khi model dự phòng vẫn chạy. `timeoutMs` phải LỚN HƠN thời gian
model thật sự cần — đo trước, đừng đoán: OCR hoá đơn từng đặt 20 s trong khi
hai model dự phòng mất 23 s, nên lượt nào chậm là hỏng (07/10, 10/10). Lượt bị
cắt vì quá giờ báo "Request aborted", `aiRetry.ts` coi đó là lỗi thoáng qua và
nhảy model; OCR có chuỗi dự phòng riêng xếp model NHANH lên trước
(`GEMINI_VISION_CHAIN`).

**Hàm Vercel phải ở CÙNG vùng với DB.** DB là Supabase Singapore
(`ap-southeast-1`), nên `vercel.json` ghim `regions: ["sin1"]`. Đừng gỡ: trước
11/10 hàm chạy ở Mỹ (`iad1`), mỗi truy vấn ~230 ms, mở danh sách nháp mất
2,6–4,6 s và duyệt hoá đơn (~15–20 truy vấn trong một `$transaction`) vượt
giới hạn 5 s của Prisma, báo "Transaction not found". Kiểm vùng đang chạy:
header `x-vercel-id` của một API đã đăng nhập, dạng `hkg1::sin1::…`.

**Thêm route API** → mặc định là phải đăng nhập (`requireUser()`). Công khai
chỉ có (danh sách trong `src/proxy.ts`), mỗi route TỰ kiểm khoá của nó:
`api/video/{upload,pending,share}` (`VIDEO_UPLOAD_TOKEN` hoặc vé ký từ nó, Shortcut iOS) và trang `/video-share` mà Shortcut mở (chỉ đọc/ghi qua route cần vé),
`api/receipt/upload` (`RECEIPT_UPLOAD_TOKEN`, Shortcut hoá đơn),
`api/bot/telegram` (header bí mật suy từ `TELEGRAM_BOT_TOKEN` + chỉ nhận
`TELEGRAM_CHAT_ID`), `api/bot/remind` (`CRON_SECRET`). `api/bot/setup` thì
KHÔNG được công khai — ai gọi được nó là trỏ được webhook đi nơi khác; vì
`isPublic` so tiền tố, đừng đặt nó dưới `api/bot/telegram/`.
Đừng nới `PUBLIC_PATHS` để tiện kiểm thử rồi quên hoàn nguyên.

**Bot ghi chi tiêu (Telegram + Shortcut)** → `docs/bot-ghi-chi-tieu.md`. Bot
KHÔNG ghi thẳng `Transaction`: mọi tin nhắn/ảnh thành `DraftReceipt` trước,
bấm ✅ mới ghi, qua `approveDraft()` (`src/lib/approveDraft.ts`) — CÙNG hàm
với route `process-ocr` của hộp thoại duyệt. Sửa luật ghi sổ (kiểm trùng,
`applyProjectSplits`, dời ảnh Drive, học quy tắc) là sửa ở đó, đừng viết
đường thứ hai. Ảnh phải lên Drive và có bản nháp TRƯỚC khi gọi OCR
(`saveReceiptImages`), báo "đã lưu" chỉ sau bước đó — người dùng vứt hoá đơn
giấy khi thấy chữ ấy. Đọc ảnh qua `readReceipt()` (`src/lib/receiptOcr.ts`),
chung với nút Quét trong app. Gemini đề xuất gì cũng phải qua `sanitize()`
(`src/lib/botParse.ts`): thẻ chỉ được gán khi người dùng GỌI TÊN nó — 18/10
Gemini từng tự gán thẻ Timo cho câu "quẹt thẻ" trơn. Lần sửa nháp chỉ lấy các
trường Gemini kê trong `changed`; bắt nó chép lại cả bản nháp là nó làm rơi
nhà cung cấp, nhóm, thẻ.

**Cài đặt trên điện thoại chỉ vào được từ nút bánh răng của `MobileTopBar`**, các
function chỉ từ menu logo — đừng gỡ hai lối đó.

**Đụng `ReviewLog`, `FocusSession` hay `Transaction`** → thói quen có
`autoSource` đọc thẳng ba bảng này để tự đếm tiến độ (`review`, `focus`,
`noSpend`), ở cả `api/habits/route.ts` lẫn `api/habits/reports/route.ts`. Đổi ý
nghĩa một dòng trong ba bảng đó là đổi luôn số liệu và chuỗi ngày bên Thói quen,
mà không có gì báo.

**Sổ lỗi sai (`MistakeItem`, `src/lib/mistakes.ts`)** được ghi từ BỐN chỗ:
`api/learning/sentences` (Gõ câu, Dịch câu), `api/learning/flashcards` (chấm
"Quên" = sai, "Tốt"/"Dễ" = đúng — cả chế độ Ghép cặp), và `api/learning/dictation`.
Thêm một màn luyện mới mà muốn câu sai hiện trong sổ thì gọi
`recordMistake`/`recordRight` ở route chấm của nó, đừng dựng bảng lỗi riêng.
Kho câu của Gõ câu/Dịch câu nằm ở `src/lib/sentences/` (soạn tay, có
`scripts/test-sentences.mjs` soát) + `SentenceDeck` (AI soạn) + câu ví dụ trên
thẻ; id bộ viết sẵn là khoá tiến độ — đừng đổi sau khi phát hành.

**Lộ trình tiếng Anh (`src/lib/learningPath.ts` thuần + `src/lib/pathServer.ts`)**
KHÔNG có bảng tiến độ riêng: bài Ngữ pháp xong = `GrammarLesson.viewedAt`, bài
Gõ/Dịch câu xong = số câu `cleared` trong `SentenceLog` của `SentenceDeck` có
`pointId` của điểm đó. Đổi ý nghĩa `viewedAt` hay `SentenceLog.cleared` là đổi
luôn % lộ trình. Kế hoạch hôm nay đọc thêm `SkillProgress.lastPracticedAt`
(nghe/đọc/nói/viết), `ReadingText.updatedAt`, `SentenceLog` có setId `video:*`.
Video (`api/learning/video`) chép phụ đề bằng Gemini đọc thẳng link YouTube, từng
đoạn 2 phút (`CHUNK_SECONDS`) để vừa 60 giây của Vercel — đừng gộp cả video
vào một lượt. Đọc & dịch cắt đoạn bằng code (`readingSplit.ts`), AI chỉ dịch.

**Tính chuỗi ngày / tỷ lệ hoàn thành** → chỉ có một chỗ: `src/lib/habits.ts`.
Ba quy tắc cố ý và đã có test: ngày ngoài lịch bị bỏ qua, ngày đánh dấu nghỉ
không phá chuỗi, kỳ hiện tại chưa đủ chỉ tiêu thì chưa tính là đứt. Đừng tính
lại ở component — hai công thức là hai con số khác nhau trên cùng màn hình.

**Sức khoẻ: một tài khoản, nhiều người.** Chồng và vợ là hai `HealthProfile`
dưới CÙNG một `User` — số đo và buổi tập gắn vào `profileId`, không phải
`userId`. Route nào nhận `profileId` phải hỏi `ownProfile()` trước
(`src/lib/healthServer.ts`). Nhập phiếu đo / ảnh Hevy qua `api/health/import`
CHỈ đọc, không ghi — form điền sẵn để người dùng soát rồi mới lưu, như luồng OCR.

**Tính kỷ lục, 1RM, số hiệp mỗi nhóm cơ, ngưỡng chỉ số** → chỉ ở
`src/lib/health.ts`. 1RM là Epley (khớp Hevy). Kỷ lục gom theo **tên bài tiếng
Anh nguyên văn** (`WorkoutExercise.name`) — đừng dịch tên bài, kể cả trong
`<datalist>` của `src/lib/exercises.ts`: dịch là một bài thành hai bộ kỷ lục.
Chênh lệch giữa hai lần đo nhỏ hơn `METRICS[k].noise` là sai số máy — giao diện
ghi "trong sai số", không tô xanh/đỏ.

**Không bao giờ dùng dữ liệu giả.** Màn hình trống thì để trống, đừng bịa số.

## Finance v2: các sợi dây mới (24/12/2026)

- **Ba tab Tổng quan, Thu nhập, Chi tiêu tính từ MỘT sổ rút gọn** (bố cục duyệt
  25/12/2026, demo `thiet-ke/finance-2027/`): `/api/finance/explore` (chỉ đọc) →
  `useExplore()` → `src/lib/explore.ts`. Tổng tháng, chiều phân tích, so kỳ, "còn lại"
  đều chỉ tính ở `explore.ts` (test: `scripts/test-explore.mjs`); đừng cộng lại ở
  component. Ba điều dễ sai: chi = Expense − Refund; trả gốc nợ (`Transfer`,
  `source = "debt"`) là tiền ra nhưng KHÔNG phải chi tiêu; giao dịch chia cho dự án
  thành nhiều dòng cùng `id`, nên đếm số khoản là đếm `id`, không đếm dòng.
- **Thêm một chiều hay một kiểu nhìn** cho khung Phân tích (`explore/Stage.tsx`, năm kiểu:
  vòng, bong bóng, 12 tháng, lịch, so sánh) → `DIMS` + `slice()` trong `explore.ts`, tên
  hiện ở `explore/words.ts`, hình ở `explore/stageCharts.tsx`. Đừng thêm biểu đồ rời cho
  câu hỏi mà khung này trả lời được. Khoá rỗng `""` là "chưa ghi", đừng dùng làm khoá khác.
- **Màu và ký hiệu của một mục chỉ lấy từ `useLook()`** (`explore/look.tsx`): nhóm nào màu
  nấy ở mọi biểu đồ và mọi tháng. Tự chọn màu theo thứ hạng là "Mua sắm" đổi màu khi đổi tháng.
- **Ngôn ngữ biểu đồ Finance là khối `fs-*`** cuối `globals.css`: một khối Pine đặc mỗi
  trang (`GlassCard variant="solid"` + `fs-hero`), câu kết luận serif (`fs-h`), cột gạch chéo
  có viên số (`Pills`), hàng có ô icon màu (`fs-row` + `Tile`). Chủ dự án đã bác bản dùng
  thanh ngang đơn thuần (25/12/2026), đừng quay lại.
- **Cả chín tab đã theo ngôn ngữ này.** File tab (`BudgetTab`, `DebtsTab`, `AssetsTab`,
  `AccountsTab`, `ProjectsTab`, `HistoryTab`) chỉ lo tải, lưu và hộp thoại; thẻ nằm ở
  `explore/{budget,debt,asset,account,project,history}Cards.tsx`, mảnh dùng chung (đồng hồ,
  dải vạch, hàng ba số) ở `explore/parts.tsx`. `Pills` có `layers` (cột chia lớp) và `mark`
  (vạch mốc riêng từng cột).
- **Lịch sử: khối tổng, lịch và sổ theo ngày đọc CÙNG danh sách đã lọc.** Riêng "ngày trống"
  tính trên mọi giao dịch của tháng, và hôm nay chưa ghi gì thì chưa tính là sót.
- **Thẻ có hộp thả xuống** (chọn ngày…) cần `position: relative; z-index` như `.fs-find`,
  nếu không thẻ đứng sau che mất hộp.
- **Thu ngoài lương**: `incomeSource()` xếp "Main Income" là lương, "Side Income",
  "Business" và mọi phần thuộc dự án là kinh doanh, còn lại là khác.
- **Chế độ Gọn / Đầy đủ** (`src/lib/useDensity.ts`): cả hai cùng nửa trên và
  `FinanceBrief`; Gọn có "Giao dịch gần nhất", Đầy đủ thay bằng Ngày, Tuần và `OverviewFull`. Thêm cảnh báo thì thêm vào `buildAttention()`
  (`src/lib/financeAttention.ts`, có test), đừng đặt thêm thẻ cảnh báo riêng.
- **"Hôm nay" do trình duyệt gửi** (`today=`, đọc bằng `src/lib/clientToday.ts`).
  Máy chủ chạy giờ UTC: tự lấy `new Date()` thì từ 0h tới 7h sáng nó còn ở hôm qua.
- **So với cùng kỳ** chỉ lấy từ `useSamePeriod()`. Đừng gọi `compare` lần nữa ở thẻ
  khác, hai chỗ gọi là hai con số.
- **Đổi tên/gộp danh mục** đi qua `src/lib/categoryMove.ts`: lọc theo người dùng VÀ
  theo loại. "Other" có ở cả chi lẫn thu, lọc theo tên không thôi là đổi nhầm bên kia.
- **Sửa giao dịch**: trường không gửi thì giữ nguyên (`src/lib/transactionPatch.ts`).
  Sinh lại giao dịch của một kỳ nợ thì gọi `keepUserFields`, nếu không tài khoản và
  ghi chú người dùng đã chọn sẽ mất.
- **Thẻ Finance là kính như mọi trang** (bỏ luật "gần đặc" ngày 25/12/2026). Khối màu đặc
  phải đặt `--card-fill`, không chỉ `background`: lớp nền `.c-card::before` khai sau nên thắng.
- **Bảng mới trong schema tự có trong bản sao lưu** (`src/lib/backup.ts`) nếu có
  `userId` hoặc quan hệ về bảng có `userId`; không có thì `npm test` báo lỗi.

## Quy trình cho việc đụng tiền, dữ liệu, đăng nhập, schema

Rút từ dự án Second brain. Việc nhỏ khác không cần.

1. **SPEC ngắn trước khi viết code**: vấn đề và "đạt khi" kiểm được, một dòng mỗi
   mục. Mẫu: `docs/finance-v2/SPEC.md`.
2. **VERIFY bằng bằng chứng**: mỗi mục ghi đã chạy lệnh gì, ra số nào. Chưa kiểm thì
   ghi "chưa kiểm", không ghi "đạt". **Phải mở trang thật**: 24/12 Tổng quan sập vì
   dùng biến trước khi khai trong một `.map()`, mà `tsc`, eslint, test và build đều
   qua. `error.tsx` nuốt lỗi nên phải tìm chữ "Đã xảy ra lỗi", không chỉ nghe `pageerror`.
3. **Người soát độc lập, chỉ đọc**, không phải phiên đã viết code. Lỗi tìm được thì
   sửa hoặc ghi lý do để lại.
4. **Không push, không deploy, không đổi schema** khi chủ dự án chưa duyệt.

## Kiểm trước khi báo xong

```
node_modules/.bin/tsc --noEmit    # phải sạch
node_modules/.bin/eslint src      # 35 vấn đề có sẵn (24/12/2026), không được thêm cái nào
npm test                          # chạy hết scripts/test-*.mjs, không cần database
```
