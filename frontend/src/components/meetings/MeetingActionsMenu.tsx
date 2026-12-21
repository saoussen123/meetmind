import ActionsMenu from "@/components/ui/ActionsMenu";

type MeetingActionsMenuProps = {
    title: string; // for the button's accessible name
    openHref: string;
    openLabel: string; // "Open" or "Review"
    onEdit: () => void;
    onDelete: () => void;
};

// "⋯" menu of a meeting row: Open (or Review) / Edit / Delete
export default function MeetingActionsMenu({ title, openHref, openLabel, onEdit, onDelete }: MeetingActionsMenuProps) {
    return (
        <ActionsMenu
            title={title}
            items={[
                { label: openLabel, href: openHref },
                { label: "Edit", onSelect: onEdit },
                { label: "Delete", onSelect: onDelete, danger: true },
            ]}
        />
    );
}
