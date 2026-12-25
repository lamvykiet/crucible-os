"use client";

import { Armchair, Building2, Car, Laptop, Link2, Package, Pencil, Trash2, Wrench, type LucideIcon } from "lucide-react";
import { GlassCard } from "@/components/charts/GlassCard";
import { dmy } from "@/lib/dayNav";
import { en } from "@/lib/plural";
import { lookStyle, paint, Tile, type Look } from "./look";
import { Barcode, Gauge, Trio } from "./parts";
import { tipOf, useTip } from "./tip";
import { type Words } from "./words";

/**
 * Tab Tài sản. Hai con số dễ lẫn nên luôn tách bạch: GIÁ TRỊ là tài sản đáng bao nhiêu
 * hôm nay, PHẦN CỦA BẠN là giá trị trừ dư nợ. Trả gốc không làm tài sản đắt lên, nó làm
 * nợ nhỏ đi, nên phần của bạn tự tăng đúng bằng số đó.
 */
export interface AssetRow {
  id: string; name: string; category: string; acquisitionDate: string; acquisitionCost: number; depreciationMethod: string;
  usefulLifeMonths: number; salvageValue: number; currentValue: number | null; valuationDate: string | null; status: string;
  disposalDate: string | null; disposalAmount: number | null; notes: string; accumulatedDepreciation: number; bookValue: number;
  monthlyDepreciation: number; remainingLifeMonths: number; worth: number;
  loans: { id: string; name: string; outstanding: number; asOf: string | null }[]; outstandingDebt: number; equity: number;
}
export interface AssetTotals { count: number; acquisitionCost: number; worth: number; debt: number; equity: number; monthlyDepreciation: number }

/** Sáu nhóm cố định ở `src/lib/assets.ts`; tên chuẩn là tiếng Anh, chỉ phần chữ đổi. */
const KINDS: Record<string, { icon: LucideIcon; vi: string }> = {
  "Real Estate": { icon: Building2, vi: "Bất động sản" },
  Vehicle: { icon: Car, vi: "Xe cộ" },
  Electronics: { icon: Laptop, vi: "Đồ điện tử" },
  Furniture: { icon: Armchair, vi: "Nội thất" },
  Equipment: { icon: Wrench, vi: "Thiết bị" },
  Other: { icon: Package, vi: "Khác" },
};
const iconOf = (category: string) => KINDS[category]?.icon ?? Package;
const SLOTS = [1, 2, 4, 6, 3];
/** Màu theo giá trị lúc xếp hạng cả danh sách; từ tài sản thứ sáu là màu "Khác". */
export function assetLooks(assets: AssetRow[]): Map<string, Look> {
  return new Map([...assets].sort((a, b) => b.worth - a.worth).map((a, i) => [a.id, { slot: SLOTS[i] ?? 5, shade: 100, icon: iconOf(a.category), letter: "" }]));
}

export function AssetHero({ totals: s, words: w }: { totals: AssetTotals; words: Words }) {
  const { t, money } = w;
  const share = s.worth > 0 ? s.equity / s.worth : 0;
  const pc = Math.round(share * 100);
  const title = s.equity < 0 ? t(`Loans exceed the assets by ${money(-s.equity)}`, `Nợ vượt giá trị tài sản ${money(-s.equity)}`)
    : s.debt > 0 ? t(`${money(s.equity)} of it is really yours`, `${money(s.equity)} thực sự là của bạn`)
    : t(`${money(s.worth)}, all of it yours`, `${money(s.worth)}, tất cả là của bạn`);
  return (
    <GlassCard variant="solid" className="fs-hero fs-w5">
      <h2 className="fs-h">{title}</h2>
      <div className="fs-gauge" role="img" aria-label={t(`${pc}% of the value is yours`, `${pc}% giá trị là của bạn`)}>
        <Gauge rate={share} mark={null} />
        <div><b>{String(pc).replace("-", "−")}<small>%</small></b><p className="fs-sub">{t("of the value is yours", "giá trị là của bạn")}</p></div>
      </div>
      <div className="fs-gaugeby"><p>{t(`${en(s.count, "asset")}, value minus the loans linked to them`, `${s.count} tài sản, lấy giá trị trừ dư nợ gắn kèm`)}</p></div>
      <Trio items={[
        [t("Worth today", "Giá trị hôm nay"), money(s.worth)],
        [t("Linked loans", "Dư nợ gắn kèm"), money(s.debt)],
        [t("Depreciation", "Khấu hao"), t(`${money(s.monthlyDepreciation)}/mo`, `${money(s.monthlyDepreciation)}/tháng`)],
      ]} />
    </GlassCard>
  );
}

