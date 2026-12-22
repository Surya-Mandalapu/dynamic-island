import { useCallback, useEffect, useState } from 'react'
import type { IslandData } from './types'
import { createSeedData, loadIslandData, saveIslandData } from './store/localStore'
import { useClock } from './hooks/useClock'
import { DynamicIsland } from './components/DynamicIsland'

export function App() {
  const [data, setData] = useState<IslandData>(() => createSeedData())
  const now = useClock()

  useEffect(() => {
    let active = true
    void loadIslandData().then((loaded) => {
      if (active) setData(loaded)
    })
    return () => {
      active = false
    }
  }, [])

  const handleDataChange = useCallback((next: IslandData) => {
    setData(next)
    void saveIslandData(next)
  }, [])

  return <DynamicIsland data={data} now={now} onDataChange={handleDataChange} />
}

export default App
