/**
 * Workspace icon editor shared by desktop navigation and mobile navigation.
 *
 * The picker keeps a draft while the user browses and previews that draft on
 * the tab. Only Save persists it; Undo restores the starting icon and Cancel
 * removes the preview without changing saved data.
 */
import { Check, ImageOff, Settings2 } from "lucide-react";
import { useEffect, useState, type CSSProperties } from "react";

import {
  type WorkspaceIconCollectionId,
} from "../../constants/workspaceIconChoices";
import type { ThemeId } from "../../constants/themes";
import { resolveWorkspaceIconPath } from "../../constants/workspaceIconPaths";
import { cn } from "../../lib/utils";
import {
  getDefaultWorkspaceIconCatalog,
  loadWorkspaceIconCatalog,
  type WorkspaceIconCatalog,
} from "../../lib/workspaceIconCatalog";
import { WORKSPACE_ICON_ADMIN_USER_ID } from "../../constants/workspaceIconAdmin";
import { useCloudSync } from "../../context/CloudSyncContext";
import { WorkspaceIconAdminManager } from "./WorkspaceIconAdminManager";
import { getWorkspaceOutlineIcon } from "./workspaceOutlineIcons";
import { NO_WORKSPACE_ICON } from "./WorkspaceTabIcon";

const iconCollectionForTheme = (theme: ThemeId): WorkspaceIconCollectionId =>
  theme === "pixel-desk" || theme === "retro" ? "retro-pixel" : "pink-iphone";

const collections: Array<{
  id: WorkspaceIconCollectionId;
  label: string;
}> = [
  { id: "pink-iphone", label: "Illustration" },
  { id: "retro-pixel", label: "Pixel" },
  { id: "folder-art", label: "Folder" },
  { id: "emoji-expressions", label: "Faces & hands" },
  { id: "emoji-people", label: "People & animals" },
  { id: "emoji-nature", label: "Nature & food" },
  { id: "emoji-food-travel", label: "Food & travel" },
  { id: "emoji-objects", label: "Objects & symbols" },
  { id: "outline-icons", label: "Outline" },
  { id: "glassday-icons", label: "Glassday" },
];

type WorkspaceIconPickerProps = {
  value: string;
  theme: ThemeId;
  onSave: (icon: string, applyToAllThemes: boolean) => void;
  /** Show a temporary icon on the tab while the picker is still a draft. */
  onPreview?: (icon: string, applyToAllThemes: boolean) => void;
  onCancel: () => void;
  className?: string;
  /** Optional viewport position for rendering the desktop picker in a portal. */
  style?: CSSProperties;
  saveLabel?: string;
  /** Names the tab that will receive the icon, especially on the mobile picker. */
  contextLabel?: string;
  showThemeScope?: boolean;
  /** Existing tab draft restored when the user switches between tabs. */
  draftValue?: string;
  initialApplyToAllThemes?: boolean;
  /** Lets Apply commit drafts staged on other tabs as well. */
  canApply?: boolean;
};

