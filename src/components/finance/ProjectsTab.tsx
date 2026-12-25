"use client";

import { useCallback, useEffect, useState } from "react";
import { Hammer, Link2, Pencil, Plus, TrendingDown, TrendingUp } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import { todayLocalIso } from "@/lib/localDate";
import { dmy } from "@/lib/dayNav";
import { en } from "@/lib/plural";
import PageIntro from "@/components/PageIntro";
import { PageActions } from "@/components/Scene";
import { GlassCard } from "@/components/charts/GlassCard";
import TransactionModal from "./TransactionModal";
import ProjectModal, { emptyProject, type ProjectDraft } from "./ProjectModal";
import AttachTransactionsModal from "./AttachTransactionsModal";
import LoadFailed from "./LoadFailed";
import { CogsTransferModal, type CogsData, type LedgerView } from "./ProjectCostPanels";
import More from "./explore/More";
import {
  BreakEvenRoad, CogsCard, CostMix, LedgerList, MirrorMonths, ProjectEntries, ProjectHead, ProjectHero, RankCard,
  type BreakEven, type ProjectMonth, type ProjectTotals, type ProjectTx,
} from "./explore/projectCards";
import { useWords, type Words } from "./explore/words";

// Hiệu quả dự án: đã bỏ vào bao nhiêu, thu về bao nhiêu, bao giờ hoà vốn.
//
// Dữ liệu không nhập riêng ở đây — nó là chính các khoản chi/thu trong sổ, có
// gắn "Chi cho dự án" / "Doanh thu của dự án" ở hộp thoại ghi giao dịch. Trang
// này chỉ gom lại và trả lời theo thứ tự người ta hỏi: lời hay lỗ → bao giờ
// hoà vốn → mỗi tháng thế nào → tiền đi đâu, đến từ ai.

interface ProjectSummary {
  id: string;
  name: string;
  status: string;
  budget: number | null;
  startDate: string | null;
  notes: string | null;
  totals: ProjectTotals;
}

interface ProjectTxRow extends ProjectTx {
  categoryGroup: string;
  subGroup: string | null;
  items: { productName: string; quantity: number; unitPrice: number; totalPrice: number }[];
  [key: string]: unknown;
}

interface Analysis {
  project: ProjectSummary;
  totals: ProjectTotals;
  breakEven: BreakEven;
  monthly: ProjectMonth[];
  revenueBySource: { name: string; amount: number; count: number }[];
  topItems: { name: string; amount: number; quantity: number; count: number }[];
  transactions: ProjectTxRow[];
  cogs: CogsData;
  ledger: LedgerView[];
  ledgerCount: number;
}

const NO_ACCOUNTS: Record<string, string> = {};

