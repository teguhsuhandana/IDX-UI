import { Routes, Route, Navigate } from 'react-router-dom'
import Layout from './components/Layout'
import Beranda from './pages/Beranda'
import Portofolio from './pages/Portofolio'
import MyWealth from './pages/MyWealth'
import KalenderDividen from './pages/KalenderDividen'
import Discovery from './pages/Discovery'
import Saham from './pages/Saham'
import Tools from './pages/Tools'
import Framework from './pages/Framework'
import Kalkulator from './pages/Kalkulator'
import SektorDetail from './pages/SektorDetail'
import DetailSaham from './pages/DetailSaham'
import AnalisisV83 from './pages/AnalisisV83'

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Beranda />} />
        <Route path="portofolio" element={<Portofolio />} />
        <Route path="my-wealth" element={<MyWealth />} />
        <Route path="kalender-dividen" element={<KalenderDividen />} />
        <Route path="discovery/dividen" element={<Discovery kind="dividen" />} />
        <Route path="discovery/financial" element={<Discovery kind="financial" />} />
        <Route path="discovery/valuasi" element={<Discovery kind="valuasi" />} />
        <Route path="discovery/watchlist" element={<Discovery kind="watchlist" />} />
        <Route path="saham/daftar" element={<Saham kind="daftar" />} />
        <Route path="saham/sektoral" element={<Saham kind="sektoral" />} />
        <Route path="saham/laporan-tahunan" element={<Saham kind="laporan-tahunan" />} />
        <Route path="saham/public-expose" element={<Saham kind="public-expose" />} />
        <Route path="saham/sektoral/:sektor" element={<SektorDetail />} />
        <Route path="saham/:kode" element={<DetailSaham />} />
        <Route path="tools/kalkulator-dividen" element={<Kalkulator />} />
        <Route path="tools/perencanaan" element={<Tools kind="plan" />} />
        <Route path="framework" element={<Framework />} />
        <Route path="sqp-id-v83" element={<AnalisisV83 />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