export const WorkspaceIconPicker = ({
  value,
  theme,
  onSave,
  onPreview,
  onCancel,
  className,
  style,
  saveLabel = "Save",
  contextLabel,
  showThemeScope = false,
  draftValue,
  initialApplyToAllThemes = false,
  canApply = false,
}: WorkspaceIconPickerProps) => {
  const { user } = useCloudSync();
  const [draftIcon, setDraftIcon] = useState(value);
  const [applyToAllThemes, setApplyToAllThemes] = useState(false);
  const [collection, setCollection] = useState<WorkspaceIconCollectionId>(
    () => iconCollectionForTheme(theme)
  );
  const [catalog, setCatalog] = useState<WorkspaceIconCatalog>(getDefaultWorkspaceIconCatalog);
  const [adminManagerOpen, setAdminManagerOpen] = useState(false);
  const isIconAdmin = user?.id === WORKSPACE_ICON_ADMIN_USER_ID;

  useEffect(() => {
    let active = true;
    void loadWorkspaceIconCatalog()
      .then((nextCatalog) => {
        if (active) setCatalog(nextCatalog);
      })
      .catch((error) => console.error("Could not load shared workspace icons.", error));
    return () => { active = false; };
  }, []);

  /* 입력(props)이 바뀌면 렌더 중에 초안을 맞춘다. 값이 객체일 수 있어 JSON 으로 비교한다. */
  const draftSourceKey = JSON.stringify([contextLabel, draftValue ?? value, initialApplyToAllThemes]);
  const [syncedDraftKey, setSyncedDraftKey] = useState(draftSourceKey);
  if (syncedDraftKey !== draftSourceKey) {
    setSyncedDraftKey(draftSourceKey);
    setDraftIcon(draftValue ?? value);
    setApplyToAllThemes(initialApplyToAllThemes);
  }

  // Switching the tab being edited closes the manager and opens that tab's
  // own picker, while preserving its staged icon draft in MobileNavigation.
  const [managerContext, setManagerContext] = useState(contextLabel);
  if (managerContext !== contextLabel) {
    setManagerContext(contextLabel);
    setAdminManagerOpen(false);
  }

  const [collectionTheme, setCollectionTheme] = useState(theme);
  if (collectionTheme !== theme) {
    setCollectionTheme(theme);
    setCollection(iconCollectionForTheme(theme));
  }

  const choices = catalog[collection];

  if (adminManagerOpen && isIconAdmin) {
    return (
      <WorkspaceIconAdminManager
        catalog={catalog}
        className={className}
        style={style}
        onCancel={() => setAdminManagerOpen(false)}
        onSaved={(nextCatalog) => {
          setCatalog(nextCatalog);
          setAdminManagerOpen(false);
        }}
      />
    );
  }

  const chooseIcon = (icon: string) => {
    setDraftIcon(icon);
    onPreview?.(icon, applyToAllThemes);
  };

  const chooseScope = (nextApplyToAllThemes: boolean) => {
    setApplyToAllThemes(nextApplyToAllThemes);
    onPreview?.(draftIcon, nextApplyToAllThemes);
  };

  return (
    <section
      className={cn("mobile-tab-icon-picker workspace-icon-picker", className)}
      style={style}
      role="dialog"
      aria-label={contextLabel ?? "Choose workspace icon"}
    >
      <div className="workspace-icon-picker-context" aria-live="polite">
        <div>
          <strong>{contextLabel ?? "Choose icon"}</strong>
          <span>Tap an icon to preview it on the tab.</span>
        </div>
        {isIconAdmin && (
          <button
            className="workspace-icon-admin-open"
            type="button"
            onClick={() => setAdminManagerOpen(true)}
            aria-label="Open icon manager"
          >
            <Settings2 size={16} /> Manage
          </button>
        )}
      </div>
      <div className="mobile-tab-icon-collections" role="group" aria-label="Icon categories">
        {collections.map((option) => (
          <button
            key={option.id}
            type="button"
            className="mobile-tab-icon-collection"
            aria-pressed={collection === option.id}
            onClick={() => setCollection(option.id)}
          >
            {option.label}
          </button>
        ))}
      </div>

      <div
        className="mobile-tab-icon-grid"
        role="group"
        aria-label={`${collections.find((item) => item.id === collection)?.label} icons`}
      >
        <button
          type="button"
          className="mobile-tab-icon-choice mobile-tab-icon-choice-none"
          aria-label="Choose no icon"
          aria-pressed={draftIcon === NO_WORKSPACE_ICON}
          onClick={() => chooseIcon(NO_WORKSPACE_ICON)}
        >
          <ImageOff aria-hidden="true" />
          <span>None</span>
          {draftIcon === NO_WORKSPACE_ICON && (
            <span className="mobile-tab-icon-choice-check" aria-hidden="true">
              <Check size={11} strokeWidth={3} />
            </span>
          )}
        </button>
        {choices.map((choice) => {
          const OutlineIcon = getWorkspaceOutlineIcon(choice.src);
          const selectedIcon = resolveWorkspaceIconPath(draftIcon) ?? draftIcon;

          return (
            <button
              key={choice.id}
              type="button"
              className="mobile-tab-icon-choice"
              aria-label={`Select ${choice.label}`}
              aria-pressed={selectedIcon === choice.src}
              title={choice.label}
              onClick={() => chooseIcon(choice.src)}
            >
              {OutlineIcon ? (
                <OutlineIcon className="workspace-icon-choice-outline" aria-hidden="true" />
              ) : (
                <img
                  src={choice.src}
                  alt=""
                  aria-hidden="true"
                  draggable={false}
                  loading="lazy"
                  decoding="async"
                />
              )}
              {selectedIcon === choice.src && (
                <span className="mobile-tab-icon-choice-check" aria-hidden="true">
                  <Check size={11} strokeWidth={3} />
                </span>
              )}
            </button>
          );
        })}
      </div>

      {showThemeScope && (
        <div
          className="workspace-icon-scope-control"
          role="group"
          aria-label="Where to apply the icon"
        >
          <span className="workspace-icon-scope-heading">Apply to</span>
          <button
            type="button"
            aria-pressed={!applyToAllThemes}
            onClick={() => chooseScope(false)}
          >
            {!applyToAllThemes && <Check size={14} strokeWidth={3} aria-hidden="true" />}
            <span>This theme only · {themeLabel(theme)}</span>
          </button>
          <button
            type="button"
            aria-pressed={applyToAllThemes}
            onClick={() => chooseScope(true)}
          >
            {applyToAllThemes && <Check size={14} strokeWidth={3} aria-hidden="true" />}
            <span>All themes</span>
          </button>
        </div>
      )}
      <div className="workspace-icon-picker-actions">
        <button
          type="button"
          onClick={() => chooseIcon(value)}
          disabled={draftIcon === value && !applyToAllThemes}
        >
          Revert
        </button>
        <span className="workspace-icon-picker-spacer" />
        <button type="button" onClick={onCancel}>
          Cancel
        </button>
        <button
          type="button"
          className="workspace-icon-picker-save"
          disabled={draftIcon === value && !applyToAllThemes && !canApply}
          onClick={() => onSave(draftIcon, applyToAllThemes)}
        >
          {saveLabel}
        </button>
      </div>
    </section>
  );
};

const themeLabel = (theme: ThemeId) => ({
  pastel: "Pastel",
  "glass-light": "Glass Light",
  "milky-frosted": "Milky Frosted",
  "glass-dark": "Glass Dark",
  aurora: "Aurora",
  "mac-core": "Mac Core",
  "pixel-desk": "Pixel",
  retro: "Retro",
}[theme]);
