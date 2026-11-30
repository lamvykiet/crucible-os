/** Hình minh hoạ của 7 thẻ chế độ học (chép từ demo `thiet-ke/apple-glass/demo.html`, bước 7).
 *  Màu lấy từ token `.lang` (`--lp --lw --lg --lgd --lc --lcd --lpaper`) nên tự theo theme. */
export const ART: Record<string, React.ReactNode> = {
  path: (
    <svg aria-hidden="true" width="70" height="60" viewBox="0 0 70 60"><path d="M6 50 C 20 50, 18 22, 34 26 S 52 10, 62 8" fill="none" stroke="var(--lp)" strokeWidth="3" strokeDasharray="5 5" strokeLinecap="round"/><circle cx="6" cy="50" r="6" fill="var(--lp)"/><path d="M62 2c-5 0-8 3.6-8 8 0 6 8 13 8 13s8-7 8-13c0-4.4-3-8-8-8Z" fill="var(--lw)"/><circle cx="62" cy="10" r="3" fill="var(--lpaper)"/></svg>
  ),
  type: (
    <svg aria-hidden="true" width="74" height="52" viewBox="0 0 74 52"><rect x="2" y="14" width="70" height="36" rx="8" fill="var(--lpaper)" stroke="var(--lw)" strokeWidth="2.5"/><g fill="var(--lw)"><rect x="10" y="22" width="10" height="8" rx="2"/><rect x="24" y="22" width="10" height="8" rx="2"/><rect x="38" y="22" width="10" height="8" rx="2"/><rect x="52" y="22" width="12" height="8" rx="2" fill="var(--lp)"/><rect x="16" y="34" width="34" height="8" rx="2" opacity=".5"/></g><rect x="10" y="2" width="38" height="8" rx="3" fill="var(--lw)" opacity=".35"/></svg>
  ),
  vocab: (
    <svg aria-hidden="true" width="66" height="62" viewBox="0 0 66 62"><rect x="18" y="4" width="40" height="52" rx="7" fill="var(--lg)" transform="rotate(10 38 30)"/><rect x="8" y="8" width="40" height="52" rx="7" fill="var(--lpaper)" stroke="var(--lgd)" strokeWidth="2.5"/><rect x="16" y="20" width="24" height="5" rx="2" fill="var(--lgd)"/><rect x="16" y="30" width="16" height="4" rx="2" fill="var(--lg)"/><circle cx="38" cy="48" r="5" fill="var(--lw)"/></svg>
  ),
  gram: (
    <svg aria-hidden="true" width="64" height="62" viewBox="0 0 64 62"><rect x="4" y="6" width="44" height="54" rx="7" fill="var(--lpaper)" stroke="var(--lcd)" strokeWidth="2.5"/><g strokeWidth="3" strokeLinecap="round"><path d="M12 20l3 3 6-6" stroke="var(--lp)" fill="none"/><path d="M26 20h14" stroke="var(--lc)"/><path d="M12 34h4" stroke="var(--lc)"/><path d="M26 34h14" stroke="var(--lc)"/><path d="M12 48h4" stroke="var(--lc)"/><path d="M26 48h10" stroke="var(--lc)"/></g><path d="M50 30l10-10 3 3-10 10-5 2Z" fill="var(--lw)"/></svg>
  ),
  read: (
    <svg aria-hidden="true" width="72" height="60" viewBox="0 0 72 60"><rect x="2" y="8" width="38" height="48" rx="6" fill="var(--lpaper)" stroke="var(--lp)" strokeWidth="2.5"/><rect x="30" y="2" width="38" height="48" rx="6" fill="var(--lpaper)" stroke="var(--lp)" strokeWidth="2.5"/><rect x="36" y="9" width="16" height="9" rx="3" fill="var(--lp)"/><g fill="var(--lp)" opacity=".45"><rect x="36" y="24" width="26" height="4" rx="2"/><rect x="36" y="32" width="20" height="4" rx="2"/><rect x="8" y="30" width="16" height="4" rx="2"/><rect x="8" y="38" width="12" height="4" rx="2"/></g></svg>
  ),
  video: (
    <svg aria-hidden="true" width="74" height="50" viewBox="0 0 74 50"><rect x="2" y="4" width="70" height="44" rx="8" fill="var(--lgd)"/><g fill="var(--lpaper)" opacity=".85"><rect x="8" y="9" width="6" height="5" rx="1"/><rect x="20" y="9" width="6" height="5" rx="1"/><rect x="32" y="9" width="6" height="5" rx="1"/><rect x="44" y="9" width="6" height="5" rx="1"/><rect x="56" y="9" width="6" height="5" rx="1"/></g><circle cx="37" cy="30" r="10" fill="var(--lpaper)"/><path d="M34 25l8 5-8 5Z" fill="var(--lw)"/></svg>
  ),
  dict: (
    <svg aria-hidden="true" width="76" height="54" viewBox="0 0 76 54"><path d="M38 10C30 4 16 4 4 8v40c12-4 26-4 34 2 8-6 22-6 34-2V8C60 4 46 4 38 10Z" fill="var(--lpaper)" stroke="var(--lgd)" strokeWidth="2.5"/><path d="M38 10v40" stroke="var(--lgd)" strokeWidth="2.5"/><rect x="46" y="4" width="7" height="30" fill="var(--lw)"/><g fill="var(--lg)" opacity=".6"><rect x="10" y="18" width="20" height="3" rx="1.5"/><rect x="10" y="26" width="16" height="3" rx="1.5"/></g></svg>
  ),
};