export default function ProjectsTab() {
  const { t } = useLanguage();
  const words = useWords(NO_ACCOUNTS);

  const [projects, setProjects] = useState<ProjectSummary[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [data, setData] = useState<Analysis | null>(null);
  const [loading, setLoading] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [error, setError] = useState("");
  const [listFailed, setListFailed] = useState(false);

  const [projectDraft, setProjectDraft] = useState<ProjectDraft | null>(null);
  const [attachOpen, setAttachOpen] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);
  const [txModal, setTxModal] = useState<{ initialData: Record<string, unknown>; type: "Expense" | "Income" } | null>(null);

  const refresh = useCallback(() => setRefreshKey((k) => k + 1), []);

  // --- Danh sách dự án -----------------------------------------------------
  useEffect(() => {
    const controller = new AbortController();
    (async () => {
      try {
        const res = await fetch("/api/finance/projects", { signal: controller.signal });
        const json = await res.json();
        if (!json.success) throw new Error(json.error);
        const list = json.data as ProjectSummary[];
        setListFailed(false);
        setError("");
        setProjects(list);
        // Giữ dự án đang xem nếu nó còn; không thì lấy dự án đầu (đang chạy
        // được xếp lên trước).
        setSelectedId((cur) => (cur && list.some((p) => p.id === cur) ? cur : list[0]?.id ?? null));
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          // KHÔNG đặt danh sách rỗng: màn hình sẽ nói "chưa có dự án nào"
          // trong khi dự án vẫn còn đó, chỉ là lần tải này hỏng.
          setListFailed(true);
        }
      }
    })();
    return () => controller.abort();
  }, [refreshKey]);

  // --- Phân tích dự án đang chọn ------------------------------------------
  useEffect(() => {
    if (!selectedId) return;
    const controller = new AbortController();
    const load = async () => {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/finance/projects/${encodeURIComponent(selectedId)}?today=${todayLocalIso()}`,
          { signal: controller.signal }
        );
        const json = await res.json();
        if (!json.success) throw new Error(json.error);
        setData(json.data);
        setError("");
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          setData(null);
          setError((err as Error).message);
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    load();
    return () => controller.abort();
  }, [selectedId, refreshKey]);

  const unlink = async (txId: string) => {
    if (!selectedId) return;
    const ok = await fetch(`/api/finance/projects/${encodeURIComponent(selectedId)}/transactions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ transactionIds: [txId], attach: false }),
    }).then((r) => r.json()).then((j) => !!j.success).catch(() => false);
    if (ok) refresh();
    else setError(t("Could not remove it from the project. Nothing changed, try again.", "Chưa gỡ được khỏi dự án. Chưa có gì thay đổi, hãy thử lại."));
  };

  const STATUS_LABELS: Record<string, string> = {
    active: t("Running", "Đang chạy"),
    paused: t("Paused", "Tạm dừng"),
    closed: t("Closed", "Đã đóng"),
  };

  // Chỉ tin `data` khi nó đúng là của dự án đang chọn: vừa xoá dự án hay vừa
  // bấm sang dự án khác thì `data` cũ vẫn còn trong state tới khi tải xong.
  const current = data && data.project.id === selectedId ? data : null;
  const project = current?.project;
  const editProject = () =>
    project &&
    setProjectDraft({
      id: project.id,
      name: project.name,
      status: project.status,
      budget: project.budget,
      startDate: project.startDate ?? "",
      notes: project.notes ?? "",
    });

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <PageIntro title={t("Projects", "Dự án")} />
      <PageActions>
        <button type="button" onClick={() => setProjectDraft(emptyProject())} aria-label={t("New project", "Dự án mới")} className="c-btn c-btn-primary">
          <Plus size={18} />
          <span className="c-tl">{t("New project", "Dự án mới")}</span>
        </button>
      </PageActions>

      {error && current && <p role="alert" className="text-sm text-[var(--color-error)] bg-[var(--color-error-tint)] rounded-xl p-3">{error}</p>}

      {/* Chọn dự án, chỉ hiện khi có từ hai dự án trở lên. */}
      {projects && projects.length > 1 && (
        <div className="fs-strip">
          <div className="c-seg" role="group" aria-label={t("Choose a project", "Chọn dự án")}>
            {projects.map((p) => (
              <button key={p.id} type="button" onClick={() => setSelectedId(p.id)} aria-pressed={p.id === selectedId} className={`c-seg-opt min-h-11 ${p.id === selectedId ? "active" : ""}`}>
                {p.name}{p.status !== "active" && ` (${(STATUS_LABELS[p.status] ?? p.status).toLowerCase()})`}
              </button>
            ))}
          </div>
        </div>
      )}

      {listFailed && !projects ? (
        <LoadFailed what={t("your projects", "danh sách dự án")} onRetry={refresh} />
      ) : projects && projects.length === 0 ? (
        <GlassCard className="fs-item">
          <h2 className="fs-h">{t("No projects yet", "Chưa có dự án nào")}</h2>
          <p className="fs-sub">{t("Create one, then tag spending and income to it when you record them.", "Tạo một dự án, rồi khi ghi chi phí hay doanh thu thì chọn dự án đó ở ô “Chi cho dự án” / “Doanh thu của dự án”.")}</p>
          <div className="fs-acts"><button type="button" onClick={() => setProjectDraft(emptyProject())} className="c-btn c-btn-primary"><Hammer size={16} /> {t("New project", "Dự án mới")}</button></div>
        </GlassCard>
      ) : current && project ? (
        <ProjectBody
          data={current}
          words={words}
          statusLabel={STATUS_LABELS[project.status] ?? project.status}
          onEditProject={editProject}
          onTransfer={() => setTransferOpen(true)}
          onAddCost={() => setTxModal({ type: "Expense", initialData: { type: "Expense", projectSplits: [{ projectId: project.id, costCategory: "RAW_MATERIAL", percentage: 100 }] } })}
          onAddRevenue={() => setTxModal({ type: "Income", initialData: { type: "Income", projectSplits: [{ projectId: project.id, costCategory: "REVENUE", percentage: 100 }] } })}
          onAttach={() => setAttachOpen(true)}
          onEditTx={(tx) => setTxModal({ type: tx.type === "Income" ? "Income" : "Expense", initialData: tx })}
          onUnlink={unlink}
        />
      ) : error && !loading ? (
        <LoadFailed what={t("this project", "dự án này")} onRetry={refresh} />
      ) : (
        <p className="text-sm text-[var(--color-text-faint)]">{t("Loading...", "Đang tải...")}</p>
      )}

      {projectDraft && (
        <ProjectModal
          isOpen
          draft={projectDraft}
          onClose={() => setProjectDraft(null)}
          onSaved={(id) => {
            if (id) setSelectedId(id);
            else setSelectedId(null);
            refresh();
          }}
        />
      )}

      {project && current && (
        <CogsTransferModal
          isOpen={transferOpen}
          projectId={project.id}
          wip={current.cogs.totalWip}
          cogs={current.cogs.totalCogs}
          onClose={() => setTransferOpen(false)}
          onDone={refresh}
        />
      )}

      {project && (
        <AttachTransactionsModal
          isOpen={attachOpen}
          projectId={project.id}
          projectName={project.name}
          onClose={() => setAttachOpen(false)}
          onAttached={refresh}
        />
      )}

      <TransactionModal
        isOpen={!!txModal}
        onClose={() => setTxModal(null)}
        onSuccess={refresh}
        defaultType={txModal?.type ?? "Expense"}
        initialData={txModal?.initialData}
        projectsRefreshKey={refreshKey}
      />
    </div>
  );
}

