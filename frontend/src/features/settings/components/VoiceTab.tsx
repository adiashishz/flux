import { useEffect, useState } from "react"
import { Download, Trash2 } from "lucide-react"
import { fieldClass } from "@/components/common/dialogParts"
import { ConfirmDeleteDialog } from "@/components/common/ConfirmDeleteDialog"
import { cn } from "@/lib/utils"
import { MOD_KEY } from "@/utils/platform"
import type { VoiceInfo, VoiceModel } from "@/types"
import { GroupLabel, Kbd, Row, RowGroup, SettingsSection, smallButtonClass } from "./SettingsParts"

const DESCRIPTION =
  "Dictate into notes. Speech is turned into text on this computer, so nothing you say leaves it. English only."

const DETAILS: Record<VoiceModel["id"], string> = {
  live: "Words appear as you speak, a few more mistakes",
  "small.en": "Text appears when you stop, fewest mistakes, best with names and technical words",
  "base.en": "Text appears when you stop, about twice as fast as Accurate",
}

interface VoiceTabProps {
  voice: VoiceInfo | undefined
  failed: boolean
  onChoose: (model: VoiceModel["id"]) => void
  onDownload: (model: VoiceModel["id"]) => void
  onRemove: (model: VoiceModel["id"]) => void
  removing: boolean
  onExtraTerms: (terms: string) => void
}

/** Desktop app only: the voice models (download, choose, remove) and the words Whisper should expect. */
export function VoiceTab({ voice, failed, onChoose, onDownload, onRemove, removing, onExtraTerms }: VoiceTabProps) {
  const [removeId, setRemoveId] = useState<VoiceModel["id"] | null>(null)

  if (!voice) {
    return (
      <SettingsSection title="Voice" description={DESCRIPTION}>
        <p className="text-[13.5px] text-text-2">{failed ? "Couldn't load the voice settings." : "Loading…"}</p>
      </SettingsSection>
    )
  }

  const pendingRemoval = voice.models.find((m) => m.id === removeId)

  return (
    <SettingsSection title="Voice" description={DESCRIPTION}>
      <p className="flex flex-wrap items-center gap-1.5 text-[13.5px] leading-[1.6] text-text-2">
        In a note, press the mic in the toolbar, <Kbd>{MOD_KEY.trim()}</Kbd>
        <Kbd>⇧</Kbd>
        <Kbd>D</Kbd> (tap, or hold while you talk) or type <code className="font-mono text-[12.5px]">/dictate</code>. With Live, words appear at the
        cursor as you speak; with Accurate or Fast, talk, then stop, and the text goes in. Punctuation is added for you.
      </p>

      <div className="flex flex-col gap-2">
        <GroupLabel>Model</GroupLabel>
        <RowGroup>
          {voice.models.map((model) => (
            <ModelRow
              key={model.id}
              model={model}
              chosen={voice.model === model.id}
              onChoose={() => onChoose(model.id)}
              onDownload={() => onDownload(model.id)}
              onRemove={() => setRemoveId(model.id)}
            />
          ))}
        </RowGroup>
        <p className="text-[12.5px] leading-[1.5] text-text-3">
          Models download once from Hugging Face. The model loads when you start talking and is unloaded after 10
          minutes without dictation.
        </p>
      </div>

      <ExtraTerms saved={voice.extra_terms} terms={voice.terms} onSave={onExtraTerms} />

      <ConfirmDeleteDialog
        open={!!pendingRemoval}
        onOpenChange={(open) => !open && setRemoveId(null)}
        title={`Remove the ${pendingRemoval?.label.toLowerCase() ?? ""} model?`}
        description={`It frees ${pendingRemoval?.size_mb ?? 0} MB. You can download it again any time.`}
        confirmLabel="Remove"
        pending={removing}
        onConfirm={() => {
          if (removeId) onRemove(removeId)
          setRemoveId(null)
        }}
      />
    </SettingsSection>
  )
}

function ModelRow({
  model,
  chosen,
  onChoose,
  onDownload,
  onRemove,
}: {
  model: VoiceModel
  chosen: boolean
  onChoose: () => void
  onDownload: () => void
  onRemove: () => void
}) {
  const description = model.error ? (
    <span className="text-danger-ink">{model.error}</span>
  ) : (
    `${DETAILS[model.id]} · ${model.size_mb} MB`
  )

  let control: React.ReactNode
  if (model.downloading) {
    const percent = Math.round(model.progress * 100)
    control = (
      <span className="flex items-center gap-2.5 text-[12.5px] tabular-nums text-text-2">
        <span
          role="progressbar"
          aria-label={`Downloading the ${model.label.toLowerCase()} model`}
          aria-valuenow={percent}
          aria-valuemin={0}
          aria-valuemax={100}
          className="h-1.5 w-28 overflow-hidden rounded-full bg-hover"
        >
          <span className="block h-full rounded-full bg-brand transition-[width]" style={{ width: `${percent}%` }} />
        </span>
        {percent}%
      </span>
    )
  } else if (!model.ready) {
    control = (
      <button type="button" onClick={onDownload} className={smallButtonClass}>
        <Download size={14} aria-hidden="true" />
        {model.error ? "Try again" : "Download"}
      </button>
    )
  } else {
    control = (
      <span className="flex items-center gap-1.5">
        {chosen ? (
          <span className="px-2 text-[12.5px] font-medium text-text-2">In use</span>
        ) : (
          <button type="button" onClick={onChoose} className={smallButtonClass}>
            Use
          </button>
        )}
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove the ${model.label.toLowerCase()} model`}
          title="Remove"
          className={cn(smallButtonClass, "px-2 text-text-2")}
        >
          <Trash2 size={14} aria-hidden="true" />
        </button>
      </span>
    )
  }

  return (
    <Row
      title={chosen && !model.ready ? `${model.label} (chosen)` : model.label}
      description={description}
      control={control}
    />
  )
}

/** Extra words, saved when the field loses focus; then what Whisper is told to expect. */
function ExtraTerms({ saved, terms, onSave }: { saved: string; terms: string[]; onSave: (terms: string) => void }) {
  const [value, setValue] = useState(saved)
  useEffect(() => setValue(saved), [saved])

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor="voice-extra-terms">
        <GroupLabel>Words to expect</GroupLabel>
      </label>
      <p className="text-[13.5px] leading-[1.45] text-text-2">
        Names and jargon it might get wrong, separated by commas. Your tags, workspace and board names and recent card
        titles are added for you. Accurate and Fast use them; Live doesn't take a word list.
      </p>
      <textarea
        id="voice-extra-terms"
        value={value}
        maxLength={1000}
        rows={2}
        onChange={(e) => setValue(e.target.value)}
        onBlur={() => value !== saved && onSave(value)}
        placeholder="Kubernetes, Grafana, Priya"
        className={cn(fieldClass, "min-h-[64px] resize-y py-2.5 text-[14px] leading-[1.5]")}
      />
      {terms.length > 0 && (
        <p className="text-[12.5px] leading-[1.55] text-text-3">
          <span className="text-text-2">Listening for:</span> {terms.join(", ")}
        </p>
      )}
    </div>
  )
}
