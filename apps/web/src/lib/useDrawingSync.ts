import { useCallback, useEffect, useRef, useState } from 'react'
import { GAME_CONFIG } from '@draw-off/shared'
import type { DrawingResponse, PrivateDrawingState, PrivateRoundState } from '@draw-off/shared'
import { socket } from './socket'

type SaveStatus = 'local' | 'queued' | 'saving' | 'saved' | 'failed'

export function useDrawingSync(round: PrivateRoundState, enabled: boolean) {
  const [acknowledged, setAcknowledged] = useState(round.drawing)
  const [status, setStatus] = useState<SaveStatus>(round.drawing.revision > 0 ? 'saved' : 'local')
  const [warning, setWarning] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isUploading, setIsUploading] = useState(false)
  const [uncertainRound, setUncertainRound] = useState<PrivateRoundState | null>(null)
  const latestRef = useRef(round.drawing)
  const enabledRef = useRef(false)
  const mountedRef = useRef(false)
  const inFlightRef = useRef(false)
  const submittingRef = useRef(false)
  const pendingRef = useRef<string | null | undefined>(undefined)
  const latestImageRef = useRef<string | null | undefined>(undefined)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const lastSentRef = useRef(0)
  const drainRef = useRef<() => void>(() => {})

  const adopt = useCallback((drawing: PrivateDrawingState) => {
    if (drawing.revision < latestRef.current.revision) return
    latestRef.current = drawing
    setAcknowledged((previous) => drawing.revision >= previous.revision ? drawing : previous)
  }, [])

  const drain = useCallback(() => {
    if (!mountedRef.current || !enabledRef.current || !socket.connected || inFlightRef.current ||
        submittingRef.current || latestRef.current.submitted || pendingRef.current === undefined) return
    const wait = GAME_CONFIG.CHECKPOINT_INTERVAL_MS + 100 - (Date.now() - lastSentRef.current)
    if (wait > 0) {
      if (timerRef.current === null) {
        timerRef.current = setTimeout(() => {
          timerRef.current = null
          drainRef.current()
        }, wait)
      }
      return
    }
    const image = pendingRef.current
    pendingRef.current = undefined
    inFlightRef.current = true
    lastSentRef.current = Date.now()
    setIsUploading(true)
    setStatus('saving')
    socket.volatile.timeout(10_000).emit('drawing:checkpoint', {
      roundNumber: round.roundNumber,
      revision: latestRef.current.revision + 1,
      image,
    }, (error, response) => {
      if (!mountedRef.current) return
      inFlightRef.current = false
      setIsUploading(false)
      if (response?.drawing) adopt(response.drawing)
      // A rejected newer image must not be labelled saved by an older upload.
      if (latestImageRef.current !== image && pendingRef.current === undefined) return
      if (error) {
        if (pendingRef.current === undefined) pendingRef.current = image
        setStatus('failed')
        setWarning('The server did not confirm saving. Your local draft is kept.')
        return
      }
      if (response.success === false) {
        if (pendingRef.current === undefined) pendingRef.current = image
        if (response.code === 'stale' || response.code === 'rate_limited') {
          setStatus('queued')
          setWarning(null)
          drainRef.current()
          return
        }
        setStatus('failed')
        setWarning(response.error)
        return
      }
      setWarning(null)
      setStatus(pendingRef.current === undefined ? 'saved' : 'queued')
      drainRef.current()
    })
  }, [adopt, round.roundNumber])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      if (timerRef.current !== null) clearTimeout(timerRef.current)
    }
  }, [])

  useEffect(() => {
    drainRef.current = drain
    enabledRef.current = enabled
    if (round.drawing.revision >= latestRef.current.revision) latestRef.current = round.drawing
    if (enabled) drain()
    else if (timerRef.current !== null) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }, [enabled, round.drawing, drain])

  const checkpoint = useCallback((image: string | null) => {
    if (submittingRef.current || latestRef.current.submitted) return
    latestImageRef.current = image
    if (image && image.length > GAME_CONFIG.MAX_DRAWING_DATA_URL_LENGTH) {
      pendingRef.current = undefined
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current)
        timerRef.current = null
      }
      setStatus('failed')
      setWarning('This drawing is too large to send. Your local draft is kept.')
      return
    }
    pendingRef.current = image
    setStatus('queued')
    drainRef.current()
  }, [])

  const submit = useCallback((image: string) => {
    if (!enabledRef.current || !socket.connected || inFlightRef.current || submittingRef.current || latestRef.current.submitted) return
    if (image.length > GAME_CONFIG.MAX_DRAWING_DATA_URL_LENGTH) {
      setWarning('This drawing is too large to submit. Your local draft is kept.')
      return
    }
    submittingRef.current = true
    pendingRef.current = undefined
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
    setIsSubmitting(true)
    setWarning(null)

    function send(retry: boolean) {
      socket.volatile.timeout(10_000).emit('drawing:submit', {
        roundNumber: round.roundNumber,
        revision: latestRef.current.revision + 1,
        image,
      }, (error, response: DrawingResponse) => {
        if (!mountedRef.current) return
        if (response?.drawing) adopt(response.drawing)
        if (!error && response.success === false && response.code === 'stale' && retry && socket.connected && enabledRef.current) {
          send(false)
          return
        }
        submittingRef.current = false
        setIsSubmitting(false)
        if (error) {
          setStatus('failed')
          setUncertainRound(round)
          setWarning('Submission was not confirmed. Refresh or reconnect to check your submission status before editing again.')
          return
        }
        if (response.success === false) {
          setStatus('failed')
          setWarning(response.error)
          return
        }
        setStatus('saved')
        setWarning(null)
      })
    }
    send(true)
  }, [adopt, round])

  const drawing = round.drawing.revision >= acknowledged.revision ? round.drawing : acknowledged
  return { drawing, checkpoint, submit, status, warning, isSubmitting, isUploading, submissionUncertain: uncertainRound === round }
}