/** Trăm chấm giá trị: mỗi tài sản một màu cho phần của bạn, chấm nhạt là phần còn nợ. */
export function AssetDots({ assets, looks, words: w }: { assets: AssetRow[]; looks: Map<string, Look>; words: Words }) {
  const { t, money, full } = w;
  const { on: tip, layer } = useTip();
  const own = assets.filter((a) => a.worth > 0).sort((a, b) => b.worth - a.worth);
  const worth = own.reduce((a, x) => a + x.worth, 0);
  if (!worth) return null;
  // Tích luỹ rồi mới làm tròn, để đủ đúng 100 chấm.
  const dots: { a: AssetRow; mine: boolean }[] = [];
  let run = 0;
  for (const a of own) {
    const from = Math.round((run / worth) * 100);
    run += a.worth;
    const n = Math.round((run / worth) * 100) - from;
    const mine = Math.round(n * Math.min(1, Math.max(0, a.equity / a.worth)));
    for (let i = 0; i < n; i++) dots.push({ a, mine: i < mine });
  }
  const top = own[0], pc = Math.round((top.worth / worth) * 100);
  const debt = own.some((a) => a.outstandingDebt > 0);
  return (
    <GlassCard className="fs-w7">
      <h2 className="fs-h">{own.length === 1 ? t(`${top.name} is everything on the list`, `${top.name} là tài sản duy nhất đang ghi`) : t(`${top.name} is ${pc}% of the total value`, `${top.name} chiếm ${pc}% tổng giá trị`)}</h2>
      <p className="fs-sub">{t("Each dot is 1% of the total value.", "Mỗi chấm là 1% tổng giá trị.")}{debt && ` ${t("Pale dots still belong to the lender.", "Chấm nhạt là phần còn nợ.")}`}</p>
      <div className="fs-dots big" role="img" aria-label={own.map((a) => `${a.name} ${Math.round((a.worth / worth) * 100)}%`).join(", ")}>
        {dots.map((d, i) => <i key={i} style={{ background: paint(looks.get(d.a.id)!), opacity: d.mine ? 1 : 0.28 }} {...tip(tipOf(d.a.name, full(d.a.worth), d.a.outstandingDebt > 0 && t(`${money(d.a.equity)} is yours`, `Của bạn ${money(d.a.equity)}`)))} />)}
      </div>
      <p className="fs-keys" style={{ marginTop: "auto", paddingTop: 12 }}>{own.slice(0, 6).map((a) => <span key={a.id}><i style={{ background: paint(looks.get(a.id)!) }} />{a.name} <b>{money(a.worth)}</b></span>)}{own.length > 6 && <span>{t(`and ${own.length - 6} more`, `và ${own.length - 6} tài sản khác`)}</span>}</p>
      {layer}
    </GlassCard>
  );
}

/** Khoản vay chưa gắn tài sản: phần lớn nhất của bảng cân đối mà hay bị bỏ sót. */
export function UnlinkedLoans({ loans, words: w, onAdd }: { loans: { id: string; name: string }[]; words: Words; onAdd: (id: string) => void }) {
  const { t } = w;
  if (!loans.length) return null;
  return (
    <GlassCard className="fs-w12">
      <h2 className="fs-h">{t(`${en(loans.length, "loan")} with no asset attached`, `${loans.length} khoản vay chưa gắn tài sản`)}</h2>
      <p className="fs-sub">{t("Until they are linked, the share that is really yours cannot include them.", "Chưa gắn thì phần thực sự của bạn chưa trừ các khoản này.")}</p>
      <ul className="fs-rows">
        {loans.map((d) => {
          const look: Look = { slot: 5, shade: 100, icon: Link2, letter: "" };
          return (
            <li key={d.id}>
              <div className="fs-row tx fs-wrap" style={lookStyle(look)}>
                <Tile look={look} />
                <span className="a"><b>{d.name}</b><span>{t("Which asset did it pay for?", "Khoản này mua tài sản nào?")}</span></span>
                <button type="button" onClick={() => onAdd(d.id)} className="c-btn c-btn-secondary c-btn-sm min-h-11">{t("Add the asset", "Thêm tài sản")}</button>
              </div>
            </li>
          );
        })}
      </ul>
    </GlassCard>
  );
}

