"use client";

import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import AssetModal, { type AssetDraft } from "./AssetModal";
import { todayLocalIso } from "@/lib/localDate";
import PageIntro from "@/components/PageIntro";
import { PageActions } from "@/components/Scene";
import { GlassCard } from "@/components/charts/GlassCard";
import LoadFailed from "./LoadFailed";
import { AssetCard, AssetDots, AssetHero, assetLooks, UnlinkedLoans, type AssetRow, type AssetTotals } from "./explore/assetCards";
import { OTHER_LOOK } from "./explore/look";
import { useWords } from "./explore/words";

const NO_ACCOUNTS: Record<string, string> = {};

/** Tài sản: giá trị và phần thực sự của bạn, cơ cấu trăm chấm, khoản vay chưa gắn, rồi từng tài sản. */
export default function AssetsTab() {
  const { t } = useLanguage();
  const words = useWords(NO_ACCOUNTS);
  const [assets, setAssets] = useState<AssetRow[] | null>(null);
  const [totals, setTotals] = useState<AssetTotals | null>(null);
  const [categories, setCategories] = useState<string[]>([]);
  const [unlinkedDebts, setUnlinkedDebts] = useState<{ id: string; name: string }[]>([]);
  // Mọi khoản vay, để form chọn. Khác với `unlinkedDebts` vốn chỉ là danh sách
  // ĐÁNG NHẮC — vay tín chấp không nằm trong đó vì nó không thế chấp gì cả.
  const [allDebts, setAllDebts] = useState<{ id: string; name: string }[]>([]);
  const [errorText, setErrorText] = useState("");
  const [reloadTick, setReloadTick] = useState(0);
  const [editing, setEditing] = useState<AssetDraft | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  // Tăng mỗi lần mở modal. Dùng làm `key` để React tạo mới component, nhờ đó
  // form luôn nạp đúng `initial`. Không có nó thì hai lần mở form THÊM MỚI đều
  // có id undefined, modal tưởng không đổi gì và giữ nguyên giá trị lần trước —
  // nút "thêm tài sản cho khoản vay này" thành vô tác dụng.
  const [openSeq, setOpenSeq] = useState(0);

  useEffect(() => {
    let ignore = false;
    (async () => {
      try {
        const res = await fetch("/api/finance/assets");
        const json = await res.json();
        if (ignore) return;
        if (json.success) {
          setAssets(json.data.assets);
          setTotals(json.data.totals);
          setCategories(json.data.categories);
          setUnlinkedDebts(json.data.unlinkedDebts);
          setAllDebts(json.data.allDebts ?? []);
          setErrorText("");
        } else {
          setErrorText(json.error || "load");
        }
      } catch {
        if (!ignore) setErrorText("load");
      }
    })();
    return () => { ignore = true; };
  }, [reloadTick]);

  // Gắn sẵn khoản vay và chọn sẵn nhóm bất động sản, nhưng KHÔNG điền sẵn
  // nguyên giá — tôi không biết bạn mua căn nhà bao nhiêu, và một con số bịa
  // sẽ lặng lẽ làm sai mọi phép tính vốn chủ sở hữu về sau.
  const openNew = (debtId?: string) => {
    setEditing(
      debtId
        ? {
            name: "", category: "Real Estate",
            acquisitionDate: todayLocalIso(), acquisitionCost: 0,
            depreciationMethod: "none", usefulLifeMonths: 0, salvageValue: 0,
            currentValue: null, valuationDate: null, status: "owned",
            disposalDate: null, disposalAmount: null, debtIds: [debtId], notes: "",
          }
        : null
    );
    setOpenSeq((n) => n + 1);
    setIsModalOpen(true);
  };

  const openEdit = (a: AssetRow) => {
    setEditing({
      id: a.id, name: a.name, category: a.category,
      acquisitionDate: a.acquisitionDate, acquisitionCost: a.acquisitionCost,
      depreciationMethod: a.depreciationMethod, usefulLifeMonths: a.usefulLifeMonths,
      salvageValue: a.salvageValue, currentValue: a.currentValue,
      valuationDate: a.valuationDate, status: a.status,
      disposalDate: a.disposalDate, disposalAmount: a.disposalAmount,
      debtIds: a.loans.map((l) => l.id), notes: a.notes,
    });
    setOpenSeq((n) => n + 1);
    setIsModalOpen(true);
  };

  const handleDelete = async (a: AssetRow) => {
    if (!confirm(t(`Delete "${a.name}"?`, `Xoá "${a.name}"?`))) return;
    const res = await fetch(`/api/finance/assets?id=${a.id}`, { method: "DELETE" });
    if (res.ok) setReloadTick((n) => n + 1);
  };

  const looks = assetLooks(assets ?? []);
  const addButton = (
    <button type="button" onClick={() => openNew()} className="c-btn c-btn-primary"><Plus size={16} /> {t("Add asset", "Thêm tài sản")}</button>
  );

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <PageIntro title={t("Assets", "Tài sản")} />
      <PageActions>
        <button type="button" onClick={() => openNew()} aria-label={t("Add asset", "Thêm tài sản")} className="c-btn c-btn-primary">
          <Plus size={18} />
          <span className="c-tl">{t("Add asset", "Thêm tài sản")}</span>
        </button>
      </PageActions>

      {errorText && <LoadFailed what={t("the asset list", "danh sách tài sản")} onRetry={() => setReloadTick((n) => n + 1)} />}
      {assets === null ? (
        !errorText && <p className="text-sm text-[var(--color-text-faint)]">{t("Loading...", "Đang tải...")}</p>
      ) : (
        <div className="fs-grid">
          {assets.length === 0 && (
            <GlassCard className="fs-w12">
              <h2 className="fs-h">{t("No assets recorded yet", "Chưa ghi tài sản nào")}</h2>
              <p className="fs-sub">{t("Add what you own with its purchase price and date to see what it is worth today and how much of it is yours.", "Thêm thứ bạn đang sở hữu kèm giá mua và ngày mua để thấy hôm nay nó đáng bao nhiêu và bao nhiêu là của bạn.")}</p>
              <div className="fs-acts">{addButton}</div>
            </GlassCard>
          )}
          {totals && totals.count > 0 && <AssetHero totals={totals} words={words} />}
          {totals && totals.count > 0 && <AssetDots assets={assets.filter((a) => a.status === "owned")} looks={looks} words={words} />}
          <UnlinkedLoans loans={unlinkedDebts} words={words} onAdd={openNew} />
          {assets.map((a, i) => (
            <AssetCard key={a.id} asset={a} look={looks.get(a.id) ?? OTHER_LOOK} words={words} className={i === assets.length - 1 && assets.length % 2 === 1 ? "fs-w12" : "fs-w6"} onEdit={() => openEdit(a)} onDelete={() => handleDelete(a)} />
          ))}
        </div>
      )}

      <AssetModal
        key={openSeq}
        isOpen={isModalOpen}
        initial={editing}
        categories={categories}
        debts={allDebts}
        onClose={() => { setIsModalOpen(false); setEditing(null); }}
        onSaved={() => setReloadTick((n) => n + 1)}
      />
    </div>
  );
}
