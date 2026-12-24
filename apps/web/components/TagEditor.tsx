'use client';

import { useState, type KeyboardEvent } from 'react';

export const MAX_ALBUM_TAGS = 10;
export const MAX_TAG_LENGTH = 24;

/**
 * Free-form tag editor used when creating or editing an album. Tags are
 * trimmed and de-duplicated case-insensitively; the same rules are enforced by
 * the album service, which is the source of truth.
 */
export function TagEditor({
  id,
  label = 'Tags (optional)',
  tags,
  onChange,
  disabled = false,
  hint,
}: {
  id: string;
  label?: string;
  tags: string[];
  onChange: (next: string[]) => void;
  disabled?: boolean;
  hint?: string;
}) {
  const [draft, setDraft] = useState('');
  const [message, setMessage] = useState<string | null>(null);

  const full = tags.length >= MAX_ALBUM_TAGS;

  function addTag() {
    if (disabled) return;
    const candidate = draft.trim();
    if (!candidate) return;
    if (candidate.length > MAX_TAG_LENGTH) {
      setMessage(`A tag can have at most ${MAX_TAG_LENGTH} characters.`);
      return;
    }
    if (full) {
      setMessage(`You can add up to ${MAX_ALBUM_TAGS} tags.`);
      return;
    }
    if (tags.some((tag) => tag.toLowerCase() === candidate.toLowerCase())) {
      setMessage(`"${candidate}" is already added.`);
      return;
    }
    onChange([...tags, candidate]);
    setDraft('');
    setMessage(null);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter') {
      event.preventDefault();
      addTag();
    }
    if (event.key === ',' && draft.trim()) {
      event.preventDefault();
      addTag();
    }
  }

  return (
    <div className="field">
      <label className="label" htmlFor={id}>
        {label}
      </label>
      <div className="tag-editor">
        {tags.length > 0 ? (
          <ul className="tag-list tag-list-edit" aria-label="Album tags">
            {tags.map((tag) => (
              <li key={tag} className="tag-chip">
                <span>{tag}</span>
                <button
                  type="button"
                  className="tag-remove"
                  onClick={() => {
                    onChange(tags.filter((item) => item !== tag));
                    setMessage(null);
                  }}
                  disabled={disabled}
                  aria-label={`Remove tag ${tag}`}
                  title={`Remove ${tag}`}
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        <div className="tag-input-row">
          <input
            id={id}
            className="input"
            value={draft}
            onChange={(event) => {
              setDraft(event.target.value);
              if (message) setMessage(null);
            }}
            onKeyDown={onKeyDown}
            placeholder="Type a tag, e.g. Outdoor"
            disabled={disabled || full}
            autoComplete="off"
          />
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={addTag}
            disabled={disabled || full || !draft.trim()}
          >
            Add tag
          </button>
        </div>
        {message ? <div className="small tag-error">{message}</div> : null}
        <div className="small muted">
          {hint ?? 'Add your own custom tags.'} Up to {MAX_ALBUM_TAGS} tags, {MAX_TAG_LENGTH} characters each.
          {tags.length > 0 ? ` ${tags.length}/${MAX_ALBUM_TAGS} used.` : ''}
        </div>
      </div>
    </div>
  );
}