export function AssetCard({ asset: a, look, words: w, className, onEdit, onDelete }: { asset: AssetRow; look: Look; words: Words; className: string; onEdit: () => void; onDelete: () => void }) {
  const { t, money, full } = w;
  const wearing = a.monthlyDepreciation !== 0;
  const worn = a.acquisitionCost > 0 ? Math.min(1, a.accumulatedDepreciation / a.acquisitionCost) : 0;
  const owed = a.loans.length > 0;
  const mine = a.worth > 0 ? a.equity / a.worth : 0;
  const gain = a.currentValue !== null && a.acquisitionCost > 0 ? a.worth - a.acquisitionCost : 0;
  return (
    <GlassCard className={`${className} fs-item`}>
      <div className="fs-top" style={lookStyle(look)}>
        <Tile look={look} />
        <div>
          <h3 title={a.name}>{a.name}</h3>
          <p>{t(a.category, KINDS[a.category]?.vi ?? a.category)}{a.status !== "owned" && `, ${a.status === "sold" ? t("sold", "đã bán") : t("written off", "đã thanh lý")}`}</p>
        </div>
        <span className="act">
          <button type="button" onClick={onEdit} aria-label={t(`Edit ${a.name}`, `Sửa ${a.name}`)}><Pencil size={16} /></button>
          <button type="button" onClick={onDelete} aria-label={t(`Delete ${a.name}`, `Xoá ${a.name}`)}><Trash2 size={16} /></button>
        </span>
      </div>
      <div className="fs-fig">{full(a.worth).replace(/\s*₫$/, "")}<small> ₫</small></div>
      <p className="fs-sub">
        {a.currentValue !== null ? t("Valued by you", "Theo định giá") : t("Book value", "Giá trị sổ sách")}
        {a.valuationDate && a.currentValue !== null && ` ${dmy(a.valuationDate)}`}
        {gain !== 0 && `, ${gain > 0 ? t(`${money(gain)} above the purchase price`, `hơn giá mua ${money(gain)}`) : t(`${money(-gain)} below the purchase price`, `thấp hơn giá mua ${money(-gain)}`)}`}
      </p>
      {owed && (
        <>
          <Barcode part={Math.max(0, mine)} tone={paint(look)} label={t(`${Math.round(mine * 100)}% is yours`, `${Math.round(mine * 100)}% là của bạn`)} />
          <div className="fs-codel">
            <span>{t("Yours", "Của bạn")} <b style={a.equity < 0 ? { color: "var(--bad-t)" } : undefined}>{full(a.equity)}</b></span>
            <span>{t(`${full(a.outstandingDebt)} owed`, `còn nợ ${full(a.outstandingDebt)}`)}</span>
          </div>
        </>
      )}
      {wearing && (
        <>
          <Barcode part={worn} tone={owed ? "var(--label2)" : paint(look)} label={t(`${Math.round(worn * 100)}% depreciated`, `Đã khấu hao ${Math.round(worn * 100)}%`)} />
          <div className="fs-codel">
            <span>{t("Depreciated", "Đã khấu hao")} <b>{full(a.accumulatedDepreciation)}</b></span>
            <span>{t(`${full(a.monthlyDepreciation)} a month, ${en(a.remainingLifeMonths, "month")} left`, `${full(a.monthlyDepreciation)}/tháng, còn ${a.remainingLifeMonths} tháng`)}</span>
          </div>
        </>
      )}
      <div style={{ marginTop: "auto" }} />
      <Trio items={[
        [t("Bought for", "Giá mua"), money(a.acquisitionCost)],
        [t("Bought on", "Ngày mua"), dmy(a.acquisitionDate)],
        a.disposalAmount !== null && a.status !== "owned" ? [t("Sold for", "Bán được"), money(a.disposalAmount)] : null,
      ]} />
      {owed && <p className="fs-sub fs-gap">{a.loans.map((l) => <span key={l.id} style={{ display: "block" }}>{l.name}: {t("owed", "dư nợ")} {full(l.outstanding)}{l.asOf && ` (${t("as of", "tới")} ${dmy(l.asOf)})`}</span>)}</p>}
      {a.notes && <p className="fs-sub">{a.notes}</p>}
    </GlassCard>
  );
}
