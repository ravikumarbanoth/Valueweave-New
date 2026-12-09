"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { getStaticSettings } from "@/lib/settings";
import ANNOUNCEMENTS from "@/content/site/announcements.json";
import { X, Megaphone } from "lucide-react";

const PRIORITY_COLORS = {
  high:   "bg-rose-600 text-white",
  normal: "bg-amber-500 text-white",
  low:    "bg-stone-700 text-white",
};

export default function AnnouncementBanner() {
  const [announcements, setAnnouncements] = useState([]);
  const [dismissed, setDismissed] = useState(new Set());

  // Static: settings (maintenance / announcement switches) and
  // content/site/announcements.json, both read at build. The same rules as the
  // database version: settings banners first, then up to three announcements
  // by priority, skipping ones dismissed this session.
  useEffect(() => {
    const map = getStaticSettings();
    const settingsAnnouncements = [];
    if (map["maintenance.enabled"] === true) {
      settingsAnnouncements.push({
        id: "platform-maintenance",
        title: "Maintenance Mode",
        message: map["maintenance.text"] || "Some features may be temporarily unavailable.",
        priority: "high",
      });
    }
    if (map["announcement.enabled"] === true && map["announcement.text"]) {
      settingsAnnouncements.push({
        id: "platform-announcement",
        title: "Important Announcement",
        message: map["announcement.text"],
        priority: "normal",
      });
    }
    const order = { high: 3, normal: 2, low: 1 };
    const listed = [...(ANNOUNCEMENTS.announcements || [])]
      .sort((a, b) => (order[b.priority] || 0) - (order[a.priority] || 0))
      .slice(0, 3);
    const already = new Set(
      listed.map((a) => a.id).filter((id) => {
        try { return sessionStorage.getItem(`vw_banner_${id}`) === "1"; } catch { return false; }
      })
    );
    setDismissed(already);
    if (settingsAnnouncements.length || listed.length) setAnnouncements([...settingsAnnouncements, ...listed]);
  }, []);

  function dismiss(id) {
    try { sessionStorage.setItem(`vw_banner_${id}`, "1"); } catch {}
    setDismissed((prev) => new Set([...prev, id]));
  }

  const visible = announcements.filter((a) => !dismissed.has(a.id));
  if (!visible.length) return null;

  // Show only the top undismissed announcement
  const banner = visible[0];
  const colors = PRIORITY_COLORS[banner.priority] || PRIORITY_COLORS.normal;

  return (
    <div className={`${colors} px-4 py-2.5 flex items-center gap-3 text-sm`} role="alert">
      <Megaphone size={14} className="shrink-0 opacity-80" />
      <div className="flex-1 min-w-0">
        <span className="font-semibold">{banner.title}</span>
        {banner.message && (
          <span className="opacity-80 ml-1.5 hidden sm:inline">— {banner.message}</span>
        )}
        {banner.link && (
          <Link
            href={banner.link}
            className="ml-2 underline underline-offset-2 font-semibold hover:opacity-80 shrink-0"
          >
            {banner.link_label || "Learn more"}
          </Link>
        )}
      </div>
      <button
        onClick={() => dismiss(banner.id)}
        aria-label="Dismiss announcement"
        className="shrink-0 opacity-70 hover:opacity-100 transition-opacity p-0.5"
      >
        <X size={14} />
      </button>
    </div>
  );
}
