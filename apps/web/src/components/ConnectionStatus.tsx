
import { useEffect, useState } from 'react'
import { socket } from '../lib/socket'

export default function ConnectionStatus() {
  const [isConnected, setIsConnected] = useState(socket.connected)

  useEffect(() => {
    function handleConnect() {
      setIsConnected(true)
    }

    function handleDisconnect() {
      setIsConnected(false)
    }

    socket.on('connect', handleConnect)
    socket.on('disconnect', handleDisconnect)

    // Start the connection explicitly.
    socket.connect()

    return () => {
      socket.off('connect', handleConnect)
      socket.off('disconnect', handleDisconnect)
    }
  }, [])

  return (
    <div
      role="status"
      className="flex items-center gap-2 text-sm font-medium"
    >
      <span
        aria-hidden="true"
        className={`h-2.5 w-2.5 rounded-full ${
          isConnected ? 'bg-green-400' : 'bg-game-coral'
        }`}
      />

      <span className={isConnected ? 'text-green-400' : 'text-game-coral'}>
        {isConnected ? 'Server Connected' : 'Server Disconnected'}
      </span>
    </div>
  )
}
