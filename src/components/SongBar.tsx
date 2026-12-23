// The strip at the bottom showing the song's notes and where you are in it.

import { midiToName, type Song } from '@/lib/song'
import { cn } from '@/lib/utils'

/** How many notes are shown on each side of the current one. */
const WINDOW = 7

type SongBarProps = {
  song: Song
  /** Position of the next note to play. */
  index: number
  /** Notes that have no string yet. */
  missing: number[]
  /** Whether only the next string is shown. */
  focus: boolean
}

export function SongBar({ song, index, missing, focus }: SongBarProps) {
  const first = Math.max(0, Math.min(index - WINDOW, song.sequence.length - (WINDOW * 2 + 1)))
  const visible = song.sequence.slice(first, first + WINDOW * 2 + 1)

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-6 flex flex-col items-center gap-2 px-4">
      <ol className="flex items-center gap-1 font-mono text-[11px] tracking-wider">
        {first > 0 && <li className="px-1 text-paper/40">…</li>}
        {visible.map((midi, offset) => {
          const position = first + offset
          const isNext = position === index
          return (
            <li
              key={position}
              className={cn(
                'border px-1.5 py-0.5',
                isNext
                  ? 'border-cyan bg-cyan text-ink'
                  : missing.includes(midi)
                    ? 'border-red/70 text-red'
                    : position < index
                      ? 'border-paper/15 text-paper/35'
                      : 'border-paper/40 bg-ink/50 text-paper',
              )}
            >
              {midiToName(midi)}
            </li>
          )
        })}
        {first + visible.length < song.sequence.length && <li className="px-1 text-paper/40">…</li>}
      </ol>
      <p className="font-mono text-[10px] tracking-widest text-paper/60 uppercase">
        {index + 1} / {song.sequence.length} · H {focus ? 'shows all strings' : 'shows only the next string'}
      </p>
    </div>
  )
}
