import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Eye,
  EyeOff,
  ExternalLink,
  Mail,
  Pencil,
  Plus,
  Send,
  Trash2,
  X
} from "lucide-react";

/**
 * The admin's row and form icons, all from Lucide, drawn with a stroke width
 * of 1 (Alphire UX 3.8, 3.10, 10.1). An icon-only button names itself with an
 * `aria-label`, so the picture is hidden from screen readers.
 */
const ICON_PROPS = { "aria-hidden": true, focusable: false, size: 16, strokeWidth: 1 } as const;

export function EditIcon(): React.JSX.Element {
  return <Pencil {...ICON_PROPS} />;
}

export function DeleteIcon(): React.JSX.Element {
  return <Trash2 {...ICON_PROPS} />;
}

export function ViewIcon(): React.JSX.Element {
  return <Eye {...ICON_PROPS} />;
}

export function PublishIcon(): React.JSX.Element {
  return <Send {...ICON_PROPS} />;
}

export function AddIcon(): React.JSX.Element {
  return <Plus {...ICON_PROPS} />;
}

export function CloneIcon(): React.JSX.Element {
  return <Copy {...ICON_PROPS} />;
}

export function CopiedIcon(): React.JSX.Element {
  return <Check {...ICON_PROPS} />;
}

export function CloseIcon(): React.JSX.Element {
  return <X {...ICON_PROPS} />;
}

export function MoveUpIcon(): React.JSX.Element {
  return <ArrowUp {...ICON_PROPS} />;
}

export function MoveDownIcon(): React.JSX.Element {
  return <ArrowDown {...ICON_PROPS} />;
}

export function ResendIcon(): React.JSX.Element {
  return <Mail {...ICON_PROPS} />;
}

export function HideIcon(): React.JSX.Element {
  return <EyeOff {...ICON_PROPS} />;
}

export function OpenIcon(): React.JSX.Element {
  return <ExternalLink {...ICON_PROPS} />;
}
