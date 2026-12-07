import { useCallback, useEffect, useId, useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import { GAME_CONFIG } from '@draw-off/shared'
import type { PrivateRoundState } from '@draw-off/shared'
import Button from './ui/Button'
import { readDrawingDraft, saveDrawingDraft } from '../lib/drawingDraft'
import { useDrawingSync } from '../lib/useDrawingSync'

type Tool = 'pencil' | 'eraser'
interface Point { x: number; y: number }
interface Stroke {
  pointerId: number
  point: Point
  colour: string
  width: number
}

interface DrawingCanvasProps {
  disabled: boolean
  draftKey: string
  privateRound: PrivateRoundState
  drawingClosed: boolean
}

const WIDTH = GAME_CONFIG.DRAWING_WIDTH
const HEIGHT = GAME_CONFIG.DRAWING_HEIGHT
const BACKGROUND = '#ffffff'

function decodeDraft(imageUrl: string): Promise<HTMLImageElement> {
  const image = new Image()
  image.src = imageUrl
  return image.decode().then(() => {
    if (image.naturalWidth !== WIDTH || image.naturalHeight !== HEIGHT) {
      throw new Error('Unexpected draft dimensions')
    }
    return image
  })
}

export default function DrawingCanvas({ disabled, draftKey, privateRound, drawingClosed }: DrawingCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const strokeRef = useRef<Stroke | null>(null)
  const [tool, setTool] = useState<Tool>('pencil')
  const [colour, setColour] = useState('#111827')
  const [restoredKey, setRestoredKey] = useState<string | null>(null)
  const [draftWarning, setDraftWarning] = useState<string | null>(null)
  const restoredKeyRef = useRef<string | null>(null)
  const descriptionId = useId()
  const isRestoring = draftKey !== null && restoredKey !== draftKey
  const sync = useDrawingSync(privateRound, !disabled && !isRestoring && !drawingClosed)
  const initialServerImageRef = useRef(privateRound.drawing.image)
  const submitted = sync.drawing.submitted
  const lockedImage = submitted ? sync.drawing.image : null
  const checkpoint = sync.checkpoint
  const editingDisabled = disabled || drawingClosed || isRestoring || submitted || sync.isSubmitting || sync.submissionUncertain

  const saveDraft = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas || draftKey === null || restoredKeyRef.current !== draftKey) return
    try {
      const image = canvas.toDataURL('image/png')
      setDraftWarning(saveDrawingDraft(draftKey, image))
      checkpoint(image)
    } catch {
      setDraftWarning('Your latest drawing could not be saved. Refreshing may lose recent changes.')
    }
  }, [draftKey, checkpoint])

  useEffect(() => {
    const canvas = canvasRef.current
    const context = canvas?.getContext('2d')
    let cancelled = false
    restoredKeyRef.current = null
    if (context) {
      context.fillStyle = BACKGROUND
      context.fillRect(0, 0, WIDTH, HEIGHT)
    }
    if (draftKey === null || !context) return
    const saved = readDrawingDraft(draftKey)
    const source = submitted ? lockedImage : saved.image ?? initialServerImageRef.current
    const imageReady = source ? decodeDraft(source) : Promise.resolve(null)
    imageReady.then((image) => {
      if (cancelled) return
      if (image) context.drawImage(image, 0, 0)
      restoredKeyRef.current = draftKey
      setRestoredKey(draftKey)
      setDraftWarning(saved.warning)
      if (!submitted && source && source !== initialServerImageRef.current) checkpoint(source)
    }).catch(() => {
      if (cancelled) return
      restoredKeyRef.current = draftKey
      setRestoredKey(draftKey)
      setDraftWarning('The saved drawing could not be restored. You can draw again, but the previous draft may be lost.')
    })
    return () => {
      cancelled = true
      restoredKeyRef.current = null
    }
  }, [draftKey, submitted, lockedImage, checkpoint])

  useEffect(() => {
    if (!disabled && !drawingClosed) return
    const canvas = canvasRef.current
    const stroke = strokeRef.current
    strokeRef.current = null
    if (stroke) saveDraft()
    if (stroke && canvas?.hasPointerCapture(stroke.pointerId)) {
      canvas.releasePointerCapture(stroke.pointerId)
    }
  }, [disabled, drawingClosed, saveDraft])

  function getPoint(event: PointerEvent<HTMLCanvasElement>): Point {
    const bounds = event.currentTarget.getBoundingClientRect()
    // The bitmap stays fixed while its display size changes responsively.
    return {
      x: (event.clientX - bounds.left) * WIDTH / bounds.width,
      y: (event.clientY - bounds.top) * HEIGHT / bounds.height,
    }
  }

  function beginStroke(event: PointerEvent<HTMLCanvasElement>) {
    if (editingDisabled || !event.isPrimary || event.button !== 0 || strokeRef.current) return
    const context = event.currentTarget.getContext('2d')
    if (!context) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    const point = getPoint(event)
    const stroke: Stroke = {
      pointerId: event.pointerId,
      point,
      colour: tool === 'eraser' ? BACKGROUND : colour,
      width: tool === 'eraser' ? 24 : 4,
    }
    strokeRef.current = stroke
    context.fillStyle = stroke.colour
    context.beginPath()
    context.arc(point.x, point.y, stroke.width / 2, 0, Math.PI * 2)
    context.fill()
  }

  function continueStroke(event: PointerEvent<HTMLCanvasElement>) {
    const stroke = strokeRef.current
    if (editingDisabled || !stroke || event.pointerId !== stroke.pointerId) return
    const context = event.currentTarget.getContext('2d')
    if (!context) return
    const point = getPoint(event)
    context.strokeStyle = stroke.colour
    context.lineWidth = stroke.width
    context.lineCap = 'round'
    context.lineJoin = 'round'
    context.beginPath()
    context.moveTo(stroke.point.x, stroke.point.y)
    context.lineTo(point.x, point.y)
    context.stroke()
    stroke.point = point
  }

  function endStroke(event: PointerEvent<HTMLCanvasElement>) {
    if (strokeRef.current?.pointerId !== event.pointerId) return
    if (event.type === 'pointerup') continueStroke(event)
    strokeRef.current = null
    saveDraft()
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }

  function clearCanvas() {
    if (editingDisabled) return
    strokeRef.current = null
    const context = canvasRef.current?.getContext('2d')
    if (context) {
      context.fillStyle = BACKGROUND
      context.fillRect(0, 0, WIDTH, HEIGHT)
    }
    // Save a blank snapshot so a refresh cannot recover an older server checkpoint.
    saveDraft()
  }

  function submitDrawing() {
    if (editingDisabled || sync.isUploading) return
    const canvas = canvasRef.current
    if (!canvas) return
    try {
      const image = canvas.toDataURL('image/png')
      setDraftWarning(saveDrawingDraft(draftKey, image))
      sync.submit(image)
    } catch {
      setDraftWarning('Your drawing could not be prepared for submission. Your canvas is still available.')
    }
  }

  return (
    <section aria-label="Drawing preview" className="space-y-3">
      <h2 className="text-xl font-bold">Your drawing</h2>
      <fieldset disabled={editingDisabled} className="flex flex-wrap items-center gap-3">
        <legend className="sr-only">Drawing tools</legend>
        <Button
          variant={tool === 'pencil' ? 'primary' : 'secondary'}
          className="px-4 py-2 text-sm"
          aria-pressed={tool === 'pencil'}
          onClick={() => setTool('pencil')}
        >Pencil</Button>
        <Button
          variant={tool === 'eraser' ? 'primary' : 'secondary'}
          className="px-4 py-2 text-sm"
          aria-pressed={tool === 'eraser'}
          onClick={() => setTool('eraser')}
        >Eraser</Button>
        <label className="flex items-center gap-2 text-sm font-semibold">
          Colour
          <input
            type="color"
            value={colour}
            onChange={(event) => {
              setColour(event.target.value)
              setTool('pencil')
            }}
            className="h-10 w-12 rounded border border-game-muted/40 bg-game-surface p-1 disabled:opacity-50"
          />
        </label>
        <Button variant="danger" className="px-4 py-2 text-sm" onClick={clearCanvas}>
          Clear
        </Button>
      </fieldset>
      <div className="overflow-hidden rounded-xl border-2 border-game-muted/40 bg-white">
        <canvas
          ref={canvasRef}
          width={WIDTH}
          height={HEIGHT}
          aria-label="Drawing canvas. Draw using a mouse, touch, or pen."
          aria-describedby={descriptionId}
          aria-disabled={editingDisabled}
          className={`block h-auto w-full ${editingDisabled ? 'touch-auto cursor-not-allowed' : 'touch-none cursor-crosshair'}`}
          onPointerDown={beginStroke}
          onPointerMove={continueStroke}
          onPointerUp={endStroke}
          onPointerCancel={endStroke}
          onLostPointerCapture={endStroke}
        >Your browser does not support the drawing canvas.</canvas>
      </div>
      {isRestoring && <p role="status" className="text-sm text-game-muted">Restoring your drawing draft…</p>}
      {draftWarning && <p role="alert" className="text-sm text-game-coral">{draftWarning}</p>}
      {sync.warning && <p role="alert" className="text-sm text-game-coral">{sync.warning}</p>}
      <p role="status" className="text-sm text-game-secondary">
        {sync.drawing.finalization === 'missing' ? 'No drawing was received by the server before the deadline.'
          : sync.drawing.finalization === 'automatic' ? 'Time expired — latest server checkpoint finalized and locked.'
          : submitted ? 'Submitted — drawing locked.'
          : drawingClosed ? 'Time is up. Waiting for the server to confirm your final artwork…'
          : sync.submissionUncertain ? 'Submission status unknown. Refresh or reconnect to verify.'
          : sync.isSubmitting ? 'Submitting your drawing…'
            : sync.status === 'saved' ? 'Latest checkpoint saved on server.'
              : sync.status === 'saving' ? 'Saving checkpoint to server…'
                : sync.status === 'queued' ? 'Changes waiting to save to server.'
                  : sync.status === 'failed' ? 'Server save not confirmed. Your local draft is kept.'
                    : 'Local draft only. Draw a stroke to save a server checkpoint.'}
      </p>
      <Button disabled={editingDisabled || sync.isUploading} onClick={submitDrawing} fullWidth>
        {sync.drawing.finalization === 'missing' ? 'No drawing received' : submitted ? 'Drawing locked' : drawingClosed ? 'Drawing closed' : sync.isSubmitting ? 'Submitting…' : 'Submit Drawing'}
      </Button>
      <p id={descriptionId} className="text-sm text-game-muted">
        {disabled ? 'Drawing is paused until your prompt and room connection are restored. ' : ''}
        Your drawing is saved locally after each stroke, with private checkpoints sent to the server.
        An unfinished stroke may be lost on refresh. Leaving or session expiry removes saved drafts when browser storage is available.
        Clear replaces the canvas and local draft with a blank image; its server save must be confirmed.
        Submitting locks the drawing. At the deadline, the server finalizes only its latest accepted checkpoint.
      </p>
    </section>
  )
}
