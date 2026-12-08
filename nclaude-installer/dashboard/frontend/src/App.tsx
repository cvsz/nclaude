import { Routes, Route } from 'react-router-dom'
import { DashboardLayout } from './components/layout/DashboardLayout'
import { Overview } from './pages/Overview'
import { Models } from './pages/Models'
import { Service } from './pages/Service'
import { History } from './pages/History'
import { Config } from './pages/Config'
import { Backups } from './pages/Backups'

function App() {
  return (
    <Routes>
      <Route path="/" element={<DashboardLayout />}>
        <Route index element={<Overview />} />
        <Route path="models" element={<Models />} />
        <Route path="service" element={<Service />} />
        <Route path="history" element={<History />} />
        <Route path="config" element={<Config />} />
        <Route path="backups" element={<Backups />} />
      </Route>
    </Routes>
  )
}

export default App