interface BodyProps {
  data: Analysis;
  words: Words;
  statusLabel: string;
  onEditProject: () => void;
  onTransfer: () => void;
  onAddCost: () => void;
  onAddRevenue: () => void;
  onAttach: () => void;
  onEditTx: (tx: ProjectTxRow) => void;
  onUnlink: (txId: string) => void;
}

function ProjectBody({ data, words, statusLabel, onEditProject, onTransfer, onAddCost, onAddRevenue, onAttach, onEditTx, onUnlink }: BodyProps) {
  const { t, money } = words;
  const { project, totals, breakEven, monthly, revenueBySource, topItems, transactions, cogs, ledger, ledgerCount } = data;
  const hasMoney = totals.cost !== 0 || totals.revenue !== 0;
  const since = project.startDate ? t(`started ${dmy(project.startDate)}`, `bắt đầu ${dmy(project.startDate)}`)
    : totals.firstDate ? t(`first entry ${dmy(totals.firstDate)}`, `khoản đầu tiên ${dmy(totals.firstDate)}`)
    : t("no entries yet", "chưa có khoản nào");

  const biggest = <T extends { amount: number }>(list: T[]) => list.reduce<T | null>((best, x) => (!best || x.amount > best.amount ? x : best), null);
  const from = biggest(revenueBySource), item = biggest(topItems);
  const fromSum = revenueBySource.reduce((sum, r) => sum + Math.max(0, r.amount), 0);
  const fromTitle = !from || from.amount <= 0 ? t("No revenue yet", "Chưa có doanh thu")
    : revenueBySource.length === 1 ? t(`All revenue came from ${from.name}`, `Toàn bộ doanh thu đến từ ${from.name}`)
    : t(`${from.name} brought in ${Math.round((from.amount / fromSum) * 100)}% of revenue`, `${from.name} mang về ${Math.round((from.amount / fromSum) * 100)}% doanh thu`);

  return (
    <div className="space-y-6">
      <div className="fs-grid">
        <ProjectHead name={project.name} status={statusLabel} note={[since, project.notes].filter(Boolean).join(". ")} words={words}
          action={<button type="button" onClick={onEditProject} className="c-btn c-btn-tertiary c-btn-sm min-h-11"><Pencil size={15} /> {t("Edit project", "Sửa dự án")}</button>}>
          <button type="button" onClick={onAddCost} className="c-btn c-btn-primary c-btn-sm min-h-11"><TrendingDown size={15} /> {t("Record cost", "Ghi chi phí")}</button>
          <button type="button" onClick={onAddRevenue} className="c-btn c-btn-secondary c-btn-sm min-h-11"><TrendingUp size={15} /> {t("Record revenue", "Ghi doanh thu")}</button>
          <button type="button" onClick={onAttach} className="c-btn c-btn-secondary c-btn-sm min-h-11"><Link2 size={15} /> {t("Add earlier transactions", "Gắn giao dịch đã ghi")}</button>
        </ProjectHead>

        <ProjectHero totals={totals} breakEven={breakEven} words={words} />
        {hasMoney ? (
          <>
            <BreakEvenRoad months={monthly} breakEven={breakEven} words={words} />
            <MirrorMonths months={monthly} words={words} />
            <CostMix cogs={cogs} words={words} />
            <CogsCard cogs={cogs} words={words} onTransfer={onTransfer} onEditBudget={onEditProject} />
            <RankCard className={topItems.length ? "fs-w6" : "fs-w12"} title={fromTitle} slot={2} words={words}
              note={t("Revenue by customer, from the “from” field of income", "Doanh thu theo khách, lấy từ ô “Nơi chi / nguồn” của khoản thu")}
              empty={t("When an order comes in, record the income and pick this project in “Revenue of project”.", "Khi có đơn, ghi khoản thu và chọn dự án này ở ô “Doanh thu của dự án”.")}
              rows={revenueBySource.map((r) => ({ key: r.name, name: r.name, sub: t(en(r.count, "time"), `${r.count} lần`), amount: r.amount }))} />
            {topItems.length > 0 && (
              <RankCard className="fs-w6" slot={1} words={words}
                title={item && item.amount > 0 ? t(`${item.name} cost the most, ${money(item.amount)}`, `${item.name} tốn nhiều nhất, ${money(item.amount)}`) : t("Most bought", "Mua gì nhiều nhất")}
                note={t("Added up from receipt line items", "Gộp từ chi tiết hoá đơn")}
                rows={topItems.map((r) => ({ key: r.name, name: r.name, sub: t(`quantity ${r.quantity}`, `số lượng ${r.quantity.toLocaleString("vi-VN")}`), amount: r.amount }))} />
            )}
          </>
        ) : (
          <GlassCard className="fs-w7">
            <h2 className="fs-h">{t("Nothing tagged to this project yet", "Chưa có khoản nào thuộc dự án này")}</h2>
            <p className="fs-sub">{t("Use the buttons above, or pick this project in the “Spent on project” box when you record or scan a receipt.", "Bấm các nút phía trên, hoặc chọn dự án này ở ô “Chi cho dự án” / “Doanh thu của dự án” khi ghi tay hay quét hoá đơn.")}</p>
          </GlassCard>
        )}
        {transactions.length > 0 && <ProjectEntries list={transactions} words={words} onEdit={onEditTx} onUnlink={onUnlink} />}
      </div>

      {ledgerCount > 0 && (
        <More title={t("Project ledger", "Sổ cái dự án")} note={t(`${en(ledgerCount, "entry", "entries")}. Append-only: edits and deletions add reversing entries`, `${ledgerCount} bút toán. Chỉ ghi thêm: sửa hay xoá giao dịch sinh bút toán đảo`)}>
          <LedgerList ledger={ledger} count={ledgerCount} words={words} />
        </More>
      )}
    </div>
  );
}
