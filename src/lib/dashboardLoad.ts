import { parseDue, type Result, type Source, type Sources } from "@/lib/dashboardDue";

export type Snapshot = Sources & { expired: boolean };
type Read = (url: string, options: RequestInit) => Promise<Pick<Response,"ok"|"status"|"json">>;
const loading = (): Result => ({state:"loading", rows:[]});
export const initialSnapshot = (): Snapshot => ({cards:loading(), debts:loading(), expired:false});

export function createLoader(emit: (s: Snapshot) => void, read: Read = fetch) {
  let snapshot = initialSnapshot();
  let day = "";
  // A controller identifies exactly one attempt, even if the transport ignores abort.
  const active = new Map<Source, AbortController>();
  function stop() {
    for (const c of active.values()) c.abort();
    active.clear();
  }
  function expire() {
    stop();
    snapshot = {...initialSnapshot(), expired:true};
    emit(snapshot);
  }
  function update(source: Source, result: Result) {
    snapshot = {...snapshot, [source]:result};
    emit(snapshot);
  }
  async function load(source: Source) {
    const controller = new AbortController();
    const {signal} = controller;
    const date = day;
    active.set(source, controller);
    const timer = setTimeout(() => {
      controller.abort();
      active.delete(source);
      update(source, {state:"error",rows:[]});
    }, 10000);
    signal.addEventListener("abort", () => clearTimeout(timer), {once:true});
    try {
      const url = source === "cards" ? "/api/finance/accounts" : "/api/finance/due-schedule?day=" + date;
      const res = await read(url, {method:"GET", cache:"no-store", signal});
      if (signal.aborted) return;
      if (res.status === 401) return expire();
      if (res.status === 403) return update(source, {state:"forbidden",rows:[]});
      if (!res.ok) throw Error("Source unavailable");
      const payload = await res.json();
      if (!signal.aborted) update(source, parseDue(source,date,payload));
    } catch {
      if (!signal.aborted) update(source, {state:"error",rows:[]});
    } finally {
      clearTimeout(timer);
      if (active.get(source) === controller) active.delete(source);
    }
  }
  function start(date: string) {
    stop();
    day = date;
    snapshot = initialSnapshot();
    emit(snapshot);
    void load("debts");
    void load("cards");
  }
  function retry(date: string) {
    if (snapshot.expired) return;
    if (day !== date) return start(date);
    for (const source of ["debts","cards"] as const) {
      if (snapshot[source].state === "error") {
        update(source,loading());
        void load(source);
      }
    }
  }
  return {start, retry, stop, expire};
}
