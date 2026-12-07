import type { RoundGallery } from '@draw-off/shared'
import Card from './ui/Card'

interface DrawingGalleryProps {
  gallery: RoundGallery
  assignedDrawingId: string | null
}

export default function DrawingGallery({ gallery, assignedDrawingId }: DrawingGalleryProps) {
  const assignedIndex = gallery.drawings.findIndex((drawing) => drawing.id === assignedDrawingId)
  const assigned = gallery.drawings[assignedIndex]
  return (
    <section aria-label="Drawing gallery" className="space-y-4">
      <h2 className="text-2xl font-bold">Drawing gallery</h2>
      <p role="status" className="text-game-secondary">
        {gallery.drawings.length < 2
          ? 'Not enough players remain to assign guesses.'
          : assignedIndex < 0
            ? 'Restoring your guessing assignment…'
            : `You are assigned Drawing ${assignedIndex + 1}.`}
      </p>
      {assigned && assigned.image === null && (
        <p className="text-sm text-game-muted">Your assigned drawing was not received. Your assignment stays unchanged for this round.</p>
      )}
      <p className="text-sm text-game-muted">All drawings are finalized. Prompts and other players’ guesses remain secret.</p>
      <div className="grid gap-4 sm:grid-cols-2">
        {gallery.drawings.map((drawing, index) => (
          <Card key={drawing.id} className={drawing.id === assignedDrawingId ? 'ring-2 ring-game-secondary' : ''}>
            <h3 className="mb-3 font-bold">
              Drawing {index + 1}{drawing.id === assignedDrawingId ? ' · Your assignment' : ''}
            </h3>
            {drawing.image ? (
              <img src={drawing.image} alt={`Drawing ${index + 1}`} width={800} height={600} className="aspect-[4/3] w-full rounded-lg bg-white object-contain" />
            ) : (
              <div className="grid aspect-[4/3] place-items-center rounded-lg bg-game-bg p-4 text-center text-sm text-game-muted">
                No drawing received
              </div>
            )}
          </Card>
        ))}
      </div>
    </section>
  )
}
