import { BookIcon, BookCheckIcon } from "@/src/components/ui/icons";
import { Button } from "@/src/components/ui/Button";
import { t } from "@/src/i18n/ui";

interface ReadStatusButtonProps {
  isRead?: boolean;
  onToggle: () => void;
}

export function ReadStatusIcon({ isRead, size = 18 }: { isRead?: boolean; size?: number }) {
  return (
    <span className="reading-toggle" data-read={!!isRead} aria-hidden="true">
      <BookIcon trigger="none" size={size} variant="outline" />
      <BookCheckIcon trigger="none" size={size} variant="fill" />
    </span>
  );
}

export function getReadStatusAction(isRead?: boolean) {
  return {
    label: isRead ? t("标为未读") : t("标为已读"),
    icon: <ReadStatusIcon isRead={!isRead} />,
  };
}

export function ReadStatusButton({ isRead, onToggle }: ReadStatusButtonProps) {
  const { label, icon } = getReadStatusAction(isRead);
  return (
    <Button variant="secondary" className="read-status-button" data-read={isRead || undefined} onPress={onToggle}>
      {icon}
      {label}
    </Button>
  );
}
