import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export interface CustomRoom {
  slug: string;
  name: string;
  emoji: string;
  description: string | null;
  rotating?: boolean;
}

/** Visible custom chatrooms, refreshed periodically so newly added/hidden rooms — and the
 * weekly-rotating topic room — show up without a full page reload. */
export function useCustomRooms() {
  const [rooms, setRooms] = useState<CustomRoom[]>([]);

  useEffect(() => {
    let alive = true;
    async function load() {
      const { data } = await supabase.rpc("list_visible_rooms");
      if (alive && Array.isArray(data)) setRooms(data as CustomRoom[]);
    }
    void load();
    const t = setInterval(load, 30_000);
    return () => { alive = false; clearInterval(t); };
  }, []);

  return rooms;
}
