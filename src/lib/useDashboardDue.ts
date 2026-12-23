"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase";
import { todayLocalIso } from "@/lib/localDate";
import { createLoader, initialSnapshot } from "@/lib/dashboardLoad";

export function useDashboardDue() {
  const [snapshot, setSnapshot] = useState(initialSnapshot);
  const current = useRef<ReturnType<typeof createLoader> | null>(null);

  useEffect(() => {
    const loader = createLoader(setSnapshot);
    current.current = loader;
    let alive = true;
    let identity: string | undefined;
    const {data: {subscription}} = createClient().auth.onAuthStateChange((event, session) => {
      if (!alive) return;
      const id = session?.user.id;
      if (!id || event === "SIGNED_OUT") {
        identity = undefined;
        loader.expire();
      } else if (id !== identity) {
        identity = id;
        loader.start(todayLocalIso());
      }
    });
    return () => {
      alive = false;
      subscription.unsubscribe();
      loader.stop();
      current.current = null;
    };
  }, []);

  return {snapshot, retry: () => current.current?.retry(todayLocalIso())};
}
