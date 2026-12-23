// The panel where you type the notes of a song.

import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { midiToName, type Song } from '@/lib/song'

type SongPanelProps = {
  text: string
  song: Song
  /** Notes of the song that have no string yet. */
  missing: number[]
  onTextChange: (text: string) => void
  onAddStrings: () => void
  onRestart: () => void
  onClose: () => void
}

export function SongPanel({ text, song, missing, onTextChange, onAddStrings, onRestart, onClose }: SongPanelProps) {
  const hasSong = song.sequence.length > 0
  return (
    <aside className="absolute top-4 right-4 flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-3 border border-paper/40 bg-ink/85 p-4 text-paper backdrop-blur-sm">
      <header className="flex items-center justify-between">
        <h2 className="text-[11px] tracking-widest uppercase">Song notes</h2>
        <Button variant="ghost" size="sm" onClick={onClose} aria-label="Close the notes panel">
          Close
        </Button>
      </header>

      <p className="text-xs leading-relaxed text-paper/70">
        Type the notes in the order you want to play them. English (C D E) or Italian (Do Re Mi)
        names, # or b, octave number optional.
      </p>

      <Textarea
        value={text}
        onChange={(event) => onTextChange(event.target.value)}
        placeholder="E4 G4 A4 G4 E4 D4"
        spellCheck={false}
        aria-label="Notes of the song, in order"
      />

      {hasSong && (
        <ul className="space-y-1 text-xs text-paper/80">
          <li>
            {song.sequence.length} notes, {song.distinct.length} different: {song.distinct.map(midiToName).join(' ')}
          </li>
          {missing.length > 0 ? (
            <li className="text-red">No string yet for: {missing.map(midiToName).join(' ')}</li>
          ) : (
            <li className="text-cyan">Every note has a string.</li>
          )}
          {song.shifted > 0 && (
            <li>{song.shifted} moved by an octave to fit the harp&apos;s range (A2 to C6).</li>
          )}
        </ul>
      )}
      {song.unknown.length > 0 && (
        <p className="text-xs text-red">Could not read: {song.unknown.slice(0, 8).join(' ')}</p>
      )}

      <div className="flex flex-wrap gap-2">
        <Button variant="default" onClick={onAddStrings} disabled={!hasSong}>
          Set up the strings
        </Button>
        <Button onClick={onRestart} disabled={!hasSong}>
          Restart
        </Button>
      </div>

      <p className="text-[11px] leading-relaxed text-paper/50">
        &quot;Set up the strings&quot; replaces what is on screen with one string per note and closes
        this panel. You can also stretch them by hand: with a song loaded, a new string always lands on one of its notes.
      </p>
    </aside>
  )
}
