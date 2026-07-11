import { Facebook, Instagram, Music2, Share2, Youtube } from "lucide-react";

export function ChannelBadge({
  channel,
  compact = false,
}: {
  channel: string;
  compact?: boolean;
}) {
  const channelKey = getChannelKey(channel);
  const Icon =
    channelKey === "facebook"
      ? Facebook
      : channelKey === "youtube"
        ? Youtube
        : channelKey === "instagram"
          ? Instagram
          : channelKey === "social"
            ? Share2
            : Music2;

  return (
    <span
      aria-label={`${channel} channel`}
      className={`channel-badge ${channelKey} ${compact ? "compact" : ""}`}
    >
      <Icon aria-hidden="true" />
      {compact ? <span className="sr-only">{channel}</span> : <span>{channel}</span>}
    </span>
  );
}

function getChannelKey(channel: string) {
  const normalized = channel.toLowerCase();

  if (normalized.includes("facebook")) return "facebook";
  if (normalized.includes("youtube")) return "youtube";
  if (normalized.includes("instagram")) return "instagram";
  if (normalized.includes("social")) return "social";
  return "tiktok";
}
