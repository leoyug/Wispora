import { RiBookLine, RiBookOpenLine } from "@remixicon/react";
import { Button } from "@/src/components/ui/Button";
import { t } from "@/src/i18n/ui";

interface ReadStatusButtonProps {
  isRead?: boolean;
  onToggle: () => void;
}

export function getReadStatusAction(isRead?: boolean) {
  const Icon = isRead ? RiBookLine : RiBookOpenLine;
  return {
    label: isRead ? t("标为未读") : t("标为已读"),
    icon: <Icon size={16} aria-hidden="true" />,
  };
}

export function ReadStatusButton({ isRead, onToggle }: ReadStatusButtonProps) {
  const { label } = getReadStatusAction(isRead);
  return (
    <Button variant="secondary" className="read-status-button" data-read={isRead || undefined} onPress={onToggle}>
      <span className="read-status-icon" aria-hidden="true">
        <RiBookOpenLine className="read-status-icon-open" size={16} />
        <RiBookLine className="read-status-icon-closed" size={16} />
      </span>
      {label}
    </Button>
  );
}
